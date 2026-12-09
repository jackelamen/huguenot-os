/* Google Calendar sync: which OS records become which Google Calendar events. Pure, no I/O, so it is
   tested in qa/gcal.test.mjs and shared by supabase/functions/calendar-sync.

   Two calendars live in the company Google account (huguenothealthcare@gmail.com), made by the Apps Script:
     company   "Huguenot OS": meetings, company days and time off. Shared read-only with each member who
               turns on "Show the company calendar" (Settings > Google Calendar).
     personal  "Huguenot OS · 개인 알림": private reminders and scheduled tasks (tasks with a start time). Never
               shared; each one invites only its owner (the task's assignee).
   A meeting invites each attendee who turned on "Invite me to my meetings", so it lands on their own
   Google Calendar with Google's own pop-up and phone notification.

   Company switches: ai_settings 'calendar' { enabled, meetings, events, away, reminders, tasks, lang 'ko'|'en', appUrl }.
   Personal switches: gcal_prefs row with id = person id { person, email, invites, reminders, tasks, share }, each
   person edits their own. Invites only ever go to one of that person's own sign-in addresses (public.members),
   so a wrong or forged row can never send someone's meetings to another inbox.
   Item keys are stable ('m_<id>', 'e_<id>', 'a_<id>', 'r_<id>', 't_<id>', 'k_<id>' for a scheduled task) and every item carries a hash, so
   the script only touches events that changed. */

export const TZ = 'Asia/Seoul';
export const WINDOW = { pastDays: 30, futureDays: 365 };
export const NAMES = { company: 'Huguenot OS', personal: 'Huguenot OS · 개인 알림' };
export const DEFAULTS = { enabled: false, meetings: true, events: true, away: true, reminders: true, tasks: true, lang: 'ko', appUrl: 'https://huguenot-os.vercel.app' };
const AWAY = { vacation: ['Vacation', '연차'], half: ['Half day', '반차'], sick: ['Sick leave', '병가'], trip: ['Business trip', '출장'], training: ['Training', '교육'], personal: ['Personal', '개인 사유'], other: ['Away', '부재'] };

export function settingsOf(row) {
  const s = Object.assign({}, DEFAULTS, row || {});
  if (s.lang !== 'en') s.lang = 'ko';
  if (!/^https:\/\/[^\s"'<>]+$/.test(String(s.appUrl || ''))) s.appUrl = DEFAULTS.appUrl;
  s.appUrl = String(s.appUrl).replace(/\/+$/, '');
  return s;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i;
export const isDate = (d) => DATE.test(String(d || '')) && !Number.isNaN(Date.parse(d + 'T00:00:00Z'));
export const isTime = (t) => TIME.test(String(t || ''));

export function addDays(date, n) { return new Date(Date.parse(date + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
/** "2026-12-09" + "15:00" + minutes, as a local (KST) date-time string with no offset. */
export function addMinutes(date, time, min) {
  const d = new Date(Date.parse(date + 'T' + time + ':00Z') + min * 60e3).toISOString();
  return d.slice(0, 10) + 'T' + d.slice(11, 16) + ':00';
}
function minutesBetween(a, b) { const [ah, am] = a.split(':').map(Number); const [bh, bm] = b.split(':').map(Number); return bh * 60 + bm - (ah * 60 + am); }

/** Short stable hash (FNV-1a, 32 bit, hex) of a JSON value. */
export function hash(v) {
  const s = JSON.stringify(v); let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

const clip = (s, n) => { s = String(s == null ? '' : s).replace(/\r/g, '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

/** Address and switches for each person who turned something on. The address is the one they picked if it
    is one of their own sign-in addresses, else their first active sign-in address. */
export function contactsOf(prefs, members) {
  const out = {};
  (prefs || []).forEach((g) => {
    if (!g || !g.id || g.person !== g.id || !(g.invites || g.reminders || g.share || g.tasks)) return;
    const mine = (members || []).filter((x) => x.person_id === g.id && x.active).map((x) => String(x.email || '').toLowerCase()).filter((x) => EMAIL.test(x));
    if (!mine.length) return; // only active members get anything
    const want = String(g.email || '').trim().toLowerCase();
    out[g.id] = { email: mine.includes(want) ? want : mine[0], invites: !!g.invites, reminders: !!g.reminders, share: !!g.share, tasks: !!g.tasks };
  });
  return out;
}

// The team list the browser falls back to while the people collection is empty (app/core.js DEFAULT_PEOPLE).
const DEFAULT_PEOPLE = [{ id: 'gscho', name: 'Gwangsu Cho', ko: '조광수' }, { id: 'jwsong', name: 'Jungwoo Song', ko: '송정우' }, { id: 'sklee', name: 'Sunkyung Lee', ko: '이선경' }, { id: 'cspark', name: 'Changsoo Park', ko: '박창수' }, { id: 'jack', name: 'Jack' }];
function nameOf(people, id, lang) {
  const p = ((people && people.length ? people : DEFAULT_PEOPLE)).find((x) => x.id === id);
  if (!p) return id || '';
  return lang === 'ko' ? p.ko || p.name || id : p.name || p.ko || id;
}

/**
 * Everything that should be on Google Calendar now.
 * rows: { meetings, cal_events, cal_away, reminders, tasks, people, gcal_prefs }, members: [{email, person_id, active}],
 * settings: ai_settings 'calendar' row, today: 'YYYY-MM-DD' (KST).
 * Returns { on, tz, names, from, to, items, share }.
 */
export function plan({ rows, members, settings, today }) {
  const s = settingsOf(settings);
  const from = addDays(today, -WINDOW.pastDays), to = addDays(today, WINDOW.futureDays);
  const out = { on: !!s.enabled, tz: TZ, names: NAMES, from, to, items: [], share: [] };
  if (!s.enabled) return out;
  const ko = s.lang === 'ko'; const L = (en, k) => (ko ? k : en);
  const people = rows.people || [];
  const contacts = contactsOf(rows.gcal_prefs, members);
  const link = (path) => s.appUrl + '/#' + path;
  const inWindow = (start, end) => isDate(start) && (end || start) >= from && start <= to;
  const push = (it) => { it.hash = hash(it); out.items.push(it); };

  if (s.meetings) (rows.meetings || []).forEach((m) => {
    if (!m || !m.id || !inWindow(m.date)) return;
    const guests = [...new Set((m.attendees || []).map((p) => contacts[p] && contacts[p].invites ? contacts[p].email : '').filter(Boolean))].sort();
    const who = (m.attendees || []).map((p) => nameOf(people, p, s.lang)).join(', ');
    const desc = [m.agenda ? L('Agenda', '안건') + '\n' + clip(m.agenda, 1500) : '', who ? L('Attendees: ', '참석자: ') + who : '', L('Open in the OS: ', 'OS에서 열기: ') + link('meetings/' + m.id)].filter(Boolean).join('\n\n');
    const it = { key: 'm_' + m.id, cal: 'company', summary: clip(m.title || L('Meeting', '회의'), 200), description: desc, location: clip(m.place || '', 200), guests, popup: 10 };
    if (isTime(m.time)) {
      const end = isTime(m.endTime) && minutesBetween(m.time, m.endTime) > 0 ? m.endTime : '';
      it.start = m.date + 'T' + m.time + ':00';
      it.end = end ? m.date + 'T' + end + ':00' : addMinutes(m.date, m.time, 60);
    } else { it.startDate = m.date; it.endDate = addDays(m.date, 1); }
    push(it);
  });

  if (s.events) (rows.cal_events || []).forEach((x) => {
    if (!x || !x.id || !inWindow(x.start, x.end)) return;
    const end = isDate(x.end) && x.end >= x.start ? x.end : x.start;
    const closed = x.kind === 'closed';
    push({ key: 'e_' + x.id, cal: 'company', summary: clip((closed ? L('Company closed: ', '휴무: ') : '') + (x.title || L('Company day', '회사 일정')), 200),
      description: [clip(x.note, 1000), L('Open in the OS: ', 'OS에서 열기: ') + link('calendar/' + x.start.slice(0, 7))].filter(Boolean).join('\n\n'),
      startDate: x.start, endDate: addDays(end, 1), guests: [], busy: closed });
  });

  if (s.away) (rows.cal_away || []).forEach((a) => {
    if (!a || !a.id || !a.person || !inWindow(a.start, a.end)) return;
    const end = a.half ? a.start : isDate(a.end) && a.end >= a.start ? a.end : a.start;
    const k = AWAY[a.kind] || AWAY.other;
    const half = a.half === 'am' ? L(' (morning)', ' (오전)') : a.half === 'pm' ? L(' (afternoon)', ' (오후)') : '';
    push({ key: 'a_' + a.id, cal: 'company', summary: clip(nameOf(people, a.person, s.lang) + ' · ' + (a.half && a.kind === 'vacation' ? L('Half day', '반차') : L(k[0], k[1])) + half, 200),
      description: clip(a.note, 500), startDate: a.start, endDate: addDays(end, 1), guests: [] });
  });

  if (s.reminders) {
    (rows.reminders || []).forEach((r) => {
      if (!r || !r.id || r.status === 'done' || !r.person || !inWindow(r.date)) return;
      const c = contacts[r.person]; if (!c || !c.reminders) return;
      const time = isTime(r.time) ? r.time : '09:00';
      push({ key: 'r_' + r.id, cal: 'personal', summary: clip(L('Reminder: ', '알림: ') + (r.text || ''), 200),
        description: L('Set in the Huguenot OS. Open: ', '위그노 OS에서 설정한 알림입니다. 열기: ') + link('home'),
        start: r.date + 'T' + time + ':00', end: addMinutes(r.date, time, 15), guests: [c.email], popup: 0, private: true });
    });
    // Older reminders made as tasks (task.reminder = true): all-day on the due date, for the assignee.
    (rows.tasks || []).forEach((t) => {
      if (!t || !t.id || !t.reminder || t.status === 'done' || !inWindow(t.due)) return;
      const c = contacts[t.assignee]; if (!c || !c.reminders) return;
      push({ key: 't_' + t.id, cal: 'personal', summary: clip(L('Reminder: ', '알림: ') + (t.title || ''), 200),
        description: L('Open in the OS: ', 'OS에서 열기: ') + link('tasks'), startDate: t.due, endDate: addDays(t.due, 1), guests: [c.email], private: true });
    });
  }

  // Scheduled tasks (a due date and a start time): timed events on the assignee's private calendar.
  if (s.tasks) (rows.tasks || []).forEach((t) => {
    if (!t || !t.id || t.status === 'done' || !t.assignee || !isTime(t.startTime) || !inWindow(t.due)) return;
    const c = contacts[t.assignee]; if (!c || !c.tasks) return;
    const startMin = minutesBetween('00:00', t.startTime);
    let dur = isTime(t.endTime) && minutesBetween(t.startTime, t.endTime) > 0 ? minutesBetween(t.startTime, t.endTime) : Number(t.duration) > 0 ? Math.round(Number(t.duration)) : 60;
    dur = Math.max(5, Math.min(dur, 1440 - startMin));
    push({ key: 'k_' + t.id, cal: 'personal', summary: clip(L('Task: ', '작업: ') + (t.title || ''), 200),
      description: [clip(t.description, 1000), L('Open in the OS: ', 'OS에서 열기: ') + link('calendar/' + t.due)].filter(Boolean).join('\n\n'),
      start: t.due + 'T' + t.startTime + ':00', end: addMinutes(t.due, t.startTime, dur), guests: [c.email], popup: 10, private: true });
  });

  out.share = [...new Set(Object.values(contacts).filter((c) => c.share).map((c) => c.email))].sort();
  return out;
}

/** The script's report after a run, cleaned for storage in ai_settings 'calsync'. */
export function cleanReport(r, nowIso) {
  const n = (v) => Math.max(0, Math.min(100000, Number(v) || 0));
  const cut = (v, k) => String(v == null ? '' : v).slice(0, k);
  r = r && typeof r === 'object' ? r : {};
  const cals = r.calendars && typeof r.calendars === 'object' ? r.calendars : {};
  return { at: nowIso, created: n(r.created), updated: n(r.updated), removed: n(r.removed), unchanged: n(r.unchanged),
    shared: (Array.isArray(r.shared) ? r.shared : []).slice(0, 50).map((x) => cut(x, 120)),
    calendars: { company: cut(cals.company, 200), personal: cut(cals.personal, 200) },
    errors: (Array.isArray(r.errors) ? r.errors : []).slice(0, 20).map((x) => cut(x, 300)) };
}
