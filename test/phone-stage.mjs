// The phone: the picture is the whole stage (a board opened on the phone, a board and a share watched on it), the drawing keys are ONE compact row that floats over it (nothing is taken from the picture),
// the strip under it is small, face sizes / folding are not offered, landscape gives the picture about 77% of the screen. Plain calls are not touched.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3194; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const mk = async (name, room, kind) => { const vp = { desk: { width: 1440, height: 900 }, phone: { width: 390, height: 844 }, land: { width: 844, height: 390 } }[kind];
  const ctx = await b.newContext({ locale: 'ru-RU', viewport: vp, permissions: ['camera', 'microphone'], ...(kind !== 'desk' ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }); await ctx.addInitScript(() => { window.__noIdle = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p; };
const pic = (p, sel) => p.evaluate((sel) => { const el = document.querySelector(sel); const r = el.getBoundingClientRect(); if (el.tagName === 'VIDEO') { const ar = el.videoWidth / el.videoHeight, w = Math.min(r.width, r.height * ar), h = w / ar; return { w: Math.round(w), h: Math.round(h), pct: +(100 * w * h / (innerWidth * innerHeight)).toFixed(1), vw: innerWidth }; } return { w: Math.round(r.width), h: Math.round(r.height), pct: +(100 * r.width * r.height / (innerWidth * innerHeight)).toFixed(1), vw: innerWidth }; }, sel);
const same = (a, c) => a.w === c.w && a.h === c.h;
try {
  // ---- a board opened on the phone
  const P = await mk('Катя', 'ps-1', 'phone'), T = await mk('Анна', 'ps-1', 'desk'); await wait(1500);
  await P.click('#bMore'); await P.click('#mBoard'); await until(async () => !!(await T.$('#boardSheet'))); await until(async () => (await AN(P, (a) => a?.surfaces.size)) === 1); await wait(1200);
  const bp = await pic(P, '#boardSheet'); check(bp.pct >= 70 && bp.w >= 370, `a board opened on a phone is upright and fills the stage: ${bp.w}x${bp.h} = ${bp.pct}% of the screen`);
  const st = await P.evaluate(() => { const g = document.querySelector('#grid'), r = document.querySelector('#deskRail').getBoundingClientRect(), pl = document.querySelector('#boardCard').getBoundingClientRect(); return { mode: g.dataset.desk, railH: Math.round(r.height), railBelow: r.top >= pl.bottom - 1, within: r.bottom <= innerHeight && r.right <= innerWidth + 1, fold: g.dataset.rail }; });
  check(st.mode === 'stack' && st.railH <= 70 && st.railBelow && st.within && st.fold === '', `the strip under the stage is small (${st.railH} px) and on screen; no folded state`);
  const faces = await P.evaluate(() => [...document.querySelectorAll('#deskFaces > .tile')].map((t) => { const r = t.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), getComputedStyle(t.querySelector('video.media, .media')).objectPosition]; }));
  check(faces.length >= 1 && faces.every((f) => f[0] >= 40 && f[1] >= 40 && f[1] <= 70), `the face tiles are small and framed from the upper part (${JSON.stringify(faces)})`);
  check(await P.evaluate(() => document.querySelector('#deskRail .dk-zoom')?.offsetParent === null), 'no "1,0×" chip on the phone strip');
  await P.click('#deskChip'); await wait(400); check(await P.evaluate(() => { const m = document.querySelector('#deskMenu'); return !m.hidden && document.querySelector('#dmFaces').hidden && document.querySelector('#dmFold').hidden; }), 'the menu does not offer face sizes or folding on a phone'); await P.evaluate(() => document.querySelector('#scrim').click()); await wait(500);
  await P.keyboard.press('KeyB'); await wait(300); check((await P.evaluate(() => document.querySelector('#grid').dataset.rail)) === '', 'the B key does not fold the strip on a phone');
  // ---- the compact keys: one row, floating, the picture does not move
  const p0 = await pic(P, '#boardSheet'); await AN(P, (a) => a.setDrawing(true)); await wait(400);
  const bar = await P.evaluate(() => { const bb = document.querySelector('.an-bar.an-compact'); if (!bb) return null; const row = bb.querySelector('.an-row').getBoundingClientRect(), r = bb.getBoundingClientRect(), pl = document.querySelector('#boardCard').getBoundingClientRect(); const ks = [...bb.querySelectorAll('.an-row button')].map((k) => { const q = k.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }); return { w: Math.round(r.width), h: Math.round(r.height), rowH: Math.round(row.height), inside: r.left >= pl.left - 1 && r.right <= pl.right + 1 && r.bottom <= pl.bottom + 1, ks }; });
  check(!!bar && bar.rowH <= 52 && bar.h <= 56 && bar.inside && bar.ks.length === 8 && bar.ks.every((k) => k[0] >= 44 && k[1] >= 44), `drawing: ONE row of 8 keys, each at least 44x44 (${bar && bar.w}x${bar && bar.h})`);
  check(same(p0, await pic(P, '#boardSheet')), 'the picture does not change size when drawing starts');
  await P.click('.an-bar [data-act="fly:c"]'); await wait(250); check(await P.evaluate(() => document.querySelectorAll('.an-fly .an-sw').length === 7 && document.querySelectorAll('.an-fly .an-wd').length === 3), 'the colour key opens the flyout: 7 colours and 3 widths');
  await P.click('.an-fly [data-act="c:#3b8cff"]'); await wait(250); check((await AN(P, (a) => a.col())) === '#3b8cff' && (await P.evaluate(() => !document.querySelector('.an-fly'))), 'a colour is picked, the flyout closes');
  check(same(p0, await pic(P, '#boardSheet')), 'the picture did not move when the flyout opened');
  await P.click('.an-bar [data-act="fly:m"]'); await wait(250); check(await P.evaluate(() => ['t:l', 't:r', 't:a', 'redo', 'clear'].every((a) => !!document.querySelector(`.an-fly [data-act="${a}"]`))), '"more" has laser, rectangle, arrow, redo and the bin'); await P.click('.an-fly [data-act="t:a"]'); await wait(200); check((await AN(P, (a) => a.tool)) === 'a' && (await P.evaluate(() => document.querySelector('.an-bar [data-act="fly:m"]').classList.contains('on'))), 'a tool from the flyout works and "more" shows it is the active one');
  await P.click('.an-bar [data-act="done"]'); await wait(300);
  // ---- landscape: a guest of the board and a viewer of a share
  const Lw = await mk('Лиза', 'ps-1', 'land'); await until(async () => (await AN(Lw, (a) => a?.surfaces.size)) === 1); await wait(1200);
  const lm = await Lw.evaluate(() => { const g = document.querySelector('#grid'), d = document.querySelector('#dock').getBoundingClientRect(), pl = document.querySelector('#boardCard').getBoundingClientRect(), r = document.querySelector('#deskRail').getBoundingClientRect(); return { mode: g.dataset.desk, dockClear: d.left >= pl.right - 1 && d.left >= r.right - 1 || d.left >= r.right - 1, railW: Math.round(r.width), pl: pl.right }; });
  check(lm.mode === 'strip' && lm.railW <= 100 && lm.dockClear, `landscape board: a narrow strip (${lm.railW} px) and the dock stays on the edge, not over the picture`);
  await P.click('#boardClose'); await wait(900); await T.click('#bShare'); await until(async () => !!(await Lw.$('.tile.share .tile-media video'))); await until(async () => !!(await P.$('.tile.share .tile-media video'))); await until(() => Lw.evaluate(() => document.querySelector('.tile.share video')?.videoWidth > 0), 9000); await wait(1000);
  const lp = await pic(Lw, '.tile.share video'); check(lp.w / lp.vw >= 0.75 && lp.pct >= 70, `landscape share: the picture is ${lp.w}x${lp.h} = ${lp.pct}% of the screen (was 400x225 = 27%)`);
  check(await Lw.evaluate(() => getComputedStyle(document.querySelector('.topbar')).display === 'none'), 'the top bar does not take a band off the picture');
  const l0 = await pic(Lw, '.tile.share video'); await Lw.click('.tile.share .an-fab'); await wait(500); const lb = await Lw.evaluate(() => { const bb = document.querySelector('.an-bar.an-compact').getBoundingClientRect(), t = document.querySelector('.tile.share').getBoundingClientRect(); return { w: Math.round(bb.width), h: Math.round(bb.height), inside: bb.left >= t.left - 1 && bb.right <= t.right + 1 && bb.top >= t.top - 1 && bb.bottom <= t.bottom + 1 }; });
  check(lb.inside && lb.w <= 60, `landscape: the keys are a column of ${lb.w}x${lb.h} inside the picture's tile`); check(same(l0, await pic(Lw, '.tile.share video')), 'and the picture does not change when drawing starts');
  const pp = await pic(P, '.tile.share video'); await P.click('.tile.share .an-fab'); await wait(500); const pb = await P.evaluate(() => { const bb = document.querySelector('.an-bar.an-compact').getBoundingClientRect(), t = document.querySelector('.tile.share').getBoundingClientRect(); return { h: Math.round(bb.height), inside: bb.left >= t.left - 1 && bb.right <= t.right + 1 && bb.bottom <= t.bottom + 1 }; });
  check(pb.inside && pb.h <= 56 && same(pp, await pic(P, '.tile.share video')), `portrait share viewer: one row (${pb.h} px) over the tile, the picture ${pp.w}x${pp.h} unchanged`);
  // ---- a plain call is not touched
  const A = await mk('Аня', 'ps-2', 'phone'), B2 = await mk('Боря', 'ps-2', 'phone'); await wait(1800);
  const plain = await A.evaluate(() => ({ desk: document.querySelector('#grid').dataset.desk || '', rail: !!document.querySelector('#deskRail'), chip: !!document.querySelector('.an-zchip'), bars: !!document.querySelector('.an-bar'), layout: document.querySelector('#grid').dataset.layout, touchAction: document.querySelector('#grid .tile .tile-media')?.style.touchAction || '' }));
  check(plain.desk === '' && !plain.rail && !plain.chip && !plain.bars && plain.touchAction === '', `a plain phone call has no panel, no chip, no bar, no gesture layer (${JSON.stringify(plain)})`);
} catch (e) { console.log('ERR', e); ok = false; } finally { await b.close(); srv.kill(); }
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); ok = false; }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
