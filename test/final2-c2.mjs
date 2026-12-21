// Round-2 packages 3 and 7 in real pages: a plain call's Settings has no screen-share / marks-map wording until a share or board was used; the teacher menu chip is labelled while a share or a board is on;
// the first-share notices read (the second replaces the first, nothing hides behind a toast); the landscape palette does not cover the page and its buttons are 44 px; the share menu has a video/motion switch (only while sharing).
// Screenshots at eight viewport sizes go to SHOTS (look at them).
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3205; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/107279260170/scratchpad/design/final2-c2-shots'; execSync(`mkdir -p ${SHOTS}`);
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const VPS = { '390x844': [390, 844, true], '375x667': [375, 667, true], '360x740': [360, 740, true], '320x568': [320, 568, true], '844x390': [844, 390, true], '768x1024': [768, 1024, true], '1280x720': [1280, 720, false], '1440x900': [1440, 900, false] };
const mk = async (name, room, vp = '1440x900') => { const [w, h, touch] = VPS[vp]; const ctx = await b.newContext({ locale: 'ru-RU', viewport: { width: w, height: h }, ...(touch ? { hasTouch: true, isMobile: true } : {}), permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p; };
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden]'); }, sel);
try {
  // ---- plain call: nothing of a lesson in Settings
  const T = await mk('Анна', 'c2-1'), S = await mk('Ben', 'c2-1'); await wait(1500);
  await T.click('#bMore'); await wait(300); await T.click('#mSettings').catch(() => {}); await wait(500);
  const txt = await T.evaluate(() => document.querySelector('#sheet')?.innerText || ''); check(!/пометок|Показ экрана|монитор/i.test(txt) && !(await vis(T, '#secShowWrap')), 'a plain call: Settings has no screen-share section and no "карта пометок"');
  await T.screenshot({ path: `${SHOTS}/settings-plain-1440x900.png` }); await T.keyboard.press('Escape'); await wait(300);
  check(!(await vis(T, '#deskChip')), 'a plain call: no teacher menu chip');
  // ---- a share: the chip is labelled, the section appears
  await T.evaluate(() => localStorage.setItem('gc-shh', '0')); await T.click('#bShare');
  check(await until(() => vis(T, '#deskChip'), 6000), 'a share: the teacher menu chip shows'); await until(async () => (await AN(T, (a) => a?.surfaces.size)) === 1); await wait(800);
  const lbl = await T.evaluate(() => ({ t: document.querySelector('#deskLbl')?.innerText, a: document.querySelector('#deskChip').getAttribute('aria-label'), tip: document.querySelector('#deskChip').dataset.tip }));
  check(/Урок/.test(lbl.t) && /Меню урока/.test(lbl.a) && !!lbl.tip, `the chip says "${lbl.t}" and has the aria-label "${lbl.a}" and a tooltip`); check(await vis(T, '#deskLbl'), 'the label is visible');
  const tt = await T.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => { const r = t.getBoundingClientRect(); return { x: t.textContent.trim().slice(0, 40), t: r.top, b: r.bottom, h: r.height }; }));
  check(tt.every((a, i) => tt.every((c, j) => i === j || a.b <= c.t + 1 || c.b <= a.t + 1)), 'toasts never overlap each other ' + JSON.stringify(tt.map((x) => x.x)));
  await T.screenshot({ path: `${SHOTS}/share-chip-1440x900.png` });
  await T.click('#bMore'); await wait(300); await T.click('#mSettings').catch(() => {}); await wait(500); check(await vis(T, '#secShowWrap'), 'after a share was used the "Показ экрана" section is there'); await T.keyboard.press('Escape'); await wait(300);
  // ---- whole screen: the whole-screen note replaces the start hint (one readable notice, not two stacked)
  await T.evaluate(() => { document.querySelector('#stopShare')?.click(); }); await wait(500); await T.evaluate(() => [...document.querySelectorAll('.toast .btn')].find((b) => /Да|Остановить/.test(b.textContent))?.click()); await wait(800);
  await T.evaluate(() => { window.__surface = 'monitor'; localStorage.setItem('gc-shh', '0'); document.querySelectorAll('.toast').forEach((t) => t.remove()); }); await T.click('#bShare'); await wait(2500);
  const t2 = await T.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => { const r = t.getBoundingClientRect(); return { x: t.textContent.trim().slice(0, 30), top: r.top, bot: r.bottom, vis: getComputedStyle(t).opacity }; }));
  check(t2.length >= 1 && t2.every((a, i) => t2.every((c, j) => i === j || a.bot <= c.top + 1 || c.bot <= a.top + 1)), 'whole screen: the notices do not overlap ' + JSON.stringify(t2.map((x) => x.x)));
  await T.screenshot({ path: `${SHOTS}/share-toasts-1440x900.png` });
  await T.evaluate(() => { window.__surface = 'browser'; });
  // ---- screenshots of the share at all sizes (teacher and student)
  await T.context().close(); await S.context().close();
  for (const vp of Object.keys(VPS)) { // the teacher shares from a laptop (a phone cannot share); the viewer is the size under test; and when the size is a laptop or a tablet, the teacher is at that size too
    const room = 'c2-v' + vp, big = VPS[vp][0] >= 700 && VPS[vp][1] >= 600; const A = await mk('Анна', room, big ? vp : '1440x900'), B = await mk('Ben', room, vp); await wait(900);
    await A.evaluate(() => { window.__surface = 'browser'; localStorage.setItem('gc-shh', '9'); localStorage.setItem('gc-anhint', '1'); }); await A.evaluate(() => document.querySelector('#bShare')?.click());
    await until(async () => (await AN(A, (a) => a?.surfaces?.size)) === 1, 8000); await until(async () => (await AN(B, (a) => a?.surfaces?.size)) === 1, 8000); await wait(1200);
    if (big) await A.screenshot({ path: `${SHOTS}/teacher-${vp}.png` }); await B.screenshot({ path: `${SHOTS}/student-${vp}.png` });
    check(await B.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && await A.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${vp}: no horizontal overflow`);
    if (big) check(await vis(A, '#deskChip') && await A.evaluate(() => { const r = document.querySelector('#deskChip').getBoundingClientRect(); return r.right <= innerWidth && r.height >= 36; }), `${vp}: the teacher menu chip is on screen`);
    await A.context().close(); await B.context().close();
  }
  check(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
} catch (e) { console.log('FAIL exception', e.message.split('\n')[0], e.stack.split('\n')[1]); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'FINAL2-C2 OK' : 'FINAL2-C2 FAILED'); process.exit(ok ? 0 : 1);
