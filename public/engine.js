// The engine of picture quality: one for every kind of call (two people, three, a group). It decides by what it MEASURES during the call and not by a table:
// - what a bit buys in THIS scene with THIS encoder. The encoder says how coarse its picture is (QP, 0-51); the engine learns how fast that falls when bits are added (b = QP per doubling);
// - what THIS line carries: it adds bits step by step while the estimate of the line has room, and takes them back at the first sign of loss, of a queue, or of a viewer who stutters;
// - what THIS device proved in the call before (load/save): the next call starts from there.
// How: an experiment. One picture gets more bits for ten seconds, never two at once (they share one line and one processor, and nobody could tell whose fault a loss is), then the coarseness is read again. It paid: kept, and the next question soon.
// It did not (a dark room: noise eats any number of bits): taken back, and asked again later and later. Which picture first: the one that gains most per bit.
// What it was wrong about is remembered too: a rise that this device or this line did not carry is not repeated in full, but in smaller steps, later and later.
// Who decides when several want something else, from the top down (the callers in app.js keep to it: adaptTick for two and three people, groupTick for a group):
//  1 the path is dead, the camera is silent, nobody sees the page: nobody decides anything, and nothing is forgotten    2 the voice comes first and gives way last
//  3 the device (hot, too slow; createCare below): the engine's extra bits go first, then the size, then the frames     4 a shared screen comes before the face
//  5 the line is suddenly narrow and a queue stands: down within a second                                              6 losses: half the bits for a few seconds, a smaller size only if that does not help
//  7 the viewer stutters: one step down after three complaints                                                         8 the question whether the line has become wider
//  9 an experiment of this engine                                                                                      10 the way up, and what the last calls taught (only a hint for the first step)
// The size is the smallest of all limits, the bits the lowest of all ceilings, and only who lowered something raises it again.
// Fixed are only the outer limits (marked L) and a first guess until something has been measured (G). No page, no timers and no network in here: the clock comes from outside, so test/engine.mjs can run it for hours in a second.
const l2 = Math.log2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), MOST = 1200000; // (L: the longest wait before a question is asked again, 20 minutes)
export const CLEAN = 26; // L: at this QP a picture looks clean, more bits are not seen (measured on drawn scenes, codecs H.264 and H.265)
export const rough = (q) => Math.max(0, q - 24) ** 2 / 8; // how much a coarse picture disturbs, in the same points as size below: 7 for half the lines
// Every codec counts coarseness on a scale of its own (H.264 and H.265 0-51, VP8 0-127, VP9 and AV1 0-255). Everything in this service (the engine, the ladder, the panel, the log) speaks the first one; here the others are brought to it: the QP at which H.264 is just as far from the original
// (measured in Chromium 158: drawn scenes, six bitrates each, PSNR and SSIM against the original. A straight line is off by 2 at most on a calm and a moving scene; on pure noise it says up to 4 too fine, where more bits buy nothing anyway). null: this codec, or this encoder, says nothing we understand
const SCALE = { H264: [0, 1], H265: [0, 1], VP8: [19, 0.186], VP9: [10.5, 0.131], AV1: [9.3, 0.136] };
export const codecOf = (mime) => /H26[45]|VP[89]|AV1/i.exec(mime || '')?.[0].toUpperCase() || '-'; // (also the first part of the name under which the device remembers: every codec has its own)
export const scale = (mime, qp) => { const c = SCALE[codecOf(mime)]; return c && Number.isFinite(qp) ? c[0] + c[1] * qp : null; };
export const gain = (w, want, got) => (got > 0 && want > got ? w * 7 * l2(want / got) : 0); // what a bigger copy of somebody's picture brings to the one who looks (w: the pinned or speaking person counts more)
export function createEngine({ now, load = () => null, save = () => {}, say = () => {}, off = false, unfair = false, ...rest }) {
  const care = createCare({ now, load, save, say, ...rest }); // (the device, see the end of this file: it works with the engine switched off as well)
  const st = new Map(); let T = null; // T: the experiment that runs { key, k0, q0, r0, f0, l0, h, at, sick }
  const get = (key) => { let x = st.get(key); if (!x) st.set(key, (x = { q: null, b: 4 /* G */, k: 1, mem: 1, at: -1e9, till: 0, wait: 60000, n: 0, dry: 0, idle: 0, low: 0, slow: 0, bad: 0, kept: 0, by: {}, aq: [], ak: [], af: [], why: '' })); return x; };
  const mean = (a, v, n = 5) => { if (v != null) { a.push(v); if (a.length > n) a.shift(); } return a.length ? a.reduce((p, c) => p + c, 0) / a.length : null; };
  const wider = (x) => { if (!x.paid) { x.paid = true; x.wait = Math.min(x.wait * 2, MOST); } return x.wait; }; // one trouble, one penalty: what still goes on (or comes back within eight seconds) is the same one
  // Stutter or loss soon after more bits: were they ours, or had the line a bad moment? Asked again soon, with half the step, and not after two minutes: half a minute (G), and twice as long after every further "yes, ours". From the second one on, the mark where it hurt stays for a while and the steps end below it
  const again = (x) => { if (!x.paid) { x.paid = true; x.hw = Math.min((x.hw || 15000) * 2, MOST); x.half = x.k; x.halfTill = now() + x.hw * 8; } return x.hw || 30000; };
  const clear = (x) => { x.aq = []; x.ak = []; x.af = []; x.n = 0; };
  const keep = (x) => { if (x.mk) save(x.mk, { b: +x.b.toFixed(2), k: +x.mem.toFixed(2) }); };
  const undo = (ms, word) => { const x = get(T.key); x.k = T.k0; x.at = now(); x.till = x.at + ms; x.n = 0; say(T.key, word); T = null; };
  const fail = (ms, word) => { const x = get(T.key); x.mem = Math.max(1, T.k0, Math.min(x.mem, x.k) / 1.5); undo(ms, word); }; // (not that much, then: the next question asks for less)
  const less = (x, key, ms) => { x.k = x.k / 1.5 < 1.1 ? 1 : x.k / 1.5; x.at = now(); x.till = x.at + ms; x.n = 0; say(key, `less x${x.k.toFixed(2)}`); };
  const limit = (x, k, t) => { if (x.hotTill && t > x.hotTill) x.hotWait = Math.max(600000, x.hotWait / 2 ** Math.floor((t - x.hotTill) / 600000)); /* (quiet for a while: the patience of before comes back) */ x.hot = Math.max(1, k); x.hotWait = Math.min((x.hotWait || 600000) * 2, 9600000); x.hotTill = t + x.hotWait; }; // more than this the device does not carry: not asked again for twenty minutes (then forty ...)
  const camFew = (s, x) => { const c = care.H.cs || []; return !s.cpu && c.length >= 3 && x.f3 >= (c.reduce((n, v) => n + v, 0) / c.length) * 0.92; }; // the camera itself gives no more than that, and all of them go out: the light (somebody moved), and not our bits
  const slowNow = (s, x) => !!s.cpu || (s.ref > 0 && x.af.length >= 3 && x.f3 < s.ref * 0.78 && !camFew(s, x)); // (not 0.88: a camera in the evening gives 24 frames instead of 30, that is no overload)
  // the scene, from one stream: need = kbit/s the table gives this size (only a unit here), q = the QP this scene would have with it
  function see(s) { if (s.qp == null || !(s.kbps > 50) || !(s.need > 0)) return; const x = get(s.key), q = s.qp - x.b * l2(s.need / s.kbps); if (Number.isFinite(q)) x.q = x.q == null ? q : x.q + 0.25 * (q - x.q); }
  // The size of the picture. table = the size that a table for a busy scene would take; with what was learnt about this scene a BIGGER one may look better on the same bits (sharper, and still clean), never a smaller one:
  // that was tried, and a dark room and a free line both ended at 540 lines.
  function pick(key, { hs, floor, table, budget, need }) {
    const x = get(key); if (off || x.q == null) return table; let best = table, top = -Infinity;
    for (let i = floor; i <= table; i++) { const v = -rough(clamp(x.q + x.b * l2(need(hs[i]) / Math.max(budget, 1)), 10, 60)) - 7 * Math.max(0, l2(hs[0] / hs[i])) + (i === floor ? 0.01 : 0); if (v > top) { top = v; best = i; } }
    return best;
  }
  // Bits that somebody else gave are for a cleaner picture: a bigger size with them only when that looks better too (true: this step up may be made)
  function mayGrow(key, from, to, budget, need) {
    const x = st.get(key); if (off || !x || x.q == null || wide > 5 /* (the line is not narrow any more) */ || ![...st.values()].some((o) => o.top > 0 && o.to === key)) return true; const c = (h) => rough(clamp(x.q + x.b * l2(need(h) / Math.max(budget, 1)), 10, 60)) + 7 * l2(to / h); return c(to) < c(from);
  }
  // Once a second, ALL pictures this page sends (an empty list too: an experiment whose picture is gone must not hang). A stream: { key, run: names the connection and its path (a new one starts anew), mem: under which name the device remembers,
  //   src: the camera (another one = another scene), h: lines, kbps: sent, max: its ceiling now, cap: L, avail: what the line has for it (null: this browser does not say), need, q: QP of this second, qp: smoothed, fps, ref: frames that the camera gives, cpu: the encoder says it is short of time, w: weight,
  //   pulse: a screen, still between two scrolls (then a still second stops the clocks and forgets nothing),
  //   hard: no experiments at all now (start, presenting, a saving preset), worn: smaller than wanted or hot, hurt: loss, a queue, a viewer who stutters, full: a queue stands in front of the line (that one is ours, no doubt), held: something else is testing the line, still: no picture for a moment, small: more bits would reach nobody, lost: share of lost packets, own: false = nothing says that they are ours; and for the word: heat, rx, loss, short }
  function step(list) {
    const t = now(); list = list.filter((s) => s.max > 0 && Number.isFinite(s.max + (s.avail ?? 0) + (s.kbps ?? 0))); if (T && !list.some((s) => s.key === T.key)) undo(15000, 'gone');
    for (const s of list) {
      const x = get(s.key), mine = () => T?.key === s.key;
      if (x.run !== s.run) { if (mine()) T = null; clear(x); Object.assign(x, { run: s.run, born: t, k: 1, at: -1e9, till: 0, wait: 60000, h: 0, dry: 0, idle: 0, sizes: 0, paid: false, hw: 0, half: 0, fine: 0, low: 0, slow: 0, bad: 0, kept: 0, av: 0, dark: null, mk: null, top: 0 }); }
      const gap = t - (x.seen ?? t);
      if (t - (x.seen ?? t) > 3000) { clear(x); if (mine()) undo(15000, 'gone'); } x.seen = t; // (the camera was off for a while: the old numbers are about something else)
      if (x.src !== s.src) { if (x.src !== undefined) { if (mine()) undo(5000, 'other camera'); clear(x); x.q = null; x.dry = x.idle = 0; x.dark = null; x.till = Math.min(x.till, t + 5000); } x.src = s.src; } // (the back camera of a phone sees far more than the front one: what was learnt there does not hold here)
      if (s.still && s.pulse) { x.at += gap; if (mine()) { T.at += gap; if ((T.rest = (T.rest || 0) + gap) > 60000) undo(5000, 'stands still'); } continue; } // (a screen: it moves now and then only. The clock of an experiment runs while it moves, and what was measured waits for the next scroll; after a minute the others may ask)
      if (mine()) T.rest = 0; if (s.still) { x.at = t; clear(x); if (mine()) T.at = t; continue; } // (a phone put away: no verdict, and what was found out before still holds)
      if (x.h !== s.h) { x.mix = x.h ? 2 : 0; x.h = s.h; x.aq = []; x.ak = []; }
      if (x.mk !== s.mem && !mine()) { // another size (or the codec is known now): every one has its own proven level, and goes back to it by an experiment
        if (x.mk) { x.by[x.mk] = { b: x.b, k: Math.max(x.k, x.mem) }; x.k = 1; x.at = t; } const m = off ? null : x.by[s.mem] || load(s.mem); x.mk = s.mem; x.mem = clamp(+m?.k || 1, 1, 4); if (+m?.b) x.b = clamp(+m.b, 1, 8);
      }
      const mix = x.mix > 0; if (mix) x.mix--; else see(s); /* (the seconds in which the size changes mix the old bits with the new picture) */ x.q5 = mean(x.aq, mix ? null : s.q ?? s.qp); x.kb5 = mean(x.ak, mix ? null : s.kbps); x.f3 = mean(x.af, s.fps, 3); x.slow = slowNow(s, x) ? x.slow + 1 : 0; x.bad = ((x.bad << 1) | (s.hurt ? 1 : 0)) & 7;
      if (x.k > 1 && !mine() && x.kept && t - Math.max(x.kept, x.at) > 120000) { x.wait = 60000; x.churn = x.hw = 0; } // (two good minutes: patience starts from the beginning again. Not at the moment of success: a harm that comes later than ten seconds would make an endless circle)
      if (mine() && (s.hard || s.worn || s.hurt)) { if (s.hard) undo(5000, 'stop'); else fail(s.hurt && !s.full ? again(x) : wider(x), s.hurt ? 'hurt' : 'stop'); }
      else if (x.k > 1 && !mine() && (s.hard || s.worn)) { if (s.hard || !s.heat) x.mem = Math.max(x.mem, x.k); x.k = 1; x.at = t; x.till = t + (s.hard ? 5000 : wider(x)); x.n = 0; say(s.key, 'less x1.00'); } // (while presenting: it comes back afterwards)
      else if (x.k > 1 && !mine() && s.hurt && t - x.at > 6000 && (x.bad & 3) === 3) { // two bad seconds in a row, one is nothing. Step by step: the line did carry the smaller one
        const old = x.kept && t - x.kept > 60000; x.mem = old ? Math.max(x.mem, x.k) : Math.max(1, x.k / 1.5); less(x, s.key, old ? 15000 : s.full ? wider(x) : again(x)); // (it held for a minute: then the trouble is not of our making, and the way back is short)
      }
      else if (x.k > 1 && !mine() && x.slow >= 4 && t - x.at > 6000) { x.mem = Math.max(1, x.k / 1.5); keep(x); less(x, s.key, wider(x)); limit(x, x.k, t); } // the encoder cannot keep up with that many bits any more
      if (s.hurt && !s.full && !s.worn && !T && t - Math.max(x.at, x.kept) > 45000) { x.hw = x.half = 0; x.till = Math.min(x.till, t + 38000); } // (trouble long after the last change of bits: this line has bad moments of its own, so the one after a rise was no proof against the rise)
      if (s.small && x.k > 1) { if (++x.none >= 10) { x.none = 0; x.mem = Math.max(x.mem, x.k); x.k = 1; x.at = t; say(s.key, 'less x1.00'); } } else x.none = 0; // (nobody looks at it that big any more)
      if (s.hurt || s.hard || s.worn) x.n = 0; if (s.hurt || s.worn || x.slow) x.fine = 0; else if (++x.fine >= 8) x.paid = false;
      if (x.pre && t >= x.pre.at) { const p = x.pre; x.pre = null; if (x.k === 1 && !s.hurt && x.q5 != null && Math.abs(x.q5 - p.q) > 2.5) { x.b = p.b; x.dry = 0; x.dark = null; x.till = Math.min(x.till, t + 5000); } } // (back on the old bits, and yet the picture is not as coarse as before: the scene had changed, so that answer was about something else)
      if (x.dark != null && x.q5 != null && x.aq.length >= 5 && t > x.darkAt) { if (Number.isNaN(x.dark)) x.dark = x.q5; else if (Math.abs(x.q5 - x.dark) >= 3) { if (++x.lit >= 5) { x.dark = null; x.dry = 0; x.till = Math.min(x.till, t); } } else x.lit = 0; } // more bits brought nothing in this scene; now it is another one (the lamp is on)
    }
    if (T) verdict(list, t);
    for (const s of list) { const x = get(s.key); if (!s.still && T?.key !== s.key && x.k > 1 && x.q5 != null && x.q5 < CLEAN - 4) { if (++x.low >= 10) { x.low = 0; if (t - x.kept < 60000) x.till = t + (x.churn = Math.min(Math.max((x.churn || 0) * 2, 30000), 300000)); /* (a scene that jumps: not a new question at every jump) */ x.mem = Math.max(x.mem, x.k); x.k = x.k / 1.5 < 1.1 ? 1 : x.k / 1.5; x.at = t; } } else x.low = 0; } // (cleaner than anybody can see: some of it goes back)
    if (!off && !unfair) share(list, t);
    if (!T && !G && !off) ask(list, t);
    for (const s of list) get(s.key).why = word(s);
  }
  // Several pictures over one narrow line: an equal share gives the calm face more than anybody sees and starves the one that moves. So a quarter of what the clean one takes is offered to the one that gains most per bit (the browser's own control hands it over: what one line leaves, the other finds), and twelve seconds later both are looked at again:
  // together better than before (coarseness and size, in points): it stays, and the next quarter is asked. Not better: back, and asked again after one minute, then two ... The giver stays clean and keeps its size, and has everything back as soon as its scene changes or the line is wide.
  const pts = (s) => (s.w || 1) * (rough(get(s.key).q5 ?? s.qp) + 7 * Math.max(0, l2((s.big || s.h) / s.h)));
  let G = null, K = null, wide = 0, askAt = 0, pause = 30000; // G: the offer that runs { a: giver, b: taker, top0, p0, at }
  const back = (t, ms) => { get(G.a).top = G.top0; say(G.a, 'share back'); get(G.a).topAt = t; G = null; askAt = t + ms; };
  function share(list, t) {
    const L = list.filter((s) => !s.still && !s.hard && !s.pulse /* (a screen: its ceiling is not ours to lower, and an offer that changes nothing kept the real questions waiting) */ && s.kbps > 50 && !s.heat), tight = L.some((s) => s.short || s.low); wide = tight && L.length > 1 ? 0 : wide + 1;
    for (const s of list) { const x = get(s.key); if (x.top && t - x.topAt > 4000 && (wide > 10 || (x.q5 > CLEAN + 2 && G?.a !== s.key))) { x.top *= 1.3; x.topAt = t; if (x.top >= s.cap || list.length < 2) x.top = 0; } }
    if (G) { const a = L.find((s) => s.key === G.a), b = L.find((s) => s.key === G.b); if (!a || !b || L.length !== G.n || get(G.a).q5 > CLEAN + 2) back(t, 20000); else if (t - G.at >= 12000 && L.every((s) => get(s.key).aq.length >= 4)) { const p1 = L.reduce((n, s) => n + pts(s), 0); if (p1 < G.p0 - 0.6) { say(G.a, `share x${(get(G.a).top / G.k0).toFixed(2)} ${G.p0.toFixed(1)}>${p1.toFixed(1)}`); K = { a: G.a, b: G.b, hb: b.h, top0: G.top0, p0: G.p0, at: 0, t }; G = null; askAt = t + 8000; } else back(t, (pause = Math.min(pause * 2, MOST))); } return; }
    if (K) { const b = L.find((s) => s.key === K.b); if (!b) K = null; else if (b.h !== K.hb) { K.hb = b.h; K.at = t; askAt = Math.max(askAt, t + 15000); } else if (K.at && t - K.at > 10000 && b.qp != null) { if (L.reduce((n, s) => n + pts(s), 0) > K.p0 - 0.3) { get(K.a).top = K.top0; say(K.a, 'share back'); askAt = t + (pause = Math.min(pause * 2, MOST)); } K = null; } else if (!K.at && t - K.t > 120000) { pause = 30000; K = null; } } // (the other one made its picture bigger with it: is it still better?)
    if (T || L.length < 2 || !tight || t < askAt || L.some((s) => s.qp == null || t - (get(s.key).born || t) < 25000 || get(s.key).aq.length < 5)) return;
    const v = (s) => ((s.w || 1) * Math.max(0, rough(s.qp) - rough(s.qp - get(s.key).b * 0.32))) / (s.kbps * 0.25), o = [...L].sort((a, b) => v(a) - v(b)), a = o[0], b = o[o.length - 1], x = get(a.key); if (!(b.short || b.low) || a.low || !(v(b) > v(a) * 1.5) || x.q5 + x.b * 0.42 > CLEAN + 1 || a.kbps * 0.75 < a.need * 0.45) return;
    if (!b.low && v(b) * b.kbps < v(a) * a.kbps + 4) return; // (the one who takes must have something to win, a whole point more than the other loses: beside a face that is almost clean already the question only shook the balance, and a picture got smaller for it)
    G = { a: a.key, b: b.key, top0: x.top, k0: a.kbps, n: L.length, p0: L.reduce((n, s) => n + pts(s), 0), at: t }; x.top = a.kbps * 0.75; x.topAt = t; x.to = b.key; say(a.key, `share x0.75 for ${b.key}`);
  }
  function verdict(list, t) {
    const s = list.find((s) => s.key === T.key), x = get(T.key); if (!s || s.still) return;
    if (Math.abs(s.h - T.h) > 1) { x.sizes = Math.min((x.sizes || 2500) * (x.sizes ? 6 : 2), MOST); return undo(x.sizes, 'other size'); } // (measured across two sizes the answer would be wrong: that cost three minutes in the model)
    if (s.small) return undo(5000, 'nobody looks'); if (list.some((o) => !T.all.has(o.key))) return undo(5000, 'somebody came'); // (the line is another one now)
    if (list.some((o) => o.key !== T.key && !o.still && !o.hard && !T.sick.has(o.key) && (o.hurt || (o.worn && !o.heat)))) return fail(again(x), 'hurt another'); // (somebody whose line was bad before is not our fault)
    if ((s.lost || 0) >= 0.02 && s.lost > T.l0 + 0.02 && t - T.at >= 2000) return s.own === false ? undo(20000, 'losses') : fail(s.full ? wider(x) : again(x), 'hurt'); // (own: something says that the losses are ours) // (a line that always loses a little is no reason; losing more than before is)
    if (T.f0 >= 12 && x.af.length >= 3 && t - T.at >= 3000 && x.f3 < T.f0 * (s.cpu ? 0.93 : 0.85)) { if (camFew(s, x)) return fail(wider(x), 'fewer frames from the camera'); limit(x, Math.max(T.k0, x.k / 1.5), t); fail(wider(x), 'too much for the device'); return keep(x); }
    if (t - T.at < 10000) return; // L: the encoder and the mean need that long
    const oct = l2(Math.max(x.kb5 ?? 1, 1) / T.r0), clean = s.pulse && x.q5 <= CLEAN + 0.5 && x.q5 != null && T.q0 - x.q5 >= 2; /* (letters that have become clean need not use up all they may) */ if (!clean && (!(oct >= 0.2) || x.q5 == null)) { x.idle = Math.min((x.idle || 7500) * 2, MOST); return undo(x.idle, 'bits not used'); } // (by the bits really sent, not by the ceiling)
    const raw = clean && !(oct >= 0.2) ? Math.max(2, x.b) : (T.q0 - x.q5) / oct, b = clamp(raw, 0, 8); x.b0 = x.b; if (raw <= 9) x.b += 0.5 * (b - x.b); x.idle = x.sizes = 0;
    if (b < 2) { x.dry = Math.min((x.dry || 22500) * 2, MOST); x.dark = NaN; x.darkAt = t + 8000; x.lit = 0; x.pre = { q: T.q0, b: x.b0, dry: x.dry, at: t + 7000 }; if (x.mem > T.k0) { x.mem = Math.max(1, T.k0); keep(x); } return undo(x.dry, `no gain ${b.toFixed(1)}`); }
    x.at = x.kept = t; x.dry = 0; if (x.hw <= 30000 || x.k >= x.half * 0.97) x.half = 0; /* (it carries more than the mark: the mark was wrong) */ x.dark = null; x.mem = Math.max(x.mem, x.k); say(s.key, `kept x${x.k.toFixed(2)} QP ${T.q0.toFixed(0)}>${x.q5.toFixed(0)}`); T = null; keep(x);
  }
  // The most the next step may be, while the mark where it hurt holds: half the way up to it. Once is no proof, so then a small step is tried in any case. Where no step fits below the mark any more, it is asked at its full size after twice the wait: two bad moments of the line kept the plain bits for a quarter of an hour, and a step under a sixth is too small to be judged
  function markOf(x, t) { if (!x.half || t >= x.halfTill) return 9; if (x.k * 1.18 < x.half * 0.97 || x.hw <= 30000) return Math.max(1.18, Math.sqrt(x.half / x.k)); return t > x.halfTill - x.hw * 6 ? 9 : 1; }
  function ask(list, t) {
    let best = null;
    for (const s of list) {
      if (s.pulse && s.still) continue; const x = get(s.key), blind = s.avail == null; if (s.still || s.hard || s.worn || s.hurt || s.held || s.small || x.slow || (s.fps != null && x.af.length < 3) || !(s.qp > CLEAN) || x.q5 == null || t < x.till || t - x.at < 5000 || !(s.kbps > s.max * 0.75) || !(blind ? s.quiet : s.avail > 0)) { x.n = 0; continue; }
      const sure = x.mem > x.k * 1.12 && (blind || s.avail > s.max * 1.12), aim = 2 ** clamp((s.qp - 24) / Math.max(2, x.b), 0, 3), known = sure ? Math.min(x.mem / x.k, 2) : 1.5, big = Math.min(aim, known, s.cap / s.max, t < (x.hotTill || 0) ? x.hot / x.k : 9, markOf(x, t)); // what this scene still wants; at most half as many again at once (L), or twice when this device proved it before
      const g = blind ? Math.min(big, sure ? big : 1.25) : Math.max(Math.min(big, s.avail / s.max / (x.k === 1 ? 0.93 : 1.1)), s.quiet && s.avail > s.max * 1.15 ? Math.min(big, sure ? big : 1.25) : 0); // as much as the line has room for (the browser's estimate cannot grow far above what is sent: a small step on a quiet line makes it look further; the ceiling is only a permission, the browser never sends more than its estimate)
      if (g < 1.16) { x.n = 0; continue; } if (++x.n < (sure ? 2 : blind ? 10 : 5)) continue; if (known > 1.5 && g < big * 0.97 && s.avail > (x.av || 0) * 1.02) { x.av = s.avail; continue; } // (the estimate is still growing: a moment more, and the whole step fits at once)
      const v = ((s.w || 1) * (rough(s.qp) - rough(s.qp - x.b * l2(g)))) / (s.max * (g - 1)); if (!best || v > best.v) best = { s, x, g, v };
    }
    if (!best) return; const { s, x, g } = best; T = { key: s.key, k0: x.k, q0: x.q5, r0: Math.max(x.kb5, 1), f0: x.f3 || 0, l0: s.lost || 0, h: s.h, at: t, sick: new Set(list.filter((o) => o.hurt || o.worn).map((o) => o.key)), all: new Set(list.map((o) => o.key)) }; x.k *= g; x.at = t; x.n = 0; x.paid = false; say(s.key, `try x${x.k.toFixed(2)} ${Math.round(s.max)}>${Math.round(s.max * g)} QP ${x.q5.toFixed(0)}`);
  }
  // A phone got hot with these bits: fewer of them first, before the picture gets smaller, and that level is the most for twenty minutes (then forty ...). false: there is nothing to give back
  function cool(key) {
    const x = st.get(key); if (!x || !(x.k > 1)) return false; if (T?.key === key) undo(0, 'hot'); const t = now(); limit(x, x.k / 1.5 < 1.1 ? 1 : x.k / 1.5, t); x.k = x.mem = x.hot; keep(x); x.at = t; x.till = t + 60000; say(key, `hot x${x.k.toFixed(2)}`); return true;
  }
  const word = (s) => { const x = get(s.key); return s.still ? '' : s.heat ? 'heat' : s.rx ? 'viewer' : s.loss ? 'loss' : s.short || (s.worn && !s.hard) ? 'line' : T?.key === s.key ? 'try' : s.hard || s.qp == null ? '' : s.qp <= CLEAN ? 'enough' : s.max >= s.cap * 0.95 ? 'full' : x.dry ? 'scene' : s.avail != null && s.avail < s.max * 1.15 ? 'line' : 'grow'; };
  return { care, scale, codecOf, see, pick, mayGrow, step, cool, k: (key) => (off ? 1 : st.get(key)?.k || 1), top: (key) => (off ? 0 : st.get(key)?.top || 0), gives: (key) => { const x = st.get(key); return !!x && (x.top > 0 || now() - (x.topAt ?? -1e9) < 25000); }, off: (v) => { off = !!v; if (off) T = null; }, why: (key) => st.get(key)?.why || '', drop: (key) => { if (T?.key === key) T = null; st.delete(key); }, dump: () => ({ T, st }) };
}

// The device: does it keep up with the picture it is asked to make? One answer for all lines of this page, because there is one processor, one chip and one battery behind them.
// The hard part is that a DARK ROOM looks like HEAT: in both of them fewer frames leave this device, and no browser says why. So the evidence is collected first:
// - the camera itself gives fewer frames and all of them are sent, evenly: that is the light. 24 even frames are a good picture, there is nothing to repair, and the size stays;
// - the camera gives more than leaves the encoder, a frame takes much longer to encode than before, the browser says "cpu", or the system reports pressure: that is the device.
// Where the evidence does not settle it, an experiment does: a smaller picture. It brings the frames back: kept, and asked upwards later. It does not: taken back, and this light is remembered, so the question does not come back every ten minutes of an evening.
// What a device proved is remembered for a month (load/save, 'fit/' and the codec): a slow computer starts its next call at the size that was smooth, and the question whether it can do more waits longer after every no, over all calls.
// wall: the clock on the wall, for what outlives a call. eye: what only the page can see. light() = how bright the camera's picture is (0-255, null = cannot tell; asked rarely), cam() = { id, n: frames the camera has given so far }, press() = pressure on the processor (0 none ... 3 critical).
export function createCare({ now, wall = now, load = () => null, save = () => {}, say = () => {}, eye = {}, times = {} }) {
  const C = { low: 8, judge: 10000, hold: 150000, max: 1200000, up: 60000, mute: 300000, ...times }, FIT = 1.17; // (G; FIT: a step between two sizes is at least 1.2)
  const H = { st: 'ok', q: Infinity, f: Infinity, tiny: false, low: 0, good: 0, at: 0, mute: -1e9, gap: 0, hold: C.hold, by: {}, fa: null, ca: null, sp: [], lum: null, lumOk: null, lumAt: -1e9, dim: null, enc: {}, cpuN: 0 }; // q: the most this device carries, as the lines of ONE picture; f: the most frames; tiny: 360 lines, the last step
  const word = (x) => say('device', x), lim0 = () => ({ q: H.q, f: H.f, tiny: H.tiny }), put = (l) => Object.assign(H, l), told = (l, h) => (l.tiny ? 360 : h) + ' lines' + (l.f < Infinity ? `, ${l.f} frames` : '');
  const sizes = (top) => [top, ...[1440, 1080, 900, 720, 540].filter((x) => x <= top * 0.87 && (x !== 900 || top <= 1200))];
  // the limit as lines of the picture. top = the full picture here, load = how much more work it is than one picture of that size (two people: two encoders)
  function lim(top, load = 1) { wake(); stale(); const sz = sizes(top); let i = sz.findIndex((x) => x * load <= H.q * FIT); if (i < 0 || H.f < Infinity || H.tiny) i = sz.length - 1; return { h: H.tiny && top > 360 ? 360 : i ? sz[i] : Infinity, i, sz, f: H.f }; }
  const set = (st, l) => { H.st = st; H.kept = 0; H.at = now(); H.low = H.good = 0; if (l) { put(l); H.hotAt = wall(); H.mild = false; H.fa = H.ca = H.e = null; H.sp = []; H.skip = 2; } };
  const NONE = { q: Infinity, f: Infinity, tiny: false }, num = (x) => (x > 0 && Number.isFinite(x) ? x : Infinity), pack = () => ({ q: H.q < Infinity ? H.q : 0, f: H.f < Infinity ? H.f : 0, tiny: H.tiny, w: H.hold, e: +(H.e || 0).toFixed(1), at: wall() }), open = (m) => (m && typeof m === 'object' ? { q: num(m.q), f: m.f >= 15 ? num(m.f) : Infinity, tiny: m.tiny === true } : null);
  function fitLoad(key) { const m = load('fit/' + key), l = open(m); H.once = 0; if (!l) return null; if (key.startsWith('phone') || !(m.n >= 2)) { H.once = m.n || 0; H.fit = false; return m.n >= 2 ? l : null; } /* (once may have been the sun: a phone has to be slow at the start of two calls, a computer has to fail the question or be slow twice) */ H.fit = l.q < Infinity || l.f < Infinity || l.tiny; H.fe = m.e > 0 ? m.e : 0; H.hold = m.w > 0 && wall() - m.at < 6048e5 ? clamp(m.u ? m.w : m.w / 2, C.up, C.hold * 4) : C.hold; return l; } // (once in a call it is always asked, and when a call was too short for that, sooner in the next one: short calls must not keep it small for ever; after a week at the ordinary time again)
  const fitSave = () => {
    const ph = H.key.startsWith('phone'), n = free() ? 0 : Math.min(Math.max((load('fit/' + H.key)?.n || 0) + (H.counted === H.key ? 0 : 1), H.sure ? 2 : 0), 9); H.fit = n >= 2 && !ph; H.once = free() ? 0 : 1;
    save('fit/' + H.key, { ...pack(), n, u: H.asks || 0 }); H.counted = H.key; save('fit/last', { k: H.key });
  };
  // Heat is remembered for ten minutes, whatever happens to the page or its connections meanwhile (loaded again, a new line, from two people to a group and back). After five it is taken as a little less.
  function heatKeep() { H.hotAt = wall(); H.mild = false; save('heat', { ...pack(), k: H.key }); }
  // How long the next question about a bigger picture waits: doubled by every 'still too much', halved by every ten minutes in which the heat was no matter: a quiet call, no call at all, another person, the page loaded again.
  function calm() { if (H.fit || H.holdAt == null) return; while (H.hold > C.hold && wall() - H.holdAt >= 600000) { H.hold = Math.max(C.hold, H.hold / 2); H.holdAt += 600000; } }
  function cooler(l, ms) { return ms < 0 || ms >= 600000 ? null : ms < 300000 ? l : { q: l.q * 1.15, f: Infinity, tiny: false }; }
  function stale() { const ms = wall() - H.hotAt; if (H.hotAt == null || free() || H.fit || (ms < 300000 && ms >= 0) || (H.mild && ms < 600000)) return; const l = cooler(lim0(), ms); H.mild = true; put(l || NONE); H.st = free() ? 'ok' : 'held'; } // (nothing was sent for that long: it has cooled down)
  function wake() { if (H.key != null || H.awake) return; H.awake = true; const w = load('heat'), d = load('light'); if (d?.f > 0 && d.lum > 0 && wall() - d.at < 432e5) H.no = { f: d.f, lum: d.lum, old: true }; /* (this very light was tried in a call of today) */ if (w?.w > 0 && w.at > 0) { H.hold = clamp(w.w, C.hold, C.max); H.holdAt = w.at; calm(); } const hot = open(w), l0 = hot && w.at > 0 ? cooler(hot, wall() - w.at) : null; if (l0 && (l0.q < Infinity || l0.f < Infinity || l0.tiny)) { put(l0); H.st = 'held'; H.hotAt = w.at; H.mild = wall() - w.at >= 300000; H.hot = String(w.k); return; } const k = load('fit/last')?.k, l = typeof k === 'string' ? fitLoad(k) : null; if (l) put(l); } // (before the first picture goes out, and before anybody knows the codec: the last one is a good guess)
  const free = () => H.q === Infinity && H.f === Infinity && !H.tiny;
  const range = () => Math.max(...H.sp) - Math.min(...H.sp), even = () => H.sp.length >= 5 && range() <= 3, ema = (a, v, k = 0.2) => (a == null ? v : a * (1 - k) + v * k);
  const goal = (ref) => Math.min(ref, H.f, H.dim?.f ?? Infinity);
  function look(t, ms) { if (t - H.lumAt < ms) return; H.lumAt = t; const l = eye.light?.(); H.lum = l > 0 ? l : null; }
  function measure(o, t) {
    if (o.src !== H.src) { H.src = o.src; H.cn = null; H.dim = null; H.lumOk = null; H.lumAt = -1e9; } if (o.id !== H.id) { H.id = o.id; H.en = NaN; } // (the other camera sees another light; another line has counted its own frames)
    const c = eye.cam?.(), q = H.cn; H.cn = c ? { ...c, t } : null; let cam = c && q && q.id === c.id && c.n >= q.n && t > q.t ? ((c.n - q.n) * 1000) / (t - q.t) : null; if (!(cam >= o.fps * 0.9)) cam = null; /* (a window that is not drawn counts nothing) */ H.cs = cam == null ? [] : [...(H.cs || []), cam].slice(-3);
    H.own = cam != null; if (o.cam > 0) cam = Math.max(cam ?? 0, o.cam); if (cam != null) H.ca = ema(H.ca, cam); H.fa = ema(H.fa, o.fps); H.sp.push(o.fps); if (H.sp.length > 7) H.sp.shift();
    H.cpuN = o.cpu ? Math.min(H.cpuN + 1, 6) : Math.max(0, H.cpuN - 1);
    const e = o.en > H.en && o.et >= H.et ? ((o.et - H.et) * 1000) / (o.en - H.en) : null; H.en = o.en; H.et = o.et; if (e > 0) H.e = ema(H.e, e); // (milliseconds for one frame)
  }
  function signs(o) { // what speaks for the device and not for the light
    const b = H.enc[o.h]; return H.ca != null && H.fa < Math.min(H.ca, o.ref, H.f) * 0.88 ? 'frames' : H.cpuN >= 3 ? 'cpu' : b && H.e > b * 1.6 && H.e > 10 ? 'time' : (o.phone || !H.own) && !(even() && H.fa >= 22) && eye.press?.() >= 2 ? 'pressure' /* (the weakest sign: something presses on the processor, but does it take our frames?) */ : '';
  }
  // Fewer frames and no sign of the device: is it the light? Even frames from 22 a second on are no trouble at all; the room got darker together with them; or this very light was tried before.
  function lightOnly(o) { return (!o.phone && H.own) /* (a computer's camera gets no less from a hot processor, and it was counted) */ || even() && (H.fa >= 22 || (H.lum != null && H.lumOk != null && H.lum < H.lumOk * 0.75) || (H.no && H.fa >= H.no.f * 0.88 && !(H.lum > H.no.lum * 1.5) && !(H.no.old && H.lum == null))); }
  function dim(o) { H.dim = { f: Math.min(o.ref, H.fa), lum: H.lum }; H.low = 0; if (!(Math.abs(H.fa - H.said) < 3)) { H.said = H.fa; word(`light: ${H.fa.toFixed(0)} frames, brightness ${H.lum == null ? '-' : H.lum.toFixed(0)}`); } }
  // The next step down: a smaller size, to 540 lines. Very hot: fewer frames there, 24, 20, 15 (even ones look better than many that come in jerks), then 360 lines with 20. And the way back: the same steps, one at a time.
  const last3 = () => { const a = H.sp.slice(-3); return a.reduce((n, x) => n + x, 0) / (a.length || 1); }; // (the mean hangs behind: what was bad five seconds ago must not cost two sizes)
  function lower(o, first) {
    const { i, sz } = lim(o.top, o.load), n = sz.length - 1, k = Math.min(n, Math.max(i + 1, first && Math.max(H.fa, last3()) < goal(o.ref) * 0.7 ? sz.findIndex((x) => x <= 720) : 0)); if (i < n) return { q: sz[k] * o.load, f: Infinity, tiny: false, h: sz[k] };
    if (H.tiny || o.top <= 360 || (!first && (range() <= 4 || H.fa >= 20) && H.fa < H.ch.f0 + 2)) return null; /* (no size changed anything, and the few frames come evenly, or they are not that few: something else takes the time) */ if (first && range() <= 4 && H.fa > 20) return null; /* (more than 20 even ones already: fewer would only be fewer) */ const f = [24, 20, 15].find((x) => x < Math.min(goal(o.ref), 25) - 1 && x <= H.fa + 4); return f ? { q: H.q, f, tiny: false, h: sz[n] } : o.top > 400 && H.fa < 18 ? { q: H.q, f: 20, tiny: true, h: 360 } : null;
  }
  function higher(o) {
    const { i, sz } = lim(o.top, o.load), n = sz.length - 1; if (H.tiny) return { q: H.q, f: 20, tiny: false, h: sz[n] }; if (H.f < Infinity) { const f = [20, 24].find((x) => x > H.f && x < goal30(o) - 1 && !H.won) || Infinity; return { q: H.q, f, tiny: false, h: sz[n] }; }
    return { q: i > 1 ? sz[i - 1] * o.load : Infinity, f: Infinity, tiny: false, h: sz[Math.max(0, i - 1)] };
  }
  // A computer that was busy for some seconds (another program, a page that loads) looks like a slow one. So the first question comes after one minute, at once for the full picture, and only a machine that has failed it is a slow one (H.sure): that is remembered for a month at once, anything less only when two calls say the same.
  const known1 = (o) => o.phone || H.sure || H.fit, wait1 = (o) => (known1(o) ? H.hold : Math.min(H.hold, C.up));
  const goal30 = (o) => Math.min(o.ref, H.dim?.f ?? Infinity);
  function down(o, first, t = now()) {
    const l = lower(o, first); if (!l) return false;
    if (first && H.won) { H.won = false; if (t - H.upAt < 300000) H.hold = Math.min(H.hold * 2, C.max); } // (the bigger picture held for a minute and then heated it again: that was too early as well)
    if (first) H.ch = { early: t - H.t0 < 90000 && !H.hot, from: lim0(), f0: Math.min(H.fa, H.sp.reduce((a, x) => a + x, 0) / H.sp.length), sign: signs(o), seen: [] }; word(`${Math.round(H.fa)} of ${Math.round(goal(o.ref))} frames${H.ch.sign ? ' (' + H.ch.sign + ')' : ''}: ${told(l, l.h)}`); set('try', { q: l.q, f: l.f, tiny: l.tiny }); return true;
  }
  function judge(o, t) { // ten seconds at the smaller size: did it help?
    const c = H.ch, sign = signs(o); let ok = !o.tired && H.fa >= goal(o.ref) * 0.93 && (H.f === Infinity || range() <= 4); if (!ok && !sign && lightOnly(o) && H.fa >= Math.max(22, c.f0 + 1.5)) { dim(o); ok = true; } /* (what is left is the light) */ c.seen.push({ l: lim0(), f: H.fa });
    if (ok) return keep(o); if ((c.sign || sign || H.fa >= c.f0 + 1) && down(o)) return; // (a dark camera answers at once: nothing changes. Then one size is enough of a question)
    const all = c.seen.filter((x) => x.l.f === c.from.f && !x.l.tiny) /* (fewer frames were asked for in the others: they count only when they came evenly) */, best = Math.max(0, ...all.map((x) => x.f)), last = c.seen.at(-1); if (last.l.tiny && H.fa >= c.f0 + 2) return keep(o); if (best >= c.f0 + 2) { const x = all.find((x) => x.f >= best - 1.5); if (x.l.q !== H.q || x.l.f !== H.f || H.tiny) { set('held', x.l); H.mute = t + C.mute; H.fm = x.f; H.fs = c.sign; } return keep(o); } // (the biggest picture of those that were about as good)
    H.gap = Math.min(Math.max(H.gap * 2, C.mute), C.max); H.fm = c.f0; H.fs = c.sign; if (!c.sign) { H.no = { f: c.f0, lum: H.lum ?? Infinity }; if (H.lum != null) save('light', { ...H.no, at: wall() }); H.dim = { f: c.f0, lum: H.lum }; } word('a smaller picture brings nothing: back'); set('ok', c.from); if (!free()) H.st = 'held'; H.mute = t + H.gap;
  }
  const keep = (o) => { if (H.ch.early) H.early = true; /* (slow, and it helped: not a dark room in the first minute) */ set('held'); heatKeep(); word('kept: ' + told(H, Math.min(o.top, lim(o.top, o.load).h))); };
  // Phones: one limit for everything (it is the heat). Computers: every codec, and effects switched on or off, have their own, because some of them are packed by a chip and some by the processor. A small face beside a shared screen is another matter again.
  function rekey(o, t) {
    const was = H.key; if (was === o.key) return; if (was != null) { if (H.st === 'try') put(H.ch.from); else if (H.st === 'up') put(H.prev); H.by[was] = { ...lim0(), hold: H.hold, fit: H.fit, sure: H.sure }; }
    wake(); const m = H.by[o.key], hot = was == null && !!H.hot && o.key.startsWith(H.hot), next = hot || was != null && o.key.startsWith(was); H.key = o.key; H.enc = {}; H.kept = H.asks = 0; H.fit = H.sure = false; if (m) put(m); else { if (!next && !o.phone) H.hold = C.hold; const l = fitLoad(o.key); if (l && !(next && !free())) put(l); else if (!next) put(NONE); if ((l || hot) && !free()) word((hot ? 'it was hot a moment ago: ' : 'as in the call before: ') + told(H, Math.min(o.top, lim(o.top, o.load).h))); } set(free() ? 'ok' : 'held'); H.at = t; H.mute = -1e9; H.fa = H.ca = null; H.sp = [];
  }
  // once a second. o: { key, phone, fps: sent, ref: what the camera should give, cam: what the browser says it gives, top, h: lines now, load, src: the camera, cpu, en/et: frames encoded and the seconds they took, idle: no verdicts now, net: the line is the limit, tired: the browser says 'cpu' all the time and makes the picture smaller by itself (a group), cool(): the engine gives its extra bits back first }
  function step(o) {
    const t = now(); if (o.idle && o.key?.[0] === '-') return; /* (the first seconds of a call: nobody knows the codec yet) */ if (o.key !== undefined) rekey(o, t); stale(); calm(); if (o.idle || o.fps == null || !(o.fps >= 0) || !(o.top > 0) || !(o.ref > 0)) { H.low = H.good = 0; H.fa = H.ca = null; H.sp = []; H.cn = H.cs = null; H.en = NaN; if (H.st === 'try' || H.st === 'up') H.at = t; return; }
    if (!free()) H.holdAt = wall(); if (H.skip > 0) { H.skip--; H.cn = null; H.en = o.en; H.et = o.et; return; } // (the second in which the encoder starts anew)
    measure(o, t); const g = goal(o.ref), short = !o.net && (H.fa < g * 0.88 || !!o.tired), full = H.fa >= g * 0.94 && !o.tired;
    const fine = !o.tired && o.fps >= g * 0.94; /* (this very second is good again: whatever it was, it is over) */ if (short) { H.low += o.cpu ? 2 : 1; H.good = 0; if (H.low === 4) look(t, 0); } else { H.low = Math.max(0, H.low - 2); H.good = full ? H.good + 1 : 0; }
    if (o.net) { if (H.st === 'try' || H.st === 'up') H.at = t; return; }
    if (full && H.good > 10) { look(t, 15000); if (!H.dim) H.lumOk = H.lum; if (H.e) H.enc[o.h] = Math.min(H.enc[o.h] ?? Infinity, H.e); }
    if (H.st === 'held' && (H.hotAt == null || H.mild || wall() - H.hotAt > 30000)) heatKeep();
    H.t0 ??= t; if (H.st === 'held' && full && ++H.kept === 60 && (!o.phone || H.early)) fitSave(); // (a phone: only when it was slow from the first minute on, all the rest is heat)
    if (H.once && H.st === 'ok' && H.good > 120) { H.once = 0; fitSave(); }
    if (H.dim) { if (H.fa > H.dim.f * 1.1 || H.ca > H.dim.f * 1.15 || H.cpuN >= 6 || (H.dim.f < 22 && H.lum > H.dim.lum * 1.5)) { if (++H.lit >= 5) { H.lit = 0; H.dim = H.fa >= o.ref * 0.88 || H.fa <= H.dim.f * 1.1 ? null : { f: H.fa, lum: H.lum }; } } else H.lit = 0; } // (the lamp is on: the camera gives more again, or should, even when this device does not get them out; or the browser says 'cpu' all the time)
    if (H.st === 'ok' || H.st === 'held') {
      if (H.low >= C.low && !fine) { const sign = signs(o); if (!sign && lightOnly(o)) return dim(o); if (t < H.mute) { if (!(H.fa < H.fm * 0.8) && !(sign && !H.fs)) return; H.mute = -1e9; H.gap = 0; } /* (even fewer than at the false alarm, or now something does speak for the device: this time it is real) */ if (o.cool?.()) { H.low = 0; return; } down(o, true); }
      else if (H.st === 'held' && !(lim(o.top, o.load).h < o.top || H.f < o.ref)) H.at = t; // (a small window over there: nothing to be learnt about the big picture now)
      else if (H.st === 'held' && H.good >= 30 && t - H.at > (H.won || (H.fit && H.fe > 8 && H.e < H.fe * 0.7) /* (a frame takes much less time than in the call before: whatever held it up is gone) */ ? Math.min(H.hold, C.up / 2) : wait1(o))) { H.asks = 1; const l = known1(o) ? higher(o) : { ...NONE, h: o.top }; H.prev = lim0(); word(`asks for ${told(l, l.h)} again`); set('up', { q: l.q, f: l.f, tiny: l.tiny }); }
    } else if (H.st === 'try') { if (t - H.at > C.judge) judge(o, t); }
    else if (H.low >= 5 && H.fa >= 22 && !signs(o) && lightOnly(o)) dim(o); // (the light went down in the middle of the question: that is no answer to it)
    else if (H.low >= 5 && !fine) { H.hold = Math.min(Math.max(H.hold, C.hold) * 2, C.max); H.sure ||= !o.phone && t - H.at < 20000; H.won = false; word('still too much: back'); set('held', H.prev); }
    else if (t - H.at > (H.won ? C.up / 2 : C.up)) { H.won = true; H.upAt = t; set(free() ? 'ok' : 'held'); if (free()) { H.hotAt = null; save('heat', { ...pack(), k: H.key }); if (H.fit) fitSave(); } } // (it cools down: the next question soon)
  }
  return { H, step, lim, reset: () => { put({ ...NONE, by: {}, mute: -1e9, fit: false, sure: false, hotAt: null, dim: null, no: null, gap: 0, cpuN: 0, hold: C.hold, fa: null, ca: null, sp: [] }); set('ok'); }, mem: (k, ms) => { const m = load(k); return m && wall() - m.at < ms && wall() >= m.at ? m : null; }, note: (k, v) => save(k, { ...v, at: wall() }), k: (top, load) => top / Math.min(top, lim(top, load).h), goal };
}
// A group: one camera, many people, and the picture goes up in three copies, f (the big one), h (half as many lines) and q (a quarter). How is what the line carries (B, kbit/s for all of them; Infinity: not known) divided between them?
// The browser serves the smaller copies first, so what they get is missing in the big one: a half copy at its full rate left nothing at 2 Mbit/s, and everybody saw 540 lines. So the half copy gets as much as leaves the best sum of what everybody sees: how coarse (by what the engine has learnt about this scene) and how much smaller than
// the tile. The size of the big one follows from what is left for it: 1080, 900 or 720 lines, all of them sharper than a coarse 1080. No learnt scene makes a picture SMALLER than that (tried: a dark room ended at 540 lines on a free line, see pick).
// What a size needs is the table's word only until it is measured (own: { f, h, q }, the QP every copy would have at the table's rate, by its own coarseness and the bits it really sent, see ownNeed): a quiet scene had 720 lines clean at a third of the table's bits, and the big copy was given up for that.
// But the browser has a word as well: it makes a copy only while so many kbit/s are left for it, however clean it is, and then switches it off altogether (LEAST, by size; H.264 in Chromium 158, copies of 1080, 900 and 720 lines, estimates held at 850-3000: off below about 800, 690 and 600).
// views: [{ want: lines the tile can show, can: the biggest copy that reaches them }]; hOn: the half copy is needed; mx: the ceiling of the big one; part: how much of the table's need a busy scene must have; hN: the half copy is clean with that; fine: the big one is seen to be clean as it is; sick: the browser drops its frames or has switched it off; was: { f, fs, hB } in force. -> down: what fits now, up: what would fit with room to spare, sure: and at the lowest B of late (low) too, short: what is in force does not fit, now: its cost
const LEAST = [[1080, 800], [720, 600], [540, 350], [360, 150], [270, 150], [180, 30]];
export const least = (h) => { const i = LEAST.findIndex((x) => x[0] <= h); if (i <= 0) return i ? 30 : 800; const [a, x] = LEAST[i], [c, y] = LEAST[i - 1]; return x + ((y - x) * (h * h - a * a)) / (c * c - a * a); }; // (between two sizes by the number of points)
// The scene as one copy shows it, once a second. c: { s: its QP at the table's rate (four QP for twice the bits: only a unit, what it stands for is right where it was measured), hi: the same, slow to believe that a scene has become quiet }. A copy that has not gone out for eight seconds knows nothing any more
export function ownNeed(c, { q, kb, need, h }) { if (!(kb > 30)) { if (++c.none >= 8) c.s = c.hi = c.qp = null; return; } c.none = 0; if (c.h !== h) { c.mix = c.h ? 3 : 1; c.h = h; } if (c.mix > 0) { c.mix--; return; } if (q == null || !(need > 0)) return; const s = q - 4 * l2(need / kb); c.s = c.s == null ? s : c.s + 0.25 * (s - c.s); c.hi = c.hi == null || c.s > c.hi ? c.s : c.hi + 0.03 * (c.s - c.hi); }
export const cleanWith = (c, need) => (c?.s == null ? Infinity : 1.2 * need * 2 ** ((c.s - 25) / 4)); // kbit/s with which a copy is clean: more is not seen
export function copyPlan({ B, low = B, full, need, q, b, own = {}, part, mx, capH, views, hOn, qB, hN = Infinity, fine, sick, was }) {
  const S = own.f ?? own.h, H = full / 2, cost = (L, kb, want, s) => rough(clamp(Math.min(s ?? q ?? S?.s ?? 30, 30) + (s == null ? b ?? 4 : 4) * l2(need(L) / Math.max(kb, 1)), 10, 60)) + 7 * Math.max(0, l2(want / L)), half = (hB) => Math.min(hB, hN), room = (hB) => B - qB - (hOn ? half(hB) : 0);
  const learnt = (s, T) => (s == null ? 1 : 2 ** ((s - T) / 4)), min = (fs, p, m) => Math.min(need(full / fs) * (m < 0.9 ? Math.min(p, learnt(S?.s, 30)) : Math.min(p, learnt(S?.hi, 27))), mx * m); // (down: at the latest at QP 30, up: with the bits for QP 27. From a scene of QP 27 at the table's rate on it is the table, as before)
  let by = 0; const fits = (fs, hB, p, m) => room(hB) >= min(fs, p, m) && room(hB) + (m < 0.9 ? B * 0.05 : by) >= Math.min(least(full / fs), mx); // (B is careful by a tenth, the browser is not; by: how much less it was of late)
  const rate = (o, all) => views.reduce((n, v) => { const s = (v.want * o.fs) / full, k = o.f && s > 0.62 && (all || v.can === 'f') ? 'f' : s > 0.31 && hOn ? 'h' : 'q'; return n + (k === 'f' ? cost(full / o.fs, Math.min(room(o.hB), mx), v.want) : k === 'h' ? cost(H, o.f ? half(o.hB) : B - qB, v.want, own.h?.s) : cost(full / 4, qB, v.want, own.q?.s)); }, 0);
  const two = () => ({ f: false, fs: 1.5, hB: Math.round(Math.min(need(H), capH)) });
  const best = (p, m) => { let r = null; for (const x of hOn ? [capH / need(H), 1, 0.75, 0.5] : [1]) { const hB = Math.round(Math.min(x * need(H), capH)), fs = [1, 1.2, 1.5].find((k) => !(sick && m < 0.9 && k <= was.fs && room(hB) < room(was.hB) + 80) && fits(k, hB, p, m)); if (!fs) continue; const o = { f: true, fs, hB }; o.cost = rate(o); if (!r || o.cost < r.cost - 1e-9) r = o; } if (r && m < 0.9 && hOn && q != null) { const o = two(); o.cost = rate(o) + views.length * 3; if (o.cost < r.cost) r = o; } /* (a very narrow line: three copies of one camera are three coarse pictures, and without the big one two good ones. Only on the way down: the estimate cannot promise much while so little is sent, so the way back is a try) */ return r || { ...two(), cost: 0 }; };
  const down = best(part, 0.8), three = was.f && hOn && q != null && rate(two(), true) + views.length * 3 < rate(was, true); // (three coarse copies are too much for the line as well, even when each of them has its least)
  const up = best(1, 0.95); by = low - B; return { down, up, sure: by < 0 ? best(1, 0.95) : up, now: rate(was), left: room(was.hB), short: was.f && (!!sick || (!fine && (three || room(was.hB) < min(was.fs, part, 0.8)))) };
}
