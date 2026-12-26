// The group call: a copy that stays too small is asked for without the judgement of the SFU, one person at a time, and given back when our line complains. (Sfu.judge alone, in a model: no browser, no network)
import { Sfu } from '../public/sfu.js'; let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
globalThis.window ||= {};
// M: the model of the line. The SFU's estimate is stuck at 'est' kbit/s; 'line' is what the line really carries; sends = the copies each person really sends
function run({ people = 4, est = 900, line = 50000, sends = {}, want = 'f', secs = 90, change }) {
  const s = new Sfu({ peerId: 'x' }), asked = [], KB = { f: 2600, h: 1040, q: 200 }, SH = { f: 1080, h: 540, q: 270 }, ids = Array.from({ length: people }, (_, i) => 'p' + i); s.sessionId = 's';
  s.api = async (path, m, b) => { asked.push(b.tracks[0]); return { tracks: [{ mid: b.tracks[0].mid }] }; }; ids.forEach((id, i) => { s.camMid.set(id, String(i)); s.layer.set(id, want); });
  const acts = []; let t = 0, badSecs = 0; const now = () => t * 1000, M = { est, line, want };
  const got = (id) => { const has = sends[id] || 'fhq', best = (k) => ['f', 'h', 'q'].slice('fhq'.indexOf(k)).find((x) => has.includes(x)) || 'q'; return s.forced.has(id) ? best(s.layer.get(id)) : best(M.est / people > 2600 ? s.layer.get(id) : M.est / people > 1040 ? 'h' : 'q'); };
  for (t = 2; t <= secs; t += 2) { change?.(t, M, s); const g = ids.map(got), sum = g.reduce((n, k) => n + KB[k], 0), over = sum > M.line; if (over) badSecs += 2; const a = s.judge(ids.map((id, i) => ({ id, want: s.layer.get(id), got: SH[g[i]], full: 1080 })), over, now()); if (a) acts.push([t, ...a]); }
  return { s, acts, asked, badSecs, forced: s.forced.size, got: ids.map(got).join('') };
}
{ const r = run({}); check(r.got === 'ffff' && r.badSecs === 0, `the line of the owner, a room of five: everybody big (${r.got}), one after another: ${JSON.stringify(r.acts)}`); check(r.acts.length === 4 && r.acts[3][0] <= 24, 'within 24 s, four calls and no more'); check(r.acts.every((a, i) => !i || a[0] - r.acts[i - 1][0] >= 4), 'four seconds apart'); }
{ const r = run({ line: 6500, secs: 300 }); check(r.forced === 2 && /^ff/.test(r.got), `a line for two big ones: two stay (${r.got}), ${JSON.stringify(r.acts)}`); check(r.badSecs <= 24, `overfull for ${r.badSecs} s of 300, each try rarer`); }
{ const r = run({ line: 1000, secs: 300 }); check(r.forced === 0 && r.badSecs <= 24, `a weak line: all as the SFU has it (${r.got}), overfull for ${r.badSecs} s of 300`); }
{ const r = run({ sends: { p1: 'q' }, secs: 120 }); check(r.got === 'fqff' && r.acts.filter((a) => a[1] === 'force' && a[2] === 'p1').length <= 3, `somebody sends only the small one: tried rarely (${JSON.stringify(r.acts.filter((a) => a[2] === 'p1'))}), the others are big`); }
{ const r = run({ est: 1e6 }); check(!r.acts.length && r.got === 'ffff', 'the SFU does well by itself: nothing is touched'); }
{ const r = run({ want: 'q' }); check(!r.acts.length, 'small tiles, or a page in the background: nothing to do'); }
{ const r = run({ secs: 60, change: (t, M) => { if (t === 30) M.line = 3000; } }); check(r.forced <= 1, `the line gets narrow in the middle: given back one by one (${r.got}) ${JSON.stringify(r.acts)}`); }
{ const s = new Sfu({ peerId: 'x' }); s.sessionId = 's'; s.camMid.set('a', '1'); s.layer.set('a', 'q'); const seen = []; s.api = async (p, m, b) => { seen.push(b.tracks[0].simulcast); return { tracks: [{ mid: '1', errorCode: 'no' }] }; }; await s.setLayer('a', 'f'); check(s.layer.get('a') === 'q', 'a "200" that says no for the track: the old layer is remembered'); check(s.setLayer('a', 'f') === undefined && seen.length === 1, 'and not asked again at once');
  s.api = async (p, m, b) => { seen.push(b.tracks[0].simulcast); return { tracks: [{ mid: '1' }] }; }; s.forced.set('a', {}); await s.setLayer('a', 'f', true); check(seen[1].priorityOrdering === 'none' && seen[0].priorityOrdering === 'asciibetical' && seen[1].preferredRid === 'f', 'the two ways of asking'); }
console.log(bad ? 'LAYERS FAILED' : 'LAYERS OK'); process.exit(bad ? 1 : 0);
