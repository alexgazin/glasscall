// Bad-network test: two browsers in a 1:1 call, then the UDP path is squeezed (rate limit + random loss) and released.
// Checks that the picture stays FLUID on a weak link (resolution steps down instead of 1080p at a few fps) and climbs back afterwards.
// Needs root + iproute2 (tc htb) + iptables; prints SKIP when the kernel cannot shape loopback traffic.
//   node test/badnet.mjs            -> assert the adaptive behaviour
//   node test/badnet.mjs observe    -> only print the timeline (no assertions)
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const MODE = process.argv[2] || 'assert';
const RATE = process.env.RATE || '900kbit'; // both directions share it: ~450 kbit/s each
const LOSS = Number(process.env.LOSS || 0.03);
const QUALITY = process.env.QUALITY || ''; // preset to test (saver | balanced | max | ultra); MOBILE=1 pretends to be a phone (lower bitrate ceilings)
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const PORT = +process.env.PORT || 3117; const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const shape = {
  on() {
    sh('tc qdisc add dev lo root handle 1: htb default 10 r2q 1000'); sh('tc class add dev lo parent 1: classid 1:10 htb rate 10gbit');
    sh(`tc class add dev lo parent 1: classid 1:20 htb rate ${RATE} ceil ${RATE}`); sh('tc qdisc add dev lo parent 1:20 handle 20: pfifo limit 60');
    sh('tc filter add dev lo protocol ip parent 1: prio 1 u32 match ip protocol 17 0xff flowid 1:20');
    if (LOSS > 0) sh(`iptables -I INPUT -i lo -p udp -m statistic --mode random --probability ${LOSS} -j DROP`);
  },
  off() { try { sh('tc qdisc del dev lo root'); } catch {} try { if (LOSS > 0) sh(`iptables -D INPUT -i lo -p udp -m statistic --mode random --probability ${LOSS} -j DROP`); } catch {} },
};
try { shape.on(); shape.off(); } catch (e) { shape.off(); console.log('SKIP: cannot shape loopback traffic here (' + String(e.message).split('\n')[0] + ')'); process.exit(0); }

const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const fail = (m) => { ok = false; console.error('FAIL:', m); };
const probe = (page) => page.evaluate(async () => {
  const p = [...window.__glass.peers.values()][0]; if (!p?.pc) return null; const rep = await p.pc.getStats(); const o = {};
  rep.forEach((r) => {
    if (r.type === 'outbound-rtp' && r.kind === 'video' && r.mid !== '3') o.out = r; if (r.type === 'inbound-rtp' && r.kind === 'video' && r.mid !== '3') o.in = r; // (mid 3 = the screen's own line, idle here)
    if (r.type === 'remote-inbound-rtp' && r.kind === 'video') o.rin = r; if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') o.pair = r;
  });
  const enc = p.vSender?.getParameters(); const e0 = enc?.encodings?.[0] || {};
  return { t: performance.now(), sentB: o.out?.bytesSent || 0, h: o.out?.frameHeight || 0, fps: Math.round(o.out?.framesPerSecond || 0), why: o.out?.qualityLimitationReason || '', target: Math.round((o.out?.targetBitrate || 0) / 1000),
    avail: Math.round((o.pair?.availableOutgoingBitrate || 0) / 1000), lost: o.rin?.fractionLost ?? null, rtt: o.rin?.roundTripTime ?? null,
    rh: o.in?.frameHeight || 0, rfps: Math.round(o.in?.framesPerSecond || 0), freezes: o.in?.freezeCount || 0, frozen: o.in?.totalFreezesDuration || 0, decoded: o.in?.framesDecoded || 0,
    scale: e0.scaleResolutionDownBy || 1, maxBr: Math.round((e0.maxBitrate || 0) / 1000), maxFps: e0.maxFramerate || 0, deg: enc?.degradationPreference || '', net: window.__glass.net?.(p.id) || null };
});
const timeline = [];
async function watch(a, b, label, secs) {
  let prev = null;
  for (let i = 0; i < secs / 2; i++) {
    await new Promise((r) => setTimeout(r, 2000)); const s = await probe(a), r = await probe(b); if (!s || !r) continue;
    const kbps = prev ? Math.round(((s.sentB - prev.sentB) * 8) / (s.t - prev.t)) : 0; const dFrames = prev ? r.decoded - prev.decoded : 0; prev = { ...s, decoded: r.decoded };
    const row = { label, sendH: s.h, sendFps: s.fps, kbps, target: s.target, avail: s.avail, why: s.why, scale: s.scale, maxBr: s.maxBr, lost: s.lost, rtt: s.rtt, recvH: r.rh, recvFps: r.rfps, decFps: +(dFrames / 2).toFixed(1), freezes: r.freezes, frozen: +r.frozen.toFixed(1), net: s.net };
    timeline.push(row); console.log(JSON.stringify(row));
  }
}
try {
  const mk = async (name) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['camera', 'microphone'], ...(process.env.MOBILE ? { userAgent: MOBILE_UA } : {}) });
    await ctx.addInitScript((q) => { window.__noIdle = window.__robot = true; if (q) localStorage.setItem('gc-quality', q); }, QUALITY);
    const page = await ctx.newPage(); page.on('pageerror', (e) => fail('pageerror ' + e.message));
    await page.goto(`http://localhost:${PORT}/r/badnet-room`); await page.fill('#lobbyName', name); return page;
  };
  const a = await mk('Alex'), b = await mk('Dima');
  await a.click('#joinBtn'); await new Promise((r) => setTimeout(r, 600)); await b.click('#joinBtn');
  const [T1, T2, T3] = (process.env.PHASES || '14,40,44').split(',').map(Number);
  await watch(a, b, 'clean', T1);
  shape.on(); console.log(`--- squeezed: ${RATE} shared, loss ${LOSS * 100}% ---`);
  await watch(a, b, 'bad', T2);
  shape.off(); console.log('--- released ---');
  await watch(a, b, 'recover', T3);
  if (MODE !== 'observe') {
    const of = (l) => timeline.filter((r) => r.label === l); const clean = of('clean'), bad = of('bad').slice(-8), rec = of('recover').slice(-4);
    const med = (xs) => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)] ?? 0;
    const cleanH = med(clean.slice(-3).map((r) => r.sendH)); if (cleanH < (QUALITY === 'saver' ? 500 : 700)) fail(`clean link should send HD, got ${cleanH}p`);
    if (clean.some((r) => r.net?.low)) fail('clean link was treated as weak');
    for (const [n, pg] of [['caller', a], ['answerer', b]]) if (!(await probe(pg))?.net) fail(`adaptation is not running on the ${n} side`);
    const badFps = med(bad.map((r) => r.decFps)), badH = med(bad.map((r) => r.sendH));
    if (badFps < 14) fail(`weak link: picture is not fluid (${badFps} fps decoded, ${badH}p)`);
    if (badH >= cleanH && !QUALITY) fail(`weak link: resolution did not step down (${badH}p)`); // a preset that is already small may simply fit
    const frozenBad = of('bad').at(-1).frozen - of('bad')[3].frozen; if (frozenBad > 6) fail(`weak link: ${frozenBad.toFixed(1)} s of freezes after adapting`);
    const recH = med(rec.map((r) => r.sendH)); if (recH < cleanH) fail(`did not climb back after the link recovered (${recH}p vs ${cleanH}p)`);
    if (rec.at(-1).net?.low) fail('still flagged as a weak link after recovery');
    console.log(`clean ${cleanH}p · weak ${badH}p @ ${badFps} fps · recovered ${recH}p`);
  }
} catch (e) { fail(e.stack || e.message); } finally { shape.off(); await browser.close(); srv.kill(); }
console.log(ok ? 'BADNET OK' : 'BADNET FAILED'); process.exit(ok ? 0 : 1);
