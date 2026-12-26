// The engine of picture quality: one for every kind of call (two people, three, a group). It decides by what it MEASURES during the call and not by a table:
// - what a bit buys in THIS scene with THIS encoder. The encoder says how coarse its picture is (QP, 0-51); the engine learns how fast that falls when bits are added (b = QP per doubling);
// - what THIS line carries: it adds bits step by step while the estimate of the line has room, and takes them back at the first sign of loss, of a queue, or of a viewer who stutters;
// - what THIS device proved in the call before (load/save): the next call starts from there.
// How: an experiment. One picture gets more bits for ten seconds, never two at once (they share one line and one processor, and nobody could tell whose fault a loss is), then the coarseness is read again. It paid: kept, and the next question soon.
// It did not (a dark room: noise eats any number of bits): taken back, and asked again later and later. Which picture first: the one that gains most per bit.
// What it was wrong about is remembered too: a rise that this device or this line did not carry is not repeated in full, but in smaller steps, later and later.
// Who decides when several want something else, from the top down (the callers in app.js keep to it: adaptTick for two and three people, groupTick for a group):
//  1 the path is dead, the camera is silent, nobody sees the page: nobody decides anything, and nothing is forgotten    2 the voice comes first and gives way last
//  3 the device (hot, too slow): the engine's extra bits go first, then the size, then the frames                      4 a shared screen comes before the face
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
export function createEngine({ now, load = () => null, save = () => {}, say = () => {}, off = false, unfair = false }) {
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
  const limit = (x, k, t) => { x.hot = Math.max(1, k); x.hotWait = Math.min((x.hotWait || 600000) * 2, 9600000); x.hotTill = t + x.hotWait; }; // more than this the device does not carry: not asked again for twenty minutes (then forty ...)
  const slowNow = (s, x) => !!s.cpu || (s.ref > 0 && x.af.length >= 3 && x.f3 < s.ref * 0.78); // (not 0.88: a camera in the evening gives 24 frames instead of 30, that is no overload)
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
    const x = st.get(key); if (off || !x || x.q == null || ![...st.values()].some((o) => o.top > 0 && o.to === key)) return true; const c = (h) => rough(clamp(x.q + x.b * l2(need(h) / Math.max(budget, 1)), 10, 60)) + 7 * l2(to / h); return c(to) < c(from);
  }
  // Once a second, ALL pictures this page sends (an empty list too: an experiment whose picture is gone must not hang). A stream: { key, run: names the connection and its path (a new one starts anew), mem: under which name the device remembers,
  //   src: the camera (another one = another scene), h: lines, kbps: sent, max: its ceiling now, cap: L, avail: what the line has for it (null: this browser does not say), need, q: QP of this second, qp: smoothed, fps, ref: frames that the camera gives, cpu: the encoder says it is short of time, w: weight,
  //   hard: no experiments at all now (start, presenting, a saving preset), worn: smaller than wanted or hot, hurt: loss, a queue, a viewer who stutters, full: a queue stands in front of the line (that one is ours, no doubt), held: something else is testing the line, still: no picture for a moment, small: more bits would reach nobody, lost: share of lost packets, own: false = nothing says that they are ours; and for the word: heat, rx, loss, short }
  function step(list) {
    const t = now(); list = list.filter((s) => s.max > 0 && Number.isFinite(s.max + (s.avail ?? 0) + (s.kbps ?? 0))); if (T && !list.some((s) => s.key === T.key)) undo(15000, 'gone');
    for (const s of list) {
      const x = get(s.key), mine = () => T?.key === s.key;
      if (x.run !== s.run) { if (mine()) T = null; clear(x); Object.assign(x, { run: s.run, born: t, k: 1, at: -1e9, till: 0, wait: 60000, h: 0, dry: 0, idle: 0, sizes: 0, paid: false, hw: 0, half: 0, fine: 0, low: 0, slow: 0, bad: 0, kept: 0, av: 0, dark: null, mk: null, top: 0 }); }
      if (t - (x.seen ?? t) > 3000) { clear(x); if (mine()) undo(15000, 'gone'); } x.seen = t; // (the camera was off for a while: the old numbers are about something else)
      if (x.src !== s.src) { if (x.src !== undefined) { if (mine()) undo(5000, 'other camera'); clear(x); x.q = null; x.dry = x.idle = 0; x.dark = null; x.till = Math.min(x.till, t + 5000); } x.src = s.src; } // (the back camera of a phone sees far more than the front one: what was learnt there does not hold here)
      if (s.still) { x.at = t; clear(x); if (mine()) T.at = t; continue; } // (a phone put away: no verdict, and what was found out before still holds)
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
    const L = list.filter((s) => !s.still && !s.hard && s.kbps > 50 && !s.heat), tight = L.some((s) => s.short || s.low); wide = tight && L.length > 1 ? 0 : wide + 1;
    for (const s of list) { const x = get(s.key); if (x.top && t - x.topAt > 4000 && (wide > 10 || (x.q5 > CLEAN + 2 && G?.a !== s.key))) { x.top *= 1.3; x.topAt = t; if (x.top >= s.cap || list.length < 2) x.top = 0; } }
    if (G) { const a = L.find((s) => s.key === G.a), b = L.find((s) => s.key === G.b); if (!a || !b || L.length !== G.n || get(G.a).q5 > CLEAN + 2) back(t, 20000); else if (t - G.at >= 12000 && L.every((s) => get(s.key).aq.length >= 4)) { const p1 = L.reduce((n, s) => n + pts(s), 0); if (p1 < G.p0 - 0.6) { say(G.a, `share x${(get(G.a).top / G.k0).toFixed(2)} ${G.p0.toFixed(1)}>${p1.toFixed(1)}`); K = { a: G.a, b: G.b, hb: b.h, top0: G.top0, p0: G.p0, at: 0, t }; G = null; askAt = t + 8000; } else back(t, (pause = Math.min(pause * 2, MOST))); } return; }
    if (K) { const b = L.find((s) => s.key === K.b); if (!b) K = null; else if (b.h !== K.hb) { K.hb = b.h; K.at = t; askAt = Math.max(askAt, t + 15000); } else if (K.at && t - K.at > 10000 && b.qp != null) { if (L.reduce((n, s) => n + pts(s), 0) > K.p0 - 0.3) { get(K.a).top = K.top0; say(K.a, 'share back'); askAt = t + (pause = Math.min(pause * 2, MOST)); } K = null; } else if (!K.at && t - K.t > 120000) { pause = 30000; K = null; } } // (the other one made its picture bigger with it: is it still better?)
    if (T || L.length < 2 || !tight || t < askAt || L.some((s) => s.qp == null || t - (get(s.key).born || t) < 25000 || get(s.key).aq.length < 5)) return;
    const v = (s) => ((s.w || 1) * Math.max(0, rough(s.qp) - rough(s.qp - get(s.key).b * 0.32))) / (s.kbps * 0.25), o = [...L].sort((a, b) => v(a) - v(b)), a = o[0], b = o[o.length - 1], x = get(a.key); if (!(b.short || b.low) || a.low || !(v(b) > v(a) * 1.5) || x.q5 + x.b * 0.42 > CLEAN + 1 || a.kbps * 0.75 < a.need * 0.45) return;
    G = { a: a.key, b: b.key, top0: x.top, k0: a.kbps, n: L.length, p0: L.reduce((n, s) => n + pts(s), 0), at: t }; x.top = a.kbps * 0.75; x.topAt = t; x.to = b.key; say(a.key, `share x0.75 for ${b.key}`);
  }
  function verdict(list, t) {
    const s = list.find((s) => s.key === T.key), x = get(T.key); if (!s || s.still) return;
    if (Math.abs(s.h - T.h) > 1) { x.sizes = Math.min((x.sizes || 2500) * (x.sizes ? 6 : 2), MOST); return undo(x.sizes, 'other size'); } // (measured across two sizes the answer would be wrong: that cost three minutes in the model)
    if (s.small) return undo(5000, 'nobody looks'); if (list.some((o) => !T.all.has(o.key))) return undo(5000, 'somebody came'); // (the line is another one now)
    if (list.some((o) => o.key !== T.key && !o.still && !o.hard && !T.sick.has(o.key) && (o.hurt || (o.worn && !o.heat)))) return fail(again(x), 'hurt another'); // (somebody whose line was bad before is not our fault)
    if ((s.lost || 0) >= 0.02 && s.lost > T.l0 + 0.02 && t - T.at >= 2000) return s.own === false ? undo(20000, 'losses') : fail(s.full ? wider(x) : again(x), 'hurt'); // (own: something says that the losses are ours) // (a line that always loses a little is no reason; losing more than before is)
    if (T.f0 >= 12 && x.af.length >= 3 && t - T.at >= 3000 && x.f3 < T.f0 * (s.cpu ? 0.93 : 0.85)) { limit(x, Math.max(T.k0, x.k / 1.5), t); fail(wider(x), 'too much for the device'); return keep(x); }
    if (t - T.at < 10000) return; // L: the encoder and the mean need that long
    const oct = l2(Math.max(x.kb5 ?? 1, 1) / T.r0); if (!(oct >= 0.2) || x.q5 == null) { x.idle = Math.min((x.idle || 7500) * 2, MOST); return undo(x.idle, 'bits not used'); } // (by the bits really sent, not by the ceiling)
    const raw = (T.q0 - x.q5) / oct, b = clamp(raw, 0, 8); x.b0 = x.b; if (raw <= 9) x.b += 0.5 * (b - x.b); x.idle = x.sizes = 0;
    if (b < 2) { x.dry = Math.min((x.dry || 22500) * 2, MOST); x.dark = NaN; x.darkAt = t + 8000; x.lit = 0; x.pre = { q: T.q0, b: x.b0, dry: x.dry, at: t + 7000 }; if (x.mem > T.k0) { x.mem = Math.max(1, T.k0); keep(x); } return undo(x.dry, `no gain ${b.toFixed(1)}`); }
    x.at = x.kept = t; x.dry = 0; if (x.hw <= 30000) x.half = 0; x.dark = null; x.mem = Math.max(x.mem, x.k); say(s.key, `kept x${x.k.toFixed(2)} QP ${T.q0.toFixed(0)}>${x.q5.toFixed(0)}`); T = null; keep(x);
  }
  function ask(list, t) {
    let best = null;
    for (const s of list) {
      const x = get(s.key), blind = s.avail == null; if (s.still || s.hard || s.worn || s.hurt || s.held || s.small || x.slow || (s.fps != null && x.af.length < 3) || !(s.qp > CLEAN) || x.q5 == null || t < x.till || t - x.at < 5000 || !(s.kbps > s.max * 0.75) || !(blind ? s.quiet : s.avail > 0)) { x.n = 0; continue; }
      const sure = x.mem > x.k * 1.12 && (blind || s.avail > s.max * 1.12), aim = 2 ** clamp((s.qp - 24) / Math.max(2, x.b), 0, 3), known = sure ? Math.min(x.mem / x.k, 2) : 1.5, big = Math.min(aim, known, s.cap / s.max, t < (x.hotTill || 0) ? x.hot / x.k : 9, x.half && t < x.halfTill ? (x.k * 1.18 < x.half * 0.97 ? Math.max(1.18, Math.sqrt(x.half / x.k)) : 1) : 9); // what this scene still wants; at most half as many again at once (L), or twice when this device proved it before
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
  return { scale, codecOf, see, pick, mayGrow, step, cool, k: (key) => (off ? 1 : st.get(key)?.k || 1), top: (key) => (off ? 0 : st.get(key)?.top || 0), gives: (key) => { const x = st.get(key); return !!x && (x.top > 0 || now() - (x.topAt ?? -1e9) < 25000); }, off: (v) => { off = !!v; if (off) T = null; }, why: (key) => st.get(key)?.why || '', drop: (key) => { if (T?.key === key) T = null; st.delete(key); }, dump: () => ({ T, st }) };
}
