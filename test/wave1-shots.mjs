// Screenshots of the wave 1 states into OUT (default: the design scratch folder). Not part of the test run.
import * as L from './wave1-lib.mjs'; const { mk, AN, until, shot, wait, b, srv, killToasts, fingerLine, mouseLine, circle, touch, where } = L;
try {
  // phone 390x844 and landscape 844x390: a share with ink, zoom, the compact keys; the board
  const T = await mk('desk', 'Анна', 'w1s'), P = await mk('phone', 'Катя', 'w1s'), Lw = await mk('land', 'Лиза', 'w1s'); await wait(1500);
  await T.evaluate(() => localStorage.setItem('gc-shh', '9')); await T.click('#bShare'); for (const p of [P, Lw]) await p.waitForSelector('.tile.share .an-fab', { timeout: 9000 }); await until(async () => (await AN(T, (a) => a?.surfaces.size)) === 1); await wait(1500);
  await AN(T, (a) => a.setDrawing(true)); await mouseLine(T, circle(0.2, 0.37, 0.13, 0.1)); await wait(500); for (const p of [P, Lw, T]) await killToasts(p);
  await shot(P, 'final-phone-390-share'); await shot(Lw, 'final-land-844-share'); await shot(T, 'final-desk-1440-share');
  await P.click('.tile.share .an-fab'); await Lw.click('.tile.share .an-fab'); await wait(400); await fingerLine(P, [[0.55, 0.62], [0.85, 0.62]]); await fingerLine(Lw, [[0.55, 0.62], [0.85, 0.62]]); await wait(500);
  await shot(P, 'final-phone-390-share-draw'); await shot(Lw, 'final-land-844-share-draw');
  await P.click('.an-bar [data-act="fly:c"]'); await Lw.click('.an-bar [data-act="fly:m"]'); await wait(300); await shot(P, 'final-phone-390-flyout'); await shot(Lw, 'final-land-844-flyout');
  await P.click('.an-bar [data-act="fly:c"]'); await Lw.click('.an-bar [data-act="fly:m"]');
  const g = await P.evaluate(() => { const b = [...window.__glass.an().surfaces][0].box.getBoundingClientRect(); return { x: b.left + b.width * 0.25, y: b.top + b.height * 0.4 }; }); const two = (d) => [{ x: g.x - d / 2, y: g.y, id: 0 }, { x: g.x + d / 2, y: g.y, id: 1 }];
  await touch(P, 'touchStart', two(60)); for (let k = 1; k <= 8; k++) await touch(P, 'touchMove', two(60 + k * 25)); await touch(P, 'touchEnd', []); await wait(500); await shot(P, 'final-phone-390-zoomed');
  // the board opened on a phone; the same board in landscape and on the laptop
  await T.click('#stopShare'); await wait(400); await T.evaluate(() => [...document.querySelectorAll('.toast .btn')].find((x) => /Остановить/.test(x.textContent))?.click()); await wait(1000);
  await P.click('#bMore'); await P.click('#mBoard'); await until(async () => !!(await Lw.$('#boardSheet'))); await wait(1500); await AN(P, (a) => a.setDrawing(true)); await fingerLine(P, circle(0.35, 0.3, 0.15, 0.1)); await wait(600); for (const p of [P, Lw, T]) await killToasts(p);
  await shot(P, 'final-phone-390-board'); await shot(Lw, 'final-land-844-board'); await shot(T, 'final-desk-1440-board');
} catch (e) { console.log(e); } finally { await b.close(); srv.kill(); process.exit(0); }
