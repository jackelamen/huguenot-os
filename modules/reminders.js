/* Huguenot OS · reminders and meeting alerts.
   Reminders: records collection `reminders` { person, text, date 'YYYY-MM-DD', time 'HH:MM' (KST),
   status 'open'|'done', snoozedUntil?, firedAt?, doneAt?, source 'assistant'|'manual', taskId?, meetingId? }.
   Private: only the person reads and changes their own (RLS in supabase/migrations/2026-12-09-reminders.sql).
   The same shape is what the Google Calendar sync reads, so keep date + time in KST.

   While the OS is open in a tab, a tick every 15 seconds pops up a card for every reminder whose time has
   come (also ones missed while the OS was closed) and for every meeting the person is invited to
   (meetings.attendees) from `lead` minutes before it starts until 15 minutes after. A soft chime and,
   when allowed, a browser notification go with each new pop-up. Meeting dismissals are kept in this
   browser only, so the shared meeting row is never touched.
   Exposes window.HHOS_REMIND. */
(function () {
  'use strict';
  const H = () => window.HHOS;
  const U = () => H().ui;
  const S = () => H().store;
  const e = (s) => U().esc(s);
  const tr = (en, ko) => U().tr(en, ko);
  const ko = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const COLL = 'reminders';
  const WHEN_URL = 'supabase/functions/_shared/when.js';
  const AFTER_START = 15; // minutes a meeting card stays after the start

  let W = null; let loading = null;
  function when() {
    if (W) return Promise.resolve(W);
    if (!loading) loading = import(new URL(WHEN_URL, document.baseURI).href).then((m) => (W = m)).catch((err) => { console.error('reminder times', err); loading = null; return null; });
    return loading;
  }
  const me = () => H().me() || '';
  const atOf = (r) => (W ? W.atMs(r.date, r.time || '09:00') : Date.parse(r.date + 'T' + (r.time || '09:00') + ':00+09:00'));
  const label = (date, time) => (W ? W.whenLabel(date, time, ko() ? 'ko' : 'en') : date + ' ' + time);
  const timeLabel = (time) => { const [h, m] = String(time || '09:00').split(':').map(Number); return ko() ? `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(m).padStart(2, '0')}` : `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

  // ---------------------------------------------------------------- this person's alert settings (this browser)
  const PK = () => 'hhos_alerts_' + (me() || 'anon');
  function prefs() { let p = {}; try { p = JSON.parse(localStorage.getItem(PK()) || '{}'); } catch {} return Object.assign({ lead: 10, sound: true, meetings: true }, p); }
  function setPrefs(patch) {
    try { localStorage.setItem(PK(), JSON.stringify(Object.assign(prefs(), patch))); } catch {}
    // The server uses the same lead time for meeting pushes to phones and computers.
    if (patch && patch.lead && window.HHOS_PUSH && window.HHOS_PUSH.prefs().lead !== +patch.lead) window.HHOS_PUSH.setPrefs({ lead: +patch.lead });
  }
  const MK = () => 'hhos_mtgseen_' + (me() || 'anon');
  function mtgSeen() { try { return JSON.parse(localStorage.getItem(MK()) || '{}'); } catch { return {}; } }
  function markMtg(key, v) { const s = mtgSeen(); s[key] = v; const cut = Date.now() - 3 * 864e5; Object.keys(s).forEach((k) => { if ((s[k].at || 0) < cut) delete s[k]; }); try { localStorage.setItem(MK(), JSON.stringify(s)); } catch {} }

  // ---------------------------------------------------------------- data
  function mine() { const who = me(); return S().list(COLL).filter((r) => r.person === who); }
  function open() { return mine().filter((r) => r.status !== 'done').sort((a, b) => atOf(a) - atOf(b)); }
  function due(now) { const t = now || Date.now(); return open().filter((r) => atOf(r) <= t && !(r.snoozedUntil && Date.parse(r.snoozedUntil) > t)); }
  function add(o) {
    const text = String(o.text || '').trim().slice(0, 200); if (!text || !o.date) return null;
    const row = { person: me(), text, date: o.date, time: o.time || '09:00', status: 'open', source: o.source || 'manual', createdAt: new Date().toISOString() };
    if (o.taskId) row.taskId = o.taskId; if (o.meetingId) row.meetingId = o.meetingId;
    const r = S().put(COLL, row); const ok = r && r.id && S().get(COLL, r.id); setTimeout(tick, 50);
    return ok ? r : null;
  }
  function update(id, patch) { const r = S().put(COLL, Object.assign({ id }, patch)); setTimeout(tick, 50); return r; }
  function done(id) { return update(id, { status: 'done', doneAt: new Date().toISOString(), snoozedUntil: null }); }
  function reopen(id) { return update(id, { status: 'open', doneAt: null }); }
  function snooze(id, min) { return update(id, { snoozedUntil: new Date(Date.now() + min * 60e3).toISOString(), firedAt: null }); }
  function remove(id) { S().remove(COLL, id); setTimeout(tick, 50); }

  // ---------------------------------------------------------------- meetings I am invited to
  function meetingAlerts(now) {
    const p = prefs(); if (!p.meetings) return [];
    const who = me(); const lead = Math.max(0, +p.lead || 10) * 60e3; const seen = mtgSeen(); const out = [];
    S().list('meetings').forEach((m) => {
      if (!m.date || !m.time || !(m.attendees || []).includes(who)) return;
      const start = atOf({ date: m.date, time: m.time }); if (isNaN(start)) return;
      if (now < start - lead || now > start + AFTER_START * 60e3) return;
      const key = m.id + '@' + m.date + 'T' + m.time;
      if (seen[key] && seen[key].v === 'dismissed') return;
      out.push({ m, start, key, fresh: !seen[key] });
    });
    return out.sort((a, b) => a.start - b.start);
  }

  // ---------------------------------------------------------------- sound and browser notifications
  let ac = null;
  function chime() {
    if (!prefs().sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      [[880, 0], [1318.5, 0.16]].forEach(([f, d]) => {
        const o = ac.createOscillator(); const g = ac.createGain(); const t = ac.currentTime + d;
        o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.55);
      });
    } catch {}
  }
  const canNotify = () => 'Notification' in window;
  /** A browser notification while the OS tab is in the background. Skipped when this device gets the same
      alert as a push (app/push.js), so it does not show twice; both use the same tag anyway. */
  function desktop(title, body, tag, onclick, cat) {
    if (!canNotify() || Notification.permission !== 'granted' || !document.hidden) return;
    if (cat && window.HHOS_PUSH && window.HHOS_PUSH.covers(cat)) return;
    try { const n = new Notification(title, { body, tag, icon: 'icons/icon-192.png' }); n.onclick = () => { window.focus(); n.close(); if (onclick) onclick(); }; } catch {}
  }
  async function askDesktop() { if (!canNotify()) return 'unsupported'; try { return await Notification.requestPermission(); } catch { return Notification.permission; } }

  // ---------------------------------------------------------------- pop-up cards
  function css() {
    if (document.getElementById('rmd-css')) return;
    const s = document.createElement('style'); s.id = 'rmd-css';
    s.textContent = `
.rmd-stack{position:fixed;top:68px;right:20px;z-index:120;display:flex;flex-direction:column;gap:10px;width:min(360px,calc(100vw - 24px));pointer-events:none}
.rmd-card{pointer-events:auto;background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow),0 0 0 1px rgba(0,0,0,.02);padding:14px 14px 12px;display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:4px 12px;animation:rmdin .28s cubic-bezier(.2,.8,.2,1)}
@keyframes rmdin{from{opacity:0;transform:translateY(-8px) scale(.98)}}
@media (prefers-reduced-motion:reduce){.rmd-card{animation:none}}
.rmd-ic{grid-row:1/3;width:36px;height:36px;border-radius:11px;display:grid;place-items:center;background:var(--brass-soft);color:var(--brass)}
.rmd-card.mtg .rmd-ic{background:var(--accent-soft);color:var(--accent)}
.rmd-kick{font-size:12px;font-weight:650;color:var(--brass);display:flex;gap:6px;align-items:center;min-width:0}
.rmd-card.mtg .rmd-kick{color:var(--accent)}
.rmd-card.late .rmd-kick{color:var(--bad)}
.rmd-kick span{color:var(--muted);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rmd-x{all:unset;cursor:pointer;grid-row:1;grid-column:3;color:var(--muted);width:24px;height:24px;display:grid;place-items:center;border-radius:6px;margin:-4px -4px 0 0}
.rmd-x:hover,.rmd-x:focus-visible{background:var(--panel2);color:var(--ink)}
.rmd-ti{grid-column:2/4;font-size:15px;font-weight:650;line-height:1.35;overflow-wrap:anywhere;word-break:keep-all}
.rmd-sub{grid-column:2/4;display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--muted);margin-top:2px}
.rmd-bt{grid-column:2/4;display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.rmd-more{position:relative}
@media (max-width:600px){.rmd-stack{top:auto;bottom:calc(84px + env(safe-area-inset-bottom));right:12px;left:12px;width:auto}}
.rmd-list{display:flex;flex-direction:column;gap:14px}
.rmd-quick{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px;box-shadow:var(--lift)}
.rmd-quick input[type=text]{width:100%;border:0;background:transparent;font:inherit;font-size:15px;padding:4px 2px;color:var(--ink)}
.rmd-quick input[type=text]:focus{outline:none}
.rmd-quick .row2{display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap}
.rmd-quick .row2 input{width:auto;flex:1 1 120px;min-width:0;min-height:34px;padding:4px 8px;font-size:13.5px;border:1px solid var(--line-2);border-radius:8px;background:var(--panel);color:var(--ink)}
.rmd-quick .row2 .sp{flex:1}
.rmd-quick .hint{font-size:12px;color:var(--muted);margin-top:6px;min-height:16px}
.rmd-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.rmd-chips button{all:unset;cursor:pointer;font-size:12.5px;padding:5px 10px;border-radius:999px;background:var(--panel2);border:1px solid var(--line);color:var(--ink)}
.rmd-chips button:hover,.rmd-chips button:focus-visible{border-color:var(--accent);color:var(--accent)}
.rmd-grp h4{margin:0 0 6px;font-size:12px;font-weight:650;color:var(--muted)}
.rmd-row{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:10px;align-items:start;padding:10px 12px;background:var(--panel);border:1px solid var(--line);border-radius:12px;margin-bottom:6px}
.rmd-row .ck{all:unset;cursor:pointer;width:18px;height:18px;border-radius:50%;border:1.5px solid var(--line-2);margin-top:1px;display:grid;place-items:center;color:transparent}
.rmd-row .ck:hover,.rmd-row .ck:focus-visible{border-color:var(--ok);color:var(--ok)}
.rmd-row.done .ck{background:var(--ok);border-color:var(--ok);color:#fff}
.rmd-row .tx{font-size:14px;line-height:1.4;overflow-wrap:anywhere;word-break:keep-all}
.rmd-row.done .tx{color:var(--muted);text-decoration:line-through}
.rmd-row .wh{font-size:12px;color:var(--muted);margin-top:2px;font-variant-numeric:tabular-nums}
.rmd-row.late .wh{color:var(--bad);font-weight:600}
.rmd-row .lk{all:unset;cursor:pointer;color:var(--accent);font-size:12px;font-weight:600;margin-left:6px}
.rmd-row .rm{all:unset;cursor:pointer;color:var(--muted);width:24px;height:24px;display:grid;place-items:center;border-radius:6px}
.rmd-row .rm:hover,.rmd-row .rm:focus-visible{background:var(--panel2);color:var(--bad)}
.rmd-empty{font-size:13.5px;color:var(--muted);text-align:center;padding:18px 8px}
.rmd-note{font-size:12.5px;color:var(--muted);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rmd-note button{all:unset;cursor:pointer;color:var(--accent);font-weight:600}
.rmd-set{display:flex;flex-direction:column;gap:10px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.rmd-set h3{margin:0;font-size:14px}
.rmd-set label.ln{display:flex;align-items:center;gap:10px;font-size:14px}
.rmd-set label.ln input[type=checkbox]{width:16px;height:16px}
.rmd-set select{width:auto;min-height:32px;padding:2px 8px;font-size:13.5px}
.rmd-set label.ln{white-space:nowrap;flex-wrap:wrap}
.rmd-set p{margin:0;font-size:12.5px;color:var(--muted)}
`;
    document.head.appendChild(s);
  }
  const BELL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
  const CLOCK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  const CHECK = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>';

  function stack() {
    let s = document.querySelector('.rmd-stack');
    if (!s) { s = document.createElement('div'); s.className = 'rmd-stack'; s.setAttribute('role', 'region'); s.setAttribute('aria-live', 'polite'); s.setAttribute('aria-label', tr('Reminders', '알림')); document.body.appendChild(s); }
    return s;
  }
  function minsText(ms) {
    const m = Math.round(ms / 60e3);
    if (m <= 0 && m > -1) return tr('Starting now', '지금 시작');
    if (m > 0) return tr('Starts in ' + m + ' min', m + '분 후 시작');
    return tr('Started ' + -m + ' min ago', -m + '분 전 시작');
  }
  function reminderCard(r, now) {
    const late = now - atOf(r) > 5 * 60e3;
    const task = r.taskId && S().get('tasks', r.taskId); const mtg = r.meetingId && S().get('meetings', r.meetingId);
    return `<div class="rmd-card${late ? ' late' : ''}" data-r="${e(r.id)}" role="alert"><div class="rmd-ic">${BELL}</div>
      <div class="rmd-kick">${e(late ? tr('Missed reminder', '놓친 알림') : tr('Reminder', '알림'))}<span>· ${e(late ? label(r.date, r.time) : timeLabel(r.time))}</span></div>
      <button class="rmd-x" data-snz="60" aria-label="${e(tr('Remind me in 1 hour', '1시간 뒤 다시 알림'))}" title="${e(tr('Remind me in 1 hour', '1시간 뒤 다시 알림'))}">${X}</button>
      <div class="rmd-ti">${e(r.text)}</div>
      <div class="rmd-bt"><button class="btn sm primary" data-done>${e(tr('Done', '완료'))}</button><button class="btn sm" data-snz="10">${e(tr('10 min later', '10분 뒤'))}</button><button class="btn sm" data-snz="60">${e(tr('1 hour later', '1시간 뒤'))}</button>${task ? `<button class="btn sm ghost" data-task="${e(task.id)}">${e(tr('Open task', '작업 열기'))}</button>` : mtg ? `<button class="btn sm ghost" data-mtg="${e(mtg.id)}">${e(tr('Open meeting', '회의 열기'))}</button>` : ''}</div></div>`;
  }
  function meetingCard(a, now) {
    const m = a.m; const people = (m.attendees || []).slice(0, 5);
    return `<div class="rmd-card mtg" data-mk="${e(a.key)}" role="alert"><div class="rmd-ic">${U().icon('calendar', 18)}</div>
      <div class="rmd-kick">${e(minsText(a.start - now))}<span>· ${e(timeLabel(m.time))}</span></div>
      <button class="rmd-x" data-mdis aria-label="${e(tr('Dismiss', '닫기'))}" title="${e(tr('Dismiss', '닫기'))}">${X}</button>
      <div class="rmd-ti">${e(m.title || tr('Meeting', '회의'))}</div>
      <div class="rmd-sub"><span class="avs">${people.map((p) => U().avatar(p)).join('')}</span>${m.place ? `<span>${e(m.place)}</span>` : ''}</div>
      <div class="rmd-bt"><button class="btn sm primary" data-mopen="${e(m.id)}">${e(tr('Open meeting', '회의 열기'))}</button><button class="btn sm" data-mdis>${e(tr('Dismiss', '닫기'))}</button></div></div>`;
  }
  let lastHtml = '';
  function draw(now) {
    css();
    const rs = due(now).slice(0, 4); const ms = meetingAlerts(now).slice(0, 3);
    const html = ms.map((a) => meetingCard(a, now)).join('') + rs.map((r) => reminderCard(r, now)).join('');
    const st = stack();
    if (html === lastHtml && st.childElementCount) return;
    lastHtml = html; st.innerHTML = html;
    st.querySelectorAll('[data-r]').forEach((c) => {
      const id = c.dataset.r;
      c.querySelector('[data-done]').onclick = () => { done(id); U().toast(tr('Reminder done', '알림을 완료했습니다')); };
      c.querySelectorAll('[data-snz]').forEach((b) => (b.onclick = () => { const n = +b.dataset.snz; snooze(id, n); U().toast(n >= 60 ? tr('I will remind you again in 1 hour', '1시간 뒤에 다시 알려 드릴게요') : tr('I will remind you again in ' + n + ' min', n + '분 뒤에 다시 알려 드릴게요')); }));
      const t = c.querySelector('[data-task]'); if (t) t.onclick = () => U().openLink({ coll: 'tasks', id: t.dataset.task });
      const mt = c.querySelector('[data-mtg]'); if (mt) mt.onclick = () => U().go('meetings/' + mt.dataset.mtg);
    });
    st.querySelectorAll('[data-mk]').forEach((c) => {
      const key = c.dataset.mk;
      c.querySelectorAll('[data-mdis]').forEach((b) => (b.onclick = () => { markMtg(key, { v: 'dismissed', at: Date.now() }); tick(); }));
      c.querySelector('[data-mopen]').onclick = (ev) => { markMtg(key, { v: 'dismissed', at: Date.now() }); U().go('meetings/' + ev.currentTarget.dataset.mopen); tick(); };
    });
  }

  // ---------------------------------------------------------------- the clock
  function tick() {
    if (!H() || !H().store || !me()) return;
    const now = Date.now();
    let rang = false;
    due(now).forEach((r) => {
      if (r.firedAt) return;
      rang = true; S().put(COLL, { id: r.id, firedAt: new Date(now).toISOString() });
      desktop(tr('Reminder', '알림') + ' · ' + timeLabel(r.time), r.text, 'rmd-' + r.id, null, 'reminders');
    });
    meetingAlerts(now).forEach((a) => {
      if (!a.fresh) return;
      rang = true; markMtg(a.key, { v: 'shown', at: now });
      desktop(a.m.title || tr('Meeting', '회의'), minsText(a.start - now) + ' · ' + timeLabel(a.m.time), 'mtg-' + a.key, () => U().go('meetings/' + a.m.id), 'meetings');
    });
    if (rang) chime();
    draw(now);
    badge();
    subs.forEach((fn) => { try { fn(); } catch {} });
  }
  const subs = new Set();
  function badge() {
    const n = due().length;
    document.title = document.title.replace(/^\(\d+\) /, '');
    if (n && document.hidden) document.title = '(' + n + ') ' + document.title;
  }
  function start() {
    if (!H() || !H().store || !me()) return setTimeout(start, 500);
    when().then(() => {
      tick(); setInterval(tick, 15e3);
      S().on(COLL, () => setTimeout(tick, 0)); S().on('meetings', () => setTimeout(tick, 0));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) badge(); tick(); });
      // The audio context can only start after a click or key press.
      const wake = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch {} window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); };
      window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake);
    });
  }

  // ---------------------------------------------------------------- the list and quick add (assistant panel, Reminders tab)
  /** Draws "add a reminder" and my reminders into el. Returns an unmount function. */
  function mountList(el, opts) {
    css(); opts = opts || {};
    let showDone = false; const draft = { text: opts.text || '', date: '', time: '', touched: false };
    const chips = () => {
      const n = W.kstParts(); const h = n.h;
      const list = [[tr('In 30 min', '30분 뒤'), W.plusMinutes(new Date(), 30)], [tr('In 1 hour', '1시간 뒤'), W.plusMinutes(new Date(), 60)]];
      if (h < 14) list.push([tr('3 PM today', '오늘 오후 3시'), { date: n.date, time: '15:00' }]);
      else if (h < 17) list.push([tr('6 PM today', '오늘 오후 6시'), { date: n.date, time: '18:00' }]);
      list.push([tr('Tomorrow 9 AM', '내일 오전 9시'), { date: W.addDays(n.date, 1), time: '09:00' }]);
      return list;
    };
    function rows() {
      const now = Date.now(); const all = mine();
      const openRows = all.filter((r) => r.status !== 'done').sort((a, b) => atOf(a) - atOf(b));
      const doneRows = all.filter((r) => r.status === 'done').sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || ''))).slice(0, 10);
      const n = W.kstParts(); const tom = W.addDays(n.date, 1);
      const groups = [[tr('Now', '지금'), openRows.filter((r) => atOf(r) <= now)], [tr('Today', '오늘'), openRows.filter((r) => atOf(r) > now && r.date === n.date)], [tr('Tomorrow', '내일'), openRows.filter((r) => atOf(r) > now && r.date === tom)], [tr('Later', '이후'), openRows.filter((r) => atOf(r) > now && r.date > tom)]];
      const row = (r, isDone) => {
        const late = !isDone && atOf(r) <= now; const task = r.taskId && S().get('tasks', r.taskId); const mtg = r.meetingId && S().get('meetings', r.meetingId);
        const snoozed = !isDone && r.snoozedUntil && Date.parse(r.snoozedUntil) > now;
        return `<div class="rmd-row${isDone ? ' done' : ''}${late && !snoozed ? ' late' : ''}" data-row="${e(r.id)}"><button class="ck" data-ck aria-label="${e(isDone ? tr('Mark not done', '완료 취소') : tr('Mark done', '완료로 표시'))}">${CHECK}</button><div><div class="tx">${e(r.text)}</div><div class="wh">${e(label(r.date, r.time))}${snoozed ? e(tr(' · snoozed', ' · 잠시 미룸')) : ''}${task ? `<button class="lk" data-task="${e(task.id)}">${e(tr('Task', '작업'))}</button>` : ''}${mtg ? `<button class="lk" data-mtg="${e(mtg.id)}">${e(tr('Meeting', '회의'))}</button>` : ''}</div></div><button class="rm" data-rm aria-label="${e(tr('Delete reminder', '알림 삭제'))}" title="${e(tr('Delete', '삭제'))}">${X}</button></div>`;
      };
      const body = groups.filter((g) => g[1].length).map(([h, list]) => `<div class="rmd-grp"><h4>${e(h)}</h4>${list.map((r) => row(r, false)).join('')}</div>`).join('');
      return (body || `<div class="rmd-empty">${e(tr('No reminders yet. Type one above, or tell your assistant "remind me at 3 PM to call Dr. Kim".', '아직 알림이 없습니다. 위에 입력하거나 비서에게 "오후 3시에 김 원장님께 전화하라고 알려 줘"라고 말해 보세요.'))}</div>`) +
        (doneRows.length ? `<div class="rmd-grp"><h4><button class="lk" data-showdone style="all:unset;cursor:pointer">${e(showDone ? tr('Hide done', '완료 숨기기') : tr('Done (' + doneRows.length + ')', '완료 (' + doneRows.length + ')'))}</button></h4>${showDone ? doneRows.map((r) => row(r, true)).join('') : ''}</div>` : '');
    }
    function noteHtml() {
      if (!canNotify()) return '';
      if (Notification.permission === 'granted') return '';
      if (Notification.permission === 'denied') return `<div class="rmd-note">${e(tr('Browser notifications are blocked for this site, so alerts show only inside the OS tab.', '이 사이트의 브라우저 알림이 차단되어 있어, 알림은 OS 탭 안에서만 보입니다.'))}</div>`;
      return `<div class="rmd-note"><span>${e(tr('Alerts pop up while the OS is open. Get them in other tabs too?', 'OS가 열려 있으면 알림이 뜹니다. 다른 탭을 보고 있을 때도 받을까요?'))}</span><button data-perm>${e(tr('Turn on', '켜기'))}</button></div>`;
    }
    function hint() {
      if (!draft.text.trim()) return '';
      if (!draft.date) return tr('Add a time, for example "at 3 PM" or "tomorrow 9 AM".', '"오후 3시"나 "내일 오전 9시"처럼 시간을 넣어 주세요.');
      return tr('Reminds you ', '알림: ') + label(draft.date, draft.time);
    }
    function draw() {
      if (!W) return;
      el.innerHTML = `<div class="rmd-list"><form class="rmd-quick" autocomplete="off"><input type="text" name="what" maxlength="200" value="${e(draft.text)}" placeholder="${e(tr('Remind me to… (try "call Dr. Kim at 3 PM")', '무엇을 알려 드릴까요? (예: 오후 3시 김 원장님 전화)'))}" aria-label="${e(tr('What to remind you about', '알림 내용'))}">
        <div class="rmd-chips">${chips().map(([l, v], i) => `<button type="button" data-chip="${i}">${e(l)}</button>`).join('')}</div>
        <div class="row2"><input type="date" name="date" value="${e(draft.date)}" aria-label="${e(tr('Day', '날짜'))}"><input type="time" name="time" value="${e(draft.time)}" step="300" aria-label="${e(tr('Time', '시간'))}"><span class="sp"></span><button class="btn sm primary" type="submit">${e(tr('Add reminder', '알림 추가'))}</button></div>
        <div class="hint" aria-live="polite">${e(hint())}</div></form>${noteHtml()}<div data-rows>${rows()}</div></div>`;
      const f = el.querySelector('form'); const what = f.querySelector('[name=what]'); const di = f.querySelector('[name=date]'); const ti = f.querySelector('[name=time]'); const hi = f.querySelector('.hint');
      const sync = () => { hi.textContent = hint(); };
      what.oninput = () => {
        draft.text = what.value;
        if (!draft.touched) { const p = W.parseWhen(what.value); if (p) { draft.date = p.date; draft.time = p.time; } else { draft.date = ''; draft.time = ''; } di.value = draft.date; ti.value = draft.time; }
        sync();
      };
      di.onchange = () => { draft.date = di.value; draft.touched = true; if (!draft.time) { draft.time = '09:00'; ti.value = '09:00'; } sync(); };
      ti.onchange = () => { draft.time = ti.value; draft.touched = true; if (!draft.date) { draft.date = W.kstParts().date; di.value = draft.date; } sync(); };
      const list = chips();
      f.querySelectorAll('[data-chip]').forEach((b) => (b.onclick = () => { const v = list[+b.dataset.chip][1]; Object.assign(draft, { date: v.date, time: v.time, touched: true }); di.value = v.date; ti.value = v.time; sync(); what.focus(); }));
      f.onsubmit = (ev) => {
        ev.preventDefault();
        const p = !draft.touched && W.parseWhen(draft.text);
        const text = (p && p.title) || draft.text.trim();
        if (!text) { what.focus(); return; }
        if (!draft.date) { hi.textContent = tr('Pick a time first.', '먼저 시간을 고르세요.'); return; }
        const r = add({ text, date: draft.date, time: draft.time || '09:00', source: 'manual', taskId: opts.taskId, meetingId: opts.meetingId });
        if (r) { U().toast(tr('Reminder set for ', '알림 설정: ') + label(r.date, r.time)); Object.assign(draft, { text: '', date: '', time: '', touched: false }); opts.taskId = opts.meetingId = undefined; draw(); el.querySelector('[name=what]').focus(); }
      };
      const perm = el.querySelector('[data-perm]'); if (perm) perm.onclick = async () => { await askDesktop(); draw(); };
      bindRows();
    }
    function bindRows() {
      el.querySelectorAll('[data-row]').forEach((rw) => {
        const id = rw.dataset.row; const r = S().get(COLL, id); if (!r) return;
        rw.querySelector('[data-ck]').onclick = () => (r.status === 'done' ? reopen(id) : done(id));
        rw.querySelector('[data-rm]').onclick = () => remove(id);
        const t = rw.querySelector('[data-task]'); if (t) t.onclick = () => { if (opts.onLeave) opts.onLeave(); U().openLink({ coll: 'tasks', id: t.dataset.task }); };
        const m = rw.querySelector('[data-mtg]'); if (m) m.onclick = () => { if (opts.onLeave) opts.onLeave(); U().go('meetings/' + m.dataset.mtg); };
      });
      const sd = el.querySelector('[data-showdone]'); if (sd) sd.onclick = () => { showDone = !showDone; redrawRows(); };
    }
    function redrawRows() { const box = el.querySelector('[data-rows]'); if (box) { box.innerHTML = rows(); bindRows(); } }
    when().then(draw);
    const off = S().on(COLL, redrawRows); const iv = setInterval(redrawRows, 30e3);
    return () => { off(); clearInterval(iv); };
  }

  /** Alert settings, drawn inside Settings > My assistant. */
  function mountSettings(el) {
    if (!el) return; css();
    const draw = () => {
      const p = prefs(); const perm = canNotify() ? Notification.permission : 'unsupported';
      el.innerHTML = `<div class="rmd-set"><h3>${e(tr('Reminders and meeting alerts', '알림과 회의 알림'))}</h3>
        <label class="ln"><input type="checkbox" data-p="meetings"${p.meetings ? ' checked' : ''}> ${e(tr('Pop up before meetings I am invited to', '초대받은 회의 전에 알림 띄우기'))}</label>
        <label class="ln">${e(tr('How early', '얼마나 먼저'))} <select data-lead>${[5, 10, 15, 30].map((n) => `<option value="${n}"${+p.lead === n ? ' selected' : ''}>${e(tr(n + ' minutes before', n + '분 전'))}</option>`).join('')}</select></label>
        <label class="ln"><input type="checkbox" data-p="sound"${p.sound ? ' checked' : ''}> ${e(tr('Play a soft chime', '부드러운 알림음 재생'))}</label>
        ${window.HHOS_PUSH ? '' : `<label class="ln">${e(tr('Browser notifications', '브라우저 알림'))}: <b>${e(perm === 'granted' ? tr('On', '켜짐') : perm === 'denied' ? tr('Blocked in this browser', '이 브라우저에서 차단됨') : perm === 'unsupported' ? tr('Not supported here', '지원 안 됨') : tr('Off', '꺼짐'))}</b>${perm === 'default' ? ` <button type="button" class="btn sm" data-perm>${e(tr('Turn on', '켜기'))}</button>` : ''}</label>`}
        <p>${e(tr('These pop-ups show while the OS is open. To get reminders and meetings on your phone or computer when the OS is closed, turn on phone and computer notifications above.', '이 팝업은 OS가 열려 있을 때 보입니다. OS를 닫아 두어도 휴대폰이나 컴퓨터로 알림과 회의를 받으려면 위에서 휴대폰과 컴퓨터 알림을 켜세요.'))}</p></div>`;
      el.querySelectorAll('[data-p]').forEach((c) => (c.onchange = () => { setPrefs({ [c.dataset.p]: c.checked }); tick(); }));
      el.querySelector('[data-lead]').onchange = (ev) => { setPrefs({ lead: +ev.target.value }); tick(); };
      const b = el.querySelector('[data-perm]'); if (b) b.onclick = async () => { await askDesktop(); draw(); };
    };
    draw();
  }

  window.HHOS_REMIND = {
    add, done, snooze, remove, update, mine, open, due, prefs, setPrefs, askDesktop, mountList, mountSettings, label, when, tick,
    count: () => due().length, upcoming: () => open().filter((r) => atOf(r) > Date.now()).length,
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
  };
  start();
})();
