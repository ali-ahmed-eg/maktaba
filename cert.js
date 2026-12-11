/* مكتبة على أحمد — الشهادات: صفحة الشهادة وصفحة التحقق */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var BASE = (function () {
    var p = location.pathname.replace(/(certificate|verify)\/(index\.html)?$/, '');
    if (p.slice(-1) !== '/') p += '/';
    return p;
  })();
  function U(p) { return BASE + p; }

  var PROG = 'prepare-for-ramadan-1448';
  var PROG_TITLE = 'دورة الاستعداد لرمضان ١٤٤٨ هـ';
  var TOTAL = 17;

  var sb = null;
  if (CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase) {
    sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nf(n) { return Number(n).toLocaleString('ar-EG'); }
  function arDate(iso) {
    try {
      return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date(iso));
    } catch (e) { return ''; }
  }
  function route() {
    var p = location.pathname;
    if (p.indexOf(BASE) === 0) p = p.slice(BASE.length);
    return p;
  }
  function param(k) {
    try { return new URLSearchParams(location.search).get(k) || ''; } catch (e) { return ''; }
  }

  /* ---------- صفحة التحقق ---------- */
  function bootVerify() {
    var root = document.getElementById('verifyRoot');
    if (!root) return;
    var code = (param('code') || '').trim();
    var form =
      '<form class="vf-form" onsubmit="return CV.check(event)">' +
      '<input id="vfCode" placeholder="اكتب كود الشهادة (٨ حروف وأرقام)" value="' + esc(code) + '" autocomplete="off" spellcheck="false">' +
      '<button class="btn btn-gold" type="submit">تحقّق</button></form>';
    root.innerHTML = '<header class="vf-head"><span class="kicker">تحقّق من شهادة</span>' +
      '<h1>هل الشهادة دي صحيحة؟</h1>' +
      '<p class="muted small">اكتب كود الشهادة اللي مكتوب عليها، وهنقولك إن كانت صادرة من المكتبة ولا لأ.</p></header>' +
      form + '<div id="vfOut"></div>';
    if (code) checkCode(code);
  }

  function checkCode(code) {
    var out = document.getElementById('vfOut');
    if (!out) return;
    out.innerHTML = '<p class="st-empty" style="margin-top:16px">بيتم التحقق…</p>';
    sb.rpc('verify_certificate', { p_code: code }).then(function (r) {
      if (r.error) { out.innerHTML = '<div class="msg err">مشكلة في التحقق: ' + esc(r.error.message) + '</div>'; return; }
      var row = (r.data && r.data[0]) || null;
      if (!row) {
        out.innerHTML = '<div class="vf-res bad"><b>الكود مش موجود</b>' +
          '<span>مفيش شهادة بالكود ده في مكتبة على أحمد. اتأكد من الحروف تاني.</span></div>';
        return;
      }
      out.innerHTML = '<div class="vf-res ok"><b>شهادة صحيحة ✓</b>' +
        '<div class="vf-grid">' +
        '<div><span>صاحب الشهادة</span><b>' + esc(row.holder) + '</b></div>' +
        '<div><span>الدورة</span><b>' + esc(row.program_title) + '</b></div>' +
        '<div><span>عدد الدروس</span><b>' + nf(row.lessons_count) + '</b></div>' +
        '<div><span>تاريخ الإصدار</span><b>' + esc(arDate(row.issued_at)) + '</b></div>' +
        '<div><span>الكود</span><b class="ltr">' + esc(row.code) + '</b></div>' +
        '</div>' +
        '<span class="small muted">الصفحة دي بتعرض بيانات الشهادة بس، من غير أي بيانات تانية عن صاحبها.</span></div>';
    }, function (e) {
      out.innerHTML = '<div class="msg err">مشكلة في التحقق: ' + esc(String(e)) + '</div>';
    });
  }

  /* ---------- صفحة الشهادة ---------- */
  function bootCert() {
    var root = document.getElementById('certRoot');
    if (!root) return;
    if (!sb) { root.innerHTML = '<div class="msg err">الاتصال بقاعدة البيانات مش متظبط.</div>'; return; }
    sb.auth.getSession().then(function (s) {
      var u = s && s.data && s.data.session && s.data.session.user;
      if (!u) {
        root.innerHTML = '<div class="auth"><h2>الشهادة محتاجة حساب</h2>' +
          '<p class="hint">سجّل دخولك بالحساب اللي خلّصت بيه الدورة، والشهادة تظهر باسمك.</p>' +
          '<a class="btn btn-gold" style="width:100%;margin-top:18px" href="' + U('login/') + '">تسجيل الدخول</a>' +
          '<p class="hint" style="margin-top:12px"><a href="' + U('course/') + '">رجوع للدورة</a></p></div>';
        return;
      }
      issue(u);
    });
  }

  function issue(user) {
    var root = document.getElementById('certRoot');
    root.innerHTML = '<div class="st-empty" style="padding:40px 0;text-align:center">بيتم تجهيز الشهادة…</div>';
    sb.rpc('issue_certificate', { p_program: PROG }).then(function (r) {
      if (r.error) {
        var m = (r.error.message || '');
        if (m.indexOf('NOT_COMPLETE') >= 0) { notComplete(user); return; }
        root.innerHTML = '<div class="msg err">مشكلة: ' + esc(m) + '</div>';
        return;
      }
      var c = r.data;
      if (Array.isArray(c)) c = c[0];
      if (!c || !c.code) { notComplete(user); return; }
      drawCert(c);
    }, function (e) {
      root.innerHTML = '<div class="msg err">مشكلة في الاتصال: ' + esc(String(e)) + '</div>';
    });
  }

  function notComplete(user) {
    var root = document.getElementById('certRoot');
    sb.from('progress').select('lesson_id').then(function (r) {
      var done = (r.data || []).length;
      root.innerHTML = '<div class="cert-locked"><div class="cl-ic">' + ICON.lock + '</div>' +
        '<h2>الشهادة لسه مش جاهزة</h2>' +
        '<p class="muted">الشهادة بتتفتح لما تخلّص الـ' + nf(TOTAL) + ' درس بتوع الدورة كلهم. ' +
        'دروسك المتممة: <b>' + nf(Math.min(done, TOTAL)) + ' من ' + nf(TOTAL) + '</b>.</p>' +
        '<div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;justify-content:center">' +
        '<a class="btn btn-gold" href="' + U('course/') + '">روح للدورة وكمّل</a>' +
        '<a class="btn btn-line" href="' + U('library/') + '">المكتبة</a></div></div>';
    });
  }

  var ICON = {
    lock: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10" width="15" height="10.5" rx="3"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/></svg>',
    seal: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5 7 21l5-2.4L17 21l-1.5-7.5"/></svg>',
    dl: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M7.5 11 12 15.5 16.5 11"/><path d="M5 20h14"/></svg>',
    link: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13.5a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11 6.8"/><path d="M14 10.5a4 4 0 0 0-5.7 0L6 12.8a4 4 0 0 0 5.7 5.7l1.3-1.3"/></svg>'
  };

  function drawCert(c) {
    var root = document.getElementById('certRoot');
    var vurl = location.origin + U('verify/?code=' + encodeURIComponent(c.code));
    root.innerHTML =
      '<div class="cert-tools">' +
      '<button class="btn btn-gold" type="button" onclick="CV.pdf()">' + ICON.dl + ' حمّل PDF</button>' +
      '<button class="btn btn-line" type="button" onclick="CV.img()">' + ICON.dl + ' حمّل صورة</button>' +
      '<button class="btn btn-line" type="button" onclick="CV.copy(\'' + esc(vurl) + '\')">' + ICON.link + ' انسخ لينك التحقق</button>' +
      '</div>' +
      '<div id="certSheet" class="cert-sheet">' +
      '<div class="cs-inner">' +
      '<div class="cs-top"><img class="cs-logo" src="' + U('logo.png') + '" alt="مكتبة على أحمد">' +
      '<div class="cs-brand">مكتبة على أحمد</div></div>' +
      '<div class="cs-k">شهادة إتمام</div>' +
      '<div class="cs-h">دورة الاستعداد لرمضان</div>' +
      '<div class="cs-sub">١٤٤٨ هـ · ' + nf(c.lessons_count) + ' درسًا</div>' +
      '<div class="cs-line"></div>' +
      '<div class="cs-name">' + esc(c.holder_name) + '</div>' +
      '<p class="cs-text">أتمّ بنجاح جميع دروس الدورة، والحمد لله.</p>' +
      '<div class="cs-foot">' +
      '<div><span>تاريخ الإصدار</span><b>' + esc(arDate(c.issued_at)) + '</b></div>' +
      '<div class="cs-seal">' + ICON.seal + '</div>' +
      '<div><span>كود الشهادة</span><b class="ltr">' + esc(c.code) + '</b></div>' +
      '</div>' +
      '<div class="cs-v">للتحقق: ' + esc(vurl.replace(/^https?:\/\//, '')) + '</div>' +
      '</div></div>' +
      '<p class="small muted" style="margin-top:14px">الشهادة محفوظة في حسابك، وتقدر ترجع لها في أي وقت من نفس اللينك. ' +
      'أي حد عنده الكود يقدر يتأكد إنها صحيحة من صفحة التحقق.</p>';
  }

  window.CV = {
    check: function (e) {
      if (e) e.preventDefault();
      var el = document.getElementById('vfCode');
      var v = (el && el.value || '').trim();
      if (!v) return false;
      checkCode(v);
      try { history.replaceState(null, '', '?code=' + encodeURIComponent(v)); } catch (err) {}
      return false;
    },
    pdf: function () { window.print(); },
    copy: function (url) {
      try {
        navigator.clipboard.writeText(url).then(function () { CV.toast('اتنسخ لينك التحقق'); },
          function () { CV.toast(url); });
      } catch (e) { CV.toast(url); }
      return false;
    },
    toast: function (t) {
      var d = document.createElement('div');
      d.className = 'cv-toast';
      d.textContent = t;
      document.body.appendChild(d);
      setTimeout(function () { d.remove(); }, 2600);
    },
    img: function () {
      var sheet = document.getElementById('certSheet');
      if (!sheet) return false;
      CV.toast('بيتم تجهيز الصورة…');
      var go = function () {
        window.html2canvas(sheet, { scale: 2, backgroundColor: '#f8f2e4', useCORS: true }).then(function (canvas) {
          var a = document.createElement('a');
          a.download = 'شهادة-مكتبة-على-أحمد.png';
          a.href = canvas.toDataURL('image/png');
          a.click();
          CV.toast('اتحمّلت الصورة');
        }, function () { CV.toast('مش قادر أعمل الصورة، استخدم تحميل PDF'); });
      };
      if (window.html2canvas) { go(); return false; }
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
      s.onload = go;
      s.onerror = function () { CV.toast('مش قادر أحمل أداة الصورة'); };
      document.head.appendChild(s);
      return false;
    }
  };

  function boot() {
    var p = route();
    if (p.indexOf('verify') === 0) { if (sb) bootVerify(); return; }
    bootCert();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
