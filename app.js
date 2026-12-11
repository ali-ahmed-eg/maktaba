/* مكتبة على أحمد — طبقة التحسين (تقدّم، حساب، بحث، تشغيل)
   الصفحات نفسها HTML ثابت من المولد، والسكريبت ده بيضيف الحالة الشخصية. */
(function () {
  'use strict';

  var ROUTE_RE = /(library\/|course\/|stats\/|certificate\/|verify\/|me\/|login\/|admin\/|series\/[^\/]+\/|lesson\/[^\/]+\/)$/;
  var BASE = (function () {
    var b = location.pathname.replace(ROUTE_RE, '');
    if (b.slice(-1) !== '/') b += '/';
    return b || '/';
  })();
  function route() {
    var p = location.pathname;
    if (p.indexOf(BASE) === 0) p = p.slice(BASE.length);
    return p;
  }
  function U(p) { return BASE + p; }

  var CFG = window.APP_CONFIG || {};
  var sb = null;
  if (CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase) {
    sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
  }

  var S = {
    content: null, series: [], byId: {}, lessonIndex: {}, program: null,
    done: {}, doneAt: {}, user: null, q: '', cat: 'الكل', ready: false,
    profile: null, welcomeShown: false
  };

  /* ---------- utils ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nf(n) { return Number(n).toLocaleString('ar-EG'); }
  function arDate(iso) {
    try { return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(new Date(iso + 'T00:00:00')); }
    catch (e) { return iso; }
  }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  var ICON = {
    lock: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10" width="15" height="10.5" rx="3"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/></svg>',
    check: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    arrow: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg>',
    playBig: '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M9 6.5l9 5.5-9 5.5z"/></svg>'
  };

  /* ---------- progress ---------- */
  function saveLocal() {
    try {
      localStorage.setItem('maktaba_done', JSON.stringify(Object.keys(S.done).map(function (id) {
        return { id: id, at: S.doneAt[id] || new Date().toISOString() };
      })));
    } catch (e) {}
  }
  function loadLocal() {
    try {
      (JSON.parse(localStorage.getItem('maktaba_done') || '[]')).forEach(function (x) {
        if (typeof x === 'string') { S.done[x] = true; }
        else if (x && x.id) { S.done[x.id] = true; if (x.at) S.doneAt[x.id] = x.at; }
      });
    } catch (e) {}
  }
  function markDone(id) {
    S.done[id] = true;
    S.doneAt[id] = new Date().toISOString();
    if (sb && S.user) sb.from('progress').upsert({ user_id: S.user.id, lesson_id: id }, { onConflict: 'user_id,lesson_id' })
      .then(function (r) { if (r.error) console.warn(r.error.message); });
    else saveLocal();
  }
  function unmarkDone(id) {
    delete S.done[id];
    delete S.doneAt[id];
    if (sb && S.user) sb.from('progress').delete().eq('user_id', S.user.id).eq('lesson_id', id)
      .then(function (r) { if (r.error) console.warn(r.error.message); });
    else saveLocal();
  }

  /* ---------- content helpers ---------- */
  function load() {
    return fetch(U('content.json')).then(function (r) { return r.json(); }).then(function (c) {
      S.content = c; S.series = c.series; S.program = c.program;
      S.series.forEach(function (s, i) {
        S.byId[s.id] = s; s.idx = i;
        s.lessons.forEach(function (l, j) { l.seriesId = s.id; l.pos = j; S.lessonIndex[l.id] = l; });
      });
      S.ready = true;
    });
  }
  function seriesDone(s) { var n = 0; s.lessons.forEach(function (l) { if (S.done[l.id]) n++; }); return n; }
  function cairoToday() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
    } catch (e) {
      var d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
  }

  function applySchedule() {
    var today = cairoToday();
    $all('.lcard[data-unlock]').forEach(function (card) {
      var u = card.getAttribute('data-unlock');
      var locked = !!u && today < u;
      card.classList.toggle('locked', locked);
      if (locked) card.setAttribute('aria-hidden', 'true');
      else card.removeAttribute('aria-hidden');
    });
    $all('.week[data-start]').forEach(function (w) {
      var st = w.getAttribute('data-start'), en = w.getAttribute('data-end');
      w.classList.remove('past', 'now', 'next');
      w.classList.add(today > en ? 'past' : (today < st ? 'next' : 'now'));
    });
  }

  function unlocked(s, pos) {
    // كل الدروس مفتوحة (قرار علوه ١١ ديسمبر ٢٠٢٦) — نظام القفل يتبني لاحقًا حسب مواصفات المرجع.
    return true;
  }
  function nextLesson(s) {
    for (var i = 0; i < s.lessons.length; i++) if (!S.done[s.lessons[i].id]) return s.lessons[i];
    return null;
  }
  function resumeLesson() {
    for (var i = 0; i < S.series.length; i++) {
      var s = S.series[i];
      if (seriesDone(s) > 0) { var n = nextLesson(s); if (n) return { s: s, l: n }; }
    }
    var f = S.series[0];
    return f ? { s: f, l: f.lessons[0] } : null;
  }
  function programLessonIds() {
    var out = [];
    if (!S.program) return out;
    S.program.weeks.forEach(function (w) { w.lessons.forEach(function (id) { if (S.lessonIndex[id]) out.push(id); }); });
    return out;
  }
  function programDone() {
    var ids = programLessonIds(), n = 0;
    ids.forEach(function (id) { if (S.done[id]) n++; });
    return { done: n, total: ids.length };
  }
  function weekUnlocked(w) { return todayISO() >= w.start; }

  /* ---------- enhancers ---------- */
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function $1(sel, root) { return (root || document).querySelector(sel); }

  function enhanceShelf() {
    $all('.s-card[data-sid]').forEach(function (card) {
      var s = S.byId[card.getAttribute('data-sid')];
      if (!s) return;
      var d = seriesDone(s), n = s.lessons.length;
      var lbl = $1('.js-prog', card);
      if (lbl) lbl.textContent = d ? nf(d) + ' من ' + nf(n) + ' · بدأت' : 'لسه ما بدأتش';
      var bar = $1('.prog i', card);
      if (bar) bar.style.width = Math.round(d / n * 100) + '%';
    });
  }

  function enhanceSeries() {
    applySchedule();
    var main = $1('main');
    if (!main) return;
    var id = route().split('/')[1];
    var s = S.byId[decodeURIComponent(id || '')];
    if (!s) return;
    var d = seriesDone(s), pct = Math.round(d / s.lessons.length * 100);
    var dn = $1('.js-done'), bar = $1('.js-bar'), pc = $1('.js-pct');
    if (dn) dn.textContent = nf(d);
    if (bar) bar.style.width = pct + '%';
    if (pc) pc.textContent = nf(pct);
    var nxt = nextLesson(s);
    $all('.lcard[data-lid]', main).forEach(function (card) {
      var lid = card.getAttribute('data-lid');
      var pos = Number(card.getAttribute('data-pos'));
      var done = !!S.done[lid], open = unlocked(s, pos);
      var isNext = !!(nxt && nxt.id === lid);
      card.classList.toggle('done', done);
      // القفل بقى بيتحسب من الجدول الزمني (applySchedule) مش من التقدّم
      card.classList.toggle('now', isNext && !done && !card.classList.contains('locked'));
      var lb = $1('.lc-lock b', card);
      if (lb && !open) lb.textContent = 'يتفتح بعد الدرس ' + nf(pos);
      var btn = $1('.lc-donebtn', card);
      if (btn) btn.innerHTML = ICON.check + ' أنهيت الدرس';
      var chk = $1('.lc-check', card);
      if (chk) chk.innerHTML = ICON.check;
    });
    $all('.tl-item[data-lid]', main).forEach(function (a) {
      var lid = a.getAttribute('data-lid');
      var pos = Number(a.getAttribute('data-pos'));
      var done = !!S.done[lid], open = unlocked(s, pos);
      var isNext = !!(nxt && nxt.id === lid);
      a.className = 'tl-item ' + (done ? 'done ' : '') + (open ? '' : 'locked ') + (isNext && !done ? 'now' : '');
      var st = $1('.state', a);
      if (!st) return;
      if (done) st.outerHTML = '<span class="state done">' + ICON.check + ' أُتمّ</span>';
      else if (!open) st.outerHTML = '<span class="state lock">' + ICON.lock + ' بعد الدرس ' + nf(pos) + '</span>';
      else if (isNext) st.outerHTML = '<span class="state now">ابدأ ' + ICON.arrow + '</span>';
      else st.outerHTML = '<span class="state ghost">افتح</span>';
    });
    var note = $1('.src-line');
    if (note && S.user) note.style.display = 'none';
  }

  function enhanceHome() {
    var r = resumeLesson();
    var box = $1('#resumeBox');
    if (box && r) {
      box.innerHTML = '<a class="resume" href="' + U('lesson/' + r.l.id + '/') + '" style="background:rgba(215,178,104,.10);border-color:#e0d3b8">' +
        '<span class="ic">' + ICON.playBig + '</span><span><b style="color:#12291f">كمّل من حيث وقفت</b>' +
        '<span style="color:#6d7a6d">' + esc(r.s.title) + ' · الدرس ' + nf(r.l.n) + '</span></span></a>';
    }
    var pd = programDone(), pct = pd.total ? Math.round(pd.done / pd.total * 100) : 0;
    var dial = $1('#homeDial');
    if (dial) {
      dial.style.setProperty('--p', pct + '%');
      dial.innerHTML = '<span class="in"><b>' + nf(pct) + '٪</b><span>' + nf(pd.done) + ' من ' + nf(pd.total) + '</span></span>';
    }
    var chip = $1('#bandChip');
    if (chip && pd.done) chip.innerHTML = '<span class="chip ok">' + ICON.check + ' بدأت</span>';
  }

  function enhanceCourse() {
    if (!S.program) return;
    var pd = programDone(), pct = pd.total ? Math.round(pd.done / pd.total * 100) : 0;
    var a = $1('.js-cpct'); if (a) a.textContent = nf(pct) + '٪';
    var b = $1('.js-cdone'); if (b) b.textContent = nf(pd.done) + ' من ' + nf(pd.total);
    $all('.js-cbar').forEach(function (el) { el.style.width = pct + '%'; });
    var today = todayISO();
    var current = S.program.weeks.filter(function (w) { return today >= w.start && today <= w.end; })[0];
    $all('.week[data-week]').forEach(function (wEl) {
      var wid = wEl.getAttribute('data-week');
      var w = S.program.weeks.filter(function (x) { return x.id === wid; })[0];
      if (!w) return;
      var open = weekUnlocked(w), isNow = !!(current && current.id === w.id);
      var wd = w.lessons.filter(function (id) { return S.done[id]; }).length;
      var allDone = wd === w.lessons.length && w.lessons.length > 0;
      wEl.className = 'week' + (isNow ? ' now' : '');
      var end = $1('.end', wEl);
      if (end) {
        end.innerHTML = allDone ? '<span class="state done">' + ICON.check + ' خلصت</span>'
          : isNow ? '<span class="state now">الآن</span>'
            : open ? '<span class="state ghost">' + nf(wd) + ' من ' + nf(w.lessons.length) + '</span>'
              : '<span class="state lock">' + ICON.lock + ' يُفتح ' + arDate(w.start) + '</span>';
      }
      $all('.mini[data-lid]', wEl).forEach(function (m) {
        var lid = m.getAttribute('data-lid');
        var done = !!S.done[lid], lock = !open;
        m.className = 'mini' + (lock ? ' locked' : '');
        var st = $1('.state', m);
        if (st) {
          st.className = 'state ' + (done ? 'done' : lock ? 'lock' : 'ghost');
          st.innerHTML = done ? ICON.check + ' مُتم' : lock ? ICON.lock + ' مقفل' : 'افتح';
        }
      });
    });
    var res = $1('#courseResume');
    var nextId = S.program.weeks.filter(weekUnlocked).map(function (w) {
      return w.lessons.filter(function (id) { return !S.done[id]; })[0];
    }).filter(Boolean)[0];
    if (res && nextId) res.innerHTML = '<a class="btn btn-gold" href="' + U('lesson/' + nextId + '/') + '">'
      + (pd.done ? 'كمّل من حيث وقفت ' : 'ابدأ الدرس الأول ') + ICON.arrow + '</a>';
  }

  function enhanceLesson() {
    var p = route();
    var lid = decodeURIComponent(p.split('/')[1] || '');
    var l = S.lessonIndex[lid];
    if (!l) return;
    var s = S.byId[l.seriesId];
    var done = !!S.done[l.id];
    var box = $1('#doneBtn');
    if (box) {
      box.innerHTML = S.user
        ? (done ? '<button class="btn btn-line" onclick="MKT.toggleDone(\'' + l.id + '\')">' + ICON.check + ' مُتم — اضغط للتراجع</button>'
          : '<button class="btn btn-gold" onclick="MKT.toggleDone(\'' + l.id + '\')">' + ICON.check + ' أتممتُ الدرس</button>')
        : '<a class="btn btn-gold" href="' + U('login/') + '">سجّل دخولك عشان تقدّمك يتحفظ</a>';
    }
    $all('.side-item[data-lid]').forEach(function (a) {
      var id = a.getAttribute('data-lid'), pos = Number(a.getAttribute('data-pos'));
      var dn = !!S.done[id], op = unlocked(s, pos);
      a.className = 'side-item ' + (dn ? 'done ' : '') + (op ? '' : 'locked ') + (id === l.id ? 'on' : '');
    });
  }

  /* ---------- إحصايات الطالب ---------- */
  function pad2(n) { return String(n).padStart(2, '0'); }
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function shiftDay(n) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; }
  function arDay(iso) {
    try { return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(new Date(iso)); }
    catch (e) { return ''; }
  }
  function ringSVG(pct, size, stroke) {
    size = size || 96; stroke = stroke || 8;
    var r = (size - stroke) / 2, c = 2 * Math.PI * r, m = size / 2;
    var off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
    return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<circle class="track" cx="' + m + '" cy="' + m + '" r="' + r + '" fill="none" stroke-width="' + stroke + '"/>' +
      '<circle class="bar" cx="' + m + '" cy="' + m + '" r="' + r + '" fill="none" stroke-width="' + stroke + '"' +
      ' stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"' +
      ' transform="rotate(-90 ' + m + ' ' + m + ')"/>' +
      '<text x="' + m + '" y="' + (m + 1) + '" text-anchor="middle" dominant-baseline="middle"' +
      ' style="font-size:' + (size < 60 ? 11 : 16) + 'px">' + nf(Math.round(pct)) + '٪</text></svg>';
  }
  function dayCounts() {
    var m = {};
    Object.keys(S.doneAt).forEach(function (id) {
      if (!S.done[id]) return;
      var k = String(S.doneAt[id]).slice(0, 10);
      m[k] = (m[k] || 0) + 1;
    });
    return m;
  }
  function streakOf(counts) {
    var n = 0, i = counts[dayKey(shiftDay(0))] ? 0 : 1;
    if (i === 1 && !counts[dayKey(shiftDay(-1))]) return 0;
    for (;; i++) { if (counts[dayKey(shiftDay(-i))]) n++; else break; }
    return n;
  }

  function arToday() {
    try {
      return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date());
    } catch (e) { return ''; }
  }

  function certCard(name, seriesTitle) {
    return '<div class="cert"><div class="ct-k">شهادة إتمام</div>' +
      '<div class="ct-h">مكتبة على أحمد</div>' +
      '<div class="ct-line"></div>' +
      '<div class="ct-sub">تشهد بأن</div>' +
      '<div class="ct-name">' + esc(name) + '</div>' +
      '<div class="ct-sub">أتمّ دراسة سلسلة</div>' +
      '<div class="ct-series">' + esc(seriesTitle) + '</div>' +
      '<div class="ct-sub" style="margin-top:8px">كاملة، والحمد لله.</div>' +
      '<div class="ct-foot"><span>' + esc(arToday()) + '</span>' +
      '<span class="ct-seal">' + ICON.seal + '</span>' +
      '<span>مكتبة على أحمد</span></div>' +
      '<div class="ct-actions"><button class="btn btn-gold" type="button" onclick="window.print()">اطبع الشهادة</button></div>' +
      '</div>';
  }

  function enhanceMe() {
    var root = $1('#meRoot');
    if (!root || !S.user) return;

    var totalLessons = 0;
    S.series.forEach(function (s) { totalLessons += s.lessons.length; });
    var doneCount = Object.keys(S.done).filter(function (id) { return !!S.lessonIndex[id]; }).length;
    var overall = totalLessons ? doneCount / totalLessons * 100 : 0;
    var started = S.series.filter(function (s) { return seriesDone(s) > 0; });
    var finished = S.series.filter(function (s) { return s.lessons.length && seriesDone(s) === s.lessons.length; });
    var counts = dayCounts();
    var st = streakOf(counts);
    var last7 = 0;
    for (var i = 0; i < 7; i++) last7 += counts[dayKey(shiftDay(-i))] || 0;

    var lastId = null, lastTime = 0;
    Object.keys(S.doneAt).forEach(function (id) {
      var t = Date.parse(S.doneAt[id]) || 0;
      if (S.done[id] && t >= lastTime) { lastTime = t; lastId = id; }
    });
    var lastLesson = lastId ? S.lessonIndex[lastId] : null;

    var current = null;
    if (lastLesson) {
      var ls = S.byId[lastLesson.seriesId];
      if (seriesDone(ls) < ls.lessons.length) current = ls;
    }
    if (!current) {
      var openS = started.filter(function (s) { return seriesDone(s) < s.lessons.length; });
      if (openS.length) current = openS[openS.length - 1];
    }

    var name = S.user.name || S.user.email || '';
    var h = '<div class="acc-top"><div class="big">' + esc(name.slice(0, 1)) + '</div>' +
      '<div><span class="kicker">إحصاياتي</span><h1 style="font-size:26px">أهلًا يا ' + esc(name) + '</h1>' +
      '<p class="small muted">' + (doneCount ? nf(doneCount) + ' درسًا أُتمّت من ' + nf(totalLessons) : 'لسه ما بدأتش') + '</p></div></div>';

    function tile(v, l) { return '<div class="tile"><b>' + v + '</b><span>' + l + '</span></div>'; }

    h += '<section class="stats-hero"><div class="big-ring">' + ringSVG(overall, 132, 11) +
      '<span class="cap">من المكتبة كلها</span></div><div class="tiles">' +
      tile(nf(doneCount), 'درسًا أتممتها') +
      tile(nf(started.length), 'سلسلة بدأتها') +
      tile(nf(finished.length), 'سلسلة خلصتها') +
      tile(nf(st), 'يوم متواصل') +
      '</div></section>';

    var certs = S.series.filter(function (s) { return s.lessons.length && seriesDone(s) === s.lessons.length; });
    if (certs.length) {
      h += '<section class="st-panel"><div class="sec-head" style="margin:0 0 10px"><h3 style="font-size:18px">شهاداتك</h3>' +
        '<span class="small muted">' + nf(certs.length) + ' شهادة</span></div>';
      certs.forEach(function (s) { h += certCard(name, s.title); });
      h += '</section>';
    }

    if (!doneCount) {
      h += '<section class="st-panel"><p class="st-empty">لسه ما بدأتش. اختار سلسلة من المكتبة وابدأ أول درس، وهنا هتشوف تقدّمك بالأرقام.</p>' +
        '<div style="margin-top:14px"><a class="btn btn-gold" href="' + U('library/') + '">المكتبة</a></div></section>';
    } else {
      if (current) {
        var nx = nextLesson(current), cd = seriesDone(current);
        var lastHere = lastLesson && lastLesson.seriesId === current.id;
        h += '<section class="st-panel"><div class="resume-card"><div class="who">' +
          ringSVG(cd / current.lessons.length * 100, 56, 5) +
          '<div><b>' + esc(current.title) + '</b><span>' + nf(cd) + ' من ' + nf(current.lessons.length) +
          (lastHere ? ' · آخر درس أتممته: ' + esc(lastLesson.title) : '') + '</span></div></div>' +
          (nx ? '<a class="btn btn-gold" href="' + U('lesson/' + nx.id + '/') + '">كمّل الدرس ' + nf(nx.n) + ' ' + ICON.arrow + '</a>' : '') +
          '</div></section>';
      }

      h += '<section class="st-panel"><h3>تقدّمك في السلاسل</h3>' +
        '<div class="sub">' + nf(started.length) + ' سلسلة بدأتها' + (finished.length ? ' · ' + nf(finished.length) + ' خلصتها' : '') + '</div>' +
        '<div class="s-prog-grid">' + started.slice(0, 10).map(function (s) {
          var d = seriesDone(s), pc = Math.round(d / s.lessons.length * 100);
          return '<a class="s-prog" href="' + U('series/' + s.id + '/') + '">' + ringSVG(pc, 44, 4) +
            '<span class="nm"><b>' + esc(s.title) + '</b><span>' + nf(d) + ' من ' + nf(s.lessons.length) + ' درس</span></span>' +
            '<span class="pct">' + nf(pc) + '٪</span></a>';
        }).join('') + '</div></section>';

      var pd = programDone();
      if (pd.total) {
        var phases = (S.program.phases || []).map(function (ph) {
          var ids = [];
          S.program.weeks.forEach(function (w) {
            if (w.phase !== ph.key) return;
            w.lessons.forEach(function (id) { if (S.lessonIndex[id]) ids.push(id); });
          });
          return { title: ph.title, done: ids.filter(function (id) { return S.done[id]; }).length, total: ids.length };
        }).filter(function (x) { return x.total; });
        h += '<section class="st-panel"><h3>دورة الاستعداد لرمضان</h3>' +
          '<div class="sub">' + nf(pd.done) + ' من ' + nf(pd.total) + ' درسًا</div><div class="phases">' +
          phases.map(function (p) {
            var pc = p.total ? Math.round(p.done / p.total * 100) : 0;
            return '<div class="phase"><span class="nm">' + esc(p.title) + '</span>' +
              '<span class="bar"><i style="width:' + pc + '%"></i></span><b>' + nf(pc) + '٪</b></div>';
          }).join('') + '</div></section>';
      }

      var cells = [], first = shiftDay(-55);
      var offset = (first.getDay() + 1) % 7;
      for (var q = 0; q < offset; q++) cells.push('<i style="visibility:hidden"></i>');
      for (var k = 55; k >= 0; k--) {
        var key = dayKey(shiftDay(-k)), c = counts[key] || 0;
        var lvl = c === 0 ? '' : c === 1 ? 'l1' : c <= 3 ? 'l2' : 'l3';
        cells.push('<i class="' + lvl + '" title="' + key + '"></i>');
      }
      h += '<section class="st-panel"><h3>نشاطك</h3>' +
        '<div class="sub">' + nf(last7) + ' درسًا في آخر ٧ أيام · ' + nf(Object.keys(counts).length) + ' يوم فيه مذاكرة</div>' +
        '<div class="heat">' + cells.join('') + '</div>' +
        '<div class="heat-legend"><span>أقل</span><i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><span>أكتر</span></div></section>';

      var recent = Object.keys(S.doneAt).filter(function (id) { return S.done[id] && S.lessonIndex[id]; })
        .sort(function (a, b) { return (Date.parse(S.doneAt[b]) || 0) - (Date.parse(S.doneAt[a]) || 0); })
        .slice(0, 6);
      if (recent.length) {
        h += '<section class="st-panel"><h3>آخر الدروس اللي أتممتها</h3><div class="hist">' +
          recent.map(function (id) {
            var l = S.lessonIndex[id], sr = S.byId[l.seriesId];
            return '<a class="hist-row" href="' + U('lesson/' + id + '/') + '"><span class="ic">' + ICON.check + '</span>' +
              '<span class="tx"><b>' + esc(l.title) + '</b><span>' + esc(sr.title) + '</span></span>' +
              '<span class="dt">' + esc(arDay(S.doneAt[id])) + '</span></a>';
          }).join('') + '</div></section>';
      }
    }

    h += '<div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap">' +
      '<a class="btn btn-line" href="' + U('library/') + '">المكتبة</a>' +
      '<button class="btn btn-line" onclick="MKT.signOut()">تسجيل الخروج</button></div>';

    root.innerHTML = h;
  }

  function applyFilter() {
    var shelf = $1('#shelf');
    if (!shelf) return;
    var q = (S.q || '').trim();
    var shown = 0;
    $all('.s-card[data-sid]', shelf).forEach(function (card) {
      var sid = card.getAttribute('data-sid');
      var s = S.byId[sid];
      var okCat = S.cat === 'الكل' || (s && card.getAttribute('data-cat').split('|').indexOf(S.cat) >= 0);
      var okQ = true;
      if (q) {
        okQ = !!(s && (s.title.indexOf(q) >= 0 || s.lessons.some(function (l) { return l.title.indexOf(q) >= 0; })));
      }
      var show = okCat && okQ;
      card.style.display = show ? '' : 'none';
      if (show) shown++;
    });
    var cnt = $1('#libCount'); if (cnt) cnt.textContent = nf(shown) + ' سلسلة';
    var emp = $1('#libEmpty'); if (emp) emp.style.display = shown ? 'none' : '';
    $all('#chips .chip').forEach(function (c) { c.className = 'chip' + (c.getAttribute('data-cat') === S.cat ? ' on' : ''); });
  }

  function enhanceAuth() {
    var soon = $1('#authSoon');
    if (soon && sb) soon.style.display = 'none';
  }

  function enhanceTopbar() {
    var box = $1('.top-actions');
    if (!box) return;
    if (S.user) {
      var label = S.user.name || S.user.email || '';
      box.innerHTML = '<a class="avatar" href="' + U('stats/') + '" title="' + esc(label) + '">' + esc(label.slice(0, 1)) + '</a>';
    } else {
      box.innerHTML = '<a class="btn btn-line" href="' + U('login/') + '">تسجيل الدخول</a>';
    }
  }

  function enhanceAll() {
    enhanceTopbar();
    if (S.user && route().indexOf('login') === 0) { location.replace(U('stats/')); return; }
    enhanceShelf();
    enhanceSeries();
    enhanceHome();
    enhanceCourse();
    enhanceLesson();
    enhanceMe();
    applyFilter();
    enhanceAuth();
  }

  /* ---------- auth ---------- */
  var authMode = 'in';
  function applyUser(u) {
    if (!u) { S.user = null; return Promise.resolve(); }
    S.user = { id: u.id, email: u.email, name: (u.user_metadata && u.user_metadata.name) || (u.email || '').split('@')[0] };
    if (!sb) return Promise.resolve();
    return sb.from('progress').select('lesson_id,completed_at').then(function (r) {
      if (r.data) {
        S.done = {}; S.doneAt = {};
        r.data.forEach(function (row) {
          S.done[row.lesson_id] = true;
          if (row.completed_at) S.doneAt[row.lesson_id] = row.completed_at;
        });
      }
      return sb.from('profiles').select('name,welcome_seen_at').eq('id', u.id).then(function (pr) {
        var row = (pr.data && pr.data[0]) || null;
        S.profile = row;
        if (row && row.name) S.user.name = row.name;
      }, function () {});
    });
  }

  /* ---------- رسالة الترحيب (مرة واحدة لكل حساب) ---------- */
  function welcomeHTML(name) {
    return '<div class="wel-ov" id="welOv"><div class="wel-card" role="dialog" aria-modal="true" aria-labelledby="welTitle">' +
      '<button class="wel-x" type="button" aria-label="إغلاق" onclick="MKT.closeWelcome()">×</button>' +
      '<span class="wel-ic"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#0c1a13" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 12.4l4.2 4.2 8.8-9.2"/></svg></span>' +
      '<h2 id="welTitle">أهلاً بيك يا ' + esc(name) + '!</h2>' +
      '<p>تم انضمامك إلى دورة الاستعداد لرمضان بنجاح. رحلتك بدأت: ابدأ بدروس الأسبوع الحالي، وتُفتح بقية الأسابيع في مواعيدها.</p>' +
      '<a class="btn btn-gold wel-cta" href="' + U('course/') + '" onclick="MKT.closeWelcome()">ابدأ الآن</a>' +
      '</div></div>';
  }

  function maybeWelcome() {
    if (S.welcomeShown || !S.user || !S.profile) return;
    if (S.profile.welcome_seen_at) return;
    if (route().indexOf('login') === 0) return;
    S.welcomeShown = true;
    var host = document.createElement('div');
    host.innerHTML = welcomeHTML(S.user.name || '');
    document.body.appendChild(host.firstChild);
    document.body.style.overflow = 'hidden';
  }

  function markWelcomeSeen() {
    if (!sb || !S.user) return;
    var nowIso = new Date().toISOString();
    if (S.profile) S.profile.welcome_seen_at = nowIso;
    sb.from('profiles').update({ welcome_seen_at: nowIso }).eq('id', S.user.id)
      .then(function () {}, function () {});
  }

  /* ---------- public actions ---------- */
  window.MKT = {
    closeWelcome: function () {
      var ov = document.getElementById('welOv');
      if (ov) ov.parentNode.removeChild(ov);
      document.body.style.overflow = '';
      markWelcomeSeen();
      return false;
    },
    goSearch: function (e) {
      if (e) e.preventDefault();
      var el = $1('#q');
      S.q = el ? el.value : '';
      if ($1('#shelf')) { applyFilter(); return false; }
      var q = S.q.trim();
      location.href = U('library/') + (q ? '?q=' + encodeURIComponent(q) : '');
      return false;
    },
    setCat: function (c) {
      S.cat = c;
      applyFilter();
      try { history.replaceState(null, '', U('library/') + (c && c !== 'الكل' ? '?cat=' + encodeURIComponent(c) : (S.q ? '?q=' + encodeURIComponent(S.q) : ''))); } catch (err) {}
      return false;
    },
    playYT: function (vid, lid) {
      var box = document.getElementById('frame-' + lid);
      if (!box) return false;
      box.innerHTML = '<iframe src="https://www.youtube.com/embed/' + vid + '?rel=0&autoplay=1" title="lesson" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
      return false;
    },
    toggleDone: function (id) {
      if (S.done[id]) unmarkDone(id); else markDone(id);
      enhanceAll();
      return false;
    },
    signOut: function () {
      if (sb) sb.auth.signOut().then(function () { S.user = null; S.done = {}; location.reload(); });
      else { S.user = null; S.done = {}; location.reload(); }
    },
    toggleAuth: function () {
      authMode = authMode === 'in' ? 'up' : 'in';
      var t = $1('#authTitle'), hh = $1('#authHint'), nf2 = $1('#nameField'), b = $1('#authBtn'), sw = $1('#authSwitch');
      if (!t) return false;
      var ph = $1('#phoneField'), gv = $1('#govField');
      if (authMode === 'up') {
        t.textContent = 'إنشاء حساب'; hh.textContent = 'اسمك وموبايلك ومحافظتك، وتقدّمك يبقى محفوظ.';
        nf2.style.display = 'block'; if (ph) ph.style.display = 'block'; if (gv) gv.style.display = 'block';
        b.textContent = 'أنشئ الحساب'; sw.textContent = 'عندك حساب؟ سجّل دخولك';
      } else {
        t.textContent = 'تسجيل الدخول'; hh.textContent = 'سجّل دخولك عشان تقدّمك يتحفظ ويتابع معاك على أي جهاز.';
        nf2.style.display = 'none'; if (ph) ph.style.display = 'none'; if (gv) gv.style.display = 'none';
        b.textContent = 'دخول'; sw.textContent = 'لسه معندكش حساب؟ اعمل حساب';
      }
      return false;
    },
    submitAuth: function () {
      var email = ($1('#fEmail') || {}).value || '';
      var pass = ($1('#fPass') || {}).value || '';
      var nameEl = $1('#fName');
      var name = nameEl ? nameEl.value : '';
      var phoneEl = $1('#fPhone'), govEl = $1('#fGov');
      var phone = phoneEl ? String(phoneEl.value || '').replace(/[\s\-()]/g, '') : '';
      var gov = govEl ? govEl.value : '';
      if (phone.indexOf('+20') === 0) phone = '0' + phone.slice(3);
      if (phone.indexOf('0020') === 0) phone = '0' + phone.slice(4);
      var msg = $1('#authMsg'), btn = $1('#authBtn');
      function say(t, ok) { if (msg) msg.innerHTML = '<div class="msg ' + (ok ? 'ok' : 'err') + '">' + esc(t) + '</div>'; }
      if (!email || !pass) return say('اكتب الإيميل والباسورد.');
      if (authMode === 'up') {
        if (!name.trim()) return say('اكتب اسمك.');
        if (!/^01[0125][0-9]{8}$/.test(phone)) return say('اكتب رقم موبايل مصري صح، مثال 01012345678.');
        if (!gov) return say('اختار محافظتك.');
      }
      if (!sb) return say('الحسابات لسه مش متوصّلة. تقدّمك محفوظ في المتصفح مؤقتًا.');
      if (btn) btn.disabled = true;
      var p = authMode === 'up'
        ? sb.auth.signUp({ email: email, password: pass, options: { data: { name: name || email.split('@')[0], phone: phone, governorate: gov } } })
        : sb.auth.signInWithPassword({ email: email, password: pass });
      p.then(function (r) {
        if (btn) btn.disabled = false;
        if (r.error) return say(r.error.message);
        if (authMode === 'up' && r.data && !r.data.session) {
          return say('اتعمل الحساب. لو الإيميل محتاج تأكيد، افتح الرسالة وفعّل الحساب وبعدها سجّل دخول.', true);
        }
        if (authMode === 'up' && r.data && r.data.user) {
          sb.from('profiles').update({ name: name, phone: phone, governorate: gov }).eq('id', r.data.user.id)
            .then(function () {}, function () {});
        }
        say('تم.', true);
        setTimeout(function () { location.href = U('stats/'); }, 300);
      }).catch(function (e) { if (btn) btn.disabled = false; say('حصلت مشكلة: ' + e.message); });
    }
  };

  /* ---------- تتبع الزيارات ---------- */
  var GEO_MAP = {
    'cairo': 'القاهرة', 'giza': 'الجيزة', 'alexandria': 'الإسكندرية', 'dakahlia': 'الدقهلية',
    'red sea': 'البحر الأحمر', 'beheira': 'البحيرة', 'fayoum': 'الفيوم', 'gharbia': 'الغربية',
    'ismailia': 'الإسماعيلية', 'menofia': 'المنوفية', 'minya': 'المنيا', 'qaliubiya': 'القليوبية',
    'new valley': 'الوادي الجديد', 'suez': 'السويس', 'aswan': 'أسوان', 'assiut': 'أسيوط',
    'beni suef': 'بني سويف', 'port said': 'بورسعيد', 'damietta': 'دمياط', 'sharqia': 'الشرقية',
    'south sinai': 'جنوب سيناء', 'kafr el sheikh': 'كفر الشيخ', 'matrouh': 'مطروح',
    'luxor': 'الأقصر', 'qena': 'قنا', 'north sinai': 'شمال سيناء', 'sohag': 'سوهاج'
  };
  function govAr(g) {
    if (!g) return null;
    return GEO_MAP[String(g).trim().toLowerCase()] || String(g);
  }
  function sessionId() {
    var sid = null;
    try { sid = localStorage.getItem('mkt_sid'); } catch (e) {}
    if (!sid) {
      sid = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      try { localStorage.setItem('mkt_sid', sid); } catch (e) {}
    }
    return sid;
  }
  function trackView() {
    if (!sb) return;
    var r = route();
    if (r.indexOf('admin') === 0) return;
    var kind = 'other', ref = null;
    if (r.indexOf('series/') === 0) { kind = 'series'; ref = decodeURIComponent(r.split('/')[1] || ''); }
    else if (r.indexOf('lesson/') === 0) { kind = 'lesson'; ref = decodeURIComponent(r.split('/')[1] || ''); }
    else if (r.indexOf('library') === 0) kind = 'library';
    else if (r.indexOf('course') === 0) kind = 'course';
    else if (r === '') kind = 'home';

    function send(geo) {
      try {
        sb.from('page_views').insert({
          path: location.pathname, kind: kind, ref_id: ref, session_id: sessionId(),
          user_id: S.user ? S.user.id : null,
          governorate: geo ? govAr(geo.region) : null,
          country: geo ? geo.country : null,
          referrer: document.referrer || null,
          ua: (navigator.userAgent || '').slice(0, 300)
        }).then(function () {}, function () {});
      } catch (e) {}
    }

    var cached = null, now = Date.now();
    try { cached = JSON.parse(localStorage.getItem('mkt_geo') || 'null'); } catch (e) {}
    if (cached && now - cached.t < 86400000) { send(cached.d); return; }
    try {
      fetch('https://ipwho.is/').then(function (x) { return x.json(); }).then(function (j) {
        if (j && j.success !== false) {
          var d = { region: j.region || null, country: j.country || null };
          try { localStorage.setItem('mkt_geo', JSON.stringify({ t: now, d: d })); } catch (e) {}
          send(d);
        } else send(null);
      }).catch(function () { send(null); });
    } catch (e) { send(null); }
  }
  function touchProfile() {
    if (!sb || !S.user) return;
    var last = 0;
    try { last = Number(localStorage.getItem('mkt_seen') || 0); } catch (e) {}
    if (Date.now() - last < 1800000) return;
    try { localStorage.setItem('mkt_seen', String(Date.now())); } catch (e) {}
    sb.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', S.user.id)
      .then(function () {}, function () {});
  }

  /* ---------- boot ---------- */
  // روابط قديمة بالهاش (#/series/x) تتحول للمسار الجديد
  (function legacy() {
    var h = location.hash || '';
    if (h.indexOf('#/') !== 0) return;
    var p = h.slice(2).replace(/\/+$/, '');
    var target = U(p ? p + '/' : '');
    location.replace(target);
  })();

  // بحث/فلترة من اللينك
  (function params() {
    try {
      var sp = new URLSearchParams(location.search);
      if (sp.get('q')) S.q = sp.get('q');
      if (sp.get('cat')) S.cat = sp.get('cat');
      var el = $1('#q');
      if (el && S.q) el.value = S.q;
    } catch (e) {}
  })();

  // صفحة الإدارة ليها سكريبت لوحده
  if (route().indexOf('admin') === 0) return;

  loadLocal();
  load().then(function () {
    enhanceAll();
    trackView();
    touchProfile();
    if (sb) {
      sb.auth.getSession().then(function (r) {
        return applyUser(r.data && r.data.session && r.data.session.user).then(function () { enhanceAll(); maybeWelcome(); });
      });
      sb.auth.onAuthStateChange(function (ev, session) {
        applyUser(session && session.user).then(function () { enhanceAll(); touchProfile(); maybeWelcome(); });
      });
    }
  }).catch(function (e) {
    var app = document.getElementById('app');
    if (app) app.innerHTML = '<div class="wrap" style="padding-top:60px"><div class="empty">مشكلة في تحميل المحتوى: ' + esc(e.message) + '</div></div>';
  });
})();
