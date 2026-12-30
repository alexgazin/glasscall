// Media tuning: who sets up whose encoder (SDP), codec preferences, bitrate ceilings, tile-size and health hints, redundant audio, loss mode and the audio-first pause.
//   node test/media.mjs                -> everything
//   node test/media.mjs sdp hint       -> only these parts (sdp codec ceiling hint old pause loss)
// 'pause' squeezes ALL loopback UDP with tc for a while (needs root + tc, skipped otherwise); 'loss' runs the call through a UDP relay in this process that delays and drops packets.
// Never run it next to another test.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import dgram from 'node:dgram';
import { oldAmbient } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const only = process.argv.slice(2); const want = (n) => !only.length || only.includes(n);
const PORT = +process.env.PORT || 3191; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';

// ---------- browser helpers ----------
let browser;
const mk = async (name, room, { id, join = true, init, arg, init2, route, ua, viewport = { width: 1100, height: 760 }, dpr = 1, ls = {} } = {}) => {
  const ctx = await browser.newContext({ permissions: ['camera', 'microphone'], viewport, deviceScaleFactor: dpr, ...(ua ? { userAgent: ua } : {}) });
  await ctx.addInitScript(({ id, ls }) => {
    window.__noIdle = window.__robot = true; if (id && !sessionStorage.getItem('gc-id')) sessionStorage.setItem('gc-id', id); for (const [k, v] of Object.entries(ls)) if (localStorage.getItem(k) == null) localStorage.setItem(k, v);
    // every signal the page sends or gets is recorded (hints are counted, descriptions inspected)
    window.__sig = { out: [], in: [] }; const OW = window.WebSocket;
    window.WebSocket = class extends OW {
      constructor(...a) { super(...a); this.addEventListener('message', (e) => { try { const m = JSON.parse(e.data); if (m.type === 'signal') window.__sig.in.push({ t: performance.now(), ...m.data }); } catch {} }); }
      send(d) { try { const m = JSON.parse(d); if (m.type === 'signal') window.__sig.out.push({ t: performance.now(), ...m.data }); } catch {} super.send(d); }
    };
  }, { id, ls });
  if (init) await ctx.addInitScript(init, arg); if (init2) await ctx.addInitScript(init2);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); p.name = name; if (route) await route(p);
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.waitForTimeout(1200); if (join) { await p.click('#joinBtn'); await p.waitForTimeout(500); } return p;
};
const frames = (p) => p.evaluate(() => [...document.querySelectorAll('.tile:not(.self) video')].map((v) => (v.videoWidth ? v.getVideoPlaybackQuality().totalVideoFrames : -1)));
const flowing = async (p, n = 1, ms = 1500) => { const a = await frames(p); await p.waitForTimeout(ms); const b = await frames(p); return a.length === n && b.length === n && b.every((t, i) => t > 0 && t > a[i] + ms / 250); };
const until = async (fn, ms, step = 500) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return Date.now() - t0; await wait(step); } return -1; };
const close = async (...ps) => { for (const p of ps) await p.context().close(); };
// one look at the first (or named) connection of a page: descriptions, sender settings, stats
const look = (p, who) => p.evaluate(async (who) => {
  const g = window.__glass, x = [...g.peers.values()].find((q) => !who || q.name === who); if (!x?.pc) return null; const pc = x.pc, o = { codecs: {} };
  (await pc.getStats()).forEach((r) => { if (r.type === 'codec') o.codecs[r.id] = r; else if (r.type === 'outbound-rtp') o['out' + r.kind + (r.mid === '2' || r.mid === '3' ? r.mid : '')] = r; else if (r.type === 'inbound-rtp') o['in' + r.kind + (r.mid === '2' || r.mid === '3' ? r.mid : '')] = r; else if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') o.pair = r; });
  const sec = (sdp, i) => (sdp || '').split(/(?=^m=)/m)[i] || '', fmtp = (s, name) => { const pt = (new RegExp(`a=rtpmap:(\\d+) ${name}/`, 'i').exec(s) || [])[1]; return pt ? (new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`).exec(s) || [])[1] || '' : null; };
  const L = pc.currentLocalDescription?.sdp, R = pc.currentRemoteDescription?.sdp, vp = x.vSender?.getParameters(), ap = x.aSender?.getParameters(), vc = o.codecs[o.outvideo?.codecId], ac = o.codecs[o.outaudio?.codecId];
  const starts = [...sec(R, 2).matchAll(/x-google-start-bitrate=(\d+)/g)].map((m) => +m[1]), vpts = [...sec(R, 2).matchAll(/a=rtpmap:(\d+) (?!rtx|red|ulpfec|flexfec)/g)].length;
  return { v: x.v, polite: x.polite, startK: x.startK, ufrag: (/a=ice-ufrag:(\S+)/.exec(L) || [])[1], sig: pc.signalingState,
    localOpus: fmtp(sec(L, 1), 'opus'), remoteOpus: fmtp(sec(R, 1), 'opus'), localShare: fmtp(sec(L, 3), 'opus'), localMline: (/^m=audio[^\r\n]*/.exec(sec(L, 1)) || [''])[0], remoteMline: (/^m=audio[^\r\n]*/.exec(sec(R, 1)) || [''])[0],
    localStart: /x-google-start-bitrate/.test(L || ''), remoteStarts: [...new Set(starts)], remoteStartOnAll: starts.length === vpts && vpts > 0, looks: (R || '').split(/(?=^m=)/m).filter((x) => /^m=video/.test(x)).map((x) => +(/^b=AS:(\d+)/m.exec(x) || [])[1] || 0),
    sendOpus: ac?.sdpFmtpLine || '', statAudio: ac?.mimeType || '', sendAudio: ap?.codecs?.[0]?.mimeType || '', audioMax: ap?.encodings?.[0]?.maxBitrate, audioEnc: o.outaudio?.targetBitrate || 0, audioBytes: o.outaudio?.bytesSent || 0, inAudioPkts: o.inaudio?.packetsReceived || 0, inAudioEnergy: o.inaudio?.totalAudioEnergy || 0,
    videoCodec: vc?.mimeType || '', enc: vp?.encodings?.[0] || {}, deg: vp?.degradationPreference, outH: o.outvideo?.frameHeight || 0, outW: o.outvideo?.frameWidth || 0, outFps: o.outvideo?.framesPerSecond || 0, target: Math.round((o.outvideo?.targetBitrate || 0) / 1000), videoBytes: o.outvideo?.bytesSent || 0,
    avail: Math.round((o.pair?.availableOutgoingBitrate || 0) / 1000), rtt: Math.round((o.pair?.currentRoundTripTime || 0) * 1000), inH: o.invideo?.frameHeight || 0, inFrames: o.invideo?.framesDecoded || 0, frozen: o.invideo?.totalFreezesDuration || 0, inLost: o.invideo?.packetsLost || 0, inPkts: o.invideo?.packetsReceived || 0, inRetx: o.invideo?.retransmittedPacketsReceived, inNack: o.invideo?.nackCount,
    jbVideo: x.vRecv ? x.vRecv.jitterBufferTarget : undefined, jbAudio: pc.getReceivers().filter((r) => r.track.kind === 'audio').map((r) => r.jitterBufferTarget), net: g.net(x.id), hint: x.hint ? { ...x.hint } : null, rxh: x.rxh ? { lv: x.rxh.lv, loss: +x.rxh.loss.toFixed(3), jb: x.rxh.jb, rtt: Math.round(x.rxh.rtt || 0) } : null, vp: !!x.vp, t: performance.now() };
}, who);
const kbps = async (p, key, ms = 3000, who) => { const a = await look(p, who); await p.waitForTimeout(ms); const b = await look(p, who); return Math.round(((b[key] - a[key]) * 8) / (b.t - a.t)); };
const audible = async (p, who, ms = 2500) => { const a = await look(p, who); await p.waitForTimeout(ms); const b = await look(p, who); return b.inAudioPkts - a.inAudioPkts > ms / 40 && b.inAudioEnergy > a.inAudioEnergy; }; // packets arrive AND they decode to something that is not silence
const stereo = (fmtp) => (/(?:^|;)stereo=(\d)/.exec(fmtp || '') || [])[1]; // ('sprop-stereo' is another parameter)
const tile = (p) => p.evaluate(() => { const t = document.querySelector('.tile:not(.self)'); return t ? { cls: t.className, chip: getComputedStyle(t.querySelector('.pausechip')).display !== 'none' ? t.querySelector('.pausechip').textContent : '', badge: t.querySelector('.state[data-s="weak"]')?.textContent || '' } : null; });

const near = (x, k) => Math.abs(x - k) <= 3000, gets = (p, k, ms = 15000) => until(async () => near((await look(p)).audioEnc, k), ms, 300); // what the ENCODER of the voice gets: the ceiling is up to 32 kbit/s higher, because the browser takes the headers out of it

// ---------- who sets up whose encoder ----------
async function sdpPart() {
  console.log('--- SDP: every side sets up its own encoders from the description it receives');
  // the first value the bandwidth estimate shows is where it started: sample it as early as possible
  const early = () => { window.__early = {}; const iv = setInterval(async () => { const g = window.__glass; if (!g) return; for (const x of g.peers.values()) { if (!x.pc || window.__early[x.id]) continue; try { (await x.pc.getStats()).forEach((r) => { if (r.type === 'candidate-pair' && r.nominated && r.availableOutgoingBitrate > 0 && !window.__early[x.id]) window.__early[x.id] = Math.round(r.availableOutgoingBitrate / 1000); }); } catch {} } }, 40); setTimeout(() => clearInterval(iv), 20000); };
  const A = await mk('Anna', 'sdp1', { id: 'aaaa-1', init: early }), B = await mk('Boris', 'sdp1', { id: 'bbbb-2', init: early, ua: MOBILE_UA, ls: { 'gc-quality': 'saver' } }); await A.waitForTimeout(6000);
  let a = await look(A), b = await look(B);
  check(a.v >= 5 && b.v === a.v && (await flowing(A)) && (await flowing(B)), 'two current clients connect, video both ways');
  check(a.startK === 1000 && b.startK > 200 && b.startK < 700, `start bitrate is modest and never above the preset's ceiling (computer/Maximum ${a.startK}, phone/Saver ${b.startK} kbit/s)`);
  check(a.remoteStarts.join() === String(a.startK) && a.remoteStartOnAll && b.remoteStarts.join() === String(b.startK) && b.remoteStartOnAll && !a.localStart && !b.localStart, 'it is written into the description we RECEIVE, on every video codec (VP8 has no fmtp line of its own), and not into our own');
  check([a, b].every((x) => x.looks.length >= 1 && x.looks.every((k) => k >= 20000)), `every video line of it says how far the browser may look for the end of the line (${a.looks}, ${b.looks} kbit/s; without it: 5000)`);
  const ea = await A.evaluate(() => Object.values(window.__early)[0]), eb = await B.evaluate(() => Object.values(window.__early)[0]);
  check(Math.abs(ea - a.startK) < a.startK * 0.2 && Math.abs(eb - b.startK) < b.startK * 0.2, `... and it is OUR estimate that starts there (first estimate ${ea} vs ${a.startK}, ${eb} vs ${b.startK}), not the other side's`);
  check(stereo(a.localOpus) === '1' && stereo(b.localOpus) === '1' && stereo(a.sendOpus) === '0' && stereo(b.sendOpus) === '0' && !/maxaveragebitrate/.test(a.localOpus), `we always say we can PLAY stereo, voice is SENT mono (local "${a.localOpus}", send codec "${a.sendOpus}")`);
  check(stereo(a.localShare) === '1' && stereo(b.localShare) === '1' && /sprop-stereo=1/.test(a.localShare), `the sound of a shared screen goes in stereo ("${a.localShare}")`);
  // redundant audio
  check(a.sendAudio === 'audio/red' && b.sendAudio === 'audio/red' && a.statAudio === 'audio/opus' && a.net.red && b.net.red && /^m=audio \S+ \S+ 63 111 /.test(a.localMline), `redundant audio (RED) is negotiated both ways, statistics still name Opus (sender's first codec ${a.sendAudio}, stats ${a.statAudio}, "${a.localMline.slice(0, 40)}")`);
  const ga = await gets(A, 128000), gb = await gets(B, 24000); a = await look(A); b = await look(B); check(ga >= 0 && gb >= 0 && a.audioMax >= 128000 && a.audioMax <= 160000 && b.audioMax <= 56000, `the encoder of the voice on a wide line gets 128 kbit/s, Saver 24 (${a.audioEnc} of ${a.audioMax}, ${b.audioEnc} of ${b.audioMax}; after ${ga}, ${gb} ms)`);
  check((await audible(A)) && (await audible(B)), 'sound arrives and is not silence, both ways');
  // ICE restart: the same start value again, so bandwidth estimation is not restarted by the description
  const u0 = a.ufrag, t0 = a.target;
  await (a.polite ? B : A).evaluate(() => [...window.__glass.peers.values()][0].pc.restartIce());
  const tr = await until(async () => { const x = await look(A); return x.ufrag !== u0 && x.sig === 'stable'; }, 10000, 200); await A.waitForTimeout(1500); a = await look(A); b = await look(B);
  check(tr >= 0 && a.remoteStarts.join() === String(a.startK) && b.remoteStarts.join() === String(b.startK), `after an ICE restart the descriptions carry the same start values (${a.remoteStarts}, ${b.remoteStarts})`);
  check(a.target > Math.min(t0, 6000) * 0.6 /* (a new way: the browser measures the line anew and stands at 5 to 6 Mbit/s for a moment) */ && (await flowing(A)) && (await flowing(B)), `the picture goes on at its bitrate (${t0} -> ${a.target} kbit/s)`);
  // Studio sound: a plain offer/answer round, OUR microphone becomes stereo, the other side's stays mono
  const stereoTone = () => { const g = window.__glass, p = [...g.peers.values()][0], ctx = new AudioContext(), osc = ctx.createOscillator(), pan = ctx.createStereoPanner(), dst = ctx.createMediaStreamDestination(); dst.channelCount = 2; osc.frequency.value = 440; pan.pan.value = -1; osc.connect(pan); pan.connect(dst); osc.start(); ctx.resume(); return p.aSender.replaceTrack(dst.stream.getAudioTracks()[0]); }; // a tone in the LEFT channel only
  const balance = () => new Promise((res) => { const g = window.__glass, p = [...g.peers.values()][0], ctx = new AudioContext(), src = ctx.createMediaStreamSource(new MediaStream(p.stream.getAudioTracks())), sp = ctx.createChannelSplitter(2), an = [ctx.createAnalyser(), ctx.createAnalyser()]; src.connect(sp); sp.connect(an[0], 0); sp.connect(an[1], 1); ctx.resume();
    setTimeout(() => { const rms = an.map((x) => { const b = new Float32Array(x.fftSize); x.getFloatTimeDomainData(b); return Math.sqrt(b.reduce((s, v) => s + v * v, 0) / b.length); }); ctx.close(); res(rms.map((v) => +v.toFixed(4))); }, 1500); });
  await A.evaluate(stereoTone); await A.waitForTimeout(1200); const mono = await B.evaluate(balance);
  check(mono[0] > 0.01 && Math.abs(mono[0] - mono[1]) < mono[0] * 0.2, `outside Studio a signal that sits in the left channel only is sent mono: both ears get it (left ${mono[0]}, right ${mono[1]})`);
  const sigA0 = await A.evaluate(() => window.__sig.out.length + window.__sig.in.length); const u1 = (await look(A)).ufrag;
  await A.evaluate(() => document.querySelector('#studioBtn').click());
  const ts = await until(async () => stereo((await look(A)).sendOpus) === '1', 8000, 200); await A.waitForTimeout(800); a = await look(A); b = await look(B);
  check(ts >= 0 && stereo(a.sendOpus) === '1' && stereo(b.sendOpus) === '0', `Studio on one side: ITS microphone is sent in stereo, the other side's stays mono (stereo=${stereo(a.sendOpus)}, stereo=${stereo(b.sendOpus)}) after ${ts} ms`);
  check(a.ufrag === u1 && a.sig === 'stable', 'by a plain offer/answer round, without an ICE restart');
  check(a.sendAudio === 'audio/opus' && b.sendAudio === 'audio/red' && a.audioMax === 192000, `Studio sends plain Opus at 192 kbit/s (no redundancy), the other side keeps RED (${a.sendAudio}, ${b.sendAudio})`);
  await A.evaluate(stereoTone); await A.waitForTimeout(1200); const st = await B.evaluate(balance);
  check(st[0] > 0.01 && st[1] < st[0] * 0.2, `... and the listener really plays stereo: the left-only tone stays left (left ${st[0]}, right ${st[1]})`);
  // back to voice (through the noise-reduction switch, which leaves Studio)
  await A.evaluate(() => document.querySelector('#denoiseBtn').click());
  const tb = await until(async () => stereo((await look(A)).sendOpus) === '0', 8000, 200); await gets(A, 128000); a = await look(A);
  check(tb >= 0 && a.sendAudio === 'audio/red' && near(a.audioEnc, 128000), `leaving Studio (also through the noise-reduction switch) makes the voice mono with RED again, at the RED budget (${a.audioMax / 1000} kbit/s)`);
  await B.evaluate(() => document.querySelector('#studioBtn').click()); // the same from the other role (one side offers, the other has to ask for the offer)
  const tp = await until(async () => stereo((await look(B)).sendOpus) === '1', 8000, 200); a = await look(A); b = await look(B);
  check(tp >= 0 && stereo(a.sendOpus) === '0' && b.sendAudio === 'audio/opus', `Studio from the other role works the same (${a.polite ? 'offering' : 'asking'} side toggled, ${tp} ms)`);
  check((await audible(A)) && (await audible(B)) && (await flowing(A)) && (await flowing(B)), 'sound and picture go on both ways');
  await B.evaluate(() => document.querySelector('#bCam').click()); await B.waitForTimeout(1500); await B.evaluate(() => document.querySelector('#studioBtn').click()); // (without a camera the picture ladder does not look at this connection at all)
  const tn = await until(async () => { const x = await look(B); return x.sendAudio === 'audio/red' && near(x.audioEnc, 24000); }, 9000, 200); b = await look(B); // (this side is on Saver, 24 for the encoder)
  check(tn >= 0 && stereo(b.sendOpus) === '0' && (await audible(A)), `leaving Studio with the camera off: the voice is back at the RED budget all the same (${b.audioEnc / 1000} of ${b.audioMax / 1000} kbit/s after ${tn} ms)`);
  await close(A, B);
  // a browser that does not offer redundant audio at all (Firefox): plain Opus towards it, at the plain budget
  const noRed = () => { const o = RTCRtpTransceiver.prototype.setCodecPreferences; RTCRtpTransceiver.prototype.setCodecPreferences = function (list) { return o.call(this, list.filter((c) => String(c.mimeType).toLowerCase() !== 'audio/red')); }; };
  const C = await mk('Clara', 'sdp2', { id: 'aaaa-1' }), D = await mk('Dan', 'sdp2', { id: 'bbbb-2', init: noRed }); await C.waitForTimeout(6000);
  await gets(C, 128000); const c = await look(C), d = await look(D);
  check(!/ 63( |$)/.test(d.localMline) && c.sendAudio === 'audio/opus' && !c.net.red && near(c.audioEnc, 128000) && d.sendAudio === 'audio/red', `a peer that does not offer RED ("${d.localMline.slice(0, 44)}") gets plain Opus, 128 kbit/s on a wide line; it may still send RED to us (${d.sendAudio})`);
  check((await audible(C)) && (await audible(D)) && (await flowing(C)) && (await flowing(D)), 'sound and picture both ways');
  await close(C, D);
}

// ---------- codec preferences ----------
async function codecPart() {
  console.log('--- codec preferences come from what we can RECEIVE; a refused order falls back to the full unsorted list');
  const spy = (refuse) => { window.__prefs = []; const o = RTCRtpTransceiver.prototype.setCodecPreferences; RTCRtpTransceiver.prototype.setCodecPreferences = function (list) { if (list.some((c) => /^video\//.test(c.mimeType))) { window.__prefs.push(list.map((c) => c.mimeType + ' ' + (c.sdpFmtpLine || ''))); if (refuse && window.__prefs.length === 1) throw new DOMException('refused', 'InvalidModificationError'); } return o.call(this, list); }; };
  const A = await mk('Anna', 'codec1', { id: 'aaaa-1', init: spy, arg: true }), B = await mk('Boris', 'codec1', { id: 'bbbb-2', init: spy, arg: false }); await A.waitForTimeout(6000);
  const caps = (p) => p.evaluate(() => ({ recv: RTCRtpReceiver.getCapabilities('video').codecs.map((c) => c.mimeType + ' ' + (c.sdpFmtpLine || '')), send: RTCRtpSender.getCapabilities('video').codecs.map((c) => c.mimeType + ' ' + (c.sdpFmtpLine || '')), prefs: window.__prefs }));
  const a = await caps(A), b = await caps(B), recvOnly = b.recv.filter((c) => !b.send.includes(c));
  check(b.prefs.length === 2 && b.prefs[0].length === b.recv.length && [...b.prefs[0]].sort().join() === [...b.recv].sort().join() && b.prefs[0][0].startsWith('video/VP9'), `the list is the receiver's capabilities, complete (${b.recv.length} entries, ${recvOnly.length} of them decode-only), best codec first (${b.prefs[0][0]})`);
  check(a.prefs.length === 3 && a.prefs[1].join() === a.recv.join(), 'a browser that refuses the sorted list gets the same list unsorted: no codec is lost');
  const va = (await look(A)).videoCodec, vb = (await look(B)).videoCodec;
  check((await flowing(A)) && (await flowing(B)) && va === 'video/VP9' && vb === 'video/VP8', `the call connects either way (towards the sorted side ${va}, towards the browser's own order ${vb})`);
  await A.click('#bMore'); await A.click('#mStats'); await A.waitForTimeout(2500);
  check(/codec order|порядок кодеков/.test(await A.innerText('#stats')) && !/codec order|порядок кодеков/.test(await B.evaluate(() => { document.querySelector('#stats').hidden = false; return new Promise((r) => setTimeout(() => r(document.querySelector('#stats').innerText), 2500)); })), 'the stats panel says so, and only there');
  await close(A, B);
}

// ---------- bitrate ceilings ----------
async function ceilingPart() {
  console.log('--- bitrate ceiling follows codec, device, preset, group and the picture really sent');
  // dense screens, so that every tile can show full HD and the numbers below are the plain table values
  const big = { width: 1600, height: 900 }, dpr = 2, MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'; // (a Mac asks for H.264 first, Linux for VP9)
  const near = (x, y) => Math.abs(x - y) <= 1000;
  const A = await mk('Anna', 'ceil1', { id: 'aaaa-1', viewport: big, dpr }), M = await mk('Misha', 'ceil1', { id: 'bbbb-2', viewport: big, dpr, ua: MOBILE_UA, ls: { 'gc-quality': 'balanced' } }); await A.waitForTimeout(14000); /* (a call of two begins with an open ceiling; a clean picture goes down to the plain bits after ten seconds) */
  let a = await look(A), m = await look(M);
  check(a.videoCodec === 'video/H264' && m.videoCodec === 'video/H264', `a phone sends what its chip can pack, whatever the other side likes best (${a.videoCodec}, ${m.videoCodec})`);
  check(near(a.enc.maxBitrate, 6000000) && a.net.cap === 6000, `computer, Maximum, 1:1, 1080p H.264: ${a.enc.maxBitrate / 1e6} Mbit/s (was 10)`);
  check(near(m.enc.maxBitrate, 2262000), `phone, Balanced, 1:1, 1080p H.264: ${(m.enc.maxBitrate / 1e6).toFixed(2)} Mbit/s (was 2.2)`);
  const C = await mk('Sasha', 'ceil1', { id: 'cccc-3', viewport: big, dpr, ua: MAC_UA }); await A.waitForTimeout(9000);
  a = await look(A, 'Misha'); const ac = await look(A, 'Sasha'), ca = await look(C, 'Anna'); m = await look(M, 'Anna');
  check(near(a.enc.maxBitrate, 4500000) && near(ac.enc.maxBitrate, 4500000) && ca.videoCodec === 'video/VP9' && near(ca.enc.maxBitrate, 3375000), `three people: ${a.enc.maxBitrate / 1e6} Mbit/s per connection for H.264, ${ca.enc.maxBitrate / 1e6} for VP9`);
  check(Math.round(m.net.top) === 720 && m.enc.scaleResolutionDownBy === 1.5 && near(m.enc.maxBitrate, 848250), `a phone in a 3-person call sends 720p per connection, not two 1080p streams (top ${m.net.top}, ${(m.enc.maxBitrate / 1e3).toFixed(0)} kbit/s)`);
  check(Math.abs(a.net.cap * 1000 - a.enc.maxBitrate) <= 500 && !a.net.low && !m.net.low, 'the ladder plans with the same number the encoder is given; nobody is flagged as a weak link');
  await close(A, M, C);
}

// ---------- an upright phone in a call of two ----------
async function phonePart() {
  console.log('--- an upright phone: the picture fills three quarters of its height, so it needs all the lines there are');
  const A = await mk('Anna', 'upright', { id: 'aaaa-1', viewport: { width: 1280, height: 800 } }), B = await mk('Boris', 'upright', { id: 'bbbb-2', viewport: { width: 390, height: 844 }, dpr: 3 });
  await until(async () => (await look(A)).hint?.h > 0, 15000, 500); await A.waitForTimeout(6000); /* (it begins with the whole picture: what counts is what is left once the phone has said what it wants) */ const d = await until(async () => (await look(A)).outH === 1080, 8000, 500), box = await B.evaluate(() => { const v = document.querySelector('.tile:not(.self) video'); return [v.clientWidth, v.clientHeight, getComputedStyle(v).objectFit]; }), a = await look(A);
  check(d >= 0 && a.hint?.h >= 900, `the phone draws it ${box[0]}x${box[1]} (${box[2]}), asks for ${a.hint?.h} lines and gets ${a.outH}`);
  await close(A, B);
}

// ---------- hints from the receiving side ----------
async function hintPart() {
  console.log('--- the receiver tells the sender how big the picture is on its screen, and whether it stutters');
  const A = await mk('Anna', 'hint1', { id: 'aaaa-1', viewport: { width: 1920, height: 1080 } }), B = await mk('Boris', 'hint1', { id: 'bbbb-2', viewport: { width: 500, height: 400 } }); await A.waitForTimeout(14000);
  const shown = (p) => p.evaluate(() => { const v = document.querySelector('.tile:not(.self) video'); return Math.round(Math.min(v.videoWidth, v.videoHeight) * (getComputedStyle(v).objectFit === 'contain' ? Math.min : Math.max)(v.clientWidth / v.videoWidth, v.clientHeight / v.videoHeight)); }); // short side of the picture as it is drawn, px
  let a = await look(A), b = await look(B); const px = await shown(B);
  check(a.hint && Math.abs(a.hint.h - px) <= 4 && px < 360 && a.hint.cap === 360 && Math.round(a.net.top) === 360 && a.outH === 360 && !a.net.low, `a small window on the other side (it shows ${px} px): we send ${a.outW}x${a.outH}, not 1080p, and that is not a "weak link"`);
  check(a.enc.maxBitrate === 750000 && b.outH === 1080, `the ceiling follows the smaller picture (${a.enc.maxBitrate / 1e3} kbit/s); the big window still gets ${b.outH}p`);
  await B.click('#bMore'); await B.click('#mStats'); await B.waitForTimeout(2500);
  check((await tile(B)).badge === '' && !/360/.test(await B.evaluate(() => [...document.querySelectorAll('#statsBody .verdict, #statsBody .dg')].map((e) => e.textContent).join())), 'the small window shows no "360p" warning for a picture it asked for itself');
  await B.setViewportSize({ width: 1920, height: 1080 }); const tu = await until(async () => (await look(A)).net.top === 1080, 12000, 250);
  check(tu >= 0 && tu < 7000, `the window grows: the full picture is back on the ladder after ${tu} ms`);
  const tf = await until(async () => { const x = await look(A); return x.net.top === 1080 && x.outH === 1080 && !x.net.low; }, 40000, 500); check(tf >= 0, `... and on the wire (1080p after ${tf} ms)`);
  await B.setViewportSize({ width: 500, height: 400 }); await B.waitForTimeout(2500); const quick = (await look(A)).net.top;
  const td = await until(async () => (await look(A)).net.top === 360, 15000, 250);
  check(quick === 1080 && td >= 0, `the window shrinks: nothing for the first seconds (a layout animation must not flap it), then the smaller picture (${td + 2500} ms)`);
  const hints = (await B.evaluate(() => window.__sig.out.filter((x) => x.hint).map((x) => Math.round(x.t)))), gaps = hints.slice(1).map((t, i) => t - hints[i]);
  check(hints.length >= 3 && hints.length <= 8 && Math.min(...gaps) >= 2400, `${hints.length} hint messages in ${Math.round((hints.at(-1) - hints[0]) / 1000)} s, never closer than 2.5 s (${Math.min(...gaps)} ms)`);
  // the health level: forged from the other page, as if its picture were bad although our own numbers are fine
  await B.setViewportSize({ width: 1920, height: 1080 }); await until(async () => { const x = await look(A); return x.net.top === 1080 && x.outH === 1080 && !x.net.low; }, 40000, 500); await A.waitForTimeout(1000);
  const say = (lv) => B.evaluate((lv) => { const g = window.__glass, p = [...g.peers.values()][0]; g.S.ws.send(JSON.stringify({ type: 'signal', to: p.id, data: { g: p.gen, hint: { h: p.tx.sh, lv, f: 3, q: 0, vp: 0 } } })); }, lv);
  await say(2); await A.waitForTimeout(3000); await say(2); await A.waitForTimeout(1500); const one = (await look(A)).net.rung; await A.waitForTimeout(1500); await say(2); // (one short stop of the line is reported twice: that alone must not shrink the picture)
  const ts = await until(async () => (await look(A)).net.rung === 720, 4000, 200); a = await look(A);
  check(one === 1080 && ts >= 0 && a.net.low, `two bad reports (one short stop) change nothing, a third one in a row steps the picture down one size (${one}p -> ${a.net.rung}p)`);
  for (let i = 0; i < 4; i++) { await A.waitForTimeout(3000); await say(1); } a = await look(A);
  check(a.net.rung === 720, `while the viewer still reports stutter there is no climbing back (${a.net.rung}p after 12 s)`);
  const tc = await until(async () => (await look(A)).net.rung === 1080, 30000, 500); check(tc >= 0, `reports stop: the ordinary ladder climbs back (${tc} ms)`);
  await say(2); await A.waitForTimeout(3000); await B.evaluate(() => { const g = window.__glass, p = [...g.peers.values()][0]; g.S.ws.send(JSON.stringify({ type: 'signal', to: p.id, data: { g: p.gen, hint: { h: 'x', lv: 9, f: {}, vp: 'no', junk: 'y'.repeat(2000) } } })); }); await A.waitForTimeout(1000); a = await look(A);
  check(a.hint.lv === 0 && a.hint.h === 0 && a.net.top === 1080 && !a.vp && (await flowing(A)) && (await flowing(B)), 'a junk hint is harmless');
  // the picture stops without a word (as from a client that knows no "paused" message) while the sound goes on; and a page in the background reports nothing
  const lvs = () => B.evaluate(() => window.__sig.out.filter((x) => x.hint && x.t > (window.__mark || 0)).map((x) => x.hint.lv)), enc = (on) => A.evaluate((on) => { const g = window.__glass, p = [...g.peers.values()][0]; return p.vSender.replaceTrack(on ? g.S.videoTrack : null); }, on); // the camera track is taken off the wire, nobody is told
  await B.evaluate(() => { window.__mark = performance.now(); Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); }); await enc(false); await B.waitForTimeout(9000);
  check((await lvs()).every((x) => x === 0) && !/vpaused/.test((await tile(B)).cls), `a page in the background judges nothing: no bad report in 9 s without a single frame (${(await lvs()).length} hints)`);
  await B.evaluate(() => { delete document.visibilityState; }); const tv = await until(async () => /vpaused/.test((await tile(B)).cls), 12000, 500); const tb = await tile(B);
  check(tv >= 0 && /Video stopped|Видео остановилось/.test(tb.chip) && (await lvs()).includes(2), `visible again: after ${tv} ms without frames the tile says "${tb.chip}" instead of showing a frozen frame, and the sender is told`);
  a = await look(A); check(a.net.rung === 1080 && !a.net.low, 'the sender does not shrink a picture it is not sending at all');
  await enc(true); const tg = await until(async () => !/vpaused/.test((await tile(B)).cls), 6000, 250); check(tg >= 0 && (await flowing(B)), `frames come back: the label is gone after ${tg} ms`);
  await close(A, B);
}

// ---------- a peer that still runs the previous client ----------
async function oldPart() {
  for (const [rev, v] of [['0960cbb', 2], ['9c023c0', 0]]) for (const answering of [false, true]) { // both roles: the side with the smaller id makes the offers
    console.log(`--- sound with a stale tab (client ${rev}, protocol ${v}), the new client ${answering ? 'answers' : 'offers'}`);
    const oldApp = sh(`git show ${rev}:public/app.js`), oldHtml = sh(`git show ${rev}:public/index.html`), oldCss = sh(`git show ${rev}:public/styles.css`), room = 'old' + v + (answering ? 'a' : 'o'); // a stale tab is the whole old page: its own markup, styles and script
    const N = await mk('New', room, { id: answering ? 'cccc-3' : 'aaaa-1' }), O = await mk('Old', room, { id: 'bbbb-2', route: async (p) => { await p.route('**/ambient.js*', oldAmbient); await p.route('**/app.js*', (r) => r.fulfill({ body: oldApp, contentType: 'text/javascript; charset=utf-8' })); await p.route('**/styles.css*', (r) => r.fulfill({ body: oldCss, contentType: 'text/css; charset=utf-8' })); await p.route('**/r/' + room, (r) => r.fulfill({ body: oldHtml, contentType: 'text/html; charset=utf-8' })); } }); await N.waitForTimeout(7000);
    const lookOld = () => O.evaluate(async () => { const x = [...window.__glass.peers.values()][0], o = { codecs: {} }; (await x.pc.getStats()).forEach((r) => { if (r.type === 'codec') o.codecs[r.id] = r; else if (r.type === 'outbound-rtp' && r.kind === 'audio' && r.mid === '0') o.out = r; else if (r.type === 'inbound-rtp' && r.kind === 'audio' && r.mid === '0') o.in = r; });
      const ap = x.aSender.getParameters(); return { sendOpus: o.codecs[o.out?.codecId]?.sdpFmtpLine || '', sendAudio: ap.codecs?.[0]?.mimeType, audioMax: ap.encodings?.[0]?.maxBitrate, inAudioPkts: o.in?.packetsReceived || 0, inAudioEnergy: o.in?.totalAudioEnergy || 0, remote: x.pc.currentRemoteDescription.sdp, t: performance.now() }; });
    const heard = async () => { const a = await lookOld(); await O.waitForTimeout(2500); const b = await lookOld(); return b.inAudioPkts - a.inAudioPkts > 60 && b.inAudioEnergy > a.inAudioEnergy; };
    let n = await look(N), o = await lookOld();
    check(n.v === v && n.polite === answering && (await flowing(N)) && (await flowing(O)) && (await audible(N)) && (await heard()), 'they connect; picture and sound both ways');
    check(stereo(o.sendOpus) === '0' && o.sendAudio === 'audio/opus' && o.audioMax === 96000 && stereo(n.localOpus) === '0', `the old tab's microphone stays mono, plain Opus at its 96 kbit/s: we never ask it for stereo or redundancy (${o.sendAudio}, stereo=${stereo(o.sendOpus)})`);
    check(stereo(n.sendOpus) === '0' && n.remoteStarts.join() === String(n.startK) && n.localStart, `our own encoder is set up by us all the same: mono, our start bitrate (${n.remoteStarts}) instead of the value the old tab wrote`);
    await gets(N, 128000); n = await look(N); check(n.sendAudio === 'audio/red' && near(n.audioEnc, 128000), 'the old tab can receive redundant audio (its browser lists it): we send it');
    check(!(await N.evaluate(() => window.__sig.out.some((x) => x.hint || x.renego))), 'no hints and no "renego" are sent to a client that would not understand them');
    await N.evaluate(() => document.querySelector('#studioBtn').click());
    const ts = await until(async () => stereo((await look(N)).sendOpus) === '1', 12000, 300); n = await look(N); o = await lookOld();
    check(ts >= 0 && stereo(o.sendOpus) === '0' && n.sendAudio === 'audio/opus', `Studio on the new side: its voice goes stereo (${ts} ms, through an ICE restart, the only renegotiation an old tab knows), the old tab's stays mono`);
    check((await flowing(N)) && (await flowing(O)) && (await audible(N)) && (await heard()), 'picture and sound go on both ways');
    await close(N, O);
  }
}

// ---------- audio first: the camera pauses when even the smallest picture starves ----------
async function pausePart() {
  console.log('--- audio first (all loopback UDP squeezed to a trickle)');
  const RATE = process.env.PAUSE_RATE || '200kbit'; // for both directions together
  const shape = { on() { sh('tc qdisc add dev lo root handle 1: htb default 10 r2q 1000'); sh('tc class add dev lo parent 1: classid 1:10 htb rate 10gbit'); sh(`tc class add dev lo parent 1: classid 1:20 htb rate ${RATE} ceil ${RATE}`); sh('tc qdisc add dev lo parent 1:20 handle 20: pfifo limit 30'); sh('tc filter add dev lo protocol ip parent 1: prio 1 u32 match ip protocol 17 0xff flowid 1:20'); }, off() { try { sh('tc qdisc del dev lo root'); } catch {} } };
  try { shape.on(); shape.off(); } catch (e) { shape.off(); console.log('SKIP: cannot shape loopback traffic here (' + String(e.message).split('\n')[0] + ')'); return; }
  const A = await mk('Anna', 'pause1', { id: 'aaaa-1', viewport: { width: 1440, height: 900 } }), B = await mk('Boris', 'pause1', { id: 'bbbb-2', viewport: { width: 1440, height: 900 } }); await A.waitForTimeout(12000);
  check((await flowing(A)) && (await flowing(B)) && !(await look(A)).net.paused && (await look(A)).enc.active !== false, 'healthy link: video both ways, nothing paused');
  try {
    shape.on(); const log = [];
    const tp = await until(async () => { const a = await look(A), b = await look(B); log.push(`${a.net.rung}p/${a.target}k${a.net.paused ? '/P' : ''} ${b.net.rung}p/${b.target}k${b.net.paused ? '/P' : ''}`); return a.net.paused || b.net.paused; }, 70000, 2000);
    if (process.env.OBSERVE) console.log(log.join(' | '));
    const [P, Q] = (await look(A)).net.paused ? [A, B] : [B, A]; let p = await look(P), q = await tile(Q);
    check(tp >= 0 && p.enc.active === false && p.net.rung <= 180, `the link carries next to nothing: at the smallest picture the camera is paused (${tp} ms) instead of sending a few broken frames (${log.slice(-4).join(' | ')})`);
    const tq = await until(async () => { q = await tile(Q); return /vpaused/.test(q.cls); }, 12000, 500);
    check(tq >= 0 && /video paused|видео на паузе/.test(q.chip), `the other side is told and shows it on the tile: "${q.chip}"`);
    // (the squeeze is the same in both directions: the other side follows. What was lost in the first second of the squeeze (full HD into a trickle) is asked for again and re-sent for a while longer:
    // the browser goes on answering those requests although the encoding is switched off, measured up to ~10 s on this link, and the voice suffers with it. So wait until no video byte has left either side for 2 s,
    // then look at 4 s in which both stayed paused. Each side tries its camera again after 20 s; a try that falls into the window only means looking again.)
    let a0, a1, quiet = false, calm = -1; const both = async () => (await look(A)).net.paused && (await look(B)).net.paused, t1 = Date.now();
    const still = async () => { const x = [await look(A), await look(B)]; await P.waitForTimeout(2000); const y = [await look(A), await look(B)]; return y.every((v, i) => v.net.paused && v.videoBytes === x[i].videoBytes); };
    for (let i = 0; i < 12 && !quiet; i++) { if ((await until(both, 20000, 500)) < 0) break; if ((await until(still, 16000, 100)) < 0) continue; if (calm < 0) calm = Date.now() - t1 - 2000; a0 = [await look(A), await look(B)]; await P.waitForTimeout(4000); a1 = [await look(A), await look(B)]; quiet = a1.every((x) => x.net.paused && x.enc.active === false); }
    check(quiet && a1.every((x, i) => x.inAudioPkts - a0[i].inAudioPkts > 180 && x.inAudioEnergy > a0[i].inAudioEnergy) && a1.every((x) => x.audioMax <= 54000 && x.audioEnc <= 24000), `the voice goes on, whole: ${quiet ? a1.map((x, i) => x.inAudioPkts - a0[i].inAudioPkts).join(' and ') : '?'} of 200 packets arrive in 4 s (repairs of what was lost before the pause had died down ${calm < 0 ? '?' : Math.max(0, Math.round(calm / 1000))} s after it)`);
    check(quiet && a1.every((x, i) => x.videoBytes - a0[i].videoBytes < 3000), 'no video bytes leave while paused');
  } finally { shape.off(); }
  const tr = await until(async () => !(await look(A)).net.paused && !(await look(B)).net.paused && (await flowing(A, 1, 1000)) && (await flowing(B, 1, 1000)), 150000, 1000);
  const ta = await tile(A), tb = await tile(B);
  check(tr >= 0 && !/vpaused/.test(ta.cls) && !/vpaused/.test(tb.cls), `the link is back: the camera resumes by itself, the label goes away (${tr} ms)`);
  const th = await until(async () => { const a = await look(A), b = await look(B); return a.outH >= 700 && b.outH >= 700; }, 120000, 2000); check(th >= 0, `... and the picture climbs back to HD (${th} ms later)`);
  await close(A, B);
}

// ---------- loss mode: a lossy link with a long round trip ----------
// A relay in this process stands between the two browsers: every endpoint a page learns about is replaced by a socket of ours, which forwards with a delay and drops a share of the packets.
function makeRelay() {
  const socks = new Map(), cfg = { loss: 0, delay: 0 }, stats = { fwd: 0, drop: 0 };
  const sockFor = (ip, port) => { const k = ip + ':' + port; if (!socks.has(k)) socks.set(k, new Promise((res) => { const s = dgram.createSocket('udp4'); s.on('error', () => {}); s.on('message', async (m, r) => { if (Math.random() < cfg.loss) { stats.drop++; return; } stats.fwd++; const out = await sockFor(r.address, r.port); setTimeout(() => { try { out.send(m, port, ip); } catch {} }, cfg.delay); }); s.bind(0, ip, () => res(s)); })); return socks.get(k); };
  return { cfg, stats, map: async (ip, port) => (await sockFor(ip, port)).address().port, close: async () => { for (const s of socks.values()) try { (await s).close(); } catch {} } };
}
const viaRelay = () => { // in the page: host candidates of the other side are rewritten to the relay's sockets, everything else is dropped (no way around the relay)
  const rw = async (line) => { const m = /^(a=)?candidate:(\S+) (\d) udp (\d+) (\d+\.\d+\.\d+\.\d+) (\d+) typ host(.*)$/i.exec(String(line).trim()); if (!m) return null; return `${m[1] || ''}candidate:${m[2]} ${m[3]} udp ${m[4]} ${m[5]} ${await window.__px(m[5], +m[6])} typ host${m[7]}`; };
  const oa = RTCPeerConnection.prototype.addIceCandidate; RTCPeerConnection.prototype.addIceCandidate = async function (c) { if (!c || !c.candidate) return oa.call(this, c); const line = await rw(c.candidate); if (!line) return; return oa.call(this, { ...c, candidate: line }); };
  const os = RTCPeerConnection.prototype.setRemoteDescription; RTCPeerConnection.prototype.setRemoteDescription = async function (d) { const out = []; for (const l of d.sdp.split('\r\n')) { if (l.startsWith('a=candidate:')) { const r = await rw(l); if (r) out.push(r); } else out.push(l); } return os.call(this, { type: d.type, sdp: out.join('\r\n') }); };
};
async function lossPart() {
  console.log('--- loss mode (10 % loss, 300 ms round trip, H.264)');
  const SECS = Number(process.env.LOSS_SECS || 36), res = {};
  for (const off of [true, false]) {
    const relay = makeRelay(), route = (p) => p.exposeFunction('__px', (ip, port) => relay.map(ip, port)), vp = { width: 1440, height: 900 };
    const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'; // H.264 first, like the iPhones and Macs this is for: no forward error correction, repairs by retransmission only
    const o = { ua: MAC_UA, viewport: vp, route, init: (off) => { window.__noLoss = off; }, arg: off, init2: viaRelay };
    const A = await mk('Anna', 'loss' + (off ? 0 : 1), { id: 'aaaa-1', ...o }), B = await mk('Boris', 'loss' + (off ? 0 : 1), { id: 'bbbb-2', ...o }); await A.waitForTimeout(12000);
    let a = await look(A), b = await look(B);
    check(relay.stats.fwd > 500 && a.videoCodec === 'video/H264' && (await flowing(A)) && (await flowing(B)) && a.jbVideo == null && a.net.lossH == null && a.outH >= 700, `${off ? 'loss mode off' : 'loss mode on'}: the call runs through the relay at ${a.outH}p ${a.videoCodec}; on the clean link nothing is engaged`);
    relay.cfg.loss = 0.1; relay.cfg.delay = 150; await A.waitForTimeout(15000); // let both sides notice (the receive buffer waits for ten bad seconds in a row)
    const s0 = [await look(A), await look(B)], log = [];
    for (let i = 0; i < SECS / 4; i++) { await A.waitForTimeout(4000); a = await look(A); b = await look(B); log.push(`${a.outH}p@${Math.round(a.outFps)} t${a.target} L${a.net.loss} rtt${a.net.rtt} cap${a.net.lossH} | receivers: loss ${a.rxh?.loss}/${b.rxh?.loss} rtt ${a.rxh?.rtt}/${b.rxh?.rtt} jb ${a.jbVideo}/${b.jbVideo} lv ${a.rxh?.lv}/${b.rxh?.lv} frozen ${a.frozen.toFixed(1)}/${b.frozen.toFixed(1)}`); }
    const s1 = [await look(A), await look(B)]; if (process.env.OBSERVE) console.log(log.join('\n') + '\n' + s1.map((x, i) => `receiver ${i}: packets ${x.inPkts - s0[i].inPkts}, of them retransmitted ${x.inRetx - s0[i].inRetx}, lost ${x.inLost - s0[i].inLost}, nacks ${x.inNack - s0[i].inNack}`).join('\n'));
    res[off] = { frozen: s1[0].frozen - s0[0].frozen + (s1[1].frozen - s0[1].frozen), fps: (s1[0].inFrames - s0[0].inFrames + s1[1].inFrames - s0[1].inFrames) / 2 / ((s1[0].t - s0[0].t) / 1000), a, b };
    if (!off) {
      check(a.net.lossH <= 540 && b.net.lossH <= 540 && a.outH <= 540, `sender: sustained loss (${(a.net.loss * 100).toFixed(0)} %) with a long round trip (${a.net.rtt} ms) caps the picture at ${a.net.lossH}p (sending ${a.outH}p)`);
      check(a.jbVideo >= 400 && a.jbVideo <= 800 && b.jbVideo >= 400 && a.jbAudio.every((x) => x == null) && b.jbAudio.every((x) => x == null), `receiver: the video waits ${a.jbVideo} ms for repairs (about two round trips), the audio receivers are not touched`);
      check((await audible(A)) && (await audible(B)), 'sound goes on both ways');
      relay.cfg.loss = 0; const t0 = Date.now(); // the loss stops, the long round trip stays
      const tl = await until(async () => (await look(A)).net.lossH == null && (await look(B)).net.lossH == null, 40000, 1000); check(tl >= 0, `clean again: the cap is lifted after ${tl} ms`);
      const tj = await until(async () => (await look(A)).jbVideo == null && (await look(B)).jbVideo == null, 70000, 1000), tt = Date.now() - t0; check(tj >= 0 && tt > 25000, `... and the receive buffer goes back to the browser's own choice only after the link stayed clean for about half a minute (${tt} ms)`);
      relay.cfg.delay = 0; const th = await until(async () => { const x = await look(A); return x.outH >= 700 && !x.net.low; }, 90000, 2000); check(th >= 0, `the picture climbs back to HD (${th} ms later)`);
    }
    await close(A, B); await relay.close();
  }
  check(res.false.frozen < res.true.frozen * 0.6, `frozen picture, both directions, ${SECS} s: ${res.true.frozen.toFixed(1)} s without loss mode -> ${res.false.frozen.toFixed(1)} s with it (frames shown per second ${res.true.fps.toFixed(1)} -> ${res.false.fps.toFixed(1)})`);
}

try {
  browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-features=LocalNetworkAccessChecks'] /* the stale tab's page is served by the test (route.fulfill) */ });
  for (const [n, fn] of [['sdp', sdpPart], ['codec', codecPart], ['ceiling', ceilingPart], ['phone', phonePart], ['hint', hintPart], ['old', oldPart], ['pause', pausePart], ['loss', lossPart]]) if (want(n)) await fn();
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await browser?.close(); srv.kill(); console.log(ok ? 'MEDIA OK' : 'MEDIA FAILED'); process.exit(ok ? 0 : 1);
