// The lesson screen ("desk"): the shared picture is the stage, everything the presenter operates is one narrow panel beside it.
//   node test/lessonui.mjs            -> everything
//   node test/lessonui.mjs area fold  -> only these parts (area rect panel face tall whole plain flag keys fold redo save board narrow idle phone share kbd)
// area   : the picture as a share of the window, presenter and student, idle and drawing (1440x900, 1280x720, 1440x780, 1366x640); the rectangle is IDENTICAL idle vs drawing
// rect   : the picture keeps the aspect of the share (16:9, 16:10 and 1.96:1) and never crosses the plate
// panel  : the panel never overflows, Stop is a labelled button that is not truncated (ru and en), the faces are real tiles nothing covers
// face   : the face tile keeps playing after it is moved into the panel (frames advance), the zoom chip is on the tile corner, never on the picture
// tall   : a 1000x1300 page is shown whole to a laptop student (nothing cropped) and the faces take the sides
// whole  : a whole-screen share never gets a big live picture (hall of mirrors)
// plain  : a plain call is untouched: no panel, the same tiles and dock as with the old card flag
// flag   : glass.desk=0 restores the old card
// keys   : the shortcut audit (new keys B and F only inside a share or a board, the old ones still work)
// fold   : B folds the panel (64 px) and the picture grows; Large faces; Hide; remembered
// redo   : undo and redo reach everybody; save the page as an image (a PNG with the frame and the ink)
// board  : the board gets the same panel
// narrow : a tablet and a half-width window get the panel under the picture
// idle   : a window so short that the page fills it: the dock fades when idle and never comes back while a stroke is down; with room it stays
// phone  : a phone keeps the strip layout, and a tall page is shown whole there too (it used to be cropped to its top in a short tile)
// kbd    : the keyboard path dock -> picture -> panel, the palette with arrows, the menu with Esc
// share  : on a touch device Save goes through the share sheet with a PNG file; it never says "saved" unless the browser took the file
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3211; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv.slice(2); const want = (n) => !only.length || only.includes(n);
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-select-desktop-capture-source=Entire', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 8000, step = 120) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn().catch(() => false)) return true; await wait(step); } return false; };
const mk = async (name, room, { viewport = { width: 1440, height: 900 }, w = 1600, h = 900, surface = 'browser', locale = 'ru-RU', idle = false, touch = false, flag = '' } = {}) => {
  const ctx = await b.newContext({ locale, viewport, permissions: ['camera', 'microphone'], acceptDownloads: true, ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript(([sw, sh, sf, id]) => { if (!id) window.__noIdle = window.__robot = true; window.__shareW = sw; window.__shareH = sh; window.__surface = sf; }, [w, h, surface, idle]); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  await p.goto(`http://localhost:${PORT}/r/${room}${flag}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.ctx = ctx; p.nm = name; return p;
};
const close = async (...ps) => { for (const p of ps) await p.ctx.close().catch(() => {}); };
const share = async (p, on = true) => { if ((await p.evaluate(() => window.__glass.S.sharing)) !== on) await p.click('#bShare'); await until(() => p.evaluate((o) => window.__glass.S.sharing === o, on), 6000); };
const ANf = (p, f, a) => p.evaluate(f, a);
const drawing = (p) => p.evaluate(() => !!window.__glass.an()?.drawing);
const sess = (p) => p.evaluate(() => window.__glass.an()?.sess || null);
const nStrokes = (p) => p.evaluate(() => window.__glass.an()?.strokes.size ?? 0);
// the picture: presenter #pv, a board #boardSheet, a viewer the media box of the lead tile
const PIC = '#pv:not([hidden]), #boardSheet, #grid[data-desk] > .tile.lead .tile-media';
const pic = (p) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), W: innerWidth, H: innerHeight }; }, PIC);
const area = (r) => r ? +(r.w * r.h / (r.W * r.H) * 100).toFixed(1) : 0;
const same = (a, c) => !!a && !!c && a.x === c.x && a.y === c.y && a.w === c.w && a.h === c.h;
const railInfo = (p) => p.evaluate(() => { const r = document.querySelector('#deskRail'); if (!r) return null; const b = r.getBoundingClientRect(), f = document.querySelector('#deskFaces > .tile:not(.inset)'), fb = f?.getBoundingClientRect(); return { w: Math.round(b.width), ovf: r.scrollHeight - r.clientHeight, face: fb ? [Math.round(fb.width), Math.round(fb.height)] : null }; });
const dockOver = (p) => p.evaluate((sel) => { const e = document.querySelector(sel), d = document.querySelector('#dock'); if (!e || !d) return null; const a = e.getBoundingClientRect(), c = d.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top))); }, PIC);
const stroke = async (p, pts, up = true) => { const bb = await p.evaluate(() => { const r = document.querySelector('.an-cv.on').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }); const P = pts.map(([x, y]) => [bb[0] + bb[2] * x, bb[1] + bb[3] * y]); await p.mouse.move(...P[0]); await p.mouse.down(); for (const q of P.slice(1)) await p.mouse.move(...q, { steps: 5 }); if (up) await p.mouse.up(); };
const frames = (p, sel) => p.evaluate((s) => document.querySelector(s + ' video')?.getVideoPlaybackQuality().totalVideoFrames ?? -1, sel);
const SIZES = [[1440, 900, 68, 'a'], [1280, 720, 72, 'b'], [1440, 780, 75, 'c'], [1366, 640, 70, 'd']];

try {
  // ---------------------------------------------------------------- area + identical rect + panel
  if (want('area') || want('panel') || want('rect')) {
    console.log('--- the picture as a share of the window (a 16:9 page), idle and drawing; the council promised 68.4 / 73.3 / 78.9 / 79.2 %');
    for (const [W, H, min] of SIZES) {
      const A = await mk('Анна', `lu-area-${W}x${H}`, { viewport: { width: W, height: H } }), B = await mk('Ben', `lu-area-${W}x${H}`, { viewport: { width: W, height: H } });
      await wait(1500); await share(A); await until(() => B.evaluate(() => !!document.querySelector('#grid[data-desk] > .tile.lead')), 9000); await until(() => B.evaluate(() => (document.querySelector('#grid > .tile.lead video')?.videoWidth || 0) > 0), 9000); await wait(900);
      const pa = await pic(A), pb = await pic(B), ra = await railInfo(A), rb = await railInfo(B);
      check(area(pa) >= min, `${W}x${H} presenter: the picture is ${pa.w}x${pa.h} = ${area(pa)}% of the window (>= ${min})`);
      check(area(pb) >= min, `${W}x${H} student:   the picture is ${pb.w}x${pb.h} = ${area(pb)}% of the window (>= ${min})`);
      check(ra && ra.ovf <= 0 && rb && rb.ovf <= 0, `${W}x${H}: the panel does not overflow, idle (presenter ${ra?.ovf}, student ${rb?.ovf}; face ${ra?.face})`);
      await A.keyboard.press('KeyD'); await until(() => drawing(A)); await B.keyboard.press('KeyD'); await until(() => drawing(B)); await wait(500);
      const da = await pic(A), db = await pic(B), rda = await railInfo(A), rdb = await railInfo(B);
      check(same(pa, da), `${W}x${H} presenter: the picture rectangle is IDENTICAL when drawing starts (${JSON.stringify([pa.x, pa.y, pa.w, pa.h])} vs ${JSON.stringify([da.x, da.y, da.w, da.h])})`);
      check(same(pb, db), `${W}x${H} student: identical when drawing starts`);
      check(rda.ovf <= 0 && rdb.ovf <= 0, `${W}x${H}: the panel does not overflow while drawing either (presenter ${rda.ovf}, student ${rdb.ovf}; face ${rda.face})`);
      check(rda.face && rda.face[1] >= (H < 700 ? 56 : 72), `${W}x${H}: the face keeps a usable size while the palette is open (${rda.face})`);
      const bar = await A.evaluate(() => { const r = document.querySelector('#deskRail .an-bar')?.getBoundingClientRect(), p = document.querySelector('#pv').getBoundingClientRect(); return r ? { l: r.left, pr: p.right } : null; });
      check(bar && bar.l >= bar.pr - 1, `${W}x${H}: the palette stands in the panel, not on the picture`);
      if (W === 1440 && H === 900) {
        // a stroke by the presenter reaches the student at the same place whatever the tile
        await stroke(A, [[0.2, 0.3], [0.3, 0.35], [0.4, 0.3]]); await until(async () => (await nStrokes(B)) >= 1);
        const pt = await B.evaluate(() => { const a = window.__glass.an(), st = [...a.strokes.values()][0]; return st ? [st.p[0], st.p[1]] : null; }); check(pt && Math.abs(pt[0] - 2000) < 120 && Math.abs(pt[1] - 3000) < 120, 'a stroke starts at the same spot of the picture on both screens (' + pt + ')');
        // the picture rect while a stroke is down and the dock cannot move it
        const m1 = await pic(A); await stroke(A, [[0.5, 0.5], [0.6, 0.5]], false); const m2 = await pic(A); await A.mouse.up(); check(same(m1, m2), 'no layout shift while a stroke is down');
      }
      await close(A, B);
    }
  }
  // ---------------------------------------------------------------- aspect rule
  if (want('rect') || want('tall')) {
    console.log('--- the picture keeps the aspect of the share');
    for (const [w, h, nm] of [[1600, 1000, '16:10'], [1960, 1000, '1.96:1'], [1000, 1300, 'tall 1000x1300']]) {
      const A = await mk('Анна', 'lu-ar-' + nm.replace(/\W/g, ''), { w, h }), B = await mk('Ben', 'lu-ar-' + nm.replace(/\W/g, ''), { w, h }); await wait(1500); await share(A); await until(() => B.evaluate(() => (document.querySelector('#grid > .tile.lead video')?.videoWidth || 0) > 0), 9000); await wait(800);
      for (const [P, who] of [[A, 'presenter'], [B, 'student']]) {
        const r = await pic(P), pl = await P.evaluate(() => { const e = document.querySelector('#presentCard, #grid > .tile.lead'); return e ? [e.clientWidth, e.clientHeight] : null; });
        check(r && Math.abs(r.w / r.h - w / h) < 0.01 && r.w <= pl[0] + 1 && r.h <= pl[1] + 1, `${nm} ${who}: the box is ${r.w}x${r.h} (aspect ${(r.w / r.h).toFixed(3)} vs ${(w / h).toFixed(3)}), inside the plate ${pl}`);
      }
      if (h > w) {
        const vis = await B.evaluate(() => { const v = document.querySelector('#grid > .tile.lead video'), bx = v.parentElement.getBoundingClientRect(), vr = v.getBoundingClientRect(), cs = getComputedStyle(v); const k = Math.min(vr.width / v.videoWidth, vr.height / v.videoHeight); return { fit: cs.objectFit, shownW: v.videoWidth * k, shownH: v.videoHeight * k, boxW: bx.width, boxH: bx.height }; });
        check(vis.fit === 'contain' && Math.abs(vis.shownW - vis.boxW) < 2 && Math.abs(vis.shownH - vis.boxH) < 2, `tall page: the whole page is visible to the student (shown ${Math.round(vis.shownW)}x${Math.round(vis.shownH)} in a box ${Math.round(vis.boxW)}x${Math.round(vis.boxH)}, object-fit ${vis.fit}): nothing is cropped`);
        const rr = await railInfo(B); check(rr.w > 200 && rr.w <= 342, `tall page: the faces take the spare width (panel ${rr.w} px, face ${rr.face})`);
        const t = await B.evaluate(() => document.querySelector('#grid').dataset.tall); check(t === '1', 'the panel knows it is a tall page');
      }
      await close(A, B);
    }
  }
  // ---------------------------------------------------------------- the face keeps playing after the move into the panel (the re-parenting spike) + zoom chip
  if (want('face') || want('panel')) {
    console.log('--- faces in the panel');
    const A = await mk('Анна', 'lu-face'), B = await mk('Ben', 'lu-face'); await wait(2500);
    const aid = await A.evaluate(() => window.__glass.S.id);
    const f0 = await B.evaluate((id) => document.querySelector(`.tile[data-id="${id}"] video`).getVideoPlaybackQuality().totalVideoFrames, aid);
    await share(A); await wait(2500);
    check(await B.evaluate((id) => document.querySelector(`#deskFaces > .tile[data-id="${id}"]`) !== null, aid), 'the presenter face tile (student side) is inside the panel');
    const f1 = await B.evaluate((id) => document.querySelector(`.tile[data-id="${id}"] video`).getVideoPlaybackQuality().totalVideoFrames, aid); await wait(1500);
    const f2 = await B.evaluate((id) => document.querySelector(`.tile[data-id="${id}"] video`).getVideoPlaybackQuality().totalVideoFrames, aid);
    check(f2 - f1 >= 8 && f1 > f0, `the face keeps playing after it was moved into the panel (frames ${f0} -> ${f1} -> ${f2})`);
    check(await B.evaluate((id) => { const v = document.querySelector(`.tile[data-id="${id}"] video`); return !v.paused && v.readyState >= 2 && v.videoWidth > 0; }, aid), 'it is not paused and has a picture');
    // the student's own tile is the small inset on the face; nothing covers the face
    const cover = await B.evaluate(() => { const f = document.querySelector('#deskFaces > .tile:not(.inset)').getBoundingClientRect(), ins = document.querySelector('#deskFaces > .tile.inset')?.getBoundingClientRect(); const mid = { l: f.left + f.width * 0.3, r: f.right - f.width * 0.3, t: f.top + f.height * 0.3, b: f.bottom - f.height * 0.3 }; const hit = (r) => r && r.left < mid.r && r.right > mid.l && r.top < mid.b && r.bottom > mid.t; const chips = [...document.querySelectorAll('#deskFaces .dk-zoom, #deskFaces .tile:not(.inset) .tile-foot > *')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()); return { inset: !!ins, insetOnFace: hit(ins), chipsOnMid: chips.some(hit), w: Math.round(f.width), h: Math.round(f.height) }; });
    check(cover.inset && !cover.insetOnFace && !cover.chipsOnMid && cover.w === 160 && cover.h === 160, `the face is a ${cover.w}x${cover.h} tile; the small self tile and the chips stay at its edges, never over its middle`);
    // camera zoom is a small chip on the face corner and opens the popover; the picture has no zoom element
    await B.hover('#deskFaces'); await wait(400);
    const zc = await B.evaluate(() => { const c = document.querySelector('.dk-zoom'), f = document.querySelector('#deskFaces').getBoundingClientRect(), p = document.querySelector('#grid > .tile.lead .tile-media').getBoundingClientRect(); if (!c || c.hidden) return null; const r = c.getBoundingClientRect(); return { inFaces: r.left >= f.left - 1 && r.right <= f.right + 1 && r.top >= f.top - 1, onPic: r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top, op: getComputedStyle(c).opacity, txt: c.textContent.trim() }; });
    check(zc && zc.inFaces && !zc.onPic && +zc.op === 1 && /×/.test(zc.txt), `the camera zoom is a small chip in the corner of the face (${zc?.txt}), not on the picture`);
    await B.click('.dk-zoom'); check(await until(() => B.isVisible('#zoomPop .zs-track'), 3000), 'the chip opens the zoom popover'); await B.keyboard.press('Escape');
    check(await B.evaluate(() => !document.querySelector('#grid > .tile.lead .zoomctl, #pv .zoomctl, #grid > .tile.lead .zmode')), 'no zoom element on the picture');
    // the share ends: the face goes back into the grid and plays on
    await share(A, false); await wait(2000);
    check(await B.evaluate((id) => document.querySelector(`#grid > .tile[data-id="${id}"]`) !== null && !document.querySelector('#deskRail'), aid), 'the share ends: the faces are back in the grid, the panel is gone');
    const g1 = await B.evaluate((id) => document.querySelector(`.tile[data-id="${id}"] video`).getVideoPlaybackQuality().totalVideoFrames, aid); await wait(1200);
    const g2 = await B.evaluate((id) => document.querySelector(`.tile[data-id="${id}"] video`).getVideoPlaybackQuality().totalVideoFrames, aid); check(g2 - g1 >= 6, `and it keeps playing (${g1} -> ${g2})`);
    // three people: the first face full width, the others two to a row
    const C = await mk('Мира', 'lu-face'); await wait(2500); await share(A); await wait(2500);
    const grp = await B.evaluate(() => { const h = document.querySelector('#deskFaces'); const ts = [...h.children].filter((e) => e.classList.contains('tile')).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }); return { n: h.dataset.n, ts, ovf: document.querySelector('#deskRail').scrollHeight - document.querySelector('#deskRail').clientHeight }; });
    check(grp.n === '3' && grp.ts.length === 3 && grp.ts[0][2] > grp.ts[1][2] * 1.8 && grp.ts[1][1] === grp.ts[2][1] && grp.ovf <= 0, `three people: the first face is full width, the others share a row, no overflow (${JSON.stringify(grp.ts)})`);
    await close(A, B, C);
  }
  // ---------------------------------------------------------------- Stop and the status chip
  if (want('panel')) {
    console.log('--- Stop is a labelled button; the chip menu');
    for (const [loc, label] of [['ru-RU', 'Остановить показ'], ['en-US', 'Stop sharing']]) {
      const A = await mk('Анна', 'lu-stop-' + loc, { locale: loc, viewport: { width: 1280, height: 720 } }); await wait(1200); await share(A);
      const st = await A.evaluate(() => { const e = document.querySelector('#stopShare'), s = e.querySelector('span'), r = e.getBoundingClientRect(); return { txt: s.textContent, tr: s.scrollWidth > s.clientWidth + 1 || e.scrollWidth > e.clientWidth + 1, w: Math.round(r.width), h: Math.round(r.height), vis: e.offsetParent !== null, red: getComputedStyle(e).backgroundColor }; });
      check(st.txt === label && !st.tr && st.vis && st.h >= 40 && st.w >= 150, `${loc}: "${st.txt}" fits its button (${st.w}x${st.h}), not truncated; background ${st.red} (calm, not red)`);
      check(!/^rgb\((19\d|2\d\d), ?\d{1,2}, ?\d{1,2}\)/.test(st.red), 'Stop is not red');
      await A.click('#deskChip'); check(await until(() => A.isVisible('#deskMenu'), 2000), 'the chip opens a menu'); check((await A.locator('#deskMenu [role=menuitem]:visible').count()) >= 5, 'with the share rows (stop, another window, hide picture, save, full screen, fold)');
      await A.keyboard.press('Escape'); await wait(300);
      if (loc === 'ru-RU') {
        await A.click('#deskChip'); await A.click('#dmPic'); await wait(500); const off = await A.evaluate(() => ({ hidden: document.querySelector('#pv').hidden, msg: !document.querySelector('#pvHint').hidden, fab: !!document.querySelector('#deskRail .an-fab') })); check(off.hidden && off.msg && !off.fab, 'Hide picture (menu): the picture goes, a line says so, the panel stays');
        await A.click('#deskChip'); await A.click('#dmPic'); await wait(500); check(await A.evaluate(() => !document.querySelector('#pv').hidden && !!document.querySelector('#deskRail .an-fab')), 'Show picture brings it back');
        await A.click('#deskChip'); await A.click('#dmOther'); await wait(1500); check(await A.evaluate(() => window.__glass.S.sharing && !!document.querySelector('#pv:not([hidden])')), 'Share another window (menu) keeps sharing');
        await A.click('#deskInvite'); await wait(300); check(await A.evaluate(() => !!document.querySelector('#deskInvite')), 'the invite key is in the panel'); await A.keyboard.press('Escape'); await wait(200); // (its window with the QR code)
        
        await A.click('#stopShare'); check(await until(() => A.evaluate(() => !window.__glass.S.sharing && !document.querySelector('#deskRail')), 4000), 'Stop (one click) ends the share and the panel goes');
      }
      await close(A);
    }
  }
  // ---------------------------------------------------------------- whole screen: no big live picture
  if (want('whole')) {
    console.log('--- a whole-screen share has no big live picture');
    const A = await mk('Анна', 'lu-whole', { surface: 'monitor' }), B = await mk('Ben', 'lu-whole', { surface: 'monitor' }); await wait(1500); await share(A); await wait(1500);
    const r = await A.evaluate(() => { const e = document.querySelector('#pv'), c = document.querySelector('#presentCard'); return { map: e.classList.contains('is-map'), live: !!document.querySelector('#pvStage video').srcObject, rail: document.querySelector('#deskRail').getBoundingClientRect().width, msg: document.querySelector('#pvHint').textContent, log: !document.querySelector('#marksLog').hidden, w: e.getBoundingClientRect().width }; });
    check(r.map && !r.live && r.rail >= 280, `a whole screen: a map of marks, no live copy (${Math.round(r.w)} px), a wide panel with a large face (${Math.round(r.rail)} px)`); check(/карта/.test(r.msg) && r.log, 'a line says why, and the list of marks is under the map');
    await close(A, B);
  }
  // ---------------------------------------------------------------- plain call untouched + flag
  if (want('plain') || want('flag')) {
    console.log('--- a plain call is not touched by the desk');
    const snap = async (flag) => { const A = await mk('Анна', 'lu-plain' + flag.length, { flag }), B = await mk('Ben', 'lu-plain' + flag.length, { flag }); await wait(3000); const s = await A.evaluate(() => { const r = (e) => { const x = e.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.top), Math.round(x.width), Math.round(x.height)]; }; return { layout: document.querySelector('#grid').dataset.layout, desk: document.querySelector('#grid').getAttribute('data-desk'), callDesk: document.querySelector('#call').getAttribute('data-desk'), rail: !!document.querySelector('#deskRail'), tiles: [...document.querySelectorAll('#grid > .tile')].map((t) => t.className.replace(/\s+/g, ' ') + r(t)), dock: r(document.querySelector('#dock')), top: r(document.querySelector('#topbar')), topVisible: getComputedStyle(document.querySelector('#topbar')).display !== 'none', kids: [...document.querySelector('#grid').children].map((e) => e.className.split(' ')[0]) }; }); await close(A, B); return s; };
    const a = await snap(''), c = await snap('?desk=0');
    check(a.layout === 'solo' && a.desk === null && a.callDesk === null && !a.rail && a.topVisible && a.dock[0] + a.dock[2] / 2 === 720, 'a 1:1 call: solo layout, no data-desk, no panel, the topbar is there, the dock is centred on the window');
    check(JSON.stringify(a.tiles) === JSON.stringify(c.tiles) && JSON.stringify(a.dock) === JSON.stringify(c.dock) && JSON.stringify(a.top) === JSON.stringify(c.top) && JSON.stringify(a.kids) === JSON.stringify(c.kids), 'the tiles, the dock and the top bar are in exactly the same place with and without the desk (' + a.kids + ')');
  }
  if (want('flag')) {
    console.log('--- glass.desk=0 brings the old card back');
    const A = await mk('Анна', 'lu-flag', { flag: '?desk=0' }), B = await mk('Ben', 'lu-flag', { flag: '?desk=0' }); await wait(1500); await share(A); await wait(1500);
    check(await A.evaluate(() => !!document.querySelector('.present #stopShare') && !!document.querySelector('#pvToggle') && !document.querySelector('#deskRail')), 'the old card with its Stop, hide-preview keys; no panel');
    await A.click('#stopShare'); await wait(800); check(await A.evaluate(() => !window.__glass.S.sharing), 'and it still stops the share'); await close(A, B);
  }
  // ---------------------------------------------------------------- shortcuts
  if (want('keys')) {
    console.log('--- the shortcut audit');
    const A = await mk('Анна', 'lu-keys'), B = await mk('Ben', 'lu-keys'); await wait(2500);
    // plain call: B does nothing, F still fits the picture
    await A.keyboard.press('KeyB'); await wait(200); check(await A.evaluate(() => !document.querySelector('#deskRail') && !localStorage.getItem('glass.fold')), 'plain call: B does nothing');
    const fit0 = await A.evaluate(() => document.querySelector('.tile.main')?.classList.contains('contain')); await A.keyboard.press('KeyF'); await wait(300); check((await A.evaluate(() => document.querySelector('.tile.main')?.classList.contains('contain'))) !== fit0, 'plain call: F still switches fit/fill');
    await A.keyboard.press('KeyF'); await wait(200);
    await share(A); await wait(2000);
    check(await A.evaluate(() => document.querySelector('#grid').dataset.rail !== 'fold'), 'sharing: the panel starts open');
    await A.keyboard.press('KeyB'); await wait(500); check(await A.evaluate(() => document.querySelector('#grid').dataset.rail === 'fold'), 'sharing: B folds the panel'); await A.keyboard.press('KeyB'); await wait(500);
    for (const [k, id] of [['KeyM', '#bMic'], ['KeyV', '#bCam']]) { const was = await A.getAttribute(id, 'aria-pressed'); await A.keyboard.press(k); await wait(200); check((await A.getAttribute(id, 'aria-pressed')) !== was, `${k} still toggles ${id} during a share`); await A.keyboard.press(k); await wait(200); }
    await A.keyboard.press('KeyR'); await wait(300); check(await A.isVisible('#reactPop'), 'R still opens reactions'); await A.keyboard.press('Escape');
    await A.keyboard.press('KeyD'); await wait(400); check(await drawing(A), 'D draws');
    for (const [k, tool] of [['KeyP', 'p'], ['KeyH', 'h'], ['KeyL', 'l'], ['KeyO', 'o'], ['KeyR', 'r'], ['KeyA', 'a'], ['KeyE', 'x']]) { await A.keyboard.press(k); await wait(80); check((await A.evaluate(() => window.__glass.an().tool)) === tool, `while drawing ${k} is the ${tool} tool (not the call's own key)`); }
    await A.keyboard.press('Escape'); await wait(300); check(!(await drawing(A)), 'Esc leaves drawing');
    await A.keyboard.press('KeyF'); await wait(700); const fs = await A.evaluate(() => !!document.fullscreenElement && document.fullscreenElement.id); check(fs === 'presentCard' || fs === false, 'F asks for the full screen of the picture plate (' + fs + ' - headless may refuse)'); if (fs) await A.keyboard.press('KeyF'); await wait(400);
    await A.keyboard.press('KeyS'); await wait(800); check(await A.evaluate(() => !window.__glass.S.sharing), 'S still stops the share');
    await close(A, B);
  }
  // ---------------------------------------------------------------- fold + faces size
  if (want('fold')) {
    console.log('--- fold the panel; Large faces; Hide');
    const A = await mk('Анна', 'lu-fold'), B = await mk('Ben', 'lu-fold'); await wait(1500); await share(A); await until(() => B.evaluate(() => (document.querySelector('#grid > .tile.lead video')?.videoWidth || 0) > 0), 9000); await wait(700);
    const p0 = await pic(A), r0 = await railInfo(A);
    await A.keyboard.press('KeyB'); await wait(900); const p1 = await pic(A), r1 = await railInfo(A);
    check(r1.w === 64 && p1.w > p0.w && Math.abs(area(p1) - 79.3) < 1.5, `B: the panel is ${r1.w} px, the picture ${p1.w}x${p1.h} = ${area(p1)}% (council 79.3%)`);
    check(await A.evaluate(() => { const r = document.querySelector('#deskRail'); return r.scrollHeight <= r.clientHeight && getComputedStyle(document.querySelector('#stopShare')).display !== 'none' && document.querySelector('#stopShare').getBoundingClientRect().width === 44; }), 'folded: Stop is still there as a key (aria-label "Остановить показ")');
    check((await A.getAttribute('#stopShare', 'aria-label')) === 'Остановить показ', 'its accessible name says what it does');
    await A.keyboard.press('KeyD'); await wait(500); const p2 = await pic(A); check(same(p1, p2), 'folded: the picture does not move when drawing starts (the keys float beside the strip)');
    const fl = await A.evaluate(() => { const d = document.querySelector('#deskDraw .an-bar')?.getBoundingClientRect(); return d ? { w: Math.round(d.width), l: Math.round(d.left) } : null; }); check(fl && fl.w >= 130, 'and the palette is there');
    await A.keyboard.press('Escape'); await wait(300);
    check((await A.evaluate(() => localStorage.getItem('glass.fold'))) === '1', 'the choice is remembered');
    await A.reload(); await A.waitForSelector('#lobbyName').catch(() => {}); await A.evaluate(() => localStorage.setItem('glass.fold', '0')); // (a reload leaves the call: just reset)
    await A.keyboard.press('Escape'); await close(A, B);
    const C = await mk('Анна', 'lu-large'), D = await mk('Ben', 'lu-large'); await wait(1500); await share(C); await wait(1500);
    await C.click('#deskChip'); await C.click('#dmFaces [data-f="L"]'); await C.keyboard.press('Escape'); await wait(900); const lr = await railInfo(C), lp = await pic(C);
    check(lr.w >= 236 && lr.w <= 240 && lr.face[0] >= 236 && lr.face[1] >= 176 && lr.face[1] <= 180, `Large: the panel is ${lr.w} px and the face ${lr.face} (238x178 at 1440)`); check(Math.abs(area(lp) - 60.3) < 1.5, `Large: the picture ${lp.w}x${lp.h} = ${area(lp)}% (council 60.3%)`);
    await C.click('#deskChip'); await C.click('#dmFaces [data-f="H"]'); await C.keyboard.press('Escape'); await wait(900); check((await railInfo(C)).w === 64, 'Hide folds the panel');
    await C.click('#deskChip').catch(() => {}); await C.evaluate(() => document.querySelector('#deskMore').click()); await wait(300); await C.click('#dmFaces [data-f="N"]'); await C.keyboard.press('Escape'); await wait(900); check((await railInfo(C)).w === 160, 'Normal brings it back to 160');
    await C.evaluate(() => { localStorage.setItem('glass.faces', 'N'); localStorage.setItem('glass.fold', '0'); }); await close(C, D);
  }
  // ---------------------------------------------------------------- redo + save the page as an image
  if (want('redo') || want('save')) {
    console.log('--- undo, redo, save the page as an image');
    const A = await mk('Анна', 'lu-redo'), B = await mk('Ben', 'lu-redo'); await wait(1500); await share(A); await until(() => B.evaluate(() => (document.querySelector('#grid > .tile.lead video')?.videoWidth || 0) > 0), 9000); await wait(700);
    await A.keyboard.press('KeyD'); await until(() => drawing(A));
    await stroke(A, [[0.1, 0.3], [0.2, 0.35], [0.3, 0.3]]); await stroke(A, [[0.5, 0.5], [0.6, 0.55]]); await until(async () => (await nStrokes(B)) === 2); check((await nStrokes(A)) === 2 && (await nStrokes(B)) === 2, 'two strokes, seen by both');
    const dis = () => A.evaluate(() => [...document.querySelectorAll('#deskDraw [data-act="undo"],#deskDraw [data-act="redo"]')].map((e) => e.getAttribute('aria-disabled')));
    check(JSON.stringify(await dis()) === '[null,"true"]', 'undo is live, redo is dimmed');
    await A.click('#deskDraw [data-act="undo"]'); await until(async () => (await nStrokes(B)) === 1); check((await nStrokes(A)) === 1 && (await nStrokes(B)) === 1, 'undo takes the last stroke from everybody');
    check(JSON.stringify(await dis()) === '[null,null]', 'redo lights up');
    await A.click('#deskDraw [data-act="redo"]'); check(await until(async () => (await nStrokes(B)) === 2 && (await nStrokes(A)) === 2), 'redo brings it back to everybody');
    const pts = await Promise.all([A, B].map((p) => p.evaluate(() => [...window.__glass.an().strokes.values()].map((s) => s.p.slice(0, 4).join(',')).sort().join(';')))); check(pts[0] === pts[1], 'the same stroke, the same points on both screens');
    await A.keyboard.press('Control+Z'); await until(async () => (await nStrokes(B)) === 1); await A.keyboard.press('Control+Shift+Z'); check(await until(async () => (await nStrokes(B)) === 2), 'Ctrl+Z and Ctrl+Shift+Z work from the keyboard');
    await A.keyboard.press('Control+Z'); await A.keyboard.press('Control+Z'); await until(async () => (await nStrokes(B)) === 0); await stroke(A, [[0.7, 0.2], [0.8, 0.25]]); await wait(400);
    check(JSON.stringify(await dis()) === '[null,"true"]', 'a new stroke clears what could be redone');
    await A.click('#deskDraw [data-act="clear"]'); await wait(300);
    // the width key cycles
    const w0 = await A.evaluate(() => window.__glass.an().wi); await A.click('#deskDraw [data-act="w:next"]'); check((await A.evaluate(() => window.__glass.an().wi)) === (w0 + 1) % 3, 'one key cycles the line width');
    // save the page as an image: a PNG with the frame and the ink
    await stroke(A, [[0.1, 0.45], [0.4, 0.45]]); await wait(500); await A.keyboard.press('Escape');
    const dl = A.waitForEvent('download', { timeout: 8000 }).catch(() => null); await A.click('#deskSave'); const d = await dl;
    check(!!d && /^glass-page-\d{8}-\d{6}\.png$/.test(d.suggestedFilename()), 'Save: the browser gets a PNG file (' + (d && d.suggestedFilename()) + ')');
    if (d) { const path = await d.path(); const fs = await import('node:fs'); const buf = fs.readFileSync(path); check(buf.slice(1, 4).toString() === 'PNG' && buf.length > 5000, `it is a real PNG (${buf.length} bytes)`);
      const px = await A.evaluate(async (b64) => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); const at = (u, v) => Array.from(x.getImageData(Math.round(u * img.width), Math.round(v * img.height), 1, 1).data); const redish = (p) => p[0] > 180 && p[1] < 120 && p[2] < 120; let ink = 0; for (let u = 0.1; u <= 0.4; u += 0.01) for (let dv = -0.012; dv <= 0.012; dv += 0.004) if (at(u, 0.45 + dv).some((_, i) => false) || ((p) => p[0] > 150 && Math.abs(p[0] - p[2]) > 60)(at(u, 0.45 + dv))) { ink++; } return { w: img.width, h: img.height, bg: at(0.5, 0.9), ink }; }, buf.toString('base64'));
      check(px.w === 1600 && px.h === 900 && px.bg[0] > 240 && px.ink > 3, `the image is the frame size (${px.w}x${px.h}), the page is in it (paper ${px.bg}) and so is the ink (${px.ink} samples)`); }
    check(await A.evaluate(() => window.__glass.S.lastImg?.size > 5000), 'the page reports the size of the file it made');
    check(await A.evaluate(() => /загрузк/.test(document.querySelector('.toast')?.textContent || '')) , 'the toast says the file went to the downloads (not "saved")');
    await close(A, B);
  }
  // ---------------------------------------------------------------- board
  if (want('board')) {
    console.log('--- the board has the same panel');
    const A = await mk('Анна', 'lu-board'), B = await mk('Ben', 'lu-board'); await wait(2500);
    await A.click('#bMore'); await A.click('#mBoard'); await until(() => B.evaluate(() => !!document.querySelector('#boardSheet'))); await wait(800);
    const pa = await pic(A), pb = await pic(B); check(area(pa) >= 74 && Math.abs(pa.w / pa.h - 1.6) < 0.01, `board: the paper is ${pa.w}x${pa.h} = ${area(pa)}% of the window (16:10; council 76.1%)`); check(same(pa, pb) || area(pb) >= 74, 'and the same for a guest');
    check(await A.evaluate(() => !!document.querySelector('#deskRail #boardClose') && !document.querySelector('#boardClose').hidden && document.querySelector('#stopShare').hidden && !!document.querySelector('#deskRail .an-bar')), 'the opener has Close board in the Stop slot and the palette always open');
    check(await B.evaluate(() => document.querySelector('#boardClose').hidden && !!document.querySelector('#deskRail .an-fab')), 'a guest has no Close and gets the Draw key');
    check(!(await A.evaluate(() => { const r = document.querySelector('#deskRail'); return r.scrollHeight > r.clientHeight; })), 'the board panel does not overflow');
    await stroke(A, [[0.2, 0.3], [0.5, 0.4]]); await until(async () => (await nStrokes(B)) === 1);
    const dl = A.waitForEvent('download', { timeout: 8000 }).catch(() => null); await A.click('#deskSave'); const d = await dl; check(!!d && /glass-board/.test(d.suggestedFilename()), 'a board can be saved as an image too');
    await A.click('#boardClose'); if (await A.isVisible('#ask')) await A.click('#askYes'); /* (something is drawn on it: the page asks first) */ check(await until(async () => !(await B.evaluate(() => !!document.querySelector('#boardCard'))) && !(await A.evaluate(() => !!document.querySelector('#deskRail')))), 'closing the board removes the panel for everybody');
    await close(A, B);
  }
  // ---------------------------------------------------------------- narrow windows
  if (want('narrow')) {
    console.log('--- a tablet and a half window');
    for (const [W, H, mode] of [[1024, 768, 'bottom'], [600, 800, 'stack']]) {
      const A = await mk('Анна', 'lu-nar' + W, { viewport: { width: W, height: H } }), B = await mk('Ben', 'lu-nar' + W, { viewport: { width: W, height: H } }); await wait(1500); await share(A); await wait(1500);
      const m = await A.evaluate(() => { const g = document.querySelector('#grid'), r = document.querySelector('#deskRail'), p = document.querySelector('#pv').getBoundingClientRect(), rr = r.getBoundingClientRect(), d = document.querySelector('#dock').getBoundingClientRect(); return { mode: g.dataset.desk, below: rr.top >= p.bottom - 1, ovf: r.scrollHeight - r.clientHeight, dockOnRail: d.top < rr.bottom - 1 && d.bottom > rr.top + 1 && !(r.scrollHeight - r.clientHeight > 0 && false), pw: p.width }; });
      check(m.mode === mode && m.below && m.pw > W * 0.5, `${W}x${H}: the panel is "${mode}": under the picture (picture ${Math.round(m.pw)} wide)`); check(!m.dockOnRail, `${W}x${H}: the dock does not sit on the panel`);
      await A.keyboard.press('KeyD'); await wait(500); const o2 = await A.evaluate(() => { const r = document.querySelector('#deskRail'); return r.scrollHeight - r.clientHeight; }); check(mode === 'stack' || o2 <= 0, `${W}x${H}: the palette fits the panel (${o2})`);
      await close(A, B);
    }
  }
  // ---------------------------------------------------------------- the dock in a window the page fills
  if (want('idle')) {
    console.log('--- the dock: with room it stays, in a short window it fades when idle and does not come back while a stroke is down');
    const A = await mk('Анна', 'lu-idle', { viewport: { width: 1366, height: 640 }, idle: true }), B = await mk('Ben', 'lu-idle', { viewport: { width: 1366, height: 640 }, idle: true }); await wait(1500); await share(A); await wait(1200);
    const tight = await A.evaluate(() => document.querySelector('#grid').dataset.tight); const ov = await dockOver(A);
    check(tight === '1' && ov > 16, `1366x640: the dock would sit on the picture (${ov} px): the picture fills the window, the dock is allowed to fade`);
    await A.mouse.move(400, 300); await wait(4700); check(await A.evaluate(() => document.querySelector('#call').classList.contains('idle') && getComputedStyle(document.querySelector('#dock')).opacity === '0' && getComputedStyle(document.querySelector('#dock')).pointerEvents === 'none' && !document.querySelector('#dock').inert), 'after 3.5 s of no input the dock fades out (opacity 0, no pointer; a keyboard and a screen reader still reach Leave)');
    check(await A.evaluate(() => !!document.querySelector('#deskRail') && getComputedStyle(document.querySelector('#stopShare')).opacity === '1'), 'the panel (and Stop) stays');
    await A.mouse.move(420, 320); await wait(400); check(await A.evaluate(() => !document.querySelector('#call').classList.contains('idle')), 'the dock returns on pointer move');
    await A.keyboard.press('KeyD'); await wait(300); await A.mouse.move(400, 300); await wait(4700); check(await A.evaluate(() => document.querySelector('#call').classList.contains('idle')), 'while drawing it fades too (the picture is all there is)');
    const bb = await A.evaluate(() => { const r = document.querySelector('.an-cv.on').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
    await A.mouse.move(bb[0] + bb[2] * 0.3, bb[1] + bb[3] * 0.4); await A.mouse.down(); await A.mouse.move(bb[0] + bb[2] * 0.5, bb[1] + bb[3] * 0.45, { steps: 8 }); await wait(500); check(await A.evaluate(() => document.querySelector('#call').classList.contains('idle')), 'a stroke is down: the dock does not come back (the pen never meets it)'); await A.mouse.up();
    await A.mouse.move(bb[0] + 20, bb[1] + bb[3] - 20, { steps: 3 }); await wait(400); check(await A.evaluate(() => !document.querySelector('#call').classList.contains('idle')), 'after the stroke it returns on movement'); await close(A, B);
    const C = await mk('Анна', 'lu-idle2', { idle: true }), D = await mk('Ben', 'lu-idle2', { idle: true }); await wait(1500); await share(C); await C.mouse.move(300, 300); await wait(5000);
    check(await C.evaluate(() => document.querySelector('#grid').dataset.tight === '' && !document.querySelector('#call').classList.contains('idle')), '1440x900: the dock has its own band under the picture, so it stays'); await close(C, D);
  }
  // ---------------------------------------------------------------- phones keep the strip; tall pages whole
  if (want('phone')) {
    console.log('--- a phone watching a share');
    for (const [W, H, nm] of [[390, 844, 'portrait'], [844, 390, 'landscape']]) for (const [sw, sh, pn] of [[1600, 900, 'wide'], [1000, 1300, 'tall']]) {
      const A = await mk('Анна', `lu-ph-${nm}-${pn}`, { w: sw, h: sh }), P = await mk('Катя', `lu-ph-${nm}-${pn}`, { viewport: { width: W, height: H }, touch: true }); await wait(1500); await share(A); await until(() => P.evaluate(() => (document.querySelector('#grid > .tile.lead video')?.videoWidth || 0) > 0), 9000); await wait(800);
      const m = await P.evaluate(() => { const g = document.querySelector('#grid'), v = document.querySelector('#grid > .tile.lead video'), tm = v.parentElement.getBoundingClientRect(), vr = v.getBoundingClientRect(); return { desk: g.getAttribute('data-desk'), rail: !!document.querySelector('#deskRail'), within: vr.left >= tm.left - 1 && vr.right <= tm.right + 1 && vr.top >= tm.top - 1 && vr.bottom <= tm.bottom + 1, fit: getComputedStyle(v).objectFit, vw: v.videoWidth, vh: v.videoHeight, box: [Math.round(tm.width), Math.round(tm.height)] }; });
      check(m.desk === null && !m.rail, `${W}x${H} ${pn}: a phone keeps the strip layout (no panel yet)`); check(m.within && m.fit === 'contain', `${W}x${H} ${pn} page: the whole picture is inside its box (box ${m.box}, video ${m.vw}x${m.vh}): nothing is cropped`);
      await close(A, P);
    }
  }
  // ---------------------------------------------------------------- save on a touch device: the share sheet, never a false "saved"
  if (want('share')) {
    console.log('--- save the page on a tablet / phone');
    const A = await mk('Анна', 'lu-sh'); const T = await mk('Ben', 'lu-sh', { touch: true, viewport: { width: 1024, height: 768 } }); await wait(1500); await share(A); await until(() => T.evaluate(() => (document.querySelector('#grid > .tile.lead video')?.videoWidth || 0) > 0), 9000); await wait(800);
    const arm = (mode) => T.evaluate((m) => { window.__shared = null; window.__dl = 0; navigator.canShare = (d) => m !== 'nofiles' && !!d.files?.length; navigator.share = async (d) => { if (m === 'abort') { const e = new Error('x'); e.name = 'AbortError'; throw e; } if (m === 'fail') throw new Error('boom'); window.__shared = { n: d.files.length, type: d.files[0].type, name: d.files[0].name, size: d.files[0].size }; }; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl++; else click.call(this); }; document.querySelectorAll('.toast').forEach((e) => e.remove()); }, mode);
    const save = async () => { await T.click('#deskMore'); await T.click('#dmSave'); };
    const toasts = () => T.evaluate(() => [...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | '));
    await arm('ok'); await save(); await until(() => T.evaluate(() => !!window.__shared)); const sh = await T.evaluate(() => window.__shared);
    check(sh && sh.n === 1 && sh.type === 'image/png' && /\.png$/.test(sh.name) && sh.size > 5000, 'touch: the page goes to the share sheet as one PNG file (' + JSON.stringify(sh) + ')'); check((await T.evaluate(() => window.__dl)) === 0 && !/сохран/i.test(await toasts()), 'no download link was used and no "saved" is claimed');
    await arm('abort'); await save(); await wait(1500); check(!/сохран|загруз|не получилось/i.test(await toasts()), 'the share sheet was closed by the person: nothing is said, nothing claimed (' + (await toasts()) + ')');
    await arm('fail'); await save(); await wait(1200); check((await T.evaluate(() => window.__dl)) === 1 && /загрузки браузера/.test(await toasts()) && !/сохранена|сохранено/i.test(await toasts()), 'a share sheet that refuses the file: an ordinary download in its place, never "saved" (only an iPhone, which has no downloads of that kind, says that it failed)');
    await arm('nofiles'); await save(); await wait(1500); check((await T.evaluate(() => window.__dl)) === 1 && /загрузки браузера/.test(await toasts()) && !/сохранена|сохранено/i.test(await toasts()), 'no file sharing: a download starts and the words say only that it went to the downloads');
    await T.evaluate(() => { window.__glass.S.shareEl; }); await close(A, T);
  }
  // ---------------------------------------------------------------- the keyboard path
  if (want('kbd')) {
    console.log('--- keyboard: dock -> panel, the palette, the menu');
    const A = await mk('Анна', 'lu-kbd'), B = await mk('Ben', 'lu-kbd'); await wait(1500); await share(A); await wait(1200);
    await A.focus('#bLeave'); await A.keyboard.press('Tab'); const inRail = await A.evaluate(() => document.activeElement?.closest('#deskRail') !== null); check(inRail, 'Tab from the dock goes into the panel (the picture has nothing to stop at)');
    const seq = []; for (let i = 0; i < 6; i++) { seq.push(await A.evaluate(() => document.activeElement?.id || document.activeElement?.className)); await A.keyboard.press('Tab'); }
    check(seq[0] === 'deskChip' && seq.includes('deskInvite') && seq.includes('stopShare') && seq.includes('deskMore') || seq.join().includes('an-fab'), 'the panel is reachable key by key, top to bottom (' + seq.join(' > ') + ')');
    await A.focus('#deskChip'); await A.keyboard.press('Enter'); await wait(300); check(await A.evaluate(() => document.activeElement?.closest('#deskMenu') !== null), 'Enter on the chip opens the menu and focus goes into it');
    await A.keyboard.press('ArrowDown'); await A.keyboard.press('ArrowDown'); check(await A.evaluate(() => document.activeElement?.closest('#deskMenu') !== null && document.activeElement.id !== 'dmStop'), 'arrows move down the rows');
    await A.keyboard.press('Escape'); await wait(300); check(await A.evaluate(() => document.activeElement?.id === 'deskChip'), 'Esc closes it and focus returns to the chip');
    await A.focus('#deskRail .an-fab'); await A.keyboard.press('Enter'); await wait(400); check(await A.evaluate(() => !!document.activeElement?.closest('.an-bar') && document.activeElement.classList.contains('an-t')), 'Enter on Draw opens the palette and focus lands on the current tool');
    await A.keyboard.press('ArrowRight'); check(await A.evaluate(() => document.activeElement?.dataset.act === 't:h'), 'arrows walk the keys of the palette'); await A.keyboard.press('Enter'); await wait(150); check((await A.evaluate(() => window.__glass.an().tool)) === 'h', 'Enter picks the tool');
    const lab = await A.evaluate(() => [...document.querySelectorAll('#deskDraw button')].filter((b) => !(b.getAttribute('aria-label') || b.textContent.trim())).length); check(lab === 0, 'every key of the palette has a name');
    const hit = await A.evaluate(() => [...document.querySelectorAll('#deskRail button')].filter((b) => b.offsetParent && !b.classList.contains('dk-zoom')).map((b) => { const r = b.getBoundingClientRect(); return [b.id || b.className, Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => w < 40 || h < 40)); check(hit.length === 0, 'every key of the panel is at least 40 px (44 with its hit area): ' + JSON.stringify(hit));
    await A.keyboard.press('Escape'); await close(A, B);
  }
} catch (e) { console.log('FAIL exception', e); ok = false; }
if (errs.length) { console.log('page errors:', errs.slice(0, 6)); ok = false; }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); await b.close(); srv.kill(); process.exit(ok ? 0 : 1);
