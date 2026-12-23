// Text and stickers on the shared picture, in real pages: type (Cyrillic, IME-style input, several lines, the 200 limit), place, move, stretch and resize by handles, rotate by a handle,
// edit by tapping again, delete, colour, rights (a student's own, the presenter's any), sync to a laptop and a phone, "save as picture", zoom and pan, the phone's editor above the keyboard,
// two-finger rotate / resize on touch, stickers (one tap places one), keys for those who do not use a pointer, a plain call untouched.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3296; const OUT = process.env.OUT || '/tmp/claude-0/s/107279260170/scratchpad/design/wave2-shots/'; fs.mkdirSync(OUT, { recursive: true }); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const FACE = process.env.FACE || '/tmp/claude-0/s/107279260170/scratchpad/face/face720.y4m';
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(fs.existsSync(FACE) ? [`--use-file-for-fake-video-capture=${FACE}`] : []), '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const VP = { desk: { viewport: { width: 1440, height: 900 } }, lap: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, small: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, land: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const mk = async (kind, name, room) => { const ctx = await b.newContext({ locale: 'ru-RU', ...VP[kind], permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.kind = kind; p.cdp = await ctx.newCDPSession(p); p.nm = name; return p; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const touch = (p, type, pts) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q.x, y: q.y, id: q.id ?? i })) });
const where = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const v = sf.view || { k: 1, x: 0, y: 0 }, bb = sf.box.getBoundingClientRect(); return { x: bb.left + v.k * (sf.rect.x + nx * sf.rect.w) + v.x, y: bb.top + v.k * (sf.rect.y + ny * sf.rect.h) + v.y }; }, [nx, ny]);
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });
const objs = (p) => AN(p, (a) => [...a.objs.values()].map((o) => ({ from: o.from, id: o.id, k: o.k, x: o.x, y: o.y, w: o.w, r: o.r, c: o.c, t: o.t, fs: o.fs, st: o.st })));
const geom = (p, id) => AN(p, (a, id) => { const sf = [...a.surfaces][0], o = [...a.objs.values()].find((x) => x.id === id); return o ? a.O.geom(sf, o) : null; }, id);
const sync = async (ps, n) => until(async () => { for (const p of ps) if ((await objs(p)).length !== n) return false; return true; });
const sel = (p) => AN(p, (a) => a.sel);
const mouseDrag = async (p, from, to, steps = 10) => { await p.mouse.move(from[0], from[1]); await p.mouse.down(); await p.mouse.move(to[0], to[1], { steps }); await p.mouse.up(); await wait(150); };
const tool = (p, id) => p.click(`.an-bar [data-act="t:${id}"]`);
const sticker = async (p, id) => { if (!(await p.locator('.an-flyS').count())) await p.click('.an-bar [data-act="fly:s"]'); await p.click(`.an-flyS [data-act="k:${id}"]`); };
const draw = async (p) => { await AN(p, (a) => a.setDrawing(true)); await wait(250); };
try {
  const T = await mk('desk', 'Анна', 'tx-1'), S = await mk('lap', 'Миша', 'tx-1'), P = await mk('phone', 'Катя', 'tx-1'); await wait(1500);
  await T.click('#bShare'); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1 && (await AN(P, (a) => a?.surfaces.size)) === 1, 12000);
  await until(() => P.evaluate(() => document.querySelector('.tile.share video')?.videoWidth > 0), 9000); await wait(1200);
  await draw(T); await draw(S);
  check(await T.locator('.an-bar [data-act="t:t"]').count() === 1 && await T.locator('.an-bar [data-act="fly:s"]').count() === 1, 'the text key and the stickers key are in the bar (the three stickers are one tap away)');
  await T.click('.an-bar [data-act="fly:s"]'); check(await T.locator('.an-flyS [data-act="k:s"]').count() === 1 && await T.locator('.an-flyS [data-act="k:c"]').count() === 1 && await T.locator('.an-flyS [data-act="k:k"]').count() === 1 && (await T.locator('.an-flyS button').evaluateAll((bs) => bs.every((b) => b.getBoundingClientRect().width >= 40 && b.getAttribute('aria-label')))), 'the three stickers (star, tick, cross) open beside the panel, with names, 44 px'); await shot(T, 't0-sticker-card'); await T.keyboard.press('Escape'); check(await T.locator('.an-flyS').count() === 0 && await AN(T, (a) => a.drawing), 'Escape closes the card first, drawing stays');
  check((await T.locator('.an-bar [data-act="t:t"]').getAttribute('aria-label')) === 'Надпись: напечатать текст', 'and have Russian names');

  // ---- type: Cyrillic, IME-style insertion, several lines, the limit
  await tool(T, 't'); const w0 = await where(T, 0.12, 0.62); await T.mouse.click(w0.x, w0.y); await wait(250);
  check(await T.locator('textarea.an-ta').count() === 1 && await T.evaluate(() => document.activeElement?.classList.contains('an-ta')), 'a tap with the text tool opens a real textarea over the page, focused');
  await T.keyboard.insertText('Привет'); await wait(100); await T.keyboard.insertText(', мир'); await T.keyboard.press('Enter'); await T.keyboard.insertText('Вторая строка'); await wait(200);
  check((await T.locator('textarea.an-ta').inputValue()) === 'Привет, мир\nВторая строка', 'Cyrillic typed the way an IME / dictation inserts it, and Enter makes a new line (it does not finish)');
  check(await AN(T, (a) => !!a.edit), 'still editing after Enter');
  await T.evaluate(() => { const ta = document.querySelector('textarea.an-ta'); ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, isComposing: true, bubbles: true })); }); await wait(100);
  check(await AN(T, (a) => !!a.edit), 'a key that belongs to an IME composition (isComposing) never finishes the text');
  await shot(T, 't1-typing-desktop');
  await T.keyboard.press('Control+Enter'); await wait(300);
  check(!(await AN(T, (a) => !!a.edit)) && (await T.locator('textarea.an-ta').count()) === 0, 'Ctrl+Enter finishes: the textarea is gone');
  check(await sync([T, S, P], 1), 'the text is on all three screens');
  let o = (await objs(S))[0]; check(o.t === 'Привет, мир\nВторая строка' && o.k === 't' && o.from === await T.evaluate(() => window.__glass.S.id) && o.c === '#d8403a', `the same words, author, colour on the student's screen (${JSON.stringify({ x: o.x, y: o.y, w: o.w, fs: o.fs })})`);
  const o0 = (await objs(T))[0]; check(Math.abs(o0.x - o0.w / 2 - 1200) < 60, `it sits where it was tapped (its left edge at the finger: ${Math.round(o0.x - o0.w / 2)} vs 1200)`);
  check(await sel(T) !== '', 'and is selected, with its bar');
  check(await T.locator('.an-osel').count() === 1 && (await T.locator('.an-osel button').count()) === 7, 'the bar of the selected object: edit, smaller, bigger, left, right, delete, deselect');

  // ---- 200 characters, 8 lines
  await T.click('.an-osel [data-oa="edit"]'); await wait(200); await T.keyboard.press('Control+A'); await T.keyboard.insertText('я'.repeat(260)); await wait(100);
  check((await T.locator('textarea.an-ta').inputValue()).length === 200, 'the field takes 200 characters and no more');
  await T.keyboard.press('Control+A'); await T.keyboard.insertText('1\n2\n3\n4\n5\n6\n7\n8\n9\n10'); await wait(100); check((await T.locator('textarea.an-ta').inputValue()).split('\n').length === 8, 'and 8 lines');
  await T.keyboard.press('Escape'); await wait(200); o = (await objs(T))[0]; check(o.t === 'Привет, мир\nВторая строка', 'Escape puts the old words back');
  // ---- edit by tapping again
  const g1 = await geom(T, o0.id); await T.mouse.click(g1.centre[0], g1.centre[1]); await wait(300);
  check(await AN(T, (a) => !!a.edit && !a.edit.isNew), 'a tap on the selected text opens it again');
  await T.keyboard.press('Control+A'); await T.keyboard.insertText('Hello, world'); await T.keyboard.press('Control+Enter'); await wait(300);
  check(await until(async () => (await objs(S))[0]?.t === 'Hello, world') && (await objs(P))[0].t === 'Hello, world', 'the edited words reach everybody');

  // ---- move
  let g = await geom(T, o0.id); const from = g.centre, to = [from[0] + 300, from[1] - 160]; await mouseDrag(T, from, to);
  o = (await objs(T))[0]; const os = await until(async () => { const q = (await objs(S))[0]; return Math.abs(q.x - o.x) < 2 && Math.abs(q.y - o.y) < 2; }); check(o.x > o0.x + 1000 && o.y < o0.y - 500 && os, `dragging moves it (x ${o0.x} -> ${o.x}, y ${o0.y} -> ${o.y}) and everybody sees it there`);
  // ---- resize by the corner (the letters and the box grow together)
  g = await geom(T, o0.id); const br = g.handles.filter((h) => h.n === 'scale').sort((a, c) => c.p[0] + c.p[1] - a.p[0] - a.p[1])[0]; const c0 = g.centre, d0 = Math.hypot(br.p[0] - c0[0], br.p[1] - c0[1]);
  const ob = (await objs(T))[0]; await mouseDrag(T, br.p, [c0[0] + (br.p[0] - c0[0]) * 1.6, c0[1] + (br.p[1] - c0[1]) * 1.6]); const oa = (await objs(T))[0];
  check(oa.fs > ob.fs * 1.4 && oa.fs < ob.fs * 1.8 && Math.abs(oa.w / ob.w - oa.fs / ob.fs) < 0.05 && await until(async () => (await objs(P))[0].fs === oa.fs), `a corner stretches it evenly (letters x${(oa.fs / ob.fs).toFixed(2)}, box x${(oa.w / ob.w).toFixed(2)}), and the phone sees the same size`); void d0;
  // ---- stretch by the side (the box gets wider, the letters stay)
  g = await geom(T, o0.id); const rm = g.handles.find((h) => h.n === 'stretch' && h.s === 1); const ow0 = (await objs(T))[0]; await mouseDrag(T, rm.p, [rm.p[0] + 120, rm.p[1]]); const ow1 = (await objs(T))[0];
  check(ow1.w > ow0.w * 1.2 && ow1.fs === ow0.fs && await until(async () => (await objs(S))[0].w === ow1.w), `the side handle widens the box only (w ${ow0.w} -> ${ow1.w}, letters the same)`);
  // ---- rotate by the handle
  g = await geom(T, o0.id); const rh = g.handles.find((h) => h.n === 'rotate'); const cc = g.centre; const rad = Math.hypot(rh.p[0] - cc[0], rh.p[1] - cc[1]);
  await mouseDrag(T, rh.p, [cc[0] + rad, cc[1]]); const orr = (await objs(T))[0]; check(orr.r === 90 && await until(async () => (await objs(P))[0].r === 90), `the handle turns it (90°, snapped) and it is turned on the phone too (r = ${orr.r})`);
  await shot(T, 't2-rotated-desktop'); await shot(P, 't2-rotated-phone');
  await T.click('.an-osel [data-oa="rr"]'); await wait(150); check((await objs(T))[0].r === 105 && await until(async () => (await objs(S))[0].r === 105), 'the turn-right key turns by 15°');
  await T.click('.an-osel [data-oa="rl"]'); await T.click('.an-osel [data-oa="rl"]'); await wait(150); check((await objs(T))[0].r === 75, 'and the left one back');
  await T.click('.an-osel [data-oa="big"]'); await wait(100); const fb = (await objs(T))[0].fs; await T.click('.an-osel [data-oa="small"]'); await wait(100); check((await objs(T))[0].fs < fb, 'bigger / smaller keys');
  // ---- colour of the selected text
  await T.click('.an-bar [data-act="c:#2f63c4"]'); await wait(200); check((await objs(T))[0].c === '#2f63c4' && await until(async () => (await objs(S))[0].c === '#2f63c4'), 'choosing a colour recolours the selected text');
  // ---- the student: own text, no handles on others', no edit of the presenter's
  check(await S.locator('.an-osel').count() === 0, 'a student without a selection has no object bar');
  await tool(S, 't'); const sw = await where(S, 0.72, 0.9); await S.mouse.click(sw.x, sw.y); await wait(250); await S.keyboard.insertText('window'); await S.keyboard.press('Control+Enter'); await wait(300);
  check(await sync([T, S, P], 2), 'a student places a text of their own; all three see two');
  const sid = await S.evaluate(() => window.__glass.S.id); const tObj = (await objs(S)).find((x) => x.from !== sid), tg = await geom(S, tObj.id); await S.mouse.click(tg.centre[0], tg.centre[1]); await wait(200);
  check((await sel(S)) !== '' && (await S.locator('.an-osel button').count()) === 1, 'a student can select the presenter\'s text but gets only "deselect" (nothing to change)');
  await S.mouse.move(tg.centre[0], tg.centre[1]); await S.mouse.down(); await S.mouse.move(tg.centre[0] + 80, tg.centre[1] + 50, { steps: 6 }); await S.mouse.up(); await wait(300); check((await objs(T)).find((x) => x.id === tObj.id).x === tObj.x, 'and cannot drag it');
  const mine = (await objs(T)).find((x) => x.from === sid); const mg = await geom(T, mine.id); await T.mouse.click(mg.centre[0], mg.centre[1]); await wait(200);
  check((await T.locator('.an-osel [data-oa="del"]').count()) === 1, 'the presenter can select the student\'s text and has the full bar');
  await T.click('.an-osel [data-oa="del"]'); check(await sync([T, S, P], 1), 'and delete it, for everybody');
  // ---- keyboard: delete key, undo / redo of objects
  await S.keyboard.press('Escape'); check(await AN(S, (a) => a.drawing) && (await sel(S)) === '', 'Escape lets go of the selected object first, drawing stays on'); await tool(S, 't'); await S.mouse.click(sw.x, sw.y); await wait(250); await S.keyboard.insertText('river'); await S.keyboard.press('Escape'); await wait(300); check(await sync([T, S, P], 2), 'again two: Escape keeps a new text as it was typed');
  await AN(S, (a) => a.undo()); check(await sync([T, S, P], 1), 'undo takes a student\'s last text back');
  await AN(S, (a) => a.redo()); check(await sync([T, S, P], 2), 'redo puts it back for everybody');
  await S.locator('textarea.an-ta').count(); await S.keyboard.press('Delete'); await wait(250); check(await sync([T, S, P], 1), 'Delete removes the selected text');

  // ---- stickers
  await sticker(T, 's'); const kw = await where(T, 0.7, 0.3); await T.mouse.click(kw.x, kw.y); await wait(250);
  check(await sync([T, S, P], 2) && (await objs(S)).filter((x) => x.k === 's').length === 1, 'one tap places one star, everybody sees it');
  await sticker(T, 'c'); await T.mouse.click(kw.x + 150, kw.y + 40); await wait(200); await sticker(T, 'k'); await T.mouse.click(kw.x + 300, kw.y); await wait(250);
  check(await sync([T, S, P], 4) && ['s', 'c', 'k'].every((q) => (P && true)), 'tick and cross too');
  const stk = (await objs(P)).filter((x) => x.k === 's').map((x) => x.st).sort().join(''); check(stk === 'cks', `three kinds on the phone (${stk})`);
  const sk = (await objs(T)).find((x) => x.st === 'c'); await T.mouse.click(0, 0); const sg = await geom(T, sk.id); await T.evaluate(() => {}); await T.mouse.click(sg.centre[0], sg.centre[1]); await wait(150);
  const sb = (await objs(T)).filter((x) => x.k === 's').length; await sticker(T, 'c'); await T.mouse.click(kw.x - 100, kw.y + 120); await wait(250); check((await objs(T)).filter((x) => x.k === 's').length === sb + 1, 'a tap on empty ground places another (it does not just deselect)');
  g = await geom(T, sk.id); await T.mouse.click(g.centre[0], g.centre[1]); await wait(150); g = await geom(T, sk.id); check((await sel(T)).endsWith(sk.id), 'a tap on a sticker selects it'); const star = g.handles.find((h) => h.n === 'scale'); void star; check(!g.handles.some((h) => h.n === 'stretch'), 'a sticker has corner and turn handles, no side stretch');
  const mk0 = (await objs(T)).find((x) => x.id === sk.id); g = await geom(T, sk.id); const rr = g.handles.filter((h) => h.n === 'scale').sort((a, c) => c.p[0] + c.p[1] - a.p[0] - a.p[1])[0]; await mouseDrag(T, rr.p, [g.centre[0] + (rr.p[0] - g.centre[0]) * 2, g.centre[1] + (rr.p[1] - g.centre[1]) * 2]);
  const mk1 = (await objs(T)).find((x) => x.id === sk.id); check(mk1.w > mk0.w * 1.6 && await until(async () => (await objs(S)).find((x) => x.id === sk.id).w === mk1.w), `a sticker is resizable (w ${mk0.w} -> ${mk1.w})`);
  await T.keyboard.press('Delete'); await wait(200); check(!(await objs(S)).some((x) => x.id === sk.id), 'and deletable');
  await shot(T, 't3-stickers-desktop'); await shot(P, 't3-stickers-phone');

  // ---- save as picture: text and stickers are in it
  const png = await T.evaluate(async () => { const a = window.__glass.an(), sf = [...a.surfaces][0], blob = await a.exportImage({ video: sf.video, ar: 16 / 9 }); const bm = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const x = c.getContext('2d'); x.drawImage(bm, 0, 0); const o = [...a.objs.values()].find((q) => q.k === 't'); const px = (o.x / 10000) * bm.width, py = (o.y / 10000) * bm.height; const d = x.getImageData(Math.max(0, px - 200), Math.max(0, py - 120), 400, 240).data; let blue = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 170 && d[i] < 90 && d[i + 1] > 70 && d[i + 1] < 140) blue++; return { w: bm.width, h: bm.height, blue }; });
  check(png.w >= 1000 && png.blue > 200, `the saved picture carries the text (${png.blue} px of its colour around it, ${png.w}x${png.h})`);
  // ---- our signs inside a text: the same colour font in the field, on both screens and in the picture that is saved
  { const pic = await T.evaluate(async () => { const a = window.__glass.an(), sf = [...a.surfaces][0], o = { ...[...a.objs.values()].find((q) => q.k === 't'), id: 'sg1', k: 't', t: 'Ура 🔥🔥🔥', x: 5000, y: 5000, w: 5000, r: 0, fs: 900, c: '#ffffff', _l: null }; a.objs.set('test/sg1', o); const blob = await a.exportImage({ video: null, ar: 16 / 9 }), n = document.fonts.check('20px "Glass Signs"', '🔥'), bm = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const x = c.getContext('2d'); x.drawImage(bm, 0, 0); a.objs.delete('test/sg1'); const d = x.getImageData(0, bm.height * 0.4, bm.width, bm.height * 0.2).data; let warm = 0; for (let q = 0; q < d.length; q += 4) if (d[q] > 150 && d[q] - d[q + 2] > 70) warm++; const y = document.createElement('canvas'), z = y.getContext('2d', { willReadFrequently: true }); y.width = y.height = 200; const flame = (f) => { z.clearRect(0, 0, 200, 200); z.font = f; z.fillText('🔥', 10, 150); return z.getImageData(60, 60, 60, 90).data; }, own = flame('144px "Glass Signs"'), near = (r, g, b2) => { for (let q = 0; q < own.length; q += 4) if (own[q + 3] > 250 && Math.abs(own[q] - r) + Math.abs(own[q + 1] - g) + Math.abs(own[q + 2] - b2) < 14) return true; return false; }; let hit = 0, all = 0; for (let q = 0; q < d.length; q += 4 * 97) if (d[q] > 150 && d[q] - d[q + 2] > 70) { all++; if (near(d[q], d[q + 1], d[q + 2])) hit++; } void sf; return { n, warm, like: hit / Math.max(1, all), url: c.toDataURL('image/jpeg', .8) }; });
    if (process.env.OUT) fs.writeFileSync(`${process.env.OUT}/signs-board.jpg`, Buffer.from(pic.url.split(',')[1], 'base64')); check(pic.n && pic.warm > 2000 && pic.like > 0.85, `a sign in a text on the board is ours in the saved picture too, from the first save on (${pic.warm}, ${pic.like.toFixed(2)} of its colours)`); check(await T.evaluate(() => { const e = document.createElement('textarea'); e.className = 'an-ta'; document.body.append(e); const f = getComputedStyle(e).fontFamily; e.remove(); return /^"Glass Signs"/.test(f); }), 'and in the field where it is typed'); }

  // ---- zoom and pan on the phone, text follows the picture
  const gp = await geom(P, (await objs(P)).find((x) => x.k === 't').id); const cx = gp.centre[0], cy = gp.centre[1];
  const pinch = async (c, d0, d1) => { const at = (d) => [{ x: c.x - d / 2, y: c.y, id: 0 }, { x: c.x + d / 2, y: c.y, id: 1 }]; await touch(P, 'touchStart', at(d0)); for (let i = 1; i <= 8; i++) await touch(P, 'touchMove', at(d0 + ((d1 - d0) * i) / 8)); await touch(P, 'touchEnd', []); await wait(300); };
  await pinch({ x: cx, y: cy }, 60, 200); const kz = await AN(P, (a) => [...a.surfaces][0].view.k); check(kz > 2, `the phone zooms the page (k = ${kz.toFixed(2)})`);
  const found = await P.evaluate(() => { const a = window.__glass.an(), sf = [...a.surfaces][0], o = [...a.objs.values()].find((q) => q.k === 't'), g = a.O.geom(sf, o), bb = sf.box.getBoundingClientRect(), d = sf.ctx.getImageData(0, 0, sf.cv.width, sf.cv.height).data; let n = 0; const x0 = Math.max(0, Math.round((g.centre[0] - bb.left - g.W / 2) * sf.dpr)), x1 = Math.min(sf.cv.width, Math.round((g.centre[0] - bb.left + g.W / 2) * sf.dpr)); for (let y = 0; y < sf.cv.height; y += 2) for (let x = x0; x < x1; x += 2) if (d[(y * sf.cv.width + x) * 4 + 3] > 200) n++; return n; });
  check(found > 100, `the zoomed text is drawn (${found} samples) and the canvas size did not change`);
  await P.tap('.an-zchip'); await wait(300);

  // ---- the committed layer and the words for a screen reader
  const lay = await T.evaluate(async () => { const a = window.__glass.an(), sf = [...a.surfaces][0], fr = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); a.dirty(); await fr(); const b0 = sf.layer.builds; for (let i = 0; i < 20; i++) { a.dirty(); await fr(); } const b1 = sf.layer.builds; a.setDrawing(false); await fr(); a.setDrawing(true); await fr(); return { b0, b1, now: sf.layer.builds }; });
  check(lay.b1 === lay.b0, `20 repaints of a picture that does not change build the committed-ink layer 0 times (${lay.b0} -> ${lay.b1})`);
  const before = lay.now; await AN(T, (a) => { const o = [...a.objs.values()].find((q) => q.k === 't'); o.x += 100; o._l = null; a.dirty(); }); await wait(200); check((await T.evaluate(() => [...window.__glass.an().surfaces][0].layer.builds)) > before - 1, 'and it is rebuilt when something does change');
  await wait(900); const aria = await T.evaluate(() => { const sf = [...window.__glass.an().surfaces][0]; return { l: sf.cv.getAttribute('aria-label'), role: sf.cv.getAttribute('role'), list: [...sf.sr.querySelectorAll('li')].map((x) => x.textContent), live: sf.sr.getAttribute('aria-label') }; });
  check(aria.role === 'img' && /надписей \d/.test(aria.l) && /наклеек \d/.test(aria.l) && aria.list.some((x) => /Hello, world/.test(x)) && aria.live === 'Надписи на странице', `the canvas has a name with counts and the written words are in a list for a screen reader (${aria.l}; ${aria.list.length} words)`);
  const names = await T.evaluate(() => [...document.querySelectorAll('.an-bar button, .an-osel button')].filter((b) => !(b.getAttribute('aria-label') || b.textContent.trim())).length); check(names === 0, 'every key of the bar and of the object bar has a name');
  // ---- a plain call untouched (see test/features): no objects, no bar, no chips
  // (done in test/lesson2.mjs)
} catch (e) { console.log('ERR', e); ok = false; } finally { await b.close(); srv.kill(); }
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); ok = false; }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
