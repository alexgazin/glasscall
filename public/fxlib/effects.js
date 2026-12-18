// The face effects. Each: warp(F) pushes smooth mesh deformers (source-space), skin(F) restyles the skin on the GPU, draw(F, ctx) paints vector art
// on top, anchored to the WARPED landmarks (F.q / F.gw) so props and features stay glued to the deformed face. Units inside local(): 1 = face width.
import { art } from './art.js';
import { dad } from './dad.js';
import { trans } from './trans.js';
import { react } from './react.js';
import { props } from './props.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const sm = (v) => v * v * (3 - 2 * v);
export const EFFECTS = {};
const E = (id, o) => (EFFECTS[id] = o);
const eyes = (F) => [F.g.eR, F.g.eL];

// ---------------- caricatures (pure smooth warps, most react to the face) ----------------
E('bugeyes', {
  warp(F) {
    const ex = F.ex, sp = F.spring('pop', 300, 13, 2.6); sp.step(clamp(2.6 + 1.0 * Math.max(ex.browUp * 1.3, ex.wide * 1.4, ex.jaw * 0.8), 2.4, 3.6), 0, F.dt);
    for (const e of eyes(F)) F.bulge(e, 0.21, clamp(sp.x, 1.5, 3.6));
  },
});
E('bobble', {
  warp(F) {
    const g = F.g, c = mid(g.P(10), g.P(152)), neck = [c[0], g.P(152)[1] + g.fw * 0.35];
    const a = F.spring('ang', 70, 3.2), s = F.spring('sz', 140, 5.5, 2.0);
    a.step(clamp(-F.vel[0] * 0.14 + Math.sin(F.t * 5.6) * 0.035, -0.5, 0.5), 0, F.dt); s.step(clamp(2.0 - Math.abs(F.vel[1]) * 0.03 + Math.sin(F.t * 5.6) * 0.05, 1.6, 2.15), 0, F.dt);
    F.def(c[0], c[1] + g.fw * 0.1, g.fw * 1.3, g.fw * 1.5, { k: s.x, p: 1.5, rot: g.roll });
    F.def(neck[0], neck[1], g.fw * 1.7, g.fw * 1.7, { ang: clamp(a.x, -0.5, 0.5) });
  },
});
E('longface', {
  warp(F) {
    const g = F.g, m = g.P(2), jaw = F.ex.jaw, sp = F.spring('len', 120, 11); sp.step(0.55 + jaw * 0.5, 0, F.dt);
    F.def(m[0], m[1] + g.fw * 0.18, g.fw * 0.95, g.fw * 1.05, { kx: 0.9, ky: 1 + sp.x * 0.95, rot: g.roll });
    F.def(...g.P(152), g.fw * 0.75, g.fw * 0.75, { dy: g.fw * (0.2 + jaw * 0.18) });
    F.def(...g.P(10), g.fw * 0.7, g.fw * 0.5, { k: 0.8 });
  },
});
E('hamster', {
  warp(F) {
    const g = F.g, p = F.spring('puff', 200, 12); p.step(2.6 + F.ex.puff * 1.2 + Math.sin(F.t * 2.4) * 0.1, 0, F.dt);
    for (const [i, s] of [[50, -1], [280, 1]]) { const c = g.P(i); F.def(c[0] + s * g.fw * 0.08, c[1] + g.fw * 0.03, g.fw * 0.46, g.fw * 0.46, { k: clamp(p.x, 1.2, 3.5), p: 2 }); }
    for (const e of eyes(F)) F.bulge(e, 0.17, 0.7);
    F.bulge(g.mouth, 0.2, 0.7);
  },
  draw(F, ctx) {
    const q = F.q, g = F.gw; if (F.ex.jaw > 0.28) return;
    const a = q(0), b = q(13), fw = g.fw; const top = Math.max(a[1], b[1] - fw * 0.02); const cx = (a[0] + b[0]) / 2;
    ctx.save(); ctx.translate(cx, top); ctx.rotate(g.roll); const w = fw * 0.085, h = fw * 0.12;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s > 0 ? fw * 0.004 : -w - fw * 0.004, fw * 0.005, w, h, [0, 0, fw * 0.025, fw * 0.025]); const tg = ctx.createLinearGradient(0, 0, 0, h); tg.addColorStop(0, '#fffefa'); tg.addColorStop(1, '#ece6d8'); ctx.fillStyle = tg; ctx.fill(); ctx.lineWidth = fw * 0.006; ctx.strokeStyle = 'rgba(70,50,40,.75)'; ctx.stroke(); }
    ctx.restore();
  },
});
E('jelly', {
  warp(F) {
    const g = F.g, c = g.P(168), mk = (n, k, d) => { const s = F.spring(n, k, d, c[0], c[1]); s.step(c[0], c[1], F.dt); return [clamp(s.x - c[0], -g.fw * 0.5, g.fw * 0.5), clamp(s.y - c[1], -g.fw * 0.5, g.fw * 0.5)]; };
    const a = mk('a', 190, 7), b = mk('b', 130, 5), d = mk('d', 85, 3.6);
    const f = g.P(10), m = g.P(2), ch = g.P(152);
    F.def(f[0], f[1] + g.fw * 0.1, g.fw * 0.7, g.fw * 0.5, { dx: a[0] * 1.2, dy: a[1] * 1.2 });
    F.def(m[0], m[1], g.fw * 0.85, g.fw * 0.7, { dx: b[0] * 1.9, dy: b[1] * 1.9 });
    F.def(ch[0], ch[1] - g.fw * 0.05, g.fw * 0.7, g.fw * 0.55, { dx: d[0] * 2.6, dy: d[1] * 2.6 + g.fw * 0.05 + Math.sin(F.t * 7) * g.fw * 0.006 });
    for (const e of eyes(F)) F.bulge(e, 0.16, 1.25);
    for (const i of [50, 280]) F.def(g.P(i)[0], g.P(i)[1] + g.fw * 0.1, g.fw * 0.42, g.fw * 0.42, { dy: g.fw * (0.07 + 0.012 * Math.sin(F.t * 4.5 + i)), k: 1.25 });
  },
});
E('tiny', { warp(F) { const g = F.g, c = mid(g.P(168), g.P(2)); F.def(c[0], c[1], g.fw * 0.85, g.fw * 1.0, { k: 0.34 + 0.05 * Math.sin(F.t * 1.7), p: 1, rot: g.roll }); } });
E('spud', {
  warp(F) {
    const g = F.g, p = F.spring('n', 220, 10); p.step(2.9 + F.ex.sneer * 1.2 + F.ex.pucker * 0.8 + Math.sin(F.t * 3) * 0.1, 0, F.dt);
    F.bulge(g.P(1), 0.3, clamp(p.x, 1.5, 3.6)); for (const e of eyes(F)) F.bulge(e, 0.15, 0.85); F.bulge(g.mouth, 0.2, 0.85);
  },
});
E('grin', {
  warp(F) {
    const g = F.g, ex = F.ex, sp = F.spring('gr', 170, 14); sp.step(clamp(0.3 + ex.smile * 1.1, 0.3, 1.2), 0, F.dt); const a = sp.x;
    for (const [i, s] of [[61, -1], [291, 1]]) { const c = g.P(i); F.def(c[0], c[1], g.fw * 0.5, g.fw * 0.5, { dx: s * g.fw * 0.2 * a * Math.cos(g.roll), dy: s * g.fw * 0.2 * a * Math.sin(g.roll) - g.fw * 0.06 * a }); }
    for (const i of [50, 280]) F.bulge(g.P(i), 0.28, 1 + 0.45 * a);
    F.def(g.mouth[0], g.mouth[1], g.fw * 0.5, g.fw * 0.25, { ky: 1 + ex.jaw * 0.3 + 0.2 * a, rot: g.roll });
  },
  draw(F, ctx) {
    const q = F.q, g = F.gw, a = F.S.gr?.x ?? 0.3; if (a < 0.4) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(80,40,30,${clamp((a - 0.4) * 1.4, 0, 0.7)})`; ctx.lineWidth = g.fw * 0.012;
    for (const [i, s] of [[61, -1], [291, 1]]) { const c = q(i); ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(g.roll); ctx.beginPath(); ctx.arc(s * g.fw * 0.04, -g.fw * 0.01, g.fw * 0.045, s > 0 ? -1.2 : Math.PI - 1.9 + 0.7, s > 0 ? 1.2 : Math.PI + 1.2 - 0.7 + 0.01); ctx.stroke(); ctx.restore(); }
    ctx.restore();
  },
});
Object.assign(EFFECTS, dad(art), trans(art), react(art), props(art));
E('comic', { comic: true });
