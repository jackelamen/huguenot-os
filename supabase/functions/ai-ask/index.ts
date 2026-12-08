/* Personal assistant (was Ask the OS). POST { question, history?: [{q, a}], lang: 'ko' | 'en' } from the Ask panel.
   Any signed-in member (viewers too: it only reads). Records are read with the asker's own sign-in,
   so row-level security decides what the model sees; only the ai_runs usage row is written with the
   server key. Deploy with verify_jwt off (the function checks the session itself). */
import { createClient } from 'npm:@supabase/supabase-js@2.88.0';
import { caller, CORS, db, json } from '../_shared/db.ts';
import { chat } from '../_shared/llm.ts';
import { AiError } from '../_shared/pipeline.ts';
import { ask } from '../_shared/ask_run.ts';

function publicKey(): string {
  const keys = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
  if (keys) { try { const k = JSON.parse(keys); if (k.default) return k.default; } catch { /* legacy key below */ } }
  return Deno.env.get('SUPABASE_ANON_KEY') || '';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const me = await caller(req);
    if (!me) return json({ error: 'Sign in as a team member to ask the OS.', code: 'auth' }, 401);
    const body = await req.json().catch(() => ({}));
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const asUser = createClient(Deno.env.get('SUPABASE_URL')!, publicKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: 'Bearer ' + token } },
    });
    const load = async (coll: string) => {
      const out: any[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await asUser.from('records').select('id,data').eq('coll', coll).range(from, from + 999);
        if (error) throw error;
        (data || []).forEach((r: any) => out.push({ ...(r.data || {}), id: r.id }));
        if (!data || data.length < 1000) return out;
      }
    };
    const history = Array.isArray(body.history) ? body.history.slice(-3).map((h: any) => ({ q: String(h && h.q || '').slice(0, 500), a: String(h && h.a || '').slice(0, 1200) })) : [];
    // The asker's own assistant soul and memory (table assistant_notes, private to them under RLS).
    // Before the v2.3 SQL is run the table is missing: the assistant then uses its defaults.
    const loadPrivate = async () => {
      const { data, error } = await asUser.from('assistant_notes').select('kind,data,created_at').eq('person_id', me.person_id);
      if (error) return {};
      const rows = data || [];
      const soul = rows.find((r: any) => r.kind === 'soul');
      return { soul: soul ? soul.data : null, memories: rows.filter((r: any) => r.kind === 'memory').map((r: any) => ({ text: r.data && r.data.text, at: r.created_at })) };
    };
    // Reply mode: draft an answer to a teammate's request that was sent to this person (readable only by them and the sender).
    let request: { from: string; text: string } | undefined;
    if (body.requestId) {
      const { data: rq } = await asUser.from('records').select('data').eq('coll', 'asst_requests').eq('id', String(body.requestId)).maybeSingle();
      const d: any = rq && rq.data;
      if (!d || d.to !== me.person_id) return json({ error: 'That request is not for you.', code: 'bad_request' }, 404);
      request = { from: String(d.from || ''), text: String(d.text || '') };
    }
    const out = await ask({ db, chat, load, loadPrivate, request, asker: { id: me.person_id, isAdmin: me.isAdmin }, question: String(body.question || ''), history, lang: body.lang === 'en' ? 'en' : 'ko' });
    return json(out);
  } catch (e) {
    if (e instanceof AiError) return json({ error: e.message, code: e.code }, e.status);
    console.error('ai-ask', e);
    return json({ error: 'Something went wrong on the server. Try again.', code: 'server' }, 500);
  }
});
