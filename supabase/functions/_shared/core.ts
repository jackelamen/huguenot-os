/* Huguenot OS · AI layer, pure logic (no Deno or network). Shared by the edge functions and
   tested with Node (qa/ai.test.mjs). Rules from the v2 plan:
   - AI only suggests: every output becomes an ai_suggestions row that a person answers.
   - Every suggestion carries a quote from the source; if the quote is not in the source, it is dropped.
   - Blank over guess: unknown owners, dates, projects and accounts stay empty. */

export type Row = Record<string, any> & { id: string };

// ---------------------------------------------------------------- models and prices
/** USD per million tokens (checked 7 Dec 2026). Haiku 5.5 costs more past 100K prompt tokens. */
export const PRICES: Record<string, { in: number; out: number; longIn?: number; longOut?: number; longAt?: number }> = {
  'claude-haiku-5-5': { in: 0.1, out: 0.5, longIn: 0.5, longOut: 2.5, longAt: 100_000 },
  'claude-sonnet-5-5': { in: 2, out: 10 },
};
export const DEFAULT_MODEL = 'claude-haiku-5-5';

export function costUsd(model: string, inputTokens: number, outputTokens: number): number {
  const p = PRICES[model] || PRICES[DEFAULT_MODEL];
  const long = p.longAt != null && inputTokens > p.longAt;
  const usd = (inputTokens * (long ? p.longIn! : p.in) + outputTokens * (long ? p.longOut! : p.out)) / 1e6;
  return Math.round(usd * 1e6) / 1e6;
}

// ---------------------------------------------------------------- settings and budget
export const DEFAULT_SETTINGS = {
  enabled: true,
  meetings: true, // read meeting notes and suggest tasks, decisions and CRM updates
  intakeEmail: true, // notes inbox (Gmail), picked up by the Apps Script in tools/apps-script
  intakeDrive: true, // shared Drive folder 회의록 수신함
  insights: true, // OS Insights: plain rules, no AI and no cost (supabase/functions/_shared/insights.js)
  briefing: true, // morning briefing at 07:50 KST, ranked and written by AI
  ask: true, // Ask the OS: read-only questions under the asker's own sign-in (ai-ask)
  monthlyBudgetUsd: 10,
  model: DEFAULT_MODEL,
  inboxAddress: 'huguenothealthcare+notes@gmail.com',
  driveFolder: '회의록 수신함',
};
export type Settings = typeof DEFAULT_SETTINGS & { alertedMonth?: string; heartbeat?: Record<string, string> };
export function settingsOf(row: Row | null | undefined): Settings {
  return Object.assign({}, DEFAULT_SETTINGS, row || {}) as Settings;
}

/** Korea has no daylight saving: KST is always UTC+9. */
export function kst(d: Date = new Date()) {
  const k = new Date(d.getTime() + 9 * 3600e3).toISOString();
  return { date: k.slice(0, 10), month: k.slice(0, 7), time: k.slice(11, 16) };
}
/** Start of the KST month of `d`, as a UTC ISO string (for filtering ai_runs.at). */
export function monthStartIso(d: Date = new Date()): string {
  const m = kst(d).month;
  return new Date(Date.parse(m + '-01T00:00:00+09:00')).toISOString();
}
export function spendOf(runs: Row[], sinceIso: string): number {
  return runs.filter((r) => String(r.at || '') >= sinceIso).reduce((a, r) => a + (Number(r.costUsd) || 0), 0);
}
/** ok below 80% of the cap, warn from 80%, stop at 100%. */
export function budgetState(spend: number, cap: number): 'ok' | 'warn' | 'stop' {
  if (!(cap > 0)) return 'stop';
  return spend >= cap ? 'stop' : spend >= cap * 0.8 ? 'warn' : 'ok';
}

// ---------------------------------------------------------------- text helpers
/** For comparing quotes and titles: lower case, letters (any script) and digits only. */
export function norm(s: unknown): string {
  return String(s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');
}
function words(s: string): string[] {
  return String(s || '').toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
}
/** True when the quote is in the source, ignoring spacing and punctuation; or nearly all its words are. */
export function quoteFound(quote: string, source: string): boolean {
  const q = norm(quote);
  if (q.length < 4) return false;
  if (norm(source).includes(q)) return true;
  const qw = words(quote); if (qw.length < 4) return false;
  const sw = new Set(words(source));
  return qw.filter((w) => sw.has(w)).length / qw.length >= 0.85;
}
export function htmlToText(html: string): string {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n').replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** Meeting title from a mail subject: drops Fwd/Re and Granola's wrappers. */
export function cleanSubject(s: string): string {
  let t = String(s || '').trim();
  for (let i = 0; i < 4; i++) t = t.replace(/^(re|fw|fwd|전달|회신)\s*:\s*/i, '').trim();
  t = t.replace(/^(meeting notes|notes|회의록)\s*[:\-–]\s*/i, '').replace(/\s*[\-–|]\s*granola$/i, '').trim();
  return t.slice(0, 140) || 'Imported meeting';
}

// ---------------------------------------------------------------- dates
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function validDay(s: unknown): string {
  if (typeof s !== 'string' || !DAY.test(s)) return '';
  const d = new Date(s + 'T00:00:00Z');
  return isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? '' : s;
}
/** Saturday or Sunday moves to Monday. Public holidays are handled in the browser with HHOS_CAL on accept. */
export function toWeekday(s: string): string {
  if (!s) return s;
  const d = new Date(s + 'T00:00:00Z'); const w = d.getUTCDay();
  if (w === 6) d.setUTCDate(d.getUTCDate() + 2); else if (w === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const WEEKDAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
export function weekdayOf(s: string) { const w = new Date(s + 'T00:00:00Z').getUTCDay(); return { en: WEEKDAY_EN[w], ko: WEEKDAY_KO[w] + '요일' }; }

// ---------------------------------------------------------------- people
/** Same as DEFAULT_PEOPLE in app/core.js, used when the people collection is still empty. */
export const DEFAULT_PEOPLE = [
  { id: 'gscho', name: 'Gwangsu Cho', ko: '조광수', role: 'Sales & Management' },
  { id: 'jwsong', name: 'Jungwoo Song', ko: '송정우', role: 'Business Development & Strategy' },
  { id: 'sklee', name: 'Sunkyung Lee', ko: '이선경', role: 'Distribution Operations' },
  { id: 'cspark', name: 'Changsoo Park', ko: '박창수', role: 'Logistics & Marketing Operations' },
  { id: 'jack', name: 'Jack', ko: '', role: 'Creative Director' },
];
export function peopleOf(rows: Row[]): Row[] { return rows.length ? rows : (DEFAULT_PEOPLE as Row[]); }
/** Person id for an email address: members list first, then the email on a person. */
export function personForEmail(email: string, members: { email: string; person_id: string; active?: boolean }[], people: Row[]): string {
  const e = String(email || '').trim().toLowerCase(); if (!e) return '';
  const m = members.find((x) => x.email === e && x.active !== false);
  if (m) return m.person_id;
  const p = people.find((x) => String(x.email || '').trim().toLowerCase() === e);
  return p ? p.id : '';
}
/** Gmail's Authentication-Results header: the sender must pass DKIM or SPF. */
export function senderVerified(authResults: string): boolean {
  const a = String(authResults || '').toLowerCase();
  return /\bdkim=pass\b/.test(a) || /\bspf=pass\b/.test(a);
}
export function emailOf(from: string): string {
  const m = String(from || '').match(/<([^>]+)>/); return (m ? m[1] : String(from || '')).trim().toLowerCase();
}

// ---------------------------------------------------------------- meeting matching (intake)
/** The meeting a received note belongs to: within a day, the sender attends or owns it, and the title is close. */
export function matchMeeting(meetings: Row[], o: { person: string; date: string; title: string }): Row | null {
  const tw = new Set(words(o.title)); let best: Row | null = null; let bestScore = 0;
  for (const m of meetings) {
    if (!m.date || Math.abs(Date.parse(m.date) - Date.parse(o.date)) > 86400e3) continue;
    const mine = m.owner === o.person || m.createdBy === o.person || (Array.isArray(m.attendees) && m.attendees.includes(o.person));
    if (!mine) continue;
    const mw = words(m.title || '');
    const overlap = mw.length && tw.size ? mw.filter((w) => tw.has(w)).length / Math.max(mw.length, tw.size) : 0;
    const same = norm(m.title) && (norm(m.title) === norm(o.title) || norm(o.title).includes(norm(m.title)) || norm(m.title).includes(norm(o.title)));
    const score = (same ? 1 : overlap) + (m.date === o.date ? 0.1 : 0);
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return bestScore >= 0.5 ? best : null;
}

// ---------------------------------------------------------------- extraction schema
const str = { type: 'string' };
const strOrNull = { type: ['string', 'null'] };
export const EXTRACT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['actions', 'decisions', 'crm'],
  properties: {
    actions: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['title_ko', 'title_en', 'assignee', 'due', 'project_id', 'account_id', 'quote', 'confidence'],
        properties: {
          title_ko: str, title_en: str,
          assignee: strOrNull, due: strOrNull, project_id: strOrNull, account_id: strOrNull,
          quote: str, confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
    decisions: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['text_ko', 'text_en', 'quote'], properties: { text_ko: str, text_en: str, quote: str } },
    },
    crm: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['kind', 'account_id', 'text_ko', 'text_en', 'due', 'quote'],
        properties: { kind: { type: 'string', enum: ['activity', 'next_action'] }, account_id: str, text_ko: str, text_en: str, due: strOrNull, quote: str },
      },
    },
  },
};

// ---------------------------------------------------------------- prompt context
export function contextBlock(o: { people: Row[]; projects: Row[]; accounts: Row[]; meeting: Row }): string {
  const m = o.meeting; const wd = m.date ? weekdayOf(m.date) : null;
  const roster = o.people.map((p) => `- ${p.id}: ${p.name}${p.ko ? ' / ' + p.ko : ''}${p.role ? ' (' + p.role + ')' : ''}`).join('\n');
  const projects = o.projects.filter((p) => p.status !== 'done' && p.status !== 'archived').slice(0, 60).map((p) => `- ${p.id}: ${p.name}`).join('\n') || '- none';
  const accounts = o.accounts.slice(0, 200).map((a) => `- ${a.id}: ${a.name}`).join('\n') || '- none';
  const att = (m.attendees || []).join(', ') || 'unknown';
  const existing = (m.actions || []).filter((a: Row) => a.text).map((a: Row) => '- ' + a.text).join('\n') || '- none';
  return `<meeting>\ntitle: ${m.title || ''}\ndate: ${m.date || 'unknown'}${wd ? ` (${wd.en}, ${wd.ko})` : ''}\nattendees: ${att}\nlinked account: ${m.accountId || 'none'}\n</meeting>\n\n<team>\n${roster}\n</team>\n\n<projects>\n${projects}\n</projects>\n\n<crm_accounts>\n${accounts}\n</crm_accounts>\n\n<already_recorded_action_items>\n${existing}\n</already_recorded_action_items>`;
}

// ---------------------------------------------------------------- validating model output
export type Draft = { kind: 'task' | 'decision' | 'crm_activity' | 'crm_next'; payload: Row | Record<string, any>; quote: string; confidence: string; needs: string[] };

/** Turns the model's JSON into suggestion drafts. Unknown ids and bad dates become blanks; unquoted items are dropped. */
export function cleanExtraction(raw: any, o: { source: string; people: Row[]; projects: Row[]; accounts: Row[]; meeting: Row }): { drafts: Draft[]; dropped: number } {
  const ids = (rows: Row[]) => new Set(rows.map((r) => r.id));
  const P = ids(o.people), PR = ids(o.projects), A = ids(o.accounts);
  const pick = (v: unknown, set: Set<string>) => (typeof v === 'string' && set.has(v) ? v : '');
  const txt = (v: unknown, n = 300) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const drafts: Draft[] = []; let dropped = 0;
  const seen = new Set<string>();
  const ok = (quote: string, key: string) => {
    if (!quote || !quoteFound(quote, o.source)) { dropped++; return false; }
    const k = norm(key); if (!k || seen.has(k)) { dropped++; return false; }
    seen.add(k); return true;
  };
  const r = raw && typeof raw === 'object' ? raw : {};
  for (const a of Array.isArray(r.actions) ? r.actions : []) {
    const title = txt(a.title_ko) || txt(a.title_en); const quote = txt(a.quote, 500);
    if (!title || !ok(quote, title)) continue;
    const assignee = pick(a.assignee, P); const due = toWeekday(validDay(a.due));
    const needs = [!assignee && 'assignee', !due && 'due'].filter(Boolean) as string[];
    drafts.push({ kind: 'task', quote, confidence: ['high', 'medium', 'low'].includes(a.confidence) ? a.confidence : 'low', needs,
      payload: { title, titleEn: txt(a.title_en), assignee, due, projectId: pick(a.project_id, PR), accountId: pick(a.account_id, A) || (o.meeting.accountId && A.has(o.meeting.accountId) ? o.meeting.accountId : '') } });
  }
  for (const d of Array.isArray(r.decisions) ? r.decisions : []) {
    const text = txt(d.text_ko) || txt(d.text_en); const quote = txt(d.quote, 500);
    if (!text || !ok(quote, 'd' + text)) continue;
    drafts.push({ kind: 'decision', quote, confidence: 'high', needs: [], payload: { text, textEn: txt(d.text_en) } });
  }
  for (const c of Array.isArray(r.crm) ? r.crm : []) {
    const accountId = pick(c.account_id, A); const text = txt(c.text_ko) || txt(c.text_en); const quote = txt(c.quote, 500);
    if (!accountId || !text) { dropped++; continue; }
    if (!ok(quote, c.kind + accountId + text)) continue;
    const next = c.kind === 'next_action';
    drafts.push({ kind: next ? 'crm_next' : 'crm_activity', quote, confidence: 'medium', needs: next && !validDay(c.due) ? ['due'] : [],
      payload: { accountId, text, textEn: txt(c.text_en), due: next ? toWeekday(validDay(c.due)) : '' } });
  }
  return { drafts, dropped };
}

/** Drops drafts already on the meeting or already suggested for it (whatever the answer was). */
export function withoutRepeats(drafts: Draft[], meeting: Row, existing: Row[]): Draft[] {
  const have = new Set<string>();
  (meeting.actions || []).forEach((a: Row) => have.add('task' + norm(a.text)));
  String(meeting.decisions || '').split('\n').forEach((l) => have.add('decision' + norm(l)));
  existing.forEach((s) => have.add(s.kind + norm(s.payload && (s.payload.title || s.payload.text))));
  return drafts.filter((d) => !have.has(d.kind + norm(d.payload.title || d.payload.text)));
}
