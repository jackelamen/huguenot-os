/* Huguenot OS · drag to reschedule (9 Dec 2026).
   One small pointer engine shared by the calendar (month, week, day) and every task list.
   Mouse and pen: press and move 5 px. Touch: press and hold for a moment, then move (a quick swipe still scrolls).
   A plain click still opens the task. Nothing here saves; callers decide what a drop means.
   window.HHOS_DRAG:
     make(node, opts)  opts: { ghost: true|false, onStart(info) -> false cancels, onMove(info), onDrop(info), onEnd(info) }
                       info: { x, y, node, ghost, grabX, grabY, data }  (data is yours to fill in onStart)
     taskRows(el)      makes every [data-task] row in el draggable onto a day strip (Today, Tomorrow, …). */
(function () {
  'use strict';
  const H = window.HHOS;
  const LONG_PRESS = 320, SLOP = 5, TOUCH_SLOP = 8;
  let live = null; // the drag in progress

  function css() {
    if (document.getElementById('hdrag-css')) return;
    const s = document.createElement('style'); s.id = 'hdrag-css';
    s.textContent = `
html.hdrag, html.hdrag * { cursor: grabbing !important; user-select: none !important; -webkit-user-select: none !important; }
.hdrag-ghost { position: fixed; z-index: 400; pointer-events: none; margin: 0 !important; box-shadow: 0 10px 28px rgba(18,24,40,.24); border-radius: 8px; opacity: .96; transform: rotate(-1deg); background: var(--panel); }
.hdrag-src { opacity: .35; }
.hdrag-dock { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 390; background: var(--ink); color: var(--bg); border-radius: 16px; padding: 10px; box-shadow: var(--shadow); width: min(960px, calc(100vw - 24px)); animation: hdock .14s ease-out; }
@keyframes hdock { from { transform: translate(-50%, 12px); opacity: 0; } }
.hdrag-dock p { margin: 0 4px 8px; font-size: 12px; opacity: .75; }
.hdrag-dock .hd-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); gap: 6px; }
.hdrag-slim .meta > :not(.due) { display: none !important; }
.hdrag-slim .t { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hdrag-dock .hd-d { border: 1px solid rgba(255,255,255,.18); border-radius: 10px; padding: 8px 6px; text-align: center; font-size: 13px; line-height: 1.25; transition: background .1s, border-color .1s; }
.hdrag-dock .hd-d b { display: block; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hdrag-dock .hd-d small { opacity: .7; font-size: 11px; }
.hdrag-dock .hd-d.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.hdrag-dock .hd-d.cur { border-style: dashed; }
[data-task].hdrag-can { touch-action: pan-y; -webkit-touch-callout: none; }
`;
    document.head.appendChild(s);
  }

  function make(node, opts) {
    css();
    if (node._hdrag) return; node._hdrag = true;
    node.addEventListener('pointerdown', (ev) => {
      const nd = ev.target.closest('input,textarea,select,[data-nodrag]');
      if (ev.button !== 0 || live || (nd && nd !== node)) return;
      if (ev.pointerType === 'touch') return touchStart(ev, node, opts);
      const x0 = ev.clientX, y0 = ev.clientY; let started = false;
      const move = (e) => {
        if (!started) { if (Math.hypot(e.clientX - x0, e.clientY - y0) < SLOP) return; started = begin(node, opts, x0, y0); if (!started) { cleanup(); return; } }
        e.preventDefault(); step(e.clientX, e.clientY);
      };
      const up = (e) => { cleanup(); if (started) finish(e.clientX, e.clientY); };
      const cleanup = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancelIt); };
      const cancelIt = () => { cleanup(); if (started) cancel(); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancelIt);
    });
    // Desktop browsers start their own drag of links and images; ours replaces it.
    node.addEventListener('dragstart', (e) => { if (!node.draggable) e.preventDefault(); });
  }

  function touchStart(ev, node, opts) {
    const x0 = ev.clientX, y0 = ev.clientY; let started = false; let lx = x0, ly = y0;
    const timer = setTimeout(() => { started = begin(node, opts, lx, ly); if (started && navigator.vibrate) navigator.vibrate(12); if (!started) cleanup(); }, LONG_PRESS);
    const tmove = (e) => {
      const t = e.touches[0]; if (!t) return; lx = t.clientX; ly = t.clientY;
      if (!started) { if (Math.hypot(lx - x0, ly - y0) > TOUCH_SLOP) { clearTimeout(timer); cleanup(); } return; }
      e.preventDefault(); step(lx, ly);
    };
    const tend = () => { clearTimeout(timer); cleanup(); if (started) { finish(lx, ly); } };
    const tcancel = () => { clearTimeout(timer); cleanup(); if (started) cancel(); };
    const ctx = (e) => { if (started || Date.now() - t0 > LONG_PRESS - 50) e.preventDefault(); };
    const t0 = Date.now();
    const cleanup = () => { document.removeEventListener('touchmove', tmove); document.removeEventListener('touchend', tend); document.removeEventListener('touchcancel', tcancel); node.removeEventListener('contextmenu', ctx); };
    document.addEventListener('touchmove', tmove, { passive: false }); document.addEventListener('touchend', tend); document.addEventListener('touchcancel', tcancel);
    node.addEventListener('contextmenu', ctx);
  }

  function begin(node, opts, x, y) {
    const r = node.getBoundingClientRect();
    const info = { x, y, node, ghost: null, grabX: x - r.left, grabY: y - r.top, rect: r, data: {}, opts };
    if (opts.onStart && opts.onStart(info) === false) return false;
    if (opts.ghost !== false) {
      const g = node.cloneNode(true); g.classList.add('hdrag-ghost'); g.removeAttribute('id');
      // Long list rows become a compact card under the pointer, so the drop targets stay visible.
      if (r.width > 440) { g.classList.add('hdrag-slim'); g.style.width = '340px'; info.grabX = Math.min(info.grabX, 48); g.style.left = (x - info.grabX) + 'px'; }
      else { g.style.width = r.width + 'px'; g.style.left = r.left + 'px'; }
      g.style.height = r.height + 'px'; g.style.top = r.top + 'px';
      document.body.appendChild(g); info.ghost = g;
    }
    node.classList.add('hdrag-src');
    document.documentElement.classList.add('hdrag');
    live = info;
    window.addEventListener('keydown', onKey, true);
    return true;
  }
  function onKey(e) { if (e.key === 'Escape' && live) { e.preventDefault(); e.stopPropagation(); cancel(); } }
  function step(x, y) {
    const d = live; if (!d) return;
    d.x = x; d.y = y;
    if (d.ghost) { d.ghost.style.left = (x - d.grabX) + 'px'; d.ghost.style.top = (y - d.grabY) + 'px'; }
    autoScroll(x, y);
    if (d.opts.onMove) d.opts.onMove(d);
  }
  function autoScroll(x, y) {
    const el = document.elementFromPoint(x, y); let sc = el;
    while (sc && sc !== document.body) { const cs = getComputedStyle(sc); if (/(auto|scroll)/.test(cs.overflowY) && sc.scrollHeight > sc.clientHeight) break; sc = sc.parentElement; }
    const edge = 40;
    if (sc && sc !== document.body) { const r = sc.getBoundingClientRect(); if (y < r.top + edge) sc.scrollTop -= 12; else if (y > r.bottom - edge) sc.scrollTop += 12; }
    else { if (y < edge) window.scrollBy(0, -12); else if (y > window.innerHeight - edge) window.scrollBy(0, 12); }
  }
  function end() {
    const d = live; live = null;
    window.removeEventListener('keydown', onKey, true);
    document.documentElement.classList.remove('hdrag');
    if (d) { if (d.ghost) d.ghost.remove(); d.node.classList.remove('hdrag-src'); }
    // The click that follows a drag must not open the task.
    const eat = (e) => { e.stopPropagation(); e.preventDefault(); };
    window.addEventListener('click', eat, true); setTimeout(() => window.removeEventListener('click', eat, true), 60);
    return d;
  }
  function finish(x, y) { const d = end(); if (!d) return; d.x = x; d.y = y; if (d.opts.onDrop) d.opts.onDrop(d); if (d.opts.onEnd) d.opts.onEnd(d); }
  function cancel() { const d = end(); if (d && d.opts.onEnd) d.opts.onEnd(d); }

  // ------------------------------------------------------------- task lists: drop on a day
  function days() {
    const U = H.ui; const T = U.today(); const out = [];
    const wd = (d) => U.tr(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][U.parseDay(d).getDay()], '일월화수목금토'[U.parseDay(d).getDay()] + '요일');
    out.push({ due: T, top: U.tr('Today', '오늘'), sub: U.fmtDate(T) });
    out.push({ due: U.addDays(T, 1), top: U.tr('Tomorrow', '내일'), sub: U.fmtDate(U.addDays(T, 1)) });
    for (let i = 2; i < 7; i++) { const d = U.addDays(T, i); out.push({ due: d, top: wd(d), sub: U.fmtDate(d) }); }
    out.push({ due: U.addDays(T, 7), top: U.tr('In a week', '일주일 뒤'), sub: U.fmtDate(U.addDays(T, 7)) });
    out.push({ due: '', top: U.tr('No date', '날짜 없음'), sub: '' });
    return out;
  }
  function taskRows(el) {
    const U = H.ui, S = H.store;
    el.querySelectorAll('[data-task]').forEach((row) => {
      const t = S.get('tasks', row.getAttribute('data-task'));
      if (!t || t.status === 'done' || !U.canEdit(t) || (H.account && H.account.role === 'viewer')) return;
      row.classList.add('hdrag-can');
      make(row, {
        onStart(info) {
          const cur = S.get('tasks', t.id); if (!cur) return false;
          const list = days();
          const dock = document.createElement('div'); dock.className = 'hdrag-dock';
          dock.innerHTML = '<p>' + U.esc(U.tr('Drop on a day to reschedule. The time stays the same.', '날짜 위에 놓으면 일정이 바뀝니다. 시간은 그대로입니다.')) + '</p><div class="hd-row">' +
            list.map((x, i) => '<div class="hd-d' + ((cur.due || '') === x.due ? ' cur' : '') + '" data-i="' + i + '"><b>' + U.esc(x.top) + '</b><small>' + U.esc(x.sub) + '</small></div>').join('') + '</div>';
          document.body.appendChild(dock);
          info.data = { dock, list, at: -1, id: t.id };
        },
        onMove(info) {
          const d = info.data; const hit = document.elementFromPoint(info.x, info.y); const b = hit && hit.closest('.hd-d');
          const i = b && d.dock.contains(b) ? Number(b.dataset.i) : -1;
          if (i === d.at) return; d.at = i;
          d.dock.querySelectorAll('.hd-d').forEach((x) => x.classList.toggle('on', Number(x.dataset.i) === i));
        },
        onDrop(info) { const d = info.data; if (d.at >= 0) U.reschedule(d.id, { due: d.list[d.at].due }); },
        onEnd(info) { if (info.data && info.data.dock) info.data.dock.remove(); },
      });
    });
  }

  window.HHOS_DRAG = { make, taskRows, get active() { return !!live; } };
})();
