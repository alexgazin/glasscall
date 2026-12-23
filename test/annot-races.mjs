// Races of the shared drawing: every page must end with the SAME ink (a hash of every stroke: key, tool, colour, width, done, all points), whatever happened in the middle.
// 3 people draw 40 strokes each at once, 40 concurrent undos, a socket gap in the middle of a line, drawing switched off in the middle of a line, a stroke evicted by the quota,
// a clear while somebody draws, the board closed while somebody draws, the window changing size. (Strokes are made with synthetic pointer events straight on the canvas: fast and exact.)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3198; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const PAGE_JS = `(() => {
  const an = () => window.__glass.an();
  window.__hash = () => { const a = an(); if (!a) return 'none'; const items = [...a.strokes].map(([k, st]) => k + '|' + st.t + st.c + st.w + (st.done ? 1 : 0) + '|' + st.p.join(',')).sort(); let h = 2166136261; const s = items.join(';'); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return items.length + ':' + h.toString(16); };
  const sf = () => [...an().surfaces][0], at = (nx, ny) => { const f = sf(); an().measure(f); const bb = f.box.getBoundingClientRect(); return { clientX: bb.left + f.rect.x + nx * f.rect.w, clientY: bb.top + f.rect.y + ny * f.rect.h }; };
  const ev = (type, nx, ny, id = 7) => { sf().cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, ...at(nx, ny) })); if (type === 'pointermove') clearTimeout(an().cur?.hold); }; // (on a slow machine a pen that waits for the next step here would count as held still, and its line would be made straight)
  const z = (ms) => new Promise((r) => setTimeout(r, ms));
  window.__pen = { down: (nx, ny) => ev('pointerdown', nx, ny), move: (nx, ny) => ev('pointermove', nx, ny), up: (nx, ny) => ev('pointerup', nx, ny) };
  window.__strokes = async (n, row, gap = 6) => { for (let i = 0; i < n; i++) { const y = 0.05 + row * 0.3 + (i % 10) * 0.02, x = 0.05 + (i % 8) * 0.11; ev('pointerdown', x, y); await z(gap); ev('pointermove', x + 0.03, y + 0.01); await z(gap); ev('pointermove', x + 0.06, y); await z(gap); ev('pointerup', x + 0.06, y); await z(gap); } };
  window.__line = async (a0, n, nx0, ny0, dx, dy, gap = 8) => { for (let i = 0; i < n; i++) { ev('pointermove', nx0 + dx * i, ny0 + dy * i); await z(gap); } };
})()`;
const mk = async (name, room, { viewport = { width: 1280, height: 800 } } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); await p.evaluate(PAGE_JS); p.nm = name; return p;
};
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const hashes = (ps) => Promise.all(ps.map((p) => p.evaluate(() => window.__hash())));
const converge = async (ps, ms = 10000) => { let last = []; const t0 = Date.now(); let stable = 0; while (Date.now() - t0 < ms) { last = await hashes(ps); if (last.every((h) => h === last[0]) && last[0] !== 'none') { if (++stable >= 3) return last; } else stable = 0; await wait(150); } return last; };
const same = (hs) => hs.every((h) => h === hs[0]);
const count = (h) => +h.split(':')[0];
const wire = async (room) => { // a board: A opens (and owns) it, B and C may draw
  const A = await mk('Маша', room), B = await mk('Петя', room), C = await mk('Катя', room, { viewport: { width: 900, height: 700 } }); await wait(1200);
  await A.click('#bMore'); await A.click('#mBoard'); await until(async () => (await AN(B, (a) => a?.sess?.kind)) === 'board' && (await AN(C, (a) => a?.sess?.kind)) === 'board'); await until(async () => (await AN(C, (a) => a?.surfaces.size)) === 1);
  for (const p of [B, C]) { await AN(p, (a) => a.setDrawing(true)); } await AN(A, (a) => a.setDrawing(true)); await wait(300); return [A, B, C];
};
const clean = async (ps) => { for (const p of ps) await p.context().close().catch(() => {}); };
try {
  // ---------- 1. three people draw 40 strokes each at once; 40 concurrent undos ----------
  { const [A, B, C] = await wire('rc-1'); const ps = [A, B, C];
    await Promise.all(ps.map((p, i) => p.evaluate((i) => window.__strokes(40, i), i))); let hs = await converge(ps); check(same(hs) && count(hs[0]) === 120, '3 drawers x 40 strokes at once: every page holds the same 120 strokes (' + hs.join(' | ') + ')');
    await Promise.all(ps.map((p) => p.evaluate(async () => { for (let i = 0; i < 40; i++) { window.__glass.an().undo(); await new Promise((r) => setTimeout(r, 3)); } })));
    hs = await converge(ps); check(same(hs) && count(hs[0]) === 0, '40 concurrent undos each: everybody ends with the same (empty) picture (' + hs[0] + ')');
    await clean(ps); }

  // ---------- 2. socket gap in the middle of a line (and a stroke drawn during the gap) ----------
  { const [A, B, C] = await wire('rc-2'); const ps = [A, B, C];
    await B.evaluate(() => { window.__pen.down(0.1, 0.2); window.__pen.move(0.12, 0.2); window.__pen.move(0.14, 0.21); }); await wait(200);
    await B.evaluate(() => window.__glass.S.ws.close()); await wait(50); // the socket dies while the pen is down
    await B.evaluate(async () => { await window.__line(0, 12, 0.15, 0.22, 0.012, 0.004, 15); }); // more of the same line during the gap
    await A.evaluate(() => window.__strokes(4, 1)); // the others draw meanwhile
    await B.evaluate(() => { window.__pen.up(0.3, 0.26); }); // the pen is lifted during the gap too
    await B.evaluate(() => window.__strokes(3, 2)); // and a few more strokes while the socket is still down
    let hs = await converge(ps, 15000); check(same(hs) && count(hs[0]) === 8, 'socket gap mid-line: the whole line, the strokes drawn during the gap and the others\' strokes are the same everywhere (' + hs.join(' | ') + ')');
    const lk = await B.evaluate(() => { const a = window.__glass.an(); return [...a.strokes].filter(([, x]) => x.from === window.__glass.S.id).sort((x, y) => y[1].p.length - x[1].p.length)[0][0]; });
    const pts = await Promise.all(ps.map((p) => p.evaluate((k) => window.__glass.an().strokes.get(k)?.p.length ?? 0, lk)));
    check(pts[1] > 20 && pts[0] === pts[1] && pts[2] === pts[1], 'the author sees the same long line (the one drawn across the gap) as the others (' + pts.join('/') + ' coordinates)');
    check(await B.evaluate(() => !window.__glass.an().cur && !window.__glass.an().down), 'no stuck stroke afterwards');
    // the pen is still down across the resume (a snapshot arrives while the line is in the hand)
    await B.evaluate(() => { window.__pen.down(0.5, 0.5); window.__pen.move(0.52, 0.5); }); await wait(150); await B.evaluate(() => window.__glass.S.ws.close());
    await until(async () => (await B.evaluate(() => window.__glass.S.ws?.readyState)) === 1, 8000); await wait(800); await B.evaluate(async () => { await window.__line(0, 8, 0.54, 0.5, 0.02, 0.003, 15); window.__pen.up(0.7, 0.52); });
    hs = await converge(ps, 12000); check(same(hs) && count(hs[0]) === 9, 'a line in the hand while a snapshot arrives survives it, complete, for everybody (' + hs.join(' | ') + ')');
    await clean(ps); }

  // ---------- 3. drawing switched off in the middle of a line ----------
  { const [A, B, C] = await wire('rc-3'); const ps = [A, B, C];
    await B.evaluate(() => window.__strokes(2, 0)); await B.evaluate(() => { window.__pen.down(0.2, 0.6); window.__pen.move(0.22, 0.6); window.__pen.move(0.24, 0.61); }); await wait(150);
    await A.evaluate(() => window.__glass.an().setAllow(false)); await B.evaluate(async () => { await window.__line(0, 6, 0.26, 0.61, 0.02, 0.002, 12); window.__pen.up(0.4, 0.62); }); await wait(300);
    let hs = await converge(ps); check(same(hs) && count(hs[0]) === 2, 'revoked mid-line: the line in the hand ends cleanly everywhere (nobody keeps half of it), the earlier strokes stay (' + hs.join(' | ') + ')');
    check(await B.evaluate(() => !window.__glass.an().cur && !window.__glass.an().down && !window.__glass.an().drawing), 'and the author is out of drawing mode without a stuck stroke');
    // a whole stroke begun in the instant between the switch and its news (the server refuses it): the author drops it as well
    await A.evaluate(() => window.__glass.an().setAllow(true)); await wait(300); await B.evaluate(() => window.__glass.an().setDrawing(true)); await wait(200);
    await Promise.all([A.evaluate(() => window.__glass.an().setAllow(false)), B.evaluate(() => window.__strokes(3, 1, 2))]); await wait(600);
    hs = await converge(ps); check(same(hs), 'a stroke made while the switch flips is either kept by everybody or by nobody (' + hs.join(' | ') + ')');
    await clean(ps); }

  // ---------- 4. the quota evicts the author's own oldest strokes, the author sees it too ----------
  { const [A, B, C] = await wire('rc-4'); const ps = [A, B, C];
    await A.evaluate(() => window.__strokes(3, 0)); await B.evaluate(() => window.__strokes(425, 1, 2)); let hs = await converge(ps, 30000); // (a board keeps 400 lines of one person on a page)
    const mine = await B.evaluate(() => window.__glass.an().count(true)), others = await A.evaluate(() => window.__glass.an().count(false));
    check(same(hs) && mine === 400 && others === 403, 'a student draws 425 strokes: 400 are kept, by everybody INCLUDING the author; the teacher\'s 3 are untouched (' + mine + ' / ' + others + ')');
    check(await B.evaluate(() => window.__glass.an().mine.length) <= 400, 'the author\'s undo list does not hold the evicted strokes');
    await clean(ps); }

  // ---------- 5. a clear-all while somebody draws ----------
  { const [A, B, C] = await wire('rc-5'); const ps = [A, B, C];
    await C.evaluate(() => window.__strokes(5, 0)); await B.evaluate(() => { window.__pen.down(0.3, 0.7); window.__pen.move(0.33, 0.7); window.__pen.move(0.36, 0.71); }); await wait(150);
    await A.evaluate(() => window.__glass.an().clear(true)); await wait(100); await B.evaluate(async () => { await window.__line(0, 6, 0.38, 0.71, 0.02, 0.002, 12); window.__pen.up(0.5, 0.72); });
    let hs = await converge(ps); check(same(hs) && count(hs[0]) <= 1, 'clear-all while somebody draws: everybody ends with the same picture (' + hs.join(' | ') + ')');
    check(await B.evaluate(() => !window.__glass.an().cur && !window.__glass.an().down), 'no stuck stroke');
    // take the clear back
    await C.evaluate(() => window.__strokes(4, 2)); await converge(ps); const before = (await hashes(ps))[0]; await A.evaluate(() => { const a = window.__glass.an(); a.clear(true); }); await wait(400); await A.evaluate(() => window.__glass.an().restore()); hs = await converge(ps);
    check(same(hs) && hs[0] === before, '"Вернуть" brings the cleared ink back for everybody, exactly as it was (' + hs[0] + ' vs ' + before + ')');
    await clean(ps); }

  // ---------- 6. the board is closed while somebody draws ----------
  { const [A, B, C] = await wire('rc-6'); const ps = [A, B, C];
    await B.evaluate(() => window.__strokes(2, 0)); await B.evaluate(() => { window.__pen.down(0.3, 0.7); window.__pen.move(0.33, 0.7); }); await wait(120);
    await A.evaluate(() => window.__glass.an().closeBoard()); await until(async () => (await AN(B, (a) => a.sess)) === null); await B.evaluate(() => { window.__pen.move(0.4, 0.7); window.__pen.up(0.5, 0.7); }).catch(() => {});
    check(await B.evaluate(() => !window.__glass.an().cur && !window.__glass.an().down && !window.__glass.an().sess), 'board closed mid-line: no stuck stroke, no session, nothing left on the page');
    await A.click('#bMore'); await A.click('#mBoard'); await until(async () => (await AN(B, (a) => a?.sess?.kind)) === 'board'); await until(async () => (await AN(B, (a) => a.surfaces.size)) === 1); await B.evaluate(() => { window.__glass.an().setDrawing(true); }); await B.evaluate(() => window.__strokes(1, 0));
    const hs = await converge(ps); check(same(hs) && count(hs[0]) === 1, 'a new board starts clean and works (' + hs.join(' | ') + ')'); await clean(ps); }

  // ---------- 7. the window changes size while people draw ----------
  { const [A, B, C] = await wire('rc-7'); const ps = [A, B, C];
    await Promise.all([A.evaluate(() => window.__strokes(10, 0)), C.evaluate(() => window.__strokes(10, 1))]); await C.setViewportSize({ width: 600, height: 900 }); await B.evaluate(() => window.__strokes(10, 2)); await C.setViewportSize({ width: 1100, height: 600 }); await wait(500); await C.evaluate(() => window.__strokes(5, 2));
    const hs = await converge(ps); check(same(hs) && count(hs[0]) === 35, 'a window resized twice while drawing: the same 35 strokes everywhere (' + hs.join(' | ') + ')');
    // coordinates are of the picture, not of the window: the same stroke lands on the same spot of the sheet
    const px = await Promise.all(ps.map((p) => AN(p, (a) => { const k = [...a.strokes.keys()].sort()[3], st = a.strokes.get(k); return st.p.join(','); }))); check(px.every((v) => v === px[0]), 'a stroke has the same coordinates on every page');
    await clean(ps); }
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'ANNOT-RACES OK' : 'ANNOT-RACES FAILED'); process.exit(ok ? 0 : 1);
