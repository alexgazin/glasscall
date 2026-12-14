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
const peerIndex = new Map(); // peerId -> roomId (who may call the SFU proxy)
const sfuBuckets = new Map();
const SFU_ROUTES = [['POST', /^\/sessions\/new$/], ['POST', /^\/sessions\/[A-Za-z0-9]{16,64}\/tracks\/new$/], ['PUT', /^\/sessions\/[A-Za-z0-9]{16,64}\/renegotiate$/], ['PUT', /^\/sessions\/[A-Za-z0-9]{16,64}\/tracks\/close$/]];
async function sfuProxy(req, res, url, headers) {
  const out = (code, obj) => { res.writeHead(code, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  if (!SFU_ON) return out(503, { error: 'sfu disabled' });
  const pid = String(req.headers['x-peer'] || ''); const room = rooms.get(peerIndex.get(pid));
  if (!room || !room.sfu) return out(403, { error: 'not in an SFU room' });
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
      method: 'POST', headers: { Authorization: `Bearer ${CF_TURN_API_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 86400 }) });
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
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), screen-wake-lock=(self)',
  };
  if (url.pathname === '/healthz') { res.writeHead(200, headers); return res.end('ok'); }
  if (url.pathname.startsWith('/api/sfu/')) return sfuProxy(req, res, url, headers);
  if (url.pathname === '/api/ice') {
    res.writeHead(200, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ iceServers: await iceServers(), maxPeers: MAX_PEERS, sfu: SFU_ON }));
  }
  // /r/<room> -> app shell
  let rel = url.pathname.startsWith('/r/') || url.pathname === '/' ? '/index.html' : url.pathname;
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, headers); return res.end('Not found'); }
    const ext = path.extname(file);
    const h = { ...headers, 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': ext === '.html' || ext === '.webmanifest' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=86400' };
    if (['.html', '.js', '.mjs', '.css', '.svg', '.json', '.webmanifest'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      const key = file + data.length; let z = gz.get(key); if (!z) { z = zlib.gzipSync(data, { level: 9 }); gz.set(key, z); }
      res.writeHead(200, { ...h, 'content-encoding': 'gzip', vary: 'Accept-Encoding' }); return res.end(z);
    }
    res.writeHead(200, h);
    res.end(data);
  });
});

// ---- Signaling ----
// room = { peers: Map(id -> {ws, name}), host, hash, salt, allowed:Set|null, locked }
const rooms = new Map();
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
const cleanRoom = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48);
const hashPass = (pass, salt) => crypto.scryptSync(String(pass), salt, 32);
const passOk = (room, pass) => { try { return crypto.timingSafeEqual(hashPass(pass || '', room.salt), room.hash); } catch { return false; } };
const info = (room) => ({ type: 'room-info', locked: room.locked, hasPass: !!room.hash, restricted: !!room.allowed });
const broadcast = (room, msg, except) => { for (const [id, p] of room.peers) if (id !== except) send(p.ws, msg); };
const EMOJI_RE = /^[\p{Extended_Pictographic}‍️⃣]{1,12}$/u;

wss.on('connection', (ws) => {
  ws.isAlive = true; ws.tries = 0; ws.tokens = 20; ws.lastRefill = Date.now();
  ws.on('pong', () => (ws.isAlive = true));
  let roomId = null, peerId = null;

  const leave = () => {
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (room && room.peers.get(peerId)?.ws === ws) {
      room.peers.delete(peerId); peerIndex.delete(peerId);
      broadcast(room, { type: 'peer-left', id: peerId });
      if (!room.peers.size) rooms.delete(roomId);
      else if (room.host === peerId) { room.host = room.peers.keys().next().value; broadcast(room, { type: 'host', id: room.host }); }
    }
    roomId = peerId = null;
  };

  ws.on('message', (raw) => {
    const nowT = Date.now(); ws.tokens = Math.min(20, ws.tokens + (nowT - ws.lastRefill) / 100); ws.lastRefill = nowT;
    if (ws.tokens < 1) return; ws.tokens -= 1; // flood guard
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.type === 'join') {
      if (roomId) return;
      const id = cleanRoom(m.room); const pid = String(m.id || '').slice(0, 36); const name = String(m.name || 'Guest').slice(0, 40);
      if (!id || !pid) return;
      let room = rooms.get(id); const fresh = !room;
      if (fresh) {
        room = { peers: new Map(), host: pid, hash: null, salt: crypto.randomBytes(16), allowed: null, locked: false, sfu: false, sfuBroken: false };
        if (m.pass) room.hash = hashPass(m.pass, room.salt);
      } else {
        const existing = room.peers.get(pid); const isRejoin = existing && existing.ws !== ws;
        if (!isRejoin) {
          if (room.locked) return send(ws, { type: 'denied', reason: 'locked' });
          if (room.allowed && !room.allowed.has(name.toLowerCase())) return send(ws, { type: 'denied', reason: 'not-allowed' });
        }
        if (room.hash && !passOk(room, m.pass)) {
          if (++ws.tries > 6) { send(ws, { type: 'denied', reason: 'too-many' }); return ws.close(); }
          return send(ws, { type: 'need-pass', bad: !!m.pass });
        }
        if (isRejoin) { try { existing.ws.close(); } catch {} room.peers.delete(pid); broadcast(room, { type: 'peer-left', id: pid }); }
      }
      if (room.peers.size >= (room.sfu ? MAX_PEERS_SFU : MAX_PEERS)) return send(ws, { type: 'full', max: room.sfu ? MAX_PEERS_SFU : MAX_PEERS });
      const peers = [...room.peers].map(([pid2, p]) => ({ id: pid2, name: p.name, sfu: p.sfu || null }));
      room.peers.set(pid, { ws, name }); rooms.set(id, room); roomId = id; peerId = pid;
      if (!room.peers.has(room.host)) room.host = pid;
      peerIndex.set(pid, id);
      const flip = SFU_ON && !room.sfu && !room.sfuBroken && room.peers.size >= SFU_AT; if (flip) room.sfu = true; // big room -> SFU
      send(ws, { type: 'joined', peers, host: room.host, sfu: room.sfu }); send(ws, info(room));
      broadcast(room, { type: 'peer-joined', id: pid, name }, pid);
      if (flip) broadcast(room, { type: 'sfu-mode', on: true }, pid);
    } else if (!roomId) return;
    else {
      const room = rooms.get(roomId); if (!room) return;
      if (m.type === 'signal') { const target = room.peers.get(m.to); if (target) send(target.ws, { type: 'signal', from: peerId, data: m.data }); }
      else if (m.type === 'meta') {
        const me = room.peers.get(peerId); if (!me) return; if (m.name) me.name = String(m.name).slice(0, 40);
        broadcast(room, { type: 'meta', from: peerId, name: me.name, state: m.state }, peerId);
      } else if (m.type === 'chat') {
        const text = String(m.text || '').trim().slice(0, 1000); if (!text) return;
        broadcast(room, { type: 'chat', from: peerId, name: room.peers.get(peerId).name, text, ts: Date.now() });
      } else if (m.type === 'react') {
        const e = String(m.emoji || ''); if (EMOJI_RE.test(e)) broadcast(room, { type: 'react', from: peerId, emoji: e });
      } else if (m.type === 'sfu-publish' && room.sfu) { // this peer's SFU session + track names, for everyone to pull
        const me = room.peers.get(peerId); const sid = String(m.sessionId || '').slice(0, 64); if (!me || !/^[A-Za-z0-9]{16,64}$/.test(sid)) return;
        me.sfu = { sessionId: sid, tracks: { mic: 'mic', cam: 'cam', share: 'share' } }; broadcast(room, { type: 'sfu-peer', id: peerId, ...me.sfu }, peerId);
      } else if (m.type === 'sfu-fail' && room.sfu) { // someone cannot reach the SFU (e.g. UDP blocked): fall back to direct connections for the room
        room.sfu = false; room.sfuBroken = true; for (const p of room.peers.values()) p.sfu = null; broadcast(room, { type: 'sfu-mode', on: false });
      } else if (m.type === 'protect' && room.host === peerId) { // host-only: password, name allow-list, lock
        if ('pass' in m) { room.hash = m.pass ? hashPass(m.pass, room.salt) : null; }
        if ('allowed' in m) { const list = (m.allowed || []).map((n) => String(n).trim().toLowerCase()).filter(Boolean).slice(0, 50); room.allowed = list.length ? new Set(list) : null; }
        if ('locked' in m) room.locked = !!m.locked;
        broadcast(room, info(room)); send(ws, { type: 'protect-state', allowed: room.allowed ? [...room.allowed] : [] });
      }
    }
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

server.listen(PORT, () => console.log(`Glass listening on :${PORT}`));
