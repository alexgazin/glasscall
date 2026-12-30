// "Пригласить": the link, a QR code of it, and (on a computer) "Продолжить на телефоне", which moves this very seat to the phone. Loaded by the key; the code is drawn here, no other site sees the link.
import { qrSvg } from './qr.js?v=1';
import { scene } from './art.js?v=1';
export const STR = {
  ru: {
    ivT: 'Пригласить', ivScan: 'Наведите камеру телефона, и~звонок откроется.', ivQr: 'QR‑код со~ссылкой на~звонок', ivGo: 'Продолжить на~телефоне', ivGoP: 'Звонок перейдёт туда, остальные не~заметят',
    ivMvT: 'Продолжить на~телефоне', ivMvP: 'Наведите камеру телефона на~код и~нажмите «Продолжить здесь». Код действует один раз и~только для вас: не~показывайте его другим.', ivMvQr: 'QR‑код, который переносит ваш звонок на~телефон', ivShare: 'Показ экрана при этом закончится.', ivRec: 'Запись при этом закончится и~сохранится.', ivPages: 'Страницы из~файла переедут вместе с~уроком: не~закрывайте эту вкладку, пока они передаются.',
    ivLeft: 'Действует ещё {t}', ivOld: 'Код больше не~действует', ivNew: 'Показать новый', ivWait: 'Готовим код…', ivFail: 'Не~получилось. Проверьте интернет и~попробуйте ещё раз.', ivBack: 'Назад',
  },
  en: {
    ivT: 'Invite', ivScan: 'Point a phone camera at it and the call opens.', ivQr: 'QR code with the link to this call', ivGo: 'Continue on your phone', ivGoP: 'The call moves there, the others will not notice',
    ivMvT: 'Continue on your phone', ivMvP: 'Point the phone camera at the code and tap “Continue here”. The code works once and only for you: do not show it to anybody.', ivMvQr: 'QR code that moves your call to the phone', ivShare: 'Your screen sharing will end.', ivRec: 'The recording will end and be saved.', ivPages: 'The pages of your file move along with the call: keep this tab open while they are being sent.',
    ivLeft: 'Valid for {t}', ivOld: 'This code no longer works', ivNew: 'Show a new one', ivWait: 'Preparing the code…', ivFail: 'That did not work. Check the internet and try again.', ivBack: 'Back',
  },
};
export function createInvite({ $, t, esc, svg, send, url, copy, share, canMove, sharing, rec, pages, refit }) {
  const el = document.createElement('div'); el.className = 'pop sheetable pop-invite'; el.id = 'invitePop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'ivH'); el.hidden = true; $('#layer').append(el);
  let face = 'link', hand = false, code = null, tick = 0, waitT = 0; const grab = '<div class="grab only-sheet" aria-hidden="true"><i></i></div>';
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  function draw() {
    clearInterval(tick); const link = url();
    const addr = (c) => `<p class="iv-url ${c}" translate="no">${esc(link.replace(/^https?:\/\//, ''))}</p>`;
    if (face === 'link') el.innerHTML = grab + `<div class="iv"><h2 class="iv-h" id="ivH">${esc(t('ivT'))}</h2>${hand ? `<div class="iv-hand" role="alert"><p class="iv-p">${esc(t('copyHere'))}</p>${addr('is-hand')}</div>` : ''}<div class="iv-b"><div class="iv-qr">${qrSvg(link, t('ivQr'))}</div><div class="iv-s"><p class="iv-p">${esc(t('ivScan'))}</p>${hand ? '' : addr('')}`
      + `<button class="btn primary" type="button" id="ivCopy"><span class="swap"><span>${esc(t('copyLink'))}</span><span aria-hidden="true">${esc(t('copied'))}</span></span></button>${share ? `<button class="btn ghost" type="button" id="ivSend">${esc(t('shareLink'))}</button>` : ''}</div></div>`
      + (canMove() ? `<button class="row iv-move" type="button" id="ivMove">${svg('phone', 'ic-m')}<span class="row-l"><b>${esc(t('ivGo'))}</b><small>${esc(t('ivGoP'))}</small></span>${svg('chev-right', 'ic-m')}</button>` : '') + '</div>';
    else {
      const left = code ? Math.max(0, Math.round((code.until - Date.now()) / 1000)) : 0, note = [sharing() ? t('ivShare') : '', rec() ? t('ivRec') : '', pages() ? t('ivPages') : ''].filter(Boolean).join(' ');
      el.innerHTML = grab + `<div class="iv"><h2 class="iv-h" id="ivH">${esc(t('ivMvT'))}</h2><div class="iv-b"><div class="iv-qr${left ? '' : ' off'}">${left ? qrSvg(`${link}#move=${code.c}`, t('ivMvQr')) : code ? svg('reset') : `<svg class="ic turns" aria-hidden="true"><use href="#i-spin"/></svg>`}</div><div class="iv-s"><p class="iv-p">${esc(t('ivMvP'))}</p>${note ? `<p class="iv-p iv-n">${esc(note)}</p>` : ''}<p class="iv-t tnum" id="ivLeft" role="status"></p>`
        + `<button class="btn primary" type="button" id="ivAgain"${left || !code ? ' hidden' : ''}>${esc(t('ivNew'))}</button><button class="btn ghost" type="button" id="ivBack">${esc(t('ivBack'))}</button></div></div></div>`;
      const L = $('#ivLeft'); if (code?.fail) { L.textContent = t('ivFail'); $('#ivAgain').hidden = false; } else if (!code) L.textContent = t('ivWait'); else if (!left) L.textContent = t('ivOld');
      else { L.removeAttribute('role'); const show = () => { const s = Math.round((code.until - Date.now()) / 1000); if (s <= 0 || el.hidden) { clearInterval(tick); if (!el.hidden) draw(); return; } L.textContent = t('ivLeft', { t: mmss(s) }); }; show(); tick = setInterval(show, 1000); } // (a count for the eyes; a screen reader hears only that the code has gone)
    }
    refit?.();
  }
  const ask = () => { code = null; clearTimeout(waitT); face = 'move'; draw(); $('#ivBack').focus({ preventScroll: true }); const fail = () => { if (!code) { code = { fail: true, until: 0 }; draw(); } }; if (send({ type: 'move' })) waitT = setTimeout(fail, 6000); else fail(); };
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'ivCopy') copy(b); else if (b.id === 'ivSend') copy(b, true); else if (b.id === 'ivMove' || b.id === 'ivAgain') ask(); else if (b.id === 'ivBack') { face = 'link'; code = null; clearTimeout(waitT); draw(); $('#ivMove')?.focus({ preventScroll: true }); } });
  const pick = () => { const u = el.querySelector('.is-hand'); if (u) getSelection().selectAllChildren(u); }; // (the address is chosen: one press of the keys, or a long touch, copies it)
  return { pick, byHand() { hand = true; if (!el.hidden) draw(); }, open() { face = 'link'; code = null; draw(); }, closed() { hand = false; clearInterval(tick); clearTimeout(waitT); code = null; }, onCode(m) { if (el.hidden || face !== 'move') return; clearTimeout(waitT); code = m.c ? { c: m.c, until: Date.now() + (m.ttl || 120) * 1000 } : { fail: true, until: 0 }; draw(); } };
}
