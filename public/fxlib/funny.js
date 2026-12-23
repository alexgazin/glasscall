// The funny faces: what each of them does to the moulded mesh (mold.js says what the brushes mean; distances are in the units of the mesh, x is minus on the viewer's left, `two` does the same on the other side).
// The person's own face stays alive under every one: it blinks, looks about, speaks, lifts its brows; heavy parts lag behind a quick movement of the head.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const jaw = (F) => clamp((F.ex.jaw || 0) * 1.25, 0, 1), lid = (F, i) => F.lid[i] * (1 + 0.16 * Math.max(F.ex.wide || 0, (F.ex.browUp || 0) * 0.7));
const lag = (F, name, k, c, much, most) => { const s = F.spring(name, k, c); s.step(clamp(-F.vel[0] * much, -most, most), clamp(F.vel[1] * much, -most, most), F.dt); return s; }; // (x to the viewer's right, y up)
const DARK = 'rgba(58,40,36,.62)', SOFT = 'rgba(84,62,56,.5)', FAINT = 'rgba(96,78,72,.45)', SHINE = 'rgba(168,164,160,.5)';
const cheeksFold = (line, c = SOFT, w = 5) => line([129, 203, 206, 216, 212], w, c, 7, true); // from the wing of the nose around the corner of the mouth
const frown = (line, c = DARK) => { line([[9, -13, 4], [8, -11, 6], [168, -14, 2]], 4, c, 5); line([[9, 13, 4], [8, 11, 6], [168, 14, 2]], 4, c, 5); };

const LIP = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], GREEN = [0.36, 0.92, 0.2], arc = (x, y, z, r, a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [x + Math.cos(t) * r, y + Math.sin(t) * r, z]; }), ring = (x, y, z, r) => arc(x, y, z, r, 0, Math.PI * 2, 56);

export const FUNNY = {
  // a slab of a chin in front of the neck, everything else small and cross
  chin: {
    tick: (F) => { F.j = lag(F, 'chin', 120, 8, 1.7, 2.2); },
    b: [
      { at: 1, off: [0, 2], r: [7.2, 7.2, 6.4, 6], f: 'dome', p: 0.35, k: [0.8, 0.8, 0.9] }, { at: 152, off: [0, 1.6], r: [12, 12, 6.4, 12], f: 'dome', p: 0.2, k: [1.62, 1.42, 1.25], bg: 0 }, { at: 152, r: [13, 13, 9, 12], f: 'dome', p: 0.3, mv: (F) => [F.j.x, -2.9 + F.j.y, 0.8], bg: 0 }, { at: 152, r: [13, 13, 9, 13], f: 'dome', p: 0.4, mv: [0, -2.2, 0.8], bg: 0 }, { at: [13, 14], r: [6, 5], f: 'dome', p: 0.1, k: [0.7, 0.6, 1] }, { at: 17, r: [4.6, 3], mv: [0, 0.9, 0.3] },
      { at: [172, 136], r: [6, 6, 5, 7], mv: [-1.6, -2, 0.4], two: 1, bg: 0 }, { at: 107, r: [2.6, 2.6], mv: [0.3, -1.05, 0.4], two: 1 }, { at: 70, r: [3.2, 2.8], mv: [0, 1, 0], two: 1 }, { at: 61, r: [2.2, 2.2], mv: [0.2, -0.8, 0], two: 1 },
    ],
    skin: ({ line, spot }) => { frown(line); cheeksFold(line, FAINT, 4); line([200, 199, 175, 152], 9, DARK, 9); spot(200, 34, 26, [160, 156, 150, 0.5]); line([[200, -34, 4], [199, -36, 8], [175, -34, 6]], 10, SHINE, 14); line([[200, 34, 4], [199, 36, 8], [175, 34, 6]], 10, SHINE, 14); line([84, 17, 314], 5, SOFT, 6); },
  },
  // broad and heavy below, small eyes close together
  heavy: {
    tick: (F) => { F.j = lag(F, 'heavy', 110, 7, 1.9, 2.4); },
    b: [
      { slit: 2, up: 0.3, lo: 0.95, o: (F) => 1 + jaw(F) * 0.7, s: [2.4, 0.7], up1: [0.9, 2.2], lo1: [5, 10] },
      { at: 152, off: [0, 3.6], r: [14, 14, 9, 12], f: 'dome', p: 0.1, k: [1.5, 1.22, 1.15], bg: 0 }, { at: [172, 58], r: [8, 9, 8, 8], mv: (F, s) => [-2.6 + F.j.x * s, -1.2 + F.j.y, 0.5], two: 1, bg: 0 }, { at: 205, r: 4.8, mv: [-0.8, -0.5, 1.3], two: 1 }, { at: 152, r: [10, 10, 6, 9], mv: (F) => [F.j.x * 0.7, -1.7 + F.j.y, 0.6], bg: 0 },
      { at: [33, 133], r: [3.8, 3.4], f: 'dome', p: 0.3, k: [0.7, 0.74, 1], two: 1 }, { at: [33, 133], r: [3.6, 4], mv: [0.7, 0, 0], two: 1 }, { at: [105, 66], r: [4, 2.8], mv: [0.3, 0.5, 0], two: 1 }, { at: 10, r: [9, 9, 9, 6], k: [0.84, 0.92, 1] }, { at: [13, 14], r: [7, 5], f: 'dome', p: 0.1, k: [1.35, 1.15, 1.1] },
    ],
    skin: ({ line, spot }) => { cheeksFold(line, DARK, 6); line([212, 202, 204, 194], 5, FAINT, 8, true); line([149, 176, 148, 152, 377, 400, 378], 7, SOFT, 9); spot(205, 60, 60, [156, 140, 134, 0.4], true); },
    mouth: () => ({ top: [0.74, 1.5, 0.35], bot: [0.62, 1.2, 0.45], tongue: [0.1, 0.5, 0.9] }),
  },
  // eyes gone up under the lids, a broad grin right under the nose
  skyward: {
    b: [
      { slit: 0, set: 1, up: 0.95, lo: 0.9, o: lid, two: 1, up1: [0.35, 3.4], lo1: [0.3, 3] }, { slit: 2, up: 0.1, lo: 1.7, o: (F) => 1 + jaw(F) * 0.6, s: [2.6, 0.62], up1: [0.9, 2], lo1: [5, 10] },
      { at: [172, 136], r: [7, 7, 7, 7], mv: [1.5, 0.4, 0], two: 1 }, { at: 133, r: [2.4, 7, 5, 5], f: 'dome', p: 0.1, k: [1.3, 1.24, 1.1], two: 1 }, { at: [105, 66], r: [4.4, 3.6], mv: [0, 1.2, 0.3], two: 1 },
      { at: [13, 14], r: [7, 4], mv: [0, 0.6, 0.3] }, { at: 61, r: [3.8, 4], mv: [-1.3, 1.25, -0.5], two: 1 },
    ],
    skin: ({ line }) => { cheeksFold(line, DARK, 6); line([[67, 0, 10], [109, 0, 4], [10, 0, 14], [338, 0, 4], [297, 0, 10]], 4, SOFT, 6); line([[69, 0, -6], [108, 0, -10], [151, 0, -6], [337, 0, -10], [299, 0, -6]], 4, SOFT, 6); line([226, 31, 228, 229, 230], 4, FAINT, 6, true); },
    eyes: () => ({ ball: 0.56, up: 0.02, iris: 0.5, pupil: 0.4, red: 0.8, follow: 0.35, gaze: [0, 0.74], lid: 0.45 }), mouth: () => ({ top: [0.92, 1.35, 0.25], bot: [0.76, 1.05, 0.25], tongue: [0.1, 0.5, 0.6] }),
  },
  // a long soft nose, big ears, everything sad
  nosey: {
    tick: (F) => { F.j = lag(F, 'nose', 130, 6, 2.4, 2.8); },
    b: [
      { slit: 2, up: 0.4, lo: 1.8, o: (F) => 0.8 + jaw(F) * 0.6, s: [2.2, 0.62], up1: [0.8, 1.8], lo1: [5, 10] }, { at: [13, 14], r: [6, 4.6], k: [0.76, 1, 1] }, { at: [14, 17], r: [11, 11, 7.5, 12], f: 'dome', p: 0.2, mv: [0, -1.7, 0], bg: 0 },
      { at: [33, 133], r: [3.6, 4], mv: [0.7, 0, 0], two: 1 }, { at: 33, r: [2.6, 2.6], mv: [0.1, -0.8, 0], two: 1 }, { at: 107, r: [3.2, 3.4], mv: [0, 1.5, 0.2], two: 1 }, { at: 70, r: [3.4, 2.8], mv: [0.2, -1, 0], two: 1 },
      { at: [4, 1], r: [4.4, 4.4, 6.5, 3.6], f: 'cone', k: [1.7, 1.2, 1.5] }, { at: [4, 1], off: [0, -0.2], r: [3.3, 3.3, 7.5, 2.6], f: 'dome', p: 0.3, own: 1, k: [1.55, 1.3, 1.6] }, { at: [4, 1], off: [0, -0.2], r: [3.3, 3.3, 7.5, 2.6], f: 'dome', p: 0.3, own: 1, mv: (F) => [F.j.x, -2.5 + F.j.y, 3.2] }, { at: 1, r: [2.6, 2.6, 2.4, 2.2], own: 1, mv: (F) => [F.j.x * 0.4, -0.7 + F.j.y * 0.4, 0.8] },
    ],
    ears: (F) => ({ w: 5, h: 8, y: 0.8, out: 0.5, swing: clamp(F.j.x * 0.05, -0.12, 0.12) }),
    skin: ({ line, spot }) => { spot(4, 70, 66, [150, 116, 112, 0.7]); spot(1, 34, 26, [156, 122, 118, 0.4]); line([[5, -8, -6], [4, -9, 0]], 7, SHINE, 9); line([226, 31, 228, 229, 230, 231, 232], 6, DARK, 8, true); spot(230, 48, 26, [92, 74, 84, 0.6], true); cheeksFold(line, DARK, 6); line([[69, 0, -4], [108, 0, -14], [151, 0, -4], [337, 0, -14], [299, 0, -4]], 4, SOFT, 6); },
    mouth: () => ({ top: [0.86, 1.1, 0.45], tongue: [0.3, 0.6, 0.9] }),
  },
  // round green glasses with thick lenses, a sulky mouth
  specs: {
    b: [
      { at: [13, 14], r: [5, 4], f: 'dome', p: 0.2, k: [0.66, 1.25, 1.35] }, { at: [13, 14], r: [4, 3], mv: [0, 0.2, 0.9] }, { at: 61, r: [2.2, 2.2], mv: [0.1, -0.8, 0], two: 1 }, { at: 107, r: [2.8, 2.6], mv: [0.3, -0.8, 0.3], two: 1 }, { at: 70, r: [3.2, 2.8], mv: [0, 0.7, 0], two: 1 }, { at: 205, r: 4, mv: [-0.3, 0, 0.7], two: 1 },
    ],
    skin: ({ line, spot }) => { frown(line); cheeksFold(line, SOFT, 5); line([[84, 0, 8], [17, 0, 10], [314, 0, 8]], 6, DARK, 8); spot(199, 40, 24, [152, 148, 142, 0.4]); },
    lens: (F) => [0, 1].map((i) => { const a = (i ? 263 : 33) * 3, b = (i ? 362 : 133) * 3, Q = F.Q0, ox = (Q[a] + Q[b]) / 2, oy = (Q[a + 1] + Q[b + 1]) / 2; return { x: i ? 3.62 : -3.62, y: 2.35, z: 6.6, ox, oy: oy - 0.12, oz: (Q[a + 2] + Q[b + 2]) / 2 + 0.5, r: 2.95, k: 1.72, shade: 1.03 }; }),
    behind: (F) => [-1, 1].flatMap((s) => { const a = F.at(s * 6.7, 2.7, 5.6), b = F.at(s * 8.3, 2.2, -2.6); return (b[0] - a[0]) * Math.cos(F.roll) * s + (b[1] - a[1]) * Math.sin(F.roll) * s < 0 ? [] : [{ path: [[s * 6.5, 2.7, 6.1], [s * 7.4, 2.7, 4.6], [s * 7.9, 2.5, 1.6], [s * 8.3, 2.2, -2.6]], w: 0.85, c: GREEN }]; }), // (an arm that the head hides is not drawn)
    front: () => [-1, 1].flatMap((s) => [{ loop: 1, path: ring(s * 3.62, 2.35, 6.6, 3.2), w: 1.15, c: GREEN, inner: [0.03, 0.03, 0.035, -0.42] }, { path: arc(s * 3.62, 2.35, 6.7, 2.2, 1.95, 2.75), w: 0.34, c: [1, 1, 1, 0.42] }]).concat([{ path: [[-0.75, 3.1, 6.7], [-0.35, 3.55, 6.9], [0.35, 3.55, 6.9], [0.75, 3.1, 6.7]], w: 0.95, c: GREEN }]),
  },
  // eyes like saucers, bright blue, big ears, hardly a nose
  saucers: {
    tick: (F) => { F.j = lag(F, 'saucers', 160, 7, 1.2, 1.4); },
    b: [
      { slit: 0, set: 1, up: 1.42, lo: 1.24, o: lid, two: 1, s: [2.1, 0.55], up1: [0.4, 4], lo1: [0.35, 3.6] }, { slit: 2, up: 0.35, lo: 1.8, o: (F) => 0.9 + jaw(F) * 0.6, s: [2.4, 0.62], up1: [0.9, 1.9], lo1: [5, 10] },
      { at: 10, off: [0, -1.5], r: [14, 14, 12, 6], f: 'dome', p: 0.1, k: [1.24, 1.28, 1.1] }, { at: [4, 1], r: [4, 4], f: 'dome', p: 0.1, k: [0.95, 0.8, 0.65] },
      { at: 133, r: [1.7, 9, 7, 5.2], f: 'dome', p: 0.05, k: [1.62, 1.5, 1.2], two: 1 }, { at: [33, 133], r: [3.6, 5], mv: (F, s) => [-0.15 + F.j.x * s * 0.4, 0.2 + F.j.y * 0.4, 1], two: 1 }, { at: [13, 14], r: [7, 5], f: 'dome', p: 0.1, k: [1.2, 1.05, 1] },
    ],
    ears: () => ({ w: 5.2, h: 8.2, y: 1.6, out: 0.42 }),
    skin: ({ line, spot }) => { spot(4, 44, 40, [146, 118, 114, 0.65]); line([[67, 0, 12], [109, 0, 6], [10, 0, 16], [338, 0, 6], [297, 0, 12]], 4, SOFT, 6); line([[69, 0, -2], [108, 0, -8], [151, 0, -2], [337, 0, -8], [299, 0, -2]], 4, SOFT, 6); line([226, 31, 228, 229, 230, 231, 232], 5, SOFT, 7, true); cheeksFold(line, SOFT, 5); for (const i of [105, 66]) spot(i, 40, 18, [158, 152, 148, 0.6], true); },
    eyes: () => ({ ball: 0.55, up: 0.1, iris: 0.62, pupil: 0.3, red: 0.4, lid: 0.35, c1: [0.05, 0.34, 0.86], c2: [0.35, 0.78, 1] }), mouth: () => ({ top: [0.88, 1.2, 0.3], bot: [0.74, 0.95, 0.35], tongue: [0.5, 0.56, 0.9] }),
  },
  // round eyes with pin pupils, brows like a roof, the mouth an arch
  panic: {
    tick: (F) => { F.j = lag(F, 'panic', 200, 6, 1, 1.2); },
    b: [
      { slit: 0, set: 1, up: 1.3, lo: 1.2, o: lid, two: 1, s: [2.1, 0.55], up1: [0.4, 4], lo1: [0.35, 3.6] }, { slit: 2, up: 0.75, lo: 0.9, o: (F) => 0.85 + jaw(F) * 0.6, s: [2.2, 0.6], up1: [0.9, 2], lo1: [5, 10] },
      { at: 133, r: [2.2, 7.5, 6, 6], f: 'dome', p: 0.1, k: [1.32, 1.34, 1.2], two: 1 }, { at: [33, 133], r: [3.6, 5], mv: (F, s) => [F.j.x * s * 0.4, 0.3 + F.j.y * 0.4, 1], two: 1 }, { at: 107, r: [3.2, 3.6], mv: [0, 1.5, 0.2], two: 1 }, { at: 70, r: [3.4, 3], mv: [0.2, -0.7, 0], two: 1 },
      { at: 152, r: [11, 11, 7, 10], mv: [0, -1.4, 0], bg: 0 }, { at: 61, r: [3.2, 4.4], mv: [-0.2, -2.2, 0], two: 1 },
    ],
    skin: ({ line }) => { cheeksFold(line, DARK, 6); line([[69, 0, -2], [108, 0, -14], [151, 0, -2], [337, 0, -14], [299, 0, -2]], 5, DARK, 7); line([[67, 0, 10], [109, 0, -2], [10, 0, 12], [338, 0, -2], [297, 0, 10]], 4, SOFT, 6); line([226, 31, 228, 229, 230, 231, 232], 5, SOFT, 7, true); line([84, 17, 314], 5, SOFT, 7); },
    eyes: () => ({ ball: 0.55, up: 0.05, iris: 0.4, pupil: 0.42, red: 0.55, lid: 0.3 }), mouth: () => ({ top: [0.8, 1, 0.55], tongue: [0.1, 0.6, 0.8] }),
  },
  // big wet eyes, a trembling lip, tears that run and run
  crybaby: {
    tick: (F) => { F.q1 = Math.sin(F.t * 31) * 0.09 + Math.sin(F.t * 47) * 0.05; },
    b: [
      { slit: 0, set: 1, up: 0.85, lo: 1, o: lid, two: 1, s: [2.2, 0.62], up1: [0.35, 3.4], lo1: [0.3, 3.4] }, { slit: 2, up: 0.45, lo: 0.75, o: (F) => 0.9 + jaw(F) * 0.7, s: [2.2, 0.6], up1: [0.9, 2], lo1: [5, 10] },
      { at: 133, r: [2.2, 7.5, 6, 6], f: 'dome', p: 0.1, k: [1.42, 1.38, 1.15], two: 1 }, { at: 107, r: [3.2, 3.6], mv: [0.2, 1.6, 0.4], two: 1 }, { at: 70, r: [3.6, 3], mv: [0.2, -1.1, 0], two: 1 }, { at: [4, 1], r: [3.6, 3.6], k: [0.9, 0.85, 1] },
      { at: [13, 14], r: [6, 4.4], k: [0.92, 1, 1.2] }, { at: 61, r: [3, 4], mv: [-0.3, -1.6, 0], two: 1 }, { at: [14, 17], r: [3.4, 2.6], mv: (F) => [0, 0.35 + F.q1, 1.3] }, { at: [199, 175], r: [4.5, 3], mv: (F) => [0, 0.5 + F.q1, 0.6] }, { at: 205, r: 5, mv: [-0.5, 0, 1], two: 1 },
    ],
    skin: ({ line, spot, x, pt }) => { spot(4, 46, 40, [160, 112, 108, 0.75]); spot(230, 60, 30, [152, 112, 108, 0.6], true); line([[69, 0, -2], [108, 0, -14], [151, 0, -2], [337, 0, -14], [299, 0, -2]], 5, SOFT, 7); cheeksFold(line, SOFT, 6); frown(line, SOFT); const [px, py] = pt(199); x.fillStyle = 'rgba(92,74,70,.5)'; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i) * 5.2; x.beginPath(); x.ellipse(px + Math.cos(a) * r * 1.3, py + Math.sin(a) * r * 0.8, 2.6, 1.7, a, 0, 7); x.fill(); } }, // (a chin like an orange)
    eyes: () => ({ ball: 0.6, up: -0.1, iris: 0.62, pupil: 0.5, red: 0.95, lid: 0.35 }), mouth: () => ({ top: [0.7, 0.8, 0.6], tongue: [0.1, 0.6, 0.7] }),
    draw(F, ctx) { // the tears: a wet track down each cheek and drops that slide along it
      const s = F.H.s, Q = F.q; ctx.lineCap = 'round'; for (const [k, ids] of [[0, [145, 230, 101, 205, 207, 214]], [1, [374, 450, 330, 425, 427, 434]]]) {
        const p = ids.map(Q), at = (t) => { const u = clamp(t, 0, 0.999) * (p.length - 1), i = Math.floor(u), f = u - i; return [mix(p[i][0], p[i + 1][0], f), mix(p[i][1], p[i + 1][1], f)]; }; const go = clamp((F.amt - 0.4) / 0.6, 0, 1) * clamp((0.6 - (k ? 1 : -1) * F.H.yaw) / 0.2, 0, 1); if (!go) continue; // (not on a cheek that is turned away)
        const path = () => { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]); ctx.stroke(); };
        ctx.globalAlpha = go; ctx.lineWidth = 0.5 * s; ctx.strokeStyle = 'rgba(170,205,230,.16)'; path(); ctx.lineWidth = 0.14 * s; ctx.strokeStyle = 'rgba(240,248,255,.34)'; path();
        for (let i = 0; i < 3; i++) { const t = (F.t * 0.42 + i / 3 + k * 0.17) % 1, [x, y] = at(t * t * 0.7 + t * 0.3), r = (0.34 + 0.2 * Math.min(1, t * 4)) * s; ctx.save(); ctx.translate(x, y); ctx.rotate(F.roll); ctx.globalAlpha = go * Math.min(1, t * 8, (1 - t) * 6); const g = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r * 1.25); g.addColorStop(0, 'rgba(235,248,255,.5)'); g.addColorStop(0.7, 'rgba(150,205,240,.42)'); g.addColorStop(1, 'rgba(70,130,180,.5)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -r * 2.1); ctx.bezierCurveTo(r * 0.5, -r * 0.9, r, -r * 0.5, r, r * 0.1); ctx.arc(0, r * 0.1, r, 0, Math.PI); ctx.bezierCurveTo(-r, -r * 0.5, -r * 0.5, -r * 0.9, 0, -r * 2.1); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.1, r * 0.18, r * 0.3, 0.4, 0, 7); ctx.fill(); ctx.restore(); }
      }
    },
  },
  // all forehead, a small face at the bottom of it
  egghead: {
    tick: (F) => { F.j = lag(F, 'egg', 90, 6, 1.6, 2); },
    b: [
      { at: 10, off: [0, 1], r: [16, 16, 14, 11], f: 'dome', p: 0.1, k: [1.42, 1.5, 1.2] }, { at: 10, r: [15, 15, 13, 11], f: 'dome', p: 0.2, mv: (F) => [F.j.x, 2 + F.j.y, 0.5] }, { at: 1, r: [7.4, 7], f: 'dome', p: 0.2, k: [0.72, 0.74, 0.9], turn: 0 }, { at: 1, r: [9, 7.5], mv: [0, -1.4, 0] },
      { at: [172, 136], r: [7, 7, 7, 7], mv: [1.6, 0.6, 0], two: 1 }, { at: 107, r: [2.8, 2.6], mv: [0.1, 0.5, 0], two: 1 },
    ],
    skin: ({ line, spot }) => { for (const [d, w] of [[14, 4], [2, 4], [-10, 3]]) line([[67, 0, d + 8], [109, 0, d], [10, 0, d + 12], [338, 0, d], [297, 0, d + 8]], w, SOFT, 6); line([[103, 6, -4], [104, 2, 4], [54, 6, 0], [68, -8, 4], [71, 0, 0]], 4, FAINT, 5, true); spot(151, 70, 50, [150, 147, 142, 0.5]); },
  },
  // a mouth as wide as the head
  bigmouth: {
    tick: (F) => { F.j = lag(F, 'mouth', 130, 6, 1.6, 2); },
    b: [
      { slit: 2, up: 0.3, lo: 1.4, o: (F) => 0.75 + jaw(F) * 1.5, s: [2.6, 0.6], up1: [0.9, 2], lo1: [5, 10] }, { at: 168, off: [0, 1], r: [8, 7, 7, 6], f: 'dome', p: 0.1, k: [0.8, 0.8, 1] }, { at: 168, r: [9, 6.5], mv: [0, 1.4, 0] },
      { at: [13, 14], r: [10.5, 10.5, 7.5, 9], f: 'dome', p: 0.05, k: [2.05, 1.7, 1.25], bg: 0.25 }, { at: [172, 58], r: [8, 9, 8, 8], mv: (F, s) => [-1.3 + F.j.x * s, -0.8 + F.j.y, 0], two: 1, bg: 0 }, { at: 152, r: [11, 11, 7, 10], mv: (F) => [F.j.x, -1.8 + F.j.y, 0.4], bg: 0 },
    ],
    skin: ({ line }) => { cheeksFold(line, DARK, 6); line([[84, 0, 8], [17, 0, 10], [314, 0, 8]], 6, SOFT, 8); },
    mouth: () => ({ top: [0.9, 2, 0.45], bot: [0.76, 1.6, 0.5], tongue: [0.7, 0.56, 1.5] }),
  },
  // two front teeth in front of everything
  buck: {
    b: [
      { slit: 2, up: 0.25, lo: 0.9, o: (F) => 1 + jaw(F) * 0.7, s: [2.2, 0.6], up1: [0.9, 2], lo1: [5, 10] }, { at: 0, r: [3.6, 2.6], k: [1.15, 1.2, 1.4] }, { at: 0, r: [4, 3], mv: [0, 0.4, 1.4] }, { at: [199, 152], r: [8, 8, 4.5, 8], f: 'dome', p: 0.1, k: [0.68, 0.75, 0.9] }, { at: 152, r: [9, 9, 6, 9], mv: [0, 1, -1.2], turn: 1 },
      { at: [33, 133], r: [3.4, 4], mv: [0.55, 0, 0], two: 1 }, { at: 205, r: 4.8, mv: [-0.9, 0.5, 1.6], two: 1 }, { at: [105, 66], r: [4.2, 3.2], mv: [0, 1, 0.2], two: 1 }, { at: [4, 1], r: [4.4, 4.4], k: [1.35, 1.1, 1.25] },
    ],
    ears: () => ({ w: 4.6, h: 7.4, y: 1.4, out: 0.35 }),
    skin: ({ line, spot, x, pt }) => { cheeksFold(line, DARK, 6); spot(205, 54, 44, [152, 124, 120, 0.5], true); x.fillStyle = 'rgba(120,84,62,.42)'; for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const [px, py] = pt(s < 0 ? 50 : 280), a = i * 2.4, r = Math.sqrt(i + 0.6) * 10; x.beginPath(); x.ellipse(px + Math.cos(a) * r * 1.2 - s * 14, py + Math.sin(a) * r * 0.62 + 2, 2.7 - (i % 3) * 0.5, 2.3 - (i % 3) * 0.4, 0, 0, 7); x.fill(); } }, // (freckles)
    mouth: (F) => ({ buck: [1.18, 2.15 + jaw(F) * 0.2], tongue: [0.1, 0.55, 0.6] }),
  },
  // lips like cushions
  lips: {
    tick: (F) => { F.j = lag(F, 'lips', 170, 5, 1.6, 1.6); },
    b: [
      { slit: 2, up: 0.1, lo: 0.25, o: (F) => 0.6 + jaw(F) * 0.8, s: [2.2, 0.7], up1: [0.9, 2], lo1: [5, 10] }, { at: 17, r: [6.4, 6.4, 4.4, 6], f: 'dome', p: 0.05, k: [1.3, 2, 1.5] }, { at: 0, r: [5, 3], mv: (F) => [F.j.x * 0.6, -0.2 + F.j.y * 0.6, 1.8] }, { at: 17, r: [5, 3.4], mv: (F) => [F.j.x, -0.5 + F.j.y, 2.2] },
      { at: 133, r: [2.2, 6, 4.5, 4.5], f: 'dome', p: 0.1, k: [0.86, 0.72, 1], two: 1 }, { at: [105, 66], r: [4.2, 3.6], mv: [0, 1.2, 0.2], two: 1 }, { at: [4, 1], r: [3.6, 3.4], k: [0.75, 0.85, 1] }, { at: 205, r: 4.4, mv: [1, 0, -0.8], two: 1 },
    ],
    skin: ({ line, poly }) => { poly(LIP, 'rgba(158,112,120,.85)', 5); line([[85, 0, 0], [16, 0, 0], [315, 0, 0]], 5, 'rgba(206,196,198,.75)', 6); line([[39, 0, 3], [37, 0, 2], [0, 0, 4], [267, 0, 2], [269, 0, 3]], 3, 'rgba(196,186,190,.6)', 4); cheeksFold(line, SOFT, 5); },
    mouth: () => ({ top: [0.7, 0.9, 0.55], tongue: [0.1, 0.5, 0.6] }),
  },
  // a new one of these every few seconds
  surprise: { cycle: 1 },
};
for (const k in FUNNY) FUNNY[k].id = k;
export const CYCLE = Object.keys(FUNNY).filter((k) => !FUNNY[k].cycle), TURN = 6000;
