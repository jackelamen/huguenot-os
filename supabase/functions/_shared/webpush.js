/* Huguenot OS · Web Push sender, Web Crypto only (runs the same in Deno edge functions and Node 20+).
   - VAPID (RFC 8292): an ES256 JWT signed with the OS's own key pair, so push services know who sends.
   - Payload encryption aes128gcm (RFC 8291 + RFC 8188): only the person's own browser can read it.
   No npm package: web-push needs Node's crypto and http, which the edge runtime only half supports.
   Tested against the web-push and http_ece packages in qa/push.test.mjs. */

const te = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;

export function b64u(bytes) {
  let s = ''; const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(s) {
  const t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '==='.slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function concat(...parts) {
  const n = parts.reduce((a, p) => a + p.length, 0); const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
async function hkdf(salt, ikm, info, bytes) {
  const key = await subtle().importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

/** A new VAPID key pair: { publicKey: base64url raw point (for the browser), privateJwk: JSON string (keep secret) }. */
export async function generateVapid() {
  const kp = await subtle().generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = new Uint8Array(await subtle().exportKey('raw', kp.publicKey));
  const jwk = await subtle().exportKey('jwk', kp.privateKey);
  return { publicKey: b64u(pub), privateJwk: JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }) };
}
/** Accepts the private key as a JWK (JSON) or as web-push's base64url "d" plus the public key. */
async function signingKey(vapid) {
  let jwk;
  if (String(vapid.privateKey || vapid.privateJwk || '').trim().startsWith('{')) jwk = JSON.parse(vapid.privateKey || vapid.privateJwk);
  else {
    const pub = unb64u(vapid.publicKey);
    jwk = { kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: vapid.privateKey };
  }
  return subtle().importKey('jwk', Object.assign({ ext: true }, jwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}

/** Authorization header value for one push service origin. */
export async function vapidAuth(endpoint, vapid, nowSec) {
  const aud = new URL(endpoint).origin;
  const exp = Math.floor((nowSec || Date.now() / 1000)) + 12 * 3600;
  const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(te.encode(JSON.stringify({ aud, exp, sub: vapid.subject || 'mailto:huguenothealthcare@gmail.com' })));
  const sig = new Uint8Array(await subtle().sign({ name: 'ECDSA', hash: 'SHA-256' }, await signingKey(vapid), te.encode(head + '.' + body)));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${vapid.publicKey}`;
}

/** Encrypts `payload` (string) for one subscription { keys: { p256dh, auth } }. Returns the request body. */
export async function encrypt(payload, keys, opts) {
  const o = opts || {};
  const uaPublic = unb64u(keys.p256dh); const authSecret = unb64u(keys.auth);
  if (uaPublic.length !== 65 || authSecret.length < 16) throw new Error('Bad subscription keys');
  const local = o.localKeys || await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await subtle().exportKey('raw', local.publicKey));
  const uaKey = await subtle().importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle().deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(te.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = o.salt || globalThis.crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const plain = concat(te.encode(payload), new Uint8Array([2])); // 0x02: last (and only) record, no padding
  const key = await subtle().importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));
  const rs = 4096; const header = new Uint8Array(21);
  header.set(salt, 0); new DataView(header.buffer).setUint32(16, rs); header[20] = asPublic.length;
  return concat(header, asPublic, cipher);
}

/** Sends one push. sub = { endpoint, keys:{p256dh,auth} }. Returns { ok, status, gone } (gone: delete the subscription). */
export async function sendPush(sub, payload, vapid, opts) {
  const o = opts || {};
  const body = await encrypt(typeof payload === 'string' ? payload : JSON.stringify(payload), sub.keys);
  const headers = {
    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
    TTL: String(o.ttl != null ? o.ttl : 4 * 3600), Urgency: o.urgency || 'normal',
    Authorization: await vapidAuth(sub.endpoint, vapid),
  };
  if (o.topic) headers.Topic = String(o.topic).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
  const res = await (o.fetch || fetch)(sub.endpoint, { method: 'POST', headers, body });
  let text = ''; try { text = await res.text(); } catch { /* body not needed */ }
  return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: res.status === 404 || res.status === 410, text: text.slice(0, 200) };
}
