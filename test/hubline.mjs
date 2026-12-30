// A REAL group server for tests: mediasoup behind the same REST calls that public/sfu.js and server.js make to Cloudflare (sessions/new, tracks/new, renegotiate, tracks/update, tracks/close).
// The stand-in inside sfu.mjs is a browser page and takes ONE picture per camera; this one takes the three copies (f, h, q), hands each receiver one of them without touching it, estimates every receiver's line
// (transport-cc, probing) and steps down when it is short, answers lost packets (NACK, RTX) and asks for whole pictures (PLI). So Chrome's own estimate of its line works here the way it does in a real call.
//   node test/hub.mjs 13010                       runs alone; then: CF_SFU_APP_ID=app1 CF_SFU_APP_SECRET=secret1 CF_SFU_API=http://127.0.0.1:13010/v1 PORT=13000 node server.js
//   import { createHub, findMediasoup } from './hub.mjs'      from a test (see groupline.mjs)
// mediasoup is NOT a dependency of the site. Looked for in this order: MEDIASOUP=<folder of the package, or the node_modules it is in>, then an ordinary import. Missing: findMediasoup() gives null and the suite says "skipped".
//   npm i --prefix /some/scratch/folder mediasoup && MEDIASOUP=/some/scratch/folder/node_modules node test/groupline.mjs own
// HUB_CODEC=VP8|H264 forces one codec, HUB_START=<bit/s> is what the hub believes of a receiver's line before it has measured it (600000).
// Not the same as Cloudflare, as far as one can know from outside: how fast its estimate of a receiver's line climbs, when exactly it steps down, and 'priorityOrdering: none' (here: that copy weighs most AND the estimate may not fall below what such copies need).
import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs'; import crypto from 'node:crypto'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import { Worker as Thread } from 'node:worker_threads';

export async function findMediasoup() {
  const at = process.env.MEDIASOUP; if (at) for (const d of [at, path.join(at, 'mediasoup'), path.join(at, 'node_modules/mediasoup')]) { try { if (JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')).name === 'mediasoup') return createRequire(import.meta.url)(path.join(d, 'node/lib/index.js')); } catch (e) { if (e.code !== 'ENOENT') console.log('mediasoup:', e.message); } }
  try { return await import('mediasoup'); } catch { return null; }
}

// ---- the text of a description: only what mediasoup needs to know
const num = (x) => Number(x), all = (sec, re) => [...sec.matchAll(re)];
const kv = (s) => Object.fromEntries(s.split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.indexOf('='), v = i < 0 ? '' : x.slice(i + 1); return [i < 0 ? x : x.slice(0, i), /^\d{1,9}$/.test(v) ? num(v) : v]; }));
export function parseSdp(sdp) {
  const [head, ...ms] = sdp.replace(/\r\n/g, '\n').split(/\n(?=m=)/), one = (sec, re) => re.exec(sec)?.[1] ?? re.exec(head)?.[1];
  return ms.map((sec) => {
    const [, kind, port, , pts] = /^m=(\w+) (\d+) (\S+) (.*)$/m.exec(sec), codecs = pts.split(' ').map(num).map((pt) => { const r = new RegExp(`^a=rtpmap:${pt} ([^/\\n]+)/(\\d+)(?:/(\\d+))?`, 'm').exec(sec), f = new RegExp(`^a=fmtp:${pt} (.*)$`, 'm').exec(sec); return r && { pt, name: r[1], clockRate: num(r[2]), channels: num(r[3]) || 1, fmtp: f ? kv(f[1]) : {}, fb: all(sec, new RegExp(`^a=rtcp-fb:${pt} (\\S+) ?(.*)$`, 'gm')).map((x) => ({ type: x[1], parameter: x[2] })) }; }).filter(Boolean);
    const [algorithm, value] = (one(sec, /^a=fingerprint:(.*)$/m) || '').split(' ');
    return { kind, port: num(port), mid: one(sec, /^a=mid:(\S+)$/m), dir: (/^a=(sendrecv|sendonly|recvonly|inactive)$/m.exec(sec) || [])[1] || 'sendrecv', codecs, exts: all(sec, /^a=extmap:(\d+)(?:\/\w+)? (\S+)/gm).map((x) => ({ id: num(x[1]), uri: x[2] })), rids: all(sec, /^a=rid:(\S+) send/gm).map((x) => x[1]),
      ssrc: num((/^a=ssrc:(\d+) cname/m.exec(sec) || [])[1]) || 0, fid: (/^a=ssrc-group:FID (\d+) (\d+)/m.exec(sec) || []).slice(1).map(num), cname: (/^a=ssrc:\d+ cname:(\S+)/m.exec(sec) || [])[1], setup: one(sec, /^a=setup:(\w+)$/m), fingerprint: { algorithm, value } };
  });
}
const MID = 'urn:ietf:params:rtp-hdrext:sdes:mid', RID = 'urn:ietf:params:rtp-hdrext:sdes:rtp-stream-id', RRID = 'urn:ietf:params:rtp-hdrext:sdes:repaired-rtp-stream-id', SKIP_EXT = /packet-id$|dependency-descriptor/;
// mediasoup numbers the header extensions of its packets in one fixed way, Chrome's offer has another one, and within one bundle Chrome accepts only one numbering. So the page has to number them like mediasoup from its first offer on:
// await context.addInitScript(pageFix). It touches only connections with three copies (the way to the group server); nothing about bits, copies or estimates changes. (Extensions that mediasoup does not know leave the offer: the answer would refuse them anyway)
export const pageFix = () => { const N = [['sdes:mid', 1], ['sdes:rtp-stream-id', 2], ['sdes:repaired-rtp-stream-id', 3], ['abs-send-time', 4], ['transport-wide-cc-extensions-01', 5], ['ssrc-audio-level', 6], ['video-orientation', 8], ['abs-capture-time', 9], ['playout-delay', 10]], P = RTCPeerConnection.prototype, was = P.createOffer;
  P.createOffer = async function (...a) { const o = await was.apply(this, a); if (!this.__three && !/^a=simulcast:send/m.test(o.sdp)) return o; this.__three = true; return { type: o.type, sdp: o.sdp.replace(/^a=extmap:\d+(\/\w+)? (\S+)([^\r\n]*)\r\n/gm, (x, dir, uri, rest) => { const n = N.find(([u]) => uri.endsWith(u)); return n ? `a=extmap:${n[1]}${dir || ''} ${uri}${rest}\r\n` : ''; }) }; }; };
// The way there takes time (opts.delay, ms in each direction). The kernel of a small machine often has no netem, so a thread of its own holds every packet for so long: the browser speaks to its port, it speaks to the hub's. A full queue, a slow line and lost packets are the kernel's business (see groupline.mjs)
const relayCode = `const { parentPort: P, workerData: { ip, delay } } = require('node:worker_threads'), dgram = require('node:dgram'); const L = new Map(), of = new Map(); let fly = []; const mk = () => ({ loss: 0, mbit: 25, delay, queue: 300, q: [0, 0] });
const run = () => { const now = performance.now(); let i = 0; for (const x of fly) if (x[0] <= now) { try { x[1].send(x[2], x[3], x[4]); } catch {} } else fly[i++] = x; fly.length = i; setTimeout(run, 1); }; run();
P.on('message', ({ from, to, port, key, cfg }) => { if (cfg) { if (!L.has(key)) L.set(key, mk()); Object.assign(L.get(key), cfg); return; } if (port) { if (!L.has(key)) L.set(key, mk()); of.set(port, L.get(key)); return; }
  const own = mk(); const s = dgram.createSocket({ type: 'udp4', recvBufferSize: 4e6, sendBufferSize: 4e6 }); let peer = null; s.on('message', (b, r) => { const home = r.port === to && r.address === ip; if (!home) peer = r; const d = home ? peer : { port: to, address: ip }; if (!d) return; const l = of.get(from) || own, k = home ? 1 : 0, now = performance.now(); if (Math.random() < l.loss) return; let t = Math.max(l.q[k], now); if (t - now > l.queue) return; t += (b.length * 8) / (l.mbit * 1000); l.q[k] = t; fly.push([t + l.delay, s, b, d.port, d.address]); }); s.on('error', () => {}); s.bind(from, ip, () => P.postMessage(from)); });`;
const LAYERS = ['q', 'h', 'f'], miss = { errorCode: 'not_found_track_error', errorDescription: 'Track not found' }; // (mediasoup counts the copies from the smallest one up)

// opts: port (of the REST calls, on 127.0.0.1), udpMin / udpMax (every session gets the next port of this range, never the same one twice, so that a test can give each its own line; with a delay the hub itself sits 500 ports further up, and the lower port belongs to the way there), onSession(port, id): called before anybody knows the port
export async function createHub(ms, { port, udpMin = 41000, udpMax = 41999, onSession = () => {}, delay = 0, ip, secret = 'secret1', app = 'app1', startBps = num(process.env.HUB_START) || 600000, force = process.env.HUB_CODEC || '', forget = 30000, log = () => {} }) {
  ip ||= Object.values(os.networkInterfaces()).flat().find((x) => x.family === 'IPv4' && !x.internal)?.address || '127.0.0.1'; // (Chrome does not offer the loopback address itself. Packets to our own address go through "lo" all the same)
  const worker = await ms.createWorker({ logLevel: process.env.HUB_LOG ? 'debug' : 'error', logTags: process.env.HUB_LOG ? process.env.HUB_LOG.split(',') : [] }), S = new Map(), relay = delay ? new Thread(relayCode, { eval: true, workerData: { ip, delay } }) : null; let router = null, udp = udpMin;
  worker.on('died', (e) => { console.log('hub: the worker died', e?.message); });
  const usable = (c) => (/^opus$/i.test(c.name) || (/^VP8$/i.test(c.name) && force !== 'H264') || (/^H264$/i.test(c.name) && c.fmtp['packetization-mode'] === 1 && force !== 'VP8'));
  // One set of numbers for the whole room, taken from the first offer: everything of a session runs through one bundle, and there one payload number may mean one codec only. (So: the same browser on every page.)
  async function routerFor(secs) {
    if (router) return router; const seen = new Map(); for (const m of secs) for (const c of m.codecs) if (usable(c) && !seen.has(c.pt)) seen.set(c.pt, { kind: m.kind, mimeType: `${m.kind}/${c.name}`, clockRate: c.clockRate, ...(m.kind === 'audio' ? { channels: 2 } : {}), preferredPayloadType: c.pt, parameters: /H264/i.test(c.name) ? { 'packetization-mode': 1, 'profile-level-id': String(c.fmtp['profile-level-id']), 'level-asymmetry-allowed': 1 } : {} });
    const order = (pt) => (pt >= 100 ? pt - 100 : pt + 100); return (router = await worker.createRouter({ mediaCodecs: [...seen.values()].sort((a, b) => order(a.preferredPayloadType) - order(b.preferredPayloadType)) })); // (it numbers the repair streams itself, from 100 up: in this order they never take a number that is still to come)
  }
  const caps = () => { const c = router.rtpCapabilities; return { codecs: c.codecs, headerExtensions: c.headerExtensions.filter((x) => !SKIP_EXT.test(x.uri)) }; };
  const ids = (kind) => Object.fromEntries(router.rtpCapabilities.headerExtensions.filter((x) => x.kind === kind).map((x) => [x.uri, x.preferredId]));

  async function newSession() {
    if (udp > udpMax - (relay ? 500 : 0)) throw new Error('no more UDP ports'); const s = { id: crypto.randomBytes(16).toString('hex'), port: udp++, lines: [], pub: {}, up: false, at: Date.now() }; await onSession(s.port, s.id); if (relay) await new Promise((ok) => { const f = (p) => { if (p === s.port) { relay.off('message', f); ok(); } }; relay.on('message', f); relay.postMessage({ from: s.port, to: s.port + 500 }); }); S.set(s.id, s); return s;
  }
  async function open(s, secs) { // the router is there only with the first offer, so the transport is made when it is needed
    if (s.tp) return; await routerFor(secs || []); s.tp = await router.createWebRtcTransport({ listenInfos: [{ protocol: 'udp', ip, port: s.port + (relay ? 500 : 0) }], initialAvailableOutgoingBitrate: startBps, iceConsentTimeout: 30 });
    s.tp.on('icestatechange', (st) => { log(s.port, 'ice', st); if (st === 'disconnected') end(s); }); s.tp.on('dtlsstatechange', (st) => { log(s.port, 'dtls', st); if (st === 'closed' || st === 'failed') end(s); });
  }
  function end(s) { if (s.closed) return; s.closed = true; try { s.tp?.close(); } catch {} } // (kept in the list: a call to it is answered with "closed")
  async function secure(s, m) { if (s.up || !m?.fingerprint.value) return; s.up = true; await s.tp.connect({ dtlsParameters: { role: m.setup === 'active' ? 'client' : m.setup === 'passive' ? 'server' : 'client', fingerprints: [m.fingerprint] } }); }

  // ---- our side of the text
  function text(s, type, order) {
    const tp = s.tp, lines = order || s.lines, L = ['v=0', `o=hub ${num('0x' + s.id.slice(0, 8))} ${(s.ver = (s.ver || 0) + 1)} IN IP4 127.0.0.1`, 's=-', 't=0 0', 'a=ice-lite', `a=group:BUNDLE ${lines.map((l) => l.mid).join(' ')}`, 'a=extmap-allow-mixed', 'a=msid-semantic: WMS *'], fp = tp.dtlsParameters.fingerprints.find((f) => f.algorithm === 'sha-256');
    for (const l of lines) {
      const p = l.params, sim = l.type === 'pub' && l.rids.length > 1;
      L.push(`m=${l.kind} 7 UDP/TLS/RTP/SAVPF ${p.codecs.map((c) => c.payloadType).join(' ')}`, 'c=IN IP4 127.0.0.1', `a=mid:${l.mid}`, `a=ice-ufrag:${tp.iceParameters.usernameFragment}`, `a=ice-pwd:${tp.iceParameters.password}`, `a=fingerprint:${fp.algorithm} ${fp.value}`, `a=setup:${type === 'offer' ? 'actpass' : 'passive'}`, 'a=rtcp-mux', 'a=rtcp-rsize', `a=${l.dead ? 'inactive' : l.type === 'pub' ? 'recvonly' : 'sendonly'}`);
      for (const c of p.codecs) { L.push(`a=rtpmap:${c.payloadType} ${c.mimeType.split('/')[1]}/${c.clockRate}${c.channels > 1 ? '/' + c.channels : ''}`); const f = Object.entries(c.parameters || {}).map(([k, v]) => (v === '' ? k : `${k}=${v}`)).join(';'); if (f) L.push(`a=fmtp:${c.payloadType} ${f}`); for (const b of c.rtcpFeedback || []) L.push(`a=rtcp-fb:${c.payloadType} ${b.type}${b.parameter ? ' ' + b.parameter : ''}`); }
      for (const x of p.headerExtensions) L.push(`a=extmap:${x.id} ${x.uri}`); // (one numbering for the whole bundle, see pageFix)
      if (l.type === 'sub' && !l.dead) { const e = p.encodings[0]; L.push(`a=msid:${l.from} ${l.from}-${l.name}`); if (e.rtx) L.push(`a=ssrc-group:FID ${e.ssrc} ${e.rtx.ssrc}`); for (const x of [e.ssrc, e.rtx?.ssrc]) if (x) L.push(`a=ssrc:${x} cname:${p.rtcp.cname}`, `a=ssrc:${x} msid:${l.from} ${l.from}-${l.name}`); }
      if (sim) L.push(...l.rids.map((r) => `a=rid:${r} recv`), `a=simulcast:recv ${l.rids.join(';')}`);
      for (const c of tp.iceCandidates) L.push(`a=candidate:${c.foundation} 1 ${c.protocol} ${c.priority} ${c.address || c.ip} ${s.port} typ ${c.type}`); L.push('a=end-of-candidates');
    }
    return { type, sdp: L.join('\r\n') + '\r\n' };
  }
  async function publish(s, m, name) {
    const c = m.codecs.find(usable); if (!c) throw new Error(`no codec for ${name}`); const rtx = m.codecs.find((x) => /^rtx$/i.test(x.name) && x.fmtp.apt === c.pt), id = ids(m.kind), video = m.kind === 'video', good = (b) => (video ? /^(nack|ccm|transport-cc)$/.test(b.type) : b.type === 'transport-cc' || b.type === 'nack');
    const fb = c.fb.filter(good); if (!video && !fb.some((b) => b.type === 'transport-cc')) fb.push({ type: 'transport-cc', parameter: '' });
    const params = { mid: m.mid, codecs: [{ mimeType: `${m.kind}/${c.name}`, payloadType: c.pt, clockRate: c.clockRate, ...(video ? {} : { channels: 2 }), parameters: { ...c.fmtp }, rtcpFeedback: fb }, ...(rtx ? [{ mimeType: 'video/rtx', payloadType: rtx.pt, clockRate: 90000, parameters: { apt: c.pt }, rtcpFeedback: [] }] : [])],
      headerExtensions: m.exts.filter((x) => id[x.uri] && !SKIP_EXT.test(x.uri) && (m.rids.length || (x.uri !== RID && x.uri !== RRID))).map((x) => ({ uri: x.uri, id: id[x.uri] })), rtcp: { cname: m.cname || s.id, reducedSize: true }, encodings: m.rids.length > 1 ? LAYERS.filter((r) => m.rids.includes(r)).map((rid) => ({ rid })) : m.rids.length ? [{ rid: m.rids[0] }] : [{ ssrc: m.fid[0] || m.ssrc, ...(m.fid[1] ? { rtx: { ssrc: m.fid[1] } } : {}) }] };
    const producer = await s.tp.produce({ kind: m.kind, rtpParameters: params, keyFrameRequestDelay: 0 }), l = { type: 'pub', mid: m.mid, kind: m.kind, name, rids: m.rids, params, producer, by: 0, at: Date.now() }; s.lines.push(l); s.pub[name] = l; return l;
  }
  const came = async (p) => (await p.getStats()).filter((x) => x.type === 'inbound-rtp').map((x) => ({ rid: x.rid || '-', by: x.bytesReceived ?? x.byteCount ?? 0, rate: x.recvBitrate ?? x.bitrate ?? 0, lost: x.packetsLost }));
  const heard = async (l) => { if (!l || l.dead || l.producer.closed) return false; if (l.by) return true; l.by = (await came(l.producer)).reduce((n, x) => n + x.by, 0); return l.by > 0; }; // (a track without packets does not exist yet)
  async function want(l, sim = {}) { // which copy, and with or without our judgement of their line
    if (!l.layers) return; const i = LAYERS.filter((r) => l.src.rids.includes(r)).indexOf(sim.preferredRid); l.want = i < 0 ? l.layers - 1 : i; const f = sim.priorityOrdering === 'none'; if (f !== !!l.force) { l.force = f; await l.consumer.setPriority(f ? 255 : 1); } await l.consumer.setPreferredLayers({ spatialLayer: l.want }); log(l.name, 'wants', LAYERS[l.want], f ? 'without our judgement' : '');
  }
  async function api(op, id, body) {
    if (op === 'new') return [201, { sessionId: (await newSession()).id }];
    const s = S.get(id); if (!s) return [404, { errorCode: 'session_error', errorDescription: 'Session not found' }]; if (s.closed) return [410, { errorCode: 'session_error', errorDescription: 'Session is closed' }];
    if (op === 'tracks/new' && body.sessionDescription) { // somebody shows us their tracks
      const secs = parseSdp(body.sessionDescription.sdp); await open(s, secs); const nameOf = new Map(body.tracks.map((t) => [String(t.mid), t.trackName])); for (const m of secs) if (!s.lines.some((l) => l.mid === m.mid) && nameOf.has(m.mid)) await publish(s, m, nameOf.get(m.mid)); await secure(s, secs[0]);
      return [200, { sessionDescription: text(s, 'answer', secs.map((m) => s.lines.find((l) => l.mid === m.mid)).filter(Boolean)), tracks: body.tracks.map((t) => ({ mid: t.mid, trackName: t.trackName })) }];
    }
    if (op === 'tracks/new') { // somebody takes tracks of others
      const out = []; let any = false; await open(s); for (const t of body.tracks) {
        const o = S.get(t.sessionId), src = o && !o.closed ? o.pub[t.trackName] : null; if (!(await heard(src))) { out.push(miss); continue; }
        const mid = String(Math.max(-1, ...s.lines.map((l) => num(l.mid))) + 1), layers = src.rids.length > 1 ? src.rids.length : 0, consumer = await s.tp.consume({ producerId: src.producer.id, rtpCapabilities: caps(), paused: true, mid }), l = { type: 'sub', mid, kind: src.kind, name: t.trackName, from: t.sessionId, rids: [], src, layers, params: consumer.rtpParameters, consumer, fresh: true };
        s.lines.push(l); consumer.on('producerclose', () => { l.dead = true; }); await want(l, t.simulcast); out.push({ mid, sessionId: t.sessionId, trackName: t.trackName }); any = true;
      }
      return [200, any ? { requiresImmediateRenegotiation: true, sessionDescription: text(s, 'offer'), tracks: out } : { tracks: out }];
    }
    if (op === 'renegotiate') { await secure(s, parseSdp(body.sessionDescription.sdp).find((m) => m.port)); for (const l of s.lines) if (l.fresh) { l.fresh = false; if (!l.dead) await l.consumer.resume(); } return [200, {}]; }
    if (op === 'tracks/close') { let n = 0; for (const t of body.tracks) { const l = s.lines.find((x) => x.mid === String(t.mid)); if (l && !l.dead) { l.dead = true; n++; if (l.type === 'pub') { delete s.pub[l.name]; l.producer.close(); } else l.consumer.close(); } } const tracks = body.tracks.map((t) => ({ mid: t.mid })); return [200, n ? { requiresImmediateRenegotiation: true, sessionDescription: text(s, 'offer'), tracks } : { tracks }]; }
    if (op === 'tracks/update') { const out = []; for (const t of body.tracks) { const l = s.lines.find((x) => x.mid === String(t.mid) && x.type === 'sub' && !x.dead); if (!l) { out.push({ mid: t.mid, ...miss }); continue; } await want(l, t.simulcast); out.push({ mid: t.mid }); } return [200, { tracks: out }]; }
    return [404, {}];
  }
  const busy = new Map(), inTurn = (id, fn) => { const p = (busy.get(id) || Promise.resolve()).then(fn, fn); busy.set(id, p.catch(() => {})); return p; }; // (one call after another within a session)
  const srv = http.createServer(async (req, res) => {
    const m = new RegExp(`^/v1/apps/${app}/sessions/(new|([0-9a-f]{32})/(tracks/new|renegotiate|tracks/close|tracks/update))$`).exec(req.url); let body = ''; for await (const c of req) body += c; const out = (code, j) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (!m) return out(404, {}); if (req.headers.authorization !== `Bearer ${secret}`) return out(401, { errorCode: 'auth', errorDescription: 'wrong key' }); const op = m[3] || 'new', t0 = Date.now(); if (process.env.API_DELAY) await new Promise((r) => setTimeout(r, +process.env.API_DELAY));
    try { const [code, j] = await inTurn(m[2] || 'new', () => api(op, m[2], body ? JSON.parse(body) : null)); log(op, code, `${Date.now() - t0} ms`); out(code, j); } catch (e) { console.log('hub:', op, e.stack?.split('\n').slice(0, 3).join(' ')); out(500, { errorCode: 'hub', errorDescription: String(e.message).slice(0, 200) }); }
  });
  await new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', ok));

  // Once a second: what really comes in per copy (kbit/s), which copies are sent on, a line that has been silent for half a minute is forgotten, and whoever asked for a copy without our judgement gets a floor under our estimate of their line (more than the copy costs: mediasoup takes a bigger copy only with a fifth to spare, headers count too, and the copies of the others want their share at the same time: with room for this one alone it was never passed on where packets get lost).
  let ticking = false; const tick = async () => {
    if (ticking) return; ticking = true; const now = Date.now(); try {
      for (const s of S.values()) if (!s.closed) for (const l of s.lines) if (l.type === 'pub' && !l.dead && !l.producer.closed) {
        const st = await came(l.producer).catch(() => []); l.rate = {}; let by = 0; for (const x of st) { by += x.by; l.rate[x.rid] = (l.rate[x.rid] || 0) + x.rate; } if (by !== l.by) { l.by = by; l.at = now; } else if (l.by && now - l.at > forget) { l.dead = true; delete s.pub[l.name]; l.producer.close(); log('forgotten', l.name); }
      }
      for (const s of S.values()) if (!s.closed && s.tp) {
        s.est = (await s.tp.getStats().catch(() => [])).find((x) => x.availableOutgoingBitrate != null)?.availableOutgoingBitrate || 0;
        const subs = s.lines.filter((l) => l.type === 'sub' && !l.dead), cost = (l, top) => { for (let i = top; i >= 0; i--) { const r = l.src.rate?.[LAYERS[i]]; if (r > 10000) return r; } return 0; }, floor = subs.some((l) => l.force) ? Math.round(subs.reduce((n, l) => n + (l.layers ? cost(l, l.want) * (l.force ? 1.6 : 1.4) : 1.3 * Object.values(l.src.rate || {}).reduce((a, b) => a + b, 0)), 0)) : 0; if (floor !== (s.floor || 0)) { s.floor = floor; await s.tp.setMinOutgoingBitrate(floor).catch(() => {}); }
      }
    } finally { ticking = false; }
  }, timer = setInterval(tick, 1000);
  // For the tests: per session what comes up (kbit/s per copy, as it reaches us) and what goes down (which copy we chose for each line, what we believe the line carries)
  const view = (id) => { const s = S.get(id); if (!s) return null; return { id, port: s.port, closed: !!s.closed, est: Math.round((s.est || 0) / 1000), floor: Math.round((s.floor || 0) / 1000), up: Object.fromEntries(Object.entries(s.pub).map(([n, l]) => [n, Object.fromEntries(Object.entries(l.rate || {}).map(([k, v]) => [k, Math.round(v / 1000)]))])), down: s.lines.filter((l) => l.type === 'sub' && !l.dead).map((l) => ({ from: l.from, name: l.name, want: l.layers ? LAYERS[l.want] : '', force: !!l.force, got: l.layers ? LAYERS[l.consumer.currentLayers?.spatialLayer] || '-' : '' })) }; };
  return { line: (key, cfg) => relay?.postMessage({ key, cfg }), belongs: (port, key) => relay?.postMessage({ port, key }), url: `http://127.0.0.1:${port}/v1`, app, secret, ip, sessions: S, view, portOf: (id) => S.get(id)?.port, env: { CF_SFU_APP_ID: app, CF_SFU_APP_SECRET: secret, CF_SFU_API: `http://127.0.0.1:${port}/v1` }, close: () => { clearInterval(timer); srv.close(); srv.closeAllConnections?.(); worker.close(); relay?.terminate(); } };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ms = await findMediasoup(); if (!ms) { console.log('SKIP: mediasoup is not installed (see the top of test/hub.mjs)'); process.exit(0); }
  const hub = await createHub(ms, { port: num(process.argv[2]) || 13010, udpMin: num(process.env.HUB_UDP) || 41000, log: (...a) => console.log(new Date().toISOString().slice(11, 23), ...a) }); console.log('hub on', hub.url, 'media on', hub.ip); for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { hub.close(); process.exit(0); });
}
