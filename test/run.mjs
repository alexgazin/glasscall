// Runs named test suites ONE AT A TIME, each with its own time limit, and prints a PASS / FAIL / TIMEOUT line per suite. No CI, nothing in parallel (the machine is small and the suites share a camera stand-in and a browser).
//   node test/run.mjs smoke security          the named suites, in that order
//   node test/run.mjs --list                   every suite and its time limit
//   node test/run.mjs --quick                  the fast server-only and short browser suites
//   PORT=3400 node test/run.mjs signal         the suite gets PORT from the environment (and the next few ports after it)
//   TIMEOUT=300 node test/run.mjs design       one limit for every named suite, in seconds
//   RETRY=1 node test/run.mjs features         run a failed suite once more (a slow machine makes a browser suite flaky)
// Exit code 0 only if every named suite passed. Suites needing special tools (badnet: root + tc) are not in the list.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const SUITES = { // name: [file, seconds]
  smoke: ['smoke.mjs', 200], security: ['security.mjs', 240], 'swarm-fix1': ['swarm-fix1.mjs', 300], 'swarm-fix1-ui': ['swarm-fix1-ui.mjs', 300], features: ['features.mjs', 400], signal: ['signal.mjs', 580],
  resilience: ['resilience.mjs', 400], lifecycle: ['lifecycle.mjs', 400], chat: ['chat.mjs', 400], chatfiles: ['chatfiles.mjs', 500], lessonui: ['lessonui.mjs', 500], lesson2: ['lesson2.mjs', 500], annot: ['annot.mjs', 500],
  'final-b-server': ['final-b-server.mjs', 300], 'final-b-ui': ['final-b-ui.mjs', 500], design: ['design.mjs', 580], 'final2-c1-server': ['final2-c1-server.mjs', 300], 'final2-c1-ui': ['final2-c1-ui.mjs', 500],
};
const QUICK = ['security', 'final-b-server', 'final2-c1-server', 'smoke'];
const args = process.argv.slice(2);
if (args.includes('--list') || !args.length) { for (const [n, [f, s]] of Object.entries(SUITES)) console.log(n.padEnd(16), f.padEnd(24), s + ' s'); process.exit(args.length ? 0 : 2); }
const names = args.includes('--quick') ? QUICK : args.filter((a) => !a.startsWith('--'));
const bad = names.filter((n) => !SUITES[n]); if (bad.length) { console.error('unknown suite:', bad.join(', '), '(node test/run.mjs --list)'); process.exit(2); }
const override = Number(process.env.TIMEOUT) > 0 ? Number(process.env.TIMEOUT) : 0, retry = Number(process.env.RETRY) || 0;
const runOne = (name) => new Promise((resolve) => {
  const [file, secs] = SUITES[name]; const limit = (override || secs) * 1000, t0 = Date.now();
  if (!fs.existsSync(path.join(dir, file))) return resolve({ name, status: 'MISSING', ms: 0 });
  const p = spawn('node', [path.join(dir, file)], { cwd: path.dirname(dir), env: process.env, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
  p.stdout.on('data', (d) => { out += d; process.stdout.write(d); }); p.stderr.on('data', (d) => { out += d; process.stderr.write(d); });
  const timer = setTimeout(() => { p.kill('SIGKILL'); resolve({ name, status: 'TIMEOUT', ms: Date.now() - t0 }); }, limit);
  p.on('close', (code) => { clearTimeout(timer); resolve({ name, status: code === 0 ? 'PASS' : 'FAIL', ms: Date.now() - t0, fails: out.split('\n').filter((l) => /^FAIL/.test(l)) }); });
});
const results = [];
for (const n of names) {
  console.log(`\n=== ${n} ===`); let r = await runOne(n);
  for (let i = 0; i < retry && r.status !== 'PASS'; i++) { console.log(`--- ${n}: ${r.status}, trying again (${i + 1}/${retry})`); const again = await runOne(n); again.retried = i + 1; r = again; }
  results.push(r);
}
console.log('\n=== summary ===');
for (const r of results) console.log(`${r.status.padEnd(8)} ${r.name.padEnd(16)} ${(r.ms / 1000).toFixed(0).padStart(4)} s${r.retried ? ` (after ${r.retried} retry)` : ''}${r.fails?.length ? '\n         ' + r.fails.slice(0, 6).join('\n         ') : ''}`);
process.exit(results.every((r) => r.status === 'PASS') ? 0 : 1);
