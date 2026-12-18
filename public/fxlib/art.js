// Small drawing helpers shared by the effect artwork.
export const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// run fn in face-local units (1 = face width, origin between the eyes, x along the eye line); fn gets L(i|[x,y]) -> local [x,y]
export function local(ctx, F, fn) { const g = F.gw; ctx.save(); ctx.translate(g.eyeC[0], g.eyeC[1]); ctx.rotate(g.roll); ctx.scale(g.fw, g.fw); try { fn(g.L); } finally { ctx.restore(); } }
// closed Catmull-Rom spline through points
export function spline(ctx, pts, closed = true, tension = 0.5) {
  const n = pts.length; if (n < 3) return; ctx.beginPath();
  const at = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  ctx.moveTo(at(0)[0], at(0)[1]); const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) { const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2); ctx.bezierCurveTo(p1[0] + ((p2[0] - p0[0]) * tension) / 3 * 2 / 2 * 1, p1[1] + ((p2[1] - p0[1]) * tension) / 3 * 2 / 2 * 1, p2[0] - ((p3[0] - p1[0]) * tension) / 3 * 2 / 2 * 1, p2[1] - ((p3[1] - p1[1]) * tension) / 3 * 2 / 2 * 1, p2[0], p2[1]); }
  if (closed) ctx.closePath();
}
export const poly = (ctx, pts, close = true) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (close) ctx.closePath(); };
// skull cap that covers hair: from the ears over the top of the head (local units). o: rx half width, ry height above the hairline, up extra lift
export function skullPath(ctx, L, o = {}) {
  const top = L(10), ey = L(234)[1] - 0.02, yd = top[1] + (o.dy ?? 0.12), ry = o.ry ?? 0.5, rx = o.rx ?? 0.6;
  ctx.moveTo(-rx + 0.04, ey + 0.1); ctx.bezierCurveTo(-rx - 0.02, ey, -rx - 0.03, yd - ry * 0.45, -rx * 0.62, yd - ry * 0.85); ctx.bezierCurveTo(-rx * 0.3, yd - ry * 1.04, rx * 0.3, yd - ry * 1.04, rx * 0.62, yd - ry * 0.85); ctx.bezierCurveTo(rx + 0.03, yd - ry * 0.45, rx + 0.02, ey, rx - 0.04, ey + 0.1);
  return { yd, ry, rx, ey, topY: yd - ry * 1.02 };
}
// egg-shaped cranium (alien / marble head): wide at the temples, round on top. o: w half width at the widest, h height above the hairline
export function eggPath(ctx, L, o = {}) {
  const top = L(10), ey = L(234)[1], w = o.w ?? 0.62, h = o.h ?? 0.6, cy = top[1] + (o.dy ?? 0.02), yb = cy + 0.14;
  ctx.beginPath(); ctx.moveTo(-0.58, ey + 0.2); ctx.bezierCurveTo(-0.62, ey - 0.08, -w - 0.01, cy + 0.2, -w, cy); ctx.ellipse(0, cy, w, h, 0, Math.PI, Math.PI * 2); ctx.bezierCurveTo(w + 0.01, cy + 0.2, 0.62, ey - 0.08, 0.58, ey + 0.2); ctx.lineTo(0.5, yb + 0.06); ctx.lineTo(-0.5, yb + 0.06); ctx.closePath();
  return { yd: cy, topY: cy - h, w, fadeY: yb + 0.06, ey };
}
// draw a layer through fn(layerCtx, L) in face-local units, fade out its lower edge around y0..y1 (local), and composite it onto ctx
export function layer(ctx, F, fn) {
  const B = F.cv('layer', F.w, F.h), x = B.x; let y0, y1; local(x, F, (L) => { const r = fn(x, L); if (r) { y0 = r.fadeY - 0.17; y1 = r.fadeY; } });
  if (y1 !== undefined) { x.save(); x.globalCompositeOperation = 'destination-out'; local(x, F, () => { const gr = x.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = gr; x.fillRect(-2, y0, 4, 3); x.fillRect(-2, y1, 4, 3); }); x.restore(); }
  ctx.drawImage(B.c, 0, 0);
}
// points along an open Catmull-Rom spline through pts
export function sample(pts, n) {
  const out = [], m = pts.length; const at = (i) => pts[Math.max(0, Math.min(m - 1, i))];
  for (let s = 0; s <= n; s++) { const u = (s / n) * (m - 1), i = Math.min(m - 2, Math.floor(u)), t = u - i; const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2); const f = (k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t); out.push([f(0), f(1)]); }
  return out;
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const art = { rng, local, spline, poly, skullPath, eggPath, sample, layer, clamp };
