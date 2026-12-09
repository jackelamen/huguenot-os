/* Huguenot OS · push notification rules, pure logic (no Deno, no network). Shared by the `push` edge
   function and the browser (app/push.js reads CATS and DEFAULT_PREFS), tested in qa/push.test.mjs.

   What gets pushed, and to whom:
   - Every in-app notification (records coll `notifications`) goes to its `to` person only, on the devices
     that person turned on. The database pings the function on each new row (supabase/migrations/2026-12-09-push.sql).
   - Reminders go to their own person when their time comes (also after a snooze).
   - Meetings go to each invitee (meetings.attendees) `lead` minutes before the start (default 10).
   Per person settings live in records coll `push_prefs` (id = person id): categories, quiet hours, days off. */

export const CATS = [
  { k: 'reminders', en: 'My reminders', ko: '내 알림', hintEn: 'When a reminder you set comes due', hintKo: '내가 설정한 알림 시간이 되면' },
  { k: 'meetings', en: 'Meetings', ko: '회의', hintEn: 'Before a meeting you are invited to starts', hintKo: '초대받은 회의가 시작되기 전에' },
  { k: 'tasks', en: 'Tasks given to me', ko: '나에게 온 작업', hintEn: 'Assigned to you, asked to take one, accepted or declined', hintKo: '작업 배정, 맡아 달라는 요청, 수락과 거절' },
  { k: 'mentions', en: 'Mentions and replies', ko: '멘션과 답글', hintEn: 'Someone mentions you, comments on your work or replies in your thread', hintKo: '누군가 나를 언급하거나, 내 작업에 댓글을 달거나, 내 스레드에 답할 때' },
  { k: 'requests', en: 'Assistant requests', ko: '비서 요청', hintEn: 'A teammate\'s assistant asks you something, or answers you', hintKo: '동료의 비서가 묻거나 답할 때' },
  { k: 'briefing', en: 'Today\'s focus', ko: '오늘의 핵심', hintEn: 'Workdays at 7:50 AM', hintKo: '평일 오전 7:50' },
  { k: 'updates', en: 'Other updates', ko: '기타 소식', hintEn: 'Changes to your work, checklists, AI suggestions', hintKo: '내 작업 변경, 체크리스트, AI 제안' },
];
export const DEFAULT_PREFS = {
  on: true,
  cats: Object.fromEntries(CATS.map((c) => [c.k, true])),
  quiet: { on: true, from: '22:00', to: '07:00' }, // KST. Reminders and meetings still come: the person chose that time.
  away: true, // pause on my days off (all-day time off in the calendar), except my own reminders
  lead: 10, // minutes before a meeting
};
export function prefsOf(row) {
  const r = row || {};
  return {
    on: r.on !== false,
    cats: Object.assign({}, DEFAULT_PREFS.cats, r.cats || {}),
    quiet: Object.assign({}, DEFAULT_PREFS.quiet, r.quiet || {}),
    away: r.away !== false,
    lead: [5, 10, 15, 30].includes(+r.lead) ? +r.lead : DEFAULT_PREFS.lead,
  };
}

// ---------------------------------------------------------------- time (Korea has no daylight saving)
export function kstNow(ms) {
  const k = new Date((ms == null ? Date.now() : ms) + 9 * 3600e3).toISOString();
  return { date: k.slice(0, 10), time: k.slice(11, 16), min: +k.slice(11, 13) * 60 + +k.slice(14, 16) };
}
export const atMs = (date, time) => Date.parse(String(date) + 'T' + String(time || '09:00') + ':00+09:00');
const mins = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
export function inQuiet(prefs, ms) {
  const q = prefs.quiet; if (!q || !q.on) return false;
  const now = kstNow(ms).min; const a = mins(q.from); const b = mins(q.to);
  if (a === b) return false;
  return a < b ? now >= a && now < b : now >= a || now < b;
}
const overlaps = (a, d) => a.start && a.start <= d && (a.end || a.start) >= d;
/** All-day time off today (half days do not count). */
export function awayToday(person, away, ms) {
  const d = kstNow(ms).date;
  return (away || []).some((a) => a.person === person && overlaps(a, d) && !a.half && a.kind !== 'half');
}

// ---------------------------------------------------------------- what kind of notification
export function categoryOf(n) {
  const t = n && n.type; const l = (n && n.link) || {};
  if (l.coll === 'ai_briefings') return 'briefing';
  if (t === 'assigned' || t === 'proposal' || t === 'accepted' || t === 'declined') return 'tasks';
  if (t === 'mention' || t === 'comment') return 'mentions';
  if (t === 'request') return 'requests';
  return 'updates';
}
/** May this person be pushed now? why: '' when yes, else the reason (logged). */
export function blocked(prefs, cat, ctx) {
  const c = ctx || {};
  if (!prefs.on) return 'off';
  if (prefs.cats[cat] === false) return 'category';
  if (cat === 'reminders') return '';
  if (prefs.away && c.away) return 'away';
  if (cat === 'meetings') return '';
  if (inQuiet(prefs, c.now)) return 'quiet';
  return '';
}

// ---------------------------------------------------------------- the message
const TITLES = {
  tasks: ['Task', '작업'], mentions: ['Mention', '멘션'], requests: ['Assistant request', '비서 요청'],
  briefing: ['Today\'s focus', '오늘의 핵심'], updates: ['Huguenot OS', 'Huguenot OS'],
};
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
/** Where a click goes: the hash route the app opens, plus the link object so the app can open a task. */
export function hrefOf(link) {
  const l = link || {};
  if (l.href) return String(l.href).replace(/^#\/?/, '');
  if (l.coll === 'tasks' && l.id) return 'tasks';
  return 'inbox';
}
/** Payload for one in-app notification, in the device's language. */
export function fromNotification(n, lang) {
  const ko = lang === 'ko'; const cat = categoryOf(n);
  let body = ko && n.textKo ? n.textKo : n.text || '';
  if (cat === 'briefing') body = body.replace(/^(Your morning briefing is ready|오늘 아침 브리핑)\s*:\s*/, '');
  const link = n.link && typeof n.link === 'object' ? { coll: n.link.coll || '', id: n.link.id || '', href: n.link.href || '' } : null;
  return { title: TITLES[cat][ko ? 1 : 0], body: clip(body, 180), tag: 'n-' + n.id, cat, nid: n.id, link, href: hrefOf(link) };
}
const clock = (time, ko) => { const [h, m] = String(time || '09:00').split(':').map(Number); const mm = String(m).padStart(2, '0'); return ko ? `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${mm}` : `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`; };
export function fromReminder(r, lang) {
  const ko = lang === 'ko';
  return { title: (ko ? '알림' : 'Reminder') + ' · ' + clock(r.time, ko), body: clip(r.text, 180), tag: 'rmd-' + r.id, cat: 'reminders', rid: r.id,
    link: r.taskId ? { coll: 'tasks', id: r.taskId, href: '' } : { reminders: true, href: '' }, href: r.taskId ? 'tasks' : 'home', requireInteraction: true };
}
export function fromMeeting(m, startMs, nowMs, lang) {
  const ko = lang === 'ko'; const left = Math.max(1, Math.round((startMs - nowMs) / 60e3));
  const where = m.place ? ' · ' + clip(m.place, 40) : '';
  return { title: clip(m.title || (ko ? '회의' : 'Meeting'), 80), body: (ko ? `${left}분 뒤 시작 · ${clock(m.time, ko)}` : `Starts in ${left} min · ${clock(m.time, ko)}`) + where,
    tag: 'mtg-' + m.id + '@' + m.date + 'T' + m.time, cat: 'meetings', link: { coll: 'meetings', id: m.id, href: 'meetings/' + m.id }, href: 'meetings/' + m.id, requireInteraction: true };
}

// ---------------------------------------------------------------- what is due now (pg_cron every minute)
const WINDOW = 10 * 60e3; // never push a reminder more than 10 minutes late (no flood after an outage)
/** Reminders whose time came in the last 10 minutes, not done, not already shown by an open OS tab. */
export function dueReminders(rows, nowMs) {
  const out = [];
  (rows || []).forEach((r) => {
    if (!r || r.status === 'done' || !r.person || !r.date) return;
    const base = atMs(r.date, r.time); if (isNaN(base)) return;
    const snz = r.snoozedUntil ? Date.parse(r.snoozedUntil) : NaN;
    const at = !isNaN(snz) && snz > base ? snz : base;
    if (at > nowMs || at <= nowMs - WINDOW) return;
    if (r.firedAt && Date.parse(r.firedAt) >= at - 1000) return; // a tab already popped it up
    out.push({ r, key: 'r:' + r.id + ':' + new Date(at).toISOString() });
  });
  return out;
}
/** [{ m, person, start, key }] for invitees whose alert time has come and the meeting has not started. */
export function dueMeetings(meetings, nowMs, leadOf) {
  const out = [];
  (meetings || []).forEach((m) => {
    if (!m || !m.date || !m.time || m.cancelled) return;
    const start = atMs(m.date, m.time); if (isNaN(start) || start <= nowMs || start - nowMs > 31 * 60e3) return;
    Array.from(new Set(m.attendees || [])).forEach((p) => {
      if (!p) return; const lead = (leadOf ? leadOf(p) : 10) * 60e3;
      if (nowMs >= start - lead) out.push({ m, person: p, start, key: 'm:' + m.id + '@' + m.date + 'T' + m.time + ':' + p });
    });
  });
  return out;
}
