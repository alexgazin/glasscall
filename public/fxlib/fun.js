// Face-effect engine (lazy-loaded): smooth mesh warp on the GPU + skin restyle + vector overlays that follow the warped face.
// An effect is { warp(F), skin(F)->params|null, draw(F, ctx), comic?, gl? }; see effects.js. F is the per-frame environment built here.
import { createGL } from './gl.js';
import { makeExpr, headPose, Spring } from './track.js';
import { EFFECTS } from './effects.js';

const NP = 478;

export function create(K) {
  const { cv, faceGeom, featherPoly, OVAL, EYE_R, EYE_L, LIPS } = K;
  let R = null, glFailed = false; const expr = makeExpr(); const states = new Map(); let lastId = '', lastT = 0, prevC = null, vel = [0, 0], velS = new Spring(0, 0);
  const q = { wl: new Array(NP) }; for (let i = 0; i < NP; i++) q.wl[i] = { x: 0, y: 0, z: 0 };
  const quality = { n: 112 };
  let glMade = 0;
  const getGL = () => { // a lost context (phone memory pressure, tab switch) is re-created at most a few times, then the effects fall back to pass-through
    if (R && !R.lost) return R; if (glFailed) return null; if (R) { R.dispose(); R = null; } if (++glMade > 4) { glFailed = true; return null; }
    try { R = createGL(); } catch (e) { console.warn('fx gl', e); R = null; } if (!R) glFailed = true; return R;
  };

  // displacement of one source point by all deformers
  function disp(D, x, y, o) {
    let ox = 0, oy = 0;
    for (let i = 0; i < D.length; i++) {
      const d = D[i]; const px = x - d.x, py = y - d.y; const c = d.c, s = d.s;
      const qx = px * c + py * s, qy = -px * s + py * c; const t2 = (qx * qx) / (d.rx * d.rx) + (qy * qy) / (d.ry * d.ry); if (t2 >= 1) continue;
      const t = Math.sqrt(t2), a = 1 - t, ws = d.p === 2 ? a * a : Math.pow(a, d.p), b = 1 - t2, wt = b * b;
      let ax = qx * (d.kx - 1) * ws, ay = qy * (d.ky - 1) * ws;
      if (d.ang) { const ca = Math.cos(d.ang * wt), sa = Math.sin(d.ang * wt); ax += qx * (ca - 1) - qy * sa; ay += qx * sa + qy * (ca - 1); }
      ox += ax * c - ay * s + d.dx * wt; oy += ax * s + ay * c + d.dy * wt;
    }
    o[0] = x + ox; o[1] = y + oy;
  }

  function envFor(ctx, g, lm, ex, now, w, h, id, S, dt) {
    const F = { g, lm, ex, now, t: now / 1000, dt, w, h, fw: g.fw, roll: g.roll, S, defs: [], id, W: null, gw: null, post: null, flipX: false };
    F.ctx = ctx; F.cv = cv; F.feather = featherPoly; F.p = g.P; F.pose = headPose(g.P); F.c = g.P(168); F.vel = vel; F.spring = (name, k, c, x = 0, y = 0) => (S[name] ||= new Spring(k, c, x, y));
    F.def = (cx, cy, rx, ry, o = {}) => { const rot = o.rot || 0; F.defs.push({ x: cx, y: cy, rx, ry: ry || rx, c: Math.cos(rot), s: Math.sin(rot), kx: o.kx ?? o.k ?? 1, ky: o.ky ?? o.k ?? 1, dx: o.dx || 0, dy: o.dy || 0, ang: o.ang || 0, p: o.p || 2 }); };
    F.bulge = (pt, rFw, k, o) => F.def(pt[0], pt[1], rFw * g.fw, rFw * g.fw, { k, ...o });
    return F;
  }

  function run(ctx, st, g, lm, bsOver, now, w, h, fid, mid, tr) {
    const fe = EFFECTS[fid], me = EFFECTS[mid]; if (!fe && !me) return;
    const dt = Math.min(0.1, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
    const key = fid + '|' + mid; if (key !== lastId) { lastId = key; states.clear(); expr.reset(); prevC = null; velS = new Spring(0, 0); }
    const ex = expr.s; if (bsOver) Object.assign(ex, bsOver);
    const comicOnly = fe?.comic;
    if (comicOnly) { const r = getGL(); if (r) { r.size(w, h); r.upload(ctx.canvas); r.comic(Math.max(1, w / 1000)); ctx.drawImage(r.canvas, 0, 0, w, h); } }
    if (!g) return;
    const S1 = states.get(fid) || states.set(fid, {}).get(fid), S2 = states.get(mid) || states.set(mid, {}).get(mid);
    const F = envFor(ctx, g, lm, ex, now, w, h, fid, S1, dt); const c = g.P(168);
    if (prevC) { const vx = (c[0] - prevC[0]) / dt / g.fw, vy = (c[1] - prevC[1]) / dt / g.fw; velS.x += (vx - velS.x) * 0.5; velS.y += (vy - velS.y) * 0.5; vel[0] = velS.x; vel[1] = velS.y; } prevC = c;
    const fx = fe && !fe.comic ? fe : null;
    if (fx?.warp) fx.warp(F);
    if (me?.warp) { F.S = S2; me.warp(F); F.S = S1; }
    let usedGL = false; const D = F.defs;
    if ((D.length || fx?.skin) && !getGL()) D.length = 0; // no GL (lost / unsupported): no warp, the overlays then sit on the plain face
    // warped landmarks
    const o2 = [0, 0]; const wl = q.wl; const pts = new Array(NP);
    for (let i = 0; i < NP; i++) { const p = lm[i]; disp(D, p.x * w, p.y * h, o2); wl[i].x = o2[0] / w; wl[i].y = o2[1] / h; wl[i].z = p.z; }
    F.gw = faceGeom(wl, w, h); F.q = F.gw.P; F.wl = wl;
    const gl = (D.length || fx?.skin) ? getGL() : null; const skin = gl && fx?.skin ? fx.skin(F) : null;
    F.warpPt = (pt) => { const o = [0, 0]; disp(D, pt[0], pt[1], o); return o; };
    if (gl) {
      gl.size(w, h); gl.upload(ctx.canvas);
      let mesh = null;
      if (D.length) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const d of D) { const r = Math.max(d.rx, d.ry) + 2; x0 = Math.min(x0, d.x - r); y0 = Math.min(y0, d.y - r); x1 = Math.max(x1, d.x + r); y1 = Math.max(y1, d.y + r); }
        x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1));
        if (x1 - x0 > 8 && y1 - y0 > 8) {
          const N = quality.n; const nx = N, ny = N; const pos = new Float32Array((nx + 1) * (ny + 1) * 2), uv = new Float32Array(pos.length); let k = 0;
          for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const sx = x0 + ((x1 - x0) * i) / nx, sy = y0 + ((y1 - y0) * j) / ny; disp(D, sx, sy, o2); pos[k] = o2[0]; pos[k + 1] = o2[1]; uv[k] = sx / w; uv[k + 1] = sy / h; k += 2; }
          mesh = { pos, uv, nx, ny };
        }
      }
      try {
        if (skin) {
          const mw = Math.round(w / 2), mh = Math.round(h / 2); const m = cv('funMask', mw, mh); const bb = [1e9, 1e9, -1e9, -1e9]; const mc = { x: m.x, poly: (pts, blur, op, col) => { if (!op || op === 'source-over') for (const p of pts) { bb[0] = Math.min(bb[0], p[0] - blur); bb[1] = Math.min(bb[1], p[1] - blur); bb[2] = Math.max(bb[2], p[0] + blur); bb[3] = Math.max(bb[3], p[1] + blur); } featherPoly(m.x, pts.map((p) => [p[0] * 0.5, p[1] * 0.5]), blur * 0.5, op, col); } };
          skin.mask(mc, F); gl.uploadMask(m.c); const nb = skin.box; if (nb) { bb[0] = Math.min(bb[0], nb[0]); bb[1] = Math.min(bb[1], nb[1]); bb[2] = Math.max(bb[2], nb[2]); bb[3] = Math.max(bb[3], nb[3]); } const pad = F.gw.fw * 0.12; skin.scissor = bb[2] > bb[0] ? [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad] : null;
          gl.warp(mesh, true); const hd = skin.head || [F.gw.eyeC[0], F.gw.eyeC[1] + F.gw.fw * 0.2, F.gw.fw * 1.1, F.gw.fw * 1.4]; gl.skin({ ...skin, head: hd, time: now / 1000 });
        } else gl.warp(mesh, false);
        ctx.drawImage(gl.canvas, 0, 0, w, h); usedGL = true;
      } catch (e) { console.warn('fx gl render', e); glFailed = true; }
    }
    F.usedGL = usedGL;
    if (fx?.draw) { ctx.save(); try { fx.draw(F, ctx); } finally { ctx.restore(); } }
    if (me?.draw) { F.S = S2; ctx.save(); try { me.draw(F, ctx); } finally { ctx.restore(); } }
  }
  return { run, update: (cats) => expr.update(cats), supported: () => !!getGL(), quality, resetState: () => { states.clear(); lastId = ''; }, effects: EFFECTS, dispose: () => { R?.dispose(); R = null; } };
}
