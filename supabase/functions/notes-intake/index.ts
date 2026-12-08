/* Notes intake. Called only by the Apps Script that runs in the company Google account
   (tools/apps-script/notes-intake.gs), which reads the notes inbox and the shared Drive folder.
   Auth: header x-intake-secret must equal the Supabase secret INTAKE_SECRET. Deploy with verify_jwt off.

   Body, one of:
     { type: 'heartbeat', source: 'email' | 'drive' }
     { type: 'note', source: 'email' | 'drive', id, from, subject, date, text?, html?, url?, authResults?, fileName? }

   A note is accepted only from a team member's address (members list, or the email on a person),
   and for email only when Gmail's checks passed (DKIM or SPF). A Drive file owned by the company
   account itself goes to the first admin (the folder's sharing is the gate there). It is attached to the matching
   meeting (same day, sender attends, similar title) or becomes a new meeting owned by the sender,
   then AI reads it and leaves suggestions for the owner. Every pickup is logged in ai_intake. */
import { cleanSubject, emailOf, htmlToText, kst, matchMeeting, peopleOf, personForEmail, senderVerified, settingsOf, type Row } from '../_shared/core.ts';
import { CORS, db, json, members } from '../_shared/db.ts';
import { llm } from '../_shared/llm.ts';
import { AiError, extractMeeting, uid } from '../_shared/pipeline.ts';

const MAX_CHARS = 300_000;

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
  if (!b || (b.source !== 'email' && b.source !== 'drive')) return json({ error: 'bad request' }, 400);
  const now = new Date();
  try {
    if (b.type === 'heartbeat') {
      const row = (await db.get('ai_settings', 'pickup')) || { id: 'pickup' };
      const extra: Record<string, unknown> = { [b.source]: now.toISOString() };
      // What the script saw on this run (folders, files and what happened to each), shown in Settings > AI.
      if (b.report && typeof b.report === 'object') {
        const cut = (v: unknown) => String(v ?? '').slice(0, 200);
        const r = b.report;
        extra[b.source + 'Report'] = { at: now.toISOString(), error: r.error ? cut(r.error) : '',
          folders: (Array.isArray(r.folders) ? r.folders : []).slice(0, 10).map((f: Row) => ({ id: cut(f.id), owner: cut(f.owner), files: Number(f.files) || 0 })),
          files: (Array.isArray(r.files) ? r.files : []).slice(0, 50).map((f: Row) => ({ name: cut(f.name), type: cut(f.type), owner: cut(f.owner), result: cut(f.result) })) };
      }
      await db.put('ai_settings', Object.assign({}, row, { id: 'pickup' }, extra));
      return json({ ok: true });
    }
    if (b.type !== 'note' || typeof b.id !== 'string' || !b.id) return json({ error: 'bad request' }, 400);
    return json(await intake(b, now));
  } catch (e) {
    console.error(e);
    return json({ error: 'server error' }, 500);
  }
});

async function intake(b: Row, now: Date) {
  const logId = (b.source === 'email' ? 'gm_' : 'gd_') + String(b.id).replace(/[^\w-]/g, '').slice(0, 80);
  const prior = await db.get('ai_intake', logId);
  if (prior && prior.status !== 'error') return { status: 'duplicate' };
  const email = emailOf(b.from);
  const log: Row = { id: logId, at: now.toISOString(), source: b.source, sender: email, subject: String(b.subject || b.fileName || '').slice(0, 200), url: b.url || '' };
  const done = async (status: string, extra: Row | Record<string, unknown> = {}) => { await db.put('ai_intake', Object.assign(log, { status }, extra)); return { status, ...extra }; };

  const s = settingsOf(await db.get('ai_settings', 'main'));
  if (!s.enabled || !(b.source === 'email' ? s.intakeEmail : s.intakeDrive)) return done('skipped', { reason: 'off' });
  if (b.source === 'email' && !senderVerified(b.authResults)) return done('skipped', { reason: 'unverified' });
  const team = await members();
  let person = personForEmail(email, team, peopleOf(await db.list('people')));
  // Drive: a file the company account owns (made or uploaded there) has no member as owner. Only people the
  // folder is shared with can add files, so it goes to the first admin, who can pass the suggestions on.
  if (!person && b.source === 'drive') { person = team.find((m) => m.active && m.role === 'admin')?.person_id || ''; log.ownerFallback = true; }
  if (!person) return done('skipped', { reason: 'unknown_sender' });
  log.person = person;

  const text = String(b.text || '').trim() || htmlToText(b.html || '');
  if (text.length < 30) return done('skipped', { reason: 'empty' });
  if (text.length > MAX_CHARS) return done('skipped', { reason: 'too_long' });

  const sent = isNaN(Date.parse(b.date)) ? now : new Date(b.date);
  const { date, time } = kst(sent);
  const title = cleanSubject(b.subject || String(b.fileName || '').replace(/\.[a-z0-9]{2,4}$/i, ''));
  const source = { via: b.source, ref: String(b.id), url: b.url || '', subject: log.subject, from: email, importedAt: now.toISOString() };
  const label = (b.source === 'email' ? 'Imported from the notes inbox' : 'Imported from the Drive folder') + ` · ${date}`;

  const hit = matchMeeting(await db.list('meetings'), { person, date, title });
  let meetingId: string;
  if (hit) {
    meetingId = hit.id;
    const notes = String(hit.notes || '').trim();
    await db.put('meetings', Object.assign({}, hit, { notes: notes ? `${notes}\n\n---\n**${label}**\n\n${text}` : text, source, imported: true }));
  } else {
    meetingId = 'mtg_' + uid();
    await db.put('meetings', { id: meetingId, title, type: 'other', date, time, attendees: [person], owner: person, createdBy: person, agenda: '', notes: text, decisions: '', actions: [], imported: true, source, createdAt: now.toISOString() });
  }
  try {
    const out = await extractMeeting({ db, llm, meetingId, actor: person, trigger: b.source, now });
    return done('imported', { meetingId, matched: !!hit, created: out.created });
  } catch (e) {
    const why = e instanceof AiError ? e.code : 'error';
    // Notes are kept either way; tell the owner AI did not read them so they can press Find action items later.
    await db.put('notifications', { id: 'n_' + uid(), to: person, from: 'ai', type: 'ai', at: now.toISOString(), read: false,
      text: `Notes for “${title}” were imported, but AI did not read them (${e instanceof AiError ? e.message : 'server error'})`,
      textKo: `“${title}” 회의록을 가져왔지만 AI가 읽지 못했습니다`, link: { coll: 'meetings', id: meetingId, href: 'meetings/' + meetingId } });
    return done('imported', { meetingId, matched: !!hit, created: 0, reason: why });
  }
}
