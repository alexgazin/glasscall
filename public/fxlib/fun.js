// Face-effect engine (lazy-loaded): smooth mesh warp on the GPU + skin restyle + vector overlays that follow the warped face.
// An effect is { warp(F), skin(F)->params|null, draw(F, ctx), comic?, gl? }; see effects.js. F is the per-frame environment built here. The moulded faces ({ b: brushes, eyes, mouth … }, funny.js) go through mold.js.
import { createGL } from './gl.js';
import { makeExpr, headPose, Spring } from './track.js?v=1';
import { EFFECTS } from './effects.js';
import { createMold, shape, compile, mesh } from './mold.js';
import { FUNNY, CYCLE, TURN } from './funny.js';
Object.assign(EFFECTS, FUNNY);

const NP = 478, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function create(K) {
  const { cv, faceGeom, featherPoly } = K;
  let R = null, glFailed = false, mold = null, lastT = 0, cyc = null, lastFace = ''; const people = new Map(), quality = { n: 112 }; // people: everybody in the picture has an expression, springs and a head of their own
  const person = (id, now) => { let p = people.get(id); if (!p) { p = { id, expr: makeExpr(), states: new Map(), lastId: '', prevC: null, vel: [0, 0], velS: new Spring(0, 0), head: {}, amt: new Spring(210, 17), face: '', wl: Array.from({ length: NP }, () => ({ x: 0, y: 0, z: 0 })) }; people.set(id, p); } p.at = now; return p; };
  let glMade = 0, glAt = 0, bad = 0, noMold = false; const gone = (r) => r.lost || r.gl.isContextLost(); // (the event comes later than the loss)
  const getGL = () => { // a lost context (phone memory pressure, tab switch) is re-created at most a few times, then the effects fall back to pass-through
    if (R && !gone(R)) return R; if (glFailed) return null; if (R) { R.dispose(); R = mold = null; bad = 0; noMold = false; } if (performance.now() - glAt > 60000) glMade = 0; glAt = performance.now(); if (++glMade > 4) { glFailed = true; return null; }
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

  function envFor(p, ctx, g, lm, now, w, h, id, S, dt) {
    const F = { g, lm, ex: p.expr.s, now, t: now / 1000 + (p.id > 0 ? p.id * 1.37 : 0), dt, w, h, fw: g.fw, roll: g.roll, S, defs: [], id, W: null, gw: null, post: null, flipX: false };
    F.ctx = ctx; F.cv = cv; F.feather = featherPoly; F.p = g.P; F.pose = headPose(g.P); F.c = g.P(168); F.vel = p.vel; F.spring = (name, k, c, x = 0, y = 0) => (S[name] ||= new Spring(k, c, x, y));
    F.def = (cx, cy, rx, ry, o = {}) => { const rot = o.rot || 0; F.defs.push({ x: cx, y: cy, rx, ry: ry || rx, c: Math.cos(rot), s: Math.sin(rot), kx: o.kx ?? o.k ?? 1, ky: o.ky ?? o.k ?? 1, dx: o.dx || 0, dy: o.dy || 0, ang: o.ang || 0, p: o.p || 2 }); };
    F.bulge = (pt, rFw, k, o) => F.def(pt[0], pt[1], rFw * g.fw, rFw * g.fw, { k, ...o });
    return F;
  }

  // faces: [{ id, g, lm }], the one in front last
  function run(ctx, faces, bsOver, now, w, h, fid, mid) {
    const fe = EFFECTS[fid], me = EFFECTS[mid]; if (!fe && !me) return;
    const dt = Math.min(0.1, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
    if (fe?.comic) { const r = getGL(); if (r) { r.size(w, h); r.upload(ctx.canvas); r.comic(Math.max(1, w / 1000)); ctx.drawImage(r.canvas, 0, 0, w, h); } }
    if (fid !== lastFace) { lastFace = fid; cyc = null; }
    for (const [id, p] of people) if (now - p.at > 3000 || now < p.at) people.delete(id);
    const all = faces.map((f) => {
      const p = person(f.id, now), key = fid + '|' + mid; if (key !== p.lastId) { p.lastId = key; p.states.clear(); p.expr.reset(); p.prevC = null; p.velS = new Spring(0, 0); } if (bsOver) Object.assign(p.expr.s, bsOver);
      const c = f.g.P(168); if (p.prevC) { const vx = (c[0] - p.prevC[0]) / dt / f.g.fw, vy = (c[1] - p.prevC[1]) / dt / f.g.fw; p.velS.x += (vx - p.velS.x) * 0.5; p.velS.y += (vy - p.velS.y) * 0.5; p.vel[0] = p.velS.x; p.vel[1] = p.velS.y; } p.prevC = c; return { ...f, p };
    });
    if (fe?.b || fe?.cycle) { moulded(ctx, all, fe, now, w, h, dt); for (const f of all) if (me) classic(f.p, ctx, f.wl ? faceGeom(f.wl, w, h) : f.g, f.wl || f.lm, null, me, '', mid, now, w, h, dt); return; }
    for (const f of all) classic(f.p, ctx, f.g, f.lm, fe, me, fid, mid, now, w, h, dt);
  }
  const state = (p, id) => p.states.get(id) || p.states.set(id, {}).get(id);

  // the moulded faces: every person of the picture in one go, the second one on top of the finished first
  function moulded(ctx, all, fe, now, w, h, dt) {
    if (fe.cycle) { // «Сюрприз»: another face by itself every few seconds, the same one for everybody in the picture
      if (!cyc || now < cyc.at) cyc = { list: shuffle(), i: 0, at: now }; if (now - cyc.at > TURN) { cyc.at = now; if (++cyc.i >= cyc.list.length) { const last = cyc.list[cyc.i - 1]; cyc.list = shuffle(); if (cyc.list[0] === last) cyc.list.push(cyc.list.shift()); cyc.i = 0; } } if (now - cyc.at > 1500) ready(cyc.list[cyc.i + 1]); fe = EFFECTS[cyc.list[cyc.i]];
    }
    const r = all.length && !noMold && getGL(); if (!r) return; fe.br ||= compile(fe.b); const out = cyc && now - cyc.at > TURN - 190;
    const Fs = []; try {
      mold ||= createMold(r, quality); r.size(w, h); r.upload(ctx.canvas);
      all.forEach((f, i) => {
        const p = f.p; if (p.face !== fe.id) { p.face = fe.id; p.amt = new Spring(210, 17); } if (out || f.lost) p.amt.x *= Math.exp(-dt * 16), (p.amt.vx = 0); else p.amt.step(1, 0, dt); if (quality.still) p.amt.x = 1; const amt = clamp(p.amt.x, 0, 1.14);
        const F = envFor(p, ctx, f.g, f.lm, now, w, h, fe.id, state(p, fe.id), dt); F.amt = amt; const S = shape(fe, F, f.lm, p.head, w, h, amt); mold.draw(fe, F, S, w, h, amt, !i, i === all.length - 1);
        const wl = p.wl; for (let k = 0; k < 468; k++) { wl[k].x = S.pos[k * 2] / w; wl[k].y = S.pos[k * 2 + 1] / h; wl[k].z = f.lm[k].z; } for (let k = 468; k < NP; k++) { const [a, b] = k < 473 ? [33, 133] : [263, 362]; for (const x of ['x', 'y']) wl[k][x] = f.lm[k][x] + (wl[a][x] - f.lm[a][x] + wl[b][x] - f.lm[b][x]) / 2; wl[k].z = f.lm[k].z; }
        f.wl = wl; F.wl = wl; F.gw = faceGeom(wl, w, h); F.q = F.gw.P; F.usedGL = true; Fs.push(F);
      });
      ctx.drawImage(r.canvas, 0, 0, w, h);
    } catch (e) { console.warn('fx gl render', e); mold = null; for (const f of all) f.wl = null; if (!gone(r) && ++bad > 2) noMold = true; return; } // (three times in a row: this device cannot do it, the plain picture stays)
     bad = 0;
    if (fe.draw) for (const F of Fs) { ctx.save(); try { fe.draw(F, ctx); } finally { ctx.restore(); } }
  }
  // before the first funny face: the mesh, the shaders and one face nobody sees, in the pauses between the frames, while the model that finds faces is still on its way
  let warmed = false; const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 600 }) : setTimeout(fn, 60)), next = new Set();
  const ready = (id) => { const e = EFFECTS[id]; if (!e?.b || next.has(id)) return; next.add(id); let left = 60; const go = () => { try { e.br ||= compile(e.b); const more = R && !gone(R) && mold?.warm(e); if (more && left-- > 0) more === 2 ? setTimeout(go, 250) : idle(go); } catch {} }; idle(go); };
  function warm(id) {
    if (!FUNNY[id]) return; if (warmed) return ready(id); warmed = true;
    idle(() => { const M = mesh(); new Image().src = '/art/v2/ear.webp'; idle(() => { try { const r = getGL(); if (!r) return; if (noMold) return; mold ||= createMold(r, quality); ready(id); idle(() => {
      if (people.size) return; // (a real face is there already)
      const c = cv('funWarm', 64, 64), lm = Array.from({ length: NP }, (_, i) => { const j = (i < 468 ? i : i < 473 ? 159 : 386) * 3; return { x: 0.5 + M.c[j] * 0.03, y: 0.5 - M.c[j + 1] * 0.03, z: -M.c[j + 2] * 0.03 }; });
      try { moulded(c.x, [{ id: -1, lm, g: faceGeom(lm, 64, 64), p: person(-1, 0) }], FUNNY.saucers, 0, 64, 64, 0.03); } finally { people.delete(-1); }
    }); } catch (e) { console.warn('fx warm', e); } }); });
  }
  const shuffle = () => { const a = [...CYCLE]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function classic(p, ctx, g, lm, fe, me, fid, mid, now, w, h, dt) {
    const S1 = state(p, fid), S2 = state(p, mid), F = envFor(p, ctx, g, lm, now, w, h, fid, S1, dt);
    const fx = fe && !fe.comic ? fe : null;
    if (fx?.warp) fx.warp(F);
    if (me?.warp) { F.S = S2; me.warp(F); F.S = S1; }
    let usedGL = false; const D = F.defs;
    if ((D.length || fx?.skin) && !getGL()) D.length = 0; // no GL (lost / unsupported): no warp, the overlays then sit on the plain face
    // warped landmarks
    const o2 = [0, 0], wl = lm === p.wl ? p.wl2 ||= Array.from({ length: NP }, () => ({ x: 0, y: 0, z: 0 })) : p.wl;
    for (let i = 0; i < NP; i++) { const m = lm[i]; disp(D, m.x * w, m.y * h, o2); wl[i].x = o2[0] / w; wl[i].y = o2[1] / h; wl[i].z = m.z; }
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
      } catch (e) { console.warn('fx gl render', e); if (!gone(gl)) glFailed = true; }
    }
    F.usedGL = usedGL;
    if (fx?.draw) { ctx.save(); try { fx.draw(F, ctx); } finally { ctx.restore(); } }
    if (me?.draw) { F.S = S2; ctx.save(); try { me.draw(F, ctx); } finally { ctx.restore(); } }
  }
  return { run, warm, update: (id, cats, now) => person(id, now).expr.update(cats), supported: () => !!getGL(), quality, resetState: () => people.clear(), effects: EFFECTS, dispose: () => { R?.dispose(); R = mold = null; }, now: () => (cyc ? cyc.list[cyc.i] : '') };
}
