// node gen-icons.mjs  — renders public/icon.svg to PNG (needs playwright)
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const svg = fs.readFileSync('public/icon.svg', 'utf8'); const b = await chromium.launch(); 
for (const [n, s] of [['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<body style="margin:0">${svg.replace('<svg ', `<svg width="${s}" height="${s}" `)}</body>`); await p.screenshot({ path: 'public/' + n }); }
await b.close();
