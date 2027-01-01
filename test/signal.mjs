// Signalling and connection resilience: a lost socket, a stalled socket, a network blackout, a failed credentials request or a long absence must never end a call that could go on.
//   node test/signal.mjs                 -> everything
//   node test/signal.mjs server ghost    -> only these parts (server ice restart gap ghost lock stall icefetch blackout reset oldclient sdp flip)
// The 'blackout' part drops ALL loopback UDP for a few seconds (needs root + iptables, skipped otherwise): never run it next to another test.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs'; import WebSocket from 'ws';
import { oldAmbient } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const only = process.argv.slice(2); const want = (n) => !only.length || only.includes(n);
const PORT = +process.env.PORT || 3181, PORT_RAW = PORT + 1, PORT_SFU = PORT + 2; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TURN = { TURN_URLS: 'turn:192.0.2.1:3478,turn:192.0.2.1:80?transport=tcp', TURN_USERNAME: 'u', TURN_CREDENTIAL: 'p' }; // unroutable test address: a relay that is configured but never answers
const servers = [spawn('node', ['server.js'], { env: { ...process.env, PORT, ...TURN }, stdio: 'ignore' }), spawn('node', ['server.js'], { env: { ...process.env, PORT: PORT_RAW, GRACE_MS: 9000, MAX_PEERS: 3 }, stdio: 'ignore' }),
  spawn('node', ['server.js'], { env: { ...process.env, PORT: PORT_SFU, CF_SFU_APP_ID: 'x'.repeat(32), CF_SFU_APP_SECRET: 'y'.repeat(32), SFU_AT: '3' }, stdio: 'ignore' })];
await wait(900);
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const udp = { on() { sh('iptables -I INPUT -i lo -p udp -j DROP'); }, off() { for (let i = 0; i < 3; i++) try { sh('iptables -D INPUT -i lo -p udp -j DROP'); } catch { break; } } };

// ---------- raw WebSocket helpers (server protocol, no browser) ----------
const conn = (port = PORT_RAW) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${port}/ws`); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => res(w)); w.on('error', rej); });
const J = (w, o) => w.send(JSON.stringify(o)); const all = (w, t) => w.msgs.filter((m) => m.type === t); const last = (w, t) => all(w, t).pop();
const join = async (room, id, extra = {}, port = PORT_RAW) => { const w = await conn(port); J(w, { type: 'join', room, id, name: id, v: 2, ...extra }); await wait(250); return w; };

async function serverPart() {
  console.log('--- server protocol');
  // heartbeat before join
  const lone = await conn(); J(lone, { type: 'ping' }); await wait(150); check(!!last(lone, 'pong'), 'app-level ping is answered even before join'); lone.close();
  // roster carries seat number / protocol level; signals for a peer whose socket is gone are queued and handed over on resume
  const a = await join('q1', 'a'), b = await join('q1', 'b'); const tokB = last(b, 'joined').token;
  check(last(b, 'joined').peers[0].n === 1 && last(b, 'joined').peers[0].v === 2 && last(a, 'peer-joined').n === 2, 'roster and peer-joined carry seat number and protocol level');
  b.terminate(); await wait(300);
  J(a, { type: 'signal', to: 'b', data: { description: { type: 'offer', sdp: 'first' } } }); for (let i = 0; i < 5; i++) J(a, { type: 'signal', to: 'b', data: { candidate: { candidate: 'c' + i } } });
  J(a, { type: 'signal', to: 'b', data: { description: { type: 'offer', sdp: 'second' } } }); await wait(2600);
  check(all(a, 'peer-away').length === 1 && !last(a, 'peer-left'), 'others are told "away" after ~2.5 s, the seat stays');
  const b2 = await join('q1', 'b', { token: tokB, resume: true }); await wait(200);
  const got = b2.msgs.map((m) => (m.type === 'signal' ? (m.data.description ? 'desc:' + m.data.description.sdp : 'cand') : m.type));
  check(got[0] === 'joined' && last(b2, 'joined').resumed === true && got.filter((x) => x === 'cand').length === 5 && got.includes('desc:second') && !got.includes('desc:first'), 'resume hands over the queued signals: candidates + only the newest description (' + got.join(',') + ')');
  check(all(a, 'peer-back').length === 1, 'others are told "back"');
  // flood guard: a join burst keeps every description, chat spam is still cut
  a.msgs.length = 0; b2.msgs.length = 0; const sdp = 'v=0\r\n' + 'a=x'.repeat(2500);
  for (let i = 0; i < 300; i++) J(a, { type: 'signal', to: 'b', data: i % 25 === 0 ? { description: { type: 'offer', sdp }, seq: i } : { candidate: { candidate: 'candidate:1 1 udp 2122260223 192.168.1.' + i + ' 54321 typ host' }, seq: i } });
  await wait(700); const sig = all(b2, 'signal'); const descs = sig.filter((m) => m.data.description).length;
  check(descs === 12 && sig.length >= 250, `a burst of 300 signals with 12 descriptions (8 KB each): ${descs}/12 descriptions and ${sig.length - descs}/288 candidates delivered`);
  await wait(1500); a.msgs.length = 0; b2.msgs.length = 0; for (let i = 0; i < 60; i++) J(a, { type: 'chat', text: 'x' + i }); await wait(400);
  check(all(b2, 'chat').length <= 25 && all(b2, 'chat').length >= 15, `other message types keep the strict limit (${all(b2, 'chat').length}/60 chat messages got through)`);
  // leaving without a socket: the HTTP beacon gives the seat up at once
  await wait(2500); a.msgs.length = 0; b2.terminate(); await wait(200); const r = await fetch(`http://localhost:${PORT_RAW}/api/bye`, { method: 'POST', body: tokB }); await wait(200);
  check(r.status === 204 && !!last(a, 'peer-left'), 'POST /api/bye with the secret token removes the seat immediately');
  check((await fetch(`http://localhost:${PORT_RAW}/api/bye`, { method: 'POST', body: 'f'.repeat(36) })).status === 204 && a.readyState === 1, 'an unknown token changes nothing');
  a.close();
  // locked room / waiting room / guest list: someone who was in the call may come back after the grace period
  const h = await join('lock1', 'host', { name: 'Host' }), g = await join('lock1', 'guest', { name: 'Anna' }); const tokG = last(g, 'joined').token;
  J(h, { type: 'protect', locked: true, approve: true, allowed: ['zed'] }); await wait(200); g.terminate(); await wait(5000);
  check(!last(h, 'peer-left') && !!last(h, 'peer-away'), '5 s after the socket died the guest still has the seat (away)'); await wait(5000);
  check(!!last(h, 'peer-left'), 'after the grace period (9 s in this test) the seat is removed');
  const s1 = await join('lock1', 'stranger', { name: 'Zed' }); check(last(s1, 'denied')?.reason === 'locked', 'a stranger is still refused by the lock');
  const s2 = await join('lock1', 'guest', { name: 'Anna', token: 'f'.repeat(36), resume: true }); check(last(s2, 'denied')?.reason === 'locked', 'the same peer id with a wrong token is a stranger');
  const g2 = await join('lock1', 'guest', { name: 'Anna', token: tokG, resume: true }); const jg = last(g2, 'joined');
  check(!!jg && !jg.resumed && !last(g2, 'waiting') && !!last(h, 'peer-joined'), 'the returning guest gets in with the old token: past the lock, the guest list and the waiting room');
  const g3 = await join('lock1', 'guest2', { name: 'Anna', token: tokG }); check(!last(g3, 'joined'), 'that token works once and only for its own peer id');
  for (const w of [h, s1, s2, g2, g3]) w.close(); await wait(300);
  // a host who is away: guests wait instead of being refused, and the role moves on when the host stays away
  const h2 = await join('wait1', 'host'), m2 = await join('wait1', 'mate'); const tokH = last(h2, 'joined').token; J(h2, { type: 'protect', approve: true }); await wait(200); h2.terminate(); await wait(400);
  const k = await join('wait1', 'knocker'); check(!!last(k, 'waiting') && !last(k, 'denied'), 'knocking while the host is away for a moment: waiting, not refused');
  const h3 = await join('wait1', 'host', { token: tokH, resume: true }); check(last(h3, 'knock')?.id === 'knocker', 'the host sees the knock when back'); h3.terminate(); await wait(8600);
  check(last(m2, 'host')?.id === 'mate' && !last(m2, 'knock'), 'host away for 8 s: the role moves to someone who is there, but the pending knock stays queued for the creator (changed on purpose, round 2: a stand-in cannot admit)');
  // a full room: a seat whose owner has been gone for a while goes to someone who is really there (MAX_PEERS=3 here)
  const f1 = await join('full1', 'p1'), f2 = await join('full1', 'p2'), f3 = await join('full1', 'p3'); f3.terminate(); await wait(600);
  const f4 = await join('full1', 'p4'); check(!!last(f4, 'full'), 'room full, a seat lost a moment ago is still kept'); f4.close(); await wait(8000);
  const f5 = await join('full1', 'p5'); check(!!last(f5, 'joined') && all(f1, 'peer-left').some((m) => m.id === 'p3'), 'gone for 8 s: the seat goes to the newcomer');
  // odd input on the new paths must not hurt the server
  J(f1, { type: 'signal', to: 'p3', data: { description: 5, reset: 'x', g: 'zz', restart: {} } }); J(f1, { type: 'signal', to: 'p2', data: { description: { type: 'offer', sdp: 7 } } }); J(f1, { type: 'ping', t: {} }); J(f1, { type: 'join', room: 'full1', id: 'p1', v: 'abc', resume: 'yes' });
  const odd = await conn(); J(odd, { type: 'join', room: 'odd1', id: 'o', v: 1e99, token: { a: 1 }, resume: 1 }); await fetch(`http://localhost:${PORT_RAW}/api/bye`, { method: 'POST', body: 'x'.repeat(5000) }).catch(() => {}); await fetch(`http://localhost:${PORT_RAW}/api/bye`, { method: 'POST' }).catch(() => {}); await wait(300);
  check((await fetch(`http://localhost:${PORT_RAW}/healthz`)).ok && !!last(odd, 'joined') && f1.readyState === 1, 'the server shrugs off malformed signals, pings, joins and beacons');
  for (const w of [m2, k, f1, f2, f5, odd]) w.close();
}

// ---------- ICE server list (the real code from server.js with a stubbed upstream) ----------
async function icePart() {
  console.log('--- ICE servers');
  const src = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8'); const code = src.slice(src.indexOf('const TURN_TTL'), src.indexOf('const gz = new Map();'));
  let calls = 0, mode = 'ok'; const env = { CF_TURN_KEY_ID: 'k', CF_TURN_API_TOKEN: 't' };
  const cf = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turn:turn.cloudflare.com:3478?transport=tcp', 'turn:turn.cloudflare.com:80?transport=tcp', 'turns:turn.cloudflare.com:5349?transport=tcp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'user', credential: 'cred' }] };
  const fakeFetch = (url, o) => { calls++; if (mode === 'hang') return new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(new Error('timeout')))); if (mode === 'fail') return Promise.resolve({ ok: false, status: 500 }); return wait(50).then(() => ({ ok: true, json: async () => cf, body: JSON.parse(o.body) })); };
  const mod = new Function('process', 'fetch', 'crypto', 'console', code + '; return { iceServers, upCache, trimTurn };')({ env }, fakeFetch, await import('node:crypto'), { warn() {} });
  const five = await Promise.all([1, 2, 3, 4, 5].map(() => mod.iceServers())); const urls = five[0].list.flatMap((s) => [].concat(s.urls));
  check(calls === 1, 'five simultaneous requests share one upstream call');
  check(JSON.stringify(five[0].list.slice(1)) === JSON.stringify([{ urls: ['turn:turn.cloudflare.com:3478', 'turns:turn.cloudflare.com:443'], username: 'user', credential: 'cred' }, { urls: ['turn:turn.cloudflare.com:80?transport=tcp'], username: 'user', credential: 'cred' }]), 'Cloudflare list is trimmed to UDP 3478 + TLS 443 without "?" plus TCP in an entry of its own: ' + urls.join(' '));
  check(!urls.some((u) => /:53(\?|$)/.test(u)) && five[0].ttl > 17000 && five[0].ttl <= 18000, `never port 53; credentials are valid for 5 h (ttl ${five[0].ttl})`);
  await mod.iceServers(); check(calls === 1, 'cached for the next request');
  mod.upCache['cloudflare turn'].at -= 11 * 60e3; mode = 'fail'; const stale = await mod.iceServers(); check(calls === 2 && stale.list.length === 3 && stale.ttl < 18000 - 600, 'upstream error after the cache ran out: the last good credentials are served, with their real remaining life');
  mode = 'hang'; const t0 = Date.now(); const hung = await mod.iceServers(); check(hung.list.length === 3 && Date.now() - t0 < 4000, `a hanging upstream is cut off after ${Date.now() - t0} ms and the last good value is served`);
  mod.upCache['cloudflare turn'].at -= 24 * 3600e3; mode = 'fail'; check((await mod.iceServers()).list.length === 1, 'credentials about to expire are not handed out any more (STUN only)');
  const one = (urls) => ({ urls, username: 'u', credential: 'c' }), mt = mod.trimTurn([{ urls: 'stun:stun.relay.example:80' }, one('turn:relay.example:80'), one('turn:relay.example:80?transport=tcp'), one('turn:relay.example:443'), one('turns:relay.example:443?transport=tcp')]);
  check(JSON.stringify(mt.map((x) => x.urls)) === '[["turn:relay.example:80","turns:relay.example:443"],["turn:relay.example:80?transport=tcp"]]' && mod.trimTurn(null).length === 0 && mod.trimTurn([{ urls: 5, username: 'u' }]).length === 0, 'a provider that sends one entry per URL is trimmed the same way; junk gives an empty list');
  const own = new Function('process', 'fetch', 'crypto', 'console', code + '; return { iceServers };')({ env: { TURN_URLS: 'turn:a.example:3478, turn:a.example:80?transport=tcp', TURN_SECRET: 's' } }, fakeFetch, await import('node:crypto'), { warn() {} });
  const o = await own.iceServers(); check(o.list.length === 3 && o.list[1].urls[0] === 'turn:a.example:3478' && o.list[2].urls[0].includes('?') && o.ttl === 18000 && Number(o.list[1].username) > Date.now() / 1000 + 17000, "an operator's own TURN: query URLs in a separate entry, HMAC credentials valid 5 h");
  const nobody = await fetch(`http://localhost:${PORT}/api/ice`); check(nobody.status === 403, '/api/ice refuses a request without a seat token');
  const seat = await new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`); w.on('message', (d) => { const m = JSON.parse(d); if (m.type === 'joined') res({ w, token: m.token }); }); w.on('open', () => w.send(JSON.stringify({ type: 'join', room: 'ice-live', id: 'iceman', name: 'I' }))); w.on('error', rej); });
  const live = await (await fetch(`http://localhost:${PORT}/api/ice`, { headers: { 'x-peer': seat.token } })).json(); seat.w.close(); check(Array.isArray(live.iceServers) && live.iceServers.length === 3 && 'ttl' in live && live.maxPeers === 8, '/api/ice answers with the list, an expiry field and maxPeers');
}

// ---------- browser helpers ----------
let browser;
const mk = async (name, room, { id, port = PORT, join = true, init, route, pause = 1200, noGift } = {}) => { // noGift: the relay list inside 'joined' is taken out, as when the server has none at hand (the page then asks /api/ice)
  const ctx = await browser.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1100, height: 760 } });
  if (noGift) await ctx.addInitScript(() => { window.__noGift = true; });
  await ctx.addInitScript((id) => {
    window.__noIdle = window.__robot = true; if (id && !sessionStorage.getItem('gc-id')) sessionStorage.setItem('gc-id', id);
    // every socket of the page is recorded; __net.down = no new socket ever opens (dead network); ws.__stall = an open socket that passes nothing (stalled TCP)
    window.__sock = []; window.__net = { down: false }; const OW = window.WebSocket;
    class W extends OW {
      constructor(...a) { super(...a); const probe = /netcheck\.js/.test(new Error().stack), rec = (this.__rec = { sent: [], recv: [], closed: false, probe }); window.__sock.push(rec); this.addEventListener('message', (e) => { if (this.__stall) return; try { const m = JSON.parse(e.data); rec.recv.push(m.type + (m.resumed ? ':resumed' : '')); } catch {} }); this.addEventListener('close', () => (rec.closed = true)); }
      close(...a) { this.__rec.closing = true; super.close(...a); }
      send(d) { if (this.__stall) return; try { const m = JSON.parse(d); if (m.type === 'join') for (const x of window.__sock) if (x.probe && !x.closed && !x.closing) window.__leak = (window.__leak || 0) + 1; this.__rec.sent.push(m.type === 'signal' ? 'signal:' + (m.data.description ? m.data.description.type : m.data.candidate ? 'cand' : m.data.reset ? 'reset' : m.data.fresh ? 'round' : '?') : m.type === 'join' ? 'join:' + !!m.resume : m.type); } catch {} super.send(d); }
      set onmessage(f) { super.onmessage = f ? (e) => { if (this.__stall) return; if (window.__noGift && e.data.includes('"ice":')) { const m = JSON.parse(e.data); delete m.ice; e = { data: JSON.stringify(m) }; } f.call(this, e); } : null; } get onmessage() { return super.onmessage; }
    }
    window.WebSocket = function (...a) { if (window.__net.down) { window.__sock.push({ fake: true, sent: [], recv: [], closed: true }); return { readyState: 0, send() {}, close() { this.readyState = 3; } }; } return new W(...a); };
  }, id);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); p.name = name; if (route) await route(p);
  await p.goto(`http://localhost:${port}/r/${room}`); await p.fill('#lobbyName', name); await p.waitForTimeout(pause); if (join) { await p.click('#joinBtn'); await p.waitForTimeout(500); } return p;
};
const peersOf = (p) => p.evaluate(() => [...window.__glass.peers.values()].map((x) => ({ name: x.name, pc: !!x.pc, sig: x.pc?.signalingState, conn: x.pc?.connectionState, ice: x.pc?.iceConnectionState, gen: x.gen, away: !!x.away, tag: x.pc?.__tag, kind: x.sfuMode ? 'sfu' : 'mesh', got: !!x.got, cam: x.state?.cam })));
const tag = (p) => p.evaluate(() => { for (const x of window.__glass.peers.values()) { if (x.pc) x.pc.__tag = 'orig'; } for (const t of document.querySelectorAll('.tile:not(.self)')) t.__tag = 'orig'; });
const kept = (p) => p.evaluate(() => { const ps = [...window.__glass.peers.values()]; return ps.length > 0 && ps.every((x) => x.pc?.__tag === 'orig') && [...document.querySelectorAll('.tile:not(.self)')].every((t) => t.__tag === 'orig'); });
const times = (p) => p.evaluate(() => [...document.querySelectorAll('.tile:not(.self) video')].map((v) => (v.videoWidth ? v.getVideoPlaybackQuality().totalVideoFrames : -1))); // frames really shown (currentTime of a live stream runs on even when nothing arrives)
const flowing = async (p, n = 1, ms = 1500) => { const a = await times(p); await p.waitForTimeout(ms); const b = await times(p); return a.length === n && b.length === n && b.every((t, i) => t > 0 && t > a[i] + ms / 250); }; // every remote video is really playing (more than 4 new frames a second)
const until = async (fn, ms, step = 500) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return Date.now() - t0; await wait(step); } return -1; };
const stable = async (p) => (await peersOf(p)).every((x) => x.sig === 'stable' && (x.conn === 'connected' || ['connected', 'completed'].includes(x.ice)));
const ufrag = (p) => p.evaluate(() => [...window.__glass.peers.values()].map((x) => (x.pc.currentLocalDescription?.sdp.match(/a=ice-ufrag:(\S+)/) || [])[1]).join()); // of the description in force, not of a pending offer
const restarted = (p, u0) => p.evaluate((u0) => { const ps = [...window.__glass.peers.values()]; return ps.every((x) => x.pc.signalingState === 'stable' && x.pc.connectionState === 'connected') && ps.map((x) => (x.pc.currentLocalDescription?.sdp.match(/a=ice-ufrag:(\S+)/) || [])[1]).join() !== u0; }, u0);
const socks = (p) => p.evaluate(() => window.__sock.filter((s) => !s.probe)); // the sockets of the call; the lobby's connection check opens one of its own (told by who made it, so a leaked socket of the call can never pass for it)
const probes = (p) => p.evaluate(() => ({ n: window.__sock.filter((s) => s.probe).length, open: window.__sock.filter((s) => s.probe && !s.closed).length, leak: window.__leak || 0, other: window.__sock.filter((s) => s.probe).flatMap((s) => s.sent).filter((x) => x !== 'ping').length }));
const close = async (...ps) => { for (const p of ps) await p.context().close(); };

async function restartPart() {
  console.log('--- socket lost exactly while an ICE restart offer is in flight');
  for (const who of ['impolite', 'polite']) {
    const A = await mk('A', 'rs-' + who, { id: 'aaaa-1' }), B = await mk('B', 'rs-' + who, { id: 'bbbb-2' }); await A.waitForTimeout(5000); await tag(A); await tag(B);
    const X = who === 'impolite' ? A : B, Y = who === 'impolite' ? B : A; const u0 = await ufrag(X);
    await X.evaluate(() => { const g = window.__glass; g.S.ws.close(); [...g.peers.values()][0].pc.restartIce(); });
    const took = await until(async () => (await restarted(X, u0)) && (await stable(Y)), 12000, 300);
    check(took >= 0, `${who} side: the restart completes after the socket is back (${took} ms), nobody is stuck in have-local-offer`);
    const sent = (await socks(X)).flatMap((s) => s.sent); check(sent.filter((x) => x === 'join:true').length === 1, `${who} side: one reconnect, with resume`);
    check((await kept(X)) && (await kept(Y)) && (await flowing(X)) && (await flowing(Y)), `${who} side: same connections and tiles, video plays on both sides`);
    if (who === 'impolite') { // the browser says "online" while the socket is still down (the old client restarted ICE right then and the offer was lost for good)
      const u1 = await ufrag(A); await A.evaluate(() => { window.__glass.S.ws.close(); window.dispatchEvent(new Event('online')); });
      const t2 = await until(async () => (await restarted(A, u1)) && (await stable(B)), 12000, 300); check(t2 >= 0 && (await kept(A)) && (await flowing(B)), `"online" with the socket down: signalling first, then the ICE restart goes through (${t2} ms)`);
      // both sides notice a network change in the same instant. If both made an offer, the polite one would roll back, and that freezes its incoming video in Chrome: only one side may offer.
      const u2 = await ufrag(A); await Promise.all([A, B].map((p) => p.evaluate(() => window.dispatchEvent(new Event('online')))));
      const t3 = await until(async () => (await restarted(A, u2)) && (await stable(B)), 12000, 300); const offers = (p) => socks(p).then((ss) => ss.flatMap((x) => x.sent).filter((x) => x === 'signal:offer').length);
      check(t3 >= 0 && (await flowing(A)) && (await flowing(B)), `both sides restart at the same moment (${t3} ms): the picture keeps playing on BOTH sides`); check((await offers(B)) === 0, 'the polite side never made an offer of its own (it asked the other side)');
    }
    await close(A, B);
  }
}

async function gapPart() {
  console.log('--- things that happen while one socket is away');
  const A = await mk('A', 'gap1', { id: 'bbbb-A' }), B = await mk('B', 'gap1', { id: 'cccc-B' }); const C = await mk('C', 'gap1', { id: 'aaaa-C', join: false }); await A.waitForTimeout(5000); await tag(A);
  await A.evaluate(() => { window.__net.down = true; window.__glass.S.ws.close(); }); await A.waitForTimeout(300);
  await C.click('#joinBtn'); await B.click('#bCam'); await B.waitForTimeout(3500); // C joins and B turns the camera off while A cannot hear about it
  check((await peersOf(B)).find((x) => x.name === 'A')?.away === true && (await B.$$('.tile:not(.self)')).length === 2, 'B is told that A is away; A keeps its tile');
  check(!(await B.evaluate(() => [...document.querySelectorAll('.tile.away')].length)), 'no "reconnecting" mark while A\'s media still flows');
  await A.evaluate(() => { window.__net.down = false; });
  const took = await until(async () => (await peersOf(A)).length === 2 && (await stable(A)) && (await stable(C)), 15000, 300);
  check(took >= 0, `A is back (${took} ms): it meets C, who joined during the gap, and both connect`);
  const pa = await peersOf(A); check(pa.find((x) => x.name === 'B')?.tag === 'orig' && pa.find((x) => x.name === 'B')?.cam === false && (await A.evaluate(() => !!document.querySelector('.tile.cam-off:not(.self)'))), 'the connection to B survived, and B\'s camera-off state from the gap is applied');
  check((await until(async () => (await times(A)).filter((t) => t > 0).length === 2 && (await times(C)).filter((t) => t > 0).length >= 1, 8000, 300)) >= 0, 'video between A and C plays');
  check((await peersOf(B)).find((x) => x.name === 'A')?.away === false, 'B is told that A is back');
  // B reloads (a new page with the same id) while A is away again: A must not keep talking to the dead connection
  await A.evaluate(() => { window.__net.down = true; window.__glass.S.ws.close(); }); await A.waitForTimeout(300);
  await B.reload(); await B.fill('#lobbyName', 'B'); await B.waitForTimeout(1200); await B.click('#joinBtn'); await B.waitForTimeout(1500);
  await A.evaluate(() => { window.__net.down = false; });
  const t2 = await until(async () => (await stable(A)) && (await stable(B)) && (await peersOf(B)).length === 2 && (await peersOf(A)).find((x) => x.name === 'B')?.tag !== 'orig', 15000, 300);
  const f2 = await until(() => flowing(B, 2, 700), 10000, 200); if (f2 < 0) console.log('     A', JSON.stringify(await peersOf(A)), await times(A), '\n     B', JSON.stringify(await peersOf(B)), await times(B), '\n     C', JSON.stringify(await peersOf(C)), await times(C));
  check(t2 >= 0 && f2 >= 0, `B came back as a new page during A's gap: A drops the dead connection and builds a new one (${t2} ms), B sees both videos (${f2} ms later)`);
  await close(A, B, C);
}

async function ghostPart() {
  console.log('--- leaving while the socket is reconnecting');
  const A = await mk('A', 'ghost1'), B = await mk('B', 'ghost1'); await A.waitForTimeout(5000);
  await A.evaluate(() => { window.__net.down = true; window.__glass.S.ws.close(); }); await A.waitForTimeout(700); // retries are running and failing
  await A.evaluate(() => { document.querySelector('#bLeave').click(); document.querySelector('#bLeave').click(); window.__net.down = false; });
  const gone = await until(async () => (await B.$$('.tile:not(.self)')).length === 0, 4000, 200); check(gone >= 0, `the others see the leaver go at once (${gone} ms), not a 30 s ghost`);
  await A.waitForTimeout(7000);
  const st = await A.evaluate(() => ({ home: !document.querySelector('#home').hidden || !document.querySelector('#ended').hidden, peers: window.__glass.peers.size, ws: window.__glass.S.ws, live: window.__sock.filter((s) => !s.closed).length, tiles: document.querySelectorAll('.tile').length }));
  check(st.home && st.peers === 0 && st.ws === null && st.live === 0 && st.tiles === 0, 'no silent rejoin: home screen, no socket, no hidden tiles playing the room (' + JSON.stringify(st) + ')');
  check((await B.$$('.tile:not(.self)')).length === 0, 'the room does not see the leaver come back');
  // going back into the same room afterwards: one socket, no eviction loop
  const n0 = (await socks(A)).length; await A.evaluate(() => { if (!document.querySelector('#ended').hidden) document.querySelector('#endedHome').click(); }); await A.click('#haveCode'); await A.waitForTimeout(300); await A.fill('#joinCode', 'ghost1'); await A.evaluate(() => document.querySelector('#joinForm').requestSubmit()); await A.waitForTimeout(1500); await A.click('#joinBtn'); await A.waitForTimeout(9000);
  const after = (await socks(A)).slice(n0); check(after.length === 1 && !after[0].closed && after[0].recv.filter((x) => x.startsWith('joined')).length === 1, `re-entering the room uses exactly one socket (${after.length})`);
  const pr = await probes(A); check(pr.n >= 1 && !pr.open && !pr.leak && !pr.other, 'the connection check of the lobby used sockets of its own, sent only pings, and let go of them before the call was joined (' + JSON.stringify(pr) + ')');
  // joining at once, while that check is still in the middle of its pings
  const F = await mk('Fast', 'ghost2', { join: false, pause: 0 }); await until(async () => (await probes(F)).n > 0, 6000, 20); await F.click('#joinBtn'); await F.waitForTimeout(1500); const pf = await probes(F), sf = await socks(F);
  check(pf.n >= 1 && !pf.open && !pf.leak && sf.length === 1 && sf[0].recv.includes('joined'), 'joining in the middle of the check: it is cut short, one socket is left (' + JSON.stringify(pf) + ')'); await close(F);
  check((await flowing(A)) && (await flowing(B)), 'and the call is up again');
  await close(A, B);
}

async function lockPart() {
  console.log('--- back after the grace period, into a locked room (9 s grace on this server)');
  const H = await mk('Host', 'lock2', { port: PORT_RAW }), G = await mk('Guest', 'lock2', { port: PORT_RAW }); await H.waitForTimeout(5000);
  await H.evaluate(() => window.__glass.S.ws.send(JSON.stringify({ type: 'protect', locked: true, approve: true }))); await H.waitForTimeout(300);
  await G.evaluate(() => { window.__net.down = true; window.__glass.S.ws.__stall = true; }); // the guest's phone drops off the network without a word
  const left = await until(async () => (await H.$$('.tile:not(.self)')).length === 0, 45000, 500); check(left > 9000, `the host sees the guest leave only after the server noticed and the grace period ran out (${left} ms)`);
  await G.evaluate(() => { window.__net.down = false; window.dispatchEvent(new Event('online')); });
  const back = await until(async () => (await flowing(H, 1, 700)) && (await flowing(G, 1, 700)), 15000, 300);
  check(back >= 0 && (await G.evaluate(() => !document.querySelector('#call').hidden && document.querySelector('#waitWrap').hidden)), `the guest is let back in without knocking although the room is locked (${back} ms)`);
  check((await socks(G)).some((x) => x.recv.includes('joined')) && !(await socks(G)).flatMap((x) => x.recv).includes('denied'), 'as a fresh join (the seat was gone), not refused');
  await close(H, G);
}

async function stallPart() {
  console.log('--- a socket that stalls without closing');
  const A = await mk('A', 'stall1'), B = await mk('B', 'stall1'); await A.waitForTimeout(5000); await tag(A); await tag(B);
  await A.evaluate(() => { window.__glass.S.ws.__stall = true; });
  const took = await until(async () => (await socks(A)).length === 2 && (await socks(A))[1].recv.includes('joined:resumed'), 20000, 500);
  check(took >= 0 && took < 16000, `the client notices the silent socket and reconnects (${took} ms)`);
  const s = await socks(A); check(s[1]?.sent[0] === 'join:true', 'with resume, so the server keeps the seat'); await A.waitForTimeout(1500);
  check((await kept(A)) && (await kept(B)), 'the existing peer connections and tiles are NOT torn down');
  check(!(await socks(B)).flatMap((x) => x.recv).some((x) => x === 'peer-left' || x === 'peer-joined') && (await flowing(A)) && (await flowing(B)), 'the other side saw nobody leave or join, video plays on');
  // a phone coming back from the lock screen: timers were frozen, the socket is not worth asking
  await A.evaluate(() => { window.__glass.S.beatAt = Date.now() - 20000; document.dispatchEvent(new Event('visibilitychange')); });
  const back = await until(async () => (await socks(A)).length === 3 && (await socks(A))[2].recv.includes('joined:resumed'), 3000, 100);
  check(back >= 0 && back < 1500 && (await kept(A)) && (await kept(B)), `after a frozen page the socket is replaced at once (${back} ms), connections stay`);
  await close(A, B);
}

async function iceFetchPart() {
  console.log('--- /api/ice hanging or failing');
  const hasTurn = (p) => p.evaluate(() => ({ S: JSON.stringify(window.__glass.S.ice).includes('turn:192.0.2.1'), pcs: [...window.__glass.peers.values()].map((x) => JSON.stringify(x.pc.getConfiguration().iceServers).includes('turn:192.0.2.1')), size: [...window.__glass.peers.values()].map((x) => x.pc.getConfiguration().iceCandidatePoolSize) }));
  let asks = 0; const B = await mk('B', 'ice1', { route: (p) => p.on('request', (r) => { if (/\/api\/ice/.test(r.url())) asks++; }) }); check(await B.evaluate(() => JSON.stringify(window.__glass.S.ice).includes('turn:192.0.2.1')) && asks === 0, `the relay list comes with the answer to 'join', nothing is asked for (${asks})`);
  let n = 0; const A = await mk('A', 'ice1', { join: false, noGift: true, pause: 300, route: (p) => p.route('**/api/ice', (r) => (n++ === 0 ? null : r.continue())) }); // the first request never gets an answer
  const t0 = Date.now(); await A.click('#joinBtn'); const up = await until(async () => (await peersOf(A)).length === 1, 6000, 100);
  check(up >= 0 && up < 3500, `a hanging credentials request does not block joining (in the room after ${up} ms)`);
  const early = await hasTurn(A); check(!early.S && early.pcs[0] === false, 'the call starts with STUN only'); check(early.size[0] === 1, 'candidate pool size is 1');
  const upg = await until(async () => { const h = await hasTurn(A); return h.S && h.pcs.every(Boolean); }, 12000, 300);
  check(upg >= 0, `the relay is added to the live connection when the credentials arrive (${Date.now() - t0} ms after the click)`); check((await flowing(A)) && (await flowing(B)), 'and the call is up');
  // a long call: credentials older than 30 min are fetched again and handed to the live connections
  const n1 = n; await A.evaluate(() => { const g = window.__glass; g.S.iceAt = Date.now() - 31 * 60e3; g.S.ice = [{ urls: 'stun:stun.cloudflare.com:3478' }]; });
  const ref = await until(async () => { const h = await hasTurn(A); return n > n1 && h.S && h.pcs.every(Boolean) && (await A.evaluate(() => Date.now() - window.__glass.S.iceAt < 20000)); }, 9000, 300);
  check(ref >= 0, `after 30 min the list is renewed during the call and applied to the connections (${ref} ms)`);
  let m = 0, asked = []; const C = await mk('C', 'ice1', { join: false, noGift: true, pause: 800, route: async (p) => { p.on('request', (r) => { if (/\/api\/ice/.test(r.url())) asked.push(r.headers()['x-peer'] || ''); }); await p.route('**/api/ice', (r) => (m++ < 3 ? r.abort() : r.continue())); } }); // the three tries made at join all fail
  await C.click('#joinBtn'); const cu = await until(async () => (await peersOf(C)).length === 2, 9000, 100); const hc = await hasTurn(C);
  check(asked.length > 0 && asked.every((x) => x.length >= 30), `the credentials are only asked for after joining, with the seat token (${asked.length} tries, all with a token)`);
  check(cu >= 0 && !hc.S, 'when every try fails the call still starts, with STUN only');
  check(await flowing(C, 2), 'third person connected to both');
  const heal = await until(async () => { const h = await hasTurn(C); return h.S && h.pcs.every(Boolean); }, 45000, 500); check(heal >= 0, `the heartbeat asks again and the relay is added to the live connections (${heal} ms)`);
  await close(A, B, C);
}

async function blackoutPart(who) {
  console.log(`--- network blackout: media path and signalling of one side (the ${who} one) gone for 12 s`);
  try { udp.on(); udp.off(); } catch (e) { udp.off(); return console.log('SKIP  cannot drop loopback UDP here (' + String(e.message).split('\n')[0] + ')'); }
  const A = await mk('A', 'black-' + who, { id: who === 'polite' ? 'cccc-3' : 'aaaa-1' }), B = await mk('B', 'black-' + who, { id: 'bbbb-2' }); await A.waitForTimeout(8000); await tag(A); await tag(B);
  check((await flowing(A)) && (await flowing(B)), 'call is up');
  try {
    udp.on(); await A.evaluate(() => { window.__net.down = true; window.__glass.S.ws.__stall = true; }); await A.waitForTimeout(9500);
    const mark = (p) => p.evaluate(() => { const t = document.querySelector('.tile:not(.self)'); return !!t && t.classList.contains('away') && getComputedStyle(t.querySelector('.awaychip')).display !== 'none' && t.querySelector('.awaychip').textContent.length > 3; });
    check((await mark(B)) && (await B.$$('.tile:not(.self)')).length === 1, 'B keeps A\'s tile and marks it "reconnecting…"'); check(await mark(A), 'A marks B the same way'); check(!(await flowing(A, 1, 700)) && !(await flowing(B, 1, 700)), 'no video arrives during the blackout');
    await A.waitForTimeout(2500);
  } finally { udp.off(); }
  const t0 = Date.now(); await A.evaluate(() => { window.__net.down = false; window.dispatchEvent(new Event('online')); });
  const took = await until(async () => (await flowing(A, 1, 700)) && (await flowing(B, 1, 700)), 25000, 200);
  check(took >= 0, `media is back on both sides ${Date.now() - t0} ms after the network returned`);
  check((await kept(A)) && (await kept(B)), 'by ICE restart on the same connections (no rebuild, same tiles)');
  check(!(await socks(B)).flatMap((x) => x.recv).includes('peer-left') && !(await B.evaluate(() => document.querySelector('.tile.away'))), 'B never saw A leave; the "reconnecting" mark is gone');
  await close(A, B);
}

async function resetPart() {
  console.log('--- a connection that is beyond ICE restarts');
  const A = await mk('A', 'reset1', { id: 'aaaa-1' }), B = await mk('B', 'reset1', { id: 'bbbb-2' }); await A.waitForTimeout(5000); await tag(A); await tag(B);
  await B.evaluate(() => { [...window.__glass.peers.values()][0].pc.close(); }); // one side's connection dies without a word (stands in for a DTLS failure)
  const t0 = Date.now(); const took = await until(async () => (await flowing(A, 1, 700)) && (await flowing(B, 1, 700)), 45000, 500);
  const pa = await peersOf(A), pb = await peersOf(B);
  check(took >= 0 && pa[0].gen >= 1 && pa[0].gen === pb[0].gen, `both sides rebuilt the connection together (generation ${pa[0]?.gen}/${pb[0]?.gen}) and media is back after ${Date.now() - t0} ms`);
  const resets = [...(await socks(A)), ...(await socks(B))].flatMap((s) => s.sent).filter((x) => x === 'signal:reset' || x === 'signal:round').length; // (round: nothing came for a second although both reach the server, see wayDead)
  check(resets >= 1 && (await A.evaluate(() => document.querySelector('.tile:not(.self)').__tag === 'orig')) && (await B.evaluate(() => document.querySelector('.tile:not(.self)').__tag === 'orig')), `done with a word to the other side (${resets}); the tiles stayed in place`);
  await close(A, B);
}

async function oldClientPart() {
  console.log('--- a stale tab (previous client version) against the new server and a new client');
  const oldApp = sh('git show 9c023c0:public/app.js'), oldHtml = sh('git show 9c023c0:public/index.html'), oldCss = sh('git show 9c023c0:public/styles.css'); // a stale tab is the whole old page: its own markup, styles and script
  const N = await mk('New', 'old1', { id: 'aaaa-1' }), O = await mk('Old', 'old1', { id: 'bbbb-2', route: async (p) => { await p.route('**/ambient.js*', oldAmbient); await p.route('**/app.js*', (r) => r.fulfill({ body: oldApp, contentType: 'text/javascript; charset=utf-8' })); await p.route('**/styles.css*', (r) => r.fulfill({ body: oldCss, contentType: 'text/css; charset=utf-8' })); await p.route('**/r/old1', (r) => r.fulfill({ body: oldHtml, contentType: 'text/html; charset=utf-8' })); } }); await N.waitForTimeout(6000);
  check(await O.evaluate(() => !window.__glass.heal) && (await N.evaluate(() => !!window.__glass.heal)), 'one page runs the old client, one the new');
  check((await flowing(N)) && (await flowing(O)), 'they connect and video plays both ways');
  const u0 = await ufrag(N); await N.evaluate(() => { const g = window.__glass; g.S.ws.close(); [...g.peers.values()][0].pc.restartIce(); });
  const t1 = await until(async () => restarted(N, u0), 12000, 300); check(t1 >= 0 && (await flowing(O)), 'new side loses its socket during an ICE restart: recovers against the old client');
  await N.evaluate(() => { window.__net.down = true; window.__glass.S.ws.close(); }); await N.waitForTimeout(4000); await N.evaluate(() => { window.__net.down = false; window.dispatchEvent(new Event('online')); }); await N.waitForTimeout(3000);
  check((await socks(O)).flatMap((x) => x.recv).filter((x) => x === 'peer-away' || x === 'peer-back').length === 2 && (await flowing(N)) && (await flowing(O)), 'the old tab ignores "away" / "back" and the new signal keys; the call goes on');
  await O.evaluate(() => window.__glass.S.ws.close()); await O.waitForTimeout(5000);
  check((await flowing(N)) && (await flowing(O)) && (await N.$$('.tile:not(.self)')).length === 1, 'old side blips: its resume still works with the new server');
  const N2 = await mk('New2', 'old1', { id: 'cccc-3' }); await N2.waitForTimeout(6000); check((await flowing(O, 2)) && (await flowing(N2, 2)), 'a third (new) client joins: the old tab connects to it too');
  await close(N, O, N2);
}

async function sdpPart() {
  console.log('--- a browser that refuses the tuned SDP');
  // (since the media-tuning change the client edits both descriptions: its own only says "I can play stereo", the received one carries the encoder settings. Either may be refused.)
  const init = () => { window.__refused = { local: 0, remote: 0 }; const P = RTCPeerConnection.prototype, ol = P.setLocalDescription, or = P.setRemoteDescription, no = () => Promise.reject(new DOMException('munging refused', 'InvalidModificationError'));
    P.setLocalDescription = function (d) { if (d && /sprop-stereo|x-google-start-bitrate/.test(d.sdp || '')) { window.__refused.local++; return no(); } return ol.apply(this, arguments); };
    P.setRemoteDescription = function (d) { if (d && /maxaveragebitrate|x-google-start-bitrate/.test(d.sdp || '')) { window.__refused.remote++; return no(); } return or.apply(this, arguments); }; };
  const A = await mk('A', 'sdp1', { init }), B = await mk('B', 'sdp1', { init }); await A.waitForTimeout(6000);
  const ra = await A.evaluate(() => window.__refused), rb = await B.evaluate(() => window.__refused);
  check(ra.local > 0 && rb.local > 0 && ra.remote > 0 && rb.remote > 0, 'the tuned descriptions were refused on both sides, the one we send and the one we receive');
  check((await flowing(A)) && (await flowing(B)), 'the pair still connects with the untouched descriptions');
  await close(A, B);
}

async function flipPart() {
  console.log('--- the room changes mode (direct <-> SFU) while one socket is away');
  const o = { port: PORT_SFU, init: () => { window.__sfuTimeout = 600000; }, route: (p) => p.route('**/api/sfu/**', () => {}) }; // no Cloudflare here: SFU calls just hang
  const A = await mk('A', 'flip1', { ...o, id: 'bbbb-A' }), B = await mk('B', 'flip1', { ...o, id: 'cccc-B' }), C = await mk('C', 'flip1', { ...o, id: 'aaaa-C', join: false }); await A.waitForTimeout(5000);
  await A.evaluate(() => { window.__net.down = true; window.__glass.S.ws.close(); }); await A.waitForTimeout(300); await C.click('#joinBtn'); await C.waitForTimeout(2000);
  check(await B.evaluate(() => window.__glass.S.sfuMode), 'third person joined: the room switched to the SFU while A was away');
  await A.evaluate(() => { window.__net.down = false; });
  const t1 = await until(async () => { const ps = await peersOf(A); return ps.length === 2 && ps.every((x) => x.kind === 'sfu' && !x.pc && x.got) && (await A.evaluate(() => window.__glass.S.sfuMode && !!window.__glass.S.sfu)); }, 10000, 300);
  check(t1 >= 0, 'A resumes into SFU mode: its direct connections are replaced by SFU participants and its own SFU client starts');
  await A.evaluate(() => { window.__net.down = true; window.__glass.S.ws.close(); }); await A.waitForTimeout(300);
  await B.evaluate(() => window.__glass.S.ws.send(JSON.stringify({ type: 'sfu-fail' }))); await B.waitForTimeout(1500); await A.evaluate(() => { window.__net.down = false; });
  const t2 = await until(async () => { const ps = await peersOf(A); return ps.length === 2 && ps.every((x) => x.kind === 'mesh' && x.pc) && !(await A.evaluate(() => window.__glass.S.sfuMode)) && (await stable(A)); }, 15000, 300);
  check(t2 >= 0 && (await flowing(A, 2)), 'the room fell back to direct connections during another gap: A rebuilds them and sees both videos');
  await close(A, B, C);
}

try {
  if (want('server')) await serverPart();
  if (want('ice')) await icePart();
  browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--disable-features=LocalNetworkAccessChecks'] /* the stale tab's page is served by the test (route.fulfill): Chrome would treat it as a public page talking to localhost */ });
  for (const [n, fn] of [['restart', restartPart], ['gap', gapPart], ['ghost', ghostPart], ['lock', lockPart], ['stall', stallPart], ['icefetch', iceFetchPart], ['blackout', () => blackoutPart('impolite')], ['blackout', () => blackoutPart('polite')], ['reset', resetPart], ['oldclient', oldClientPart], ['sdp', sdpPart], ['flip', flipPart]]) if (want(n)) await fn();
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
udp.off(); await browser?.close(); for (const s of servers) s.kill(); console.log(ok ? 'SIGNAL OK' : 'SIGNAL FAILED'); process.exit(ok ? 0 : 1);
