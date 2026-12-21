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
  for (const f of ['mediapipe/vision_bundle.mjs', 'mediapipe/wasm/vision_wasm_internal.wasm', 'denoise/rnnoise.wasm', 'denoise/index.js']) if (!fs.existsSync(`${out}/${f}`)) throw new Error(`${out}/${f} is missing after the copy`);
  console.log('vendor assets ready');
} catch (e) { // loud on purpose: a silent failure here used to leave /healthz green with no noise suppression and no effects
  console.error('\n!!! vendor assets NOT ready:', e.message, '\n!!! the build must fail, otherwise the site goes live without noise suppression and effects\n'); process.exit(1);
}
