/* Supabase access for the AI edge functions. The secret key bypasses row-level security, so every
   function checks who is calling before it reads or writes (see caller() and the intake secret). */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.88.0';
import type { Db } from './pipeline.ts';
import type { Row } from './core.ts';

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) { try { const k = JSON.parse(keys); if (k.default) return k.default; } catch { /* fall back to the legacy key */ } }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!legacy) throw new Error('No Supabase secret key in the function environment.');
  return legacy;
}
let sb: SupabaseClient | null = null;
export function admin(): SupabaseClient {
  return (sb ||= createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } }));
}

export type Member = { email: string; person_id: string; role: string; active: boolean };
export async function members(): Promise<Member[]> {
  const { data, error } = await admin().from('members').select('email,person_id,role,active');
  if (error) throw error;
  return data as Member[];
}

/** The signed-in member calling a function, from the Authorization header. Null when not an active member. */
export async function caller(req: Request): Promise<(Member & { isAdmin: boolean }) | null> {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  const email = data?.user?.email?.toLowerCase();
  if (error || !email) return null;
  const m = (await members()).find((x) => x.email === email && x.active);
  return m ? Object.assign(m, { isAdmin: m.role === 'admin' }) : null;
}

export const db: Db & { remove(coll: string, id: string): Promise<void> } = {
  async get(coll, id) {
    const { data, error } = await admin().from('records').select('id,data').eq('coll', coll).eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? ({ ...(data.data as object), id: data.id } as Row) : null;
  },
  async list(coll, since) {
    const out: Row[] = [];
    for (let from = 0; ; from += 1000) {
      let q = admin().from('records').select('id,data').eq('coll', coll);
      if (since) q = q.gte('data->>' + since.key, since.gte);
      const { data, error } = await q.range(from, from + 999);
      if (error) throw error;
      (data || []).forEach((r) => out.push({ ...(r.data as object), id: r.id } as Row));
      if (!data || data.length < 1000) return out;
    }
  },
  async put(coll, row) {
    const { id, ...data } = row;
    const { error } = await admin().from('records').upsert({ coll, id, data: Object.assign({}, data, { updatedAt: new Date().toISOString() }) });
    if (error) throw error;
  },
  async remove(coll, id) {
    const { error } = await admin().from('records').delete().eq('coll', coll).eq('id', id);
    if (error) throw error;
  },
  async admins() {
    return (await members()).filter((m) => m.active && m.role === 'admin').map((m) => m.person_id);
  },
};

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-intake-secret, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** pg_cron calls carry x-cron-secret; the database checks it against the vault (public.ai_cron_ok). */
export async function fromCron(req: Request): Promise<boolean> {
  const secret = req.headers.get('x-cron-secret') || '';
  if (secret.length < 32) return false;
  const { data, error } = await admin().rpc('ai_cron_ok', { secret });
  return !error && data === true;
}
