// Transformations: alien, baby, zombie, statue.
const INK = '#120a10';
const LIPS_OUT = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const EYE_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], EYE_L = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const BROW_R = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46], BROW_L = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

export function trans(art) {
  const { local, spline, poly, rng, skullPath, eggPath, layer, clamp } = art;
  const ovalMask = (m, F, extra = 0.03) => { const q = F.q; m.poly(OVAL.map((i) => q(i)), F.gw.fw * extra); };
  const cut = (m, F, sets, blur = 0.02) => { for (const s of sets) m.poly(s.map((i) => F.q(i)), F.gw.fw * blur, 'destination-out'); };
  const neckRef = (F) => ({ ref: [F.q(50)[0], F.q(50)[1], 0.05], box: [F.q(172)[0] + F.gw.fw * 0.06, F.q(152)[1] - F.gw.fw * 0.12, F.q(397)[0] - F.gw.fw * 0.06, F.q(152)[1] + F.gw.fw * 0.5] });
  const mkEyes = (F, L) => { const a = L(F.gw.eR), b = L(F.gw.eL); return a[0] < b[0] ? [a, b] : [b, a]; };
  return {
    alien: {
      warp(F) {
        const g = F.g, fw = g.fw, t = g.P(10);
        F.def(t[0], t[1] + fw * 0.1, fw * 0.8, fw * 0.75, { dy: -fw * 0.28, kx: 1.15, rot: g.roll });
        F.def(...g.P(152), fw * 0.55, fw * 0.55, { kx: 0.68, dy: fw * 0.05 });
        F.bulge(g.P(1), 0.18, 0.55); F.def(g.mouth[0], g.mouth[1], fw * 0.3, fw * 0.17, { k: 0.72 });
      },
      skin(F) {
        const g = F.gw; return { col: [0.5, 0.68, 0.5], mix: 0.85, shade: 0.45, smooth: 3 * (F.w / 720), head: [g.P(168)[0], g.P(168)[1], g.fw, g.fw * 1.6], ...neckRef(F), mask(m, F2) { ovalMask(m, F2); } };
      },
      draw(F, ctx) {
        const ex = F.ex, bl = [ex.blinkR, ex.blinkL];
        layer(ctx, F, (x, L) => { const sk = eggPath(x, L, { w: 0.62, h: 0.66, dy: 0.04 }); const gr = x.createRadialGradient(-0.15, sk.topY + 0.18, 0.02, 0, sk.yd, 0.75); gr.addColorStop(0, '#b9d6b0'); gr.addColorStop(0.4, '#86ab82'); gr.addColorStop(1, '#5f8561'); x.fillStyle = gr; x.fill(); x.beginPath(); x.ellipse(-0.2, sk.topY + 0.17, 0.13, 0.05, -0.55, 0, 7); x.fillStyle = 'rgba(255,255,255,.3)'; x.fill(); return sk; });
        local(ctx, F, (L) => {
          const top = L(10);
          const [a, b] = mkEyes(F, L); const eyes = [[a, 1, bl[0]], [b, -1, bl[1]]];
          for (const [c, s, blink] of eyes) {
            ctx.save(); ctx.translate(c[0] + s * 0.015, c[1] + 0.01); ctx.rotate(-s * 0.42); ctx.scale(1, 1 - clamp(blink, 0, 1) * 0.85);
            const rg = ctx.createRadialGradient(-0.03, -0.03, 0.01, 0, 0, 0.2); rg.addColorStop(0, '#1d2d3f'); rg.addColorStop(0.5, '#05080d'); rg.addColorStop(1, '#000');
            ctx.beginPath(); ctx.ellipse(0, 0, 0.235, 0.125, 0, 0, 7); ctx.fillStyle = rg; ctx.fill(); ctx.lineWidth = 0.008; ctx.strokeStyle = 'rgba(20,40,30,.8)'; ctx.stroke();
            ctx.beginPath(); ctx.ellipse(-0.06, -0.04, 0.05, 0.016, -0.2, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill(); ctx.restore();
          }
          const n = L(1); ctx.fillStyle = 'rgba(60,90,60,.6)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(n[0] + s * 0.02, n[1] + 0.01, 0.007, 0.012, 0, 0, 7); ctx.fill(); }
        });
      },
    },
    baby: {
      warp(F) {
        const g = F.g, fw = g.fw, t = g.P(10);
        F.def(t[0], t[1] + fw * 0.15, fw * 0.65, fw * 0.55, { ky: 1.3, dy: -fw * 0.08, rot: g.roll });
        for (const e of [g.eR, g.eL]) F.bulge(e, 0.21, 2.1);
        for (const i of [50, 280]) F.bulge(g.P(i), 0.36, 1.8);
        F.bulge(g.P(1), 0.17, 0.78); F.def(g.mouth[0], g.mouth[1], fw * 0.3, fw * 0.18, { k: 0.85 }); F.def(...g.P(152), fw * 0.4, fw * 0.35, { k: 0.85, dy: -fw * 0.02 });
      },
      skin(F) {
        const g = F.gw; return { mix: 0, smooth: 5 * (F.w / 720), head: [g.P(168)[0], g.P(168)[1], g.fw, g.fw * 1.5], mask(m, F2) { ovalMask(m, F2, 0.05); cut(m, F2, [EYE_R, EYE_L, LIPS_OUT, BROW_R, BROW_L], 0.015); } };
      },
      draw(F, ctx) {
        const ex = F.ex, pac = F.spring('pac', 90, 9, 0, 0); pac.step(ex.jaw > 0.3 ? 1 : 0, 0, F.dt); const out = clamp(pac.x, 0, 1);
        local(ctx, F, (L) => {
          const n = L(1);
          for (const s of [-1, 1]) { const c = L(s < 0 ? 50 : 280); const gr = ctx.createRadialGradient(c[0], c[1] + 0.02, 0, c[0], c[1] + 0.02, 0.14); gr.addColorStop(0, 'rgba(255,80,110,.42)'); gr.addColorStop(1, 'rgba(255,80,110,0)'); ctx.fillStyle = gr; ctx.fillRect(c[0] - 0.16, c[1] - 0.14, 0.32, 0.32); }
          // eye sparkle
          const [a, b] = mkEyes(F, L); for (const c of [a, b]) { ctx.beginPath(); ctx.arc(c[0] - 0.03, c[1] - 0.03, 0.017, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill(); }
          // a single baby curl
          const t = L(10); ctx.strokeStyle = '#6b4526'; ctx.lineWidth = 0.013; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0.0, t[1] + 0.07); ctx.quadraticCurveTo(-0.01, t[1] - 0.01, 0.04, t[1] - 0.05); for (let a = 0; a < 9; a += 0.5) { const r = 0.045 - a * 0.0042, an = -1.2 + a; ctx.lineTo(0.06 + Math.cos(an) * r, t[1] - 0.05 + Math.sin(an) * r); } ctx.stroke();
          // pacifier: sits on the mouth, drops away when the mouth opens
          const m = L(F.gw.mouth), a2 = 1 - out; if (a2 > 0.02) {
            ctx.save(); ctx.globalAlpha = a2; ctx.translate(m[0], m[1] + 0.02 + out * 0.5); ctx.rotate(out * 0.8);
            ctx.beginPath(); ctx.ellipse(0, 0.01, 0.17, 0.115, 0, 0, 7); ctx.fillStyle = '#ff9fc0'; ctx.fill(); ctx.lineWidth = 0.012; ctx.strokeStyle = '#d6577f'; ctx.stroke();
            ctx.beginPath(); ctx.ellipse(-0.05, -0.03, 0.05, 0.025, -0.4, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill();
            ctx.beginPath(); ctx.arc(0, 0.02, 0.045, 0, 7); ctx.fillStyle = '#ffe9a8'; ctx.fill(); ctx.strokeStyle = '#d9a93c'; ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0.135, 0.06, 0.2, Math.PI - 0.2); ctx.lineWidth = 0.014; ctx.strokeStyle = '#ffe9a8'; ctx.stroke(); ctx.restore();
          }
        });
      },
    },
    zombie: {
      warp(F) {
        const g = F.g, fw = g.fw, sp = F.spring('jaw', 40, 5); sp.step(0.1 + F.ex.jaw * 0.2 + 0.03 * Math.sin(F.t * 2.1), 0, F.dt);
        F.def(...g.P(152), fw * 0.6, fw * 0.55, { dy: fw * (0.1 + sp.x * 0.4), dx: Math.sin(F.t * 1.3) * fw * 0.015 });
        F.bulge(g.eR, 0.17, 1.55); F.bulge(g.eL, 0.17, 0.88);
        for (const i of [50, 280]) F.bulge(g.P(i), 0.3, 0.82);
      },
      skin(F) {
        const g = F.gw; return { col: [0.56, 0.66, 0.46], mix: 0.62, shade: 1.0, levels: 0, smooth: 1.2 * (F.w / 720), gray: 0.3, grain: 0.07, head: [g.P(168)[0], g.P(168)[1], g.fw, g.fw * 1.5], ...neckRef(F), mask(m, F2) { ovalMask(m, F2, 0.04); } };
      },
      draw(F, ctx) {
        const dr = F.spring('drip', 30, 4, 0, 0); dr.step(0.5 + 0.5 * Math.sin(F.t * 0.9) + F.ex.jaw, 0, F.dt);
        local(ctx, F, (L) => {
          const [a, b] = mkEyes(F, L);
          for (const c of [a, b]) { const gr = ctx.createRadialGradient(c[0], c[1] + 0.01, 0.03, c[0], c[1] + 0.01, 0.17); gr.addColorStop(0, 'rgba(25,0,30,.0)'); gr.addColorStop(0.55, 'rgba(40,10,50,.55)'); gr.addColorStop(1, 'rgba(40,10,50,0)'); ctx.fillStyle = gr; ctx.fillRect(c[0] - 0.2, c[1] - 0.2, 0.4, 0.4); }
          // veins in the eyes
          ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = '#c0252d'; ctx.lineWidth = 0.004; for (const c of [a, b]) for (let i = 0; i < 4; i++) { const an = i * 1.6 + c[0] * 9; ctx.beginPath(); ctx.moveTo(c[0] + Math.cos(an) * 0.075, c[1] + Math.sin(an) * 0.03); ctx.lineTo(c[0] + Math.cos(an) * 0.04, c[1] + Math.sin(an) * 0.015); ctx.stroke(); } ctx.restore();
          // stitches across the forehead
          const t = L(10), r = rng(3); ctx.lineCap = 'round'; const x0 = -0.2, x1 = 0.22, y0 = t[1] + 0.12, y1 = y0 + 0.03;
          ctx.strokeStyle = 'rgba(70,30,35,.75)'; ctx.lineWidth = 0.014; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(-0.05, y0 - 0.03, 0.1, y1 + 0.02, x1, y1); ctx.stroke();
          ctx.strokeStyle = '#1b1416'; ctx.lineWidth = 0.008; for (let i = 0; i <= 8; i++) { const u = i / 8, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + Math.sin(u * 3.2) * 0.012 - 0.01; ctx.beginPath(); ctx.moveTo(x - 0.004, y - 0.032 + r() * 0.006); ctx.lineTo(x + 0.004, y + 0.034 - r() * 0.006); ctx.stroke(); }
          // blood from the mouth corner
          const c = L(291), len = 0.07 + dr.x * 0.12; ctx.beginPath(); ctx.moveTo(c[0] - 0.01, c[1] + 0.01); ctx.bezierCurveTo(c[0] + 0.03, c[1] + len * 0.4, c[0] + 0.01, c[1] + len * 0.8, c[0] + 0.02, c[1] + len); ctx.lineWidth = 0.022; ctx.strokeStyle = 'rgba(140,10,20,.88)'; ctx.stroke(); ctx.beginPath(); ctx.arc(c[0] + 0.02, c[1] + len + 0.005, 0.016, 0, 7); ctx.fillStyle = 'rgba(140,10,20,.9)'; ctx.fill();
        });
      },
    },
    statue: {
      skin(F) {
        const g = F.gw; return { col: [0.74, 0.74, 0.72], mix: 0.95, shade: 0.5, levels: 0, smooth: 2.2 * (F.w / 720), grain: 0.05, head: [g.P(168)[0], g.P(168)[1], g.fw, g.fw * 1.5], ...neckRef(F), mask(m, F2) { ovalMask(m, F2, 0.04); } };
      },
      draw(F, ctx) {
        layer(ctx, F, (x, L) => { const sk = eggPath(x, L, { w: 0.55, h: 0.5, dy: 0.06 }); const gr = x.createLinearGradient(-0.5, sk.topY, 0.5, sk.yd); gr.addColorStop(0, '#efeee9'); gr.addColorStop(0.55, '#c6c5c0'); gr.addColorStop(1, '#a3a29d'); x.fillStyle = gr; x.fill(); return sk; });
        local(ctx, F, (L) => {
          // marble skull instead of hair: see layer() below
          // blank eyes
          for (const [ids, c0] of [[EYE_R, F.gw.eR], [EYE_L, F.gw.eL]]) { const pts = ids.map((i) => L(i)); poly(ctx, pts); ctx.fillStyle = '#d9d8d3'; ctx.fill(); ctx.lineWidth = 0.008; ctx.strokeStyle = 'rgba(70,70,70,.55)'; ctx.stroke(); }
          // cracks
          const r = rng(11); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(55,55,52,.8)';
          const crack = (x, y, an, len, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); let cx = x, cy = y; for (let i = 0; i < 9; i++) { an += (r() - 0.5) * 1.1; cx += Math.cos(an) * len / 9; cy += Math.sin(an) * len / 9; ctx.lineTo(cx, cy); if (i === 3 && w > 0.004) crack(cx, cy, an + 0.9, len * 0.45, w * 0.6); } ctx.stroke(); };
          const t = L(10); crack(0.12, t[1] - 0.12, 1.9, 0.35, 0.007); crack(-0.3, L(50)[1] - 0.04, 0.6, 0.25, 0.006); crack(L(291)[0] + 0.08, L(291)[1] - 0.06, 0.4, 0.17, 0.005);
        });
      },
    },
  };
}
