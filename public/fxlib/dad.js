// "Cartoon dad": flat yellow skin with ink outlines, big round bulging eyes, overbite, stubble, bald dome with two hairs. Original design.
const YEL = [0.984, 0.835, 0.102], YELC = '#fbd51a', INK = '#150d08';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LIPS_OUT_T = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291], LIPS_OUT_B = [291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61];
const LIPS_IN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

export function dad(art) {
  const { local, spline, poly, rng } = art;
  const dots = (() => { const r = rng(7), a = []; for (let i = 0; i < 260; i++) a.push([(r() - 0.5) * 1.05, r(), r()]); return a; })();
  const eyeDisc = (ctx, c, rad, gaze, blink) => {
    ctx.save(); ctx.beginPath(); ctx.arc(c[0], c[1], rad, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip();
    ctx.beginPath(); ctx.arc(c[0] + gaze[0], c[1] + gaze[1], rad * 0.17, 0, 7); ctx.fillStyle = INK; ctx.fill();
    if (blink > 0.08) { const y = c[1] - rad + 2 * rad * clamp(blink, 0, 1) * 0.98; ctx.fillStyle = YELC; ctx.fillRect(c[0] - rad - 0.01, c[1] - rad - 0.01, rad * 2 + 0.02, y - (c[1] - rad) + 0.01); ctx.beginPath(); ctx.moveTo(c[0] - rad, y); ctx.lineTo(c[0] + rad, y); ctx.lineWidth = 0.011; ctx.strokeStyle = INK; ctx.stroke(); }
    ctx.restore(); ctx.beginPath(); ctx.arc(c[0], c[1], rad, 0, 7); ctx.lineWidth = 0.013; ctx.strokeStyle = INK; ctx.stroke();
  };
  return {
    dad: {
      warp(F) {
        const g = F.g, c = [(g.P(10)[0] + g.P(152)[0]) / 2, (g.P(10)[1] + g.P(152)[1]) / 2], fw = g.fw;
        F.def(c[0], c[1], fw * 0.8, fw * 1.0, { kx: 1.1, ky: 1.02, rot: g.roll });
        for (const i of [172, 397]) F.bulge(g.P(i), 0.28, 1.35);
        F.bulge(g.P(1), 0.2, 1.55); F.def(g.mouth[0], g.mouth[1], fw * 0.4, fw * 0.22, { kx: 1.3, ky: 1.2, rot: g.roll }); F.def(...g.P(152), fw * 0.4, fw * 0.4, { dy: fw * 0.05 });
      },
      skin(F) {
        const g = F.gw, k = F.w / 720;
        return {
          col: YEL, mix: 1, shade: 0.13, levels: 3, smooth: 2.2 * k, ink: 0.95, inkw: 1.5 * k, head: [g.P(168)[0], g.P(168)[1] - g.fw * 0.1, g.fw * 0.85, g.fw * 1.3], ref: [F.q(50)[0], F.q(50)[1], 0.05], box: [F.q(172)[0] + g.fw * 0.06, F.q(152)[1] - g.fw * 0.12, F.q(397)[0] - g.fw * 0.06, F.q(152)[1] + g.fw * 0.5],
          mask(m, F2) {
            const q = F2.q, G = F2.gw, pts = OVAL.map((i) => q(i)); m.poly(pts, G.fw * 0.03);
          },
        };
      },
      draw(F, ctx) {
        const q = F.q, G = F.gw, ex = F.ex, fw = G.fw;
        local(ctx, F, (L) => {
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          const top = L(10), nose = L(2), chin = L(152), ml = L(61), mr = L(291);
          // bald dome over the hair: a skull that runs down past the temples to the ears
          const ey = L(234)[1] - 0.02, yd = top[1] + 0.12, ry = 0.5, rx = 0.6;
          const skull = () => { ctx.moveTo(-rx + 0.04, ey + 0.1); ctx.bezierCurveTo(-rx - 0.02, ey, -rx - 0.03, yd - ry * 0.45, -rx * 0.62, yd - ry * 0.85); ctx.bezierCurveTo(-rx * 0.3, yd - ry * 1.04, rx * 0.3, yd - ry * 1.04, rx * 0.62, yd - ry * 0.85); ctx.bezierCurveTo(rx + 0.03, yd - ry * 0.45, rx + 0.02, ey, rx - 0.04, ey + 0.1); };
          ctx.beginPath(); skull(); ctx.lineTo(rx - 0.2, yd + 0.1); ctx.lineTo(-rx + 0.2, yd + 0.1); ctx.closePath(); ctx.fillStyle = YELC; ctx.fill();
          ctx.beginPath(); skull(); ctx.lineWidth = 0.014; ctx.strokeStyle = INK; ctx.stroke();
          // two hairs
          ctx.lineWidth = 0.011; ctx.strokeStyle = INK; const hy = yd - ry * 1.02;
          ctx.beginPath(); ctx.moveTo(-0.03, hy + 0.01); ctx.bezierCurveTo(-0.1, hy - 0.1, -0.02, hy - 0.16, 0.05, hy - 0.12); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0.04, hy + 0.012); ctx.bezierCurveTo(0.1, hy - 0.08, 0.17, hy - 0.1, 0.2, hy - 0.04); ctx.stroke();
          // stubble
          ctx.save(); poly(ctx, OVAL.map((i) => L(i))); ctx.clip(); const lower = []; for (let i = 8; i <= 28; i++) lower.push(L(OVAL[i]));
          const ty = nose[1] + 0.045; const edge = [[-0.5, ty + 0.06], [-0.3, ty + 0.0], [-0.12, ty + 0.01], [0, ty + 0.03], [0.12, ty + 0.01], [0.3, ty + 0.0], [0.5, ty + 0.06]];
          ctx.beginPath(); lower.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); for (const p of edge) ctx.lineTo(p[0], p[1]); ctx.closePath(); ctx.clip();
          ctx.fillStyle = 'rgba(176,136,70,.55)'; ctx.fillRect(-0.7, ty - 0.1, 1.4, 1);
          ctx.fillStyle = 'rgba(40,24,12,.6)'; for (const d of dots) { ctx.beginPath(); ctx.arc(d[0], ty + 0.02 + d[1] * (chin[1] - ty + 0.1), 0.0035 + d[2] * 0.002, 0, 7); ctx.fill(); }
          ctx.restore();
          // nose bulb + chin crease
          { const n = L(1); ctx.beginPath(); ctx.ellipse(n[0] + 0.01, n[1] - 0.005, 0.08, 0.062, 0, 0, 7); ctx.fillStyle = YELC; ctx.fill(); ctx.lineWidth = 0.013; ctx.strokeStyle = INK; ctx.stroke(); const lb = L(17); ctx.beginPath(); ctx.moveTo(lb[0] - 0.07, lb[1] + 0.085); ctx.quadraticCurveTo(lb[0], lb[1] + 0.065, lb[0] + 0.07, lb[1] + 0.085); ctx.lineWidth = 0.009; ctx.stroke(); }
          // ears
          for (const s of [-1, 1]) { const e = L(s < 0 ? 234 : 454); ctx.save(); ctx.translate(e[0] + s * 0.08, e[1] + 0.03); ctx.beginPath(); ctx.ellipse(0, 0, 0.08, 0.135, 0, 0, 7); ctx.fillStyle = YELC; ctx.fill(); ctx.lineWidth = 0.013; ctx.strokeStyle = INK; ctx.stroke(); ctx.beginPath(); ctx.arc(-s * 0.005, 0.005, 0.03, s < 0 ? -1.2 : Math.PI + 1.2 - 2.4 + 2.4, s < 0 ? 2.6 : 5.2); ctx.lineWidth = 0.009; ctx.stroke(); ctx.restore(); }
          // cover real brows
          ctx.fillStyle = YELC; for (const ids of [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]]) { const bp = ids.map((i) => L(i)); const cx = bp.reduce((a, p) => a + p[0], 0) / bp.length, cy = bp.reduce((a, p) => a + p[1], 0) / bp.length; ctx.beginPath(); ctx.ellipse(cx, cy - 0.015, 0.2, 0.075, 0, 0, 7); ctx.fill(); }
          // jaw outline
          const jaw = []; for (let i = 8; i <= 28; i++) jaw.push(L(OVAL[i])); spline(ctx, jaw, false); ctx.lineWidth = 0.014; ctx.strokeStyle = INK; ctx.stroke();
          // mouth: yellow lips, dark inside, teeth, ink lines
          const outer = [...LIPS_OUT_T, ...LIPS_OUT_B.slice(1, -1)].map((i) => L(i)); poly(ctx, outer); ctx.fillStyle = YELC; ctx.fill();
          const inn = LIPS_IN.map((i) => L(i)); const open = L(14)[1] - L(13)[1];
          if (open > 0.012) { ctx.save(); poly(ctx, inn); ctx.fillStyle = '#4a120e'; ctx.fill(); ctx.clip(); const t = L(13)[1]; ctx.fillStyle = '#fff'; ctx.fillRect(ml[0], t - 0.01, mr[0] - ml[0], Math.min(0.075, open * 0.55 + 0.012)); ctx.fillStyle = '#c8553d'; ctx.beginPath(); ctx.ellipse((ml[0] + mr[0]) / 2, L(14)[1], (mr[0] - ml[0]) * 0.28, open * 0.4, 0, 0, 7); ctx.fill(); ctx.restore(); }
          ctx.lineWidth = 0.012; ctx.strokeStyle = INK; spline(ctx, LIPS_OUT_T.map((i) => L(i)), false); ctx.stroke(); if (open > 0.012) { spline(ctx, LIPS_OUT_B.map((i) => L(i)), false); ctx.stroke(); } else { spline(ctx, [L(61), L(84), L(17), L(314), L(291)], false); ctx.lineWidth = 0.009; ctx.stroke(); }
          // eyes: big round discs
          const eR = L(F.gw.eR), eL = L(F.gw.eL); const [a, b] = eR[0] < eL[0] ? [eR, eL] : [eL, eR]; const rad = 0.2, gz = (iris, e0) => { const p = F.g.P(iris), c0 = e0; return [clamp((p[0] - c0[0]) / fw * 1.6, -0.1, 0.1), clamp((p[1] - c0[1]) / fw * 1.6, -0.08, 0.08)]; };
          const cA = [a[0] + 0.015, a[1] - 0.04], cB = [b[0] - 0.015, b[1] - 0.04];
          const ge = F.g.eR[0] < F.g.eL[0] ? [gz(468, F.g.eR), gz(473, F.g.eL)] : [gz(473, F.g.eL), gz(468, F.g.eR)];
          const bl = F.g.eR[0] < F.g.eL[0] ? [ex.blinkR, ex.blinkL] : [ex.blinkL, ex.blinkR];
          eyeDisc(ctx, cA, rad, ge[0], bl[0] > 0.45 ? bl[0] : 0); eyeDisc(ctx, cB, rad, ge[1], bl[1] > 0.45 ? bl[1] : 0);
        });
      },
    },
  };
}
