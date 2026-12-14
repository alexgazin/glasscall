// Glass — signaling + static server. Media never touches this server (peer-to-peer WebRTC).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, 'public');
const PORT = process.env.PORT || 3000;
const MAX_PEERS = Number(process.env.MAX_PEERS || 8);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), screen-wake-lock=(self)',
  };
  if (url.pathname === '/healthz') { res.writeHead(200, headers); return res.end('ok'); }
  if (url.pathname === '/api/ice') {
    res.writeHead(200, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ iceServers: await iceServers(), maxPeers: MAX_PEERS }));
  }
  // /r/<room> -> app shell
  let rel = url.pathname.startsWith('/r/') || url.pathname === '/' ? '/index.html' : url.pathname;
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, headers); return res.end('Not found'); }
    const ext = path.extname(file);
    res.writeHead(200, {
      ...headers, 'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' || ext === '.webmanifest' ? 'no-cache' : 'public, max-age=300',
    });
    res.end(data);
  });
});

// ---- Signaling ----
const rooms = new Map(); // roomId -> Map(peerId -> {ws, name})
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
const cleanRoom = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48);

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));
  let roomId = null, peerId = null;

  const leave = () => {
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (room) {
      room.delete(peerId);
      for (const p of room.values()) send(p.ws, { type: 'peer-left', id: peerId });
      if (!room.size) rooms.delete(roomId);
    }
    roomId = peerId = null;
  };

  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.type === 'join') {
      if (roomId) return;
      const id = cleanRoom(m.room); const pid = String(m.id || '').slice(0, 36);
      if (!id || !pid) return;
      const room = rooms.get(id) || new Map();
      const existing = room.get(pid);
      if (existing && existing.ws !== ws) { // reconnect of the same peer: replace old socket
        try { existing.ws.close(); } catch {}
        room.delete(pid);
        for (const p of room.values()) send(p.ws, { type: 'peer-left', id: pid });
      }
      if (room.size >= MAX_PEERS) return send(ws, { type: 'full', max: MAX_PEERS });
      const peers = [...room].map(([pid2, p]) => ({ id: pid2, name: p.name }));
      room.set(pid, { ws, name: String(m.name || 'Guest').slice(0, 40) });
      rooms.set(id, room); roomId = id; peerId = pid;
      send(ws, { type: 'joined', peers });
      for (const [pid2, p] of room) if (pid2 !== pid) send(p.ws, { type: 'peer-joined', id: pid, name: room.get(pid).name });
    } else if (m.type === 'signal' && roomId) {
      const target = rooms.get(roomId)?.get(m.to);
      if (target) send(target.ws, { type: 'signal', from: peerId, data: m.data });
    } else if (m.type === 'meta' && roomId) { // name / state broadcast
      const room = rooms.get(roomId);
      const me = room?.get(peerId); if (!me) return;
      if (m.name) me.name = String(m.name).slice(0, 40);
      for (const [pid2, p] of room) if (pid2 !== peerId) send(p.ws, { type: 'meta', from: peerId, name: me.name, state: m.state });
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
