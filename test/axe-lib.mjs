// axe-core for the pages under test. A toast that fades in or out has, for a fifth of a second, less contrast than the one people read: the check waits until such a movement is over, and looks again when the pile of toasts changed meanwhile.
// Nothing is excused: a toast that stands still is judged like everything else.
import { createRequire } from 'node:module'; import fs from 'node:fs';
export const AXE_SRC = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8') + `;(() => { const run = axe.run.bind(axe);
  const moving = () => document.getAnimations().some((a) => { const t = a.effect?.getComputedTiming?.(); return a.playState === 'running' && t && t.endTime < 2000 && a.effect.target?.closest?.('.toasts'); }) || !!document.querySelector('.toast.out, .toast.pre');
  const still = async () => { for (let i = 0; i < 40 && moving(); i++) await new Promise((r) => setTimeout(r, 50)); };
  axe.run = async (...a) => { let r; for (let i = 0; i < 4; i++) { await still(); let n = 0; const o = new MutationObserver(() => n++), box = document.querySelector('#toasts'); if (box) o.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }); r = await run(...a); o.disconnect(); if (!n && !moving()) break; } return r; };
})();0`;
