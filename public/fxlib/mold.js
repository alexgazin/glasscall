// Moulded faces (the group «Смешные», see funny.js). A mesh of the face follows the head; an effect pushes its points about with soft brushes in the face's own space, so that a big chin
// or a long nose turns, nods and foreshortens together with the head. The skin is then lit again by its new shape, folds are laid over it, and eyeballs and the inside of the mouth are painted into the openings.
// Everything is drawn in the WebGL context of gl.js, about 2500 points a face.
import { points, triangles } from './facemesh.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const NL = 468, OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
// the openings, from the viewer's left to the right: the upper edge, then the lower one
const EYES = [{ up: [33, 246, 161, 160, 159, 158, 157, 173, 133], lo: [33, 7, 163, 144, 145, 153, 154, 155, 133], iris: 468, out: 33, in: 133 }, { up: [362, 398, 384, 385, 386, 387, 388, 466, 263], lo: [362, 382, 381, 380, 374, 373, 390, 249, 263], iris: 473, out: 263, in: 362 }];
const LIPS = { up: [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], lo: [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308] };
const FIT = [10, 151, 9, 8, 168, 6, 197, 195, 5, 4, 1, 2, 33, 133, 263, 362, 127, 356, 234, 454, 162, 389, 21, 251, 54, 284, 103, 332, 67, 297, 109, 338, 117, 346, 123, 352, 98, 327, 129, 358]; // what speech and a smile hardly move: the head is found by these
const SKIN = [50, 280, 205, 425, 151, 197, 117, 346]; // where the colour and the light of the skin are read
const RINGS = [0.94, 1, 1.035, 1.085, 1.16, 1.27, 1.42, 1.62, 1.88, 2.2, 2.6], CY = -0.4; // around the face: hair, ears, neck and the room give way softly up to 2.6 of its size
const COLS = 32, STRIDE = 10, CN = 11;

// ---------- the mesh ----------
let MESH = null;
export function mesh() {
  if (MESH) return MESH; const raw = points(), tri = triangles(), mids = new Map(), A = [], B = [], F = [];
  const mid = (a, b) => { const k = Math.min(a, b) * 1000 + Math.max(a, b); let m = mids.get(k); if (m === undefined) { m = NL + A.length; mids.set(k, m); A.push(a); B.push(b); } return m; };
  for (let i = 0; i < tri.length; i += 3) { const a = tri[i], b = tri[i + 1], c = tri[i + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); F.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); } // every triangle in four: bends stay round
  const nf = NL + A.length, loop = OVAL.flatMap((o, i) => [o, mid(o, OVAL[(i + 1) % 36])]), L = loop.length, n = nf + RINGS.length * L, c = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < NL; i++) { for (let k = 0; k < 3; k++) c[i * 3 + k] = raw[i * 5 + k] / 2000; uv[i * 2] = raw[i * 5 + 3] / 30000; uv[i * 2 + 1] = raw[i * 5 + 4] / 30000; }
  for (let i = NL; i < nf; i++) { const a = A[i - NL], b = B[i - NL]; for (let k = 0; k < 3; k++) c[i * 3 + k] = (c[a * 3 + k] + c[b * 3 + k]) / 2; for (let k = 0; k < 2; k++) uv[i * 2 + k] = (uv[a * 2 + k] + uv[b * 2 + k]) / 2; }
  RINGS.forEach((r, k) => loop.forEach((o, j) => { const i = nf + k * L + j; c[i * 3] = c[o * 3] * r; c[i * 3 + 1] = CY + (c[o * 3 + 1] - CY) * r; c[i * 3 + 2] = c[o * 3 + 2] - (r - 1) * 4; uv[i * 2] = uv[o * 2]; uv[i * 2 + 1] = uv[o * 2 + 1]; }));
  F.sort((p, q) => c[p[0] * 3 + 2] + c[p[1] * 3 + 2] + c[p[2] * 3 + 2] - c[q[0] * 3 + 2] - c[q[1] * 3 + 2] - c[q[2] * 3 + 2]); // from the ears to the tip of the nose: what is nearer to the camera is painted later
  const ring = []; for (let k = 1; k < RINGS.length; k++) for (let j = 0; j < L; j++) { const a = nf + (k - 1) * L + j, b = nf + (k - 1) * L + ((j + 1) % L), d = nf + k * L + j, e = nf + k * L + ((j + 1) % L); ring.push(a, b, d, b, e, d); }
  // above or below the line where the lips meet
  const line = LIPS.up.map((u, i) => [(c[u * 3] + c[LIPS.lo[i] * 3]) / 2, (c[u * 3 + 1] + c[LIPS.lo[i] * 3 + 1]) / 2]), lipY = (x) => { if (x <= line[0][0]) return line[0][1]; for (let i = 1; i < line.length; i++) if (x <= line[i][0]) return mix(line[i - 1][1], line[i][1], (x - line[i - 1][0]) / (line[i][0] - line[i - 1][0])); return line[line.length - 1][1]; };
  const mirror = new Uint16Array(NL); for (let i = 0; i < NL; i++) { let d0 = 1e9; for (let j = 0; j < NL; j++) { const d = (c[i * 3] + c[j * 3]) ** 2 + (c[i * 3 + 1] - c[j * 3 + 1]) ** 2 + (c[i * 3 + 2] - c[j * 3 + 2]) ** 2; if (d < d0) { d0 = d; mirror[i] = j; } } }
  // from every point of the outline a row of points towards the middle: on the far side of a turned head one of these is what is seen as the edge
  const col = new Uint16Array(L * CN); loop.forEach((o, j) => { for (let k = 0; k < CN; k++) { const r = 1 - k * 0.045, x = c[o * 3] * r, y = CY + (c[o * 3 + 1] - CY) * r; let d0 = 1e9; for (let i = 0; i < nf; i++) { const d = (c[i * 3] - x) ** 2 + (c[i * 3 + 1] - y) ** 2; if (d < d0) { d0 = d; col[j * CN + k] = i; } } } });
  const area = Float32Array.from(F, ([p, q, r]) => (c[q * 3] - c[p * 3]) * (c[r * 3 + 1] - c[p * 3 + 1]) - (c[q * 3 + 1] - c[p * 3 + 1]) * (c[r * 3] - c[p * 3])); console.assert?.(area.filter((v) => v < 0).length < 200, 'the mesh is wound the other way');
  const twin = new Uint16Array(nf); for (let i = 0; i < nf; i++) { const e = i < NL ? mirror[i] : mids.get(Math.min(mirror[A[i - NL]], mirror[B[i - NL]]) * 1000 + Math.max(mirror[A[i - NL]], mirror[B[i - NL]])); if (e !== undefined) { twin[i] = e; continue; } let d0 = 1e9; for (let j = 0; j < nf; j++) { const d = (c[i * 3] + c[j * 3]) ** 2 + (c[i * 3 + 1] - c[j * 3 + 1]) ** 2 + (c[i * 3 + 2] - c[j * 3 + 2]) ** 2; if (d < d0) { d0 = d; twin[i] = j; } } }
  // where another colour of the skin reaches: all of the face, the ears beside it, the neck below; not the room and the hair above
  const uvt = new Float32Array(n * 3); for (let i = 0; i < n; i++) { uvt[i * 3] = uv[i * 2]; uvt[i * 3 + 1] = uv[i * 2 + 1]; const k = i < nf ? 0 : Math.floor((i - nf) / L), x = Math.abs(c[i * 3]), y = c[i * 3 + 1]; uvt[i * 3 + 2] = i < nf ? 1 : 0.9 * Math.max(1 - step(1, 1.2, Math.hypot(x / 8.4, (y - 2.4) / (y > 2.4 ? 9.4 : 12.6))), (1 - step(7, 10, x)) * (1 - step(-5, -2, y)) * (1 - step(1.62, 2.2, RINGS[k]))); }
  return (MESH = { uvt, area, twin, col, n, nf, c, uv, A: Uint16Array.from(A), B: Uint16Array.from(B), loop: Uint16Array.from(loop), L, face: Uint16Array.from(F.flat()), ring: Uint16Array.from(ring), lipY, mirror });
}

// ---------- brushes ----------
// { at: point | [points], off: [x, y], r: [inwards, outwards, up, down] | [across, along] | r, f: 'cone' | 'bell' | 'dome', p: flat part of a dome, and one of
//   k: [x, y, z] scale about the middle | mv: [x, y, z] shift | ang: turn (radians) (mv and ang may be functions of F)
//   two: 1 the same on the other side, a: (F) => how much of it now, bg: how much of it the surroundings of the face take (1; with 0 the face grows in front of them and hides them) }
// A brush is a warp of the space around its middle as the ones before it have left it: gentle ones, one after another, can never fold the skin over itself. (own: 1 takes points by where they were at first, so that a
// piece can hang over its neighbours: a long nose over the mouth.) The slits come before all others:
// { slit: 0 | 1 | 2 (the eye on the viewer's left, the other one, the mouth), up, lo: how far its edges go from the line between its corners (set: 1) or from where they are, o: (F) => how open it is now (1),
//   s: [a, b] the shape (1 - |u|^a)^b, up1, lo1: the skin beyond the edge that goes along: [whole, fading], bow: the middle of the line above its ends, two: 1 both eyes }
// Distances are in the units of the mesh: the face is 15.4 wide, 17.7 high, an eye 2.6.
const SLITS = [EYES[0], EYES[1], LIPS], SN = 32;
const along = (c, ids, x) => { let i = 1; while (i < ids.length - 1 && c[ids[i] * 3] < x) i++; const a = ids[i - 1], b = ids[i]; return [a, b, clamp((x - c[a * 3]) / (c[b * 3] - c[a * 3] || 1), 0, 1)]; }, lerpAt = (Q, [a, b, t], k) => mix(Q[a * 3 + k], Q[b * 3 + k], t);
const fall = (f, p, t2) => { if (f === 0) { const v = 1 - t2; return v * v; } const t = Math.sqrt(t2); if (f === 1) return (1 - t) * (1 - t); if (t <= p) return 1; const v = (t - p) / (1 - p); return 1 - v * v * (3 - 2 * v); };
export function compile(list) {
  const M = mesh(), { c } = M, out = [];
  const slit = (b, id) => {
    const S = SLITS[id], x0 = c[S.up[0] * 3], x1 = c[S.up[S.up.length - 1] * 3], idx = [], w = [], col = [], sh = b.s || [2.2, 0.75], u1 = b.up1 || [0.3, 3.4], l1 = b.lo1 || [0.3, 3.4], fan = b.fan ?? 1.1, cols = Array.from({ length: SN + 1 }, (_, i) => { const x = mix(x0, x1, i / SN), u = (2 * i) / SN - 1; return { up: along(c, S.up, x), lo: along(c, S.lo, x), v: Math.max(0, 1 - Math.abs(u) ** sh[0]) ** sh[1], bow: 1 - u * u }; });
    for (let i = 0; i < M.n; i++) { // (beyond the edge the skin gives way in a fan: no sharp step at the corners)
      const x = c[i * 3], y = c[i * 3 + 1], xi = clamp(x, x0, x1), yu = lerpAt(c, along(c, S.up, xi), 1), yl = lerpAt(c, along(c, S.lo, xi), 1), over = y > (yu + yl) / 2, f = over ? u1 : l1, d = Math.max(0, over ? y - yu : yl - y), u = ((x - (x0 + x1) / 2) / (x1 - x0)) * 2 / (1 + (d / (x1 - x0)) * fan); if (Math.abs(u) >= 1) continue; const v = 1 - step(f[0], f[1], d); if (v < 0.002) continue;
      idx.push(i); w.push(v * (i >= M.nf ? b.bg ?? 1 : 1)); col.push(over ? ((u + 1) / 2) * SN + 1e-6 : -((u + 1) / 2) * SN - 1e-6);
    }
    out.push({ slit: S, cols, idx: Uint16Array.from(idx), w: Float32Array.from(w), col: Float32Array.from(col), up: b.up, lo: b.lo, set: b.set, bow: b.bow || 0, o: b.o, id, a: b.a });
  };
  const one = (b, s) => { // s = -1: the mirrored twin
    const at = [].concat(b.at).map((i) => (s < 0 ? M.mirror[i] : i)), off = [(b.off?.[0] || 0) * s, b.off?.[1] || 0, b.off?.[2] || 0]; let cx = off[0] * at.length, cy = off[1] * at.length; for (const i of at) { cx += c[i * 3]; cy += c[i * 3 + 1]; } cx /= at.length; cy /= at.length;
    const r = Array.isArray(b.r) ? (b.r.length === 2 ? [b.r[0], b.r[0], b.r[1], b.r[1]] : b.r) : [b.r, b.r, b.r, b.r], S = (v) => v && [v[0] * s, v[1], v[2] || 0], side = cx < -0.01 ? -1 : 1, q = side < 0 ? [r[1], r[0], r[2], r[3]] : r; // (to the viewer's left, to the right, up, down)
    const o = { at, off, r: q.map((v) => 1 / v), f: { bell: 0, cone: 1, dome: 2 }[b.f || (b.k ? 'cone' : 'bell')], p: b.p ?? 0.45, bg: b.bg ?? 1, k: b.k && (Array.isArray(b.k) ? b.k : [b.k, b.k, b.k]), mv: typeof b.mv === 'function' ? (F) => S(b.mv(F, s)) : S(b.mv), ang: typeof b.ang === 'function' ? (F) => b.ang(F) * s : b.ang && b.ang * s, a: b.a, cx, turn: 0 };
    const kx = o.k?.[0] ?? 1, mv = typeof b.mv === 'function' ? null : o.mv; o.turn = b.turn ?? (Math.abs(cx) <= 1 ? +(kx < 1 && Math.max(...r) > 6.5) : +(kx <= 1 && !!(mv || kx < 1) && (cy > 1 || (mv ? mv[0] * side < 0 : true)))); // (1: lets go of the far side when the head turns; else the camera's own brow or chin would look out from behind the new one)
    if (b.own) { o.w = new Float32Array(M.nf); for (let i = 0; i < M.nf; i++) { const x = c[i * 3] - cx, y = c[i * 3 + 1] - cy, u = x * (x < 0 ? o.r[0] : o.r[1]), v = y * (y > 0 ? o.r[2] : o.r[3]), t2 = u * u + v * v; o.w[i] = t2 < 1 ? fall(o.f, o.p, t2) : 0; } } out.push(o);
  };
  for (const b of list) if (b.slit !== undefined) { slit(b, b.slit); if (b.two) slit(b, 1 - b.slit); } for (const b of list) if (b.slit === undefined) { one(b, 1); if (b.two) one(b, -1); } return out;
}
const at3 = (Q, ids, off) => { let x = 0, y = 0, z = 0; for (const i of ids) { x += Q[i * 3]; y += Q[i * 3 + 1]; z += Q[i * 3 + 2]; } const n = ids.length; return [x / n + (off?.[0] || 0), y / n + (off?.[1] || 0), z / n + (off?.[2] || 0)]; };
const dU = new Float32Array(SN + 2), dL = new Float32Array(SN + 2);
function push(Q, b, a, F) {
  if (b.slit) {
    const { idx, w } = b, n = idx.length, { up, lo } = b.slit, o = b.o ? b.o(F, b.id) : 1, p = up[0] * 3 + 1, q = up[up.length - 1] * 3 + 1, U = typeof b.up === 'function' ? b.up(F) : b.up, L = typeof b.lo === 'function' ? b.lo(F) : b.lo;
    for (let i = 0; i <= SN; i++) { const k = b.cols[i], base = mix(Q[p], Q[q], i / SN) + b.bow * k.bow; dU[i] = b.set ? base + U * o * k.v - lerpAt(Q, k.up, 1) : U * o * k.v; dL[i] = b.set ? base - L * o * k.v - lerpAt(Q, k.lo, 1) : -L * o * k.v; }
    for (let j = 0; j < n; j++) { const v = b.col[j], D = v > 0 ? dU : dL, t = Math.abs(v), k = Math.min(SN, Math.floor(t)); Q[idx[j] * 3 + 1] += mix(D[k], D[Math.min(SN, k + 1)], t - k) * w[j] * a; } return;
  }
  const M = mesh(), [cx, cy, cz] = at3(Q, b.at, b.off), [rl, rr, ru, rd] = b.r, { f, p, w } = b, m = typeof b.mv === 'function' ? b.mv(F) : b.mv, mx = m ? m[0] * a : 0, my = m ? m[1] * a : 0, mz = m ? m[2] * a : 0, kx = b.k ? (b.k[0] - 1) * a : 0, ky = b.k ? (b.k[1] - 1) * a : 0, kz = b.k ? ((b.k[2] ?? 1) - 1) * a : 0, ang = (typeof b.ang === 'function' ? b.ang(F) : b.ang || 0) * a, n = b.bg && !w ? M.n : M.nf, nf = M.nf, bg = b.bg, ip = 1 / (1 - p);
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const x = Q[j] - cx, y = Q[j + 1] - cy; let v; if (w) { v = w[i]; if (!v) continue; } else { const tx = x * (x < 0 ? rl : rr), ty = y * (y > 0 ? ru : rd), t2 = tx * tx + ty * ty; if (t2 >= 1) continue; if (f === 0) { v = 1 - t2; v *= v; } else { v = Math.sqrt(t2); if (f === 1) { v = 1 - v; v *= v; } else if (v <= p) v = 1; else { v = (v - p) * ip; v = 1 - v * v * (3 - 2 * v); } } if (i >= nf) v *= bg; }
    if (ang) { const cs = Math.cos(ang * v), sn = Math.sin(ang * v); Q[j] = cx + x * cs - y * sn; Q[j + 1] = cy + x * sn + y * cs; }
    Q[j] += (x * kx + mx) * v; Q[j + 1] += (y * ky + my) * v; Q[j + 2] += ((Q[j + 2] - cz) * kz + mz) * v;
  }
}

// ---------- the head: where it is and how it is turned ----------
// The best turn, size and place of the canonical head for the points seen (Horn's quaternion, found from the one of the last frame in a few steps)
function fit(P, st) {
  const { c } = mesh(), N = FIT.length; let ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0; for (const i of FIT) { ax += c[i * 3]; ay += c[i * 3 + 1]; az += c[i * 3 + 2]; bx += P[i * 3]; by += P[i * 3 + 1]; bz += P[i * 3 + 2]; } ax /= N; ay /= N; az /= N; bx /= N; by /= N; bz /= N;
  let xx = 0, xy = 0, xz = 0, yx = 0, yy = 0, yz = 0, zx = 0, zy = 0, zz = 0, aa = 0;
  for (const i of FIT) { const a = c[i * 3] - ax, b = c[i * 3 + 1] - ay, d = c[i * 3 + 2] - az, u = P[i * 3] - bx, v = P[i * 3 + 1] - by, w = P[i * 3 + 2] - bz; xx += a * u; xy += a * v; xz += a * w; yx += b * u; yy += b * v; yz += b * w; zx += d * u; zy += d * v; zz += d * w; aa += a * a + b * b + d * d; }
  const K = [xx + yy + zz, yz - zy, zx - xz, xy - yx, yz - zy, xx - yy - zz, xy + yx, zx + xz, zx - xz, xy + yx, yy - xx - zz, yz + zy, xy - yx, zx + xz, yz + zy, zz - xx - yy], sh = Math.hypot(...K);
  let q = st.quat || [1, 0, 0, 0]; for (let t = st.quat ? 14 : 80; t--;) { const r = [0, 1, 2, 3].map((i) => K[i * 4] * q[0] + K[i * 4 + 1] * q[1] + K[i * 4 + 2] * q[2] + K[i * 4 + 3] * q[3] + sh * q[i]), l = Math.hypot(...r) || 1; q = r.map((v) => v / l); } st.quat = q;
  const [w, x, y, z] = q, R = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
  const s = (R[0] * xx + R[1] * yx + R[2] * zx + R[3] * xy + R[4] * yy + R[5] * zy + R[6] * xz + R[7] * yz + R[8] * zz) / aa || 1;
  return { R, s, t: [bx - s * (R[0] * ax + R[1] * ay + R[2] * az), by - s * (R[3] * ax + R[4] * ay + R[5] * az), bz - s * (R[6] * ax + R[7] * ay + R[8] * az)], yaw: Math.asin(clamp(R[2], -1, 1)), pitch: Math.asin(clamp(-R[5], -1, 1)), roll: Math.atan2(R[3], R[0]) };
}

const LIGHT = [0, 0.5, 0.87]; // above and in front, as a lamp or a window mostly is
const buf = {}; const room = (k, n) => (buf[k]?.length >= n ? buf[k] : (buf[k] = new Float32Array(n)));
// one face for this frame: where every point was (base) and where the effect puts it (pos), in pixels
const near = new Float32Array(2200);
export function shape(spec, F, lm, st, w, h, amt) {
  const M = mesh(), { n, nf, A, B, loop, L } = M, P = room('P', n * 3), Q0 = room('Q0', n * 3), Q = room('Q', n * 3), iris = [];
  for (let i = 0; i < NL; i++) { P[i * 3] = lm[i].x * w; P[i * 3 + 1] = -lm[i].y * h; P[i * 3 + 2] = -lm[i].z * w; }
  const H = fit(P, st), { R, s, t } = H, back = (x, y, z, o, i) => { x = (x - t[0]) / s; y = (y - t[1]) / s; z = (z - t[2]) / s; o[i] = R[0] * x + R[3] * y + R[6] * z; o[i + 1] = R[1] * x + R[4] * y + R[7] * z; o[i + 2] = R[2] * x + R[5] * y + R[8] * z; };
  const [r0, r1, r2, r3, r4, r5, r6, r7, r8] = R, t0 = t[0], t1 = t[1], t2 = t[2], is = 1 / s, home = (a, b) => { for (let j = a * 3; j < b * 3; j += 3) { const x = (P[j] - t0) * is, y = (P[j + 1] - t1) * is, z = (P[j + 2] - t2) * is; Q0[j] = r0 * x + r3 * y + r6 * z; Q0[j + 1] = r1 * x + r4 * y + r7 * z; Q0[j + 2] = r2 * x + r5 * y + r8 * z; } }; home(0, NL);
  F.eye = []; for (const e of EYES) { const o = [0, 0, 0], p = lm[e.iris] || lm[e.up[4]]; back(p.x * w, -p.y * h, -p.z * w, o, 0); iris.push(o); F.eye.push([p.x * w, p.y * h]); }
  for (let i = NL, j = NL * 3; i < nf; i++, j += 3) { const a = A[i - NL] * 3, b = B[i - NL] * 3; P[j] = (P[a] + P[b]) / 2; P[j + 1] = (P[a + 1] + P[b + 1]) / 2; P[j + 2] = (P[a + 2] + P[b + 2]) / 2; Q0[j] = (Q0[a] + Q0[b]) / 2; Q0[j + 1] = (Q0[a + 1] + Q0[b + 1]) / 2; Q0[j + 2] = (Q0[a + 2] + Q0[b + 2]) / 2; }
  // the edge of the face as it is seen, and rings around it for what is behind
  let mx = 0, my = 0; for (let j = 0; j < L; j++) { mx += P[loop[j] * 3] / L; my += P[loop[j] * 3 + 1] / L; } mx = (mx + P[5 * 3]) / 2; my = (my + P[5 * 3 + 1]) / 2; const sil = (F.sil ||= new Uint16Array(L));
  for (let j = 0; j < L; j++) { const o = loop[j] * 3; let ux = P[o] - mx, uy = P[o + 1] - my, best = -1; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l; for (let k = 0; k < CN; k++) { const i = M.col[j * CN + k], d = (P[i * 3] - mx) * ux + (P[i * 3 + 1] - my) * uy - k * 0.02 * s; if (d > best) { best = d; sil[j] = i; } } }
  for (let k = 0; k < RINGS.length; k++) for (let j = 0; j < L; j++) { const o = sil[j] * 3, i = (nf + k * L + j) * 3, r = RINGS[k]; P[i] = mx + (P[o] - mx) * r; P[i + 1] = my + (P[o + 1] - my) * r; P[i + 2] = P[o + 2] - Math.max(0, r - 1) * 4 * s; } home(nf, n);
  Q.set(Q0.subarray(0, n * 3)); F.H = H; F.Q = Q; F.Q0 = Q0; F.iris = iris; F.at = (x, y, z) => [t[0] + s * (R[0] * x + R[1] * y + R[2] * z), -(t[1] + s * (R[3] * x + R[4] * y + R[5] * z))];
  F.lid = EYES.map((e, i) => { const d = (a, b) => Math.hypot(Q0[a * 3] - Q0[b * 3], Q0[a * 3 + 1] - Q0[b * 3 + 1], Q0[a * 3 + 2] - Q0[b * 3 + 2]); return Math.min(step(0.1, 0.17, d(e.up[4], e.lo[4]) / (d(e.out, e.in) || 1)), 1 - step(0.58, 0.72, (i ? F.ex.blinkL : F.ex.blinkR) || 0)); }); // (measured on the head itself: the score of the model alone takes one shut eye for half open)
  if (Math.abs(H.yaw) > 0.35) { const f = H.yaw > 0 ? 1 : 0; F.lid[f] = Math.min(F.lid[f], F.lid[1 - f]); } // (the far eye is only guessed by the model: it follows the near one)
  spec.tick?.(F);
  const turn = 1 - 0.55 * step(0.75, 1.15, Math.abs(H.yaw)); // (from the side the far half of the face is a guess: the effect grows smaller there instead of tearing)
  const side = Math.sign(H.yaw), loose = 1 - step(0.4, 0.68, Math.abs(H.yaw)); for (const b of spec.br) { const a = amt * turn * (b.a ? b.a(F) : 1) * (b.turn && b.cx * side > -1 ? loose : 1); if (Math.abs(a) > 1e-3) push(Q, b, a, F); }
  const pos = room('pos', n * 2); for (let i = 0; i < n; i++) { const j = i * 3, x = Q[j] - Q0[j], y = Q[j + 1] - Q0[j + 1], z = Q[j + 2] - Q0[j + 2]; pos[i * 2] = P[j] + s * (r0 * x + r1 * y + r2 * z); pos[i * 2 + 1] = -(P[j + 1] + s * (r3 * x + r4 * y + r5 * z)); }
  // the light on the new shape against the light on the old one
  const lx = R[0] * LIGHT[0] + R[3] * LIGHT[1] + R[6] * LIGHT[2], ly = R[1] * LIGHT[0] + R[4] * LIGHT[1] + R[7] * LIGHT[2], lz = R[2] * LIGHT[0] + R[5] * LIGHT[1] + R[8] * LIGHT[2], N0 = room('N0', nf * 3), N1 = room('N1', nf * 3), T = M.face; N0.fill(0); N1.fill(0);
  const add = (q, o) => { for (let k = 0; k < T.length; k += 3) { const a = T[k] * 3, b = T[k + 1] * 3, c = T[k + 2] * 3, ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], vx = q[c] - q[a], vy = q[c + 1] - q[a + 1], vz = q[c + 2] - q[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; o[a] += x; o[a + 1] += y; o[a + 2] += z; o[b] += x; o[b + 1] += y; o[b + 2] += z; o[c] += x; o[c + 1] += y; o[c + 2] += z; } };
  add(Q0, N0); add(Q, N1); const shade = room('shade', n), g = spec.relief ?? 1, lit = (x, y, z, d) => 0.42 + 0.58 * Math.max(0, d / (Math.sqrt(x * x + y * y + z * z) || 1));
  for (let i = 0, j = 0; i < nf; i++, j += 3) { const x = N1[j], y = N1[j + 1], z = N1[j + 2], u = N0[j], v = N0[j + 1], q = N0[j + 2], k = 1 + (lit(x, y, z, x * lx + y * ly + z * lz) / lit(u, v, q, u * lx + v * ly + q * lz) - 1) * g; shade[i] = k < 0.45 ? 0.45 : k > 1.5 ? 1.5 : k; }
  for (let k = 0; k < RINGS.length; k++) for (let j = 0; j < L; j++) shade[nf + k * L + j] = 1;
  // how deep every point now lies, and how much of its skin has to come from the other half of the face: a cheek turned away from the camera has no skin in the picture
  const deep = room('deep', nf), far = room('far', nf), face = room('facing', nf); for (let i = 0; i < nf; i++) { const j = i * 3, x = N0[j], y = N0[j + 1], z = N0[j + 2]; face[i] = (r6 * x + r7 * y + r8 * z) / (Math.sqrt(x * x + y * y + z * z) || 1); deep[i] = r6 * Q[j] + r7 * Q[j + 1] + r8 * Q[j + 2]; }
  const tw = M.twin; for (let i = 0; i < nf; i++) { const f = face[i], d = face[tw[i]] - f; if (f >= 0.62 || d <= 0.05) { far[i] = 0; continue; } const x = pos[i * 2] - P[i * 3], y = pos[i * 2 + 1] + P[i * 3 + 1]; far[i] = (1 - step(0.26, 0.62, f)) * step(0.05, 0.24, d) * step(0.02, 0.2, Math.sqrt(x * x + y * y) / s); }
  if (Math.abs(H.yaw) > 0.2) for (let n = 0; n < 3; n++) { // (no seam where the borrowed skin begins)
    near.fill(0); for (let k = 0; k < M.face.length; k += 3) { const a = M.face[k], b = M.face[k + 1], c = M.face[k + 2], v = far[a] + far[b] + far[c]; near[a * 2] += v; near[b * 2] += v; near[c * 2] += v; near[a * 2 + 1] += 3; near[b * 2 + 1] += 3; near[c * 2 + 1] += 3; }
    for (let i = 0; i < nf; i++) if (near[i * 2 + 1]) far[i] = Math.max(far[i], (near[i * 2] / near[i * 2 + 1]) * 0.9);
  }
  for (let j = -10; j <= 10; j++) for (let k = 0; k < 5; k++) { const i = M.col[((j + L) % L) * CN + k], t = k / 5 + Math.max(0, (Math.abs(j) - 7) / 3) * (1 - k / 5); shade[i] = mix(1, shade[i], t); far[i] *= t; } // (no step at the hairline)
  // the hem: a narrow strip around the face, half of it see-through, goes with the face over what is behind it; and how far each piece of the outline has gone outwards: there it casts a shadow
  const hem = room('hem', L * 9), dark = room('dark', L * 3), e = s * 0.3; for (let j = 0; j < L; j++) {
    const o = sil[j], a = nf + L + ((j + L - 1) % L), b = nf + L + ((j + 1) % L), q = j * 9, u = sil[(j + L - 1) % L], v = sil[(j + 1) % L], tx = pos[v * 2] - pos[u * 2], ty = pos[v * 2 + 1] - pos[u * 2 + 1], l = Math.hypot(tx, ty) || 1, nx = ty / l, ny = -tx / l, ux = P[b * 3] - P[a * 3], uy = -(P[b * 3 + 1] - P[a * 3 + 1]), m = Math.hypot(ux, uy) || 1, kx = uy / m, ky = -ux / m;
    const f = nf + L + j, gone = step(0.02, 0.14, Math.hypot(pos[o * 2] - P[o * 3] - pos[f * 2] + P[f * 3], pos[o * 2 + 1] + P[o * 3 + 1] - pos[f * 2 + 1] - P[f * 3 + 1]) / s), g = -e * 3.4 * gone;
    hem[q] = pos[o * 2]; hem[q + 1] = pos[o * 2 + 1]; hem[q + 2] = P[o * 3] + kx * g; hem[q + 3] = -P[o * 3 + 1] + ky * g; hem[q + 4] = pos[o * 2] + nx * e; hem[q + 5] = pos[o * 2 + 1] + ny * e; hem[q + 6] = P[o * 3] + kx * (g - e); hem[q + 7] = -P[o * 3 + 1] + ky * (g - e); hem[q + 8] = gone; // (only where the face has left its surroundings behind; there it is made of the face, and so is its edge: the outline of the camera's face is never exact)
    dark[j * 3] = nx; dark[j * 3 + 1] = ny; dark[j * 3 + 2] = clamp(((pos[o * 2] - P[o * 3]) * nx + (pos[o * 2 + 1] + P[o * 3 + 1]) * ny) / s / 2.2, 0, 1) * clamp(0.35 + ny * 0.8, 0.12, 1);
  }
  return { P, pos, shade, H, n, nf, hem, dark, L, sil, s, deep, far, facing: face };
}

// ---------- pictures made of points ----------
const HEAD = `#version 300 es
precision highp float;`;
const VS = `${HEAD}
in vec2 a_pos; in vec2 a_uv; in vec3 a_x; in vec3 a_d; in vec3 a_m; in vec3 a_n; centroid out vec3 v_n; uniform vec2 u_res; centroid out vec2 v_uv; centroid out vec3 v_x; centroid out vec3 v_d; centroid out vec3 v_m; uniform sampler2D u_src; uniform float u_flip; uniform vec4 u_tone; uniform vec2 u_sk[8]; flat out vec4 v_sk;
void main(){ v_sk = vec4(0.); if (u_tone.a > 0.) { vec3 s = vec3(0.); float n = 0.; for (int i = 0; i < 8; i++) { vec3 c = textureLod(u_src, vec2(u_sk[i].x, u_flip > .5 ? 1. - u_sk[i].y : u_sk[i].y), 0.).rgb; float w = 1. / (.12 + dot(c, c)); s += c * w; n += w; } s /= n; v_sk = vec4(s, dot(s, vec3(.3, .59, .11))); }
  v_m = a_m; v_n = a_n; v_uv = a_uv; v_x = a_x; v_d = a_d; gl_Position = vec4(a_pos.x / u_res.x * 2. - 1., 1. - a_pos.y / u_res.y * 2., 0., 1.); }`;
const FS = `${HEAD}
centroid in vec2 v_uv; centroid in vec3 v_x; centroid in vec3 v_d; centroid in vec3 v_m; centroid in vec3 v_n; flat in vec4 v_sk; uniform sampler2D u_src; uniform sampler2D u_skin; uniform float u_flip; uniform float u_amt; uniform vec4 u_tone; uniform vec3 u_tone2; out vec4 o;
void main(){
  vec3 c = texture(u_src, vec2(v_uv.x, u_flip > .5 ? 1. - v_uv.y : v_uv.y)).rgb; c = mix(c, texture(u_src, vec2(v_m.x, u_flip > .5 ? 1. - v_m.y : v_m.y)) .rgb, v_m.z); c = mix(c, texture(u_src, vec2(v_n.x, u_flip > .5 ? 1. - v_n.y : v_n.y)).rgb, v_n.z); vec3 d = mix(vec3(1.), texture(u_skin, v_d.xy).rgb * 2., u_amt * v_x.y); float s = v_x.x;
  if (u_tone.a > 0. && v_d.z > 0.) { // another colour for the skin: only what has the colour of this person's skin takes it (not the eyes, the teeth, the beard, a collar)
    float l = dot(c, vec3(.3, .59, .11)), r = l / max(v_sk.a, .02); vec2 q = c.rg / (c.r + c.g + c.b + .02) - v_sk.rg / (v_sk.r + v_sk.g + v_sk.b + .02); float far = 1. - smoothstep(.9, 1., v_d.z), lim = u_tone2.x * mix(1., .68, far); float like = 1. - smoothstep(lim * .55, lim, length(q * vec2(1., 1.6))); like *= smoothstep(mix(.12, .34, far), mix(.42, .66, far), r) * (1. - far * smoothstep(1.7, 2.3, r));
    vec3 t = u_tone.rgb * pow(r, u_tone2.y) * v_sk.a / dot(u_tone.rgb, vec3(.3, .59, .11)); float gr = (c.r - c.g) - (v_sk.r - v_sk.g) * r; t += vec3(1., -.35, -.1) * gr * u_tone2.z; /* (a blush, lips and spots stay a little redder than the rest) */ c = mix(c, max(t, 0.), like * u_tone.a * min(1., v_d.z / .9));
  }
  c *= mix(pow(vec3(s), vec3(.82, 1.06, 1.14)), vec3(s), step(1., s)) * d; // (a shadow on skin is reddish)
  o = vec4(c, v_x.z);
}`;
const VS_DARK = `${HEAD}
in vec2 a_pos; in vec2 a_p; uniform vec2 u_res; out vec2 v_p;
void main(){ v_p = a_p; gl_Position = vec4(a_pos.x / u_res.x * 2. - 1., 1. - a_pos.y / u_res.y * 2., 0., 1.); }`;
const FS_DARK = `${HEAD}
in vec2 v_p; out vec4 o; void main(){ float f = 1. - clamp(v_p.x, 0., 1.); o = vec4(.05, .018, .012, f * f * (3. - 2. * f) * v_p.y); }`;
// the skin's own colour, read from the picture: eyes, teeth and ears take their light from it
const SKINV = `uniform sampler2D u_src; uniform float u_flip; uniform vec2 u_sk[8]; uniform vec2 u_wh[4]; out vec3 v_skin; out float v_e;
vec3 srcAt(vec2 t){ return textureLod(u_src, vec2(t.x, u_flip > .5 ? 1. - t.y : t.y), 0.).rgb; }
float whiteAt(vec3 s){ float m = 0.; for (int i = 0; i < 4; i++) m = max(m, dot(srcAt(u_wh[i]), vec3(.3, .59, .11))); return clamp(max(.3 + dot(s, vec3(.3, .59, .11)) * .95, m * 1.12), .3, 1.04); }
vec3 skinAt(int a, int b){ vec3 s = vec3(0.); float n = 0.; for (int i = a; i < b; i++) { vec3 c = srcAt(u_sk[i]); float w = 1. / (.12 + dot(c, c)); s += c * w; n += w; } return s / n; }`;
const VS_HOLE = `${HEAD}
in vec2 a_pos; in vec2 a_p; in vec3 a_l; uniform vec2 u_res; out vec2 v_p; out vec3 v_l; ${SKINV}
void main(){ v_p = a_p; v_l = a_l; v_skin = skinAt(0, 8); v_e = whiteAt(v_skin); gl_Position = vec4(a_pos.x / u_res.x * 2. - 1., 1. - a_pos.y / u_res.y * 2., 0., 1.); }`;
const NOISE = `float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }`;
const FS_EYE = `${HEAD}
in vec2 v_p; in vec3 v_l; in vec3 v_skin; in float v_e; uniform vec3 u_gaze; uniform vec4 u_iris; uniform vec3 u_c1; uniform vec3 u_c2; uniform vec4 u_white; uniform vec4 u_px; out vec4 o;
${NOISE}
void main(){ // u_px: a pixel, a pixel, how much of a cat's slit the pupil is, a second big light; v_p: from the middle of the eyeball in its radii; v_l: along the lids 0..1, below the upper one, above the lower one. u_iris: size, pupil, redness, shadow of the lid
  float rr = min(dot(v_p, v_p), .97), nz = sqrt(1. - rr); vec3 n = vec3(v_p * min(1., sqrt(.97 / max(dot(v_p, v_p), 1e-4))), nz); float lit = max(0., dot(n, normalize(vec3(-.18, .42, .89))));
  vec3 w = u_white.rgb * mix(vec3(.50, .47, .50), vec3(1.), smoothstep(.1, .96, lit)); float corner = smoothstep(.3, 0., min(v_l.x, 1. - v_l.x)); w *= mix(vec3(1.), vec3(.93, .62, .58), corner * (.55 + .4 * u_iris.z)); w *= 1. - .05 * vn(v_p * 5. + 9.);
  vec2 q = v_p * vec2(3.2, 6.4) + vn(v_p * 4. + 3.) * 1.6; float v = 1. - abs(vn(q + 40.) * 2. - 1.), v2 = 1. - abs(vn(q * 2.1 + 11.) * 2. - 1.); w = mix(w, w * vec3(.98, .45, .42), (smoothstep(.88, 1., v) + .6 * smoothstep(.9, 1., v2)) * smoothstep(.3, .95, abs(v_p.x)) * u_iris.z);
  float t = acos(clamp(dot(n, u_gaze), -1., 1.)) / u_iris.x, aw = max(u_px.x / u_iris.x, .02); vec3 e1 = normalize(cross(vec3(0., 1., 0.), u_gaze)), e2 = cross(u_gaze, e1); float ph = atan(dot(n, e2), dot(n, e1)), low = dot(n - u_gaze, e2) / u_iris.x;
  vec2 pd = vec2(cos(ph), sin(ph)); float fib = vn(pd * 5. + t * .5 + 30.) * .5 + vn(pd * 14. + t * .7 + 70.) * .5; vec3 ir = mix(u_c2, u_c1, smoothstep(.3, .95, t)) * (.62 + .76 * fib); ir *= 1. - .82 * smoothstep(.76, 1., t); ir *= 1. - .4 * smoothstep(-.4, 1., low) + .35 * smoothstep(.1, -.9, low);
  float tp = mix(t, length(vec2(dot(n - u_gaze, e1) * 3.4, dot(n - u_gaze, e2) * .62)) / u_iris.x, u_px.z); ir = mix(vec3(.012), ir, smoothstep(u_iris.y - aw, u_iris.y + aw + .02, tp)); vec3 c = mix(ir, w, smoothstep(1. - aw - .05, 1. + aw + .04, t));
  c *= mix(vec3(1. - u_iris.w, 1. - u_iris.w * 1.06, 1. - u_iris.w * 1.06), vec3(1.), smoothstep(0., .8, v_l.y)) * mix(.7, 1., smoothstep(0., .3, v_l.z)) * v_e;
  vec2 h = v_p - vec2(-.2, .3); h.x += h.y * h.y * .5; h = abs(h) - vec2(.035, .05); float hl = 1. - smoothstep(0., .035 + u_px.x * 1.5, length(max(h, 0.))); vec2 h2 = v_p - vec2(.24, -.24); if (u_px.w > 0.) { vec2 h3 = v_p - vec2(-.2, .26); c = mix(c, vec3(v_e), u_px.w * (1. - smoothstep(.16, .16 + u_px.x * 2., length(h3)))); vec2 h4 = v_p - vec2(.2, -.22); c = mix(c, vec3(v_e), u_px.w * .85 * (1. - smoothstep(.07, .07 + u_px.x * 2., length(h4)))); } c += hl * (1. - u_px.w) * (.18 + .5 * v_e) + (1. - smoothstep(.01, .1, length(h2))) * .12 * v_e; c += .16 * v_e * (1. - smoothstep(0., .08, abs(v_l.z - .09))) * (1. - corner) * (.5 + .5 * vn(vec2(v_p.x * 9., 3.)));
  o = vec4(c, smoothstep(-.4, 1.1, min(v_l.y, v_l.z) / u_px.y) * u_white.a);
}`;
const FS_MOUTH = `${HEAD}
in vec2 v_p; in vec3 v_l; in vec3 v_skin; in float v_e; uniform sampler2D u_teeth; uniform vec4 u_top; uniform vec4 u_bot; uniform vec4 u_ton; uniform vec2 u_px; uniform float u_a; uniform float u_only; out vec4 o;
${NOISE}
vec4 row(vec4 k, float s){ float x = v_p.x / k.x, y = s * (k.z + k.w * v_p.x * v_p.x - v_p.y) / max(k.y, .01); vec4 t = texture(u_teeth, vec2(x * .5 + .5, (clamp(y, -.24, 1.) + .25) / 1.25 * .5 + (s < 0. ? .5 : 0.))); return t * vec4(vec3(sqrt(max(.05, 1. - x * x * .86))), 1.) * step(.001, k.y) * step(abs(x), 1.) * step(y, 1.) * step(-.7, y); }
void main(){ // v_p: centimetres of the mesh from the middle of the mouth. u_top, u_bot: the rows of teeth (half width, height, where the gum is, bend); u_ton: the tongue (y, half width, half height, how much)
  float e = v_e, d = min(v_l.y, v_l.z); vec3 c = mix(vec3(.30, .075, .07), vec3(.07, .014, .016), smoothstep(0., 1.1, d));
  if (u_ton.w > 0.) { vec2 q = (v_p - vec2(0., u_ton.x)) / u_ton.yz; float r = dot(q, q), m = 1. - smoothstep(.72, 1., r); vec3 tg = vec3(.74, .33, .32) * (.62 + .38 * sqrt(max(0., 1. - r))) * (1. - .28 * (1. - smoothstep(0., .13, abs(q.x))) * step(-.8, q.y)) * (.92 + .16 * vn(v_p * 9.)); c = mix(c, tg, m * u_ton.w); }
  vec4 lo = row(u_bot, -1.), up = row(u_top, 1.); c = c * (1. - lo.a) + lo.rgb * .84; c = c * (1. - up.a) + up.rgb;
  c *= mix(.42, 1., smoothstep(0., .34, v_l.y)) * mix(.62, 1., smoothstep(0., .22, v_l.z)) * mix(.55, 1., smoothstep(0., .16, min(v_l.x, 1. - v_l.x))) * e;
  o = vec4(c, smoothstep(-.4, 1.1, d / u_px.y) * u_a * mix(1., up.a, u_only)); if (u_only > .5) o.rgb = up.rgb / max(up.a, .01) * e;
}`;
const VS_EAR = `${HEAD}
in vec2 a_pos; in vec2 a_p; uniform vec2 u_res; uniform vec4 u_tone; out vec2 v_p; ${SKINV}
void main(){ v_p = a_p; v_skin = skinAt(0, 8); v_skin = mix(v_skin, u_tone.rgb * dot(v_skin, vec3(.3, .59, .11)) / dot(max(u_tone.rgb, .01), vec3(.3, .59, .11)), u_tone.a); gl_Position = vec4(a_pos.x / u_res.x * 2. - 1., 1. - a_pos.y / u_res.y * 2., 0., 1.); }`;
const FS_EAR = `${HEAD}
in vec2 v_p; in vec3 v_skin; uniform sampler2D u_ear; uniform float u_a; uniform vec3 u_tint; out vec4 o;
void main(){ vec4 t = texture(u_ear, v_p); float l = t.r / max(t.a, .01) * 1.62; vec3 c = v_skin * pow(vec3(l), vec3(.72, 1.12, 1.18)); c = mix(c, c * vec3(1.05, .92, .9), smoothstep(.35, .95, v_p.x)); o = vec4(c * u_tint, t.a * u_a * smoothstep(0., .2, v_p.x)); }`;

// a picture that goes with the head: antlers, a snout, a tongue. One in grey takes the colour of the skin (u_how.x = 1), one in colours only the light of the room
const VS_BIT = `${HEAD}
in vec2 a_pos; in vec2 a_p; in float a_x; uniform vec2 u_res; uniform vec4 u_tone; out vec2 v_p; out float v_s; ${SKINV}
void main(){ v_p = a_p; v_s = a_x; v_skin = skinAt(0, 8); v_e = whiteAt(v_skin); float l = dot(v_skin, vec3(.3, .59, .11)); v_skin = mix(v_skin, u_tone.rgb * l / dot(max(u_tone.rgb, .01), vec3(.3, .59, .11)), u_tone.a); gl_Position = vec4(a_pos.x / u_res.x * 2. - 1., 1. - a_pos.y / u_res.y * 2., 0., 1.); }`;
const FS_BIT = `${HEAD}
in vec2 v_p; in float v_s; in vec3 v_skin; in float v_e; uniform sampler2D u_pic; uniform vec4 u_how; uniform vec3 u_tint; out vec4 o;
void main(){ // u_how: colour of the skin, how much of it is there, soft root, brightness
  vec4 t = texture(u_pic, v_p); vec3 g = t.rgb / max(t.a, .01), c = mix(g * v_e, v_skin * pow(vec3(g.r * 1.62), vec3(.72, 1.12, 1.18)), u_how.x); o = vec4(c * u_tint * u_how.w * v_s, t.a * u_how.y * (u_how.z > 0. ? smoothstep(0., u_how.z, v_p.x) : 1.)); }`;
const VS_TUBE = `${HEAD}
in vec2 a_pos; in vec4 a_t; uniform vec2 u_res; uniform vec4 u_tone; out vec4 v_t; ${SKINV}
void main(){ v_t = a_t; v_skin = skinAt(0, 8); v_skin = mix(v_skin, u_tone.rgb * dot(v_skin, vec3(.3, .59, .11)) / dot(max(u_tone.rgb, .01), vec3(.3, .59, .11)), u_tone.a); v_e = whiteAt(v_skin); gl_Position = vec4(a_pos.x / u_res.x * 2. - 1., 1. - a_pos.y / u_res.y * 2., 0., 1.); }`;
const FS_TUBE = `${HEAD}
in vec4 v_t; in vec3 v_skin; in float v_e; uniform vec4 u_col; uniform vec4 u_in; uniform float u_px; uniform float u_own; out vec4 o;
void main(){ // v_t: across -1..1 (inside to outside), the direction outwards on the screen, along
  if (u_px < 0.) { float f = 1. - v_t.x * v_t.x; o = vec4(u_col.rgb * v_e, u_col.a * f * f); return; }
  float c = v_t.x, z = sqrt(max(0., 1. - c * c)); vec3 n = vec3(normalize(v_t.yz) * c, z), l = normalize(vec3(-.35, .6, .72)); float d = max(0., dot(n, l)), sp = pow(max(0., dot(n, normalize(l + vec3(0., 0., 1.)))), 60.), up = smoothstep(.55, .75, n.y) * (1. - smoothstep(.8, .95, n.y));
  if (u_own > 0.) { float e = smoothstep(0., .1, v_t.w) * (1. - smoothstep(.9, 1., v_t.w)); o = vec4(v_skin * u_col.rgb * (.62 + .46 * d), u_col.a * smoothstep(0., .5, 1. - abs(c)) * e); return; }
  float k = u_in.a > 0. ? 1. - smoothstep(u_in.a - .05, u_in.a + .05, c) : 0.; vec3 col = mix(u_col.rgb, u_in.rgb, k) * (.34 + .8 * d); col += (sp * .85 + up * .16) * (1. - .6 * k); o = vec4(col * v_e, u_col.a * smoothstep(0., u_px * 1.5, 1. - abs(c)));
}`;

// all are started first and asked for afterwards: the browser can then make them side by side
function begin(gl, [vs, fs, attrs]) {
  const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; });
  attrs.forEach(([a], i) => gl.bindAttribLocation(p, i, a)); if (attrs.length <= 4 && vs === VS) { gl.bindAttribLocation(p, 4, 'a_d'); gl.bindAttribLocation(p, 5, 'a_n'); } gl.linkProgram(p); return { p, sh, attrs };
}
function program(gl, { p, sh, attrs }) {
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(sh.map((o) => gl.getShaderInfoLog(o)).join(' ') + gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
  const vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); let off = 0; const st = attrs.reduce((s, [, n, o]) => s + (o ? 0 : n), 0) * 4;
  attrs.forEach(([, n, own], i) => { gl.enableVertexAttribArray(i); if (own) { gl.bindBuffer(gl.ARRAY_BUFFER, own); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, vb); } else { gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, off); off += n * 4; } }); gl.bindVertexArray(null);
  return { p, u, vao, vb };
}
// a row of teeth above, one below, painted once
function teethPicture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), W = [[0.2, 0.155, 0.155, 0.14, 0.125, 0.12, 0.105], [0.125, 0.14, 0.15, 0.15, 0.15, 0.145, 0.14]], H = [[1, 0.9, 0.98, 0.86, 0.8, 0.74, 0.7], [0.9, 0.94, 1, 0.9, 0.86, 0.84, 0.8]];
  for (const row of [0, 1]) {
    const y0 = row * 256, at = (v) => y0 + ((v + 0.25) / 1.25) * 256; x.save(); x.beginPath(); x.rect(0, y0, 1024, 256); x.clip();
    const gum = x.createLinearGradient(0, at(-0.25), 0, at(0.16)); gum.addColorStop(0, '#8a3f40'); gum.addColorStop(1, '#c06a66'); x.fillStyle = gum; x.fillRect(0, at(-0.25), 1024, at(0.1) - at(-0.25));
    for (const s of [-1, 1]) { let u = 0; W[row].forEach((w, i) => { const a = 512 + s * u * 512, b = 512 + s * (u + w) * 512, l = Math.min(a, b) + 1.8, r = Math.max(a, b) - 1.8, h = H[row][i], m = (l + r) / 2, top = at(0.03), bot = at(h), q = Math.min(26, (r - l) * 0.3); u += w;
      x.beginPath(); x.moveTo(l, at(0.14)); x.quadraticCurveTo(m, top - 22, r, at(0.14)); x.lineTo(r, bot - q); x.quadraticCurveTo(r, bot, r - q, bot); x.lineTo(l + q, bot); x.quadraticCurveTo(l, bot, l, bot - q); x.closePath();
      const g = x.createLinearGradient(0, top, 0, bot); g.addColorStop(0, '#e6d8bf'); g.addColorStop(0.35, '#f6f0e2'); g.addColorStop(0.85, '#f8f5ec'); g.addColorStop(1, '#d9dcda'); x.fillStyle = g; x.fill();
      const sh = x.createLinearGradient(l, 0, r, 0); sh.addColorStop(0, 'rgba(70,45,30,.3)'); sh.addColorStop(0.2, 'rgba(70,45,30,0)'); sh.addColorStop(0.8, 'rgba(70,45,30,0)'); sh.addColorStop(1, 'rgba(70,45,30,.3)'); x.fillStyle = sh; x.fill(); }); }
    x.restore();
  }
  return c;
}
export const folds = (paint) => { // the skin's own map, neutral grey; what is darker than grey is a fold, what is lighter shines. `line` draws a soft line through points of the mesh
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), { uv, c: P } = mesh(); x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); if (!paint) return c;
  const pt = (i) => (Array.isArray(i) ? [uv[i[0] * 2] * S + (i[1] || 0), uv[i[0] * 2 + 1] * S + (i[2] || 0)] : [uv[i * 2] * S, uv[i * 2 + 1] * S]), OFF = 4000;
  const mir = (i) => (Array.isArray(i) ? [mesh().mirror[i[0]], -(i[1] || 0), i[2] || 0] : mesh().mirror[i]);
  const line = (ids, width, color, blur = 0, both = false) => { for (const l of both ? [ids, ids.map(mir)] : [ids]) { const p = l.map(pt); x.save(); x.lineCap = x.lineJoin = 'round'; x.lineWidth = width; x.strokeStyle = x.shadowColor = color; if (blur) { x.shadowBlur = blur; x.shadowOffsetX = OFF; x.translate(-OFF, 0); } x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); x.lineTo(p[p.length - 1][0], p[p.length - 1][1]); x.stroke(); x.restore(); } };
  const spot = (id, rx, ry, color, both = false) => { for (const i of both ? [id, mir(id)] : [id]) { const [px, py] = pt(i), g = x.createRadialGradient(0, 0, 0, 0, 0, 1), [r, gg, b, a] = color; for (let k = 0; k <= 8; k++) g.addColorStop(k / 8, `rgba(${r},${gg},${b},${a * (1 - step(0, 1, k / 8))})`); x.save(); x.translate(px, py); x.scale(rx, ry); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); } };
  const poly = (ids, color, blur) => { const p = ids.map(pt); x.save(); x.fillStyle = x.shadowColor = color; x.shadowBlur = blur; x.shadowOffsetX = OFF; x.translate(-OFF, 0); x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.closePath(); x.fill(); x.restore(); };
  paint({ x, S, pt, line, spot, poly }); return c;
};

export function createMold(R, quality = {}) { // R: the context of gl.js
  const gl = R.gl, M = mesh(), { L, loop } = M, dbuf = gl.createBuffer(), nbuf = gl.createBuffer(); let patched = true; gl.bindBuffer(gl.ARRAY_BUFFER, dbuf); gl.bufferData(gl.ARRAY_BUFFER, M.uvt, gl.STATIC_DRAW);
  const SK = [['a_pos', 2], ['a_uv', 2], ['a_x', 3], ['a_m', 3]], HOLE = [['a_pos', 2], ['a_p', 2], ['a_l', 3]], P2 = [['a_pos', 2], ['a_p', 2]], BIT = [['a_pos', 2], ['a_p', 2], ['a_x', 1]], [skin, flat, dark, eye, mouth, ear, tube, bit] = [[VS, FS, [...SK, ['a_d', 3, dbuf], ['a_n', 3, nbuf]]], [VS, FS, SK], [VS_DARK, FS_DARK, P2], [VS_HOLE, FS_EYE, HOLE], [VS_HOLE, FS_MOUTH, HOLE], [VS_EAR, FS_EAR, P2], [VS_TUBE, FS_TUBE, [['a_pos', 2], ['a_t', 4]]], [VS_BIT, FS_BIT, BIT]].map((q) => begin(gl, q)).map((q) => program(gl, q));
  const seen = new Uint16Array(M.face.length), nose = new Uint16Array(M.face.length), pile = new Uint16Array(512), place = new Uint16Array(M.face.length / 3), ib = gl.createBuffer(), nR = M.ring.length, nF = M.face.length, many = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, M.ring, gl.STATIC_DRAW); // (what changes every frame has a buffer of its own)
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), pics = new Map(), pic = (key, make, premul) => { let t = pics.get(key); if (t) return t; const src = make(); if (!src) return null; t = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!premul); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); pics.set(key, t); return t; };
  const tex = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); }, fill = (p, a) => { gl.bindBuffer(gl.ARRAY_BUFFER, p.vb); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STREAM_DRAW); };
  let W = 0, H = 0, src = null, flip = false, now1 = null; const toned = (p, k) => { const t = now1?.tone; if (!p.u.u_tone) return; gl.uniform4f(p.u.u_tone, ...(t ? t.c : [1, 1, 1]), t ? (t.a ?? 1) * k : 0); if (p.u.u_tone2) gl.uniform3f(p.u.u_tone2, t?.like ?? 0.1, t?.deep ?? 1, t?.red ?? 0.5); if (t && p.u.u_sk) gl.uniform2fv(p.u.u_sk, now1.sk); }, on = (p, F) => { over(true); use(p); if (p.u.u_sk) gl.uniform2fv(p.u.u_sk, now1.sk); if (p.u.u_wh) gl.uniform2fv(p.u.u_wh, now1.wh); if (F) toned(p, clamp(F.amt ?? 1, 0, 1)); }; const use = (p) => { gl.useProgram(p.p); gl.bindVertexArray(p.vao); gl.uniform2f(p.u.u_res, W, H); if (p.u.u_src) { tex(0, src, p.u.u_src); gl.uniform1f(p.u.u_flip, flip ? 1 : 0); } };
  let earImg = null; const earPic = () => pic('ear', () => { if (!earImg) { earImg = new Image(); earImg.src = '/art/v2/ear.webp'; } return earImg.complete && earImg.naturalWidth ? earImg : null; }, true);
  const imgs = new Map(), photo = (name) => pic('img ' + name, () => { let i = imgs.get(name); if (!i) { i = new Image(); i.src = `/art/v2/fxbits/${name}.webp`; imgs.set(name, i); } return i.complete && i.naturalWidth ? i : null; }, true), drawn = (spec, n) => (spec.pics?.[n] ? pic(`own ${spec.id} ${n}`, spec.pics[n], true) : n === 'ear' ? earPic() : photo(n));
  const plain = (k = 0) => { use(flat); toned(flat, k); gl.vertexAttrib3f(4, 0, 0, k ? 1 : 0); gl.uniform1f(flat.u.u_amt, 0); tex(1, pic('none', () => folds()), flat.u.u_skin); }, over = (on) => (on ? (gl.enable(gl.BLEND), gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)) : gl.disable(gl.BLEND));
  const whole = () => { over(false); plain(); fill(flat, new Float32Array([[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([x, y]) => [x * W, y * H, x, y, 1, 0, 1, 0, 0, 0]))); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  // everything is painted with smooth edges (4 samples a pixel) and then put into a picture: the next face is taken from there
  let ms = null, mrb = null, mw = 0, mh = 0, mn = 0; const smooth = () => { if (!ms) { ms = gl.createFramebuffer(); mrb = gl.createRenderbuffer(); } if (mw !== W || mh !== H || mn !== quality.samples) { mw = W; mh = H; mn = quality.samples; gl.bindRenderbuffer(gl.RENDERBUFFER, mrb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(mn || 4, gl.getParameter(gl.MAX_SAMPLES)), gl.RGBA8, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, mrb); } gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, W, H); };

  // an opening between two edges, drawn as a strip: rounded through the points of the mesh, wherever the effect has put them
  const curve = (pts) => { const m = pts.length - 1, out = []; for (let i = 0; i <= COLS; i++) { const u = (i / COLS) * m, k = Math.min(m - 1, Math.floor(u)), t = u - k, a = pts[Math.max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[Math.min(m, k + 2)]; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } return out; };
  const strip = (up, lo, pos, cx, cy, roll, unit, s) => { const pt = (i) => [pos[i * 2], pos[i * 2 + 1]], a = curve(up.map(pt)), b = curve(lo.map(pt)), out = new Float32Array((COLS + 1) * 14), cs = Math.cos(roll), sn = Math.sin(roll); for (let i = 0; i <= COLS; i++) { const h = Math.max(0, ((b[i][1] - a[i][1]) * cs + (b[i][0] - a[i][0]) * sn) / s); for (const [k, p] of [[0, a[i]], [1, b[i]]]) { const dx = (p[0] - cx) / unit, dy = (cy - p[1]) / unit, o = (i * 2 + k) * 7; out[o] = p[0]; out[o + 1] = p[1]; out[o + 2] = dx * cs + dy * sn; out[o + 3] = dy * cs - dx * sn; out[o + 4] = i / COLS; out[o + 5] = k ? h : 0; out[o + 6] = k ? 0 : h; } } return out; };

  // { pic: a name in `pics` of the face (functions that paint a canvas, or give null while a file they need is on its way) or a file in /art/v2/fxbits, and where it lies, in the space of the head:
  //   path: [[x, y, z], …] the middle line from the left edge of the picture to the right one, w: its height | [at the root, …, at the end] (always facing the camera, as an antler or a tongue)
  //   quad: [left top, right top, left bottom, right bottom] (turns with the head, as a snout; it grows from its middle or from `from`)
  //   skin: 1 grey, takes the colour of the skin, tint: [r, g, b], light: brightness, root: how much of the left edge is soft, a: how much of it is there, up: 1 turns the picture over, shade: [at the root, at the end] }
  function bits(list, F, amt, s, spec) {
    for (const q of list || []) {
      const t = drawn(spec, q.pic); if (!t || (q.a ?? 1) <= 0.01) continue; let v;
      if (q.path) {
        const p = q.path.map((c) => F.at(...c)), n = p.length, W1 = Array.isArray(q.w) ? q.w : [q.w, q.w], g = q.grow === 0 ? 1 : clamp(amt, 0, 1.15); let len = 0; const at = [0]; for (let i = 1; i < n; i++) at.push((len += Math.hypot(q.path[i][0] - q.path[i - 1][0], q.path[i][1] - q.path[i - 1][1], q.path[i][2] - q.path[i - 1][2]))); v = new Float32Array(n * 10);
        for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1, u = at[i] / (len || 1), f = u * (W1.length - 1), j = Math.min(W1.length - 2, Math.floor(f)), hw = (mix(W1[j], W1[j + 1], f - j) / 2) * s * g * (q.up ? -1 : 1), sh = q.shade ? mix(q.shade[0], q.shade[1], u) : 1, X = p[0][0] + (p[i][0] - p[0][0]) * g, Y = p[0][1] + (p[i][1] - p[0][1]) * g; v.set([X + (y / l) * hw, Y - (x / l) * hw, u, 0, sh, X - (y / l) * hw, Y + (x / l) * hw, u, 1, sh], i * 10); }
      } else { const m = q.from || [0, 1, 2].map((k) => q.quad.reduce((a, c) => a + c[k] / 4, 0)), g = q.grow === 0 ? 1 : clamp(amt, 0, 1.15); v = new Float32Array(q.quad.flatMap((c, i) => [...F.at(...c.map((e, k) => m[k] + (e - m[k]) * g)), i & 1, (i >> 1) ^ (q.up ? 1 : 0), 1])); }
      on(bit, F); tex(1, t, bit.u.u_pic); gl.uniform4f(bit.u.u_how, q.skin ? 1 : 0, (q.a ?? 1) * step(0.08, 0.4, amt), q.root ?? 0, q.light ?? 1); gl.uniform3fv(bit.u.u_tint, q.tint || [1, 1, 1]); fill(bit, v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, v.length / 5);
    }
  }
  function verts(a, S, n, nf, iw, ih) { // every point of the mesh as the shader wants it
    const { pos, P, shade, far } = S, tw = M.twin; for (let i = 0, o = 0; i < n; i++, o += STRIDE) {
      a[o] = pos[i * 2]; a[o + 1] = pos[i * 2 + 1]; a[o + 2] = P[i * 3] * iw; a[o + 3] = P[i * 3 + 1] * ih; a[o + 4] = shade[i]; a[o + 6] = 1;
      if (i < nf) { const t = tw[i] * 3; a[o + 5] = 1; a[o + 7] = P[t] * iw; a[o + 8] = P[t + 1] * ih; a[o + 9] = far[i]; } else a[o + 5] = a[o + 9] = 0;
    }
  }
  function order(S, nF, s2) { // the far pieces first, so that a nose hangs over the cheek behind it; those turned away in the camera's picture have nothing right to show
    const { P, far, deep } = S, fc = M.face, ar = M.area; let m = 0; pile.fill(0);
    for (let k = 0, t = 0; k < nF; k += 3, t++) {
      const a = fc[k], b = fc[k + 1], c = fc[k + 2], ax = P[a * 3], ay = P[a * 3 + 1], ok = (P[b * 3] - ax) * (P[c * 3 + 1] - ay) - (P[b * 3 + 1] - ay) * (P[c * 3] - ax) > ar[t] * s2 || far[a] + far[b] + far[c] > 1.2;
      if (ok) { const z = (deep[a] + deep[b] + deep[c]) * 6 + 256, q = z < 0 ? 0 : z > 510 ? 510 : z | 0; place[t] = q; pile[q + 1]++; m += 3; } else place[t] = 511;
    }
    for (let i = 1; i < 512; i++) pile[i] += pile[i - 1]; for (let k = 0, t = 0; k < nF; k += 3, t++) if (place[t] < 511) { const o = pile[place[t]]++ * 3; seen[o] = fc[k]; seen[o + 1] = fc[k + 1]; seen[o + 2] = fc[k + 2]; } return m;
  }

  function eyeball(o, i, v, rad, on1, F, s, yaw) {
    const e = EYES[i], m = [(F.Q0[e.out * 3] + F.Q0[e.in * 3]) / 2, (F.Q0[e.out * 3 + 1] + F.Q0[e.in * 3 + 1]) / 2], ir = F.iris[i], k = o.follow ?? 1; let gx = clamp((ir[0] - m[0]) * 0.55 * k, -0.6, 0.6) + Math.sin(yaw) * (o.side ?? 0.35) + (o.gaze?.[0] || 0), gy = clamp((ir[1] - m[1] - 0.02) * 0.8 * k, -0.4, 0.4) + (o.gaze?.[1] || 0); const l = Math.hypot(gx, gy); if (l > 0.93) { gx *= 0.93 / l; gy *= 0.93 / l; }
    on(eye); gl.uniform3f(eye.u.u_gaze, gx, gy, Math.sqrt(1 - gx * gx - gy * gy)); gl.uniform4f(eye.u.u_iris, o.iris ?? 0.5, o.pupil ?? 0.42, o.red ?? 0.25, o.lid ?? 0.5); gl.uniform3fv(eye.u.u_c1, o.c1 || [0.36, 0.24, 0.13]); gl.uniform3fv(eye.u.u_c2, o.c2 || [0.58, 0.4, 0.2]); gl.uniform4f(eye.u.u_white, ...(o.white || [0.97, 0.955, 0.94]), on1); gl.uniform4f(eye.u.u_px, 1 / (rad * s), 1 / s, o.slit ?? 0, o.shine ?? 0);
    fill(eye, v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, (COLS + 1) * 2);
  }

  // one face; the first of two is taken from the camera's picture, the second from what the first has left
  function draw(spec, F, S, w, h, amt, first, last) {
    const { P, pos, shade, n, nf, hem } = S, s = S.H.s, yaw = S.H.yaw, a = room('skin', n * STRIDE), roll = S.H.roll, full = clamp(amt, 0, 1); W = w; H = h; flip = !first; R.mid(); src = first ? R.src : R.midTex; smooth(); if (first) { gl.clear(gl.COLOR_BUFFER_BIT); whole(); } // (the picture with the first face is still there for the second)
    verts(a, S, n, nf, 1 / w, -1 / h);
    // skin of another place over this one: { at, off, r: [across, along], from: [x, y] how far away it is taken, a, edge: where it begins to give way } (a cheek over an eye that has to go); needs a quiet piece of skin there
    const over2 = spec.patch || patched ? room('patch', n * 3) : null; over2?.fill(0, 0, n * 3); for (const q of spec.patch || []) for (const sd of q.two ? [1, -1] : [1]) {
      const id = sd < 0 ? M.mirror[q.at] : q.at, cx = M.c[id * 3] + (q.off?.[0] || 0) * sd, cy = M.c[id * 3 + 1] + (q.off?.[1] || 0), [tx, ty] = F.at(0, 0, 0), away = Math.abs(yaw) > 0.3 && cx * yaw > 0, /* (the cheek that is turned away: from the near one) */ [ux, uy] = F.at((q.from[0] || 0) * (away ? -sd : sd), q.from[1], q.from[2] || 0);
      for (let i = 0; i < nf; i++) { const dx = (M.c[i * 3] - cx) / q.r[0], dy = (M.c[i * 3 + 1] - cy) / q.r[1], d = Math.hypot(dx, dy); const o = i * 3, k = (1 - step(q.edge ?? 0.45, 1, d)) * full * (typeof q.a === 'function' ? q.a(F) : q.a ?? 1); if (k <= over2[o + 2] && (k || over2[o])) continue; const e = away ? M.twin[i] * 3 : i * 3; over2[o] = (P[e] + ux - tx) / w; over2[o + 1] = (-P[e + 1] + uy - ty) / h; over2[o + 2] = k; }
    }
    if (over2) { gl.bindBuffer(gl.ARRAY_BUFFER, nbuf); gl.bufferData(gl.ARRAY_BUFFER, over2.subarray(0, n * 3), gl.STREAM_DRAW); patched = !!spec.patch; }
    if (Math.abs(yaw) > 0.3) { // skin seen at a grazing angle is taken from a little further inside: the points of the profile lie a few pixels off, in the window behind
      const m = P[5 * 3] * 0.5 + (P[234 * 3] + P[454 * 3]) * 0.25, my = P[16], ex = S.H.R[0], ey = S.H.R[3], q = step(0.3, 0.6, Math.abs(yaw)) * 0.8 * s;
      for (let i = 0; i < nf; i++) { const g = q * (1 - step(0.35, 0.85, S.facing[i])) * Math.sign((P[i * 3] - m) * ex + (P[i * 3 + 1] - my) * ey), o = i * STRIDE; if (g && M.c[i * 3] * yaw > 0) { /* (the half that is turned away) */ a[o + 2] -= (ex * g) / w; a[o + 3] += (ey * g) / h; } }
    }
    for (const i of loop) a[i * STRIDE + 5] = 0;
    for (let j = 0; j < L; j++) { // what lies behind the edge has the colour of the edge, and nothing inside it is taken from further out: there is the room
      const q = j * 9, hx = hem[q + 2], hy = hem[q + 3], ox = hx - hem[q + 6], oy = hy - hem[q + 7], l2 = ox * ox + oy * oy || 1; let past = false;
      for (let k = 0; k < CN; k++) { const i = M.col[j * CN + k], o = i * STRIDE; if (!past) { a[o + 2] = hx / w; a[o + 3] = hy / h; past = i === S.sil[j]; continue; } const d = ((a[o + 2] * w - hx) * ox + (a[o + 3] * h - hy) * oy) / l2 + 0.2 * k * hem[q + 8]; if (d <= 0) break; if (k > 5 || LIPS.up.includes(i) || LIPS.lo.includes(i)) continue; /* (the mouth stays as it is) */ a[o + 2] -= (ox * d) / w; a[o + 3] -= (oy * d) / h; }
    }
    const sk = new Float32Array(SKIN.map((i) => (S.facing[i] > 0.4 ? i : S.facing[M.twin[i]] > 0.4 ? M.twin[i] : 151)).flatMap((i) => [P[i * 3] / w, -P[i * 3 + 1] / h])), wh = new Float32Array(EYES.flatMap((e, i) => [e.out, e.in].flatMap((k) => [mix(F.eye[i][0], P[k * 3], 0.6) / w, mix(F.eye[i][1], -P[k * 3 + 1], 0.6) / h]))); now1 = { sk, wh, tone: spec.tone }; const sorted = (list, count) => { over(false); use(skin); toned(skin, full); gl.uniform1f(skin.u.u_amt, full); tex(1, pic(spec.id, () => folds(spec.skin)), skin.u.u_skin); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, list ? many : ib); if (list) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.STREAM_DRAW, 0, count); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0); };
    use(skin); fill(skin, a.subarray(0, n * STRIDE)); sorted(null, nR);
    // the shadow of what has grown over the neck and the room
    if (spec.dark !== 0) { const v = new Float32Array((L + 1) * 8), far = (spec.dark?.[1] ?? 3) * s, k = (spec.dark?.[0] ?? 0.62) * full; for (let j = 0; j <= L; j++) { const q = (j % L) * 3, o = S.sil[j % L] * 2, d = S.dark[q + 2]; v.set([pos[o], pos[o + 1], 0, d * k, pos[o] + S.dark[q] * far * d, pos[o + 1] + (S.dark[q + 1] * far + 0.4 * s) * d, 1, d * k], j * 8); } on(dark); fill(dark, v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, (L + 1) * 2); }
    const lay = spec.bits ? spec.bits(F) : []; bits(lay.filter((q) => q.at === 'back'), F, amt, s, spec); // (behind the face, in front of the hair)
    // ears: behind the cheeks, in front of the hair
    const er = spec.ears?.(F), et = er && (er.pic ? photo(er.pic) : earPic()); if (et) for (const sd of [-1, 1]) {
      const root = (sd < 0 ? 234 : 454) * 3, Q = F.Q, g = clamp(amt, 0, 1.3), p0 = [Q[root] - sd * (er.inn ?? 1.1), Q[root + 1] + (er.y ?? 0.6), Q[root + 2] + (er.z ?? 0.4)], out = er.out ?? 0.62, ew = er.w * g, eh = er.h * g, tilt = (er.tilt ?? 0.12) + (er.swing || 0) * sd, v = [];
      for (const [u, z] of [[0, 1], [1, 1], [0, 0], [1, 0]]) { const lx = u * ew, ly = (z - 0.5) * eh, x = lx * Math.cos(tilt) + ly * Math.sin(tilt), y = ly * Math.cos(tilt) - lx * Math.sin(tilt); v.push(...F.at(p0[0] + sd * x * Math.cos(out), p0[1] + y, p0[2] - x * Math.sin(out)), u, 1 - z); }
      on(ear, F); gl.uniform1f(ear.u.u_a, step(0.05, 0.3, amt)); gl.uniform3fv(ear.u.u_tint, er.tint || [1, 1, 1]); tex(1, et, ear.u.u_ear); fill(ear, new Float32Array(v)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    { const v = new Float32Array((L + 1) * 20); for (let j = 0; j <= L; j++) { const q = (j % L) * 9, i = S.sil[j % L], b = shade[i], t = M.twin[i] * 3, m = [P[t] / w, -P[t + 1] / h, S.far[i]], dx = hem[q + 4] - hem[q], dy = hem[q + 5] - hem[q + 1], l = (0.3 * s) / (Math.hypot(dx, dy) || 1); v.set([hem[q] - dx * l, hem[q + 1] - dy * l, /* (it begins a little under the skin: else the room glimmers through the joint) */ hem[q + 2] / w, hem[q + 3] / h, b, 0, hem[q + 8], ...m, hem[q + 4], hem[q + 5], hem[q + 6] / w, hem[q + 7] / h, b, 0, 0, ...m], j * 20); } over(true); plain(full); fill(flat, v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, (L + 1) * 2); }
    const m = order(S, nF, s * s * 0.04);
    sorted(seen, m);
    const tubes = (list) => { for (const q of list || []) { const p = q.px || q.path.map((v) => F.at(...v)), n = p.length, v = new Float32Array(n * 12), hw = (q.w / 2) * s * mix(0.4, 1, full); for (let i = 0; i < n; i++) { const a = p[q.loop ? (i + n - 2) % (n - 1) : Math.max(0, i - 1)], b = p[q.loop ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1, nx = y / l, ny = -x / l; for (const k of [0, 1]) { const c = k ? 1 : -1; v.set([p[i][0] + nx * hw * c, p[i][1] + ny * hw * c, c, nx, -ny, i / n], (i * 2 + k) * 6); } } on(tube, F); gl.uniform1f(tube.u.u_own, q.skin ? 1 : 0); gl.uniform4f(tube.u.u_col, q.c[0], q.c[1], q.c[2], (q.c[3] ?? 1) * step(0.1, 0.5, amt)); gl.uniform4f(tube.u.u_in, ...(q.inner || [0, 0, 0, 0])); gl.uniform1f(tube.u.u_px, q.soft ? -1 : 1 / hw); fill(tube, v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, n * 2); } };
    // an eye where there was none: { x, y, z, w: half of its width, up, lo: how high its lids go, open: 0..1, bow, round: how far its corners go back, lids: thickness of the rolls of skin around it, rim: the dark line, and what `eyes` takes }
    for (const o of spec.more?.(F) || []) {
      const N = 16, op = clamp(o.open ?? 1, 0, 1), g = clamp(amt, 0, 1.15), arcs = [1, -1].map((d) => Array.from({ length: N + 1 }, (_, i) => { const u = (2 * i) / N - 1, k = Math.max(0, 1 - Math.abs(u) ** (o.s?.[0] ?? 2.1)) ** (o.s?.[1] ?? 0.62), y = d > 0 ? mix(-o.lo * 0.55, o.up, op) * k : -o.lo * k * mix(0.62, 1, op); return F.at(o.x + u * o.w * g, o.y + (y + (o.bow || 0) * (1 - u * u)) * g, o.z - (o.round ?? 0.5) * u * u); })), pts = new Float32Array((N + 1) * 4); arcs.forEach((a, k) => a.forEach((p, i) => pts.set(p, (k * (N + 1) + i) * 2)));
      const id = (k) => Array.from({ length: N + 1 }, (_, i) => k * (N + 1) + i), c = F.at(o.x, o.y + (o.cy || 0), o.z), rad = (o.ball ?? 1.05) * o.w * g, on1 = step(0.25, 0.7, amt); if (on1 < 0.01) continue; if (op > 0.04) eyeball(o, 0, strip(id(0), id(1), pts, c[0], c[1], roll, rad * s, s), rad, on1 * step(0.04, 0.2, op), F, s, yaw);
      // its lids: a roll of skin above and below, a dark line along the edge
      const out = (a, d, k) => a.map((p, i) => { const u = (2 * i) / N - 1, h = d * k * (1 - u * u * 0.8) * s * g; return [p[0] + Math.sin(roll) * h, p[1] + Math.cos(roll) * h]; }), lw = o.lids ?? 0.95;
      if (lw) tubes([{ px: out(arcs[1], 0.42, lw), w: lw * 0.95, c: [1, 0.94, 0.92], skin: 1 }, { px: out(arcs[0], -0.5, lw), w: lw * 1.25, c: [0.98, 0.9, 0.88], skin: 1 }]);
      tubes([{ px: arcs[1], w: (o.rim ?? 0.34) * 0.8, c: [0.4, 0.18, 0.15, 0.7], soft: 1 }, { px: arcs[0], w: (o.rim ?? 0.34) * 1.3, c: [0.13, 0.06, 0.05, 0.92], soft: 1 }]);
    }
    // eyeballs
    if (spec.eyes) EYES.forEach((e, i) => {
      const o = spec.eyes(F, i), lid = F.lid[i], on1 = o ? step(0.25, 0.75, amt) * step(0.02, 0.2, lid) : 0; if (on1 < 0.01) return; const c = [0, 1].map((k) => (pos[e.out * 2 + k] + pos[e.in * 2 + k]) / 2), wide = Math.hypot(pos[e.out * 2] - pos[e.in * 2], pos[e.out * 2 + 1] - pos[e.in * 2 + 1]) / s / Math.max(0.45, Math.cos(yaw)), rad = (o.ball ?? 0.6) * wide, cx = c[0] - Math.sin(roll) * (o.up || 0) * -s, cy = c[1] - Math.cos(roll) * (o.up || 0) * s;
      eyeball(o, i, strip(e.up, e.lo, pos, cx, cy, roll, rad * s, s), rad, on1, F, s, yaw);
    });
    // the inside of the mouth
    const mo = spec.mouth?.(F); if (mo) {
      const c = [0, 1].map((k) => (pos[78 * 2 + k] + pos[308 * 2 + k]) / 2), mr = roll + (mo.turn || 0) * full, cs = Math.cos(mr), sn = Math.sin(mr), yOf = (i) => ((c[1] - pos[i * 2 + 1]) * cs - (pos[i * 2] - c[0]) * sn) / s, hw = Math.hypot(pos[78 * 2] - pos[308 * 2], pos[78 * 2 + 1] - pos[308 * 2 + 1]) / 2 / s, yT = yOf(13), yB = yOf(14), bend = (y) => (-y * 0.6) / Math.max(2, hw * hw); // (the rows bend with the corners of the mouth)
      on(mouth); tex(1, pic('teeth', teethPicture, true), mouth.u.u_teeth); gl.uniform1f(mouth.u.u_a, step(0.2, 0.6, amt) * (mo.a ?? 1)); gl.uniform4f(mouth.u.u_top, ...(mo.top ? [mo.top[0] * hw, mo.top[1], yT + mo.top[2], bend(yT) + (mo.top[3] || 0)] : [1, 0, 0, 0])); gl.uniform4f(mouth.u.u_bot, ...(mo.bot ? [mo.bot[0] * hw, mo.bot[1], yB - mo.bot[2], bend(yB) + (mo.bot[3] || 0)] : [1, 0, 0, 0])); gl.uniform4f(mouth.u.u_ton, ...(mo.tongue ? [yB + mo.tongue[0], mo.tongue[1] * hw, mo.tongue[2], mo.tongue[3] ?? 1] : [0, 1, 1, 0])); gl.uniform2f(mouth.u.u_px, 1 / s, 1 / s);
      fill(mouth, strip(LIPS.up, LIPS.lo, pos, c[0], c[1], mr, s, s)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, (COLS + 1) * 2);
      if (mo.buck) { const [bw, bh] = mo.buck, v = []; for (const [x, y] of [[-bw, yT + 0.12], [bw, yT + 0.12], [-bw, yT - bh], [bw, yT - bh]]) v.push(c[0] + (x * cs + y * sn * -1 * -1) * s, c[1] + (x * sn - y * cs) * s, x, y, 0.5, 9, 9); gl.uniform4f(mouth.u.u_top, bw / 0.198, bh, yT + 0.02, 0); gl.uniform4f(mouth.u.u_bot, 1, 0, 0, 0); gl.uniform4f(mouth.u.u_ton, 0, 1, 1, 0); gl.uniform1f(mouth.u.u_only, 1); fill(mouth, new Float32Array(v)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.uniform1f(mouth.u.u_only, 0); }
    }
    bits(lay.filter((q) => q.at === 'mouth'), F, amt, s, spec);
    const own = mo && spec.br.filter((b) => b.w && !b.slit); if (own?.length) { // a nose that hangs over the mouth is painted once more
      let q = 0; for (let k = 0; k < m; k += 3) { const t = seen[k], u = seen[k + 1], v = seen[k + 2]; if (own.some((b) => b.w[t] > 0.02) && own.some((b) => b.w[u] > 0.02) && own.some((b) => b.w[v] > 0.02)) { nose[q++] = t; nose[q++] = u; nose[q++] = v; } }
      sorted(nose, q);
    }
    bits(lay.filter((q) => !q.at), F, amt, s, spec); tubes(spec.behind?.(F));
    // lenses: a round piece of the camera's picture, enlarged
    const ls = spec.lens?.(F); if (ls) for (const q of ls) { const v = [], N = 44, k = 1 + (q.k - 1) * full; for (let i = 0; i <= N; i++) { const t = (i / N) * Math.PI * 2; for (const r of [0, 1]) { const x = Math.cos(t) * q.r * r, y = Math.sin(t) * q.r * r, m = F.at(q.ox + x / k, q.oy + y / k, q.oz); v.push(...F.at(q.x + x, q.y + y, q.z), m[0] / w, m[1] / h, (1 - 0.1 * r) * (q.shade ?? 1), 0, 1, 0, 0, 0); } } over(false); plain(); fill(flat, new Float32Array(v)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, (N + 1) * 2); }
    tubes(spec.front?.(F)); bits(lay.filter((q) => q.at === 'top'), F, amt, s, spec);
    over(false); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.mid()); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (last) { gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.mid()); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  return { draw, warm: (spec) => { // one thing at a time; says whether there is more to do (1) or a file to wait for (2)
    let wait = 0; if (spec.br && !pics.has(spec.id)) { pic(spec.id, () => folds(spec.skin)); return 1; } if (spec.ears && !earPic()) wait = 2;
    for (const n of spec.need || []) if (!drawn(spec, n)) wait = 2; for (const n in spec.pics || {}) { if (pics.has(`own ${spec.id} ${n}`)) continue; if (drawn(spec, n)) return 1; wait = 2; } return wait;
  } };
}
