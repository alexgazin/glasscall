// A push service on this machine for test/f7*.mjs: it takes what the server sends, checks the VAPID signature and decrypts the payload the way a browser does (RFC 8291). Keys are made for each run.
import http from 'node:http'; import crypto from 'node:crypto';
const un = (s) => Buffer.from(s, 'base64url'), hk = (salt, ikm, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, n));
export function decrypt(body, ecdh, auth) {
  const salt = body.subarray(0, 16), len = body[20], as = body.subarray(21, 21 + len), data = body.subarray(21 + len); const ikm = hk(auth, ecdh.computeSecret(as), Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), as]), 32);
  const d = crypto.createDecipheriv('aes-128-gcm', hk(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hk(salt, ikm, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(data.subarray(-16)); const p = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]); let i = p.length - 1; while (p[i] === 0) i--; if (p[i] !== 2) throw new Error('padding'); return p.subarray(0, i).toString();
}
export async function pushService(vapidPublic) {
  const subs = new Map(), got = [], srv = http.createServer(async (q, s) => {
    const chunks = []; for await (const c of q) chunks.push(c); const body = Buffer.concat(chunks), id = q.url.slice(3), sub = subs.get(id), h = q.headers; if (!sub) { s.writeHead(410); return s.end(); } if (sub.answer) { s.writeHead(sub.answer, { location: 'http://127.0.0.1:1/' }); return s.end(); }
    const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h.authorization || ''); let sig = false, claims = null; if (m && m[4] === vapidPublic) { const k = un(m[4]), key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: k.subarray(1, 33).toString('base64url'), y: k.subarray(33).toString('base64url') }, format: 'jwk' }); sig = crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key, dsaEncoding: 'ieee-p1363' }, un(m[3])); claims = JSON.parse(un(m[2])); }
    let text = null, err = ''; try { text = decrypt(body, sub.ecdh, sub.auth); } catch (e) { err = e.message; } got.push({ id, at: Date.now(), sig, claims, ttl: +h.ttl, urgency: h.urgency, topic: h.topic, enc: h['content-encoding'], size: body.length, raw: body, m: text && JSON.parse(text), err }); s.writeHead(201); s.end();
  }); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const origin = `http://127.0.0.1:${srv.address().port}`;
  return { origin, got, subs, sub(answer) { const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); const auth = crypto.randomBytes(16), id = crypto.randomBytes(12).toString('hex'); subs.set(id, { ecdh, auth, answer }); return { id, json: { endpoint: `${origin}/p/${id}`, expirationTime: null, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } }; }, of: (id, k) => got.filter((g) => g.id === id && (!k || g.m?.k === k)), close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }) };
}
// Chromium on a test machine has no push service of its own: subscribe() answers with an address at the stand-in above (kept in localStorage like a browser keeps it); the service worker, the notifications and the permission are the real ones.
export const fakeSubscribe = (json) => {
  const make = (key) => ({ endpoint: json.endpoint, options: { applicationServerKey: Uint8Array.from(key).buffer, userVisibleOnly: true }, toJSON: () => json, unsubscribe: async () => { localStorage.removeItem('_sub'); return true; } });
  if (!window.PushManager) return; PushManager.prototype.getSubscription = async () => { const k = localStorage.getItem('_sub'); return k ? make(JSON.parse(k)) : null; }; PushManager.prototype.subscribe = async (o) => { if (Notification.permission !== 'granted') throw new DOMException('no', 'NotAllowedError'); const k = [...new Uint8Array(o.applicationServerKey)]; localStorage.setItem('_sub', JSON.stringify(k)); return make(k); };
};
