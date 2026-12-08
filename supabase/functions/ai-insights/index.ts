/* OS Insights and the morning briefing. POST { action: 'scan' | 'brief' }. Deploy with verify_jwt off.
   scan   runs the plain rules (no AI, no cost) and updates the insights collection.
          pg_cron every 15 minutes, or any signed-in member ("Check now").
   brief  writes morning briefings (ai_briefings) after a fresh scan.
          pg_cron at 07:50 KST Monday to Friday: every active member, skipping public holidays, company
          closed days and anyone away all day; each person gets a notification.
          A signed-in member ("Make my briefing now"): only their own, any day.
          AI ranks and writes when Settings > AI has it on and the budget allows; otherwise the plain version.
   pg_cron calls carry x-cron-secret, checked against the vault (supabase/schedule.sql). */
import { caller, CORS, db, fromCron, json, members } from '../_shared/db.ts';
import { llm } from '../_shared/llm.ts';
import { runBriefs, runScan } from '../_shared/insights_run.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const action = body && body.action === 'brief' ? 'brief' : 'scan';
    const cron = await fromCron(req);
    const me = cron ? null : await caller(req);
    if (!cron && (!me || me.role === 'viewer')) return json({ error: 'Sign in as a team member.', code: 'auth' }, 401);
    if (action === 'scan') { const { data: _d, ...out } = await runScan(db) as any; return json(out); }
    const people = cron
      ? (await members()).filter((m) => m.active && m.role !== 'viewer' && m.person_id).map((m) => ({ id: m.person_id, isAdmin: m.role === 'admin' }))
      : [{ id: me!.person_id, isAdmin: me!.isAdmin }];
    return json(await runBriefs({ db, llm, people, trigger: cron ? 'cron' : 'button' }));
  } catch (e: any) {
    console.error('ai-insights', e);
    return json({ error: String(e && e.message || e), code: e && e.code || 'error' }, 500);
  }
});
