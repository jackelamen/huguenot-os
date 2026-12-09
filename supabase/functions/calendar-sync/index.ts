/* Google Calendar sync. Called only by the Apps Script in the company Google account
   (tools/apps-script/calendar-sync.gs), every 5 minutes. Auth: header x-intake-secret must equal the
   Supabase secret INTAKE_SECRET (the same one the notes pickup uses). Deploy with verify_jwt off.

   Body, one of:
     { type: 'pull' }              answers what should be on Google Calendar now (see _shared/gcal.js plan()).
     { type: 'report', report }    stores what the script did in ai_settings 'calsync' (shown in Settings).
   One way only: the OS is the source, Google Calendar shows it. Nothing is read back from Google. */
import { CORS, db, json, members } from '../_shared/db.ts';
import { kst } from '../_shared/core.ts';
import { cleanReport, plan } from '../_shared/gcal.js';

function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!sameSecret(req.headers.get('x-intake-secret') || '', Deno.env.get('INTAKE_SECRET') || '')) return json({ error: 'unauthorised' }, 401);
  const b = await req.json().catch(() => null);
  try {
    if (b && b.type === 'report') {
      const prev = (await db.get('ai_settings', 'calsync')) || {};
      await db.put('ai_settings', Object.assign({}, cleanReport(b.report, new Date().toISOString()), { id: 'calsync', firstAt: prev.firstAt || new Date().toISOString() }));
      return json({ ok: true });
    }
    if (!b || b.type !== 'pull') return json({ error: 'bad request' }, 400);
    const colls = ['meetings', 'cal_events', 'cal_away', 'reminders', 'tasks', 'people', 'gcal_prefs'];
    const lists = await Promise.all(colls.map((c) => db.list(c)));
    const rows: Record<string, unknown[]> = {}; colls.forEach((c, i) => (rows[c] = lists[i]));
    const settings = await db.get('ai_settings', 'calendar');
    return json(plan({ rows, members: await members(), settings, today: kst().date }));
  } catch (e) {
    console.error('calendar-sync', e);
    return json({ error: 'server error' }, 500);
  }
});
