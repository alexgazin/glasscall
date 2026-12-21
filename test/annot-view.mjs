// The phone viewer reads a shared page: pinch and two-finger pan move the picture WITH the ink, a double tap toggles 1x / 2.5x, a "1×" chip resets, one finger draws when drawing is armed
// (two fingers navigate, the stroke of the first finger is taken back), one finger pans a zoomed picture when it is not. Strokes stay in 0..10000 of the frame. Touch is real (Chrome DevTools input events).
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 3196; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 7000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const mk = async (name, room, { touch = false, viewport = { width: 1280, height: 800 }, share = false } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'], ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript(() => { window.__noIdle = true; }); if (share) await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.cdp = await ctx.newCDPSession(p); return p;
};
const touch = (p, type, pts) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q.x, y: q.y, id: q.id ?? i })) });
const view = (p) => AN(p, (a) => { const sf = [...a.surfaces][0]; const v = sf.view || { k: 1, x: 0, y: 0 }; return { k: +v.k.toFixed(3), x: +v.x.toFixed(1), y: +v.y.toFixed(1), cw: sf.cv.width, ch: sf.cv.height, chip: !!sf.zchip }; });
const geo = (p) => AN(p, (a) => { const sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return { l: bb.left, t: bb.top, w: bb.width, h: bb.height, r: sf.rect, ar: sf.ar }; });
const where = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const v = sf.view || { k: 1, x: 0, y: 0 }, bb = sf.box.getBoundingClientRect(); const ink = { x: bb.left + v.k * (sf.rect.x + nx * sf.rect.w) + v.x, y: bb.top + v.k * (sf.rect.y + ny * sf.rect.h) + v.y };
  let vid = null; if (sf.video) { const r = sf.video.getBoundingClientRect(), ar = sf.ar, cw = Math.min(r.width, r.height * ar), ch = cw / ar; vid = { x: r.left + (r.width - cw) / 2 + nx * cw, y: r.top + (r.height - ch) / 2 + ny * ch }; } return { ink, vid }; }, [nx, ny]);
const nS = (p, own) => AN(p, (a, own) => a.count(own), own);
const pinch = async (p, c, d0, d1, steps = 6) => { const at = (d) => [{ x: c.x - d / 2, y: c.y, id: 0 }, { x: c.x + d / 2, y: c.y, id: 1 }]; await touch(p, 'touchStart', at(d0)); for (let i = 1; i <= steps; i++) await touch(p, 'touchMove', at(d0 + ((d1 - d0) * i) / steps)); await touch(p, 'touchEnd', []); await wait(120); };
const tap = async (p, q) => { await touch(p, 'touchStart', [q]); await wait(30); await touch(p, 'touchEnd', []); };
try {
  const T = await mk('Анна', 'av-1', { share: true }), S = await mk('Катя', 'av-1', { touch: true, viewport: { width: 390, height: 844 } }); await wait(1200);
  await T.click('#bShare'); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1, 9000); await until(() => S.evaluate(() => document.querySelector('.tile.share video')?.videoWidth > 0), 9000); await until(async () => (await AN(T, (a) => a?.surfaces.size)) === 1, 9000); await wait(800);
  await AN(T, (a) => a.setDrawing(true));
  const tw = await where(T, 0.2, 0.37); await T.mouse.move(tw.ink.x - 30, tw.ink.y); await T.mouse.down(); await T.mouse.move(tw.ink.x, tw.ink.y - 25, { steps: 6 }); await T.mouse.move(tw.ink.x + 40, tw.ink.y, { steps: 6 }); await T.mouse.move(tw.ink.x, tw.ink.y + 25, { steps: 6 }); await T.mouse.move(tw.ink.x - 30, tw.ink.y, { steps: 6 }); await T.mouse.up();
  check(await until(async () => (await nS(S)) === 1), 'the phone sees the teacher\'s stroke');
  const g0 = await geo(S), v0 = await view(S); check(v0.k === 1 && !v0.chip, `1x at the start, no chip (the picture is ${Math.round(g0.r.w)}x${Math.round(g0.r.h)} px)`);
  const cx = g0.l + g0.w / 2, cy = g0.t + g0.h / 2, hw = await where(S, 0.2, 0.37); await pinch(S, { x: hw.ink.x + 40, y: hw.ink.y }, 60, 160); const v1 = await view(S);
  check(v1.k > 2 && v1.k <= 6, `a pinch zooms the picture (k = ${v1.k})`); check(v1.cw === v0.cw && v1.ch === v0.ch, `the canvas backing store does not change with the zoom (${v0.cw}x${v0.ch})`); check(v1.chip && (await S.locator('.an-zchip').innerText()) === '1×', 'the "1×" chip appears');
  { const w = await where(S, 0.2, 0.37); check(Math.hypot(w.ink.x - w.vid.x, w.ink.y - w.vid.y) < 1.5, `the ink layer and the video agree on where a frame point is (${w.ink.x.toFixed(1)},${w.ink.y.toFixed(1)} vs ${w.vid.x.toFixed(1)},${w.vid.y.toFixed(1)})`);
    const found = await AN(S, (a) => { const sf = [...a.surfaces][0]; const d = sf.ctx.getImageData(0, 0, sf.cv.width, sf.cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n; }); check(found > 200, `the zoomed ink is drawn (${found} opaque pixels)`); }
  { const before = await view(S); await touch(S, 'touchStart', [{ x: cx, y: cy }]); for (let i = 1; i <= 6; i++) await touch(S, 'touchMove', [{ x: cx - i * 15, y: cy - i * 4 }]); await touch(S, 'touchEnd', []); await wait(150); const after = await view(S);
    check(after.x < before.x - 40 && after.k === before.k, `one finger pans the zoomed picture (x ${before.x} -> ${after.x})`); check((await nS(S, true)) === 0, 'and draws nothing'); }
  { await touch(S, 'touchStart', [{ x: cx, y: cy }]); for (let i = 1; i <= 8; i++) await touch(S, 'touchMove', [{ x: cx + i * 60, y: cy + i * 60 }]); await touch(S, 'touchEnd', []); await wait(150); const v = await view(S), g = await geo(S);
    check((v.x <= -g.r.x * v.k + 0.5 || g.r.w * v.k <= g.w) && (v.y <= -g.r.y * v.k + 0.5 || g.r.h * v.k <= g.h), `the pan stops at the edge of the picture (${v.x}, ${v.y})`); }
  await S.tap('.an-zchip'); await wait(200); { const v = await view(S); check(v.k === 1 && v.x === 0 && v.y === 0 && !v.chip, 'the chip brings back 1x and goes away'); const w = await where(S, 0.5, 0.5); check(Math.hypot(w.ink.x - w.vid.x, w.ink.y - w.vid.y) < 1.5, 'the video is back in place'); }
  { const q = { x: g0.l + g0.w * 0.3, y: g0.t + g0.h / 2 }; await tap(S, q); await wait(60); await tap(S, q); await wait(250); const v = await view(S); check(Math.abs(v.k - 2.5) < 0.01, `a double tap zooms to 2.5x (k = ${v.k})`);
    await tap(S, q); await wait(60); await tap(S, q); await wait(250); check((await view(S)).k === 1, 'a second double tap goes back to 1x'); }
  { await touch(S, 'touchStart', [{ x: cx, y: cy }]); for (let i = 1; i <= 5; i++) await touch(S, 'touchMove', [{ x: cx + i * 10, y: cy }]); await touch(S, 'touchEnd', []); await wait(120); const v = await view(S); check(v.k === 1 && v.x === 0, 'at 1x a finger drag moves nothing'); }
  await AN(S, (a) => a.setDrawing(true)); await wait(300); await pinch(S, { x: cx, y: cy }, 60, 150); const vz = await view(S); check(vz.k > 1.8, `drawing armed: two fingers still zoom (k = ${vz.k})`); check((await nS(S, true)) === 0, '…and leave no stroke (the first finger\'s stroke is taken back)'); check(await until(async () => (await nS(T)) === 1), 'the other page has no junk either');
  { const wq = await where(S, 0.6, 0.62), wr = await where(S, 0.75, 0.62); const a = wq.ink, c = wr.ink; await touch(S, 'touchStart', [a]); for (let i = 1; i <= 8; i++) await touch(S, 'touchMove', [{ x: a.x + ((c.x - a.x) * i) / 8, y: a.y + ((c.y - a.y) * i) / 8 }]); await touch(S, 'touchEnd', []); await wait(400);
    const after = await view(S); check(after.k === vz.k && after.x === vz.x && after.y === vz.y, 'one finger draws, the view does not move'); check((await nS(S, true)) === 1 && (await until(async () => (await nS(T)) === 2)), 'the stroke is kept, the teacher sees it');
    const pts = await AN(S, (a) => { const st = [...a.strokes.values()].find((s) => s.from === window.__glass.S.id); return st.p.slice(0, 2).concat(st.p.slice(-2)); }); check(Math.abs(pts[0] - 6000) < 150 && Math.abs(pts[1] - 6200) < 200 && Math.abs(pts[2] - 7500) < 150, `drawn under zoom, the stroke is where the finger is on the PAGE: (${pts[0]},${pts[1]}) to (${pts[2]},${pts[3]}) in 0..10000`);
    const tpts = await AN(T, (a) => { const st = [...a.strokes.values()].find((s) => s.from !== window.__glass.S.id && s.t === 'p' && s.p.length > 3 && s.p[0] > 5000); return st ? st.p.slice(0, 2) : null; }); check(tpts && Math.abs(tpts[0] - pts[0]) < 3 && Math.abs(tpts[1] - pts[1]) < 3, 'the laptop has the same points'); }
  { const v0b = await view(S); const q = { x: g0.l + 30, y: g0.t + g0.h - 20 }; await tap(S, q); await wait(60); await tap(S, q); await wait(250); check((await view(S)).k === v0b.k, 'while drawing a double tap does not zoom'); await AN(S, (a) => a.clear(false)); }
  await AN(S, (a) => a.setDrawing(false)); await S.tap('.an-zchip'); await wait(200);
  await S.setViewportSize({ width: 844, height: 390 }); await wait(700); { const g = await geo(S); await pinch(S, { x: g.l + g.w / 2, y: g.t + g.h / 2 }, 60, 140); const v = await view(S); check(v.k > 1.8, `after turning the phone the zoom still works (k = ${v.k})`); await S.setViewportSize({ width: 390, height: 844 }); await wait(700); const v2 = await view(S), g2 = await geo(S); check(v2.k === 1 || (v2.x <= 0.5 && v2.x >= g2.w - g2.w * v2.k - 0.5), 'turning back keeps the picture covering the box'); await S.tap('.an-zchip').catch(() => {}); }
  await T.click('#stopShare'); await T.evaluate(() => [...document.querySelectorAll('.toast .btn.primary')].find((x) => x.textContent.includes('Остановить'))?.click()); await wait(800); check(!(await S.$('.an-zchip')), 'no chip is left when the share ends');
  await T.click('#bMore'); await T.click('#mBoard'); await until(async () => (await AN(S, (a) => a?.sess?.kind)) === 'board'); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1); await wait(800);
  { const g = await geo(S), c = { x: g.l + g.w / 2, y: g.t + g.h / 2 }; await pinch(S, c, 60, 150); const v = await view(S); check(v.k > 1.8 && v.chip, `the board zooms too (k = ${v.k}) and gets the chip`);
    const w = await where(S, 0.3, 0.3); const px = await AN(S, (a, [x, y]) => { const sf = [...a.surfaces][0], bb = sf.box.getBoundingClientRect(), d = sf.ctx.getImageData(Math.round((x - bb.left) * sf.dpr), Math.round((y - bb.top) * sf.dpr), 1, 1).data; return [d[0], d[1], d[2]]; }, [w.ink.x, w.ink.y]); check(px[0] > 200 && px[1] > 200, `the paper is drawn under the zoom (${px})`); }
} catch (e) { console.log('ERR', e); ok = false; } finally { await b.close(); srv.kill(); }
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); ok = false; }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
