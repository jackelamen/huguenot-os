/* Push notifications to phones and computers (Web Push). POST { action }. Deploy with verify_jwt off.
   key     a signed-in member: the OS's public VAPID key, for the browser to subscribe with. The key pair is
           made here the first time and kept in the vault (public.push_vapid), unless the secrets
           VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set, which then win.
   test    a signed-in member: a test push to their own devices (or only { endpoint }), ignoring quiet hours.
   notify  the database, on every new in-app notification ({ id }): pushed to its `to` person only.
   tick    pg_cron every minute: reminders whose time came, meetings about to start (each invitee).
   Rules (categories, quiet hours, days off, what is due) live in ../_shared/push.js and are tested in
   qa/push.test.mjs. The database calls carry x-cron-secret (supabase/schedule.sql). */
import { admin, caller, CORS, db, fromCron, json } from '../_shared/db.ts';
import * as P from '../_shared/push.js';
import { generateVapid, sendPush } from '../_shared/webpush.js';

type Sub = { endpoint: string; person_id: string; p256dh: string; auth: string; lang: string; device: string; fails: number };
type Vapid = { publicKey: string; privateKey: string };

let vapidCache: Vapid | null = null;
async function vapid(): Promise<Vapid> {
  if (vapidCache) return vapidCache;
  const envPub = Deno.env.get('VAPID_PUBLIC_KEY'); const envPriv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (envPub && envPriv) return (vapidCache = { publicKey: envPub, privateKey: envPriv });
  let { data, error } = await admin().rpc('push_vapid');
  if (error) throw error;
  if (!data) {
    const v = await generateVapid();
    const saved = await admin().rpc('push_vapid_save', { v: JSON.stringify({ publicKey: v.publicKey, privateJwk: v.privateJwk }) });
    if (saved.error) throw saved.error;
    data = saved.data;
  }
  const o = JSON.parse(String(data));
  return (vapidCache = { publicKey: o.publicKey, privateKey: o.privateJwk });
}

/** Claims a push_log key. False when it was already sent (or is being sent by a parallel call). */
async function claim(key: string, info?: unknown): Promise<boolean> {
  const { error } = await admin().from('push_log').insert({ key, info: info || null });
  if (!error) return true;
  if ((error as any).code === '23505') return false;
  throw error;
}

async function subsOf(person: string, endpoint?: string): Promise<Sub[]> {
  let q = admin().from('push_subscriptions').select('endpoint,person_id,p256dh,auth,lang,device,fails').eq('person_id', person);
  if (endpoint) q = q.eq('endpoint', endpoint);
  const { data, error } = await q;
  if (error) throw error;
  return (data || []) as Sub[];
}

type Msg = { title: string; body: string; tag: string; cat: string; href: string; link: unknown; nid?: string; requireInteraction?: boolean };
async function deliver(person: string, subs: Sub[], build: (lang: string) => Msg, o: { ttl: number; urgency?: string }) {
  const v = await vapid(); const out: Array<{ device: string; ok: boolean; status: number }> = [];
  await Promise.all(subs.map(async (s) => {
    const m = build(s.lang === 'en' ? 'en' : 'ko');
    let r: { ok: boolean; status: number; gone: boolean };
    try {
      r = await sendPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, Object.assign({ ts: Date.now() }, m), v, { ttl: o.ttl, urgency: o.urgency, topic: m.tag });
    } catch (e) { console.error('push send', String(e)); r = { ok: false, status: 0, gone: false }; }
    out.push({ device: s.device, ok: r.ok, status: r.status });
    if (r.gone || (!r.ok && s.fails >= 9)) await admin().from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    else await admin().from('push_subscriptions').update(r.ok ? { last_ok_at: new Date().toISOString(), fails: 0 } : { fails: (s.fails || 0) + 1 }).eq('endpoint', s.endpoint);
  }));
  return out;
}

async function gate(person: string, cat: string, now: number) {
  const prefs = P.prefsOf(await db.get('push_prefs', person));
  const away = prefs.away && cat !== 'reminders' ? P.awayToday(person, await db.list('cal_away'), now) : false;
  return { prefs, why: P.blocked(prefs, cat, { now, away }) };
}

async function onNotification(id: string) {
  const n = await db.get('notifications', id);
  if (!n || !n.to || n.to === n.from || n.read) return { skipped: 'none' };
  const subs = await subsOf(n.to);
  if (!subs.length) return { skipped: 'no devices' };
  const cat = P.categoryOf(n); const now = Date.now();
  const { why } = await gate(n.to, cat, now);
  if (why) return { skipped: why };
  if (!(await claim('n:' + id))) return { skipped: 'sent' };
  return { sent: await deliver(n.to, subs, (lang) => P.fromNotification(n, lang) as Msg, { ttl: cat === 'briefing' ? 6 * 3600 : 24 * 3600 }) };
}

async function tick() {
  const now = Date.now(); const done: unknown[] = [];
  const { data: rows, error } = await admin().from('push_subscriptions').select('person_id');
  if (error) throw error;
  const withDevices = new Set((rows || []).map((r: any) => r.person_id));
  if (!withDevices.size) return { people: 0 };
  // Reminders: only today's and yesterday's rows matter (10 minute window, KST dates).
  const today = P.kstNow(now).date; const yday = P.kstNow(now - 864e5).date;
  const reminders = (await db.list('reminders', { key: 'date', gte: yday })).filter((r) => withDevices.has(r.person));
  for (const { r, key } of P.dueReminders(reminders, now)) {
    const { why } = await gate(r.person, 'reminders', now);
    if (why || !(await claim(key))) continue;
    done.push({ key, sent: await deliver(r.person, await subsOf(r.person), (lang) => P.fromReminder(r, lang) as Msg, { ttl: 900, urgency: 'high' }) });
  }
  const meetings = (await db.list('meetings', { key: 'date', gte: today })).filter((m) => m.date === today || m.date === P.kstNow(now + 3600e3).date);
  const leads = new Map<string, number>();
  for (const p of withDevices) leads.set(p, P.prefsOf(await db.get('push_prefs', p)).lead);
  for (const a of P.dueMeetings(meetings, now, (p: string) => leads.get(p) || 10)) {
    if (!withDevices.has(a.person)) continue;
    const { why } = await gate(a.person, 'meetings', now);
    if (why || !(await claim(a.key))) continue;
    done.push({ key: a.key, sent: await deliver(a.person, await subsOf(a.person), (lang) => P.fromMeeting(a.m, a.start, Date.now(), lang) as Msg, { ttl: Math.max(60, Math.round((a.start - now) / 1000)), urgency: 'high' }) });
  }
  // Keep the log small: three days is plenty to stop repeats.
  if (new Date(now).getUTCMinutes() === 7) await admin().from('push_log').delete().lt('at', new Date(now - 3 * 864e5).toISOString());
  return { people: withDevices.size, reminders: reminders.length, meetings: meetings.length, done };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body && body.action || '');
    if (action === 'notify' || action === 'tick') {
      if (!(await fromCron(req))) return json({ error: 'Not allowed.', code: 'auth' }, 401);
      return json(action === 'notify' ? await onNotification(String(body.id || '')) : await tick());
    }
    const me = await caller(req);
    if (!me) return json({ error: 'Sign in as a team member.', code: 'auth' }, 401);
    if (action === 'key') return json({ publicKey: (await vapid()).publicKey });
    if (action === 'test') {
      const subs = await subsOf(me.person_id, body.endpoint ? String(body.endpoint) : undefined);
      if (!subs.length) return json({ error: 'This device is not turned on yet.', code: 'nodevice' }, 404);
      const sent = await deliver(me.person_id, subs, (lang) => ({
        title: lang === 'ko' ? '테스트 알림' : 'Test notification',
        body: lang === 'ko' ? '이 기기에서 Huguenot OS 알림을 받을 수 있습니다.' : 'This device gets Huguenot OS notifications.',
        tag: 'test', cat: 'test', href: 'settings/alerts', link: { href: 'settings/alerts' },
      }), { ttl: 300, urgency: 'high' });
      return json({ sent });
    }
    return json({ error: 'Unknown action.' }, 400);
  } catch (e: any) {
    console.error('push', e);
    return json({ error: String(e && e.message || e), code: e && e.code || 'error' }, 500);
  }
});
