// Face tracking helpers: One-Euro landmark smoothing, blendshape channels, head pose, springs.
const TAU = Math.PI * 2;
const alpha = (cut, dt) => { const r = TAU * cut * dt; return r / (r + 1); };

// One-Euro filter over all landmark coordinates at once (adaptive: still head = steady, fast head = no lag).
export function makeTracker({ minCut = 2.2, beta = 40, dCut = 1.2 } = {}) {
  let x = null, dx = null, lastT = 0; const out = [];
  return {
    reset() { x = null; dx = null; },
    get has() { return !!x; },
    update(raw, ts) { // raw: [{x,y,z}] normalised -> smoothed [{x,y,z}]
      const n = raw.length; const dt = Math.max(0.004, Math.min(0.2, (ts - lastT) / 1000)); lastT = ts;
      if (!x || x.length !== n * 3) { x = new Float32Array(n * 3); dx = new Float32Array(n * 3); out.length = 0; for (let i = 0; i < n; i++) { const p = raw[i]; x[i * 3] = p.x; x[i * 3 + 1] = p.y; x[i * 3 + 2] = p.z; out.push({ x: p.x, y: p.y, z: p.z }); } return out; }
      const ad = alpha(dCut, dt);
      for (let i = 0; i < n; i++) {
        const p = raw[i]; const o = out[i];
        for (let k = 0; k < 3; k++) {
          const j = i * 3 + k, v = k === 0 ? p.x : k === 1 ? p.y : p.z;
          const d = (v - x[j]) / dt; dx[j] += (d - dx[j]) * ad;
          const a = alpha(minCut + beta * Math.abs(dx[j]), dt); x[j] += (v - x[j]) * a;
          if (k === 0) o.x = x[j]; else if (k === 1) o.y = x[j]; else o.z = x[j];
        }
      }
      return out;
    },
  };
}

// Blendshape scores -> smoothed dictionary with a few derived channels (0..1).
export function makeExpr() {
  const s = {}; const raw = {};
  const f = (name, v, k) => { s[name] = (s[name] || 0) + (v - (s[name] || 0)) * k; };
  return {
    s,
    reset() { for (const k in s) s[k] = 0; },
    update(cats) {
      if (cats) for (const c of cats) raw[c.categoryName] = c.score;
      const r = (n) => raw[n] || 0;
      const avg = (a, b) => (r(a) + r(b)) / 2;
      const v = {
        jaw: r('jawOpen'), smile: avg('mouthSmileLeft', 'mouthSmileRight'), browUp: Math.max(r('browInnerUp'), avg('browOuterUpLeft', 'browOuterUpRight')), browDown: avg('browDownLeft', 'browDownRight'),
        blinkL: r('eyeBlinkLeft'), blinkR: r('eyeBlinkRight'), blink: avg('eyeBlinkLeft', 'eyeBlinkRight'), wide: avg('eyeWideLeft', 'eyeWideRight'), puff: r('cheekPuff'), pucker: r('mouthPucker'), funnel: r('mouthFunnel'),
        sneer: avg('noseSneerLeft', 'noseSneerRight'), frown: avg('mouthFrownLeft', 'mouthFrownRight'), press: avg('mouthPressLeft', 'mouthPressRight'), squint: avg('eyeSquintLeft', 'eyeSquintRight'),
        lookX: (avg('eyeLookOutLeft', 'eyeLookInRight') - avg('eyeLookInLeft', 'eyeLookOutRight')),
      };
      for (const k in v) f(k, v[k], k === 'blink' || k === 'blinkL' || k === 'blinkR' ? 0.85 : 0.55); // blinks are short: follow them fast
      return s;
    },
  };
}

// Damped spring on one or two axes; step() is stable for any dt (sub-stepped).
export class Spring {
  constructor(k = 120, c = 8, x = 0, y = 0) { this.k = k; this.c = c; this.x = x; this.y = y; this.vx = 0; this.vy = 0; }
  step(tx, ty, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vx += ((tx - this.x) * this.k - this.vx * this.c) * h; this.vy += ((ty - this.y) * this.k - this.vy * this.c) * h;
      this.x += this.vx * h; this.y += this.vy * h;
    }
    return this;
  }
}

// Head pose estimate straight from the landmarks (no matrix needed): roll exact, yaw/pitch approximate (radians).
export function headPose(P) {
  const e1 = P(33), e2 = P(263), c1 = P(234), c2 = P(454), nose = P(1), mo = P(13), eyeC = [(e1[0] + e2[0]) / 2, (e1[1] + e2[1]) / 2];
  const roll = Math.atan2(e2[1] - e1[1], e2[0] - e1[0]);
  const fw = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) || 1;
  const midC = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2];
  const cs = Math.cos(-roll), sn = Math.sin(-roll);
  const rx = ((nose[0] - midC[0]) * cs - (nose[1] - midC[1]) * sn) / fw;
  const yaw = Math.asin(Math.max(-1, Math.min(1, rx / 0.32)));
  const ratio = (nose[1] - eyeC[1]) / ((mo[1] - eyeC[1]) || 1);
  const pitch = Math.max(-0.9, Math.min(0.9, (ratio - 0.56) * 3));
  return { roll, yaw, pitch };
}
