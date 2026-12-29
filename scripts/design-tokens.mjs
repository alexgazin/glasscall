#!/usr/bin/env node
// Puts the tokens of DESIGN.md (section 2) in the place of numbers in public/*.css. May be run again on any later state of the files: what is done is left alone.
//   node scripts/design-tokens.mjs                 shows what would change and what stays for a person, writes nothing
//   node scripts/design-tokens.mjs --write         writes the files; the marks /* own: … */ it sets itself are added to scripts/design-lint.json
//   ... --report=/folder/file.txt                  the whole list into a file instead of the screen
// One number always becomes the same token, whatever part it stands in: that way things that stood on one vertical still stand on one, and a margin of -28px still takes back a padding of 28px.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { SCALE, SPACE, RADIUS, HEIGHT, parseCss, lineOf, lengths, splitTop, fontSize, isToken, load, lintProject, readList, writeList } from './design-lint.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), WRITE = args.includes('--write'), REPORT = args.find((a) => a.startsWith('--report='))?.slice(9);
const odd = args.filter((a) => a !== '--write' && !a.startsWith('--report=')); if (odd.length) { console.error(`Не знаю ${odd.join(' ')}. Есть: --write, --report=файл`); process.exit(1); }
const TOUCH = '@media (hover:none) and (pointer:coarse)', PHONE = '@media (max-width:699.98px)', LOW = '@media (max-height:480px) and (min-width:480px) and (orientation:landscape)';

// ───────── the windows a value is looked at in
const WINDOWS = [[320, 568, 1], [360, 740, 1], [390, 844, 1], [430, 932, 1], [667, 375, 1], [844, 390, 1], [820, 1180, 1], [1180, 820, 1], [760, 900, 0], [1280, 800, 0], [1440, 900, 0], [1920, 1080, 0]].map(([w, h, touch]) => ({ w, h, touch }));
const media = (q, v) => splitTop(q.replace(/^@media\s*/i, ''), /,/).some((one) => one.text.split(/\band\b/).every((c) => { const m = /\(\s*(min|max)-(width|height)\s*:\s*([\d.]+)px\s*\)/.exec(c); if (m) { const x = m[2] === 'width' ? v.w : v.h; return m[1] === 'min' ? x >= m[3] : x <= m[3]; }
  if (/orientation\s*:\s*portrait/.test(c)) return v.h >= v.w; if (/orientation\s*:\s*landscape/.test(c)) return v.w > v.h; if (/hover\s*:\s*none|pointer\s*:\s*coarse/.test(c)) return !!v.touch; if (/hover\s*:\s*hover|pointer\s*:\s*fine/.test(c)) return !v.touch; if (/prefers-|forced|display-mode/.test(c)) return true; return true; }));
const chain = (node) => { const out = []; for (let q = node; q && q.type !== 'root'; q = q.parent) if (q.type === 'at') out.unshift(q.pre); return out; };
const windowsOf = (node) => { const c = chain(node).filter((x) => /^@media/i.test(x)), w = WINDOWS.filter((v) => c.every((q) => media(q, v))); return w.length ? w : null; };

// ───────── the sum of a value in a window: clamp, min, max, calc, var, env
function px(expr, v, tokens) {
  const s = expr; let i = 0; const ws = () => { while (/\s/.test(s[i] || '')) i++; };
  const sum = () => { let a = mul(); for (;;) { ws(); const c = s[i]; if (c !== '+' && c !== '-') return a; i++; const b = mul(); a = c === '+' ? a + b : a - b; } };
  const mul = () => { let a = one(); for (;;) { ws(); const c = s[i]; if (c !== '*' && c !== '/') return a; i++; const b = one(); a = c === '*' ? a * b : a / b; } };
  const one = () => { ws(); const n = /^[+-]?(?:\d+\.?\d*|\.\d+)([a-z%]*)/i.exec(s.slice(i)); if (n) { i += n[0].length; const x = parseFloat(n[0]), u = n[1].toLowerCase(); return u === '' || u === 'px' ? x : u === 'rem' ? x * 16 : /^[dsl]?vw$/.test(u) ? x * v.w / 100 : /^[dsl]?vh$/.test(u) ? x * v.h / 100 : u === 'vmin' ? x * Math.min(v.w, v.h) / 100 : NaN; }
    const f = /^(-?)([a-z-]*)\(/i.exec(s.slice(i)); if (!f) { i = s.length; return NaN; } i += f[0].length; const name = f[2].toLowerCase();
    if (name === 'var') { const m = /^\s*(--[\w-]+)\s*/.exec(s.slice(i)); i += m[0].length; let back = NaN; if (s[i] === ',') { i++; back = sum(); } ws(); i++; const t = tokens(m[1], v); return Number.isNaN(t) ? back : t; }
    if (name === 'env') { while (s[i] !== ')' && i < s.length) i++; i++; return 0; }
    const a = [sum()]; ws(); while (s[i] === ',') { i++; a.push(sum()); ws(); } i++; const r = name === 'min' ? Math.min(...a) : name === 'max' ? Math.max(...a) : name === 'clamp' ? Math.max(a[0], Math.min(a[1], a[2])) : a[0]; return f[1] ? -r : r; };
  const r = sum(); ws(); return i < s.length ? NaN : r;
}

// ───────── 1. the block: every token once, taken from where the page has it today (the later one in the cascade is what people see)
const p = load(root), S = parseCss(p.text['styles.css']), edgeOn = !!p.ctx.design?.has('--cut-e');
const rem = (n) => String(n / 16).replace(/^0/, '') + 'rem', base = new Map(), beside = [], edits = Object.fromEntries(Object.keys(p.sheets).map((f) => [f, []])), took = new Set();
const GONE = /^--(?:r-(?:\d+|pill)|s-128|t-16)$/, MIRROR = /^--cut(?:-[a-z]+)?-(?:r|bl|br)$/;
for (const [f, sheet] of Object.entries(p.sheets)) for (const d of sheet.decls) { if (!isToken(d.prop) || d.prop === '--cut-r') { if (d.prop === '--cut-r') took.add(d); continue; } took.add(d); if (GONE.test(d.prop) || MIRROR.test(d.prop)) continue;
  const c = chain(d.parent), sel = d.parent.pre, value = d.value.trim(); if (!c.length && sel === ':root') { base.set(d.prop, value); for (let i = beside.length; i--;) if (beside[i].sel === ':root' && beside[i].prop === d.prop) beside.splice(i, 1); continue; }
  const same = beside.find((b) => b.sel === sel && b.prop === d.prop && b.c.join() === c.join()); if (same) same.value = value; else beside.push({ c, sel, prop: d.prop, value }); }
const put = (n, v) => { if (!base.has(n)) base.set(n, v); }, also = (at, n, v) => { if (!beside.some((b) => b.sel === ':root' && b.prop === n && b.c[0] === at)) beside.unshift({ c: [at], sel: ':root', prop: n, value: v }); }, fresh = (n) => !base.has(n);
for (const [n, v] of Object.entries(SCALE.space)) base.set(n, v + 'px'); for (const [n, v] of Object.entries(SCALE.font)) base.set(n, rem(v)); for (const [n, v] of [...Object.entries(SCALE.height), ...Object.entries(SCALE.icon)]) base.set(n, v + 'px');
// words of the screen: large where there is room, never wider than a phone, lower on a phone that lies on its side
for (const [n, wide, phone, low] of [['--d-xl', 'clamp(3.25rem,6.7vw,6rem)', 'min(13.4vw,4rem)', '2.75rem'], ['--d-l', 'clamp(2.5rem,5.2vw,4.5rem)', 'min(11.6vw,3.25rem)', '2.5rem'], ['--d-m', 'clamp(2.25rem,4vw,3.75rem)', 'min(9.8vw,2.75rem)', '2rem'], ['--d-s', 'clamp(1.75rem,2.7vw,2.625rem)', 'min(7vw,1.75rem)', '1.625rem']]) if (fresh(n)) { also(LOW, n, low); also(PHONE, n, phone); put(n, wide); }
also(TOUCH, '--t-15', '1rem'); also(TOUCH, '--h-s', '44px'); // (a field with smaller letters makes an iPhone enlarge the page; a finger needs 44)
put('--cut-0', '0'); put('--cut-xs', '7px 2px 2px 2px'); put('--cut-s', '13px 4px 4px 4px'); put('--cut', '20px 5px 5px 5px'); put('--cut-m', '32px 6px 6px 6px'); put('--cut-p', '40px 0 0 0'); put('--cut-l', 'clamp(34px,4.4vw,60px) 0 0 0'); put('--round', '999px'); if (edgeOn) { put('--cut-es', '18px 0 0 0'); put('--cut-e', '28px 0 0 0'); }
const mirror = (v) => { const [a, b = a, c = a, d = b] = splitTop(v).map((x) => x.text); return [b, a, d, c].join(' '); }, corner = (v, w) => { const a = splitTop(v)[0].text; return w === 'bl' ? `0 0 0 ${a}` : `0 0 ${a} 0`; };
const EDGE = ['--cut-es', '--cut-e'].filter((n) => base.has(n)), withMirror = (list) => list.flatMap(([n, v]) => (/^--cut(?!-0)/.test(n) ? [[n, v], [n + '-r', mirror(v)], ...(EDGE.includes(n) ? [[n + '-bl', corner(v, 'bl')], [n + '-br', corner(v, 'br')]] : [])] : [[n, v]]));
const group = (re) => { const l = withMirror([...base].filter(([n]) => re.test(n))); const k = Object.values(SCALE).flatMap((t) => Object.keys(t)); return l.sort(([a], [b]) => (k.includes(a) && k.includes(b) ? k.indexOf(a) - k.indexOf(b) : 0)); }, say = (l) => l.map(([n, v]) => `${n}:${v};`).join(' ');
const order = ['--cut-0', '--cut-xs', '--cut-s', '--cut', '--cut-m', '--cut-p', '--cut-l', ...EDGE, '--round'], cuts = withMirror(order.map((n) => [n, base.get(n)]));
let block = `/*==TOKENS==*/
/* The one place where a measure of the layout is a number. What each step is for: DESIGN.md, section 2. The steps are written by scripts/design-tokens.mjs, the watch over them is scripts/design-lint.mjs. */
:root{
  /* space: small inside, large outside */
  ${say(group(/^--s-/))}
  --gutter:${base.get('--gutter') || 'clamp(24px,4vw,72px)'};
  /* corners: one large corner of a sheet, the others almost square; -r is the same from the other side */
  ${say(cuts)}
  /* letters */
  ${say(group(/^--t-/))}
  ${say(['--d-s', '--d-m', '--d-l', '--d-xl'].map((n) => [n, base.get(n)]))}   /* words of the screen: they grow with the window */
  /* parts: keys, fields, rows; signs */
  ${say(group(/^--h-/))} ${say(group(/^--ic-/))}
  ${say([...base].filter(([n]) => /^--dock-/.test(n)))}   /* (--dock-t is what the slab adds above a home bar) */
  ${say([...base].filter(([n]) => /^--safe-/.test(n)))}
}
`;
{ const at = []; for (const b of beside) { const k = b.c.join('\n') + '\n\n' + b.sel; let i = at.findLastIndex((g) => g.k === k); if (i >= 0 && at.slice(i + 1).some((g) => g.list.some(([n]) => n === b.prop))) i = -1; if (i < 0) i = at.push({ k, c: b.c, sel: b.sel, list: [] }) - 1; at[i].list.push([b.prop, b.value]); } for (const { c, sel, list } of at) /* (what is said later about the same token stays later) */ block += c.map((x) => x + '{ ').join('') + `${sel}{${say(withMirror(list)).replace(/;$/, '').replace(/; --/g, ';--')}}` + ' }'.repeat(c.length) + '\n'; }
block += '/*==/TOKENS==*/';
const LAYERS = new Map([...base].map(([n, v]) => [n, [{ c: [], v }]])); for (const b of beside) if (b.sel === ':root' && b.c.every((x) => /^@media/.test(x)) && !/display-mode/.test(b.c.join())) LAYERS.get(b.prop)?.push({ c: b.c, v: b.value });
const tokenPx = (n, v) => { const l = LAYERS.get(n); if (!l) return NaN; let r = NaN; for (const x of l) if (x.c.every((q) => media(q, v))) r = px(x.v, v, tokenPx); return r; };

// ───────── 2. declarations nobody sees any more: the same parts, the same condition, a later word of at least the same weight
const cover = (a, b) => a === b || (/^(?:padding|margin)-/.test(b) && b.startsWith(a + '-')) || (a === 'font' && /^(?:font-size|line-height)$/.test(b)) || (a === 'gap' && /^(?:row|column)-gap$/.test(b));
const expand = (s) => { const m = /:is\(((?:[^()]|\([^()]*\))*)\)/.exec(s); if (!m) return [s]; return splitTop(m[1], /,/).flatMap((x) => expand(s.slice(0, m.index) + x.text + s.slice(m.index + m[0].length))).slice(0, 80); };
const weight = (s) => { let t = s.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, ''); const a = (t.match(/#[\w-]+/g) || []).length; t = t.replace(/#[\w-]+/g, ''); const b = (t.match(/\.[\w-]+|\[[^\]]*\]|:(?!not|is|has|:)[\w-]+/g) || []).length; t = t.replace(/\.[\w-]+|\[[^\]]*\]|::?[\w-]+/g, ' '); return a * 1e4 + b * 100 + (t.match(/[a-z][\w-]*/gi) || []).length; };
const dead = [], visible = new Map(); // visible: the windows in which a declaration is not overridden by a later one for the same parts
for (const [f, sheet] of Object.entries(p.sheets)) { const line = lineOf(p.text[f]), last = new Map(), all = sheet.decls.filter((d) => d.parent.type === 'rule' && !d.prop.startsWith('--') && (SPACE.test(d.prop) || RADIUS.test(d.prop) || HEIGHT.test(d.prop) || /^font(?:-size)?$/.test(d.prop)));
  for (const d of all) for (const one of splitTop(d.parent.pre, /,/)) for (const s of expand(one.text)) { const k = s.replace(/:not\(#x\)/g, '').replace(/\s+/g, ' '); if (!last.has(k)) last.set(k, []); last.get(k).push({ d, w: weight(s), c: chain(d.parent).join('|'), i: /!important/.test(d.value) }); }
  for (const d of all) { const c = chain(d.parent).join('|'), imp = /!important/.test(d.value), later = splitTop(d.parent.pre, /,/).flatMap((o) => expand(o.text)).map((s) => (last.get(s.replace(/:not\(#x\)/g, '').replace(/\s+/g, ' ')) || []).filter((o) => o.d.start > d.start && cover(o.d.prop, d.prop) && (o.i || !imp) && o.w >= weight(s)));
    if (later.every((l) => l.some((o) => o.c === c || o.c === ''))) { dead.push({ d, at: `public/${f}:${line(d.start)}`, what: `${d.parent.pre.replace(/\s+/g, ' ').slice(0, 70)} { ${d.prop} }` }); continue; }
    if (/^font/.test(d.prop)) { const w = (windowsOf(d.parent) || WINDOWS).filter((v) => !later.every((l) => l.some((o) => { const q = chain(o.d.parent); return q.every((x) => /^@media/i.test(x)) && q.every((x) => media(x, v) && !/prefers|forced|display-mode/.test(x)); }))); if (w.length) visible.set(d, w); } } }
const deadSet = new Set(dead.map((x) => x.d));

// ───────── 3. numbers to tokens
const person = [], big = [], count = {}; let now = null; { const add = big.push.bind(big); big.push = (x) => (now && deadSet.has(now) ? 0 : add(x)); } const did = (k) => (count[k] = (count[k] || 0) + 1);
const STEPS = Object.entries(SCALE.space), ROOM = { 44: '--h-m', 52: '--h-l', 60: '--h-xl' }; // (a distance of exactly 44, 52 or 60 keeps room for a key of that height: the same number, no change)
const step = (n) => { const a = Math.abs(n), hit = STEPS.find(([, v]) => v === a); if (hit) return { t: `var(${hit[0]})`, v: a }; if (ROOM[a]) return { t: `var(${ROOM[a]})`, v: a };
  if (a > 96) { const more = STEPS.find(([, v]) => v === a - 96); return more ? { t: `calc(var(--s-96) + var(${more[0]}))`, v: a, made: true } : null; }
  const up = STEPS.find(([, v]) => v > a), down = STEPS.filter(([, v]) => v < a).at(-1), tie = up[1] - a === a - down[1], [name, v] = tie ? (a >= 16 || a < 2 ? up : down) : up[1] - a < a - down[1] ? up : down; return Math.abs(v - a) > Math.max(4, a * 0.1) ? null : { t: `var(${name})`, v }; }; // between two steps: inside a part (under 16) the smaller, between parts the larger
const HEIGHTS = Object.entries(SCALE.height);
const tall = (n, sel, node) => { const c = chain(node), low = /max-height|max-width:\s*[1-4]\d\d(?!\d)/.test(c.join()), touch = /hover:\s*none/.test(c.join()); const hit = HEIGHTS.find(([, v]) => v === n && !(v === 36 && low)); if (hit) return hit; if (n < 30 || n > 68) return null; if (n < 40) return low && !/hover:\s*hover/.test(c.join()) ? null : HEIGHTS[0];
  if (n === 40) return !touch && /(?:\.|#)(?:an-|dk-|bd-|bk-|zs-|desk)/.test(sel) ? HEIGHTS[0] : HEIGHTS[1]; const near = HEIGHTS.reduce((a, b) => (Math.abs(b[1] - n) < Math.abs(a[1] - n) ? b : a)); return near; }; // (40: dense tools of the lesson by mouse 36, every other key 44, the smallest thing a finger hits)
const LETTERS = [...Object.keys(SCALE.font), '--d-s', '--d-m', '--d-l', '--d-xl'];
const letter = (expr, d, heavy) => { const v = visible.get(d) || windowsOf(d.parent) || WINDOWS, today = v.map((w) => px(expr, w, tokenPx)); if (today.some(Number.isNaN)) return null; const fixed = today.every((x) => x === today[0]); let best = null;
  for (const n of LETTERS) { if (fixed && today[0] <= 31 && n.startsWith('--d-')) continue; const after = v.map((w) => tokenPx(n, w)), cost = after.reduce((a, x, i) => { const g = Math.log(x / today[i]); return a + Math.abs(g) + (heavy ? 0 : 0.02 * (g > 0)) + (fixed ? 0 : 6 * Math.max(0, g - 0.06)); }, 0) / v.length; if (!best || cost < best.cost - 1e-9) best = { n, cost, after }; }
  const worst = Math.max(...best.after.map((x, i) => Math.abs(Math.log(x / today[i])))); return { ...best, today, v, worst }; };
const GEOMETRY = [[/\.stk\b|\.float-emoji/, 'знак чувства, это рисунок, а не слово'], [/\.monogram|\.figure\b|\.gp-n\b|\.gm-mask/, 'знак во весь свой кусок экрана, меряется им'], [/\.arrive-sky/, 'слово во всё окно, пока открывается звонок']];
const CUT = Object.entries(SCALE.radius).filter(([n]) => n !== '--cut-p'), OLD = { 6: '--cut-xs', 10: '--cut-s', 14: '--cut', 20: '--cut', 28: '--cut-m', pill: '--cut-s' };
const thin = (rule, sheet) => sheet.rules.some((r) => r.pre === rule.pre && r.kids.some((k) => /^(?:height|width)$/.test(k.prop || '') && lengths(k.value).length === 1 && /^\s*[\d.]+px\s*$/.test(k.value) && parseFloat(k.value) <= 6)) || /slider-runnable-track|range-track/.test(rule.pre);
function round(value, rule, sheet) { // four numbers to one corner of the family
  const v = splitTop(value.replace(/!important/, '')).map((x) => x.text); if (v.some((x) => !/^(?:[\d.]+px|0)$/.test(x))) return null; const [a, b = a, c = a, d = b] = v.map(parseFloat), l = [a, b, c, d], m = Math.max(...l), i = l.indexOf(m), rest = l.filter((_, j) => j !== i);
  const near = (n) => CUT.reduce((x, y) => (Math.abs(y[1] - n) < Math.abs(x[1] - n) ? y : x))[0];
  if (rest.every((x) => x === m)) return m >= 99 || thin(rule, sheet) ? '--round' : near(m); if (m <= 1) return '--cut-0';
  if (rest.every((x) => x === 0)) { if (i < 2 && m >= 31) return '--cut-p' + (i ? '-r' : ''); if (!EDGE.length) return null; return (m < 23 ? '--cut-es' : '--cut-e') + ['', '-r', '-br', '-bl'][i]; }
  if (rest.every((x) => x <= m / 2 && x > 0) && i < 2) return near(m) + (i ? '-r' : ''); return null; }

const { isControl, vars } = p.ctx, scripts = p.names.filter((f) => f.endsWith('.js')).map((f) => p.text[f]).join('\n');
for (const [f, sheet] of Object.entries(p.sheets)) {
  const src = p.text[f], line = lineOf(src), E = edits[f], name = 'public/' + f, where = (d) => `${name}:${line(d.start)}`, what = (d) => `${(d.parent.pre || '').replace(/\s+/g, ' ').slice(0, 80)} { ${d.prop}:${d.value.trim().slice(0, 110)} }`;
  const ask = (d, why) => person.push({ why, at: where(d), what: what(d), d }), edit = (d, a, b, text) => E.push({ start: d.vs + a, end: d.vs + b, text });
  const marks = new Map(), hasMark = new Set(sheet.comments.filter((c) => /^\s*own\s*:/.test(c.text)).map((c) => c.parent.start + ':' + line(c.start))), own = (d, why) => { const k = d.parent.start + ':' + line(d.start); if (hasMark.has(k)) return; if (!marks.has(k)) marks.set(k, { d, why }); else marks.get(k).d = d; };
  const block0 = src.indexOf('/*==TOKENS==*/'), block1 = src.indexOf('/*==/TOKENS==*/');
  const mark = (d, L) => L && hasMark.has(d.parent.start + ':' + line(d.start));
  const spaces = (d) => { // every length of a distance
    for (const x of lengths(d.value)) {
      if (x.unit === 'em') { own(d, 'поправка меряется буквой'); continue; }
      if (/^[dsl]?vw$/.test(x.unit)) { const text = `calc(var(--gutter) * ${String(Math.round(x.n / 4 * 1000) / 1000).replace(/^0/, '')})`, whole = splitTop(d.value).find((q) => q.at <= x.at && q.at + q.text.length >= x.end), off = x.at - whole.at, next = whole.text.slice(0, off) + text + whole.text.slice(off + x.text.length), v = windowsOf(d.parent) || WINDOWS; if (v.every((w) => { const a = px(whole.text, w, tokenPx), b = px(next, w, tokenPx); return Math.abs(a - b) <= 1; })) { edit(d, x.at, x.end, text); did('доля окна через --gutter'); } else ask(d, 'доля окна в отступе'); continue; }
      if (x.unit !== 'px' && x.unit !== 'rem') { ask(d, 'доля окна в отступе'); continue; }
      const n = x.unit === 'rem' ? x.n * 16 : x.n, s = step(n); if (!s) { ask(d, 'отступ больше шкалы: место под другую деталь'); continue; } if (s.made) ask(d, 'сложено из двух ступеней: лучше назвать деталь, под которую это место'); edit(d, x.at, x.end, n < 0 ? `calc(${s.t} * -1)` : s.t); did(s.v === Math.abs(n) ? 'отступ без изменения' : 'отступ до ближней ступени');
      if (Math.abs(s.v - Math.abs(n)) >= 4) big.push(`${where(d)}  ${what(d)}: ${n} → ${s.v}`); } };
  for (const d of sheet.decls) { now = d;
    if (took.has(d)) { if (!(block0 >= 0 && d.start > block0 && d.start < block1)) { let e = d.end; while (/[\s]/.test(src[e] || '')) e++; if (src[e] === ';') e++; else e = d.end; E.push({ start: d.start, end: e, text: '\u0001', gone: d }); did('объявление токена убрано в блок'); } continue; }
    if (block0 >= 0 && d.start > block0 && d.start < block1) continue;
    // old names, and a second number behind a comma
    if (d.value.includes('var(--')) for (const m of d.value.matchAll(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g)) { const o = /^--r-(\d+|pill)$/.exec(m[1]), n = o ? OLD[o[1]] : m[1] === '--t-16' ? '--t-15' : m[1] === '--s-128' ? '--s-96' : m[1]; if ((n !== m[1] || (m[2] && isToken(n))) && !(RADIUS.test(d.prop) && splitTop(d.value).length > 1)) { edit(d, m.index, m.index + m[0].length, `var(${n})`); did('старое имя'); } }
    if (mark(d, true)) continue;
    if (d.prop.startsWith('--')) { const k = vars.get(d.prop); if (!k) continue;
      if (k.has('space')) { spaces(d); continue; } if (k.has('radius')) { if (lengths(d.value).length) ask(d, 'угол считается из места'); continue; }
      if (k.has('height')) { const x = lengths(d.value); if (x.length === 1 && x[0].unit === 'px' && /^\s*[\d.]+px\s*(?:!important)?\s*$/.test(d.value)) { const h = chain(d.parent).some((c) => c.startsWith('@container')) ? null : tall(x[0].n, d.parent.pre, d.parent); if (h) { edit(d, x[0].at, x[0].end, `var(${h[0]})`); did('высота'); if (Math.abs(h[1] - x[0].n) >= 4) big.push(`${where(d)}  ${what(d)}: ${x[0].n} → ${h[1]}`); } else ask(d, 'высота вне шкалы деталей'); } else if (x.length) ask(d, 'высота вне шкалы деталей'); } continue; }
    if (SPACE.test(d.prop)) { spaces(d); continue; }
    if (RADIUS.test(d.prop)) { const v = d.value.trim(), old = [...v.matchAll(/var\(--r-(\d+|pill)[^)]*\)/g)]; if (old.length && splitTop(v).length > 1) { ask(d, 'здесь сегодня прямой угол: в одну сторону угла нельзя вписать четыре числа. Оставлен --cut-0, задуман был --cut-m'); edit(d, d.value.indexOf(v), d.value.indexOf(v) + v.length, 'var(--cut-0)'); did('угол'); continue; }
      if (!lengths(v).length) continue; const t = round(v, d.parent, sheet); if (!t) { ask(d, /^(?:0 )*[\d.]+px(?: 0)*$/.test(v) ? 'угол у стыка: в DESIGN.md нет такой ступени (один скруглённый угол меньше --cut-p)' : 'угол вне семьи --cut'); continue; } const body = v.replace(/\s*!important/, ''), a = d.value.indexOf(body); edit(d, a, a + body.length, `var(${t})`); did('угол'); continue; }
    if (d.prop === 'font-size' || d.prop === 'font') { const q = d.prop === 'font' ? fontSize(d.value) : { text: d.value.replace(/!important/, '').trim(), at: d.value.search(/\S/) }; if (!q) continue; const l = lengths(q.text), sel = d.parent.pre;
      if (q.line) for (const x of lengths(q.line.text)) { const size = /^var\((--t-\d+)/.exec(q.text)?.[1], n = size ? SCALE.font[size === '--t-16' ? '--t-15' : size] : l.length === 1 ? l[0].n * (l[0].unit === 'rem' ? 16 : 1) : 0; if (n && x.unit === 'px') { edit(d, q.line.at + x.at, q.line.at + x.end, String(Math.round(x.n / n * 100) / 100).replace(/^0/, '')); did('высота строки без единиц'); } else ask(d, 'высота строки с единицей'); }
      if (!l.length) continue; const geo = GEOMETRY.find(([re]) => re.test(sel)); if (geo) { own(d, geo[1]); continue; } if (/cq(?:w|h|min|max|i|b)\b/.test(q.text)) { own(d, 'слово меряется плиткой, а не окном'); continue; } if (/var\(--n\b|\)\s*\/\s*\(?\s*[\d.(]/.test(q.text)) { own(d, 'слово меряется шириной своего места: делится на число букв'); continue; }
      if (/var\(--tsi/.test(q.text)) { let rest = false; for (const x of l) { const n = x.n * (x.unit === 'rem' ? 16 : 1), hit = x.unit === 'px' || x.unit === 'rem' ? Object.entries(SCALE.font).reduce((a, b) => (Math.abs(b[1] - n) < Math.abs(a[1] - n) ? b : a)) : null; if (hit) { edit(d, q.at + x.at, q.at + x.end, `var(${hit[0]})`); did('шрифт'); } else rest = true; } if (rest) ask(d, 'увеличенный текст с потолком по ширине окна'); continue; }
      if (l.some((x) => x.unit === 'em')) { own(d, 'меряется буквой, рядом с которой стоит'); continue; }
      const all = src.slice(d.parent.open, d.parent.end), heavy = /serif/.test(all) && /(?:font-weight|font)\s*:\s*[^;}]*\b(?:8|9)\d\d\b/.test(all), t = letter(q.text, d, heavy); if (!t || t.worst > 0.42) { ask(d, 'размер слов далеко от всех ступеней'); continue; } edit(d, q.at, q.at + q.text.length, `var(${t.n})`); did('шрифт');
      if (t.worst > 0.115) { const i = t.today.findIndex((x, j) => Math.abs(Math.log(t.after[j] / x)) === t.worst); big.push(`${where(d)}  ${what(d)}: ${t.today[i].toFixed(0)} → ${t.after[i].toFixed(0)} в окне ${t.v[i].w}×${t.v[i].h} (${t.n})`); } continue; }
    if (d.parent.type !== 'rule') continue; const one = /^\s*([\d.]+)px\s*(?:!important)?\s*$/.exec(d.value);
    if (HEIGHT.test(d.prop) && isControl(d.parent.pre)) { const x = lengths(d.value); if (!x.length || (one && one[1] <= 3)) continue; if (!one) { let rest = false; const plus = x.length === 1 && /^\s*calc\(\s*[\d.]+px \+ var\(--safe-[tb]\)\s*\)/.test(d.value); for (const y of x) { const h = y.unit !== 'px' ? null : HEIGHTS.find(([, v]) => v === y.n && v > 36) || (plus ? tall(y.n, d.parent.pre, d.parent) : null); if (h) { edit(d, y.at, y.end, `var(${h[0]})`); did(h[1] === y.n ? 'высота без изменения' : 'высота'); } else rest = true; } if (rest) ask(d, 'высота считается из окна или места'); continue; } if (!['44', '52', '60'].includes(one[1]) && chain(d.parent).some((c) => c.startsWith('@container'))) { ask(d, 'высота внутри плитки: там свои числа, решить, сжимать ли ниже 44'); continue; }
      const n = Number(one[1]), h = tall(n, d.parent.pre, d.parent); if (!h) { ask(d, n > 68 ? 'высота больше --h-xl: такой ступени в DESIGN.md нет' : 'высота меньше ступеней или сжата под низкое окно'); continue; } edit(d, x[0].at, x[0].end, `var(${h[0]})`); did(h[1] === n ? 'высота без изменения' : 'высота'); if (Math.abs(h[1] - n) >= 4) big.push(`${where(d)}  ${what(d)}: ${n} → ${h[1]}`);
      const w = d.parent.kids.find((k) => k.prop === 'width' && k.value.trim() === d.value.trim()); if (w && d.prop === 'height') { const y = lengths(w.value)[0]; edit(w, y.at, y.end, `var(${h[0]})`); } continue; }
    if (d.prop === 'height' && one) { const w = d.parent.kids.find((k) => k.prop === 'width' && k.value.trim() === d.value.trim()), n = Number(one[1]), last = splitTop(d.parent.pre.replace(/:(?:has|not|where)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, ''), /,/).every((s) => /(?:\.ic(?:-[sm])?|svg)(?::[\w-]+)*$/.test(s.text)); if (!w || !last) continue; const ic = Object.entries(SCALE.icon).find(([, v]) => v === n) || (n >= 14 && n <= 26 ? Object.entries(SCALE.icon).reduce((a, b) => (Math.abs(b[1] - n) < Math.abs(a[1] - n) ? b : a)) : null); if (!ic) { ask(d, 'значок вне ступеней --ic (правила DESIGN.md это не запрещают, design-lint молчит)'); continue; } for (const k of [d, w]) { const y = lengths(k.value)[0]; edit(k, y.at, y.end, `var(${ic[0]})`); } did('значок'); }
  }
  for (const { d, why } of marks.values()) { let e = d.end; E.push({ start: e, end: e, text: ` /* own: ${why} */`, mark: 1 }); did('пометка own'); }
  now = null; // the turning points
  const NEAR = { 'max-width': [359.98, 699.98, 1023.98, 1365.98], 'min-width': [360, 700, 1024, 1366], 'max-height': [480, 700], 'min-height': [480.02, 700] };
  for (const a of sheet.ats) if (/^@media/i.test(a.pre) && !(block0 >= 0 && a.start > block0 && a.start < block1) && !hasMark.has(a.start + ':' + line(a.start))) { const text = src.slice(a.start, a.open);
    for (const m of text.matchAll(/\((min|max)-(width|height)\s*:\s*([\d.]+)px\)/g)) { const k = `${m[1]}-${m[2]}`, n = Number(m[3]), q = splitTop(text.slice(6), /,/).find((x) => 6 + x.at <= m.index && 6 + x.at + x.text.length >= m.index)?.text || ''; if (NEAR[k].includes(n) || [481, 699.98, 700.02].includes(n) || (k === 'min-width' && n === 480 && /height/.test(q))) continue;
      const to = NEAR[k].reduce((x, y) => (Math.abs(y - n) < Math.abs(x - n) ? y : x)), up = (to - n) / n, safe = up > 0 ? up <= 0.08 : up >= -0.03, js = scripts.includes(`(${k}:${m[3]}px)`) || scripts.includes(`(${k}: ${m[3]}px)`), row = { at: `${name}:${line(a.start)}`, what: `${text.trim().slice(0, 140)}`, d: a };
      if (!safe) person.push({ why: 'порог далеко от своего соседа', ...row, what: `${m[3]} (сосед ${to}): ${row.what}` }); else if (js) person.push({ why: 'порог знает и скрипт: менять вместе', ...row, what: `${m[3]} (сосед ${to}): ${row.what}` }); else { E.push({ start: a.start + m.index, end: a.start + m.index + m[0].length, text: `(${k}:${to}px)` }); did('порог'); if (Math.abs(up) > 0.005) big.push(`${row.at}  порог ${k}: ${m[3]} → ${to}`); } } }
}

// ───────── 4. the files
const next = {}; for (const f of Object.keys(p.sheets)) { let s = p.text[f]; const E = edits[f].filter((e, i, all) => e.start === e.end || !all.some((o, j) => o !== e && o.start <= e.start && o.end >= e.end && (o.end - o.start > e.end - e.start || j < i))).sort((a, b) => b.start - a.start || (b.mark || 0) - (a.mark || 0)); /* (a change inside a larger one falls away) */ let floor = Infinity; for (const e of E) { if (e.end > floor) throw new Error(`две правки в одном месте: ${f} ${s.slice(e.start, e.end)}`); s = s.slice(0, e.start) + e.text + s.slice(e.end); floor = e.start; }
  if (E.some((e) => e.gone)) { const L = s.split('\n'), bare = (x) => !x.replace(/\/\*.*?\*\//g, '').replace(/[\s\u0001]/g, ''), cut = L.map((x) => x.includes('\u0001') && bare(x)); // (the words beside a declaration, and the heading above a group of them, go with it)
    for (let i = L.length; i-- > 1;) if (cut[i] && !cut[i - 1]) { let j = i; while (cut[j]) j++; if (/^\s*\/\*.*\*\/\s*$/.test(L[i - 1]) && !/\S/.test(L[j] || '')) cut[i - 1] = true; } s = L.filter((_, i) => !cut[i]).join('\n').replace(/\n(?:[ \t]*\n){2,}/g, '\n\n').replace(/ ?\u0001(?: (?=[ }]))?/g, '');
    for (let i = 0; i < 3; i++) { const q = parseCss(s), empty = [...q.rules, ...q.ats].filter((r) => !r.kids.length && !q.comments.some((c) => c.parent === r) && (/:root|^html\.installed|^body\.simple|#deskRail$/.test(r.pre) || r.type === 'at' && /^@(?:media|supports)/.test(r.pre))).sort((a, b) => b.start - a.start); if (!empty.length) break; for (const r of empty) if (!empty.some((o) => o !== r && o.start < r.start && o.end >= r.end)) { let e = r.end; if (s[r.start - 1] === '\n' && s[e] === '\n') e++; s = s.slice(0, r.start) + s.slice(e); } } }
  if (f === 'styles.css') { const old = /\/\*==TOKENS==\*\/[\s\S]*?\/\*==\/TOKENS==\*\//; s = old.test(s) ? s.replace(old, () => block) : block + '\n' + s; } next[f] = s; }
const before = lintProject(p), q = { ...p, text: { ...p.text, ...next }, sheets: Object.fromEntries(Object.entries(next).map(([f, s]) => [f, parseCss(s)])) }; const { localVars } = await import('./design-lint.mjs'); q.ctx = { ...p.ctx, vars: localVars(Object.values(q.sheets), isControl) }; const after = lintProject(q);
for (const f of Object.keys(next)) { const a = p.sheets[f], b = q.sheets[f]; if (f !== 'styles.css' && a.rules.length !== b.rules.length) throw new Error(`${f}: правил стало ${b.rules.length} вместо ${a.rules.length}`); }
const by = (r) => { const t = {}; for (const x of r.faults) t[x.rule] = (t[x.rule] || 0) + 1; return t; }, sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), B = by(before), A = by(after), NAME = { space: 'отступы', radius: 'углы', font: 'шрифт', height: 'высоты', media: 'пороги', style: 'style в HTML', js: 'стили из JS', token: 'токены вне блока', foreign: 'чужие имена', own: 'own без причины' };
const lines = []; const seen = new Map(); for (const x of person) { if (!seen.has(x.why)) seen.set(x.why, []); seen.get(x.why).push(x); }
lines.push(`ДЛЯ ЧЕЛОВЕКА: ${person.length} мест, чего программа не решила`); for (const [why, l] of [...seen].sort((a, b) => b[1].length - a[1].length)) { lines.push('', `${why} (${l.length})`); for (const x of l) lines.push(`  ${x.at}  ${x.what}${deadSet.has(x.d) ? '   [перекрыто ниже, не видно]' : ''}`); }
lines.push('', `ПОСМОТРЕТЬ НА СНИМКЕ: ${big.length} мест заметно изменились`); for (const x of big) lines.push('  ' + x); lines.push('', `МЁРТВЫЕ ОБЪЯВЛЕНИЯ: ${dead.length}, их перекрывает более поздняя строка с тем же условием`); for (const x of dead) lines.push(`  ${x.at}  ${x.what}`);
if (REPORT) fs.writeFileSync(REPORT, lines.join('\n') + '\n'); else console.log(lines.join('\n') + '\n');
console.log(`Сделано: ${Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', ') || 'ничего, всё уже на токенах'}.`); console.log(`Чисел вне токенов: было ${before.faults.length}, стало ${after.faults.length}.`); for (const k of Object.keys(NAME)) if (B[k] || A[k]) console.log(`  ${NAME[k].padEnd(18)} ${String(B[k] || 0).padStart(5)} → ${A[k] || 0}`); console.log(`Пометок own: было ${sum(before.own)}, стало ${sum(after.own)}. Для человека ${person.length}, посмотреть ${big.length}, мёртвых ${dead.length}.${REPORT ? ' Весь список: ' + REPORT : ''}`);
if (WRITE) { for (const f of Object.keys(next)) if (next[f] !== p.text[f]) fs.writeFileSync(path.join(root, 'public', f), next[f]);
  const list = readList(root); if (list) { const own = { ...list.own }; for (const f of new Set([...Object.keys(before.own), ...Object.keys(after.own)])) own[f] = (own[f] || 0) + Math.max(0, (after.own[f] || 0) - (before.own[f] || 0)); fs.writeFileSync(path.join(root, 'scripts/design-lint.json'), JSON.stringify({ ...list, own: Object.fromEntries(Object.entries(own).filter(([, n]) => n).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 1) + '\n'); }
  console.log('Записано. Дальше: node scripts/design-lint.mjs --update, поднять ?v= у таблиц стилей, снять страницы.'); } else console.log('Ничего не записано (--write записывает).');
