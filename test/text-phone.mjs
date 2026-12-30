// Text and stickers on a PHONE (touch for real, Chrome DevTools input): the editor bar above the keyboard, the layout that must not move, tap targets, two-finger resize and rotate of an object,
// one finger moves it, a sticker with one tap, 390x844, 360x740 and 844x390. Screenshots go to the wave2 folder; LOOK at them.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3297; const OUT = process.env.OUT || '/tmp/claude-0/s/107279260170/scratchpad/design/wave2-shots/'; fs.mkdirSync(OUT, { recursive: true }); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const VP = { desk: { viewport: { width: 1440, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, small: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, land: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const mk = async (kind, name, room) => { const ctx = await b.newContext({ locale: 'ru-RU', ...VP[kind], permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.cdp = await ctx.newCDPSession(p); p.nm = name; return p; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const touch = (p, type, pts) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q.x, y: q.y, id: q.id ?? i })) });
const where = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const v = sf.view || { k: 1, x: 0, y: 0 }, bb = sf.box.getBoundingClientRect(); return { x: bb.left + v.k * (sf.rect.x + nx * sf.rect.w) + v.x, y: bb.top + v.k * (sf.rect.y + ny * sf.rect.h) + v.y }; }, [nx, ny]);
const objs = (p) => AN(p, (a) => [...a.objs.values()].map((o) => ({ from: o.from, id: o.id, k: o.k, x: o.x, y: o.y, w: o.w, r: o.r, c: o.c, t: o.t, fs: o.fs, st: o.st })));
const geom = (p, id) => AN(p, (a, id) => { const sf = [...a.surfaces][0], o = [...a.objs.values()].find((x) => x.id === id); return o ? a.O.geom(sf, o) : null; }, id);
const tap = async (p, q) => { await touch(p, 'touchStart', [q]); await wait(40); await touch(p, 'touchEnd', []); await wait(120); };
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });
const box = (p) => AN(p, (a) => { const sf = [...a.surfaces][0], r = sf.box.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
const kill = (p) => p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
async function run(kind, label) {
  const T = await mk('desk', 'Анна', 'tp-' + kind), P = await mk(kind, 'Катя', 'tp-' + kind); await wait(1200);
  await T.click('#bShare'); await until(async () => (await AN(P, (a) => a?.surfaces.size)) === 1, 12000); await until(() => P.evaluate(() => document.querySelector('.tile.share video')?.videoWidth > 0), 9000); await wait(1200); await kill(P);
  await P.click('.tile.share .an-fab, .an-fab'); await wait(500); await kill(P);
  const b0 = await box(P), keys = await P.evaluate(() => [...document.querySelectorAll('.an-bar.an-compact .an-row > *')].map((k) => { const r = k.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  check(keys.length === 8 && keys.every(([w, h]) => w >= (kind === 'small' ? 40 : kind === 'land' ? 36 : 44) && h >= 36), `${label}: the phone bar is one row of ${keys.length} keys (${keys.map((k) => k.join('x')).slice(0, 4).join(' ')}…), the text key among them`);
  const inRow = await P.evaluate(() => { const bb = document.querySelector('.an-bar.an-compact'), r = bb.getBoundingClientRect(), v = document.documentElement.clientWidth, h = document.documentElement.clientHeight; return r.left >= -0.5 && r.right <= v + 0.5 && r.top >= 0 && r.bottom <= h + 0.5; });
  check(inRow, `${label}: the bar is inside the screen`); await shot(P, `p-${kind}-bar`);
  await P.click('.an-bar [data-act="t:t"]'); const w1 = await where(P, 0.15, 0.55); await tap(P, w1); await wait(300);
  const ed = await P.evaluate(() => { const ta = document.querySelector('.an-ted textarea'), bar = document.querySelector('.an-ted'); if (!ta) return null; const r = bar.getBoundingClientRect(), vv = window.visualViewport, k = ta.getBoundingClientRect(); return { fs: parseFloat(getComputedStyle(ta).fontSize), focus: document.activeElement === ta, inView: r.left >= 0 && r.right <= vv.width + 0.5 && r.bottom <= vv.offsetTop + vv.height + 0.5 && r.top >= 0, bottomGap: Math.round(vv.height - r.bottom), h: Math.round(r.height), taH: Math.round(k.height), okH: Math.round(document.querySelector('.an-ted-ok').getBoundingClientRect().height), okW: Math.round(document.querySelector('.an-ted-ok').getBoundingClientRect().width) }; });
  check(ed && ed.fs >= 16 && ed.focus && ed.inView && ed.okH >= 44 && ed.okW >= 44, `${label}: the editor is a bar above the bottom edge (${JSON.stringify(ed)}): letters at least 16 px (iOS would zoom the page), focused, OK key 44 px`);
  check(JSON.stringify(await box(P)) === JSON.stringify(b0), `${label}: the picture does not move while the editor is open`);
  await P.keyboard.insertText('Привет, мир'); await wait(200); await shot(P, `p-${kind}-editor`);
  const live = await P.evaluate(() => [...window.__glass.an().objs.values()].map((o) => o.t)); check(live[0] === 'Привет, мир', `${label}: the text appears on the picture while it is typed`);
  // a keyboard on Android makes the window shorter: the bar follows the bottom of what is left
  const vh0 = await P.evaluate(() => innerHeight); await P.setViewportSize({ width: await P.evaluate(() => innerWidth), height: Math.round(vh0 * 0.58) }); await wait(500);
  const ed2 = await P.evaluate(() => { const bar = document.querySelector('.an-ted'), r = bar.getBoundingClientRect(), vv = window.visualViewport; return { inView: r.bottom <= vv.offsetTop + vv.height + 0.5 && r.top >= 0 && r.left >= 0 && r.right <= vv.width + 0.5, bottom: Math.round(r.bottom), vh: Math.round(vv.height) }; });
  check(ed2.inView, `${label}: with a keyboard-sized window the bar still sits inside what is left (${JSON.stringify(ed2)})`); await shot(P, `p-${kind}-keyboard`);
  await P.setViewportSize({ width: await P.evaluate(() => innerWidth), height: vh0 }); await wait(400);
  await P.click('.an-ted-ok'); await wait(350); check((await P.locator('.an-ted').count()) === 0 && await until(async () => (await objs(T)).length === 1 && (await objs(T))[0].t === 'Привет, мир'), `${label}: OK finishes, the presenter sees the words`);
  check(JSON.stringify(await box(P)) === JSON.stringify(b0), `${label}: and the picture is where it was`);
  // one finger moves it, a tap on the selected text edits it again
  const id = (await objs(P))[0].id; let g = await geom(P, id); const c0 = { x: g.centre[0], y: g.centre[1] }; await touch(P, 'touchStart', [c0]); for (let i = 1; i <= 8; i++) await touch(P, 'touchMove', [{ x: c0.x + i * 14, y: c0.y - i * 8 }]); await touch(P, 'touchEnd', []); await wait(300);
  const o1 = (await objs(P))[0]; check(o1.x > 0 && await until(async () => { const q = (await objs(T))[0]; return q.x === o1.x && q.y === o1.y; }), `${label}: one finger drags it (${Math.round(o1.x)}, ${Math.round(o1.y)}) and the presenter sees the same`);
  // two fingers on the object: resize and turn
  g = await geom(P, id); const cc = { x: g.centre[0], y: g.centre[1] }, at = (d, a) => [{ x: cc.x - (d / 2) * Math.cos(a), y: cc.y - (d / 2) * Math.sin(a), id: 0 }, { x: cc.x + (d / 2) * Math.cos(a), y: cc.y + (d / 2) * Math.sin(a), id: 1 }];
  const fs0 = (await objs(P))[0].fs; const d0 = 90; await touch(P, 'touchStart', at(d0, 0)); for (let i = 1; i <= 10; i++) await touch(P, 'touchMove', at(d0 * (1 + i * 0.06), (i / 10) * (Math.PI / 4))); await touch(P, 'touchEnd', []); await wait(400);
  const o2 = (await objs(P))[0], view = await AN(P, (a) => [...a.surfaces][0].view.k); check(o2.fs > fs0 * 1.3 && Math.abs(o2.r - 45) <= 6 && view === 1, `${label}: two fingers on the text resize and turn it (letters x${(o2.fs / fs0).toFixed(2)}, ${o2.r}°) and do not zoom the picture`);
  check(await until(async () => { const q = (await objs(T))[0]; return q.r === o2.r && q.fs === o2.fs; }), `${label}: the presenter sees it turned`);
  await shot(P, `p-${kind}-rotated`);
  // two fingers away from the object: the picture zooms as before
  g = await geom(P, id); const far = await where(P, kind === 'land' ? 0.88 : 0.1, 0.12); await P.evaluate(() => { const a = window.__glass.an(), o = [...a.objs.values()][0]; o.fs = Math.min(o.fs, 420); o.w = Math.min(o.w, 3200); o._l = null; a.dirty(); }); await wait(200); await touch(P, 'touchStart', [{ x: far.x - 25, y: far.y, id: 0 }, { x: far.x + 25, y: far.y, id: 1 }]); for (let i = 1; i <= 8; i++) await touch(P, 'touchMove', [{ x: far.x - 25 - i * 9, y: far.y, id: 0 }, { x: far.x + 25 + i * 9, y: far.y, id: 1 }]); await touch(P, 'touchEnd', []); await wait(300);
  const kz = await AN(P, (a) => [...a.surfaces][0].view.k); check(kz > 1.5 && (await objs(P))[0].r === o2.r, `${label}: two fingers elsewhere still zoom the picture (k = ${kz.toFixed(2)}) and leave the text alone`);
  await P.tap('.an-zchip'); await wait(300);
  // a sticker: one tap
  check((kind === 'land' || !(await P.isVisible('.an-bar [data-act="fly:m"]'))) && await P.isVisible('.an-osel [data-oa="done"]'), `${label}: while the text is held its own keys stand ${kind === 'land' ? 'at the foot, the drawing keys at the side' : 'in place of the drawing keys'}`);
  await P.tap('.an-osel [data-oa="done"]'); await wait(300); check(await P.isVisible('.an-bar [data-act="fly:m"]') && (await P.locator('.an-osel').count()) === 0, `${label}: the tick gives the drawing keys back`);
  await P.click('.an-bar [data-act="fly:m"]'); await wait(250); await shot(P, `p-${kind}-more`);
  const sk = await P.evaluate(() => [...document.querySelectorAll('.an-fly [data-act^="k:"]')].map((k) => { const r = k.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), k.getAttribute('aria-label')]; })); check(sk.length === 3 && sk.every(([w, h]) => w >= 36 && h >= 36), `${label}: three sticker keys in the flyout (${sk.map((s) => s.join('x')).join(', ')})`);
  await P.click('.an-fly [data-act="k:s"]'); const w2 = await where(P, 0.75, 0.75); await tap(P, w2); await wait(300);
  check((await objs(P)).filter((o) => o.k === 's').length === 1 && await until(async () => (await objs(T)).filter((o) => o.k === 's').length === 1), `${label}: one tap, one star, the presenter sees it`);
  await P.evaluate(() => window.__glass.an().O.deselect()); await wait(200); await shot(P, `p-${kind}-done`);
  const lay = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); check(lay.sw <= lay.cw, `${label}: no sideways scrolling (${lay.sw} / ${lay.cw})`);
  await P.context().close(); await T.context().close();
}
try {
  await run('phone', '390x844'); await run('small', '360x740'); await run('land', '844x390');
} catch (e) { console.log('ERR', e); ok = false; } finally { await b.close(); srv.kill(); }
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); ok = false; }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
