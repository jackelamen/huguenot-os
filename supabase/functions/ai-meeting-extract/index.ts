/* POST { meetingId } from the Meetings page ("Find action items", or after Import notes > paste).
   The caller must be signed in as a member who owns or attends the meeting, or an admin.
   Deploy with verify_jwt off (the function checks the session itself; see docs/ai-setup.md). */
import { caller, CORS, db, json } from '../_shared/db.ts';
import { llm } from '../_shared/llm.ts';
import { AiError, extractMeeting } from '../_shared/pipeline.ts';

const OWNER_KEYS = ['owner', 'assignee', 'createdBy', 'author', 'by', 'person', 'personId'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const me = await caller(req);
    if (!me || me.role === 'viewer') return json({ error: 'Sign in as a team member to use AI.', code: 'auth' }, 401);
    const { meetingId, trigger } = await req.json().catch(() => ({}));
    if (typeof meetingId !== 'string' || !meetingId) return json({ error: 'meetingId is required', code: 'bad_request' }, 400);
    const m = await db.get('meetings', meetingId);
    if (!m) return json({ error: 'That meeting no longer exists.', code: 'not_found' }, 404);
    const mine = OWNER_KEYS.some((k) => m[k] === me.person_id) || (Array.isArray(m.attendees) && m.attendees.includes(me.person_id));
    if (!mine && !me.isAdmin) return json({ error: 'Only people in this meeting or an admin can run AI on it.', code: 'forbidden' }, 403);
    const out = await extractMeeting({ db, llm, meetingId, actor: me.person_id, trigger: trigger === 'paste' ? 'paste' : 'button' });
    return json({ ok: true, created: out.created, dropped: out.dropped, repeats: out.repeats, costUsd: out.costUsd });
  } catch (e) {
    if (e instanceof AiError) return json({ error: e.message, code: e.code }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong on the server. Try again.', code: 'server' }, 500);
  }
});
