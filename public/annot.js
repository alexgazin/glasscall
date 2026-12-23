// Glass — shared drawing: ink over a shared screen (or a blank board), live for everybody. Loaded on first use (a share or a board starts), never at page load.
// Strokes live in a coordinate space of their own: integers 0..10000 across the SHARED FRAME (the picture, not the tile), so every screen puts them on the same spot of the picture
// whatever its tile size, aspect or fit. The canvas covers the tile's media box; the picture sits inside it with object-fit:contain, and that rectangle is recomputed on resize / rotation /
// layout change / change of the share's own resolution. Plain 2D canvas: it repaints only on change (rAF), the laser and the remote easing use rAF only while they are active.
import { installObjects, STICKERS, stickerSvg } from './annot-obj.js?v=2';
import { installLesson } from './annot-lesson.js?v=2';
import { shapeOf } from './annot-shape.js?v=1';
import { installPages } from './annot-pages.js?v=1';
export const PAL = ['#d8403a', '#2f63c4', '#d99a1f', '#8a4fb0', '#1c9a78', '#14100d', '#ffffff']; // vermilion, ink blue, ochre, plum, bottle green, ink, white (the same strong inks as in the drawing game): the first five are the default colours of the first five seats. Chosen to stay apart for the common kinds of colour blindness: red (the teacher) is never next to a green of its own lightness, the green is a blue-green and comes last
export const WIDTHS = [20, 38, 70]; // 1/10000 of the frame width: ~4, 7, 13 px on a 1920 px share (never under 1.6 px on screen)
const HL = 4.5, LASER_MS = 1500, FLAG_MS = 1400, MAXC = 10000, SHAPES = 'orna', ZMAX = 6, ZTAP = 2.5; // ZMAX / ZTAP: the most a viewer can zoom the picture, and what a double tap zooms to
/* drawn in scripts/icons.mjs */ const IC = { pen: '<path class="_t" d="M5.2 15.6 14.8 6l3.2 3.2-9.6 9.6z"/><path d="M3 21l1.3-5.3L16.2 3.8a2.3 2.3 0 0 1 3.5 0l.4.4a2.3 2.3 0 0 1 0 3.5L8.2 19.6zM13.8 6.2l3.9 3.9"/><path d="M3 21l1.3-5.3L16.2 3.8a2.3 2.3 0 0 1 3.5 0l.4.4a2.3 2.3 0 0 1 0 3.5L8.2 19.6zM13.8 6.2l3.9 3.9" transform="translate(.5)"/><path class="_b" d="M14 21.3h7"/><path class="_g" d="M7.5 16.3l7.4-7.4"/>', hl: '<path class="_t" d="M9.6 14.4l5.8-5.8 3.7 3.7-5.8 5.8H9.6z"/><path d="M9.2 14.2 16.3 7l4.3 4.3-7.1 7.2H9.2zM13.6 9.8l4.2 4.2M9.2 16.3l-2.7 2.2"/><path d="M9.2 14.2 16.3 7l4.3 4.3-7.1 7.2H9.2zM13.6 9.8l4.2 4.2M9.2 16.3l-2.7 2.2" transform="translate(.5)"/><path class="_b" d="M3.5 21.5h11"/>', laser: '<path class="_t" d="M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0z"/><path class="_s" d="M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0z"/><path class="_b" d="M17.2 12L21.6 12M15.68 15.68L17.23 17.23M12 17.2L12 21.6M8.32 15.68L6.77 17.23M6.8 12L2.4 12M8.32 8.32L6.77 6.77M12 6.8L12 2.4M15.68 8.32L17.23 6.77"/>', o: '<path class="_t" d="M3 12a9 6.4 0 1 0 18 0a9 6.4 0 1 0-18 0z"/><path d="M2.7 12a9.1 6.5 0 1 0 18.2 0a9.1 6.5 0 1 0-18.2 0z"/><path d="M2.7 12a9.1 6.5 0 1 0 18.2 0a9.1 6.5 0 1 0-18.2 0z" transform="translate(.5)"/>', r: '<path class="_t" d="M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1 -1.5 1.5h-15a1.5 1.5 0 0 1 -1.5 -1.5v-10a1.5 1.5 0 0 1 1.5 -1.5z"/><path d="M4.2 5.3h15.2a1.5 1.5 0 0 1 1.5 1.5v10.3a1.5 1.5 0 0 1 -1.5 1.5h-15.2a1.5 1.5 0 0 1 -1.5 -1.5v-10.3a1.5 1.5 0 0 1 1.5 -1.5z"/><path d="M4.2 5.3h15.2a1.5 1.5 0 0 1 1.5 1.5v10.3a1.5 1.5 0 0 1 -1.5 1.5h-15.2a1.5 1.5 0 0 1 -1.5 -1.5v-10.3a1.5 1.5 0 0 1 1.5 -1.5z" transform="translate(.5)"/>', a: '<path d="M4 20 19.5 4.5M10.3 4.2h9.5v9.5"/><path d="M4 20 19.5 4.5M10.3 4.2h9.5v9.5" transform="translate(.5)"/><path class="_g" d="M10.5 16.6l5.3-5.3"/>', eraser: '<path class="_t" d="M4.3 13.8 8.7 9.5l6 6-3 3H8.2z"/><path d="M7.6 18.7l-4-4a1.8 1.8 0 0 1 0-2.5l8.2-8.2a1.8 1.8 0 0 1 2.5 0l4.8 4.8a1.8 1.8 0 0 1 0 2.5l-7.5 7.4zM7.9 8.3l7.2 7.2"/><path d="M7.6 18.7l-4-4a1.8 1.8 0 0 1 0-2.5l8.2-8.2a1.8 1.8 0 0 1 2.5 0l4.8 4.8a1.8 1.8 0 0 1 0 2.5l-7.5 7.4zM7.9 8.3l7.2 7.2" transform="translate(.5)"/><path class="_b" d="M10 21.7h10.5"/>', undo: '<path d="M8.5 14.6 3 9.2l5.5-5.4M3.4 9.2h10.4a5.9 5.9 0 0 1 0 11.8H10"/><path d="M8.5 14.6 3 9.2l5.5-5.4M3.4 9.2h10.4a5.9 5.9 0 0 1 0 11.8H10" transform="translate(.5)"/><path class="_g" d="M9.5 12h4a3.1 3.1 0 0 1 0 6.2h-3.3"/>', redo: '<path d="M15.2 14.6l5.5-5.4-5.5-5.4M20.3 9.2H9.9a5.9 5.9 0 0 0 0 11.8h3.8"/><path d="M15.2 14.6l5.5-5.4-5.5-5.4M20.3 9.2H9.9a5.9 5.9 0 0 0 0 11.8h3.8" transform="translate(.5)"/><path class="_g" d="M14.5 12h-4a3.1 3.1 0 0 0 0 6.2h3.3"/>', trash: '<path class="_t" d="M6 8.2h11.8l-1.2 13H7.2z"/><path d="M3.6 6.6h16.3M9 6.4V4a1.3 1.3 0 0 1 1.3-1.3h2.9A1.3 1.3 0 0 1 14.5 4v2.4M5.3 6.8l.9 13a1.9 1.9 0 0 0 1.9 1.8h7.3a1.9 1.9 0 0 0 1.9-1.8l.9-13"/><path d="M3.6 6.6h16.3M9 6.4V4a1.3 1.3 0 0 1 1.3-1.3h2.9A1.3 1.3 0 0 1 14.5 4v2.4M5.3 6.8l.9 13a1.9 1.9 0 0 0 1.9 1.8h7.3a1.9 1.9 0 0 0 1.9-1.8l.9-13" transform="translate(.5)"/><path class="_g" d="M9.3 10.5l.3 7.5M12 10.5V18M14.7 10.5l-.3 7.5"/>', done: '<path d="M19.6 5.8 9 17.7l-5.2-5.2"/><path d="M19.6 5.8 9 17.7l-5.2-5.2" transform="translate(.5)"/>', users: '<path class="_t" d="M2.5 20.4a6.4 6.4 0 0 1 12.4 0z"/><path d="M4.7 8a3.9 3.9 0 1 0 7.8 0a3.9 3.9 0 1 0 -7.8 0zM1.9 21c.2-4.3 2.9-6.7 6.7-6.7s6.5 2.4 6.7 6.7"/><path d="M4.7 8a3.9 3.9 0 1 0 7.8 0a3.9 3.9 0 1 0 -7.8 0zM1.9 21c.2-4.3 2.9-6.7 6.7-6.7s6.5 2.4 6.7 6.7" transform="translate(.5)"/><path class="_b" d="M6 16.9a3.5 3.5 0 0 0 5.5 0"/><path class="_g" d="M15 4.3a3.9 3.9 0 0 1 0 7.4M17.6 14.8c2.7.8 4.3 3 4.5 6.2"/>', eye: '<path class="_t" d="M8.6 12a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0 -6.8 0z"/><path d="M2 12.3S5.3 5.7 11.8 5.7s9.8 6.6 9.8 6.6-3.3 6.4-9.8 6.4S2 12.3 2 12.3z"/><path d="M2 12.3S5.3 5.7 11.8 5.7s9.8 6.6 9.8 6.6-3.3 6.4-9.8 6.4S2 12.3 2 12.3z" transform="translate(.5)"/><path class="_g" d="M8.6 12.1a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0 -6.8 0zM12 3.2V1.6M6.3 4.8l-.9-1.4M17.7 4.8l.9-1.4"/><path class="_f" d="M10.7 12.1a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0z"/>', text: '<path d="M4.7 7.3V4.4h14.2v2.9M11.8 4.5v15.3M8.5 20.1h6.7"/><path d="M4.7 7.3V4.4h14.2v2.9M11.8 4.5v15.3M8.5 20.1h6.7" transform="translate(.5)"/><path class="_g" d="M9.5 7.3v9.8"/>', star: '<path class="_t" d="M12 2.6l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17l-5.6 3 1.1-6.3L2.9 9.3l6.3-.9z"/><path d="M11.8 2.6l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/><path d="M11.8 2.6l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" transform="translate(.5)"/><path class="_g" d="M12 6.5v7M12 13.5l3 2.2M12 13.5l-3 2.2"/>', tick: '<path d="M19.6 5.8 9 17.7l-5.2-5.2"/><path d="M19.6 5.8 9 17.7l-5.2-5.2" transform="translate(.5)"/>', cross: '<path class="_s" d="M5.19 5.61Q10.87 13.13 18.39 18.81L18.81 18.39Q13.13 10.87 5.61 5.19zM18.39 5.19Q10.87 10.87 5.19 18.39L5.61 18.81Q13.13 13.13 18.81 5.61z"/>', plus: '<path d="M11.8 4.3v15.4M4.1 12h15.4"/><path d="M11.8 4.3v15.4M4.1 12h15.4" transform="translate(.5)"/>', minus: '<path d="M4.1 12h15.4"/><path d="M4.1 12h15.4" transform="translate(.5)"/>', rotl: '<path d="M4.7 3.8v5.2h5.2M5 8.8A8.2 8.2 0 1 1 6.3 18"/><path d="M4.7 3.8v5.2h5.2M5 8.8A8.2 8.2 0 1 1 6.3 18" transform="translate(.5)"/><path class="_b" d="M10.5 9.8h3.4a1 1 0 0 1 1 1v3.4a1 1 0 0 1 -1 1h-3.4a1 1 0 0 1 -1 -1v-3.4a1 1 0 0 1 1 -1z"/>', rotr: '<path d="M18.9 3.8v5.2h-5.2M18.6 8.8A8.2 8.2 0 1 0 17.3 18"/><path d="M18.9 3.8v5.2h-5.2M18.6 8.8A8.2 8.2 0 1 0 17.3 18" transform="translate(.5)"/><path class="_b" d="M10 9.8h3.4a1 1 0 0 1 1 1v3.4a1 1 0 0 1 -1 1h-3.4a1 1 0 0 1 -1 -1v-3.4a1 1 0 0 1 1 -1z"/>', more: '<path class="_s" d="M4.6 9.6l2.4 2.4-2.4 2.4-2.4-2.4zM12 9.6l2.4 2.4-2.4 2.4-2.4-2.4zM19.4 9.6l2.4 2.4-2.4 2.4-2.4-2.4z"/>' };
const ico = (n, c = 'ic-m') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const TOOLS = [['p', 'pen', 'anPen', 'P'], ['h', 'hl', 'anHl', 'H'], ['l', 'laser', 'anLaser', 'L'], ['o', 'o', 'anEllipse', 'O'], ['r', 'r', 'anRect', 'R'], ['a', 'a', 'anArrow', 'A'], ['x', 'eraser', 'anErase', 'E'], ['t', 'text', 'anText', 'T']];
const STK_ROW = [['s', 'star', 'anStickStar', '1'], ['c', 'tick', 'anStickTick', '2'], ['k', 'cross', 'anStickCross', '3']]; // stickers: one tap places one
const rid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const clampI = (v) => Math.max(0, Math.min(MAXC, Math.round(v)));
const lum = (hex) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const flagInk = (hex) => (lum(hex) > 0.3 ? '#14100d' : '#f1ebde');

export function createAnnot(env) { // env: { send(msg) -> bool, me() -> { id, n }, nameOf(id), t(key, vars), canWatch() }
  const A = { sess: null, strokes: new Map(), surfaces: new Set(), tool: 'p', color: null, wi: 1, drawing: false, lasers: new Map(), flags: new Map(), mine: [], redoSt: [], down: false, penAt: 0, penSeen: false, raf: 0, flashes: [],
    cur: null, snap: null, held: 0, sq: 0, tq: new Map(), fq: new Map(), cmd: [], lostQ: 0, slowT: 0, turnLost: 0, cu: '', cuts: [], armAt: 0 }; // cur = the stroke in your hand; held, sq, tq, fq, cmd, lostQ: see 'emit'; cu = the mark of the last clear (what "Вернуть" asks for), cuts = what the last ones took away
  const FB = { anMutedShort: 'Рисование отключено', anMuted: 'Ведущий отключил вам рисование', anCanvasAria: 'Пометки на странице', anTextsAria: 'Надписи на странице', anText: 'Надпись', anStickers: 'Наклейки', anStickStar: 'Звезда', anStickTick: 'Галочка', anStickCross: 'Крестик', anClearAsk: 'Стереть всё?', anClearAskMine: 'Стереть мои?', anClearLine: 'Стереть всё? Нажмите ещё раз.', anClearLineMine: 'Стереть ваши линии? Нажмите ещё раз.', anEraseAll: 'Ластик: стирает любые линии', deskNoDraw: 'Рисует только ведущий', anZoomReset: 'Вернуть масштаб 1×', anSee: 'Показать всем это место', anSeeDone: 'Показано', anShape_line: 'Ровная линия', anShape_ellipse: 'Ровный овал', anShape_rect: 'Ровный прямоугольник', anShape_triangle: 'Ровный треугольник', anMore: 'Ещё' }; // (a page that is a version behind has no words for the newer keys)
  const tr = (k, v) => { const r = env.t(k, v); return r && r !== k ? r : FB[k] || r; };
  const key = (from, id) => from + ':' + id;
  const me = () => env.me();
  // the colour of the one who leads (the presenter, the board's opener, the host) is reserved: red. Everybody else's default goes by seat through the other four, so a student never looks like the teacher.
  A.defaultColor = () => (A.isMod() ? PAL[0] : PAL[1 + (((((me().c ?? (me().n || 2) - 1) - 1) % 4) + 4) % 4)]); // (c: the lowest number nobody else in the call has, and theirs again when somebody comes back)
  A.col = () => A.color || A.defaultColor();
  A.isOwner = () => !!A.sess && A.sess.owner === me().id;
  A.isHost = () => !!env.isHost?.();
  A.isMod = () => !!A.sess && A.isHost(); // only the host moderates (drawing switch, clear all, erase anybody's stroke, timer, poll, mute): who opened a board, or presents, draws but does not moderate
  A.canClose = () => !!A.sess && A.sess.kind === 'board' && (A.isHost() || A.isOwner()); // the host closes any board, the opener their own
  A.muted = (id) => !!A.sess?.mu?.includes(id ?? me().id);
  A.canDraw = () => !!A.sess && (A.isMod() || (A.sess.allow && !A.muted())) && !A.away(); // (away: looking at another page than everybody)
  // Every message about the ink has a number (the clock, so that a page that is loaded again begins above its former self). After a gap the server tells the last one of ours it took (aq): everything above it was lost with the socket,
  // also while the socket only seemed to be alive, and is sent again when the picture has been rebuilt (finishSnap). For everything else the server is right.
  // tq: a mark of ours ('id' of a line, 'o:id' of a text or a sticker) -> the number of the last message about it; fq: somebody else's mark that was changed or taken away here (a moderator) -> that message;
  // cmd: what is more than one mark (a clear, the switches, the timer, an answer, a turn of the page), in order; lostQ: the first number that could not be sent at all.
  // held (since when): from the opening of a new socket until the picture is complete nothing of this goes out. The server would take it as the newest of ours, although older things are still missing there: after one more break they would never be repeated, and an order given in that
  // moment would be carried out twice. It waits here like something said without a connection (emit answers null) and goes out in its turn (finishSnap).
  const MARK = { b: '', p: '', g: '', e: '', w: '', u: '', ob: 'o:', od: 'o:' }, ORDER = ['cl', 'rm', 'rs', 'rv', 'perm', 'mu', 'tm', 'pl', 'pv', 'pt', 'close'], SAID = ['perm', 'mu', 'tm', 'pl', 'pt', 'close']; // SAID: without a connection these are refused at once, with a word, not kept
  const keep = (map, k, v) => { map.delete(k); map.set(k, v); if (map.size > 3000) for (const x of map.keys()) { map.delete(x); if (map.size <= 2000) break; } };
  const emit = (m) => {
    const w = { type: 'an', s: A.sess?.s, ...(A.sess?.kind === 'board' ? { pg: A.pg } : {}), ...m }, o = MARK[m.a]; if (!A.sess || (o == null && !ORDER.includes(m.a))) return env.send(w);
    const q = (w.q = A.sq = Math.max(A.sq + 1, Date.now())), wait = A.held && performance.now() - A.held < 20000, ok = wait ? null : env.send(w);
    if (o != null) { if (m.id && m.who) keep(A.fq, o + m.who + ':' + m.id, w); else if (m.id) keep(A.tq, o + m.id, q); } else if (ok || wait || !SAID.includes(m.a)) { A.cmd.push(w); if (A.cmd.length > 60) A.cmd.shift(); }
    if (!ok) { A.lostQ ||= q; env.changed?.(); } return ok;
  };
  const order = (m) => { const ok = emit(m) !== false; if (!ok) env.noNet?.(); return ok; };
  A.hold = () => { if (A.sess) A.held = performance.now(); }; // (a new socket is open, the page is about to ask for its seat)

  // ---------- geometry ----------
  function measure(sf) {
    const b = sf.box.getBoundingClientRect(), ow = sf.box.offsetWidth, oh = sf.box.offsetHeight, w = Math.max(1, Math.abs(b.width - ow) > 1 ? ow : b.width), h = Math.max(1, Math.abs(b.height - oh) > 1 ? oh : b.height), dpr = Math.min(3, window.devicePixelRatio || 1); // (while the picture is on its way to another place it is stretched by that movement: the size it has in the layout counts)
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr); if (sf.cv.width !== cw || sf.cv.height !== ch) { sf.cv.width = cw; sf.cv.height = ch; }
    const v = sf.video, ar = v && v.videoWidth > 0 && v.videoHeight > 0 ? v.videoWidth / v.videoHeight : sf.arOf?.() || (A.sess?.ar ? A.sess.ar / 100 : 16 / 9);
    let rw = w, rh = w / ar; if (rh > h) { rh = h; rw = h * ar; }
    sf.W = w; sf.H = h; sf.dpr = dpr; sf.rect = { x: (w - rw) / 2, y: (h - rh) / 2, w: rw, h: rh }; sf.ar = ar; sf.left = b.left; sf.top = b.top; return sf;
  }
  const toPx = (sf, x, y) => [sf.rect.x + (x / MAXC) * sf.rect.w, sf.rect.y + (y / MAXC) * sf.rect.h];
  // Readability. A thin pen on a big page, drawn on a small screen, would be a hairline: every width has a floor in screen pixels (a touch screen a little more than a mouse), and every line has a thin halo of the opposite lightness so ink reads on a dark page and on a light one.
const phoneQ = typeof matchMedia === 'function' ? matchMedia('(max-width:699.98px), (max-height:480px) and (min-width:480px) and (orientation:landscape)') : { matches: false, addEventListener() {} };
const coarse = typeof matchMedia === 'function' ? matchMedia('(pointer:coarse)') : { matches: false };
const FLOOR_T = [2.5, 4, 7], FLOOR_M = [2, 3, 5], FLOOR_H = [9, 13, 18]; // thin / middle / thick: a pen, the touch set, the mouse set, and the marker
const floorPx = (w) => { const i = w >= 85 ? (w >= 300 ? 2 : w >= 160 ? 1 : 0) : w >= 60 ? 2 : w >= 30 ? 1 : 0; return w >= 85 ? FLOOR_H[i] : (coarse.matches ? FLOOR_T : FLOOR_M)[i]; };
const wPx = (sf, w) => Math.max(floorPx(w), (w / MAXC) * sf.rect.w);
const haloOf = (c) => (lum(c) > 0.42 ? 'rgba(20,16,13,.6)' : 'rgba(255,255,255,.62)');
  // The view (a viewer's zoom and pan of the picture) is a transform of the box: layout px -> screen px = k * p + (x, y). Strokes never see it: they stay in 0..10000 of the frame; fromEv undoes the view, the canvas and the video wear it.
  const V = (sf) => sf.view || (sf.view = { k: 1, x: 0, y: 0 });
  const fromEv = (sf, e) => { const b = sf.box.getBoundingClientRect(), v = V(sf), lx = ((e.clientX - b.left) * ((sf.W || b.width) / (b.width || 1)) - v.x) / v.k, ly = ((e.clientY - b.top) * ((sf.H || b.height) / (b.height || 1)) - v.y) / v.k; return [clampI(((lx - sf.rect.x) / sf.rect.w) * MAXC), clampI(((ly - sf.rect.y) / sf.rect.h) * MAXC)]; };

  // ---------- a new page ----------
  // The ink is pinned to the frame, not to the document. When the shape of the shared picture changes (another window, another document, a rotated page) the old ink would sit on the new picture: it is never cleared silently.
  // Whoever moderates is asked once ("Новая страница": clear / keep); A.pageKeep and A.pageClear are the two answers.
  const vAr = (sf) => (sf.video && sf.video.videoWidth > 0 && sf.video.videoHeight > 0 ? sf.video.videoWidth / sf.video.videoHeight : 0);
  function arWatch(sf) {
    if (!sf.video) return; const ar = vAr(sf); if (!ar) return; if (!sf.baseAr) { sf.baseAr = ar; return; }
    if (Math.abs(ar / sf.baseAr - 1) <= 0.08) { clearTimeout(sf.arT); return; }
    clearTimeout(sf.arT); sf.arT = setTimeout(() => { // (a window being dragged larger changes the shape for a moment: only a shape that stays is a new page)
      const now = vAr(sf); if (!now || Math.abs(now / sf.baseAr - 1) <= 0.08) return;
      if (A.sess?.kind === 'share' && A.count() > 0 && A.isMod() && performance.now() > (A.quiet || 0)) { A.quiet = performance.now() + 4000; env.pageChanged?.({ ar: now, was: sf.baseAr }); } else sf.baseAr = now; // (one question per change: while it is open or just answered, a shape that settles is learned silently)
    }, 1000);
  }
  A.pageKeep = () => { A.quiet = performance.now() + 4000; for (const sf of A.surfaces) { const a = vAr(sf); if (a) sf.baseAr = a; } };
  A.pageClear = () => { A.pageKeep(); const n = A.clear(true); if (n) env.cleared?.({ all: true, n, u: A.cu }); return n; };
  A.askPage = () => { if (A.sess?.kind === 'share' && A.count() > 0 && A.isMod() && performance.now() > (A.quiet || 0)) { A.quiet = performance.now() + 4000; env.pageChanged?.({ ar: 0, was: 0 }); } }; // (the presenter chose another window: the shape may be the same, the page is not)

  // ---------- the viewer's view: zoom and pan of the picture ----------
  // Pinch / two-finger pan, a double tap (1x <-> 2.5x), a "1x" chip. The ink goes with the picture: the video is moved by CSS, the canvas draws with the same transform, strokes stay in frame units.
  function viewFit(sf, inPaint) { // keep the picture covering the box (an axis the picture does not fill stays centred), wear the view, show or hide the chip
    const v = V(sf); v.k = Math.max(1, Math.min(ZMAX, v.k)); const r = sf.rect, W = sf.W || 1, H = sf.H || 1;
    const axis = (t, size, a, len) => (len * v.k <= size + 0.5 ? size / 2 - (a + len / 2) * v.k : Math.max(size - (a + len) * v.k, Math.min(-a * v.k, t)));
    if (v.k <= 1.001) { v.k = 1; v.x = v.y = 0; } else { v.x = axis(v.x, W, r.x, r.w); v.y = axis(v.y, H, r.y, r.h); }
    const sig = v.k.toFixed(3) + ',' + v.x.toFixed(1) + ',' + v.y.toFixed(1); if (sf.viewSig === sig) return; sf.viewSig = sig;
    const on = v.k > 1; sf.box.classList.toggle('an-zoomed', on);
    if (sf.video) { sf.video.style.transformOrigin = '0 0'; sf.video.style.transform = on ? `translate(${v.x.toFixed(2)}px,${v.y.toFixed(2)}px) scale(${v.k.toFixed(4)})` : ''; sf.video.style.willChange = on ? 'transform' : ''; }
    if (on && !sf.zchip) { const b = document.createElement('button'); b.type = 'button'; b.className = 'an-zchip'; b.textContent = '1×'; b.setAttribute('aria-label', tr('anZoomReset')); b.dataset.tip = 'anZoomReset';
      let armed = false; b.addEventListener('pointerdown', (e) => { e.stopPropagation(); armed = true; }); b.addEventListener('pointerup', (e) => { e.stopPropagation(); if (armed) { armed = false; A.resetView(sf); } }); b.addEventListener('pointercancel', () => { armed = false; }); b.addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0) A.resetView(sf); }); sf.box.appendChild(b); sf.zchip = b; }
    else if (!on && sf.zchip) { sf.zchip.remove(); sf.zchip = null; }
    if (sf.zchip) sf.zchip.setAttribute('aria-label', tr('anZoomReset'));
    const see = on && A.canShowPlace(); if (see && !sf.see) { const b = document.createElement('button'); b.type = 'button'; b.className = 'an-zchip an-see'; b.innerHTML = ico('eye', 'ic-s') + '<span></span>'; b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('pointerup', (e) => e.stopPropagation()); b.addEventListener('click', (e) => { e.stopPropagation(); if (A.showPlace(sf)) { b.classList.add('ok'); b.lastChild.textContent = tr('anSeeDone'); clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove('ok'); b.lastChild.textContent = tr('anSee'); }, 1800); } }); sf.box.appendChild(b); sf.see = b; }
    else if (!see && sf.see) { sf.see.remove(); sf.see = null; } if (sf.see && !sf.see.classList.contains('ok')) sf.see.lastChild.textContent = tr('anSee');
    if (!inPaint) dirty();
  }
  A.setView = (sf, k, x, y) => { const v = V(sf); measure(sf); v.k = k; v.x = x; v.y = y; viewFit(sf); };
  A.resetView = (sf) => { const list = sf ? [sf] : [...A.surfaces]; for (const o of list) { const v = V(o); if (v.k === 1 && !v.x && !v.y) continue; v.k = 1; v.x = v.y = 0; o.viewSig = ''; viewFit(o); } };
  A.zoomed = () => [...A.surfaces].some((o) => V(o).k > 1);
  // "Показать всем это место": the leader (the host, whoever shares or opened the board) has the picture enlarged and brings everybody to the same part of it, once. Nobody is held there.
  A.canShowPlace = () => !!A.sess && (A.isHost() || A.isOwner()) && (env.others?.() ?? 1) > 0;
  const part = (sf) => { const v = V(sf), r = sf.rect, fx = (x) => clampI((((x - v.x) / v.k - r.x) / r.w) * MAXC), fy = (y) => clampI((((y - v.y) / v.k - r.y) / r.h) * MAXC); return [fx(0), fy(0), fx(sf.W), fy(sf.H)]; }; // what of the page is in the window
  A.showPlace = (sf) => { measure(sf); const p = part(sf); if (!A.canShowPlace() || p[2] - p[0] < 50 || p[3] - p[1] < 50) return false; return emit({ a: 'see', p }); };
  function goPlace(sf, p) { measure(sf); const r = sf.rect, w = ((p[2] - p[0]) / MAXC) * r.w, h = ((p[3] - p[1]) / MAXC) * r.h, cx = r.x + ((p[0] + p[2]) / 2 / MAXC) * r.w, cy = r.y + ((p[1] + p[3]) / 2 / MAXC) * r.h, k = Math.max(1, Math.min(ZMAX, sf.W / w, sf.H / h)), v = V(sf), a = { ...v }, b = { k, x: sf.W / 2 - cx * k, y: sf.H / 2 - cy * k };
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches, t0 = performance.now(), go = (sf.going = {}); const step = (now) => { if (sf.going !== go || !A.surfaces.has(sf)) return; const t = still ? 1 : Math.min(1, (now - t0) / 420), e = 1 - (1 - t) ** 3; v.k = a.k + (b.k - a.k) * e; v.x = a.x + (b.x - a.x) * e; v.y = a.y + (b.y - a.y) * e; viewFit(sf); if (t < 1) requestAnimationFrame(step); else sf.going = null; }; step(t0 + (still ? 1 : 0)); }
  A.seeNow = () => { const m = A.seeing; if (!m) return; A.seeing = null; if (performance.now() - m.t0 > 6000 || A.cur || A.edit || !A.sess || m.s !== A.sess.s) return; if (A.sess.kind === 'board') { if (m.pg !== A.lead) return; if (A.look) A.follow(); } for (const sf of A.surfaces) if (sf.live) goPlace(sf, m.p); env.placeShown?.(m.from); };
  function seeMsg(m) { if (!Array.isArray(m.p) || m.p.length !== 4 || !m.p.every((x) => Number.isInteger(x) && x >= 0 && x <= MAXC) || m.p[2] - m.p[0] < 50 || m.p[3] - m.p[1] < 50 || m.from === me().id || A.edit) return; m.t0 = performance.now(); A.seeing = m; if (!A.cur) A.seeNow(); } // (somebody in the middle of a stroke goes there when it is finished, unless that takes long; somebody typing on the picture is left alone)
  const on = (sf, el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); (sf.un ||= []).push(() => el.removeEventListener(ev, fn, opt)); }; // (the box may be there longer than our canvas in it: everything is taken off again in A.detach)
  function bindWheel(sf) { // a laptop: two fingers on the trackpad (or Ctrl and the wheel) enlarge the picture, two fingers move the enlarged one; without that a teacher at a laptop could not choose a place, and a student there could not leave it
    on(sf, sf.box, 'wheel', (e) => { const v = V(sf); if (A.cur || A.og || (!e.ctrlKey && !e.metaKey && v.k <= 1)) return; e.preventDefault(); sf.going = null; measure(sf); const b = sf.box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, u = e.deltaMode === 1 ? 16 : 1;
      if (e.ctrlKey || e.metaKey) { const k = Math.max(1, Math.min(ZMAX, v.k * Math.exp(-Math.max(-60, Math.min(60, e.deltaY * u)) * 0.01))), f = k / v.k; v.x = x - (x - v.x) * f; v.y = y - (y - v.y) * f; v.k = k; } else { v.x -= (e.shiftKey ? e.deltaY : e.deltaX) * u; v.y -= (e.shiftKey ? 0 : e.deltaY) * u; } viewFit(sf); }, { passive: false });
  }
  function bindView(sf) { // touch only: a mouse and a pencil draw (or do nothing), they never pan
    const box = sf.box, ptr = new Map(); let g = null, tap = { t: 0, x: 0, y: 0 }, swallow = 0;
    const loc = (e) => { const b = box.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const two = () => { const [a, b] = [...ptr.values()]; return { c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: Math.max(8, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
    const begin = () => { measure(sf); const v = V(sf); if (g?.og) A.O.twoEnd(g.og); if (ptr.size >= 2) { const m = two(), [pa, pb] = [...ptr.values()], og = A.O.twoStart(sf, pa, pb); g = og ? { mode: 3, og, moved: true } : { mode: 2, k0: v.k, c0: m.c, d0: m.d, x0: v.x, y0: v.y, moved: true }; } else if (ptr.size === 1) { const [p] = [...ptr.values()]; g = { mode: 1, s: p.slice(), last: p.slice(), moved: false, t: performance.now() }; } else g = null; };
    const mine = (e) => e.pointerType === 'touch';
    on(sf, box, 'pointerdown', (e) => {
      if (!mine(e) || e.target.closest?.('button, a') || (A.cur && !A.cur.touch)) return; /* (a pencil or a mouse is drawing: the palm beside it moves nothing) */ sf.going = null; if (e.isPrimary) ptr.clear(); /* (the first finger: whatever was left of an earlier one is not there any more) */ ptr.set(e.pointerId, loc(e)); begin();
    });
    on(sf, box, 'pointermove', (e) => {
      if (!ptr.has(e.pointerId) || !g) return; ptr.set(e.pointerId, loc(e)); const v = V(sf);
      if (g.mode === 3 && ptr.size >= 2) { const [pa, pb] = [...ptr.values()]; A.O.twoMove(g.og, pa, pb); e.preventDefault(); swallow = performance.now() + 400; return; }
      if (g.mode === 2 && ptr.size >= 2) {
        const m = two(), k = Math.max(1, Math.min(ZMAX, g.k0 * (m.d / g.d0))), f = k / g.k0; // the point under the centre of the fingers stays under it
        v.k = k; v.x = m.c[0] - (g.c0[0] - g.x0) * f; v.y = m.c[1] - (g.c0[1] - g.y0) * f; viewFit(sf); e.preventDefault(); swallow = performance.now() + 400; return;
      }
      if (g.mode === 1 && ptr.size === 1) { // one finger pans only when the picture is zoomed, and not while it is the pen of a drawing
        const p = ptr.get(e.pointerId); if (A.drawing && A.canDraw()) return; if (v.k <= 1) return;
        if (!g.moved && Math.hypot(p[0] - g.s[0], p[1] - g.s[1]) < 7) return; g.moved = true; v.x += p[0] - g.last[0]; v.y += p[1] - g.last[1]; g.last = p.slice(); viewFit(sf); e.preventDefault(); swallow = performance.now() + 400;
      }
    });
    const end = (e) => {
      if (!ptr.has(e.pointerId)) return; const was = g, wasN = ptr.size; ptr.delete(e.pointerId);
      if (ptr.size) { begin(); if (g) g.moved = true; return; } // one finger stays after a pinch: it pans from where it is
      if (was?.og) A.O.twoEnd(was.og);
      g = null; if (e.type === 'pointercancel' || !was) return;
      if (was.mode === 1 && !was.moved && wasN === 1 && V(sf).k <= 1 && !(A.drawing && A.canDraw()) && A.order.length > 1) { // a sideways swipe turns the page of a notebook: only while nobody draws here and the picture is not zoomed, and never from the very edge (that is the browser's "back")
        const [x, y] = loc(e), dx = x - was.s[0], dy = y - was.s[1], sx = e.clientX - dx; if (Math.abs(dx) > 56 && Math.abs(dx) > 2 * Math.abs(dy) && performance.now() - was.t < 800 && sx > 22 && sx < innerWidth - 22) { swallow = performance.now() + 400; A.step(dx < 0 ? 1 : -1); return; }
      }
      if (was.mode === 1 && !was.moved && wasN === 1 && !(A.drawing && A.canDraw())) { // a tap; two within 300 ms and 30 px are a double tap
        const now = performance.now(), [x, y] = loc(e), v = V(sf);
        if (now - tap.t < 300 && Math.hypot(x - tap.x, y - tap.y) < 30) { tap.t = 0; measure(sf); const k = v.k > 1.05 ? 1 : ZTAP, f = k / v.k; v.x = x - (x - v.x) * f; v.y = y - (y - v.y) * f; v.k = k; viewFit(sf); swallow = now + 400; }
        else tap = { t: now, x, y };
      }
    };
    on(sf, box, 'pointerup', end); on(sf, box, 'pointercancel', end);
    on(sf, box, 'click', (e) => { if (swallow > performance.now() && !e.target.closest?.('button')) { e.stopPropagation(); e.preventDefault(); } }, true); // the tap that ended a pan or a zoom is not a tap on the tile
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) on(sf, box, ev, (e) => e.preventDefault()); // (Safari's own page zoom)
    on(sf, box, 'dblclick', (e) => { if (e.pointerType === 'touch') e.preventDefault(); });
    box.style.touchAction = 'none'; // the picture is handled here: the browser must not pan or zoom the page under the fingers
  }

  // ---------- painting ----------
  function path(ctx, sf, st, n) { // quadratic smoothing through the midpoints
    const p = st.p, np = n == null ? p.length / 2 : n; if (np < 1) return;
    const P = (i) => toPx(sf, p[2 * i], p[2 * i + 1]); let [x, y] = P(0);
    if (st.t === 'p' || st.t === 'h') {
      ctx.moveTo(x, y); if (np === 1) { ctx.lineTo(x + 0.01, y); return; }
      for (let i = 1; i < np - 1; i++) { const [cx, cy] = P(i), [nx, ny] = P(i + 1); ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2); }
      const [lx, ly] = P(np - 1); ctx.lineTo(lx, ly); return;
    }
    if (np < 2) return; const [x2, y2] = P(1), lw = wPx(sf, st.w);
    if (st.t === 'o') { ctx.ellipse((x + x2) / 2, (y + y2) / 2, Math.max(0.5, Math.abs(x2 - x) / 2), Math.max(0.5, Math.abs(y2 - y) / 2), 0, 0, Math.PI * 2); }
    else if (st.t === 'r') { ctx.rect(Math.min(x, x2), Math.min(y, y2), Math.abs(x2 - x), Math.abs(y2 - y)); }
    else { ctx.moveTo(x, y); ctx.lineTo(x2, y2); if (st.t === 'a') { const a = Math.atan2(y2 - y, x2 - x), L = Math.min(Math.hypot(x2 - x, y2 - y) * 0.6, Math.max(lw * 4.5, 16)); for (const d of [0.46, -0.46]) { ctx.moveTo(x2, y2); ctx.lineTo(x2 - L * Math.cos(a - d), y2 - L * Math.sin(a - d)); } } }
  }
  function drawStroke(ctx, sf, st) {
    const n = st.vis != null && st.vis < st.p.length / 2 ? Math.max(1, Math.floor(st.vis)) : null; ctx.beginPath(); path(ctx, sf, st, n);
    const lw = wPx(sf, st.w); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (st.t !== 'h') { ctx.lineWidth = lw + Math.max(2, lw * 0.5); ctx.strokeStyle = haloOf(st.c); ctx.stroke(); } // the halo: a thin edge of the opposite lightness (not on the marker, which is see-through)
    ctx.lineWidth = lw; ctx.strokeStyle = st.c; ctx.globalAlpha = st.t === 'h' ? 0.38 : 1; if (st.t === 'h') ctx.lineCap = 'butt';
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  // The committed ink (lines that are finished, texts and stickers that are not in hand) is drawn once into a layer of its own and only copied while nothing changes: a frame costs the lines in motion, not every line on the page.
  // The layer is rebuilt when the ink, the size of the picture or the viewer's zoom changes (a cheap signature, no version numbers to forget to bump); when there are only new lines after the ones it has, they are drawn on top of it.
  const bgOf = (sf) => (sf.paper ? A.P.img() : null); // the picture of this page (a PDF page), when it is here
  const paperOf = (sf) => (A.page()?.bg ? '#ffffff' : sf.paper);
  const drawBg = (ctx, r, im) => { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(im, r.x, r.y, r.w, r.h); };
  const hashOf = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; };
  function layerOf(sf, v) {
    const L = sf.layer || (sf.layer = { cv: document.createElement('canvas'), sig: '', builds: 0, n: 0, h: 0 }), bg = bgOf(sf), r = sf.rect;
    let h = 0, n = 0, was = 0; for (const st of A.strokes.values()) if (st.done && st.vis == null) { n++; h = Math.imul(h ^ (st.hs ||= hashOf(st.from + st.id + st.t + st.c + st.w)), 16777619) + st.p.length | 0; if (n === L.n) was = h; }
    const sig = [sf.cv.width, sf.cv.height, r.x.toFixed(1), r.y.toFixed(1), r.w.toFixed(1), r.h.toFixed(1), v.k.toFixed(4), v.x.toFixed(1), v.y.toFixed(1), A.O.hash(), A.objs.size, sf.paper ? 1 : 0, A.pg, bg ? bg.src : ''].join('|');
    if (L.sig === sig && L.n === n && L.h === h) return L; const from = L.sig === sig && n > L.n && was === L.h && !A.objs.size ? L.n : 0; // (texts and stickers lie over the lines: with them the page is drawn anew)
    const lc = L.cv.getContext('2d'); if (!from) { if (L.cv.width !== sf.cv.width || L.cv.height !== sf.cv.height) { L.cv.width = sf.cv.width; L.cv.height = sf.cv.height; } lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, L.cv.width, L.cv.height); }
    lc.setTransform(sf.dpr * v.k, 0, 0, sf.dpr * v.k, sf.dpr * v.x, sf.dpr * v.y); if (sf.paper) { lc.save(); lc.beginPath(); lc.rect(r.x, r.y, r.w, r.h); lc.clip(); if (bg && !from) drawBg(lc, r, bg); }
    let i = 0; for (const st of A.strokes.values()) if (st.done && st.vis == null && i++ >= from) drawStroke(lc, sf, st);
    if (!from) A.O.paintCommitted(lc, sf); if (sf.paper) lc.restore(); L.sig = sig; L.n = n; L.h = h; L.builds++; return L;
  }
  function paint(sf, now) {
    measure(sf); const ctx = sf.ctx, v = V(sf); if (v.k > 1 || v.x || v.y) viewFit(sf, true); ctx.setTransform(sf.dpr, 0, 0, sf.dpr, 0, 0); ctx.clearRect(0, 0, sf.W, sf.H); const wear = () => ctx.setTransform(sf.dpr * v.k, 0, 0, sf.dpr * v.k, sf.dpr * v.x, sf.dpr * v.y); wear();
    if (sf.paper) { ctx.fillStyle = paperOf(sf); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(sf.rect.x, sf.rect.y, sf.rect.w, sf.rect.h, 6) : ctx.rect(sf.rect.x, sf.rect.y, sf.rect.w, sf.rect.h); ctx.fill(); }
    const L = layerOf(sf, v); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(L.cv, 0, 0); wear();
    if (sf.paper) { ctx.save(); ctx.beginPath(); ctx.rect(sf.rect.x, sf.rect.y, sf.rect.w, sf.rect.h); ctx.clip(); }
    for (const st of A.strokes.values()) if (!(st.done && st.vis == null)) drawStroke(ctx, sf, st);
    A.O.paintLive(ctx, sf, now);
    A.flashes = A.flashes.filter((f) => now - f.t < 1400); // a mark chosen in the list of marks: a frame around it for a moment
    for (const f of A.flashes) { const [x0, y0] = toPx(sf, f.b[0], f.b[1]), [x1, y1] = toPx(sf, f.b[2], f.b[3]), pad = 8 / v.k, a = 1 - (now - f.t) / 1400; ctx.save(); ctx.lineWidth = 3 / v.k; ctx.strokeStyle = f.c; ctx.globalAlpha = Math.min(1, a * 2); ctx.beginPath(); ctx.rect(x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad); ctx.stroke(); ctx.restore(); }
    for (const [who, L2] of A.lasers) { // the laser: a dot and a short tail that fade within LASER_MS of the last position
      const pts = L2.pts.filter((q) => now - q.t < LASER_MS); L2.pts = pts; if (!pts.length) continue;
      for (let i = 0; i < pts.length; i++) { const q = pts[i], a = 1 - (now - q.t) / LASER_MS, [x, y] = toPx(sf, q.x, q.y), last = i === pts.length - 1; const iz = 1 / v.k; ctx.beginPath(); ctx.arc(x, y, (last ? 7 : 3 + 3 * a) * iz, 0, 6.3); ctx.fillStyle = L2.c; ctx.globalAlpha = Math.max(0, a) * (last ? 0.95 : 0.5); ctx.fill(); if (last) { ctx.beginPath(); ctx.arc(x, y, 13 * iz, 0, 6.3); ctx.globalAlpha = a * 0.28; ctx.fill(); } }
      ctx.globalAlpha = 1; void who;
    }
    if (sf.paper) ctx.restore();
    A.O.paintSel(ctx, sf);
    sf.flagsEl && flags(sf, now); const sig = A.strokes.size + '|' + A.objs.size + '|' + A.O.hash() + '|' + (A.sel || ''); if (sf.srSig !== sig) { sf.srSig = sig; clearTimeout(sf.srT); sf.srT = setTimeout(() => ariaSync(sf), 600); }
  }
  function ariaSync(sf) { // what is on the picture, in words, for a screen reader (the canvas itself is a picture)
    if (!A.surfaces.has(sf)) return; const S = A.O.summary(); sf.cv.setAttribute('aria-label', tr('anCanvasAria', { n: A.strokes.size, t: S.texts.length, s: S.stickers.length }));
    sf.sr.setAttribute('aria-label', tr('anTextsAria')); sf.sr.textContent = ''; if (!S.texts.length) return; const ul = document.createElement('ul'); for (const t of S.texts.slice(0, 30)) { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); } sf.sr.appendChild(ul);
  }
  function flags(sf, now) { // the name beside the pen, in the pen's colour
    const seen = new Set();
    for (const [who, F] of A.flags) { if (who === me().id) continue; const age = now - F.t; if (age > FLAG_MS) continue; seen.add(who);
      let el = sf.fl.get(who); if (!el) { el = document.createElement('span'); el.className = 'an-flag'; el.textContent = env.nameOf(who); sf.flagsEl.appendChild(el); sf.fl.set(who, el); }
      const [lx, ly] = toPx(sf, F.x, F.y), vw = V(sf), x = lx * vw.k + vw.x, y = ly * vw.k + vw.y; el.style.setProperty('--c', F.c); el.style.setProperty('--ink', flagInk(F.c)); el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; el.style.opacity = age > FLAG_MS - 300 ? String((FLAG_MS - age) / 300) : '1';
      if (el.textContent !== env.nameOf(who)) el.textContent = env.nameOf(who);
      const bx = sf.W - 6; el.classList.toggle('flip', x > bx - 110); el.classList.toggle('below', y < 26); }
    for (const [who, el] of sf.fl) if (!seen.has(who)) { el.remove(); sf.fl.delete(who); }
  }
  const busy = (now) => { if (A.flashes.length) return true; for (const st of A.strokes.values()) if (st.vis != null && st.vis < st.p.length / 2) return true; for (const L of A.lasers.values()) if (L.pts.length && now - L.pts[L.pts.length - 1].t < LASER_MS) return true; for (const F of A.flags.values()) if (now - F.t < FLAG_MS) return true; return false; };
  function tick(now) {
    A.raf = 0; const dt = Math.min(64, now - (A.last || now)); A.last = now;
    for (const st of A.strokes.values()) if (st.vis != null) { const tg = st.p.length / 2; if (st.vis < tg) st.vis = Math.min(tg, st.vis + Math.max(0.35, (tg - st.vis) * dt / 55)); else if (st.done) st.vis = null; } // remote strokes are revealed over ~55 ms instead of in jumps
    for (const sf of A.surfaces) if (sf.live) paint(sf, now);
    if (busy(now)) A.raf = requestAnimationFrame(tick); else A.last = 0;
  }
  const bars = () => { if (A.off) return; for (const sf of A.surfaces) if (sf.bar) paintBar(sf); }; // the undo and redo keys say whether there is anything to take back
  const dirty = () => { if (!A.raf && A.surfaces.size) A.raf = requestAnimationFrame(tick); };
  A.dirty = dirty;

  // ---------- surfaces ----------
  A.measure = measure;
  A.attach = (opt) => { // { box: element the canvas fills, video?: element whose picture is annotated, host: element that gets the toolbar, kind }
    for (const o of A.surfaces) if (o.box === opt.box) { // the same picture: only the places for the keys may have moved (the desk rail is rebuilt when a share restarts)
      if (o.host !== opt.host || o.barHost !== opt.barHost || o.fabHost !== opt.fabHost || !!o.compact !== !!opt.compact) { o.host?.classList.remove('an-open', 'an-eraser'); o.bar?.remove(); o.bar = null; o.fab?.remove(); o.fab = null; o.off?.remove(); o.off = null; o.host = opt.host; o.barHost = opt.barHost; o.fabHost = opt.fabHost; o.compact = opt.compact; applyMode(o); }
      return o;
    }
    const cv = document.createElement('canvas'); cv.className = 'an-cv'; cv.setAttribute('role', 'img'); const fl = document.createElement('div'); fl.className = 'an-flags'; opt.box.append(cv, fl); const sr = document.createElement('div'); sr.className = 'an-sr'; sr.setAttribute('role', 'group'); opt.box.appendChild(sr);
    const sf = { ...opt, cv, sr, ctx: cv.getContext('2d'), flagsEl: fl, fl: new Map(), live: true, rect: { x: 0, y: 0, w: 1, h: 1 } };
    sf.ro = new ResizeObserver(() => dirty()); sf.ro.observe(opt.box); sf.onVid = () => { dirty(); arWatch(sf); }; if (opt.video) for (const ev of ['loadedmetadata', 'resize', 'loadeddata']) opt.video.addEventListener(ev, sf.onVid);
    bindView(sf); bindWheel(sf); bindPointer(sf); A.surfaces.add(sf); applyMode(sf); arWatch(sf); dirty(); return sf;
  };
  A.detach = (sf) => { if (!sf || !A.surfaces.has(sf)) return; if (A.edit?.sf === sf) A.O.closeEdit(false); if (A.cur?.sf === sf) A.finishStroke(); if (A.og?.sf === sf) A.O.cancelDrag(); if (A.og2?.sf === sf) A.O.twoEnd(A.og2); for (const f of sf.un.splice(0)) f(); /* (whatever was in the hand on this picture ends here) */ sf.zchip?.remove(); sf.see?.remove(); A.resetView(sf); sf.zchip?.remove(); sf.see?.remove(); sf.box.style.touchAction = ''; sf.ro.disconnect(); if (sf.video) for (const ev of ['loadedmetadata', 'resize', 'loadeddata']) sf.video.removeEventListener(ev, sf.onVid); clearTimeout(sf.arT); sf.bar?.remove(); sf.fab?.remove(); sf.off?.remove(); sf.osel?.remove(); sf.sr?.remove(); sf.layer = null; clearTimeout(sf.srT); sf.cv.remove(); sf.flagsEl.remove(); sf.host?.classList.remove('an-open'); sf.host?.classList.remove('an-eraser'); sf.host?.style.removeProperty('--an-b'); sf.host?.style.removeProperty('--an-r'); A.surfaces.delete(sf); if (!A.surfaces.size) A.down = false; };
  A.detachAll = () => { for (const sf of [...A.surfaces]) A.detach(sf); };
  const applyMode = (sf) => { const on = A.drawing && A.canDraw(); sf.cv.classList.toggle('on', on); sf.cv.style.touchAction = on ? 'none' : ''; sf.cv.dataset.tool = A.tool; sf.host?.classList.toggle('an-open', on); sf.host?.classList.toggle('an-eraser', on && A.tool === 'x'); sf.box.classList.toggle('an-live', on); buildUI(sf); };
  A.refresh = () => { if (A.drawing && !A.canDraw()) { A.drawing = false; A.penBack = A.away(); } else if (A.penBack && !A.away()) { A.penBack = false; if (A.canDraw()) A.drawing = true; } if (!A.drawing) A.O.deselect(true); for (const sf of A.surfaces) applyMode(sf); A.O.sync(); dirty(); };
  A.setDrawing = (on) => { A.armAt = 0; if (!on) { A.fly = ''; A.O.deselect(true); } A.drawing = !!on && A.canDraw(); if (A.drawing) A.penSeen = false; A.refresh(); env.changed?.(); return A.drawing; };
  A.setTool = (tl) => { A.tool = tl; if (tl !== 't' && tl !== 'k') A.O.deselect(true); A.refresh(); };

  // ---------- local drawing ----------
  // One stroke is in your hand at a time (A.cur, whichever picture it is on). Whatever takes the right to draw away from you (a switch, a clear, the end of the session) ends it cleanly, never half: see dropCur.
  function sendPts(c) {
    if (c.dead) return; c.timer = 0; const st = c.st;
    if (SHAPES.includes(st.t)) { if (c.dirtyG) { c.dirtyG = false; emit({ a: 'g', id: st.id, p: st.p.slice(2, 4) }); } return; }
    if (c.sent >= st.p.length) return; const out = []; let px = st.p[c.sent - 2], py = st.p[c.sent - 1];
    for (let i = c.sent; i < st.p.length; i += 2) { out.push(st.p[i] - px, st.p[i + 1] - py); px = st.p[i]; py = st.p[i + 1]; }
    for (let i = 0; i < out.length; i += 160) emit({ a: 'p', id: st.id, p: out.slice(i, i + 160) }); c.sent = st.p.length;
  }
  function dropCur(tell, palm) { // the stroke in your hand is not kept: gone here and (tell) at the server, so nobody keeps a half stroke the author no longer has
    const c = A.cur; if (!c) return; A.cur = null; clearTimeout(c.timer); clearTimeout(c.hold); c.dead = true; A.down = false; env.stroke?.(false);
    if (c.erase) { const l = A.erased; A.erased = null; if (l?.length && tell && A.canDraw()) { if (palm || performance.now() - c.t0 < 700) A.unerase(l, true); else { A.mine.push({ er: l }); A.redoSt = []; } } } // (the first finger of a pinch touches the picture before the second one does: what the eraser took in that moment is put back; a sweep that had been going on for a while counts, and can be undone)
    if (c.st) { const id = c.st.id; A.strokes.delete(key(c.st.from, id)); A.mine = A.mine.filter((i) => i !== id); if (tell) emit({ a: 'u', id }); }
    dirty(); bars();
  }
  A.cancelStroke = () => dropCur(true); A.dropStroke = () => dropCur(false);
  A.finishStroke = () => { // the page is turned with a line in the hand: it ends where it is, on the page it belongs to
    const c = A.cur; if (!c) return; if (c.laser) emit({ a: 'l', p: null }); clearTimeout(c.hold); if (c.st) { clearTimeout(c.timer); sendPts(c); c.st.done = true; stamp(c.st); emit({ a: 'e', id: c.st.id, ...(SHAPES.includes(c.st.t) ? { p: c.st.p.slice(2, 4) } : {}) }); }
    if (c.erase && A.erased?.length) { A.mine.push({ er: A.erased }); A.redoSt = []; } A.erased = null; A.cur = null; A.down = false; env.stroke?.(false);
  };
  function stamp(st) { st.mt = performance.now(); }
  function resend(st, live) { // a whole stroke again (after a gap, a redo, a revived stroke), in one message: it takes the place of whatever the server has of it
    const p = st.p.slice(0, 2); for (let i = 2; i < st.p.length; i += 2) p.push(st.p[i] - st.p[i - 2], st.p[i + 1] - st.p[i - 1]); emit({ a: 'w', id: st.id, t: st.t, c: st.c, w: st.w, p, ...(st.done ? { d: 1 } : {}) });
    if (live && A.cur?.st === st) { A.cur.sent = st.p.length; A.cur.dirtyG = false; }
  }
  const STROKE_PTS = 2000; // (the server's limit for one line)
  function nextLine(c) { // a line without an end (somebody colours a picture in): this one is full, the pen goes on with another one from the same point
    const a = c.st, n = a.p.length; clearTimeout(c.timer); sendPts(c); a.done = true; stamp(a); emit({ a: 'e', id: a.id });
    const b = { from: a.from, id: rid(), t: a.t, c: a.c, w: a.w, p: [a.p[n - 2], a.p[n - 1]], done: false }; stamp(b); A.strokes.set(key(b.from, b.id), b); A.mine.push(b.id); c.st = b; c.sent = 2; c.timer = 0; emit({ a: 'b', id: b.id, t: b.t, c: b.c, w: b.w, p: b.p.slice() }); return b;
  }
  // Straight shapes: the pen held still at the end of a stroke turns it into the line, ellipse, rectangle or triangle it was meant to be. For the others it is one stroke going and another one coming, so every page follows.
  const HOLD_MS = 620, HOLD_PX = 5; // (a trembling hand or pencil stays inside five pixels)
  function holdWatch(sf, c, st, e) {
    if (st.t !== 'p') return; if (c.hx != null && Math.hypot(e.clientX - c.hx, e.clientY - c.hy) < HOLD_PX) return; c.hx = e.clientX; c.hy = e.clientY; clearTimeout(c.hold);
    c.hold = setTimeout(() => { if (A.cur === c && !c.dead) neaten(sf, c); }, HOLD_MS);
  }
  function neaten(sf, c) {
    const raw = c.st, k = V(sf).k; if (raw.p.length < 6) return false; const px = []; for (let i = 0; i < raw.p.length; i += 2) { const q = toPx(sf, raw.p[i], raw.p[i + 1]); px.push([q[0] * k, q[1] * k]); }
    const S = shapeOf(px); if (!S) return false; const p = []; for (const [x, y] of S.pts) p.push(clampI(((x / k - sf.rect.x) / sf.rect.w) * MAXC), clampI(((y / k - sf.rect.y) / sf.rect.h) * MAXC));
    clearTimeout(c.timer); sendPts(c); raw.done = true; stamp(raw); const neat = { from: raw.from, id: rid(), t: 'p', c: raw.c, w: raw.w, p, done: true, shape: S.kind }; stamp(neat);
    A.mine = A.mine.filter((i) => i !== raw.id); swap(raw, neat); A.mine.push({ sw: { raw, neat } }); A.redoSt = []; A.cur = { sf, frozen: { raw, neat }, pid: c.pid, touch: c.touch, hold: 0, x: c.hx, y: c.hy }; try { navigator.vibrate?.(8); } catch {} dirty(); bars(); env.changed?.(); env.live?.(tr('anShape_' + S.kind)); return true;
  }
  function goOn(sf, c, e) { // it was only a rest at a corner: the hand moves on, so the hand-drawn stroke is back in it and grows
    const { raw, neat } = c.frozen; if (!A.strokes.has(key(me().id, neat.id))) return false; raw.done = false; raw.vis = null; stamp(raw); swap(neat, raw); A.mine = A.mine.filter((i) => i?.sw?.neat !== neat); A.mine.push(raw.id); A.cur = { sf, st: raw, pid: c.pid, sent: raw.p.length, timer: 0, touch: c.touch }; void e; return true;
  }
  function swap(out, into) { const m = me().id; if (into) { A.strokes.set(key(m, into.id), into); resend(into, false); } if (out) { A.strokes.delete(key(m, out.id)); emit({ a: 'u', id: out.id }); } } // (first the new one, then the old one goes: nobody sees an empty moment)
  function unswap(sw, back) { const from = back ? sw.neat : sw.raw, to = back ? sw.raw : sw.neat; if (!A.strokes.has(key(me().id, from.id))) return false; to.done = true; to.vis = null; stamp(to); swap(from, to); return true; }
  function bindPointer(sf) {
    const cv = sf.cv;
    const sched = () => { const c = A.cur; if (c && !c.timer) c.timer = setTimeout(() => A.cur === c && sendPts(c), 50); }; // ~20 messages a second, however fast the pointer reports
    const pointAt = (e) => { measure(sf); return fromEv(sf, e); };
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !e.isPrimary) { if (A.cur?.touch) dropCur(true); if (A.og?.touch) A.O.cancelDrag(); return; } // a second finger: that is no stroke (the picture is being handled, not drawn on); the line of the first one is taken back
      if (!A.drawing || !A.canDraw() || e.button > 0) return;
      if (e.pointerType === 'pen') { A.penAt = performance.now(); A.penSeen = true; if (A.cur?.touch) dropCur(true, true); /* a palm that began a line: the pencil wins */ } else if (e.pointerType === 'touch' && A.penSeen && A.tool !== 't' && A.tool !== 'k') return; // palm rejection: once a pencil has drawn, fingers do not (a text or a sticker may be put, moved and written with a finger all the same)
      if (A.fly) { A.fly = ''; for (const o of A.surfaces) if (o.bar) paintBar(o); } if (A.cur) return; if (A.O.pointer(sf, e, 'down')) return; // (the text and sticker tools handle objects, not lines)
      e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {} measure(sf); const p = fromEv(sf, e); A.down = true; env.stroke?.(true);
      const touch = e.pointerType === 'touch';
      if (A.tool === 'x') { A.erased = null; A.cur = { sf, erase: true, pid: e.pointerId, touch, t0: performance.now() }; erase(sf, p); return; }
      if (A.tool === 'l') { A.cur = { sf, laser: true, pid: e.pointerId, at: 0, touch }; laser(p, true); return; }
      const t = A.tool, w = Math.round(WIDTHS[A.wi] * (t === 'h' ? HL : 1)), st = { from: me().id, id: rid(), t, c: A.col(), w, p: [p[0], p[1]], done: false }; stamp(st);
      A.strokes.set(key(st.from, st.id), st); A.mine.push(st.id); A.redoSt = []; A.cur = { sf, st, pid: e.pointerId, sent: 2, timer: 0, touch }; if (SHAPES.includes(t)) { st.p.push(p[0], p[1]); } emit({ a: 'b', id: st.id, t, c: st.c, w, p }); dirty();
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'pen') { A.penAt = performance.now(); if (e.buttons) A.penSeen = true; } // (a pencil that only hovers has not drawn)
      if (A.og && A.O.pointer(sf, e, 'move')) return; let c = A.cur; if (!c || e.pointerId !== c.pid) return; e.preventDefault(); if (c.frozen) { if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < 18 || !goOn(sf, c, e)) return; c = A.cur; }
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null, list = evs && evs.length ? evs : [e];
      if (c.erase) { for (const ev of list) erase(sf, fromEv(sf, ev)); return; }
      if (c.laser) { const now = performance.now(); if (now - c.at > 36) { c.at = now; laser(fromEv(sf, e)); } return; }
      let st = c.st;
      for (const ev of list) { const p = fromEv(sf, ev); if (SHAPES.includes(st.t)) { st.p[2] = p[0]; st.p[3] = p[1]; c.dirtyG = true; stamp(st); continue; }
        const n = st.p.length, dx = p[0] - st.p[n - 2], dy = p[1] - st.p[n - 1]; if (dx * dx + dy * dy < 9) continue; if (n / 2 >= STROKE_PTS) st = nextLine(c); st.p.push(p[0], p[1]); stamp(st); }
      holdWatch(sf, c, st, e); sched(); dirty();
    });
    const up = (e) => {
      if (A.og && A.O.pointer(sf, e, 'up')) return; const c = A.cur; if (!c || (e.pointerId != null && e.pointerId !== c.pid)) return; A.cur = null; A.down = false; env.stroke?.(false); clearTimeout(c.timer); clearTimeout(c.hold); A.seeNow(); if (c.frozen) return;
      if (c.erase) { if (A.erased?.length) { A.mine.push({ er: A.erased }); A.redoSt = []; bars(); } A.erased = null; return; } if (c.laser) { emit({ a: 'l', p: null }); return; }
      sendPts(c); const st = c.st;
      if (SHAPES.includes(st.t) && Math.abs(st.p[2] - st.p[0]) < 25 && Math.abs(st.p[3] - st.p[1]) < 25) { A.strokes.delete(key(st.from, st.id)); A.mine.pop(); emit({ a: 'u', id: st.id }); dirty(); return; } // a tap with a shape tool is no shape
      st.done = true; stamp(st); emit({ a: 'e', id: st.id, ...(SHAPES.includes(st.t) ? { p: st.p.slice(2, 4) } : {}) }); dirty(); bars(); env.changed?.();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    void pointAt;
  }
  function laser(p, first) { const L = A.lasers.get(me().id) || { pts: [], c: A.col() }; L.c = A.col(); L.pts.push({ x: p[0], y: p[1], t: performance.now() }); if (L.pts.length > 40) L.pts.shift(); A.lasers.set(me().id, L); emit({ a: 'l', p, c: L.c }); dirty(); void first; }
  function dist2seg(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0, x = ax + t * dx - px, y = ay + t * dy - py; return Math.sqrt(x * x + y * y); }
  function hit(sf, st, x, y, tol) { // is the point (x, y) in px within tol of the ink of this stroke
    const P = (i) => toPx(sf, st.p[2 * i], st.p[2 * i + 1]), n = st.p.length / 2, r = tol + wPx(sf, st.w) / 2;
    if (st.t === 'p' || st.t === 'h') { if (n === 1) { const [a, b] = P(0); return Math.hypot(a - x, b - y) <= r; } for (let i = 0; i < n - 1; i++) { const [a, b] = P(i), [c, d] = P(i + 1); if (dist2seg(x, y, a, b, c, d) <= r) return true; } return false; }
    if (n < 2) return false; const [a, b] = P(0), [c, d] = P(1);
    if (st.t === 'n' || st.t === 'a') return dist2seg(x, y, a, b, c, d) <= r;
    if (st.t === 'r') { const x0 = Math.min(a, c), x1 = Math.max(a, c), y0 = Math.min(b, d), y1 = Math.max(b, d); return [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].some((s) => dist2seg(x, y, ...s) <= r); }
    const cx = (a + c) / 2, cy = (b + d) / 2, rx = Math.abs(c - a) / 2, ry = Math.abs(d - b) / 2; let px = cx + rx, py = cy; for (let i = 1; i <= 48; i++) { const t = (i / 48) * Math.PI * 2, qx = cx + rx * Math.cos(t), qy = cy + ry * Math.sin(t); if (dist2seg(x, y, px, py, qx, qy) <= r) return true; px = qx; py = qy; } return false;
  }
  function erase(sf, p) { // whole strokes: your own; for a moderator (the presenter, the board's opener, the host) anybody's
    const [x, y] = toPx(sf, p[0], p[1]); const tol = Math.max(8, sf.W < 520 ? 11 : 8) / Math.max(1, V(sf).k * 0.7); let gone = false, mod = A.isMod();
    for (const [k, st] of [...A.strokes]) { const mine = st.from === me().id; if ((mine || mod) && hit(sf, st, x, y, tol)) { const at = mine ? A.mine.indexOf(st.id) : -1; A.strokes.delete(k); if (mine) A.mine = A.mine.filter((i) => i !== st.id); (A.erased || (A.erased = [])).push({ st, at, ...(mine ? {} : { who: st.from }) }); emit({ a: 'u', id: st.id, ...(mine ? {} : { who: st.from }) }); gone = true; } }
    const eo = A.O.eraseAt(sf, [x, y]); if (eo) { gone = true; (A.erased || (A.erased = [])).push(eo); }
    if (gone) { dirty(); bars(); env.changed?.(); }
  }
  A.undo = () => { if (A.edit) { const E = A.edit, empty = E.isNew && !E.ta.value.trim(); A.O.closeEdit(false); if (empty) { bars(); env.changed?.(); return true; } /* (the field that had just been opened goes, nothing older) */ } /* (words that are being written are finished first: then it is they that are taken back) */ while (A.mine.length) { const id = A.mine.pop(); if (id && id.sw) { if (!unswap(id.sw, true)) continue; A.mine.push(id.sw.raw.id); A.redoSt.push({ reSwap: id.sw }); dirty(); bars(); env.changed?.(); return true; } if (id && id.er) { if (A.unerase(id.er)) return true; continue; } if (id && id.ch) { if (!A.O.change(id.ch, 'was')) { const o = A.objs.get(id.ch.k), { was, now } = id.ch; if (!o || !A.O.canMod(o) || Object.keys(was).every((f) => was[f] === now[f])) continue; /* (turned to the left and back again: a step that has changed nothing) */ bars(); env.byOther?.(); return false; } /* (somebody else has written or coloured it since: that is said, and nothing older goes in its place) */ A.redoSt.push({ reCh: id.ch }); if (A.redoSt.length > 50) A.redoSt.shift(); bars(); env.changed?.(); return true; } if (typeof id === 'string' && id.startsWith('o:')) { if (A.O.undoObj(id.slice(2))) { if (A.redoSt.length > 50) A.redoSt.shift(); dirty(); bars(); env.changed?.(); return true; } continue; } const k = key(me().id, id), st = A.strokes.get(k); if (st) { A.strokes.delete(k); A.redoSt.push(st); if (A.redoSt.length > 50) A.redoSt.shift(); emit({ a: 'u', id }); dirty(); bars(); env.changed?.(); return true; } } return false; };
  // The undo list (A.mine) holds what you did, in order: the id of a stroke; {sw} a stroke made straight; 'o:<id>' a text or a sticker; {er} what one sweep of the eraser, or the bin, took away; {ch} a text or a sticker that was moved, resized, turned, recoloured or written differently.
  A.unerase = (items, cancel) => { // the eraser is undone like a stroke: what one sweep took away comes back, and the sweep itself waits on the redo stack (cancel: the sweep did not count at all, a pinch began: everything goes back to its place in the list too)
    let n = 0; const others = []; for (const it of cancel ? [...items].reverse() : items) {
      if (it.who) { if (A.isMod()) { others.push([it.who, (it.st || it.o).id, it.st ? 0 : 1]); n++; } continue; } // (somebody else's: the server has kept it and gives it to everybody again)
      if (it.st) { const st = it.st, k = key(me().id, st.id); if (A.strokes.has(k)) continue; st.done = true; st.vis = null; stamp(st); A.strokes.set(k, st); if (cancel && it.at >= 0) A.mine.splice(Math.min(it.at, A.mine.length), 0, st.id); else if (!A.mine.some((i) => i?.sw?.neat.id === st.id)) A.mine.push(st.id); resend(st, false); n++; }
      else if (it.o && A.O.redoObj({ ...it.o }, cancel ? it.at : -1)) n++;
    }
    for (let i = 0; i < others.length; i += 200) emit({ a: 'rv', l: others.slice(i, i + 200) }); if (cancel) { dirty(); bars(); return n > 0; }
    if (!n) return false; A.redoSt.push({ reErase: items }); if (A.redoSt.length > 50) A.redoSt.shift(); dirty(); bars(); env.changed?.(); return true;
  };
  A.reerase = (items) => {
    const again = []; for (const it of items) {
      const w = it.who ? { who: it.who } : {}; if (it.who && !A.isMod()) continue;
      if (it.st) { const k = key(it.who || me().id, it.st.id); if (A.strokes.delete(k)) { if (!it.who) A.mine = A.mine.filter((i) => i !== it.st.id); emit({ a: 'u', id: it.st.id, ...w }); again.push({ st: it.st, at: -1, ...w }); } }
      else if (it.o) { const o = A.objs.get(key(it.who || me().id, it.o.id)); if (o) { const c = { ...o, _l: null }; A.O.remove(o); again.push({ o: c, at: -1, ...w }); } }
    }
    if (!again.length) return false; A.mine.push({ er: again }); dirty(); bars(); env.changed?.(); return true;
  };
  A.redo = () => { // the stroke you took back comes again, to everybody, as a fresh stroke with the same id (the server forgot it when it was undone)
    if (A.edit) A.O.closeEdit(false); const st = A.redoSt.pop(); if (!st || !A.sess) return false; if (st.reSwap) { if (!unswap(st.reSwap, false)) return false; A.mine = A.mine.filter((i) => i !== st.reSwap.raw.id); A.mine.push({ sw: st.reSwap }); dirty(); bars(); env.changed?.(); return true; } if (st.reErase) return A.reerase(st.reErase); if (st.reCh) { if (!A.O.change(st.reCh, 'now')) return false; A.mine.push({ ch: st.reCh }); bars(); env.changed?.(); return true; } if (st.objUndo) { const ok = A.O.redoObj(st.objUndo); bars(); env.changed?.(); return ok; } const k = key(me().id, st.id); if (A.strokes.has(k)) return false;
    st.done = true; st.vis = null; stamp(st); A.strokes.set(k, st); A.mine.push(st.id); resend(st, false);
    dirty(); bars(); env.changed?.(); return true;
  };
  // What a clear takes away is kept here too: without a connection there is nobody to ask for it ("Вернуть" works all the same), and what the server has never seen can only come from here.
  const cutPage = (who) => { const f = (x) => !who || x.from === who, st = [...A.strokes.values()].filter(f), ob = [...A.objs.values()].filter(f); if (!st.length && !ob.length) return; let c = A.cuts.find((x) => x.u === A.cu); if (!c) { A.cuts.push((c = { u: A.cu, pages: [] })); if (A.cuts.length > 8) A.cuts.shift(); } c.pages.push({ pg: A.pg, st, ob }); };
  function putBack(u, own) { // (own: only your own marks; the others' are in the picture that has just come from the server)
    const c = A.cuts.find((x) => x.u === u), m = me().id; if (!c) return; for (const e of c.pages) A.inPage(e.pg, () => {
      for (const st of e.st) { const k = key(st.from, st.id); if ((own && st.from !== m) || A.strokes.has(k)) continue; st.done = true; A.strokes.set(k, st); if (st.from === m) A.mine.push(st.id); }
      for (const o of e.ob) { const k = key(o.from, o.id); if ((own && o.from !== m) || A.objs.has(k)) continue; A.objs.set(k, o); if (o.from === m) A.mine.push('o:' + o.id); }
    }); dirty(); bars();
  }
  A.clear = (all) => { // all: a moderator wipes everybody's ink (the server decides; for anybody else it is "mine"). The server keeps what was cleared for a few seconds: A.restore() takes it back for everybody.
    if (!A.sess) return 0; all = !!all && A.isMod(); if (all) env.wiped?.(); if (A.cur) dropCur(false); A.O.closeEdit(false); /* (words that are just being typed are finished first: "Вернуть" can then bring them back like everything else) */ A.cu = rid(); cutPage(all ? '' : me().id); let n = 0; for (const [k, st] of [...A.strokes]) if (all || st.from === me().id) { A.strokes.delete(k); n++; } for (const [k, o] of [...A.objs]) if (all || o.from === me().id) { A.O.closeEdit(true, true); A.objs.delete(k); if (A.sel === k) A.sel = ''; n++; }
    A.mine = []; A.redoSt = []; emit({ a: 'cl', u: A.cu, ...(all ? { all: true } : {}) }); dirty(); bars(); env.changed?.(); return n;
  };
  A.restore = (u) => { if (!A.sess) return false; if (!emit({ a: 'rs', ...(u ? { u } : {}) })) putBack(u || A.cu); return true; }; // the strokes come back in a 'bulk' from the server, to everybody (u: which clear, see A.cu). Without a connection they come back here, and to the others when it is there again
  A.setAllow = (on) => { if (A.isMod()) order({ a: 'perm', allow: !!on }); };
  A.mute = (who, on) => { if (A.isMod() && who && who !== me().id) order({ a: 'mu', who, on: !!on }); }; // drawing off (or on again) for ONE person
  A.removeMarks = (who) => { if (!A.isMod() || !who || who === me().id) return 0; A.cu = rid(); let n = 0; A.eachPage(() => { cutPage(who); for (const [k, st] of [...A.strokes]) if (st.from === who) { A.strokes.delete(k); n++; } n += A.O.onClear(false, who); }); emit({ a: 'rm', who, u: A.cu }); dirty(); bars(); env.changed?.(); return n; }; // every mark of one person, on every page, taken back with 'Вернуть' like a clear
  A.outbox = () => { // what waits for the connection
    const q0 = A.lostQ || Infinity, r = { strokes: 0, erased: 0, objects: 0, clear: 0, n: 0 }, pages = [...A.pgs.values()], m = me().id; for (const [k, q] of A.tq) if (q >= q0) r[k.startsWith('o:') ? 'objects' : pages.some((p) => p.strokes.has(key(m, k))) ? 'strokes' : 'erased']++;
    for (const x of A.fq.values()) if (x.q >= q0) r.erased++; if (A.cmd.some((x) => x.a === 'cl' && x.q >= q0)) r.clear = 1; r.n = r.strokes + r.erased + r.objects + r.clear; return r;
  };
  // the page as a picture: the video frame (or the paper of a board) with everybody's ink on it, at the size of the frame
  A.exportImage = async (o) => (await A.exportSheet(o))?.blob || null;
  A.exportSheet = async (o) => { await A.O.ready(); return A.sheetNow(o); };
  A.sheetNow = ({ video, ar, paper, maxW = 2560, type = 'image/png', q } = {}) => { // (draws at once, before anything is awaited: inside A.inPage() the page is only this one for the length of the call)
    const bg = paper ? A.P.img() : null; if (bg) video = { videoWidth: bg.naturalWidth, videoHeight: bg.naturalHeight }; const vw = video?.videoWidth || 0, vh = video?.videoHeight || 0, a = vw && vh ? vw / vh : ar || (A.sess?.ar ? A.sess.ar / 100 : 16 / 9);
    let W = vw && vh ? vw : 1600, H = vw && vh ? vh : Math.round(1600 / a); const k = Math.min(1, maxW / W); W = Math.round(W * k); H = Math.round(H * k);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
    ctx.fillStyle = A.page()?.bg ? '#ffffff' : paper || '#14100d'; ctx.fillRect(0, 0, W, H); if (bg) drawBg(ctx, { x: 0, y: 0, w: W, h: H }, bg);
    if (!paper && vw && vh) { try { ctx.drawImage(video, 0, 0, W, H); } catch { return Promise.resolve(null); } }
    const sf = { rect: { x: 0, y: 0, w: W, h: H } };
    for (const st of A.strokes.values()) drawStroke(ctx, sf, { ...st, vis: null }); A.O.draw(ctx, sf);
    return new Promise((res) => { try { cv.toBlob((b) => { cv.width = 0; /* (an iPad has room for a few pictures of this size at a time) */ res(b && { blob: b, w: W, h: H }); }, type, q); } catch { res(null); } });
  };
  A.renderInk = (ctx, rect, noBg) => { const sf = { rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h } }; ctx.save(); ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip(); if (!noBg && A.sess?.kind === 'board' && A.page()?.bg) { ctx.fillStyle = '#fff'; ctx.fillRect(rect.x, rect.y, rect.w, rect.h); const im = A.P.img(); if (im) drawBg(ctx, rect, im); } for (const st of A.strokes.values()) if (st.t !== 'l') drawStroke(ctx, sf, { ...st, vis: null }); A.O.draw(ctx, sf); ctx.restore(); return A.strokes.size + A.objs.size; }; // (the recording: the ink of a share or a board, drawn into the rectangle where the picture sits)
  A.flash = (b, c) => { A.flashes.push({ b, c: c || '#d8403a', t: performance.now() }); dirty(); }; // (b: a box in 0..10000)
  A.count = (own) => { let n = 0; for (const st of A.strokes.values()) if (!own || st.from === me().id) n++; return n + A.O.count(own); };

  // ---------- messages from the server (the sender is whoever the server says) ----------
  function flag(from, st, now) { if (A.off) return; const n = st.p.length; A.flags.set(from, { x: st.p[n - 2], y: st.p[n - 1], c: st.c, t: now }); }
  function wipeAll() { env.wiped?.(); dropCur(false); A.O.wipe(); A.lessonWipe(); A.P.reset(); A.lasers.clear(); A.flags.clear(); A.tq.clear(); A.fq.clear(); A.cmd = []; A.cuts = []; A.lostQ = A.held = 0; clearTimeout(A.snap?.t); A.snap = null; clearTimeout(A.slowT); A.slowT = 0; }
  const more = () => { if (!A.snap) return; clearTimeout(A.snap.t); A.snap.t = setTimeout(finishSnap, 10000); A.held = performance.now(); }; // (a piece of the picture has come, the end of it is on its way: the timer is only for the case that it never comes)
  function finishSnap() { // the picture the server holds is complete. What was lost with the socket is done again, in the order in which it was done; for everything else the server is right
    A.held = 0; const sn = A.snap; if (!sn) return; clearTimeout(sn.t); A.snap = null; const meId = me().id, live = A.cur?.st, aq = sn.aq, todo = [], cmd = A.cmd.filter((x) => x.q > aq), turned = cmd.filter((x) => x.a === 'pt').pop(), both = (x) => !!x.u && cmd.some((y) => y.u === x.u && (y.a === 'rs') !== (x.a === 'rs')); A.cmd = []; A.lostQ = 0;
    for (const x of cmd) if (both(x)) { if (x.a === 'rs') putBack(x.u, true); } else if (x.a !== 'pt' || x === turned) todo.push([x.q, () => orderAgain(x)]); // (a clear and its "Вернуть", both lost: nothing has happened)
    for (const x of A.fq.values()) if (x.q > aq && Date.now() - x.q < 60000) todo.push([x.q, () => { // somebody else's mark that was changed or taken away here
      const { type, s: _s, q, pg, ...m } = x, k = key(m.who, m.id), line = m.a === 'u', p = [...A.pgs.values()].find((p) => p[line ? 'strokes' : 'objs'].has(k)); if (p) A.inPage(p.id, () => { if (line) { A.strokes.delete(k); emit(m); } else A.O.again(k, m); }); }]);
    A.eachPage((p) => { for (const st of [...A.strokes.values()]) {
      if (st.from !== meId) continue; const k = key(meId, st.id), srv = sn.seen.get(k), q = A.tq.get(st.id) || 0;
      if (q > aq || (!srv && st === live)) todo.push([q, () => A.inPage(p.id, () => { if (A.strokes.get(k) === st) resend(st, st === live); })]);
      else if (!srv) { A.strokes.delete(k); A.mine = A.mine.filter((i) => i !== st.id); } else if (st !== live && (srv.p.length !== st.p.length || !!srv.d !== !!st.done)) A.strokes.set(k, { from: meId, id: st.id, t: srv.t, c: srv.c, w: srv.w, p: srv.p.slice(), done: !!srv.d });
    } });
    for (const [id, q] of A.tq) if (q > aq && !id.startsWith('o:') && sn.seen.has(key(meId, id)) && ![...A.pgs.values()].some((p) => p.strokes.has(key(meId, id)))) todo.push([q, () => emit({ a: 'u', id })]); // taken back or rubbed out (the server finds the page)
    A.O.finishSnap(sn, todo); todo.sort((a, b) => a[0] - b[0]); for (const [, f] of todo) f();
    for (const [k, q] of A.tq) if (q <= aq) A.tq.delete(k); for (const [k, x] of A.fq) if (x.q <= aq) A.fq.delete(k); dirty(); bars();
  }
  function orderAgain(x) { // an order that never arrived. One that is half a minute old is not carried out any more over the heads of the others (who have gone on working); a clear of one's own marks is
    const { type, s: _s, q, ...m } = x, late = Date.now() - q > 30000, meId = me().id, live = A.cur?.st; if (m.a === 'cl' && late) delete m.all; else if (late && !['rs', 'rv', 'pv'].includes(m.a)) return; // (what is taken back, and an answer to a question that is still open, never comes too late)
    const wipe = (who) => { for (const [k, st] of [...A.strokes]) if ((!who || st.from === who) && st !== live && !(st.from === meId && (A.tq.get(st.id) || 0) > q)) { A.strokes.delete(k); if (st.from === meId) A.mine = A.mine.filter((i) => i !== st.id); } A.O.onClear(!who, who, null, q); };
    if (m.a === 'cl') return void A.inPage(m.pg ?? A.pg, () => { emit(m); wipe(m.all ? '' : meId); });
    if (m.a === 'rm') { emit(m); return A.eachPage(() => wipe(m.who)); } if (m.a === 'pt' && !(A.pgs.has(m.id) && A.canTurn())) return; emit(m);
  }
  const keysOf = (l) => new Set((Array.isArray(l) ? l : []).flatMap((x) => (Array.isArray(x) ? x.slice(1).map((id) => x[0] + ':' + id) : []))); // [[whose, id, id, …], …]
  const alive = (i) => (typeof i === 'string' ? (i.startsWith('o:') ? A.objs.has(key(me().id, i.slice(2))) : A.strokes.has(key(me().id, i))) : i.sw ? A.strokes.has(key(me().id, i.sw.neat.id)) : !!i.ch && A.objs.has(i.ch.k)); // is there still something to take back
  const askAll = (ms) => { clearTimeout(A.slowT); A.slowT = setTimeout(() => { A.slowT = 0; if (!A.sess) return; if (env.send({ type: 'an', s: A.sess.s, a: 'sync' })) A.hold(); askAll(7000); }, ms); }; // the server could not take everything (too much at once): its picture is asked for, what is missing in it goes again
  A.onMsg = (m) => { if (m.a === 'sess' && Number.isSafeInteger(m.aq)) A.sq = Math.max(A.sq, m.aq); // (a clock that was put back, or another device: the numbers go on from the last one)
    if (m.a === 'see') { if (A.sess && m.s === A.sess.s) seeMsg(m); return; } if (m.a === 'slow') { if (A.sess && m.s === A.sess.s && !A.slowT) askAll(1500); return; } // a message about a page that is not on the screen is handled inside that page
    if (Number.isInteger(m.pg) && A.sess?.kind === 'board' && m.pg !== A.pg && m.a !== 'sess' && m.a !== 'off') { if (m.s != null && m.s !== A.sess.s) return; if (m.a !== 'l') { A.inPage(m.pg, () => onMsg(m)); bars(); } return; }
    onMsg(m);
  };
  const onMsg = (m) => {
    const now = performance.now(), from = m.from, mine = from === me().id;
    if (m.a === 'sess') {
      const was = A.sess, same = !!was && was.s === m.s && was.kind === m.kind;
      if (m.snap && same) { const kept = new Set([A.edit?.o, A.og?.o, A.og2?.o].filter((o) => o && o.from !== me().id)); for (const p of A.pgs.values()) { for (const [k, st] of [...p.strokes]) if (st.from !== me().id) p.strokes.delete(k); for (const [k, o] of [...p.objs]) if (o.from !== me().id && !A.O.inHand(o)) p.objs.delete(k); } A.sel = A.objs.has(A.sel) ? A.sel : ''; A.tm = null; A.pl = null; A.lasers.clear(); A.flags.clear(); clearTimeout(A.snap?.t); clearTimeout(A.slowT); A.slowT = 0; const aq = Number.isSafeInteger(m.aq) ? m.aq : Date.now() - 4000; A.snap = { aq, seen: new Map(), seenO: new Map(), kept, t: 0 }; more(); const pt = A.cmd.filter((x) => x.a === 'pt' && x.q > aq).pop(); A.turnLost = pt && Date.now() - pt.q < 30000 ? pt.id : 0; } // the same session after a gap: the others' ink is rebuilt from the picture, your own is settled when it is complete
      else if (m.snap || !same) wipeAll();
      A.sess = { s: m.s, kind: m.kind, owner: m.owner, allow: m.allow !== false, ar: m.ar || 0, mu: Array.isArray(m.mu) ? m.mu.slice(0, 60) : [] }; A.P.sync(m);
      if (A.cur && !A.canDraw()) dropCur(true); // drawing was switched off for you in the middle of a line: it ends here and at the server, cleanly
      if (A.drawing && !A.canDraw()) A.drawing = false; env.session?.(A.sess, was); A.refresh(); return;
    }
    if (m.a === 'off') { const was = A.sess; A.P.stop(); A.sess = null; wipeAll(); A.drawing = A.penBack = false; env.session?.(null, was); for (const sf of A.surfaces) applyMode(sf); dirty(); return; }
    if (!A.sess || (m.s != null && m.s !== A.sess.s)) return;
    if (m.a === 'snapEnd') { finishSnap(); return; }
    if (A.onLessonMsg(m)) return; if (A.O.onMsg(m)) return;
    if (m.a === 'rej') { const c = A.cur; if (c?.st && c.st.id === m.id) dropCur(true); else { const k = key(me().id, m.id), st = A.strokes.get(k); if (st) { A.strokes.delete(k); A.mine = A.mine.filter((i) => i !== m.id); emit({ a: 'u', id: m.id }); dirty(); bars(); } } return; } // the server did not take a stroke of yours (no right to draw at that moment): it is not kept here either
    if (m.a === 'warn') { env.warn?.(m.k); return; }
    if (m.a === 'rm' || m.a === 'cl') { // a clear: exactly the marks the server names go (k lines, o texts and stickers; without the lists, from an older server: whatever is here of them). It comes to whoever cleared as well: somebody's line that was on its way in that moment goes there too
      const meId = me().id, live = A.cur?.st, K = m.k ? keysOf(m.k) : null, gone = (st) => (K ? K.has(key(st.from, st.id)) : m.a === 'rm' ? st.from === m.who : !!m.all || st.from === from), hand = !!live && gone(live);
      if (m.a === 'cl') A.O.onClear(!!m.all, from, m.o ? keysOf(m.o) : null); for (const [k, st] of [...A.strokes]) if (st !== live && gone(st)) A.strokes.delete(k);
      if (m.a === 'rm' && m.who === meId) { if (hand) dropCur(false); if (now - (A.rmAt || -1e9) > 2000) { A.rmAt = now; env.removed?.(m.who, from); } } else if (hand) resend(live, true); // (a line still in your hand outlives somebody's clear, it was begun before the clear reached you: it is put on the server again, whole. Not when it is about your marks)
      if (m.all && !mine) env.wiped?.(); if (m.a === 'rm' ? m.who === meId : m.all && !mine) { A.mine = A.mine.filter(alive); A.redoSt = []; } dirty(); bars(); env.changed?.(); return;
    }
    if (m.a === 'bulk') {
      for (const o of m.strokes || []) {
        const k = key(o.from, o.id), own = o.from === me().id;
        if (A.snap && own) { A.snap.seen.set(k, o); if (A.strokes.has(k) || (A.tq.get(o.id) || 0) > A.snap.aq) continue; } // (own ink is kept as it is here, also when it was taken back meanwhile; it is compared when the picture is complete)
        const st = { from: o.from, id: o.id, t: o.t, c: o.c, w: o.w, p: o.p.slice(), done: !!o.d }; A.strokes.set(k, st); if (own && !A.mine.includes(st.id) && !A.mine.some((i) => i?.sw?.neat.id === st.id)) A.mine.push(st.id);
        if (m.nw && !own) { flag(o.from, st, now - FLAG_MS + 500); env.remoteInk?.(o.from); if (st.done) env.markDone?.(o.from, st); } // (somebody's line that came whole: for the list of marks it is a line like any other)
      }
      more(); dirty(); bars(); return;
    }
    if (mine && m.a !== 'u') return; // (the server never echoes your own strokes: only what it did to them: an eviction, an erase by a moderator)
    if (m.a === 'b') { const st = { from, id: m.id, t: m.t, c: m.c, w: m.w, p: m.p.slice(), done: false, vis: 1 }; if (SHAPES.includes(st.t)) st.p.push(st.p[0], st.p[1]); A.strokes.set(key(from, m.id), st); flag(from, st, now); env.remoteInk?.(from); }
    else if (m.a === 'p') { const st = A.strokes.get(key(from, m.id)); if (!st) return; let x = st.p[st.p.length - 2], y = st.p[st.p.length - 1]; for (let i = 0; i < m.p.length; i += 2) { x += m.p[i]; y += m.p[i + 1]; st.p.push(x, y); } if (st.vis == null) st.vis = st.p.length / 2 - m.p.length / 2; flag(from, st, now); }
    else if (m.a === 'g') { const st = A.strokes.get(key(from, m.id)); if (!st) return; st.p[2] = m.p[0]; st.p[3] = m.p[1]; flag(from, st, now); }
    else if (m.a === 'e') { const st = A.strokes.get(key(from, m.id)); if (!st) return; if (m.p) { st.p[2] = m.p[0]; st.p[3] = m.p[1]; } st.done = true; env.markDone?.(from, st); const F = A.flags.get(from); if (F) F.t = Math.min(F.t, now - FLAG_MS + 500); } // the flag goes soon after the pen is lifted
    else if (m.a === 'u' && m.q) { if (mine && (A.tq.get(m.id) || 0) <= m.q && A.cur?.st?.id !== m.id && A.strokes.delete(key(from, m.id))) A.mine = A.mine.filter((i) => i !== m.id); } // our own taking back, told back: it had been brought here once more by somebody's "Вернуть"
    else if (m.a === 'u') {
      const st = A.strokes.get(key(from, m.id)); A.strokes.delete(key(from, m.id));
      if (mine) { A.mine = A.mine.filter((i) => i !== m.id); const c = A.cur; if (c?.st && c.st.id === m.id) { if (!c.revived && !m.by) { c.revived = true; A.strokes.set(key(from, m.id), c.st); resend(c.st, true); } else dropCur(false); } else if (m.ev && !m.by && st) env.evicted?.(); } // an eviction or an erase (by) of YOUR stroke: it goes here too (a line still in your hand is put on the server again, once)
    }
    else if (m.a === 'l') { if (m.p === null) { return; } const L = A.lasers.get(from) || { pts: [], c: '#d8403a' }; L.c = /^#[0-9a-f]{6}$/.test(m.c || '') ? m.c : A.colOf(from); L.pts.push({ x: m.p[0], y: m.p[1], t: now }); if (L.pts.length > 40) L.pts.shift(); A.lasers.set(from, L); A.flags.set(from, { x: m.p[0], y: m.p[1], c: L.c, t: now }); env.remoteInk?.(from); }
    else return; dirty(); bars(); env.changed?.();
  };
  A.colOf = (who) => { let c = null; for (const st of A.strokes.values()) if (st.from === who) c = st.c; return c || env.colorOf?.(who) || '#d8403a'; };

  // ---------- toolbar ----------
  // Two homes. The desk (a presenter, a board, a laptop viewer): sf.barHost / sf.fabHost are slots of the side panel, the keys stand in three columns and the picture never changes size when the keys open.
  // Everywhere else (a phone, the old card): the bar is a pill in the host, as before.
  function buildUI(sf) {
    if (!sf.host) return; const on = A.drawing && A.canDraw(), want = !!A.sess && A.canDraw(), desk = !!sf.barHost;
    // the entry key: a pill in the slot (or in the caption band), only while drawing is allowed and not yet on
    if (want && !on) { if (!sf.fab) { const b = document.createElement('button'); b.type = 'button'; b.className = 'an-fab'; b.setAttribute('aria-keyshortcuts', 'D'); b.dataset.tip = 'anDrawTip'; b.dataset.key = 'D'; b.onclick = (e) => { e.stopPropagation(); A.setDrawing(true); if (e.detail === 0) sf.bar?.querySelector('.an-t.on')?.focus(); }; (sf.fabHost || sf.host).appendChild(b); sf.fab = b; } sf.fab.innerHTML = ico('pen', 'ic-m') + `<span>${env.t('anDraw')}</span>` + (desk ? '<kbd class="an-kk" aria-hidden="true">D</kbd>' : ''); sf.fab.setAttribute('aria-label', env.t('anDraw')); }
    else if (sf.fab) { sf.fab.remove(); sf.fab = null; }
    const mute = !!A.sess && !A.canDraw() && !A.away() && !desk && sf.host; // may not draw: say so, quietly, for as long as it is so (the desk says it in its panel)
    if (mute && !sf.off) { sf.off = document.createElement('span'); sf.off.className = 'an-off'; sf.off.setAttribute('role', 'status'); sf.host.appendChild(sf.off); } else if (!mute && sf.off) { sf.off.remove(); sf.off = null; }
    if (sf.off) sf.off.textContent = A.muted() ? tr('anMutedShort') : tr('deskNoDraw');
    if (!on) { if (sf.bar) { sf.bar.remove(); sf.bar = null; sf.host.style.removeProperty('--an-b'); sf.host.style.removeProperty('--an-r'); sf.bro?.disconnect(); } return; }
    const compact = !desk && (!!sf.compact || phoneQ.matches); sf.isCompact = compact; // a phone: one row of keys that floats over the picture (it never takes room from it); the rest in a flyout
    if (!sf.bar) { sf.bar = document.createElement('div'); sf.bar.className = 'an-bar' + (desk ? ' in-desk' : ''); sf.bar.setAttribute('role', 'toolbar'); sf.bar.setAttribute('aria-label', env.t('anBar')); (sf.barHost || sf.host).appendChild(sf.bar); sf.bar.addEventListener('pointerdown', (e) => e.stopPropagation()); sf.bar.addEventListener('click', (e) => e.stopPropagation());
      sf.bar.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; const bs = [...sf.bar.querySelectorAll('button')].filter((b) => !b.disabled), i = bs.indexOf(document.activeElement); if (i < 0) return; e.preventDefault(); bs[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); });
      if (!desk && !compact) { sf.bro = new ResizeObserver(() => { const h = sf.bar.offsetHeight, w = sf.bar.offsetWidth, side = sf.bar.classList.contains('side') || getComputedStyle(sf.bar).getPropertyValue('--side').trim() === '1'; sf.host.style.setProperty('--an-b', side ? '0px' : h + 'px'); sf.host.style.setProperty('--an-r', side ? w + 'px' : '0px'); dirty(); }); sf.bro.observe(sf.bar); } }
    if (compact) { sf.bro?.disconnect(); sf.bro = null; sf.host.style.removeProperty('--an-b'); sf.host.style.removeProperty('--an-r'); }
    sf.bar.classList.toggle('an-compact', compact); sf.host.classList.toggle('an-cmp', compact);
    paintBar(sf);
  }
  phoneQ.addEventListener?.('change', () => { for (const sf of A.surfaces) { const was = sf.bar; if (was) { was.remove(); sf.bar = null; } applyMode(sf); } });
  const btn = (cls, tip, key, icon, label, pressed) => `<button type="button" class="an-k ${cls}" data-tip="${tip}" ${key ? `data-key="${key}" aria-keyshortcuts="${key}"` : ''} aria-label="${label}"${pressed != null ? ` aria-pressed="${pressed}"` : ''}>${icon}</button>`;
  const WN = ['anWidthThin', 'anWidthMid', 'anWidthThick'];
  const barClick = (sf, owner) => (e) => { const b = e.target.closest('[data-act]'); if (!b) return; const [a, v] = b.dataset.act.split(':'); e.stopPropagation();
      if (a === 'fly') { A.fly = A.fly === v ? '' : v; paintBar(sf); const nb = sf.bar?.querySelector(`[data-act="fly:${v}"]`); if (nb && e.detail === 0) nb.focus(); return; }
      if (a !== 'clear') A.fly = '';
      if (a === 'k') { A.stk = v; A.setTool('k'); } else if (a === 't') A.setTool(v); else if (a === 'c') { A.color = v; A.O.recolor(v); A.refresh(); } else if (a === 'w') { A.wi = v === 'next' ? (A.wi + 1) % WIDTHS.length : +v; A.refresh(); }
      else if (a === 'undo') { A.undo(); A.refresh(); } else if (a === 'redo') { A.redo(); A.refresh(); } else if (a === 'clear') { if (!A.count(!owner)) return; if (A.armAt > performance.now()) { A.armAt = 0; clearTimeout(A.armT); A.fly = ''; const n = A.clear(owner); if (n) env.cleared?.({ all: owner, n, u: A.cu }); } else { A.armAt = performance.now() + 3000; clearTimeout(A.armT); A.armT = setTimeout(() => { A.armAt = 0; bars(); }, 3000); } A.refresh(); } else if (a === 'done') { const kb = e.detail === 0; A.setDrawing(false); env.afterDone?.(); if (kb) sf.fab?.focus(); }
      const nb = sf.bar?.querySelector(`[data-act="${b.dataset.act}"]`); if (nb && e.detail === 0) nb.focus(); };
  function paintCompact(sf, owner, col, armed, cn, focused) { // the phone's keys: pen, marker, oval, eraser, colour, undo, more, done. The colour key and "more" open one flyout each (colours and widths; laser, rectangle, arrow, redo, bin).
    const T = tr, fly = A.fly || '', MAIN = ['p', 'o', 'x', 't'], tl = (id) => TOOLS.find((x) => x[0] === id), hiddenOn = !MAIN.includes(A.tool);
    const sk = ([id, , k0, hk]) => btn('an-t an-stk' + (A.tool === 'k' && A.stk === id ? ' on' : ''), k0, hk, stickerSvg(id), T(k0), A.tool === 'k' && A.stk === id).replace('<button ', `<button data-act="k:${id}" `);
    const tk = (id) => { const [, ic, k0, hk] = tl(id), k = id === 'x' && owner ? 'anEraseAll' : k0; return btn('an-t' + (A.tool === id ? ' on' : ''), k, hk, ico(ic), T(k), A.tool === id).replace('<button ', `<button data-act="t:${id}" `); };
    let h = `<div class="an-row" role="group" aria-label="${T('anTools')}">` + MAIN.map(tk).join('')
      + `<button type="button" class="an-sw an-cdot${fly === 'c' ? ' open' : ''}" data-act="fly:c" style="--c:${col}" aria-label="${T('anColor')}" aria-expanded="${fly === 'c'}"></button>`
      + btn('an-u', 'anUndo', 'Ctrl+Z', ico('undo'), T('anUndo')).replace('<button ', `<button data-act="undo"${A.mine.length ? '' : ' aria-disabled="true"'} `)
      + `<button type="button" class="an-k an-mo${hiddenOn || fly === 'm' ? ' on' : ''}" data-act="fly:m" aria-label="${T('anMore')}" aria-expanded="${fly === 'm'}" data-tip="anMore">${ico('more')}</button>`
      + btn('an-dn', 'anDone', 'Esc', ico('done'), T('anDone')).replace('<button ', '<button data-act="done" ') + '</div>';
    if (fly === 'c') h += `<div class="an-fly" role="group" aria-label="${T('anColor')}"><div class="an-g an-ink">` + PAL.map((c, i) => `<button type="button" class="an-sw${c === col ? ' on' : ''}" data-act="c:${c}" style="--c:${c}" aria-label="${T('anColorN', { n: i + 1 })}" aria-pressed="${c === col}"></button>`).join('') + `</div><div class="an-g an-wid" role="group" aria-label="${T('anWidth')}">` + WIDTHS.map((w, i) => `<button type="button" class="an-wd${A.wi === i ? ' on' : ''}" data-act="w:${i}" aria-label="${T('anWidthN', { n: i + 1 })}" aria-pressed="${A.wi === i}"><i style="--d:${[2, 4, 7][i]}px"></i></button>`).join('') + '</div></div>';
    if (fly === 'm') h += `<div class="an-fly" role="group" aria-label="${T('anMore')}"><div class="an-g" role="group" aria-label="${T('anStickers')}">` + STK_ROW.map(sk).join('') + `</div><div class="an-g">` + ['h', 'l', 'r', 'a'].map(tk).join('') + btn('an-r', 'anRedo', 'Ctrl+Shift+Z', ico('redo'), T('anRedo')).replace('<button ', `<button data-act="redo"${A.redoSt.length ? '' : ' aria-disabled="true"'} `)
      + btn('an-cl' + (armed ? ' armed' : ''), owner ? 'anClearAll' : 'anClear', '', ico('trash'), T(armed ? (owner ? 'anClearAsk' : 'anClearAskMine') : owner ? 'anClearAll' : 'anClear')).replace('<button ', `<button data-act="clear"${cn ? '' : ' aria-disabled="true"'} `) + '</div>' + (armed ? `<p class="an-ask" role="status" data-act="clear">${T(owner ? 'anClearLine' : 'anClearLineMine')}</p>` : '') + '</div>';
    if (sf.note) h += `<p class="an-note">${sf.note}</p>`;
    sf.bar.style.setProperty('--c', col); sf.bar.onclick = barClick(sf, owner); if (sf.bar._h === h) return; sf.bar.innerHTML = sf.bar._h = h; // (somebody else draws: the keys stay the same elements, or a press on one of them would come to nothing)
    if (focused) sf.bar.querySelector(`[data-act="${focused}"]`)?.focus();
  }
  function paintBar(sf) {
    const bar = sf.bar, T = tr, owner = A.isMod(), col = A.col(), desk = !!sf.barHost, armed = A.armAt > performance.now(), cn = A.count(!owner);
    const focused = bar.contains(document.activeElement) ? document.activeElement.dataset.act : null;
    if (sf.isCompact) return paintCompact(sf, owner, col, armed, cn, focused);
    let h = '';
    const sk = ([id, , k0, hk]) => btn('an-t an-stk' + (A.tool === 'k' && A.stk === id ? ' on' : ''), k0, hk, stickerSvg(id), T(k0), A.tool === 'k' && A.stk === id).replace('<button ', `<button data-act="k:${id}" `);
    const cur = STK_ROW.find((x) => x[0] === A.stk) || STK_ROW[0]; // (the panel has no row to spare: ONE key in the free cell of the tools, the three stickers come in a small card beside it)
    h += `<div class="an-g an-tools" role="group" aria-label="${T('anTools')}">` + TOOLS.map(([id, ic, k0, hk]) => { const k = id === 'x' && owner ? 'anEraseAll' : k0; return btn('an-t' + (A.tool === id ? ' on' : ''), k, hk, ico(ic), T(k), A.tool === id).replace('<button ', `<button data-act="t:${id}" `); }).join('')
      + (desk ? btn('an-t an-stkbtn' + (A.tool === 'k' || A.fly === 's' ? ' on' : ''), 'anStickers', '', stickerSvg(cur[0]), T('anStickers'), A.tool === 'k').replace('<button ', `<button data-act="fly:s" aria-haspopup="true" aria-expanded="${A.fly === 's'}" `) : '') + '</div>';
    if (desk && A.fly === 's') h += `<div class="an-fly an-flyS" role="group" aria-label="${T('anStickers')}">` + STK_ROW.map(sk).join('') + '</div>';
    if (!desk) h += `<div class="an-g an-stks" role="group" aria-label="${T('anStickers')}">` + STK_ROW.map(sk).join('') + '</div>';
    if (desk) h += '<i class="an-sep" aria-hidden="true"></i>';
    h += `<div class="an-g an-ink" role="group" aria-label="${T('anColor')}">` + PAL.map((c, i) => `<button type="button" class="an-sw${c === col ? ' on' : ''}" data-act="c:${c}" style="--c:${c}" aria-label="${T('anColorN', { n: i + 1 })}" aria-pressed="${c === col}"></button>`).join('')
      + (desk ? `<button type="button" class="an-k an-size" data-act="w:next" data-tip="anWidth" aria-label="${T('anWidth')}: ${T(WN[A.wi])}"><i style="--d:${[5, 9, 14][A.wi]}px"></i></button>` : '') + '</div>';
    if (!desk) h += `<div class="an-g an-wid" role="group" aria-label="${T('anWidth')}">` + WIDTHS.map((w, i) => `<button type="button" class="an-wd${A.wi === i ? ' on' : ''}" data-act="w:${i}" aria-label="${T('anWidthN', { n: i + 1 })}" aria-pressed="${A.wi === i}"><i style="--d:${[2, 4, 7][i]}px"></i></button>`).join('') + '</div>';
    else h += '<i class="an-sep" aria-hidden="true"></i>';
    h += `<div class="an-g an-acts">` + btn('an-u', 'anUndo', 'Ctrl+Z', ico('undo'), T('anUndo')).replace('<button ', `<button data-act="undo"${A.mine.length ? '' : ' aria-disabled="true"'} `)
      + btn('an-r', 'anRedo', 'Ctrl+Shift+Z', ico('redo'), T('anRedo')).replace('<button ', `<button data-act="redo"${A.redoSt.length ? '' : ' aria-disabled="true"'} `)
      + btn('an-cl' + (armed ? ' armed' : ''), owner ? 'anClearAll' : 'anClear', '', ico('trash'), T(armed ? (owner ? 'anClearAsk' : 'anClearAskMine') : owner ? 'anClearAll' : 'anClear')).replace('<button ', `<button data-act="clear"${cn ? '' : ' aria-disabled="true"'} `);
    const ask = armed ? `<p class="an-ask" role="status" data-act="clear">${T(owner ? 'anClearLine' : 'anClearLineMine')}</p>` : ''; // the first tap on the bin only asks; the second (within 3 s) clears, on the bin or on the words that ask for it
    if (desk) h += '</div>' + ask + `<button type="button" class="an-dn" data-act="done" data-tip="anDone" data-key="Esc" aria-keyshortcuts="Escape" aria-label="${T('anDone')}">${ico('done')}<span>${T('anDone')}</span><kbd class="an-kk" aria-hidden="true">Esc</kbd></button>`;
    else h += btn('an-dn', 'anDone', 'Esc', ico('done'), T('anDone')).replace('<button ', '<button data-act="done" ') + '</div>';
    if (!desk) h += ask;
    if (sf.note) h += `<p class="an-note">${sf.note}</p>`;
    bar.style.setProperty('--c', col); bar.onclick = barClick(sf, owner); if (bar._h === h) return; bar.innerHTML = bar._h = h;
    if (focused) sf.bar.querySelector(`[data-act="${focused}"]`)?.focus();
  }
  A.repaintBars = () => { for (const sf of A.surfaces) if (sf.bar) paintBar(sf); for (const sf of A.surfaces) if (sf.fab) sf.fab.querySelector('span').textContent = env.t('anDraw'); for (const sf of A.surfaces) if (sf.off) sf.off.textContent = A.muted() ? tr('anMutedShort') : tr('deskNoDraw'); };
  A.setNote = (txt) => { for (const sf of A.surfaces) { sf.note = txt || ''; if (sf.bar) paintBar(sf); } };

  // ---------- keyboard ----------
  A.key = (e) => { // D toggles drawing, Esc leaves it, Ctrl/Cmd+Z undoes your last stroke; tool letters while drawing. Returns true when it handled the key.
    if (!A.sess || e.target.closest?.('input, textarea, select, [contenteditable]')) return false;
    if (A.drawing && !e.ctrlKey && !e.metaKey && !e.altKey && A.O.key(e)) return true; if (A.pageKey(e)) return true;
    if (e.key === 'Escape' && A.drawing && A.fly) { A.fly = ''; for (const sf of A.surfaces) if (sf.bar) paintBar(sf); return true; } // (the card of stickers goes first, then drawing)
    if (e.key === 'Escape' && A.drawing) { A.setDrawing(false); env.afterDone?.(); return true; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.shiftKey && A.drawing) { A.undo(); return true; }
    if ((e.ctrlKey || e.metaKey) && ((e.code === 'KeyZ' && e.shiftKey) || e.code === 'KeyY') && A.drawing) { A.redo(); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.code === 'KeyD') { if (A.canDraw() && A.surfaces.size) { if (e.repeat) return true; A.setDrawing(!A.drawing); if (!A.drawing) env.afterDone?.(); return true; } return false; }
    if (A.drawing) { const tl = TOOLS.find(([, , , k]) => 'Key' + k === e.code); if (tl) { A.setTool(tl[0]); return true; } const sk = STK_ROW.find(([, , , k]) => 'Digit' + k === e.code); if (sk) { A.stk = sk[0]; A.setTool('k'); return true; } }
    return false;
  };
  A.destroy = (keep) => { A.P.stop(true); if (!keep) A.P.forget(); /* (keep: the call goes on from another device, and may come back here) */ A.detachAll(); cancelAnimationFrame(A.raf); A.raf = 0; clearTimeout(A.armT); wipeAll(); A.sess = null; A.drawing = false; A.down = false; };
  installObjects(A, { env, tr, ico, toPx, V, measure, dirty, emit, me, clampI, rid, haloOf, phoneQ, coarse, key, keysOf, more, bars: () => bars() });
  installLesson(A, { env, dirty, emit, order });
  installPages(A, { env, me, emit, dirty, rid }); // (after the objects: it owns the lists they work on)
  A.openBoard = (ar) => env.send({ type: 'an', a: 'open', ar });
  A.closeBoard = () => { A.shutAt = performance.now(); return order({ a: 'close' }); };
  return A;
}
