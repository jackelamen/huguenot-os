// Tests for push notifications: the Web Crypto sender (supabase/functions/_shared/webpush.js) and the rules
// (supabase/functions/_shared/push.js). Run: node qa/push.test.mjs
// Optional cross-check with the reference packages: npm i web-push http_ece in some folder, then
// PUSH_REF=/that/folder/node_modules node qa/push.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import * as W from '../supabase/functions/_shared/webpush.js';
import * as P from '../supabase/functions/_shared/push.js';

const subtle = crypto.subtle;
const te = new TextEncoder();

// A fake browser: its own ECDH key pair and auth secret, and the receiving half of RFC 8291.
async function browser() {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { kp, keys: { p256dh: W.b64u(pub), auth: W.b64u(auth) }, pub, auth };
}
async function hk(salt, ikm, info, n) {
  const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8));
}
async function decrypt(body, b) {
  const salt = body.slice(0, 16); const idlen = body[20]; const asPub = body.slice(21, 21 + idlen); const ct = body.slice(21 + idlen);
  const asKey = await subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, b.kp.privateKey, 256));
  const info = new Uint8Array([...te.encode('WebPush: info\0'), ...b.pub, ...asPub]);
  const ikm = await hk(b.auth, shared, info, 32);
  const cek = await hk(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hk(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const key = await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ct));
  assert.equal(plain[plain.length - 1], 2, 'last record delimiter');
  return new TextDecoder().decode(plain.slice(0, -1));
}

test('encrypts so only the subscribed browser can read it (aes128gcm)', async () => {
  const b = await browser();
  const msg = JSON.stringify({ title: '작업', body: 'Gwangsu assigned you “Draft dispatch rules”' });
  const body = await W.encrypt(msg, b.keys);
  assert.equal(new DataView(body.buffer).getUint32(16), 4096);
  assert.equal(body[20], 65);
  assert.equal(await decrypt(body, b), msg);
  const other = await browser();
  await assert.rejects(decrypt(body, other));
});

test('VAPID header is a valid ES256 JWT for the push service origin', async () => {
  const v = await W.generateVapid();
  const h = await W.vapidAuth('https://fcm.googleapis.com/fcm/send/abc', { publicKey: v.publicKey, privateKey: v.privateJwk });
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
  assert.ok(m, h);
  const claims = JSON.parse(new TextDecoder().decode(W.unb64u(m[2])));
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.ok(claims.exp > Date.now() / 1000 && claims.exp <= Date.now() / 1000 + 24 * 3600);
  assert.match(claims.sub, /^mailto:/);
  assert.equal(m[4], v.publicKey);
  const pub = await subtle.importKey('raw', W.unb64u(v.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, W.unb64u(m[3]), te.encode(m[1] + '.' + m[2])));
});

test('sendPush posts the right headers and reports gone subscriptions', async () => {
  const b = await browser(); const v = await W.generateVapid(); let seen;
  const fake = async (url, init) => { seen = { url, init }; return new Response('', { status: 410 }); };
  const r = await W.sendPush({ endpoint: 'https://web.push.apple.com/QWx', keys: b.keys }, { title: 'x' }, { publicKey: v.publicKey, privateKey: v.privateJwk }, { fetch: fake, ttl: 60, urgency: 'high', topic: 'rmd-r_1/x' });
  assert.equal(r.gone, true); assert.equal(r.ok, false);
  assert.equal(seen.init.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(seen.init.headers.TTL, '60');
  assert.equal(seen.init.headers.Urgency, 'high');
  assert.equal(seen.init.headers.Topic, 'rmd-r_1x');
  assert.equal(JSON.parse(await decrypt(seen.init.body, b)).title, 'x');
});

const ref = process.env.PUSH_REF;
test('matches the reference packages (web-push keys, http_ece decrypt)', { skip: !ref && 'set PUSH_REF to cross-check' }, async () => {
  const req = createRequire(ref.replace(/\/?$/, '/'));
  const webpush = req('web-push'); const ece = req('http_ece'); const ecdh = req('crypto').createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const keys = { p256dh: W.b64u(ecdh.getPublicKey()), auth: W.b64u(auth) };
  const body = await W.encrypt('hello 안녕', keys);
  const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ecdh, authSecret: Buffer.from(auth) });
  assert.equal(plain.toString('utf8'), 'hello 안녕');
  // web-push's own key format (base64url private scalar) signs too.
  const v = webpush.generateVAPIDKeys();
  const h = await W.vapidAuth('https://updates.push.services.mozilla.com/wpush/v2/x', { publicKey: v.publicKey, privateKey: v.privateKey });
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=/.exec(h);
  const pub = await subtle.importKey('raw', W.unb64u(v.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, W.unb64u(m[3]), te.encode(m[1] + '.' + m[2])));
});

// ---------------------------------------------------------------- rules
const at = (iso) => Date.parse(iso);

test('categories', () => {
  assert.equal(P.categoryOf({ type: 'assigned' }), 'tasks');
  assert.equal(P.categoryOf({ type: 'proposal' }), 'tasks');
  assert.equal(P.categoryOf({ type: 'mention', link: { href: 'chat/general' } }), 'mentions');
  assert.equal(P.categoryOf({ type: 'comment' }), 'mentions');
  assert.equal(P.categoryOf({ type: 'request' }), 'requests');
  assert.equal(P.categoryOf({ type: 'ai', link: { coll: 'ai_briefings', id: 'b', href: 'home/me' } }), 'briefing');
  assert.equal(P.categoryOf({ type: 'edit' }), 'updates');
  assert.equal(P.categoryOf({ type: 'playbook' }), 'updates');
});

test('quiet hours, days off and switches', () => {
  const p = P.prefsOf({});
  const night = at('2026-12-09T14:00:00Z'); // 23:00 KST
  const day = at('2026-12-09T02:00:00Z'); // 11:00 KST
  assert.equal(P.inQuiet(p, night), true);
  assert.equal(P.inQuiet(p, at('2026-12-09T21:30:00Z')), true); // 06:30 KST
  assert.equal(P.inQuiet(p, at('2026-12-09T22:00:00Z')), false); // 07:00 KST
  assert.equal(P.blocked(p, 'tasks', { now: night }), 'quiet');
  assert.equal(P.blocked(p, 'reminders', { now: night }), '');
  assert.equal(P.blocked(p, 'meetings', { now: night }), '');
  assert.equal(P.blocked(p, 'tasks', { now: day }), '');
  assert.equal(P.blocked(p, 'tasks', { now: day, away: true }), 'away');
  assert.equal(P.blocked(p, 'meetings', { now: day, away: true }), 'away');
  assert.equal(P.blocked(p, 'reminders', { now: day, away: true }), '');
  assert.equal(P.blocked(P.prefsOf({ cats: { tasks: false } }), 'tasks', { now: day }), 'category');
  assert.equal(P.blocked(P.prefsOf({ on: false }), 'reminders', { now: day }), 'off');
  assert.equal(P.blocked(P.prefsOf({ quiet: { on: false } }), 'tasks', { now: night }), '');
  const away = [{ person: 'jwsong', start: '2026-12-08', end: '2026-12-10' }, { person: 'jack', start: '2026-12-09', half: 'am' }];
  assert.equal(P.awayToday('jwsong', away, day), true);
  assert.equal(P.awayToday('jack', away, day), false);
});

test('messages in the device language, deep links', () => {
  const n = { id: 'n1', to: 'jack', type: 'assigned', text: 'Gwangsu assigned you “X”', textKo: '조광수 님이 “X” 작업을 배정했습니다', link: { coll: 'tasks', id: 't1', href: '' } };
  assert.deepEqual([P.fromNotification(n, 'en').title, P.fromNotification(n, 'en').body], ['Task', 'Gwangsu assigned you “X”']);
  assert.deepEqual([P.fromNotification(n, 'ko').title, P.fromNotification(n, 'ko').body], ['작업', '조광수 님이 “X” 작업을 배정했습니다']);
  assert.equal(P.fromNotification({ ...n, textKo: undefined }, 'ko').body, 'Gwangsu assigned you “X”');
  assert.equal(P.fromNotification(n, 'en').href, 'tasks');
  assert.deepEqual(P.fromNotification(n, 'en').link, { coll: 'tasks', id: 't1', href: '' });
  const b = P.fromNotification({ id: 'n2', type: 'ai', text: 'Your morning briefing is ready: Two invoices due', textKo: '오늘 아침 브리핑: 미수금 2건', link: { coll: 'ai_briefings', id: 'x', href: 'home/me' } }, 'ko');
  assert.deepEqual([b.title, b.body, b.href], ['오늘의 핵심', '미수금 2건', 'home/me']);
  assert.equal(P.fromNotification({ id: 'n3', type: 'mention', text: 'hi', link: { href: '#chat/general' } }, 'en').href, 'chat/general');
  const r = P.fromReminder({ id: 'r1', text: 'Call Seolleung clinic', time: '15:00' }, 'ko');
  assert.equal(r.title, '알림 · 오후 3:00'); assert.equal(r.tag, 'rmd-r1');
  const m = P.fromMeeting({ id: 'm1', title: 'Weekly', date: '2026-12-09', time: '09:30', place: 'Room 2' }, at('2026-12-09T00:30:00Z'), at('2026-12-09T00:20:00Z'), 'en');
  assert.equal(m.body, 'Starts in 10 min · 9:30 AM · Room 2'); assert.equal(m.href, 'meetings/m1');
});

test('due reminders: on time, snoozed, not late, not twice', () => {
  const now = at('2026-12-09T06:00:30Z'); // 15:00:30 KST
  const rows = [
    { id: 'a', person: 'jack', text: 'a', date: '2026-12-09', time: '15:00', status: 'open' },
    { id: 'b', person: 'jack', text: 'b', date: '2026-12-09', time: '15:01', status: 'open' }, // not yet
    { id: 'c', person: 'jack', text: 'c', date: '2026-12-09', time: '14:00', status: 'open' }, // an hour late: skip
    { id: 'd', person: 'jack', text: 'd', date: '2026-12-09', time: '15:00', status: 'done' },
    { id: 'e', person: 'jack', text: 'e', date: '2026-12-09', time: '14:00', status: 'open', snoozedUntil: '2026-12-09T05:59:00Z' }, // snoozed to 14:59
    { id: 'f', person: 'jack', text: 'f', date: '2026-12-09', time: '15:00', status: 'open', firedAt: '2026-12-09T06:00:10Z' }, // a tab showed it
    { id: 'g', person: 'jack', text: 'g', date: '2026-12-09', time: '14:00', status: 'open', firedAt: '2026-12-09T05:00:05Z', snoozedUntil: '2026-12-09T06:00:00Z' }, // fired, snoozed, due again
  ];
  const due = P.dueReminders(rows, now);
  assert.deepEqual(due.map((x) => x.r.id).sort(), ['a', 'e', 'g']);
  assert.notEqual(due.find((x) => x.r.id === 'e').key, 'r:e:' + new Date(P.atMs('2026-12-09', '14:00')).toISOString());
});

test('due meetings: each invitee at their own lead time, none after the start', () => {
  const ms = [{ id: 'm1', title: 'Weekly', date: '2026-12-09', time: '09:30', attendees: ['gscho', 'jack', 'jack'] }, { id: 'm2', title: 'Later', date: '2026-12-09', time: '11:00', attendees: ['jack'] }, { id: 'm3', date: '2026-12-09', attendees: ['jack'] }];
  const lead = (p) => (p === 'gscho' ? 15 : 10);
  const t1 = at('2026-12-09T00:17:00Z'); // 09:17 KST: 13 min before
  assert.deepEqual(P.dueMeetings(ms, t1, lead).map((x) => x.person), ['gscho']);
  const t2 = at('2026-12-09T00:21:00Z'); // 09:21: 9 min before
  assert.deepEqual(P.dueMeetings(ms, t2, lead).map((x) => x.person).sort(), ['gscho', 'jack']);
  assert.deepEqual(P.dueMeetings(ms, at('2026-12-09T00:30:00Z'), lead), []);
  assert.equal(P.dueMeetings(ms, t2, lead)[0].key, 'm:m1@2026-12-09T09:30:gscho');
});
