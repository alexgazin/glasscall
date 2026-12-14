// SFU choreography test against the real Cloudflare API (needs CF_SFU_APP_ID / CF_SFU_APP_SECRET in env).
// The sandbox has no UDP path to Cloudflare, so media cannot flow here: we verify the room flips to SFU, sessions are created, tracks are pushed (real API calls), and the automatic fall-back to direct connections.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const MODE = process.argv[2] || 'choreo'; const PORT = 3124;
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, SFU_AT: '4' }, stdio: 'inherit' }); await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const pages = []; const errs = [];
try {
  for (const n of ['A', 'B', 'C', 'D']) {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 760 }, permissions: ['camera', 'microphone'] }); if (MODE === 'choreo') await ctx.addInitScript(() => { window.__sfuTimeout = 120000; });
    await ctx.addInitScript(() => { window.__noIdle = true; }); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(n + ': ' + e.message)); p.on('console', (m) => { if (/sfu|pull failed/i.test(m.text()) && m.type() === 'warning') errs.push(n + ' ' + m.text().slice(0, 120)); });
    await p.goto(`http://localhost:${PORT}/r/sfu-room`); await p.fill('#lobbyName', n); await p.waitForTimeout(1200); await p.click('#joinBtn'); pages.push(p); await p.waitForTimeout(MODE === 'choreo' ? 1500 : 1000);
  }
  if (MODE === 'choreo') {
    await pages[0].waitForTimeout(9000);
    for (const [i, p] of pages.entries()) {
      const r = await p.evaluate(() => { const g = window.__glass; return { sfuMode: g.S.sfuMode, session: !!g.S.sfu?.sessionId, senders: Object.keys(g.S.sfu?.senders || {}), peers: [...g.peers.values()].map((x) => ({ tracks: x.stream.getTracks().map((t) => t.kind).sort().join(','), pulled: x.pulled, info: !!x.sfuInfo })) }; });
      console.log('peer', 'ABCD'[i], JSON.stringify(r));
      check(r.sfuMode && r.session && r.senders.length === 3, `${'ABCD'[i]} is in SFU mode with a session and 3 published tracks`);
      check(r.peers.length === 3, `${'ABCD'[i]} sees the 3 others as tiles`);
    }
    await pages[0].screenshot({ path: 'shots/sfu-room.png' });
    // a peer leaves: tracks are closed via the API without errors, tile disappears
    await pages[3].dblclick('#bLeave'); await pages[0].waitForTimeout(2500);
    check((await pages[0].$$('.tile:not(.self)')).length === 2, 'peer-left removes tile in SFU mode');
  } else { // fallback: media cannot reach CF from here -> after 15 s the room must drop back to direct connections
    await pages[0].waitForTimeout(22000);
    for (const [i, p] of pages.entries()) check(await p.evaluate(() => !window.__glass.S.sfuMode), `${'ABCD'[i]} fell back to direct connections`);
    await pages[0].waitForTimeout(6000);
    check(await pages[0].evaluate(() => [...document.querySelectorAll('.tile:not(.self) video')].filter((v) => v.videoWidth > 0).length === 3), 'all 3 remote videos flow again over direct connections');
  }
} catch (e) { console.error(e); ok = false; }
console.log('errors:', [...new Set(errs)].slice(0, 6)); await b.close(); srv.kill(); console.log(ok ? 'SFU TEST OK' : 'SFU TEST FAILED'); process.exit(ok ? 0 : 1);
