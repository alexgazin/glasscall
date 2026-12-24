// Small helpers for the moulded faces (funny.js, beasts.js, pranks.js)
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
export const jaw = (F) => clamp((F.ex.jaw || 0) * 1.25, 0, 1), lid = (F, i) => F.lid[i] * (1 + 0.16 * Math.max(F.ex.wide || 0, (F.ex.browUp || 0) * 0.7));
export const lag = (F, name, k, c, much, most) => { const s = F.spring(name, k, c); s.step(clamp(-F.vel[0] * much, -most, most), clamp(F.vel[1] * much, -most, most), F.dt); return s; }; // (x to the viewer's right, y up)
export const DARK = 'rgba(58,40,36,.62)', SOFT = 'rgba(84,62,56,.5)', FAINT = 'rgba(96,78,72,.45)', SHINE = 'rgba(168,164,160,.5)';
export const cheeksFold = (line, c = SOFT, w = 5) => line([129, 203, 206, 216, 212], w, c, 7, true); // from the wing of the nose around the corner of the mouth
export const frown = (line, c = DARK) => { line([[9, -13, 4], [8, -11, 6], [168, -14, 2]], 4, c, 5); line([[9, 13, 4], [8, 11, 6], [168, 14, 2]], 4, c, 5); };

export const LIP = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], GREEN = [0.36, 0.92, 0.2], arc = (x, y, z, r, a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [x + Math.cos(t) * r, y + Math.sin(t) * r, z]; }), ring = (x, y, z, r) => arc(x, y, z, r, 0, Math.PI * 2, 56);
// a point of the moving face in the space of the head (after the moulding), with a step aside: where a tongue or a fang is fixed
export const on = (F, i, x = 0, y = 0, z = 0) => [F.Q[i * 3] + x, F.Q[i * 3 + 1] + y, F.Q[i * 3 + 2] + z];
