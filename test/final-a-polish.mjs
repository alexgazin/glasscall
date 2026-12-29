// Tablet and landscape polish: the dock chat key on touch, no keyboard hints on touch, the empty board hint, 44 px touch targets, the draw bar, the landscape More sheet, the second-share toast.
export async function run({ mk, shot, until, kill, menu, AN, check, SIZES, wait }) {
  const touchSizes = Object.keys(SIZES).filter((k) => SIZES[k][2]);
  // the dock and the hints, in a plain call on every size
  for (const size of Object.keys(SIZES)) {
    const P = await mk(size, 'Анна', 'fa-pol-' + size); await wait(1200); const touch = SIZES[size][2];
    const d = await P.evaluate(() => { const r = (id) => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), vis: getComputedStyle(e).display !== 'none' && b.width > 0, in: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight }; };
      const dock = document.getElementById('dock').getBoundingClientRect(); return { chat: r('bChat'), more: r('bMore'), leave: r('bLeave'), dock: { l: Math.round(dock.left), r: Math.round(dock.right), t: Math.round(dock.top), b: Math.round(dock.bottom) }, vw: innerWidth, vh: innerHeight,
        kbd: [...document.querySelectorAll('.kbd')].filter((e) => e.offsetParent !== null && getComputedStyle(e).display !== 'none').length }; });
    const expectChat = true; // (one slab with words: the chat has its place on the smallest phone too)
    check(d.chat.vis === expectChat, `${size}: the dock ${expectChat ? 'has' : 'omits'} the chat key (${JSON.stringify(d.chat)})`);
    check(d.dock.l >= 0 && d.dock.r <= d.vw && d.dock.t >= 0 && d.dock.b <= d.vh, `${size}: the dock fits the window (${JSON.stringify(d.dock)})`);
    if (touch) check(d.kbd === 0, `${size}: no keyboard hints are visible on touch (${d.kbd})`);
    if (touch && d.chat.vis) { check(d.chat.h >= 44 && d.chat.w >= 44, `${size}: the chat key is a 44 px target`); await P.click('#bChat'); await wait(700); check(await P.evaluate(() => document.querySelector('#chat')?.dataset.open === 'true'), `${size}: the dock chat key opens the chat`); await shot(P, 'chat-key-' + size); }
    else await shot(P, 'dock-' + size);
    await P.context().close();
  }
  // the More sheet in landscape: the hand key is not clipped
  { const P = await mk('844x390', 'Анна', 'fa-pol-more'); await wait(1000); await P.click('#bMore'); await wait(700);
    const h = await P.evaluate(() => { const b = document.querySelector('#mHand'), r = b.getBoundingClientRect(), sw = b.querySelector('.swap > span:not([aria-hidden])'); return { clipped: sw.scrollWidth > sw.clientWidth + 1, right: r.right <= innerWidth, text: sw.textContent }; });
    check(!h.clipped && h.right, `844x390: the hand key label is whole ("${h.text}")`); await shot(P, 'more-land-polish'); await P.context().close(); }
  // the empty board
  for (const size of ['1280x720', '390x844', '844x390', '768x1024']) {
    const T = await mk('1280x720', 'Анна', 'fa-bd-' + size), S = await mk(size, 'Миша', 'fa-bd-' + size); await wait(1500);
    await T.click('#bMore'); await wait(400); await T.click('#mBoard'); await until(() => S.evaluate(() => !!document.querySelector('#boardCard')), 9000); await wait(1200);
    const hint = await S.evaluate(() => { const h = document.querySelector('#bdHint'); if (!h) return null; const r = h.getBoundingClientRect(); return { hidden: h.hidden, text: h.textContent, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; });
    check(hint && !hint.hidden && hint.inside, `${size}: an empty board shows its hint (${JSON.stringify(hint)})`); await shot(S, 'board-' + size);
    await T.context().close(); await S.context().close();
  }
  // the draw bar on a phone, a tablet and a landscape phone
  for (const size of touchSizes) {
    const T = await mk('1440x900', 'Анна', 'fa-dr-' + size), S = await mk(size, 'Миша', 'fa-dr-' + size); await wait(1500);
    await T.click('#bShare'); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1, 12000); await until(() => S.evaluate(() => document.querySelector('.tile.share video, .desk-plate video')?.videoWidth > 0), 9000); await kill(T); await kill(S);
    await S.evaluate(() => document.querySelector('.an-fab')?.click()); await wait(700); await shot(S, 'draw-' + size);
    const g = await S.evaluate(() => { const bar = document.querySelector('.an-bar'); if (!bar) return null; const b = bar.getBoundingClientRect(); const kids = [...bar.querySelectorAll('button')].filter((k) => k.offsetParent !== null).map((k) => k.getBoundingClientRect());
      return { in: b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1, overhang: kids.some((r) => r.right > b.right + 1 || r.left < b.left - 1 || r.bottom > b.bottom + 1 || r.top < b.top - 1), small: kids.filter((r) => r.height < 40 || r.width < 40).length, box: [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)] }; });
    check(g && g.in && !g.overhang, `${size}: the draw bar is inside the window and holds its keys (${JSON.stringify(g)})`);
    await T.context().close(); await S.context().close();
  }
  // a second share over a lesson: the question is readable
  for (const size of ['1280x720', '1440x900']) {
    const T = await mk('1440x900', 'Анна', 'fa-2s-' + size), S = await mk(size, 'Миша', 'fa-2s-' + size); await wait(1500);
    await T.click('#bShare'); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1, 12000); await kill(S); await wait(500);
    await S.click('#bShare'); await wait(900);
    const q = await S.evaluate(() => { const e = [...document.querySelectorAll('.toast')].find((x) => x.querySelector('.t-acts')); if (!e) return null; const r = e.getBoundingClientRect(), dk = document.getElementById('dock').getBoundingClientRect(); const lines = Math.round(e.querySelector('.t-body').getBoundingClientRect().height / parseFloat(getComputedStyle(e.querySelector('.t-body')).lineHeight || 20)); return { w: Math.round(r.width), h: Math.round(r.height), lines, overDock: !(r.right < dk.left || r.left > dk.right || r.bottom < dk.top || r.top > dk.bottom), text: e.querySelector('.t-body').textContent.slice(0, 80) }; });
    check(q && q.w >= 260 && !q.overDock, `${size}: the second-share question is wide enough and clear of the dock (${JSON.stringify(q)})`); await shot(S, 'second-share-' + size);
    await T.context().close(); await S.context().close();
  }
}
