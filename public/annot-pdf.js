// Glass — "Открыть PDF или картинки": loaded only when a file has been chosen. Everything happens on this device: the file never leaves it, only the pictures of the chosen pages do (to the people in the call).
// PDF: pdf.js (Mozilla, Apache-2.0), served from this site (/vendor/pdfjs), in a worker. A PDF cannot run scripts here: the scripting engine of pdf.js (pdf.sandbox) is not even on the server, eval is off and the page's CSP forbids it, links and form actions are not drawn as live things;
// it cannot reach the network: it is read from memory, and the CSP allows connections to this site only.
import { BG } from './annot-pages.js?v=1';
const LONG = 2560, FILE_BIG = 100 * 1024 * 1024, TARGET = 1.1 * 1024 * 1024, PAPER = '#ffffff';
const toBlob = (cv, type, q) => new Promise((res) => { try { cv.toBlob((b) => res(b), type, q); } catch { res(null); } });
const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
let lib = null;
const form = (n) => { try { return new Intl.PluralRules(document.documentElement.lang || 'ru').select(n); } catch { return 'other'; } }; // (one page, two pages, five pages)
const engine = () => (lib ||= import('/vendor/pdfjs/pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs'; return m; }).catch((e) => { lib = null; throw Object.assign(e, { engine: true }); }));

async function encode(cv) { // the smallest file that keeps small print sharp: WebP where the browser writes it, else JPEG
  let c = cv; for (let round = 0; round < 4; round++) {
    for (const q of [0.86, 0.76, 0.64]) { let b = await toBlob(c, 'image/webp', q); if (!b || b.type !== 'image/webp') b = await toBlob(c, 'image/jpeg', q); if (!b) throw new Error('encode'); if (b.size <= (q > 0.7 ? TARGET : BG.max)) return { blob: b, w: c.width, h: c.height, m: b.type }; }
    const n = document.createElement('canvas'); n.width = Math.round(c.width * 0.8); n.height = Math.round(c.height * 0.8); const g = n.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n.width, n.height); if (c !== cv) c.width = 0; c = n;
  } throw new Error('big');
}
const frame = (w, h) => { // the sheet a picture of w x h stands on: itself, or white margins when it is extremely long
  let W = w, H = h; if (w / h > 3.9) H = Math.ceil(w / 3.9); else if (h / w > 3.3) W = Math.ceil(h / 3.3); return [Math.max(16, W), Math.max(16, H), (W - w) / 2, (H - h) / 2]; };
async function fromPicture(file) {
  const url = URL.createObjectURL(file); let src, w, h, done = () => URL.revokeObjectURL(url);
  try { const im = new Image(); im.decoding = 'async'; im.src = url; await im.decode(); src = im; w = im.naturalWidth; h = im.naturalHeight; } catch { done(); src = await createImageBitmap(file); w = src.width; h = src.height; done = () => src.close?.(); }
  try { if (!(w > 0 && h > 0)) throw new Error('size'); const k = Math.min(1, LONG / Math.max(w, h)), pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k)), [W, H, x, y] = frame(pw, ph), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, pw, ph); const r = await encode(cv); cv.width = 0; return r; } finally { done(); }
}
async function drawPdf(doc, no, long, job) { // one page of the file on a canvas
  const page = await wait(doc.getPage(no), 20000); try { const v1 = page.getViewport({ scale: 1 }); const v = page.getViewport({ scale: long / Math.max(v1.width, v1.height) }), w = Math.max(1, Math.floor(v.width)), h = Math.max(1, Math.floor(v.height)), [W, H, x, y] = frame(w, h), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { alpha: false }); g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
    const task = page.render({ canvas: cv, canvasContext: g, viewport: v, transform: x || y ? [1, 0, 0, 1, x, y] : undefined, background: PAPER }); if (job) job.task = task; await wait(task.promise, 60000).catch((e) => { task.cancel(); throw e; }); return cv; } finally { page.cleanup(); if (job) job.task = null; }
}
import { scene2 } from './art.js?v=1';
export function parseRange(s, max) { // "3, 12-15", "12 - 15", "с 12 по 15" -> Set of numbers
  const out = new Set(); for (const m of String(s).matchAll(/(\d+)(?:\s*(?:[-\u2010-\u2015\u2212\u2026]|\.{2,3}|по|to)\s*(\d+))?/gi)) { if (m[1].length > 5 || m[2]?.length > 5) continue; let a = +m[1], b = m[2] ? +m[2] : a; if (a > b) [a, b] = [b, a]; for (let i = Math.max(1, a); i <= Math.min(max, b); i++) out.add(i); } return out;
}
const showRange = (set) => { const a = [...set].sort((x, y) => x - y), out = []; for (let i = 0; i < a.length;) { let j = i; while (a[j + 1] === a[j] + 1) j++; out.push(j > i ? a[i] + '-' + a[j] : a[i]); i = j + 1; } return out.join(', '); };

export async function openFiles(files, E) { // E: { A, t, esc, toast, live, again() }
  const { A, t, esc } = E, room = () => BG.pages - A.order.length + (blank() ? 1 : 0), blank = () => { const p = A.page(); return !!p && A.pg === A.lead && !p.bg && !A.strokes.size && !A.objs.size; };
  let dlg = null, doc = null, load = null, closed = false; const list = [...files], isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''), isPic = (f) => (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|avif|bmp|gif)$/i.test(f.name || '')) && f.type !== 'image/svg+xml' && !/\.svg$/i.test(f.name || '');
  const kill = () => { try { load?.destroy()?.catch?.(() => {}); } catch {} load = doc = null; };
  function dialog() { if (dlg) return dlg; dlg = document.createElement('dialog'); dlg.className = 'bk-dlg'; dlg.id = 'pgImport'; dlg.setAttribute('aria-labelledby', 'imT'); dlg.innerHTML = '<h2 id="imT"></h2><div class="im-body" id="imBody"></div><div class="im-foot" id="imFoot"></div>'; document.body.appendChild(dlg); dlg.addEventListener('close', () => { closed = true; const d = dlg; dlg = null; d?.remove(); if (!E.keep) kill(); E.keep = false; }); dlg.showModal(); return dlg; }
  const q = (s) => dlg?.querySelector(s), paint = (title, body, foot) => { dialog(); q('#imT').textContent = title; q('#imBody').innerHTML = body; q('#imFoot').innerHTML = foot; const c = q('[data-i="cancel"]'); if (c) c.onclick = () => dlg?.close(); const o = q('[data-i="other"]'); if (o) o.onclick = () => { dlg?.close(); E.again(); }; };
  const B = (i, k, cls = 'ghost', n) => `<button type="button" class="btn lg ${cls}" data-i="${i}">${esc(t(k, n))}</button>`;
  const fail = (k, v) => { E.lastFail = k; paint(t('imT'), `<p class="im-err" role="alert">${esc(t(k, v))}</p>`, B('cancel', 'imCancel') + B('other', 'imOther', 'primary')); };
  if (!A.canTurn()) return E.toast({ icon: 'alert', text: t('imLeader'), dwell: 3500 }); if (!list.length) return undefined;
  const KIND = E.apple ? 'imKindA' : 'imKind', pdf = list.find(isPdf), pics = list.filter((f) => !isPdf(f) && isPic(f)), odd = list.length - pics.length - (pdf ? 1 : 0); if (!pdf && !pics.length) return fail(KIND); if (!pdf && odd) E.toast({ icon: 'alert', text: t(KIND), dwell: 6000 });
  if (pdf && list.length > 1) E.toast({ icon: 'file', text: t('imRest', { name: String(pdf.name || 'PDF').slice(0, 40) }), dwell: 8000 }); // (one PDF at a time: its pages are chosen in a window)
  if (!pdf) return make(pics.slice(0, Math.max(0, room())).map((f) => ({ run: () => fromPicture(f), name: f.name })), pics.length);
  if (pdf.size > FILE_BIG) return fail('imBig'); paint(t('imT'), `<p class="im-wait" role="status"><svg class="ic turns" aria-hidden="true"><use href="#i-spin"/></svg>${esc(t('imOpen'))}</p>`, B('cancel', 'imCancel'));
  let L; try { L = await engine(); } catch { if (!closed) fail('imNoEngine'); return undefined; } if (closed) return undefined;
  try {
    const data = new Uint8Array(await pdf.arrayBuffer()); if (closed) return undefined; const V = '/vendor/pdfjs/';
    load = L.getDocument({ data, isEvalSupported: false, enableXfa: false, disableRange: true, disableStream: true, disableAutoFetch: true, cMapUrl: V + 'cmaps/', cMapPacked: true, standardFontDataUrl: V + 'standard_fonts/', wasmUrl: V + 'wasm/', iccUrl: undefined, verbosity: 0 });
    load.onPassword = (give, why) => { const bad = why === L.PasswordResponses.INCORRECT_PASSWORD; paint(t('imPassT'), `<form id="imPF" class="im-key">${scene2('key')}<div class="im-kf"><p class="im-p">${esc(t('imPassP'))}</p><input class="input" id="imPass" type="password" autocomplete="off" maxlength="128" aria-label="${esc(t('imPassL'))}">${bad ? `<p class="im-err" role="alert">${esc(t('imPassBad'))}</p>` : ''}</div></form>`, B('cancel', 'imCancel') + B('go', 'imPassGo', 'primary')); const go = (e) => { e?.preventDefault(); const v = q('#imPass').value; if (v) give(v); }; q('#imPF').onsubmit = go; q('[data-i="go"]').onclick = go; q('#imPass').focus(); };
    doc = await load.promise;
  } catch (e) { if (!closed) { kill(); fail('imBroken'); } return undefined; }
  if (closed) return kill(); const n = doc.numPages, free = room(); if (n < 1) return fail('imBroken'); if (free < 1) return fail('pgFull');
  const mk = (nos) => make(nos.map((no) => ({ no, run: async (job) => { const cv = await drawPdf(doc, no, LONG, job); const r = await encode(cv); cv.width = 0; return r; } })), nos.length, true);
  if (n === 1) { E.keep = true; dlg?.close(); return mk([1]); }

  // ---------- which pages ----------
  let pick = new Set(n <= free && n <= 12 ? Array.from({ length: n }, (_, i) => i + 1) : []); const first = [];
  paint(t('imPick'), `<p class="im-p">${esc(t('imCount_' + form(n), { n, m: free }))}</p><div class="im-tools"><label class="im-range"><span>${esc(t('imRange'))}</span><input class="input" id="imRange" inputmode="text" autocomplete="off" placeholder="${esc(t('imRangePh'))}" maxlength="120"></label><button type="button" class="btn sm ghost" id="imAll"></button></div><div class="im-grid" id="imGrid" role="group" aria-label="${esc(t('imPick'))}"></div>`, B('cancel', 'imCancel') + `<button type="button" class="btn lg primary" data-i="add"></button>`);
  const grid = q('#imGrid'), add = q('[data-i="add"]'), all = q('#imAll'), rng = q('#imRange'), D = dlg; const frag = document.createDocumentFragment();
  for (let i = 1; i <= Math.min(n, 1500); i++) { const b = document.createElement('button'); b.type = 'button'; b.className = 'im-it'; b.dataset.n = i; b.setAttribute('role', 'checkbox'); b.setAttribute('aria-label', t('imPage', { n: i })); b.innerHTML = `<span class="im-th"></span><span class="im-no tnum">${i}</span><i class="im-ck" aria-hidden="true"><svg class="ic ic-s"><use href="#i-check"/></svg></i>`; frag.appendChild(b); first.push(b); } grid.appendChild(frag);
  const sync = (typed) => { first.forEach((b, i) => { b.setAttribute('aria-checked', String(pick.has(i + 1))); }); add.disabled = !pick.size; add.textContent = pick.size ? t('imAdd_' + form(pick.size), { n: pick.size }) : t('imNone'); all.textContent = t(pick.size ? 'imAllOff' : 'imAllOn'); all.hidden = !pick.size && n > free; if (!typed) rng.value = pick.size === n ? '' : showRange(pick); };
  grid.onclick = (e) => { const b = e.target.closest('.im-it'); if (!b) return; const i = +b.dataset.n; if (pick.has(i)) pick.delete(i); else if (pick.size >= free) return flash(); else pick.add(i); sync(); };
  const flash = () => { const p = q('.im-p'); p.classList.remove('is-warn'); void p.offsetWidth; p.classList.add('is-warn'); E.live(p.textContent); };
  rng.oninput = () => { const s = parseRange(rng.value, n), a = [...s]; if (a.length > free) flash(); pick = new Set(a.slice(0, free)); sync(true); const f = a[0] && first[a[0] - 1]; if (f) grid.scrollTop = f.offsetTop - grid.offsetTop - 8; };
  all.onclick = () => { pick = pick.size ? new Set() : new Set(Array.from({ length: Math.min(n, free) }, (_, i) => i + 1)); sync(); };
  add.onclick = () => { const nos = [...pick].sort((a, b) => a - b); E.keep = true; D.close(); mk(nos); }; sync();
  const Q = []; let busy = false; const io = new IntersectionObserver((es) => { for (const x of es) if (x.isIntersecting && !x.target.dataset.q) { x.target.dataset.q = 1; Q.push(x.target); } else if (!x.isIntersecting && x.target.dataset.q === '1') { const i = Q.indexOf(x.target); if (i >= 0) { Q.splice(i, 1); x.target.dataset.q = ''; } } feed(); }, { root: grid, rootMargin: '120px' });
  async function feed() { if (busy) return; busy = true; while (Q.length && dlg === D && doc) { const b = Q.shift(); b.dataset.q = 2; try { const cv = await drawPdf(doc, +b.dataset.n, 260); cv.setAttribute('aria-hidden', 'true'); b.firstChild.appendChild(cv); } catch { /* the number is enough */ } } busy = false; }
  first.forEach((b) => io.observe(b)); return undefined;

  // ---------- making the pages: one after another, the first is on everybody's screen at once ----------
  async function make(jobs, asked, isDoc) {
    if (!jobs.length) return E.toast({ kind: 'err', icon: 'alert', text: t('pgFull'), dwell: 4500 }); const N = jobs.length, job = { stop: false, task: null }, s0 = A.sess?.s, here = () => A.sess?.kind === 'board' && A.sess.s === s0, before = A.order.map((p) => p.id), done = []; let made = 0, at = A.pg, fill = blank(); E.busy = true;
    const it = N > 1 ? E.toast({ icon: 'file', text: t('imWork', { i: 1, n: N }), sticky: true, actions: [{ label: t('imStop'), run: () => { job.stop = true; job.task?.cancel(); } }] }) : null, say = (s) => { const b = it?.el.querySelector('.t-body'); if (b) b.textContent = s; };
    for (let i = 0; i < N && !job.stop && here(); i++) { // (here: the board it was started on. Closed, or put aside by a share: the rest does not go to the next board)
      say(t('imWork', { i: i + 1, n: N })); const j = jobs[i]; let pic = null; try { pic = await j.run(job); } catch (e) { if (job.stop || !here()) break; console.warn('page', e?.message); E.toast({ kind: 'err', icon: 'alert', text: j.no ? t('imFail', { n: j.no }) : t('imPicBad', { name: String(j.name || '').slice(0, 40) }), dwell: 6000, ...(j.no ? {} : { actions: [{ label: t('imOther'), run: () => E.again() }] }) }); continue; }
      let r = null; for (let k = 0; k < 5 && here() && !job.stop; k++) { // (a short break in the connection does not lose the page)
        while (!A.pgs.has(at)) { if (!done.length) { at = A.pg; break; } done.pop(); at = done.at(-1) ?? A.pg; } // (the page before it was deleted meanwhile)
        r = await A.addBg(pic, { at, fill: fill && !made, go: !made, again: k > 0, not: fill && !made ? [] : [...before, ...done] }); if (r.ok || (r.why !== 'net' && r.why !== 'busy')) break; for (let z = 0; z < 10 && here() && !job.stop; z++) await new Promise((y) => setTimeout(y, 250));
      }
      if (!r?.ok) { if (r && here() && !job.stop) E.fail(r.why); break; } at = r.id; done.push(at); made++;
    }
    const gone = !here(), all = Math.max(N, asked || 0); E.busy = false; if (it) E.dismiss(it); if (isDoc) kill();
    if (gone && made < all) E.toast({ icon: 'alert', text: t('imGone', { n: made, m: all }), dwell: 6000 }); else if (job.stop) E.toast({ icon: 'check', text: t('imStopped', { n: made }), dwell: 3000 }); else if (made === N && all > N) E.toast({ icon: 'alert', text: t('imPart', { n: made, m: all }), dwell: 7000 }); else if (made && N > 1) E.toast({ icon: 'check', text: t('imDone', { n: made }), dwell: 3000 }); return made;
  }
}

// ---------- all pages as one PDF: every page is a JPEG picture (the page, and everybody's ink on it) ----------
export async function savePdf(E) {
  const { A, t } = E, pages = [...A.order], N = pages.length, miss = [], s0 = A.sess?.s, W = {}, it = E.toast({ icon: 'save', text: t('svWork', { i: 1, n: N }), sticky: true, actions: [] }), say = (s) => { const b = it.el.querySelector('.t-body'); if (b) b.textContent = s; }, parts = [], off = [], enc = new TextEncoder(); let len = 0;
  const put = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; }, obj = (i, s) => { off[i] = len; put(`${i} 0 obj\n${s}\nendobj\n`); };
  try {
    put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n'); let made = 0, cut = false; const kids = []; A.P.again();
    for (let i = 0; i < N; i++) { say(t('svWork', { i: i + 1, n: N })); const p = pages[i], shut = () => A.sess?.s !== s0; if (shut()) { cut = true; break; } if (!A.pgs.has(p.id)) continue; const pic = await A.P.ready(p, W); if (shut()) { cut = true; break; } if (!A.pgs.has(p.id)) continue; if (!pic) miss.push(i + 1);
      await A.inPage(p.id, () => A.O.ready()); /* (the signs in the texts of this page) */ if (shut()) { cut = true; break; } const r = await A.inPage(p.id, () => A.sheetNow({ paper: '#fff3e0', ar: p.bg ? p.bg.w / p.bg.ht : (A.sess?.bar || 160) / 100, type: 'image/jpeg', q: 0.88, maxW: 2200 })); A.P.letGo(); if (!r?.blob) throw new Error('page'); const u = new Uint8Array(await r.blob.arrayBuffer()), k = 3 + made * 3, long = 842 / Math.max(r.w, r.h), w = (r.w * long).toFixed(1), h = (r.h * long).toFixed(1), c = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
      obj(k, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I ${k + 1} 0 R>>>>/Contents ${k + 2} 0 R>>`); off[k + 1] = len; put(`${k + 1} 0 obj\n<</Type/XObject/Subtype/Image/Width ${r.w}/Height ${r.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${u.length}>>\nstream\n`); put(u); put('\nendstream\nendobj\n'); obj(k + 2, `<</Length ${c.length}>>\nstream\n${c}\nendstream`); kids.push(`${k} 0 R`); made++; }
    if (!made) throw new Error('closed'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${made}/Kids[${kids.join(' ')}]>>`); const x = len, n = 3 + made * 3; put(`xref\n0 ${n}\n0000000000 65535 f \n`); for (let i = 1; i < n; i++) put(String(off[i]).padStart(10, '0') + ' 00000 n \n'); put(`trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`);
    E.dismiss(it); if (cut) E.toast({ icon: 'alert', text: t('svCut', { n: made, m: N }), dwell: 9000 }); if (miss.length) E.toast({ icon: 'alert', text: t('svMiss', { n: miss.join(', ') }), dwell: 6000 }); return new Blob(parts, { type: 'application/pdf' });
  } catch (e) { console.warn('save pages', e?.message); E.dismiss(it); E.toast({ kind: 'err', icon: 'alert', text: t('svFail'), dwell: 5000 }); return null; }
}
