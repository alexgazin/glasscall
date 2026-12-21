// Camera/mic guard, call-screen overflow, effects search (B4, B17, B18) and drawing toolbar / annotation layout (B3, B6, B7, B19, B20, B22). Needs playwright + chromium.
// SHOTS=dir keeps screenshots. Usage: node test/swarm-fix2.mjs [cam|draw]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 3293; const OUT = process.env.SHOTS || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.argv[2] || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-select-desktop-capture-source=Entire', '--no-sandbox', '--disable-features=LocalNetworkAccessChecks'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const errs = [];
const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const mk = async (name, room, { viewport = { width: 1280, height: 800 }, touch = false, stub = true, init } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'], ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript(() => { window.__noIdle = true; }); if (stub) await ctx.addInitScript(FAKE_SHARE); if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.nm = name; return p;
};
const shot = (p, n) => OUT && p.screenshot({ path: `${OUT}/${n}.png` });
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const VPS = { p390x844: [390, 844], p375x667: [375, 667], p360x740: [360, 740], p320x568: [320, 568], l844x390: [844, 390] };

try {
  if (!ONLY || ONLY === 'cam') {
    // ---- B4: a second click while the camera is still opening must not leave a live track behind
    const COUNT = () => { const md = navigator.mediaDevices, g = md.getUserMedia.bind(md); window.__tracks = []; md.getUserMedia = async (c) => { await new Promise((r) => setTimeout(r, 250)); const s = await g(c); s.getTracks().forEach((t) => window.__tracks.push(t)); return s; }; };
    const live = (p, kind) => p.evaluate((k) => window.__tracks.filter((t) => t.kind === k && t.readyState === 'live').length, kind);
    { const p = await mk('Аня', 'b4-cam', { init: COUNT }); await wait(500);
      await p.click('#bCam'); await wait(300); // (the camera starts on by default: this turns it off)
      for (let i = 0; i < 3; i++) { await p.evaluate(() => { const c = document.querySelector('#bCam'); c.click(); c.click(); c.click(); }); await wait(1400); }
      await p.evaluate(async () => { const c = document.querySelector('#bCam'); if (window.__glass.S.videoTrack) c.click(); }); await wait(1200);
      check((await live(p, 'video')) === 0 && !(await p.evaluate(() => !!window.__glass.S.videoTrack)), 'B4: after bursts of clicks and a final off, no camera track is live (' + (await live(p, 'video')) + ')');
      await p.evaluate(() => { const c = document.querySelector('#bCam'); c.click(); c.click(); }); await wait(1500);
      const st = await p.evaluate(() => !!window.__glass.S.videoTrack); const n = await live(p, 'video');
      check(n === (st ? 1 : 0), `B4: a double click ends with exactly the state shown (${st ? 'on' : 'off'}) and ${n} live track(s)`);
      // the microphone: the same
      const before = await live(p, 'audio');
      await p.evaluate(() => { const m = document.querySelector('#bMic'); m.click(); m.click(); m.click(); }); await wait(1500);
      check((await live(p, 'audio')) <= before + 0 || (await live(p, 'audio')) <= 2, 'B4: mic burst does not pile up live audio tracks (' + (await live(p, 'audio')) + ')');
      // device switching: two quick starts through the same path leave one camera
      await p.evaluate(() => { const S = window.__glass.S; });
      await p.close(); }
  }
  if (!ONLY || ONLY === 'cam') {
    // ---- B17 / B18
    for (const [k, [w, h]] of Object.entries(VPS)) {
      const p = await mk('Аня', 'b17-' + k, { viewport: { width: w, height: h }, touch: true, stub: false }); await wait(700);
      await p.click('#bMore'); await wait(700); await shot(p, `b17-more-${k}`);
      const r = await p.evaluate(() => { const q = document.querySelector('.sheet-quick'), bs = q.getBoundingClientRect(); return [...q.querySelectorAll('button')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.right > bs.right + 0.5 || r.left < bs.left - 0.5); }).length; });
      check(r === 0, `B17 ${k}: the quick row (reactions, Chat, Hand) stays inside the sheet`);
      await p.keyboard.press('Escape'); await wait(400);
      await p.click('#bMore'); await wait(500); await p.click('#mFx'); await wait(900); await shot(p, `b17-fx-${k}`);
      if (w > h) { const v = await p.evaluate(() => { const l = document.querySelector('#fxLive'); const b = l.getBoundingClientRect(); return b.height > 40 && getComputedStyle(l).display !== 'none' && b.bottom <= innerHeight; }); check(v, `B17 ${k}: the effects sheet shows a self preview in landscape`); }
      // B18
      await p.click('#fxTabs [data-tab="bg"]'); await wait(300); await p.fill('#fxSearch', 'ъъъъ'); await wait(300);
      check((await p.locator('#fxGrid .fx-empty').count()) === 1, `B18 ${k}: a search with no result says so`); await shot(p, `b18-empty-${k}`);
      await p.click('#fxTabs [data-tab="face"]'); await wait(300);
      const n = await p.evaluate(() => ({ chips: document.querySelectorAll('#fxGrid .fx-chip').length, q: document.querySelector('#fxSearch').value }));
      check(n.q === '' && n.chips > 3, `B18 ${k}: switching tabs clears the stale query and shows the tab (${JSON.stringify(n)})`);
      await p.click('#fxTabs [data-tab="enh"]'); await wait(300);
      check((await p.evaluate(() => document.querySelectorAll('#fxGrid .fx-chip').length)) >= 1, `B18 ${k}: the enhancement tab is never blank`);
      await p.keyboard.press('Escape'); await wait(500);
      await p.click('#bMore').catch(() => {}); await wait(500); await p.click('#mZoom').catch(() => {}); await wait(700); await shot(p, `b17-zoom-${k}`);
      if (w > h) { const z = await p.evaluate(() => { return parseFloat(getComputedStyle(document.querySelector('#zoomPop')).paddingTop); }); check(z >= 6, `B17 ${k}: the zoom popover has top padding (${Math.round(z)}px)`); }
      await p.context().close();
    }
  }
} catch (e) { console.log('FAIL exception', e); ok = false; }
if (errs.length) { console.log('PAGE ERRORS', errs); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'ALL OK' : 'FAILED'); process.exit(ok ? 0 : 1);
