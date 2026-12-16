// Glass — signaling + static server. Media never touches this server (peer-to-peer WebRTC).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, 'public');
const PORT = process.env.PORT || 3000;
const MAX_PEERS = Number(process.env.MAX_PEERS || 8);
// Cloudflare Realtime SFU: used automatically for bigger rooms (media goes up once, the SFU fans it out). Secret stays on the server.
const { CF_SFU_APP_ID, CF_SFU_APP_SECRET } = process.env;
const SFU_ON = !!(CF_SFU_APP_ID && CF_SFU_APP_SECRET);
const SFU_AT = Number(process.env.SFU_AT || 4); // room switches to SFU when this many people are in it
const MAX_PEERS_SFU = Number(process.env.MAX_PEERS_SFU || 16);
const peerIndex = new Map(); // secret peer token -> roomId (who may call the SFU proxy)
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '?').split(',')[0].trim();
const rl = new Map(); // tiny per-key sliding counters (IP+purpose)
function rateOk(ip, what, max, windowMs) { const k = ip + '|' + what, now = Date.now(); let e = rl.get(k); if (!e || now - e.t > windowMs) e = { t: now, n: 0 }; e.n++; rl.set(k, e); return e.n <= max; }
setInterval(() => { const now = Date.now(); for (const [k, e] of rl) if (now - e.t > 600000) rl.delete(k); for (const [k, b] of sfuBuckets) if (now - b.t > 600000) sfuBuckets.delete(k); }, 60000).unref();
const sfuBuckets = new Map();
const SFU_ROUTES = [['POST', /^\/sessions\/new$/], ['POST', /^\/sessions\/[A-Za-z0-9]{16,64}\/tracks\/new$/], ['PUT', /^\/sessions\/[A-Za-z0-9]{16,64}\/renegotiate$/], ['PUT', /^\/sessions\/[A-Za-z0-9]{16,64}\/tracks\/close$/], ['PUT', /^\/sessions\/[A-Za-z0-9]{16,64}\/tracks\/update$/]];
async function sfuProxy(req, res, url, headers) {
  const out = (code, obj) => { res.writeHead(code, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  if (!SFU_ON) return out(503, { error: 'sfu disabled' });
  const pid = String(req.headers['x-peer'] || '').slice(0, 64); const room = rooms.get(peerIndex.get(pid)); // x-peer = the peer's SECRET token (not its public id)
  if (!room || !room.sfu) return out(403, { error: 'not in an SFU room' });
  const rb = (room.sfuBucket ||= { n: 120, t: Date.now() }); rb.n = Math.min(120, rb.n + (Date.now() - rb.t) / 125); rb.t = Date.now(); if (rb.n < 1) return out(429, { error: 'room is too busy' }); rb.n -= 1;
  const b = sfuBuckets.get(pid) || { n: 40, t: Date.now() }; b.n = Math.min(40, b.n + (Date.now() - b.t) / 250); b.t = Date.now(); sfuBuckets.set(pid, b); if (b.n < 1) return out(429, { error: 'slow down' }); b.n -= 1;
  const sub = url.pathname.slice('/api/sfu'.length);
  if (!SFU_ROUTES.some(([m, re]) => m === req.method && re.test(sub))) return out(404, { error: 'not found' });
  let body = ''; for await (const c of req) { body += c; if (body.length > 131072) return out(413, { error: 'too large' }); }
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/apps/${CF_SFU_APP_ID}${sub}`, { method: req.method, headers: { Authorization: `Bearer ${CF_SFU_APP_SECRET}`, 'content-type': 'application/json' }, body: body || undefined });
    const text = await r.text(); res.writeHead(r.status, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(text);
  } catch (e) { out(502, { error: 'upstream' }); }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.mjs': 'text/javascript; charset=utf-8', '.task': 'application/octet-stream', '.tflite': 'application/octet-stream',
};

// ---- ICE servers. STUN always; TURN if configured (needed for ~10% of strict networks) ----
let cfCache = { at: 0, val: null };
async function cloudflareTurn() { // Cloudflare Realtime TURN: short-lived credentials, cached 30 min
  const { CF_TURN_KEY_ID, CF_TURN_API_TOKEN } = process.env;
  if (!CF_TURN_KEY_ID || !CF_TURN_API_TOKEN) return null;
  if (cfCache.val && Date.now() - cfCache.at < 30 * 60e3) return cfCache.val;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${CF_TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${CF_TURN_API_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 7200 }) });
    if (!r.ok) { console.warn('cloudflare turn', r.status); return cfCache.val; }
    // keep only TURN entries (we add our own STUN); drop port-53 URLs that browsers block
    const j = await r.json(); const turn = (j.iceServers || []).filter((x) => x.username).map((x) => ({ ...x, urls: [].concat(x.urls).filter((u) => !u.includes(':53')) }));
    cfCache = { at: Date.now(), val: turn }; return turn;
  } catch (e) { console.warn('cloudflare turn', e.message); return cfCache.val; }
}

async function iceServers() {
  const list = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  const { TURN_URLS, TURN_USERNAME, TURN_CREDENTIAL, TURN_SECRET, METERED_DOMAIN, METERED_API_KEY } = process.env;
  if (TURN_URLS && TURN_SECRET) { // coturn use-auth-secret: time-limited HMAC credentials
    const username = String(Math.floor(Date.now() / 1000) + 6 * 3600);
    const credential = crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64');
    list.push({ urls: TURN_URLS.split(','), username, credential });
  } else if (TURN_URLS && TURN_USERNAME) {
    list.push({ urls: TURN_URLS.split(','), username: TURN_USERNAME, credential: TURN_CREDENTIAL });
  }
  const cf = await cloudflareTurn(); if (cf) list.push(...cf);
  if (METERED_DOMAIN && METERED_API_KEY) {
    try {
      const r = await fetch(`https://${METERED_DOMAIN}/api/v1/turn/credentials?apiKey=${METERED_API_KEY}`);
      if (r.ok) list.push(...(await r.json()));
    } catch { /* ignore, STUN still works */ }
  }
  return list;
}

const gz = new Map();
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; connect-src 'self' ws: wss:; worker-src 'self' blob:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'";
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': CSP,
  'Strict-Transport-Security': 'max-age=31536000', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), screen-wake-lock=(self)',
};
const etags = new Map();
const server = http.createServer(async (req, res) => {
  const headers = SEC_HEADERS;
  try {
    let url; try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400, headers); return res.end('Bad request'); }
    if (url.pathname === '/healthz') { res.writeHead(200, headers); return res.end('ok'); }
    if (url.pathname.startsWith('/api/sfu/')) return await sfuProxy(req, res, url, headers);
    if (url.pathname === '/api/ice') {
      if (!rateOk(ipOf(req), 'ice', 30, 60000)) { res.writeHead(429, headers); return res.end('slow down'); }
      res.writeHead(200, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ iceServers: await iceServers(), maxPeers: MAX_PEERS, sfu: SFU_ON }));
    }
    // /r/<room> -> app shell
    let rel; try { rel = url.pathname.startsWith('/r/') || url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname); } catch { res.writeHead(400, headers); return res.end('Bad request'); }
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403, headers); return res.end(); }
    fs.stat(file, (e1, st) => {
      if (e1 || !st.isFile()) { res.writeHead(404, headers); return res.end('Not found'); }
      const ext = path.extname(file); const tag = `W/"${st.size}-${Math.round(st.mtimeMs)}"`; // revalidate cheaply instead of re-downloading
      const h = { ...headers, 'content-type': MIME[ext] || 'application/octet-stream', etag: tag, 'cache-control': ['.html', '.webmanifest', '.js', '.css', '.mjs'].includes(ext) ? 'no-cache' : 'public, max-age=86400' };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404, headers); return res.end('Not found'); }
        if (['.html', '.js', '.mjs', '.css', '.svg', '.json', '.webmanifest', '.wasm'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
          const key = file + tag; let z = gz.get(key); if (!z) { z = zlib.gzipSync(data, { level: ext === '.wasm' ? 6 : 9 }); gz.set(key, z); }
          res.writeHead(200, { ...h, 'content-encoding': 'gzip', vary: 'Accept-Encoding' }); return res.end(z);
        }
        res.writeHead(200, h); res.end(data);
      });
    });
  } catch (e) { console.warn('http', e.message); try { res.writeHead(500, headers); res.end('error'); } catch {} }
});

// ---- Signaling ----
// room = { peers: Map(id -> {ws, name, token, sfu, gone, graceT}), host, hash, salt, allowed:Set|null, locked, sfu, sfuBroken }
const rooms = new Map();
const GRACE_MS = 8000; // a dropped socket keeps its seat this long, so a Wi-Fi hiccup does not rebuild everybody's media
const wss = new WebSocketServer({
  server, path: '/ws', maxPayload: 32 * 1024,
  verifyClient: ({ origin, req }) => { if (!origin) return true; try { return new URL(origin).host === req.headers.host; } catch { return false; } }, // no cross-site WebSocket hijacking
});
const send = (ws, msg) => ws && ws.readyState === 1 && ws.send(JSON.stringify(msg));
const cleanRoom = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48);
const hashPass = (pass, salt) => crypto.scryptSync(String(pass).slice(0, 128), salt, 32);
const passOk = (room, pass) => { try { return crypto.timingSafeEqual(hashPass(pass || '', room.salt), room.hash); } catch { return false; } };
const info = (room) => ({ type: 'room-info', locked: room.locked, hasPass: !!room.hash, restricted: !!room.allowed, approve: !!room.approve });
const broadcast = (room, msg, except) => { for (const [id, p] of room.peers) if (id !== except && !p.gone) send(p.ws, msg); };
const EMOJI_RE = /^[\p{Extended_Pictographic}‍️⃣]{1,12}$/u;
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const nums = (a, n) => (Array.isArray(a) && a.length >= 2 && a.length <= n && a.every((x) => typeof x === 'number' && Number.isFinite(x)) ? a.map((x) => Math.round(x)) : null);
function cleanState(s) { // peers relay each other's state: only booleans and small numeric arrays get through (it is rendered in the UI)
  const o = {}; if (!isObj(s)) return o;
  for (const k of ['mic', 'cam', 'sharing', 'hand', 'rec']) if (typeof s[k] === 'boolean') o[k] = s[k];
  const cr = nums(s.camRes, 3); if (cr) o.camRes = cr;
  if (Array.isArray(s.out) && s.out.length === 3 && typeof s.out[0] === 'number' && typeof s.out[1] === 'number' && ['none', 'cpu', 'bandwidth', 'other', 'net'].includes(s.out[2])) o.out = [Math.round(s.out[0]), Math.round(s.out[1]), s.out[2]];
  return o;
}

function removePeer(roomId, pid) { // final removal (explicit 'bye' or grace period over)
  const room = rooms.get(roomId); const p = room?.peers.get(pid); if (!room || !p) return;
  clearTimeout(p.graceT); room.peers.delete(pid); peerIndex.delete(p.token); sfuBuckets.delete(p.token);
  broadcast(room, { type: 'peer-left', id: pid });
  if (!room.peers.size) rooms.delete(roomId);
  else if (room.host === pid) { room.host = room.peers.keys().next().value; broadcast(room, { type: 'host', id: room.host }); const nh = room.peers.get(room.host); for (const [kid, k] of room.pending || []) send(nh?.ws, { type: 'knock', id: kid, name: k.name }); }
}

wss.on('connection', (ws, req) => {
  ws.isAlive = true; ws.tokens = 20; ws.lastRefill = Date.now(); const ip = ipOf(req);
  ws.on('pong', () => (ws.isAlive = true));
  let roomId = null, peerId = null;

  const leave = () => { // socket gone: keep the seat for a moment instead of tearing the call down
    if (ws.pendingRoom) { const r = rooms.get(ws.pendingRoom); if (r?.pending.get(ws.pendingPid)?.ws === ws) { r.pending.delete(ws.pendingPid); const h = r.peers.get(r.host); if (h && !h.gone) send(h.ws, { type: 'knock-cancel', id: ws.pendingPid }); } ws.pendingRoom = null; }
    if (!roomId) return; const room = rooms.get(roomId); const me = room?.peers.get(peerId); const rid = roomId, pid = peerId;
    if (me && me.ws === ws && !me.gone) { me.gone = true; me.graceT = setTimeout(() => removePeer(rid, pid), GRACE_MS); }
    roomId = peerId = null;
  };

  const handle = (m, approved = false) => { // `approved` comes only from the host's admit action, never from the wire
    if (m.type === 'join') {
      if (roomId) return;
      if (!rateOk(ip, 'join', 40, 60000)) return send(ws, { type: 'denied', reason: 'too-many' });
      const id = cleanRoom(m.room); const pid = String(m.id || '').slice(0, 36); const name = String(m.name || 'Guest').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) || 'Guest';
      const token = String(m.token || '').slice(0, 64); const pass = typeof m.pass === 'string' ? m.pass.slice(0, 128) : '';
      if (!id || !pid) return;
      let room = rooms.get(id); const fresh = !room;
      if (fresh) {
        room = { peers: new Map(), host: pid, hash: null, salt: crypto.randomBytes(16), allowed: null, locked: false, approve: false, pending: new Map(), sfu: false, sfuBroken: false };
        if (pass) room.hash = hashPass(pass, room.salt);
      }
      const existing = room.peers.get(pid); let trusted = false;
      if (existing) {
        if (!existing.token || existing.token !== token) return send(ws, { type: 'denied', reason: 'taken' }); // a peer id is not an identity: the secret token is
        trusted = true;
        if (m.resume) { // the same browser tab reconnecting with its media connections intact: silent takeover, nobody else notices
          clearTimeout(existing.graceT); try { if (existing.ws && existing.ws !== ws) existing.ws.close(); } catch {}
          existing.ws = ws; existing.gone = false; roomId = id; peerId = pid;
          return send(ws, { type: 'joined', peers: [...room.peers].filter(([k]) => k !== pid).map(([k, p]) => ({ id: k, name: p.name, sfu: p.sfu || null, state: p.state || null })), host: room.host, sfu: room.sfu, token: existing.token, resumed: true }), send(ws, info(room));
        }
        try { existing.ws?.close(); } catch {} removePeer(id, pid); // a reload: drop the old seat, then join normally
        if (!rooms.has(id)) { room = { peers: new Map(), host: pid, hash: room.hash, salt: room.salt, allowed: room.allowed, locked: room.locked, approve: room.approve, pending: room.pending, sfu: false, sfuBroken: room.sfuBroken }; } else room = rooms.get(id);
      }
      if (!fresh && !trusted) {
        if (room.locked) return send(ws, { type: 'denied', reason: 'locked' });
        if (room.allowed && !room.allowed.has(name.toLowerCase())) return send(ws, { type: 'denied', reason: 'not-allowed' });
      }
      if (!fresh && room.hash) {
        if (!rateOk(ip, 'pass', 10, 600000)) return send(ws, { type: 'denied', reason: 'too-many' }); // brute-force brake per IP
        if (!passOk(room, pass)) return send(ws, { type: 'need-pass', bad: !!pass });
      }
      if (!fresh && !trusted && room.approve && !approved) { // waiting room: the host decides
        const host = room.peers.get(room.host); if (!host || host.gone) return send(ws, { type: 'denied', reason: 'locked' });
        if (room.pending.size >= 10) return send(ws, { type: 'denied', reason: 'too-many' });
        room.pending.set(pid, { ws, m: { ...m, pass }, name }); ws.pendingRoom = id; ws.pendingPid = pid; ws.joinNow = (mm) => handle(mm, true);
        send(ws, { type: 'waiting' }); send(host.ws, { type: 'knock', id: pid, name }); return;
      }
      if (room.peers.size >= (room.sfu ? MAX_PEERS_SFU : MAX_PEERS)) return send(ws, { type: 'full', max: room.sfu ? MAX_PEERS_SFU : MAX_PEERS });
      if (rooms.size >= 500 && !rooms.has(id)) return send(ws, { type: 'denied', reason: 'too-many' });
      ws.pendingRoom = null;
      const peers = [...room.peers].map(([pid2, p]) => ({ id: pid2, name: p.name, sfu: p.sfu || null, state: p.state || null }));
      const newToken = crypto.randomBytes(18).toString('hex');
      room.peers.set(pid, { ws, name, token: newToken, sfu: null, state: null, gone: false }); rooms.set(id, room); roomId = id; peerId = pid; peerIndex.set(newToken, id);
      if (!room.peers.has(room.host)) room.host = pid;
      const flip = SFU_ON && !room.sfu && !room.sfuBroken && room.peers.size >= SFU_AT; if (flip) room.sfu = true; // big room -> SFU
      send(ws, { type: 'joined', peers, host: room.host, sfu: room.sfu, token: newToken }); send(ws, info(room));
      broadcast(room, { type: 'peer-joined', id: pid, name }, pid);
      if (flip) broadcast(room, { type: 'sfu-mode', on: true }, pid);
      return;
    }
    if (!roomId) return;
    const room = rooms.get(roomId); const me = room?.peers.get(peerId); if (!room || !me) return;
    if (m.type === 'signal') { const target = room.peers.get(m.to); if (target && !target.gone && isObj(m.data)) send(target.ws, { type: 'signal', from: peerId, data: m.data }); }
    else if (m.type === 'meta') {
      if (typeof m.name === 'string' && m.name.trim()) me.name = m.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) || me.name;
      me.state = cleanState(m.state); broadcast(room, { type: 'meta', from: peerId, name: me.name, state: me.state }, peerId);
    } else if (m.type === 'chat') {
      const text = String(m.text || '').trim().slice(0, 1000); if (!text) return;
      broadcast(room, { type: 'chat', from: peerId, name: me.name, text, ts: Date.now() });
    } else if (m.type === 'react') {
      const e = String(m.emoji || ''); if (EMOJI_RE.test(e)) broadcast(room, { type: 'react', from: peerId, emoji: e });
    } else if (m.type === 'sfu-publish' && room.sfu) { // this peer's SFU session + track names, for everyone to pull
      const sid = String(m.sessionId || '').slice(0, 64); if (!/^[A-Za-z0-9]{16,64}$/.test(sid)) return;
      me.sfu = { sessionId: sid, tracks: { mic: 'mic', cam: 'cam', share: 'share' } }; broadcast(room, { type: 'sfu-peer', id: peerId, ...me.sfu }, peerId);
    } else if (m.type === 'sfu-fail' && room.sfu) { // someone cannot reach the SFU (e.g. UDP blocked): fall back to direct connections for the room
      room.sfu = false; room.sfuBroken = true; for (const p of room.peers.values()) p.sfu = null; broadcast(room, { type: 'sfu-mode', on: false });
    } else if (m.type === 'cap') { // live captions: only the speaker's own words, short and clean
      const text = String(m.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 220); if (text) broadcast(room, { type: 'cap', from: peerId, name: me.name, text, final: !!m.final }, peerId);
    } else if (m.type === 'snap') { // someone took a snapshot of target's video: tell the target (FaceTime does too)
      const t = room.peers.get(String(m.target || '')); if (t && !t.gone && t !== me) send(t.ws, { type: 'snap', from: peerId, name: me.name });
    } else if (m.type === 'admit' && room.host === peerId) { // host answers a knock
      const pend = room.pending.get(String(m.id || '')); if (!pend) return; room.pending.delete(String(m.id));
      if (m.ok === true && pend.ws.readyState === 1) pend.ws.joinNow(pend.m); else send(pend.ws, { type: 'denied', reason: 'rejected' });
    } else if (m.type === 'bye') { removePeer(roomId, peerId); roomId = peerId = null; }
    else if (m.type === 'protect' && room.host === peerId) { // host-only: password, name allow-list, lock
      if ('pass' in m) { room.hash = typeof m.pass === 'string' && m.pass ? hashPass(m.pass.slice(0, 128), room.salt) : null; }
      if ('allowed' in m) { const list = (Array.isArray(m.allowed) ? m.allowed : []).map((n) => String(n).trim().toLowerCase()).filter(Boolean).slice(0, 50); room.allowed = list.length ? new Set(list) : null; }
      if ('locked' in m) room.locked = !!m.locked;
      if ('approve' in m) room.approve = !!m.approve;
      broadcast(room, info(room)); send(ws, { type: 'protect-state', allowed: room.allowed ? [...room.allowed] : [] });
    }
  };

  ws.on('message', (raw) => {
    const nowT = Date.now(); ws.tokens = Math.min(20, ws.tokens + (nowT - ws.lastRefill) / 100); ws.lastRefill = nowT;
    if (ws.tokens < 1) return; ws.tokens -= 1; // flood guard
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!isObj(m) || typeof m.type !== 'string') return;
    try { handle(m); } catch (e) { console.warn('ws message', m.type, e.message); } // a malformed message must never take the server down
  });
  ws.on('close', leave);
  ws.on('error', leave);
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 25000);
process.on('uncaughtException', (e) => console.error('uncaught', e));
process.on('unhandledRejection', (e) => console.error('unhandled', e));

server.listen(PORT, () => console.log(`Glass listening on :${PORT}`));
