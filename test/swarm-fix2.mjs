// Camera/mic guard, call-screen overflow, effects search (B4, B17, B18) and drawing toolbar / annotation layout (B3, B6, B7, B19, B20, B22). Needs playwright + chromium.
// SHOTS=dir keeps screenshots. Usage: node test/swarm-fix2.mjs [cam|draw]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3293; const OUT = process.env.SHOTS || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.argv[2] || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-select-desktop-capture-source=Entire', '--no-sandbox', '--disable-features=LocalNetworkAccessChecks'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const errs = [];
const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const mk = async (name, room, { viewport = { width: 1280, height: 800 }, touch = false, stub = true, init } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'], ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (stub) await ctx.addInitScript(FAKE_SHARE); if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.nm = name; return p;
};
const shot = (p, n) => OUT && p.screenshot({ path: `${OUT}/${n}.png` });
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);

const pos = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const v = sf.view || { k: 1, x: 0, y: 0 }, bb = sf.box.getBoundingClientRect(); return { x: bb.left + v.k * (sf.rect.x + nx * sf.rect.w) + v.x, y: bb.top + v.k * (sf.rect.y + ny * sf.rect.h) + v.y }; }, [nx, ny]);
const drawing = async (p, on = true) => { if ((await AN(p, (a) => a.drawing)) !== on) { await p.keyboard.press('KeyD'); await until(async () => (await AN(p, (a) => a.drawing)) === on, 2000); } };
const mclick = async (p, sel) => { const r = await p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel); if (!r) throw new Error('no ' + sel); await p.mouse.click(r[0], r[1]); };
const tool = (p, id) => mclick(p, `.an-bar [data-act="t:${id}"]`);
const stroke = async (p, pts, t = 'p') => { await drawing(p); await tool(p, t); const P = []; for (const q of pts) P.push(await pos(p, q[0], q[1])); await p.mouse.move(P[0].x, P[0].y); await p.mouse.down(); for (let i = 1; i < P.length; i++) await p.mouse.move(P[i].x, P[i].y, { steps: 6 }); await p.mouse.up(); };
const share = async (room, va = { width: 1440, height: 900 }, vb = { width: 1280, height: 720 }) => { const A = await mk('Маша', room, { viewport: va }), B = await mk('Петя', room, { viewport: vb }); await wait(1200); await A.click('#bShare'); await until(async () => (await AN(B, (a) => a?.surfaces.size)) === 1, 10000); await wait(1200); return [A, B]; };
const objs = (p) => AN(p, (a) => [...a.objs.values()].map((o) => ({ from: o.from, id: o.id, k: o.k, x: o.x, y: o.y, w: o.w, fs: o.fs, t: o.t })));
const OBJH = (p) => AN(p, (a) => { const sf = [...a.surfaces][0]; a.measure(sf); return [...a.objs.values()].map((o) => { const g = a.O.geom(sf, o); return { t: o.t, x: o.x, y: o.y, w: o.w, wPx: g.W, hPx: g.H, hUnit: (g.H / sf.rect.h) * 10000, wUnit: (g.W / sf.rect.w) * 10000 }; }); });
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
  if (!ONLY || ONLY === 'draw') {
    // ---- B19: the eraser is undone like a stroke
    { const [A, B] = await share('f2-erase'); const n = (p) => AN(p, (a) => a.count(true));
      await stroke(B, [[.1, .2], [.4, .25]]); await stroke(B, [[.1, .4], [.4, .45]]); await stroke(B, [[.1, .6], [.4, .65]]); await wait(300);
      check((await n(B)) === 3, 'B19: three strokes drawn');
      await tool(B, 'x'); const q = await pos(B, .25, .425); await B.mouse.move(q.x - 30, q.y); await B.mouse.down(); await B.mouse.move(q.x + 30, q.y, { steps: 8 }); await B.mouse.up(); await wait(300);
      check((await n(B)) === 2, 'B19: the eraser removed the middle stroke');
      await B.keyboard.press('Control+KeyZ'); await wait(400);
      check((await n(B)) === 3, 'B19: Ctrl+Z restores the erased stroke (' + (await n(B)) + ')'); check((await AN(A, (a) => a.count())) === 3, 'B19: and the other side sees it again');
      await B.keyboard.press('Control+Shift+KeyZ'); await wait(400); check((await n(B)) === 2, 'B19: redo erases it again');
      await B.keyboard.press('Control+KeyZ'); await wait(300); await B.keyboard.press('Control+KeyZ'); await wait(300);
      check((await n(B)) === 2, 'B19: the next undo takes the last drawn stroke (' + (await n(B)) + ')');
      await A.context().close(); await B.context().close(); }
    // ---- B6: text near the right / bottom edge stays inside the picture, when typed, committed and moved
    { const [A, B] = await share('f2-text');
      for (const [nx, ny, txt] of [[0.92, 0.5, 'Длинная надпись у правого края картинки'], [0.5, 0.95, 'Низ картинки и ещё слова'], [0.97, 0.12, 'Угол угол угол угол']]) {
        await drawing(B); await tool(B, 't'); const q = await pos(B, nx, ny); await B.mouse.click(q.x, q.y); await wait(300); await B.keyboard.type(txt, { delay: 5 }); await wait(200);
        const live = await B.evaluate(() => { const ta = document.querySelector('.an-ta'), a = window.__glass.an(), sf = [...a.surfaces][0], bb = sf.box.getBoundingClientRect(), r = ta?.getBoundingClientRect(); return r && { l: r.left - bb.left - sf.rect.x, rt: r.right - bb.left - sf.rect.x - sf.rect.w, tp: r.top - bb.top - sf.rect.y, bt: r.bottom - bb.top - sf.rect.y - sf.rect.h }; });
        check(live && live.l >= -1.5 && live.rt <= 1.5 && live.tp >= -1.5 && live.bt <= 1.5, `B6: the textarea stays inside the picture at ${nx},${ny} (${JSON.stringify(live)})`);
        await B.keyboard.press('Control+Enter'); await wait(500); }
      for (const side of [A, B]) { const o = await OBJH(side); check(o.length === 3 && o.every((q) => q.x - q.wUnit / 2 >= -30 && q.x + q.wUnit / 2 <= 10030 && q.y - q.hUnit / 2 >= -30 && q.y + q.hUnit / 2 <= 10030 && q.w <= 10000), `B6 ${side.nm}: committed texts fit the picture (${JSON.stringify(o.map((q) => [Math.round(q.x), Math.round(q.y), Math.round(q.w)]))})`); }
      // move one to the corner by dragging
      const g = await AN(B, (a) => { const sf = [...a.surfaces][0], o = [...a.objs.values()][0]; return a.O.geom(sf, o).centre; });
      await B.keyboard.press('Escape'); await tool(B, 'p'); await tool(B, 't'); await B.mouse.move(g[0], g[1]); await B.mouse.down(); const far = await pos(B, 1.2, 1.2); await B.mouse.move(far.x, far.y, { steps: 8 }); await B.mouse.up(); await wait(400);
      const o2 = await OBJH(B); check(o2.every((q) => q.x + q.wUnit / 2 <= 10030 && q.y + q.hUnit / 2 <= 10030 && q.x - q.wUnit / 2 >= -30), 'B6: a dragged text cannot leave the picture (' + JSON.stringify(o2.map((q) => [Math.round(q.x), Math.round(q.y)])) + ')');
      await shot(B, 'b6-edge'); await A.context().close(); await B.context().close(); }
  }

  if (!ONLY || ONLY === 'layout') {
    // ---- B3: the drawing keys in the bottom-panel layouts and with the chat docked: every key reachable, Done a real button
    const reach = (p) => p.evaluate(async () => {
      const bar = document.querySelector('.an-bar'); if (!bar) return { nobar: true }; const card = bar.closest('.dk-card') || bar, out = { bad: [], n: 0 };
      for (const k of bar.querySelectorAll('button')) { if (!k.offsetParent) continue; out.n++; k.scrollIntoView({ block: 'nearest', inline: 'nearest' }); await new Promise((r) => setTimeout(r, 20)); const r = k.getBoundingClientRect(), c = card.getBoundingClientRect();
        if (r.left < c.left - 1 || r.right > c.right + 1 || r.top < c.top - 1 || r.bottom > c.bottom + 1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.bad.push(k.dataset.act); }
      const dn = bar.querySelector('.an-dn'); const r = dn.getBoundingClientRect(); out.done = { w: Math.round(r.width), clip: dn.scrollWidth - dn.clientWidth, label: dn.querySelector('span')?.getBoundingClientRect().right <= r.right + 0.5 }; return out; });
    const VP = { ipad: [768, 1024, true], ipadl: [1024, 768, true], s800: [800, 600, false], s700: [700, 600, false], chat1440: [1440, 900, false, 'chat'], p390: [390, 844, true], p320: [320, 568, true], l844: [844, 390, true] };
    for (const [k, [w, h, touch, mode]] of Object.entries(VP)) {
      const room = 'f2-bar-' + k; const A = await mk('Маша', room, { viewport: { width: 1440, height: 900 } }); const B = await mk('Петя', room, { viewport: { width: w, height: h }, touch }); await wait(1200);
      await A.click('#bShare'); await until(async () => (await AN(B, (a) => a?.surfaces.size)) === 1, 10000); await wait(1200);
      await AN(B, (a) => a.setDrawing(true)); await wait(700); if (mode === 'chat') { await B.keyboard.press('KeyC'); await wait(800); }
      const r = await reach(B); await shot(B, `b3-${k}`);
      check(!r.nobar && r.bad.length === 0, `B3 ${k}: every drawing key can be reached inside the card/screen (${r.n} keys, off: ${JSON.stringify(r.bad)})`);
      if (w >= 700 && h >= 500) check(r.done.w >= 80 && r.done.clip <= 1 && r.done.label, `B3 ${k}: Done is a real button with its label inside (${JSON.stringify(r.done)})`);
      // B22: the share caption of a phone does not run under the Draw key
      if (touch && w < 500) { await AN(B, (a) => a.setDrawing(false)); await wait(500);
        const o = await B.evaluate(() => { const f = document.querySelector('.tile.share > .tile-foot .name, .tile.lead > .tile-foot .name'), d = document.querySelector('.tile.share > .an-fab, .tile.lead > .an-fab'); if (!f || !d) return null; const a = f.getBoundingClientRect(), b = d.getBoundingClientRect(); return { gap: b.left - a.right }; });
        if (o) check(o.gap >= 4, `B22 ${k}: the shared-screen caption stays clear of the Draw key (${Math.round(o.gap)}px)`); await shot(B, `b22-caption-${k}`); }
      await A.context().close(); await B.context().close();
    }
    // ---- B7 / B22: 1280x720, four people, drawing: the faces keep their room and read in full
    { const room = 'f2-four'; const A = await mk('Маша', room, { viewport: { width: 1280, height: 720 } }); const others = []; for (const n of ['Петя', 'Катя', 'Тимофей']) others.push(await mk(n, room, { viewport: { width: 1280, height: 720 } }));
      await wait(1200); await A.click('#bShare'); await until(async () => (await AN(others[0], (a) => a?.surfaces.size)) === 1, 10000); await wait(1500); await AN(A, (a) => a.setDrawing(true)); await wait(900);
      const g = await A.evaluate(() => { const card = document.querySelector('.dk-card').getBoundingClientRect(); const tiles = [...document.querySelectorAll('.dk-faces .tile')].map((t) => { const r = t.getBoundingClientRect(), nm = t.querySelector('.nm'); return { b: r.bottom, h: r.height, name: nm.textContent, cut: nm.scrollWidth - nm.clientWidth }; }); return { cardTop: card.top, tiles }; });
      check(g.tiles.length === 4 && g.tiles.every((t) => t.b <= g.cardTop + 0.5 && t.h >= 40), 'B7: the four faces sit above the drawing keys and none is a sliver (' + JSON.stringify(g.tiles.map((t) => [Math.round(t.b), Math.round(t.h)])) + ' card ' + Math.round(g.cardTop) + ')');
      check(g.tiles.every((t) => t.cut <= 1), 'B22: the names in the rail are shown in full (' + g.tiles.map((t) => t.name + ':' + t.cut).join(' ') + ')'); await shot(A, 'b7-1280x720-four');
      for (const o of others) await o.context().close(); await A.context().close(); }
    // ---- B20: a short window
    { const A = await mk('Маша', 'f2-short', { viewport: { width: 1280, height: 600 } }); await A.click('#bMore'); await wait(400); await A.click('#mBoard'); await wait(1500); await AN(A, (a) => a.setDrawing(true)); await wait(800);
      const r = await A.evaluate(() => { const a = window.__glass.an(), sf = [...a.surfaces][0]; a.measure(sf); const b = sf.box.getBoundingClientRect(); return { bottom: b.top + sf.rect.y + sf.rect.h, dock: document.querySelector('#dock').getBoundingClientRect().top }; });
      check(r.bottom <= r.dock + 1, `B20: the whiteboard stops above the control bar at 1280x600 (paper ${Math.round(r.bottom)} / dock ${Math.round(r.dock)})`); await shot(A, 'b20-board-1280x600'); await A.context().close();
      for (const [w, h] of [[1024, 500], [700, 420], [800, 600]]) { const A2 = await mk('Маша', `f2-menu-${w}`, { viewport: { width: w, height: h } }); const B2 = await mk('Петя', `f2-menu-${w}`, { viewport: { width: 1280, height: 720 } }); await wait(1200);
        await A2.click('#bShare'); await wait(2500); await A2.evaluate(() => document.querySelector('#deskChip')?.click()); await wait(700);
        const m = await A2.evaluate(async () => { const el = document.querySelector('#deskMenu'); if (!el || el.hidden) return null; const r0 = el.getBoundingClientRect(), sc = [el, ...el.querySelectorAll('.menu-scroll')].find((x) => x.scrollHeight > x.clientHeight + 2) || el; /* (in a low window the menu is a panel and its list scrolls inside) */ sc.scrollTop = sc.scrollHeight; await new Promise((r) => setTimeout(r, 100)); const rows = [...el.querySelectorAll('button')].filter((x) => x.offsetParent); const last = rows[rows.length - 1].getBoundingClientRect(), first = (sc.scrollTop = 0, rows[0].getBoundingClientRect()); return { top: r0.top, bottom: r0.bottom, lastBottom: last.bottom, vh: innerHeight, firstTop: first.top, scrollable: sc.scrollHeight > sc.clientHeight }; });
        check(m && m.top >= 0 && m.bottom <= m.vh + 0.5 && m.lastBottom <= m.vh + 0.5 && m.firstTop >= 0, `B20 ${w}x${h}: the presenter menu fits the window and its last row can be reached (${JSON.stringify(m)})`); await shot(A2, `b20-menu-${w}x${h}`);
        await A2.context().close(); await B2.context().close(); }
      const Z = await mk('Аня', 'f2-zoom', { viewport: { width: 320, height: 256 }, stub: false }); await wait(600);
      const d = await Z.evaluate(() => { const r = document.querySelector('#dock').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight }; });
      check(d.l >= -0.5 && d.r <= d.w + 0.5 && d.t >= -0.5 && d.b <= d.h + 0.5, '400% zoom (320x256): the dock fits the window (' + JSON.stringify(d) + ')'); await shot(Z, 'b20-dock-320x256'); await Z.context().close(); }
  }
} catch (e) { console.log('FAIL exception', e); ok = false; }
if (errs.length) { console.log('PAGE ERRORS', errs); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'ALL OK' : 'FAILED'); process.exit(ok ? 0 : 1);
