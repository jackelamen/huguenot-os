/* Huguenot OS · Ask the OS (v2.2): the read-only tools the model uses to answer a question, and the
   checks on its answer. No AI and no network here.

   One file, three users:
   - the edge function ai-ask (Deno imports it; rows come from a database client signed in as the
     person asking, so row-level security decides what the model can see),
   - the browser (modules/ask.js loads it with import() for the plain search used in demo mode or
     when AI is off),
   - qa/ask.test.mjs (Node).
   So it is plain JavaScript (an ES module) with no dependencies.

   Rules from the v2 plan:
   - Read only. The tools list, search and open records; nothing here writes.
   - Every answer links to the records behind it. A source the model names but never read in this
     run is dropped, and so is its [n] marker, so a link can never point at something the asker
     cannot see.
   - AI collections, notifications and sign-in data are never offered to the model. */

import { PROPOSAL_SCHEMA } from './assistant.js';

// ---------------------------------------------------------------- what the model may read
/** title: field (or function) for the record's name. people: fields that hold person ids.
    date: the field date filters and sorting use. open: what "still open" means. text: long fields. */
export const COLLS = {
  tasks: { ko: '할 일', en: 'Task', title: 'title', fields: ['status', 'priority', 'assignee', 'proposedAssignee', 'due', 'projectId', 'goalId', 'accountId', 'doneAt', 'createdBy', 'signoff'], text: ['description'], people: ['assignee', 'proposedAssignee', 'createdBy'], date: 'due', open: (r) => r.status !== 'done' },
  projects: { ko: '프로젝트', en: 'Project', title: 'name', fields: ['status', 'owner', 'members', 'start', 'due', 'goalId', 'parentId', 'company'], text: ['description'], people: ['owner', 'members'], date: 'due', open: (r) => !['done', 'archived', 'cancelled'].includes(r.status) },
  sprints: { ko: '스프린트', en: 'Sprint', title: 'name', fields: ['projectId', 'status', 'start', 'end', 'goal'], text: [], people: [], date: 'end', open: (r) => r.status !== 'done' },
  goals: { ko: '목표', en: 'Goal', title: 'title', fields: ['owner', 'period', 'level', 'krs', 'pipelines'], text: ['description'], people: ['owner'], date: '' },
  meetings: { ko: '회의', en: 'Meeting', title: 'title', fields: ['date', 'time', 'type', 'attendees', 'owner', 'accountId', 'actions'], text: ['agenda', 'notes', 'decisions'], people: ['owner', 'attendees'], date: 'date' },
  docs: { ko: '문서', en: 'Doc', title: 'title', fields: ['folder', 'kind', 'owner', 'tags'], text: ['body'], people: ['owner'], date: '' },
  chat_channels: { ko: '채널', en: 'Channel', title: 'name', fields: ['topic'], text: [], people: [], date: '' },
  chat_messages: { ko: '메시지', en: 'Message', title: (r) => String(r.text || '').slice(0, 60), fields: ['channelId', 'author', 'at'], text: ['text'], people: ['author'], date: 'at' },
  crm_accounts: { ko: '거래처', en: 'Account', title: 'name', fields: ['nameEn', 'type', 'pipeline', 'stage', 'owner', 'nextAction', 'nextDue', 'region', 'tags', 'referredBy'], text: ['notes'], people: ['owner'], date: 'nextDue', open: (r) => !['lost', 'closed', 'archived'].includes(r.stage) },
  crm_contacts: { ko: '연락처', en: 'Contact', title: 'name', fields: ['title', 'accountId', 'phone', 'email'], text: ['notes'], people: [], date: '' },
  crm_activities: { ko: 'CRM 기록', en: 'CRM log', title: (r) => String(r.text || '').slice(0, 60), fields: ['accountId', 'contactId', 'type', 'date', 'by'], text: ['text'], people: ['by'], date: 'date' },
  inv_invoices: { ko: '계산서', en: 'Invoice', title: 'number', fields: ['dir', 'accountId', 'party', 'issueDate', 'dueDate', 'supply', 'vat', 'total', 'paid', 'paidDate', 'lines'], text: ['notes'], people: [], date: 'dueDate', open: (r) => (Number(r.paid) || 0) < (Number(r.total) || 0) },
  inv_prices: { ko: '계약 단가', en: 'Contract price', title: 'product', fields: ['dir', 'party', 'unit', 'effectiveFrom'], text: ['note'], people: [], date: 'effectiveFrom' },
  cal_away: { ko: '휴가·부재', en: 'Time off', title: (r) => `${r.person || ''} ${r.kind || 'away'}`, fields: ['person', 'kind', 'start', 'end', 'half'], text: ['note'], people: ['person'], date: 'start' },
  cal_events: { ko: '회사 일정', en: 'Company day', title: 'title', fields: ['kind', 'start', 'end'], text: ['note'], people: [], date: 'start' },
  pb_runs: { ko: '플레이북', en: 'Playbook run', title: 'title', fields: ['templateId', 'ko', 'status', 'anchor', 'startedBy', 'accountable', 'subject'], text: [], people: ['startedBy', 'accountable'], date: 'anchor', open: (r) => r.status !== 'done' },
  roles_people: { ko: '역할', en: 'Role', title: 'name', fields: ['korean', 'title_guess', 'status', 'duties'], text: [], people: [], date: '' },
  roles_raci: { ko: '업무 분장', en: 'Duty', title: 'activity', fields: ['area', 'codes', 'external', 'note'], text: [], people: [], date: '' },
  insights: { ko: '주의 필요', en: 'Needs attention', title: 'title', fields: ['titleKo', 'level', 'rule', 'to', 'record', 'at'], text: ['detail'], people: ['to'], date: 'at' },
  activity: { ko: '활동', en: 'Activity', title: 'title', fields: ['at', 'by', 'verb', 'coll', 'rid', 'projectId', 'status', 'target'], text: [], people: ['by', 'target'], date: 'at' },
  people: { ko: '구성원', en: 'Person', title: 'name', fields: ['ko', 'role'], text: [], people: [], date: '' },
};
export const COLL_NAMES = Object.keys(COLLS);

// ---------------------------------------------------------------- dates (Korea has no daylight saving)
export function kstDay(d = new Date()) { return new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10); }
const WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WD_KO = ['일', '월', '화', '수', '목', '금', '토'];
export function weekdayOf(day) { const w = new Date(day + 'T00:00:00Z').getUTCDay(); return { en: WD_EN[w], ko: WD_KO[w] + '요일' }; }
/** A record's date as YYYY-MM-DD in KST (timestamps are converted, plain days kept). */
function dayOf(v) {
  if (typeof v !== 'string' || !v) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const t = Date.parse(v); return isNaN(t) ? (/^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '') : kstDay(new Date(t));
}

// ---------------------------------------------------------------- record helpers
export function titleOf(coll, r) {
  const c = COLLS[coll]; if (!c || !r) return '';
  const t = typeof c.title === 'function' ? c.title(r) : r[c.title];
  return String(t || r.title || r.name || r.id || '').replace(/\s+/g, ' ').trim().slice(0, 120);
}
/** Where a record opens in the app. Same rules as linkFor() in app/core.js. */
export function hrefFor(coll, r) {
  const map = { projects: 'projects/' + r.id, sprints: 'projects/' + (r.projectId || ''), goals: 'goals/' + r.id, meetings: 'meetings/' + r.id, docs: 'docs/' + r.id, chat_messages: 'chat/' + (r.channelId || ''), chat_channels: 'chat/' + r.id, inv_invoices: 'invoices/' + r.id };
  if (map[coll]) return map[coll];
  if (coll === 'tasks') return '';
  if (/^crm_/.test(coll)) return 'crm/' + (r.accountId || r.id);
  if (/^cal_/.test(coll)) return 'calendar';
  if (/^roles_/.test(coll)) return coll === 'roles_people' ? 'roles/' + r.id : 'roles';
  if (/^inv_/.test(coll)) return 'invoices';
  if (coll === 'people') return 'roles/' + r.id;
  if (coll === 'pb_runs') return (r.subject && r.subject.href) || 'playbooks';
  if (coll === 'insights') return (r.record && r.record.href) || 'home';
  if (coll === 'activity') return r.coll === 'projects' ? 'projects/' + r.rid : r.projectId ? 'projects/' + r.projectId : 'home';
  return coll;
}
const clip = (v, n) => { const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const empty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
const isOpen = (coll, r) => { const c = COLLS[coll]; return c && c.open ? !!c.open(r) : true; };

/** Names for ids so the model can write "Gwangsu" and "Brand identity" without another call. */
export function makeNames(data) {
  const n = { people: {}, projects: {}, accounts: {}, channels: {}, goals: {} };
  (data.people || []).forEach((p) => (n.people[p.id] = p.ko ? `${p.name} (${p.ko})` : p.name || p.id));
  (data.projects || []).forEach((p) => (n.projects[p.id] = p.name || p.id));
  (data.crm_accounts || []).forEach((a) => (n.accounts[a.id] = a.nameEn ? `${a.name} (${a.nameEn})` : a.name || a.id));
  (data.chat_channels || []).forEach((c) => (n.channels[c.id] = '#' + (c.name || c.id)));
  (data.goals || []).forEach((g) => (n.goals[g.id] = g.title || g.id));
  return n;
}

/** One record as the model sees it. full=true for get (long text kept), false for lists and search. */
export function compact(coll, r, names, full = false) {
  const c = COLLS[coll]; const out = { collection: coll, id: r.id, title: titleOf(coll, r) };
  const N = names || { people: {}, projects: {}, accounts: {}, channels: {}, goals: {} };
  for (const f of c.fields) {
    let v = r[f]; if (empty(v)) continue;
    if (f === 'lines' && !full) { out.lines = Array.isArray(v) ? v.length : v; continue; }
    if (f === 'actions' && Array.isArray(v)) v = v.map((a) => (a && typeof a === 'object' ? [a.text, a.owner && `(${a.owner})`, a.done ? '[done]' : ''].filter(Boolean).join(' ') : a)).slice(0, full ? 40 : 8);
    if (f === 'krs' && Array.isArray(v)) v = v.map((k) => `${k.title}: ${k.current ?? '?'} of ${k.target ?? '?'}${k.unit ? ' ' + k.unit : ''}`);
    if (f === 'codes' && typeof v === 'object') v = Object.entries(v).filter(([, x]) => x).map(([p, x]) => `${p}=${x}`).join(', ');
    if (f === 'record' && typeof v === 'object') v = `${v.coll || ''}/${v.id || ''}`;
    if (f === 'subject' && typeof v === 'object') v = v.label || v.id || '';
    if (typeof v === 'string') v = clip(v, full ? 400 : 160);
    if (Array.isArray(v) && !full) v = v.slice(0, 12);
    out[f] = v;
  }
  if (r.projectId && N.projects[r.projectId]) out.project = N.projects[r.projectId];
  if (r.accountId && N.accounts[r.accountId]) out.account = N.accounts[r.accountId];
  if (r.channelId && N.channels[r.channelId]) out.channel = N.channels[r.channelId];
  if (r.goalId && N.goals[r.goalId]) out.goal = N.goals[r.goalId];
  for (const t of c.text) if (!empty(r[t])) out[t] = clip(r[t], full ? 4000 : 160);
  if (c.open && !isOpen(coll, r)) out.closed = true;
  if (coll === 'inv_invoices') { const due = (Number(r.total) || 0) - (Number(r.paid) || 0); if (due > 0) out.outstanding = due; }
  return out;
}

// ---------------------------------------------------------------- matching
function haystack(coll, r, names) {
  const c = COLLS[coll]; const parts = [titleOf(coll, r)];
  for (const f of c.fields.concat(c.text)) { const v = r[f]; if (!empty(v)) parts.push(typeof v === 'object' ? JSON.stringify(v) : String(v)); }
  for (const f of c.people) { const v = r[f]; (Array.isArray(v) ? v : [v]).forEach((id) => id && names.people[id] && parts.push(names.people[id])); }
  if (r.accountId && names.accounts[r.accountId]) parts.push(names.accounts[r.accountId]);
  if (r.projectId && names.projects[r.projectId]) parts.push(names.projects[r.projectId]);
  return parts.join(' ').toLowerCase().normalize('NFKC');
}
/** Search words: lower case; very short Latin words and common question words are dropped. Korean particles are trimmed. */
const STOP = new Set(['the', 'and', 'for', 'with', 'what', 'who', 'when', 'where', 'which', 'how', 'are', 'was', 'were', 'did', 'does', 'our', 'any', 'all', 'about', 'this', 'that', 'there', 'have', 'has', 'from', 'into', 'show', 'list', 'tell', 'give', 'me', 'my', 'is', 'of', 'to', 'in', 'on', 'a', 'an', 'week', 'next', 'last', 'today', 'tomorrow', 'month', 'away', 'overdue', 'open', 'much', 'many', 'total', 'we', 'us', 'you', 'they', 'it', '다음', '이번', '지난', '오늘', '내일', '주', '달', '나', '내', '우리', '얼마', '총액', '무엇', '언제', '누가', '어디', '어떤', '알려줘', '보여줘', '있나요', '있어', '뭐야', '관련']);
export function terms(q) {
  return [...new Set(String(q || '').toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u)
    .map((w) => (/[가-힣]/.test(w) && w.length > 2 ? w.replace(/(에서|으로|에게|까지|부터|이랑|하고|은|는|이|가|을|를|의|에|로|와|과|도|만)$/u, '') : w))
    .filter((w) => w && !STOP.has(w) && (w.length > 1 || /[가-힣]/.test(w))))].slice(0, 12);
}

// ---------------------------------------------------------------- the tools
export const TOOLS = [
  {
    name: 'search',
    description: 'Find records by words in their title, fields and text (names of people, accounts and projects count too). Returns the best matches, newest first among equals. Use this first when the question names something: a clinic, a product, a person, a topic.',
    input_schema: {
      type: 'object', additionalProperties: false, required: ['query'],
      properties: {
        query: { type: 'string', description: 'Words to look for, in Korean or English. Try both spellings of a name if the first finds nothing.' },
        collections: { type: 'array', items: { type: 'string', enum: COLL_NAMES }, description: 'Only these collections. Leave out to search all.' },
        limit: { type: 'integer', description: 'At most this many results (default 15, max 40).' },
      },
    },
  },
  {
    name: 'list',
    description: 'List records of one collection with filters, sorted by its date (tasks: due; meetings and CRM logs: date; invoices: due date; time off: start). Returns the total count and the rows. Use for questions like "what is overdue", "who is away next week", "open receivables", "my tasks".',
    input_schema: {
      type: 'object', additionalProperties: false, required: ['collection'],
      properties: {
        collection: { type: 'string', enum: COLL_NAMES },
        person: { type: 'string', description: 'A person id: rows where they are the assignee, owner, attendee, author or similar.' },
        status: { type: 'string', description: 'Exact status or stage, e.g. todo, doing, review, done for tasks; a CRM stage; ar or ap for invoices (direction).' },
        open_only: { type: 'boolean', description: 'true: only open rows (tasks not done, invoices not fully paid, projects not done).' },
        project_id: { type: 'string' },
        account_id: { type: 'string' },
        date_from: { type: 'string', description: 'YYYY-MM-DD, inclusive, on the collection\'s date field.' },
        date_to: { type: 'string', description: 'YYYY-MM-DD, inclusive.' },
        sort: { type: 'string', enum: ['asc', 'desc'], description: 'By date. Default asc (earliest first).' },
        limit: { type: 'integer', description: 'At most this many rows (default 25, max 60).' },
      },
    },
  },
  {
    name: 'get',
    description: 'Open one record in full: long text such as meeting notes, decisions, doc bodies, invoice lines.',
    input_schema: {
      type: 'object', additionalProperties: false, required: ['collection', 'id'],
      properties: { collection: { type: 'string', enum: COLL_NAMES }, id: { type: 'string' } },
    },
  },
  {
    name: 'answer',
    description: 'Give the final answer, and any actions to offer. Call this exactly once, last. Put [1], [2] in the text right after each fact, where n is the position of the record in sources.',
    input_schema: {
      type: 'object', additionalProperties: false, required: ['text', 'sources', 'found'],
      properties: {
        text: { type: 'string', description: 'The answer in the asker\'s language. Short: one to three sentences, or a few "- " lines for lists.' },
        sources: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['collection', 'id'], properties: { collection: { type: 'string' }, id: { type: 'string' } } }, description: 'The records the answer rests on, in the order of their [n] markers. Only records returned by search, list or get.' },
        found: { type: 'boolean', description: 'false when the records do not answer the question.' },
        proposals: PROPOSAL_SCHEMA,
      },
    },
  },
];

/** Runs one read tool against the loaded rows. load(coll) returns the rows the asker can see.
    seen collects every record handed to the model, so its sources can be checked later. */
export async function runTool(name, input, ctx) {
  const { load, names, seen, today } = ctx;
  const i = input && typeof input === 'object' ? input : {};
  const mark = (coll, r) => { seen.set(coll + '/' + r.id, { coll, row: r }); return r; };
  if (name === 'get') {
    if (!COLLS[i.collection]) return { error: 'Unknown collection.' };
    const r = (await load(i.collection)).find((x) => x.id === i.id);
    if (!r) return { error: 'No record with that id here (it may be deleted or not visible to you).' };
    mark(i.collection, r);
    return compact(i.collection, r, names, true);
  }
  if (name === 'search') {
    const words = terms(i.query);
    if (!words.length) return { error: 'Give at least one search word.' };
    const colls = (Array.isArray(i.collections) && i.collections.length ? i.collections : COLL_NAMES).filter((c) => COLLS[c] && c !== 'activity');
    const limit = Math.min(40, Math.max(1, Number(i.limit) || 15));
    const hits = [];
    for (const coll of colls) {
      const dateKey = COLLS[coll].date;
      for (const r of await load(coll)) {
        const h = haystack(coll, r, names); let score = 0;
        for (const w of words) if (h.includes(w)) score += titleOf(coll, r).toLowerCase().includes(w) ? 2 : 1;
        if (score) hits.push({ coll, r, score: score / words.length, day: dateKey ? dayOf(r[dateKey]) : '' });
      }
    }
    hits.sort((a, b) => b.score - a.score || (b.day || '').localeCompare(a.day || ''));
    const best = hits.length ? hits[0].score : 0;
    const keep = hits.filter((h) => h.score >= Math.min(1, best * 0.5)).slice(0, limit);
    return { total: hits.length, results: keep.map((h) => compact(h.coll, mark(h.coll, h.r), names)) };
  }
  if (name === 'list') {
    const coll = i.collection; const c = COLLS[coll];
    if (!c) return { error: 'Unknown collection.' };
    let rows = (await load(coll)).slice();
    if (i.person) rows = rows.filter((r) => c.people.some((f) => (Array.isArray(r[f]) ? r[f].includes(i.person) : r[f] === i.person)));
    if (i.status) rows = rows.filter((r) => [r.status, r.stage, r.dir, r.kind, r.level].includes(i.status));
    if (i.open_only) rows = rows.filter((r) => isOpen(coll, r));
    if (i.project_id) rows = rows.filter((r) => r.projectId === i.project_id || r.id === i.project_id || r.parentId === i.project_id);
    if (i.account_id) rows = rows.filter((r) => r.accountId === i.account_id || r.id === i.account_id);
    const dk = c.date;
    if (dk && (i.date_from || i.date_to)) {
      rows = rows.filter((r) => {
        const d = dayOf(r[dk]); const end = coll === 'cal_away' || coll === 'cal_events' ? dayOf(r.end) || d : d;
        if (!d) return false;
        return (!i.date_from || end >= i.date_from) && (!i.date_to || d <= i.date_to);
      });
    }
    if (dk) { const dir = i.sort === 'desc' ? -1 : 1; rows.sort((a, b) => dir * ((dayOf(a[dk]) || '9999').localeCompare(dayOf(b[dk]) || '9999'))); }
    const limit = Math.min(60, Math.max(1, Number(i.limit) || 25));
    const out = { total: rows.length, today, rows: rows.slice(0, limit).map((r) => compact(coll, mark(coll, r), names)) };
    if (coll === 'inv_invoices') out.outstandingTotal = rows.reduce((a, r) => a + Math.max(0, (Number(r.total) || 0) - (Number(r.paid) || 0)), 0);
    return out;
  }
  return { error: 'Unknown tool.' };
}

// ---------------------------------------------------------------- checking the answer
/** Keeps sources the model actually read, numbers them 1..n, rewrites [n] markers to match and
    drops markers that point at nothing. Returns links the browser can open. */
export function cleanAnswer(raw, seen) {
  const r = raw && typeof raw === 'object' ? raw : {};
  let text = String(r.text || '').replace(/\s*\u2014\s*/g, ', ').trim().slice(0, 4000);
  const given = Array.isArray(r.sources) ? r.sources : [];
  const map = {}; const sources = []; const keys = new Set();
  given.forEach((s, idx) => {
    const k = s && (s.collection + '/' + s.id); const hit = k && seen.get(k);
    if (!hit) return;
    if (!keys.has(k)) { keys.add(k); sources.push(linkOf(hit.coll, hit.row)); }
    map[idx + 1] = sources.findIndex((x) => x.coll + '/' + x.id === k) + 1;
  });
  text = text.replace(/\s?\[(\d+(?:\s*,\s*\d+)*)\]/g, (_, list) => {
    const nums = [...new Set(list.split(',').map((x) => map[Number(x.trim())]).filter(Boolean))];
    return nums.length ? ' ' + nums.map((n) => `[${n}]`).join('') : '';
  });
  return { text, sources, found: r.found !== false, dropped: given.length - Object.keys(map).length };
}
export function linkOf(coll, r) {
  const c = COLLS[coll] || {};
  return { coll, id: r.id, title: titleOf(coll, r), kind: c.en || coll, kindKo: c.ko || coll, href: hrefFor(coll, r) };
}

// ---------------------------------------------------------------- plain search (no AI)
/** Demo mode, AI switched off or budget spent: the same search without a model. */
export async function plainSearch(question, load, people) {
  const names = makeNames({ people, projects: await load('projects'), crm_accounts: await load('crm_accounts'), chat_channels: await load('chat_channels'), goals: await load('goals') });
  const seen = new Map();
  const res = await runTool('search', { query: question, collections: null, limit: 8 }, { load, names, seen, today: kstDay() });
  return (res.results || []).map((x) => linkOf(x.collection, seen.get(x.collection + '/' + x.id).row));
}

// ---------------------------------------------------------------- prompt context
/** The part of the prompt that changes per question (the system prompt and tools stay fixed for caching). */
export function askContext(o) {
  const day = kstDay(o.now || new Date()); const wd = weekdayOf(day);
  const me = (o.people || []).find((p) => p.id === o.asker) || { id: o.asker, name: o.asker };
  const roster = (o.people || []).map((p) => `- ${p.id}: ${p.name}${p.ko ? ' / ' + p.ko : ''}${p.role ? ' (' + p.role + ')' : ''}`).join('\n');
  const hist = (o.history || []).slice(-3).map((h) => `Q: ${clip(h.q, 300)}\nA: ${clip(h.a, 600)}`).join('\n\n');
  const k = new Date((o.now || new Date()).getTime() + 9 * 3600e3); const hm = String(k.getUTCHours()).padStart(2, '0') + ':' + String(k.getUTCMinutes()).padStart(2, '0');
  return `${o.persona ? o.persona + '\n' : ''}<today>${day} (${wd.en}, ${wd.ko}), Korea time</today>\n<now>${hm} Korea time (24-hour)</now>\n<asker>${me.id}: ${me.name}${me.ko ? ' / ' + me.ko : ''}${o.isAdmin ? ' (admin)' : ''}</asker>\n<answer_language>${o.lang === 'en' ? 'English' : 'Korean'}</answer_language>\n<team>\n${roster}\n</team>${hist ? `\n<earlier_in_this_conversation>\n${hist}\n</earlier_in_this_conversation>` : ''}\n${o.request ? `\n<teammate_request from="${o.request.fromName}">\n${clip(o.request.text, 800)}\n</teammate_request>` : ''}\n<message>\n${clip(o.question, 1000)}\n</message>`;
}
