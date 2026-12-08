/* Huguenot OS · OS Insights (v2.1): plain rules that find what needs attention, and the facts a
   morning briefing is written from. No AI and no network here.

   One file, three users:
   - the edge functions insights-scan and ai-morning-brief (Deno imports it),
   - the browser in demo mode (modules/insights.js loads it with import()),
   - qa/insights.test.mjs (Node).
   So it is plain JavaScript (an ES module) with no dependencies.

   The design rule from the v2 plan: rules detect, AI explains. Every insight comes from a rule
   below, is keyed to its rule and record, updates instead of repeating, and resolves itself when
   the problem goes away. AI only ranks the facts and writes the briefing (ai-morning-brief). */

// ---------------------------------------------------------------- dates (Korea has no daylight saving)
const DAY_MS = 864e5;
export function kstDay(d = new Date()) { return new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10); }
export function addDays(s, n) { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
export function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY_MS); }
const isoDay = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '');
/** ISO timestamp to its KST day. */
const kstOf = (iso) => { const t = Date.parse(iso || ''); return isNaN(t) ? '' : kstDay(new Date(t)); };
export function weekday(s) { return new Date(s + 'T00:00:00Z').getUTCDay(); } // 0 = Sunday

/** Korean public holidays. Keep in step with HOLIDAYS in modules/calendar.js (qa/insights.test.mjs checks). */
export const HOLIDAYS = new Set([
  '2026-01-01', '2026-02-16', '2026-02-17', '2026-02-18', '2026-03-01', '2026-03-02', '2026-05-01', '2026-05-05', '2026-05-24', '2026-05-25',
  '2026-06-03', '2026-06-06', '2026-07-17', '2026-08-15', '2026-08-17', '2026-09-24', '2026-09-25', '2026-09-26', '2026-10-03', '2026-10-05',
  '2026-10-09', '2026-12-25',
  '2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-01', '2027-05-03', '2027-05-05', '2027-05-13',
  '2027-06-06', '2027-07-17', '2027-07-19', '2027-08-15', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-03', '2027-10-04',
  '2027-10-09', '2027-10-11', '2027-12-25', '2027-12-27',
]);
const overlaps = (a, from, to) => a.start && a.start <= to && (a.end || a.start) >= from;
export function companyClosed(d, calEvents) { return (calEvents || []).some((x) => x.kind === 'closed' && overlaps(x, d, d)); }
export function isWorkingDay(d, calEvents) { const w = weekday(d); return w !== 0 && w !== 6 && !HOLIDAYS.has(d) && !companyClosed(d, calEvents); }
/** Working days from a to b, not counting a. */
export function workingDaysAfter(a, b, calEvents) { let n = 0; for (let d = addDays(a, 1); d <= b; d = addDays(d, 1)) if (isWorkingDay(d, calEvents)) n++; return n; }
/** Time off covering the whole of day d (half days do not count). */
export function awayAllDay(person, d, away) { return (away || []).some((a) => a.person === person && overlaps(a, d, d) && !a.half && a.kind !== 'half'); }

// ---------------------------------------------------------------- numbers and names
const num = (v) => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[₩,\s원]/g, '')); return isNaN(n) ? null : n; };
export const krw = (n) => '₩' + Math.round(Number(n) || 0).toLocaleString('en-US');
const clip = (s, n = 80) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
const safeId = (s) => String(s || '').replace(/[^\w-]+/g, '_').slice(0, 80);
/** Display name of a person id: first name in English, Korean name in Korean. */
export function nameOf(people, id, ko) {
  const p = (people || []).find((x) => x.id === id);
  if (!p) return id === 'jack' ? 'Jack' : String(id || '');
  return ko ? p.ko || p.name || id : String(p.name || id).split(' ')[0];
}

// ---------------------------------------------------------------- CRM stages (same ids as modules/crm.js)
const WON = new Set(['trading', 'growing', 'signed', 'active', 'contracted', 'delivery']);
const LOST = new Set(['lost', 'ended']);
const PIPE_OWNER = { sales: 'gscho', opening: 'jwsong' };
const openStage = (a) => a.pipeline && a.stage && !WON.has(a.stage) && !LOST.has(a.stage);
const accName = (a) => a ? a.name || a.nameEn || '' : '';

// ---------------------------------------------------------------- rules and their settings
/** Levels, from loudest: critical (red until handled), warning, brief (morning briefing), weekly (Monday briefing). */
export const LEVELS = ['critical', 'warning', 'brief', 'weekly'];
export const LEVEL_WEIGHT = { critical: 400, warning: 300, brief: 200, weekly: 100 };

/** The first rule set. Every threshold is an admin setting (Settings > AI > Insight rules). Starting values are guesses for 광수 and 정우 to tune. */
export const RULES = [
  { id: 'task_overdue', area: 'tasks', level: 'brief', en: 'Overdue tasks', ko: '기한이 지난 작업', who: 'Assignee', whoKo: '담당자', desc: 'An open task is past its due date.', descKo: '진행 중인 작업이 마감일을 넘겼습니다.' },
  { id: 'request_waiting', area: 'requests', level: 'warning', en: 'Requests left waiting', ko: '오래 기다리는 요청', who: 'The person asked', whoKo: '요청받은 사람', desc: 'A task request has waited longer than {days} working days for an answer.', descKo: '작업 요청이 영업일 {days}일 넘게 답을 기다리고 있습니다.', params: { days: 2 } },
  { id: 'meeting_no_notes', area: 'meetings', level: 'brief', en: 'Meetings without notes', ko: '회의록 없는 회의', who: 'Meeting owner', whoKo: '회의 담당자', desc: 'A meeting ended more than a day ago and has no notes.', descKo: '회의가 끝난 지 하루가 지났는데 회의록이 없습니다.' },
  { id: 'crm_next_action', area: 'crm', level: 'brief', en: 'Accounts with no next step', ko: '다음 할 일이 없는 거래처', who: 'Account owner', whoKo: '거래처 담당자', desc: 'An account in the pipeline has no next action, or its next action is overdue.', descKo: '파이프라인의 거래처에 다음 할 일이 없거나 기한이 지났습니다.' },
  { id: 'crm_quiet', area: 'crm', level: 'warning', en: 'Trading clinics gone quiet', ko: '연락이 끊긴 거래 의원', who: 'Account owner', whoKo: '거래처 담당자', desc: 'A trading clinic has had no activity or order for {days} days.', descKo: '거래 중인 의원에 {days}일 동안 활동이나 주문이 없습니다.', params: { days: 30 } },
  { id: 'crm_stuck', area: 'crm', level: 'brief', en: 'Deals stuck in one stage', ko: '한 단계에 머문 영업', who: 'Account owner', whoKo: '거래처 담당자', desc: 'An account has sat in the same stage for {days} days.', descKo: '거래처가 {days}일 동안 같은 단계에 머물러 있습니다.', params: { days: 45 } },
  { id: 'ar_due', area: 'invoices', level: 'warning', en: 'Receivables overdue or due soon', ko: '연체되거나 곧 받을 매출', who: 'Account owner and the finance lead', whoKo: '거래처 담당자와 재무 담당', desc: 'A clinic owes us money that is overdue or due within {days} days.', descKo: '의원에서 받을 돈이 연체되었거나 {days}일 안에 만기입니다.', params: { days: 3 } },
  { id: 'ap_due', area: 'invoices', level: 'warning', en: 'Supplier payments due', ko: '지급 예정 매입', who: 'The finance lead (and the co-signer above the limit)', whoKo: '재무 담당 (한도 초과 시 공동 결재자)', desc: 'We owe a supplier and payment is due within {days} days. Critical once the due date arrives.', descKo: '매입처에 지급할 금액의 만기가 {days}일 안입니다. 만기일부터는 긴급입니다.', params: { days: 3 } },
  { id: 'inv_duplicate', area: 'invoices', level: 'warning', en: 'Possible duplicate invoices', ko: '중복 의심 계산서', who: 'Who entered it and the finance lead', whoKo: '입력한 사람과 재무 담당', desc: 'The same invoice number from the same party was entered more than once.', descKo: '같은 거래처의 같은 계산서 번호가 두 번 이상 입력되었습니다.' },
  { id: 'project_stale', area: 'projects', level: 'brief', en: 'Projects stalling', ko: '멈춘 프로젝트', who: 'Project owner', whoKo: '프로젝트 담당자', desc: 'An active project has had no activity for {days} days, or has {late} or more late tasks.', descKo: '진행 중인 프로젝트에 {days}일 동안 활동이 없거나 지연 작업이 {late}개 이상입니다.', params: { days: 14, late: 3 } },
  { id: 'goal_behind', area: 'goals', level: 'weekly', en: 'Goals behind pace', ko: '속도가 뒤처진 목표', who: 'Admins', whoKo: '관리자', desc: 'A company goal is more than {points} points behind the share of its period that has passed.', descKo: '회사 목표의 진행률이 지난 기간 비율보다 {points}포인트 넘게 뒤처졌습니다.', params: { points: 15 } },
  { id: 'workload', area: 'people', level: 'weekly', en: 'Uneven workload', ko: '업무 쏠림', who: 'Admins', whoKo: '관리자', desc: 'Someone has far more open tasks than the team average (at least {min}).', descKo: '한 사람의 진행 작업이 팀 평균보다 훨씬 많습니다 (최소 {min}개).', params: { min: 8 } },
  { id: 'away_cover', area: 'today', level: 'warning', en: 'Away with work due', ko: '부재 중 마감·회의', who: 'Admins', whoKo: '관리자', desc: 'Someone is away today and has tasks due or a meeting today.', descKo: '오늘 부재인 사람에게 오늘 마감 작업이나 회의가 있습니다.' },
];
export const RULE = Object.fromEntries(RULES.map((r) => [r.id, r]));
export const DEFAULT_CONFIG = { financeLead: 'gscho', cosigner: 'jwsong', rules: {} };

/** Settings row ai_settings/'insights' merged over the defaults. */
export function configOf(row) {
  const c = Object.assign({}, DEFAULT_CONFIG, row || {});
  const rules = {};
  RULES.forEach((r) => { const saved = (c.rules || {})[r.id] || {}; rules[r.id] = Object.assign({ on: true }, r.params || {}, saved); });
  return Object.assign(c, { rules });
}
export function ruleText(r, params, ko) {
  const p = Object.assign({}, r.params || {}, params || {});
  return String(ko ? r.descKo : r.desc).replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? ''));
}

// ---------------------------------------------------------------- goal progress (same maths as modules/goals.js)
function period(p, today) {
  const y1 = /^(\d{4})$/.exec(p || ''); const m = /^(\d{4})-Q([1-4])$/.exec(p || '');
  let s, e;
  if (y1) { s = y1[1] + '-01-01'; e = y1[1] + '-12-31'; }
  else if (m) { const y = +m[1], q = +m[2]; s = `${y}-${String((q - 1) * 3 + 1).padStart(2, '0')}-01`; e = new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10); }
  else return null;
  const days = daysBetween(s, e) + 1; const gone = daysBetween(s, today) + 1;
  return { start: s, end: e, elapsed: Math.max(0, Math.min(1, gone / days)), current: gone >= 1 && gone <= days, past: gone > days, future: gone < 1 };
}
function goalSources(d, today) {
  const month = today.slice(0, 7); const accs = d.crm_accounts || [];
  const ar = (d.inv_invoices || []).filter((i) => i.dir === 'ar' && String(i.issueDate || '').slice(0, 7) === month);
  const lane = (a, pid) => (a.lanes && a.lanes[pid] ? String(a.lanes[pid].stage || '') : '');
  return {
    sales_month: () => ar.reduce((a, i) => a + (num(i.total) || 0), 0),
    invoices_month: () => ar.length,
    trading: () => accs.filter((a) => ['trading', 'growing'].includes(a.stage)).length,
    proposals: () => accs.filter((a) => ['negotiating', 'proposal'].includes(a.stage)).length,
    pipeline: () => accs.filter((a) => !['trading', 'growing', 'lost'].includes(a.stage) && a.pipeline).length,
    openings: () => accs.filter((a) => a.pipeline === 'opening' && !['trading', 'lost'].includes(a.stage)).length,
    cso_signed: () => accs.filter((a) => ['signed', 'active'].includes(lane(a, 'cso'))).length,
    mkt_clients: () => accs.filter((a) => ['contracted', 'delivery'].includes(lane(a, 'marketing'))).length,
  };
}
export function goalPct(g, d, today) {
  const src = goalSources(d, today);
  const n0 = (v) => (v == null || v === '' || isNaN(v) ? 0 : Number(v));
  if (g.krs && g.krs.length) {
    const pct = (k) => { const s = n0(k.start), t = n0(k.target), c = k.source && src[k.source] ? src[k.source]() : n0(k.current); if (t === s) return c >= t ? 100 : 0; return Math.max(0, Math.min(100, Math.round(((c - s) / (t - s)) * 100))); };
    return Math.round(g.krs.reduce((a, k) => a + pct(k), 0) / g.krs.length);
  }
  const gids = new Set([g.id].concat((d.goals || []).filter((x) => x.parentId === g.id).map((x) => x.id)));
  const projects = (d.projects || []).filter((p) => p.goalId && gids.has(p.goalId) && p.status !== 'done');
  const parts = projects.map((p) => { const ts = (d.tasks || []).filter((t) => t.projectId === p.id); return ts.length ? Math.round((ts.filter((t) => t.status === 'done').length / ts.length) * 100) : 0; });
  return parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : null;
}

// ---------------------------------------------------------------- invoices (same terms as modules/invoices.js)
function invSettings(d) { return Object.assign({ tolerance: 10, arTerms: 'eonm', apTerms: 'eonm', coSignAbove: null }, (d.inv_settings || []).find((x) => x.id === 'settings') || {}); }
function invDue(inv, s) {
  if (inv.dueDate) return inv.dueDate;
  if (!inv.issueDate) return '';
  const t = inv.dir === 'ap' ? s.apTerms : s.arTerms;
  if (t === 'eonm') { const x = new Date(inv.issueDate + 'T00:00:00Z'); return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 2, 0)).toISOString().slice(0, 10); }
  return addDays(inv.issueDate, Number(t) || 30);
}
const invBalance = (inv) => (num(inv.total) || 0) - (num(inv.paid) || 0);
const normNo = (s) => String(s ?? '').toLowerCase().replace(/[\s\-_/.#]/g, '');

// ---------------------------------------------------------------- the scan
/**
 * Runs every rule over the data and returns what needs attention now.
 * d: { tasks, meetings, crm_accounts, crm_activities, inv_invoices, inv_settings, goals, projects, activity, cal_away, cal_events, people }
 * o: { now: Date, admins: string[], config }
 * Each finding: { id, rule, level, to[], record:{coll,id,href}, title, titleKo, detail, detailKo, score }
 */
export function scan(d, o = {}) {
  const now = o.now || new Date(); const T = kstDay(now);
  const cfg = o.config || configOf(null); const R = cfg.rules;
  const admins = (o.admins && o.admins.length ? o.admins : ['jack']).slice();
  const people = new Set((d.people || []).map((p) => p.id));
  const known = (p) => !!p && (!people.size || people.has(p));
  const nm = (id, ko) => nameOf(d.people, id, ko);
  const accounts = d.crm_accounts || []; const accById = new Map(accounts.map((a) => [a.id, a]));
  const tasks = (d.tasks || []).filter((t) => !t.deleted);
  const open = (t) => t.status !== 'done';
  const out = [];
  const add = (rule, recKey, f) => {
    const to = Array.from(new Set((f.to || []).filter(known)));
    if (!to.length || !R[rule] || R[rule].on === false) return;
    out.push(Object.assign({ id: 'ins_' + rule + '_' + safeId(recKey), rule, level: f.level || RULE[rule].level, score: 0 }, f, { to }));
  };

  // Tasks past their due date
  tasks.filter((t) => open(t) && t.assignee && isoDay(t.due) && t.due < T).forEach((t) => {
    const late = daysBetween(t.due, T);
    add('task_overdue', t.id, { to: [t.assignee], record: { coll: 'tasks', id: t.id, href: '' },
      title: `Overdue: ${clip(t.title)}`, titleKo: `기한 지남: ${clip(t.title)}`,
      detail: `${plural(late, 'day')} late (due ${t.due})`, detailKo: `${late}일 지남 (마감 ${t.due})`, score: Math.min(late, 30) + (t.priority === 'high' ? 10 : 0) });
  });

  // Task requests nobody has answered
  tasks.filter((t) => t.proposedAssignee && t.proposedAt).forEach((t) => {
    const waited = workingDaysAfter(kstOf(t.proposedAt), T, d.cal_events);
    if (waited <= R.request_waiting.days) return;
    add('request_waiting', t.id, { to: [t.proposedAssignee], record: { coll: 'tasks', id: t.id, href: 'inbox/requests' },
      title: `Waiting for your answer: ${clip(t.title)}`, titleKo: `답을 기다리는 요청: ${clip(t.title)}`,
      detail: `Asked by ${t.proposedBy ? nm(t.proposedBy) : 'a colleague'} ${plural(waited, 'working day')} ago`, detailKo: `${t.proposedBy ? nm(t.proposedBy, true) + ' 님이 ' : ''}영업일 ${waited}일 전 요청`, byPerson: t.proposedBy || '', score: waited });
  });

  // Meetings over a day ago with no notes (looks back 30 days)
  (d.meetings || []).forEach((m) => {
    const day = isoDay(m.date); if (!day || day < addDays(T, -30)) return;
    const end = Date.parse(`${day}T${/^\d\d:\d\d$/.test(m.time || '') ? m.time : '18:00'}:00+09:00`) + 3600e3;
    if (now.getTime() - end < DAY_MS) return;
    if (String(m.notes || '').trim().length >= 30) return;
    const owner = m.owner || m.createdBy;
    add('meeting_no_notes', m.id, { to: [owner], record: { coll: 'meetings', id: m.id, href: 'meetings/' + m.id },
      title: `No notes yet: ${clip(m.title)}`, titleKo: `회의록 없음: ${clip(m.title)}`,
      detail: `Met ${day}. Add notes or import them so action items are not lost.`, detailKo: `${day} 회의. 할 일을 놓치지 않도록 회의록을 추가하거나 가져오세요.`, score: daysBetween(day, T) });
  });

  // CRM
  const acts = d.crm_activities || [];
  const lastTouch = new Map(); const stageSince = new Map();
  acts.forEach((x) => {
    const day = isoDay(x.date) || kstOf(x.createdAt); if (!x.accountId || !day) return;
    if (day > (lastTouch.get(x.accountId) || '')) lastTouch.set(x.accountId, day);
    if (x.type === 'stage' && day > (stageSince.get(x.accountId) || '')) stageSince.set(x.accountId, day);
  });
  (d.inv_invoices || []).forEach((i) => { const day = isoDay(i.issueDate); if (i.dir === 'ar' && i.accountId && day > (lastTouch.get(i.accountId) || '')) lastTouch.set(i.accountId, day); });
  accounts.forEach((a) => {
    if (a.deleted || a.archived) return;
    const owner = a.owner || PIPE_OWNER[a.pipeline] || '';
    const href = 'crm/' + a.id;
    if (openStage(a)) {
      const nd = isoDay(a.nextDue);
      if (!String(a.nextAction || '').trim()) {
        add('crm_next_action', a.id, { to: [owner], record: { coll: 'crm_accounts', id: a.id, href }, title: `No next step: ${accName(a)}`, titleKo: `다음 할 일 없음: ${accName(a)}`,
          detail: 'Set a next action and a date so the deal keeps moving.', detailKo: '영업이 멈추지 않도록 다음 할 일과 날짜를 정하세요.', score: 5 });
      } else if (nd && nd < T) {
        const late = daysBetween(nd, T);
        add('crm_next_action', a.id, { to: [owner], record: { coll: 'crm_accounts', id: a.id, href }, title: `Next step overdue: ${accName(a)}`, titleKo: `다음 할 일 기한 지남: ${accName(a)}`,
          detail: `${clip(a.nextAction, 60)}, due ${nd} (${plural(late, 'day')} ago)`, detailKo: `${clip(a.nextAction, 60)} · 마감 ${nd} (${late}일 지남)`, score: 5 + Math.min(late, 20) });
      }
      const since = stageSince.get(a.id) || isoDay(a.stageAt) || kstOf(a.createdAt);
      if (since && daysBetween(since, T) > R.crm_stuck.days) {
        const n = daysBetween(since, T);
        add('crm_stuck', a.id, { to: [owner], record: { coll: 'crm_accounts', id: a.id, href }, title: `Same stage for ${n} days: ${accName(a)}`, titleKo: `${n}일째 같은 단계: ${accName(a)}`,
          detail: `In "${a.stage}" since ${since}. Move it on, or mark it lost.`, detailKo: `${since}부터 "${a.stage}" 단계. 다음 단계로 옮기거나 종료 처리하세요.`, score: Math.min(n - R.crm_stuck.days, 30) });
      }
    }
    if (a.stage === 'trading' || a.stage === 'growing') {
      const last = lastTouch.get(a.id) || kstOf(a.createdAt);
      const gap = last ? daysBetween(last, T) : 0;
      if (last && gap > R.crm_quiet.days) {
        add('crm_quiet', a.id, { to: [owner], record: { coll: 'crm_accounts', id: a.id, href }, title: `Gone quiet: ${accName(a)}`, titleKo: `연락 끊김: ${accName(a)}`,
          detail: `No activity or order for ${gap} days (last ${last}).`, detailKo: `${gap}일 동안 활동·주문 없음 (마지막 ${last}).`, score: 10 + Math.min(gap - R.crm_quiet.days, 30) });
      }
    }
  });

  // Invoices
  const s = invSettings(d); const tol = Number(s.tolerance) || 0;
  const lead = cfg.financeLead || 'gscho';
  const invs = (d.inv_invoices || []).filter((i) => !i.void);
  const party = (i) => accName(accById.get(i.accountId)) || i.party || '';
  invs.forEach((i) => {
    const bal = invBalance(i); if (num(i.total) == null || bal <= tol) return;
    const due = invDue(i, s); if (!due) return;
    const left = daysBetween(T, due); const label = `${i.number ? i.number + ' · ' : ''}${party(i)}`;
    const href = 'invoices/' + i.id;
    if (i.dir === 'ar' && left <= R.ar_due.days) {
      const acc = accById.get(i.accountId); const owner = (acc && acc.owner) || '';
      add('ar_due', i.id, { to: [owner, lead], level: left < 0 ? 'warning' : 'brief', record: { coll: 'inv_invoices', id: i.id, href },
        title: left < 0 ? `Overdue receivable: ${label}` : `Receivable due ${left === 0 ? 'today' : 'in ' + plural(left, 'day')}: ${label}`,
        titleKo: left < 0 ? `연체 매출: ${label}` : `${left === 0 ? '오늘' : left + '일 후'} 만기 매출: ${label}`,
        detail: left < 0 ? `${krw(bal)} is ${plural(-left, 'day')} past due (${due}).` : `${krw(bal)} due ${due}.`,
        detailKo: left < 0 ? `${krw(bal)}, 만기 ${due}에서 ${-left}일 지남.` : `${krw(bal)}, 만기 ${due}.`, amount: bal, due, score: (left < 0 ? 20 + Math.min(-left, 60) : 10) + Math.min(bal / 1e6, 20) });
    }
    if (i.dir === 'ap' && left <= R.ap_due.days) {
      const to = [lead]; const big = s.coSignAbove && num(i.total) > Number(s.coSignAbove);
      if (big && cfg.cosigner) to.push(cfg.cosigner);
      add('ap_due', i.id, { to, level: left <= 0 ? 'critical' : 'warning', record: { coll: 'inv_invoices', id: i.id, href },
        title: left < 0 ? `Supplier payment overdue: ${label}` : `Supplier payment due ${left === 0 ? 'today' : 'in ' + plural(left, 'day')}: ${label}`,
        titleKo: left < 0 ? `지급 연체: ${label}` : `${left === 0 ? '오늘' : left + '일 후'} 지급 만기: ${label}`,
        detail: `${krw(bal)} due ${due}.${big ? ' Needs the co-sign before payment.' : ''}`, detailKo: `${krw(bal)}, 만기 ${due}.${big ? ' 지급 전 공동 결재가 필요합니다.' : ''}`,
        amount: bal, due, score: (left <= 0 ? 40 : 15) + Math.min(bal / 1e6, 20) });
    }
  });
  const byNo = new Map();
  invs.forEach((i) => { if (!i.number) return; const k = i.dir + '|' + (i.accountId || normNo(i.party)) + '|' + normNo(i.number); (byNo.get(k) || byNo.set(k, []).get(k)).push(i); });
  byNo.forEach((list) => {
    if (list.length < 2) return;
    const live = list.filter((i) => !(i.dismissed && i.dismissed.DUP_NUMBER)); if (live.length < 2) return;
    const later = list.slice().sort((a, b) => String(b.createdAt || b.issueDate || '').localeCompare(String(a.createdAt || a.issueDate || '')))[0];
    add('inv_duplicate', later.id, { to: [later.createdBy, lead], record: { coll: 'inv_invoices', id: later.id, href: 'invoices/' + later.id },
      title: `Possible duplicate: ${later.number} · ${party(later)}`, titleKo: `중복 의심: ${later.number} · ${party(later)}`,
      detail: `Entered ${list.length} times. Void the extra copy so it is not paid twice.`, detailKo: `${list.length}번 입력됨. 두 번 지급되지 않도록 중복분을 무효 처리하세요.`, score: 25 });
  });

  // Projects
  const actByProject = new Map();
  (d.activity || []).forEach((x) => { if (x.projectId) { const day = kstOf(x.at); if (day > (actByProject.get(x.projectId) || '')) actByProject.set(x.projectId, day); } });
  (d.projects || []).filter((p) => p.status === 'active').forEach((p) => {
    const ts = tasks.filter((t) => t.projectId === p.id); const openTs = ts.filter(open); if (!openTs.length) return;
    const late = openTs.filter((t) => isoDay(t.due) && t.due < T).length;
    let last = actByProject.get(p.id) || ''; [p.updatedAt, p.createdAt].concat(ts.map((t) => t.updatedAt)).forEach((v) => { const k = kstOf(v); if (k > last) last = k; });
    const idle = last ? daysBetween(last, T) : 0;
    if (idle <= R.project_stale.days && late < R.project_stale.late) return;
    add('project_stale', p.id, { to: [p.owner], record: { coll: 'projects', id: p.id, href: 'projects/' + p.id },
      title: late >= R.project_stale.late ? `${late} late tasks in ${clip(p.name, 60)}` : `No movement for ${idle} days: ${clip(p.name, 60)}`,
      titleKo: late >= R.project_stale.late ? `${clip(p.name, 60)}: 지연 작업 ${late}개` : `${idle}일째 움직임 없음: ${clip(p.name, 60)}`,
      detail: `${plural(openTs.length, 'open task')}, ${late} late${last ? `, last activity ${last}` : ''}.`, detailKo: `진행 작업 ${openTs.length}개, 지연 ${late}개${last ? `, 마지막 활동 ${last}` : ''}.`, score: late * 3 + Math.min(idle, 30) });
  });

  // Goals behind pace (admins, weekly)
  (d.goals || []).filter((g) => !g.parentId).forEach((g) => {
    const q = period(g.period, T); if (!q || !q.current) return;
    const pct = goalPct(g, d, T); if (pct == null) return;
    const expected = Math.round(q.elapsed * 100); const gap = expected - pct;
    if (gap <= R.goal_behind.points) return;
    add('goal_behind', g.id, { to: admins, record: { coll: 'goals', id: g.id, href: 'goals/' + g.id },
      title: `Behind pace: ${clip(g.title)}`, titleKo: `속도 뒤처짐: ${clip(g.title)}`,
      detail: `${pct}% done with ${expected}% of the period gone.`, detailKo: `기간의 ${expected}%가 지났는데 진행률 ${pct}%.`, score: gap });
  });

  // Workload (admins, weekly)
  const load = new Map(); tasks.filter((t) => open(t) && t.assignee).forEach((t) => load.set(t.assignee, (load.get(t.assignee) || 0) + 1));
  const counts = Array.from(load.values());
  if (counts.length >= 2) {
    const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
    load.forEach((n, pid) => {
      if (n < R.workload.min || n < avg * 1.8) return;
      add('workload', pid, { to: admins, record: { coll: 'people', id: pid, href: 'tasks/' + pid }, person: pid,
        title: `Heavy load: ${nm(pid)} has ${n} open tasks`, titleKo: `업무 쏠림: ${nm(pid, true)} 진행 작업 ${n}개`,
        detail: `Team average is ${Math.round(avg)}. Consider moving some work.`, detailKo: `팀 평균은 ${Math.round(avg)}개입니다. 일부 작업을 나누는 것을 검토하세요.`, score: Math.round(n - avg) });
    });
  }

  // Away today with work due (admins)
  const awayToday = Array.from(new Set((d.cal_away || []).filter((a) => awayAllDay(a.person, T, [a])).map((a) => a.person)));
  if (isWorkingDay(T, d.cal_events)) awayToday.forEach((pid) => {
    const due = tasks.filter((t) => open(t) && t.assignee === pid && t.due === T);
    const mtgs = (d.meetings || []).filter((m) => m.date === T && (m.owner === pid || (m.attendees || []).includes(pid)));
    if (!due.length && !mtgs.length) return;
    const bits = [due.length && plural(due.length, 'task') + ' due', mtgs.length && plural(mtgs.length, 'meeting')].filter(Boolean).join(' and ');
    const bitsKo = [due.length && `마감 작업 ${due.length}개`, mtgs.length && `회의 ${mtgs.length}개`].filter(Boolean).join(', ');
    add('away_cover', pid + '_' + T, { to: admins.filter((x) => x !== pid), record: { coll: 'cal_away', id: pid, href: 'calendar' }, person: pid,
      title: `${nm(pid)} is away today with ${bits}`, titleKo: `${nm(pid, true)} 오늘 부재: ${bitsKo}`,
      detail: 'Ask someone to cover, or move the work.', detailKo: '대신할 사람을 정하거나 일정을 옮기세요.', score: due.length * 5 + mtgs.length * 8 });
  });

  out.forEach((f) => { f.score = LEVEL_WEIGHT[f.level] + (Number(f.score) || 0); });
  return out.sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------- keeping the insights collection in step
const SAME_KEYS = ['level', 'title', 'titleKo', 'detail', 'detailKo', 'status', 'score'];
/**
 * Compares what the scan found with the rows already stored. Returns the rows to write.
 * New problem: a new open row. Still there: updated only when its text, level or people change
 * (and lastSeen once a day). Gone: resolved. Back again: reopened, with snoozes and dismissals cleared.
 */
export function reconcile(existing, found, now = new Date()) {
  const at = now.toISOString(); const T = kstDay(now);
  const byId = new Map((existing || []).map((r) => [r.id, r]));
  const seen = new Set(); const put = [];
  found.forEach((f) => {
    seen.add(f.id);
    const old = byId.get(f.id);
    const base = { id: f.id, rule: f.rule, level: f.level, to: f.to, record: f.record, title: f.title, titleKo: f.titleKo, detail: f.detail, detailKo: f.detailKo, score: Math.round(f.score),
      person: f.person || '', amount: f.amount ?? null, due: f.due || '', status: 'open', lastSeen: at };
    if (!old) { put.push(Object.assign(base, { firstSeen: at, snoozed: {}, dismissed: {}, notUseful: {}, createdBy: 'system' })); return; }
    if (old.status !== 'open') { put.push(Object.assign({}, old, base, { firstSeen: at, reopened: (old.reopened || 0) + 1, snoozed: {}, dismissed: {}, resolvedAt: null })); return; }
    const changed = SAME_KEYS.some((k) => JSON.stringify(old[k] ?? null) !== JSON.stringify(base[k] ?? null))
      || JSON.stringify((old.to || []).slice().sort()) !== JSON.stringify(f.to.slice().sort())
      || kstOf(old.lastSeen) !== T;
    if (changed) put.push(Object.assign({}, old, base));
  });
  (existing || []).forEach((r) => {
    if (seen.has(r.id) || r.status !== 'open') return;
    put.push(Object.assign({}, r, { status: 'resolved', resolvedAt: at }));
  });
  return put;
}
/** Resolved rows older than this many days are deleted by the scan. */
export const KEEP_RESOLVED_DAYS = 60;
export function expired(rows, now = new Date()) {
  const cut = new Date(now.getTime() - KEEP_RESOLVED_DAYS * DAY_MS).toISOString();
  return (rows || []).filter((r) => r.status === 'resolved' && String(r.resolvedAt || '') < cut).map((r) => r.id);
}

/** What one person sees: open, addressed to them, not dismissed, not snoozed past today. */
export function visibleTo(row, person, today) {
  if (!row || row.status !== 'open' || !(row.to || []).includes(person)) return false;
  if (row.dismissed && row.dismissed[person]) return false;
  const until = row.snoozed && row.snoozed[person];
  return !(until && until > today);
}

// ---------------------------------------------------------------- morning briefing facts
/**
 * Everything one person's briefing can mention, each with a ref the AI must point back to.
 * Sections: today (meetings, tasks due), waiting (requests and AI suggestions to answer),
 * watch (open insights), company (admins only).
 */
export function briefFacts(pid, d, o = {}) {
  const now = o.now || new Date(); const T = kstDay(now); const monday = weekday(T) === 1;
  const isAdmin = !!o.isAdmin; const insights = o.insights || [];
  const accounts = new Map((d.crm_accounts || []).map((a) => [a.id, a]));
  const tasks = (d.tasks || []).filter((t) => !t.deleted);
  const facts = [];
  const add = (f) => facts.push(f);

  // Today: meetings with a prep note drawn from the account and the last meeting with them
  (d.meetings || []).filter((m) => m.date === T && (m.owner === pid || m.createdBy === pid || (m.attendees || []).includes(pid)))
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || ''))).forEach((m) => {
      const acc = m.accountId && accounts.get(m.accountId);
      const prev = acc ? (d.meetings || []).filter((x) => x.accountId === acc.id && x.id !== m.id && x.date < T).sort((a, b) => b.date.localeCompare(a.date))[0] : null;
      const openActs = prev ? (prev.actions || []).filter((a) => a && a.text && !a.done).map((a) => a.text).slice(0, 3) : [];
      const lastAct = acc ? (d.crm_activities || []).filter((x) => x.accountId === acc.id).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0] : null;
      const prep = [acc && `account ${accName(acc)} (stage ${acc.stage || 'none'})`, acc && acc.nextAction && `next action: ${acc.nextAction}`, lastAct && `last contact ${lastAct.date}: ${clip(lastAct.text, 90)}`, openActs.length && `open items from ${prev.date}: ${openActs.join('; ')}`].filter(Boolean).join('. ');
      add({ ref: 'mtg:' + m.id, section: 'today', kind: 'meeting', coll: 'meetings', id: m.id, href: 'meetings/' + m.id,
        en: `${m.time ? m.time + ' ' : ''}${clip(m.title)}${acc ? ' with ' + accName(acc) : ''}`, ko: `${m.time ? m.time + ' ' : ''}${clip(m.title)}${acc ? ' · ' + accName(acc) : ''}`, prep, score: 500 });
    });
  tasks.filter((t) => t.assignee === pid && t.status !== 'done' && t.due === T).forEach((t) => add({ ref: 'task:' + t.id, section: 'today', kind: 'task', coll: 'tasks', id: t.id, href: '',
    en: `Due today: ${clip(t.title)}`, ko: `오늘 마감: ${clip(t.title)}`, priority: t.priority || '', score: 450 + (t.priority === 'high' ? 20 : 0) }));

  // Waiting on you
  tasks.filter((t) => t.proposedAssignee === pid).forEach((t) => add({ ref: 'req:' + t.id, section: 'waiting', kind: 'request', coll: 'tasks', id: t.id, href: 'inbox/requests',
    en: `${t.proposedBy ? nameOf(d.people, t.proposedBy) : 'A colleague'} asks you to take: ${clip(t.title)}`, ko: `${t.proposedBy ? nameOf(d.people, t.proposedBy, true) + ' 님의 ' : ''}작업 요청: ${clip(t.title)}`, score: 420 }));
  const sugs = (d.ai_suggestions || []).filter((x) => x.to === pid && x.status === 'pending');
  if (sugs.length) add({ ref: 'sug:' + pid, section: 'waiting', kind: 'suggestions', coll: 'ai_suggestions', id: sugs[0].id, href: 'inbox/ai',
    en: `${plural(sugs.length, 'AI suggestion')} from meeting notes to review`, ko: `검토할 회의록 AI 제안 ${sugs.length}건`, score: 380 });

  // Watch out: open insights for this person (weekly ones only on Mondays)
  insights.filter((r) => visibleTo(r, pid, T) && (r.level !== 'weekly' || monday)).forEach((r) => add({ ref: 'ins:' + r.id, section: 'watch', kind: 'insight', level: r.level, rule: r.rule,
    coll: r.record && r.record.coll, id: r.record && r.record.id, href: (r.record && r.record.href) || '', en: r.title + (r.detail ? '. ' + r.detail : ''), ko: (r.titleKo || r.title) + (r.detailKo ? '. ' + r.detailKo : ''), insightId: r.id, score: r.score || 0 }));

  // Company section for admins: cash due this week, critical alerts, who is away
  const company = [];
  if (isAdmin) {
    const s = invSettings(d); const end = addDays(T, 7 - (weekday(T) || 7)); // to Sunday
    let arSum = 0, apSum = 0, arN = 0, apN = 0;
    (d.inv_invoices || []).filter((i) => !i.void).forEach((i) => { const bal = invBalance(i); const due = invDue(i, s); if (bal <= (Number(s.tolerance) || 0) || !due || due > end) return; if (i.dir === 'ar') { arSum += bal; arN++; } else if (i.dir === 'ap') { apSum += bal; apN++; } });
    if (arN || apN) company.push({ ref: 'co:cash', section: 'company', kind: 'cash', href: 'invoices', en: `Due by Sunday: ${krw(arSum)} to collect (${arN}), ${krw(apSum)} to pay (${apN})`, ko: `일요일까지: 받을 돈 ${krw(arSum)} (${arN}건), 줄 돈 ${krw(apSum)} (${apN}건)` });
    const crit = insights.filter((r) => r.status === 'open' && r.level === 'critical');
    if (crit.length) company.push({ ref: 'co:critical', section: 'company', kind: 'critical', href: 'inbox/attention', en: `${plural(crit.length, 'critical alert')} open across the team`, ko: `팀 전체 긴급 알림 ${crit.length}건` });
    const away = Array.from(new Set((d.cal_away || []).filter((a) => overlaps(a, T, T)).map((a) => a.person)));
    if (away.length) company.push({ ref: 'co:away', section: 'company', kind: 'away', href: 'calendar', people: away, en: `Away today: ${away.map((x) => nameOf(d.people, x)).join(', ')}`, ko: `오늘 부재: ${away.map((x) => nameOf(d.people, x, true)).join(', ')}` });
  }

  // Since yesterday, on your projects and accounts
  const since = new Date(now.getTime() - DAY_MS).toISOString();
  const myProjects = new Set((d.projects || []).filter((p) => p.owner === pid || (p.members || []).includes(pid)).map((p) => p.id));
  const myAccounts = new Set((d.crm_accounts || []).filter((a) => a.owner === pid).map((a) => a.id));
  const recent = (d.activity || []).filter((x) => String(x.at || '') >= since && x.by !== pid && (myProjects.has(x.projectId)));
  const doneN = recent.filter((x) => x.verb === 'completed').length;
  const crmN = (d.crm_activities || []).filter((x) => myAccounts.has(x.accountId) && x.by !== pid && String(x.createdAt || x.date || '') >= since.slice(0, 10)).length;
  const moved = { en: '', ko: '' };
  if (recent.length || crmN) {
    moved.en = [recent.length && `${plural(recent.length, 'update')} on your projects${doneN ? ` (${doneN} completed)` : ''}`, crmN && `${plural(crmN, 'CRM entry', 'CRM entries')} on your accounts`].filter(Boolean).join(', ') + ' since yesterday.';
    moved.ko = '어제 이후 ' + [recent.length && `내 프로젝트 업데이트 ${recent.length}건${doneN ? ` (완료 ${doneN})` : ''}`, crmN && `내 거래처 CRM 기록 ${crmN}건`].filter(Boolean).join(', ') + '.';
  }
  return { date: T, monday, facts: facts.sort((a, b) => b.score - a.score), company, moved };
}

/** Briefing limits from the plan: at most 7 items, at most 3 in "watch out". */
export const BRIEF_MAX = 7;
export const WATCH_MAX = 3;
const SECTIONS = ['today', 'waiting', 'watch'];

/** The briefing without AI: rules order, plain lines. Used when AI is off, over budget, or fails. */
export function plainBrief(f) {
  const items = []; let watch = 0;
  for (const x of f.facts) {
    if (items.length >= BRIEF_MAX) break;
    if (x.section === 'watch') { if (watch >= WATCH_MAX) continue; watch++; }
    items.push(itemOf(x, x.en, x.ko));
  }
  const n = { today: items.filter((i) => i.section === 'today').length, waiting: items.filter((i) => i.section === 'waiting').length, watch };
  const headlineEn = items.length ? [n.today && `${n.today} for today`, n.waiting && `${n.waiting} waiting on you`, n.watch && `${n.watch} to watch`].filter(Boolean).join(', ') + '.' : 'Nothing needs you this morning.';
  const headlineKo = items.length ? [n.today && `오늘 ${n.today}건`, n.waiting && `답할 일 ${n.waiting}건`, n.watch && `주의 ${n.watch}건`].filter(Boolean).join(', ') + '.' : '오늘 아침 챙길 일이 없습니다.';
  return { headline: headlineKo, headlineEn, items, rest: Math.max(0, f.facts.length - items.length) };
}
function itemOf(x, en, ko) {
  return { ref: x.ref, section: x.section, kind: x.kind, level: x.level || '', text: ko || x.ko, textEn: en || x.en, coll: x.coll || '', id: x.id || '', href: x.href || '', insightId: x.insightId || '' };
}

/** JSON schema for the model's answer. */
export const BRIEF_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['headline_ko', 'headline_en', 'items'],
  properties: {
    headline_ko: { type: 'string' }, headline_en: { type: 'string' },
    items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['ref', 'section', 'line_ko', 'line_en'],
      properties: { ref: { type: 'string' }, section: { type: 'string', enum: SECTIONS }, line_ko: { type: 'string' }, line_en: { type: 'string' } } } },
  },
};

/** Checks the model's answer against the facts: unknown refs are dropped, sections are the fact's own, limits hold. Falls back to plain lines per item. */
export function cleanBrief(raw, f) {
  const byRef = new Map(f.facts.map((x) => [x.ref, x]));
  const r = raw && typeof raw === 'object' ? raw : {};
  const items = []; const used = new Set(); let watch = 0; let dropped = 0;
  const t = (v, n = 220) => String(v == null ? '' : v).replace(/\s+/g, ' ').replace(/—/g, ', ').trim().slice(0, n);
  for (const it of Array.isArray(r.items) ? r.items : []) {
    const x = byRef.get(String(it && it.ref || ''));
    if (!x || used.has(x.ref)) { dropped++; continue; }
    if (items.length >= BRIEF_MAX) { dropped++; continue; }
    if (x.section === 'watch') { if (watch >= WATCH_MAX) { dropped++; continue; } watch++; }
    used.add(x.ref);
    items.push(itemOf(x, t(it.line_en) || x.en, t(it.line_ko) || x.ko));
  }
  items.sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section));
  const plain = plainBrief(f);
  if (!items.length && f.facts.length) return Object.assign(plain, { dropped });
  return { headline: t(r.headline_ko, 160) || plain.headline, headlineEn: t(r.headline_en, 160) || plain.headlineEn, items, rest: Math.max(0, f.facts.length - items.length), dropped };
}

/** The facts as text for the model. Names are given so it can write naturally; ids stay as refs. */
export function briefPrompt(pid, f, people) {
  const name = (id) => { const p = (people || []).find((x) => x.id === id); return p ? `${p.name}${p.ko ? ' / ' + p.ko : ''}` : id; };
  const line = (x) => `- ref=${x.ref} section=${x.section}${x.level ? ' level=' + x.level : ''}${x.priority ? ' priority=' + x.priority : ''}\n  en: ${x.en}\n  ko: ${x.ko}${x.prep ? '\n  prep: ' + x.prep : ''}`;
  return `<briefing_for>${name(pid)} (id ${pid})</briefing_for>\n<date>${f.date}${f.monday ? ' (Monday)' : ''}</date>\n<team>\n${(people || []).map((p) => `- ${p.id}: ${name(p.id)}`).join('\n')}\n</team>\n<facts>\n${f.facts.map(line).join('\n') || '- none'}\n</facts>`;
}
