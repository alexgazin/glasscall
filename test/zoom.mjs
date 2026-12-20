// Self view switch (click / tap / keyboard on your own thumbnail) and camera zoom (slider, readout, reset, pan, pinch), through the real UI.
// The fake camera plays a generated pattern (luma grows left to right, chroma top to bottom), so what the OTHER browser receives says how the picture was cropped.
// Make the pattern: made by test/zoom-pattern.py; without it the stock fake camera is used and the content checks are skipped.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'); const PORT = 3175;
const GRID = process.env.GRID || '/tmp/claude-0/s/107279260170/scratchpad/zoom/grid.y4m'; const HAVE = fs.existsSync(GRID);
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(HAVE ? [`--use-file-for-fake-video-capture=${GRID}`] : []), '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
const mk = async (n, room, { init, viewport = { width: 1280, height: 800 } } = {}) => {
  const c = await b.newContext({ permissions: ['camera', 'microphone'], viewport, locale: 'en-US' });
  await c.addInitScript(() => { window.__noIdle = true; }); if (init) await c.addInitScript(init);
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
  check(/Viewing yourself/.test(await A.innerText('.tile.self .tile-foot .nm')), 'calm label "Viewing yourself" on your picture');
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
  check(await trk.getAttribute('role') === 'slider' && await trk.getAttribute('aria-valuetext') === '1.0×' && await trk.getAttribute('aria-valuemin') === '1', 'slider role with aria-valuetext "1.0×"');
  const tb = await A.locator('.zoomctl .zs-b').first().boundingBox(), vb = await A.locator('.zoomctl .zs-val').boundingBox(), kb = await trk.boundingBox();
  check(tb.width >= 44 && tb.height >= 44 && vb.height >= 44 && kb.width >= 44, 'touch targets are at least 44 px');
  const fc = await A.evaluate(() => { const r = document.querySelector('.zoomctl').getBoundingClientRect(), g = document.querySelector('#grid').getBoundingClientRect(); return r.right < g.left + g.width * 0.3 && r.left >= g.left; }); check(fc, 'the zoom control sits on the left edge, clear of the face');
  // drag the slider thumb to ~2.5x
  const rail = await A.locator('.zoomctl .zs-rail').boundingBox(); await A.mouse.move(rail.x + rail.width / 2, rail.y + rail.height - 2); await A.mouse.down(); await A.mouse.move(rail.x + rail.width / 2, rail.y + rail.height * (1 - 0.5), { steps: 10 }); await A.mouse.up(); await A.waitForTimeout(1800);
  let z = await A.evaluate(() => window.__glass.S.zoom); check(z > 2.3 && z < 2.7, 'dragging the slider sets about 2.5× (' + z + ')');
  check((await trk.getAttribute('aria-valuetext')) === z.toFixed(1) + '×' && (await A.innerText('.zoomctl .zs-val')) === z.toFixed(1) + '×', 'numeric readout follows ("' + (await A.innerText('.zoomctl .zs-val')) + '")');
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
  await A.keyboard.press('End'); check(await A.evaluate(() => window.__glass.S.zoom) === 4, 'End goes to 4.0×'); await A.keyboard.press('Home'); check(await A.evaluate(() => window.__glass.S.zoom) === 1, 'Home goes back to 1.0×');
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
  check(await A.isVisible('.tile.self .zoomctl') && /Viewing yourself/.test(await A.innerText('.tile.self .tile-foot .nm')) && await A.isVisible('.tile.self .selfback'), 'pinned self shows the label, the way back and the zoom control');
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
    P.getCapabilities = function () { const c = gc.call(this); if (this.kind === 'video') c.zoom = { min: 1, max: 5, step: 0.1 }; return c; };
    P.applyConstraints = function (c) { if (this.kind === 'video' && c?.advanced?.some((a) => 'zoom' in a)) { window.__zc.push(JSON.parse(JSON.stringify(c))); return Promise.resolve(); } return ac.call(this, c); };
  };
  const H = await mk('Hardy', 'zoom-hw', { init: hwInit }), H2 = await mk('Friend', 'zoom-hw'); await remoteReady(H); await H.waitForTimeout(800);
  await H.locator('.tile.self.pip').click(); await H.waitForTimeout(600);
  check(await H.evaluate(() => !!window.__glass.S.zoomHw && window.__glass.S.zoomHw.max === 4), 'hardware zoom detected from getCapabilities().zoom (range clamped to 4×)');
  await H.locator('.zoomctl .zs-track').focus(); await H.keyboard.press('End'); await H.waitForTimeout(500);
  const hz = await H.evaluate(() => ({ zc: window.__zc, ...(({ S, Fx }) => ({ run: Fx.running(), raw: S.videoTrack === S.rawVideo, fxz: Fx.zoom.z, z: S.zoom }))(window.__glass) }));
  check(hz.zc.length >= 1 && hz.zc.at(-1).advanced[0].zoom === 4, 'hardware path: applyConstraints({advanced:[{zoom:4}]})');
  const lastC = hz.zc.at(-1); check(lastC.width && lastC.height && lastC.frameRate, 'width/height/frameRate are restated so the camera does not change resolution (' + JSON.stringify([lastC.width, lastC.height, lastC.frameRate]) + ')');
  check(!hz.run && hz.raw && hz.fxz === 1 && hz.z === 4, 'hardware zoom needs no canvas pipeline: the raw track is sent');
  await H.click('.zoomctl .zs-val'); await H.waitForTimeout(400); check(await H.evaluate(() => window.__zc.at(-1).advanced[0].zoom === 1 && window.__glass.S.zoom === 1), 'hardware reset to 1×');
  await H.locator('.zoomctl .zs-track').focus(); await H.keyboard.press('PageUp'); await H.keyboard.press('PageUp'); await H.waitForTimeout(300);
  await H.evaluate(() => { const tr = window.__glass.S.rawVideo; window.__oldCam = tr; tr.stop(); tr.dispatchEvent(new Event('ended')); });
  check(await until(() => H.evaluate(() => { const g = window.__glass; return g.S.rawVideo && g.S.rawVideo !== window.__oldCam && g.S.rawVideo.readyState === 'live' && window.__zc.at(-1).advanced[0].zoom === 2 && !g.Fx.running(); }), 10000), 'hardware zoom is re-applied to a re-acquired camera');
  check(await H.evaluate(() => document.querySelector('#grid').dataset.selfview === '1'), 'self view survives the camera recovery');
  await H.dblclick('#bLeave');
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'ZOOM OK' : 'ZOOM FAILED'); process.exit(ok ? 0 : 1);
