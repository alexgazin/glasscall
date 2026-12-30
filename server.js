// Glass — signaling + static server. Media never touches this server (peer-to-peer WebRTC).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createPlay } from './server-play.js';
import { createWatch } from './server-watch.js';
import { createCalls } from './server-calls.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, 'public');
const PORT = process.env.PORT || 3000;
const MAX_PEERS = Number(process.env.MAX_PEERS || 8);
// Cloudflare Realtime SFU: used automatically for bigger rooms (media goes up once, the SFU fans it out). Secret stays on the server.
const { CF_SFU_APP_ID, CF_SFU_APP_SECRET } = process.env;
const SFU_ON = !!(CF_SFU_APP_ID && CF_SFU_APP_SECRET);
const SFU_AT = Number(process.env.SFU_AT || 4); // room switches to SFU when this many people are in it
const MAX_PEERS_SFU = Number(process.env.MAX_PEERS_SFU || 16);
const SFU_API = String(process.env.CF_SFU_API || 'https://rtc.live.cloudflare.com/v1').replace(/\/+$/, ''); // (tests point this at a local stand-in)
const SFU_RETRY_MS = Number(process.env.SFU_RETRY_MS) || 5 * 60e3; // how long a room stays off the SFU after someone could not reach it
const ENG_ON = process.env.ENGINE !== '0'; // the switch of the picture engine for everybody (0: the old tables, from the next time somebody comes into a call)
const SFU_BACK3_MS = Number(process.env.SFU_BACK3_MS) || 120000; // (three)
const SFU_BACK_MS = Number(process.env.SFU_BACK_MS) || 20000; // a room that has shrunk to two goes back to direct connections after this long
const peerIndex = new Map(); // secret peer token -> roomId (who may call the SFU proxy)
// The client address for every per-IP limit. Behind ONE trusted proxy (Railway's edge) the right-most X-Forwarded-For entry is the one that proxy wrote: whatever a client sent itself sits to its LEFT, so it can no longer pick its own bucket.
// (Whether the edge overwrites or appends is not settled in Railway's docs: the right-most entry is right in both cases.) TRUST_PROXY_HOPS=0 ignores the header (no proxy in front), 2 = two proxies, and so on.
const TRUST_HOPS = Math.max(0, Math.min(5, Number.isInteger(+process.env.TRUST_PROXY_HOPS) && process.env.TRUST_PROXY_HOPS !== '' ? +process.env.TRUST_PROXY_HOPS : 1));
const ipOf = (req) => {
  const parts = TRUST_HOPS ? String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean) : [];
  return ipNet((parts.length ? parts[Math.max(0, parts.length - TRUST_HOPS)] : req.socket?.remoteAddress || '?').slice(0, 64));
};
function ipNet(a) { // an IPv6 address: one home or one server owns a whole /64 of them, so every limit counts that
  if (!a.includes(':')) return a; const v4 = /:(\d+\.\d+\.\d+\.\d+)$/.exec(a); if (v4) return v4[1]; const [h, t] = a.split('::').map((x) => x.split(':').filter(Boolean)), full = t ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h; return full.slice(0, 4).map((x) => (parseInt(x, 16) || 0).toString(16)).join(':') + '::';
}
// Shared drawing kill switch. ANNOT=0 (env) starts with drawing off; POST /admin/annot (ADMIN_TOKEN) flips it live, without a restart. Read at message time, never cached by a room.
let ANNOT_ON = !/^(0|off|false|no)$/i.test(String(process.env.ANNOT ?? '1').trim());
const ADMIN_TOKEN = String(process.env.ADMIN_TOKEN || '').length >= 16 ? String(process.env.ADMIN_TOKEN) : ''; // shorter than 16 characters = no admin endpoint at all
const tokenOk = (given) => { const a = crypto.createHash('sha256').update(String(given)).digest(), b = crypto.createHash('sha256').update(ADMIN_TOKEN).digest(); return crypto.timingSafeEqual(a, b); };
const rl = new Map(); // tiny per-key sliding counters (IP+purpose)
function rateOk(ip, what, max, windowMs) { const k = ip + '|' + what, now = Date.now(); let e = rl.get(k); if (!e || now - e.t > windowMs) e = { t: now, n: 0 }; e.n++; rl.set(k, e); return e.n <= max; }
rateOk.count = (ip, what) => { const e = rl.get(ip + '|' + what); return e && Date.now() - e.t <= 600000 ? e.n : 0; }; // how many so far, without counting this one
function rlCost(key, what, cost, max, windowMs) { const k = key + '|' + what, now = Date.now(); let e = rl.get(k); if (!e || now - e.t > windowMs) e = { t: now, n: 0 }; e.n += cost; rl.set(k, e); return e.n <= max; } // like rateOk, one request may cost more than one
// Wrong passwords are counted per address AND room (a classroom behind one address, or a neighbour on the same Wi-Fi, never locks an honest person out of ANOTHER room), and a RIGHT password is always checked before any block applies:
// the block only changes what a wrong guess is answered with. Guessing stays expensive: every check costs, and a wrong one made while blocked costs six times as much.
const failBlocked = (key) => { const e = rl.get(key + '|passfail'); return !!e && Date.now() - e.t <= 600000 && e.n >= 10; }; // wrong passwords: 10 per 10 minutes per address and room
const failCharge = (key) => rateOk(key, 'passfail', 10, 600000);
setInterval(() => { const now = Date.now(); for (const [k, e] of rl) if (now - e.t > 600000) rl.delete(k); for (const [k, b] of sfuBuckets) if (now - b.t > 600000) sfuBuckets.delete(k); }, 60000).unref();
const sfuBuckets = new Map();
const SFU_ROUTES = [['POST', /^\/sessions\/new$/], ['POST', /^\/sessions\/[A-Za-z0-9]{16,64}\/tracks\/new$/], ['PUT', /^\/sessions\/[A-Za-z0-9]{16,64}\/renegotiate$/], ['PUT', /^\/sessions\/[A-Za-z0-9]{16,64}\/tracks\/close$/], ['PUT', /^\/sessions\/[A-Za-z0-9]{16,64}\/tracks\/update$/]];
async function sfuProxy(req, res, url, headers) {
  const out = (code, obj) => { res.writeHead(code, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  if (!SFU_ON) return out(503, { error: 'sfu disabled' });
  const pid = String(req.headers['x-peer'] || '').slice(0, 64); const room = rooms.get(peerIndex.get(pid)); // x-peer = the peer's SECRET token (not its public id)
  if (!room || !room.sfu) return out(403, { error: 'not in an SFU room' });
  const me = [...room.peers.values()].find((p) => p.token === pid); if (!me) return out(403, { error: 'not in an SFU room' });
  // Everybody fetches everybody with two calls each, so a room of N needs 2 x N x N of them when all come at once (a restart of this server): the limit grows with the room (16 people: 512 calls).
  // The answer to an offer ('renegotiate') belongs to a call that was let through already: refused, it would break that session, and a new one costs all its calls again. It is only counted.
  const sub = url.pathname.slice('/api/sfu'.length), must = /\/renegotiate$/.test(sub), nowS = Date.now(), N = room.peers.size, top = Math.max(120, 3 * N * N);
  const rb = (room.sfuBucket ||= { n: top, top, t: nowS }); if (top > rb.top) { rb.n += top - rb.top; rb.top = top; } rb.n = Math.min(rb.top, rb.n + (nowS - rb.t) * Math.max(8, N * N / 8) / 1000); rb.t = nowS; if (rb.n < (must ? -rb.top : 1)) return out(429, { error: 'room is too busy' }); rb.n -= 1;
  const b = sfuBuckets.get(pid) || { n: 80, t: nowS }; b.n = Math.min(80, b.n + (nowS - b.t) / 125); b.t = nowS; sfuBuckets.set(pid, b); if (b.n < (must ? -80 : 1)) return out(429, { error: 'slow down' }); b.n -= 1;
  if (!SFU_ROUTES.some(([m, re]) => m === req.method && re.test(sub))) return out(404, { error: 'not found' });
  let body = ''; for await (const c of req) { body += c; if (body.length > 131072) return out(413, { error: 'too large' }); }
  // Whose session is this? Every SFU session id is told to the whole room, so the id in the path must be one THIS seat created through this proxy (sessions/new), never somebody else's:
  // otherwise any member could close, renegotiate or change another member's session. A pull ("remote" tracks) may name only sessions the room's roster has published.
  const own = (me.sfuOwn ||= new Set()), isNew = sub === '/sessions/new', sid = (/^\/sessions\/([A-Za-z0-9]{16,64})\//.exec(sub) || [])[1];
  if (isNew && !take(me, 'sfunew', 8, 60000)) return out(429, { error: 'slow down' });
  if (sid && !own.has(sid)) return out(403, { error: 'not your session' });
  if (sid && /\/tracks\/new$/.test(sub)) {
    let j = null; try { j = JSON.parse(body || '{}'); } catch { return out(400, { error: 'bad json' }); }
    const roster = new Set(); for (const [, p] of room.peers) if (p !== me && p.sfu?.sessionId) roster.add(p.sfu.sessionId);
    for (const t of Array.isArray(j?.tracks) ? j.tracks : []) if (t && t.location === 'remote' && !roster.has(t.sessionId)) return out(403, { error: 'not a session of this room' });
  }
  try {
    // 8 s, then 504: the client gives up after 10 s and must hear from us first. 502 / 504 tell it that nobody knows whether the SFU carried the call out.
    const r = await fetch(`${SFU_API}/apps/${CF_SFU_APP_ID}${sub}`, { method: req.method, headers: { Authorization: `Bearer ${CF_SFU_APP_SECRET}`, 'content-type': 'application/json' }, body: body || undefined, signal: AbortSignal.timeout(8000) });
    const text = await r.text();
    if (isNew && r.ok) { try { const ns = JSON.parse(text).sessionId; if (typeof ns === 'string' && /^[A-Za-z0-9]{16,64}$/.test(ns)) { own.add(ns); if (own.size > 10) own.delete(own.values().next().value); } } catch { /* no session id in the answer */ } }
    res.writeHead(r.status, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(text);
  } catch (e) { if (!res.headersSent) out(e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 504 : 502, { error: 'upstream' }); else res.end(); }
}

// Whoever is taken out of a big call stops receiving the others at once, also when their page would rather go on listening: what their sessions still pull is closed at the group server itself.
async function sfuCut(p) {
  if (!SFU_ON || !p.sfuOwn?.size) return; const at = `${SFU_API}/apps/${CF_SFU_APP_ID}/sessions/`, headers = { Authorization: `Bearer ${CF_SFU_APP_SECRET}`, 'content-type': 'application/json' };
  await Promise.all([...p.sfuOwn].map(async (sid) => {
    try {
      const r = await fetch(at + sid, { headers, signal: AbortSignal.timeout(5000) }); if (!r.ok) return; const j = await r.json(), tracks = (Array.isArray(j?.tracks) ? j.tracks : []).filter((t) => t && t.location !== 'local' && t.status !== 'inactive' && t.mid != null).map((t) => ({ mid: String(t.mid) }));
      if (tracks.length) await fetch(at + sid + '/tracks/close', { method: 'PUT', headers, body: JSON.stringify({ tracks, force: true }), signal: AbortSignal.timeout(5000) });
    } catch { /* their page is told to go, too */ }
  }));
}
async function adminAnnot(req, res, url, headers) { // GET = state, POST {"on":true|false} (or ?on=0|1) = switch. Bearer token (or x-admin-token), timing-safe compare, rate limited by IP.
  const ip = ipOf(req), out = (code, obj) => { res.writeHead(code, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  if (!rateOk(ip, 'admin', 20, 60000)) return out(429, { error: 'slow down' });
  const auth = String(req.headers.authorization || ''), given = /^Bearer /i.test(auth) ? auth.slice(7).trim() : String(req.headers['x-admin-token'] || '');
  if (!given || given.length > 256 || !tokenOk(given)) { if (!rateOk(ip, 'adminbad', 8, 600000)) return out(429, { error: 'slow down' }); return out(401, { error: 'unauthorized' }); }
  if (req.method === 'POST') {
    let body = ''; for await (const c of req) { body += c; if (body.length > 512) return out(413, { error: 'too large' }); }
    let on = url.searchParams.get('on'); if (on === null) { try { const j = JSON.parse(body || '{}'); on = j && typeof j.on === 'boolean' ? (j.on ? '1' : '0') : null; } catch { on = null; } }
    if (on === null || !/^(0|1|true|false|on|off)$/i.test(on)) return out(400, { error: 'send {"on":true} or {"on":false}' });
    setAnnot(/^(1|true|on)$/i.test(on));
  } else if (req.method !== 'GET') return out(405, { error: 'GET or POST' });
  let sessions = 0; for (const r of rooms.values()) if (r.an) sessions++;
  let objs = 0, texts = 0, strokes = 0, polls = 0, timers = 0; for (const r of rooms.values()) if (r.an) { for (const g of r.an.pages) { strokes += g.strokes.size; objs += g.objs.size; for (const o of g.objs.values()) if (o.k === 't') texts++; } if (r.an.poll) polls++; if (r.an.timer) timers++; }
  out(200, { annot: ANNOT_ON, rooms: rooms.size, sessions, now: { strokes, objects: objs, texts, polls, timers }, stats: { ...ANSTAT }, you: { ip, xff: String(req.headers['x-forwarded-for'] || ''), hops: TRUST_HOPS } }); // (what this server takes your address to be: a way to check the proxy chain)
}
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.mjs': 'text/javascript; charset=utf-8', '.task': 'application/octet-stream', '.tflite': 'application/octet-stream',
  '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.txt': 'text/plain; charset=utf-8',
};

// ---- ICE servers. STUN always; TURN if configured (needed for ~10% of strict networks) ----
const TURN_TTL = 5 * 3600; // seconds. A relay cuts the call when its credentials expire, so they must outlive a lesson; handed out only to someone who sits in a room (see /api/ice), so a stranger cannot collect them
const upCache = {}; // upstream answers: cached 10 min, one request in flight for everybody, and the last good value keeps being served when the upstream fails
async function upstream(name, maxAgeMs, fn) {
  const c = (upCache[name] ||= { at: 0, val: null, busy: null });
  if (c.val && Date.now() - c.at < 10 * 60e3) return c.val;
  c.busy ||= fn().then((v) => { c.val = v; c.at = Date.now(); }).catch((e) => console.warn(name, e.message)).finally(() => { c.busy = null; });
  if (!(c.val && Date.now() - c.at < maxAgeMs)) await c.busy; return c.val && Date.now() - c.at < maxAgeMs ? c.val : null; // (a value that is still good is given at once and renewed meanwhile)
}
// A short list (every extra URL costs relay allocations on every network interface): UDP 3478 and TLS 443 in their query-less forms ("turn:" is UDP and "turns:" is TCP by default;
// some WebKit builds throw on any "?transport=" URL), plus plain TCP in an entry of its own, which the client drops when the browser rejects it. Never port 53: browsers block it.
function trimTurn(servers) {
  const out = [], by = new Map(), pick = (list, re, end) => list.find((u) => re.test(u) && u.endsWith(end)) || list.find((u) => re.test(u));
  for (const s of Array.isArray(servers) ? servers : []) { if (!s || !s.username) continue; const k = s.username + '\n' + s.credential; if (!by.has(k)) by.set(k, { ...s, urls: [] }); by.get(k).urls.push(...[].concat(s.urls || [])); } // some providers send one entry per URL
  for (const s of by.values()) {
    const urls = s.urls.filter((u) => typeof u === 'string' && !/:53(\?|$)/.test(u));
    const bare = [...new Set(urls.filter((u) => !u.includes('?') || /^turn:.*\?transport=udp$/.test(u) || /^turns:.*\?transport=tcp$/.test(u)).map((u) => u.replace(/\?.*$/, '')))];
    const main = [pick(bare, /^turn:/, ':3478'), pick(bare, /^turns:/, ':443')].filter(Boolean), tcp = pick(urls.filter((u) => /^turn:.*\?transport=tcp$/.test(u)), /^turn:/, ':80?transport=tcp');
    if (main.length) out.push({ urls: main, username: s.username, credential: s.credential }); if (tcp) out.push({ urls: [tcp], username: s.username, credential: s.credential });
  }
  return out;
}
const splitQuery = (e) => [e.urls.filter((u) => !u.includes('?')), e.urls.filter((u) => u.includes('?'))].filter((u) => u.length).map((urls) => ({ ...e, urls })); // same hedge for an operator's own TURN_URLS
function cloudflareTurn() { // Cloudflare Realtime TURN: time-limited credentials
  const { CF_TURN_KEY_ID, CF_TURN_API_TOKEN } = process.env;
  if (!CF_TURN_KEY_ID || !CF_TURN_API_TOKEN) return null;
  return upstream('cloudflare turn', (TURN_TTL - 3600) * 1000, async () => { // a value with less than an hour left is not handed out any more
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${CF_TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${CF_TURN_API_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: TURN_TTL }), signal: AbortSignal.timeout(3000) });
    if (!r.ok) throw new Error('http ' + r.status);
    const turn = trimTurn((await r.json()).iceServers); if (!turn.length) throw new Error('no TURN urls in the answer'); return turn; // we add our own STUN
  });
}

async function iceServers() { // -> { list, ttl }: ttl = seconds the handed-out credentials stay valid (null when nothing expires)
  const list = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]; let ttl = null;
  const { TURN_URLS, TURN_USERNAME, TURN_CREDENTIAL, TURN_SECRET, METERED_DOMAIN, METERED_API_KEY } = process.env;
  const own = TURN_URLS ? TURN_URLS.split(',').map((u) => u.trim()).filter(Boolean) : [];
  if (own.length && TURN_SECRET) { // coturn use-auth-secret: time-limited HMAC credentials
    const username = String(Math.floor(Date.now() / 1000) + TURN_TTL); ttl = TURN_TTL;
    const credential = crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64');
    list.push(...splitQuery({ urls: own, username, credential }));
  } else if (own.length && TURN_USERNAME) {
    list.push(...splitQuery({ urls: own, username: TURN_USERNAME, credential: TURN_CREDENTIAL }));
  }
  const cf = await cloudflareTurn(); if (cf) { list.push(...cf); ttl = Math.min(ttl ?? Infinity, Math.round(TURN_TTL - (Date.now() - upCache['cloudflare turn'].at) / 1000)); }
  if (METERED_DOMAIN && METERED_API_KEY) { // STUN still works without it
    const mt = await upstream('metered turn', TURN_TTL * 1000, async () => { const r = await fetch(`https://${METERED_DOMAIN}/api/v1/turn/credentials?apiKey=${METERED_API_KEY}`, { signal: AbortSignal.timeout(3000) }); if (!r.ok) throw new Error('http ' + r.status); return trimTurn(await r.json()); });
    if (mt) list.push(...mt);
  }
  return { list, ttl };
}

const gz = new Map(); // file + etag -> Promise of the gzipped bytes. Compressing runs on the thread pool, never on the event loop (a 15 MB wasm took ~0.4 s of everybody's WebSocket time), and one request that has to wait for it shares the work with the next.
const gzipOf = (key, data, level) => { let p = gz.get(key); if (!p) { p = new Promise((resolve, reject) => zlib.gzip(data, { level }, (e, z) => (e ? reject(e) : resolve(z)))); gz.set(key, p); p.catch(() => gz.delete(key)); } return p; };
// Brotli: ~20 % smaller than gzip for code and styles (the first download on a slow phone is the cost that matters). Made in the background, one file at a time, at the highest level; until a file's brotli is ready the request is answered with gzip.
const brReady = new Map(), brQ = []; let brBusy = false;
function brotliWarm(key, data) {
  if (brReady.has(key) || brQ.some((q) => q[0] === key)) return; brQ.push([key, data]); if (brBusy) return; brBusy = true;
  const next = () => { const q = brQ.shift(); if (!q) { brBusy = false; return; } zlib.brotliCompress(q[1], { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: q[1].length } }, (e, z) => { if (!e) brReady.set(q[0], z); setImmediate(next); }); };
  next();
}
const GZ_EXT = ['.html', '.js', '.mjs', '.css', '.svg', '.json', '.webmanifest', '.wasm'];
// Minified scripts (no build step in the repo): the page's own .js files are minified once at start with esbuild (an optional dependency; MINIFY=0 turns it off), in the background, one file at a time. Until a file is ready, or when anything
// goes wrong (no esbuild, an error, an output that is not smaller), the SOURCE is served, so the site never depends on it. The etag carries '-m' only for the minified copy.
const minCache = new Map(); // file + size + mtime -> Buffer (minified) | null (failed: serve the source)
let esb = null; if (process.env.MINIFY !== '0') esb = import('esbuild').then((m) => m.transform || m.default?.transform, () => null).catch(() => null);
const minKey = (file, st) => `${file}|${st.size}|${Math.round(st.mtimeMs)}`;
const minifiable = (file) => /\.(js|css)$/.test(file) && file.startsWith(PUBLIC + path.sep) && !file.startsWith(path.join(PUBLIC, 'vendor') + path.sep);
async function minifyFile(file, st) {
  const key = minKey(file, st); if (minCache.has(key)) return;
  try { const tr = await esb; if (!tr) { minCache.set(key, null); return; } const src = await fs.promises.readFile(file, 'utf8'); const r = await tr(src, { minify: true, ...(file.endsWith('.css') ? { loader: 'css' } : { target: 'es2020' }), charset: 'utf8', legalComments: 'none', sourcefile: path.basename(file) }); const out = Buffer.from(r.code); minCache.set(key, out.length > 0 && out.length < Buffer.byteLength(src) ? out : null); }
  catch (e) { minCache.set(key, null); console.warn('minify', path.basename(file), String(e.message).split('\n')[0]); }
}
const minifyAll = async () => { if (!esb) return; for (const f of [...fs.readdirSync(PUBLIC), ...fs.readdirSync(path.join(PUBLIC, 'fxlib')).map((x) => 'fxlib/' + x)]) { const file = path.join(PUBLIC, f); try { if (minifiable(file)) await minifyFile(file, fs.statSync(file)); } catch {} } };
const etagOf = (st, ext, pinned) => `W/"${st.size}-${Math.round(st.mtimeMs)}${pinned ? '-' + BUILD : ''}"`;
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; connect-src 'self' ws: wss:; worker-src 'self' blob:; font-src 'self' data:; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"; // (frame-src: the YouTube player of "Смотрим вместе", the privacy-enhanced host only and no script of theirs in this page; 'self' is /film.html)
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': CSP,
  'Strict-Transport-Security': 'max-age=31536000', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), screen-wake-lock=(self)',
};
// A film from a direct link may come from any https site. The page of the call must not get that right (its media-src stays on this site), so the picture lives in an empty page of its own, /film.html: one <video>, no script, no style, no connection; only this site may frame it.
const FILM_HEADERS = { ...SEC_HEADERS, 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "default-src 'none'; media-src https:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'" };
const etags = new Map();
// The build id: what a page compares to know that a newer one is out. BUILD_ID (env) wins; otherwise a hash of the text assets (their content) and of the other files (name + size), computed once at start.
const BUILD = String(process.env.BUILD_ID || '').replace(/[^\w.-]/g, '').slice(0, 24) || (() => {
  const h = crypto.createHash('sha1'); h.update(process.env.MINIFY === '0' ? 'plain' : 'min2'); /* (what is sent also depends on the minifier: raise the number when its options change) */ const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else { const rel = path.relative(PUBLIC, f); h.update(rel + '\0'); if (/\.(html|js|mjs|css|svg|webmanifest|json)$/.test(e.name)) h.update(fs.readFileSync(f)); else h.update(String(fs.statSync(f).size)); } } };
  try { walk(PUBLIC); } catch {} return h.digest('hex').slice(0, 12);
})();
// The service worker (public/sw.js: notifications and the "no internet" screen, never a copy of the site). SW=0 takes it away everywhere: the address then serves a worker that removes itself, and every page that is opened removes it too.
const SW_ON = !/^(0|off|false|no)$/i.test(String(process.env.SW ?? '1').trim());
const SW_BYE = "self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',(e)=>e.waitUntil(self.registration.unregister()));";
// Where the site lives, for the picture of the link card (messengers want a full address). Never taken from the request: a made-up Host header must not end up in a page. SITE_URL wins, then the domain Railway gives the service.
const SITE = (/^https?:\/\/[\w.:-]+/.exec(process.env.SITE_URL || '') || [])[0] || (/^[\w.-]+$/.test(process.env.RAILWAY_PUBLIC_DOMAIN || '') ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : 'https://glasscall.app'), SITE_HOST = SITE.replace(/^https?:\/\//, '');
// The address the site had before: its pages bring a browser, with everything it has stored, to the new one (public/moved.js); the installed app goes on working there. www. only leads to the site.
const OLD_HOST = String(process.env.OLD_HOST ?? 'glasscall.up.railway.app'), OLD_SITE = SITE.replace(SITE_HOST, OLD_HOST), oldHere = (req) => !!OLD_HOST && OLD_HOST !== SITE_HOST && req.headers.host === OLD_HOST, wayOf = (req) => (!OLD_HOST || OLD_HOST === SITE_HOST ? '' : req.headers.host === OLD_HOST ? 'to ' + SITE : req.headers.host === SITE_HOST ? 'from ' + OLD_SITE : ''); // (wayOf: told to the page, so it is a part of the tag of the page too)
const parcels = new Map(); // a random number -> { t, d }: what one browser has stored, on its way between the two addresses for a minute, given out once
const parcelsOut = () => { const now = Date.now(); for (const [k, p] of parcels) if (now - p.t > 60000) parcels.delete(k); }; setInterval(parcelsOut, 20000).unref();
const CARD_CALL = 'Вас зовут в Glass', CARD_HOME = 'Glass, видеозвонки для своих';
// Whoever uses Glass in English gives out links that end in ?en (enTail in app.js): the card under such a link is in English. A messenger fetches it without saying a language, so nothing else can tell. Each pair stands once in public/index.html; test/f8.mjs watches over it.
const CARD_EN = [['<html lang="ru"', '<html lang="en"'], ['<title>Glass — звонки для своих</title>', '<title>Glass — calls for your people</title>'], ['Приватные видеозвонки для своих: ссылка, имя — и вы в разговоре.', 'Private video calls for your people: a link, your name, and you are talking.'], ['content="ru_RU"', 'content="en_US"'], ['Видеозвонок для своих. Откройте ссылку, назовите имя, и вы в разговоре. Ничего устанавливать не нужно.', 'A video call for your people. Open the link, enter your name, and you are in. Nothing to install.'], ['Glass: видеозвонок для своих', 'Glass: a video call for your people']];
const inEnglish = (url, req, home) => { if (/[?&]en\b/.test(url.search)) return true; const al = String(req.headers['accept-language'] || ''); return home && /^en\b/i.test(al) && !/\bru\b/i.test(al); }; // (the bare address of the site is typed by hand: there the reader's own browser says it)
// the home page's picture is asked for together with the code (only at "/": somebody who opens a call never downloads it). The same choice as hero() in public/art.js.
const HERO = ['gran', 'mama'].map((n) => `<link rel="preload" as="image" type="image/avif" imagesrcset="/art/v4/hero-${n}.avif 338w, /art/v4/hero-${n}-2.avif 676w" imagesizes="(orientation:landscape) 30vw, 50vw">`).concat('<link rel="preload" as="image" type="image/webp" crossorigin href="/art/v4/hero-mama-h-2.webp">').join('\n'); // (the last one is the mask of the hair: a mask is fetched with CORS)
const NOT_FOUND_HTML = Buffer.from('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#00304f"><script src="/hour.js"></script><link rel="icon" href="/icon.svg?v=4" type="image/svg+xml"><title>Страница не найдена — Glass</title>' +
  '<style>@font-face{font-family:O;src:url(/fonts/glass-pliant-cyrillic-1.woff2) format("woff2");font-weight:400 900;font-stretch:100% 118%}@font-face{font-family:O;src:url(/fonts/glass-pliant-cyrillic-1.woff2) format("woff2");font-weight:400 900;font-stretch:100% 118%;unicode-range:U+400-4FF}@font-face{font-family:O;src:url(/fonts/glass-pliant-latin-1.woff2) format("woff2");font-weight:400 900;font-stretch:100% 118%;unicode-range:U+0-3FF,U+2000-206F}*{box-sizing:border-box}:root{--gutter:clamp(24px,4vw,72px);--d-s:clamp(28px,2.7vw,42px);--d-l:clamp(40px,5.2vw,72px);--cut-l:clamp(34px,4.4vw,60px) 0 0 0;--in:28px;--k:128px;--sb:env(safe-area-inset-bottom,0px);--sr:env(safe-area-inset-right,0px)}body{margin:0;display:grid;background:var(--onyx-0,#00304f);color:var(--ivory,#eef1f6);font:500 17px/1.4 O,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}main{display:grid;grid-template-rows:minmax(0,1fr) auto auto;height:100vh;height:100dvh;min-height:320px;padding-top:max(16px,env(safe-area-inset-top))}picture{min-height:0;display:grid;place-items:center;padding:16px 0}img{display:block;width:100%;height:100%;min-height:0;object-fit:contain}main>div{padding:0 var(--gutter) 28px max(var(--gutter),env(safe-area-inset-left))}h1{font:850 var(--d-l)/.96 O,system-ui,sans-serif;font-stretch:112%;letter-spacing:-.04em;margin:0 0 12px;text-wrap:balance}p{margin:0;max-width:34ch;text-wrap:pretty}a{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;min-height:calc(var(--k) + var(--sb));padding:0 max(var(--in),var(--sr)) calc(var(--in) - 4px + var(--sb)) var(--in);border-radius:var(--cut-l);background:var(--lamp,#ffd79d);color:var(--lamp-ink,#281109);font:800 var(--d-s)/1 O,system-ui,sans-serif;font-stretch:112%;letter-spacing:-.03em;text-decoration:none}a::after{content:"";flex:none;width:.92em;height:.92em;background:currentColor;--a:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23000\' stroke-width=\'4.2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M3.500 12h16M13 5l7 7-7 7\'/%3E%3C/svg%3E") 50%/contain no-repeat;-webkit-mask:var(--a);mask:var(--a)}a:focus-visible{outline:3px solid currentColor;outline-offset:-9px}@media (min-width:700px) and (orientation:portrait){a{padding-left:var(--gutter);padding-right:var(--gutter)}}@media (max-width:699.98px){:root{--gutter:20px;--in:20px;--k:96px;--d-l:min(11.6vw,52px);--d-s:min(7vw,28px);--cut-l:38px 0 0 0}}@media (max-height:620px){:root{--k:72px}main>div{padding-bottom:20px}}@media (min-width:700px) and (orientation:landscape),(max-height:480px) and (min-width:480px) and (orientation:landscape){main{grid-template:minmax(0,1fr) auto/minmax(0,1fr) minmax(0,1fr);padding:0}picture{grid-area:1/1/3/2;padding:24px 0 24px env(safe-area-inset-left)}main>div{grid-area:1/2;align-self:center;padding:24px max(var(--gutter),var(--sr)) 24px 0}a{grid-area:2/2}}@media (max-height:480px) and (min-width:480px) and (orientation:landscape){:root{--in:24px;--sb:0px;--d-l:40px;--d-s:26px}}</style>' +
  '<main><picture><source type="image/avif" srcset="/art/v4/door-2.avif"><img src="/art/v4/door-2.webp" width="480" height="480" alt=""></picture><div><h1>Такой страницы нет</h1><p>Ссылка устарела или набрана с ошибкой.</p></div><a href="/">На главную</a></main></html>');
const NOT_FOUND_EN = Buffer.from([['<html lang="ru"', '<html lang="en"'], ['Страница не найдена — Glass', 'Page not found — Glass'], ['Такой страницы нет', 'There is no such page'], ['Ссылка устарела или набрана с ошибкой.', 'The link is out of date or was typed with a mistake.'], ['На главную', 'To the first page']].reduce((h, [a, b]) => h.replace(a, b), String(NOT_FOUND_HTML)));
function notFound(res, headers, en = false) { res.writeHead(404, { ...headers, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', vary: 'Accept-Language' }); res.end(en ? NOT_FOUND_EN : NOT_FOUND_HTML); } // (one page, one language: the reader's own)
const server = http.createServer(async (req, res) => {
  let headers = SEC_HEADERS;
  try {
    let url; try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400, headers); return res.end('Bad request'); }
    if (url.pathname === '/healthz') { res.writeHead(200, headers); return res.end('ok'); }
    if (req.headers.host === 'www.' + SITE_HOST) { res.writeHead(301, { ...headers, location: SITE + url.pathname.replace(/^\/+/, '/') + url.search, 'cache-control': 'public, max-age=86400' }); return res.end(); }
    if (url.pathname.startsWith('/api/sfu/')) return await sfuProxy(req, res, url, headers);
    if (url.pathname === '/admin/annot' && ADMIN_TOKEN) return await adminAnnot(req, res, url, headers); // without a configured token this path does not exist (404 like any other)
    if (url.pathname === '/api/ice') {
      if (!rateOk(ipOf(req), 'ice', 30, 60000)) { res.writeHead(429, headers); return res.end('slow down'); }
      const who = String(req.headers['x-peer'] || '').slice(0, 64); // the secret seat token of someone who is in a room right now: relay credentials cost money and are not for strangers
      if (!who || !peerIndex.has(who) || !rooms.get(peerIndex.get(who))) { res.writeHead(403, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ error: 'join a room first' })); }
      res.writeHead(200, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' });
      const ice = await iceServers(); return res.end(JSON.stringify({ iceServers: ice.list, maxPeers: MAX_PEERS, sfu: SFU_ON, ttl: ice.ttl }));
    }
    if (url.pathname.startsWith('/api/pic/')) { // a picture of the chat, for someone who sits in that room right now (the secret seat token says who and where). Kept in memory only, like the message it belongs to
      const who = String(req.headers['x-peer'] || '').slice(0, 64), room = who ? rooms.get(peerIndex.get(who)) : null, [pid, seat] = (room && [...room.peers].find(([, p]) => p.token === who)) || [], num = url.pathname.slice(9), nope = (c) => { res.writeHead(c, { ...headers, 'cache-control': 'no-store' }); res.end(); };
      if (!seat) return nope(403); if (!take(seat, 'pic', 120, 60000)) return nope(429); const h = /^\d{1,9}$/.test(num) ? room.hist?.find((x) => x.id === +num) : null; if (!h?.img?.buf || !mayRead(room, h, pid, seat)) return nope(404);
      res.writeHead(200, { ...headers, 'content-type': h.img.mime, 'content-length': h.img.buf.length, 'cache-control': 'no-store' }); return res.end(req.method === 'HEAD' ? undefined : h.img.buf);
    }
    if (url.pathname === '/api/version') { // cheap and never cached: pages ask now and then whether they are still the newest one
      if (!rateOk(ipOf(req), 'ver', 60, 60000)) { res.writeHead(429, headers); return res.end('slow down'); }
      res.writeHead(200, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ build: BUILD }));
    }
    if (url.pathname === '/api/bye' && req.method === 'POST') { // a tab that leaves while its socket is down (or is being closed) gives its seat up here via navigator.sendBeacon; the secret token is the identity
      if (!rateOk(ipOf(req), 'bye', 30, 60000)) { res.writeHead(429, headers); return res.end(); }
      let body = ''; for await (const c of req) { body += c; if (body.length > 128) break; }
      const [token, how] = body.trim().split(' '), rid = /^[0-9a-f]{36}$/.test(token) ? peerIndex.get(token) : null, room = rooms.get(rid); // (how: 'end' = the red key)
      for (const [pid, p] of room?.peers || []) if (p.token === token) { try { p.ws?.terminate(); } catch {} removePeer(rid, pid, false, false, how === 'end', true); break; }
      res.writeHead(204, headers); return res.end();
    }
    if (url.pathname === '/api/move' && req.method === 'POST') { // whose call does this code carry on? (the lobby of the other device shows the name; the code itself is used up only by joining)
      const out = (code, obj) => { res.writeHead(code, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); }; if (!rateOk(ipOf(req), 'move', 20, 60000)) return out(429, { error: 'slow down' });
      let body = ''; for await (const c of req) { body += c; if (body.length > 64) break; } const e = moveSeat(body.trim()); return e ? out(200, { room: e.rid, id: e.pid, name: rooms.get(e.rid).peers.get(e.pid).name }) : out(404, { error: 'gone' });
    }
    if (url.pathname === '/api/moved') { // (public/moved.js) POST at the old address leaves the text here, GET at the new one takes it away; the header of its own: another site cannot send it
      const out = (c, x = '') => { res.writeHead(c, { ...headers, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.end(x); }, key = String(req.headers['x-moved'] || ''); if (req.method !== 'GET' && !rateOk(ipOf(req), 'moved', 200, 600000)) return out(429); parcelsOut();
      if (req.method === 'GET') { const p = oldHere(req) ? null : parcels.get(key); if (!p) return out(404); parcels.delete(key); return out(200, p.d); }
      if (req.method !== 'POST' || !oldHere(req) || key !== '1') return out(405); const parts = []; let len = 0; for await (const c of req) { len += c.length; if (len > 700000) return out(413); parts.push(c); }
      let held = 0; for (const p of parcels.values()) held += p.d.length; if (held + len > 24e6) return out(503); const n = crypto.randomBytes(16).toString('base64url'); parcels.set(n, { t: Date.now(), d: Buffer.concat(parts).toString('utf8') }); return out(200, n);
    }
    if (url.pathname === '/api/keep') { // Safari empties what a page has stored after a week without a visit, a cookie set by the server stays: the page's own keys (its rooms, its list of people) lie in one that only this address sees. Nothing is kept or looked at here, the same text goes back
      const h = { ...headers, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }, out = (c, x = '', more) => { res.writeHead(c, { ...h, ...more }); res.end(x); }; if (!rateOk(ipOf(req), 'keep', 40, 60000)) return out(429);
      if (req.method === 'GET') return out(200, (/(?:^|;\s*)gc-keep=([\w-]{1,3900})(?:;|$)/.exec(req.headers.cookie || '') || [])[1]);
      if (req.method !== 'POST' || req.headers['x-keep'] !== '1') return out(405); let body = ''; for await (const c of req) { body += c; if (body.length > 3900) return out(413); } if (!/^[\w-]*$/.test(body)) return out(400); // (the header of its own: another site cannot send it)
      return out(200, '', { 'set-cookie': `gc-keep=${body}; Path=/api/keep; Max-Age=${body ? 34560000 : 0}; HttpOnly; SameSite=Strict${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
    }
    if (url.pathname === '/api/calls' && calls.on) return await calls.api(req, res, headers, ipOf(req)); // people one can call (server-calls.js); without its keys and its file this path does not exist
    if (url.pathname === '/sw.js' && !SW_ON) { res.writeHead(200, { ...headers, 'content-type': MIME['.js'], 'cache-control': 'no-store' }); return res.end(SW_BYE); }
    // /r/<room>, /add#<invitation> -> app shell
    let rel; try { rel = url.pathname.startsWith('/r/') || url.pathname === '/' || url.pathname === '/add' ? '/index.html' : decodeURIComponent(url.pathname); } catch { res.writeHead(400, headers); return res.end('Bad request'); }
    const homeCard = url.pathname === '/', lostEn = inEnglish(url, req, true), en = rel === '/index.html' && inEnglish(url, req, homeCard); // (the link of a room or an invitation says "somebody is calling you", the home page says what this is)
    if (rel === '/index.html' && !homeCard) headers = { ...headers, 'X-Robots-Tag': 'noindex, nofollow' }; // a room or an invitation whose link got onto a public page must not be found by a search engine (the cards of messengers do not look at this)
    if (rel.includes('\0')) return notFound(res, headers, lostEn); // a NUL byte in a path makes fs throw: it is simply not a file
    { const old = /^\/art\/v[12]\/([rmgs]\/[\w/-]+\.(?:webp|svg|png))$/.exec(rel); if (old && !fs.existsSync(path.join(PUBLIC, rel))) rel = '/art/v4/' + old[1]; } // (a page opened before the drawings moved still asks for them under the old address)
    const file = path.normalize(path.join(PUBLIC, rel)); if (file === path.join(PUBLIC, 'film.html')) headers = FILM_HEADERS; else if (file === path.join(PUBLIC, 'card.jpg')) headers = { ...SEC_HEADERS, 'Cross-Origin-Resource-Policy': 'cross-origin' };
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403, headers); return res.end(); }
    fs.stat(file, (e1, st) => {
      if (e1 || !st.isFile()) return notFound(res, headers, lostEn);
      const ext = path.extname(file), pinned = ['.html', '.js', '.mjs'].includes(ext) && !rel.startsWith('/vendor/'); // pinned: the "?v=" tokens inside carry the build id (see below)
      const qv = url.searchParams.get('v'); if ((ext === '.js' || ext === '.mjs') && qv && qv !== BUILD && !/^\d{1,4}$/.test(qv)) { res.writeHead(409, { ...headers, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); return res.end('stale build'); } // a page of an older build asks for a module of its own build: it is not given the new one (it would run next to an old app.js); the page shows "new version available"
      const mined = minifiable(file) ? minCache.get(minKey(file, st)) : null; // (the minified copy, when it is ready)
      const tag = etagOf(st, ext, pinned).replace(/"$/, (mined ? '-m' : '') + (ext === '.html' ? SHELL_TAG + (homeCard ? 'h' : '') + (en ? 'e' : '') + wayOf(req).slice(0, 1) : '') + '"'); // revalidate cheaply instead of re-downloading
      const h = { ...headers, 'content-type': MIME[ext] || 'application/octet-stream', etag: tag, 'cache-control': qv === BUILD && !process.env.BUILD_ID && (!esb || !minifiable(file) || minCache.has(minKey(file, st))) && ['.js', '.mjs', '.css'].includes(ext) ? 'public, max-age=31536000, immutable' : ['.html', '.webmanifest', '.js', '.css', '.mjs'].includes(ext) ? 'no-cache' : ext === '.woff2' || rel.startsWith('/art/v') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400' }; // a font file never changes under its name (a new cut gets a new name), and neither does a drawing (a new one gets a new folder, see public/art.js)
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
      (mined ? Promise.resolve(mined) : fs.promises.readFile(file)).then((data) => {
        if (pinned) { let txt = data.toString('utf8').replace(/\?v=[\w.-]+/g, '?v=' + BUILD); if (ext === '.html') txt = txt.replace(/__BUILD__/g, BUILD).replace(/__SITE__/g, SITE).replace(/__CARD__/g, en ? (homeCard ? 'Glass, video calls for your people' : 'Join a call in Glass') : homeCard ? CARD_HOME : CARD_CALL).replace('__CALLS__', calls.key).replace('__MOVED__', wayOf(req)).replace('__SW__', SW_ON ? '1' : '0').replace('<!--hero-->', homeCard ? HERO : ''); if (en) for (const [a, z] of CARD_EN) txt = txt.replace(a, z); data = Buffer.from(txt); } // every module URL of a page carries ITS build, and the page knows which build it is (the tag also changes with it, see above)
        const ae = String(req.headers['accept-encoding'] || '');
        if (ext !== '.wasm' && GZ_EXT.includes(ext) && /\bbr\b/.test(ae)) { const key = 'br|' + file + tag, z = brReady.get(key); if (z) { res.writeHead(200, { ...h, 'content-encoding': 'br', vary: 'Accept-Encoding' }); return res.end(z); } brotliWarm(key, data); }
        if (GZ_EXT.includes(ext) && /\bgzip\b/.test(ae)) {
          gzipOf(file + tag, data, ext === '.wasm' ? 6 : 9).then((z) => { res.writeHead(200, { ...h, 'content-encoding': 'gzip', vary: 'Accept-Encoding' }); res.end(z); }, () => { res.writeHead(200, h); res.end(data); });
          return;
        }
        res.writeHead(200, h); res.end(data);
      }, () => notFound(res, headers, lostEn));
    });
  } catch (e) { console.warn('http', e.message); try { res.writeHead(500, headers); res.end('error'); } catch {} }
});

// ---- Signaling ----
// room = { peers: Map(id -> {ws, name, token, sfu, state, n, v, gone, goneAt, away, soft, graceT, q}), host, hash, salt, allowed:Set|null, locked, approve, pending, sfu, sfuBroken, seq, recent }
const rooms = new Map();
// A dropped socket keeps its seat, so a network switch or a phone that slept for a moment does not rebuild everybody's media. In stages:
// after AWAY_MS the others are told (the tile shows "reconnecting"); after SOFT_MS the seat stops being in anyone's way (the host role moves on,
// a full room may give the seat to someone who is really there, it no longer counts towards the switch to the SFU); after GRACE_MS it is removed.
const AWAY_MS = 2500, SOFT_MS = 8000, GRACE_MS = Math.max(SOFT_MS + 1000, Number(process.env.GRACE_MS) || 30000), RECENT_MS = 10 * 60e3, BYE_MS = 120e3, END_MS = 60e3;
// Chat attachments. Images: compressed by the client to <= IMG_MAX bytes, relayed inside one JSON frame (base64), kept in memory ONLY inside the room history under a hard
// per-room cap (oldest bytes are dropped first and the entry becomes a placeholder); never written to disk, never logged. Files never come here: only a card (id, name, size, mime) is relayed;
// the bytes go peer to peer over a data-only connection that the two sides negotiate over 'signal' (which this server just relays, with its own metering).
const SMALL_MAX = 32 * 1024, IMG_MAX = 400 * 1024, FRAME_MAX = Math.ceil(IMG_MAX / 3) * 4 + 4096, IMG_ROOM_MAX = 3 * 1024 * 1024, FILE_MAX = 200 * 1024 * 1024;
const IMG_IP_MAX = Number(process.env.IMG_IP_MAX) || 12 * 1024 * 1024; // pictures one address may keep in memory over all rooms (a class behind one address still fits: 3 MB per room)
const IMG_GLOBAL_MAX = Number(process.env.IMG_GLOBAL_MAX) || 96 * 1024 * 1024; // all chat images of all rooms together: a hard ceiling on what strangers can make this process hold
const IP_SEATS_MAX = Number(process.env.IP_SEATS_MAX) || Math.max(2, MAX_PEERS_SFU - 1); // seats one address may hold in ONE room: a whole class behind one router fits, the last seat is always left for somebody else
const IP_ROOMS_MAX = 25, IP_SOCKETS_MAX = 80, PENDING_ROOM_MAX = 24, PENDING_IP_MAX = 15, ROOM_IDLE_MS = Number(process.env.ROOM_IDLE_MS) || 8 * 3600e3; // per address: rooms it opened, sockets it holds open; knocks it may have waiting in one room
// Room protection outlives the room. When a room empties (or the server restarts, with TOMB_FILE set) a tombstone keeps the password hash, the guest list, the lock, the waiting-room switch and the HASH of the creator's secret token for a while:
// whoever opens the same room again meets the same protection, and the creator (the token) walks in without the password and gets the host role back. Nothing else (no chat, no drawing) is kept.
const OWN_TTL_MS = 30 * 24 * 3600e3; // the protection of a permanent room (while this process, or TOMB_FILE, remembers it)
const PROT_TTL_MS = Number(process.env.PROT_TTL_MS) || 12 * 3600e3, BARE_TTL_MS = Number(process.env.BARE_TTL_MS) || 15 * 60e3; // protected room / room with only a creator
const TOMB_FILE = process.env.TOMB_FILE || ''; // optional: where tombstones survive a restart (hashes only, mode 0600)
const tombs = new Map(); let tombDirty = false; const TOMB_MAX = Number(process.env.TOMB_MAX) || 5000;
const tokHash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
// Permanent rooms ("Мои комнаты"). Their creator's right does not depend on what this server remembers: the code itself is a promise about a secret key that never leaves the creator's device except to this server when they join
// (<word>-<word>-r + 16 letters = the first 80 bits of SHA-256('glass-room:' + key)). Whoever shows the key is the creator, after any restart and any length of time; nobody else ever becomes it, whoever opens the link first.
const OWNED_RE = /^[a-z]+-[a-z]+-r([a-z2-7]{16})$/, B32 = 'abcdefghijklmnopqrstuvwxyz234567';
const roomTag = (key) => { const h = crypto.createHash('sha256').update('glass-room:' + key).digest(); let bits = 0, acc = 0, out = ''; for (let i = 0; i < 10; i++) { acc = (acc << 8) | h[i]; bits += 8; while (bits >= 5) { bits -= 5; out += B32[(acc >> bits) & 31]; } acc &= (1 << bits) - 1; } return out; };
const isOwned = (id) => OWNED_RE.test(id);
const ownsRoom = (id, key) => typeof key === 'string' && /^[\w-]{22,64}$/.test(key) && OWNED_RE.exec(id)?.[1] === roomTag(key);
const guardedRoom = (r) => !!(r.approve || r.locked || r.hash || r.allowed || r.bans?.size);
// Whoever was in a protected call when it stopped (a restart of this server, everybody's connection gone at once) is let back in for a few minutes without the lock, the list, the waiting room or the password: known by the hash of the secret token of their seat
const seatsOf = (r) => { const now = Date.now(), l = [...r.recent].filter(([, e]) => e.until > now).map(([h, e]) => [h, e.pid, e.until]); for (const [pid, p] of r.peers) l.push([tokHash(p.token), pid, now + RECENT_MS]); return l.slice(-40); };
const tombOf = (r, ttl) => ({ hash: r.hash ? r.hash.toString('hex') : null, salt: r.salt.toString('hex'), allowed: r.allowed ? [...r.allowed] : null, locked: !!r.locked, approve: !!r.approve, ct: r.creatorTok ? tokHash(r.creatorTok) : r.ctHash || null, co: r.crOld?.size ? [...r.crOld] : undefined, bn: r.bans?.size ? [...r.bans] : undefined, rc: guardedRoom(r) ? seatsOf(r) : undefined, until: Date.now() + (ttl ?? (guardedRoom(r) ? (r.own ? Math.max(OWN_TTL_MS, PROT_TTL_MS) : PROT_TTL_MS) : BARE_TTL_MS)) });
const tombBare = (t) => !t.hash && !t.allowed && !t.locked && !t.approve && !(t.bn && t.bn.length); // only a creator, no protection
function tombEvict() { for (const [k, t] of tombs) if (tombBare(t)) return void tombs.delete(k); tombs.delete(tombs.keys().next().value); } // a table that is full gives up a room with nothing but a creator first, protected rooms last
const tombIp = new Map(), TOMB_IP_MAX = Number(process.env.TOMB_IP_MAX) || 200; // address -> the rooms it left behind (memory only): past that many its own oldest go first
function tombSave(id, r) {
  if (!r.creatorTok && !r.ctHash && !guardedRoom(r)) return; tombs.set(id, tombOf(r)); tombDirty = true;
  if (r.ip) { const l = tombIp.get(r.ip) || new Set(); l.delete(id); l.add(id); tombIp.set(r.ip, l); if (l.size > TOMB_IP_MAX) { const o = l.values().next().value; l.delete(o); if (!rooms.has(o)) tombs.delete(o); } }
  if (tombs.size > TOMB_MAX) tombEvict();
}
function tombWrite() {
  if (!TOMB_FILE || !tombDirty) return; tombDirty = false; const out = {}; for (const [id, t] of tombs) if (t.until > Date.now()) out[id] = t;
  for (const [id, r] of rooms) if (r.creatorTok || r.ctHash || guardedRoom(r)) out[id] = tombOf(r);
  try { fs.writeFileSync(TOMB_FILE + '.tmp', JSON.stringify(out), { mode: 0o600 }); fs.renameSync(TOMB_FILE + '.tmp', TOMB_FILE); } catch (e) { console.warn('tomb file', e.message); }
}
if (TOMB_FILE) { try { for (const [id, t] of Object.entries(JSON.parse(fs.readFileSync(TOMB_FILE, 'utf8')))) if (t && t.until > Date.now() && /^[a-z0-9-]{1,48}$/.test(id) && typeof t.salt === 'string') tombs.set(id, t); } catch {} }
const wss = new WebSocketServer({
  server, path: '/ws', maxPayload: FRAME_MAX, // a frame may be big ONLY for one chat image (see the message handler): everything else is held to SMALL_MAX
  verifyClient: ({ origin, req }) => { if (!origin) return true; try { return new URL(origin).host === req.headers.host; } catch { return false; } }, // no cross-site WebSocket hijacking
});
const send = (ws, msg) => ws && ws.readyState === 1 && ws.send(JSON.stringify(msg));
const cleanRoom = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48);
// scrypt runs on the thread pool, never on the event loop (60 empty-password joins used to freeze /healthz for about 2 s). At most two at a time, a short queue behind them: more is turned away.
let scryptBusy = 0; const scryptQ = [];
function hashPass(pass, salt) {
  return new Promise((resolve, reject) => {
    const run = () => { scryptBusy++; crypto.scrypt(String(pass).slice(0, 128), salt, 32, (e, k) => { scryptBusy--; const next = scryptQ.shift(); if (next) next(); e ? reject(e) : resolve(k); }); };
    if (scryptBusy < 2) run(); else if (scryptQ.length >= 40) reject(new Error('busy')); else scryptQ.push(run);
  });
}
const PASS_MIN = 6; // a NEW password needs this many characters (a room that is already protected keeps a shorter one working)
const info = (room) => ({ type: 'room-info', locked: room.locked, hasPass: !!room.hash, restricted: !!room.allowed, approve: !!room.approve, boardOpen: !!room.openAll || !hasCreator(room) });
const broadcast = (room, msg, except) => { // one serialisation for everybody; a socket that is already choking on a backlog is not given another big frame
  const s = JSON.stringify(msg), big = s.length > SMALL_MAX;
  for (const [id, p] of room.peers) if (id !== except && !p.gone && p.ws?.readyState === 1 && !(big && p.ws.bufferedAmount > 2 * IMG_MAX)) p.ws.send(s);
};
// n = seat number (a peer id that comes back with another n is a new page: its old connections are gone), v = protocol level of that client, away = its socket is gone for the moment
const colOf = (room, pid) => { // the number that gives a person their own colour on the board: the lowest one nobody else here has; whoever comes back (a page loaded again, a break) gets theirs again if it is still free
  const used = new Set([...room.peers].filter(([k]) => k !== pid).map(([, p]) => p.c)), l = (room.cols ||= new Map()); let c = l.get(pid); if (c === undefined || used.has(c)) for (c = 0; used.has(c);) c++; l.delete(pid); l.set(pid, c); if (l.size > 100) l.delete(l.keys().next().value); return c;
};
const roster = (room, except) => [...room.peers].filter(([k]) => k !== except).map(([k, p]) => ({ id: k, name: p.name, sfu: p.sfu || null, state: p.state || null, n: p.n, v: p.v, away: !!p.away }));
const liveCount = (room) => { let n = 0; for (const p of room.peers.values()) if (!p.soft) n++; return n; };
const sfuFlip = (room) => { if (room.backT && liveCount(room) >= SFU_AT) { clearTimeout(room.backT); room.backT = null; } /* (they are four again: the wait begins anew next time) */ if (!SFU_ON || room.sfu || room.sfuBroken > Date.now() || liveCount(room) < SFU_AT) return false; room.sfu = true; return true; }; // big room -> SFU (sfuBroken = until when not to try again)
const sfuOff = (room) => { room.sfu = false; for (const p of room.peers.values()) p.sfu = null; broadcast(room, { type: 'sfu-mode', on: false }); };
function sfuShrink(room) { // two people left on the SFU: direct connections give them a better picture. Only after SFU_BACK_MS, so a quick leave-and-rejoin does not rebuild every connection twice. Not "broken": the next big room uses the SFU again.
  // Three people go back as well, but only after two quiet minutes: the change is not heard (the page keeps the old connections until the new ones carry something), and three direct lines look better than three copies through a server.
  const wait = () => { const n = room.sfu ? liveCount(room) : 0; return !n || n >= SFU_AT ? 0 : n <= 2 ? SFU_BACK_MS : SFU_BACK3_MS; }, w = wait(); if (!w || (room.backT && w >= room.backK)) return; clearTimeout(room.backT); room.backK = w;
  room.backT = setTimeout(() => { room.backT = null; const v = wait(); if (v && v <= w) sfuOff(room); else if (v) sfuShrink(room); }, w); room.backT.unref?.();
}
const knockSeat = (room) => { const p = hasCreator(room) ? [...room.peers.values()].find((x) => room.creatorTok && x.token === room.creatorTok) : room.peers.get(room.host); return p && !p.gone ? p : null; }; // who is told of a knock
const knocks = (room, ws) => { const p = [...room.peers.values()].find((x) => x.ws === ws); if (hasCreator(room) && !isCreatorSeat(room, p)) return; for (const [kid, k] of room.pending) { send(ws, { type: 'knock', id: kid, name: k.name }); if (k.early) { k.early = false; send(k.ws, { type: 'waiting' }); } } }; // knocks stay queued until the creator is here: a stand-in host does not see them
const leads = (room) => (room.creatorTok && room.peers.get(room.host)?.token !== room.creatorTok && !room.peers.get(room.host)?.cr2 && [...room.peers.values()].some((p) => p.token === room.creatorTok) ? null : room.host); // who leads the lesson: the host. While the creator's own seat only waits for its connection to come back, nobody: a pupil who stands in for a few seconds does not hold the teacher's notebook in the hand (the creator's own other device does)
const hostMsg = (room) => ({ type: 'host', id: room.host, ...(leads(room) ? {} : { w: 1 }) }); // w: this host only stands in
function fixHost(room) { // the host role never stays with someone who has been gone for a while: nobody could admit guests or unlock the room
  const h = room.peers.get(room.host); if (h && !h.soft) return;
  const nh = [...room.peers].find(([, p]) => !p.gone && p.cr2) || [...room.peers].find(([, p]) => !p.gone) || (h ? null : [...room.peers][0]); if (!nh || nh[0] === room.host) return;
  room.host = nh[0]; broadcast(room, hostMsg(room)); if (!nh[1].gone) knocks(room, nh[1].ws); anSync(room);
}
const HIST_MAX = 100; // chat messages kept per room, in memory
const listKey = (v) => cleanNick(v).toLowerCase().replace(/ё/g, 'е'); // (a name of the guest list and the one that is typed at the door: the case, "ё", double or special spaces do not matter)
const NICK_SEG = new Intl.Segmenter('ru', { granularity: 'grapheme' });
const nickCut = (s, n = 40) => { if (s.length <= n) return s; let o = ''; for (const { segment } of NICK_SEG.segment(s)) { if (o.length + segment.length > n) break; o += segment; } return o.trim(); }; // (never through the middle of a letter with its marks or of an emoji)
const cleanNick = (v, n) => nickCut(String(v ?? '').slice(0, 400).normalize('NFC').replace(/\ue000/g, '').replace(/(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f])\u200d(?=\p{Extended_Pictographic})/gu, '\ue000').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffc]/g, '').replace(/\ue000/g, '\u200d').replace(/\s+/g, ' ').trim(), n); // a name is shown on tiles, flags and toasts: no control, bidi-override or zero-width characters (but the joiner inside an emoji such as the teacher or a family stays: without it one picture falls apart into two)
const cleanText = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1000); // newlines stay (multi-line messages), other control and bidi-override characters go
const cleanLine = (v) => String(v ?? '').slice(0, 1000).normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffc]/g, '').replace(/\s+/g, ' ').trim(); // one line of plain words
const take = (o, key, cap, perMs, cost = 1) => { const now = Date.now(), b = ((o.tb ||= {})[key] ||= { n: cap, t: now }); b.n = Math.min(cap, b.n + ((now - b.t) / perMs) * cap); b.t = now; if (b.n < cost) return false; b.n -= cost; return true; }; // token bucket: cap at once, cap per perMs
const watch = createWatch({ send, take, V: 8, game: { on: (room) => !!room.gm, end: (room, pid) => play.endFor(room, pid) } }); // "Смотрим вместе" (server-watch.js): 8 = the protocol level of a page that knows it
const play = createPlay({ send, take, cleanLine, V: 7, film: watch }); // the group photo and the games of a family call (server-play.js): 7 = the protocol level of a page that knows them
const calls = createCalls({ rateOk, cleanNick, imgDims, send, env: { ...process.env, SW: SW_ON ? '1' : '0' }, seatIn: (tok) => peerIndex.get(tok) || null, present: (id) => !!rooms.get(id)?.peers.size, seat: (tok) => { const r = rooms.get(peerIndex.get(tok)); for (const p of r?.peers.values() || []) if (p.token === tok) return { here: !p.gone, alone: r.peers.size === 1 }; return null; } }); // "Позвонить другу" (server-calls.js)
const SHELL_TAG = '-c' + tokHash(calls.key + SW_ON + SITE).slice(0, 6); // (the page says whether the feature is there: another answer is another page)
const humanSize = (n) => { const f = (x, d) => x.toFixed(d).replace(/\.0$/, '').replace('.', ','); return n < 1024 ? n + ' Б' : n < 1048576 ? f(n / 1024, n < 10240 ? 1 : 0) + ' КБ' : f(n / 1048576, n < 10485760 ? 1 : 0) + ' МБ'; }; // (the text line is for older clients, which speak Russian)
const cleanName = (v) => { // a file name is shown and offered to "save as": no path, no control or bidi characters, no leading dots, no trailing dots or spaces, <= 120 characters keeping the extension
  let s = String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffc/\\:*?"<>|]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '');
  if (s.length > 120) { const m = /\.[\p{L}\p{N}]{1,10}$/u.exec(s); const ext = m ? m[0] : ''; s = s.slice(0, 119 - ext.length) + '…' + ext; }
  return s || 'file';
};
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const imgKind = (b) => b.length < 12 ? '' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : b.subarray(0, 8).equals(PNG_SIG) ? 'image/png' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : /^GIF8[79]a$/.test(b.toString('latin1', 0, 6)) ? 'image/gif' : ''; // what the BYTES are, whatever the sender says
const IMG_SIDE_MAX = 4096, IMG_PIXELS_MAX = 16e6; // what a picture may DECODE to: a 190 KB file can claim 14000 x 14000 and cost every page 800 MB
function imgDims(b, mime) { // the real size, read from the header of the bytes themselves (never from what the sender says) -> [w, h] or null
  try {
    if (mime === 'image/png') return b.toString('latin1', 12, 16) === 'IHDR' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null;
    if (mime === 'image/gif') return [b.readUInt16LE(6), b.readUInt16LE(8)];
    if (mime === 'image/webp') {
      const k = b.toString('latin1', 12, 16);
      if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
      if (k === 'VP8L') return b[20] === 0x2f ? [1 + (b[21] | ((b[22] & 0x3f) << 8)), 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10))] : null;
      if (k === 'VP8 ') return b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : null;
      return null;
    }
    if (mime === 'image/jpeg') { // walk the segments to the first start-of-frame marker
      let i = 2; while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; } const mk = b[i + 1]; if (mk === 0xff) { i++; continue; }
        if (mk === 0xd8 || mk === 0x01 || (mk >= 0xd0 && mk <= 0xd7)) { i += 2; continue; }
        if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
        if (mk === 0xd9 || mk === 0xda) return null; i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch { /* a header cut short */ }
  return null;
}
function cleanImg(v) { // -> { buf, mime, w, h } or null. base64 well formed, size as declared and <= IMG_MAX, magic bytes of a real image, dimensions clamped
  if (!isObj(v) || typeof v.d !== 'string' || v.d.length < 16 || v.d.length > FRAME_MAX || v.d.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(v.d)) return null;
  const buf = Buffer.from(v.d, 'base64'); if (buf.length > IMG_MAX || v.n !== buf.length) return null; const mime = imgKind(buf); if (!mime) return null;
  const d = imgDims(buf, mime); if (!d || !(d[0] > 0) || !(d[1] > 0) || d[0] > IMG_SIDE_MAX || d[1] > IMG_SIDE_MAX || d[0] * d[1] > IMG_PIXELS_MAX) return null; // the REAL size decides: too big to decode safely (or a header that does not parse) is refused
  return { buf, mime, w: d[0], h: d[1] };
}
function cleanFile(v) { // a card only: the bytes never pass through here
  if (!isObj(v) || typeof v.id !== 'string' || !/^[A-Za-z0-9_-]{8,32}$/.test(v.id) || !Number.isInteger(v.size) || v.size < 1 || v.size > FILE_MAX) return null;
  const mime = typeof v.mime === 'string' && /^[a-z0-9][a-z0-9.+-]{0,40}\/[a-z0-9][a-z0-9.+-]{0,60}$/i.test(v.mime) ? v.mime.toLowerCase() : '';
  return { id: v.id, name: cleanName(v.name), size: v.size, mime };
}
function imgTrim(room) { // the images of a room's history may weigh IMG_ROOM_MAX together: the oldest bytes go first, the entry stays as a placeholder
  let total = 0; for (const h of room.hist) total += h.img?.buf?.length || 0;
  for (const h of room.hist) { if (total <= IMG_ROOM_MAX) break; if (h.img?.buf) { total -= h.img.buf.length; h.img = { gone: true, w: h.img.w, h: h.img.h }; } }
}
const picRef = (i) => ({ u: 1, n: i.buf.length, m: i.mime, w: i.w, h: i.h }); // a picture by name: the page fetches it itself (GET /api/pic/<message number>)
const histOut = (h, rx1, px) => ({ id: h.id, from: h.from, name: h.name, text: h.text, ts: h.ts, ...(h.re ? { re: h.re, rq: h.rq } : {}), ...(h.ed ? { ed: 1 } : {}), ...(h.del ? { del: 1 } : {}), ...(h.rx.size ? { rx: [...h.rx].map(([e, w]) => [e, [...w]]) } : {}),
  ...(h.img && (rx1 || !h.file) ? { img: h.img.buf && px ? picRef(h.img) : h.img.buf ? { d: h.img.buf.toString('base64'), n: h.img.buf.length, m: h.img.mime, w: h.img.w, h: h.img.h } : { gone: 1, w: h.img.w, h: h.img.h } } : {}), ...(h.file ? { file: h.file } : {}) });
// One link serves several people one after another (the teacher stays, the pupils change): the next one does not read what the one before has written. A message is given to whoever was there when it was written, to everybody as long as
// somebody of those people is still in the room (a lesson with several, somebody comes late), and to everybody when nobody but the creator was there yet (a link prepared for whoever comes). h.w = the seats and browsers of the people who were there, without the creator; h.r = those who may read it again themselves, without letting others in on it: the creator of that moment, and whoever has been given it since.
const isCr = (room, p) => (!!room.creatorTok && p?.token === room.creatorTok) || !!p?.cr2; // (cr2: another tab of the creator)
const marksOf = (id, p) => (p.bt ? [id, 'b:' + p.bt] : [id]), hereNow = (room, cr) => { const w = []; for (const [id, p] of room.peers) if (isCr(room, p) === !!cr) w.push(...marksOf(id, p)); return w.length ? w : null; };
const knew = (h, id, p, l = h.w) => !!l && (l.includes(id) || !!p?.bt && l.includes('b:' + p.bt));
const mayRead = (room, h, pid, me) => !h.w || isCr(room, me) || knew(h, pid, me) || knew(h, pid, me, h.r) || [...room.peers].some(([id, p]) => id !== pid && !isCr(room, p) && knew(h, id, p));
const sendHist = (ws, room, m, pid) => {
  const me = room.peers.get(pid), shut = new Set((room.hist || []).filter((h) => !mayRead(room, h, pid, me)).map((h) => h.id)), l = (room.hist || []).filter((h) => !shut.has(h.id)); if (!l.length) return; if (me && !isCr(room, me)) for (const h of l) if (h.w && !knew(h, pid, me) && !knew(h, pid, me, h.r)) { (h.r ||= []).push(...marksOf(pid, me)); if (h.r.length > 200) h.r.splice(0, 2); }
  send(ws, { type: 'chat-history', msgs: l.map((h) => { const o = histOut(h, m.rx === 1, m.px === 1); if (shut.has(h.re)) { delete o.re; delete o.rq; } return o; }) });
};
const filesGone = (room, pid) => { for (const h of room.hist || []) if (h.from === pid && h.file && !h.file.gone) h.file = { ...h.file, gone: 1 }; }; // a new page of the same person (loaded again, or on another device) no longer has the files it offered
const msgNo = (room) => { room.cid = Math.max((room.cid || 0) + 1, Math.floor(Date.now() / 100) % 999999999 || 1); if (room.cid > 999999999) room.cid = 1; return room.cid; }; // message numbers. Never smaller than the clock (tenths of a second, nine digits): a room made anew (a restart, everybody away) goes on ABOVE the numbers the pages still show, so a new message is never taken for an old one
const EMOJI_RE = /^[\p{Extended_Pictographic}‍️⃣]{1,12}$/u;
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const nums = (a, n) => (Array.isArray(a) && a.length >= 2 && a.length <= n && a.every((x) => typeof x === 'number' && Number.isFinite(x)) ? a.map((x) => Math.round(x)) : null);
function cleanState(s) { // peers relay each other's state: only booleans and small numeric arrays get through (it is rendered in the UI)
  const o = {}; if (!isObj(s)) return o;
  for (const k of ['mic', 'cam', 'sharing', 'hand', 'rec', 'cm', 'sv', 'sl', 'pz', 'ov', 'nm', 'ns', 'sm']) if (typeof s[k] === 'boolean') o[k] = s[k]; // nm = there is no microphone at all, ns = the shared window has no sound (nobody needs to ask the group server for them), sm = this page has the simple view (large keys, no cards), ov = this share was started "instead of" somebody else's (the page asks first), cm = the camera really is on (protocol 5: the screen has its own line, so 'cam' no longer tells), sv = the screen picture travels as its own SFU track, sl = a smaller copy of it as well ('sharel'), pz = the share is paused: the picture stands still on purpose
  const cr = nums(s.camRes, 3); if (cr) o.camRes = cr; if (Number.isInteger(s.tz) && s.tz >= -720 && s.tz <= 840) o.tz = s.tz; // (minutes ahead of UTC: the local time in the menu of a tile)
  if (Array.isArray(s.out) && s.out.length === 3 && typeof s.out[0] === 'number' && typeof s.out[1] === 'number' && ['none', 'cpu', 'bandwidth', 'other', 'net'].includes(s.out[2])) o.out = [Math.round(s.out[0]), Math.round(s.out[1]), s.out[2]];
  return o;
}

// ---- Shared drawing (annotations over a shared screen, or on a blank board). IN MEMORY ONLY, per room, bounded, never logged or written anywhere. ----
// room.an = { kind: 'share' | 'board', s: session number, owner: peer id (the presenter / who opened the board), allow: may everybody draw, pages: [{ id, bg, strokes: Map('peer:id' -> stroke), objs, pts, by: Map(peer -> {n, pts}), warned }], cur: the page everybody is on, undo, undels }
// (a share has exactly one page and its messages carry no page number; on a board every message has pg = the page it belongs to)
// Coordinates are integers 0..10000 relative to the SHARED FRAME (not to anybody's tile). A stroke = { from, id, t: tool, c: '#rrggbb', w: width in 1/10000 of the frame width, p: [x0, y0, x1, y1, ...] absolute, done }.
// 'p' messages carry integer DELTAS from the previous point; shapes (o ellipse, r rectangle, a arrow, n line) have exactly two points. Who sent a message is the seat that sent it, never a field of the message.
// Authority: the OWNER (the presenter, or who opened the board) and the HOST of the room (creator-bound, see 'join') are moderators: they switch drawing on and off for everybody, clear everything, close a board and erase anybody's stroke.
const AN_STROKE_PTS = 2000, AN_MAXC = 10000, AN_TOOLS = 'phorna'; // p pen, h highlighter, o ellipse, r rectangle, a arrow, n line (the laser pointer is only relayed, never kept)
// What one page holds and what ONE person may keep on it (n lines, p points): past that the oldest of their OWN go, never somebody else's. o / lead = texts and stickers of one person / of the leader, objs = of the whole page: the next one is refused, with a word of explanation.
// A board is written on by hand for a whole lesson (a word is about five lines of the pen); over a shared screen there are marks, and the picture under them changes.
const AN_BOARD = { n: 400, p: 50000, strokes: 800, pts: 150000, o: 40, lead: 100, objs: 120 }, AN_SHARE = { n: 160, p: 24000, strokes: 400, pts: 80000, o: 30, lead: 60, objs: 80 }, anLim = (an) => (an.kind === 'board' ? AN_BOARD : AN_SHARE);
const AN_TEXT_MAX = 200, AN_TEXT_LINES = 8, AN_TIMER_MAX = 3600, AN_POLL_MAX = 4; // how long a text is; a timer up to an hour; a poll of 2..4 answers
const ANSTAT = { sessions: 0, strokes: 0, objects: 0, texts: 0, stickers: 0, objEdits: 0, objDeleted: 0, objEvicted: 0, objRejected: 0, objLimited: 0, rejected: 0, evicted: 0, mutes: 0, removes: 0, timers: 0, polls: 0, votes: 0 }; // counters since the start of the server (numbers only: nothing a person wrote or drew), shown by GET /admin/annot
// The board is a notebook: up to AN_PAGES pages, each with its own ink (the limits above hold per page) and, if it came from a PDF or a picture, a background. The server knows only the DESCRIPTION of a background (the SHA-256 of its bytes, size, dimensions,
// type); the bytes go from page to page (peer to peer, or in small chunks relayed through here, see 'pg'), they are never kept here. Limits for a whole notebook: AN_BOOK_*; for all rooms together: AN_ALL_PTS (one point costs ~16 bytes).
const AN_PAGES = 30, AN_BOOK_PTS = 400000, AN_BOOK_STROKES = 4000, AN_BOOK_OBJS = 600, AN_ALL_PTS = Number(process.env.AN_ALL_PTS) || 2e6, AN_BG_MAX = 1.5 * 1024 * 1024, AN_BG_ROOM = 45 * 1024 * 1024;
const PG_V = 6; // the protocol level of a page that knows notebooks. An older one is always shown the leader's page: a turn reaches it as "cleared" and the ink of the new page
const AN_CLAIM_MS = 5000, AN_UNDO_MS = 12000, AN_RS_MS = 60000; // a change of presenter by a claim at most once per 5 s; a page can be taken back for 12 s, a clear for a minute (its notice stays while the mouse rests on it)
const AN_UNDOS = 8, AN_UNDO_PTS = 200000; // every clear can be taken back by itself: the last few are kept
const AN_LATE_MS = 5000, AN_BIN = 600, AN_BIN_PTS = 30000; // a text that was being written when drawing was switched off is still taken (once, for 5 s); what a moderator's eraser took from others is kept, bounded, so that "Отменить" can give it back
const anPage = (id) => ({ id, bg: null, strokes: new Map(), objs: new Map(), pts: 0, by: new Map(), warned: new Set() });
const anGet = (an, id) => an.pages.find((g) => g.id === id) || null, anCur = (an) => anGet(an, an.cur) || an.pages[0];
const anAr = (an) => { const b = anCur(an)?.bg; return b ? Math.max(30, Math.min(400, Math.round((100 * b.w) / b.ht))) : an.ar; }; // the shape of the page everybody is on (x100)
const anMu = (an) => [...an.mu].filter((x) => x !== an.owner); // whose drawing the leader has switched off; it does not hold on a picture of their own
const anInfo = (an) => ({ type: 'an', a: 'sess', s: an.s, kind: an.kind, owner: an.owner, allow: an.allow, ...(anAr(an) ? { ar: anAr(an) } : {}), ...(an.kind === 'board' ? { pages: an.pages.map((g) => [g.id, ...(g.bg ? [g.bg] : [])]), cur: an.cur, bar: an.ar } : {}), ...(anMu(an).length ? { mu: anMu(an) } : {}) });
function anStart(room, kind, owner, ar) {
  if (!ANNOT_ON) return; room.anAt = Date.now(); room.anLast = owner; if (room.an) anStash(room); play.lessonStarts(room); watch.lessonStarts(room); // (a share or a board that starts ends a game; the page of whoever starts it has asked them first)
  // What the leader has decided for the lesson goes on from the board to the screen and back: who may draw (as long as the room lives), a timer that is still running, a poll that is open.
  const bk = kind === 'board' ? bookTake(room, owner) : null, ls = (room.ls ||= { allow: true, mu: new Set(), timer: null }), poll = room.an?.poll || null;
  // aq: per person the number of the last message of theirs that was taken (they number them), so that after a gap a page knows exactly what was lost with its socket; gap: whose messages are not taken any more until their page has asked for the picture (see anDrop); undos: what the last clears took away; given: which of them were taken back; gone: texts and stickers that somebody else has deleted a moment ago
  const an = room.an = { kind, s: (room.anq = (room.anq || clockNo()) + 1), owner, allow: ls.allow, pages: bk ? bk.pages : [anPage(1)], cur: bk ? bk.cur : 1, pq: bk ? bk.pq : 1, undels: [], mu: ls.mu, timer: anLeft(ls) > 0 ? ls.timer : null, poll, ar: bk ? bk.ar : ar || 0, cr: isCreatorSeat(room, room.peers.get(owner)), undos: [], given: new Set(), aq: new Map(), gap: new Set(), gone: new Map(), folk: bk?.folk }; ANSTAT.sessions++; seenBy(room);
  if (bk) for (const [, p] of room.peers) anSend(p.ws, room); else { broadcast(room, anInfo(an)); for (const [id, p] of room.peers) { anExtras(room, p.ws, id); wdSend(room, p.ws, id); } }
}
// A notebook is work: when a share takes its place, or its leader's page reloads or drops out, the pages wait in the room's memory (only the ink and the descriptions) and the board opens with them again. Closing the board throws them away.
// Everybody has a notebook of their own (a pupil who opens a board does not lose the teacher's); the creator of the room, who has none waiting under this seat, gets the one of theirs from another device, or one whose owner has left.
// Whose eyes have been on the notebook and on the words: what waited in an empty room (workKeep) comes back while the teacher is alone or among the people who were there, never on the screen of the next pupil.
const isGuest = (room, p) => !p.cr2 && !isCreatorSeat(room, p), guestsOf = (room) => [...room.peers.values()].filter((p) => isGuest(room, p)); // (another tab or device of the teacher is no guest)
function seenBy(room) {
  const g = guestsOf(room), on = (o, all) => { for (const p of g) { const h = tokHash(p.token); if (all || o.folk?.has(p.prev)) (o.folk ||= new Set()).add(h); } while (o.folk?.size > 300) o.folk.delete(o.folk.values().next().value); }; if (!g.length) return;
  if (room.an?.kind === 'board') on(room.an, true); if (room.words?.list.length) on(room.words, true); for (const b of room.books || []) on(b); // (the key of a seat changes with every connection: whoever was known by the last one is known by the new one)
}
// What was there while a pupil was in the room has been seen (marked when they leave: sn on lines, texts and pages, sq = the last word). The next pupil does not get it out of an emptied room, but does get what the teacher has prepared since.
const markSeen = (l) => { for (const g of l) { g.sn = true; for (const m of [g.strokes, g.objs]) for (const o of m.values()) o.sn = true; } };
function seenOut(room, p) { const h = tokHash(p.token); if (room.words) room.words.sq = room.words.q; if (room.an?.kind === 'board') markSeen(room.an.pages); for (const b of room.books || []) if (b.folk?.has(h) || b.folk?.has(p.prev)) markSeen(b.pages); }
const news = (g) => (g.sn ? [...g.strokes.values(), ...g.objs.values()].some((o) => !o.sn) : !!g.bg || g.strokes.size + g.objs.size > 0);
function onlyNews(b) { b.pages = b.pages.filter(news); for (const g of b.pages) { for (const [k, o] of g.strokes) if (o.sn) anDel(g, k); for (const [k, o] of g.objs) if (o.sn) g.objs.delete(k); } if (!b.pages.some((g) => g.id === b.cur)) b.cur = b.pages[0].id; b.folk = null; return b; }
const known = (room, o) => { const g = guestsOf(room); return !o.folk?.size || !g.length || g.some((p) => o.folk.has(p.prev) || o.folk.has(tokHash(p.token))); };
function anStash(room) { const an = room.an; if (an?.kind === 'board' && (an.pages.length > 1 || an.pages[0].bg || an.pages[0].strokes.size || an.pages[0].objs.size)) room.books = [...(room.books || []).filter((b) => b.owner !== an.owner), { pages: an.pages, cur: an.cur, pq: an.pq, ar: an.ar, owner: an.owner, cr: an.cr, folk: an.folk }].slice(-4); }
function bookTake(room, pid) { const l = room.books || [], ok = (b) => !b.kept || known(room, b) || b.pages.some(news); let i = l.findIndex((b) => b.owner === pid && ok(b)); if (i < 0 && room.host === pid && isCreatorSeat(room, room.peers.get(pid))) i = l.findLastIndex((b) => (b.cr || !room.peers.has(b.owner)) && ok(b)); if (i < 0) return null; const b = l.splice(i, 1)[0]; return b.kept && !known(room, b) ? onlyNews(b) : b; }
function anEnd(room) { if (!room.an) return; room.an = null; if (room.words) room.words.g = null; broadcast(room, { type: 'an', a: 'off' }); }
function anOwn(room, owner) { const an = room.an; if (!an || an.owner === owner) return; an.owner = owner; room.anAt = Date.now(); room.anLast = owner; broadcast(room, anInfo(an)); } // the ink stays, the authority moves
function setAnnot(on) { // the kill switch: read by every message; flipping it ends every session at once (and tells every page what it may show)
  ANNOT_ON = !!on;
  if (!ANNOT_ON) for (const w of left.values()) w.books = null;
  for (const room of rooms.values()) { clearTimeout(room.anT); if (!ANNOT_ON) { anEnd(room); room.books = room.back = null; } broadcast(room, { type: 'caps', annot: ANNOT_ON }); if (ANNOT_ON) anSync(room); }
}
function anSync(room) { // who may hold the drawing session. A seat that merely CLAIMS to share (state.sharing is a self-declared flag) never replaces an open board, never takes a session away from its owner and never
  // changes it more than once in 5 s; the host, sharing, takes the session over (the ink stays). A share that was started "instead of" the one on screen (the page asked: "yours will replace it for everybody") does take its place, also that of a board: the board waits and comes back when that share ends.
  clearTimeout(room.anT); room.anT = null;
  if (!ANNOT_ON) { if (room.an) anEnd(room); return; } if (room.an?.poll) pollOut(room, room.an); // (somebody who had answered has left, or somebody else leads now)
  const now = Date.now(), claim = [...room.peers].filter(([, p]) => p.state?.sharing).map(([id]) => id), lead = leads(room), over = claim.includes(room.over) ? room.over : (room.over = null), top = over || (claim.includes(lead) ? lead : null);
  const flipOk = (cand) => cand === lead || take(room, 'anclaim', 3, 15000); // the host is who they are; any other seat may start / take over a session 3 times in 15 s (an honest hand-over is one), then every 5 s at most
  const later = () => { room.anT = setTimeout(() => anSync(room), AN_CLAIM_MS / 2 + 100); room.anT.unref?.(); };
  const pick = () => top || claim[0];
  let an = room.an; if (an?.kind === 'board' && !room.peers.has(an.owner)) { const h = room.peers.get(room.host); if (h && !h.gone && isCreatorSeat(room, h) && !(room.books || []).some((b) => b.owner === room.host)) { an.cr = true; anOwn(room, room.host); } else { anStash(room); anEnd(room); an = null; } } // a board lives until its opener closes it or leaves; one that a pupil had opened stays with the teacher who is here (their work is on it)
  if (an?.kind === 'share') {
    if (claim.includes(an.owner)) { if (top && an.owner !== top) { if (!flipOk(top)) later(); else if (over) anStart(room, 'share', top); else anOwn(room, top); } return; }
    if (!claim.length) { const b = room.back; room.back = null; if (b && !room.gm && !room.wt && room.peers.has(b.o)) return anStart(room, 'board', b.o, b.ar); return anEnd(room); } const c = pick(); if (flipOk(c)) anStart(room, 'share', c); else later(); return;
  }
  if (an?.kind === 'board') { const c = top || (claim.includes(an.owner) ? an.owner : null); if (c) { if (flipOk(c)) { if (over && c !== an.owner) room.back = { o: an.owner, ar: an.ar }; anStart(room, 'share', c); } else later(); } return; } // the host, the opener, or somebody who was asked and said yes replaces a board
  if (claim.length) { const c = pick(); if (flipOk(c)) anStart(room, 'share', c); else later(); }
}
const pgOf = (an, g) => (an.kind === 'board' && g ? { pg: g.id } : {});
function anCast(room, an, g, msg, except) { // what happens on a page: a page that knows notebooks hears about every page, an older one only about the one everybody is on
  const m = JSON.stringify({ ...msg, ...pgOf(an, g) }), on = an.kind !== 'board' || g.id === an.cur;
  for (const [id, p] of room.peers) if (id !== except && !p.gone && p.ws?.readyState === 1 && (on || p.v >= PG_V)) p.ws.send(m);
}
const anOldNote = (an) => { const b = anCur(an).bg; return b ? [{ from: an.owner, id: 'oldpage', k: 't', x: 5000, y: 900, w: 8600, r: 0, c: '#14100d', t: 'Здесь страница из файла. Обновите Glass, чтобы её увидеть.\nReload Glass to see this page.', fs: 340 }] : []; }; // (an older page cannot show a background: it says so in words, on the page itself)
function anChunks(an, list, pg) { // strokes as messages well under the frame limit
  const out = []; let chunk = [], size = 0; const flush = () => { if (chunk.length) out.push({ type: 'an', a: 'bulk', s: an.s, ...pgOf(an, pg), strokes: chunk }); chunk = []; size = 0; };
  for (const st of list) { chunk.push({ from: st.from, id: st.id, t: st.t, c: st.c, w: st.w, p: st.p, ...(st.done ? { d: 1 } : {}) }); size += st.p.length * 6 + 80; if (size > 20000) flush(); }
  flush(); return out;
}
const anObjOut = (o) => ({ from: o.from, id: o.id, k: o.k, x: o.x, y: o.y, w: o.w, r: o.r, c: o.c, ...(o.k === 't' ? { t: o.t, fs: o.fs } : { st: o.st }) });
function anObjChunks(an, list, pg) { const out = []; let chunk = []; for (const o of list) { chunk.push(anObjOut(o)); if (chunk.length >= 30) { out.push({ type: 'an', a: 'obulk', s: an.s, ...pgOf(an, pg), objs: chunk }); chunk = []; } } if (chunk.length) out.push({ type: 'an', a: 'obulk', s: an.s, ...pgOf(an, pg), objs: chunk }); return out; }
function anCounts(room, an) { const c = Array(an.poll.o).fill(0); let n = 0; for (const [id, v] of an.poll.votes) if (room.peers.has(id)) { c[v]++; n++; } return { c, n }; } // (only of those who are here: "2 of 2" would be wrong when one of them has left)
function pollOut(room, an, force) { const r = anCounts(room, an), sig = leads(room) + '|' + r.c + '|' + r.n; if (!force && an.poll.sig === sig) return; an.poll.sig = sig; for (const [id, p] of room.peers) if (anIsMod(room, an, id)) send(p.ws, { type: 'an', a: 'pc', s: an.s, ...r }); }
const anIsMod = (room, an, pid) => leads(room) === pid; // only the host moderates (drawing switch, mute, clear, timer, poll). Whoever opened a board, and whoever presents, draws and presents (the opener may also close their own board) but never moderates
const hasCreator = (room) => !!(room.creatorTok || room.ctHash); // a room has a creator from its first seat on; one that has none (never the case for a live room) keeps the old rules
const isCreatorSeat = (room, p) => (room.creatorTok ? !!p && p.token === room.creatorTok : !room.ctHash); // the creator's own seat (a stand-in host is not it)
const BOARD_COOL_MS = Number(process.env.BOARD_COOL_MS) || 20000; // after the host closes a board nobody else may open one for this long
function anLeft(an) { return an.timer ? Math.max(0, Math.round((an.timer.end - Date.now()) / 1000)) : 0; }
function anExtras(room, ws, pid) { // the timer that runs and the poll that is open, for one page
  const an = room.an; if (an.timer && anLeft(an) > 0) send(ws, { type: 'an', a: 'tm', s: an.s, d: an.timer.d, rem: anLeft(an) });
  if (an.poll) { send(ws, { type: 'an', a: 'pl', s: an.s, o: an.poll.o, q: an.poll.q, l: an.poll.l }); if (pid && anIsMod(room, an, pid)) send(ws, { type: 'an', a: 'pc', s: an.s, ...anCounts(room, an) }); else if (pid && an.poll.votes.has(pid)) send(ws, { type: 'an', a: 'pm', s: an.s, v: an.poll.votes.get(pid) }); }
}
function anSend(ws, room) { // everything a (re)joining member needs: the session, then the strokes in chunks, then a mark that the picture is complete
  const an = room.an; if (!an) return send(ws, { type: 'an', a: 'off', snap: 1 });
  const pid = [...room.peers].find(([, p]) => p.ws === ws)?.[0], old = an.kind === 'board' && !(room.peers.get(pid)?.v >= PG_V), cur = anCur(an);
  an.gap.delete(pid); send(ws, { ...anInfo(an), snap: 1, aq: an.aq.get(pid) || 0 });
  for (const g of old ? [cur] : [cur, ...an.pages.filter((x) => x !== cur)]) { for (const m of anChunks(an, g.strokes.values(), g)) send(ws, m); for (const m of anObjChunks(an, g.objs.values(), g)) send(ws, m); } // the page everybody is on comes first
  if (old) for (const m of anObjChunks(an, anOldNote(an), cur)) send(ws, m);
  anExtras(room, ws, pid); wdSend(room, ws, pid, true); send(ws, { type: 'an', a: 'snapEnd', s: an.s });
}
const anBy = (an, who) => { let b = an.by.get(who); if (!b) an.by.set(who, (b = { n: 0, pts: 0 })); return b; };
const anAdd = (an, who, dn, dp) => { an.pts += dp; const b = anBy(an, who); b.n += dn; b.pts += dp; if (b.n <= 0 && b.pts <= 0) an.by.delete(who); };
function anDel(g, key) { const st = g.strokes.get(key); if (!st) return null; g.strokes.delete(key); anAdd(g, st.from, -1, -st.p.length / 2); return st; } // (g = one page)
function anEvict(room, an, g, key) { const st = anDel(g, key); if (st) ANSTAT.evicted++; if (st) anCast(room, an, g, { type: 'an', a: 'u', from: st.from, id: st.id, ev: 1 }); return st; } // everybody is told, the author too (ev: it is the server's doing, not an echo)
function anMakeRoom(room, an, g, pid, nStr, nPts, keep) { // room for nStr more strokes and nPts more points by pid on this page: first out of THEIR OWN oldest, then (page caps) out of whoever holds most, moderators last
  const own = (k) => g.strokes.get(k).from === pid && k !== keep, L = anLim(an);
  for (let i = 0; (anBy(g, pid).n + nStr > L.n || anBy(g, pid).pts + nPts > L.p); i++) { const k = [...g.strokes.keys()].find(own); if (k === undefined || i > 900) return false; anEvict(room, an, g, k); }
  for (let i = 0; g.strokes.size + nStr > L.strokes || g.pts + nPts > L.pts; i++) {
    const isMod = (w) => w === an.owner || w === room.host; let vic = null;
    for (const [w, b] of g.by) { if (!b.n) continue; const sc = (isMod(w) && w !== pid ? 0 : 1e6) + b.n * 100 + b.pts / 100; if (!vic || sc > vic[1]) vic = [w, sc]; }
    const k = vic && [...g.strokes.keys()].find((x) => g.strokes.get(x).from === vic[0] && x !== keep); if (k === undefined || i > 900) return false; anEvict(room, an, g, k);
  }
  return true;
}
let anAllN = 0, anAllAt = 0; const anAll = () => { const now = Date.now(); if (now - anAllAt > 1000) { anAllAt = now; anAllN = 0; for (const r of [...rooms.values(), ...left.values()]) { for (const g of [...(r.an?.pages || []), ...(r.books || []).flatMap((b) => b.pages)]) anAllN += g.pts; for (const u of r.an?.undos || []) anAllN += u.n || 0; } } return anAllN; };
function anFull(room, an, pid, nStr, nPts, nObj) { // the whole notebook is full (never the case on a one-page board: the page limits come first). Nothing is evicted from pages nobody is looking at: new ink is refused, and the leader keeps a reserve of 15 %
  const k = anLead(room, an, pid) ? 1 : 0.85; let s = nStr, p = nPts, o = nObj || 0; for (const g of an.pages) { s += g.strokes.size; p += g.pts; o += g.objs.size; }
  if ((an.pages.length < 2 || (s <= AN_BOOK_STROKES * k && p <= AN_BOOK_PTS * k && o <= AN_BOOK_OBJS * k)) && !(p > 40000 && anAll() > AN_ALL_PTS)) return false; // (the second: the memory for all rooms together; a room that holds little goes on all the same)
  const me = room.peers.get(pid); if (me && take(me, 'anfull', 1, 10000)) send(me.ws, { type: 'an', a: 'warn', s: an.s, k: 'full' }); return true;
}
function anWarn(room, an, g, pid) { // ~80% of the personal quota: told once, to the author only
  const b = g.by.get(pid); if (!b || g.warned.has(pid) || (b.n < anLim(an).n * 0.8 && b.pts < anLim(an).p * 0.8)) return; g.warned.add(pid); send(room.peers.get(pid)?.ws, { type: 'an', a: 'warn', s: an.s, k: 'quota' });
}
const anLead = (room, an, pid) => leads(room) === pid || an.owner === pid; // who turns, adds and deletes pages: the host, and whoever opened the board
function anPagesOut(room, an, r, turned) { // the list of pages (and who is where) to everybody; an older page is given the new page's ink as if the board had been cleared and drawn again
  const info = anInfo(an); broadcast(room, r ? { ...info, r } : info); if (!turned) return; const g = anCur(an);
  const old = [{ type: 'an', a: 'cl', from: an.owner, s: an.s, all: 1 }, ...anChunks(an, g.strokes.values(), g), ...anObjChunks(an, [...g.objs.values(), ...anOldNote(an)], g)];
  for (const [id, p] of room.peers) if (!(p.v >= PG_V) && !p.gone) { for (const m of old) send(p.ws, m); void id; }
}
function cleanBg(v) { // what a background says about itself -> { h, n, w, ht, m } or null
  if (!isObj(v) || typeof v.h !== 'string' || !/^[0-9a-f]{64}$/.test(v.h) || !Number.isInteger(v.n) || v.n < 64 || v.n > AN_BG_MAX || !['image/jpeg', 'image/png', 'image/webp'].includes(v.m)) return null;
  if (![v.w, v.ht].every((x) => Number.isInteger(x) && x >= 16 && x <= IMG_SIDE_MAX) || v.w * v.ht > IMG_PIXELS_MAX || v.w / v.ht > 4 || v.ht / v.w > 3.4) return null;
  return { h: v.h, n: v.n, w: v.w, ht: v.ht, m: v.m };
}
function anPageOp(room, an, pid, m) { // 'pt' turn, 'pa' add, 'pd' delete, 'pu' take the deletion back
  if (an.kind !== 'board' || !anLead(room, an, pid)) return; const me = room.peers.get(pid), r = typeof m.r === 'string' && /^[a-z0-9]{1,16}$/.test(m.r) ? m.r : '';
  const no = (why) => send(me?.ws, { ...anInfo(an), fix: 1, ...(r ? { r, no: why } : {}) }); // "that did not happen": the list as it is
  if (!take(me, 'anpg', 40, 8000)) return no('busy');
  if (m.a === 'pt') { const g = anGet(an, m.id); if (!g) return no('gone'); if (g.id === an.cur) return; an.cur = g.id; return anPagesOut(room, an, r, true); }
  if (m.a === 'pa') {
    const bg = m.bg === undefined || m.bg === null ? null : cleanBg(m.bg); if (m.bg && !bg) return no('bad'); const c = anCur(an);
    if (bg) { let sum = bg.n; for (const g of an.pages) sum += g.bg?.n || 0; if (sum > AN_BG_ROOM) return no('size'); }
    if (bg && m.fill === true && !c.bg && !c.strokes.size && !c.objs.size) { c.bg = bg; c.sn = false; return anPagesOut(room, an, r, true); } // an empty page takes the picture itself (nobody has seen it yet, whoever has seen the empty page)
    if (an.pages.length >= AN_PAGES) return no('full'); const at = an.pages.findIndex((g) => g.id === m.at), g = anPage(++an.pq); g.bg = bg; an.pages.splice(at < 0 ? an.pages.length : at + 1, 0, g);
    if (m.go !== false) an.cur = g.id; return anPagesOut(room, an, r, m.go !== false);
  }
  if (m.a === 'pd') {
    const i = an.pages.findIndex((g) => g.id === m.id); if (i < 0 || an.pages.length < 2) return no('gone'); const [g] = an.pages.splice(i, 1), turned = an.cur === g.id;
    if (turned) an.cur = an.pages[Math.min(i, an.pages.length - 1)].id; const u = { g, i, at: Date.now() }; an.undels = [...an.undels, u].slice(-8); setTimeout(() => { an.undels = an.undels.filter((x) => x !== u); }, AN_UNDO_MS + 500).unref?.(); return anPagesOut(room, an, r, turned); // (each deleted page has a notice of its own with "Вернуть")
  }
  if (m.a === 'pu') { const u = m.id === undefined ? an.undels.at(-1) : an.undels.find((x) => x.g.id === m.id); if (!u || Date.now() - u.at > AN_UNDO_MS) return no('late'); if (an.pages.length >= AN_PAGES) return no('full'); an.undels = an.undels.filter((x) => x !== u); an.pages.splice(Math.min(u.i, an.pages.length), 0, u.g); an.cur = u.g.id; anPagesOut(room, an, r, false);
    for (const x of [...anChunks(an, u.g.strokes.values(), u.g), ...anObjChunks(an, u.g.objs.values(), u.g)]) for (const [, p] of room.peers) if (p.v >= PG_V && !p.gone) send(p.ws, x); anPagesOut(room, an, '', true); }
}
// "Продолжить на телефоне": the pages a teacher has prepared alone exist in one browser only, the one the call has just left. That page stays on the line for a while (room.src, asked as '~') and answers questions about pictures, nothing else.
const SRC_MS = 10 * 60000;
function srcEnd(room, w = room?.src) { if (!w) return; if (room?.src === w) room.src = room.srcFor = null; w.srcOf = null; try { w.close(4004, 'moved'); } catch {} }
function pgRelay(room, me, pid, ws, m) { // the way round when two pages cannot connect directly: one asks for pieces of a background (rq), the other answers (rc) or has none (rn). Only what a page of the open notebook is made of, nothing is kept
  if (!room) return; const x = m.x, left = me && m.to === '~'; if (left && isObj(x)) { if (x.t === 'ok') { if (pid === room.srcFor) srcEnd(room); return; } if (!room.src) { if (x.t === 'rq' && typeof x.h === 'string') send(ws, { type: 'pg', from: '~', x: { t: 'rn', h: x.h.slice(0, 64) } }); return; } if (x.t !== 'rq') return; } // (ok: the device the call went to has every picture now)
  const t = left ? { ws: room.src, v: PG_V } : room.peers.get(String(m.to || '')), an = room.an; if (!isObj(x) || !t || t === me || t.gone || !(t.v >= PG_V) || an?.kind !== 'board' || !an.pages.some((g) => g.bg?.h === x.h)) return; let o = null;
  if (x.t === 'rq' && Number.isInteger(x.i) && x.i >= 0 && x.i < 200 && Number.isInteger(x.c) && x.c >= 1 && x.c <= 8) o = { t: 'rq', h: x.h, i: x.i, c: x.c };
  else if (x.t === 'rn') o = { t: 'rn', h: x.h };
  else if (x.t === 'rc' && Number.isInteger(x.i) && x.i >= 0 && x.i < 200 && typeof x.d === 'string' && x.d.length <= 24000 && /^[A-Za-z0-9+/]+={0,2}$/.test(x.d)) { if (!take(ws, 'pgb', 40, 1600) || !take(room, 'pgb', 80, 2000) || t.ws?.bufferedAmount > 1.5e6) return; o = { t: 'rc', h: x.h, i: x.i, d: x.d }; } // ~450 KB/s per sender, ~700 KB/s per room; what is dropped is asked for again
  if (o) send(t.ws, { type: 'pg', from: pid, x: o });
}
// The words of a lesson: room.words = { list: [{ id, w: word, t: translation }], q: last id, g: a round of cards for everybody { q, m: 'c' choose | 'f' turn over, done: Set(peer) } or null }. In memory with the room, never logged; only the host adds,
// changes and removes words and starts a round. The list belongs to the ROOM (it outlives a change from a board to a share); a round belongs to the open share or board. The server learns THAT somebody has finished, never how well.
const WD_MAX = 200, WD_W = 120, WD_T = 160, WD_BATCH = 40;
const clockNo = () => Math.floor(Date.now() / 100) % 900000000 + 1; // (where the numbers of the words and of the rounds begin: above those of a room that was lost in a restart or stood empty, which the open pages still hold)
const wdClean = (v, max) => [...cleanLine(String(v ?? '').replace(/[\ue000\ue001]/g, '').replace(/\u200d/g, '\ue000').replace(/\u200c/g, '\ue001')).replace(/\ue000/g, '\u200d').replace(/\ue001/g, '\u200c')].slice(0, max).join('').trim(), wdKey = (w, t) => (w + '\n' + t).toLowerCase().replace(/[\u200c\u200d]/g, ''), wdKinds = (l) => new Set(l.map((o) => o.t.toLowerCase())).size, // (the joiners stay: a family of emoji is one picture. wdKinds: how many different translations there are to choose from)
  wdOut = (o) => [o.id, o.w, o.t];
const wdDone = (room, ws) => { const g = room.words?.g; if (g) send(ws, { type: 'an', a: 'wc', s: room.an.s, q: g.q, d: [...g.done] }); }; // (ids of who has finished: for the host only)
function wdSend(room, ws, pid, snap) { // the whole list for one page: a late joiner, a reconnect, a lesson that starts again. (snap with an empty list tells the host's page that a restarted server has lost it, also when a lesson starts again)
  const W = room.words, g = W?.g; if (!room.an) return; if (room.wdOld && leads(room) === pid) { room.wdOld = false; snap = true; send(ws, { type: 'an', a: 'wx', s: room.an.s, all: 1 }); } if (!snap && !W?.list.length) { if (leads(room) !== pid || !room.peers.get(pid)?.px) return; snap = true; } /* (a page from before the last big release would send its whole list in one piece, which is refused, and lose it) */
  send(ws, { type: 'an', a: 'wl', s: room.an.s, l: (W?.list || []).map(wdOut), ...(snap ? { snap: 1 } : {}), ...(g ? { g: { q: g.q, m: g.m, ...(g.done.has(pid) ? { f: 1 } : {}) } } : {}) }); if (g && room.host === pid) wdDone(room, ws);
}
function wdOp(room, an, pid, m, mod) { // 'wa' add (a batch), 'we' change one, 'wx' remove one or all, 'wg' start / end a round, 'wf' "I have finished"
  const me = room.peers.get(pid), W = room.words, r = typeof m.r === 'string' && /^[a-z0-9]{1,16}$/.test(m.r) ? m.r : '', all = (o) => broadcast(room, { type: 'an', s: an.s, ...o, ...(r ? { r } : {}) }), no = (why) => send(me?.ws, { type: 'an', a: 'wr', s: an.s, no: why, ...(r ? { r } : {}) });
  if (!me) return;
  if (m.a === 'wf') { const g = W?.g; if (!g || mod || m.q !== g.q || !take(me, 'anwf', 6, 10000)) return; if (g.done.size < 200) g.done.add(pid); for (const [id, p] of room.peers) if (anIsMod(room, an, id)) wdDone(room, p.ws); return; }
  if (!mod) return; if (!take(me, 'anwd', 30, 10000)) return no('busy');
  if (m.a === 'wa') {
    if (!Array.isArray(m.l) || !m.l.length || m.l.length > WD_BATCH) return no('bad'); const w0 = (room.words ||= { list: [], q: clockNo(), g: null }), have = new Set(w0.list.map((o) => wdKey(o.w, o.t))), add = [], seen = guestsOf(room).length ? 0 : w0.sq ?? w0.kept ?? 0; let full = false, dup = 0;
    for (const x of m.l) { if (!Array.isArray(x)) continue; const w = wdClean(x[0], WD_W), t = wdClean(x[1], WD_T); if (!w || !t) continue; if (have.has(wdKey(w, t))) { const i = w0.list.findIndex((o) => o.id <= seen && wdKey(o.w, o.t) === wdKey(w, t)); if (i < 0) { dup++; continue; } broadcast(room, { type: 'an', s: an.s, a: 'wx', id: w0.list.splice(i, 1)[0].id }); } /* (a word of the lesson before, given again while nobody is here: it is meant for the next pupil. Without r: only the words that are added answer what was sent) */ if (w0.list.length >= WD_MAX) { full = true; break; } const o = { id: ++w0.q, w, t }; have.add(wdKey(w, t)); w0.list.push(o); add.push(o); }
    if (add.length) { all({ a: 'wa', l: add.map(wdOut) }); seenBy(room); } if (full) no('full'); else if (!add.length) no(dup ? 'dup' : 'bad'); return;
  }
  if (!W) return m.a === 'wg' ? undefined : no('gone');
  if (m.a === 'we') { const o = W.list.find((x) => x.id === m.id), w = wdClean(m.w, WD_W), t = wdClean(m.t, WD_T); if (!o) return no('gone'); if (!w || !t) return no('bad'); if (W.list.some((x) => x !== o && wdKey(x.w, x.t) === wdKey(w, t))) return no('dup'); o.w = w; o.t = t; return all({ a: 'we', l: [wdOut(o)] }); }
  if (m.a === 'wx') { if (m.all === true) { W.list = []; W.g = null; return all({ a: 'wx', all: 1 }); } const i = W.list.findIndex((x) => x.id === m.id); if (i < 0) return no('gone'); const [o] = W.list.splice(i, 1); return all({ a: 'wx', id: o.id }); }
  if (m.a === 'wg') { if (m.m === 0) { if (!W.g) return; W.g = null; return all({ a: 'wg', q: 0 }); } if ((m.m !== 'c' && m.m !== 'f') || !W.list.length || m.m === 'c' && wdKinds(W.list) < 2) return no('few'); W.g = { q: (room.wq = (room.wq || clockNo()) + 1), m: m.m, done: new Set() }; ANSTAT.rounds = (ANSTAT.rounds || 0) + 1; return all({ a: 'wg', q: W.g.q, m: m.m }); }
}
const AN_OBJ_COLOR = /^#[0-9a-f]{6}$/;
function anCleanText(v) { // what a text may hold: printable characters, line breaks, at most 200 characters and 8 lines (the invisible direction marks that can disguise a line are dropped)
  let s = String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffc]/g, ''); // (the joiners U+200C and U+200D stay: an emoji of several signs, Persian and Hindi words are made with them)
  s = [...s].slice(0, AN_TEXT_MAX).join(''); s = s.split('\n').slice(0, AN_TEXT_LINES).join('\n'); return s.replace(/\s+$/, '');
}
function anObj(room, an, g, pid, m, mod, can, id) { // a text or a sticker: create it, or change it (move, resize, turn, recolour, new words): the whole object each time, so a lost message never leaves it half
  if (!id) return; const peer = room.peers.get(pid); if (!peer) return; const who = mod && typeof m.who === 'string' && m.who && m.who !== pid ? m.who.slice(0, 40) : pid, k = who + ':' + id, old = g.objs.get(k);
  const rejO = () => { ANSTAT.objRejected++; const q = m.q ? { q: m.q, no: 1 } : {}; send(peer.ws, old ? { type: 'an', a: 'ob', s: an.s, ...anObjOut(old), ...pgOf(an, g), by: pid, ...q } : { type: 'an', a: 'orej', s: an.s, id, ...pgOf(an, g), ...q }); }; // (a refused CHANGE puts the page back to what everybody has; only something new disappears)
  if (!can) { const L = an.late; if (m.k !== 't' || who !== pid || !L || Date.now() - L.at > AN_LATE_MS || L.used.has(pid)) return rejO(); L.used.add(pid); } // (the pupil's answer was still in the hand when the teacher switched drawing off: it is not lost)
  if (!take(peer, 'anob', 120, 3000)) { ANSTAT.objLimited++; if (m.q) { an.aq.set(pid, m.q - 1); anDrop(room, pid, m); } return; } // 120 at once, 40 a second: a drag is ~15 a second
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, kind = m.k === 't' || m.k === 's' ? m.k : '';
  if (!kind || (old && old.k !== kind) || !int(m.x, 0, AN_MAXC) || !int(m.y, 0, AN_MAXC) || !int(m.w, 40, AN_MAXC) || !int(m.r, 0, 359) || typeof m.c !== 'string' || !AN_OBJ_COLOR.test(m.c)) return rejO();
  const o = { from: who, id, k: kind, x: m.x, y: m.y, w: m.w, r: m.r, c: m.c, mt: Date.now() };
  if (kind === 't') { const text = anCleanText(m.t); if (!text.trim() || !int(m.fs, 40, 2000)) return rejO(); o.t = text; o.fs = m.fs; }
  else { if (typeof m.st !== 'string' || m.st.length !== 1 || !'sck'.includes(m.st)) return rejO(); o.st = m.st; }
  if (!old && who !== pid) return; // (its author has taken it away while the moderator was changing it)
  if (!old && m.q && m.n !== 1 && Date.now() - (an.gone.get(k) || 0) < AN_LATE_MS) return rejO(); // somebody else deleted it while it was still being moved: this message was on its way (a new one, or one that is brought back on purpose, says so: n)
  if (!old && anFull(room, an, pid, 0, 0, 1)) return rejO();
  if (!old) { // nothing old is thrown away for a new one: it is refused, and its author is told why. The leader keeps a reserve on every page
    const L = anLim(an), lead = anLead(room, an, pid); let own = 0; for (const x of g.objs.values()) if (x.from === who) own++;
    if (own >= (lead ? L.lead : L.o) || g.objs.size >= L.objs - (lead ? 0 : 20)) { if (take(peer, 'anof', 1, 4000)) send(peer.ws, { type: 'an', a: 'warn', s: an.s, k: 'objs' }); return rejO(); }
    ANSTAT.objects++; if (kind === 't') ANSTAT.texts++; else ANSTAT.stickers++;
  } else ANSTAT.objEdits++;
  o.by = pid; o.mx = old ? (old.by !== pid ? o.mt : old.mx || 0) : an.mxs?.get(k) || 0; g.objs.set(k, o); anCast(room, an, g, { type: 'an', a: 'ob', ...anObjOut(o), ...(who !== pid ? { by: pid } : {}) }, pid);
  if (m.q && o.mt - o.mx < 20000) send(peer.ws, { type: 'an', a: 'ob', s: an.s, ...anObjOut(o), ...pgOf(an, g), by: pid, q: m.q }); // two people change the same thing in the same moment: whoever was last is told too, or their page would stay with what it heard from the other one
}
const anKeys = (list) => { const by = new Map(); for (const x of list) { let l = by.get(x.from); if (!l) by.set(x.from, (l = [x.from])); l.push(x.id); } return [...by.values()]; }; // [[whose, id, id, …], …]
function anGone(an, list, by) { const now = Date.now(); for (const o of list) if (o.from !== by) an.gone.set(o.from + ':' + o.id, now); for (const [k, at] of an.gone) { if (an.gone.size <= 300 && now - at < AN_LATE_MS) break; an.gone.delete(k); } }
function anUndoKeep(an, u) { // what a clear took away, to be given back once ('rs')
  const pts = (x) => x.pages.reduce((a, e) => a + e.st.reduce((b, st) => b + st.p.length / 2, 0), 0); an.undos.push(u); let sum = 0; for (const x of an.undos) sum += x.n ??= pts(x);
  const max = anAll() > AN_ALL_PTS ? AN_UNDO_PTS / 10 : AN_UNDO_PTS; while (an.undos.length > AN_UNDOS || (sum > max && an.undos.length > 1)) sum -= an.undos.shift().n;
  setTimeout(() => { an.undos = an.undos.filter((x) => x !== u); }, AN_RS_MS + 1000).unref?.();
}
function anDrop(room, pid, m) { // too much at once: this one is not taken, nor is anything after it (their order matters), and the page is told. It asks for the picture ('sync') and sends again whatever has a number above the last one that was taken
  const an = room?.an, me = room?.peers.get(pid); if (!m.q || !an || !me || m.s !== an.s || an.gap.has(pid)) return; an.gap.add(pid); send(me.ws, { type: 'an', a: 'slow', s: an.s });
}
function anKeep(an, g, it, obj) { // see AN_BIN: the oldest go first
  const b = (an.bin ||= []); b.push({ k: it.from + ':' + it.id, obj, pg: g.id, it }); let n = 0; for (const e of b) n += e.obj ? 1 : e.it.p.length / 2; while (b.length > AN_BIN || (n > AN_BIN_PTS && b.length > 1)) { const e = b.shift(); n -= e.obj ? 1 : e.it.p.length / 2; }
}
function anOp(room, pid, m) {
  const an = room.an; if (!ANNOT_ON || !an || m.s !== an.s) return; if (Number.isSafeInteger(m.q) && m.a !== 'wf') { if (an.gap.has(pid)) return; an.aq.set(pid, m.q); } // ('wf': its number is that of the round of cards, not that of a drawing message)
  const a = m.a, mod = anIsMod(room, an, pid), can = mod || (an.allow && (pid === an.owner || !an.mu.has(pid))), id = typeof m.id === 'string' && /^[a-z0-9]{1,12}$/.test(m.id) ? m.id : '', key = pid + ':' + id;
  const pt = (v) => Number.isInteger(v) && v >= 0 && v <= AN_MAXC;
  if (a === 'wa' || a === 'we' || a === 'wx' || a === 'wg' || a === 'wf') return wdOp(room, an, pid, m, mod);
  if (a === 'pt' || a === 'pa' || a === 'pd' || a === 'pu') return anPageOp(room, an, pid, m);
  if (a === 'sync') { const me = room.peers.get(pid); if (me && take(me, 'ansync', 4, 20000)) anSend(me.ws, room); return; }
  let g = an.kind === 'board' && Number.isInteger(m.pg) ? anGet(an, m.pg) : anCur(an); // the page this belongs to; a message without one (a share, an older page) means the page everybody is on
  if (id && 'pgeuw'.includes(a) || a === 'od' || a === 'ob') { const w = mod && typeof m.who === 'string' && m.who ? m.who.slice(0, 40) + ':' + id : key, f = a === 'od' || a === 'ob' ? 'objs' : 'strokes'; if (!g?.[f].has(w)) g = an.pages.find((x) => x[f].has(w)) || g; } // (a stroke that was begun before the page was turned goes on where it was begun)
  const out = (o) => anCast(room, an, g, { type: 'an', from: pid, ...o }, pid);
  const rej = () => { ANSTAT.rejected++; if (id) send(room.peers.get(pid)?.ws, { type: 'an', a: 'rej', s: an.s, id, ...(g ? pgOf(an, g) : {}) }); }; // "that was not taken": the author drops it too instead of seeing what nobody else sees
  if (!g) return a === 'b' || a === 'w' ? rej() : a === 'ob' && id ? send(room.peers.get(pid)?.ws, { type: 'an', a: 'orej', s: an.s, id }) : undefined; // the page is gone
  if (a === 'b') {
    if (!id || g.strokes.has(key) || !Array.isArray(m.p) || m.p.length !== 2 || !m.p.every(pt)) return; if (!can) return rej();
    const t = String(m.t || ''), c = typeof m.c === 'string' && /^#[0-9a-f]{6}$/.test(m.c) ? m.c : null, w = Number.isInteger(m.w) ? Math.max(1, Math.min(600, m.w)) : 0; if (t.length !== 1 || !AN_TOOLS.includes(t) || !c || !w) return;
    if (anFull(room, an, pid, 1, 1) || !anMakeRoom(room, an, g, pid, 1, 1)) return rej();
    g.strokes.set(key, { from: pid, id, t, c, w, p: [m.p[0], m.p[1]], done: false }); ANSTAT.strokes++; anAdd(g, pid, 1, 1); out({ a: 'b', id, t, c, w, p: m.p }); anWarn(room, an, g, pid);
  } else if (a === 'w') { // a whole line in one message (after a gap, an undo, a line that outlived a clear): it takes the place of whatever is here of it. The first point, then the steps from point to point
    const t = String(m.t || ''), shape = !'ph'.includes(t), c = typeof m.c === 'string' && /^#[0-9a-f]{6}$/.test(m.c) ? m.c : null, w = Number.isInteger(m.w) ? Math.max(1, Math.min(600, m.w)) : 0, d = m.p;
    if (!id || t.length !== 1 || !AN_TOOLS.includes(t) || !c || !w || !Array.isArray(d) || d.length < 2 || d.length % 2 || d.length > (shape ? 4 : 2 * AN_STROKE_PTS)) return; if (!can) return rej();
    const p = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { if (!Number.isInteger(d[i]) || !Number.isInteger(d[i + 1])) return; x += d[i]; y += d[i + 1]; if (!pt(x) || !pt(y)) return; p.push(x, y); }
    const had = anDel(g, key); if (anFull(room, an, pid, 1, p.length / 2) || !anMakeRoom(room, an, g, pid, 1, p.length / 2)) { if (had) out({ a: 'u', id }); return rej(); }
    const st = { from: pid, id, t, c, w, p, done: m.d === 1 }; g.strokes.set(key, st); if (!had) ANSTAT.strokes++; anAdd(g, pid, 1, p.length / 2); out({ a: 'bulk', s: an.s, nw: 1, strokes: [{ from: pid, id, t, c, w, p, ...(st.done ? { d: 1 } : {}) }] }); anWarn(room, an, g, pid);
  } else if (a === 'p') {
    const st = g.strokes.get(key); if (!st || st.done || !Array.isArray(m.p) || m.p.length < 2 || m.p.length > 160 || m.p.length % 2) return; if (!can) return rej();
    if (st.t !== 'p' && st.t !== 'h') return;
    if (st.p.length / 2 + m.p.length / 2 > AN_STROKE_PTS) return; if (anFull(room, an, pid, 0, m.p.length / 2)) return rej(); if (!anMakeRoom(room, an, g, pid, 0, m.p.length / 2, key)) return;
    let x = st.p[st.p.length - 2], y = st.p[st.p.length - 1]; const add = [];
    for (let i = 0; i < m.p.length; i += 2) { const dx = m.p[i], dy = m.p[i + 1]; if (!Number.isInteger(dx) || !Number.isInteger(dy)) return; x += dx; y += dy; if (!pt(x) || !pt(y)) return; add.push(x, y); }
    st.p.push(...add); anAdd(g, pid, 0, add.length / 2); out({ a: 'p', id, p: m.p }); anWarn(room, an, g, pid);
  } else if (a === 'g') { // a shape: where its far corner is now
    const st = g.strokes.get(key); if (!st || st.done || st.t === 'p' || st.t === 'h' || !Array.isArray(m.p) || m.p.length !== 2 || !m.p.every(pt)) return; if (!can) return rej();
    if (st.p.length === 2) anAdd(g, pid, 0, 1); st.p[2] = m.p[0]; st.p[3] = m.p[1]; out({ a: 'g', id, p: m.p });
  } else if (a === 'e') {
    const st = g.strokes.get(key); if (!st || st.done) return; if ((st.t !== 'p' && st.t !== 'h') && Array.isArray(m.p) && m.p.length === 2 && m.p.every(pt)) { if (st.p.length === 2) anAdd(g, pid, 0, 1); st.p[2] = m.p[0]; st.p[3] = m.p[1]; }
    st.done = true; out({ a: 'e', id, ...((st.t !== 'p' && st.t !== 'h') ? { p: st.p.slice(2, 4) } : {}) });
  } else if (a === 'u') {
    const who = typeof m.who === 'string' && m.who && m.who !== pid ? m.who.slice(0, 40) : null;
    if (!who) { if (id && anDel(g, key)) out({ a: 'u', id }); if (id && m.q) send(room.peers.get(pid)?.ws, { type: 'an', a: 'u', s: an.s, from: pid, id, q: m.q, ...pgOf(an, g) }); } // your own (the key is built from the sender's seat); told back for the same reason as 'od' below
    else if (mod && id) { const st = g.strokes.get(who + ':' + id); if (!anDel(g, who + ':' + id)) return; anKeep(an, g, st, false); anCast(room, an, g, { type: 'an', a: 'u', from: who, id, by: pid, ev: 1 }, m.q ? undefined : pid); } // a moderator erases anybody's stroke; the author is told too
  }
  else if (a === 'cl' || a === 'rm') { // a clear: everybody's marks (a moderator) or one's own on this page; or ('rm', a moderator) every mark of one person on all the pages. Everybody hears WHICH marks went (k lines, o texts and stickers), the sender too:
    // a line that was on its way in the same moment would otherwise stay on one page and be missing on another
    const who = a === 'rm' ? (typeof m.who === 'string' ? m.who.slice(0, 40) : '') : m.all === true && mod ? null : pid; if (a === 'rm' && (!mod || !who || who === pid)) return; if (a === 'rm') ANSTAT.removes++;
    const u = { u: typeof m.u === 'string' ? m.u.slice(0, 12) : '', by: pid, at: Date.now(), pages: [] };
    for (const q of a === 'rm' ? an.pages : [g]) {
      const st = [], ob = []; for (const [k, x] of [...q.strokes]) if (who === null || x.from === who) { st.push(x); anDel(q, k); } for (const [k, x] of [...q.objs]) if (who === null || x.from === who) { ob.push(x); q.objs.delete(k); }
      if (who === null) q.warned.clear(); else q.warned.delete(who); if (st.length || ob.length) u.pages.push({ pg: q.id, st, ob }); else if (a === 'rm' && q !== g) continue; anGone(an, ob, pid);
      anCast(room, an, q, { type: 'an', a, from: pid, ...(a === 'rm' ? { who } : who === null ? { all: 1 } : {}), k: anKeys(st), o: anKeys(ob) }, m.q ? undefined : pid);
    }
    if (u.pages.length) anUndoKeep(an, u);
  } else if (a === 'rs') { // take a clear back (only who made it, within AN_RS_MS): the marks come again, with their own authors, to everybody
    const now = Date.now(); an.undos = an.undos.filter((x) => now - x.at <= AN_RS_MS); let i = an.undos.length - 1; while (i >= 0 && !(an.undos[i].by === pid && (!m.u || an.undos[i].u === m.u))) i--;
    const u = i >= 0 ? an.undos.splice(i, 1)[0] : null, L = anLim(an); let any = false;
    for (const e of u?.pages || []) {
      const q = anGet(an, e.pg); if (!q) continue; any = true; const back = [], bo = [];
      for (const st of e.st) { const k = st.from + ':' + st.id; if (q.strokes.has(k) || q.strokes.size >= L.strokes || q.pts + st.p.length / 2 > L.pts) continue; st.done = true; q.strokes.set(k, st); anAdd(q, st.from, 1, st.p.length / 2); back.push(st); }
      for (const o of e.ob) { const k = o.from + ':' + o.id; if (q.objs.has(k) || q.objs.size >= L.objs) continue; an.gone.delete(k); q.objs.set(k, o); bo.push(o); }
      for (const msg of [...anChunks(an, back, q), ...anObjChunks(an, bo, q)]) anCast(room, an, q, msg);
    }
    if (any && u.u) { an.given.add(u.u); if (an.given.size > 30) an.given.delete(an.given.values().next().value); }
    if (!any && !an.given.has(m.u)) send(room.peers.get(pid)?.ws, { type: 'an', a: 'warn', s: an.s, k: 'late' }); // (asked twice: it is back already)
  } else if (a === 'rv') { // a moderator takes back what their eraser (or the bin) took from others: under its author's name, to everybody
    if (!mod || !Array.isArray(m.l) || !an.bin) return; const back = [], bo = []; let lost = 0;
    for (const x of m.l.slice(0, 200)) {
      if (!Array.isArray(x)) continue; const k = x[0] + ':' + x[1], obj = x[2] === 1, i = an.bin.findIndex((e) => e.k === k && e.obj === obj && e.pg === g.id); if (i < 0) { if (!(obj ? g.objs : g.strokes).has(k)) lost++; continue; } const [{ it }] = an.bin.splice(i, 1);
      if (obj) { if (g.objs.has(k) || g.objs.size >= anLim(an).objs) continue; an.gone.delete(k); g.objs.set(k, it); bo.push(it); } else { if (g.strokes.has(k) || g.strokes.size >= anLim(an).strokes || g.pts + it.p.length / 2 > anLim(an).pts) continue; it.done = true; g.strokes.set(k, it); anAdd(g, it.from, 1, it.p.length / 2); back.push(it); }
    }
    for (const msg of anChunks(an, back, g)) anCast(room, an, g, msg); for (const msg of anObjChunks(an, bo, g)) anCast(room, an, g, msg);
    if (lost && take(room.peers.get(pid), 'anlost', 1, 3000)) send(room.peers.get(pid).ws, { type: 'an', a: 'warn', s: an.s, k: 'late' }); // (a part of it was too much to keep: said)
  } else if (a === 'see') { // "Показать всем это место": the leader's part of the page, once; each page goes there by itself and is free to leave
    if (!anLead(room, an, pid) || !Array.isArray(m.p) || m.p.length !== 4 || !m.p.every(pt) || m.p[2] - m.p[0] < 50 || m.p[3] - m.p[1] < 50 || !take(room.peers.get(pid), 'ansee', 6, 10000)) return; out({ a: 'see', s: an.s, p: m.p });
  } else if (a === 'l') { if (!can) return; if (m.p === null) return out({ a: 'l', p: null }); if (Array.isArray(m.p) && m.p.length === 2 && m.p.every(pt)) out({ a: 'l', p: m.p, ...(typeof m.c === 'string' && /^#[0-9a-f]{6}$/.test(m.c) ? { c: m.c } : {}) }); }
  else if (a === 'ob') anObj(room, an, g, pid, m, mod, can, id);
  else if (a === 'od') {
    const who = mod && typeof m.who === 'string' && m.who && m.who !== pid ? m.who.slice(0, 40) : pid, k = who + ':' + id;
    const o = g.objs.get(k); if (id && g.objs.delete(k)) { ANSTAT.objDeleted++; if (who !== pid) { anKeep(an, g, o, true); anGone(an, [o], pid); } anCast(room, an, g, { type: 'an', a: 'od', from: who, id, ...(who !== pid ? { by: pid } : {}) }, pid);
      const mx = o.by !== pid ? o.mt : o.mx; if (mx) { (an.mxs ||= new Map()).set(k, mx); if (an.mxs.size > 200) an.mxs.delete(an.mxs.keys().next().value); } // (when somebody else changed it last: it may be brought back in the next moment)
    }
    if (id && m.q) send(room.peers.get(pid)?.ws, { type: 'an', a: 'od', s: an.s, from: who, id, q: m.q, ...pgOf(an, g) }); // told back to the one who takes it away as well: somebody else's change, or their "Вернуть", may be on its way to this page in the same moment and would bring it back there, and only there
  }
  else if (a === 'mu') { // a moderator switches drawing off (or on) for ONE person; the owner and the host are never muted
    if (!mod) return; const who = typeof m.who === 'string' ? m.who.slice(0, 40) : ''; if (!who || !room.peers.has(who) || who === an.owner || who === room.host || who === pid) return;
    const on = m.on !== false && !!m.on; if (on === an.mu.has(who)) return; if (on) { if (an.mu.size >= 40) return; an.mu.add(who); ANSTAT.mutes++; an.late = { at: Date.now(), used: new Set() }; } else an.mu.delete(who); broadcast(room, anInfo(an));
  }
  else if (a === 'tm') { // the exercise timer: only a moderator; every page counts down by itself from the seconds left
    if (!mod) return; const d = Number.isInteger(m.d) ? m.d : 0, on = d >= 5 && d <= AN_TIMER_MAX; if (on) ANSTAT.timers++;
    an.timer = room.ls.timer = on ? { d, end: Date.now() + d * 1000 } : null; broadcast(room, { type: 'an', a: 'tm', s: an.s, d: on ? d : 0, rem: on ? d : 0 });
  }
  else if (a === 'pl') { // a quick poll: 2..4 answers (А Б В Г, or A B C D when the leader's page is in English: l); only a moderator starts or ends it
    if (!mod) return; const o = Number.isInteger(m.o) ? m.o : 0;
    if (o >= 2 && o <= AN_POLL_MAX) { an.poll = { o, q: (room.plq = (room.plq || 0) + 1), l: m.l === 'en' ? 'en' : undefined, votes: new Map() }; ANSTAT.polls++; broadcast(room, { type: 'an', a: 'pl', s: an.s, o, q: an.poll.q, l: an.poll.l }); pollOut(room, an, true); }
    else if (an.poll) { const { c, n } = anCounts(room, an); an.poll = null; for (const [id2, p] of room.peers) send(p.ws, { type: 'an', a: 'pl', s: an.s, o: 0, ...(anIsMod(room, an, id2) ? { c, n } : {}) }); }
  }
  else if (a === 'pv') {
    const pl = an.poll; if (!pl || mod || !Number.isInteger(m.v) || m.v < 0 || m.v >= pl.o) return; const me = room.peers.get(pid), own = () => send(me?.ws, { type: 'an', a: 'pm', s: an.s, v: pl.votes.get(pid) ?? -1 });
    if (m.n !== undefined && m.n !== pl.q || !take(me || {}, 'anpv', 10, 10000)) return own(); // (an answer to the question before this one, or too many changes of mind: the page shows what is really counted)
    if (!pl.votes.has(pid)) ANSTAT.votes++; pl.votes.set(pid, m.v); own(); pollOut(room, an, true);
  }
  else if (a === 'perm') { if (!mod) return; const was = an.allow; an.allow = room.ls.allow = m.allow !== false && !!m.allow; if (was && !an.allow) an.late = { at: Date.now(), used: new Set() }; broadcast(room, anInfo(an)); }
  else if (a === 'close') { if ((mod || an.owner === pid) && an.kind === 'board') { if (mod) room.boardClosedAt = Date.now(); anEnd(room); anSync(room); } } // (somebody who was sharing under the board has the drawing now)
}

// The creator may have the room open twice (a second tab, to have a look): the page that came later leads. When that one is closed, the rights go back to the page that is still here.
function crBack(room, pid) {
  if (!room.creatorTok || [...room.peers.values()].some((o) => o.token === room.creatorTok)) return;
  const [id, p] = [...room.peers].find(([k, o]) => o.cr2 && (pid ? k === pid : !o.gone)) || []; if (!p) return;
  p.cr2 = false; room.creatorTok = p.token; tombDirty = true; if (pid) return; // (it is just coming back: the answer to its join says it)
  room.host = id; broadcast(room, hostMsg(room)); send(p.ws, { type: 'cr', on: true, tab: 1 }); knocks(room, p.ws); // (said also when this page is the host already: until now it only stood in for the other one)
}
// Whoever waits at the door while the creator's page is loaded again (she may be alone in the room) keeps waiting: the queue is kept for a moment and she finds it when she is back.
// So does somebody who comes before her: their page says that the host is not here yet. After KNOCK_WAIT_MS they are told that the room is closed.
const held = new Map(), KNOCK_HOLD_MS = Number(process.env.KNOCK_HOLD_MS) || 30000, KNOCK_WAIT_MS = Number(process.env.KNOCK_WAIT_MS) || 45 * 60e3;
function holdKnocks(rid, pending) {
  const h = { pending: new Map(pending) }, end = () => { held.delete(rid); for (const [kid, k] of h.pending) { k.ws.pend?.delete(kid); send(k.ws, { type: 'denied', reason: 'locked' }); } };
  const say = () => { for (const k of h.pending.values()) if (!k.early) { k.early = true; send(k.ws, { type: 'waiting', early: 1 }); } h.t = setTimeout(end, KNOCK_WAIT_MS); h.t.unref?.(); };
  held.set(rid, h); h.t = setTimeout(say, KNOCK_HOLD_MS); h.t.unref?.(); return h;
}
function takeKnocks(rid, room) { const h = held.get(rid); if (!h) return; clearTimeout(h.t); held.delete(rid); for (const [kid, k] of h.pending) if (k.ws.readyState === 1 && !room.peers.has(kid)) room.pending.set(kid, k); }
// The notebook, the words and the chat outlive the moment when nobody is in the room (a teacher who prepares the board alone loads the page again or shuts the lid; both press "refresh"): the work waits for ten minutes, the chat for one.
// In memory only, and only for somebody who was in that call (known by the token of their seat).
const left = new Map(), WORK_MS = Number(process.env.WORK_MS) || RECENT_MS, WORK_CHAT_MS = 60e3;
function workKeep(rid, room) {
  left.delete(rid); const words = room.words?.list.length ? { ...room.words, g: null, kept: room.words.q } : null, hist = room.hist?.length ? room.hist : null; if (!room.books?.length && !words && !hist) return;
  left.set(rid, { books: room.books?.map((b) => ({ ...b, kept: true })) || null, words, wq: room.wq, hist, cid: room.cid || 0, who: new Set(seatsOf(room).map(([h]) => h)), at: Date.now() }); if (left.size > 200) left.delete(left.keys().next().value);
}
function workTake(rid, room) {
  const w = left.get(rid); if (!w) return; left.delete(rid); const age = Date.now() - w.at; if (age > WORK_MS) return; if (!room.books?.length) room.books = w.books; if (!room.words?.list.length && w.words) { room.words = w.words; room.wq = w.wq; }
  if (w.hist && age < WORK_CHAT_MS) { room.hist = [...w.hist, ...(room.hist || [])].slice(-HIST_MAX); room.cid = Math.max(room.cid || 0, w.cid); }
}
function workFor(room) { // somebody has come in: are the words that waited here theirs?
  const W = room.words; if (W?.kept && guestsOf(room).length) { if (!known(room, W)) { W.list = W.list.filter((o) => o.id > Math.min(W.kept, W.sq ?? W.kept)); W.g = null; W.folk = null; room.wdOld = true; if (room.an) for (const [id, p] of room.peers) if (leads(room) === id) wdSend(room, p.ws, id, true); } W.kept = 0; }
  seenBy(room);
}
setInterval(() => { const now = Date.now(); for (const [k, w] of left) if (now - w.at > WORK_MS) left.delete(k); else if (now - w.at > WORK_CHAT_MS) w.hist = null; }, 15000).unref();
function removePeer(roomId, pid, keepRoom, back, end, bye) { // (back: the same page comes again at once, see 'join'; end: they pressed the red key or were removed, nobody waits for them; bye: their page said that it goes, it was closed or is loaded again) // final removal (explicit 'bye', a reload, or the grace period is over)
  const room = rooms.get(roomId); const p = room?.peers.get(pid); if (!room || !p) return; if (!keepRoom) moveDrop(roomId, pid, true);
  if (isGuest(room, p)) seenOut(room, p); clearTimeout(p.graceT); room.peers.delete(pid); peerIndex.delete(p.token); sfuBuckets.delete(p.token);
  // Whoever was in the call may come back for a while without being asked again (locked room, guest list, waiting room): a phone that slept longer than the grace period is not a stranger. Whoever went by themselves has a minute or two, for a wrong tap: the next lesson behind the same link is not theirs.
  if (end && p.token === room.creatorTok && ![...room.peers.values()].some((o) => o.cr2 && !o.gone)) room.recent.clear(); // (the one whose room it is has hung up, and not only in one of two tabs: the lesson is over, a phone that wakes up later knocks like anybody else)
  if (room.recent.size >= 64) room.recent.delete(room.recent.keys().next().value); room.recent.set(tokHash(p.token), { pid, until: Date.now() + (end ? END_MS : bye ? BYE_MS : RECENT_MS), end }); // (by the hash, as they are kept)
  for (const o of room.peers.values()) if (o.q) o.q = o.q.filter((e) => e.from !== pid); // signals of connections that no longer exist
  broadcast(room, end ? { type: 'peer-left', id: pid, end: 1 } : { type: 'peer-left', id: pid });
  if (room.peers.size && !back && p.token === room.creatorTok) crBack(room); if (p.token === room.creatorTok && room.peers.has(room.host)) broadcast(room, hostMsg(room)); // (now the one who stood in leads)
  if (room.peers.size) { anSync(room); sfuShrink(room); fixHost(room); watch.gone(room, pid); return play.gone(room, pid); }
  srcEnd(room); play.drop(room); watch.drop(room); clearTimeout(room.anT); anStash(room); room.an = null; rooms.delete(roomId); if (keepRoom) return; workKeep(roomId, room); for (const [h, e] of room.recent) if (e.end) room.recent.delete(h); /* (everybody is gone: the call is over for those who hung up) */ calls.left(roomId); tombSave(roomId, room);
  if (room.approve && room.pending.size) return void holdKnocks(roomId, room.pending);
  const guarded = room.approve || room.locked || room.hash || room.allowed; // a protected room never lets a waiting stranger in just because everyone stepped away
  for (const [kid, k] of [...room.pending]) { room.pending.delete(kid); k.ws.pend?.delete(kid); if (k.ws.readyState !== 1) continue; if (guarded) send(k.ws, { type: 'denied', reason: 'locked' }); else k.ws.joinNow(k.m); } // nobody is left to answer the knock
}
function grace(rid, pid, stage) { // see AWAY_MS / SOFT_MS / GRACE_MS
  const room = rooms.get(rid), p = room?.peers.get(pid); if (!p || !p.gone) return;
  if (stage === 0) { p.away = true; broadcast(room, { type: 'peer-away', id: pid }); p.graceT = setTimeout(grace, SOFT_MS - AWAY_MS, rid, pid, 1); }
  else if (stage === 1) { p.soft = true; fixHost(room); sfuShrink(room); play.soft(room, pid); watch.soft(room, pid); p.graceT = setTimeout(grace, GRACE_MS - SOFT_MS, rid, pid, 2); }
  else removePeer(rid, pid);
}

// "Продолжить на телефоне": a seat goes on from another device. A code is 128 random bits, works once, for a short while and for one seat; only the page that holds the seat can ask for one, and only its hash is kept here.
// It travels in the part of the link after '#', which a browser never sends to a server. The page that gives its seat up gets a code of the same kind to take it back.
const moves = new Map(), MOVE_MS = Number(process.env.MOVE_MS) || 120000, MOVE_BACK_MS = 30 * 60000;
function moveNew(rid, pid, ms, back) { moveDrop(rid, pid); const now = Date.now(); if (moves.size > 2000) for (const [k, e] of moves) if (e.until <= now || moves.size > 4000) moves.delete(k); const c = crypto.randomBytes(16).toString('base64url'); moves.set(tokHash(c), { rid, pid, until: now + ms, back }); return c; }
function moveDrop(rid, pid, not) { for (const [k, e] of moves) if (e.rid === rid && e.pid === pid && !(not && e.back)) moves.delete(k); } // (one living code per seat; the way back to the first device outlives a reload of the page on the second)
function moveSeat(c) { const e = typeof c === 'string' && /^[\w-]{22}$/.test(c) ? moves.get(tokHash(c)) : null; return e && e.until > Date.now() && rooms.get(e.rid)?.peers.has(e.pid) ? e : null; }

// Per-kind limits per socket: [burst, refill window in ms] (a token bucket: `burst` at once, `burst` per window afterwards). Honest use stays far below these.
// The connection log of a call (numbers, see logTick in app.js) goes into this server's own output, so that a bad call can be looked at afterwards without asking anybody for it. `call` is a random mark of this one call: both sides of it can be laid side by side, and the name of the room is told to nobody; a person is a number in the order of coming.
const logAll = {}, logClean = (x, n) => String(x).slice(0, n).replace(/[^\x20-\x7e]/g, '?');
function callLog(ws, room, id, m) {
  if (!room || !id || !Array.isArray(m.r) || !m.r.length || m.r.length > 40 || !take(ws, 'log', 12, 120000) || !take(logAll, 'log', 2000, 3600000)) return;
  room.logId ||= crypto.randomBytes(4).toString('hex'); const who = (room.logWho ||= new Map()); if (!who.has(id)) { if (who.size > 60) return; who.set(id, who.size + 1); }
  const head = `calllog ${room.logId} ${who.get(id)} ${logClean(m.at, 16)}`; if (m.d) console.log(`${head} head ${logClean(m.d, 400)}`);
  m.r.forEach((x, i) => { if (typeof x === 'string') console.log(`${head} ${Math.max(0, m.i | 0) + i} ${logClean(x, 500)}`); });
}
const TYPE_LIMITS = { move: [6, 60000], snap: [4, 30000], react: [10, 5000], meta: [30, 10000], 'chat-react': [20, 10000], protect: [10, 10000], mod: [20, 10000], admit: [30, 10000], line: [6, 30000], 'line-st': [30, 10000], 'line-got': [20, 10000] };
// The relay list travels inside 'joined' (one question less while somebody waits for the call). Asked for ahead of time and renewed in the background; without a relay in it, or with less than an hour left, nothing is sent and the page asks /api/ice as before.
let iceNow = null; const iceWarm = () => iceServers().then((x) => { iceNow = { ...x, at: Date.now() }; }).catch(() => {}); iceWarm(); setInterval(iceWarm, 10 * 60e3 + 5000).unref();
const iceGift = () => { if (!iceNow || iceNow.list.length < 2) return {}; const ttl = iceNow.ttl == null ? null : Math.round(iceNow.ttl - (Date.now() - iceNow.at) / 1000); return ttl != null && ttl < 3600 ? {} : { ice: { list: iceNow.list, ttl, max: MAX_PEERS } }; };
wss.on('connection', (ws, req) => {
  ws.isAlive = true; ws.raw = 400; ws.tokens = 20; ws.sig = 300; ws.drops = 0; ws.lastRefill = Date.now(); ws.gotBytes = ws._socket?.bytesRead || 0; const ip = ipOf(req); ws.ip = ip;
  { let n = 0; for (const o of wss.clients) if (o.ip === ip) n++; if (n > IP_SOCKETS_MAX) { ws.close(1013, 'too many connections'); return; } } // sockets one address may hold open (a classroom behind one address fits easily)
  ws.on('pong', () => (ws.isAlive = true));
  let roomId = null, peerId = null; ws.detach = () => { roomId = peerId = null; }; // (its seat has gone to another device: whatever this socket still says is about nobody)

  const leave = () => { calls.unline(ws); if (ws.srcOf) srcEnd(rooms.get(ws.srcOf), ws); // socket gone: keep the seat for a while instead of tearing the call down
    if (ws.pend) { for (const [kid, rid] of ws.pend) { const hd = held.get(rid); if (hd?.pending.get(kid)?.ws === ws) hd.pending.delete(kid); const r = rooms.get(rid); if (r?.pending.get(kid)?.ws === ws) { r.pending.delete(kid); const h = knockSeat(r); if (h) send(h.ws, { type: 'knock-cancel', id: kid }); } } ws.pend.clear(); } // every knock this socket still had waiting
    if (!roomId) return; const room = rooms.get(roomId); const me = room?.peers.get(peerId); const rid = roomId, pid = peerId;
    if (me && me.ws === ws && !me.gone) { me.gone = true; me.goneAt = Date.now(); me.graceT = setTimeout(grace, ws.dead ? 0 : AWAY_MS, rid, pid, 0); } // a socket the ping check gave up on has been silent for 10 s already
    roomId = peerId = null;
  };

  // Work that must not block the event loop (scrypt): the join pauses, and when the work is done it runs again from the top with its result in `pre` (set only here, never from the wire). A socket has one join at a time.
  const joinAsync = (m, approved, work) => { ws.joining = true; work().then((pre) => { ws.joining = false; if (pre && ws.readyState === 1 && !roomId) { try { handle(m, approved, pre); } catch (e) { console.warn('ws join', e.message); } } }).catch(() => { ws.joining = false; send(ws, { type: 'denied', reason: 'too-many' }); }); };
  const handle = (m, approved = false, pre = null) => { // `approved` comes only from the host's admit action, never from the wire
    if (m.type === 'echo') return send(ws, { type: 'echo', n: m.n | 0 }); // (once a second in a call: how late does it come back? Both phones of a call stood still in the same half second, and nothing told whose side it was)
    if (m.type === 'log') return callLog(ws, rooms.get(roomId), peerId, m);
    if (m.type === 'ping') return send(ws, { type: 'pong' }); // app-level heartbeat (browsers hide protocol pings from the page); answered before 'join' too
    if (m.type === 'line' || m.type === 'line-st' || m.type === 'line-got') return calls.line(ws, m); // an open page of somebody who can be called (a socket of its own)
    if (ws.srcOf) { if (m.type === 'pg' && m.x?.t !== 'rq') pgRelay(rooms.get(ws.srcOf), null, '~', ws, m); return; } // (its call went on from another device: it only hands over pictures of pages)
    if (m.type === 'join') {
      if (roomId || ws.joining) return;
      const id = cleanRoom(m.room); const pid = /^[\w-]{1,36}$/.test(String(m.id ?? '')) && m.id !== 'self' && !(m.id in {}) ? String(m.id) : ''; /* ('self' is what every page calls its own tile) */ const name = cleanNick(m.name) || 'Guest';
      let token = String(m.token || '').slice(0, 64); const pass = typeof m.pass === 'string' ? m.pass.slice(0, 128) : ''; const v = Number.isInteger(m.v) && m.v > 0 && m.v < 100 ? m.v : 0;
      const bt = typeof m.bt === 'string' && /^[\w-]{16,64}$/.test(m.bt) ? m.bt : ''; // the browser's own random id: what a ban is tied to (together with the room), next to the seat token
      let room = rooms.get(id); const fresh = !room; const existing = room?.peers.get(pid);
      if (existing && !existing.heard && existing.token !== token && (token ? existing.prev === tokHash(token) : bt && existing.bt === bt)) token = existing.token; // (the answer to their last join was lost with the connection: nothing was ever heard from that seat, and this is the page that asked for it)
      const mine = !!existing && !!existing.token && existing.token === token;
      // taking the own seat back is cheap and may happen in quick succession on a flaky link: it has its own, wider limit
      if (!pre && !approved && !(mine && m.resume ? rateOk(ip, 'resume', 120, 60000) : rateOk(ip, 'join', 60, 60000))) return send(ws, { type: 'denied', reason: 'too-many' }); // (a join that comes back from its own async step, or whom the host lets in, is not charged twice)
      if (!id || !pid) return;
      if (fresh) {
        let mineRooms = 0; for (const r of rooms.values()) if (r.ip === ip) mineRooms++; if (mineRooms >= IP_ROOMS_MAX) return send(ws, { type: 'denied', reason: 'too-many' }); // one address cannot fill the room table
        room = { peers: new Map(), host: pid, own: isOwned(id), creatorTok: null, ctHash: null, fromTomb: false, hash: null, salt: pre?.salt || crypto.randomBytes(16), bans: new Set(), allowed: null, locked: false, approve: false, pending: new Map(), sfu: false, sfuBroken: 0, seq: 0, recent: new Map(), ip, last: Date.now() };
        const tb = tombs.get(id);
        if (tb && tb.until > Date.now()) { // the room was here a moment ago (or before a restart): its protection and its creator are still known
          try { room.salt = Buffer.from(tb.salt, 'hex'); room.hash = tb.hash ? Buffer.from(tb.hash, 'hex') : null; room.allowed = Array.isArray(tb.allowed) && tb.allowed.length ? new Set(tb.allowed) : null; room.locked = !!tb.locked; room.approve = !!tb.approve; room.ctHash = typeof tb.ct === 'string' ? tb.ct : null; room.crOld = Array.isArray(tb.co) ? new Set(tb.co.filter((x) => typeof x === 'string').slice(-5)) : null; room.bans = new Set(Array.isArray(tb.bn) ? tb.bn.filter((x) => typeof x === 'string').slice(0, 100) : []); room.recent = new Map((Array.isArray(tb.rc) ? tb.rc : []).filter((x) => Array.isArray(x) && /^[0-9a-f]{64}$/.test(x[0]) && typeof x[1] === 'string' && x[2] > Date.now()).slice(-40).map((x) => [x[0], { pid: x[1], until: x[2] }])); room.fromTomb = true; tombDirty = true; } catch { room.fromTomb = false; }
        } else if (pass && (!room.own || ownsRoom(id, m.own))) { // the first person sets a password: too short is refused, the hash is made off the event loop
          if (pass.length < PASS_MIN) return send(ws, { type: 'denied', reason: 'weak-pass' });
          if (pre?.hash) room.hash = pre.hash; else { const salt = room.salt; return joinAsync(m, approved, async () => ({ salt, hash: await hashPass(pass, salt) })); }
        }
      }
      if (room.own && !room.creatorTok && !room.ctHash) room.ctHash = 'owned'; // a permanent room always has a creator, also while they are away: the first guest gets no rights over it
      const isCreator = room.own && ownsRoom(id, m.own) || !!token && (token === room.creatorTok || (!!room.ctHash && tokHash(token) === room.ctHash) || !!room.crOld?.has(tokHash(token))); // the creator's secret token (or the one of the device they went on from, see 'move'): lock, guest list, waiting room and password do not apply to them
      const guarded = !fresh || room.fromTomb && !isCreator; // a room that comes back from a tombstone is checked like any other, except for its creator
      if (!isCreator && room.bans?.size && (room.bans.has('t:' + tokHash(token)) || (bt && room.bans.has('b:' + tokHash(id + '|' + bt))))) return send(ws, { type: 'denied', reason: 'removed' }); // taken out of this room by its host: the same browser (or seat token) does not get back in
      let trusted = false;
      if (m.move !== undefined) { // the seat goes on from this device: same place, same rights, nobody else sees anybody leave. The code is the key; without a valid one this is an ordinary join by somebody new
        const mv = moveSeat(m.move), sid = mv?.pid, old = mv && mv.rid === id ? room.peers.get(sid) : null; if (!old) return send(ws, { type: 'denied', reason: 'move' });
        moveDrop(id, sid); clearTimeout(old.graceT); const cr = !!old.token && old.token === room.creatorTok, newToken = crypto.randomBytes(18).toString('hex'), n = ++room.seq;
        peerIndex.delete(old.token); sfuBuckets.delete(old.token); room.recent.delete(tokHash(old.token)); (room.mvd ||= new Map()).set(tokHash(old.token), sid); if (room.mvd.size > 20) room.mvd.delete(room.mvd.keys().next().value);
        for (const o of room.peers.values()) if (o.q) o.q = o.q.filter((e) => e.from !== sid);
        room.peers.set(sid, { ws, name: old.name, token: newToken, sfu: null, state: null, gone: false, n, c: old.c, v, rx1: m.rx === 1, sr: m.sr === 1, px: m.px === 1, ip, bt, cr2: !!old.cr2 }); peerIndex.set(newToken, id); filesGone(room, sid); for (const o of [room.an, room.words, ...(room.books || [])]) if (o?.folk?.has(tokHash(old.token))) o.folk.add(tokHash(newToken)); /* (it is the same person: what they had seen they know here too. Not by `prev`: that is a key at the door, the page left behind could take the seat back with it) */ if (cr) { (room.crOld ||= new Set()).add(tokHash(old.token)); if (room.crOld.size > 5) room.crOld.delete(room.crOld.values().next().value); room.creatorTok = newToken; } seenBy(room); tombDirty = true; roomId = id; peerId = sid; ws.pend?.clear();
        const back = moveNew(id, sid, MOVE_BACK_MS, true), lead = cr && room.host !== sid; if (lead) room.host = sid; // (the host role had gone to somebody else while the first device was away: the creator has it again)
        if (old.ws) { const w = old.ws, stay = !!old.sr && !!room.an?.pages?.some((g) => g.bg); w.detach?.(); send(w, { type: 'moved', back, ...(stay ? { src: 1 } : {}) }); if (stay) { srcEnd(room); room.src = w; room.srcFor = sid; w.srcOf = id; } setTimeout(() => srcEnd(room, w), stay ? SRC_MS : 1500).unref?.(); }
        send(ws, { type: 'joined', moved: true, ...(room.src ? { src: 1 } : {}), id: sid, name: old.name, peers: roster(room, sid), host: room.host, ...(leads(room) ? {} : { hw: 1 }), sfu: room.sfu, token: newToken, n, c: old.c, build: BUILD, annot: ANNOT_ON, play: play.on, film: watch.on, ...(ENG_ON ? {} : { eng: 0 }), cr }); send(ws, info(room));
        sendHist(ws, room, m, sid); anSend(ws, room);
        broadcast(room, { type: 'peer-joined', id: sid, name: old.name, n, v, mv: 1, ...(room.src ? { src: 1 } : {}) }, sid); if (lead) broadcast(room, { type: 'host', id: sid }, sid); const flip = sfuFlip(room); if (flip) broadcast(room, { type: 'sfu-mode', on: true });
        play.sync(room, ws, sid, true); watch.sync(room, ws, sid, true); if (room.host === sid) knocks(room, ws); anSync(room); fixHost(room); return;
      }
      if (existing) {
        if (!mine && token && room.mvd?.get(tokHash(token)) === pid) return send(ws, { type: 'moved' }); // (this page was asleep while its seat went to another device)
        if (!mine) { const rc = token ? room.recent.get(tokHash(token)) : null; return send(ws, { type: 'denied', reason: rc && rc.pid === pid ? 'other-tab' : 'taken' }); } // a peer id is not an identity: the secret token is. (A token that was this seat's a moment ago = the same person opened the room in another tab, which took the seat.)
        trusted = true;
        if (m.resume) { // the same browser tab reconnecting with its media connections intact: silent takeover, nobody else notices
          clearTimeout(existing.graceT); try { if (existing.ws && existing.ws !== ws) existing.ws.terminate(); } catch {}
          crBack(room, pid); const wasAway = existing.away; Object.assign(existing, { ws, gone: false, away: false, soft: false, rx1: m.rx === 1, sr: m.sr === 1, px: m.px === 1 }); roomId = id; peerId = pid; ws.pend?.clear();
          const flip = sfuFlip(room); let reclaim = false; if (existing.token && existing.token === room.creatorTok && room.host !== pid) { room.host = pid; reclaim = true; broadcast(room, { type: 'host', id: pid }, pid); } // the creator is back: the host role returns to them whoever it moved to meanwhile
          fixHost(room); // someone else who was gone for a while counts again
          send(ws, { type: 'joined', peers: roster(room, pid), host: room.host, ...(leads(room) ? {} : { hw: 1 }), sfu: room.sfu, token: existing.token, resumed: true, n: existing.n, c: existing.c, build: BUILD, annot: ANNOT_ON, play: play.on, film: watch.on, ...(ENG_ON ? {} : { eng: 0 }), cr: !!existing.token && existing.token === room.creatorTok }); send(ws, info(room)); if (m.px === 1) sendHist(ws, room, m, pid); anSend(ws, room); play.sync(room, ws, pid, true); watch.sync(room, ws, pid, true); if (reclaim) anSync(room); // (a host who is sharing takes the drawing session back)
          for (const e of existing.q || []) ws.send(e.s); existing.q = null; // what the others sent meanwhile (offers, ICE restarts)
          if (wasAway) broadcast(room, { type: 'peer-back', id: pid }, pid);
          if (flip) broadcast(room, { type: 'sfu-mode', on: true }, pid);
          if (room.host === pid) knocks(room, ws);
          return;
        }
        try { existing.ws?.terminate(); } catch {} removePeer(id, pid, true, true); // a reload: drop the old seat, then join normally
        if (!rooms.has(id)) { room = { ...room, peers: new Map(), host: pid, sfu: false, backT: null, an: null }; } else room = rooms.get(id);
      } else if (token) {
        const h = tokHash(token), r = room.recent.get(h); if (m.resume && room.mvd?.get(h) === pid) return send(ws, { type: 'moved' }); // (this page slept while its seat went to another device, and that device has left since: it does not walk back in by itself, camera on)
        if (r && r.until > Date.now()) { trusted = true; room.recent.delete(h); } // was here a moment ago (see removePeer), in this tab or in another one of the same browser: the secret token is the proof
        const gh = [...room.peers].find(([, p]) => p.gone && p.token === token)?.[0]; // the phone has thrown the page away and opened it anew: the frozen seat of the old page goes at once, nobody sees the same person twice
        if (gh !== undefined) { trusted = true; removePeer(id, gh, true, true); room.recent.delete(h); if (!rooms.has(id)) room = { ...room, peers: new Map(), host: pid, sfu: false, backT: null, an: null }; else room = rooms.get(id); }
      }
      if (!trusted && isCreator) trusted = true; // a returning creator is not a stranger (locked room, guest list, waiting room)
      if (guarded && !trusted && !approved) { // (whom the host lets in by hand gets in, whatever was switched on meanwhile)
        if (room.locked) return send(ws, { type: 'denied', reason: 'locked' });
        if (room.allowed && ![...room.allowed].some((a) => listKey(a) === listKey(name))) return send(ws, { type: 'denied', reason: 'not-allowed' });
      }
      if (guarded && room.hash && !isCreator && !trusted && !approved) { // (somebody whose seat it was a moment ago has shown the password already, or came in before there was one)
        if (!(pre?.pw && room.hash && pre.pw.equals(room.hash))) {
          if (!pass) return send(ws, { type: 'need-pass', bad: false }); // nothing to check: ask, without any work
          // The RIGHT password always gets in; the brake only changes what a wrong guess hears. Checks are limited per address+room (60 per 10 minutes, a wrong one while "blocked" counts six) and per address (300).
          const key = ip + '|' + id, blocked = failBlocked(key), hash = room.hash, salt = room.salt;
          if (!rlCost(key, 'passchk', 1, 60, 600000) || !rlCost(ip, 'passchk-ip', 1, 300, 600000)) return send(ws, { type: 'denied', reason: 'too-many' });
          return joinAsync(m, approved, async () => {
            const h = await hashPass(pass, salt); if (h.length === hash.length && crypto.timingSafeEqual(h, hash)) return { pw: hash };
            if (blocked) rlCost(key, 'passchk', 5, 60, 600000); failCharge(key); send(ws, blocked ? { type: 'denied', reason: 'too-many' } : { type: 'need-pass', bad: true }); return null;
          });
        }
      }
      if (guarded && !trusted && room.approve && !approved) { // waiting room: the host decides
        const early = room.fromTomb && !room.peers.size; if (early && !held.has(id) && held.size >= 500) return send(ws, { type: 'denied', reason: 'locked' }); // nobody is inside yet (a pupil who comes before the teacher): they wait at the door, and she finds them there
        if (ws.pend?.size) return; // one knock at a time per socket: a socket cannot fill the queue under many names
        const queue = early ? (held.get(id) || holdKnocks(id, [])).pending : room.pending; let sameIp = 0; for (const k of queue.values()) if (k.ip === ip) sameIp++;
        if (queue.size >= PENDING_ROOM_MAX || sameIp >= PENDING_IP_MAX) return send(ws, { type: 'denied', reason: 'too-many' });
        const tk = crypto.randomBytes(18).toString('hex'); queue.set(pid, { ws, m: { ...m, pass, tk }, name, ip, early }); (ws.pend ||= new Map()).set(pid, id); ws.joinNow = (mm, ok = true) => handle(mm, ok);
        send(ws, { type: 'waiting', token: tk, ...(early ? { early: 1 } : {}) }); if (early) return; /* (the key of the seat they will get: whoever is let in at the very moment their connection breaks comes back to that seat with the next one) */ const cr = knockSeat(room); if (cr) send(cr.ws, { type: 'knock', id: pid, name }); return; // the creator answers; when they are away for a moment they see the knock when back
      }
      if (!isCreator) { let seats = 0; for (const p of room.peers.values()) if (p.ip === ip && !p.soft) seats++; if (seats >= IP_SEATS_MAX) return send(ws, { type: 'denied', reason: 'too-many' }); } // one address cannot fill a room (a class behind one address still fits)
      const max = room.sfu || trusted || (SFU_ON && room.sfuBroken <= Date.now() && liveCount(room) + 1 >= SFU_AT) ? MAX_PEERS_SFU : MAX_PEERS; // (a big class that fell back to direct connections: whoever was in it a moment ago, or leads it, gets in again; and once the pause is over the next one who comes brings the group server back)
      if (room.peers.size >= max) { // full: a seat whose owner has been gone for a while goes to the person who is really here
        let old = null; for (const [k, p] of room.peers) if (p.soft && (old === null || p.goneAt < room.peers.get(old).goneAt)) old = k;
        if (old === null) return send(ws, { type: 'full', max }); moveDrop(id, old); removePeer(id, old, true);
      }
      if (rooms.size >= 500 && !rooms.has(id)) return send(ws, { type: 'denied', reason: 'too-many' });
      ws.pend?.delete(pid);
      const peers = roster(room), newToken = approved && typeof m.tk === 'string' ? m.tk : crypto.randomBytes(18).toString('hex'), n = ++room.seq; // (tk is set only here, when somebody knocks)
      const c = colOf(room, pid); room.peers.set(pid, { ws, name, token: newToken, sfu: null, state: null, gone: false, n, c, v, rx1: m.rx === 1, sr: m.sr === 1, px: m.px === 1, ip, bt, prev: token ? tokHash(token) : '', cr2: !!existing?.cr2 }); rooms.set(id, room); tombs.delete(id); roomId = id; peerId = pid; peerIndex.set(newToken, id); takeKnocks(id, room);
      if (!room.peers.has(room.host)) room.host = pid; room.last = Date.now();
      let reclaim = false; tombDirty = true;
      if (isCreator) { for (const x of room.peers.values()) if (room.creatorTok && x.token === room.creatorTok) { x.cr2 = true; send(x.ws, { type: 'cr', on: false, tab: 1 }); } room.creatorTok = newToken; room.ctHash = null; room.fromTomb = false; if (room.host !== pid) { room.host = pid; reclaim = true; } } // creator-bound host: the token rotates with the seat; the creator gets the host role back from whoever held it
      else if (!room.creatorTok && !room.ctHash) room.creatorTok = newToken;
      if (left.has(id) && (isCreator || token && left.get(id).who.has(tokHash(token)))) workTake(id, room); workFor(room);
      const flip = sfuFlip(room);
      if (!trusted && room.hist) for (const h of room.hist) if (h.from === pid) h.from = ''; // a seat id nobody vouched for (no token) does not inherit the messages of whoever used it before
      if (m.resume !== true) filesGone(room, pid);
      send(ws, { type: 'joined', peers, host: room.host, ...(leads(room) ? {} : { hw: 1 }), sfu: room.sfu, token: newToken, n, c, build: BUILD, annot: ANNOT_ON, play: play.on, film: watch.on, ...(ENG_ON ? {} : { eng: 0 }), cr: room.creatorTok === newToken, ...iceGift() }); send(ws, info(room));
      sendHist(ws, room, m, pid); // only to a seated member
      anSend(ws, room); // the drawing so far (if a share or a board is on)
      broadcast(room, { type: 'peer-joined', id: pid, name, n, v, ...(m.resume === true ? {} : { np: 1 }) }, pid); if (peers.length) calls.joined(id);
      if (flip) broadcast(room, { type: 'sfu-mode', on: true }, pid);
      play.sync(room, ws, pid); watch.sync(room, ws, pid); // (a game that is going on, a photo that is being called)
      if (reclaim) { broadcast(room, { type: 'host', id: pid }, pid); anSync(room); } if (room.host === pid) knocks(room, ws);
      fixHost(room);
      return;
    }
    if (!roomId) return;
    const room = rooms.get(roomId); const me = room?.peers.get(peerId); if (!room || !me) return; me.heard = true;
    if (m.type === 'signal') {
      const target = room.peers.get(m.to); if (!target || !isObj(m.data)) return; const msg = { type: 'signal', from: peerId, data: m.data };
      if (!target.gone) return send(target.ws, msg);
      // The target lost its socket for a moment. Keep a small queue for it (64 messages / 128 KB) and hand it over when it resumes: a lost offer or ICE restart would stall that pair.
      const q = (target.q ||= []), s = JSON.stringify(msg), desc = !!m.data.description;
      if (desc || m.data.reset) for (let i = q.length; i--;) if (q[i].from === peerId && (q[i].desc || m.data.reset)) q.splice(i, 1); // a newer description replaces the older one; a reset replaces everything
      q.push({ from: peerId, desc, s }); let bytes = 0; for (const e of q) bytes += e.s.length; while (q.length > 64 || bytes > 131072) bytes -= q.shift().s.length;
    }
    else if (m.type === 'meta') {
      if (typeof m.name === 'string' && m.name.trim()) me.name = cleanNick(m.name) || me.name;
      const shared = me.state?.sharing; me.state = cleanState(m.state); if (me.state.sharing && !shared) { if (me.state.ov) room.over = peerId; else if (peerId === room.host) room.over = null; } if (me.state.sharing && room.wt) watch.lessonStarts(room); broadcast(room, { type: 'meta', from: peerId, name: me.name, state: me.state }, peerId); anSync(room);
    } else if (m.type === 'chat') { // kept in memory only (last HIST_MAX per room, gone with the room) so that someone who joins later sees the conversation; never written anywhere, never logged
      // text, or one image (bytes, compressed by the client), or one file card (metadata only). The `text` of an image / file message is a readable line made HERE, so that an older client shows something sensible.
      // A picture sent "as a file" is ONE message: img (the compressed preview, as bytes) + file (the card of the original, which travels peer to peer).
      // `k`: the page's own mark of this message. It is answered in every case (the message itself, 'chat-ok' or 'chat-no'), and a page that has heard nothing (its socket died on the way) sends the same message again: the mark keeps it from being said twice.
      const isImg = m.img !== undefined, isFile = m.file !== undefined, k = typeof m.k === 'string' && /^[\w-]{6,24}$/.test(m.k) ? m.k : '', no = (why) => { if (k) send(ws, { type: 'chat-no', k, why }); };
      if (k) { const had = room.hist?.find((h) => h.k === k && h.from === peerId); if (had) return send(ws, { type: 'chat-ok', k, id: had.id }); }
      let img = null, file = null, text;
      if (isImg) { // 6 a minute per socket, 24 a minute per room (a frame this big was charged to the socket before it was parsed)
        if (!ws.imgPaid && !take(ws, 'img', 6, 60000)) return no('many'); if (!take(room, 'img', 24, 60000)) return no('many');
        img = cleanImg(m.img); if (!img) return no('bad'); text = '📷 Изображение';
        let all = 0, mine = []; for (const r of [...rooms.values(), ...left.values()]) for (const h of r.hist || []) { const n = h.img?.buf?.length || 0; all += n; if (n && h.ip === me.ip) mine.push(h); }
        let held = mine.reduce((a, h) => a + h.img.buf.length, 0); mine.sort((a, b) => a.ts - b.ts); // one ADDRESS may hold IMG_IP_MAX bytes of pictures (over all rooms): its own oldest go first, so a couple of addresses can never fill the global ceiling for everybody
        for (const h of mine) { if (held + img.buf.length <= IMG_IP_MAX) break; held -= h.img.buf.length; all -= h.img.buf.length; h.img = { gone: true, w: h.img.w, h: h.img.h }; }
        if (all + img.buf.length > IMG_GLOBAL_MAX) { send(ws, { type: 'denied-img' }); return no('full'); } // everybody's pictures together stay under a ceiling
      }
      if (isFile) { if (!take(ws, 'file', 10, 60000)) return no('many'); file = cleanFile(m.file); if (!file || room.hist?.some((h) => h.file?.id === file.id && h.from !== peerId)) return no('bad'); /* (the number of somebody else's file: whoever deletes the card would stop that file) */ text = `📎 ${file.name} (${humanSize(file.size)})`; } // (with a preview too, the readable line is the one of the file: that is what an older page without pictures can show)
      if (!isImg && !isFile) { text = cleanText(m.text); if (!text || !play.chat(room, peerId, text)) { if (k) send(ws, { type: 'chat-ok', k }); return; } } // (play.chat: the word of a game is guessed here, and never told here by the one who draws it)
      msgNo(room); // (so reactions can say which message they belong to)
      const hist = (room.hist ||= []), reId = /^\d{1,9}$/.test(String(m.re ?? '')) ? +m.re : 0, orig = reId ? hist.find((h) => h.id === reId && !h.del) : null; // a reply must point at a message that exists
      const out = { type: 'chat', from: peerId, name: me.name, text, ts: Date.now(), id: room.cid }; if (k) out.k = k; if (orig) { out.re = orig.id; out.rq = { n: orig.name, t: orig.text.split('\n')[0].slice(0, 80) }; }
      if (img) out.img = { d: m.img.d, n: img.buf.length, m: img.mime, w: img.w, h: img.h }; if (file) out.file = file;
      hist.push({ ip: me.ip, w: hereNow(room), r: hereNow(room, true), k, id: out.id, from: peerId, name: me.name, text, ts: out.ts, re: out.re, rq: out.rq, ed: false, del: false, rx: new Map(), img, file }); if (hist.length > HIST_MAX) hist.shift();
      if (img) imgTrim(room);
      if (img) { // a page that can fetches the bytes itself, on a connection of their own: on a slow line a picture would hold up everything else that is said on this socket, the call's own messages first. An older page gets them here; one that knows no pictures gets the card of a picture sent as a file
        const ref = JSON.stringify({ ...out, img: picRef(img) }), card = file && JSON.stringify({ ...out, img: undefined }); let full = '';
        for (const [, p] of room.peers) if (!p.gone && p.ws?.readyState === 1) { if (p.px) p.ws.send(ref); else if (file && !p.rx1) p.ws.send(card); else if (p.ws.bufferedAmount <= 2 * IMG_MAX) p.ws.send(full ||= JSON.stringify(out)); }
      } else broadcast(room, out);
    } else if (m.type === 'chat-edit' || m.type === 'chat-del') { // only the author, and the author is the seat that sent it (never a field of the message)
      const h = room.hist?.find((x) => x.id === +m.id); if (!/^\d{1,9}$/.test(String(m.id ?? '')) || !h || h.del || h.from !== peerId) { if (m.k === 1) send(ws, { type: 'chat-no', op: m.type, id: +m.id || 0, why: h?.del ? 'done' : 'old' }); return; }
      if (m.type === 'chat-del') { h.del = true; h.text = ''; h.img = null; h.file = null; h.rx.clear(); for (const x of room.hist) if (x.re === h.id && x.rq) x.rq.t = ''; return broadcast(room, { type: 'chat-del', id: h.id, from: peerId }); }
      if (h.img || h.file) return; const text = cleanText(m.text); if (!text || text === h.text || !play.chat(room, peerId, text)) { if (m.k === 1) send(ws, { type: 'chat-no', op: m.type, id: h.id, why: 'done' }); return; } h.text = text; h.ed = true; for (const x of room.hist) if (x.re === h.id && x.rq) x.rq.t = text.split('\n')[0].slice(0, 80); broadcast(room, { type: 'chat-edit', id: h.id, text, from: peerId });
    } else if (m.type === 'move') { send(ws, { type: 'move', c: moveNew(roomId, peerId, MOVE_MS), ttl: Math.round(MOVE_MS / 1000) }); // the page of this seat wants to go on from another device
    } else if (m.type === 'typing') { // "is typing…": relayed to the others only, from its own cheap bucket (see the message handler), nothing is kept
      broadcast(room, { type: 'typing', from: peerId, name: me.name }, peerId);
    } else if (m.type === 'chat-react') { // a reaction under a chat message. ONE per person per message: another emoji replaces the one before, the same one takes it back. The server keeps the tally (and the room history) and says what came out.
      const id = String(m.id || ''), e = String(m.emoji || ''); if (!/^\d{1,9}$/.test(id) || !EMOJI_RE.test(e)) return;
      const h = room.hist?.find((x) => x.id === +id); if (h?.del) return;
      let prev = null, now = e;
      if (h) {
        for (const [k, who] of h.rx) if (who.has(peerId)) { prev = k; break; }
        if (prev === e) now = null; // the same one again: taken back
        else if (!prev && h.rx.size >= 12 && !h.rx.has(e)) return; // the cap of distinct emoji on one message
        else if (prev && h.rx.size >= 12 && !h.rx.has(e) && h.rx.get(prev).size > 1) return;
        if (prev) { const w = h.rx.get(prev); w.delete(peerId); if (!w.size) h.rx.delete(prev); }
        if (now) { let w = h.rx.get(now); if (!w) h.rx.set(now, (w = new Set())); w.add(peerId); }
      }
      // New pages (join with rx:1) are told the RESULT (emoji: what this person now has, null = nothing). A page without that flag toggles whatever it receives, so it gets the same thing as one or two toggles.
      // A message the room no longer keeps has no state here: it is relayed with tog:1 and each page applies the rule to what it holds itself.
      const nw = JSON.stringify({ type: 'chat-rx', id: +id, from: peerId, name: me.name, emoji: h ? now : e, ...(h ? {} : { tog: 1 }) });
      const olds = (h ? [prev, now].filter(Boolean) : [e]).map((x) => JSON.stringify({ type: 'chat-react', from: peerId, name: me.name, id: +id, emoji: x }));
      for (const [, p] of room.peers) if (!p.gone && p.ws?.readyState === 1) { if (p.rx1) p.ws.send(nw); else for (const om of olds) p.ws.send(om); }
    } else if (m.type === 'an') { // drawing: see the notes above anOp
      if (!ANNOT_ON) return; // the kill switch
      if (m.a === 'open') {
        const may = !hasCreator(room) || leads(room) === peerId || (room.openAll && Date.now() - (room.boardClosedAt || 0) > BOARD_COOL_MS); // the host opens a board; others only when the host has switched that on, and not right after the host closed one
        if (!room.an) { if (!may) return send(ws, { type: 'mod-denied', what: 'board' }); anStart(room, 'board', peerId, Number.isFinite(m.ar) ? Math.max(60, Math.min(180, Math.round(m.ar))) : 160); /* ar = the board's aspect ratio x100, the opener's choice */ }
        else if (room.an.kind === 'board') anSend(ws, room);
      }
      else if (m.a === 'oa') { if (room.host !== peerId || !isCreatorSeat(room, me)) return send(ws, { type: 'mod-denied', what: 'protect' }); room.openAll = m.on === true; broadcast(room, info(room)); } // the host's switch "let others open the board" (off by default)
      else anOp(room, peerId, m);
    } else if (m.type === 'pg') { if (ANNOT_ON) pgRelay(room, me, peerId, ws, m); // a piece of a page's background, for one person
    } else if (m.type === 'wt') { watch.film(room, peerId, m);
    } else if (m.type === 'gm') play.game(room, peerId, m); else if (m.type === 'gp') { play.photo(room, peerId, m); // a game, the group photo: rules, rights and limits are in server-play.js
    } else if (m.type === 'react') {
      const e = String(m.emoji || ''); if (EMOJI_RE.test(e)) broadcast(room, { type: 'react', from: peerId, emoji: e });
    } else if (m.type === 'sfu-publish' && room.sfu) { // this peer's SFU session + track names, for everyone to pull
      const sid = String(m.sessionId || '').slice(0, 64); if (!/^[A-Za-z0-9]{16,64}$/.test(sid) || !me.sfuOwn?.has(sid)) return; // only a session this seat made itself can be announced as its own
      me.sfu = { sessionId: sid, tracks: { mic: 'mic', cam: 'cam', share: 'share', sharev: 'sharev' } }; broadcast(room, { type: 'sfu-peer', id: peerId, ...me.sfu }, peerId);
    } else if (m.type === 'sfu-fail' && room.sfu) { // someone cannot reach the SFU (e.g. UDP blocked): a small room falls back to direct connections. A class leaves it only when several say so: direct connections would not reach the one person with a closed network either
      const now = Date.now(), n = liveCount(room), f = (room.sfuF ||= new Map()); f.set(peerId, now); for (const [k, at] of f) if (now - at > 120000 || !room.peers.has(k)) f.delete(k);
      if (n > 4 && f.size < Math.max(2, Math.ceil(n / 4))) return void send(ws, { type: 'sfu-alone' });
      room.sfuF = null; room.sfuBroken = now + SFU_RETRY_MS; sfuOff(room); clearTimeout(room.sfuT); const id = roomId, again = SFU_RETRY_MS * Math.min(8, 2 ** (room.sfuN || 0)) + 500; room.sfuN = (room.sfuN || 0) + 1;
      room.sfuT = setTimeout(() => { if (rooms.get(id) === room && sfuFlip(room)) broadcast(room, { type: 'sfu-mode', on: true }); }, again); room.sfuT.unref?.(); /* a big class does not stay on direct connections for the rest of the lesson; each further try waits twice as long */
    } else if (m.type === 'cap') { // live captions: only the speaker's own words, short and clean
      const text = String(m.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 220); if (text) broadcast(room, { type: 'cap', from: peerId, name: me.name, text, final: !!m.final }, peerId);
    } else if (m.type === 'snap') { // someone took a snapshot of target's video: tell the target (FaceTime does too)
      const t = room.peers.get(String(m.target || '')); if (t && !t.gone && t !== me) send(t.ws, { type: 'snap', from: peerId, name: me.name });
    } else if (m.type === 'admit' && room.host === peerId) { // the creator (or, in a room without one, the host) answers a knock
      if (hasCreator(room) && !isCreatorSeat(room, me)) return send(ws, { type: 'mod-denied', what: 'admit' });
      const pend = room.pending.get(String(m.id || '')); if (!pend) return; room.pending.delete(String(m.id)); pend.ws.pend?.delete(String(m.id));
      if (m.ok === true && pend.ws.readyState === 1) pend.ws.joinNow(pend.m); else send(pend.ws, { type: 'denied', reason: 'rejected' });
    } else if (m.type === 'bye') { removePeer(roomId, peerId, false, false, !!m.end, true); roomId = peerId = null; }
    else if (m.type === 'protect' && room.host === peerId) { // host-only: password, name allow-list, lock, waiting room. Once a room has a creator (its secret token), ONLY the creator changes them: a stand-in host (a student while the teacher is away) cannot.
      if (room.creatorTok ? me.token !== room.creatorTok : !!room.ctHash) return send(ws, { type: 'mod-denied', what: 'protect' });
      const pw = 'pass' in m ? (typeof m.pass === 'string' && m.pass ? m.pass.slice(0, 128) : null) : undefined;
      if (pw && pw.length < PASS_MIN && m.keep !== true) return send(ws, { type: 'mod-denied', what: 'short-pass' }); // (keep: the creator's page putting back a password this room already had)
      if ('allowed' in m) { const list = (Array.isArray(m.allowed) ? m.allowed : []).map((n) => String(n).trim().toLowerCase()).filter(Boolean).slice(0, 50), was = [...(room.allowed || [])].join('\n'); room.allowed = list.length ? new Set(list) : null; if (list.length && m.keep !== true && [...room.allowed].join('\n') !== was) room.recent.clear(); } // (another list of names, a new password below: they hold for everybody who is not in the room right now)
      if ('locked' in m) room.locked = !!m.locked;
      if ('approve' in m) room.approve = !!m.approve;
      const done = () => {
        tombDirty = true; if (!room.approve) for (const [kid, k] of [...room.pending]) { room.pending.delete(kid); k.ws.pend?.delete(kid); send(knockSeat(room)?.ws, { type: 'knock-cancel', id: kid }); if (k.ws.readyState === 1) k.ws.joinNow(k.m, false); } // (nobody is let in by hand any more: whoever waits at the door comes in like everybody else)
        broadcast(room, info(room)); send(ws, { type: 'protect-state', allowed: room.allowed ? [...room.allowed] : [] }); };
      if (pw === undefined) done(); else if (pw === null) { room.hash = null; done(); }
      else hashPass(pw, room.salt).then((h) => { if (m.keep !== true && !(room.hash && h.equals(room.hash))) room.recent.clear(); room.hash = h; done(); }, () => send(ws, { type: 'mod-denied', what: 'busy' }));
    } else if (m.type === 'mod') { // host-only moderation. 'mute' / 'muteall' are polite requests: the page of that person switches its own microphone off (the media never pass through here, so nothing can force it).
      if (room.host !== peerId) return send(ws, { type: 'mod-denied', what: 'host' });
      const a = String(m.a || ''), target = room.peers.get(String(m.id || ''));
      const hush = (p, msg) => { if (!p.gone) return send(p.ws, msg); const q = (p.q ||= []); if (!q.some((e) => e.mod)) q.push({ from: '', mod: 1, s: JSON.stringify(msg) }); }; // (their connection dropped for a moment: they hear it when they are back, once)
      if (a === 'muteall') { if (hasCreator(room) && !isCreatorSeat(room, me)) return send(ws, { type: 'mod-denied', what: 'muteall' }); for (const [id, p] of room.peers) if (id !== peerId) hush(p, { type: 'mod', a: 'mute', from: peerId, name: me.name, all: 1 }); }
      else if (a === 'mute') { if (target && target !== me) hush(target, { type: 'mod', a: 'mute', from: peerId, name: me.name }); }
      else if (a === 'give') { // the creator hands the room over (to the person who will lead): they become the creator and the host; the old creator keeps an ordinary seat
        if (!isCreatorSeat(room, me) || !room.creatorTok) return send(ws, { type: 'mod-denied', what: 'protect' });
        const tid = String(m.id || ''); if (!target || target === me || target.gone || target.soft) return;
        room.creatorTok = target.token; room.ctHash = null; room.crOld = null; room.host = tid; tombDirty = true; for (const o of room.peers.values()) o.cr2 = false;
        send(target.ws, { type: 'cr', on: true }); send(ws, { type: 'cr', on: false }); broadcast(room, { type: 'host', id: tid }); knocks(room, target.ws); anSync(room);
      }
      else if (a === 'kick') { // out of the call, and not back in: the seat token and the browser's own id are banned for this room (kept with the room's protection, so they outlive an empty room). The creator cannot be removed.
        if (room.creatorTok ? me.token !== room.creatorTok : !!room.ctHash) return send(ws, { type: 'mod-denied', what: 'kick' });
        if (!target || target === me || (room.creatorTok && target.token === room.creatorTok)) return;
        const tid = String(m.id); tombDirty = true;
        if (target.away) { sfuCut(target); removePeer(roomId, tid); send(ws, { type: 'mod', a: 'removed', id: tid }); return fixHost(room); } // (a tile that hangs in "reconnecting" is cleared away: nobody is banned for a bad connection, they come back when it does)
        const all = [[tid, target], ...(target.bt && target.bt !== me.bt ? [...room.peers].filter(([, p]) => p !== target && p.bt === target.bt && p.token !== room.creatorTok) : [])]; // (the same browser in a second tab goes too)
        for (const [id, p] of all) {
          if (room.bans.size < 100) { room.bans.add('t:' + tokHash(p.token)); if (p.bt && p.bt !== me.bt) room.bans.add('b:' + tokHash(roomId + '|' + p.bt)); }
          send(p.ws, { type: 'removed' }); sfuCut(p); removePeer(roomId, id, false, false, true); room.recent.delete(tokHash(p.token)); try { p.ws?.close(4003, 'removed'); } catch {}
          send(ws, { type: 'mod', a: 'removed', id });
        }
        fixHost(room);
      }
    }
  };

  const room_of = () => rooms.get(roomId) || {};
  const drop = (what) => { if (ws.drops++ % 50 === 0) console.warn('flood guard: dropped', what, 'from', peerId || 'a socket not in a room', `(${ws.drops} so far)`); };
  ws.on('message', (raw, isBinary) => {
    ws.isAlive = true; const nowT = Date.now(), dt = nowT - ws.lastRefill; ws.lastRefill = nowT;
    ws.raw = Math.min(400, ws.raw + dt / 6.6); ws.tokens = Math.min(20, ws.tokens + dt / 100); ws.sig = Math.min(300, ws.sig + dt / 10);
    if (ws.raw < 1) return drop('everything'); ws.raw -= 1; // hard ceiling before anything is parsed: 150 messages a second
    if (raw.length > SMALL_MAX) { // only a chat image may be this big, and it is paid for before it is parsed (6 a minute per socket); anything else is what the old limit would have refused
      if (isBinary || raw.length > FRAME_MAX || raw.subarray(0, 15).toString('latin1') !== '{"type":"chat",') return ws.close(1009, 'too big');
      if (!take(ws, 'img', 6, 60000)) { const k = /"k":"([\w-]{6,24})"\}$/.exec(raw.subarray(-40).toString('latin1'))?.[1]; if (k) send(ws, { type: 'chat-no', k, why: 'many' }); return drop('an image'); } ws.imgPaid = true; // (its mark stands at the very end of the frame: the page is told without the frame being parsed)
    }
    let m; try { m = JSON.parse(raw); } catch { ws.imgPaid = false; return; }
    if (!isObj(m) || typeof m.type !== 'string') { ws.imgPaid = false; return; }
    if (raw.length > SMALL_MAX && (m.type !== 'chat' || !isObj(m.img))) return ws.close(1009, 'too big'); // judged by what the frame IS once parsed (a repeated "type" key must not turn a big image frame into a big anything else)
    if (m.type === 'signal') {
      // Negotiation comes in bursts (a description plus dozens of ICE candidates per connection, for several connections at once) and a lost description stalls a pair,
      // so 'signal' has its own generous bucket: 300 units at once, 100 a second, where a message costs 1 + 1 per 2 KB (what one member can push at another stays near 200 KB/s).
      // Past that, candidates are dropped (ICE has spares and restarts); a description still goes through on credit (down to -100 units), so only a deliberate flood loses one.
      const cost = 1 + raw.length / 2048;
      if (ws.sig < (isObj(m.data) && m.data.description ? -100 : cost)) return drop('a signal'); ws.sig -= cost;
    } else if (m.type === 'typing') { if (nowT - (ws.typeAt || 0) < 1500) return; ws.typeAt = nowT; } // typing hints: one per 1.5 s per socket, and never from the chat bucket below
    else if (m.type === 'an') { const n = m.a === 'w' && Array.isArray(m.p) ? 1 + Math.min(4000, m.p.length) / 320 : 1; if (!take(ws, 'an', 400, 3300, n) || !take(room_of(), 'an', 2000, 3300, n)) return anDrop(rooms.get(roomId), peerId, m); } // drawing has a bucket of its own (120 a second per socket, 600 per room; three seconds of it may come at once, as they do from a phone whose line has stood still): chat can not starve it and it can not starve chat. A whole line costs by its length
    else if (m.type === 'pg') { if (!take(ws, 'pg', 80, 1000)) return; }
    else if (m.type === 'gm') { if (!take(ws, 'gm', 80, 1000)) return; } // (a line that is being drawn: ~30 a second)
    else if (m.type === 'gp') { if (!take(ws, 'gp', 60, 1500)) return; }
    else if (m.type === 'wt') { if (!take(ws, 'wt', 30, 3000)) return; }
    else {
      const lim = TYPE_LIMITS[m.type]; if (lim && !take(ws, 't:' + m.type, lim[0], lim[1])) return drop(m.type.slice(0, 16)); // sustained spam of one kind from one socket (the generic 10 a second would let ~10 snapshot alerts a second through)
      if (ws.tokens < 1) return drop(m.type.slice(0, 16)); ws.tokens -= 1;
    } // everything else: 20 at once, 10 a second
    if (m.type !== 'ping') { const rr = rooms.get(roomId); if (rr) rr.last = nowT; }
    try { handle(m); } catch (e) { console.warn('ws message', m.type, e.message); } finally { ws.imgPaid = false; } // a malformed message must never take the server down
  });
  ws.on('close', leave);
  ws.on('error', leave);
});

setInterval(() => { // idle rooms and old tombstones go (every minute)
  const now = Date.now(); for (const [id, t] of tombs) if (t.until <= now) tombs.delete(id); for (const [ip, l] of tombIp) { for (const id of l) if (!tombs.has(id) && !rooms.has(id)) l.delete(id); if (!l.size) tombIp.delete(ip); }
  for (const [id, r] of [...rooms]) if (now - (r.last || now) > ROOM_IDLE_MS && [...r.peers.values()].filter((p) => !p.gone && p.ws?.readyState === 1).length < 2) { // (two people who are talking keep their room however long they do not touch anything)
    for (const pid of [...r.peers.keys()]) { const p = r.peers.get(pid); try { p?.ws?.terminate(); } catch {} removePeer(id, pid); } rooms.delete(id); }
  tombWrite();
}, Number(process.env.ROOM_SWEEP_MS) || 60000).unref();
setInterval(() => { // 10 s: a vanished phone is noticed (and shown as "reconnecting" to the others) within 10-20 s
  for (const ws of wss.clients) {
    const got = ws._socket?.bytesRead || 0, moved = got !== ws.gotBytes; ws.gotBytes = got; // (a picture that takes half a minute to arrive over a slow line: the answer to the ping waits behind it, the bytes do not)
    if (!ws.isAlive && !moved) { ws.dead = true; ws.terminate(); continue; }
    ws.isAlive = false; try { ws.ping(); } catch {}
  }
}, 10000);
if (TOMB_FILE) setInterval(tombWrite, 5000).unref();
if (TOMB_FILE || calls.on) for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { tombDirty = true; tombWrite(); calls.flush(); process.exit(0); });
process.on('uncaughtException', (e) => console.error('uncaught', e));
process.on('unhandledRejection', (e) => console.error('unhandled', e));

// The big files (the two 15 MB effects wasm) are compressed ONCE, a few seconds after the start, one at a time, off the event loop: the first person to open the effects does not wait for it.
setTimeout(async () => {
  const dir = path.join(PUBLIC, 'vendor', 'mediapipe', 'wasm');
  try { for (const f of fs.readdirSync(dir)) { if (!f.endsWith('.wasm')) continue; const file = path.join(dir, f), st = fs.statSync(file); await gzipOf(file + etagOf(st, '.wasm', false), await fs.promises.readFile(file), 6); } } catch { /* the first request does it */ }
}, 3000).unref();
minifyAll().catch(() => {}).then(() => setTimeout(() => { // (after the scripts are minified: the brotli copies must be made from what is served) warm the brotli copies of the page's own files by asking for them (a request with "br" starts the background job)
  const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'vendor' && e.name !== 'models' && e.name !== 'fonts' && e.name !== 'img') walk(f); } else if (/\.(html|js|css|svg|webmanifest)$/.test(e.name)) files.push('/' + path.relative(PUBLIC, f).split(path.sep).join('/')); } };
  try { walk(PUBLIC); } catch { return; } for (const u of files) http.get({ host: '127.0.0.1', port: PORT, path: u, headers: { 'accept-encoding': 'br' } }, (r) => r.resume()).on('error', () => {});
}, 300).unref());
wss.on('error', () => {}); /* (without a listener of its own the socket server throws first, and the line below is never reached) */ server.on('error', (e) => { console.error('cannot listen:', e.message); process.exit(1); }); // (a server that hears nobody must not stay: the host starts a new one)
server.listen(PORT, () => {
  console.log(`Glass listening on :${PORT} (build ${BUILD})`);
  // Things the owner would otherwise only find out in the middle of a lesson. Names only, never values.
  if (!process.env.CF_TURN_KEY_ID || !process.env.CF_TURN_API_TOKEN) console.warn('WARNING: CF_TURN_KEY_ID / CF_TURN_API_TOKEN are not set: no relay (TURN) server, people on strict networks (some mobile networks, offices) will not connect.');
  if (!SFU_ON) console.warn('WARNING: CF_SFU_APP_ID / CF_SFU_APP_SECRET are not set: calls of 4 or more people stay direct (mesh), which is heavy for everybody. Set them to use the group server.');
  if (!TOMB_FILE) console.warn('WARNING: TOMB_FILE is not set: room protection (password, lock, bans) is forgotten at every restart or deploy. Mount a volume and set TOMB_FILE=/data/glass-protect.json.');
  else try { fs.accessSync(path.dirname(TOMB_FILE), fs.constants.W_OK); } catch { console.warn('WARNING: TOMB_FILE points into a folder that is not writable: ' + path.dirname(TOMB_FILE)); }
  if (!ADMIN_TOKEN) console.warn('NOTE: ADMIN_TOKEN is not set (16+ characters): the drawing kill switch /admin/annot is off.');
  let dn = false; try { dn = fs.readdirSync(path.join(PUBLIC, 'vendor', 'denoise')).some((f) => f.endsWith('.wasm')); } catch { /* missing folder */ }
  if (!dn) console.warn('WARNING: public/vendor/denoise has no .wasm: noise suppression is missing (the postinstall step "scripts/vendor.mjs" failed?).');
});
