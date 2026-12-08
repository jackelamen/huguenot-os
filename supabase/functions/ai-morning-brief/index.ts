/* POST: writes morning briefings (ai_briefings), after a fresh insights scan.
   - pg_cron at 07:50 KST, Monday to Friday (header x-cron-secret): every active member, skipping
     public holidays, company closed days and anyone away all day. Each person gets a notification.
   - A signed-in member ("Make my briefing now"): only their own, any day.
   AI ranks and writes when Settings > AI has it on and the month's budget allows; otherwise the
   plain version is written from the same facts. Deploy with verify_jwt off. */
import { caller, CORS, db, fromCron, json, members } from '../_shared/db.ts';
import { llm } from '../_shared/llm.ts';
import { runBriefs } from '../_shared/insights_run.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    if (await fromCron(req)) {
      const people = (await members()).filter((m) => m.active && m.role !== 'viewer' && m.person_id).map((m) => ({ id: m.person_id, isAdmin: m.role === 'admin' }));
      return json(await runBriefs({ db, llm, people, trigger: 'cron' }));
    }
    const me = await caller(req);
    if (!me || me.role === 'viewer') return json({ error: 'Sign in as a team member.', code: 'auth' }, 401);
    const out = await runBriefs({ db, llm, people: [{ id: me.person_id, isAdmin: me.isAdmin }], trigger: 'button' });
    return json(out);
  } catch (e: any) {
    console.error('ai-morning-brief', e);
    return json({ error: String(e && e.message || e), code: e && e.code || 'error' }, 500);
  }
});
