// Glass — two small helpers for a lesson, ONLY while a share or a board is on (they hang on the drawing session, so a plain call never sees them):
// a countdown for an exercise (the leader starts and stops it; every page counts down by itself from the seconds the server says are left; a soft chime at the end),
// and a quick poll А / Б / В (everybody answers with one tap; the leader sees the counts, an answerer sees only their own choice).
export const POLL_LETTERS = ['А', 'Б', 'В', 'Г'];
export function installLesson(A, X) {
  const { env, dirty } = X;
  A.tm = null; A.pl = null; // tm = { d, end (performance.now), done }; pl = { o, q, v: my answer or -1, c: counts (the leader), n }
  let tick = 0;
  const pulse = () => { env.lesson?.(); };
  const loop = () => {
    if (tick) return; tick = setInterval(() => {
      const t = A.tm; if (!t) { clearInterval(tick); tick = 0; return; }
      if (!t.done && performance.now() >= t.end) { t.done = performance.now(); env.chime?.(); env.live?.(env.t('anTimerEnd')); }
      if (t.done && performance.now() - t.done > 9000) { A.tm = null; clearInterval(tick); tick = 0; }
      pulse();
    }, 250);
  };
  A.tmLeft = () => (A.tm ? Math.max(0, Math.ceil((A.tm.end - performance.now()) / 1000)) : 0);
  A.startTimer = (sec) => { if (A.isMod() && A.sess) env.send({ type: 'an', s: A.sess.s, a: 'tm', d: Math.max(5, Math.min(3600, Math.round(sec))) }); };
  A.stopTimer = () => { if (A.isMod() && A.sess) env.send({ type: 'an', s: A.sess.s, a: 'tm', d: 0 }); };
  A.startPoll = (n = 3) => { if (A.isMod() && A.sess) env.send({ type: 'an', s: A.sess.s, a: 'pl', o: Math.max(2, Math.min(4, n)) }); };
  A.endPoll = () => { if (A.isMod() && A.sess) env.send({ type: 'an', s: A.sess.s, a: 'pl', o: 0 }); };
  A.vote = (v) => { if (!A.sess || !A.pl || A.isMod()) return false; A.pl.v = v; pulse(); return env.send({ type: 'an', s: A.sess.s, a: 'pv', v }); }; // (shown at once; the server's 'pm' confirms)
  A.lessonWipe = () => { A.tm = null; A.pl = null; clearInterval(tick); tick = 0; pulse(); };
  A.onLessonMsg = (m) => {
    if (/^w[aceglrx]$/.test(m.a)) { env.words?.(m); return true; } // the words of the lesson and the cards (public/words.js)
    if (m.a === 'tm') { if (!m.d || !m.rem) { A.tm = null; } else A.tm = { d: m.d, end: performance.now() + m.rem * 1000, done: 0 }; if (A.tm) loop(); pulse(); return true; }
    if (m.a === 'pl') {
      if (!m.o) { const was = A.pl; A.pl = null; A.plLast = was ? { c: m.c || null, n: m.n || 0, o: was.o, v: was.v, at: performance.now() } : null; pulse(); return true; } // (the leader gets the counts; an answerer gets a short "closed" with their own answer)
      A.plLast = null; A.pl = { o: m.o, q: m.q, v: -1, c: null, n: 0 }; pulse(); return true;
    }
    if (m.a === 'pc') { if (A.pl) { A.pl.c = m.c; A.pl.n = m.n || 0; pulse(); } return true; }
    if (m.a === 'pm') { if (A.pl) { A.pl.v = m.v; pulse(); } return true; }
    return false;
  };
  void dirty;
}
