#!/usr/bin/env node
// Watches over section 7 of DESIGN.md: every measure of the layout is a token of the block /*==TOKENS==*/ in public/styles.css. No dependencies, under two seconds.
//   node scripts/design-lint.mjs                   the whole of public/ (without vendor), against the list of old faults in scripts/design-lint.json
//   node scripts/design-lint.mjs public/games.css  only these files
//   node scripts/design-lint.mjs --all             the old faults too, one line each
//   node scripts/design-lint.mjs --json            the same for a program
//   node scripts/design-lint.mjs --update          writes the list down after a repair: numbers only go down, a rise is refused. With no list there at all it writes the first one
//   ... | node scripts/design-lint.mjs --hook      for Claude Code (PostToolUse): reads the event from stdin, looks at the edited file, 2 = there are new faults, 0 = everything else
// Exit code: 0 clean, 1 a new fault or a list that is larger than what is there.
// A thing measured by its own subject and not by the scale carries a mark in the same line, with the reason: /* own: буква меряется плиткой */. It covers the declarations of the rule beside it in that line. Marks are counted, their number may only fall.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawnSync } from 'node:child_process';

// ───────── the scale of DESIGN.md, section 2 (the codemod scripts/design-tokens.mjs writes the block from the same table)
export const SCALE = {
  space: { '--s-2': 2, '--s-4': 4, '--s-6': 6, '--s-8': 8, '--s-10': 10, '--s-12': 12, '--s-16': 16, '--s-20': 20, '--s-24': 24, '--s-28': 28, '--s-32': 32, '--s-36': 36, '--s-40': 40, '--s-48': 48, '--s-56': 56, '--s-64': 64, '--s-80': 80, '--s-96': 96 },
  font: { '--t-12': 12, '--t-13': 13, '--t-14': 14, '--t-15': 15, '--t-17': 17, '--t-20': 20, '--t-24': 24, '--t-30': 30 },
  height: { '--h-s': 36, '--h-m': 44, '--h-l': 52, '--h-xl': 60 },
  key: { '--h-key-s': 72, '--h-key': 96, '--h-key-l': 128 }, // the main key of a page
  icon: { '--ic-s': 16, '--ic-m': 20, '--ic-l': 24, '--ic-xl': 28 },
  radius: { '--cut-xs': 7, '--cut-s': 13, '--cut': 20, '--cut-m': 32, '--cut-p': 40 },
  edge: { '--cut-es': 18, '--cut-e': 28 }, // one round corner, the other three straight: a mass at the edge
};
const FAMILY = /^--(?:s-\d+|t-\d+|r-(?:\d+|pill)|d-(?:s|m|l|xl)|h-(?:s|m|l|xl|key(?:-[sl])?)|ic-(?:s|m|l|xl)|cut(?:-[a-z0-9]+)*|round|gutter|safe-[trbl]|dock-(?:h|t|pad))$/; // (names that belong to the block; --d-press and the other times are not measures)
export const isToken = (n) => FAMILY.test(n);
// a width or height a page may turn at (section 4). 480 as a width only beside the low window: a phone on its side is the pair (max-height:480px) and (min-width:480px), everything else is (min-height:480.02px),(max-width:479.98px)
export const BREAK = { 'max-width': [359.98, 699.98, 1023.98, 1365.98], 'min-width': [360, 700, 1024, 1366], 'max-height': [480, 620, 780], 'min-height': [480.02, 620.02, 780.02] };
export const beside480 = (f, v, one, whole) => (f === 'min-width' && v === 480 && /max-height:\s*480px/.test(one)) || (f === 'max-width' && v === 479.98 && (/max-height:\s*480px/.test(one) || /min-height:\s*480\.02px/.test(whole)));
const FOREIGN_CLASS = /(?:^|[^\w-])((?:mdc|mat|ant|ds|fui)-[a-zA-Z][\w-]*|cds--[\w-]+)/g, FOREIGN_VAR = /--(?:md-(?:sys|ref|comp)-|mdc-|mat-|cds-|ds-|ant-|fui-|color(?:Neutral|Brand|Palette|Status)[A-Z]|spacing(?:Horizontal|Vertical)[A-Z]|borderRadius[A-Z]|fontSize(?:Base|Hero))[\w-]*/g;

// ───────── CSS: a small parser that knows comments, strings, url(), nested rules and at-rules
export function parseCss(src) {
  const decls = [], ats = [], rules = [], comments = [], n = src.length, root = { type: 'root', pre: '', kids: [], parent: null, start: 0, open: -1, end: n }; let i = 0, cur = root;
  const str = (j) => { const q = src[j++]; while (j < n && src[j] !== q) j += src[j] === '\\' ? 2 : 1; return j + 1; };
  const note = (j) => { let e = src.indexOf('*/', j + 2); e = e < 0 ? n : e + 2; comments.push({ start: j, end: e, text: src.slice(j + 2, e - 2), parent: cur }); return e; };
  const paren = (j) => { let d = 0; for (; j < n;) { const c = src[j]; if (c === '"' || c === "'") { j = str(j); continue; } if (c === '\\') { j += 2; continue; } if (c === '/' && src[j + 1] === '*') { j = note(j); continue; }
    if (c === '(') { if (/url$/i.test(src.slice(Math.max(0, j - 3), j)) && !/^\s*["']/.test(src.slice(j + 1, j + 9))) { while (j < n && src[j] !== ')') j += src[j] === '\\' ? 2 : 1; if (!d) return j + 1; j++; continue; } d++; } else if (c === ')' && --d === 0) return j + 1; j++; } return n; }; // (an address without quotes may hold ; and /*)
  while (i < n) {
    const c0 = src.charCodeAt(i); if (c0 <= 32 || c0 === 59) { i++; continue; }
    if (src[i] === '/' && src[i + 1] === '*') { i = note(i); continue; }
    if (src[i] === '}') { if (cur !== root) { cur.end = i + 1; cur = cur.parent; } i++; continue; }
    const s = i; let j = i, colon = -1;
    for (; j < n;) { const c = src[j]; if (c === '"' || c === "'") { j = str(j); continue; } if (c === '\\') { j += 2; continue; } if (c === '/' && src[j + 1] === '*') { j = note(j); continue; } if (c === '(') { j = paren(j); continue; } if (c === ':' && colon < 0) colon = j; if (c === ';' || c === '{' || c === '}') break; j++; }
    if (src[j] === '{') { const node = { type: src[s] === '@' ? 'at' : 'rule', pre: clean(src.slice(s, j)).trim(), start: s, open: j, kids: [], parent: cur, end: n }; cur.kids.push(node); (node.type === 'at' ? ats : rules).push(node); cur = node; i = j + 1; continue; }
    if (colon > 0) { const raw = src.slice(colon + 1, j), d = { type: 'decl', prop: src.slice(s, colon).trim(), start: s, vs: colon + 1, end: j, value: clean(raw), parent: cur }; if (!d.prop.startsWith('--')) d.prop = d.prop.toLowerCase(); cur.kids.push(d); decls.push(d); } // (clean() keeps every place: offsets in the value are offsets in the file)
    i = Math.max(j, s + 1);
  }
  return { src, root, decls, ats, rules, comments };
}
const clean = (s) => s.includes('/*') ? s.replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\/\*[\s\S]*?(?:\*\/|$)/g, (m, q) => q || ' '.repeat(m.length)) : s;
const quiet = (s) => s.replace(/url\(\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^)]*)\s*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/gi, (m) => '_'.repeat(m.length)); // words in quotes and addresses are not measures
export const lineOf = (src) => { const at = [0]; for (let i = src.indexOf('\n'); i >= 0; i = src.indexOf('\n', i + 1)) at.push(i + 1); return (o) => { let a = 0, b = at.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (at[m] <= o) a = m; else b = m - 1; } return a + 1; }; };
const LEN = /(?<![\w.#-])([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px|rem|em|vw|vh|[dsl]v[wh]|vmin|vmax|vi|vb|pt|pc|cm|mm|in|ex|ch|q|r?lh|r?cap|r?ic|rex|rch)(?![\w-])/gi; // (the units of a tile, cqw and the like, are free: there the part is measured, not the window)
export const lengths = (value) => { const out = []; const v = quiet(value); let m; LEN.lastIndex = 0; while ((m = LEN.exec(v))) if (Number(m[1])) out.push({ n: Number(m[1]), unit: m[2].toLowerCase(), text: m[0], at: m.index, end: m.index + m[0].length }); return out; };
export const splitTop = (s, sep = /\s/) => { const out = []; let d = 0, a = 0; for (let i = 0; i <= s.length; i++) { const c = s[i]; if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; if (i === s.length || (!d && sep.test(c))) { if (s.slice(a, i).trim()) out.push({ text: s.slice(a, i).trim(), at: a + s.slice(a, i).search(/\S/) }); a = i + 1; } } return out; };
/** the size (and the height of the line) of a `font` shorthand, with its place in the value */
export const fontSize = (value) => { const v = quiet(value); for (const p of splitTop(v, /\s/)) { if (/^(?:normal|italic|oblique|small-caps|bold(?:er)?|lighter|\d+|(?:ultra-|extra-|semi-)?(?:condensed|expanded))$/i.test(p.text)) continue; const q = splitTop(p.text, /\//); if (!q.length || !/^(?:[-+.\d]|var\(|calc\(|clamp\(|min\(|max\()/i.test(q[0].text)) return null; if (/^var\(--(?:sans|serif|figs|bw|fw)/.test(q[0].text)) return null; return { text: q[0].text, at: p.at, line: q[1] ? { text: q[1].text, at: p.at + q[1].at } : null }; } return null; };

export const SPACE = /^(?:padding|margin)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?$|^(?:grid-)?(?:row-|column-)?gap$/, RADIUS = /^border-(?:(?:top|bottom)-(?:left|right)-|(?:start|end)-(?:start|end)-)?radius$/, HEIGHT = /^(?:min-)?(?:height|block-size)$/;

// ───────── which parts are keys, fields and rows: learnt from the markup itself, so that a new key is known the day it is written
export function controlsOf(texts) {
  const on = new Map(), off = new Map(), ids = new Set(); const add = (m, s) => { for (const c of s.replace(/\$\{[^}]*\}?/g, ' ').split(/\s+/)) if (/^[a-z][\w-]*$/i.test(c)) m.set(c, (m.get(c) || 0) + 1); };
  for (const t of texts) {
    for (const m of t.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)/g)) { const key = /^(?:button|input|select|textarea|summary)$/.test(m[1]) || /\brole="(?:button|menuitem\w*|radio|tab|option|switch)"/.test(m[2]), c = /\bclass="([^"]*)"/.exec(m[2]), id = /\bid="([\w-]+)"/.exec(m[2]); if (c && (key || m[1] !== 'a')) add(key ? on : off, c[1]); if (key && id) ids.add(id[1]); }
    for (const m of t.matchAll(/createElement\('(?:button|input|select|textarea)'\)[^\n]{0,200}?className = ['"`]([^'"`]+)/g)) add(on, m[1]);
  }
  const names = new Set([...on].filter(([c, k]) => k > (off.get(c) || 0)).map(([c]) => c));
  return (selector) => { // is the last part of any of the selectors such a thing?
    for (const s of splitTop(selector, /,/)) { let t = s.text.replace(/:(?:not|has|where)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, ''); if (/::/.test(t) && !/::(?:-webkit-slider-runnable-track|-moz-range-track)$/.test(t)) continue; const parts = splitTop(t, /[\s>+~]/); let last = parts.at(-1)?.text || ''; if (/::/.test(last)) continue;
      const is = /:is\(((?:[^()]|\([^()]*\))*)\)/.exec(last); if (is) { const inner = splitTop(is[1], /,/).map((x) => splitTop(x.text, /[\s>+~]/).at(-1)?.text || '').join(' '); last = last.replace(is[0], '') + ' ' + inner; }
      if (/(?:^|\s)(?:button|input|select|textarea|summary)(?![\w-])/.test(last)) return true;
      for (const m of last.matchAll(/([.#])([\w-]+)/g)) if (m[1] === '#' ? ids.has(m[2]) : names.has(m[2])) return true; }
    return false; };
}

// ───────── names a part keeps for itself (--pad, --in, --mh) and what they end up as: a measure must not slip in through them
export function localVars(sheets, isControl) {
  const use = new Map(), put = (n, k) => { if (!isToken(n) && !FREE.has(n)) { if (!use.has(n)) use.set(n, new Set()); use.get(n).add(k); } }, names = (v) => [...v.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
  for (const s of sheets) for (const d of s.decls) { if (!d.value.includes('var(')) continue;
    if (SPACE.test(d.prop)) for (const n of names(d.value)) put(n, 'space');
    else if (RADIUS.test(d.prop)) for (const n of names(d.value)) put(n, 'radius');
    else if (d.prop === 'font-size') { const m = /^\s*var\(\s*(--[\w-]+)/.exec(d.value); if (m) put(m[1], 'font'); }
    else if (d.prop === 'font') { const f = fontSize(d.value), m = f && /^var\(\s*(--[\w-]+)/.exec(f.text); if (m) put(m[1], 'font'); }
    else if (HEIGHT.test(d.prop) && d.parent.type === 'rule' && isControl(d.parent.pre)) { const m = /^\s*var\(\s*(--[\w-]+)/.exec(d.value); if (m) put(m[1], 'height'); } }
  // a name that only hands another name on (--q:var(--p)) hands its use on too
  for (let again = true; again;) { again = false; for (const s of sheets) for (const d of s.decls) { const kinds = d.prop.startsWith('--') && use.get(d.prop); if (kinds) for (const n of names(d.value)) if (!isToken(n) && !FREE.has(n)) for (const k of kinds) if (!use.get(n)?.has(k)) { put(n, k); again = true; } } }
  return use;
}
const FREE = new Set(['--vgap', '--vpaint', '--kb', '--tw', '--tsi', '--y', '--serif', '--serif-s', '--sans', '--figs']); // (the missing strip of an iPhone, the keyboard on the glass, the scale of the text, written by the scripts)

/** is the last part of a selector one of our signs (the class .ic)? Their sizes are --ic-s to --ic-xl */
export const isSign = (selector) => splitTop(selector, /,/).some((s) => /\.ic(?![\w-])[^\s>+~]*$/.test(s.text.replace(/:(?:not|has|where)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '')) && !/::/.test(s.text));
const STEP = /^--(?:s|t|ic|h|cut|d)-/, KNOWN = new Set([...Object.values(SCALE).flatMap((t) => Object.keys(t)), '--d-s', '--d-m', '--d-l', '--d-xl', '--h-key', '--h-key-s', '--h-key-l', '--cut-l']);
const TIMES = /var\(\s*(--(?:s|t|h|ic|cut)-[\w-]+)\s*\)\s*([*/])\s*(-?[\d.]+)(?![\w.])|(?<![\w.#-])(-?[\d.]+)\s*\*\s*var\(\s*(--(?:s|t|h|ic|cut)-[\w-]+)\s*\)/g; // a step times a number is a step nobody has written down; -1 turns it over

const fmt = (x) => String(Math.round(x * 100) / 100), BLOCK = /\/\*==TOKENS==\*\/[\s\S]*?\/\*==\/TOKENS==\*\//;
const LETTER = 0.2; // section 3, point 7: a correction that belongs to a letter is written in em, up to this much, with a mark
const PX = { px: 1, rem: 16, em: 16, pt: 4 / 3, vw: 12.8, vh: 8, dvh: 8, svh: 8, lvh: 8, dvw: 12.8, vmin: 8, ch: 8 };
export const nearest = (kind, px) => { const t = Object.entries(SCALE[kind]); let best = t[0]; for (const e of t) if (Math.abs(e[1] - Math.abs(px)) < Math.abs(best[1] - Math.abs(px))) best = e; return best; };
const advice = (rule, x) => { if (!x) return ''; const px = x.n * (PX[x.unit] || 1); if (rule === 'font' && Math.abs(px) > 33) return 'слова экрана: --d-s, --d-m, --d-l или --d-xl'; const [n, v] = nearest(rule === 'height' && px > 66 ? 'key' : rule === 'radius' && x.edge ? 'edge' : rule, px), rel = !/^(?:px|rem)$/.test(x.unit); return `${rel ? 'примерно ' : ''}${px < 0 ? `calc(var(${n}) * -1)` : `var(${n})`}, это ${v}px`; };
const SAY = { space: 'отступ числом', radius: 'угол числом', font: 'размер шрифта числом', height: 'высота кнопки, поля или строки числом', icon: 'размер значка числом', media: 'порог не из раздела 4 DESIGN.md', style: 'стиль прямо в разметке', js: 'вёрстка из скрипта', token: 'токен вне блока TOKENS', foreign: 'имя чужой системы', own: 'пометка own без причины' };

/** every fault of one stylesheet. ctx: { isControl, vars, design: names in DESIGN.md or null, springs } */
export function lintCss(src, file, ctx = {}, sheet = parseCss(src)) {
  const out = [], line = lineOf(src), isControl = ctx.isControl || controlsOf([]), vars = ctx.vars || localVars([sheet], isControl), block = BLOCK.exec(src), inBlock = (o) => block && o >= block.index && o < block.index + block[0].length; let own = 0;
  // the marks: which rule in which line
  const free = new Set(); for (const c of sheet.comments) { const m = /^\s*own\b\s*:?\s*([\s\S]*)$/i.exec(c.text); if (!m || !/^\s*own\s*:/i.test(c.text) && !/^\s*own\s*$/i.test(c.text)) continue; if (!/[a-zа-яё]{3}/i.test(m[1]) || m[1].trim().length < 8) { out.push({ rule: 'own', key: 'own', line: line(c.start), what: `/*${c.text}*/`, near: 'написать, чем меряется вещь: /* own: буква меряется плиткой */' }); continue; }
    own++; const L = line(c.start); let host = c.parent; const before = host.kids.filter((k) => k.start < c.start).at(-1); if ((host.type === 'root' || host.type === 'at') && before) host = before; free.add(host.start + ':' + L); }
  const marked = (d, node = d.parent) => free.size && free.has(node.start + ':' + line(d.start));
  const push = (rule, d, key, what, near) => out.push({ rule, key: `${rule} ${key}`, line: line(d.start), what, near }), short = (d) => { const s = d.type === 'decl' ? d.parent.pre.replace(/\s+/g, ' ') : ''; return (s ? (s.length > 60 ? s.slice(0, 57) + '…' : s) + ' { ' : '') + d.prop + ':' + d.value.trim().slice(0, 90) + (s ? ' }' : ''); };
  const seen = new Map();
  for (const d of sheet.decls) {
    if (!inBlock(d.start)) for (const m of d.value.matchAll(/var\(\s*(--[\w-]+)\s*([,)])/g)) { // a name that means nothing makes the whole declaration void
      const n = m[1], base = n.replace(/-(?:r|bl|br)$/, ''); if (ctx.known) { if (!ctx.known.has(n) && m[2] === ')') push('token', d, `нет ${n}`, short(d), `${n} нигде не объявлено: строка не действует`); } else if (STEP.test(n) && /^--[sth]-\d|^--(?:s|t)-/.test(n) && !KNOWN.has(n) && !ctx.design?.has(n) && !ctx.design?.has(base)) push('token', d, `нет ${n}`, short(d), 'такой ступени нет в DESIGN.md'); }
    if (d.parent.type === 'at' && /^@property\s/i.test(d.parent.pre)) { const n = d.parent.pre.split(/\s+/)[1]; if (d.prop === 'initial-value') for (const k of vars.get(n) || []) for (const x of lengths(d.value)) push(k, d, x.text, `${d.parent.pre} { ${d.prop}:${d.value.trim()} }`, advice(k, x)); continue; }
    if (d.prop.startsWith('--')) {
      if (inBlock(d.start)) { let c = '', q = d.parent; while (q && q.type !== 'root') { c = q.pre + '|' + c; q = q.parent; } const k = c + d.prop; if (seen.has(k)) push('token', d, `дважды ${d.prop}`, `${d.prop} объявлен второй раз (первый в строке ${line(seen.get(k))})`, 'оставить одно объявление'); else seen.set(k, d.start);
        const fixed = Object.values(SCALE).find((t) => d.prop in t && t !== SCALE.radius)?.[d.prop], x = lengths(d.value)[0]; if (fixed !== undefined && d.parent.pre === ':root' && d.parent.parent.type === 'root' && (x ? x.n * (PX[x.unit] || 1) : 0) !== fixed) push('token', d, `значение ${d.prop}`, `${d.prop}:${d.value.trim()}`, `по DESIGN.md это ${fixed}px`);
        const base = d.prop.replace(/-(?:r|bl|br)$/, ''); if (ctx.design && !ctx.design.has(d.prop) && !ctx.design.has(base) && isToken(d.prop)) push('token', d, `новый ${d.prop}`, `${d.prop} нет в DESIGN.md`, 'взять ступень, которая есть; новую вводит владелец'); else if (ctx.design && !isToken(d.prop)) push('token', d, `новый ${d.prop}`, `${d.prop} не из шкалы DESIGN.md`, 'имя детали держать у самой детали и брать его значение из токена');
        continue; }
      if (isToken(d.prop)) { push('token', d, d.prop, `${d.prop}:${d.value.trim().slice(0, 60)}`, `объявлять только в блоке TOKENS в начале public/styles.css`); continue; }
      if (/^--(?:md-|mdc-|mat-|cds-|ant-|fui-)/.test(d.prop) || (d.prop.startsWith('--ds-') && !/^--ds-(?:snap|sheet|pop|soft|[a-z]+)$/.test(d.prop)) || /^--(?:color(?:Neutral|Brand|Palette|Status)|spacing(?:Horizontal|Vertical)|borderRadius|fontSize)[A-Z]/.test(d.prop)) push('foreign', d, d.prop, d.prop, 'наши имена: --s-, --t-, --cut-, --h-');
      const kinds = vars.get(d.prop); if (kinds && !marked(d)) for (const k of kinds) { if (k === 'height' && kinds.size > 1) continue; for (const x of k === 'radius' ? lengths(d.value).slice(0, 1) : lengths(d.value)) push(k, d, x.text, `${short(d)} (эта величина уходит в ${{ space: 'отступ', radius: 'угол', font: 'шрифт', height: 'высоту' }[k]})`, advice(k, x)); }
      continue;
    }
    if (inBlock(d.start)) continue;
    if (marked(d)) { if (SPACE.test(d.prop)) for (const x of lengths(d.value)) if (x.unit === 'em' && Math.abs(x.n) > LETTER) push('space', d, x.text, short(d), `поправка от буквы бывает до ${LETTER}em (раздел 3, п. 7), больше это уже отступ: ${advice('space', x)}`); continue; }
    const f0 = d.prop === 'font' ? fontSize(d.value) : null, measured = SPACE.test(d.prop) ? 'space' : RADIUS.test(d.prop) ? 'radius' : d.prop === 'font-size' ? 'font' : f0 ? 'font' : HEIGHT.test(d.prop) && d.parent.type === 'rule' && isControl(d.parent.pre) ? 'height' : '';
    if (measured) for (const m of (f0 ? f0.text : d.value).matchAll(TIMES)) { const n = +(m[3] ?? m[4]); if (n !== -1 && n !== 1) push(measured, d, m[0].replace(/\s+/g, ''), short(d), 'ступень не умножают: взять соседнюю'); }
    if (measured === 'font') for (const m of (f0 ? f0.text : quiet(d.value)).matchAll(/(?<![\w.#-])([\d.]+)%|(?<![\w-])((?:x{1,3}-)?(?:small|large)|smaller|larger|medium)(?![\w-])/g)) if (m[1] !== '100') push('font', d, m[0], short(d), 'ступень --t-');
    if (measured === 'space') for (const p of splitTop(quiet(d.value))) if (/^-?[\d.]*cq(?:w|h|i|b|min|max)$/i.test(p.text)) push('space', d, p.text, short(d), 'доля детали стоит между двумя ступенями: clamp(var(--s-8),4cqw,var(--s-24))');
    if (d.prop === 'line-height') for (const x of lengths(d.value)) push('font', d, '/' + x.text, short(d), 'высоту строки писать без единиц: 1.4');
    if (d.prop === 'zoom' && !/^\s*(?:1|normal|100%|var\(--tsi,\s*1\))\s*$/.test(d.value)) /* (--tsi takes back the larger letters of the system from words that are large already) */ push('space', d, 'zoom', short(d), 'zoom меняет все размеры сразу: взять ступени');
    if (/^(?:width|height)$/.test(d.prop) && d.parent.type === 'rule' && isSign(d.parent.pre)) for (const x of lengths(d.value)) push('icon', d, x.text, short(d), advice('icon', x));
    if (/^max-(?:height|block-size)$/.test(d.prop) && d.parent.type === 'rule' && isControl(d.parent.pre)) for (const x of lengths(d.value)) if (x.unit === 'px' && x.n > 3 && x.n <= 128) push('height', d, x.text, short(d), advice('height', x)); // (a limit this low is the height itself)
    if (SPACE.test(d.prop)) for (const x of lengths(d.value)) push('space', d, x.text, short(d), advice('space', x));
    else if (RADIUS.test(d.prop)) { const l = lengths(d.value); if (l.length) push('radius', d, d.value.trim().replace(/\s+/g, ' '), short(d), advice('radius', { ...l.reduce((a, b) => (b.n > a.n ? b : a)), edge: l.length === 1 && splitTop(d.value).length === 4 }) + (/^\s*0\s/.test(d.value) ? ', с другой стороны: -r, -br или -bl' : '')); }
    else if (d.prop === 'font-size') for (const x of lengths(d.value)) push('font', d, x.text, short(d), advice('font', x));
    else if (d.prop === 'font') { const f = fontSize(d.value); if (f) { for (const x of lengths(f.text)) push('font', d, x.text, short(d), advice('font', x)); if (f.line) for (const x of lengths(f.line.text)) push('font', d, '/' + x.text, short(d), 'высоту строки писать без единиц: /1.4'); } }
    else if (HEIGHT.test(d.prop) && d.parent.type === 'rule' && isControl(d.parent.pre)) for (const x of lengths(d.value)) if (Math.abs(x.n * (PX[x.unit] || 1)) > 3) push('height', d, x.text, short(d), advice('height', x));
    if (d.value.includes('--')) for (const m of d.value.matchAll(FOREIGN_VAR)) if (!/^--ds-(?:snap|sheet|pop|soft|[a-z]{3,6})$/.test(m[0]) || /^--ds-(?:space|text|icon|link|font)$/.test(m[0])) push('foreign', d, m[0], short(d), 'наши имена: --s-, --t-, --cut-, --h-');
  }
  for (const a of sheet.ats) if (/^@media/i.test(a.pre) && !marked(a, a)) for (const q of splitTop(a.pre.slice(6), /,/)) {
    const bad = (f, v, text) => !BREAK[f].includes(v) && !beside480(f, v, q.text, a.pre) && push('media', a, `${f}:${fmt(v)}`, `@media … ${text}`, `ближе всего ${f}:${BREAK[f].reduce((x, y) => (Math.abs(y - v) < Math.abs(x - v) ? y : x))}px`);
    for (const m of q.text.matchAll(/\(\s*(min|max)-(?:device-)?(width|height)\s*:\s*([\d.]+)(px|r?em)\s*\)/g)) bad(`${m[1]}-${m[2]}`, m[3] * PX[m[4]], m[0]);
    for (const m of q.text.matchAll(/\((?:(?:min|max)-)?(?:device-)?(?:width|height)\s*(?::\s*(?!\d)[^)]*|=[^)]*)\)?|\((?:width|height)\s*:[^)]*\)/g)) push('media', a, m[0], `@media … ${m[0]}`, 'порог из раздела 4, одним числом');
    for (const m of q.text.matchAll(/(width|height)\s*(<=?|>=?)\s*([\d.]+)(px|r?em)|([\d.]+)(px|r?em)\s*(<=?|>=?)\s*(width|height)/g)) { const less = m[1] ? m[2][0] === '<' : m[7][0] === '>', open = !(m[2] || m[7]).endsWith('='), v = (m[3] || m[5]) * PX[m[4] || m[6]]; let s = v; if (less && open) s = v === 700 || v === 360 || v === 1024 || v === 1366 ? v - 0.02 : v; if (!less && open) s = v === 480 ? 480.02 : v + 0.02; bad(`${less ? 'max' : 'min'}-${m[1] || m[8]}`, Math.round(s * 100) / 100, m[0]); }
  }
  for (const r of sheet.rules) for (const m of quiet(r.pre).matchAll(FOREIGN_CLASS)) if (/[.\["]$/.test(r.pre.slice(0, m.index + 1)) || r.pre[m.index] === '.') push('foreign', r, m[1], r.pre.slice(0, 60), 'своё имя без чужой приставки');
  return { faults: out.map((f) => ({ file, ...f })), own };
}

const JS_PROP = '(?:padding|margin)(?:Top|Right|Bottom|Left|Inline|Block)?(?:Start|End)?|(?:row|column)?[gG]ap|border(?:TopLeft|TopRight|BottomLeft|BottomRight)?Radius|fontSize|font', CSS_PROP = '(?:padding|margin)(?:-[a-z]+)*|(?:row-|column-)?gap|border(?:-[a-z]+)*-radius|font-size|font';
const closed = (s) => { let d = 0; for (let i = 0; i < s.length; i++) if (s[i] === '{') d++; else if (s[i] === '}' && --d === 0) return i + 1; return s.length; };
/** a sheet that travels alone (the page that says "not found", the one without a network): no tokens there, so its numbers must be steps of the scale themselves */
export function lintAlone(css) {
  const step = (rule, text) => { const x = lengths(text)[0]; if (!x || !/^(?:px|rem)$/.test(x.unit)) return true; const px = Math.abs(x.n * PX[x.unit]), t = rule === 'space' ? [SCALE.space] : rule === 'font' ? [SCALE.font] : rule === 'height' ? [SCALE.height, SCALE.key] : rule === 'icon' ? [SCALE.icon] : [SCALE.radius, SCALE.edge]; return rule === 'font' && px >= 33 ? true : t.some((o) => Object.values(o).includes(px)); };
  return lintCss(css, '').faults.filter((f) => f.rule === 'radius' ? lengths(f.key).some((x) => x.n * (PX[x.unit] || 1) > 7 && !step('radius', x.text)) : /^(?:space|font|height|icon)$/.test(f.rule) ? !step(f.rule, f.key) : f.rule === 'media' || f.rule === 'foreign');
}
/** faults of a page or a script */
export function lintText(src, file) {
  const out = [], line = lineOf(src), html = file.endsWith('.html'), rows = src.split('\n'); let own = 0; const free = new Set();
  if (/\bown:/.test(src)) rows.forEach((r, i) => { for (const m of r.matchAll(/(?:\/\*|\/\/|<!--)\s*own:(.*?)(?=\*\/|-->|$)/g)) { if (m[1].trim().length < 8 || !/[a-zа-яё]{3}/i.test(m[1])) out.push({ rule: 'own', key: 'own', line: i + 1, what: m[0].slice(0, 60), near: 'написать, чем меряется вещь' }); else { own++; free.add(i + 1); } } });
  const inNote = (o) => { const a = src.lastIndexOf('\n', o - 1) + 1, h = src.slice(a, o); if (/(?:^|[\s;{}),])\/\/(?!.*["'`]\s*[,)])/.test(h)) return true; const p = h.lastIndexOf('/*'); return p >= 0 && h.indexOf('*/', p) < 0; };
  const push = (rule, o, key, what, near) => { const L = line(o); if (!free.has(L) && !(!html && inNote(o))) out.push({ rule, key: `${rule} ${key}`, line: L, what: what.replace(/\s+/g, ' ').slice(0, 110), near }); };
  const sheetIn = (css, o) => { for (const f of lintAlone(css)) push(f.rule, o + (css.split('\n').slice(0, f.line - 1).join('\n').length), f.key.slice(f.rule.length + 1), f.what, f.near); };
  for (const m of src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) sheetIn(m[1], m.index + m[0].indexOf('>') + 1);
  if (html) { const t = src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')); for (const m of t.matchAll(/\sstyle\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/gi)) push('style', m.index + 1, m[1].replace(/^["']|["']$/g, '').slice(0, 60), m[0].trim(), 'класс в таблице стилей'); }
  else {
    for (const m of src.matchAll(/style\s*=\s*\\?["']([^"'`<>]*)/g)) if (new RegExp(`(?:^|;)\\s*(?:${CSS_PROP})\\s*:`).test(m[1])) push('js', m.index, 'style=' + m[1].slice(0, 50), m[0], 'класс в таблице стилей');
    for (const m of src.matchAll(new RegExp(`\\.style\\.(${JS_PROP})\\s*(?:=(?!=)|\\+=)\\s*(''|""|\`\`|null)?`, 'g'))) if (!m[2]) push('js', m.index, 'style.' + m[1], src.slice(m.index, src.indexOf('\n', m.index)).slice(0, 80), 'класс или переменная детали, значение берёт таблица стилей'); // (an empty value takes the style away again: free)
    for (const m of src.matchAll(new RegExp(`\\.style\\[\\s*['"](${JS_PROP}|${CSS_PROP})['"]\\s*\\]\\s*=(?!=)|style\\.setProperty\\(\\s*['"](${CSS_PROP})['"]`, 'g'))) push('js', m.index, 'style.' + (m[1] || m[2]), m[0], 'класс или переменная детали');
    for (const m of src.matchAll(/setProperty\(\s*['"`](--[\w-]+)['"`]\s*,?\s*(?:['"`](-?[\d.]+(?:px|r?em))['"`])?/g)) if (isToken(m[1])) push('token', m.index, m[1], m[0] + '…)', 'токен объявлен один раз, в блоке TOKENS'); else if (m[2]) push('js', m.index, m[1] + ':' + m[2], m[0], 'число стоит в таблице стилей, скрипт пишет только то, что намерил');
    // other ways to the same place: the attribute, a name for the style object, a map, a rule made of a string, a style on its way in an animation
    const PX_WORDS = new RegExp(`(?:^|[;{\\s"'\`])(${CSS_PROP})\\s*:\\s*[^;}"'\`]*?\\d(?:px|r?em|v[wh])`);
    for (const m of src.matchAll(/(?:setAttribute\(\s*['"`]style['"`]\s*,|attributeStyleMap\.set\(|\.insertRule\(|\.style\s*=(?!=))\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) if (PX_WORDS.test(m[2]) || (m[0].startsWith('attributeStyleMap') && new RegExp(`^(?:${CSS_PROP})$`).test(m[2]))) push('js', m.index, m[0].slice(0, 50), m[0], 'класс в таблице стилей');
    for (const m of src.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*[\w.$\[\]()'"#]+\.style\s*[,;\n]/g)) { const n = m[1].replace(/\$/g, '\\$'); for (const k of src.slice(m.index, m.index + 3000).matchAll(new RegExp(`(?<![\\w.$])${n}\\.(${JS_PROP})\\s*=(?!=)\\s*(''|""|null)?`, 'g'))) if (!k[2]) push('js', m.index + k.index, 'style.' + k[1], k[0], 'класс или переменная детали'); }
    for (const m of src.matchAll(/\.style\.zoom\s*=(?!=)\s*(?!''|"")/g)) push('js', m.index, 'style.zoom', m[0], 'ступени в таблице стилей');
    for (const m of src.matchAll(/(['"])((?:\\.|(?!\1)[^\\\n])*\{(?:\\.|(?!\1)[^\\\n])*\})\1/g)) if (/[.#\w][^{}]*\{[^{}]*:[^{}]*\}/.test(m[2]) && PX_WORDS.test(m[2])) sheetIn(m[2], m.index + 1);
    for (const m of src.matchAll(/(?:cssText\s*\+?=|Object\.assign\(\s*[\w.$[\]]*\.style\s*,)\s*/g)) { const s = src.slice(m.index + m[0].length, m.index + m[0].length + 400), body = s[0] === '{' ? s.slice(0, closed(s)) : (/^(['"`])(?:\\.|(?!\1)[^\\])*\1/.exec(s) || [''])[0]; const f = new RegExp(s[0] === '{' ? `[{,]\\s*['"]?(${JS_PROP}|${CSS_PROP})['"]?\\s*:` : `(?:^.|;)\\s*(${CSS_PROP})\\s*:\\s*(?!0\\s*[;'"\`])`).exec(body); if (f) push('js', m.index, 'style.' + f[1], (m[0] + body).slice(0, 90), 'класс в таблице стилей'); }
  }
  for (const m of src.matchAll(/(?:\bclass(?:Name)?\s*=\s*\\?["'`]|classList\.(?:add|toggle|remove|replace)\(\s*["'`])([^"'`]*)/g)) for (const f of m[1].matchAll(FOREIGN_CLASS)) push('foreign', m.index, f[1], m[0], 'своё имя без чужой приставки');
  for (const m of src.matchAll(FOREIGN_VAR)) if (!/^--ds-[a-z]+$/.test(m[0]) || /^--ds-(?:space|text|icon|link|font)$/.test(m[0])) push('foreign', m.index, m[0], m[0], 'наши имена: --s-, --t-, --cut-, --h-');
  return { faults: out.map((f) => ({ file, ...f })), own };
}

// ───────── the project
const SERVER = 'server.js', nameOf = (f) => path.posix.join('public', f); // (the server writes one page of its own, "not found")
const walk = (dir, at = '') => fs.readdirSync(path.join(dir, at), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (at === '' && e.name === 'vendor' ? [] : walk(dir, path.posix.join(at, e.name))) : /\.(?:css|html|js)$/.test(e.name) ? [path.posix.join(at, e.name)] : []).sort();
export function load(root) {
  const dir = path.join(root, 'public'), names = [...walk(dir), ...(fs.existsSync(path.join(root, SERVER)) ? ['../' + SERVER] : [])], text = Object.fromEntries(names.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')])), sheets = Object.fromEntries(names.filter((f) => f.endsWith('.css')).map((f) => [f, parseCss(text[f])]));
  const known = new Set(['--safe-t', '--safe-r', '--safe-b', '--safe-l']); for (const s of Object.values(sheets)) { for (const d of s.decls) if (d.prop.startsWith('--')) known.add(d.prop); for (const a of s.ats) { const m = /^@property\s+(--[\w-]+)/i.exec(a.pre); if (m) known.add(m[1]); } } for (const f of names) if (!f.endsWith('.css')) for (const m of text[f].matchAll(/['"`;{\s](--[a-z][\w-]*)['"`]?\s*[:,\]=]/g)) known.add(m[1]);
  const isControl = controlsOf(names.filter((f) => !f.endsWith('.css') && f !== 'sw.js' && f !== '../' + SERVER).map((f) => text[f])), design = fs.existsSync(path.join(root, 'DESIGN.md')) ? new Set(fs.readFileSync(path.join(root, 'DESIGN.md'), 'utf8').match(/--[a-z][a-z0-9-]*/g)) : null;
  if (design) for (const s of 'trbl') design.add('--safe-' + s);
  return { root, names, text, sheets, ctx: { isControl, vars: localVars(Object.values(sheets), isControl), design, known } };
}
export function lintProject(p, only = null) {
  const faults = [], own = {}; for (const f of p.names) { const name = nameOf(f); if (only && !only.includes(name)) continue; const r = f.endsWith('.css') ? lintCss(p.text[f], name, p.ctx, p.sheets[f]) : lintText(p.text[f], name); faults.push(...r.faults); if (r.own) own[name] = r.own; if (f === 'styles.css' && !BLOCK.test(p.text[f])) faults.push({ file: name, rule: 'token', key: 'token нет блока', line: 1, what: 'нет блока /*==TOKENS==*/', near: 'node scripts/design-tokens.mjs --write' }); }
  return { faults, own };
}
const tally = (faults) => { const t = {}; for (const f of faults) (t[f.file] ??= {})[f.key] = (t[f.file][f.key] || 0) + 1; return t; };
/** what is there against what was written down: { fresh: faults, stale: words, moreOwn } */
export function compare(res, base, files) {
  const now = tally(res.faults), fresh = [], stale = [], own = []; for (const f of res.faults) { const had = base.known?.[f.file]?.[f.key] || 0; if (now[f.file][f.key] > had) fresh.push({ ...f, had, now: now[f.file][f.key] }); }
  for (const [file, list] of Object.entries(base.known || {})) if (!files || files.includes(file)) for (const [k, n] of Object.entries(list)) if ((now[file]?.[k] || 0) < n) stale.push(`${file}: «${k}» записано ${n}, осталось ${now[file]?.[k] || 0}`);
  for (const file of new Set([...Object.keys(base.own || {}), ...Object.keys(res.own)])) if (!files || files.includes(file)) { const a = res.own[file] || 0, b = base.own?.[file] || 0; if (a > b) own.push(`${file}: пометок own ${a}, записано ${b}. Поднять число может только владелец`); else if (a < b) stale.push(`${file}: пометок own записано ${b}, осталось ${a}`); }
  return { fresh, stale, own };
}
export const LIST = 'scripts/design-lint.json';
const ABOUT = 'Старые ошибки вёрстки, которые ещё не исправлены: «правило число» и сколько раз. Числа только уменьшаются: node scripts/design-lint.mjs --update. Правила в DESIGN.md, раздел 7.';
export const readList = (root) => { try { return JSON.parse(fs.readFileSync(path.join(root, LIST), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw new Error(`${LIST} не читается: ${e.message}`); } };
export const writeList = (root, res, own = res.own) => { const sort = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))), known = Object.fromEntries(Object.entries(sort(tally(res.faults))).map(([f, l]) => [f, sort(l)])); fs.writeFileSync(path.join(root, LIST), JSON.stringify({ about: ABOUT, own: sort(own), known }, null, 1) + '\n'); };
const row = (f) => `${f.file}:${f.line}  ${SAY[f.rule]}: ${f.what}\n    вместо этого: ${f.near}${f.had ? `\n    (такое уже есть ${f.had} раз, стало ${f.now}: новое одно из этих мест)` : ''}`;
const rootOf = (file) => { for (let d = path.dirname(file); ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, 'public', 'styles.css')) && fs.existsSync(path.join(d, 'DESIGN.md'))) return d; if (d === path.dirname(d)) return null; } };
const atHead = (root, name) => { const r = spawnSync('git', ['-C', root, 'show', 'HEAD:' + name], { encoding: 'utf8', maxBuffer: 1 << 26 }); return r.status === 0 ? r.stdout : null; };

function hook() { // never in the way of anything but a new fault of a page file
  let root, name; try { const e = JSON.parse(fs.readFileSync(0, 'utf8')); let file = path.resolve(e.cwd || '.', e.tool_input?.file_path || e.tool_response?.filePath || ''); if (!fs.existsSync(file)) return 0; file = fs.realpathSync(file); root = rootOf(file); if (!root) return 0;
    name = path.relative(root, file).split(path.sep).join('/'); if (!(name === SERVER || /^public\/(?!vendor\/).*\.(?:css|html|js)$/.test(name))) return 0;
  } catch { return 0; }
  let base; try { base = readList(root); if (!base) throw new Error(`нет ${LIST}`); } catch (e) { process.stderr.write(`design-lint не с чем сравнить: ${e.message}. Верни список: git checkout HEAD -- ${LIST}\n`); return 2; }
  const p = load(root), res = lintProject(p, [name]), { fresh } = compare(res, base, [name]), own = [], now = res.own[name] || 0;
  if (now > (base.own?.[name] || 0)) { const was = atHead(root, name), had = was === null ? 0 : (name.endsWith('.css') ? lintCss(was, name, p.ctx) : lintText(was, name)).own; if (now > had) own.push(`${name}: пометок own ${now}, до правки ${had}. Поднять число может только владелец`); } // (marks that stood there before this edit are not the fault of who edits now)
  if (!fresh.length && !own.length) return 0;
  process.stderr.write(`DESIGN.md, раздел 7: в ${name} новых ошибок вёрстки ${fresh.length + own.length}. Исправь их сейчас, потом сними страницу (раздел 9).\n\n` + [...fresh.slice(0, 20).map(row), ...own].join('\n') + (fresh.length > 20 ? `\n… и ещё ${fresh.length - 20}: node scripts/design-lint.mjs ${name}` : '') + '\n'); return 2;
}
function main(args) {
  if (args.includes('--hook')) return hook();
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), opt = new Set(args.filter((a) => a.startsWith('--'))), t0 = performance.now(), odd = [...opt].filter((o) => !['--json', '--update', '--all'].includes(o)); if (odd.length) { console.error(`Не знаю ${odd.join(' ')}. Есть: имена файлов, --all, --json, --update, --hook`); return 1; }
  const p = load(root), some = args.filter((a) => !a.startsWith('--')).map((a) => path.relative(root, fs.existsSync(path.resolve(root, a)) ? path.resolve(root, a) : path.resolve(a)).split(path.sep).join('/')), there = p.names.map(nameOf), files = some.length ? some.filter((f) => there.includes(f)) : null, no = some.filter((f) => !there.includes(f));
  if (no.length) { console.error('Не файл страницы (public/**/*.css, *.html, *.js без vendor и server.js): ' + no.join(', ')); return 1; }
  const res = lintProject(p, files), list = readList(root), base = list || { own: {}, known: {} }, { fresh, stale, own } = compare(res, base, files);
  if (opt.has('--update')) {
    if (files) { console.error('--update считает весь проект, без имён файлов'); return 1; }
    if (list && (fresh.length || own.length)) { console.error([...fresh.map(row), ...own].join('\n') + `\n\nСписок не записан: новых ошибок ${fresh.length + own.length}, а числа могут только уменьшаться. Исправь их или поставь токен.`); return 1; }
    writeList(root, res); console.log(list ? (stale.length ? `Список уменьшен:\n  ${stale.join('\n  ')}` : 'Список и так верен.') : 'Записан первый список.'); console.log(`Старых ошибок ${res.faults.length}, пометок own ${Object.values(res.own).reduce((a, b) => a + b, 0)}.`); return 0;
  }
  const total = {}; for (const f of res.faults) total[f.rule] = (total[f.rule] || 0) + 1; const marks = Object.values(res.own).reduce((a, b) => a + b, 0), ok = !fresh.length && !own.length && !stale.length;
  if (opt.has('--json')) { console.log(JSON.stringify({ ok, fresh, stale, own, marks, total, all: res.faults }, null, 1)); return ok ? 0 : 1; }
  if (opt.has('--all')) for (const f of res.faults) console.log(row(f)); else for (const f of fresh) console.log(row(f)); for (const s of own) console.log(s);
  if (stale.length) console.log(`Список старых ошибок больше, чем их осталось (node scripts/design-lint.mjs --update):\n  ${stale.slice(0, 30).join('\n  ')}${stale.length > 30 ? `\n  … и ещё ${stale.length - 30}` : ''}`);
  console.log(`${ok ? 'Чисто' : 'Есть ошибки'}: новых ${fresh.length + own.length}, старых ${res.faults.length - fresh.length} (${Object.entries(total).map(([k, v]) => `${SAY[k]} ${v}`).join(', ') || 'нет'}), пометок own ${marks}, ${Math.round(performance.now() - t0)} мс.`); return ok ? 0 : 1;
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
