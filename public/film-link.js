// "Смотрим вместе": what counts as a link to a video. One set of rules for the page (what to tell a person about a pasted link) and for the server (what it passes on): the server imports this very file. Nothing here touches the network.
export const YT_ID = /^[A-Za-z0-9_-]{11}$/, URL_MAX = 1500, POS_MAX = 86400;
const YT_HOST = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com)$|^(?:www\.)?youtu\.be$/;
const SITES = /(?:^|\.)(?:vk\.com|vk\.ru|vkvideo\.ru|rutube\.ru|ok\.ru|dzen\.ru|vimeo\.com|dailymotion\.com|twitch\.tv|tiktok\.com|instagram\.com|facebook\.com|kinopoisk\.ru|ivi\.ru|okko\.tv|netflix\.com|drive\.google\.com|disk\.yandex\.(?:ru|com)|yadi\.sk)$/; // pages with a player of their own, never a file: said at once instead of after a failed attempt
const INNER = /(?:^|\.)(?:localhost|local|localdomain|internal|intranet|lan|home|corp|private|home\.arpa|onion|invalid|test)$/;
export function ytStart(v) { // "90", "90s", "1m30s", "1h2m3s", "1:30"
  const s = String(v ?? '').trim().toLowerCase(); let m; if (/^\d{1,6}s?$/.test(s)) return Math.min(parseInt(s, 10), POS_MAX);
  if ((m = /^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,5})s)?$/.exec(s)) && s) return Math.min((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0), POS_MAX);
  if ((m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(s))) return Math.min((+m[1] || 0) * 3600 + +m[2] * 60 + +m[3], POS_MAX); return 0;
}
export function badHost(h) { // an address that is not somewhere on the open internet: a bare number (whatever way it was written, URL has already turned 0x7f.1 into 127.0.0.1), a name without a dot, a name of a home or office network. (A public name that points to a private address cannot be told from here.)
  h = String(h || '').toLowerCase().replace(/\.$/, ''); return !h || h.startsWith('[') || /^[\d.]+$/.test(h) || !h.includes('.') || INNER.test(h) || !/^[a-z0-9.-]+$/.test(h) || h.length > 253;
}
// a pasted text -> { k: 'yt', v: id, s: start } | { k: 'url', v: address, s: start } | { err }
export function parseFilm(text) {
  const raw = String(text ?? '').trim(); if (!raw) return { err: 'empty' }; const m = /https?:\/\/[^\s<>"'`]+/i.exec(raw) || /(?:^|\s)((?:(?:www|m|music)\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[^\s<>"'`]+)/i.exec(raw), one = (m ? m[1] || m[0] : raw).replace(/\p{Extended_Pictographic}[\s\S]*$/u, '').replace(/[.,;:!?»”’…—–\]}]+$/, '').replace(/^([^(]*)\)+$/, '$1'); // (what stands behind the link in a sentence is not part of it)
  let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(one) ? one : 'https://' + one); } catch { return { err: 'bad' }; } const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (YT_HOST.test(h)) {
    const p = u.pathname.split('/').filter(Boolean), id = /youtu\.be$/.test(h) ? p[0] : ['shorts', 'live', 'embed', 'v'].includes(p[0]) ? p[1] : u.searchParams.get('v'), s = ytStart(u.searchParams.get('t') || u.searchParams.get('start') || /(?:^#|&)t=([\dhms:]+)/.exec(u.hash)?.[1]);
    return YT_ID.test(id || '') && id !== 'videoseries' ? { k: 'yt', v: id, s } : { err: u.searchParams.get('list') || p[0] === 'playlist' ? 'list' : 'page' };
  }
  if (!m && !/^https:/i.test(raw)) return { err: 'bad' }; if (u.protocol !== 'https:') return { err: u.protocol === 'http:' ? 'https' : 'bad' }; if (u.username || u.password) return { err: 'cred' }; if (badHost(h) || u.port) return { err: 'private' }; if (SITES.test(h)) return { err: 'site' };
  const s = ytStart(/^#t=([\dhms:.]+)/.exec(u.hash)?.[1]?.split('.')[0]); u.hash = ''; if (u.pathname === '/' && !u.search) return { err: 'page' }; return u.href.length > URL_MAX ? { err: 'bad' } : { k: 'url', v: u.href, s };
}
export function okFilm(k, v) { // the strict check of the server: only what parseFilm itself would have made
  if (typeof v !== 'string') return false; if (k === 'yt') return YT_ID.test(v) && v !== 'videoseries'; if (k !== 'url' || v.length > URL_MAX || /[\s\\\u0000-\u001f\u007f-\uffff]/.test(v)) return false; const r = parseFilm(v); return r.k === 'url' && r.v === v;
}
export const hostOf = (v) => { try { return new URL(v).hostname; } catch { return ''; } };
