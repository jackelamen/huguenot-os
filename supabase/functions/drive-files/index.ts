/* Company Drive storage (task files). Called by the browser (app/attachments.js) with the member's own sign-in.
   The browser never talks to Google: this function checks who is calling, then relays to the Apps Script web app
   that runs in the company Google account (tools/apps-script/drive-files.gs), which writes into the Shared Drive.
   Secrets (Supabase): INTAKE_SECRET (already set for the notes pickup) and DRIVE_SCRIPT_URL (the web app's /exec address).
   Deploy with verify_jwt off (supabase/config.toml): the function checks the session itself.

   POST JSON { action: 'status' }                                      -> { enabled }
   POST JSON { action: 'begin', taskId, title, name, type, size }      -> { session }
   POST bytes ?action=chunk&start=&total=  header x-session           -> { done, id?, link? }
   POST JSON { action: 'remove', rowId }                               -> { ok }   (trashes the Drive file of that task_files row)
   Viewers cannot upload. A file is removed by who added it, an admin, or anyone once its task is gone. */
import { caller, CORS, db, json } from '../_shared/db.ts';
import { chunkOk, cleanName, MAX_FILE, taskFolder, validSession } from '../_shared/drive.js';

const scriptUrl = () => Deno.env.get('DRIVE_SCRIPT_URL') || '';

function b64(bytes: Uint8Array): string {
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function script(body: Record<string, unknown>) {
  const res = await fetch(scriptUrl(), { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, secret: Deno.env.get('INTAKE_SECRET') }), redirect: 'follow' });
  const text = await res.text();
  let out: any; try { out = JSON.parse(text); } catch { throw new Error('Drive script answered ' + res.status + ': ' + text.slice(0, 120)); }
  if (!out || out.error) throw new Error('Drive script: ' + (out && out.error || 'no answer'));
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const me = await caller(req);
    if (!me) return json({ error: 'Sign in as a team member.', code: 'auth' }, 401);
    const url = new URL(req.url);
    const action = url.searchParams.get('action') || '';
    if (action === 'chunk') {
      if (me.role === 'viewer') return json({ error: 'Viewers cannot add files.', code: 'role' }, 403);
      const session = req.headers.get('x-session') || '';
      const start = Number(url.searchParams.get('start')), total = Number(url.searchParams.get('total'));
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (!validSession(session) || !chunkOk(start, bytes.length, total)) return json({ error: 'Bad upload chunk.', code: 'bad_request' }, 400);
      return json(await script({ action: 'chunk', session, start, total, data: b64(bytes) }));
    }
    const b = await req.json().catch(() => ({}));
    if (b.action === 'status') return json({ enabled: !!scriptUrl() });
    if (!scriptUrl()) return json({ error: 'Company Drive is not connected yet.', code: 'off' }, 503);
    if (b.action === 'begin') {
      if (me.role === 'viewer') return json({ error: 'Viewers cannot add files.', code: 'role' }, 403);
      const size = Number(b.size);
      if (!(size > 0) || size > MAX_FILE) return json({ error: 'Files can be up to 25 MB.', code: 'bad_request' }, 400);
      const task = await db.get('tasks', String(b.taskId || ''));
      const path = taskFolder(b.taskId, (task && task.title) || b.title);
      return json(await script({ action: 'begin', path, name: cleanName(b.name, 'file', 150), type: String(b.type || 'application/octet-stream').slice(0, 100), size }));
    }
    if (b.action === 'remove') {
      const row = await db.get('task_files', String(b.rowId || ''));
      if (!row || !row.driveId) return json({ ok: true });
      const taskGone = !(await db.get('tasks', String(row.taskId || '')));
      if (!(me.isAdmin || row.by === me.person_id || taskGone)) return json({ error: 'Only the person who added this file or an admin can remove it.', code: 'role' }, 403);
      return json(await script({ action: 'remove', id: String(row.driveId) }));
    }
    return json({ error: 'bad request' }, 400);
  } catch (e) {
    console.error('drive-files', e);
    return json({ error: 'Could not reach Google Drive. Try again in a minute.', code: 'drive' }, 502);
  }
});
