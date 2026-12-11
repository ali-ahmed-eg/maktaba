/* مكتبة على أحمد — صفحة الإحصايات (تقدّمك بالأرقام)
   مستقلة عن app.js: بتقرا نفس بيانات التقدم من Supabase (أو من الجهاز لو مش مسجل دخول)
   وبترسم الصفحة كلها. */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var BASE = (function () {
    var p = location.pathname.replace(/stats\/(index\.html)?$/, '');
    if (p.slice(-1) !== '/') p += '/';
    return p;
  })();
  function U(p) { return BASE + p; }

  var ICON = {
    check: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    arrow: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg>',
    seal: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5 7 21l5-2.4L17 21l-1.5-7.5"/></svg>',
    play: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M9 6.5l9 5.5-9 5.5z"/></svg>'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nf(n) { return Number(n).toLocaleString('ar-EG'); }
  function ring(pct, size, stroke) {
    size = size || 150; stroke = stroke || 12;
    var r = (size - stroke) / 2, c = 2 * Math.PI * r, m = size / 2;
    var off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
    return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<circle class="track" cx="' + m + '" cy="' + m + '" r="' + r + '" fill="none" stroke-width="' + stroke + '"/>' +
      '<circle class="bar" cx="' + m + '" cy="' + m + '" r="' + r + '" fill="none" stroke-width="' + stroke + '"' +
      ' stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"' +
      ' transform="rotate(-90 ' + m + ' ' + m + ')"/>' +
      '<text x="' + m + '" y="' + (m + 2) + '" text-anchor="middle" dominant-baseline="middle"' +
      ' style="font-size:' + Math.round(size / 6.5) + 'px">' + nf(Math.round(pct)) + '٪</text></svg>';
  }

  var C = null, series = [], byId = {}, lessonIdx = {}, done = {}, doneAt = {}, user = null, sb = null;

  function loadLocal() {
    try {
      (JSON.parse(localStorage.getItem('maktaba_done') || '[]')).forEach(function (x) {
        if (typeof x === 'string') done[x] = true;
        else if (x && x.id) { done[x.id] = true; if (x.at) doneAt[x.id] = x.at; }
      });
    } catch (e) {}
  }

  function cairoToday() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()); }
    catch (e) {
      var d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
  }
  function dayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function shiftDay(n) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; }
  function arDay(iso) {
    try { return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(new Date(iso)); }
    catch (e) { return ''; }
  }
  function arDayShort(d) {
    try { return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' }).format(d); }
    catch (e) { return ''; }
  }

  function thumbOf(l) {
    var e = l.e || {};
    if (e.t === 'youtube' && e.id) return 'https://i.ytimg.com/vi/' + e.id + '/hqdefault.jpg';
    return U('covers/' + l.id + '.jpg');
  }

  function render() {
    var body = document.getElementById('sttBody');
    if (!body) return;

    var total = 0;
    series.forEach(function (s) { total += s.lessons.length; });

    var doneIds = Object.keys(done).filter(function (id) { return !!lessonIdx[id]; });
    var doneCount = doneIds.length;
    var pct = total ? doneCount / total * 100 : 0;

    var rows = series.map(function (s) {
      var d = 0, lastT = 0;
      s.lessons.forEach(function (l) {
        if (done[l.id]) {
          d++;
          var t = Date.parse(doneAt[l.id] || '') || 0;
          if (t > lastT) lastT = t;
        }
      });
      return { s: s, d: d, total: s.lessons.length, pct: s.lessons.length ? d / s.lessons.length * 100 : 0, lastT: lastT };
    });
    var started = rows.filter(function (r) { return r.d > 0; });
    var finished = rows.filter(function (r) { return r.total && r.d === r.total; });

    // آخر درس أتممته
    var lastId = null, lastT = 0;
    doneIds.forEach(function (id) {
      var t = Date.parse(doneAt[id] || '') || 0;
      if (t >= lastT) { lastT = t; lastId = id; }
    });
    var lastLesson = lastId ? lessonIdx[lastId] : null;

    var current = null;
    if (lastLesson) {
      var r0 = rows.filter(function (r) { return r.s.id === lastLesson.seriesId; })[0];
      if (r0 && r0.d < r0.total) current = r0;
    }
    if (!current) {
      var open = started.filter(function (r) { return r.d < r.total; });
      open.sort(function (a, b) { return b.lastT - a.lastT; });
      if (open.length) current = open[0];
    }

    // يوم متواصل
    var counts = {};
    doneIds.forEach(function (id) {
      var k = String(doneAt[id] || '').slice(0, 10);
      if (k) counts[k] = (counts[k] || 0) + 1;
    });
    var streak = 0;
    var i0 = counts[dayKey(shiftDay(0))] ? 0 : (counts[dayKey(shiftDay(-1))] ? 1 : -1);
    if (i0 >= 0) { for (var i = i0; ; i++) { if (counts[dayKey(shiftDay(-i))]) streak++; else break; } }
    var last7 = 0;
    for (var k7 = 0; k7 < 7; k7++) last7 += counts[dayKey(shiftDay(-k7))] || 0;

    var name = user ? (user.name || user.email || '') : '';
    var h = '';

    if (!user) {
      h += '<div class="stt-note"><span>إحصاياتك دلوقتي محفوظة على الجهاز ده بس. سجّل دخولك وتقدّمك يتحفظ معاك على أي جهاز.</span>' +
        '<a class="btn btn-gold" href="' + U('login/') + '">تسجيل الدخول</a></div>';
    }

    // ---------- الهيرو ----------
    h += '<section class="stt-hero">' +
      '<div class="stt-ring">' + ring(pct, 156, 13) +
      '<span class="cap">من المكتبة كلها</span>' +
      '<div class="stt-ring-sub"><b>' + nf(doneCount) + '</b> من <b>' + nf(total) + '</b> درس</div>' +
      '</div>' +
      '<div class="stt-kpis">' +
      '<div class="stt-kpi"><span>دروس خلصتها</span><b>' + nf(doneCount) + '</b>' +
      '<i>' + (last7 ? nf(last7) + ' درس في آخر ٧ أيام' : 'لسه ما خلصتش درس الأسبوع ده') + '</i></div>' +
      '<div class="stt-kpi"><span>نسبة الإنجاز</span><b>' + nf(Math.round(pct)) + '٪</b>' +
      '<i>' + (doneCount ? 'فاضل ' + nf(total - doneCount) + ' درس' : 'ابدأ أول درس') + '</i></div>' +
      '<div class="stt-kpi wide"><span>السلسلة اللي واقف عندها</span>' +
      (current ? '<b>' + esc(current.s.title) + '</b><i>' + nf(current.d) + ' من ' + nf(current.total) + ' درس فيها</i>'
        : '<b>لسه ما بدأتش</b><i>اختار سلسلة من المكتبة</i>') + '</div>' +
      '</div></section>';

    // ---------- السلسلة الحالية ----------
    if (current) {
      var nx = null;
      for (var j = 0; j < current.s.lessons.length; j++) {
        if (!done[current.s.lessons[j].id]) { nx = current.s.lessons[j]; break; }
      }
      var here = lastLesson && lastLesson.seriesId === current.s.id ? lastLesson : null;
      h += '<section class="st-panel stt-cur">' +
        '<div class="stt-cur-in">' +
        '<img class="stt-cover" src="' + esc(thumbOf(current.s.lessons[0])) + '" alt="' + esc(current.s.title) + '" loading="lazy" decoding="async">' +
        '<div class="stt-cur-txt">' +
        '<span class="kicker">كمّل من هنا</span>' +
        '<h3>' + esc(current.s.title) + '</h3>' +
        '<p class="small muted">' + (here ? 'آخر درس أتممته: ' + esc(here.title) : 'بدأت السلسلة دي') + '</p>' +
        '<div class="stt-bar"><i style="width:' + current.pct.toFixed(1) + '%"></i></div>' +
        '<div class="stt-bar-meta"><span>' + nf(current.d) + ' من ' + nf(current.total) + ' · ' + nf(Math.round(current.pct)) + '٪</span>' +
        (nx ? '<span>الدرس الجاي: ' + nf(nx.n) + '</span>' : '') + '</div>' +
        '</div></div>' +
        (nx ? '<a class="btn btn-gold" href="' + U('lesson/' + nx.id + '/') + '">' + ICON.play + ' كمّل الدرس ' + nf(nx.n) + '</a>'
          : '<a class="btn btn-line" href="' + U('series/' + current.s.id + '/') + '">افتح السلسلة</a>') +
        '</section>';
    }

    // ---------- الملخص ----------
    h += '<section class="stt-mini">' +
      '<div class="stt-mini-c"><b>' + nf(started.length) + '</b><span>سلسلة بدأتها</span></div>' +
      '<div class="stt-mini-c"><b>' + nf(finished.length) + '</b><span>سلسلة خلصتها</span></div>' +
      '<div class="stt-mini-c"><b>' + nf(streak) + '</b><span>يوم متواصل</span></div>' +
      '<div class="stt-mini-c"><b>' + nf(last7) + '</b><span>درس آخر ٧ أيام</span></div>' +
      '</section>';

    // ---------- السلاسل ----------
    if (!doneCount) {
      h += '<section class="st-panel"><h3>تقدّمك في السلاسل</h3>' +
        '<p class="st-empty">لسه ما بدأتش. اختار سلسلة من المكتبة وابدأ أول درس، وهنا هتشوف نسبة إنجازك وكل درس خلصته.</p>' +
        '<div style="margin-top:14px"><a class="btn btn-gold" href="' + U('library/') + '">افتح المكتبة ' + ICON.arrow + '</a></div></section>';
    } else {
      var sorted = started.slice().sort(function (a, b) {
        if (b.pct !== a.pct) return b.pct - a.pct;
        return b.lastT - a.lastT;
      });
      h += '<section class="st-panel"><div class="stt-ph"><h3>السلاسل اللي بدأتها</h3>' +
        '<span class="small muted">' + nf(sorted.length) + ' سلسلة</span></div><div class="stt-rows">';
      sorted.slice(0, 8).forEach(function (r) {
        h += '<a class="stt-row" href="' + U('series/' + r.s.id + '/') + '">' +
          '<span class="stt-row-t">' + esc(r.s.title) + '</span>' +
          '<span class="stt-row-b"><i style="width:' + r.pct.toFixed(1) + '%"></i></span>' +
          '<span class="stt-row-n">' + nf(r.d) + '/' + nf(r.total) + '</span>' +
          '<span class="stt-row-p">' + nf(Math.round(r.pct)) + '٪</span></a>';
      });
      h += '</div>' +
        (sorted.length > 8 ? '<p class="small muted" style="margin-top:10px">وباقي ' + nf(sorted.length - 8) + ' سلسلة بدأتها في <a href="' + U('library/') + '" style="color:var(--gold)">المكتبة</a>.</p>' : '') +
        '</section>';
    }

    // ---------- النشاط ----------
    if (doneCount) {
      var weeks = [];
      for (var w = 0; w < 8; w++) {
        var from = shiftDay(-7 * w - 6), to = shiftDay(-7 * w);
        var n = 0;
        doneIds.forEach(function (id) {
          var dk = String(doneAt[id] || '').slice(0, 10);
          if (dk && dk >= dayKey(from) && dk <= dayKey(to)) n++;
        });
        weeks.push({ n: n, label: arDayShort(from) });
      }
      weeks.reverse();
      var max = 1;
      weeks.forEach(function (x) { if (x.n > max) max = x.n; });
      h += '<section class="st-panel"><div class="stt-ph"><h3>نشاطك في آخر ٨ أسابيع</h3>' +
        '<span class="small muted">' + nf(weeks.reduce(function (a, b) { return a + b.n; }, 0)) + ' درس</span></div>' +
        '<div class="stt-chart">';
      weeks.forEach(function (x, idx) {
        var hh = Math.max(4, Math.round(x.n / max * 96));
        h += '<div class="stt-col"><b>' + (x.n ? nf(x.n) : '') + '</b>' +
          '<span class="stt-col-bar" style="height:' + hh + 'px"></span>' +
          '<i>' + esc(idx === weeks.length - 1 ? 'الأسبوع ده' : x.label) + '</i></div>';
      });
      h += '</div></section>';
    }

    // ---------- الشهادات ----------
    if (finished.length) {
      h += '<section class="st-panel"><div class="stt-ph"><h3>شهاداتك</h3>' +
        '<span class="small muted">' + nf(finished.length) + ' شهادة</span></div>';
      finished.slice(0, 3).forEach(function (r) {
        h += certCard(name || 'طالب العلم', r.s.title);
      });
      h += '</section>';
    }

    body.innerHTML = h;
  }

  function certCard(who, seriesTitle) {
    var today = '';
    try {
      today = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date());
    } catch (e) {}
    return '<div class="cert"><div class="ct-k">شهادة إتمام</div>' +
      '<div class="ct-h">مكتبة على أحمد</div>' +
      '<div class="ct-line"></div>' +
      '<div class="ct-sub">تشهد بأن</div>' +
      '<div class="ct-name">' + esc(who) + '</div>' +
      '<div class="ct-sub">أتمّ دراسة سلسلة</div>' +
      '<div class="ct-series">' + esc(seriesTitle) + '</div>' +
      '<div class="ct-sub" style="margin-top:8px">كاملة، والحمد لله.</div>' +
      '<div class="ct-foot"><span>' + esc(today) + '</span>' +
      '<span class="ct-seal">' + ICON.seal + '</span>' +
      '<span>مكتبة على أحمد</span></div>' +
      '<div class="ct-actions"><button class="btn btn-gold" type="button" onclick="window.print()">اطبع الشهادة</button></div>' +
      '</div>';
  }

  function boot() {
    if (CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase) {
      sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true }
      });
    }
    fetch(U('content.json')).then(function (r) { return r.json(); }).then(function (c) {
      C = c; series = c.series || [];
      series.forEach(function (s) {
        byId[s.id] = s;
        s.lessons.forEach(function (l) { l.seriesId = s.id; lessonIdx[l.id] = l; });
      });
      loadLocal();
      if (!sb) { render(); return; }
      sb.auth.getSession().then(function (r) {
        var u = r && r.data && r.data.session && r.data.session.user;
        if (!u) { render(); return; }
        user = { id: u.id, email: u.email, name: (u.user_metadata && u.user_metadata.name) || (u.email || '').split('@')[0] };
        sb.from('progress').select('lesson_id,completed_at').then(function (res) {
          if (res && res.data && !res.error) {
            done = {}; doneAt = {};
            res.data.forEach(function (row) {
              done[row.lesson_id] = true;
              if (row.completed_at) doneAt[row.lesson_id] = row.completed_at;
            });
          }
          render();
        }, function () { render(); });
      }, function () { render(); });
    }).catch(function (e) {
      var b = document.getElementById('sttBody');
      if (b) b.innerHTML = '<div class="empty">مشكلة في تحميل الإحصايات: ' + esc(e.message) + '</div>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
