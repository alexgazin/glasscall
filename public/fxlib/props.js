// Props with a bit of physics: moustache, floppy ears, crown, gentleman hat + monocle, Santa hat + beard, magnifier glasses.
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LIPS_OUT = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function props(art) {
  const { local, spline, poly, rng } = art;
  const star = (ctx, x, y, r, rot, col) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.22 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.restore(); };
  const pole = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
  const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; };
  const mouthScale = (F) => 1 - F.ex.pucker * 0.25;
  return {
    moustache: {
      draw(F, ctx) {
        const S = F.S, tipL = F.spring('tl', 90, 5), tipR = F.spring('tr', 90, 5); const sx = clamp(-F.vel[0] * 0.05, -0.1, 0.1), sy = clamp(-F.vel[1] * 0.04, -0.08, 0.08);
        tipL.step(sx + 0.0, sy, F.dt); tipR.step(sx, sy, F.dt);
        local(ctx, F, (L) => {
          const my = L(2)[1] + (L(0)[1] - L(2)[1]) * 0.6, sc = mouthScale(F), lift = F.ex.smile * 0.03 - F.ex.jaw * 0.0;
          for (const s of [-1, 1]) {
            const tp = s < 0 ? tipL : tipR; const p0 = [0, my + 0.0], p1 = [s * 0.12 * sc, my + 0.075], p2 = [s * 0.3 * sc, my + 0.065], p3 = [s * (0.43 * sc) + tp.x, my - 0.07 - lift + tp.y];
            const N = 26, c = [], up = [], dn = []; for (let i = 0; i <= N; i++) c.push(bez(p0, p1, p2, p3, i / N));
            for (let i = 0; i <= N; i++) { const a = c[Math.max(0, i - 1)], b = c[Math.min(N, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const t = i / N, w = (0.058 * Math.pow(1 - t, 0.55) + 0.006) * (0.6 + 0.4 * Math.sin(Math.min(1, t * 3) * Math.PI / 2 + 0.3)); up.push([c[i][0] - ty * w, c[i][1] + tx * w]); dn.push([c[i][0] + ty * w, c[i][1] - tx * w]); }
            ctx.beginPath(); up.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); for (let i = N; i >= 0; i--) ctx.lineTo(dn[i][0], dn[i][1]); ctx.closePath();
            const gr = ctx.createLinearGradient(0, my - 0.06, 0, my + 0.1); gr.addColorStop(0, '#4a3020'); gr.addColorStop(1, '#1d110a'); ctx.fillStyle = gr; ctx.fill();
            const r = rng(s + 5); ctx.lineCap = 'round'; ctx.lineWidth = 0.004; for (let k = 0; k < 40; k++) { const i = Math.floor(r() * (N - 1)); ctx.strokeStyle = r() < 0.3 ? 'rgba(120,90,60,.6)' : 'rgba(10,5,2,.6)'; ctx.beginPath(); ctx.moveTo(c[i][0], c[i][1] - 0.02 + r() * 0.03); ctx.lineTo(c[i + 1][0], c[i + 1][1] - 0.02 + r() * 0.03); ctx.stroke(); }
          }
        });
      },
    },
    bunny: {
      draw(F, ctx) {
        const S = F.S, g = F.gw, fw = g.fw, perk = F.spring('perk', 80, 7); perk.step(clamp(0.35 + F.ex.browUp * 1.4 - F.ex.browDown * 0.2, 0, 1), 0, F.dt);
        const NS = 7; S.ch ||= [[], []];
        local(ctx, F, () => {});
        [-1, 1].forEach((s, side) => {
          const tl = g.L(10), rootL = [s * 0.2, tl[1] - 0.02]; const m = ctx.getTransform(); // root in image px
          const root = g.eyeC.map((v, i) => v); const cs = Math.cos(g.roll), sn = Math.sin(g.roll);
          const rp = [g.eyeC[0] + (rootL[0] * cs - rootL[1] * sn) * fw, g.eyeC[1] + (rootL[0] * sn + rootL[1] * cs) * fw];
          const len = fw * 0.15, up = g.roll - Math.PI / 2, ch = S.ch[side];
          if (!ch.length) for (let i = 0; i <= NS; i++) ch.push({ x: rp[0], y: rp[1] - i * len, vx: 0, vy: 0 });
          ch[0].x = rp[0]; ch[0].y = rp[1];
          for (let i = 1; i <= NS; i++) {
            const prev = ch[i - 1]; const ang = up + s * (0.12 + i * 0.035 * (1.2 - perk.x)) + s * (1 - perk.x) * 0.02 * i * i * 0.3;
            const tx = prev.x + Math.cos(ang) * len, ty = prev.y + Math.sin(ang) * len + (1 - perk.x) * fw * 0.012 * i;
            const k = 260 - i * 16, c = 20; const p = ch[i]; const n = Math.max(1, Math.ceil(F.dt / 0.006)), h = F.dt / n;
            for (let j = 0; j < n; j++) { p.vx += ((tx - p.x) * k - p.vx * c) * h; p.vy += ((ty - p.y) * k - p.vy * c) * h; p.x += p.vx * h; p.y += p.vy * h; }
            const dx = p.x - prev.x, dy = p.y - prev.y, l = Math.hypot(dx, dy) || 1; p.x = prev.x + (dx / l) * len; p.y = prev.y + (dy / l) * len;
          }
          const W = (t) => fw * (0.1 * Math.sin(Math.min(1, t * 2.2 + 0.2) * Math.PI * 0.5) * (1 - t * 0.25) + 0.015);
          const edge = (inner) => { const a = [], b = []; for (let i = 0; i <= NS; i++) { const p = ch[i], q = ch[Math.min(NS, i + 1)], o = ch[Math.max(0, i - 1)]; let tx = q.x - o.x, ty = q.y - o.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const w = W(i / NS) * (inner ? 0.55 : 1) * (i === NS ? 0.55 : 1); a.push([p.x - ty * w, p.y + tx * w]); b.push([p.x + ty * w, p.y - tx * w]); } return [...a, ...b.reverse()]; };
          ctx.save(); spline(ctx, edge(false), true, 0.8); ctx.fillStyle = '#f6f1f0'; ctx.fill(); ctx.lineWidth = fw * 0.008; ctx.strokeStyle = '#c9bcbc'; ctx.stroke(); spline(ctx, edge(true), true, 0.8); ctx.fillStyle = '#ffb8cb'; ctx.fill(); ctx.restore();
        });
      },
    },
    crown: {
      draw(F, ctx) {
        const bob = F.spring('bob', 200, 10); bob.step(0, clamp(-F.vel[1] * 0.02, -0.12, 0.12), F.dt); const yaw = F.pose.yaw;
        local(ctx, F, (L) => {
          const top = L(10); ctx.translate(yaw * 0.16, top[1] - 0.04 + bob.y); ctx.scale(1.3 * Math.cos(yaw * 0.9), 1.3); ctx.rotate(bob.x * 0.5);
          const w = 0.3, base = 0.035, xs = [-0.28, -0.14, 0, 0.14, 0.28], hs = [0.2, 0.27, 0.34, 0.27, 0.2];
          ctx.beginPath(); ctx.moveTo(-w, base); ctx.quadraticCurveTo(0, base + 0.03, w, base); ctx.lineTo(w, -hs[4] + 0.02);
          for (let i = 4; i >= 0; i--) { ctx.lineTo(xs[i], -hs[i]); if (i) ctx.lineTo((xs[i] + xs[i - 1]) / 2, -0.095); }
          ctx.lineTo(-w, -hs[0] + 0.02); ctx.closePath(); const gr = ctx.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, '#d9a21b'); gr.addColorStop(0.35, '#ffe27a'); gr.addColorStop(0.6, '#f5c93c'); gr.addColorStop(1, '#c78a10'); ctx.fillStyle = gr; ctx.fill(); ctx.lineWidth = 0.009; ctx.strokeStyle = '#8a5a00'; ctx.lineJoin = 'round'; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-w, base - 0.045); ctx.quadraticCurveTo(0, base - 0.015, w, base - 0.045); ctx.lineWidth = 0.007; ctx.stroke();
          for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(xs[i], -hs[i] - 0.012, 0.022, 0, 7); ctx.fillStyle = '#ffe9a0'; ctx.fill(); ctx.lineWidth = 0.006; ctx.stroke(); }
          const jew = [[-0.14, '#2f7cff'], [0, '#e8203c'], [0.14, '#2f7cff']]; for (const [x, c] of jew) { ctx.beginPath(); ctx.ellipse(x, -0.015, 0.032, 0.036, 0, 0, 7); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 0.006; ctx.strokeStyle = '#8a5a00'; ctx.stroke(); ctx.beginPath(); ctx.arc(x - 0.01, -0.025, 0.008, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill(); }
          const ph = (F.t * 1.3) % 1, sp = Math.floor(F.t * 1.3) % 5; if (ph < 0.5) { const a = Math.sin(ph * 2 * Math.PI); star(ctx, xs[sp] + 0.02, -hs[sp] * 0.6, 0.05 * a, F.t, 'rgba(255,255,255,.95)'); }
        });
      },
    },
    gent: {
      draw(F, ctx) {
        const g = F.gw, fw = g.fw, lift = F.spring('lift', 140, 7), tilt = F.spring('tilt', 70, 4), chain = F.spring('chain', 40, 3.5); lift.step(clamp(F.ex.browUp * 0.7 - 0.0, 0, 0.7), 0, F.dt); tilt.step(clamp(-F.vel[0] * 0.04, -0.2, 0.2), 0, F.dt); chain.step(clamp(-F.vel[0] * 0.06, -0.3, 0.3), 0, F.dt);
        local(ctx, F, (L) => {
          const top = L(10), [a, b] = [L(g.eR), L(g.eL)].sort((p, q) => p[0] - q[0]);
          // monocle on the viewer's right eye
          const m = b; ctx.beginPath(); ctx.arc(m[0], m[1], 0.14, 0, 7); const lg = ctx.createRadialGradient(m[0] - 0.04, m[1] - 0.04, 0, m[0], m[1], 0.14); lg.addColorStop(0, 'rgba(255,255,255,.28)'); lg.addColorStop(1, 'rgba(180,220,255,.06)'); ctx.fillStyle = lg; ctx.fill(); ctx.lineWidth = 0.016; ctx.strokeStyle = '#d4a017'; ctx.stroke(); ctx.lineWidth = 0.005; ctx.strokeStyle = '#7a5a08'; ctx.beginPath(); ctx.arc(m[0], m[1], 0.152, 0, 7); ctx.stroke();
          ctx.beginPath(); ctx.arc(m[0] - 0.05, m[1] - 0.05, 0.07, 3.5, 4.6); ctx.lineWidth = 0.008; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(m[0] + 0.1, m[1] + 0.1); ctx.bezierCurveTo(m[0] + 0.18 + chain.x, m[1] + 0.3, m[0] + 0.1 + chain.x * 1.6, m[1] + 0.55, m[0] + 0.14 + chain.x * 2, m[1] + 0.85); ctx.lineWidth = 0.007; ctx.strokeStyle = '#d4a017'; ctx.stroke();
          // top hat that lifts when the eyebrows go up
          ctx.save(); ctx.translate(0, top[1] - 0.07 - lift.x * 0.4); ctx.rotate(tilt.x); const bw = 0.43, hh = 0.5;
          ctx.beginPath(); ctx.ellipse(0, 0, bw, 0.075, 0, 0, 7); ctx.fillStyle = '#111118'; ctx.fill();
          ctx.beginPath(); ctx.moveTo(-0.27, 0); ctx.lineTo(-0.255, -hh); ctx.quadraticCurveTo(0, -hh - 0.05, 0.255, -hh); ctx.lineTo(0.27, 0); ctx.quadraticCurveTo(0, 0.06, -0.27, 0); ctx.closePath(); const hg = ctx.createLinearGradient(-0.27, 0, 0.27, 0); hg.addColorStop(0, '#0c0c12'); hg.addColorStop(0.3, '#2a2a36'); hg.addColorStop(1, '#0a0a10'); ctx.fillStyle = hg; ctx.fill();
          ctx.beginPath(); ctx.ellipse(0, -hh, 0.255, 0.055, 0, 0, 7); ctx.fillStyle = '#26262f'; ctx.fill();
          ctx.beginPath(); ctx.moveTo(-0.267, -0.12); ctx.quadraticCurveTo(0, -0.06, 0.267, -0.12); ctx.lineTo(0.27, 0); ctx.quadraticCurveTo(0, 0.06, -0.27, 0); ctx.closePath(); ctx.fillStyle = '#a3162a'; ctx.fill(); ctx.fillStyle = '#e8b923'; ctx.fillRect(-0.04, -0.105, 0.08, 0.1);
          ctx.restore();
        });
      },
    },
    santa: {
      draw(F, ctx) {
        const g = F.gw, fw = g.fw, ex = F.ex, pom = F.spring('pom', 60, 3.2), jaw = F.spring('jaw', 120, 12); pom.step(clamp(-F.vel[0] * 0.07, -0.25, 0.25), clamp(-F.vel[1] * 0.05, -0.2, 0.2), F.dt); jaw.step(ex.jaw, 0, F.dt);
        // beard on its own layer so the mouth can be cut out of it
        const B = F.cv('beard', F.w, F.h); const bx = B.x;
        local(bx, F, (L) => {
          const jawP = []; for (let i = 28; i >= 8 && i < 36; i--) {} const idx = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454];
          const chinDrop = 0.16 + jaw.x * 0.3; const cy = L(152)[1], nose = L(2);
          const pts = idx.map((i, k) => { const p = L(i), u = Math.abs(k - 10) / 10; const out = [p[0] * 1.12, p[1] + 0.06]; return [out[0], out[1] + chinDrop * (1 - u * u)]; });
          const topEdge = [[0.58, nose[1] + 0.04], [0.3, nose[1] + 0.07], [0, nose[1] + 0.1], [-0.3, nose[1] + 0.07], [-0.58, nose[1] + 0.04]];
          bx.beginPath(); pts.forEach((p, i) => (i ? bx.lineTo(p[0], p[1]) : bx.moveTo(p[0], p[1]))); for (const p of topEdge) bx.lineTo(p[0], p[1]); bx.closePath(); bx.fillStyle = '#fff'; bx.fill();
          const r = rng(9); bx.strokeStyle = '#fff'; bx.lineWidth = 0.09; bx.lineCap = 'round'; bx.beginPath(); pts.forEach((p, i) => (i ? bx.lineTo(p[0], p[1]) : bx.moveTo(p[0], p[1]))); bx.stroke();
          for (let i = 0; i < pts.length; i++) { bx.beginPath(); bx.arc(pts[i][0], pts[i][1] + 0.01, 0.06 + r() * 0.025, 0, 7); bx.fillStyle = '#fff'; bx.fill(); }
          bx.strokeStyle = 'rgba(150,160,185,.55)'; bx.lineWidth = 0.006; for (let i = 0; i < 26; i++) { const k = 2 + Math.floor(r() * (pts.length - 4)), p = pts[k]; bx.beginPath(); bx.moveTo(p[0] + (r() - 0.5) * 0.08, p[1] - 0.15 - r() * 0.1); bx.quadraticCurveTo(p[0] + 0.04, p[1] - 0.06, p[0] + (r() - 0.5) * 0.06, p[1] + 0.05); bx.stroke(); }
        });
        const lips = LIPS_OUT.map((i) => F.q(i)); const cx = lips.reduce((a, p) => a + p[0], 0) / lips.length, cy2 = lips.reduce((a, p) => a + p[1], 0) / lips.length; bx.globalCompositeOperation = 'destination-out'; poly(bx, lips.map((p) => [cx + (p[0] - cx) * 1.35, cy2 + (p[1] - cy2) * 1.5])); bx.fillStyle = '#000'; bx.fill(); bx.globalCompositeOperation = 'source-over';
        ctx.save(); ctx.shadowColor = 'rgba(0,0,40,.35)'; ctx.shadowBlur = fw * 0.04; ctx.drawImage(B.c, 0, 0); ctx.restore();
        local(ctx, F, (L) => {
          const top = L(10), n = L(2); const gw = (x, y, rx, ry, rot) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, 7); const gr = ctx.createLinearGradient(x, y - ry, x, y + ry); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#dfe4ef'); ctx.fillStyle = gr; ctx.fill(); ctx.lineWidth = 0.005; ctx.strokeStyle = 'rgba(140,150,175,.6)'; ctx.stroke(); };
          const my = n[1] + 0.07; for (const s of [-1, 1]) { gw(s * 0.14, my, 0.17, 0.06, s * 0.28); gw(s * 0.29, my + 0.04, 0.1, 0.04, s * 0.6); }
          // hat: red body falling to one side, fluffy band, swinging pompom
          const y0 = top[1] - 0.03, tx = 0.34 + pom.x, ty = y0 - 0.2 + pom.y; ctx.beginPath(); ctx.moveTo(-0.4, y0); ctx.bezierCurveTo(-0.42, y0 - 0.45, 0.1, y0 - 0.62, 0.3, y0 - 0.34); ctx.quadraticCurveTo(tx + 0.02, ty - 0.08, tx, ty); ctx.quadraticCurveTo(tx + 0.06, y0 - 0.2, 0.42, y0); ctx.closePath(); const hg = ctx.createLinearGradient(-0.4, 0, 0.4, 0); hg.addColorStop(0, '#d11a2a'); hg.addColorStop(0.6, '#ee2f3d'); hg.addColorStop(1, '#a90f20'); ctx.fillStyle = hg; ctx.fill(); ctx.lineWidth = 0.006; ctx.strokeStyle = '#7a0b17'; ctx.stroke();
          const rb = rng(4); for (let i = 0; i <= 14; i++) { const u = i / 14; ctx.beginPath(); ctx.arc(-0.42 + 0.84 * u, y0 + 0.005 + Math.sin(u * 3.1) * 0.015 + (rb() - 0.5) * 0.01, 0.052, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); }
          ctx.beginPath(); ctx.roundRect(-0.43, y0 - 0.035, 0.86, 0.075, 0.037); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 0.005; ctx.strokeStyle = 'rgba(150,160,185,.5)'; ctx.stroke();
          const pg = ctx.createRadialGradient(tx - 0.02, ty - 0.02, 0.005, tx, ty, 0.085); pg.addColorStop(0, '#fff'); pg.addColorStop(1, '#dde3ef'); ctx.beginPath(); ctx.arc(tx, ty, 0.08, 0, 7); ctx.fillStyle = pg; ctx.fill();
          for (const s of [-1, 1]) { const c = L(s < 0 ? 50 : 280); const gr = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], 0.13); gr.addColorStop(0, 'rgba(255,90,100,.3)'); gr.addColorStop(1, 'rgba(255,90,100,0)'); ctx.fillStyle = gr; ctx.fillRect(c[0] - 0.14, c[1] - 0.14, 0.28, 0.28); }
        });
      },
    },
    glasses: {
      warp(F) { for (const e of [F.g.eR, F.g.eL]) F.bulge(e, 0.2, 1.9); },
      draw(F, ctx) {
        const g = F.gw, yaw = F.pose.yaw;
        local(ctx, F, (L) => {
          const [a, b] = [L(g.eR), L(g.eL)].sort((p, q) => p[0] - q[0]); const r = 0.185; ctx.lineCap = 'round';
          for (const c of [a, b]) { ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, 7); const lg = ctx.createLinearGradient(c[0] - r, c[1] - r, c[0] + r, c[1] + r); lg.addColorStop(0, 'rgba(190,225,255,.22)'); lg.addColorStop(1, 'rgba(120,170,230,.08)'); ctx.fillStyle = lg; ctx.fill(); ctx.lineWidth = 0.026; ctx.strokeStyle = '#17171b'; ctx.stroke(); ctx.beginPath(); ctx.arc(c[0], c[1], r + 0.012, 0, 7); ctx.lineWidth = 0.004; ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.stroke();
            ctx.beginPath(); ctx.arc(c[0], c[1], r * 0.72, 3.7, 4.55); ctx.lineWidth = 0.014; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.stroke(); ctx.beginPath(); ctx.arc(c[0] + 0.06, c[1] + 0.07, 0.016, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill(); }
          ctx.beginPath(); ctx.moveTo(a[0] + r, a[1] - 0.02); ctx.quadraticCurveTo((a[0] + b[0]) / 2, a[1] - 0.09, b[0] - r, b[1] - 0.02); ctx.lineWidth = 0.024; ctx.strokeStyle = '#17171b'; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(a[0] - r, a[1] - 0.01); ctx.lineTo(-0.56, a[1] + 0.01); ctx.moveTo(b[0] + r, b[1] - 0.01); ctx.lineTo(0.56, b[1] + 0.01); ctx.lineWidth = 0.02; ctx.stroke();
        });
      },
    },
  };
}
