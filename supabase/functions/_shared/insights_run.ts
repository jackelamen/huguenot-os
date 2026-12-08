/* Huguenot OS · OS Insights and the morning briefing, server side. No Deno or network here: the
   database and the model are passed in, so qa/insights.test.mjs runs the whole flow with fakes.
   Writes: insights (rule findings, as 'system'), ai_briefings and ai_runs (as 'ai'), and one
   notification per briefing. Never a business record. */
import { budgetState, monthStartIso, peopleOf, spendOf, type Row, type Settings } from './core.ts';
import { budgetAlert, loadSettings, uid, type Db, type LlmFn } from './pipeline.ts';
// @ts-ignore: plain JavaScript module shared with the browser
import * as I from './insights.js';
import { SYSTEM, userMessage, VERSION } from '../_prompts/morning_brief.ts';

export interface InsightsDb extends Db { remove(coll: string, id: string): Promise<void> }

const SCAN_COLLS = ['tasks', 'meetings', 'crm_accounts', 'crm_activities', 'inv_invoices', 'inv_settings', 'goals', 'projects', 'activity', 'cal_away', 'cal_events', 'people', 'ai_suggestions'];

export async function loadData(db: Db): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  await Promise.all(SCAN_COLLS.map(async (c) => { out[c] = await db.list(c); }));
  out.people = peopleOf(out.people);
  // The activity log only matters for the last few weeks.
  const cut = new Date(Date.now() - 30 * 864e5).toISOString();
  out.activity = out.activity.filter((x) => String(x.at || '') >= cut);
  return out;
}

/** Runs the rules and brings the insights collection in step. */
export async function runScan(db: InsightsDb, o: { now?: Date; data?: Record<string, Row[]>; settings?: Settings } = {}) {
  const now = o.now || new Date();
  const s = o.settings || await loadSettings(db);
  if (!s.enabled || (s as any).insights === false) return { skipped: 'off', open: 0, written: 0, removed: 0 };
  const data = o.data || await loadData(db);
  const config = I.configOf(await db.get('ai_settings', 'insights'));
  const admins = await db.admins();
  const found = I.scan(data, { now, admins, config });
  const existing = await db.list('insights');
  const put = I.reconcile(existing, found, now);
  for (const r of put) await db.put('insights', r);
  const gone = I.expired(existing, now);
  for (const id of gone) await db.remove('insights', id);
  const row = (await db.get('ai_settings', 'pickup')) || { id: 'pickup' };
  await db.put('ai_settings', Object.assign({}, row, { id: 'pickup', scan: now.toISOString(), scanOpen: found.length }));
  return { open: found.length, written: put.length, removed: gone.length, data };
}

export type BriefIn = {
  db: InsightsDb; llm: LlmFn; now?: Date;
  people: { id: string; isAdmin: boolean }[]; // who to write for
  trigger: 'cron' | 'button';
};

/** Writes one briefing per person. AI ranks and writes when it is on and within budget; otherwise the plain version. */
export async function runBriefs(o: BriefIn) {
  const { db } = o; const now = o.now || new Date(); const T = I.kstDay(now);
  const s = await loadSettings(db);
  if (o.trigger === 'cron' && !I.isWorkingDay(T, await db.list('cal_events'))) return { skipped: 'not a working day', written: 0 };
  const scan = await runScan(db, { now, settings: s });
  const data = scan.data || await loadData(db);
  const insights = await db.list('insights');
  let useAi = s.enabled && (s as any).briefing !== false;
  const since = monthStartIso(now);
  let spend = useAi ? spendOf(await db.list('ai_runs', { key: 'at', gte: since }), since) : 0;
  const results: Row[] = [];
  for (const p of o.people) {
    if (o.trigger === 'cron' && I.awayAllDay(p.id, T, data.cal_away)) { results.push({ id: p.id, skipped: 'away' }); continue; }
    const f = I.briefFacts(p.id, data, { now, isAdmin: p.isAdmin, insights });
    let brief: any = null; let run: Row | null = null;
    if (useAi && budgetState(spend, Number(s.monthlyBudgetUsd)) === 'stop') useAi = false;
    if (useAi && f.facts.length) {
      run = { id: 'run_' + uid(), at: now.toISOString(), kind: 'morning_brief', trigger: o.trigger, actor: o.trigger === 'cron' ? 'system' : p.id, person: p.id, promptVersion: VERSION, model: s.model, ok: false, facts: f.facts.length };
      try {
        const res = await o.llm({ system: SYSTEM, user: userMessage(I.briefPrompt(p.id, f, data.people)), schema: I.BRIEF_SCHEMA, model: s.model });
        brief = I.cleanBrief(res.data, f);
        Object.assign(run, { ok: true, model: res.model, inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: res.costUsd, ms: res.ms, created: brief.items.length, dropped: brief.dropped || 0 });
        spend += res.costUsd;
      } catch (e: any) {
        const u = e && e.usage;
        Object.assign(run, { error: String(e && e.message || e).slice(0, 300), code: e && e.code || 'error', inputTokens: u ? u.inputTokens : 0, outputTokens: u ? u.outputTokens : 0 });
      }
      await db.put('ai_runs', run);
    }
    if (!brief) brief = I.plainBrief(f);
    const row = {
      id: `brief_${T}_${p.id}`, to: p.id, date: T, monday: f.monday,
      headline: brief.headline, headlineEn: brief.headlineEn, items: brief.items, rest: brief.rest,
      company: f.company, moved: f.moved, ai: !!(run && run.ok), model: run && run.ok ? run.model : '', runId: run ? run.id : '', promptVersion: run ? VERSION : '',
      at: now.toISOString(), trigger: o.trigger, createdBy: 'ai',
    };
    const old = await db.get('ai_briefings', row.id);
    await db.put('ai_briefings', Object.assign({}, row, old && old.rating ? { rating: old.rating } : {}));
    if (o.trigger === 'cron') {
      await db.put('notifications', { id: 'n_' + uid(), to: p.id, from: 'ai', type: 'ai', at: now.toISOString(), read: false,
        text: `Your morning briefing is ready: ${brief.headlineEn}`, textKo: `오늘 아침 브리핑: ${brief.headline}`, link: { coll: 'ai_briefings', id: row.id, href: 'home/me' } });
    }
    results.push({ id: p.id, items: row.items.length, ai: row.ai });
  }
  if (useAi) await budgetAlert(db, s, spend, now);
  return { written: results.filter((r) => !r.skipped).length, results, open: scan.open };
}
