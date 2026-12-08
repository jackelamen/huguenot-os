/* Huguenot OS · Ask the OS (v2.2), server side. No Deno or network here: the rows, the database and
   the model are passed in, so qa/ask.test.mjs runs the whole flow with fakes.
   - load(coll) reads as the person asking (row-level security applies), so the model never sees
     more than they could open in the app.
   - Writes only one ai_runs row per question (tokens, cost, which tools ran). The question and the
     answer are not stored. */
import { budgetState, monthStartIso, peopleOf, spendOf, kst, type Row } from './core.ts';
import { AiError, budgetAlert, loadSettings, uid, type Db } from './pipeline.ts';
// @ts-ignore: plain JavaScript module shared with the browser
import * as A from './ask.js';
// @ts-ignore: plain JavaScript module shared with the browser
import * as P from './assistant.js';
import { SYSTEM, userMessage, VERSION } from '../_prompts/ask.ts';

/** One model turn. Messages and content blocks are passed through unchanged (thinking blocks included). */
export type ChatFn = (o: { system: string; tools: any[]; messages: any[]; model: string }) => Promise<{
  content: any[]; stop_reason: string | null; usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
}>;

export const MAX_ROUNDS = 6;
export const DAILY_LIMIT = 60; // questions per person per Korean day
const PRICE: Record<string, { in: number; out: number }> = { 'claude-haiku-5-5': { in: 0.1, out: 0.5 }, 'claude-sonnet-5-5': { in: 2, out: 10 } };

/** USD for one turn, cache writes at 1.25x and cache reads at 0.1x the input price. */
export function turnCost(model: string, u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }): number {
  const p = PRICE[model] || PRICE['claude-haiku-5-5'];
  const usd = ((u.input_tokens || 0) * p.in + (u.cache_creation_input_tokens || 0) * p.in * 1.25 + (u.cache_read_input_tokens || 0) * p.in * 0.1 + (u.output_tokens || 0) * p.out) / 1e6;
  return Math.round(usd * 1e7) / 1e7;
}

export type AskIn = {
  db: Db; chat: ChatFn; load: (coll: string) => Promise<Row[]>;
  asker: { id: string; isAdmin: boolean };
  question: string; history?: { q: string; a: string }[]; lang: 'ko' | 'en'; now?: Date;
  /** The asker's own assistant (soul and memory), read with their sign-in. Missing = defaults. */
  loadPrivate?: () => Promise<{ soul?: any; memories?: { text: string; at?: string }[] }>;
  /** Reply mode: a teammate's request to the asker. The model drafts the reply; the asker reviews and sends it. */
  request?: { from: string; text: string };
};
export type AskOut = { text: string; sources: any[]; found: boolean; proposals: any[]; assistant: { name: string }; rounds: number; costUsd: number; runId: string };

export async function ask(o: AskIn): Promise<AskOut> {
  const now = o.now || new Date();
  const question = String(o.question || '').trim();
  if (question.length < 2) throw new AiError('bad_request', 'Type a question first.', 400);
  if (question.length > 1000) throw new AiError('bad_request', 'Keep the question under 1,000 characters.', 400);
  const s: any = await loadSettings(o.db);
  if (!s.enabled) throw new AiError('ai_off', 'AI is switched off in Settings > AI.', 403);
  if (s.ask === false) throw new AiError('feature_off', 'Ask the OS is switched off in Settings > AI.', 403);
  const since = monthStartIso(now);
  const runs = await o.db.list('ai_runs', { key: 'at', gte: since });
  const spendBefore = spendOf(runs, since);
  if (budgetState(spendBefore, Number(s.monthlyBudgetUsd)) === 'stop') throw new AiError('budget', 'AI paused: this month\'s budget is used up. An admin can raise it in Settings > AI.', 402);
  const day = kst(now).date;
  const todays = runs.filter((r) => r.kind === 'ask' && r.actor === o.asker.id && kst(new Date(r.at)).date === day).length;
  if (todays >= DAILY_LIMIT) throw new AiError('daily_limit', `You have asked ${DAILY_LIMIT} questions today. Ask again tomorrow.`, 429);

  // Rows are loaded once per collection and kept for the rest of this question.
  const cache = new Map<string, Promise<Row[]>>();
  const load = (c: string) => { if (!A.COLLS[c]) return Promise.resolve([] as Row[]); if (!cache.has(c)) cache.set(c, o.load(c).catch(() => [] as Row[])); return cache.get(c)!; };
  const people = peopleOf(await load('people'));
  cache.set('people', Promise.resolve(people));
  const [projects, crm_accounts, chat_channels, goals] = await Promise.all(['projects', 'crm_accounts', 'chat_channels', 'goals'].map(load));
  const names = A.makeNames({ people, projects, crm_accounts, chat_channels, goals });
  const seen = new Map();
  const ctx = { load, names, seen, today: day };

  const priv = o.loadPrivate ? await o.loadPrivate().catch(() => ({})) : {};
  const memories = Array.isArray((priv as any).memories) ? (priv as any).memories : [];
  const mePerson = people.find((p: any) => p.id === o.asker.id) || { id: o.asker.id };
  const lang = P.answerLang((priv as any).soul, o.lang);
  const soul = P.soulFor((priv as any).soul, mePerson, lang);
  const persona = P.personaBlock({ soul, memories });

  const model = s.model || 'claude-haiku-5-5';
  const request = o.request ? { fromName: names.people[o.request.from] || o.request.from, text: String(o.request.text || '') } : null;
  const messages: any[] = [{ role: 'user', content: userMessage(A.askContext({ now, asker: o.asker.id, isAdmin: o.asker.isAdmin, people, history: request ? [] : o.history, question, lang, persona, request })) }];
  const runId = 'run_' + uid();
  const run: Row = { id: runId, at: now.toISOString(), kind: 'ask', trigger: request ? 'reply' : 'button', actor: o.asker.id, lang: o.lang, promptVersion: VERSION, model, ok: false, rounds: 0, tools: [] as string[], inputTokens: 0, outputTokens: 0, costUsd: 0 };
  const t0 = Date.now();
  let final: any = null; let lastText = '';
  try {
    for (let round = 1; round <= MAX_ROUNDS + 1 && !final; round++) {
      const lastRound = round > MAX_ROUNDS;
      const res = await o.chat({ system: SYSTEM, tools: lastRound ? A.TOOLS.filter((t: any) => t.name === 'answer') : A.TOOLS, messages, model });
      run.rounds = round;
      run.inputTokens += (res.usage.input_tokens || 0) + (res.usage.cache_read_input_tokens || 0) + (res.usage.cache_creation_input_tokens || 0);
      run.outputTokens += res.usage.output_tokens || 0;
      run.costUsd = Math.round((run.costUsd + turnCost(model, res.usage)) * 1e7) / 1e7;
      if (res.stop_reason === 'refusal') throw new AiError('refused', 'The AI declined to answer this question.', 422);
      const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
      if (text) lastText = text;
      const calls = res.content.filter((b) => b.type === 'tool_use');
      const ans = calls.find((b) => b.name === 'answer');
      if (ans) { final = ans.input; break; }
      if (!calls.length) { if (lastText) final = { text: lastText, sources: [], found: true }; break; }
      messages.push({ role: 'assistant', content: res.content });
      const results: any[] = [];
      for (const c of calls) {
        (run.tools as string[]).push(c.name);
        let out: any;
        try { out = await A.runTool(c.name, c.input, ctx); } catch (e: any) { out = { error: String(e && e.message || e).slice(0, 200) }; }
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out).slice(0, 60000), ...(out && out.error ? { is_error: true } : {}) });
      }
      if (round === MAX_ROUNDS) results.push({ type: 'text', text: 'That was the last lookup. Call the answer tool now with what you have.' });
      messages.push({ role: 'user', content: results });
    }
    if (!final) throw new AiError('no_answer', 'The AI could not finish an answer. Try asking more simply.', 502);
    const out = A.cleanAnswer(final, seen);
    if (!out.text) throw new AiError('no_answer', 'The AI returned an empty answer. Try again.', 502);
    const proposals = request ? [] : P.cleanProposals(final.proposals, { names, seen, asker: o.asker.id, today: day, memories });
    Object.assign(run, { ok: true, found: out.found, sources: out.sources.length, dropped: out.dropped, proposals: proposals.map((p: any) => p.kind), memories: memories.length, ms: Date.now() - t0 });
    await o.db.put('ai_runs', run);
    await budgetAlert(o.db, s, spendBefore + run.costUsd, now);
    return { text: out.text, sources: out.sources, found: out.found, proposals, assistant: { name: soul.name }, rounds: run.rounds, costUsd: run.costUsd, runId };
  } catch (e: any) {
    Object.assign(run, { error: String(e && e.message || e).slice(0, 300), code: e && e.code || 'error', ms: Date.now() - t0 });
    await o.db.put('ai_runs', run).catch(() => {});
    if (e instanceof AiError) throw e;
    throw new AiError(e && e.code || 'llm', String(e && e.message || 'The AI call failed.'), 502);
  }
}
