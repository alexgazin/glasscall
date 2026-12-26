// SFU tests. Three modes:
//   choreo    against the real Cloudflare API (needs CF_SFU_APP_ID / CF_SFU_APP_SECRET in env): the room flips to SFU, sessions are created, tracks are pushed (real API calls).
//   fallback  no media path to the SFU -> after two attempts the room drops back to direct connections. With real keys this runs against Cloudflare (the sandbox has no UDP path to it);
//             without keys against the stand-in below, which answers the API but never carries media.
//   move      from direct connections to the group server and back (a fourth person comes, two go): how long is everybody silent? (against the stand-in)
//   local     everything that can be checked without Cloudflare, against the stand-in: recovery after a broken SFU connection (tiles get live tracks again), API time-outs,
//             local-first failure handling, a silent listener, the 30 s inactivity rule, layer choice, the way back to direct connections when the room shrinks.
// The stand-in: a small HTTP server here speaks the SFU's REST API, and a browser page (the "hub") holds one RTCPeerConnection per session and forwards tracks between them.
// It imitates what the client relies on: publish = offer/answer, pull = the SFU offers and the client answers through /renegotiate, a track without packets cannot be pulled.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import http from 'node:http'; import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const MODE = process.argv[2] || 'choreo'; const PORT = +process.env.PORT || 3124, FPORT = PORT + 1; const REAL = !!(process.env.CF_SFU_APP_ID && process.env.CF_SFU_APP_SECRET);
const FAKE = MODE === 'local' || MODE === 'move' || (MODE === 'fallback' && !REAL);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const pages = []; const errs = []; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms, step = 300) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn().catch(() => false)) return Date.now() - t0; await sleep(step); } return -1; };

// ---- the stand-in SFU ----
const fake = { fail: false, dead: false, mute: false, hang: null, log: [], auth: true }; let hub, fakeSrv;
function hubCode() {
  const S = new Map(), rnd = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const gathered = (pc) => (pc.iceGatheringState === 'complete' ? null : new Promise((r) => { pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && r()); setTimeout(r, 2000); }));
  const miss = { errorCode: 'not_found_track_error', errorDescription: 'Track not found' }, byMid = (s, mid) => s.pc.getTransceivers().find((x) => x.mid === String(mid));
  const offer = async (s) => { await s.pc.setLocalDescription(await s.pc.createOffer()); await gathered(s.pc); return { type: 'offer', sdp: s.pc.localDescription.sdp }; };
  window.hubKill = (id) => S.get(id)?.pc.close(); window.hubSessions = () => [...S.values()].map((s) => ({ id: s.id, state: s.pc.connectionState }));
  window.hubStop = (to, from, name, stay) => { const s = S.get(to); s.shut = stay ? from + name : ''; if (stay !== false) for (const [k, tx] of s.fw || []) if (k === from + name) tx.sender.replaceTrack(null).catch(() => {}); }; // one line of one person stops for one viewer (stay: also when it is asked for again)
  window.hubApi = async (op, id, body, dead, mute) => { const say = (sdp) => (mute ? sdp.replace(/a=setup:passive/g, 'a=setup:active') : sdp); if (mute && body?.sessionDescription) body.sessionDescription.sdp = body.sessionDescription.sdp.replace(/a=setup:actpass/g, 'a=setup:active'); // (mute: both sides wait for the other to begin the encryption, for ever)
    if (op === 'new') { const s = { id: rnd(), pc: new RTCPeerConnection(), pub: {} }; S.set(s.id, s); s.pc.onconnectionstatechange = () => /disconnected|failed/.test(s.pc.connectionState) && s.pc.close(); return [201, { sessionId: s.id }]; } // (a session whose client is gone stops costing CPU)
    const s = S.get(id); if (!s) return [404, { errorCode: 'session_error', errorDescription: 'Session not found' }];
    if (s.pc.connectionState === 'closed' && !dead) return [410, { errorCode: 'session_error', errorDescription: 'Session is closed' }];
    if (op === 'tracks/new' && body.sessionDescription) { // publish
      if (dead) { const pc2 = new RTCPeerConnection(); await pc2.setRemoteDescription(body.sessionDescription); await pc2.setLocalDescription(await pc2.createAnswer()); const sdp = pc2.localDescription.sdp; pc2.close(); return [200, { sessionDescription: { type: 'answer', sdp }, tracks: body.tracks.map((t) => ({ mid: t.mid, trackName: t.trackName })) }]; } // an answer that leads nowhere
      await s.pc.setRemoteDescription(body.sessionDescription); for (const t of body.tracks) { const tr = (s.pub[t.trackName] = byMid(s, t.mid).receiver.track); if (tr.kind === 'audio') { const el = new Audio(); el.muted = true; el.srcObject = new MediaStream([tr]); el.play().catch(() => {}); s.els = [...(s.els || []), el]; } } // (Chrome forwards a remote audio track only while something plays it)
      await s.pc.setLocalDescription(await s.pc.createAnswer()); await gathered(s.pc);
      return [200, { sessionDescription: { type: 'answer', sdp: say(s.pc.localDescription.sdp) }, tracks: body.tracks.map((t) => ({ mid: t.mid, trackName: t.trackName })) }];
    }
    if (op === 'tracks/new') { // pull: only tracks that carry packets exist
      const made = body.tracks.map((t) => { const tr = S.get(t.sessionId)?.pub[t.trackName]; if (!(tr && !tr.muted && tr.readyState === 'live')) return null; const tx = s.pc.addTransceiver(s.shut === t.sessionId + t.trackName ? tr.kind : tr, { direction: 'sendonly' }); (s.fw ||= []).push([t.sessionId + t.trackName, tx]); return tx; });
      if (!made.some(Boolean)) return [200, { tracks: made.map(() => miss) }]; const sd = await offer(s);
      return [200, { requiresImmediateRenegotiation: true, sessionDescription: sd, tracks: made.map((tx, i) => (tx ? { mid: tx.mid, sessionId: body.tracks[i].sessionId, trackName: body.tracks[i].trackName } : miss)) }];
    }
    if (op === 'renegotiate') { await s.pc.setRemoteDescription(body.sessionDescription); return [200, {}]; }
    if (op === 'tracks/close') { let n = 0; for (const t of body.tracks) { const tx = byMid(s, t.mid); if (tx && tx.currentDirection !== 'stopped') { try { tx.stop(); n++; } catch {} } } const tracks = body.tracks.map((t) => ({ mid: t.mid })); return [200, n ? { requiresImmediateRenegotiation: true, sessionDescription: await offer(s), tracks } : { tracks }]; }
    if (op === 'tracks/update') return [200, { tracks: body.tracks.map((t) => ({ mid: t.mid })) }];
    return [404, {}];
  };
}
if (FAKE) {
  fakeSrv = http.createServer(async (req, res) => {
    if (req.url === '/hub') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><title>hub</title>'); }
    const m = /^\/v1\/apps\/app1\/sessions\/(new|([0-9a-f]{32})\/(tracks\/new|renegotiate|tracks\/close|tracks\/update))$/.exec(req.url); let body = ''; for await (const c of req) body += c;
    if (req.headers.authorization !== 'Bearer secret1') fake.auth = false;
    const op = m && (m[3] || 'new'), id = m && m[2]; fake.log.push({ op, id, t: Date.now() });
    const out = (code, j) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (!m) return out(404, {}); if (fake.fail) return out(500, { errorCode: 'internal_error', errorDescription: 'stand-in says no' }); if (fake.hang?.(op, id)) return; // (never answers)
    try { const [code, j] = await hub.evaluate(([o, i, bd, dead, mute]) => window.hubApi(o, i, bd, dead, mute), [op, id, body ? JSON.parse(body) : null, fake.dead, fake.mute]); out(code, j); } catch (e) { out(500, { errorCode: 'hub', errorDescription: String(e.message).slice(0, 200) }); }
  }).listen(FPORT, '127.0.0.1');
  const hctx = await b.newContext({ permissions: ['camera', 'microphone'] }); hub = await hctx.newPage(); hub.on('pageerror', (e) => console.log('hub error', e.message));
  await hub.goto(`http://127.0.0.1:${FPORT}/hub`); await hub.evaluate(hubCode);
}
const env = { ...process.env, PORT, SFU_AT: '4', ...(FAKE ? { CF_SFU_APP_ID: 'app1', CF_SFU_APP_SECRET: 'secret1', CF_SFU_API: `http://127.0.0.1:${FPORT}/v1`, SFU_RETRY_MS: '30000', SFU_BACK_MS: '4000' } : {}) };
const srv = spawn('node', ['server.js'], { env, stdio: 'inherit' }); await sleep(800);

// one participant. o.silent: no camera and no microphone at all (a listener); o.init: values put on window before the app starts
async function join(n, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1100, height: 760 }, permissions: ['camera', 'microphone'] }); if (MODE === 'choreo') await ctx.addInitScript(() => { window.__sfuTimeout = 120000; });
  await ctx.addInitScript((init) => { window.__noIdle = window.__robot = true; Object.assign(window, init); }, o.init || {});
  if (FAKE) await ctx.addInitScript(() => { const md = navigator.mediaDevices, g = md.getUserMedia.bind(md); md.getUserMedia = (c) => g(c && c.video ? { ...c, video: { width: 320, height: 180, frameRate: 12 } } : c); }); // the hub decodes and encodes every stream in software: keep them small
  await ctx.addInitScript(() => { window.__shareW = 640; window.__shareH = 360; }); await ctx.addInitScript(FAKE_SHARE); // (a small stand-in screen: the hub encodes everything in software)
  if (o.silent) await ctx.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no device', 'NotFoundError')); });
  if (o.spy) await ctx.addInitScript(o.spy);
  const p = await ctx.newPage(); p.who = n; p.ctx = ctx; p.on('pageerror', (e) => errs.push(n + ': ' + e.message)); p.on('console', (m) => { if (/sfu|pull/i.test(m.text()) && m.type() === 'warning') errs.push(n + ' ' + m.text().slice(0, 120)); });
  await p.goto(`http://localhost:${PORT}/r/sfu-room`); await p.fill('#lobbyName', n); await p.waitForTimeout(1200); await p.click('#joinBtn'); return p;
}
const st = (p) => p.evaluate(() => { const g = window.__glass, S = g.S; return { sfuMode: S.sfuMode, up: !!S.sfuUp, sid: S.sfu?.sessionId || null, peers: [...g.peers.values()].map((x) => ({ name: x.name, pc: !!x.pc, got: [...(x.got || [])].sort().join(','), tracks: x.stream.getTracks().map((t) => t.kind + ':' + t.readyState).sort().join(',') })) }; });
const vids = (p) => p.evaluate(() => Object.fromEntries([...window.__glass.tiles.values()].filter((x) => !x.isSelf).map((x) => [x.name, x.video.getVideoPlaybackQuality().totalVideoFrames])));
const flows = async (p, names, ms = 1500) => { const a = await vids(p); await p.waitForTimeout(ms); const c = await vids(p); return names.every((n) => c[n] > 0 && c[n] > (a[n] || 0) + ms / 400); }; // really playing: new frames keep coming (the stand-in's sources run at 12 fps)
const allFlow = (ps, pub, ms = 1000) => async () => { for (const p of ps) if (!(await flows(p, pub.filter((n) => n !== p.who), ms))) return false; return true; };
const dump = async (ps) => { for (const p of ps) { const a = await vids(p); await p.waitForTimeout(1000); const c = await vids(p); console.log('    ', p.who, JSON.stringify(await st(p)), 'frames in 1 s:', JSON.stringify(Object.fromEntries(Object.keys(c).map((k) => [k, c[k] - (a[k] || 0)])))); } if (hub) console.log('     hub', JSON.stringify(await hub.evaluate(() => window.hubSessions()))); };
const need = async (ps, pub, ms, msg) => { const r = await until(allFlow(ps, pub), ms); if (r < 0) await dump(ps); check(r >= 0, `${msg} (${r} ms)`); return r; };
const leavePage = async (p) => { await p.dblclick('#bLeave').catch(() => {}); await p.waitForTimeout(300); await p.ctx.close(); };

const spy = () => { const O = RTCPeerConnection, rx = (window.__rx = new Map()); window.RTCPeerConnection = class extends O { constructor(...a) { super(...a); this.addEventListener('track', (e) => rx.set(e.track.id, e.receiver)); } };
      window.__gaps = {}; const last = {}; setInterval(() => { const g = window.__glass; if (!g?.S.live) return; for (const p of g.peers.values()) { const tr = p.stream.getAudioTracks()[0], src = tr && rx.get(tr.id)?.getSynchronizationSources?.()[0], now = performance.now(), l = (last[p.name] ||= { at: now, k: '' }), k = tr && src ? tr.id + src.rtpTimestamp : ''; if (k && k !== l.k) { l.k = k; l.at = now; } window.__gaps[p.name] = Math.max(window.__gaps[p.name] || 0, now - l.at); } }, 50); };
try {
  if (MODE === 'move') {
    const init = { __sfuFast: true }; // (the voice that is really connected to the loudspeaker: how long did no new packet of it come?)
    const J = async (n) => { const j = await join(n, { init, spy }); return j; }, A = await J('A'), B = await J('B'), C = await J('C'), abc = [A, B, C]; const zero = () => Promise.all(abc.map((p) => p.evaluate(() => { window.__gaps = {}; }))), worst = async (ps, who) => { const g = await Promise.all(ps.map((p) => p.evaluate(() => window.__gaps))); return Math.round(Math.max(...g.flatMap((x) => Object.entries(x).filter(([n]) => who.includes(n)).map(([, v]) => v)))); };
    await need(abc, ['A', 'B', 'C'], 30000, 'three people, directly'); await sleep(1500); await zero(); await sleep(3000); const calm = await worst(abc, ['A', 'B', 'C']);
    await zero(); const D = await J('D'); await need([A, B, C, D], ['A', 'B', 'C', 'D'], 40000, 'a fourth person: all four through the group server'); await sleep(5000); const up = await worst(abc, ['A', 'B', 'C']); check(up < 900, `nobody was cut off meanwhile: the longest silence ${up} ms (${calm} ms when nothing happens)`);
    check((await until(async () => (await Promise.all(abc.map((p) => p.evaluate(() => !window.__glass.S.moved && window.__glass.S.sfuUp)))).every(Boolean), 15000)) >= 0, 'the old connections are closed afterwards');
    await zero(); await leavePage(D); await leavePage(C); const back = await until(async () => (await Promise.all([A, B].map(st))).every((s) => !s.sfuMode), 30000); await need([A, B], ['A', 'B'], 30000, `two are left: directly again (${back} ms)`); await sleep(4000); const down = await worst([A, B], ['A', 'B']); check(down < 900, `and nobody was cut off on the way back: ${down} ms`);
  }
  if (MODE === 'local') {
    const fast = { __sfuFast: true }; const A = await join('A', { init: { ...fast, __sfuQuiet: 4000 } }), B = await join('B', { init: fast, spy }), C = await join('C', { init: { ...fast, __sfuQuiet: 4000, __noStand: true } }), D = await join('D', { init: fast, silent: true }); const t0 = Date.now();
    const all = [A, B, C, D], pub = ['A', 'B', 'C'];
    // ---- layer choice (pure function) ----
    const L = await A.evaluate(() => { const f = window.__glass.layerFor; return {
      phone4: f(180, 297, 1920, 1080, 2, undefined), phone4port: f(180, 297, 1080, 1920, 2, undefined), phone3x: f(180, 297, 1920, 1080, 3, undefined), mac4: f(540, 304, 1920, 1080, 2, undefined), mac4idle: f(590, 332, 1920, 1080, 2, 'h'), big: f(1100, 620, 1920, 1080, 2, undefined), thumb: f(160, 90, 1920, 1080, 2, undefined),
      upNo: f(310, 174, 1920, 1080, 2, 'q'), upYes: f(400, 225, 1920, 1080, 2, 'q'), downNo: f(300, 169, 1920, 1080, 2, 'h'), downYes: f(250, 141, 1920, 1080, 2, 'h'), cam720: f(540, 304, 1280, 720, 2, undefined) }; });
    check(L.phone4 === 'h' && L.phone4port === 'h' && L.phone3x === 'f', `phone, 4 people, 180x297 pt tile: half at the capped 2x, for a landscape camera (${L.phone4}) and an upright one (${L.phone4port}); the uncapped 3x would have pulled the full 1080p (${L.phone3x})`);
    check(L.mac4 === 'h' && L.mac4idle === 'h' && L.big === 'f' && L.thumb === 'q', `laptop: a 540x304 tile gets half and keeps it when it grows by a tenth (590x332); a big tile gets full, a thumbnail a quarter (${[L.mac4, L.mac4idle, L.big, L.thumb]})`);
    check(L.upNo === 'q' && L.upYes === 'h' && L.downNo === 'h' && L.downYes === 'q', `10 % hysteresis around the border in both directions (${[L.upNo, L.upYes, L.downNo, L.downYes]})`);
    check(L.cam720 === 'f', 'a 720p camera in a 540x304 tile at 2x: the full layer (the choice follows the real source size)');
    // ---- the room runs on the SFU ----
    const up = await until(async () => (await Promise.all(all.map(st))).every((s) => s.sfuMode && s.up), 20000); check(up >= 0, `all four are on the SFU (${up} ms)`);
    const f1 = await until(allFlow(all, pub), 25000); if (f1 < 0) for (const p of all) console.log('    ', p.who, JSON.stringify(await st(p)), JSON.stringify(await vids(p)));
    check(f1 >= 0, 'every camera plays at every participant through the SFU'); check(fake.auth, 'the proxy authenticates every call with the app secret');
    { const row = await until(async () => (await Promise.all([A, D].map((p) => p.evaluate(() => (window.__glass.S.linkLog?.rows || []).some((r) => /group 4 \| sent (f \d+ \d+ \d+\/|no camera).* loss up \d.* down \d.* again \d/.test(r) && /#\d [fhq]!? \d+ [1-9]/.test(r)))))).every(Boolean), 25000); check(row >= 0, `the log of a group: ${await A.evaluate(() => (window.__glass.S.linkLog?.rows || []).slice(-1)[0])}`); }
    { // a page of a PDF on the board, in an SFU room: its bytes go over data connections of their own (or in pieces through the server), never through the SFU
      await A.evaluate(async () => { const G = window.__glass; const c = document.createElement('canvas'); c.width = 1200; c.height = 1600; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 1600); g.fillStyle = '#123'; g.font = '80px serif'; g.fillText('Unit 5', 100, 200); const b = await new Promise((r) => c.toBlob(r, 'image/png')); document.querySelector('#mBoard').click(); for (let i = 0; i < 60 && !G.an()?.surfaces.size; i++) await new Promise((r) => setTimeout(r, 100)); await G.openOnBoard([new File([b], 'a.png', { type: 'image/png' })]); });
      await B.evaluate(() => { window.__pgRelay = true; }); const got = await until(async () => (await Promise.all(all.map((p) => p.evaluate(() => { const a = window.__glass.an(); return a?.page()?.bg && a.P.img()?.naturalWidth === 1200; })))).every(Boolean), 20000); check(got >= 0, `a page from a file reaches everybody in an SFU room, one of them through the relay (${got} ms)`); await A.evaluate(() => window.__glass.an().closeBoard()); await A.waitForTimeout(600); check((await A.evaluate(() => window.__glass.S.sfuMode)) === true, 'and the room stays on the SFU'); }
    const pubA = await A.evaluate(() => { const sfu = window.__glass.S.sfu, v = sfu.pc.getTransceivers()[1], caps = RTCRtpSender.getCapabilities('video').codecs, sdp = sfu.pc.localDescription.sdp, m = sdp.split(/\r\nm=/).find((x) => x.startsWith('video')), pt = m.split(' ')[3], fm = (m.match(new RegExp('a=fmtp:' + pt + ' ([^\\r]*)')) || [])[1] || '', name = (m.match(new RegExp('a=rtpmap:' + pt + ' ([^/]*)')) || [])[1];
      return { share: sfu.senders.share.getParameters().encodings.map((e) => e.active && e.maxBitrate > 6000), encs: v.sender.getParameters().encodings.map((e) => [e.rid, e.maxBitrate]), deg: v.sender.getParameters().degradationPreference || null, first: name, fm, high: caps.some((c) => c.mimeType === 'video/H264' && /profile-level-id=64/.test(c.sdpFmtpLine || '')), h264: caps.some((c) => c.mimeType === 'video/H264') }; });
    check(pubA.share.length === 1 && pubA.share[0] === false, 'the idle screen-sound sender gets next to nothing (it would take bitrate away from the camera)');
    if (pubA.encs.length > 1) check(pubA.deg !== 'maintain-resolution', `no "maintain-resolution" on a simulcast camera (${pubA.deg}); layers: ${JSON.stringify(pubA.encs)}`); else console.log('     (the stand-in cannot receive simulcast, the camera goes up as one stream: the simulcast settings are not exercised here)');
    if (pubA.h264) check(pubA.first === 'H264' && /packetization-mode=1/.test(pubA.fm) && (!pubA.high || /profile-level-id=64/.test(pubA.fm)), `first video codec offered to the SFU: ${pubA.first} ${pubA.fm}`); else console.log('     (this browser build has no H.264: the codec order towards the SFU is not checked; first codec ' + pubA.first + ')');
    const dView = await st(D); check(dView.peers.every((x) => x.got === 'cam,mic'), 'the listener (no microphone, no camera) receives everybody');
    { // the group photo and a game in a room on the SFU: both go over the signalling, everybody gets the same picture; D has no camera
      const go = (p, o) => p.evaluate((o) => window.__glass.S.ws.send(JSON.stringify(o)), o); await go(A, { type: 'gp', a: 'start' }); const ph = await until(async () => (await Promise.all(all.map((p) => p.evaluate(() => { const g = window.__glass.gp()?.G; return g?.st === 'done' && g.used.filter((x) => x === 'own').length === 3 && g.used.filter((x) => x === 'none').length === 1 && g.in.length === 4; })))).every(Boolean), 30000); check(ph >= 0, `the group photo of four on the SFU: three sharp stills and an initial at everybody (${ph} ms)`); for (const p of all) await p.click('[data-g="drop"]');
      await go(B, { type: 'gm', a: 'open', k: 'word' }); const gm = await until(async () => (await Promise.all(all.map((p) => p.evaluate(() => document.querySelectorAll('#grid > .tile').length === 4 && !!document.querySelector('#gameCard'))))).every(Boolean), 8000); check(gm >= 0, `a game on the SFU, all four faces beside it (${gm} ms)`); await go(B, { type: 'gm', a: 'end' }); await until(async () => !(await A.$('#gameCard')), 5000); }
    // ---- protocol 5: the screen on its own track ('sharev') next to the camera; one layer, the face stays on air ----
    const pub4 = await A.evaluate(() => { const sf = window.__glass.S.sfu; return [Object.keys(sf.senders).join(), sf.pc.getTransceivers().length, !!sf.real.sharev || sf.senders.sharev.getParameters().encodings[0].maxBitrate > 30000, sf.sessionId]; }); check(pub4[0] === 'mic,cam,share,sharev' && pub4[1] >= 4 && pub4[2] === false, JSON.stringify(pub4) + ' ' + 'the SFU publish has a 4th line, sharev, that carries next to nothing while nobody presents');
    const said = (p) => p.evaluate(() => { if (document.querySelector('#stats').hidden) document.querySelector('#mStats').click(); return document.querySelector('#statsBody').textContent.replace(/\s+/g, ' '); }), idle = await A.evaluate(() => { const sf = window.__glass.S.sfu; return !sf.real.sharev && sf.senders.sharev.track?.readyState === 'live'; });
    check((await until(async () => /You are sending.*Through the group server/.test(await said(A)) && /You are sending.*Through the group server/.test(await said(D)), 8000)) >= 0 && idle && !/the screen|320 × 180, [12] fps/.test(await said(A)), 'the panel does not take the stand-in on the idle line for a shared screen: ' + (await said(A)).slice(0, 170)); { const d = await said(D); check(/You are sendingPicture—/.test(d), 'nor the one on the line of a camera that is off: ' + d.slice(0, 120)); await D.evaluate(() => document.querySelector('#stats [data-close], #stats .x, #stats .close')?.click()); }
    await A.click('#bShare');
    const sh1 = await until(async () => (await Promise.all([B, C, D].map((p) => p.evaluate(() => { const t = document.querySelector('#grid .tile.screen'); return !!t && t.querySelector('video').videoWidth >= 600 && t.querySelector('video').getVideoPlaybackQuality().totalVideoFrames > 3; })))).every(Boolean), 25000);
    if (sh1 < 0) for (const p of [B, C, D]) console.log('    ', p.who, JSON.stringify(await st(p)), await p.evaluate(() => [...document.querySelectorAll('#grid .tile')].map((t) => t.className).join(' | ')));
    check(sh1 >= 0, `B, C and the listener D get a screen tile with a live picture through the SFU (${sh1} ms)`);
    check((await flows(B, ['A'], 1500)) && (await flows(C, ['A'], 1500)) && (await flows(D, ['A'], 1500)), 'and the presenter\'s camera plays at the same time (the face stays on air)');
    const dualA = await A.evaluate(() => { const S = window.__glass.S, sf = S.sfu, cam = sf.senders.cam, sv = sf.senders.sharev; return { cam: cam.track?.id === S.videoTrack?.id, sv: sv.track?.id === S.screenTrack?.id, act: sv.getParameters().encodings[0].active, deg: sv.getParameters().degradationPreference, br: sv.getParameters().encodings[0].maxBitrate, camBr: cam.getParameters().encodings.map((e) => e.maxBitrate), svFlag: S.sfuDual, st: window.__glass.S.sharing }; });
    check(dualA.cam && dualA.sv && dualA.act && dualA.deg === 'maintain-resolution' && dualA.br >= 1.2e6 && dualA.svFlag && Math.max(...dualA.camBr) <= 650000, `A: camera stays on 'cam' (<= ${Math.max(...dualA.camBr)} bit/s on its biggest layer), the screen is on 'sharev' (${Math.round(dualA.br / 1000)} kbit/s, one layer, maintain-resolution)`);
    check((await until(async () => /You are sending the screen/.test(await said(A)) && /shares the screen|sharing|screen/.test(await said(B)), 8000)) >= 0, 'a real screen is in the panel at both ends: ' + (await said(B)).slice(0, 200));
    check((await st(B)).peers.find((x) => x.name === 'A').got.split(',').includes('sharev') && (await B.evaluate(() => { const g = window.__glass, p = [...g.peers.values()].find((x) => x.name === 'A'); return p.state.sv === true && p.state.cm === true; })), 'receivers pulled sharev; the presenter\'s state says sv and cm');
    { // the pause of a share: a still picture on 'sharev', the capture is off the wire
      await A.evaluate(() => { window.__cap = window.__glass.S.screenTrack; document.querySelector('#dmPause').onclick(); }); const lab = await until(async () => (await Promise.all([B, C, D].map((p) => p.evaluate(() => !!document.querySelector('.pz-lab'))))).every(Boolean), 6000); await A.waitForTimeout(700);
      const z = await A.evaluate(() => { const S = window.__glass.S, sv = S.sfu.senders.sharev.track; return { still: sv?.id === S.screenTrack?.id && sv.id !== window.__cap.id, off: S.sfu.pc.getSenders().every((x) => x.track !== window.__cap), dark: !window.__cap.enabled }; }); check(lab >= 0 && z.still && z.off && z.dark, 'the pause of a share on the SFU: everybody is told, the capture is on no line ' + JSON.stringify(z));
      await A.evaluate(() => document.querySelector('#pzBar .btn').click()); check((await until(async () => (await A.evaluate(() => window.__glass.S.sfu.senders.sharev.track === window.__cap && window.__cap.enabled)) && (await B.evaluate(() => !document.querySelector('.pz-lab'))), 5000)) >= 0, 'and on again');
    }
    { // SH-07: the shared window is minimised, the browser stops the capture for longer than the group server remembers a silent line (4 s in this page): the last picture goes out meanwhile, same session, no hole in the voice
      const sid = (await st(A)).sid; await B.evaluate(() => { window.__gaps = {}; }); await A.evaluate(() => { const tr = window.__glass.S.screenTrack; clearInterval(window.__shareTimer); Object.defineProperty(tr, 'muted', { value: true, configurable: true }); tr.dispatchEvent(new Event('mute')); }); await sleep(9000);
      const on = await A.evaluate(() => { const S = window.__glass.S; return S.sfu.senders.sharev.track !== S.screenTrack && !!S.sfu.senders.sharev.track; }), pic = await B.evaluate(() => { const v = document.querySelector('#grid .tile.screen video'), c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i]; return [v.videoWidth, Math.round(n / (d.length / 4))]; });
      await A.evaluate(() => { const tr = window.__glass.S.screenTrack; window.__shareTimer = setInterval(window.__shareDraw, 100); delete tr.muted; tr.dispatchEvent(new Event('unmute')); }); await sleep(2500); const s2 = await st(A), back = await A.evaluate(() => { const S = window.__glass.S; return S.sfu.senders.sharev.track === S.screenTrack; }), g = await B.evaluate(() => window.__gaps.A || 0);
      check(on && pic[0] >= 600 && pic[1] > 150 && back && s2.sid === sid && s2.up && g < 1000, `the browser stops the capture for 9 s: the others keep the last picture (${pic}), then the real one is back, the same session, no hole in the voice (longest ${Math.round(g)} ms) ${JSON.stringify([on, back, s2.sid === sid])}`); }
    { // SH-09: the line of the screen is lost at one viewer only: words there, one line is made anew, nothing else
      const sid = (await st(B)).sid; await B.evaluate(() => { const S = window.__glass.S, p = [...window.__glass.peers.values()].find((x) => x.name === 'A'); S.sfu.dropLine(p.id, 'sharev'); }); const t1 = await until(() => B.evaluate(() => !!document.querySelector('.scr-lab')), 16000);
      const t2 = await until(() => B.evaluate(() => { const v = document.querySelector('#grid .tile.screen video'); if (document.querySelector('.scr-lab') || !v) return false; const n = v.getVideoPlaybackQuality().totalVideoFrames, q = window.__qf; window.__qf = n; return q != null && n > q; }), 20000); check(t1 > 0 && t2 >= 0 && (await st(B)).sid === sid && !(await C.evaluate(() => !!document.querySelector('.scr-lab'))), `a viewer whose screen line is lost reads it after ${t1} ms and has the screen back ${t2} ms later, the same session`); }
    { // SH-06: one viewer's line does not carry the screen (said so here: this machine cannot shape one viewer): a second, smaller copy, for that one only, and back again
      const sid = [(await st(A)).sid, (await st(C)).sid], sp = () => C.evaluate(() => { const p = [...window.__glass.peers.values()].find((x) => x.name === 'A'), v = document.querySelector('#grid .tile.screen video'); return { low: p.low || '', got: [...p.got].filter((x) => /sharev|sharel/.test(x)).sort().join(), n: v?.getVideoPlaybackQuality().totalVideoFrames || 0, w: v?.videoWidth || 0, hole: Math.round(window.__scrHole?.max || 0) }; });
      check(await A.evaluate(() => !window.__glass.S.sfu.senders.sharel), 'nobody asked: there is no second copy of the screen');
      await C.evaluate(() => { const g = (window.__scrHole = { n: -1, t: performance.now(), max: 0 }); setInterval(() => { const v = document.querySelector('#grid .tile.screen video'), n = v ? v.getVideoPlaybackQuality().totalVideoFrames + ':' + (v.srcObject?.getVideoTracks()[0]?.id || '') : ''; const now = performance.now(); if (n !== g.n) { g.max = Math.max(g.max, now - g.t); g.t = now; g.n = n; } }, 40); });
      await C.evaluate(() => { const p = [...window.__glass.peers.values()].find((x) => x.name === 'A'); p.fit = { sick: 0, well: 0, wait: 1e9, tight: 60000, say: 2, was: 0.2, lastBad: performance.now() + 9e5 }; p.low = 'ask'; });
      const t1 = await until(async () => { const x = await sp(); return x.low === 'on' && x.got === 'sharel' && x.w > 0; }, 45000), x1 = await sp(); await sleep(3000); const x2 = await sp(), bGot = (await st(B)).peers.find((x) => x.name === 'A').got;
      check(t1 >= 0 && x2.n > x1.n && x2.hole < 2500 && /sharev/.test(bGot) && !/sharel/.test(bGot), `the smaller copy is made, comes and takes over (${t1} ms, the longest standstill ${x2.hole} ms), the others keep the big one ${JSON.stringify([x1, x2, bGot])}`);
      if (t1 < 0) console.log('     ', JSON.stringify(await A.evaluate(() => { const S = window.__glass.S, L = S.grp?.lo, n = S.grp?.sh; return { L, lvl: n?.lvl, why: n?.why, est: n?.est, loss: n?.loss, says: [...window.__glass.peers.values()].map((x) => x.scrSays) }; })));
      await C.evaluate(() => { const p = [...window.__glass.peers.values()].find((x) => x.name === 'A'); p.fit.wait = 0; p.fit.first = 0; }); const t2 = await until(async () => { const x = await sp(); return x.low === '' && x.got === 'sharev'; }, 60000), x3 = await sp(); await sleep(3000); const x4 = await sp(); check(t2 >= 0 && x4.n > x3.n, `the big one is tried beside it and takes over again (${t2} ms)`);
      const t3 = await until(() => A.evaluate(() => !window.__glass.S.sfu.real.sharel), 60000); check(t3 >= 0 && (await st(A)).sid === sid[0] && (await st(C)).sid === sid[1] && !(await B.evaluate(() => [...window.__glass.peers.values()].find((x) => x.name === 'A').state.sl)), `nobody needs it any more: it ends by itself (${t3} ms), all in the same sessions`); }
    check(await B.evaluate(() => { const a = window.__glass.an(); const s = a && [...a.surfaces][0]; return !a || !a.sess || !s || !!s.box.closest('.tile.screen'); }), 'the drawing layer, when open, sits on the screen tile');
    await A.click('#bCam'); check((await until(() => B.evaluate(() => [...document.querySelectorAll('#grid .tile')].some((t) => t.classList.contains('cam-off') && !t.classList.contains('self') && !t.classList.contains('screen')) && !!document.querySelector('.tile.screen')), 8000)) >= 0, 'camera off while presenting: the face shows the initial, the screen stays'); await A.click('#bCam');
    await need([A, B, C, D], pub, 20000, 'faces still play for everybody while the share runs');
    await A.click('#bShare'); check((await until(async () => (await Promise.all([B, C, D].map((p) => p.evaluate(() => !document.querySelector('#grid .tile.screen'))))).every(Boolean), 10000)) >= 0, 'the share ends: the screen tile goes everywhere'); check((await until(async () => !/the screen/.test(await said(A)) && !/the screen/.test(await said(B)), 8000)) >= 0, 'and out of the panels: ' + (await said(B)).slice(0, 200));
    check(await A.evaluate(() => { const sf = window.__glass.S.sfu; return !sf.real.sharev && sf.senders.sharev.getParameters().encodings[0].maxBitrate <= 30000; }), 'and sharev carries next to nothing again'); check(await A.evaluate(() => window.__glass.S.sfu.sessionId) === pub4[3], 'a screen shown after a long silence of its line: still the same session, no voice was cut');
    { // "Продолжить на телефоне" in an SFU room: the same seat with a new session, and back
      const code = await B.evaluate(() => new Promise((ok) => { const ws = window.__glass.S.ws; ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.type === 'move') ok(m.c); }); ws.send('{"type":"move"}'); })), heard = await A.evaluate(() => { window.__left = 0; window.__glass.S.ws.addEventListener('message', (e) => { if (/"peer-left"/.test(e.data)) window.__left++; }); return 1; }); void heard;
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; window.__sfuFast = true; const md = navigator.mediaDevices, g = md.getUserMedia.bind(md); md.getUserMedia = (c) => g(c && c.video ? { ...c, video: { width: 320, height: 180, frameRate: 12 } } : c); }); const P = await ctx.newPage(); P.who = 'B'; P.ctx = ctx; await P.goto(`http://localhost:${PORT}/r/sfu-room#move=${code}`); await P.waitForSelector('#mvHint:not([hidden])'); await P.waitForTimeout(1200); await P.click('#joinBtn');
      const mv = await until(allFlow([A, C, D, P], pub), 25000); if (mv < 0) await dump([A, C, D, P]); check(mv >= 0 && (await A.evaluate(() => window.__left === 0 && window.__glass.peers.size === 3)) && (await B.isVisible('#ended')), `B goes on from the phone: everybody sees everybody, nobody left (${mv} ms)`);
      await B.waitForTimeout(700); await B.click('#rejoin'); await B.waitForSelector('#mvHint:not([hidden])'); await B.waitForTimeout(1200); await B.click('#joinBtn'); const bk = await until(allFlow(all, pub), 25000); check(bk >= 0 && (await P.isVisible('#ended')), `and back to the laptop (${bk} ms)`); await ctx.close();
    }
    await need([A, B, C, D], pub, 20000, 'faces play after the share');
    // an older page (v < 5) in a big room: the whole room falls back to the old way (the screen replaces the camera on 'cam'), the new pages see it as before
    await B.evaluate(() => { const g = window.__glass; [...g.peers.values()].find((x) => x.name === 'D').v = 4; g.S.sfuDual = false; }); await A.evaluate(() => { const g = window.__glass; [...g.peers.values()].find((x) => x.name === 'D').v = 4; });
    await A.click('#bShare'); await until(() => A.evaluate(() => window.__glass.S.sharing), 5000); await A.waitForTimeout(1500);
    check(await A.evaluate(() => { const S = window.__glass.S, sf = S.sfu; return S.sfuDual === false && sf.senders.cam.track?.id === S.screenTrack?.id && !sf.real.sharev; }), 'one old page in the room: the screen goes on the camera track, sharev stays empty');
    check((await until(() => C.evaluate(() => { const t = [...document.querySelectorAll('#grid .tile.share')][0]; return !!t && !t.classList.contains('screen') && t.querySelector('video').videoWidth >= 600; }), 15000)) >= 0, 'and a new page shows it the old way (the one tile is the screen)');
    await A.click('#bShare'); await A.evaluate(() => { const g = window.__glass; [...g.peers.values()].find((x) => x.name === 'D').v = 5; }); await A.waitForTimeout(800);
    // ---- layer choice in the page: hidden panels, screen share, hidden page, the 1 s wait before a switch ----
    const lay = (p, n) => p.evaluate((n) => { const g = window.__glass, x = [...g.peers.values()].find((q) => q.name === n); return g.S.sfu.layer.get(x.id); }, n), ups = () => fake.log.filter((x) => x.op === 'tracks/update').length;
    const wl = await A.evaluate(() => { const g = window.__glass, p = [...g.peers.values()].find((x) => x.name === 'B'), tl = g.tiles.get(p.id), keep = p.state; p.state = { ...keep, camRes: [960, 540, 30] }; const cur0 = g.S.sfu.layer.get(p.id), want = g.layerFor(tl.el.clientWidth, tl.el.clientHeight, 960, 540, 1, cur0), a = g.wantedLayer(p), w = tl.el.clientHeight; tl.el.style.height = Math.round(w * 0.45) + 'px'; tl.el.style.width = Math.round(tl.el.clientWidth * 0.45) + 'px'; const c = g.wantedLayer(p), bare = g.layerFor(tl.el.clientWidth, tl.el.clientHeight, 960, 540, 1, a); tl.el.style.height = tl.el.style.width = '';
      p.state = { ...keep, sharing: true }; const s = g.wantedLayer(p); p.state = keep; Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); const h = g.wantedLayer(p); delete document.hidden; return { a, c, s, h, bare, w, want }; });
    check(wl.a === wl.want && wl.a !== 'q' && wl.c === wl.a && wl.bare === 'q', `a ${wl.w} px tile of a 540p camera asks for "${wl.a}" (what its size and the layer it has call for: "${wl.want}"); while it is smaller for a moment (as when the panels show) it still asks for "${wl.c}" (its own size alone would say "${wl.bare}")`);
    check(wl.s === 'f' && wl.h === 'q', 'a shared screen always gets the full layer; a hidden page (no picture-in-picture) the smallest');
    await until(async () => (await lay(A, 'B')) === 'f', 6000); const u0 = ups(); await A.evaluate(() => { const g = window.__glass, p = [...g.peers.values()].find((x) => x.name === 'B'), tl = g.tiles.get(p.id); tl.el.style.maxWidth = '40px'; tl.el.style.maxHeight = '30px'; tl.bigW = tl.bigH = 0; });
    const d1 = await until(async () => (await lay(A, 'B')) === 'q', 6000, 100); check(d1 >= 800 && d1 < 3500 && ups() === u0 + 1, `a tile that became tiny switches to the smallest layer only after it has wanted it for a second (${d1} ms), with one tracks/update call`);
    await A.evaluate(() => { const g = window.__glass, p = [...g.peers.values()].find((x) => x.name === 'B'), tl = g.tiles.get(p.id); tl.el.style.maxWidth = tl.el.style.maxHeight = ''; });
    const d2 = await until(async () => (await lay(A, 'B')) === 'f', 6000, 100); check(d2 >= 800 && d2 < 3500, `and back up after the same wait, not at once (${d2} ms)`);
    const heard = (t) => A.evaluate((t) => [...window.__glass.tiles.values()].filter((x) => !x.isSelf && x.name !== 'D').every((x) => x.stopLevel && x.lastLoud > t), t);
    const base = (await until(() => heard(0), 6000)) >= 0; await A.evaluate(() => { for (const x of window.__glass.tiles.values()) if (x.stopLevel) x.stopLevel.__old = true; }); console.log('     (stand-in forwards audible sound: ' + base + ')');
    // ---- R2: our SFU connection fails -> a new session; the tiles must show live pictures again, here and at the others ----
    const sidA = (await st(A)).sid; await A.evaluate(() => window.__glass.S.sfu.onState('failed'));
    const r1 = await until(async () => { const s = await st(A); return s.up && s.sid && s.sid !== sidA; }, 15000); check(r1 >= 0, `forced ICE failure on A: a new session is up (${r1} ms)`);
    const r2 = await until(allFlow([A], pub), 20000), sA = await st(A); if (r2 < 0) console.log('     A', JSON.stringify(sA), JSON.stringify(await vids(A)));
    check(r2 >= 0, `A's tiles play again after the reconnect (${r2} ms)`); check(sA.peers.filter((x) => pub.includes(x.name)).every((x) => x.tracks === 'audio:live,video:live'), 'each tile holds exactly one live audio and one live video track (no dead ones left): ' + sA.peers.map((x) => x.tracks).join(' | '));
    const r3 = await until(allFlow([B, C, D], ['A']), 20000); check(r3 >= 0, `the others dropped A's old session and play the new one (${r3} ms)`);
    const tl = await A.evaluate(() => performance.now()), loud = base ? await until(() => heard(tl), 12000) : 0;
    check(await A.evaluate(() => [...window.__glass.tiles.values()].filter((x) => !x.isSelf && x.name !== 'D').every((x) => x.stopLevel && !x.stopLevel.__old)) && loud >= 0, 'the level meter was rebuilt on the new audio track' + (base ? ' and speaking is detected again' : ''));
    // ---- "online": the SFU connection is checked, and replaced only if nothing arrives ----
    const sidO = (await st(A)).sid; await A.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(3500); const so = await st(A); check(so.sid === sidO && so.up, '"online" on a healthy SFU connection: looked at, left alone');
    const sidK = (await st(B)).sid; await hub.evaluate((id) => window.hubKill(id), sidK); await B.evaluate(() => window.dispatchEvent(new Event('online')));
    const ro = await until(async () => { const s = await st(B); return s.up && s.sid !== sidK; }, 15000, 100); check(ro >= 1400 && ro < 5000, `"online" when nothing comes in from the SFU any more: a new session after ${ro} ms`);
    await need(all, pub, 20000, 'everybody plays everybody again');
    { // ---- SH-13: the way to the server is up, its encryption never ends: that is no connection, and a new one is made
      const sidM = (await st(A)).sid; await A.evaluate(() => { window.__sfuCrypt = 4000; }); fake.mute = true; await A.evaluate(() => window.__glass.S.sfu.onState('failed')); const seen = await until(() => A.evaluate((old) => { const s = window.__glass.S.sfu, pc = s?.pc; return !!pc && s.sessionId !== old && /connected|completed/.test(pc.iceConnectionState) && pc.connectionState === 'connecting'; }, sidM), 15000, 100), stuck = await st(A); fake.mute = false;
      check(seen >= 0 && !stuck.up, 'the way is up and the encryption hangs: not called connected'); const again = await until(async () => { const s = await st(A); return s.up && s.sid !== stuck.sid; }, 15000, 100); check(again >= 0 && again < 9000, `and given up: a new session works after ${again} ms`); await need(all, pub, 20000, 'everybody plays everybody again'); }
    { // ---- SH-14: one line of one person goes silent at B, everything else comes: that line alone is asked for again, and if it stays dark the tile says so
      const [sa, sb, sc] = [(await st(A)).sid, (await st(B)).sid, (await st(C)).sid], ids = (n) => B.evaluate((n) => [...window.__glass.peers.values()].find((x) => x.name === n).id, n), idA = await ids('A'), idC = await ids('C');
      const voice = () => B.evaluate(async (id) => { const sfu = window.__glass.S.sfu, mid = [...sfu.midMap].find(([, x]) => x.owner === id && x.name === 'mic')?.[0], tr = sfu.pc.getTransceivers().find((x) => x.mid === mid)?.receiver.track.id; let n = 0; (await sfu.pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.trackIdentifier === tr) n = r.packetsReceived; }); return n; }, idA), comes = async () => { const a = await voice(); await sleep(700); return (await voice()) > a + 10; };
      await until(comes, 8000); await hub.evaluate(([a, b]) => { window.hubStop(a, b, 'mic'); }, [sb, sa]); await sleep(1500); const quiet = !(await comes()); await hub.evaluate(([a, c]) => window.hubStop(a, c, 'cam', true), [sb, sc]);
      const v = await until(comes, 20000), dark = await until(() => B.evaluate((id) => { const el = window.__glass.tiles.get(id).el; return el.classList.contains('vpaused') && el.dataset.link === 'paused' && !!el.querySelector('.vp-t').textContent; }, idC), 25000); check(quiet && v >= 0, `a voice that stops while the rest comes: asked for again, heard ${v + 2200} ms later`); check(dark >= 0, `a picture that stays dark although it was asked for again: the tile says "${await B.evaluate((id) => window.__glass.tiles.get(id).el.querySelector('.vp-t').textContent, idC)}"`);
      check(await flows(B, ['A']) && (await st(B)).sid === sb, 'the other pictures go on, in the same session'); await hub.evaluate(([a, c]) => window.hubStop(a, c, 'cam', false), [sb, sc]); check((await until(async () => (await flows(B, ['C'])) && (await B.evaluate((id) => !window.__glass.tiles.get(id).el.classList.contains('vpaused'), idC)), 40000)) >= 0, 'and it is asked for later again: the picture is back, the words are gone'); }
    // ---- the SFU side of A's connection dies for real: 'disconnected' -> 3 s -> new session, nobody else is disturbed ----
    const sid2 = (await st(A)).sid, sidB = (await st(B)).sid; await hub.evaluate((id) => window.hubKill(id), sid2); const k0 = Date.now();
    const r4 = await until(async () => { const s = await st(A); return s.up && s.sid !== sid2; }, 40000); check(r4 >= 0 && r4 < 25000, `A's SFU connection goes dead: replaced after ${r4} ms without waiting for "failed"`);
    await need([A, B], pub, 20000, 'pictures are back both ways'); check((await st(B)).sid === sidB && (await Promise.all(all.map(st))).every((s) => s.sfuMode), 'B kept its session, the room stayed on the SFU');
    // ---- CONN-14: an API call that never answers ----
    const sid3 = (await st(A)).sid; fake.hang = (op, id) => op === 'tracks/new' && id === sid3; const h0 = Date.now(); await B.evaluate(() => window.__glass.S.sfu.onState('failed')); // B's new session makes A pull -> that call hangs
    const r5 = await until(async () => { const s = await st(A); return s.up && s.sid !== sid3; }, 30000); fake.hang = null;
    check(r5 >= 7000 && r5 < 20000, `a pull that gets no answer: after the time-out (${r5} ms) A replaces its session instead of waiting for ever or retrying blindly`);
    await need(all, pub, 25000, 'everybody plays everybody again');
    // ---- CONN-08: the SFU forgets a track after 30 s without packets (4 s in this page) ----
    const sidC = (await st(C)).sid; await C.click('#bCam'); await C.waitForTimeout(1200); await C.click('#bCam');
    check((await until(allFlow([A], ['C']), 12000)) >= 0 && (await st(C)).sid === sidC, 'camera off and on again quickly: same session, the picture simply continues');
    await C.click('#bCam'); await C.waitForTimeout(5000); await C.click('#bCam');
    const r6 = await until(async () => { const s = await st(C); return s.up && s.sid && s.sid !== sidC; }, 15000); check(r6 >= 0, `camera on after a long pause: C publishes again in a new session (${r6} ms)`);
    await need([A, B, D], ['C'], 20000, 'and the others see the camera again');
    // ---- local first: offline, the SFU connection breaks -> retries quietly, the room stays on the SFU ----
    await B.ctx.setOffline(true); await B.evaluate(() => window.__glass.S.sfu.onState('failed')); await sleep(9000);
    const off = await Promise.all(all.map(st)); check(off.every((s) => s.sfuMode) && !off[1].up, 'B offline with a broken SFU connection for 9 s: nobody was moved off the SFU');
    await B.ctx.setOffline(false); const r7 = await until(async () => (await st(B)).up, 20000); check(r7 >= 0, `back online: B's SFU connection is rebuilt (${r7} ms)`);
    await need(all, pub, 25000, 'everybody plays everybody again');
    // ---- the silent listener has been in the room for longer than the old 28 s limit ----
    if (Date.now() - t0 < 45000) await sleep(45000 - (Date.now() - t0));
    const pullsD = fake.log.filter((x) => x.op === 'tracks/new').length; check((await Promise.all(all.map(st))).every((s) => s.sfuMode && s.up), `after ${Math.round((Date.now() - t0) / 1000)} s with a participant nobody can pull, the room is still on the SFU (${pullsD} pull/publish calls so far)`);
    const n0 = fake.log.length; await sleep(8500); const rate = fake.log.length - n0; check(rate <= 8, `the others keep asking for the listener's microphone only every 8 s (${rate} API calls in 8.5 s)`);
    // ---- the SFU itself says no, repeatedly, with the network fine -> only then the room goes back to direct connections ----
    fake.fail = true; const f0 = fake.log.length, tf = Date.now(); await A.evaluate(() => window.__glass.S.sfu.onState('failed'));
    const r8 = await until(async () => (await Promise.all(all.map(st))).every((s) => !s.sfuMode), 20000); const tries = fake.log.slice(f0).filter((x) => x.op === 'new').length;
    check(r8 >= 0 && tries >= 3, `the API refuses A ${tries} times in a row: the room falls back to direct connections (${r8} ms)`); fake.fail = false; const tb = Date.now();
    // ---- ... but not for ever: the server tries the SFU again after SFU_RETRY_MS (30 s here) ----
    await leavePage(D); const D2 = await join('D', { init: fast, silent: true }); await sleep(2500); const all2 = [A, B, C, D2];
    check(Date.now() - tb < 25000 && (await Promise.all(all2.map(st))).every((s) => !s.sfuMode), 'a join right after the failure does not switch the room back');
    await need(all2, pub, 25000, 'direct connections: everybody plays everybody');
    await sleep(Math.max(0, 31000 - (Date.now() - tb))); await leavePage(D2); const D3 = await join('D', { init: fast, silent: true }); const all3 = [A, B, C, D3];
    const r9 = await until(async () => (await Promise.all(all3.map(st))).every((s) => s.sfuMode && s.up), 20000); check(r9 >= 0, `after the pause the next join puts the room on the SFU again (${r9} ms)`);
    await need(all3, pub, 25000, 'and everybody plays everybody');
    // ---- the room shrinks to two: back to direct connections after SFU_BACK_MS (4 s here), and the SFU is not marked broken ----
    await leavePage(D3); await leavePage(C); const ts = Date.now(); await sleep(2000); check((await Promise.all([A, B].map(st))).every((s) => s.sfuMode), 'two people left: still on the SFU for the first seconds');
    const r10 = await until(async () => (await Promise.all([A, B].map(st))).every((s) => !s.sfuMode), 10000); check(r10 >= 0, `then back to direct connections (${Date.now() - ts} ms after the others left)`);
    check((await until(async () => (await flows(A, ['B'], 1000)) && (await flows(B, ['A'], 1000)), 15000)) >= 0 && (await st(A)).peers.every((x) => x.pc), '1:1 over a direct connection plays both ways');
    const C2 = await join('C', { init: fast }), D4 = await join('D', { init: fast, silent: true });
    const r11 = await until(async () => (await Promise.all([A, B, C2, D4].map(st))).every((s) => s.sfuMode && s.up), 20000); check(r11 >= 0, `two more join: the room goes to the SFU again (${r11} ms)`);
    for (const p of [A, B, C2, D4]) await leavePage(p);
    errs.splice(0, errs.length, ...errs.filter((e) => !/pull|sfu/i.test(e))); // warnings about refused, hung and offline calls are what this run provokes
  } else if (MODE !== 'move') {
    for (const n of ['A', 'B', 'C', 'D']) { if (FAKE) fake.dead = true; pages.push(await join(n, MODE === 'fallback' ? { spy } : {})); if (n === 'C') { await sleep(3000); for (const p of pages) await p.evaluate(() => { window.__gaps = {}; }); } await pages[0].waitForTimeout(MODE === 'choreo' ? 1500 : 1000); }
    if (MODE === 'choreo') {
      await pages[0].waitForTimeout(9000);
      for (const [i, p] of pages.entries()) {
        const r = await p.evaluate(() => { const g = window.__glass; return { sfuMode: g.S.sfuMode, session: !!g.S.sfu?.sessionId, senders: Object.keys(g.S.sfu?.senders || {}), peers: [...g.peers.values()].map((x) => ({ tracks: x.stream.getTracks().map((t) => t.kind).sort().join(','), pulled: x.pulled, info: !!x.sfuInfo })) }; });
        console.log('peer', 'ABCD'[i], JSON.stringify(r));
        check(r.sfuMode && r.session && r.senders.length === 3, `${'ABCD'[i]} is in SFU mode with a session and 3 published tracks`);
        check(r.peers.length === 3, `${'ABCD'[i]} sees the 3 others as tiles`);
      }
      await pages[0].screenshot({ path: 'shots/sfu-room.png' });
      // a peer leaves: tracks are closed via the API without errors, tile disappears
      await pages[3].dblclick('#bLeave'); await pages[0].waitForTimeout(2500);
      check((await pages[0].$$('.tile:not(.self)')).length === 2, 'peer-left removes tile in SFU mode');
    } else { // fallback: media cannot reach the SFU. One attempt is not proof (15 s), the second one is: then the room must drop back to direct connections
      if (FAKE) { await pages[0].waitForTimeout(6000); check((await Promise.all(pages.map(st))).every((s) => s.sfuMode && !s.up), 'the room switched to the SFU, no media path comes up'); await pages[0].waitForTimeout(8000); check((await Promise.all(pages.map(st))).every((s) => s.sfuMode), 'still trying after 14 s (one failed attempt does not move the room)'); await pages[0].waitForTimeout(24000); }
      else await pages[0].waitForTimeout(38000);
      for (const [i, p] of pages.entries()) check(await p.evaluate(() => !window.__glass.S.sfuMode), `${'ABCD'[i]} fell back to direct connections`);
      if (FAKE) check(fake.log.filter((x) => x.op === 'new').length >= 8, 'every participant tried twice before the room gave up');
      await pages[0].waitForTimeout(6000);
      check(await pages[0].evaluate(() => [...document.querySelectorAll('.tile:not(.self) video')].filter((v) => v.videoWidth > 0).length === 3), 'all 3 remote videos flow again over direct connections'); if (FAKE) { const g = Math.round(Math.max(...(await Promise.all(pages.slice(0, 3).map((p) => p.evaluate(() => window.__gaps)))).flatMap((x) => ['A', 'B', 'C'].map((n) => x[n] || 0)))); check(g < 1500, `the three who were talking heard each other all the time: the longest silence ${g} ms`); }
      if (FAKE) errs.splice(0, errs.length, ...errs.filter((e) => !/pull|sfu/i.test(e)));
    }
  }
} catch (e) { console.error(e); ok = false; }
console.log('errors:', [...new Set(errs)].slice(0, 6)); await b.close(); srv.kill(); fakeSrv?.close(); fakeSrv?.closeAllConnections?.(); console.log(ok ? 'SFU TEST OK' : 'SFU TEST FAILED'); process.exit(ok ? 0 : 1);
