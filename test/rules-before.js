// The rules that chose size and bits before the engine (public/engine.js), frozen: test/engine.mjs lets both run on the same lines and scenes. Never served, never changed.
const baseScale = (n) => (S.quality === 'saver' ? 2 : IS_MOBILE && n >= 2 ? 1.5 : S.quality === 'ultra' ? (n >= 4 ? 2 : n >= 3 ? 1.5 : 1) : n >= 5 || (S.quality === 'balanced' && n >= 3) ? 1.5 : 1); // (a phone in a 3-person call runs two encoders: 720p each)
const CEIL = [12000, 8000, 6000, 3000, 1800, 1000, 600, 350];
const QMUL = { ultra: 1.15, max: 1, balanced: 0.58, saver: 0.6 }; // Saver and 4K already change the picture size, this comes on top
const GROUP = [1, 0.75, 0.6, 0.5, 0.45]; // per connection, by number of other people: one uplink carries them all
const codecK = (c) => (/AV1/i.test(c) ? 0.58 : /H265|VP9/i.test(c) ? 0.75 : 1); // newer codecs need fewer bits for the same picture
function capFor(p) { // bit/s for one peer's CAMERA line: the encoder's maxBitrate AND what its ladder plans with (one source of truth)
  const old = S.sharing && !p.dual, h = old ? trackShort(p) || 1080 : ladderFor(p).top; // (an older page gets the screen on this line: the old rules)
  const base = interp(CEIL, h) * 1000 * codecK(p.codec || '') * (IS_MOBILE ? 0.65 : 1) * (QMUL[S.quality] || 1) * GROUP[Math.min(Math.max(peers.size, 1), 5) - 1] * (old ? 1.3 : 1), cap = old ? base : moreBits(base, p.net?.mr?.k || 1);
  return (S.sharing && p.dual) || filmFace(p) ? Math.min(cap, FACE_BPS * (peers.size > 1 ? 0.75 : 1)) : cap; // presenting: the face is a small tile, the budget belongs to the screen
}
// ---- Presenting (protocol 5): the screen has a line of its own and gets the uplink; the camera shrinks to a face-sized picture.
// Face: at most 540p (360p with several viewers) and ~600 kbit/s (450). Screen: the size of the screen up to 2560 px wide, ~2.6 Mbit/s for 1080p text (more for bigger, less per viewer when there are several),
// 'detail' + maintain-resolution: when the link is short the frame rate gives way first, then the size (see shareTick). Each stream has its own plan; the browser's bitrate split is told which one matters (priority).
const FACE_BPS = 600000, FACE_TOP = 540, SHARE_GROUP = [1, 0.62, 0.5, 0.42, 0.36];
const SHARE_LV = [{ fps: 30, k: 1 }, { fps: 15, k: 1 }, { fps: 8, k: 1 }, { fps: 8, k: 1.4 }, { fps: 5, k: 2 }]; // the ladder of the screen: first fewer frames, then a smaller picture (never below ~720p wide, a document must stay readable)
function shareBase() { // what this screen is, as we send it: size, ceiling
  const st = S.screenTrack?.getSettings?.() || {}, w = st.width || 1920, h = st.height || 1080, k0 = Math.max(1, w / 2560, h / 1600), px = (w * h) / (k0 * k0);
  return { w, h, k0, bps: Math.min(5e6, Math.max(1.2e6, 2.6e6 * Math.pow(px / 2073600, 0.75))) * (QMUL[S.quality] || 1) };
}
function sharePlan(lvl, n) { // n = how many connections carry it (one uplink)
  const m = !!S.shareMotion, b = shareBase(), L = (m ? SHARE_LV_M : SHARE_LV)[Math.max(0, Math.min(lvl || 0, SHARE_LV.length - 1))], scale = Math.min(b.k0 * L.k, Math.max(b.k0, b.w / (m ? 960 : 1280)));
  return { fps: L.fps, scale, bps: (m ? Math.min(4e6, Math.max(b.bps, 3e6)) : b.bps) * SHARE_GROUP[Math.min(Math.max(n, 1), 5) - 1], short: Math.min(b.w, b.h) / scale, motion: m };
}
const SHARE_LV_M = [{ fps: 30, k: 1 }, { fps: 30, k: 1.3 }, { fps: 24, k: 1.6 }, { fps: 20, k: 2 }, { fps: 15, k: 2.4 }]; // the ladder in motion mode (a video clip is played in the shared window): the frame rate holds, the picture gives way first; text is a little softer
const shareNeed = (pl) => interp(NEED.h264, pl.short) * 0.5 * (0.5 + 0.5 * pl.fps / 30); // kbit/s a readable picture of that size and rate needs
const RUNGS = [2160, 1440, 1080, 720, 540, 360, 270, 180]; // short side of the picture, px
// kbit/s an encoder needs for a clean picture at that size (libwebrtc/LiveKit tables; bits per pixel rise as the picture shrinks)
const NEED = { h264: [8000, 4000, 2200, 1100, 600, 350, 220, 0], hevc: [5000, 2500, 1300, 700, 400, 240, 150, 0], av1: [4000, 2000, 1000, 580, 380, 250, 170, 0] };
const interp = (tb, h) => { // a table over RUNGS, interpolated, so a 1200 px or an effects-canvas source gets a sensible number too
  if (h >= RUNGS[0]) return tb[0] * (h / RUNGS[0]); const i = RUNGS.findIndex((r) => r <= h); if (i < 0) return tb[tb.length - 1];
  return RUNGS[i] === h ? tb[i] : tb[i] + ((tb[i - 1] - tb[i]) * (h - RUNGS[i])) / (RUNGS[i - 1] - RUNGS[i]);
};
const needFor = (h, codec) => interp(/AV1/i.test(codec) ? NEED.av1 : /H265|VP9/i.test(codec) ? NEED.hevc : NEED.h264, h) * (sharpNow() ? 0.7 : 1); // "sharpness first" holds on to pixels longer (and pays with frame rate, see rungFps)
const rungFps = (h, top) => (h >= top ? 30 : sharpNow() ? (h >= 500 ? 20 : 15) : h >= 500 ? 30 : h >= 340 ? 24 : h >= 250 ? 20 : 15); // small pictures: fewer frames, more bits each
const rungAbove = (h) => { let r = Infinity; for (const x of RUNGS) if (x >= h) r = x; return r; }; // the smallest standard size that is not below h
const trackShort = (p) => { const s = p.vSender?.track?.getSettings?.() || {}; return Math.min(s.width || 0, s.height || 0) || 0; }; // the track really on the wire (camera or effects canvas)
const pcUp = (pc) => (typeof pc.connectionState === 'string' ? pc.connectionState === 'connected' : ['connected', 'completed'].includes(pc.iceConnectionState)); // up = ICE AND DTLS are done (connectionState). ICE alone is not enough: 'connected' with a DTLS handshake that never completes (a path that drops big packets) carries nothing. Only a browser without connectionState falls back to the ICE state
// The ladder of one peer: the full picture this preset sends (source / preset scale, and never more than the other side can show: hint.cap), then the standard sizes clearly below it.
function ladderFor(p) { const src = p.net?.src || trackShort(p) || 1080, top = Math.min(src / baseScale(peers.size), p.hint?.cap || Infinity, S.sharing && p.dual ? (p.shn?.lvl > 0 ? 180 : peers.size > 1 ? 360 : FACE_TOP) : filmFace(p) ? FACE_TOP : Infinity, IS_IOS && /VP8|VP9|AV1/i.test(p.codec || '') ? 720 : Infinity); /* (an iPhone has no chip for these: 1080p on the processor would only heat it) */ return { src, top, hs: [top, ...(IS_MOBILE && top >= 1000 && top <= 1200 ? [900] : []), ...RUNGS.filter((h) => h <= top * 0.8)] }; }
// Voice bitrate by state of the link: fine, weak, very weak, video paused. With redundant audio every frame is sent twice, so the frame itself gets fewer bits (Opus speech is still clean there).
// Floors matter for how the voice SOUNDS: Opus drops the top of the spectrum as its bitrate falls (measured with wideband noise: flat to 12 kHz down to 24 kbit/s, cut at 8 kHz at 20: that is the muffled voice).
const VOICE = { plain: [96000, 56000, 40000, 32000], red: [64000, 40000, 32000, 28000] };
function netPlan(p) {
  const n = p.net, { src, top, hs } = ladderFor(p), h = n ? Math.min(n.h, n.cpuH, n.lossH, top) : top, low = h < top, paused = !!n?.paused, heat = low && n.cpuH <= Math.min(n.h, n.lossH); // (heat: the device is the limit and not the link)
  const voice = (p.red ? VOICE.red : VOICE.plain)[paused ? 3 : !low ? 0 : h <= 200 ? 2 : h <= 380 ? 1 : 0]; // on a weak link the voice gives a little room to the picture
  return { h, top, low, heat, paused, scale: src / h, fps: rungFps(h, top), audio: S.quality === 'saver' ? Math.min(voice, p.red ? 32000 : 40000) : voice, hs };
}
function senderStats(rep, sender) { // the numbers of ONE video line (a call with a presenter has two): found by the track on the sender, never by "the" video stream
  const tid = sender?.track?.id; let out, pair, msrc, rin; const codecs = {}, vids = [];
  rep.forEach((r) => { if (r.type === 'media-source' && r.kind === 'video' && r.trackIdentifier === tid) msrc = r; else if (r.type === 'outbound-rtp' && r.kind === 'video') vids.push(r); else if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; else if (r.type === 'codec') codecs[r.id] = r.mimeType; });
  const own = msrc ? vids.filter((r) => r.mediaSourceId === msrc.id) : [], live = own.filter((r) => r.framesPerSecond > 0); // (in a group three copies go up at once: the biggest one that runs is the picture)
  out = (live.length ? live : own).sort((a, b) => (b.frameHeight || 0) - (a.frameHeight || 0))[0] || (vids.length === 1 ? vids[0] : null) || undefined;
  if (out) rep.forEach((r) => { if (r.type === 'remote-inbound-rtp' && r.kind === 'video' && (r.localId === out.id || r.ssrc === out.ssrc)) rin = r; });
  return { out, pair, msrc, rin, codecs, all: own };
}
// The screen's own plan (only while presenting on its own line): first fewer frames, then a smaller picture, and only once the face has nothing left to give (paused, or at its smallest) - a lesson needs the document readable, the face is the least important.
function shareTick(p, rep) {
  const { out, pair } = senderStats(rep, p.shSender); if (!out) return; const now = performance.now(), n = (p.shn ||= { lvl: 0, bad: 0, good: 0, downAt: -1e9, upAt: -1e9, t: now, t0: now, bytes: out.bytesSent, kbps: 0, hold: 8 });
  const kbps = now > n.t ? ((out.bytesSent - n.bytes) * 8) / (now - n.t) : 0; n.t = now; n.bytes = out.bytesSent; n.kbps = kbps; n.fps = out.framesPerSecond ?? null; n.res = [out.frameWidth || 0, out.frameHeight || 0];
  if (now - n.t0 < 8000) return; // the estimate is still ramping up
  const pl = sharePlan(n.lvl, peers.size), why = out.qualityLimitationReason || 'none', cn = p.net, faceLow = !p.vSender?.track || !cn || cn.paused || netPlan(p).h <= ladderFor(p).hs[ladderFor(p).hs.length - 1];
  const est = out.targetBitrate > 0 ? out.targetBitrate / 1000 : pair?.availableOutgoingBitrate > 0 ? pair.availableOutgoingBitrate / 1000 : null, need = shareNeed(pl);
  n.est = est; n.why = why; n.need = need;
  if (faceLow && !n.faceAt) n.faceAt = now; // (for the tests: when the face first had nothing left to give)
  const short = why === 'bandwidth' || (est != null && est < need * 0.85 && kbps > est * 0.7); // the encoder is held back by the link (a still page that sends next to nothing is no verdict)
  if (n.lvl >= 3 && cn && !cn.paused && now - (cn.resumedAt || -1e9) > 15000) { cn.paused = true; cn.pausedAt = now; cn.pauseHold = 20000; cn.okN = cn.starve = 0; applyPeerQuality(p); } // the screen is down to its small sizes and still short: the face stops altogether (its viewer is told, like on any weak link) rather than take bits from the text
  const better = sharePlan(n.lvl - 1, peers.size), roomy = n.lvl > 0 && est != null && est >= shareNeed(better) * 1.4; // the link would carry the next step up, whatever the (heavy) picture makes the encoder say
  const climb = () => { if (++n.good >= n.hold && now - n.downAt > n.hold * 1000) { n.lvl--; n.good = 0; n.upAt = now; applyPeerQuality(p); } };
  if (why === 'cpu') { if ((n.cpuN = (n.cpuN || 0) + 1) >= 4) shareCapDown('cpu'); } else n.cpuN = 0; // (the processor cannot keep up with this size: the capture itself steps down once)
  if (roomy) { n.bad = 0; climb(); }
  else if (short) { n.good = 0; if (++n.bad >= 3 && faceLow && n.lvl < SHARE_LV.length - 1) { if (n.lvl >= 1) shareCapDown('link'); n.lvl++; n.bad = 0; n.downAt = now; n.stepAt ||= now; if (now - n.upAt < 25000) n.hold = Math.min(n.hold * 2, 64); applyPeerQuality(p); } }
  else { n.bad = 0; n.good = 0; }
}
const weakToast = (now) => { if (now - (S.weakAt || -1e9) > 120000) { S.weakAt = now; toast(t('netWeak'), 4500); } };
const HEAT = { low: 8, judge: 10000, hold: 150000, max: 1200000, up: 60000, mute: 300000, rx: 90000, ...window.__heat }; // seconds and milliseconds (__heat: for tests)
function heatTick(p, n, { now, warm, fps, why, est, plan, hs, codec, link, src }) { // a phone that gets hot: fewer frames leave the encoder although camera and link are fine, and no browser calls it 'cpu'
  const H = (n.ht ||= { st: 'ok', low: 0, good: 0, at: now, mute: 0 }), set = (st, h) => { H.st = st; H.at = now; H.low = H.good = 0; if (h !== undefined) n.cpuH = h; }, i = Math.max(0, hs.findIndex((x) => x <= Math.min(n.cpuH, plan.top)));
  if (warm || n.paused || fps == null || document.visibilityState === 'hidden') { H.low = H.good = 0; H.fa = null; if (H.st === 'try' || H.st === 'up') H.at = now; return; }
  const cam = p.vSender.track.getSettings?.().frameRate || 30, ref = Math.min(Fx.running() ? src || cam : cam, plan.fps); // the camera's own rate: 'media-source' counts what the encoder let in and falls together with it
  H.fa = H.fa == null ? fps : H.fa * 0.8 + fps * 0.2; if (src > 0) H.sa = H.sa == null ? src : H.sa * 0.8 + src * 0.2;
  const net = link || why === 'bandwidth' || n.loss >= 0.03 || now - n.downAt < 10000 || (est != null && est < Math.min(needFor(plan.h, codec), capFor(p) / 1000) * 0.9), short = !net && H.fa < ref * 0.88; // the link's business is the ladder's
  if (short) { H.low += why === 'cpu' ? 2 : 1; H.good = 0; } else { H.low = Math.max(0, H.low - 2); H.good = H.fa >= ref * 0.94 ? H.good + 1 : 0; }
  if (net) { if (H.st === 'try' || H.st === 'up') H.at = now; return; }
  const at = (h) => { const k = hs.findIndex((x) => x <= h); return k < 0 ? hs.length - 1 : k; }, end = at(plan.top >= 1000 && !H.deep ? 720 : 540);
  const down = (k) => { H.f0 = H.fa; H.enc = !Fx.running() && H.sa >= cam * 0.93; set('try', hs[k]); }; // (enc: the camera gives all its frames and fewer are sent, so it is the encoder and no dark room)
  if (H.st === 'ok' || H.st === 'held') {
    if (H.low >= HEAT.low && now >= H.mute && i < end) down(H.fa < ref * 0.7 ? end : i + 1);
    else if (H.low >= HEAT.low && now >= H.mute && H.st === 'held' && !H.deep && at(540) > i && H.fa < ref * 0.8) { H.deep = true; down(at(540)); } // very hot: even 720 lines are too many
    else if (H.st === 'held' && H.good >= 30 && now - H.at > (S.heatHold ||= HEAT.hold)) { H.deep = false; set('up', i <= 1 ? Infinity : hs[i - 1]); }
  } else if (H.st === 'try') {
    if (now - H.at <= HEAT.judge) return; if (H.fa >= ref * 0.93) set('held'); else if (i < end) down(i + 1); else if (H.enc || H.fa >= H.f0 + 2) set('held');
    else { H.mute = now + HEAT.mute; H.deep = false; set('ok', Infinity); } // no gain from a smaller picture: the size was not the reason (a dark room, a slow effect), so it comes back
  } else if (H.low >= 5) { S.heatHold = Math.min(S.heatHold * 2, HEAT.max); set('held', hs[Math.min(i + 1, end)]); }
  else if (now - H.at > HEAT.up) set(n.cpuH === Infinity ? 'ok' : 'held');
}
const VOICE_ONLY = [64000, 40000, 28000, 16000];
async function voiceTick(p) {
  let pair, out, rin; try { const rep = await p.pc.getStats(p.aSender.track); rep.forEach((r) => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; else if (r.type === 'outbound-rtp' && r.kind === 'audio') out = r; }); rep.forEach((r) => { if (r.type === 'remote-inbound-rtp' && r.localId === out?.id) rin = r; }); } catch { return; }
  const now = performance.now(), v = (p.vc ||= { l: 0, bad: 0, good: 0, hold: 20, at: now, t0: now, low: 1e9 }); if (now - v.t0 < 4000) return;
  const av = (pair?.availableOutgoingBitrate || 0) / 1000, by = (out?.bytesSent || 0) + (out?.headerBytesSent || 0), kb = v.by != null && by >= v.by ? ((by - v.by) * 8) / (now - v.t) : 0; v.kb = v.kb ? v.kb * 0.6 + kb * 0.4 : kb; v.by = by; v.t = now;
  const fresh = rin?.roundTripTime > 0 && rin.timestamp !== v.ts; if (fresh) { v.ts = rin.timestamp; v.rtt = rin.roundTripTime * 1000; if (pair && pair.id !== v.pair) { v.pair = pair.id; v.low = 1e9; } v.low = Math.min(v.low + 3, v.rtt); v.loss = rin.fractionLost || 0; }
  const queue = (v.rtt || 0) > v.low + 150, down = (l) => { if (now - (v.up || -1e9) < 20000) v.hold = Math.min(v.hold * 2, 160); v.l = l; v.bad = v.good = 0; v.at = now; applyPeerQuality(p); };
  const starve = av > 0 && av < v.kb * 0.7, late = queue && v.loss > 0.05; if (starve || late) { v.good = 0; if ((starve || fresh) && ++v.bad >= 2 && v.l < 3 && now - v.at > 5000) down(v.l < 2 ? 2 : 3); }
  else { v.bad = 0; if (v.l && !queue && ++v.good >= v.hold) { v.l--; v.good = 0; v.at = v.up = now; applyPeerQuality(p); } }
}
// What the encoder may spend at the size really sent. A small picture with the budget of the full one fills a weak line all the same (seen on a real call: 640x360 at 6.4 Mbit/s): the queue and the losses stay, and with them the small picture.
// Smaller than full: enough to prove room for the next size up. Small because of losses: only what this size needs, so that a frame is one or two packets.
function lineFor(p) {
  const full = capFor(p), n = p.net; if (!n || (S.sharing && !p.dual)) return full;
  const { h, top, hs } = netPlan(p); let k = full; if (h < top * 0.95) k = needFor(h >= n.lossH ? h : hs.filter((x) => x > h).pop() || top, p.codec || '') * 1600;
  return Math.min(full, n.ask?.on ? Math.max(n.ask.k * 1000, k * 1.3) /* (a question is always above the ordinary ceiling, or no probe is sent) */ : Math.min(k, n.rateK ? n.rateK * 1000 : Infinity));
}
// A dip of the line is over long before the ladder has climbed back: the browser's estimate cannot grow far above what is really sent, and a small picture sends little (measured: from 14 s to more than half a minute until the full picture was back).
// So the line is asked: the ceiling goes up for two seconds at most, that alone makes the browser send a probe of a few hundredths of a second, and its new estimate is the answer. Yes: straight to the size that fits. No: everything as it was, and the next question waits longer, unless the estimate has begun to grow.
const askLater = (A, now, max = 60000) => { A.on = A.ok = 0; A.gap = Math.max(A.gap, Math.min(A.gap * 2, max)); A.next = now + A.gap; }; // (a "no" costs a dozen packets: asked again after 8, then 15 s)
const askFell = (A, now) => { A.no = Infinity; A.gap = Math.min(Math.max(A.gap * 2, 30000), 120000); A.on = A.ok = 0; A.next = now + A.gap; }; // (a climb that did not hold: the line comes and goes. Measured with a dip every 12 s: straight back each time means twice the frozen time, so half a minute, then a minute, then two)
function askTick(n, { now, clean, avail, hs, floor, cur, need }) { // -> the index of the size to go to, or -1
  const A = (n.ask ||= { on: 0, ok: 0, gap: 4000, next: 0, no: Infinity, k: 0 }); if (cur <= floor && !n.rateK) { A.on = A.ok = 0; if (now - n.upAt > 30000) A.gap = 4000; return -1; }
  if (!clean || avail == null) { A.ok = 0; if (A.on) { A.no = avail ?? Infinity; askLater(A, now, 15000); } return -1; }
  if (!A.on) { if (++A.ok >= 3 && (now >= A.next || (avail > A.no * 1.15 && now > A.next - A.gap + 2500))) { A.on = now; A.k = need(floor) * 1.4; } return -1; }
  if (avail >= need(floor)) { A.on = A.ok = 0; A.no = Infinity; A.next = now + A.gap; n.rateK = 0; if (n.ls) n.ls.st = 'ok'; n.upAt = now; return floor; }
  if (now - A.on < 1600) return -1;
  let i = cur; while (i > floor && avail >= need(i - 1)) i--; A.no = avail; askLater(A, now, 15000); if (n.rateK) n.rateK = Math.max(n.rateK, avail * 0.85); return i < cur ? i : -1;
}
// Packets get lost: is it our own stream that is too much for the line? Half the bits for a few seconds tell. If the losses go, the line keeps the lower rate and gets more little by little; if they stay, it is the radio's fault and the size has to help (below).
function lossTick(n, kbps, floor, capK, now) {
  const L = (n.ls ||= { st: 'ok', bad: 0, ok: 0, hold: 8, at: 0, l0: 0, till: 0 }); if (kbps != null) n.kbA = n.kbA ? n.kbA * 0.6 + kbps * 0.4 : kbps; const set = (st) => { L.st = st; L.at = now; L.bad = L.ok = 0; }, give = () => { n.rateK = 0; L.hold = 8; L.till = now + (L.wait ||= 60000); L.wait = Math.min(L.wait * 2, 600000); set('ok'); };
  if (L.st === 'ok') { L.bad = n.loss >= 0.04 && n.lossNow >= 0.03 && now > L.till && n.kbA > floor * 1.3 ? L.bad + 1 : 0; if (L.bad >= 4) { L.l0 = n.loss; n.rateK = Math.max(floor, Math.min(n.kbA, capK) * 0.5); set('cut'); return true; } }
  else if (L.st === 'cut') { if (now - L.at > 6000) { if (n.loss < L.l0 * 0.5) { L.wait = 60000; set('held'); } else give(); } }
  else if (n.loss >= 0.04 && n.lossNow >= 0.03) { if (++L.bad >= 3) { if (n.rateK <= floor) { give(); return false; } L.hold = L.ok >= L.hold ? Math.min(L.hold * 2, 90) : Math.max(8, L.hold / 2); n.rateK = Math.max(floor, n.rateK * 0.7); set('held'); return true; } }
  else { L.bad = 0; if (n.loss < 0.035 && ++L.ok >= L.hold && L.ok % 3 === 0) { n.rateK *= 1.12; if (n.rateK >= capK) { n.rateK = 0; L.hold = 8; set('ok'); } } }
  return false;
}
// How coarse is the picture? The encoder says so itself: its quantiser (QP, 0-51 in H.264 and H.265; 6 steps up = twice as coarse). Measured on drawn scenes at 1080p: a calm face stops gaining at ~2 Mbit/s,
// leaves and text still gain at 8, yet both look clean at the same QP of about 24. So a table of bitrates is right for one scene only, and the QP corrects it. Browsers and codecs that do not report it keep the table.
const QP = { fine: 26, coarse: 30, rough: 33 }, MORE = [1, 1.5, 2.25], moreBits = (base, k) => (k > MORE[1] ? Math.min(base * k, Math.max(base * MORE[1], 8e6)) : base * k); // (more than 8 Mbit/s for a face is never worth it)
function qpRead(n, out, codec) {
  const f = out.framesEncoded, s = out.qpSum, ok = /H26[45]/i.test(codec), same = ok && n.qf != null && f >= n.qf && n.qh === out.frameHeight, d = f - n.qf; if (!same) n.qp = null;
  n.q = same && d >= 5 && s > n.qs ? (s - n.qs) / d : null; if (n.q != null) n.qp = n.qp == null ? n.q : n.qp * 0.7 + n.q * 0.3; n.qf = f; n.qs = s; n.qh = out.frameHeight;
}
// The full picture is still coarse although it uses all the table gives, and the line has room: half as many bits again. It has to pay: a phone in a moving hand gets its detail back (the QP falls by ~2),
// in a dark room the noise eats any number of bits and the QP stays where it was, then the step is taken back. The first sign of loss, of a queue or of a hot phone ends it as well.
// (From the log of a real iPhone: 1080p in H.265, QP still 40 with the first step, on a line with twice the room. So a rough picture gets a second step under the same conditions.)
function moreTick(p, n, { now, warm, kbps, line, avail, plan, rx }) {
  const M = (n.mr ||= { k: 1, up: 0, dn: 0, at: -1e9, q: 0, till: 0, till2: 0 });
  if (now < (n.still || 0)) { M.up = M.dn = 0; M.at = now; return; } // (no picture for a moment, see adaptTick: no verdict, and what was found out before still holds)
  const set = (k, wait) => { M.q = k > 1 ? n.qp : 0; M.k = k; M.up = M.dn = 0; M.at = now; M.till = now + wait; }, on = M.k > 1;
  const hard = warm || n.paused || S.sharing || peers.size > 1 || !/^(max|ultra)$/.test(S.quality), worn = plan.low || (n.ht && n.ht.st !== 'ok'), hurt = rx || n.loss >= (on ? 0.02 : 0.01) || n.rateK || n.rtt > n.low + 100;
  if (hard || worn || hurt) {
    M.up = M.dn = 0; if (!on || (!hard && !worn && now - (M.back ?? -1e9) < 6000)) return;
    if (M.k > MORE[1] && !hard) { M.wait2 = Math.min((M.wait2 || 90000) * 2, 1200000); M.till2 = now + M.wait2; if (!worn) { set(MORE[1], 0); M.q = 0; M.back = now; return; } } // (the line does not carry the second step: back to the first one, which it did carry, and a longer wait each time)
    return set(1, 60000);
  }
  if (n.qp == null || now - M.at < 10000) return; // (the encoder and the mean need a few seconds to settle)
  if (on) {
    if (M.q && n.qp > M.q - 1.2) { if (M.k === MORE[1]) return set(1, 180000); M.till2 = now + 180000; set(MORE[1], 0); M.q = 0; return; } // (the second step did nothing: the first one has proved itself and stays)
    M.q = 0; if (n.qp < QP.fine - 4) { M.up = 0; if (++M.dn >= 10) { set(M.k > MORE[1] ? MORE[1] : 1, 0); M.q = 0; } return; } M.dn = 0;
    const next = (line * moreBits(capFor(p) / M.k, MORE[2])) / capFor(p); M.up = M.k === MORE[1] && now > M.till2 && n.qp > QP.rough && next > line * 1.1 && kbps > line * 0.75 && avail > next * 1.1 ? M.up + 1 : 0; if (M.up >= 5) set(MORE[2], 0); return;
  }
  M.up = now > M.till && n.qp > QP.fine && kbps > line * 0.75 && avail > line * 1.4 ? M.up + 1 : 0; if (M.up >= 5) set(MORE[1], 0);
}
async function adaptTick() {
  if (S.netBusy || S.sfuMode || !S.live) return; S.netBusy = true;
  try {
    for (const p of [...peers.values()]) {
      const cam = !!p.vSender?.track && !(S.sharing && !p.dual), scr = S.sharing && p.dual && !!p.shSender?.track; // an older page's camera line carries the screen: that is never planned or paused (as before)
      if (p.pc && pcUp(p.pc) && !(cam || scr)) voiceTick(p); else if (p.vc) { const l = p.vc.l; p.vc = null; if (l) applyPeerQuality(p); } if (!p.pc || !(cam || scr) || !pcUp(p.pc)) { const n = p.net; if (n) { n.bad = n.good = n.soft = n.starve = 0; if (n.paused) { n.paused = false; applyPeerQuality(p); } } continue; }
      let rep; try { rep = await p.pc.getStats(); } catch { continue; }
      if (scr) shareTick(p, rep); if (!cam) continue; // the screen has its own plan, checked first: its verdict looks at what the face line is doing
      const { out, pair, msrc, rin, codecs } = senderStats(rep, p.vSender);
      const now = performance.now(); if (!out && p.net?.paused && now - p.net.pausedAt > p.net.pauseHold) { p.net.paused = false; p.net.resumedAt = now; applyPeerQuality(p); } // a browser that reports nothing about a switched-off encoding must not leave the camera paused for good
      if (!out || !peers.has(p.id)) continue;
      const n = (p.net ||= { h: Infinity, cpuH: Infinity, lossH: Infinity, bad: 0, good: 0, soft: 0, cpu: 0, hold: 6, upAt: -1e9, downAt: -1e9, cpuAt: 0, t0: now, loss: 0, rtt: 0, lossN: 0, cleanN: 0, starve: 0, rxBad: 0 });
      n.src = Math.min(msrc?.width || 0, msrc?.height || 0) || trackShort(p) || n.src || 1080;
      const kbps = n.bytes != null && now > n.t ? ((out.bytesSent - n.bytes) * 8) / (now - n.t) : null; n.bytes = out.bytesSent; n.t = now;
      p.lgOut = { h: Math.min(out.frameWidth, out.frameHeight), fps: out.framesPerSecond, kbps, max: lineFor(p) / 1000, est: (pair?.availableOutgoingBitrate || 0) / 1000, why: out.qualityLimitationReason }; // (for the log)
      if (S.rawVideo?.muted || (IS_IOS && document.visibilityState === 'hidden')) { n.still = now + 3000; n.deaf = now + 10000; } /* (deaf: the other side counts the pause as a picture that stands, and says so for some seconds more) */ // an iPhone that was put away for a moment (or a call that came in) gives no frames. That says nothing about the line, but the picture came back smaller and coarser, for a minute
      const codec = codecs[out.codecId] || p.codec || '', warm = now - n.t0 < 8000 || now < (n.still || 0); p.codec = codec; qpRead(n, out, codec); // the first seconds of a call the estimate is still ramping up: no verdicts yet
      // ---- Loss mode. The bitrate estimate tolerates loss (it still allows ~1.7 Mbit/s at 10 %), and H.264/HEVC have no forward error correction: every lost packet stalls the picture for a round trip.
      // A smaller picture is fewer packets per frame, so more frames arrive whole. Only where repairs come late (long round trip): on a short one retransmission copes and the picture stays big.
      const fl = typeof rin?.fractionLost === 'number' ? Math.min(1, Math.max(0, rin.fractionLost)) : null, rtt = (rin?.roundTripTime || pair?.currentRoundTripTime || 0) * 1000;
      if (fl != null) n.loss = n.loss * 0.7 + fl * 0.3; n.lossNow = fl ?? 0; if (rtt > 0) n.rtt = n.rtt ? n.rtt * 0.7 + rtt * 0.3 : rtt; n.rttNow = rtt; if (pair?.id !== n.pid) { n.pid = pair?.id; n.low = 1e9; } if (rtt > 0) n.low = Math.min(n.low + 1, rtt); // (the best round trip on this path: what is above it is a queue)
      const cut = !warm && !n.paused && lossTick(n, kbps, needFor(360, codec) * 1.6, capFor(p) / 1000, now); if (cut) { if (now - n.upAt < 25000) { n.fell = now; if (n.ask) askFell(n.ask, now); } const hs = ladderFor(p).hs, i = hs.findIndex((h) => needFor(h, codec) * 1.2 <= n.rateK), h = hs[i < 0 ? hs.length - 1 : i]; if (h < Math.min(n.h, hs[0])) { n.h = h; n.downAt = now; n.good = n.bad = n.soft = 0; n.est = null; } }
      if (n.ls?.st === 'cut') n.lossN = 0; else if (!warm && !window.__noLoss && n.loss >= 0.05 && n.rtt >= 120) { n.cleanN = 0; const cap = n.loss >= 0.08 && n.rtt >= 200 ? 360 : 540; if (++n.lossN >= 4 && cap < n.lossH) { if (cap < netPlan(p).h) weakToast(now); n.lossH = cap; } }
      else if (n.loss < 0.02) { n.lossN = 0; if (n.lossH < Infinity && ++n.cleanN >= 10) { n.h = Math.min(n.h, n.lossH); n.lossH = Infinity; n.good = 0; } } // clean again: the ordinary ladder takes over from this size and climbs as the estimate allows
      const plan = netPlan(p), hs = plan.hs, last = hs.length - 1, idx = (h) => { const i = hs.findIndex((x) => x <= h); return i < 0 ? last : i; };
      const floor = idx(Math.min(n.cpuH, n.lossH)), cur = Math.max(idx(n.h), floor), capK = capFor(p) / 1000; let next = cur;
      const why = out.qualityLimitationReason || 'none', fps = out.framesPerSecond ?? null, refFps = Math.min(msrc?.framesPerSecond || p.vSender.track.getSettings?.().frameRate || 30, plan.fps); // what the camera (or effects canvas) really delivers, not what was asked for
      // What the encoder may spend on video. Shrinking trusts the encoder target; climbing also trusts the transport estimate (hardware encoders cap their target by the CURRENT size, so the target alone could never show room for the next one).
      const avail = pair?.availableOutgoingBitrate > 0 ? Math.max(0, pair.availableOutgoingBitrate / 1000 - plan.audio * (p.red ? 2 : 1) / 800) * 0.9 : null; // minus the voice with its packet overhead
      const line = lineFor(p) / 1000, est0 = out.targetBitrate > 0 ? out.targetBitrate / 1000 : avail != null ? avail : why === 'bandwidth' && kbps != null ? kbps : null, est = est0 == null ? null : Math.min(est0, line);
      const estUp = est == null ? null : Math.min(capK, n.rateK || Infinity, Math.max(est, avail ?? 0));
      // What the other side says it sees (see rxHealth). A report older than a few seconds says nothing; few frames over there that are simply all we send (a camera in the dark) are no fault of the link.
      const hint = p.hint && now - p.hint.at < 7000 ? p.hint : null, rx = !hint || now < (n.deaf || 0) || (hint.q && fps != null && hint.f >= fps * 0.7) ? 0 : hint.lv;
      if (hint && hint.at !== n.rxSeen) { n.rxSeen = hint.at; n.rxBad = rx === 2 && !warm ? n.rxBad + 1 : 0; /* (everybody stutters while a call starts) */ }
      if (rx) n.good = 0; // no climbing while the viewer sees stutter
      // A calm scene is clean at the big size on far fewer bits than NEED says (that table is for a busy one), and sharper than any smaller picture on the same bits: while the QP is good and the frames come, the size stays. (Not while a queue stands in front of the line, and not for a minute after a climb that fell: on a line that comes and goes the small picture is the smooth one. Not while presenting: there the face has to give way, or the screen never gets its turn.) (A phone counts against the camera's own rate: a hot one must still get its smaller picture.)
      const flows = fps != null && fps >= (IS_MOBILE ? Math.min(p.vSender.track.getSettings?.().frameRate || 30, plan.fps) : refFps) * 0.85, clean = (q, k) => flows && !rx && !S.sharing && rtt < n.low + 100 && now - (n.fell ?? -1e9) > 60000 && n.loss < 0.02 && n.qp != null && Math.max(n.qp, n.q ?? 0) <= q && est >= needFor(hs[k], codec) * 0.4;
      // a size fits when the budget covers its need, or (for presets whose own ceiling is below that) when the budget has reached the ceiling
      const fit = (budget, margin) => { for (let i = floor; i < last; i++) if (Math.min(needFor(hs[i], codec) * margin, capK * 0.9) <= budget) return i; return last; };
      const starving = why === 'bandwidth' || (fps != null && fps < refFps * 0.6);
      if (n.paused) { // only the voice is on the wire, so the estimate cannot grow by itself: besides a clearly healthy estimate, simply try again after 20 s (40, then 60 s when a try fails; switching the camera off and on tries at once)
        n.okN = avail != null && avail >= 250 ? (n.okN || 0) + 1 : 0; n.bad = n.good = n.soft = 0;
        if ((n.okN >= 8 || now - n.pausedAt > n.pauseHold) && !(S.sharing && p.dual && p.shn?.lvl >= 3)) { n.paused = false; n.resumedAt = now; n.starve = 0; n.est = null; }
      }
      else if (warm) { n.est = est; n.bad = n.good = n.soft = 0; }
      else if (est != null) {
        const budget = Math.max(est, n.est ?? est), before = n.est ?? 0; n.est = est; // two samples in a row must agree before we shrink the picture
        const down = fit(budget, 1), up = fit(estUp, 1.15);
        // The transport estimate cannot grow past ~1.5x of what is really sent. So when the encoder is satisfied (uses clearly less than it may) the numbers say nothing about the link:
        // the picture is as good as this size gets, and the only way to learn whether a bigger one fits is to try it (a failed try doubles the wait before the next one).
        const idle = kbps != null && kbps < est * 0.7;
        if (cur < last && hs[cur] > 400 && est < Math.min(needFor(hs[cur], codec), capK * 0.9) * 0.6 && kbps > est * 1.5 && (rtt > n.low + 100 || est < before * 0.2) && now - n.downAt > 1800 && (now - n.upAt > 6000 || n.sure)) next = Math.max(cur + 1, Math.min(fit(Math.max(est, (avail || 0) / 0.9), 0.85), idx(270))); // the line has just become much narrower and a queue stands in front of it (or the allowance fell to a fifth within a second, and the report about the queue is still on its way): every more second at this size is a second of standing picture (the encoder's first number after such a fall is far too low, the estimate of the line is close, so that one picks the size; 270 lines at least, the next looks may go further. Not from 360 lines, they ride out a short dip, and not right after a climb that was only tried: its key frame alone makes a queue on a narrow line)
        else if (down > cur && clean(QP.coarse, cur)) { n.bad = n.good = n.soft = 0; }
        else if (down > cur && starving) { n.good = n.soft = 0; if (++n.bad >= 2) next = down; } // frames are being dropped: act now
        else if (!idle && fit(budget, 0.6) > cur) { n.bad = n.good = 0; if (++n.soft >= 5) next = down; } // still fluid, but the encoder spends all it may and that is far too little for this size (blocky): act after a few seconds
        else if (up < cur || (cur > floor && ((idle && !starving) || clean(QP.fine, cur - 1)))) { n.bad = n.soft = 0; if (++n.good >= (up === cur && !idle ? 10 : n.loss < 0.01 ? 4 : 6) && now - n.downAt >= n.hold * 1000) next = up >= cur ? cur - 1 : estUp >= needFor(hs[up], codec) * 2 ? up : Math.max(up, cur - 2); } // proven headroom: straight back or two steps; a try: one step.
        // 'hold' = seconds to wait after a try that failed: a climb that holds is no reason to wait longer for the next one, and on a link without loss the next look comes sooner (back to the full picture in ~20 s instead of a minute)
        else { n.bad = n.good = n.soft = 0; }
        // Below the smallest picture there is only "no picture". When even that one gets next to nothing, a few broken frames a second help nobody and take bits from the voice:
        // pause the camera (the other side is told and shows it), keep the sound, come back by ourselves.
        if (est < 70 && cur === last && next === cur && now - (n.resumedAt || -1e9) > 3000) { if (++n.starve >= 5) { n.paused = true; n.pauseHold = now - (n.resumedAt || -1e9) < 20000 ? Math.min((n.pauseHold || 20000) + 20000, 60000) : 20000; n.pausedAt = now; n.okN = n.starve = 0; if (now - (S.pauseAt || -1e9) > 60000) { S.pauseAt = now; toast(t('netPause'), 5000); } } } else n.starve = 0;
      } else if (cur > floor && why === 'none') { n.bad = n.soft = 0; if (++n.good >= 10 && now - n.downAt >= n.hold * 1000) next = cur - 1; } // no estimate in this browser: probe upwards one step at a time
      else { n.bad = n.good = n.soft = 0; }
      // The viewer reports a bad picture three times in a row (6 to 7 s: one short stop is told twice) although our numbers look fine (frames arrive too late, or their device cannot decode this size): one size smaller, then look again. Not below 360p: nothing left to win there.
      if (!warm && !n.paused && n.rxBad >= 3 && next === cur && cur < last && hs[cur + 1] >= 350 && now - (n.rxAt || -1e9) > 10000) { next = cur + 1; n.rxAt = now; n.rxBad = 0; if (n.ask) { n.ask.no = Infinity; n.ask.gap = 15000; askLater(n.ask, now); } } // (our line said "fine" all the time: asking it again proves nothing, the slow climb has to do it)
      // the processor cannot encode this size at full frame rate: one rung smaller, and try again in a couple of minutes
      let byCpu = false, asked = false; if (!warm && !n.paused && !S.sharing && next >= cur) { const i = askTick(n, { now, avail, hs, floor, cur, clean: next === cur && why !== 'cpu' && !rx && n.loss < 0.06 && !(fl >= 0.01) && rtt < n.low + 80 && now - n.downAt > 2000, need: (i) => Math.min(needFor(hs[i], codec) * (i === cur - 1 ? 0.8 : 1.15), capK * 0.9) /* (one step up is tried on a tight answer too: a size that turns out too big goes back and is not tried again soon) */ }); if (i >= 0 && i < cur) { next = i; asked = true; } }
      if (IS_MOBILE) heatTick(p, n, { now, warm, fps, why, est, plan, hs, codec, link: next !== cur, src: msrc?.framesPerSecond });
      else if (!warm && why === 'cpu' && fps > 0 && fps < Math.min(Fx.running() ? refFps : p.vSender.track.getSettings?.().frameRate || refFps, plan.fps) * 0.6) n.cpu++; /* (against the camera's own rate: 'media-source' counts what the encoder let in and falls together with it) */ else n.cpu = Math.max(0, n.cpu - 1);
      if (IS_MOBILE) { /* heatTick has its own clock */ } else if (n.cpu >= 8 && cur < last - 1) { n.cpuH = hs[cur + 1]; n.cpuAt = now; n.cpu = 0; if (cur + 1 > next) { next = cur + 1; byCpu = true; } }
      else if (n.cpuH < Infinity && now - n.cpuAt > 120000) { const i = idx(n.cpuH); n.cpuH = i <= 1 ? Infinity : hs[i - 1]; n.cpuAt = now; }
      if (IS_MOBILE && next < cur && next > 0 && hs[next] === 900 && n.cpuH > 900) next = 0; // (that step is there for a hot phone: a link that has recovered goes past it)
      if (next !== cur) {
        if (next > cur) { if (now - n.upAt < 25000) { n.fell = now; n.hold = Math.min(n.hold * (n.asked ? 4 : 2), 96); /* (the careful single steps must not undercut the half minute that the next question waits) */ if (n.ask) askFell(n.ask, now); } n.downAt = now; } else { n.upAt = now; n.asked = asked; n.sure = (avail ?? 0) >= Math.min(needFor(hs[next], codec) * 1.15, capK * 0.9); } // came straight back down after climbing: wait longer before the next climb
        n.h = next === 0 ? Infinity : hs[next]; n.bad = n.good = n.soft = 0; n.est = null;
        if (next > cur && !byCpu) weakToast(now);
      } else if (n.hold > 6 && (cur === floor || (n.upAt > n.downAt && now - n.upAt > 30000))) n.hold = 6; // a climb that held (or the full picture): back to the normal pace
      moreTick(p, n, { now, warm, kbps, line, avail, plan: netPlan(p), rx });
      const pl = netPlan(p), key = [Math.round(pl.h), pl.fps, pl.audio, pl.paused ? 1 : 0, Math.round(lineFor(p) / 1000)].join('/'); if (key !== n.key) { n.key = key; applyPeerQuality(p); } // also follows a changed source (camera switch, effects, someone joining), codec or tile size over there
    }
  } finally { S.netBusy = false; }
}
