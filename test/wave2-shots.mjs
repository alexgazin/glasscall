// Screenshots of the Wave 2 states: desktop 1440x900, phone 390x844 / 360x740, phone on its side 844x390. Not part of the test run. OUT=dir to choose where they go.
import { mk, AN, until, touch, where, shot, wait, killToasts, b, srv } from './wave2-lib.mjs';
const only = process.argv.slice(2); const want = (n) => !only.length || only.includes(n);
try {
  const P = await mk('desk', 'Анна', 'w2s-1'), V = await mk('phone', 'Катя', 'w2s-1'), L = await mk('land', 'Олег', 'w2s-1'), S = await mk('desk', 'Миша', 'w2s-1'); await wait(1500);
  await P.click('#bShare'); await until(async () => (await AN(V, (a) => a?.surfaces.size)) === 1 && (await AN(L, (a) => a?.surfaces.size)) === 1, 12000); await until(() => V.evaluate(() => document.querySelector('.tile.share video')?.videoWidth > 0), 9000); await wait(1500);
  for (const p of [P, V, L, S]) await killToasts(p);
  await AN(P, (a) => { a.setDrawing(true); a.setTool('t'); }); await wait(300); const w = await where(P, 0.1, 0.56); await P.mouse.click(w.x, w.y); await wait(300); await P.keyboard.insertText('Привет, мир!\nHello, world'); await wait(300);
  await shot(P, 'w2-desk-editing'); await P.keyboard.press('Control+Enter'); await wait(500); await shot(P, 'w2-desk-selected');
  await P.click('.an-bar [data-act="fly:s"]'); await wait(250); await shot(P, 'w2-desk-sticker-card'); await P.click('.an-flyS [data-act="k:s"]'); const w2 = await where(P, 0.7, 0.3); await P.mouse.click(w2.x, w2.y); await wait(250); await P.click('.an-bar [data-act="fly:s"]'); await P.click('.an-flyS [data-act="k:c"]'); await P.mouse.click(w2.x + 140, w2.y + 70); await wait(250); await P.click('.an-bar [data-act="fly:s"]'); await P.click('.an-flyS [data-act="k:k"]'); await P.mouse.click(w2.x - 220, w2.y + 70); await wait(400); await AN(P, (a) => a.O.deselect()); await wait(300);
  await shot(P, 'w2-desk-stickers'); await shot(V, 'w2-phone-sees-marks'); await shot(L, 'w2-land-sees-marks');
  // the phone's bar, flyout, editor
  await V.click('.an-fab'); await wait(500); await killToasts(V); await shot(V, 'w2-phone-bar'); await V.click('.an-bar [data-act="fly:m"]'); await wait(300); await shot(V, 'w2-phone-flyout'); await V.click('.an-bar [data-act="fly:m"]');
  await V.click('.an-bar [data-act="t:t"]'); const vw = await where(V, 0.08, 0.5); await touch(V, 'touchStart', [vw]); await wait(40); await touch(V, 'touchEnd', []); await wait(300); await V.keyboard.insertText('Я здесь'); await wait(300); await shot(V, 'w2-phone-editor');
  await V.click('.an-ted-ok'); await wait(400); await shot(V, 'w2-phone-selected');
  await L.click('.an-fab, .tile.share .an-fab'); await wait(500); await killToasts(L); await L.click('.an-bar [data-act="t:t"]'); const lw = await where(L, 0.55, 0.78); await touch(L, 'touchStart', [lw]); await wait(40); await touch(L, 'touchEnd', []); await wait(300); await L.keyboard.insertText('Landscape'); await wait(300); await shot(L, 'w2-land-editor'); await L.click('.an-ted-ok'); await wait(400); await shot(L, 'w2-land-selected');
  // the leader's menu with the helpers, the people list, a timer and a poll
  await P.keyboard.press('Escape'); await wait(200); await P.click('#deskChip'); await P.waitForSelector('#deskMenu', { state: 'visible' }); await wait(300); await shot(P, 'w2-desk-menu'); await P.click('#dmPeople'); await wait(400); await shot(P, 'w2-desk-menu-people');
  await P.click('#dmPeopleList [data-mu]'); await wait(600); await shot(P, 'w2-desk-people-muted'); await shot(S, 'w2-student-S'); await shot(V, 'w2-phone-after-mute');
  await P.click('#dmTimer [data-s="180"]'); await wait(600); await P.click('#deskChip'); await P.waitForSelector('#deskMenu', { state: 'visible' }); await P.click('#dmPoll'); await wait(800);
  console.log('P tm', await AN(P, (a) => !!a.tm), 'pl', await AN(P, (a) => !!a.pl), 'chips', await P.evaluate(() => !!document.querySelector('#lessonChips')));
  await shot(P, 'w2-desk-chips'); await shot(V, 'w2-phone-chips'); await shot(L, 'w2-land-chips'); await shot(S, 'w2-student-chips');
  if (await S.locator('.dk-pv').count()) { await S.click('.dk-pv[data-v="1"]'); await wait(400); await shot(S, 'w2-student-voted'); }
  await V.tap?.call(V, '.dk-pv[data-v="2"]').catch(() => {}); await wait(400); await shot(P, 'w2-desk-counts');
} catch (e) { console.log(e); } finally { await b.close(); srv.kill(); process.exit(0); }
