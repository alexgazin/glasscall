// Runs named test suites ONE AT A TIME, each with its own time limit, and prints a PASS / FAIL / TIMEOUT line per suite. No CI, nothing in parallel (the machine is small and the suites share a camera stand-in and a browser).
//   node test/run.mjs smoke security          the named suites, in that order
//   node test/run.mjs --list                   every suite and its time limit
//   node test/run.mjs --quick                  the fast server-only and short browser suites
//   PORT=3400 node test/run.mjs signal         the suite gets PORT from the environment (and the next few ports after it)
//   TIMEOUT=300 node test/run.mjs design       one limit for every named suite, in seconds
//   RETRY=1 node test/run.mjs features         run a failed suite once more; passing on the retry is reported as FLAKY (exit code 0, listed at the end)
//   node test/run.mjs --all                    every suite except the manual ones (sfu, badnet, round, fx, fxall, groupline, groupday need extra tools or fixtures)
//   MEDIASOUP=/folder/node_modules node test/run.mjs groupline:shared    a call of four through a real group server on a shaped line: own, shared, loss, narrow or open (mediasoup is not part of the project: see the top of test/hub.mjs; without it the suite is skipped)
//   node test/run.mjs --release                everything a release needs, one after another (npm run release): the models, the server, direct calls, the group on its stand-in, the bad network. About half an hour. Exit code 3: nothing failed, but
//                                              something was left out (it says what and why); ALLOW_SKIP=1 accepts that. --release sfu:move room = only these of it. WRAP="flock /tmp/lock" goes before every suite (a machine shared with other runs)
//   LOAD_SCALE=2 node test/run.mjs signal      multiply every time limit (a slow or loaded machine)
// Exit code 0 only if every named suite passed. Suites needing special tools (badnet: root + tc) are not in the list.
import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const SUITES = { // name: [file, seconds, flag]  (flag 'manual': needs special tools or a fixture, never in --all)
  smoke: ['smoke.mjs', 200], security: ['security.mjs', 240], 'swarm-fix1': ['swarm-fix1.mjs', 300], 'swarm-fix1-ui': ['swarm-fix1-ui.mjs', 300], 'swarm-fix2': ['swarm-fix2.mjs', 400], 'swarm-fix3': ['swarm-fix3.mjs', 400],
  features: ['features.mjs', 400], signal: ['signal.mjs', 580], resilience: ['resilience.mjs', 400], lifecycle: ['lifecycle.mjs', 400], chat: ['chat.mjs', 400], chatfiles: ['chatfiles.mjs', 500],
  lessonui: ['lessonui.mjs', 500], lesson2: ['lesson2.mjs', 500], annot: ['annot.mjs', 500], 'annot-races': ['annot-races.mjs', 300], 'annot-touch': ['annot-touch.mjs', 300], 'annot-view': ['annot-view.mjs', 300],
  text: ['text.mjs', 400], 'text-phone': ['text-phone.mjs', 400], 'text-server': ['text-server.mjs', 200], dualshare: ['dualshare.mjs', 580], media: ['media.mjs', 580], layoutfit: ['layoutfit.mjs', 300],
  'phone-stage': ['phone-stage.mjs', 400], pagechange: ['pagechange.mjs', 300], marksmap: ['marksmap.mjs', 300], teacherhints: ['teacherhints.mjs', 300], zoom: ['zoom.mjs', 300], facetime: ['facetime.mjs', 300], idle: ['idle.mjs', 300], motion: ['motion.mjs', 500],
  'final-a': ['final-a.mjs', 400], 'final-a-polish': ['final-a-polish.mjs', 300], 'final-b-server': ['final-b-server.mjs', 300], 'final-b-ui': ['final-b-ui.mjs', 500], design: ['design.mjs', 900],
  'final2-c1-server': ['final2-c1-server.mjs', 300], 'final2-c1-ui': ['final2-c1-ui.mjs', 500], 'final2-c2': ['final2-c2.mjs', 500], 'final2-c2-perf': ['final2-c2-perf.mjs', 500],
  f1: ['f1.mjs', 500], 'f2-server': ['f2-server.mjs', 200], f2: ['f2.mjs', 590], 'f3-server': ['f3-server.mjs', 200], f3: ['f3.mjs', 900], 'f4-server': ['f4-server.mjs', 200], f4: ['f4.mjs', 590], 'f5-server': ['f5-server.mjs', 200], f5: ['f5.mjs', 590], f6: ['f6.mjs', 400], 'f7-server': ['f7-server.mjs', 200], f7: ['f7.mjs', 590], f8: ['f8.mjs', 900], art: ['art.mjs', 300],
  chatnet: ['chatnet.mjs', 300], rooms: ['rooms.mjs', 200], moved: ['moved.mjs', 200], heat: ['heat.mjs', 400], link: ['link.mjs', 160], restart: ['restart.mjs', 110], qp: ['qp.mjs', 300], ladder: ['ladder.mjs', 60], cases: ['cases.mjs', 60], designlint: ['designlint.mjs', 60], room: ['room.mjs', 90], bgvoice: ['bgvoice.mjs', 90], lobbymic: ['lobbymic.mjs', 110], layers: ['layers.mjs', 20], voice: ['voice.mjs', 90], voicewatch: ['voicewatch.mjs', 30], engine: ['engine.mjs', 60], device: ['device.mjs', 60], lessonnet: ['lessonnet.mjs', 200],
  people: ['people.mjs', 300], pip: ['pip.mjs', 90], calllog: ['calllog.mjs', 110], ending: ['ending.mjs', 100], shareno: ['shareno.mjs', 100], encoder: ['encoder.mjs', 110], filmshare: ['filmshare.mjs', 100], sfu: ['sfu.mjs', 400, 'manual'], badnet: ['badnet.mjs', 580, 'manual'], round: ['round.mjs', 330, 'manual'], fx: ['fx.mjs', 580, 'manual'], fxall: ['fxall.mjs', 580, 'manual'], groupline: ['groupline.mjs', 300, 'manual'], groupday: ['groupday.mjs', 580, 'manual'],
};
const QUICK = ['designlint', 'engine', 'voicewatch', 'device', 'cases', 'room', 'ladder', 'layers', 'security', 'final-b-server', 'final2-c1-server', 'text-server', 'f2-server', 'f3-server', 'f4-server', 'f5-server', 'f7-server', 'rooms', 'lessonnet', 'swarm-fix1', 'smoke']; // (server-only suites and the short smoke: what `npm test` runs)
// name:part = the suite with that argument. What a release changes most often breaks first in the cheap ones, so they come first
const RELEASE = ['designlint', 'engine', 'voicewatch', 'voice', 'device', 'cases', 'room', 'ladder', 'layers', 'security', 'final-b-server', 'final2-c1-server', 'text-server', 'f2-server', 'f3-server', 'f4-server', 'f5-server', 'f7-server', 'rooms', 'lessonnet', 'swarm-fix1', 'smoke', 'qp', 'heat', 'link', 'restart', 'bgvoice', 'pip', 'calllog', 'ending', 'shareno', 'lobbymic', 'resilience', 'dualshare', 'sfu:local', 'sfu:move', 'sfu:fallback', 'media', 'badnet'];
const NEVER = ['the real group server and the real relay (they need the keys of the live site): a call of four there, by hand', 'real phones: an iPhone and an Android, by hand', 'fx, fxall (they need pictures of faces that are not in the project): only after a change of the effects']; // (no program here can do these: said at the end of every release run, so that nobody takes green for everything)
const REST = 'the suites of the pages, the chat, the lesson and the games, whenever something there has changed (npm run test:all has them): ' + Object.keys(SUITES).filter((n) => SUITES[n][2] !== 'manual' && !RELEASE.includes(n)).join(', ');
const args = process.argv.slice(2);
if (args.includes('--list') || !args.length) { for (const [n, [f, s, fl]] of Object.entries(SUITES)) console.log(n.padEnd(18), f.padEnd(24), (s + ' s').padEnd(7), (QUICK.includes(n) ? 'quick ' : '') + (fl || '')); process.exit(args.length ? 0 : 2); }
const release = args.includes('--release'), some = args.filter((a) => !a.startsWith('--')), names = release ? (some.length ? some : RELEASE) : args.includes('--quick') ? QUICK : args.includes('--all') ? Object.keys(SUITES).filter((n) => SUITES[n][2] !== 'manual') : args.filter((a) => !a.startsWith('--'));
const bad = names.filter((n) => !SUITES[n.split(':')[0]]); if (bad.length) { console.error('unknown suite:', bad.join(', '), '(node test/run.mjs --list)'); process.exit(2); }
const override = Number(process.env.TIMEOUT) > 0 ? Number(process.env.TIMEOUT) : 0, retry = Number(process.env.RETRY) || 0;
const BASE = Number(process.env.PORT) || 3600, LOAD = Math.max(1, Math.min(3, Number(process.env.LOAD_SCALE) || 1)); // every suite gets its own port block (BASE + 10 * its place in the list), so a server left behind by an earlier run cannot answer for a new one
const runOne = (name) => new Promise((resolve) => {
  const [key, part] = name.split(':'), [file, secs] = SUITES[key], [cmd, ...pre] = [...(process.env.WRAP || '').split(' ').filter(Boolean), 'node']; const limit = (override || secs) * 1000 * LOAD, t0 = Date.now(), at = BASE + 10 * (Object.keys(SUITES).indexOf(key) + 1), port = [4190, 5060, 6000, 10080].includes(at) ? at + 5 : at; /* (ports that Chromium refuses to open: 'heat' had one of them) */
  if (!fs.existsSync(path.join(dir, file))) return resolve({ name, status: 'MISSING', ms: 0 });
  const p = spawn(cmd, [...pre, path.join(dir, file), ...(part ? [part] : [])], { cwd: path.dirname(dir), env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'], detached: true }); let out = ''; const killAll = () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { try { p.kill('SIGKILL'); } catch {} } }; // (the whole process group: the suite's own server and browser go too)
  const stop = () => { killAll(); if (/tc qdisc add/.test(fs.readFileSync(path.join(dir, file), 'utf8'))) unshape(); }; running = stop; p.stdout.on('data', (d) => { if (!out) arm(0); out += d; process.stdout.write(d); }); p.stderr.on('data', (d) => { out += d; process.stderr.write(d); });
  let timer = 0; const arm = (more) => { clearTimeout(timer); timer = setTimeout(() => { stop(); resolve({ name, status: 'TIMEOUT', ms: Date.now() - t0, fails: out.split('\n').filter((l) => /^FAIL/.test(l)) }); }, limit + more); }; arm(process.env.WRAP ? 3600000 : 0); // (with WRAP it may wait long for its turn: its own time starts with its first line)
  p.on('close', (code) => { clearTimeout(timer); killAll(); resolve({ name, status: code === 0 ? 'PASS' : 'FAIL', skips: out.split('\n').filter((l) => /^SKIP/.test(l)), ms: Date.now() - t0, fails: out.split('\n').filter((l) => /^FAIL/.test(l)) }); });
});
const unshape = () => { for (const c of ['tc qdisc del dev lo root', "iptables -S INPUT | grep -- '-i lo -p udp.*statistic' | sed 's/^-A/iptables -D/' | sh"]) try { execSync(c, { stdio: 'ignore' }); } catch {} }; // (a suite that was killed in the middle of its bad network would leave this machine with it, and every suite after it would fail)
let running = null; for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { running?.(); console.log('\nstopped'); process.exit(130); }); // (stopped by hand: neither the suite nor its bad network stays behind)
const results = [], began = Date.now();
for (const n of names) {
  console.log(`\n=== ${n} ===`); let r = await runOne(n);
  for (let i = 0; i < retry && r.status !== 'PASS'; i++) { console.log(`--- ${n}: ${r.status}, trying again (${i + 1}/${retry})`); const again = await runOne(n); again.retried = i + 1; r = again; if (r.status === 'PASS') r.status = 'FLAKY'; } // FLAKY: failed once, passed on the retry (counts as a pass, but is listed)
  results.push(r);
}
console.log('\n=== summary ===');
for (const r of results) console.log(`${r.status.padEnd(8)} ${r.name.padEnd(16)} ${(r.ms / 1000).toFixed(0).padStart(4)} s${r.retried ? ` (after ${r.retried} retry)` : ''}${r.fails?.length ? '\n         ' + r.fails.slice(0, 6).join('\n         ') : ''}${r.skips?.length ? '\n         ' + r.skips.join('\n         ') : ''}`);
if (results.some((r) => r.status === 'FLAKY')) console.log('\nflaky (passed only on a retry): ' + results.filter((r) => r.status === 'FLAKY').map((r) => r.name).join(', '));
const green = results.every((r) => r.status === 'PASS' || r.status === 'FLAKY');
if (!release) process.exit(green ? 0 : 1);
const left = [...results.flatMap((r) => (r.skips || []).map((x) => `${r.name}: ${x.replace(/^SKIP:?\s*/, '')}`)), ...(RELEASE.some((n) => !names.includes(n)) ? ['not asked for: ' + RELEASE.filter((n) => !names.includes(n)).join(', ')] : [])], mins = (Date.now() - began) / 60000;
console.log(`\n${results.length} suites in ${mins.toFixed(1)} minutes.` + (left.length ? '\nLEFT OUT:\n  ' + left.join('\n  ') : '') + '\nNever part of this, still to be done by hand:\n  ' + [...NEVER, REST].join('\n  '));
const code = !green ? 1 : left.length && !process.env.ALLOW_SKIP ? 3 : 0; console.log(code === 1 ? 'RELEASE: NO, something failed' : code === 3 ? 'RELEASE: NOT YET, nothing failed but not everything was checked (ALLOW_SKIP=1 accepts that)' : left.length ? 'RELEASE: YES, with the parts above left out' : 'RELEASE: YES'); process.exit(code);
