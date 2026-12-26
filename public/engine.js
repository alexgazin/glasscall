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
export const gain = (w, want, got) => (got > 0 && want > got ? w * 7 * l2(want / got) : 0); // what a bigger copy of somebody's picture brings to the one who looks (w: the pinned or speaking person counts more)
export function createEngine({ now, load = () => null, save = () => {}, say = () => {}, off = false }) {
  const st = new Map(); let T = null; // T: the experiment that runs { key, k0, q0, r0, f0, l0, h, at, sick }
  const get = (key) => { let x = st.get(key); if (!x) st.set(key, (x = { q: null, b: 4 /* G */, k: 1, mem: 1, at: -1e9, till: 0, wait: 60000, n: 0, dry: 0, idle: 0, low: 0, slow: 0, bad: 0, kept: 0, by: {}, aq: [], ak: [], af: [], why: '' })); return x; };
  const mean = (a, v, n = 5) => { if (v != null) { a.push(v); if (a.length > n) a.shift(); } return a.length ? a.reduce((p, c) => p + c, 0) / a.length : null; };
  const wider = (x) => (x.wait = Math.min(x.wait * 2, MOST)), clear = (x) => { x.aq = []; x.ak = []; x.af = []; x.n = 0; };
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
  // Once a second, ALL pictures this page sends (an empty list too: an experiment whose picture is gone must not hang). A stream: { key, run: names the connection and its path (a new one starts anew), mem: under which name the device remembers,
  //   src: the camera (another one = another scene), h: lines, kbps: sent, max: its ceiling now, cap: L, avail: what the line has for it (null: this browser does not say), need, q: QP of this second, qp: smoothed, fps, ref: frames that the camera gives, cpu: the encoder says it is short of time, w: weight,
  //   hard: no experiments at all now (start, presenting, a saving preset), worn: smaller than wanted or hot, hurt: loss, a queue, a viewer who stutters, held: something else is testing the line, still: no picture for a moment, small: more bits would reach nobody, lost: share of lost packets, own: false = nothing says that they are ours; and for the word: heat, rx, loss, short }
  function step(list) {
    const t = now(); list = list.filter((s) => s.max > 0 && Number.isFinite(s.max + (s.avail ?? 0) + (s.kbps ?? 0))); if (T && !list.some((s) => s.key === T.key)) undo(15000, 'gone');
    for (const s of list) {
      const x = get(s.key), mine = () => T?.key === s.key;
      if (x.run !== s.run) { if (mine()) T = null; clear(x); Object.assign(x, { run: s.run, k: 1, at: -1e9, till: 0, wait: 60000, h: 0, dry: 0, idle: 0, sizes: 0, low: 0, slow: 0, bad: 0, kept: 0, av: 0, dark: null, mk: null }); }
      if (t - (x.seen ?? t) > 3000) { clear(x); if (mine()) undo(15000, 'gone'); } x.seen = t; // (the camera was off for a while: the old numbers are about something else)
      if (x.src !== s.src) { if (x.src !== undefined) { if (mine()) undo(5000, 'other camera'); clear(x); x.q = null; x.dry = x.idle = 0; x.dark = null; x.till = Math.min(x.till, t + 5000); } x.src = s.src; } // (the back camera of a phone sees far more than the front one: what was learnt there does not hold here)
      if (s.still) { x.at = t; clear(x); if (mine()) T.at = t; continue; } // (a phone put away: no verdict, and what was found out before still holds)
      if (x.h !== s.h) { x.mix = x.h ? 2 : 0; x.h = s.h; x.aq = []; x.ak = []; }
      if (x.mk !== s.mem && !mine()) { // another size (or the codec is known now): every one has its own proven level, and goes back to it by an experiment
        if (x.mk) { x.by[x.mk] = { b: x.b, k: Math.max(x.k, x.mem) }; x.k = 1; x.at = t; } const m = off ? null : x.by[s.mem] || load(s.mem); x.mk = s.mem; x.mem = clamp(+m?.k || 1, 1, 4); if (+m?.b) x.b = clamp(+m.b, 1, 8);
      }
      const mix = x.mix > 0; if (mix) x.mix--; else see(s); /* (the seconds in which the size changes mix the old bits with the new picture) */ x.q5 = mean(x.aq, mix ? null : s.q ?? s.qp); x.kb5 = mean(x.ak, mix ? null : s.kbps); x.f3 = mean(x.af, s.fps, 3); x.slow = slowNow(s, x) ? x.slow + 1 : 0; x.bad = ((x.bad << 1) | (s.hurt ? 1 : 0)) & 7;
      if (x.k > 1 && !mine() && x.kept && t - Math.max(x.kept, x.at) > 120000) { x.wait = 60000; x.churn = 0; } // (two good minutes: patience starts from the beginning again. Not at the moment of success: a harm that comes later than ten seconds would make an endless circle)
      if (mine() && (s.hard || s.worn || s.hurt)) { if (s.hard) undo(5000, 'stop'); else fail(wider(x), s.hurt ? 'hurt' : 'stop'); }
      else if (x.k > 1 && !mine() && (s.hard || s.worn)) { if (s.hard || !s.heat) x.mem = Math.max(x.mem, x.k); x.k = 1; x.at = t; x.till = t + (s.hard ? 5000 : wider(x)); x.n = 0; say(s.key, 'less x1.00'); } // (while presenting: it comes back afterwards)
      else if (x.k > 1 && !mine() && s.hurt && t - x.at > 6000 && (x.bad & 3) === 3) { // two bad seconds in a row, one is nothing. Step by step: the line did carry the smaller one
        const old = x.kept && t - x.kept > 60000; x.mem = old ? Math.max(x.mem, x.k) : Math.max(1, x.k / 1.5); less(x, s.key, old ? 15000 : wider(x)); // (it held for a minute: then the trouble is not of our making, and the way back is short)
      }
      else if (x.k > 1 && !mine() && x.slow >= 4 && t - x.at > 6000) { x.mem = Math.max(1, x.k / 1.5); keep(x); less(x, s.key, wider(x)); limit(x, x.k, t); } // the encoder cannot keep up with that many bits any more
      if (s.small && x.k > 1) { if (++x.none >= 10) { x.none = 0; x.mem = Math.max(x.mem, x.k); x.k = 1; x.at = t; say(s.key, 'less x1.00'); } } else x.none = 0; // (nobody looks at it that big any more)
      if (s.hurt || s.hard || s.worn) x.n = 0;
      if (x.pre && t >= x.pre.at) { const p = x.pre; x.pre = null; if (x.k === 1 && !s.hurt && x.q5 != null && Math.abs(x.q5 - p.q) > 2.5) { x.b = p.b; x.dry = 0; x.dark = null; x.till = Math.min(x.till, t + 5000); } } // (back on the old bits, and yet the picture is not as coarse as before: the scene had changed, so that answer was about something else)
      if (x.dark != null && x.q5 != null && x.aq.length >= 5 && t > x.darkAt) { if (Number.isNaN(x.dark)) x.dark = x.q5; else if (Math.abs(x.q5 - x.dark) >= 3) { if (++x.lit >= 5) { x.dark = null; x.dry = 0; x.till = Math.min(x.till, t); } } else x.lit = 0; } // more bits brought nothing in this scene; now it is another one (the lamp is on)
    }
    if (T) verdict(list, t);
    for (const s of list) { const x = get(s.key); if (!s.still && T?.key !== s.key && x.k > 1 && x.q5 != null && x.q5 < CLEAN - 4) { if (++x.low >= 10) { x.low = 0; if (t - x.kept < 60000) x.till = t + (x.churn = Math.min(Math.max((x.churn || 0) * 2, 30000), 300000)); /* (a scene that jumps: not a new question at every jump) */ x.mem = Math.max(x.mem, x.k); x.k = x.k / 1.5 < 1.1 ? 1 : x.k / 1.5; x.at = t; } } else x.low = 0; } // (cleaner than anybody can see: some of it goes back)
    if (!T && !off) ask(list, t);
    for (const s of list) get(s.key).why = word(s);
  }
  function verdict(list, t) {
    const s = list.find((s) => s.key === T.key), x = get(T.key); if (!s || s.still) return;
    if (Math.abs(s.h - T.h) > 1) { x.sizes = Math.min((x.sizes || 2500) * (x.sizes ? 6 : 2), MOST); return undo(x.sizes, 'other size'); } // (measured across two sizes the answer would be wrong: that cost three minutes in the model)
    if (s.small) return undo(5000, 'nobody looks'); if (list.some((o) => !T.all.has(o.key))) return undo(5000, 'somebody came'); // (the line is another one now)
    if (list.some((o) => o.key !== T.key && !o.still && !o.hard && !T.sick.has(o.key) && (o.hurt || (o.worn && !o.heat)))) return fail(wider(x), 'hurt another'); // (somebody whose line was bad before is not our fault)
    if ((s.lost || 0) >= 0.02 && s.lost > T.l0 + 0.02 && t - T.at >= 2000) return s.own === false ? undo(20000, 'losses') : fail(wider(x), 'hurt'); // (own: something says that the losses are ours) // (a line that always loses a little is no reason; losing more than before is)
    if (T.f0 >= 12 && x.af.length >= 3 && t - T.at >= 3000 && x.f3 < T.f0 * (s.cpu ? 0.93 : 0.85)) { limit(x, Math.max(T.k0, x.k / 1.5), t); fail(wider(x), 'too much for the device'); return keep(x); }
    if (t - T.at < 10000) return; // L: the encoder and the mean need that long
    const oct = l2(Math.max(x.kb5 ?? 1, 1) / T.r0); if (!(oct >= 0.2) || x.q5 == null) { x.idle = Math.min((x.idle || 7500) * 2, MOST); return undo(x.idle, 'bits not used'); } // (by the bits really sent, not by the ceiling)
    const raw = (T.q0 - x.q5) / oct, b = clamp(raw, 0, 8); x.b0 = x.b; if (raw <= 9) x.b += 0.5 * (b - x.b); x.idle = x.sizes = 0;
    if (b < 2) { x.dry = Math.min((x.dry || 22500) * 2, MOST); x.dark = NaN; x.darkAt = t + 8000; x.lit = 0; x.pre = { q: T.q0, b: x.b0, dry: x.dry, at: t + 7000 }; if (x.mem > T.k0) { x.mem = Math.max(1, T.k0); keep(x); } return undo(x.dry, `no gain ${b.toFixed(1)}`); }
    x.at = x.kept = t; x.dry = 0; x.dark = null; x.mem = Math.max(x.mem, x.k); say(s.key, `kept x${x.k.toFixed(2)} QP ${T.q0.toFixed(0)}>${x.q5.toFixed(0)}`); T = null; keep(x);
  }
  function ask(list, t) {
    let best = null;
    for (const s of list) {
      const x = get(s.key), blind = s.avail == null; if (s.still || s.hard || s.worn || s.hurt || s.held || s.small || x.slow || (s.fps != null && x.af.length < 3) || !(s.qp > CLEAN) || x.q5 == null || t < x.till || t - x.at < 5000 || !(s.kbps > s.max * 0.75) || !(blind ? s.quiet : s.avail > 0)) { x.n = 0; continue; }
      const sure = x.mem > x.k * 1.12 && (blind || s.avail > s.max * 1.12), aim = 2 ** clamp((s.qp - 24) / Math.max(2, x.b), 0, 3), known = sure ? Math.min(x.mem / x.k, 2) : 1.5, big = Math.min(aim, known, s.cap / s.max, t < (x.hotTill || 0) ? x.hot / x.k : 9); // what this scene still wants; at most half as many again at once (L), or twice when this device proved it before
      const g = blind ? Math.min(big, sure ? big : 1.25) : Math.max(Math.min(big, s.avail / s.max / (x.k === 1 ? 0.93 : 1.1)), s.quiet && s.avail > s.max * 1.15 ? Math.min(big, sure ? big : 1.25) : 0); // as much as the line has room for (the browser's estimate cannot grow far above what is sent: a small step on a quiet line makes it look further; the ceiling is only a permission, the browser never sends more than its estimate)
      if (g < 1.12) { x.n = 0; continue; } if (++x.n < (sure ? 2 : blind ? 10 : 5)) continue; if (known > 1.5 && g < big * 0.97 && s.avail > (x.av || 0) * 1.02) { x.av = s.avail; continue; } // (the estimate is still growing: a moment more, and the whole step fits at once)
      const v = ((s.w || 1) * (rough(s.qp) - rough(s.qp - x.b * l2(g)))) / (s.max * (g - 1)); if (!best || v > best.v) best = { s, x, g, v };
    }
    if (!best) return; const { s, x, g } = best; T = { key: s.key, k0: x.k, q0: x.q5, r0: Math.max(x.kb5, 1), f0: x.f3 || 0, l0: s.lost || 0, h: s.h, at: t, sick: new Set(list.filter((o) => o.hurt || o.worn).map((o) => o.key)), all: new Set(list.map((o) => o.key)) }; x.k *= g; x.at = t; x.n = 0; say(s.key, `try x${x.k.toFixed(2)} ${Math.round(s.max)}>${Math.round(s.max * g)} QP ${x.q5.toFixed(0)}`);
  }
  // A phone got hot with these bits: fewer of them first, before the picture gets smaller, and that level is the most for twenty minutes (then forty ...). false: there is nothing to give back
  function cool(key) {
    const x = st.get(key); if (!x || !(x.k > 1)) return false; if (T?.key === key) undo(0, 'hot'); const t = now(); limit(x, x.k / 1.5 < 1.1 ? 1 : x.k / 1.5, t); x.k = x.mem = x.hot; keep(x); x.at = t; x.till = t + 60000; say(key, `hot x${x.k.toFixed(2)}`); return true;
  }
  const word = (s) => { const x = get(s.key); return s.still ? '' : s.heat ? 'heat' : s.rx ? 'viewer' : s.loss ? 'loss' : s.short || (s.worn && !s.hard) ? 'line' : T?.key === s.key ? 'try' : s.hard || s.qp == null ? '' : s.qp <= CLEAN ? 'enough' : s.max >= s.cap * 0.95 ? 'full' : x.dry ? 'scene' : s.avail != null && s.avail < s.max * 1.15 ? 'line' : 'grow'; };
  return { see, pick, step, cool, k: (key) => (off ? 1 : st.get(key)?.k || 1), off: (v) => { off = !!v; if (off) T = null; }, why: (key) => st.get(key)?.why || '', drop: (key) => { if (T?.key === key) T = null; st.delete(key); }, dump: () => ({ T, st }) };
}
// A group: one camera, many people, and the picture goes up in three copies, f (the big one), h (half as many lines) and q (a quarter). How is what the line carries (B, kbit/s for all of them; Infinity: not known) divided between them?
// The browser serves the smaller copies first, so what they get is missing in the big one: a half copy at its full rate left nothing at 2 Mbit/s, and everybody saw 540 lines. So the half copy gets as much as leaves the best sum of what everybody sees: how coarse (by what the engine has learnt about this scene) and how much smaller than
// the tile. The size of the big one follows from what is left for it: 1080, 900 or 720 lines, all of them sharper than a coarse 1080. No learnt scene makes a picture SMALLER than that (tried: a dark room ended at 540 lines on a free line, see pick).
// views: [{ want: lines the tile can show, can: the biggest copy that reaches them }]; hOn: the half copy is needed; mx: the ceiling of the big one; part: how much of the table's need this scene must have; was: { f, fs, hB } in force. -> down: what fits now, up: what would fit with room to spare, short: what is in force does not fit, now: its cost
export function copyPlan({ B, full, need, q, b, part, mx, capH, views, hOn, qB, was }) {
  const H = full / 2, Q = Math.min(q ?? 30, 30), cost = (L, kb, want) => rough(clamp(Q + (b ?? 4) * l2(need(L) / Math.max(kb, 1)), 10, 60)) + 7 * Math.max(0, l2(want / L)), room = (hB) => B - qB - (hOn ? hB : 0), min = (fs, p, m) => Math.min(need(full / fs) * p, mx * m);
  const rate = (o) => views.reduce((n, v) => { const s = (v.want * o.fs) / full, k = o.f && s > 0.62 && v.can === 'f' ? 'f' : s > 0.31 && hOn ? 'h' : 'q'; return n + (k === 'f' ? cost(full / o.fs, Math.min(room(o.hB), mx), v.want) : k === 'h' ? cost(H, o.f ? o.hB : B - qB, v.want) : cost(full / 4, qB, v.want)); }, 0);
  const best = (p, m) => { let r = null; for (const x of hOn ? [capH / need(H), 1, 0.75, 0.5] : [1]) { const hB = Math.round(Math.min(x * need(H), capH)), fs = [1, 1.2, 1.5].find((k) => room(hB) >= min(k, p, m)); if (!fs) continue; const o = { f: true, fs, hB }; o.cost = rate(o); if (!r || o.cost < r.cost - 1e-9) r = o; } return r || { f: false, fs: 1.5, hB: Math.round(Math.min(need(H), capH)), cost: 0 }; };
  return { down: best(part, 0.8), up: best(1, 0.95), now: rate(was), left: room(was.hB), short: was.f && room(was.hB) < min(was.fs, part, 0.8) };
}
