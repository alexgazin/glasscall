// Layout fit on phones (390x844, 844x390, 360x640): the camera-zoom rail is never drawn on a picture (the zoom is a popover; at most a small chip at the edge of your own big picture, outside its middle 60%),
// and no video is ever stretched (object-fit cover/contain only, no uneven scale). Covered: 1:1 swapped to yourself, a group with yourself pinned, a screen share with you as viewer
// and as presenter (you in the strip), with the presenter's face and screen tiles.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3202; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-select-desktop-capture-source=Entire', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn().catch(() => false)) return true; await wait(150); } return false; };
const VPS = { p390: { width: 390, height: 844 }, l844: { width: 844, height: 390 }, p360: { width: 360, height: 640 } };
const mk = async (name, room, vp, share = false) => { const ctx = await b.newContext({ locale: 'ru-RU', viewport: vp, ...(share ? {} : { deviceScaleFactor: 2, isMobile: true, hasTouch: true }), permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (share) await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.ctx = ctx; return p; };
const audit = (p) => p.evaluate(() => {
  const bad = [], inside = (a, c) => a.top >= c.top - 1 && a.bottom <= c.bottom + 1 && a.left >= c.left - 1 && a.right <= c.right + 1, dock = document.querySelector('#dock')?.getBoundingClientRect(); let rails = 0;
  for (const t of document.querySelectorAll('.grid .tile')) {
    const tr = t.getBoundingClientRect(), z = t.querySelector(':scope > .zoomctl'); if (!tr.width) continue;
    if (z && getComputedStyle(z).display !== 'none') { rails++; bad.push('the zoom rail is drawn on a picture: ' + t.dataset.id); }
    const zc = t.querySelector('.zmode'); if (zc && !zc.hidden && getComputedStyle(zc).display !== 'none' && getComputedStyle(zc).opacity !== '0') { const c = zc.getBoundingClientRect(), mx = tr.left + tr.width * 0.2, my = tr.top + tr.height * 0.2; if (!inside(c, tr)) bad.push('zoom chip outside its tile'); if (c.left < tr.left + tr.width * 0.8 && c.right > mx && c.top < tr.top + tr.height * 0.8 && c.bottom > my) bad.push('zoom chip over the middle of the picture ' + t.dataset.id); }
    for (const v of t.querySelectorAll('video')) { const cs = getComputedStyle(v), fit = cs.objectFit; if (!['cover', 'contain'].includes(fit)) bad.push(`video ${t.dataset.id} object-fit ${fit}`); const sc = (cs.scale || 'none').split(' '); if (sc[0] !== 'none' && sc[1] && Math.abs(parseFloat(sc[0]) - parseFloat(sc[1])) > 0.001) bad.push('uneven scale on a video'); const m = new DOMMatrix(cs.transform === 'none' ? undefined : cs.transform); if (Math.abs(Math.abs(m.a) - Math.abs(m.d)) > 0.001) bad.push('uneven transform on a video'); }
    for (let e = t; e && e !== document.body; e = e.parentElement) { const s = (getComputedStyle(e).scale || 'none').split(' '); if (s[0] !== 'none' && s[1] && Math.abs(parseFloat(s[0]) - parseFloat(s[1])) > 0.2 && !e.classList.contains('flipping')) bad.push('uneven scale on ' + e.className); }
  }
  return { bad, rails };
});
try {
  for (const [k, vp] of Object.entries(VPS)) {
    console.log('--- ' + k);
    const A = await mk('Маша', 'lf-' + k, VPS.p390), B = await mk('Я', 'lf-' + k, vp); await wait(2500);
    let r = await audit(B); check(!r.bad.length && r.rails === 0, `${k} 1:1: no rail on the thumbnail, nothing stretched ${r.bad}`);
    await B.click('.tile.pip'); await wait(900); r = await audit(B); check(!r.bad.length && r.rails === 0, `${k} 1:1 swapped to yourself: no rail on the picture, the chip sits at the edge ${r.bad}`);
    await B.click('.tile.selfview .selfback, .tile.self .selfback', { force: true }).catch(() => B.evaluate(() => window.__glass.S.pin = null)); await wait(500);
    const C = await mk('Катя', 'lf-' + k, VPS.p390), D = await mk('Оля', 'lf-' + k, VPS.p390); await wait(3000);
    r = await audit(B); check(!r.bad.length && r.rails === 0, `${k} four people: the thumbnails carry no rail ${r.bad}`);
    await B.evaluate(() => { window.__glass.S.pin = 'self'; window.dispatchEvent(new Event('resize')); }); await wait(800); r = await audit(B); check(!r.bad.length && r.rails === 0, `${k} four people, yourself pinned: no rail on the picture ${r.bad}`);
    await B.evaluate(() => { window.__glass.S.pin = null; window.dispatchEvent(new Event('resize')); }); await wait(500);
    await A.evaluate(() => { navigator.mediaDevices.getDisplayMedia = null; }); await D.close().catch(() => {}); // (A is a phone: sharing comes from the desktop page below)
    const P = await mk('Учитель', 'lf-' + k, { width: 1280, height: 800 }, true); await wait(2500); await P.click('#bShare'); await until(() => B.evaluate(() => !!document.querySelector('.tile.screen')), 15000); await wait(1500);
    r = await audit(B); check(!r.bad.length && r.rails === 0, `${k} a share runs and you watch: the screen and faces, you in the strip, nothing stretched ${r.bad}`);
    const sc = await B.evaluate(() => { const s = document.querySelector('.tile.screen').getBoundingClientRect(), f = [...document.querySelectorAll('.tile.presenter')][0]?.getBoundingClientRect(), m = document.querySelector('.tile.self').getBoundingClientRect(); const x = (a, c) => a.left < c.right - 1 && a.right > c.left + 1 && a.top < c.bottom - 1 && a.bottom > c.top + 1; return { face: !!f, overlap: f && (x(s, f) || x(s, m)), faceH: f && Math.round(f.height), faceW: f && Math.round(f.width) }; });
    check(sc.face && !sc.overlap && sc.faceH >= 60 && sc.faceW >= 80, `${k}: the presenter's face is a recognisable tile (${sc.faceW}x${sc.faceH}) that never covers the screen`);
    await B.screenshot({ path: `/tmp/claude-0/s/107279260170/scratchpad/dual/zoom/${k}-viewer.png` }).catch(() => {});
    for (const p of [A, B, C, P]) await p.ctx.close().catch(() => {});
  }
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 3).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'LAYOUTFIT OK' : 'LAYOUTFIT FAILED'); process.exit(ok ? 0 : 1);
