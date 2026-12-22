// A small QR code generator of our own (ISO/IEC 18004): bytes only, error correction M, versions 1-10 (up to 213 bytes: a link). Loaded when a code is shown. The result is an SVG with dark squares on a light plate
// and the quiet border the standard asks for, so the camera of a phone reads it from a dark page too.
const EC = [[10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0], [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1]]; // level M per version: [check bytes per block, blocks, data bytes per block, blocks with one byte more]
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = new Uint8Array(512), LOG = new Uint8Array(256); { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function check(data, n) { // Reed-Solomon remainder
  let g = [1]; for (let i = 0; i < n; i++) { const h = new Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= mul(c, EXP[i]); }); g = h; }
  const r = [...data, ...new Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const f = r[i]; if (f) for (let j = 1; j < g.length; j++) r[i + j] ^= mul(g[j], f); } return r.slice(data.length);
}
const bch = (v, poly, bits) => { let r = v << bits; const top = Math.floor(Math.log2(poly)); for (let i = 31 - Math.clz32(r); r && i >= top; i = 31 - Math.clz32(r)) r ^= poly << (i - top); return (v << bits) | r; };
const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => ((y >> 1) + Math.floor(x / 3)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];

export function qrMatrix(text) { // -> array of rows of booleans (true = dark), or null when the text is too long
  const bytes = new TextEncoder().encode(text); let v = 0, cap = 0;
  for (v = 1; v <= 10; v++) { const [, b1, d, b2] = EC[v - 1]; cap = b1 * d + b2 * (d + 1); if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap * 8) break; } if (v > 10) return null;
  const bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8); put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0)); for (let i = 0; data.length < cap; i++) data.push(i % 2 ? 0x11 : 0xec);
  const [n, b1, d, b2] = EC[v - 1], blocks = []; let at = 0; for (let i = 0; i < b1 + b2; i++) { const len = d + (i >= b1 ? 1 : 0); blocks.push(data.slice(at, at + len)); at += len; }
  const ecc = blocks.map((b) => check(b, n)), out = []; for (let i = 0; i <= d; i++) for (const b of blocks) if (i < b.length) out.push(b[i]); for (let i = 0; i < n; i++) for (const e of ecc) out.push(e[i]);
  const N = 17 + 4 * v, M = Array.from({ length: N }, () => new Array(N).fill(null)), set = (x, y, on) => { if (x >= 0 && y >= 0 && x < N && y < N) M[y][x] = !!on; }; // null = free for data
  for (const [cx, cy] of [[3, 3], [N - 4, 3], [3, N - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, r !== 2 && r !== 4); }
  for (let i = 8; i < N - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  const al = ALIGN[v - 1]; for (const cx of al) for (const cy of al) { if ((cx === 6 && (cy === 6 || cy === N - 7)) || (cx === N - 7 && cy === 6)) continue; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }
  const format = (m) => { const f = bch(m, 0x537, 10) ^ 0x5412, b = (i) => (f >> i) & 1; // (level M = 00)
    for (let i = 0; i < 8; i++) set(8, i < 6 ? i : i + 1, b(i)); set(7, 8, b(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, b(i)); for (let i = 0; i < 8; i++) set(N - 1 - i, 8, b(i)); for (let i = 8; i < 15; i++) set(8, N - 15 + i, b(i)); set(8, N - 8, true); };
  format(0); if (v >= 7) { const w = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const a = N - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, (w >> i) & 1); set(b, a, (w >> i) & 1); } }
  const free = []; for (let x = N - 1, up = true; x > 0; x -= 2, up = !up) { if (x === 6) x--; for (let i = 0; i < N; i++) { const y = up ? N - 1 - i : i; for (const c of [x, x - 1]) if (M[y][c] === null) free.push([c, y]); } }
  free.forEach(([x, y], i) => { M[y][x] = i < out.length * 8 && ((out[i >> 3] >> (7 - (i & 7))) & 1) === 1; });
  let best = null, low = Infinity; for (let m = 0; m < 8; m++) { for (const [x, y] of free) if (!MASK[m](x, y)) M[y][x] = !M[y][x]; format(m); const p = penalty(M); if (p < low) { low = p; best = M.map((r) => r.slice()); } for (const [x, y] of free) if (!MASK[m](x, y)) M[y][x] = !M[y][x]; }
  return best;
}
function penalty(M) { // the four rules that keep the pattern easy to read
  const N = M.length; let p = 0, dark = 0; const T = M.map((_, x) => M.map((r) => r[x]));
  for (const G of [M, T]) for (const r of G) { let run = 1; for (let i = 1; i <= N; i++) { if (i < N && r[i] === r[i - 1]) run++; else { if (run >= 5) p += run - 2; run = 1; } } const s = r.map((x) => (x ? 1 : 0)).join(''); for (const f of ['10111010000', '00001011101']) for (let i = s.indexOf(f); i >= 0; i = s.indexOf(f, i + 1)) p += 40; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (M[y][x]) dark++; if (x < N - 1 && y < N - 1 && M[y][x] === M[y][x + 1] && M[y][x] === M[y + 1][x] && M[y][x] === M[y + 1][x + 1]) p += 3; }
  return p + 10 * Math.floor(Math.abs((dark * 100) / (N * N) - 50) / 5);
}
export function qrSvg(text, label = '') { // ivory plate, near-black squares: about 16:1
  const M = qrMatrix(text); if (!M) return ''; const N = M.length, q = 4; let d = '';
  M.forEach((r, y) => { for (let x = 0; x < N; x++) if (r[x]) { let w = 1; while (r[x + w]) w++; d += `M${x + q} ${y + q}h${w}v1h-${w}z`; x += w; } });
  return `<svg class="qr" viewBox="0 0 ${N + 2 * q} ${N + 2 * q}" shape-rendering="crispEdges" role="img" aria-label="${label.replace(/[&<>"]/g, '')}"><rect width="100%" height="100%" fill="#f1ebde"/><path d="${d}" fill="#14100d"/></svg>`;
}
