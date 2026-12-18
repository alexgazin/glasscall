// Effects that react to the face: fire breath, mouth portal, steaming ears, bushy brows, googly eyes.
const LIPS_IN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const LIPS_OUT = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const BR = [[70, 63, 105, 66, 107], [300, 293, 334, 296, 336]];
const EYE_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], EYE_L = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];

const sprites = new Map();
function sprite(r, g, b, soft = 0.0) { // soft round blob, cached per colour
  const k = `${r | 0},${g | 0},${b | 0},${soft}`; let c = sprites.get(k); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${r | 0},${g | 0},${b | 0},1)`); gr.addColorStop(0.35 + soft, `rgba(${r | 0},${g | 0},${b | 0},.6)`); gr.addColorStop(1, `rgba(${r | 0},${g | 0},${b | 0},0)`); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); sprites.set(k, c); return c;
}
const lerpc = (stops, u) => { for (let i = 1; i < stops.length; i++) if (u <= stops[i][0]) { const a = stops[i - 1], b = stops[i], t = (u - a[0]) / (b[0] - a[0]); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * t); } return stops[stops.length - 1].slice(1); };
const FIRE = [[0, 255, 225, 150, 0.55], [0.2, 255, 165, 45, 0.6], [0.5, 235, 75, 18, 0.5], [0.8, 130, 30, 12, 0.3], [1, 50, 20, 15, 0]];
const STEAM = [[0, 255, 255, 255, 0.0], [0.15, 250, 250, 255, 0.6], [1, 225, 230, 240, 0]];

export function react(art) {
  const { local, spline, poly, rng, clamp } = art;
  const centroid = (pts) => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  const hide = (F, ids, dy, rx, ry) => { // paint the real feature over with skin taken from just above it
    const ctx = F.ctx, pts = ids.map((i) => F.q(i)), [cx, cy] = centroid(pts); const fw = F.gw.fw;
    const w = Math.ceil(rx * 2), h = Math.ceil(ry * 2); if (w < 4 || h < 4) return; const t = F.cv('heal', w, h);
    t.x.drawImage(ctx.canvas, cx - rx, cy - ry - dy, w, h, 0, 0, w, h); const gr = t.x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(rx, ry)); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.6, 'rgba(0,0,0,.95)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    t.x.globalCompositeOperation = 'destination-in'; t.x.save(); t.x.translate(w / 2, h / 2); t.x.scale(1, ry / rx); t.x.translate(-w / 2, -h / 2); t.x.fillStyle = gr; t.x.fillRect(-w, -w, w * 3, w * 3); t.x.restore(); ctx.drawImage(t.c, cx - rx, cy - ry);
  };
  return {
    fire: {
      draw(F, ctx) {
        const S = F.S, g = F.gw, fw = g.fw, jaw = F.ex.jaw; const P = (S.p ||= []);
        const m = [(F.q(13)[0] + F.q(14)[0]) / 2, (F.q(13)[1] + F.q(14)[1]) / 2], dir = g.roll + Math.PI / 2;
        const power = clamp((jaw - 0.18) * 3.2, 0, 1); S.pw = (S.pw || 0) + (power - (S.pw || 0)) * 0.3;
        if (power > 0.02) { S.acc = (S.acc || 0) + F.dt * 170 * power; while (S.acc > 1 && P.length < 190) { S.acc--; const a = dir + (Math.random() - 0.5) * 0.55, sp = fw * (1.8 + Math.random() * 2.6); P.push({ x: m[0] + (Math.random() - 0.5) * fw * 0.05, y: m[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: 0.45 + Math.random() * 0.5, s: fw * (0.035 + Math.random() * 0.04), g: fw * (0.2 + Math.random() * 0.5) }); } }
        if (S.pw > 0.03) { const gr = ctx.createRadialGradient(m[0], m[1] + fw * 0.2, 0, m[0], m[1] + fw * 0.2, fw * 1.1); gr.addColorStop(0, `rgba(255,150,40,${0.38 * S.pw})`); gr.addColorStop(1, 'rgba(255,100,20,0)'); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = gr; ctx.fillRect(m[0] - fw * 1.2, m[1] - fw, fw * 2.4, fw * 2.6); }
        for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.age += F.dt; if (p.age >= p.life) { P.splice(i, 1); continue; } p.vy -= p.g * F.dt; p.vx *= 1 - F.dt * 0.9; p.vy *= 1 - F.dt * 0.9; p.x += p.vx * F.dt; p.y += p.vy * F.dt; }
        for (const p of P) { const u = p.age / p.life, c = lerpc(FIRE, u), sz = p.s * (1 + u * 4.2); ctx.globalCompositeOperation = u < 0.62 ? 'lighter' : 'source-over'; ctx.globalAlpha = c[3]; ctx.drawImage(sprite(c[0], c[1], c[2]), p.x - sz, p.y - sz, sz * 2, sz * 2); }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      },
    },
    portal: {
      warp(F) { const g = F.g, sp = F.spring('pw', 120, 12); sp.step(clamp(F.ex.jaw * 2, 0, 1), 0, F.dt); F.def(g.mouth[0], g.mouth[1], g.fw * 0.5, g.fw * 0.4, { k: 1 - 0.25 * sp.x }); },
      draw(F, ctx) {
        const q = F.q, fw = F.gw.fw; const inner = LIPS_IN.map((i) => q(i)); const open = Math.hypot(q(13)[0] - q(14)[0], q(13)[1] - q(14)[1]); if (open < fw * 0.03) return;
        const [cx, cy] = centroid(inner); let R = 0; for (const p of inner) R = Math.max(R, Math.hypot(p[0] - cx, p[1] - cy)); const t = F.t, a = clamp((open / fw - 0.03) * 12, 0, 1);
        ctx.save(); poly(ctx, inner); ctx.clip(); ctx.globalAlpha = a;
        const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.15); bg.addColorStop(0, '#000'); bg.addColorStop(0.5, '#10062a'); bg.addColorStop(1, '#3a1170'); ctx.fillStyle = bg; ctx.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4);
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (let arm = 0; arm < 4; arm++) { ctx.beginPath(); for (let th = 0.2; th < 7.6; th += 0.2) { const r = (th / 7.6) * R * 1.25, an = th * 1.0 + t * 3.2 + arm * Math.PI / 2; const x = cx + Math.cos(an) * r, y = cy + Math.sin(an) * r * 0.9; th === 0.2 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.lineWidth = R * 0.07; ctx.strokeStyle = arm % 2 ? 'rgba(80,200,255,.7)' : 'rgba(170,90,255,.75)'; ctx.stroke(); }
        const r = rng(5); for (let i = 0; i < 18; i++) { const rr = r() * R * 1.1, an = r() * 6.3 + t * (0.6 + r() * 1.8), s = (0.4 + r()) * R * 0.045 * (1 + Math.sin(t * 6 + i)); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr * 0.9, s, 0, 7); ctx.fill(); }
        ctx.restore();
        ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'lighter'; poly(ctx, inner); ctx.lineWidth = fw * 0.016; ctx.shadowColor = '#a070ff'; ctx.shadowBlur = fw * 0.06; ctx.strokeStyle = 'rgba(190,150,255,.9)'; ctx.stroke(); ctx.restore();
      },
    },
    steam: {
      draw(F, ctx) {
        const S = F.S, g = F.gw, fw = g.fw, ex = F.ex; const an = F.spring('an', 50, 9); an.step(clamp(ex.browDown * 1.4 + ex.press * 0.4 + ex.frown * 0.6 - ex.smile * 0.25, 0, 1), 0, F.dt); const A = clamp(an.x, 0, 1);
        if (A > 0.04) { const L = F.cv('steam', F.w, F.h); F.feather(L.x, OVAL.map((i) => F.q(i)), fw * 0.08, 'source-over', '#000'); L.x.globalCompositeOperation = 'source-in'; L.x.fillStyle = `rgb(255,${255 - A * 105 | 0},${255 - A * 125 | 0})`; L.x.fillRect(0, 0, F.w, F.h); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(L.c, 0, 0); ctx.globalCompositeOperation = 'source-over'; }
        const P = (S.p ||= []); S.acc = (S.acc || 0) + F.dt * (8 + A * 70);
        while (S.acc > 1 && P.length < 160) { S.acc--; for (const s of [-1, 1]) { const e = F.q(s < 0 ? 234 : 454); P.push({ x: e[0] + s * fw * 0.04, y: e[1], vx: s * fw * (0.25 + Math.random() * 0.4), vy: -fw * (0.7 + Math.random() * 0.9), age: 0, life: 0.9 + Math.random() * 0.9, s: fw * (0.06 + Math.random() * 0.05), ph: Math.random() * 6 }); } }
        for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.age += F.dt; if (p.age >= p.life) { P.splice(i, 1); continue; } p.x += (p.vx + Math.sin(p.age * 5 + p.ph) * fw * 0.1) * F.dt; p.y += p.vy * F.dt; p.vx *= 1 - F.dt * 0.7; }
        for (const p of P) { const u = p.age / p.life, c = lerpc(STEAM, u), sz = p.s * (1 + u * 2.6); ctx.globalAlpha = c[3] * (0.6 + A * 0.4); ctx.drawImage(sprite(c[0], c[1], c[2], 0.15), p.x - sz, p.y - sz, sz * 2, sz * 2); }
        ctx.globalAlpha = 1;
        if (A > 0.3) local(ctx, F, (L2) => { const t = L2(10), k = (A - 0.2) * (1 + 0.14 * Math.sin(F.t * 16)); ctx.save(); ctx.translate(0.27, t[1] + 0.16); ctx.scale(k * 1.0, k * 1.0); ctx.lineWidth = 0.012; ctx.strokeStyle = '#7a0a0a'; ctx.fillStyle = '#ee1c25'; for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); ctx.beginPath(); ctx.moveTo(0.018, 0.018); ctx.quadraticCurveTo(0.1, 0.012, 0.115, 0.115); ctx.quadraticCurveTo(0.03, 0.09, 0.018, 0.018); ctx.fill(); ctx.stroke(); ctx.restore(); } ctx.restore(); });
      },
    },
    brows: {
      draw(F, ctx) {
        const g = F.gw, fw = g.fw, ex = F.ex; const lift = F.spring('lift', 230, 10); lift.step(clamp(ex.browUp * 1.6 - ex.browDown * 0.5, -0.5, 1), 0, F.dt);
        const sway = F.spring('sw', 60, 3.5); sway.step(clamp(-F.vel[0] * 0.04, -0.2, 0.2), 0, F.dt);
        const up = fw * (0.07 + lift.x * 0.3), sc = 1.0 + lift.x * 0.2; const ux = Math.sin(g.roll), uy = -Math.cos(g.roll);
        for (const ids of BR) hide(F, ids, fw * 0.17, fw * 0.24, fw * 0.1);
        BR.forEach((ids, side) => {
          let pts = ids.map((i) => [F.q(i)[0] + ux * up, F.q(i)[1] + uy * up]); if (side === 1) pts.reverse(); // outer -> inner
          pts = art.sample(pts, 18); const N = pts.length - 1; const body = [], nrm = [], tan = [];
          const wf = (u) => fw * sc * (0.04 + 0.085 * Math.sin(Math.min(1, u * 1.25 + 0.15) * Math.PI * 0.9) * (1 - 0.15 * u)); // caterpillar: thin at the outer tip, fat in the middle
          for (let i = 0; i <= N; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; let nx = ty, ny = -tx; if (nx * ux + ny * uy < 0) { nx = -nx; ny = -ny; } nrm.push([nx, ny]); tan.push([tx, ty]); body.push(wf(i / N)); }
          ctx.beginPath(); for (let i = 0; i <= N; i++) { const p = pts[i], n = nrm[i], w = body[i] * 0.55; i ? ctx.lineTo(p[0] + n[0] * w, p[1] + n[1] * w) : ctx.moveTo(p[0] + n[0] * w, p[1] + n[1] * w); } for (let i = N; i >= 0; i--) { const p = pts[i], n = nrm[i], w = body[i] * 0.45; ctx.lineTo(p[0] - n[0] * w, p[1] - n[1] * w); } ctx.closePath(); ctx.fillStyle = '#2a1a11'; ctx.fill();
          const r = rng(side * 13 + 3); ctx.lineCap = 'round';
          for (let k = 0; k < 300; k++) { const u = r() * N, i = Math.min(N - 1, Math.floor(u)), f = u - i; const P = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; const nn = [nrm[i][0] + (nrm[i + 1][0] - nrm[i][0]) * f, nrm[i][1] + (nrm[i + 1][1] - nrm[i][1]) * f]; const w = body[i] + (body[i + 1] - body[i]) * f; const v = r() - 0.42; const sd = Math.sign(v) || 1;
            const bx = P[0] + nn[0] * w * v * 0.95, by = P[1] + nn[1] * w * v * 0.95; const len = fw * (0.03 + r() * 0.05) * sc; const ang = (r() - 0.5) * 0.7 + sway.x * 3; const tx = tan[i][0], ty = tan[i][1]; const dx = nn[0] * sd * 0.55 + tx * 0.8, dy = nn[1] * sd * 0.55 + ty * 0.8, dl = Math.hypot(dx, dy), cs = Math.cos(ang), sn = Math.sin(ang);
            const col = r(); ctx.strokeStyle = col < 0.1 ? '#7a665a' : col < 0.5 ? '#150c07' : col < 0.8 ? '#33201a' : '#4a3226'; ctx.lineWidth = fw * (0.006 + r() * 0.004); ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + ((dx * cs - dy * sn) / dl) * len * 0.5 + nn[0] * len * 0.1, by + ((dx * sn + dy * cs) / dl) * len * 0.5, bx + ((dx * cs - dy * sn) / dl) * len, by + ((dx * sn + dy * cs) / dl) * len); ctx.stroke(); }
        });
      },
    },
    googly: {
      draw(F, ctx) {
        const S = F.S, g = F.gw, fw = g.fw, ex = F.ex; S.e ||= [{ x: 0, y: 0, vx: 0, vy: 0 }, { x: 0, y: 0, vx: 0, vy: 0 }];
        const c = F.c; const acc = (S.v || (S.v = [0, 0])); const ax = (F.vel[0] - acc[0]) / Math.max(F.dt, 0.005), ay = (F.vel[1] - acc[1]) / Math.max(F.dt, 0.005); acc[0] = F.vel[0]; acc[1] = F.vel[1];
        const rads = [0.165, 0.135], pup = [0.085, 0.06], eyes = [F.gw.eR, F.gw.eL].sort((a, b) => a[0] - b[0]); const bl = [ex.blinkR, ex.blinkL];
        eyes.forEach((e, i) => {
          const r = rads[i] * fw, pr = pup[i] * fw, lim = r - pr * 0.95, p = S.e[i]; const n = Math.max(1, Math.ceil(F.dt / 0.006)), h = F.dt / n;
          const gx = -Math.sin(g.roll) * 0, gy = 1; // gravity points down on screen
          for (let k = 0; k < n; k++) { p.vx += (-ax * 0.35 * fw + gx * fw * 7) * h; p.vy += (-ay * 0.35 * fw + gy * fw * 7) * h; p.vx *= 1 - 2.2 * h; p.vy *= 1 - 2.2 * h; p.x += p.vx * h; p.y += p.vy * h; const d = Math.hypot(p.x, p.y); if (d > lim) { const nx = p.x / d, ny = p.y / d; p.x = nx * lim; p.y = ny * lim; const vn = p.vx * nx + p.vy * ny; if (vn > 0) { p.vx -= 1.6 * vn * nx; p.vy -= 1.6 * vn * ny; } } }
          const sq = 1 - clamp(bl[i], 0, 1) * 0.85;
          ctx.save(); ctx.translate(e[0], e[1]); ctx.scale(1, sq);
          ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); const gr = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#e4e4e8'); ctx.fillStyle = gr; ctx.fill(); ctx.lineWidth = fw * 0.011; ctx.strokeStyle = '#1b1b1f'; ctx.stroke();
          ctx.beginPath(); ctx.arc(p.x, p.y, pr, 0, 7); ctx.fillStyle = '#0d0d10'; ctx.fill(); ctx.beginPath(); ctx.arc(p.x - pr * 0.3, p.y - pr * 0.35, pr * 0.28, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill(); ctx.restore();
        });
      },
    },
  };
}
