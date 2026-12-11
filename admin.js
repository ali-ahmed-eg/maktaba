/* مكتبة على أحمد — لوحة الإدارة */
(function () {
  'use strict';

  var ROUTE_RE = /(library\/|course\/|me\/|login\/|admin\/|series\/[^\/]+\/|lesson\/[^\/]+\/)$/;
  var BASE = (function () {
    var b = location.pathname.replace(ROUTE_RE, '');
    if (b.slice(-1) !== '/') b += '/';
    return b || '/';
  })();
  function U(p) { return BASE + p; }

  var CFG = window.APP_CONFIG || {};
  var sb = null;
  if (CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase) {
    sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
  }

  var D = { profiles: [], progress: [], views: [], visits: [], content: null, byLesson: {}, bySeries: {}, q: '' };
  var root = document.getElementById('adminRoot');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nf(n) { return Number(n || 0).toLocaleString('ar-EG'); }
  function arDate(iso) {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
    } catch (e) { return '—'; }
  }
  function arDateTime(iso) {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
    } catch (e) { return '—'; }
  }
  function daysAgo(n) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d; }
  function dayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  var GOV = {
    'cairo': 'القاهرة', 'giza': 'الجيزة', 'alexandria': 'الإسكندرية', 'dakahlia': 'الدقهلية',
    'red sea': 'البحر الأحمر', 'beheira': 'البحيرة', 'fayoum': 'الفيوم', 'gharbia': 'الغربية',
    'ismailia': 'الإسماعيلية', 'menofia': 'المنوفية', 'minya': 'المنيا', 'qaliubiya': 'القليوبية',
    'new valley': 'الوادي الجديد', 'suez': 'السويس', 'aswan': 'أسوان', 'assiut': 'أسيوط',
    'beni suef': 'بني سويف', 'port said': 'بورسعيد', 'damietta': 'دمياط', 'sharqia': 'الشرقية',
    'south sinai': 'جنوب سيناء', 'kafr el sheikh': 'كفر الشيخ', 'matrouh': 'مطروح',
    'luxor': 'الأقصر', 'qena': 'قنا', 'north sinai': 'شمال سيناء', 'sohag': 'سوهاج'
  };
  function govAr(g) {
    if (!g) return 'غير معروف';
    var k = String(g).trim().toLowerCase();
    return GOV[k] || String(g);
  }

  /* ---------- المصادقة ---------- */
  function showLogin(msg) {
    root.innerHTML = '<div class="auth"><h2>لوحة الإدارة</h2>' +
      '<p class="hint">الدخول بحساب الإدارة بس. أي حساب تاني مش هيشوف حاجة.</p>' +
      '<div class="field"><label>البريد الإلكتروني</label><input id="aEmail" type="email" placeholder="name@mail.com" autocomplete="email"></div>' +
      '<div class="field"><label>كلمة المرور</label><input id="aPass" type="password" placeholder="••••••••" autocomplete="current-password"></div>' +
      '<div id="aMsg">' + (msg ? '<div class="msg err">' + esc(msg) + '</div>' : '') + '</div>' +
      '<button class="btn btn-gold" id="aBtn" style="width:100%;margin-top:16px" onclick="ADM.login()">دخول</button></div>';
  }

  function login() {
    var email = (document.getElementById('aEmail') || {}).value || '';
    var pass = (document.getElementById('aPass') || {}).value || '';
    var msg = document.getElementById('aMsg'), btn = document.getElementById('aBtn');
    function say(t) { if (msg) msg.innerHTML = '<div class="msg err">' + esc(t) + '</div>'; }
    if (!email || !pass) return say('اكتب الإيميل والباسورد.');
    if (!sb) return say('الاتصال بقاعدة البيانات مش متظبط.');
    if (btn) btn.disabled = true;
    sb.auth.signInWithPassword({ email: email, password: pass }).then(function (r) {
      if (btn) btn.disabled = false;
      if (r.error) return say(r.error.message);
      boot();
    });
  }

  function signOut() {
    if (!sb) return;
    sb.auth.signOut().then(function () { location.reload(); });
  }

  /* ---------- تحميل ---------- */
  function load() {
    return Promise.all([
      fetch(U('content.json')).then(function (r) { return r.json(); }),
      sb.from('profiles').select('id,name,email,phone,governorate,created_at,last_seen_at'),
      sb.from('progress').select('user_id,lesson_id,completed_at'),
      sb.from('page_views').select('kind,ref_id,session_id,user_id,governorate,created_at').order('created_at', { ascending: false }).limit(5000),
      sb.rpc('admin_visits', { days: 90 })
    ]).then(function (res) {
      D.content = res[0];
      (D.content.series || []).forEach(function (s) {
        D.bySeries[s.id] = s;
        s.lessons.forEach(function (l) { D.byLesson[l.id] = { l: l, s: s }; });
      });
      D.profiles = res[1].data || [];
      D.progress = res[2].data || [];
      D.views = res[3].data || [];
      D.visits = (res[4] && res[4].data) || [];
      D.errors = [res[1].error, res[2].error, res[3].error, res[4] && res[4].error].filter(Boolean).map(function (e) { return e.message; });
      // تنضيف الزيارات الأقدم من ٩٠ يوم (مسموح للأدمن بس في الدالة)
      try { sb.rpc('prune_old_views').then(function () {}, function () {}); } catch (e) {}
    });
  }

  /* ---------- حساب ---------- */
  function agg() {
    var byUser = {}, lastDone = {};
    D.progress.forEach(function (p) {
      byUser[p.user_id] = (byUser[p.user_id] || 0) + 1;
      var t = Date.parse(p.completed_at) || 0;
      if (t > (lastDone[p.user_id] || 0)) lastDone[p.user_id] = t;
    });
    var week = daysAgo(7).getTime();
    var newUsers = D.profiles.filter(function (p) { return Date.parse(p.created_at) >= week; }).length;

    var sessions = {}, govs = {}, govUsers = {}, days = {}, kinds = {}, refs = {};
    D.profiles.forEach(function (p) {
      var g = p.governorate ? String(p.governorate).trim() : '';
      if (g) govUsers[g] = (govUsers[g] || 0) + 1;
    });
    var today = dayKey(new Date()), yest = dayKey(daysAgo(1));
    D.views.forEach(function (v) {
      if (v.session_id) sessions[v.session_id] = 1;
      var g = govAr(v.governorate);
      govs[g] = (govs[g] || 0) + 1;
      var k = String(v.created_at).slice(0, 10);
      days[k] = (days[k] || 0) + 1;
      kinds[v.kind] = (kinds[v.kind] || 0) + 1;
      if (v.ref_id) {
        var key = v.kind + '|' + v.ref_id;
        refs[key] = (refs[key] || 0) + 1;
      }
    });

    var topSeries = [], topLessons = [];
    Object.keys(refs).forEach(function (k) {
      var parts = k.split('|'), kind = parts[0], id = parts[1];
      if (kind === 'series') topSeries.push({ id: id, n: refs[k] });
      else if (kind === 'lesson') topLessons.push({ id: id, n: refs[k] });
    });
    topSeries.sort(function (a, b) { return b.n - a.n; });
    topLessons.sort(function (a, b) { return b.n - a.n; });

    // عدد الزيارات (جلسات) لكل حساب + الزيارات المجهولة
    var visitsByUser = {}, anon = [];
    (D.visits || []).forEach(function (v) {
      if (v.user_id) visitsByUser[v.user_id] = (visitsByUser[v.user_id] || 0) + 1;
      else anon.push(v);
    });
    anon.sort(function (x, y) { return (Date.parse(y.last_seen) || 0) - (Date.parse(x.last_seen) || 0); });

    var seriesOpens = 0, lessonOpens = 0;
    Object.keys(kinds).forEach(function (k) { if (k === 'series') seriesOpens = kinds[k]; if (k === 'lesson') lessonOpens = kinds[k]; });

    return {
      users: D.profiles.length, newUsers: newUsers,
      visitors: Object.keys(sessions).length, views: D.views.length,
      today: days[today] || 0, yesterday: days[yest] || 0,
      lessonsDone: D.progress.length,
      avgDone: D.profiles.length ? Math.round(D.progress.length / D.profiles.length * 10) / 10 : 0,
      govs: (function () {
        var keys = {};
        Object.keys(govs).forEach(function (g) { keys[g] = 1; });
        Object.keys(govUsers).forEach(function (g) { keys[g] = 1; });
        return Object.keys(keys).map(function (g) {
          return { g: g, n: govs[g] || 0, u: govUsers[g] || 0 };
        }).sort(function (a, b) { return (b.u - a.u) || (b.n - a.n); });
      })(),
      topSeries: topSeries.slice(0, 8), topLessons: topLessons.slice(0, 8),
      days: days, byUser: byUser, lastDone: lastDone,
      visitsByUser: visitsByUser, anon: anon,
      seriesOpens: seriesOpens, lessonOpens: lessonOpens
    };
  }

  /* ---------- رسم ---------- */
  function barList(rows, max, fmt) {
    if (!rows.length) return '<p class="st-empty">لسه مفيش بيانات.</p>';
    return '<div class="bar-list">' + rows.map(function (r) {
      var pc = max ? Math.round(r.n / max * 100) : 0;
      return '<div class="bar-row"><span class="nm">' + esc(r.label) + '</span>' +
        '<span class="bar"><i style="width:' + pc + '%"></i></span>' +
        '<b>' + (fmt ? fmt(r) : nf(r.n)) + '</b></div>';
    }).join('') + '</div>';
  }

  function miniBars(days) {
    var out = [];
    for (var i = 13; i >= 0; i--) {
      var d = daysAgo(i), k = dayKey(d), n = days[k] || 0;
      out.push({ k: k, n: n, label: new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'numeric' }).format(d) });
    }
    var max = Math.max.apply(null, out.map(function (x) { return x.n; }).concat([1]));
    return '<div class="mini-bars">' + out.map(function (x) {
      var h = Math.max(3, Math.round(x.n / max * 100));
      return '<div class="mb"><i style="height:' + h + '%" title="' + x.k + '"></i><span>' + esc(x.label) + '</span></div>';
    }).join('') + '</div>';
  }

  function maskPhone(p) {
    var s = String(p || '').replace(/[\s\-]/g, '');
    if (s.length < 8) return s;
    return s.slice(0, 3) + '••••' + s.slice(-4);
  }

  function usersTable(a) {
    var q = D.q.trim().toLowerCase();
    var rows = D.profiles.filter(function (p) {
      if (!q) return true;
      return [p.name, p.email, p.phone, p.governorate].some(function (v) {
        return v && String(v).toLowerCase().indexOf(q) >= 0;
      });
    }).sort(function (x, y) { return (Date.parse(y.created_at) || 0) - (Date.parse(x.created_at) || 0); });

    if (!rows.length) return '<p class="st-empty">مفيش حسابات مطابقة.</p>';
    return '<div class="tbl-wrap"><table class="adm-table"><thead><tr>' +
      '<th>الاسم</th><th>الإيميل</th><th>الموبايل</th><th>المحافظة</th><th>التسجيل</th><th>آخر دخول</th><th>الزيارات</th><th>دروس خلصها</th>' +
      '</tr></thead><tbody>' + rows.map(function (p) {
        var ph = p.phone ? String(p.phone) : '';
        return '<tr><td>' + esc(p.name || '—') + '</td><td class="ltr">' + esc(p.email || '—') + '</td>' +
          '<td class="ltr">' + (ph
            ? '<span class="ph-mask" data-full="' + esc(ph) + '">' + esc(maskPhone(ph)) + '</span> ' +
              '<button type="button" class="ph-btn" onclick="ADM.reveal(this)">اظهر</button>'
            : '—') + '</td>' +
          '<td>' + esc(p.governorate || '—') + '</td>' +
          '<td>' + arDate(p.created_at) + '</td><td>' + arDateTime(p.last_seen_at) + '</td>' +
          '<td><b>' + nf(a.visitsByUser[p.id] || 0) + '</b></td>' +
          '<td><b>' + nf(a.byUser[p.id] || 0) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="small muted" style="margin-top:8px">' + nf(rows.length) + ' حساب</p>';
  }

  function render() {
    var a = agg();
    var govRows = a.govs.slice(0, 10).map(function (x) { return { label: x.g, n: x.n, u: x.u }; });
    var govMax = 1;
    govRows.forEach(function (r) { govMax = Math.max(govMax, r.n); });
    var tS = a.topSeries.map(function (x) {
      var s = D.bySeries[x.id];
      return { label: s ? s.title : x.id, n: x.n };
    });
    var tL = a.topLessons.map(function (x) {
      var e = D.byLesson[x.id];
      return { label: e ? e.l.title : x.id, n: x.n };
    });

    var h = '<div class="adm-top"><div><span class="kicker">لوحة الإدارة</span>' +
      '<h1 style="font-size:27px">مين دخل المكتبة</h1>' +
      '<p class="small muted">أرقام مباشرة من قاعدة البيانات · ' + arDateTime(new Date().toISOString()) + '</p></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="btn btn-line" onclick="ADM.refresh()">تحديث</button>' +
      '<button class="btn btn-line" onclick="ADM.csv()">تصدير CSV</button>' +
      '<button class="btn btn-line" onclick="ADM.signOut()">خروج</button></div></div>';

    if (D.errors && D.errors.length) {
      h += '<div class="msg err" style="margin-top:14px">مشكلة في قراءة بعض البيانات: ' + esc(D.errors.join(' · ')) + '</div>';
    }

    h += '<section class="stats-hero" style="grid-template-columns:1fr"><div class="tiles adm-tiles">' +
      '<div class="tile"><b>' + nf(a.users) + '</b><span>حساب مسجّل</span></div>' +
      '<div class="tile"><b>' + nf(a.newUsers) + '</b><span>حساب جديد في ٧ أيام</span></div>' +
      '<div class="tile"><b>' + nf(a.visitors) + '</b><span>زائر (جلسة)</span></div>' +
      '<div class="tile"><b>' + nf(a.views) + '</b><span>زيارة صفحة</span></div>' +
      '<div class="tile"><b>' + nf(a.today) + '</b><span>زيارة النهاردة</span></div>' +
      '<div class="tile"><b>' + nf(a.yesterday) + '</b><span>زيارة إمبارح</span></div>' +
      '<div class="tile"><b>' + nf(a.lessonsDone) + '</b><span>درس أُتمّ</span></div>' +
      '<div class="tile"><b>' + nf(a.avgDone) + '</b><span>متوسط لكل حساب</span></div>' +
      '</div></section>';

    h += '<div class="adm-grid">' +
      '<section class="st-panel"><h3>المحافظات</h3><div class="sub">' + nf(a.govs.length) + ' محافظة · زيارات ومسجلين</div>' +
      barList(govRows, govMax, function (r) {
        return nf(r.n) + ' زيارة' + (r.u ? ' · ' + nf(r.u) + ' مسجّل' : '');
      }) + '</section>' +
      '<section class="st-panel"><h3>الزيارات آخر ١٤ يوم</h3><div class="sub">عدد صفحات اتفتحت في اليوم</div>' +
      miniBars(a.days) + '</section>' +
      '</div>';

    h += '<div class="adm-grid">' +
      '<section class="st-panel"><h3>أكتر السلاسل اتفتحت</h3><div class="sub">' + nf(a.seriesOpens) + ' فتحة سلسلة</div>' +
      barList(tS, tS.length ? tS[0].n : 1) + '</section>' +
      '<section class="st-panel"><h3>أكتر الدروس اتفتحت</h3><div class="sub">' + nf(a.lessonOpens) + ' فتحة درس</div>' +
      barList(tL, tL.length ? tL[0].n : 1) + '</section>' +
      '</div>';

    h += '<section class="st-panel"><h3>المسجّلين</h3>' +
      '<div class="sub">الاسم والإيميل والموبايل والمحافظة وآخر دخول وعدد الدروس اللي خلصها</div>' +
      '<form class="search" style="margin:0 0 14px;max-width:420px" onsubmit="return ADM.search(event)">' +
      '<input id="admQ" placeholder="دوّر بالاسم أو الإيميل أو الموبايل…" value="' + esc(D.q) + '">' +
      '<button class="btn btn-gold" type="submit">ابحث</button></form>' +
      usersTable(a) + '</section>';

    // ---------- زيارات مجهولة (من غير أي بيانات شخصية) ----------
    var anon = a.anon.slice(0, 40);
    h += '<section class="st-panel"><h3>زيارات مجهولة</h3>' +
      '<div class="sub">زوار مش عاملين حساب · الوقت والمحافظة/البلد وعدد الصفحات بس، من غير أي رقم أو معرّف شخصي</div>';
    if (!anon.length) {
      h += '<p class="st-empty">مفيش زيارات مجهولة في آخر ٩٠ يوم.</p>';
    } else {
      h += '<div class="tbl-wrap"><table class="adm-table"><thead><tr>' +
        '<th>آخر زيارة</th><th>المحافظة</th><th>البلد</th><th>عدد الصفحات</th>' +
        '</tr></thead><tbody>' + anon.map(function (v) {
          return '<tr><td>' + arDateTime(v.last_seen) + '</td>' +
            '<td>' + esc(govAr(v.governorate) || '—') + '</td>' +
            '<td>' + esc(v.country || '—') + '</td>' +
            '<td><b>' + nf(v.pages || 0) + '</b></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="small muted" style="margin-top:8px">' + nf(a.anon.length) + ' زيارة مجهولة في آخر ٩٠ يوم · الأقدم من كده بيتمسح تلقائي</p>';
    }
    h += '</section>';

    root.innerHTML = h;
  }

  function boot() {
    if (!sb) { showLogin('الاتصال بقاعدة البيانات مش متظبط.'); return; }
    root.innerHTML = '<div class="empty" style="margin-top:40px">بيتحمّل…</div>';
    sb.auth.getSession().then(function (s) {
      if (!s.data.session) { showLogin(); return; }
      return sb.rpc('is_admin').then(function (r) {
        if (r.error) { showLogin('مش قادر أتحقق من صلاحية الإدارة: ' + r.error.message); return; }
        if (!r.data) {
          root.innerHTML = '<div class="auth"><h2>مش مصرّح</h2>' +
            '<p class="hint">الحساب ده مش حساب إدارة. لو المفروض يكون كده، لازم يتضاف في جدول الإدارة.</p>' +
            '<div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">' +
            '<a class="btn btn-gold" href="' + U('') + '">رجوع للمكتبة</a>' +
            '<button class="btn btn-line" onclick="ADM.signOut()">خروج</button></div></div>';
          return;
        }
        var em = (s.data.session.user && s.data.session.user.email) || '';
        var ta = document.querySelector('.top-actions');
        if (ta && em) ta.innerHTML = '<a class="avatar" href="' + U('me/') + '" title="' + esc(em) + '">' + esc(em.slice(0, 1)) + '</a>';
        return load().then(render);
      });
    }).catch(function (e) {
      showLogin('حصلت مشكلة: ' + e.message);
    });
  }

  window.ADM = {
    login: login,
    signOut: signOut,
    refresh: function () { load().then(render); return false; },
    reveal: function (btn) {
      var sp = btn && btn.parentNode ? btn.parentNode.querySelector('.ph-mask') : null;
      if (!sp) return false;
      var full = sp.getAttribute('data-full') || '';
      if (sp.getAttribute('data-shown') === '1') {
        sp.textContent = maskPhone(full); sp.setAttribute('data-shown', '0'); btn.textContent = 'اظهر';
      } else {
        sp.textContent = full; sp.setAttribute('data-shown', '1'); btn.textContent = 'اخفي';
      }
      return false;
    },
    search: function (e) {
      if (e) e.preventDefault();
      var el = document.getElementById('admQ');
      D.q = el ? el.value : '';
      render();
      return false;
    },
    csv: function () {
      var a = agg();
      var head = ['الاسم', 'الإيميل', 'الموبايل', 'المحافظة', 'التسجيل', 'آخر دخول', 'دروس خلصها'];
      var lines = [head.join(',')];
      D.profiles.forEach(function (p) {
        var row = [p.name || '', p.email || '', p.phone || '', p.governorate || '',
          p.created_at ? String(p.created_at).slice(0, 10) : '',
          p.last_seen_at ? String(p.last_seen_at).slice(0, 16).replace('T', ' ') : '',
          a.byUser[p.id] || 0];
        lines.push(row.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','));
      });
      var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'maktaba-users.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      return false;
    }
  };

  boot();
})();
