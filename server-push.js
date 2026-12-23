// Web Push with node:crypto only: the payload encryption of RFC 8291 (aes128gcm, RFC 8188), the VAPID signature of RFC 8292, and the short list of push services this server will ever talk to.
// Checked against the example of RFC 8291, section 5 (test/f7-server.mjs).
import crypto from 'node:crypto';

const b64 = (b) => Buffer.from(b).toString('base64url'), un64 = (s) => Buffer.from(String(s), 'base64url');
const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));

export function newVapid() { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { publicKey: b64(e.getPublicKey()), privateKey: b64(Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32)) }; }

// one record, padded to a fixed size: the push service cannot tell a short name from a long one. `fixed` (salt, private key) is for the test vector only.
export function encrypt(payload, p256dh, auth, { pad = 0, salt = crypto.randomBytes(16), priv } = {}) {
  const ua = un64(p256dh), secret = un64(auth), e = crypto.createECDH('prime256v1'); if (priv) e.setPrivateKey(un64(priv)); else e.generateKeys(); salt = typeof salt === 'string' ? un64(salt) : salt;
  const as = e.getPublicKey(), ikm = hkdf(secret, e.computeSecret(ua), Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32);
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const text = Buffer.from(payload), plain = Buffer.concat([text, Buffer.from([2]), Buffer.alloc(Math.max(0, pad - text.length))]); if (plain.length > 3900) throw new Error('payload too large');
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce), body = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head); head.writeUInt32BE(4096, 16); head[20] = as.length; return Buffer.concat([head, as, body]);
}

// Only the push services browsers really use, https on the default port, no login, no address of a machine: the server can never be made to call anything else.
const HOSTS = [/^fcm\.googleapis\.com$/, /^jmt17\.google\.com$/, /^android\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];
export function endpointOk(s, testOrigin = '') {
  if (typeof s !== 'string' || s.length > 1024 || /[\s\\]/.test(s)) return false; let u; try { u = new URL(s); } catch { return false; }
  if (testOrigin && u.origin === testOrigin) return true;
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && !u.hash && u.pathname.length > 1 && HOSTS.some((re) => re.test(u.hostname));
}
export function subOk(s, testOrigin) { // -> { e, p, a } or null
  const p = s?.keys?.p256dh ?? s?.p, a = s?.keys?.auth ?? s?.a, e = s?.endpoint ?? s?.e; if (!endpointOk(e, testOrigin) || typeof p !== 'string' || typeof a !== 'string' || p.length > 100 || a.length > 32) return null;
  const pk = un64(p); if (pk.length !== 65 || pk[0] !== 4 || un64(a).length !== 16) return null; try { const t = crypto.createECDH('prime256v1'); t.generateKeys(); t.computeSecret(pk); } catch { return null; } // (a point that is not on the curve)
  return { e, p: b64(pk), a: b64(un64(a)) };
}

export function createPush({ publicKey, privateKey, subject, testOrigin = '' }) { // throws when the keys do not make a pair
  const pub = un64(publicKey), d = un64(privateKey); if (pub.length !== 65 || d.length !== 32) throw new Error('VAPID keys have a wrong length');
  const e = crypto.createECDH('prime256v1'); e.setPrivateKey(d); if (!e.getPublicKey().equals(pub)) throw new Error('VAPID_PUBLIC_KEY does not belong to VAPID_PRIVATE_KEY');
  if (!/^https:\/\/[^\s@]+$/.test(String(subject))) throw new Error('VAPID_SUBJECT must be the address of the site (https://…)');
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)), d: b64(d) }, format: 'jwk' }), jwts = new Map();
  const jwt = (aud) => { // one signature per push service, for 12 hours, renewed after six
    const c = jwts.get(aud), now = Math.floor(Date.now() / 1000); if (c && now - c.at < 6 * 3600) return c.t; if (jwts.size > 200) jwts.clear();
    const s = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64(JSON.stringify({ aud, exp: now + 12 * 3600, sub: subject })), t = s + '.' + b64(crypto.sign('sha256', Buffer.from(s), { key, dsaEncoding: 'ieee-p1363' })); jwts.set(aud, { t, at: now }); return t;
  };
  return {
    publicKey: b64(pub),
    async send(sub, data, { ttl = 40, topic, urgency = 'high' } = {}) { // -> 'ok' | 'gone' (the address is dead: forget it) | 'fail'
      if (!endpointOk(sub.e, testOrigin)) return 'gone'; const u = new URL(sub.e);
      try {
        const r = await fetch(u, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000), body: encrypt(JSON.stringify(data), sub.p, sub.a, { pad: 512 }),
          headers: { 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(Math.max(0, Math.round(ttl))), urgency, ...(topic ? { topic } : {}), authorization: `vapid t=${jwt(u.origin)}, k=${b64(pub)}` } });
        r.body?.cancel().catch(() => {}); if (r.status === 404 || r.status === 410) return 'gone'; if (r.status < 200 || r.status > 299) { console.warn('push:', u.hostname, 'answered', r.status); return 'fail'; } return 'ok'; // (the host and the number only: never the address of a person)
      } catch (err) { console.warn('push:', u.hostname, err.name); return 'fail'; }
    },
  };
}
