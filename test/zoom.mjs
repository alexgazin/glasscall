// Self view switch (click / tap / keyboard on your own thumbnail) and camera zoom (slider, readout, reset, pan, pinch), through the real UI.
// The fake camera plays a generated pattern (luma grows left to right, chroma top to bottom), so what the OTHER browser receives says how the picture was cropped.
// Make the pattern: made by test/zoom-pattern.py; without it the stock fake camera is used and the content checks are skipped.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'); const PORT = +process.env.PORT || 3175;
const GRID = process.env.GRID || '/tmp/claude-0/s/107279260170/scratchpad/zoom/grid.y4m'; const HAVE = fs.existsSync(GRID);
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(HAVE ? [`--use-file-for-fake-video-capture=${GRID}`] : []), '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
const mk = async (n, room, { init, viewport = { width: 1280, height: 800 }, dev, rest = false } = {}) => {
  const c = await b.newContext({ permissions: ['camera', 'microphone'], viewport, locale: 'en-US', ...(dev || {}) }); c.__rest = rest; // (the rail itself never shows on a picture any more: the zoom is a popover, see the first part. The slider logic is the same code, so the older checks drive it through the rail with a test style; rest: true leaves the page as users see it)
  await c.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (!c.__rest) await c.addInitScript(() => addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.tile.self > .zoomctl.zs{display:flex!important}'; document.head.append(st); })); if (init) await c.addInitScript(init);
  const p = await c.newPage(); p.on('pageerror', (e) => errs.push(n + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', n); await p.waitForTimeout(900); await p.click('#joinBtn'); await p.waitForTimeout(400); return p;
};
const remoteReady = (p) => until(() => p.evaluate(() => { const v = document.querySelector('.tile:not(.self) video'); return !!v && v.videoWidth > 0 && v.readyState >= 2; }), 15000);
// what the receiver sees: luma at x = .1/.9 (middle row) and chroma at y = .1/.9 (middle column), turned into the position they stand for in the ORIGINAL pattern using the 1x reading as calibration
const sample = (p) => p.evaluate(() => {
  const v = document.querySelector('.tile:not(.self) video'), c = document.createElement('canvas'); c.width = 128; c.height = 72; const x = c.getContext('2d'); x.drawImage(v, 0, 0, 128, 72); const d = x.getImageData(0, 0, 128, 72).data;
  const px = (u, w) => { let Ys = 0, Us = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = ((Math.round(w * 71) + dy) * 128 + Math.round(u * 127) + dx) * 4, r = d[i], g = d[i + 1], bl = d[i + 2], Y = 0.299 * r + 0.587 * g + 0.114 * bl; Ys += Y; Us += (bl - Y) / 1.772; n++; } return { Y: Ys / n, U: Us / n }; };
  return { l: px(0.1, 0.5).Y, r: px(0.9, 0.5).Y, t: px(0.5, 0.1).U, bt: px(0.5, 0.9).U, w: v.videoWidth, h: v.videoHeight };
});
const pos = (s, base) => ({ l: 0.1 + ((s.l - base.l) * 0.8) / (base.r - base.l), r: 0.1 + ((s.r - base.l) * 0.8) / (base.r - base.l), t: 0.1 + ((s.t - base.t) * 0.8) / (base.bt - base.t), b: 0.1 + ((s.bt - base.t) * 0.8) / (base.bt - base.t) });
const near = (a, e, tol = 0.07) => Math.abs(a - e) <= tol;
const st = (p) => p.evaluate(() => { const g = window.__glass; return { run: g.Fx.running(), raw: g.S.videoTrack === g.S.rawVideo, zoom: g.S.zoom, hw: !!g.S.zoomHw, fxz: g.Fx.zoom.z }; });
const layout = (p) => p.evaluate(() => { const g = document.querySelector('#grid'); const q = (s) => document.querySelector(s); return { lay: g.dataset.layout, sv: g.dataset.selfview, selfMain: !!q('.tile.self.main'), selfPip: !!q('.tile.self.pip'), remoteMain: !!q('.tile:not(.self).main'), remotePip: !!q('.tile:not(.self).pip'), selfLead: !!q('.tile.self.lead'), pin: window.__glass.S.pin }; });
try {
  // --- the zoom never sits on a picture: a small chip at the edge, the slider in a popover
  { const R = await mk('R', 'zoom-rest', { rest: true }), F = await mk('F', 'zoom-rest', { rest: true }); await R.waitForTimeout(2500);
    const rest = () => R.evaluate(() => [...document.querySelectorAll('.tile')].map((t) => { const r = t.getBoundingClientRect(), vis = (e) => e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0'; const z = t.querySelector('.zoomctl'), c = t.querySelector('.zmode'); const mid = [r.left + r.width * 0.2, r.top + r.height * 0.2, r.right - r.width * 0.2, r.bottom - r.height * 0.2]; const hit = (e) => { const q = e.getBoundingClientRect(); return q.left < mid[2] && q.right > mid[0] && q.top < mid[3] && q.bottom > mid[1]; }; return { self: t.classList.contains('self'), rail: vis(z), chip: vis(c) && !c.hidden, chipMid: vis(c) && !c.hidden && hit(c) }; }));
    check((await rest()).every((t) => !t.rail && !t.chipMid), 'at rest no zoom element is drawn over the middle of any picture (no rail, no chip in the centre)');
    await R.locator('.tile.self.pip').click(); await R.waitForTimeout(700); await R.mouse.move(640, 400); await R.waitForTimeout(500);
    let tl = await rest(); check(tl.every((t) => !t.rail) && tl.find((t) => t.self).chip && !tl.find((t) => t.self).chipMid, 'on your own big picture the small zoom chip shows when the pointer is on it, at the edge, outside its middle');
    await R.evaluate(() => document.querySelector('.tile.self .zmode').click()); await R.waitForTimeout(500);
    check(await R.isVisible('#zoomPop .zs-track'), 'the chip opens the zoom popover'); await R.locator('#zoomPop .zs-track').focus(); await R.keyboard.press('PageUp'); await R.keyboard.press('PageUp'); await R.waitForTimeout(500);
    check((await R.evaluate(() => window.__glass.S.zoom)) > 1.4 && /×/.test(await R.innerText('.tile.self .zmode')), 'the slider in the popover zooms, and the chip then says so');
    await R.keyboard.press('Escape'); await R.mouse.move(5, 5); await R.waitForTimeout(600); tl = await rest(); check(tl.find((t) => t.self).chip && !tl.every((t) => t.rail), 'zoomed: the chip stays (it says "1.5×"), still no rail on the picture');
    for (const p of [R, F]) await p.context().close(); }
  // ================= 1:1 =================
  const A = await mk('Alex', 'zoom-1'), B = await mk('Masha', 'zoom-1'); check(await remoteReady(A) && await remoteReady(B), 'both sides see each other');
  await A.waitForTimeout(1200);
  let L = await layout(A); check(L.lay === 'solo' && L.selfPip && L.remoteMain && !L.sv, '1:1 normal view: friend is the big picture, you are the thumbnail');
  const pip = A.locator('.tile.self.pip');
  check(await pip.getAttribute('role') === 'button' && await pip.getAttribute('tabindex') === '0' && /yourself/i.test(await pip.getAttribute('aria-label')), 'the thumbnail is a focusable button with an aria-label');
  // a drag does NOT swap
  let bb = await pip.boundingBox(); await A.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await A.mouse.down(); await A.mouse.move(bb.x + bb.width / 2 - 120, bb.y + bb.height / 2 - 90, { steps: 8 }); await A.mouse.up(); await A.waitForTimeout(700);
  L = await layout(A); check(L.selfPip && L.remoteMain && !L.sv, 'dragging the thumbnail does not swap (it moves to a corner)');
  // a click swaps
  await pip.click(); await A.waitForTimeout(700); L = await layout(A);
  check(L.selfMain && L.remotePip && L.sv === '1', 'a click puts you in the main view and the friend in the thumbnail');
  check(/Your camera/.test(await A.innerText('.tile.self .tile-foot .nm')), 'calm label "Your camera" on your picture');
  check(await A.isVisible('.tile.self .tile-foot .selfback') && await A.isVisible('.zoomctl'), 'a way back and the zoom control are visible on your picture');
  check(await A.evaluate(() => document.querySelector('.tile.self.main video').classList.contains('mirror')), 'your own picture stays mirrored (front camera)');
  check(await A.evaluate(() => { const v = document.querySelector('.tile:not(.self) video'); return !v.paused && v.readyState >= 2; }) && (await remoteReady(A)), 'the friend keeps playing in the thumbnail (no re-attach)');
  const rp = A.locator('.tile:not(.self).pip'); check(/Back to Masha/.test(await rp.getAttribute('aria-label')) && await rp.getAttribute('role') === 'button', 'the friend\'s thumbnail is a labelled button too');
  // back by clicking the friend's thumbnail
  await rp.click(); await A.waitForTimeout(700); L = await layout(A); check(L.selfPip && L.remoteMain && !L.sv, 'clicking the friend thumbnail returns to the normal view');
  // keyboard
  await pip.focus(); await A.keyboard.press('Enter'); await A.waitForTimeout(700); L = await layout(A); check(L.selfMain && L.sv === '1', 'Enter on the focused thumbnail swaps');
  check(await A.evaluate(() => document.activeElement?.classList.contains('pip') && !document.activeElement.classList.contains('self')), 'focus lands on the new thumbnail, so Space/Enter goes back');
  await A.keyboard.press('Space'); await A.waitForTimeout(700); L = await layout(A); check(L.selfPip && !L.sv, 'Space on it returns');
  await pip.focus(); await A.keyboard.press('ArrowLeft'); await A.waitForTimeout(500); L = await layout(A); check(L.selfPip && !L.sv, 'arrow keys still move the thumbnail (and do not swap)');
  // back chip
  await pip.click(); await A.waitForTimeout(600); await A.click('.tile.self .tile-foot .selfback'); await A.waitForTimeout(700); L = await layout(A); check(L.selfPip && !L.sv, 'the Back chip returns');

  // ================= zoom =================
  let s0 = await st(A); check(!s0.run && s0.raw && s0.zoom === 1, 'zoom 1.0 and no effects: the RAW camera track is sent, no canvas pipeline');
  await A.waitForTimeout(500); const base = await sample(B); if (HAVE) check(base.r - base.l > 60 && base.bt - base.t > 40, `pattern arrives through the call (luma ${base.l.toFixed(0)}→${base.r.toFixed(0)}, chroma ${base.t.toFixed(0)}→${base.bt.toFixed(0)})`);
  await pip.click(); await A.waitForTimeout(600);
  const trk = A.locator('.zoomctl .zs-track');
  check(await trk.getAttribute('role') === 'slider' && (await trk.getAttribute('aria-valuetext')).startsWith('1.0×') && await trk.getAttribute('aria-valuemin') === '1', 'slider role with aria-valuetext "1.0×"');
  const tb = await A.locator('.zoomctl .zs-b').first().boundingBox(), vb = await A.locator('.zoomctl .zs-val').boundingBox(), kb = await trk.boundingBox();
  check(tb.width >= 44 && tb.height >= 44 && vb.height >= 44 && kb.width >= 44, 'touch targets are at least 44 px');
  const fc = await A.evaluate(() => { const r = document.querySelector('.zoomctl').getBoundingClientRect(), g = document.querySelector('#grid').getBoundingClientRect(); return r.right < g.left + g.width * 0.3 && r.left >= g.left; }); check(fc, 'the zoom control sits on the left edge, clear of the face');
  // drag the slider thumb to ~2.5x
  const rail = await A.locator('.zoomctl .zs-rail').boundingBox(); await A.mouse.move(rail.x + rail.width / 2, rail.y + rail.height - 2); await A.mouse.down(); await A.mouse.move(rail.x + rail.width / 2, rail.y + rail.height * (1 - 0.75), { steps: 10 }); await A.mouse.up(); await A.waitForTimeout(1800);
  let z = await A.evaluate(() => window.__glass.S.zoom); check(z > 2.3 && z < 2.7, 'dragging the slider sets about 2.5× (' + z + ')');
  check((await trk.getAttribute('aria-valuetext')).startsWith(z.toFixed(1) + '×') && (await A.innerText('.zoomctl .zs-val')) === z.toFixed(1) + '×', 'numeric readout follows ("' + (await A.innerText('.zoomctl .zs-val')) + '")');
  let s1 = await st(A); check(s1.run && !s1.raw && !s1.hw, 'zoomed in: the digital path runs the canvas pipeline');
  const rw = await A.evaluate(() => { const g = window.__glass; const s = g.S.videoTrack.getSettings(); return [s.width, s.height]; });
  if (HAVE) {
    const s = await sample(B), q = pos(s, base); const half = 0.5 / z;
    check(near(q.l, 0.5 - half + 0.1 * (1 / z), 0.08) && near(q.r, 0.5 - half + 0.9 * (1 / z), 0.08), `the OTHER browser receives the magnified centre: left ${q.l.toFixed(2)} right ${q.r.toFixed(2)} (expected ${(0.5 - half + 0.1 / z).toFixed(2)} / ${(0.5 - half + 0.9 / z).toFixed(2)})`);
    check(near(q.t, 0.5 - half + 0.1 / z, 0.1) && near(q.b, 0.5 - half + 0.9 / z, 0.1), `...vertically too: top ${q.t.toFixed(2)} bottom ${q.b.toFixed(2)}`);
    check(s.w === base.w && s.h === base.h, `received resolution unchanged (${base.w}x${base.h} → ${s.w}x${s.h}); sent track ${rw.join('x')}`);
  }
  // pan: drag the self picture
  const cx0 = await A.evaluate(() => window.__glass.S.zx); const mb = await A.locator('.tile.self.main .tile-media').boundingBox();
  await A.mouse.move(mb.x + mb.width * 0.6, mb.y + mb.height * 0.5); await A.mouse.down(); await A.mouse.move(mb.x + mb.width * 0.4, mb.y + mb.height * 0.5, { steps: 8 }); await A.mouse.up(); await A.waitForTimeout(1200);
  const cx1 = await A.evaluate(() => window.__glass.S.zx); check(cx1 < cx0 - 0.03, `dragging the picture left moves the crop window (mirrored picture): ${cx0.toFixed(2)} → ${cx1.toFixed(2)}`);
  if (HAVE) { const q = pos(await sample(B), base); check(q.l < 0.5 - 0.5 / z + 0.1 / z - 0.02, 'and the receiver sees the shifted crop (' + q.l.toFixed(2) + ')'); }
  // clamped to the frame
  await A.mouse.move(mb.x + mb.width * 0.9, mb.y + mb.height * 0.5); await A.mouse.down(); await A.mouse.move(mb.x + mb.width * 0.05, mb.y + mb.height * 0.5, { steps: 8 }); await A.mouse.move(mb.x - 300, mb.y + mb.height * 0.5, { steps: 4 }); await A.mouse.up();
  const lim = await A.evaluate(() => [window.__glass.S.zx, window.__glass.S.zoom]); check(lim[0] >= 0.5 / lim[1] - 1e-6 && lim[0] <= 1 - 0.5 / lim[1] + 1e-6, 'the crop window is clamped to the frame (' + lim[0].toFixed(3) + ')');
  // keyboard on the slider
  await trk.focus(); const kz0 = await A.evaluate(() => window.__glass.S.zoom); await A.keyboard.press('ArrowRight'); await A.keyboard.press('ArrowUp'); const kz1 = await A.evaluate(() => window.__glass.S.zoom);
  check(Math.abs(kz1 - kz0 - 0.1) < 0.011, `arrow keys step by 0.05 (${kz0} → ${kz1})`);
  await A.keyboard.press('End'); check(await A.evaluate(() => window.__glass.S.zoom) === 3, 'End goes to the digital cap 3.0× (front camera, no 4K)'); await A.keyboard.press('Home'); check(await A.evaluate(() => window.__glass.S.zoom) === 1, 'Home goes back to 1.0×');
  await A.keyboard.press('PageUp'); await A.click('.zoomctl .zs-plus'); await A.click('.zoomctl .zs-minus'); check(Math.abs(await A.evaluate(() => window.__glass.S.zoom) - 1.5) < 0.01, '+/- buttons step by 0.25 (PageUp +0.5)');
  // reset button & pipeline released
  await A.click('.zoomctl .zs-val'); check(await A.evaluate(() => window.__glass.S.zoom) === 1, 'clicking the readout resets to 1.0×');
  check(await until(async () => { const s = await st(A); return !s.run && s.raw; }, 4000), 'back at 1.0× the pipeline stops and the raw camera track is sent again (zero overhead)');
  if (HAVE) { await A.waitForTimeout(800); const q = pos(await sample(B), base); check(near(q.l, 0.1, 0.07) && near(q.r, 0.9, 0.07), 'the receiver sees the full frame again'); }
  // More menu entry
  await A.click('#bMore'); check(await A.isVisible('#mZoom'), 'More has "Camera zoom"'); await A.click('#mZoom'); await A.waitForTimeout(500);
  check(await A.isVisible('#zoomPop .zs-track'), 'it opens the slider'); await A.locator('#zoomPop .zs-track').focus(); await A.keyboard.press('PageUp'); await A.keyboard.press('PageUp'); await A.waitForTimeout(500);
  check(Math.abs(await A.evaluate(() => window.__glass.S.zoom) - 2) < 0.01, 'the popover slider drives the same zoom (2.0×)'); check((await A.innerText('#zoomPopNote')).length > 5, 'with a hint line');
  await A.keyboard.press('Escape'); await A.waitForTimeout(300);
  // zoom + effect (through the Effects sheet)
  await A.click('#bMore'); await A.click('#mFx'); await A.waitForTimeout(500); await A.click('#fxTabs [data-tab="filter"]'); await A.click('#fxGrid [data-id="bw"]'); await A.waitForTimeout(1500);
  check(await A.evaluate(() => window.__glass.Fx.cfg.filter === 'bw' && window.__glass.Fx.running() && window.__glass.S.zoom === 2), 'zoom 2.0× composes with a colour effect (both on)');
  if (HAVE) { const s = await sample(B), q = pos(s, base); check(near(q.l, 0.5 - 0.25 + 0.05, 0.1) && near(q.r, 0.5 - 0.25 + 0.45, 0.1), 'the crop is still applied under the effect (' + q.l.toFixed(2) + ' / ' + q.r.toFixed(2) + ')'); check(Math.abs(s.t - s.bt) < 25, 'and the colour effect is on (chroma flat: ' + s.t.toFixed(0) + ' / ' + s.bt.toFixed(0) + ')'); }
  await A.keyboard.press('Escape'); await A.waitForTimeout(300);
  await A.click('.zoomctl .zs-val'); await A.waitForTimeout(1200); check(await A.evaluate(() => window.__glass.Fx.running()), 'with an effect on, 1.0× keeps the pipeline (it is the effect that needs it)');
  await A.click('#bMore'); await A.click('#mFx'); await A.waitForTimeout(500); await A.click('#fxTabs [data-tab="filter"]'); await A.click('#fxGrid [data-id="none"]'); await A.waitForTimeout(1200); await A.keyboard.press('Escape');
  check(await until(async () => { const s = await st(A); return !s.run && s.raw; }, 4000), 'effect off + 1.0× → raw track again');
  // auto-frame composes: enable via cfg, zoom on top
  await A.evaluate(() => { window.__glass.Fx.cfg.frame = true; }); await A.click('.zoomctl .zs-plus'); await A.waitForTimeout(1500);
  check(await A.evaluate(() => window.__glass.Fx.running() && window.__glass.Fx.cfg.frame && window.__glass.S.zoom > 1), 'auto-frame and zoom run together (zoom on top of the auto-frame crop)');
  await A.evaluate(() => { window.__glass.Fx.cfg.frame = false; }); await A.click('.zoomctl .zs-val'); await A.waitForTimeout(1200);
  // camera re-acquired (lifecycle recovery) keeps the zoom
  await A.keyboard.press('Escape'); await A.locator('.zoomctl .zs-track').focus(); await A.keyboard.press('PageUp'); await A.keyboard.press('PageUp'); await A.waitForTimeout(800);
  await A.evaluate(() => { const tr = window.__glass.S.rawVideo; window.__oldCam = tr; tr.stop(); tr.dispatchEvent(new Event('ended')); });
  check(await until(() => A.evaluate(() => { const g = window.__glass; return g.S.rawVideo && g.S.rawVideo !== window.__oldCam && g.S.rawVideo.readyState === 'live' && g.Fx.running() && g.S.zoom === 2 && g.Fx.zoom.z === 2; }), 10000), 'a re-acquired camera comes back with the zoom re-applied (2.0×, pipeline on)');
  await A.click('.zoomctl .zs-val'); await A.waitForTimeout(800);
  // pinch (synthetic touch via CDP)
  const cdp = await A.context().newCDPSession(A); const m = await A.locator('.tile.self.main').boundingBox(); const cx = m.x + m.width / 2, cy = m.y + m.height / 2;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', [[cx - 60, cy], [cx + 60, cy]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[cx - 60 - i * 12, cy], [cx + 60 + i * 12, cy]]); await touch('touchEnd', []); await A.waitForTimeout(500);
  const pz = await A.evaluate(() => window.__glass.S.zoom); check(pz > 1.6, `pinching on the self picture zooms (${pz}×)`);
  await A.click('.zoomctl .zs-val'); await A.waitForTimeout(500);
  await A.click('.tile.self.main .tile-foot .selfback'); await A.waitForTimeout(600);
  // ================= group =================
  const C = await mk('Dima', 'zoom-1'); await A.waitForTimeout(3500);
  L = await layout(A); check(L.lay === 'grid', 'three people: grid');
  await A.click('.tile.self'); await A.waitForTimeout(700); L = await layout(A); check(L.selfLead && L.pin === 'self' && L.lay === 'lead', 'group: clicking your own tile pins you (the existing pin)');
  check(await A.isVisible('.tile.self .zoomctl') && /Your camera/.test(await A.innerText('.tile.self .tile-foot .nm')) && await A.isVisible('.tile.self .selfback'), 'pinned self shows the label, the way back and the zoom control');
  check((await A.locator('.tile.self .state[data-s="pinned"]').count()) === 1, 'and the usual "pinned" state chip');
  await A.click('.tile.self .selfback'); await A.waitForTimeout(700); L = await layout(A); check(L.lay === 'grid' && L.pin === null, 'Back unpins');
  await A.hover('.tile.self'); await A.click('.tile.self .tile-key'); check(/Pin/.test(await A.innerText('#tPinL')), 'the tile menu offers Pin on yourself'); await A.click('#tilePop [data-tile="pin"]'); await A.waitForTimeout(700); L = await layout(A); check(L.pin === 'self', 'Pin from the menu pins yourself, consistent with the click');
  await A.mouse.move(5, 5); await A.keyboard.press('Escape');
  // someone leaves: 1:1 with yourself big
  await C.dblclick('#bLeave'); await A.waitForTimeout(3000); L = await layout(A); check(L.lay === 'solo' && L.selfMain && L.remotePip, 'when the third person leaves, the pinned self view becomes the 1:1 swapped view');
  await A.click('.tile:not(.self).pip'); await A.waitForTimeout(600);
  // someone shares a screen: the swap is not offered, nothing breaks
  check(await A.evaluate(() => document.querySelector('#grid').dataset.layout === 'solo'), 'normal again');
  // reduced motion
  await A.emulateMedia({ reducedMotion: 'reduce' }); await pip.click(); await A.waitForTimeout(300); L = await layout(A); check(L.selfMain, 'reduced motion: swap is immediate'); await A.click('.tile:not(.self).pip'); await A.waitForTimeout(300); await A.emulateMedia({ reducedMotion: 'no-preference' });
  // leaving resets zoom
  await A.locator('.tile.self.pip').click(); await A.waitForTimeout(500); await A.locator('.zoomctl .zs-track').focus(); await A.keyboard.press('PageUp'); await A.waitForTimeout(600);
  check(await A.evaluate(() => window.__glass.S.zoom) === 1.5, 'zoom 1.5× before leaving'); await A.dblclick('#bLeave'); await A.waitForTimeout(1000);
  const rs = await A.evaluate(() => { const g = window.__glass; return [g.S.zoom, g.Fx.zoom.z, g.Fx.running(), g.S.pin]; }); check(rs[0] === 1 && rs[1] === 1 && !rs[2] && rs[3] === null, 'leaving the call resets zoom, stops the pipeline and unpins');

  // ================= hardware path (faked capabilities) =================
  const hwInit = () => {
    const P = MediaStreamTrack.prototype, gc = P.getCapabilities, ac = P.applyConstraints; window.__zc = [];
    P.getCapabilities = function () { const c = gc.call(this); if (this.kind === 'video') c.zoom = { min: 1, max: 10, step: 0.1 }; return c; };
    P.applyConstraints = function (c) { if (this.kind === 'video' && c?.advanced?.some((a) => 'zoom' in a)) { window.__zc.push(JSON.parse(JSON.stringify(c))); return Promise.resolve(); } return ac.call(this, c); };
  };
  const H = await mk('Hardy', 'zoom-hw', { init: hwInit }), H2 = await mk('Friend', 'zoom-hw'); await remoteReady(H); await H.waitForTimeout(800);
  await H.locator('.tile.self.pip').click(); await H.waitForTimeout(600);
  check(await H.evaluate(() => !!window.__glass.S.zoomHw && window.__glass.S.zoomHw.max === 10), 'hardware zoom detected from getCapabilities().zoom (the device range is used in full: 10×)');
  await H.locator('.zoomctl .zs-track').focus(); await H.keyboard.press('End'); await H.waitForTimeout(500);
  const hz = await H.evaluate(() => ({ zc: window.__zc, ...(({ S, Fx }) => ({ run: Fx.running(), raw: S.videoTrack === S.rawVideo, fxz: Fx.zoom.z, z: S.zoom }))(window.__glass) }));
  check(hz.zc.length >= 1 && hz.zc.at(-1).advanced[0].zoom === 10, 'hardware path: applyConstraints({advanced:[{zoom:10}]})');
  const lastC = hz.zc.at(-1); check(lastC.width && lastC.height && lastC.frameRate, 'width/height/frameRate are restated so the camera does not change resolution (' + JSON.stringify([lastC.width, lastC.height, lastC.frameRate]) + ')');
  await H.screenshot({ path: '/tmp/claude-0/s/107279260170/scratchpad/design/zoom-shots/ext-desktop-hw-optical.png' });
  check(!hz.run && hz.raw && hz.fxz === 1 && hz.z === 10, 'hardware zoom needs no canvas pipeline: the raw track is sent');
  await H.click('.zoomctl .zs-val'); await H.waitForTimeout(400); check(await H.evaluate(() => window.__zc.at(-1).advanced[0].zoom === 1 && window.__glass.S.zoom === 1), 'hardware reset to 1×');
  await H.locator('.zoomctl .zs-track').focus(); await H.keyboard.press('PageUp'); await H.keyboard.press('PageUp'); await H.waitForTimeout(300);
  await H.evaluate(() => { const tr = window.__glass.S.rawVideo; window.__oldCam = tr; tr.stop(); tr.dispatchEvent(new Event('ended')); });
  check(await until(() => H.evaluate(() => { const g = window.__glass; return g.S.rawVideo && g.S.rawVideo !== window.__oldCam && g.S.rawVideo.readyState === 'live' && window.__zc.at(-1).advanced[0].zoom === 2 && !g.Fx.running(); }), 10000), 'hardware zoom is re-applied to a re-acquired camera');
  check(await H.evaluate(() => document.querySelector('#grid').dataset.selfview === '1'), 'self view survives the camera recovery');
  await H.dblclick('#bLeave');

  // ================= extended: plain {zoom} form, rear lens choice, 4K capture, soft zone, HUD, presets =================
  // A fake phone: devices with labels, zoom capabilities per device, constraints recorded. opts: { back3: lens zoom on the triple camera, k4: the camera offers 3840x2160, silentAdv: the advanced form is accepted but ignored (WebKit-like) }
  const phoneInit = (o) => {
    window.__o = o; window.__ac = []; window.__gum = [];
    const P = MediaStreamTrack.prototype, gc = P.getCapabilities, gs = P.getSettings, ac = P.applyConstraints;
    const MD = navigator.mediaDevices, gum = MD.getUserMedia.bind(MD);
    MD.enumerateDevices = async () => [{ kind: 'videoinput', deviceId: 'front', label: 'Front Camera', groupId: 'a' }, { kind: 'videoinput', deviceId: 'back1', label: 'Back Camera', groupId: 'b' }, { kind: 'videoinput', deviceId: 'back3', label: 'Back Triple Camera', groupId: 'c' }, { kind: 'audioinput', deviceId: 'mic', label: 'Mic', groupId: 'm' }];
    MD.getUserMedia = async (c) => {
      const v = c && c.video && typeof c.video === 'object' ? c.video : null; let id = v?.deviceId?.exact || (v?.facingMode === 'environment' || v?.facingMode?.exact === 'environment' ? 'back1' : 'front');
      window.__gum.push(id); const cc = v ? { ...c, video: { ...v } } : c; if (cc.video && typeof cc.video === 'object') { delete cc.video.deviceId; delete cc.video.facingMode; }
      const s = await gum(cc); for (const t of s.getVideoTracks()) { t.__dev = id; t.__zoom = 1; } return s;
    };
    P.getCapabilities = function () { const c = gc.call(this); if (this.kind === 'video') { if (o.k4) { c.width = { min: 1, max: 3840 }; c.height = { min: 1, max: 2160 }; } if (this.__dev === 'back3' && o.back3) c.zoom = { min: 1, max: 10, step: 0.1 }; else if (this.__dev === 'back1' && o.back3) c.zoom = { min: 1, max: 3, step: 0.1 }; } return c; };
    P.getSettings = function () { const st = gs.call(this); if (this.kind === 'video') { st.deviceId = this.__dev; if (this.__zoom != null && this.getCapabilities().zoom) st.zoom = this.__zoom; } return st; };
    P.applyConstraints = function (c) {
      if (this.kind !== 'video') return ac.call(this, c); window.__ac.push(JSON.parse(JSON.stringify(c)));
      const z = c?.advanced?.find((a) => 'zoom' in a)?.zoom, pz = c?.zoom;
      if (z != null) { if (o.silentAdv) return Promise.resolve(); this.__zoom = z; return Promise.resolve(); } if (pz != null) { this.__zoom = pz; return Promise.resolve(); }
      const { advanced, zoom, ...rest } = c || {}; return ac.call(this, rest).catch(() => {});
    };
  };
  const pixel = (await import('node:module').then((m) => m.createRequire(import.meta.url)('playwright'))).devices['Pixel 7'];
  const mobOpts = async (o, room) => { const c = await b.newContext({ ...pixel, permissions: ['camera', 'microphone'], locale: 'en-US' }); await c.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (!c.__rest) await c.addInitScript(() => addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.tile.self > .zoomctl.zs{display:flex!important}'; document.head.append(st); })); await c.addInitScript(phoneInit, o); const p = await c.newPage(); p.on('pageerror', (e) => errs.push('phone: ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', 'Phone'); await p.waitForTimeout(900); await p.click('#joinBtn'); await p.waitForTimeout(500); return p; };
  const frame = async (P) => { const r = await P.locator('.tile.self.pip').boundingBox(); await P.locator('.tile.self.pip').tap({ position: { x: r.width - 14, y: 14 } }); await P.waitForTimeout(600); }; // (in the corner: the zoom control that this test forces into sight stands in the middle of the small window of the new look; the page itself never shows it there)
  // --- rear camera with lens zoom: the triple camera is chosen, range 1..10, marks, optical label, plain form
  const P1 = await mobOpts({ back3: true, silentAdv: true }, 'zoom-rear1'), PF = await mk('Friend', 'zoom-rear1'); await remoteReady(P1); await P1.waitForTimeout(800);
  await P1.click('#bFlip'); check(await until(() => P1.evaluate(() => window.__glass.S.rearId === 'back3' && window.__glass.S.rawVideo?.__dev === 'back3'), 12000), 'rear camera: the virtual multi-lens "Back Triple Camera" is picked by zoom capability over "Back Camera" (' + JSON.stringify(await P1.evaluate(() => window.__glass.S.rearProbe)) + ')');
  await P1.waitForTimeout(800); await frame(P1);
  check(await P1.evaluate(() => window.__glass.S.zoomHw?.max === 10 && window.__glass.S.zoom === 1), 'rear lens range is the device range (1–10×), zoom starts at 1×');
  check(await P1.evaluate(() => [...document.querySelectorAll('.zoomctl .zs-mark')].length) === 5, 'lens marks 1 2 3 5 10 on the slider');
  await P1.evaluate(() => window.__glass.S.rawVideo.getCapabilities()); await P1.locator('.zoomctl .zs-track').focus(); await P1.keyboard.press('PageUp'); await P1.keyboard.press('PageUp'); await P1.keyboard.press('PageUp'); await P1.waitForTimeout(700);
  const f1 = await P1.evaluate(() => ({ form: window.__glass.S.zoomForm, ac: window.__ac.filter((c) => c.zoom != null || c.advanced).slice(-3), z: window.__glass.S.zoom, run: window.__glass.Fx.running(), hint: window.__glass.S.videoTrack.contentHint, chip: document.querySelector('.tile.self .zmode')?.textContent }));
  check(f1.form === 'plain' && f1.ac.some((c) => c.zoom === 2.5), 'an advanced {zoom} that the browser silently ignores is detected from getSettings(); the plain {zoom} form is used and remembered (' + f1.form + ')');
  check(f1.ac.every((c) => c.width && c.height && c.frameRate), 'every zoom request restates width/height/frameRate'); check(!f1.run, 'lens zoom: no canvas pipeline'); check(f1.hint === 'detail', 'zoom above 2× asks the encoder for detail (contentHint "detail")');
  check(/Optical/.test(f1.chip), 'the foot says "2.5× · Optical" (' + f1.chip + ')');
  check(await P1.isVisible('.zhud.show'), 'the zoom level HUD shows while changing');
  await P1.evaluate(() => { const n = window.__ac.length; window.__n0 = n; }); for (let i = 0; i < 40; i++) { await P1.keyboard.press('ArrowRight'); } await P1.waitForTimeout(900);
  check(await P1.evaluate(() => window.__ac.length - window.__n0) <= 25, 'slider updates are throttled, latest value wins (' + (await P1.evaluate(() => window.__ac.length - window.__n0)) + ' requests for 40 key presses)');
  check(await P1.evaluate(() => Math.abs(window.__glass.S.rawVideo.__zoom - window.__glass.S.zoom) < 0.01), 'and the last value is the one applied');
  await P1.locator('.zoomctl .zs-val').click(); await P1.waitForTimeout(300);
  await P1.dblclick('.tile.self .tile-media', { position: { x: 260, y: 150 } }); await P1.waitForTimeout(400); check(await P1.evaluate(() => window.__glass.S.zoom) === 2, 'double tap on the picture: 1× ↔ 2×'); await P1.dblclick('.tile.self .tile-media', { position: { x: 260, y: 150 } }); await P1.waitForTimeout(400); check(await P1.evaluate(() => window.__glass.S.zoom) === 1, '...and back');
  await P1.click('#bMore'); await P1.click('#mZoom'); await P1.waitForTimeout(500); check((await P1.locator('#zoomPresets button').allInnerTexts()).join(' ') === '1× 2× 3× 5× 10×', 'the zoom sheet has quick-jump presets for the device range'); await P1.locator('#zoomPresets button', { hasText: '5×' }).click(); await P1.waitForTimeout(300); check(await P1.evaluate(() => window.__glass.S.zoom) === 5, 'a preset jumps to 5×');
  await P1.screenshot({ path: '/tmp/claude-0/s/107279260170/scratchpad/design/zoom-shots/ext-phone-rear-optical-sheet.png' }); await P1.keyboard.press('Escape'); await P1.waitForTimeout(500); await P1.screenshot({ path: '/tmp/claude-0/s/107279260170/scratchpad/design/zoom-shots/ext-phone-rear-optical.png' });
  // flipping resets to 1×
  await P1.click('#bFlip'); await P1.waitForTimeout(1500); check(await P1.evaluate(() => window.__glass.S.zoom) === 1, 'flipping the camera resets zoom to 1×');
  await P1.keyboard.press('Escape'); await P1.dblclick('#bLeave');
  // --- rear camera, digital only, 4K capture
  const P2 = await mobOpts({ k4: true }, 'zoom-rear2'), PG = await mk('Friend2', 'zoom-rear2'); await remoteReady(P2); await remoteReady(PG); await P2.waitForTimeout(800);
  await P2.click('#bFlip'); await P2.waitForTimeout(2000); await frame(P2); const base2 = await sample(PG);
  check(await P2.evaluate(() => { const g = window.__glass; return !g.S.zoomHw && g.S.can4k && g.S.facing === 'environment'; }), 'rear camera without lens zoom but with 4K: digital path, 4K capable');
  check(await P2.evaluate(() => document.querySelector('.zs-mark') && window.__glass.S.zoom === 1) && !(await st(P2)).run, '1×: raw track, no pipeline'); const sh0 = await P2.evaluate(() => window.__glass.Fx.zoomStats.sharp); check(sh0 === 0, 'no sharpening at 1×');
  const last = (P, f) => P.evaluate((f) => window.__ac.filter((c) => c.width).slice(-1)[0], f);
  await P2.locator('.zoomctl .zs-track').focus(); for (let i = 0; i < 3; i++) await P2.keyboard.press('PageUp'); await P2.waitForTimeout(1500); // 2.5×
  check(await until(() => P2.evaluate(() => window.__glass.S.cap4k && window.__ac.some((c) => c.width?.ideal === 3840 && c.height?.ideal === 2160)), 4000), 'digital zoom beyond 1.4×: capture switches to 3840×2160 (applyConstraints, aspect kept)');
  check(await P2.evaluate(() => window.__glass.Fx.running() && window.__glass.S.videoTrack.contentHint === 'detail'), 'canvas pipeline crops the 4K capture; the sent track is marked "detail" above 2×');
  check(await P2.evaluate(() => window.__glass.Fx.zoomStats.sharp) > 0, 'light sharpening runs while zoomed digitally beyond 1.5×');
  await P2.keyboard.press('End'); check(await P2.evaluate(() => window.__glass.S.zoom) === 6, 'rear + 4K: digital cap is 6×'); await P2.waitForTimeout(1500);
  check(/soft/i.test(await P2.innerText('.tile.self .zmode')), 'beyond 4× the state says "soft" (' + (await P2.innerText('.tile.self .zmode')) + ')');
  if (HAVE) { const q = pos(await sample(PG), base2); check(near(q.l, 0.5 - 0.5 / 6 + 0.1 / 6, 0.06) && near(q.r, 0.5 - 0.5 / 6 + 0.9 / 6, 0.06), `the other browser receives the 6× crop (${q.l.toFixed(2)} / ${q.r.toFixed(2)})`); }
  await P2.screenshot({ path: '/tmp/claude-0/s/107279260170/scratchpad/design/zoom-shots/ext-phone-digital-soft.png' });
  await P2.locator('.zoomctl .zs-track').focus(); for (let i = 0; i < 9; i++) await P2.keyboard.press('PageDown'); for (let i = 0; i < 4; i++) await P2.keyboard.press('ArrowLeft'); await P2.waitForTimeout(3000); // 1.3×: inside the hysteresis band
  check(await P2.evaluate(() => window.__glass.S.cap4k), 'hysteresis: still 4K at 1.3× (no flapping)');
  await P2.keyboard.press('Home'); await P2.waitForTimeout(500); check(await until(() => P2.evaluate(() => !window.__glass.S.cap4k), 5000), 'back near 1× the capture returns to 1080p (after the hold time)');
  check(await until(async () => { const s = await st(P2); return !s.run && s.raw; }, 4000), 'and the raw camera track is sent again (zero overhead)');
  const shEnd = await P2.evaluate(() => window.__glass.Fx.zoomStats.sharp); await P2.waitForTimeout(600); check(shEnd === await P2.evaluate(() => window.__glass.Fx.zoomStats.sharp), 'no sharpening back at 1×');
  // pinch with HUD on the phone
  const cdp2 = await P2.context().newCDPSession(P2); const m2 = await P2.locator('.tile.self.main').boundingBox(); const cx2 = m2.x + m2.width / 2, cy2 = m2.y + m2.height / 2; const tt = (type, pts) => cdp2.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await tt('touchStart', [[cx2 - 40, cy2], [cx2 + 40, cy2]]); for (let i = 1; i <= 8; i++) await tt('touchMove', [[cx2 - 40 - i * 10, cy2], [cx2 + 40 + i * 10, cy2]]); check(await P2.isVisible('.zhud.show'), 'pinch shows the zoom HUD'); await P2.screenshot({ path: '/tmp/claude-0/s/107279260170/scratchpad/design/zoom-shots/ext-phone-pinch-hud.png' }); await tt('touchEnd', []);
  check(await P2.evaluate(() => window.__glass.S.zoom) > 2, 'pinch zooms on the phone');
  await P2.dblclick('#bLeave'); await PG.dblclick('#bLeave').catch(() => {});
  // --- landscape phone, rear camera with lens zoom (shots)
  const P3 = await (async () => { const c = await b.newContext({ ...pixel, ...(await import('node:module').then((m) => m.createRequire(import.meta.url)('playwright'))).devices['Pixel 7 landscape'], permissions: ['camera', 'microphone'], locale: 'en-US' }); await c.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (!c.__rest) await c.addInitScript(() => addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.tile.self > .zoomctl.zs{display:flex!important}'; document.head.append(st); })); await c.addInitScript(phoneInit, { back3: true }); const p = await c.newPage(); await p.goto(`http://localhost:${PORT}/r/zoom-land`); await p.fill('#lobbyName', 'Land'); await p.waitForTimeout(900); await p.click('#joinBtn'); await p.waitForTimeout(500); return p; })();
  const P3b = await mk('Friend3', 'zoom-land'); await remoteReady(P3); await P3.click('#bFlip'); await P3.waitForTimeout(2500); await P3.locator('.tile.self.pip').tap(); await P3.waitForTimeout(600);
  await P3.locator('.zoomctl .zs-track').focus(); for (let i = 0; i < 4; i++) await P3.keyboard.press('PageUp'); await P3.waitForTimeout(1500);
  await P3.screenshot({ path: '/tmp/claude-0/s/107279260170/scratchpad/design/zoom-shots/ext-land-rear-optical.png' });
  check(await P3.evaluate(() => { const r = document.querySelector('.zoomctl').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'landscape phone: the zoom control fits the screen');
  await P3.click('#bMore'); await P3.click('#mZoom'); await P3.waitForTimeout(600); await P3.screenshot({ path: '/tmp/claude-0/s/107279260170/scratchpad/design/zoom-shots/ext-land-zoom-sheet.png' }); await P3.keyboard.press('Escape'); await P3.keyboard.press('Escape');
  await P3.dblclick('#bLeave').catch(() => {}); await P3b.dblclick('#bLeave').catch(() => {});
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'ZOOM OK' : 'ZOOM FAILED'); process.exit(ok ? 0 : 1);
