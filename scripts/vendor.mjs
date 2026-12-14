// Copies browser-side ML/audio assets from node_modules into public/vendor (run on postinstall).
import fs from 'node:fs'; import path from 'node:path';
const nm = 'node_modules', out = 'public/vendor';
const cp = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
try {
  const mp = `${nm}/@mediapipe/tasks-vision`;
  cp(`${mp}/vision_bundle.mjs`, `${out}/mediapipe/vision_bundle.mjs`);
  for (const f of fs.readdirSync(`${mp}/wasm`)) cp(`${mp}/wasm/${f}`, `${out}/mediapipe/wasm/${f}`);
  const ns = `${nm}/@sapphi-red/web-noise-suppressor/dist`;
  cp(`${ns}/index.js`, `${out}/denoise/index.js`);
  cp(`${ns}/rnnoise/workletProcessor.js`, `${out}/denoise/workletProcessor.js`);
  cp(`${ns}/rnnoise.wasm`, `${out}/denoise/rnnoise.wasm`); cp(`${ns}/rnnoise_simd.wasm`, `${out}/denoise/rnnoise_simd.wasm`);
  console.log('vendor assets ready');
} catch (e) { console.warn('vendor copy skipped:', e.message); }
