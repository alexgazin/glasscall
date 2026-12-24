// More funny faces (see funny.js and mold.js)
import { clamp, mix, jaw, lid, lag, DARK, SOFT, FAINT, SHINE, cheeksFold, frown, LIP, arc, ring, on } from './clay.js';

const paper = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }, dice = (n) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;

// ---------- the old one: white hair painted hair by hair ----------
const hair = (x, px, py, a, len, bend, w, c) => { const n = 7; let X = px, Y = py; x.strokeStyle = c; x.lineCap = 'round'; for (let i = 0; i < n; i++) { const b = a + (bend * i) / n, nx = X + (Math.cos(b) * len) / n, ny = Y + (Math.sin(b) * len) / n; x.lineWidth = w * (1 - (i / n) * 0.8); x.beginPath(); x.moveTo(X, Y); x.lineTo(nx, ny); x.stroke(); X = nx; Y = ny; } };
const browPic = () => { const [c, x] = paper(420, 200), r = dice(7); for (let k = 0; k < 560; k++) { const t = k / 560, u = r(), v = r() - 0.5, px = 26 + u * 330, py = 128 - Math.sin(u * 2.5 + 0.35) * 34 + v * 46, g = Math.round(mix(118, 246, t) + r() * 14 - 7), L = 46 + r() * 54; hair(x, px, py, -1.15 + u * 1.25 + (r() - 0.5) * 0.8, L * (0.75 + 0.5 * Math.sin(u * 3)) * (r() > 0.94 ? 1.35 : 1), 0.9 + r() * 0.7, 2.6 + r() * 1.6, `rgba(${g},${g - 3},${g - 9},${mix(0.5, 0.95, t)})`); } return c; };
const capPic = () => { // from ear to ear over the skull: thick at the sides, a few wisps on top
  const [c, x] = paper(1600, 420), r = dice(11), N = 4200; for (let k = 0; k < N; k++) { const t = k / N, u = r(), e = Math.abs(u - 0.5) * 2, thick = 0.4 + 0.6 * clamp((e - 0.25) / 0.45, 0, 1); if (r() > thick) continue; const side = u < 0.5 ? -1 : 1, px = 60 + u * 1480, py = 412 - r() * (190 + 90 * e), g = Math.round(mix(142, 246, t) + r() * 16 - 8), up = e < 0.45; hair(x, px, py, -1.57 + side * (up ? 0.5 + r() * 0.5 : -0.15 + (r() - 0.5) * 1.1), (70 + r() * 90) * (up ? 1.55 : 0.75 + e * 0.35), side * (up ? 0.5 + r() * 0.6 : (r() - 0.5) * 1.6), 2 + r() * 1.6, `rgba(${g},${g - 2},${g - 6},${mix(0.28, 0.6, t)})`); } return c; };
const SIDES = [[0, 0.34], [0.28, 0.72], [0.66, 1]], tuft = (i) => () => { const [a, b] = SIDES[i], [c, x] = paper((b - a) * 1600, 420), g = x.createLinearGradient(0, 0, c.width, 0), e = 96 / c.width; x.drawImage((CAP ||= capPic()), -a * 1600, 0); g.addColorStop(0, i ? 'rgba(0,0,0,0)' : '#000'); g.addColorStop(e, '#000'); g.addColorStop(1 - e, '#000'); g.addColorStop(1, i < 2 ? 'rgba(0,0,0,0)' : '#000'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, c.width, 420); return c; }; let CAP = null; // (in three pieces: the far one goes behind the forehead when the head turns)
// a point beside the skull as the camera sees it, however the head is turned: x to the right, y up from the middle of the skull
const skull = (F, x, y) => { const [, , , , , , a, b, c] = F.H.R, l = Math.hypot(1 - a * a, a * b, a * c) || 1, m = Math.hypot(a * b, 1 - b * b, b * c) || 1; return [(x * (1 - a * a)) / l - (y * a * b) / m, 3.6 - (x * a * b) / l + (y * (1 - b * b)) / m, -3.6 - (x * a * c) / l - (y * b * c) / m]; };

// ---------- the doll: a satin bow, lashes, porcelain ----------
const bowPic = () => { // folds are soft stains inside each piece of the ribbon: no outlines
  const [c, x] = paper(560, 380), OFF = 3000, piece = (p, box, stops, folds) => {
    const [n, y] = paper(560, 380), M = x.getTransform(), g = y.createLinearGradient(...box); stops.forEach(([t, k]) => g.addColorStop(t, k)); y.setTransform(M); const path = (z, q) => { z.beginPath(); z.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 6) z.bezierCurveTo(...q.slice(i, i + 6)); }; path(y, p); y.closePath(); y.fillStyle = g; y.fill(); y.globalCompositeOperation = 'source-atop'; y.lineCap = 'round';
    for (const [w, b, k, ...q] of folds) { y.save(); y.setTransform(1, 0, 0, 1, 0, 0); y.shadowColor = k; y.shadowBlur = b; y.shadowOffsetX = OFF; y.translate(-OFF, 0); y.transform(M.a, M.b, M.c, M.d, M.e, M.f); y.strokeStyle = k; y.lineWidth = w; path(y, q); y.stroke(); y.restore(); }
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(n, 0, 0); x.restore();
  };
  const LIGHT = 'rgba(255,226,236,', DEEP = 'rgba(96,14,48,', half = () => { // the left half: an end of the ribbon, the loop, the hollow in it
    piece([268, 200, 232, 230, 194, 290, 146, 356, 166, 346, 186, 352, 206, 372, 236, 316, 266, 262, 284, 214], [170, 350, 280, 200], [[0, '#e0648d'], [0.55, '#c8446f'], [1, '#7d1c41']], [[16, 10, LIGHT + '.5)', 252, 232, 226, 270, 198, 312, 178, 350], [12, 9, DEEP + '.45)', 268, 240, 244, 284, 224, 320, 206, 362]]);
    piece([276, 172, 226, 96, 126, 26, 54, 42, 6, 56, 8, 146, 22, 206, 36, 260, 92, 280, 150, 260, 210, 242, 250, 220, 276, 206], [70, 20, 130, 280], [[0, '#d95b86'], [0.28, '#ee86a7'], [0.6, '#cf4b77'], [1, '#97284f']], [[34, 22, LIGHT + '.75)', 232, 116, 170, 66, 104, 48, 52, 78], [26, 18, DEEP + '.5)', 40, 250, 92, 262, 160, 246, 262, 206], [16, 12, LIGHT + '.45)', 26, 160, 34, 214, 74, 246, 120, 244], [18, 12, DEEP + '.55)', 276, 178, 250, 150, 222, 126, 190, 106], [12, 8, DEEP + '.5)', 276, 198, 244, 216, 212, 228, 176, 236], [9, 7, LIGHT + '.5)', 270, 190, 250, 172, 236, 160, 210, 148]]);
    piece([258, 187, 204, 152, 132, 112, 86, 128, 58, 142, 60, 188, 88, 202, 134, 220, 206, 206, 258, 191], [80, 120, 200, 215], [[0, '#7c1d43'], [0.45, '#a02c57'], [1, '#5b1130']], [[16, 12, LIGHT + '.3)', 84, 190, 126, 210, 180, 204, 226, 194], [14, 12, 'rgba(50,4,24,.55)', 80, 146, 112, 122, 170, 146, 240, 184]]);
  };
  half(); x.save(); x.translate(560, 0); x.scale(-1, 1); half(); x.restore();
  piece([250, 160, 262, 146, 298, 146, 310, 160, 320, 184, 318, 206, 308, 224, 296, 236, 264, 236, 252, 224, 242, 206, 240, 184, 250, 160], [245, 150, 312, 235], [[0, '#e87a9e'], [0.45, '#d5537e'], [1, '#86234a']], [[16, 10, LIGHT + '.7)', 266, 158, 260, 180, 262, 200, 268, 218], [9, 7, DEEP + '.55)', 288, 152, 296, 176, 296, 204, 286, 230], [10, 9, DEEP + '.5)', 252, 226, 268, 238, 292, 238, 308, 226]]); return c;
};
const INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95], FORE = [[103, 104], [67, 69], [109, 108], [10, 151], [338, 337], [297, 299], [332, 333], 334, 296, 336, 9, 107, 66, 105], CHEEK = [116, 117, 118, 101, 36, 203, 206, 207, 187, 147, 123], CHEEK2 = [345, 346, 347, 330, 266, 423, 426, 427, 411, 376, 352], PHIL = [98, 97, 2, 326, 327, 391, 393, 164, 167, 165], NOSE = [6, 196, 198, 129, 98, 2, 327, 358, 420, 419];
function porcelain(F, ctx) { // smooth skin: the face made very small and large again, laid over forehead, cheeks and nose (never over a beard)
  const a = clamp((F.amt - 0.3) / 0.6, 0, 1); if (!a) return; const c = F.q(5), R = F.H.s * 10.5, n = 200, t1 = F.cv('dollA', 96, 96), t2 = F.cv('dollB', 26, 26), t = F.cv('dollC', n, n), k = n / (2 * R), far = (d) => clamp((0.75 - d * F.H.yaw) / 0.3, 0, 1);
  t1.x.imageSmoothingQuality = 'high'; t1.x.drawImage(ctx.canvas, c[0] - R, c[1] - R, 2 * R, 2 * R, 0, 0, 96, 96); t2.x.imageSmoothingQuality = 'high'; t2.x.drawImage(t1.c, 0, 0, 26, 26); const poly = (ids, b, al) => al && F.feather(t.x, ids.map((i) => { const q = i.length ? [0, 1].map((m) => mix(F.q(i[0])[m], F.q(i[1])[m], 0.22)) : F.q(i); return [(q[0] - c[0]) * k + n / 2, (q[1] - c[1]) * k + n / 2]; }), b, 'source-over', `rgba(0,0,0,${al})`);
  poly(FORE, 20, 0.85); poly(CHEEK, 9, 0.85 * far(-1)); poly(CHEEK2, 9, 0.85 * far(1)); poly(PHIL, 5, 0.6); poly(NOSE, 6, 0.9); t.x.globalCompositeOperation = 'source-in'; t.x.imageSmoothingQuality = 'high'; t.x.drawImage(t2.c, 0, 0, n, n); ctx.globalAlpha = a; ctx.drawImage(t.c, c[0] - R, c[1] - R, 2 * R, 2 * R);
  const s = F.H.s, o = (x, y, z, rx, ry, col) => { const p = F.at(x, y, z); ctx.save(); ctx.translate(...p); ctx.rotate(F.roll); ctx.scale(rx * s, ry * s); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, col); g.addColorStop(0.35, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore(); }, b = on(F, 2), h = on(F, 4);
  for (const [i, d] of [[187, -1], [411, 1]]) { const p = on(F, i, -d * 1.2, 0.7), v = clamp((0.5 - d * F.H.yaw) / 0.35, 0, 1); for (const [r, al] of [[2.7, 0.16], [1.5, 0.12]]) o(...p, r, r * 0.88, `rgba(255,70,100,${al * v})`); }
  const lip = (l) => l.forEach((i, j) => { const q = F.q(i); j ? ctx.lineTo(...q) : ctx.moveTo(...q); }); ctx.save(); ctx.beginPath(); lip(LIP); ctx.closePath(); lip(INNER); ctx.closePath(); ctx.lineWidth = 0.2 * s; ctx.lineJoin = 'round'; ctx.fillStyle = ctx.strokeStyle = 'rgba(206,40,80,.4)'; ctx.fill('evenodd'); ctx.globalAlpha = a * 0.45; ctx.stroke(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgba(232,96,128,.55)'; ctx.fill('evenodd'); ctx.clip('evenodd'); ctx.globalCompositeOperation = 'source-over'; const lo = on(F, 17), hi = on(F, 0); o(lo[0], lo[1] - 0.15, lo[2], 1.6, 0.5, 'rgba(110,10,40,.35)'); o(lo[0] - 0.12, lo[1] + 0.42, lo[2], 0.75, 0.24, 'rgba(255,236,242,.55)'); for (const q of [-1, 1]) o(hi[0] + q * 0.42, hi[1] - 0.12, hi[2], 0.32, 0.16, 'rgba(255,230,238,.4)'); ctx.restore();
  for (const q of [-1, 1]) if (q * F.H.yaw < 0.5) o(q * 0.42, b[1] + 0.12, b[2], 0.3, 0.2, 'rgba(70,24,20,.5)'); o(h[0], h[1] + 0.25, h[2], 0.5, 0.38, 'rgba(255,250,246,.4)'); // (two dots of nostrils, a light on the tip)
}
function lashes(F, ctx) { // along the moved lids; they go down with them
  const s = F.H.s, cs = Math.cos(F.roll), sn = Math.sin(F.roll), full = clamp((F.amt - 0.4) / 0.5, 0, 1); ctx.lineCap = ctx.lineJoin = 'round';
  for (const [k, ids] of [[-1, [33, 246, 161, 160, 159, 158, 157, 173, 133]], [1, [263, 466, 388, 387, 386, 385, 384, 398, 362]]]) {
    const a = full * clamp((0.88 - k * F.H.yaw) / 0.2, 0, 1); if (!a) continue; const p = ids.map(F.q), open = F.lid[k < 0 ? 0 : 1]; ctx.globalAlpha = a; ctx.strokeStyle = ctx.fillStyle = 'rgba(24,14,14,.95)';
    const top = [], low = []; for (let i = 0; i <= 24; i++) { const u = (i / 24) * 8, j = Math.min(7, Math.floor(u)), f = u - j, z = [p[Math.max(0, j - 1)], p[j], p[j + 1], p[Math.min(8, j + 2)]], c = [0, 1].map((m) => 0.5 * (2 * z[1][m] + (z[2][m] - z[0][m]) * f + (2 * z[0][m] - 5 * z[1][m] + 4 * z[2][m] - z[3][m]) * f * f + (3 * z[1][m] - z[0][m] - 3 * z[2][m] + z[3][m]) * f ** 3)), w = (0.05 + 0.34 * Math.sin(Math.PI * (i / 24) ** 0.75)) * s; top.push([c[0] + sn * w * 0.55, c[1] - cs * w * 0.55]); low.unshift([c[0] - sn * w * 0.6, c[1] + cs * w * 0.6]); } ctx.beginPath(); [...top, ...low].forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.fill();
    for (let i = 0; i < 13; i++) { const t = i / 12, u = t * 7, j = Math.min(6, Math.floor(u)), f = u - j, X = mix(p[j][0], p[j + 1][0], f), Y = mix(p[j][1], p[j + 1][1], f), L = (1.8 - t * 0.95) * s, dx = k * mix(0.95, -0.25, t), dy = -mix(0.55, 1, Math.min(1, t * 2)) * mix(-0.55, 1, open), at = (m, q) => [X + (dx * m * cs - dy * q * sn) * L, Y + (dx * m * sn + dy * q * cs) * L], w = 0.1 * s, [mx, my] = at(0.75, 0.25);
      ctx.beginPath(); ctx.moveTo(X - w, Y); ctx.quadraticCurveTo(mx, my, ...at(1, 1)); ctx.quadraticCurveTo(mx + w * 1.5, my, X + w, Y); ctx.fill(); }
  }
}

// ---------- the face on the glass: what touches it stays where it is until the head has gone too far, then it slips ----------
const stuck = (F, name, x, y, z, lim) => {
  const s = F.H.s, p = F.at(x, y, z), q = F.spring(name, 500, 20), g = (q.at ||= { x: p[0], y: p[1], slip: 0 }), cs = Math.cos(F.H.roll), sn = Math.sin(F.H.roll); let u = (g.x - p[0]) / s, v = (g.y - p[1]) / s, d = Math.hypot(u, v); if (d > 6) { g.x = p[0]; g.y = p[1]; u = v = d = 0; }
  if (d > lim) g.slip = 1; else if (d < 0.35) g.slip = 0; const k = 1 - Math.exp(-F.dt * (g.slip ? 16 : 0.5)); g.x += (p[0] - g.x) * k; g.y += (p[1] - g.y) * k; const m = Math.min(1, lim / (d || 1)); q.step((u * cs - v * sn) * m, -(u * sn + v * cs) * m, F.dt); return q;
};

// the window itself, one for everybody in the picture: misted over, wiped clear where the faces are, with the print of a hand, drops running down and the light of the sky across it.
// It is fastened to the picture, not to the head: that is what tells it is glass
let MIST = null, WIPE = null, HAND = null; const PANES = new WeakMap(), TAU = Math.PI * 2;
const mist = () => { const [c, x] = paper(240, 160), r = dice(5); x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 0, 240, 160); for (let i = 0; i < 170; i++) { const X = r() * 240, Y = r() * 160, R = 7 + r() * 17, g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, `rgba(0,0,0,${0.2 + r() * 0.3})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(X - R, Y - R, 2 * R, 2 * R); } return c; }; // (glass is never clean: the mist has patches, and they stay in their places)
const wipe = () => { const [c, x] = paper(256, 256), r = dice(23); x.lineCap = 'round'; for (let i = 0; i < 620; i++) { const v = (r() * 2 - 1) * 0.9, l = Math.sqrt(1 - v * v) * 112, y = 128 + v * 116, d = (k) => k * (l + (r() ** 2) * 16 - 11); x.strokeStyle = `rgba(0,0,0,${0.12 + r() * 0.2})`; x.lineWidth = 2.5 + r() * 8; x.beginPath(); x.moveTo(128 + d(-1), y + 5); x.quadraticCurveTo(128, y - 6, 128 + d(1), y + 2); x.stroke(); } return c; }; // (made with a sleeve, to and fro)
const hand = () => { const [c, x] = paper(256, 300), r = dice(31), blob = (f) => { x.shadowColor = '#000'; x.shadowBlur = 5; x.shadowOffsetX = 2000; x.save(); x.translate(-2000, 0); f(); x.restore(); };
  // each finger from the palm outwards: its joints touch the glass less
  for (const [X, Y, a, l, w] of [[74, 148, -0.22, 112, 15], [112, 132, -0.06, 128, 16], [151, 134, 0.09, 120, 15.5], [187, 152, 0.27, 96, 13.5], [52, 212, -0.86, 84, 17]]) blob(() => { const n = 40; x.beginPath(); for (let i = 0; i <= 2 * n; i++) { const k = i <= n ? i / n : 2 - i / n, d = i <= n ? -1 : 1, thin = 1 - 0.3 * Math.exp(-(((k - 0.36) / 0.05) ** 2)) - 0.24 * Math.exp(-(((k - 0.68) / 0.045) ** 2)), e = k > 0.86 ? Math.sqrt(Math.max(0, 1 - ((k - 0.86) / 0.14) ** 2)) : k < 0.1 ? 0.55 + k * 4.5 : 1, u = d * w * thin * e * 0.92, q = k * l; x.lineTo(X + Math.cos(a) * u + Math.sin(a) * q, Y + Math.sin(a) * u - Math.cos(a) * q); } x.fill(); });
  blob(() => { x.beginPath(); x.moveTo(56, 172); x.bezierCurveTo(70, 146, 178, 138, 200, 166); x.bezierCurveTo(212, 196, 206, 240, 186, 268); x.bezierCurveTo(170, 288, 146, 282, 132, 262); x.bezierCurveTo(122, 282, 92, 288, 76, 268); x.bezierCurveTo(48, 240, 44, 198, 56, 172); x.fill(); });
  x.globalCompositeOperation = 'destination-out'; for (const [X, Y, rx, ry, a, k] of [[134, 214, 30, 15, 0.5, 0.75], [120, 186, 52, 5, -0.15, 0.4]]) { x.save(); x.translate(X, Y); x.rotate(a); x.scale(rx, ry); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); } // (the hollow of the hand does not touch)
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.14})`; x.beginPath(); x.arc(r() * 256, r() * 300, 3 + r() * 9, 0, TAU); x.fill(); } return c; };
const paneOf = (F) => { let p = PANES.get(F.ctx); if (!p || F.now < p.now) PANES.set(F.ctx, (p = { now: -1, all: [], left: 0 })); if (p.now !== F.now || !p.left) { p.now = F.now; p.all = []; p.left = 0; } p.all.push(F); p.left++; return p; };
const round = (p, k) => { const c = [0, 1].map((m) => p.reduce((a, q) => a + q[m] / p.length, 0)), q = p.map((v) => [0, 1].map((m) => c[m] + (v[m] - c[m]) * k)), n = q.length, out = []; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const t = j / 4, z = [q[(i + n - 1) % n], q[i], q[(i + 1) % n], q[(i + 2) % n]]; out.push([0, 1].map((m) => 0.5 * (2 * z[1][m] + (z[2][m] - z[0][m]) * t + (2 * z[0][m] - 5 * z[1][m] + 4 * z[2][m] - z[3][m]) * t * t + (3 * z[1][m] - z[0][m] - 3 * z[2][m] + z[3][m]) * t ** 3))); } return out; }; // (a smooth loop through the points)
function onGlass(F, ctx) { // skin pressed pale; what each one breathes
  const S = F.S, s = F.H.s, open = Math.max(jaw(F), clamp((F.Q0[40] - F.Q0[43] - 0.25) / 2.2, 0, 1)), /* (the lips as they are: 13 and 14) */ full = clamp((F.amt - 0.4) / 0.6, 0, 1), m = F.q(14), nose = F.q(2), A = F.q(48), B = F.q(278), tip = F.q(1), wide = Math.hypot(A[0] - B[0], A[1] - B[1]), ell = (c, rx, ry, a) => Array.from({ length: 24 }, (_, i) => { const t = (i / 12) * Math.PI, x = Math.cos(t) * rx, y = Math.sin(t) * ry, b = F.roll + a; return [c[0] + x * Math.cos(b) - y * Math.sin(b), c[1] + x * Math.sin(b) + y * Math.cos(b)]; });
  const touch = [[ell([mix(tip[0], (A[0] + B[0]) / 2, 0.3), tip[1] - 0.55 * s], wide * 0.4, 1.6 * s, 0), 1], [round([50, 101, 36, 206, 216, 192, 147, 123].map(F.q), 0.82), 0.8 * clamp(1.4 + F.H.yaw * 1.6, 0, 1), 0.8], [LIP.map(F.q), 0.45]];
  const breathe = (p, mouth, a0) => { const a = (S.turn = (S.turn || 0) + 2.4); S.puffs.push({ x: p[0] + Math.sin(a) * s * (mouth ? 5 : 1.6), y: p[1] + (mouth ? 0.4 : 1) * s + Math.cos(a * 1.7) * s * (mouth ? 2 : 0.8), r: (mouth ? 5 + open * 3 : 3.2) * s, a: a0, top: mouth ? 0.8 : 0.5, up: a0 ? 0 : 1 }); if (S.puffs.length > 24) S.puffs.shift(); };
  if (!S.puffs) { S.puffs = []; for (let i = 0; i < 4; i++) breathe(m, open > 0.1, 0.25 + open * 0.6); } S.next = (S.next ?? 1) - F.dt * (open > 0.12 ? 3 + open * 7 : 1.1); if (S.next < 0) { S.next = 1; breathe(open > 0.12 ? m : nose, open > 0.12, 0); }
  S.puffs = S.puffs.filter((q) => { if (q.up) { q.a += F.dt * 1.6; if (q.a >= q.top) q.up = 0; } else { q.a *= Math.exp(-F.dt * 0.55); q.r *= Math.exp(-F.dt * 0.12); } return q.up || q.a > 0.02; });
  const c = [m[0], m[1] - s], R = 13 * s, n = 180, k = n / (2 * R), b0 = F.cv('glassC', 90, 90), b = F.cv('glassB', 30, 30), on2 = (p) => p.map((q) => [(q[0] - c[0]) * k + n / 2, (q[1] - c[1]) * k + n / 2]);
  b0.x.imageSmoothingQuality = b.x.imageSmoothingQuality = 'high'; b0.x.drawImage(ctx.canvas, c[0] - R, c[1] - R, 2 * R, 2 * R, 0, 0, 90, 90); b.x.drawImage(b0.c, 0, 0, 30, 30);
  const t = F.cv('glassA', n, n), wing = [A, B].map((q) => ell([mix(q[0], tip[0], 0.12), mix(q[1], tip[1], 0.12)], 1.7 * s, 1.15 * s, 0)); [[touch[0][0], 0.9], [touch[1][0], touch[1][1] * 0.55], [PHIL.map(F.q), 0.3 + 0.6 * clamp((Math.abs(F.H.yaw) - 0.3) / 0.3, 0, 1)], ...wing.map((q) => [q, 0.85])].forEach(([p, a]) => a && F.feather(t.x, on2(p), 4, 'source-over', `rgba(0,0,0,${a})`)); t.x.globalCompositeOperation = 'source-in'; t.x.drawImage(b.c, 0, 0, n, n); ctx.globalAlpha = full; ctx.drawImage(t.c, c[0] - R, c[1] - R, 2 * R, 2 * R); // (pressed skin has no folds)
  for (const [p, a, e = 0.3] of touch) { if (!a) continue; ctx.globalAlpha = full * a; F.feather(ctx, p, e * s, 'soft-light', 'rgba(255,252,244,.9)'); F.feather(ctx, p, e * s, 'source-over', 'rgba(244,226,210,.18)'); }
  ctx.globalAlpha = full; for (const q of [-1, 1]) { const z = F.q(q < 0 ? 97 : 326), y = F.q(q < 0 ? 60 : 290), w = wide; ctx.save(); ctx.translate(mix(z[0], y[0], 0.5) + q * w * 0.03, mix(z[1], y[1], 0.5)); ctx.rotate(F.roll + q * 0.35); ctx.scale(w * 0.115, w * 0.075); const g = ctx.createRadialGradient(0, 0.15, 0, 0, 0, 1); g.addColorStop(0, 'rgba(20,6,6,.95)'); g.addColorStop(0.6, 'rgba(34,12,10,.88)'); g.addColorStop(1, 'rgba(70,26,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore(); }
  F.touch = touch; F.full = full; const p = PANES.get(ctx); if (p && !--p.left) drawPane(p, F, ctx);
}
function drawPane(p, F, ctx) { // (by the last of them, over everybody)
  const all = p.all.filter((f) => f.touch), full = Math.max(...all.map((f) => f.full)); if (!full) return; const dt = (p.dt = (p.dt || 0) + F.dt), size = F.w + 'x' + F.h + ' ' + all.length; if (!p.t || p.size !== size || (p.odd = !p.odd)) { p.dt = 0; p.size = size; makePane(p, all, F, ctx, dt); } // (the mist is slow: made anew every other frame)
  ctx.globalAlpha = full; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(p.t, 0, 0, F.w, F.h);
  // three slanting lights of a pane
  { const s = all.reduce((a, f) => a + f.S.w.s / all.length, 0), X = all.reduce((a, f) => a + f.S.w.x / all.length, 0), Y = all.reduce((a, f) => a + f.S.w.y / all.length, 0); ctx.save(); ctx.translate(X, Y); ctx.rotate(0.6); for (const [o, w, a] of [[-7.5, 2.6, 0.2], [-4.2, 0.8, 0.16], [7, 1.5, 0.16]]) { const g = ctx.createLinearGradient(0, -15 * s, 0, 15 * s); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.45, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect((o - w / 2) * s, -15 * s, w * s, 30 * s); } ctx.restore(); }
  for (const [X, Y, s, a] of p.drops) { ctx.globalAlpha = full * a; ctx.fillStyle = 'rgba(30,40,50,.28)'; ctx.beginPath(); ctx.ellipse(X, Y, 0.34 * s, 0.46 * s, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.ellipse(X - 0.09 * s, Y - 0.14 * s, 0.1 * s, 0.14 * s, 0, 0, TAU); ctx.fill(); }
}
function makePane(p, all, F, ctx, dt) {
  const W = 360, H = Math.max(2, Math.round((W * F.h) / F.w)), K = W / F.w, t = F.cv('glassD', W, H), x = t.x;
  // where it is wiped: it stays until the head has gone too far; the hand lies beside it, on the side with more room
  for (const f of all) {
    const g = f.S, s = f.H.s, c = f.at(0, 1.6, 2); g.w ||= { x: c[0], y: c[1], s, go: 0 }; const d = Math.hypot(c[0] - g.w.x, c[1] - g.w.y) / s; if (d > 3.2) g.w.go = 1; else if (d < 0.8) g.w.go = 0; const e = 1 - Math.exp(-dt * (g.w.go ? 7 : 0.5)); g.w.x += (c[0] - g.w.x) * e; g.w.y += (c[1] - g.w.y) * e; g.w.s += (s - g.w.s) * (1 - Math.exp(-dt * 2));
  }
  for (const f of all) {
    const w = f.S.w, q = w.s, spots = [[-1, 17, 3.5, 0.7], [1, 17, 3.5, 0.7], [-1, 8, 18, 0], [1, 8, 18, 0]].map(([d, a, b, more], i) => { const X = clamp(w.x + d * a * q, 5.6 * q, F.w - 5.6 * q), Y = Math.min(w.y + b * q, F.h - 7 * q); return { i, d, X, Y, ok: more + Math.min(...all.map((o) => Math.hypot(X - o.S.w.x, Y - o.S.w.y) / o.S.w.s - 13), ...all.filter((o) => o !== f && o.S.h?.d).map((o) => Math.hypot(X - o.S.h.x, Y - o.S.h.y) / q - 12)) }; }).sort((a, b) => b.ok - a.ok), h = (f.S.h ||= { a: 0 }), near = spots.find((o) => o.i === h.i), best = spots[0];
    if (h.d && (near.ok < -0.8 || Math.hypot(near.X - h.x, near.Y - h.y) > 5 * q)) h.a -= dt * 3; else if (h.d) h.a = Math.min(1, h.a + dt * 7); if (h.a <= 0) { h.a = 0; h.d = 0; h.i = -1; if (best.ok > -0.4) Object.assign(h, { i: best.i, d: best.d, x: best.X, y: best.Y, s: q, a: h.was ? 0.02 : 1, was: 1 }); }
  }
  x.fillStyle = 'rgba(0,0,0,.92)'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'destination-out'; x.imageSmoothingQuality = 'high'; for (const f of all) { const w = f.S.w, r = 13 * w.s * K; x.drawImage((WIPE ||= wipe()), w.x * K - r * 1.05, w.y * K - r * 1.12, r * 2.1, r * 2.24); } x.globalCompositeOperation = 'source-over';
  for (const f of all) for (const q of f.S.puffs) { const X = q.x * K, Y = q.y * K, r = q.r * K, g = x.createRadialGradient(X, Y, 0, X, Y, r); for (const [u, v] of [[0, 1], [0.4, 0.72], [0.7, 0.28], [1, 0]]) g.addColorStop(u, `rgba(0,0,0,${q.a * v})`); x.fillStyle = g; x.fillRect(X - r, Y - r, 2 * r, 2 * r); }
  // the hand, and drops that run down from it and from the edge of the clear place
  const drops = []; x.globalCompositeOperation = 'destination-out'; x.lineCap = 'round'; for (const f of all) {
    const h = f.S.h, w = f.S.w; if (h.d) { const u = h.s * 13 * K; x.save(); x.translate(h.x * K, h.y * K); x.rotate(h.d * 0.2); x.scale(h.d, 1); x.globalAlpha = h.a; x.drawImage((HAND ||= hand()), -u * 0.5, -u * 0.6, u, u * 1.17); x.restore(); }
    for (const [X, Y, long, wait] of [...(h.d ? [[h.x - h.s * 1.5, h.y + h.s * 5, 9, 0], [h.x + h.s * 1.9, h.y + h.s * 5, 6, 0.43]] : []), [w.x - w.s * 9, w.y + w.s * 9, 7, 0.7], [w.x + w.s * 8, w.y + w.s * 10, 8, 0.25]]) { const u = (F.t / 7 + wait) % 1, y = Y + w.s * long * (1 - (1 - Math.min(1, u * 1.35)) ** 2) * (0.92 + 0.08 * Math.sin(u * 40)), a = clamp(u * 12, 0, 1) * clamp((1 - u) * 5, 0, 1) * (h.d ? h.a : 1); x.globalAlpha = a * 0.85; x.lineWidth = 0.42 * w.s * K; x.beginPath(); x.moveTo(X * K, Y * K); x.lineTo(X * K, y * K); x.stroke(); drops.push([X, y, w.s, a]); }
  }
  for (const f of all) for (const [q, a] of f.touch) if (a) { x.globalAlpha = a > 0.5 ? 1 : a; F.feather(x, q.map((v) => [v[0] * K, v[1] * K]), 0.5 * f.H.s * K, 'destination-out', '#000'); } x.globalAlpha = 1;
  x.globalCompositeOperation = 'destination-in'; x.drawImage((MIST ||= mist()), 0, 0, W, H); x.globalCompositeOperation = 'source-in'; { const u = F.cv('glassE', W / 3, H / 3), v = F.cv('glassF', W / 12, H / 12); u.x.imageSmoothingQuality = v.x.imageSmoothingQuality = 'high'; u.x.drawImage(ctx.canvas, 0, 0, u.c.width, u.c.height); v.x.drawImage(u.c, 0, 0, v.c.width, v.c.height); x.drawImage(v.c, 0, 0, W, H); } x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(228,237,244,.52)'; x.fillRect(0, 0, W, H); p.t = t.c; p.drops = drops;
}
const front = (F) => 1 - 0.8 * clamp((Math.abs(F.H.yaw) - 0.3) / 0.3, 0, 1); // (what is drawn fine about the mouth is let go in strong turns)
const away = (F) => 1 - 0.75 * clamp((F.H.yaw - 0.15) / 0.4, 0, 1); // (the lips do not slide back over the near cheek)
// a soft round or long stain, drawn once: a blush, a shadow (its colour comes from `tint`)
const stain = (w, h, soft) => () => { const c = document.createElement('canvas'), x = c.getContext('2d'), d = x.createImageData((c.width = w), (c.height = h)), r = h / 2, k = soft * 2.6; for (let i = 0; i < w * h; i++) { const X = i % w, Y = (i - X) / w, a = clamp((r - Math.hypot(Math.max(0, r - X, X - w + r), Y - r)) / k, 0, 1); d.data.fill(255, i * 4, i * 4 + 3); d.data[i * 4 + 3] = 255 * a * a * (3 - 2 * a); } x.putImageData(d, 0, 0); return c; }; // (by hand: Safari has no blur for a canvas)
const files = {}, file = (u) => { const i = (files[u] ||= Object.assign(new Image(), { src: '/art/v2/' + u })); return i.complete && i.naturalWidth ? i : null; };
const wood = () => { // the stick without the grey shadow of the table it was photographed on
  const i = file('fxbits/stick.webp'); if (!i) return null; const [c, x] = paper(i.width, i.height); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), p = d.data; for (let k = 0; k < p.length; k += 4) { const m = Math.max(p[k], 1), v = clamp(((m - p[k + 2]) / m - 0.22) / 0.16, 0, 1); p[k + 3] *= v; } x.putImageData(d, 0, 0); return c; };
const stub = () => { const i = wood(); if (!i) return null; const c = document.createElement('canvas'); c.width = 230; c.height = i.height; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 230, i.height); return c; }; // (the stick made short beforehand: a picture squeezed one way only comes out blurred)
const cream = () => { // a spiral of soft folds, grey: it takes the colour of the skin
  const n = 256, [c, x] = paper(n, n), d = x.createImageData(n, n); for (let i = 0; i < n * n; i++) { const X = ((i % n) + 0.5) / n * 2 - 1, Y = Math.floor(i / n) / n * 2 - 1, q = Math.hypot(X, Y), w = Math.sin(2 * Math.atan2(Y, X) + 9 * Math.sqrt(q)), a = clamp((1 - q) / 0.6, 0, 1) * clamp(q * 7, 0, 1); d.data.fill(w < 0 ? 70 : 205, i * 4, i * 4 + 3); d.data[i * 4 + 3] = 255 * a * (w < 0 ? 0.62 * w ** 4 : 0.4 * w ** 4); } x.putImageData(d, 0, 0); return c; };
const NOSTRILS = { at: 1, off: [0, -0.6], r: [3.2, 1.8], from: [0, 2.1], a: (F) => 1 - clamp((Math.abs(F.H.yaw) - 0.12) / 0.06, 0, 1) }; // (stirred nostrils look like a wound: the skin of the nose goes over them; not in a turn, where the room is beside it)

export const PRANKS = {
  // an old one: everything hangs, the mouth has no teeth to hold it, white brows and hair
  oldie: {
    pics: { brow: browPic, cap0: tuft(0), cap1: tuft(1), cap2: tuft(2) },
    tick: (F) => { F.j = lag(F, 'oldie', 110, 6, 1.7, 2); },
    b: [
      { slit: 0, up: -0.16, lo: 0.1, o: lid, two: 1 }, { slit: 2, up: 0, lo: 0.9, o: jaw, s: [2.2, 0.62], up1: [0.9, 2], lo1: [5, 10] },
      { at: [13, 14], r: [6.4, 4.4], f: 'dome', p: 0.15, k: [0.8, 0.62, 0.6] }, { at: [13, 14], r: [5, 3.6], mv: [0, 0, -1.6], turn: 1 }, { at: 61, r: [3, 3], mv: [-0.4, 0.95, -0.3], two: 1 },
      { at: [199, 152], r: [7, 7, 5, 8], mv: [0, 0.7, 1.5], bg: 0, turn: 1 }, { at: [172, 136], r: [5, 6, 6, 6], mv: (F, s) => [-0.8 + F.j.x * s * 0.6, -1.9 + F.j.y, 0.8], two: 1, bg: 0 }, { at: [187, 207], r: [3.4, 3.6], mv: [0.4, 0, -1.2], two: 1 }, { at: 117, r: [3.8, 2.8], mv: [-0.5, 0.1, 1.1], two: 1 },
      { at: 70, r: [3.6, 3], mv: [0.1, -1, 0.3], two: 1 }, { at: 33, r: [2.6, 2.6], mv: [0.2, -0.5, 0], two: 1 }, { at: 230, r: [3, 1.9], mv: [0, -0.45, 0.8], two: 1 },
      { at: [4, 1], r: [4.4, 4.4, 6.5, 3.6], f: 'cone', k: [1.4, 1.2, 1.4] }, { at: [4, 1], off: [0, -0.2], r: [3.2, 3.2, 7.5, 2.6], f: 'dome', p: 0.3, own: 1, k: [1.35, 1.25, 1.4] }, { at: [4, 1], off: [0, -0.2], r: [3.2, 3.2, 7.5, 2.6], f: 'dome', p: 0.3, own: 1, mv: (F) => [F.j.x * 0.6, -1.4 + F.j.y * 0.6, 1.5] },
    ],
    ears: (F) => ({ w: 5.4, h: 9.6, y: -0.4, out: 0.5, tilt: 0.2, swing: clamp(F.j.x * 0.05, -0.12, 0.12) }),
    skin: ({ line, spot }) => {
      const deep = (ids, w, both, dy = 5) => { const sh = (d) => ids.map((q) => (Array.isArray(q) ? [q[0], q[1], (q[2] || 0) + d] : [q, 0, d])); line(sh(dy), w * 1.2, 'rgba(178,172,166,.5)', w, both); line(sh(0), w * 1.5, SOFT, w * 1.8, both); line(sh(0), w * 0.7, 'rgba(44,28,26,.85)', w * 0.5, both); }; // (a groove with a ridge of light under it)
      for (const [d, w, c] of [[2, 3, 0], [15, 4.5, 5], [28, 4.5, 8], [41, 4, 7]]) deep([[103, 12, d + 8], [67, 0, d + 4], [109, -4, d + c], [10, 0, d + 8 + c], [338, 4, d + c], [297, 0, d + 4], [332, -12, d + 8]], w);
      for (const q of [-1, 1]) { const l = [[8, q * 17, 12], [8, q * 10, 0], [9, q * 9, -4], [9, q * 14, -16]]; line(l, 8, SOFT, 9); line(l, 3, DARK, 4); } line([[168, -16, -3], [168, 0, 4], [168, 16, -3]], 8, FAINT, 9); line([[168, -13, -2], [168, 0, 4], [168, 13, -2]], 2.6, DARK, 4); spot([9, 0, 6], 9, 22, [160, 154, 150, 0.6]);
      cheeksFold(line, SOFT, 14); deep([129, 203, 206, 216], 5, true, 0); line([206, 216, 212, [204, -8, -4]], 9, FAINT, 13, true); line([206, 216, 212], 5, 'rgba(70,50,46,.4)', 8, true); // (it runs out softly beside the mouth) for (const l of [[[187, -4, -6], [207, -10, 4], [214, -6, 0], [210, -14, 0]], [[147, 14, 0], [192, -2, -18], [214, -18, -4], [135, 6, -22]], [[147, 2, 14], [213, 6, 0], [192, -10, 18]]]) { const m = l.map(([i, a, b]) => [i, a + 9, b]); line(m, 9, 'rgba(172,166,160,.4)', 12, true); line(l, 13, FAINT, 15, true); line(l, 6.5, 'rgba(84,62,56,.27)', 10, true); }
      deep([226, 31, 228, 229, 230, 231, 232], 4, true); deep([[31, 0, 10], [228, 0, 11], [229, 0, 12], [230, 2, 12], [231, 4, 9]], 3.4, true); spot(230, 48, 20, [104, 84, 92, 0.6], true);
      for (const b of [-15, -5, 5, 15]) line([[130, -3, b * 0.35], [130, -14, b * 0.75], [130, -26, b * 1.5 + 2]], 2.6, 'rgba(48,32,30,.8)', 2.5, true); // crow's feet
      for (let i = -4; i <= 4; i++) { line([[0, i * 9, 0], [0, i * 11.5, -12]], 2.4, DARK, 2.5); if (i) line([[17, i * 9, 4], [17, i * 11.5, 16]], 2.4, SOFT, 3); }
      spot([105, 0, 1], 40, 19, [178, 172, 166, 0.75], true); // (their own dark brow goes grey under the white one)
      spot(4, 50, 46, [152, 118, 114, 0.6]); for (const [i, a, b, r] of [[104, 4, -4, 10], [104, 18, 6, 6], [299, 10, 2, 8], [68, 4, 12, 7], [330, 16, 12, 9], [352, -4, 2, 8], [123, 12, 6, 10], [147, 18, 0, 6], [151, 22, -16, 6], [332, -6, 18, 10]]) for (const q of [1, 0.6]) spot([i, a, b], r * q, r * 0.8 * q, [104, 78, 56, 0.85]);
    },
    mouth: () => ({ tongue: [0.1, 0.6, 0.8] }),
    bits: (F) => { const R = 8.4 + 1.7 * Math.abs(Math.sin(F.H.yaw)), x = F.j.x * 0.2, y = F.j.y * 0.2, Y = F.H.yaw; return [
      ...SIDES.map(([p, q], i) => ({ at: 'back', pic: 'cap' + i, w: 7, a: clamp((0.62 - (i - 1) * Y) / 0.28, 0, 1), path: arc(0, 0, 0, 1, Math.PI * (1.08 - 1.16 * p), Math.PI * (1.08 - 1.16 * q), 7).map(([a, b]) => { const v = 1 - 0.2 * clamp(a * Y * 1.4 - 0.1, 0, 1); return skull(F, (a * R + x) * v, (b * 9.6 + y) * v); }) })),
      ...[-1, 1].filter((s) => s * Y < -0.2).map((s) => { const p = [[7.2, 10, -0.6], [8.2, 6.5, -2.4], [8.5, 3, -3.4], [8.3, -1.6, -3.4]].map(([a, b, c]) => [s * a + x * 0.5, b + y * 0.5, c]); return { at: 'back', pic: s < 0 ? 'cap0' : 'cap2', w: 5.4, a: clamp((-s * Y - 0.2) / 0.25, 0, 1), path: s < 0 ? p.reverse() : p }; }), // (their own hair before the ear, seen in a turn)
      ...[-1, 1].map((s) => { const m = (a, b) => (s < 0 ? a : b), v = F.j.y * 0.35, g = clamp((0.8 - s * F.H.yaw) / 0.6, 0, 1); return { pic: 'brow', up: s < 0 ? 1 : 0, path: [on(F, m(55, 285), -s * 0.4, 0.5, 0.9), on(F, m(52, 282), -s * 0.3 * (1 - g), 0.7 + v * 0.4, 1), on(F, m(70, 300), s * (g * 1.6 - 0.6), 0.4 + v, 0.9)], w: mix(2.2, 3.6, g), a: clamp(g * 3 - 1.4, 0, 1) }; }), // (the far one does not stick out of the profile)
    ]; },
  },
  // a porcelain doll: huge shining eyes that are either open or shut, a mouth like a heart, a bow
  doll: {
    pics: { bow: bowPic, soft: stain(256, 128, 24) },
    relief: 0.4,
    tone: { c: [1, 0.82, 0.75], a: 0.65, like: 0.12, deep: 0.6, red: 0.5 },
    tick: (F) => { F.j = lag(F, 'doll', 180, 7, 1, 1.2); F.lid = F.lid.map((v) => clamp((v - 0.35) / 0.3, 0, 1)); },
    b: [
      { slit: 0, set: 1, up: 1.5, lo: 1.3, o: lid, two: 1, s: [2.3, 0.55], up1: [0.4, 4], lo1: [0.35, 3.6] }, { slit: 2, up: 0.1, lo: 0.6, o: (F) => 0.02 + jaw(F) * 1.3, s: [2, 0.7], up1: [0.9, 1.9], lo1: [5, 10] },
      { at: 10, off: [0, -1.5], r: [14, 14, 12, 6], f: 'dome', p: 0.1, k: [1.2, 1.2, 1.1] }, { at: [4, 1], r: [4.6, 4.6, 5.5, 3.4], f: 'dome', p: 0.25, k: [0.56, 0.6, 0.6] }, { at: 152, r: [12, 12, 7, 9], f: 'dome', p: 0.3, k: [0.84, 0.74, 0.95], turn: 1, bg: 0.25 }, { at: 152, r: [11, 11, 7, 9], mv: [0, 1.2, 0], turn: 1, bg: 0.25 },
      { at: 133, r: [1.9, 9, 7, 5.6], f: 'dome', p: 0.05, k: [1.72, 1.6, 1.2], two: 1, turn: 1 }, { at: [33, 133], r: [4, 5], mv: (F, s) => [F.j.x * s * 0.3, -0.2 + F.j.y * 0.3, 0.9], two: 1 }, { at: [105, 66], r: [4.4, 3], mv: [0, 0.9, 0.2], two: 1 },
      { at: [205, 192], r: [6, 5.6], mv: [-1.2, -0.7, 1.1], two: 1, bg: 0 }, { at: [13, 14], r: [6.4, 4.6], f: 'dome', p: 0.15, k: [0.46, 0.92, 1.1] }, { at: 0, r: [0.8, 1.2], mv: [0, -0.3, 0], a: front }, { at: 37, r: [1, 1.6], mv: [0, 0.45, 0.2], two: 1, a: front }, { at: 61, r: [1.4, 1.6], mv: [0.1, 0.45, 0], two: 1, a: front },
    ],
    skin: ({ x, S, spot }) => { const g = x.createLinearGradient(0, 40, 0, 150); g.addColorStop(0, '#808080'); g.addColorStop(1, '#989594'); x.fillStyle = g; x.fillRect(0, 0, S, S); /* (no step at the hairline) */ for (const i of [9, 107, 55]) spot(i, 40, 30, [160, 156, 154, 0.6], true); for (const [i, a, b] of [[159, 0, -14], [230, 0, 8], [133, 6, 4]]) spot([i, a, b], 44, 26, [186, 178, 174, 0.6], true); spot(164, 44, 30, [172, 140, 134, 0.75]); },
    eyes: (F, i) => ({ side: 0.07, gaze: [-Math.sin(F.H.yaw) * (F.H.yaw * (i ? 1 : -1) < 0 ? 0.24 : 0), 0], ball: 0.7 + 0.35 * clamp(F.H.yaw * (i ? 1 : -1) - 0.25, 0, 0.6), up: 0, iris: 0.78, pupil: 0.46, red: 0, lid: 0.3, c1: [0.08, 0.2, 0.62], c2: [0.42, 0.72, 1], shine: 1, follow: 0.45 }), mouth: () => ({ top: [0.8, 0.7, 0.25], tongue: [0, 0.6, 0.7] }),
    bits: (F) => { const w = 5.6, h = 3.8, a = -0.28 + clamp(F.j.x * 0.06, -0.2, 0.2), X = 4.2, Y = 11.2 + F.j.y * 0.2, q = (u, v, d = 0) => [X + u * w * Math.cos(a) - v * h * Math.sin(a), Y + u * w * Math.sin(a) + v * h * Math.cos(a) - d, 1.2 - Math.abs(u) * 1.2]; return [{ pic: 'soft', tint: [0.12, 0.05, 0.05], a: 0.5, quad: [q(-1, 0.85, 0.5), q(1, 0.85, 0.5), q(-1, -0.85, 0.5), q(1, -0.85, 0.5)] }, { pic: 'bow', light: 0.96, quad: [q(-1, 1), q(1, 1), q(-1, -1), q(1, -1)] }]; },
    draw(F, ctx) { porcelain(F, ctx); lashes(F, ctx); },
  },
  // the face against the glass of the camera
  glass: {
    relief: 0.45,
    tick: (F) => { paneOf(F); F.n = stuck(F, 'nose', 0, -0.5, 7, 1); F.m = stuck(F, 'lips', -1, -4.4, 5.5, 1.8); F.k = stuck(F, 'cheek', -4.5, -1.5, 4, 1); },
    b: [
      { slit: 2, up: 0.1, lo: 0.5, o: (F) => 0.1 + jaw(F) * 1.6, s: [2.2, 0.6], up1: [0.9, 2], lo1: [5, 10] },
      { at: 1, r: [10, 10], f: 'dome', p: 0.2, k: [1.06, 1, 0.3], bg: 0 }, { at: 205, r: [5.5, 6], f: 'dome', p: 0.3, k: [1.25, 1.15, 0.3], bg: 0 }, { at: 205, r: [6, 6.5], mv: (F) => [-1.4 + F.k.x, 0.8 + F.k.y, 0.8], bg: 0 }, { at: [145, 230], r: [3.4, 2.6], mv: [-0.2, 0.75, 0.2] }, { at: 105, r: [4, 3], mv: [0, 0.7, 0] }, { at: 425, r: [5, 6], mv: (F) => [0.4 + F.k.x * 0.5, 0.6 + F.k.y * 0.5, 0.4], bg: 0 },
      { at: [13, 14], r: [6, 5], f: 'dome', p: 0.25, k: [1.2, 1.9, 0.4], a: away }, { at: [13, 14], r: [6, 4.6], ang: -0.27, a: away }, { at: [13, 14], r: [6.5, 4.8], f: 'dome', p: 0.1, a: away, mv: (F) => [-1.7 + F.m.x, F.m.y, 0.5] },
      { at: [4, 1], r: [6.4, 6.4, 5.4, 2.7], f: 'dome', p: 0.3, own: 1, k: [1.6, 1.35, 0.2] }, { at: [2, 97, 326], r: [3.4, 3.4, 1.7, 1.5], own: 1, k: [1.1, 1.75, 1] }, { at: [4, 1], r: [5.4, 5.4, 5, 2.9], f: 'dome', p: 0.2, own: 1, mv: (F) => [F.n.x, 1.2 + F.n.y, 0.6] },
    ],
    skin: ({ spot, line }) => { spot(4, 70, 46, [160, 146, 142, 0.85]); spot(205, 60, 56, [146, 134, 130, 0.7]); spot(48, 26, 24, [186, 182, 180, 0.8], true); cheeksFold(line, SOFT, 6); },
    mouth: () => ({ top: [0.86, 1.1, 0.3], bot: [0.74, 0.9, 0.3], tongue: [0.2, 0.56, 0.8] }),
    draw(F, ctx) { onGlass(F, ctx); },
  },
  // the features are stirred round the nose like cream in a cup; they wind and unwind by themselves, a quick movement winds them up
  whirl: {
    relief: 0.5, pics: { cream },
    tick: (F) => {
      const S = (F.S.me ||= {}), t = F.t - (S.t0 ??= F.t), w = F.spring('whirl', 60, 4.6); w.step(clamp(Math.abs(F.vel[0]), 0, 0.5), 0, F.dt); F.j = lag(F, 'cream', 120, 6, 1.2, 1.4);
      F.wind = 1.05 + 0.35 * Math.cos(t * 1.05) + 0.06 * Math.sin(t * 5.2) + w.x; S.w = clamp(F.wind, -1.2, 1.55) * (1 - 0.22 * Math.max(jaw(F), F.ex.smile || 0)); const soft = (name, v) => { const q = F.spring(name, 60, 14, v); q.step(v, 0, F.dt); if (Math.abs(q.x) > Math.abs(v)) { q.x = v; q.vx = 0; } return q.x; }, all = clamp(S.w, -0.9, 0.95) * (1 - 0.6 * jaw(F)), wind = S.w * (1 - 0.92 * clamp((Math.abs(F.H.yaw) - 0.2) / 0.46, 0, 1)); // (it lets go at once when the head turns, but winds up slowly when it comes back)
      F.wind0 = S.w; F.wind = soft('wind', wind); F.core = soft('core', wind * (1 - 0.95 * clamp((Math.abs(F.H.yaw) - 0.08) / 0.12, 0, 1))); F.near = [1, -1].map((s) => soft('near' + s, clamp((s * F.H.yaw - 0.14) * 3, 0, 1) * all)); // (from the side the nose is an edge: there the near cheek is stirred instead)
    },
    b: [
      { slit: 0, set: 1, up: 1.2, lo: 1.05, o: lid, two: 1, s: [2.1, 0.55], up1: [0.4, 4], lo1: [0.35, 3.6] }, { slit: 2, up: 0.1, lo: 0.5, o: jaw, s: [2.4, 0.62], up1: [0.9, 1.9], lo1: [5, 10] },
      { at: 133, r: [2.2, 7.5, 6, 6], f: 'dome', p: 0.1, k: [1.36, 1.4, 1.15], two: 1 }, { at: [13, 14], r: [7, 5], f: 'dome', p: 0.1, k: [1.35, 1.35, 1.1], a: (F) => 1 - 0.9 * clamp((Math.abs(F.H.yaw) - 0.2) / 0.25, 0, 1) }, { at: [4, 1], r: [5, 5], f: 'dome', p: 0.3, k: [1, 1, 0.45] },
      { at: 4, off: [0, 0.4], r: [7.6, 7.6, 9.5, 8], bg: 0.4, ang: (F) => F.wind * 0.6 }, { at: 4, off: [0, 0.4], r: [7.4, 7.4, 8.4, 7.6], bg: 0.4, ang: (F) => F.wind * 0.6 }, { at: 4, r: [4.6, 4.6], ang: (F) => F.core * 0.6 }, { at: 50, r: [7.4, 7.4], bg: 0.6, ang: (F) => F.near[0] }, { at: 280, r: [7.4, 7.4], bg: 0.6, ang: (F) => F.near[1] },
      { at: 4, r: [4, 4], mv: (F) => [F.j.x, F.j.y, 0.8] },
    ],
    skin: ({ line }) => { cheeksFold(line, SOFT, 6); for (const l of [[4, 5, 197, 168, 9, 151, 10], [4, 48, 203, 207, 214, 135], [4, 198, 36, 50, 117]]) line(l, 6, SOFT, 9, l[1] !== 5); line([[48, 6, -14], [142, 0, -4], [100, 0, -4], [117, 0, 6], [111, -10, 8]], 9, SHINE, 12, true); },
    patch: [NOSTRILS],
    eyes: (F) => ({ ball: 0.66, up: 0, iris: 0.45, pupil: 0.42, red: 0.4, lid: 0.35, follow: 0.7, gaze: [-Math.sin(F.H.yaw) * 0.25, 0] }),
    mouth: (F) => ({ top: [0.86, 1.15, 0.3], bot: [0.74, 0.9, 0.4], tongue: [0.3, 0.56, 0.8], turn: Math.atan2(F.Q[308 * 3 + 1] - F.Q[78 * 3 + 1], F.Q[308 * 3] - F.Q[78 * 3]) }), // (the teeth turn with the stirred lips)
    bits: (F) => [-1, 1].map((s) => { // from the side the whirl is seen on the near cheek: a spiral in the skin that winds with it
      const n = F.near[s < 0 ? 0 : 1], c = on(F, s < 0 ? 50 : 280, s * 0.1, -0.7, 0.3), r = 5.8, t = F.wind0 * 1.4, p = (x, y) => { const u = x * Math.cos(t) - y * Math.sin(t), v = x * Math.sin(t) + y * Math.cos(t); return [c[0] + s * u * r * 0.8, c[1] + v * r, c[2] - u * r * 0.6]; };
      return { pic: 'cream', skin: 1, a: 0.85 * clamp(Math.abs(n) * 1.6 - 0.1, 0, 1), quad: [p(-1, 1), p(1, 1), p(-1, -1), p(1, -1)] };
    }),
  },
  // the tongue rolls out of the open mouth, longer than the chin, swings and licks
  tongue: {
    pics: { soft: stain(256, 128, 14) },
    need: ['tongue'],
    tick: (F) => {
      const S = (F.S.me ||= {}), Q = F.Q0, gap = clamp((Q[13 * 3 + 1] - Q[14 * 3 + 1] - 0.35) / 1.6, 0, 1), open = Math.max(jaw(F) * 1.3, F.ex.jaw > 0.02 ? gap : 0), t = F.t - (S.t0 ??= F.t); S.hold = open > (S.hold > 0 ? 0.1 : 0.2) ? 0.35 : (S.hold || 0) - F.dt; // (it stays out between two words)
      const go = S.hold > 0 ? 0.62 + 0.38 * clamp(open, 0, 1) : t % 7 > 6.1 ? 0 : 0.24; // with the mouth shut its tip looks out between the lips, and is drawn in for a moment now and then
      F.lg = F.spring('long', 70, 9, go).step(go, 0, F.dt).x; F.shy = 1 - clamp((F.lg - 0.3) / 0.3, 0, 1); F.gap = gap; F.j = lag(F, 'tongue', 60, 4, 3.2, 3.4);
      const n = Math.floor(t / 4.6), p = t - n * 4.6; F.lick = F.spring('lick', 90, 8).step(p > 2.9 && p < 4.1 ? (n % 2 ? -1 : 1) : 0, 0, F.dt).x;
    },
    b: [
      { slit: 0, set: 1, up: 1.3, lo: 1.1, o: lid, s: [2.1, 0.55], up1: [0.4, 4], lo1: [0.35, 3.6] }, { slit: 1, set: 1, up: 0.95, lo: 1, o: lid, s: [2.1, 0.55], up1: [0.4, 4], lo1: [0.35, 3.6] }, { slit: 2, up: 0.2, lo: (F) => 0.3 + 1.6 * clamp(F.lg, 0, 1), o: (F) => clamp(F.lg * 1.2 - 0.16 * F.shy, 0, 1.1), s: [2.6, 0.6], up1: [0.9, 2], lo1: [5, 10] },
      { at: 133, r: [1.9, 8, 6, 5.4], f: 'dome', p: 0.05, k: [1.34, 1.36, 1.15], two: 1 }, { at: 33, r: [4, 4], mv: [0, 0.7, 0.6] }, { at: [105, 66], r: [4.4, 3.4], mv: [0, 1.4, 0.3] }, { at: [334, 296], r: [4.4, 3.4], mv: [0, 0.2, 0.3] },
      { at: [13, 14], r: [9, 9, 6.5, 8], f: 'dome', p: 0.05, k: [1.62, 1.35, 1.15], bg: 0.25 }, { at: 61, r: [3.8, 4], mv: [-0.7, 0.9, -0.3], two: 1 }, { at: 152, r: [11, 11, 7, 10], mv: [0, -1, 0.2], bg: 0 },
    ],
    skin: ({ line, spot }) => { cheeksFold(line, DARK, 6); line([226, 31, 228, 229, 230, 231, 232], 5, SOFT, 7, true); spot(4, 44, 40, [154, 120, 116, 0.6]); line([78, 95, 88, 178], 4, DARK, 3, true); },
    eyes: (F, i) => ({ ball: 0.56, up: 0.05, iris: 0.44, pupil: 0.46, red: 0.4, lid: 0.35, gaze: [i ? -0.34 : 0.34, i ? 0.12 : -0.16], follow: 0.6 }), mouth: (F) => ({ top: [0.9, 1.4, 0.3 + 1.3 * F.shy * clamp(1 - F.gap * 8, 0, 1)], tongue: [0.5, 0.62, 1.2] }),
    bits: (F) => {
      const g = clamp(F.lg, 0, 1.2); if (g < 0.05) return []; const R = F.H.R, N = 28, L = 13 * g, sy = Math.sin(F.H.yaw), p0 = on(F, 14, -sy * mix(1.6, 0.7, F.shy), clamp((F.Q[13 * 3 + 1] - F.Q[14 * 3 + 1]) * mix(0.42, 0.3, F.shy), 0.2, 2.8) + 0.7 * clamp(1 - g / 0.22, 0, 1), -0.8), path = []; let x = p0[0], y = p0[1], z = p0[2];
      for (let i = 0; i <= N; i++) { path.push([x, y, z]); const u = i / N, a = clamp(g * 1.5 - 0.5, 0, 1) * (F.lick * 2.3 * u ** 1.4 + F.j.x * 0.42 * u + (-R[3] * 0.7) * u + Math.sin(F.t * 2.3) * 0.12 * u), d = L / N, f = clamp(1 - u * 5, 0, 1); x += Math.sin(a) * d; y -= Math.cos(a) * d * (1 - 0.5 * f); z += d * (f * mix(1, 0.4, F.shy) * 1.1 - (u > 0.3 ? 0.11 : 0)); }
      const w = [3.6, 5, 5.4, 5.4, 5.4].map((v) => v * (1 - 0.32 * Math.abs(sy)) * clamp(0.45 + g * 0.8, 0, 1)); return [{ pic: 'soft', tint: [0, 0, 0], a: 0.5 * clamp((g - 0.12) / 0.7, 0, 1), path: path.slice(7).map((p) => [p[0] + 0.3, p[1] - 0.55, p[2]]), w: 6.6 }, { pic: 'tongue', path, w, shade: [0.72, 1.2], tint: [1.08, 0.92, 0.94], root: 0.16 }];
    },
  },
  // a wooden nose that grows with every word and shrinks when they are silent
  fibber: {
    pics: { cheek: stain(128, 128, 22), bar: stain(256, 64, 10), wood, stub, ear: () => file('ear.webp') },
    need: ['stick'],
    tick: (F) => {
      const S = (F.S.me ||= {}), j = jaw(F), dt = F.dt; if (S.n === undefined) { S.n = 0.42 + 0.58 * j; S.talk = 0; S.hush = 9; S.was = j; S.side = F.H.yaw < -0.05 ? -1 : 1; }
      S.talk += (Math.abs(j - S.was) / dt - S.talk) * Math.min(1, dt * 6); S.was = j; if (S.talk > 0.35) S.hush = 0; else S.hush += dt; // (words are a jaw that moves, not one that hangs open)
      S.n = clamp(S.n + dt * (S.hush < 0.5 ? 0.3 : S.hush > 2.5 ? -0.12 : 0), 0.18, 1); F.n = F.spring('grow', 260, 9, S.n).step(Math.round(S.n * 14) / 14, 0, dt).x; // (in little jerks: it creaks)
      if (F.H.yaw * S.side < -0.14) S.side = -S.side; F.sd = F.spring('side', 90, 9, S.side).step(S.side, 0, dt).x; F.j = lag(F, 'stick', 260, 7, 1.2, 1.4); F.red = clamp((F.n - 0.3) / 0.6, 0, 1);
    },
    b: [
      { at: [4, 1], off: [0, 0.3], r: [4, 3.8], f: 'dome', p: 0.2, k: [0.92, 0.74, 0.7] }, { at: 4, r: [3.4, 3.4], mv: (F) => [F.sd * 1.1 * (1 - Math.abs(F.H.yaw)), 0.5, 0.6] }, { at: 107, r: [3.2, 3.6], mv: (F) => [0.3, 0.9 + F.red * 0.9, 0.4], two: 1 }, { at: 70, r: [3.4, 3], mv: (F) => [0.2, -0.5 - F.red * 0.6, 0], two: 1 },
      { slit: 0, set: 1, up: 1.1, lo: 0.95, o: lid, two: 1, s: [2.1, 0.55], up1: [0.4, 4], lo1: [0.35, 3.6] }, { at: 133, r: [2.2, 7.5, 6, 6], f: 'dome', p: 0.1, k: [1.24, 1.24, 1.1], two: 1 }, { at: 61, r: [3, 3.4], mv: (F) => [-0.5, -0.7 * F.red, 0], two: 1 }, { slit: 2, up: 0.1, lo: 0.4, o: jaw, s: [2.4, 0.62], up1: [0.9, 1.9], lo1: [5, 10] },
    ],
    skin: ({ line, spot }) => { spot(4, 46, 42, [116, 92, 52, 0.95]); for (const s of [0, 1]) line(s ? [[291, 6, 4], [422, 4, 0], [430, 4, 0], [394, 0, 0], [378, 0, 6]] : [[61, -6, 4], [202, -4, 0], [210, -4, 0], [169, 0, 0], [149, 0, 6]], 5, 'rgba(40,26,22,.8)', 2); cheeksFold(line, SOFT, 6); line([[69, 0, -2], [108, 0, -12], [151, 0, -2], [337, 0, -12], [299, 0, -2]], 5, SOFT, 7); line([[67, 0, 10], [109, 0, -2], [10, 0, 12], [338, 0, -2], [297, 0, 10]], 4, SOFT, 6); },
    eyes: (F, i) => ({ ball: 0.56, up: 0.05, iris: 0.52, pupil: 0.42, red: 0.4, lid: 0.35, gaze: [-F.sd * 0.3 * F.red, 0.1 * F.red] }), mouth: () => ({ top: [0.8, 1.1, 0.3], bot: [0.7, 0.85, 0.4], tongue: [0.3, 0.56, 0.8] }),
    bits: (F) => {
      const y = F.H.yaw, a = F.sd * clamp(1.15 - Math.abs(y) * 0.9, 0.35, 1.15) + F.j.x * 0.1, up = 0.24 + 0.7 * (1 - Math.min(1, Math.abs(F.sd))) + F.j.y * 0.1, L = mix(4.4, 17, F.n), d = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)], p0 = on(F, 4, -d[0] * 1.5, -d[1] * 1.5 - 0.35, -d[2] * 1.5), N = 8;
      const path = Array.from({ length: N + 1 }, (_, i) => { const u = i / N, b = u * u * L * 0.05; return [p0[0] + d[0] * L * u + F.j.x * b, p0[1] + d[1] * L * u + F.j.y * b, p0[2] + d[2] * L * u]; }), w = 4.3, blush = (s) => { const c = on(F, s < 0 ? 205 : 425, s * 0.4, 0.7, 0.4), r = 3; return { pic: 'cheek', tint: [0.86, 0.12, 0.1], a: 0.36 * F.red * clamp(1.2 - s * y * 2.6, 0, 1), quad: [[c[0] - r, c[1] + r, c[2]], [c[0] + r, c[1] + r, c[2]], [c[0] - r, c[1] - r, c[2]], [c[0] + r, c[1] - r, c[2]]] }; };
      const ear = (s) => { const o = (s < 0 ? 234 : 454), k = 5.8, h = 8.4, at = (u, v) => on(F, o, s * (u * k * 0.9 + v * 1.1 - 0.9 + Math.abs(Math.sin(y))), 1.2 + v * h - u * 0.2, 0.4 - u * k * 0.44); return { at: 'back', pic: 'ear', skin: 1, root: 0.2, tint: [1 + 0.1 * F.red, 1 - 0.35 * F.red, 1 - 0.37 * F.red], quad: [at(0, 0.5), at(1, 0.5), at(0, -0.5), at(1, -0.5)] }; };
      return [ear(-1), ear(1), blush(-1), blush(1), { pic: 'bar', tint: [0, 0, 0], a: 0.4 * clamp((0.42 - Math.abs(y)) / 0.2, 0, 1), path: path.slice(0, 6).map((p) => [p[0], p[1] - 1.2, p[2]]), w: 3.4 }, { ...(L < w * 3 ? { pic: 'stub' } : { pic: 'wood' }), path, w, root: 2.3 / L, light: 1.3 }];
    },
  },
};
