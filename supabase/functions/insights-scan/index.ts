/* POST: runs the OS Insights rules and updates the insights collection. Plain rules, no AI, no cost.
   Called by pg_cron every 15 minutes (header x-cron-secret, checked against the vault) and by any
   signed-in member from Inbox > Needs attention ("Check now"). Deploy with verify_jwt off. */
import { caller, CORS, db, fromCron, json } from '../_shared/db.ts';
import { runScan } from '../_shared/insights_run.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    if (!(await fromCron(req))) {
      const me = await caller(req);
      if (!me || me.role === 'viewer') return json({ error: 'Sign in as a team member.', code: 'auth' }, 401);
    }
    const { data: _d, ...out } = await runScan(db) as any;
    return json(out);
  } catch (e: any) {
    console.error('insights-scan', e);
    return json({ error: String(e && e.message || e), code: 'error' }, 500);
  }
});
