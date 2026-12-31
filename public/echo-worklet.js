// The echo guard. A browser takes the voices of the others out of the microphone, but on some laptops a part of them comes through: loud loudspeakers right beside the microphone, a slow wireless loudspeaker. Then the others hear themselves a second time.
// Input 0: the microphone, already cleaned by the browser. Input 1: everything the others say here, as it is played. It watches whether the microphone follows the others, always at the same distance in time; if it does, it learns how much of each pitch comes back and takes just that away.
// What you say yourself goes on: it is louder than what is left of the echo. No sound leaves this device through this file, and nothing is kept.
const N = 512, HOP = 256, BINS = 257, PAST = 520, LONG = 188, LAGS = 57; // 10.7 ms a frame, 5.3 ms a step; the past of the others: 2.8 s; a look: 2 s; an echo comes within 600 ms
const EDGE = (() => { const e = [2]; for (let f = 2; f < 200; ) { f = Math.max(f + 2, Math.round(f * 1.22)); e.push(Math.min(f, BINS)); } return e; })(), B = EDGE.length - 1; // (pitches from 190 Hz up, in steps as the ear hears them)
const SURE = 0.4; // how much alike the two patterns have to be, three times at the same distance (a talk without an echo reaches this now and then, but every time at another one)
const db = (x) => 10 * Math.log10(x + 1e-12);
class EchoGuard extends AudioWorkletProcessor {
  constructor(o) {
    super(); const p = o.processorOptions || {}; this.cut = !!p.cut; // cut: it stands in the way of the voice and takes the echo away; else it only watches
    this.win = Float32Array.from({ length: N }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / N)); this.cos = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N)); this.sin = Float32Array.from({ length: N / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / N));
    this.rev = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 1, x = i; b < N; b <<= 1, x >>= 1) r = (r << 1) | (x & 1); return r; });
    this.mic = new Float32Array(N); this.far = new Float32Array(N); this.re = new Float32Array(N); this.im = new Float32Array(N); this.add = new Float32Array(N); this.out = new Float32Array(HOP); this.at = 0;
    this.M = new Float32Array(B); this.F = Array.from({ length: PAST }, () => new Float32Array(B)); this.t = 0; this.E = new Float32Array(B); this.G = new Float32Array(B).fill(1); this.noise = new Float32Array(B); this.low = new Float32Array(B).fill(1e9); this.lowAt = 0;
    this.lag = p.lag ?? -1; this.C = Float32Array.from({ length: B }, (_, i) => p.c?.[i] ?? 0); // what is known of this room from before
    this.lm = new Float32Array(LONG); this.SM = Array.from({ length: LONG }, () => new Float32Array(B)); this.SF = Array.from({ length: PAST }, () => new Float32Array(B)); this.lf = new Float32Array(PAST).fill(-120); this.k = 0; this.half = null; this.R = Array.from({ length: LONG }, () => new Float32Array(B)); this.seen = []; this.sure = !!p.c; this.sum = { far: 0, hit: 0, best: 0, n: 0, own: 0, cut: 0 };
    this.port.onmessage = (e) => { if (e.data === 'stop') this.dead = true; };
  }
  fft(re, im) {
    const { rev, cos, sin } = this; for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let x = re[i]; re[i] = re[j]; re[j] = x; x = im[i]; im[i] = im[j]; im[j] = x; } }
    for (let s = 2; s <= N; s <<= 1) { const h = s >> 1, step = N / s; for (let i = 0; i < N; i += s) for (let j = 0, q = 0; j < h; j++, q += step) { const a = i + j, b = a + h, x = re[b] * cos[q] - im[b] * sin[q], y = re[b] * sin[q] + im[b] * cos[q]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
  }
  frame() {
    const { re, im, win, M, E, G, C, noise, low } = this, F = this.F[this.t % PAST]; let sm = 0, sf = 0;
    for (let i = 0; i < N; i++) { re[i] = this.mic[i] * win[i]; im[i] = this.far[i] * win[i]; } this.fft(re, im); // (two real sounds in one transform)
    if (this.cut) { this.mr ||= new Float32Array(BINS); this.mi ||= new Float32Array(BINS); this.mr[0] = re[0]; this.mi[0] = 0; this.mr[N / 2] = re[N / 2]; this.mi[N / 2] = 0; this.mr[1] = (re[1] + re[N - 1]) / 2; this.mi[1] = (im[1] - im[N - 1]) / 2; }
    for (let b = 0; b < B; b++) { let m = 0, f = 0; for (let i = EDGE[b]; i < EDGE[b + 1]; i++) { const j = N - i, a = (re[i] + re[j]) / 2, c = (im[i] - im[j]) / 2, x = (im[i] + im[j]) / 2, y = (re[j] - re[i]) / 2; m += a * a + c * c; f += x * x + y * y; if (this.cut) { this.mr[i] = a; this.mi[i] = c; } } M[b] = m / N; F[b] = f / N; if (EDGE[b] < 45) { sm += M[b]; sf += F[b]; } low[b] = Math.min(low[b], M[b]); }
    if (this.cut) for (let i = EDGE[B]; i < N / 2; i++) { this.mr[i] = (re[i] + re[N - i]) / 2; this.mi[i] = (im[i] - im[N - i]) / 2; }
    if (++this.lowAt >= 280) { for (let b = 0; b < B; b++) { noise[b] = low[b] * 3; low[b] = 1e9; } this.lowAt = 0; } // (the quietest of the last second and a half: the room itself)
    this.look(sm, sf); if (this.cut) this.take(); this.t++;
  }
  take() { // away with what comes back
    const { M, E, G, C, noise } = this; let e = 0, m = 0;
    if (this.sure && this.lag >= 0) for (let b = 0; b < B; b++) { let f = 0; for (let d = Math.max(0, this.lag - 5); d <= this.lag + 5; d++) if (d <= this.t && d < PAST) f = Math.max(f, this.F[(this.t - d) % PAST][b]); E[b] = Math.max(C[b] * f, E[b] * 0.86); e += E[b]; m += M[b]; }
    const only = e > 0 && m < e * 2.5; let l = 0, g0 = 0; // (nothing here but the echo)
    for (let b = 0; b < B; b++) { let g = E[b] > 0 && E[b] * 4 > noise[b] * 0.2 ? Math.sqrt(Math.max(0, 1 - (3 * E[b]) / (M[b] + 1e-12))) : 1; if (only && E[b] > 0) g = Math.min(g, 0.01); g = Math.max(g, 0.01, Math.min(1, Math.sqrt(noise[b] / 3 / (M[b] + 1e-12))) * (e > 0 ? 1 : 0)); G[b] += (g - G[b]) * (g < G[b] ? 0.7 : 0.35); l += M[b] * G[b] * G[b]; g0 += M[b]; }
    if (e > 1e-9 && l < g0 * 0.25) this.sum.cut++;
    const { re, im, mr, mi } = this; for (let b = 0; b < B; b++) for (let i = EDGE[b]; i < EDGE[b + 1]; i++) { const w = (i - EDGE[b] + 0.5) / (EDGE[b + 1] - EDGE[b]) - 0.5, o = G[Math.max(0, Math.min(B - 1, b + Math.sign(w)))], g = G[b] + (o - G[b]) * Math.abs(w); re[i] = mr[i] * g; im[i] = mi[i] * g; }
    for (let i = 0; i < EDGE[0]; i++) { re[i] = mr[i] * G[0]; im[i] = mi[i] * G[0]; } for (let i = EDGE[B]; i <= N / 2; i++) { re[i] = mr[i] * G[B - 1]; im[i] = mi[i] * G[B - 1]; } for (let i = 1; i < N / 2; i++) { re[N - i] = re[i]; im[N - i] = -im[i]; }
    for (let i = 0; i < N; i++) im[i] = -im[i]; this.fft(re, im); const { add, win, out } = this; for (let i = 0; i < N; i++) add[i] += (re[i] / N) * win[i];
    out.set(add.subarray(0, HOP)); add.copyWithin(0, HOP); add.fill(0, N - HOP);
  }
  // Does the microphone say what the others said, a moment later? NOT by how loud it is: people answer each other, and then one is loud right after the other stops (a real call was taken for an echo that way). By the pattern of the pitches: every sound of speech has its own, and only an echo repeats the very same row of them, always at the same distance.
  look(m, f) {
    const y = db(f), row = this.SF[this.t % PAST], F = this.F[this.t % PAST]; { let a = 0; for (let b = 0; b < B; b++) a += row[b] = db(F[b] + 1e-9); a /= B; for (let b = 0; b < B; b++) row[b] -= a; } this.lf[this.t % PAST] = y;
    if (!this.half) { this.half = 1; return; } this.half = null; const k = this.k++, r = this.SM[k % LONG]; this.lm[k % LONG] = db(m); this.R[k % LONG].set(this.M); { let a = 0; for (let b = 0; b < B; b++) a += r[b] = db(this.M[b] + 1e-9); a /= B; for (let b = 0; b < B; b++) r[b] -= a; }
    if (y > -52) this.sum.far++; if (++this.sum.n >= 1880) this.say(); if (this.k < LONG + LAGS || this.k % 94) return;
    const { lm, SM, SF, lf, t } = this, sorted = Float32Array.from(lm).sort(), quiet = sorted[Math.floor(LONG * 0.1)], use = []; for (let i = 0; i < LONG; i++) if (lm[(k - i) % LONG + (k - i < 0 ? LONG : 0)] > quiet + 4 && lm[(k - i + LONG * 4) % LONG] > -80) use.push(i); if (use.length < 30) return; // (there has to be something to hear in the microphone)
    const mean = this.mean ||= new Float32Array(B), mf = this.mf ||= new Float32Array(B); mean.fill(0); for (const i of use) { const x = SM[(k - i + LONG * 4) % LONG]; for (let b = 0; b < B; b++) mean[b] += x[b] / use.length; }
    const c = this.cor ||= new Float32Array(LAGS); let best = 0, lag = -1; for (let d = 0; d < LAGS; d++) {
      let n = 0, xy = 0, xx = 0, yy = 0; mf.fill(0); for (const i of use) { const q = t - 2 * (i + d); if (lf[(q + PAST * 4) % PAST] < -52) continue; const v = SF[(q + PAST * 4) % PAST]; n++; for (let b = 0; b < B; b++) mf[b] += v[b]; } if (n < 30) { c[d] = 0; continue; } for (let b = 0; b < B; b++) mf[b] /= n;
      for (const i of use) { const q = (t - 2 * (i + d) + PAST * 4) % PAST; if (lf[q] < -52) continue; const x = SM[(k - i + LONG * 4) % LONG], v = SF[q]; for (let b = 0; b < B; b++) { const p = x[b] - mean[b], w = v[b] - mf[b]; xy += p * w; xx += p * p; yy += w * w; } } c[d] = (xy / Math.sqrt(xx * yy + 1e-9)) * Math.min(1, Math.sqrt(n / 60)); if (c[d] > best) { best = c[d]; lag = d; } }
    let other = 0; for (let d = 0; d < LAGS; d++) if (Math.abs(d - lag) > 8) other = Math.max(other, c[d]); // (the next best distance in time: with an echo there is one, and only one)
    if (best > this.sum.best) { this.sum.best = best; this.sum.at = lag; } if (best < SURE || best < other * 1.6 || lag < 1) return;
    const at = this.t; this.seen = this.seen.filter((s) => at - s.at < 22500); /* (two minutes) */ this.seen.push({ at, lag }); this.sum.hit++; const same = this.seen.filter((s) => Math.abs(s.lag - lag) <= 1); let apart = 0, last = -1e9; for (const s of same) if (s.at - last >= 370) { apart++; last = s.at; } if (apart < 3 || same.length < this.seen.length * 0.6) return; /* (three looks that share no sound, and most of all looks say the same) */ this.lag = lag * 2; this.learn(k, lag); const was = this.sure; this.sure = true; if (!was) this.say(true);
  }
  learn(k, lag) { // how much of each pitch comes back: nearly the most of what was seen while only the others spoke
    const fs = [], r = []; for (let b = 0; b < B; b++) {
      fs.length = r.length = 0; for (let i = 0; i < LONG - 4; i++) { let f = 0; for (let d = -2; d <= 2; d++) { const q = this.t - 2 * (i + lag) + d; if (q >= 0 && this.t - q < PAST) f = Math.max(f, this.F[q % PAST][b]); } fs.push(f); }
      const loud = Math.max(1e-7, Float32Array.from(fs).sort()[Math.floor(fs.length * 0.75)]); for (let i = 0; i < fs.length; i++) if (fs[i] >= loud) r.push(this.R[(k - i + LONG * 4) % LONG][b] / fs[i]); /* (only where they were loud at this pitch: else the room itself is taken for an echo) */ if (r.length < 12) continue;
      r.sort((x, y) => x - y); const v = Math.min(0.5, r[Math.floor(r.length * 0.8)]); this.C[b] = !this.C[b] ? v : this.C[b] + (v - this.C[b]) * (v > this.C[b] ? 0.4 : 0.3);
    }
  }
  say(found) { const s = this.sum; this.port.postMessage({ found: !!found, sure: this.sure, hit: s.hit, best: s.best, far: s.far / Math.max(1, s.n), cut: s.cut / Math.max(1, s.n * 2), lag: Math.round(((this.lag >= 0 ? this.lag : (s.at ?? -1) * 2) * HOP) / 48), c: Array.from(this.C), raw: this.lag, loud: Math.round(db([...this.C].sort((x, y) => x - y)[B >> 1])), sees: s.hit }); this.sum = { far: 0, hit: 0, best: 0, n: 0, own: 0, cut: 0 }; } // every twenty seconds, and at once when it is found
  process(inp, outp) {
    if (this.dead) return false; const a = inp[0]?.[0], f = inp[1], o = outp[0], n = o[0]?.length || 128, at = this.at;
    for (let i = 0; i < n; i++) { let x = 0; if (f) for (let c = 0; c < f.length; c++) x += f[c][i]; const j = N - HOP + at + i; this.mic[j] = a ? a[i] : 0; this.far[j] = f?.length ? x / f.length : 0; if (o[0]) o[0][i] = this.cut ? this.out[at + i] : 0; }
    this.at += n; if (this.at >= HOP) { this.frame(); this.mic.copyWithin(0, HOP); this.far.copyWithin(0, HOP); this.at = 0; } return true;
  }
}
registerProcessor('echo-guard', EchoGuard);
