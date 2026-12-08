/* Huguenot OS · meeting notes to suggestions. No Deno or network here: the database and the model
   are passed in, so qa/ai.test.mjs can run the whole flow with fakes.
   Writes, as the system actor 'ai': ai_runs (one per model call), ai_suggestions, and for imports
   from the notes inbox or Drive folder, one notification to the meeting owner. Nothing else. */
import {
  budgetState, cleanExtraction, contextBlock, costUsd, EXTRACT_SCHEMA, kst, monthStartIso, peopleOf, settingsOf, spendOf, withoutRepeats,
  type Row, type Settings,
} from './core.ts';
import { SYSTEM, userMessage, VERSION } from '../_prompts/meeting_extract.ts';

export interface Db {
  get(coll: string, id: string): Promise<Row | null>;
  list(coll: string, since?: { key: string; gte: string }): Promise<Row[]>;
  put(coll: string, row: Row): Promise<void>;
  admins(): Promise<string[]>;
}
export type LlmFn = (o: { system: string; user: string; schema: Record<string, unknown>; model?: string }) =>
  Promise<{ data: any; model: string; inputTokens: number; outputTokens: number; costUsd: number; ms: number }>;

export class AiError extends Error {
  code: string; status: number;
  constructor(code: string, message: string, status = 400) { super(message); this.code = code; this.status = status; }
}
const count = (v: unknown) => (Array.isArray(v) ? v.length : -1);
export const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);

export async function loadSettings(db: Db): Promise<Settings> { return settingsOf(await db.get('ai_settings', 'main')); }

/** Throws when AI is off or this month's budget is spent. Returns the spend so far. */
export async function guard(db: Db, s: Settings, feature: 'meetings' | 'intakeEmail' | 'intakeDrive' | 'briefing', now = new Date()): Promise<number> {
  if (!s.enabled) throw new AiError('ai_off', 'AI is switched off in Settings > AI.', 403);
  if (!s[feature]) throw new AiError('feature_off', 'This AI feature is switched off in Settings > AI.', 403);
  const since = monthStartIso(now);
  const spend = spendOf(await db.list('ai_runs', { key: 'at', gte: since }), since);
  if (budgetState(spend, Number(s.monthlyBudgetUsd)) === 'stop') throw new AiError('budget', 'AI paused: this month\'s budget is used up. An admin can raise it in Settings > AI.', 402);
  return spend;
}

export type ExtractIn = {
  db: Db; llm: LlmFn; meetingId: string; actor: string;
  trigger: 'button' | 'paste' | 'email' | 'drive';
  now?: Date;
};
export type ExtractOut = { runId: string; created: number; dropped: number; repeats: number; costUsd: number; suggestions: Row[] };

export async function extractMeeting(o: ExtractIn): Promise<ExtractOut> {
  const { db } = o; const now = o.now || new Date();
  const s = await loadSettings(db);
  const spendBefore = await guard(db, s, o.trigger === 'email' ? 'intakeEmail' : o.trigger === 'drive' ? 'intakeDrive' : 'meetings', now);
  const meeting = await db.get('meetings', o.meetingId);
  if (!meeting) throw new AiError('not_found', 'That meeting no longer exists.', 404);
  const notes = String(meeting.notes || '').trim();
  if (notes.length < 30) throw new AiError('no_notes', 'Add or import the meeting notes first.', 422);

  const [people, projects, accounts, existing] = await Promise.all([
    db.list('people').then(peopleOf), db.list('projects'), db.list('crm_accounts'),
    db.list('ai_suggestions').then((r) => r.filter((x) => x.meetingId === meeting.id)),
  ]);
  const ctx = { people, projects, accounts, meeting };
  const runId = 'run_' + uid();
  const run: Row = { id: runId, at: now.toISOString(), kind: 'meeting_extract', trigger: o.trigger, actor: o.actor, meetingId: meeting.id, promptVersion: VERSION, model: s.model, ok: false };

  let res;
  try {
    res = await o.llm({ system: SYSTEM, user: userMessage(contextBlock(ctx), notes), schema: EXTRACT_SCHEMA, model: s.model });
  } catch (e: any) {
    const u = e && e.usage;
    await db.put('ai_runs', Object.assign(run, { error: String(e && e.message || e).slice(0, 300), code: e && e.code || 'error',
      inputTokens: u ? u.inputTokens : 0, outputTokens: u ? u.outputTokens : 0,
      costUsd: u ? costUsd(u.model, u.inputTokens, u.outputTokens) : 0 }));
    throw new AiError(e && e.code || 'llm', String(e && e.message || 'The AI call failed.'), 502);
  }

  const { drafts, dropped } = cleanExtraction(res.data, { source: notes, ...ctx });
  const fresh = withoutRepeats(drafts, meeting, existing);
  const to = meeting.owner || meeting.createdBy || o.actor;
  const at = now.toISOString();
  const suggestions = fresh.map((d) => ({
    id: 'sug_' + uid(), kind: d.kind, status: 'pending', to, meetingId: meeting.id, meetingTitle: meeting.title || '',
    payload: d.payload, needs: d.needs, confidence: d.confidence,
    source: { type: 'meeting', id: meeting.id, quote: d.quote, via: o.trigger },
    runId, model: res.model, promptVersion: VERSION, at, createdBy: 'ai',
  }));
  for (const x of suggestions) await db.put('ai_suggestions', x);
  await db.put('ai_runs', Object.assign(run, { ok: true, model: res.model, inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: res.costUsd, ms: res.ms, created: suggestions.length, dropped, repeats: drafts.length - fresh.length,
    returned: { actions: count(res.data?.actions), decisions: count(res.data?.decisions), crm: count(res.data?.crm) } }));

  // The owner hears once per import, not once per item. A person who pressed the button is looking at the result already.
  if ((o.trigger === 'email' || o.trigger === 'drive') && to) {
    const n = suggestions.length;
    await db.put('notifications', { id: 'n_' + uid(), to, from: 'ai', type: 'ai', at, read: false,
      text: n ? `AI read the notes for “${meeting.title}” and has ${n} suggestion${n === 1 ? '' : 's'} for you to review` : `Notes for “${meeting.title}” were imported. AI found nothing to suggest.`,
      textKo: n ? `“${meeting.title}” 회의록을 AI가 읽고 검토할 제안 ${n}건을 만들었습니다` : `“${meeting.title}” 회의록을 가져왔습니다. AI가 제안할 내용은 없었습니다.`,
      link: { coll: 'meetings', id: meeting.id, href: 'meetings/' + meeting.id } });
  }
  await budgetAlert(db, s, spendBefore + res.costUsd, now);
  return { runId, created: suggestions.length, dropped, repeats: drafts.length - fresh.length, costUsd: res.costUsd, suggestions };
}

/** At 80% of the monthly budget, admins are told once that month. */
export async function budgetAlert(db: Db, s: Settings, spend: number, now = new Date()) {
  const month = kst(now).month;
  if (budgetState(spend, Number(s.monthlyBudgetUsd)) === 'ok' || s.alertedMonth === month) return;
  const cap = Number(s.monthlyBudgetUsd);
  for (const to of await db.admins()) {
    await db.put('notifications', { id: 'n_' + uid(), to, from: 'ai', type: 'ai', at: now.toISOString(), read: false,
      text: `AI has used $${spend.toFixed(2)} of its $${cap} budget this month`, textKo: `이번 달 AI 예산 $${cap} 중 $${spend.toFixed(2)}를 사용했습니다`,
      link: { coll: 'ai_settings', id: 'main', href: 'ai' } });
  }
  const row = (await db.get('ai_settings', 'main')) || { id: 'main' };
  await db.put('ai_settings', Object.assign({}, row, { id: 'main', alertedMonth: month }));
}
