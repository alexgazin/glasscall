// The screens around the door: people and invitations on the home page, calling somebody, nobody answers, knocking, the password, no camera; and the sheets of a call that `scenes` does not open by itself.
import crypto from 'node:crypto';
export const doors = ({ person, join, both, hush, esc, pick, wait, noSize }) => {
  const key = () => crypto.randomBytes(32).toString('hex');
  const friends = async (t) => { const a = key(), b = key(), api = (k, m) => fetch(t.url + '/api/calls', { method: 'POST', headers: { 'x-call-key': k }, body: JSON.stringify(m) }).then((r) => r.json()); await api(a, { a: 'set', n: 'Дима' }); await api(b, { a: 'set', n: 'Маша' }); const i = await api(a, { a: 'invite', k: 'f', n: 'Дима' }), x = await api(b, { a: 'accept', c: i.c, n: 'Маша' }); if (!x.f) throw new Error('друзья не подружились'); return [a, b]; };
  const caller = async (t) => { const [a, b] = await friends(t), p = await person(t, 'Маша', { main: 1, vp: t.vp, stored: 1, key: b }), q = await person(t, 'Дима', { stored: 1, key: a }); await q.goto(t.url); await q.waitForSelector('[data-person]'); t.q = q; await p.goto(t.url); await p.waitForSelector('[data-person]'); await wait(400); return p; };
  const shutSheet = async (p) => { await p.keyboard.press('Escape'); await wait(260); };
  const prot = async (p, f) => { await pick('#mProtect')(p); await wait(300); await f(p); await p.click('#protSave'); await wait(500); await hush(p); };
  const host = async (t, f) => { const h = await person(t, 'Дима'); await join(t, h, t.id); await wait(500); await prot(h, f); t.h = h; return h; };
  const guest = async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp }); await p.goto(`${t.url}/r/${t.id}`); await p.waitForSelector('#lobbyName'); await p.fill('#lobbyName', 'Маша'); await p.click('#joinBtn'); return p; };
  const people = { open: async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp, stored: 1 }); await p.goto(t.url); await p.waitForSelector('#peopleNew:not([hidden])'); return p; } };
  const hub = async (p) => { if (!(await p.isVisible('#peopleBody'))) { await p.click('#peopleNew'); await wait(400); } };
  return {
    people: { ...people, screens: {
      people: { title: 'Люди и комнаты', root: '#peopleSheet', to: hub, back: shutSheet },
      invited: { title: 'Приглашение человеку', root: '#peopleSheet', to: async (p) => { await hub(p); await p.click('[data-pa="add"]'); await wait(400); }, back: shutSheet },
      invcode: { title: 'Код приглашения', root: '#peopleSheet', back: shutSheet, to: async (p) => { await hub(p); await p.click('[data-pa="add"]'); await wait(300); await p.click('[data-pa="make"]'); await p.waitForSelector('.p-code'); await wait(400); } },
    } },
    callout: { open: async (t) => { const p = await caller(t); await p.click('[data-person]'); await p.waitForSelector('.calling.is-live', { timeout: 12000 }); await wait(1200); await hush(p); return p; }, screens: { callout: { title: 'Мы звоним', root: 'body', still: 1 } } },
    noanswer: { open: async (t) => { const p = await caller(t); await p.route('**/api/calls', async (r) => { const a = await r.fetch(), j = await a.json().catch(() => null); if (j?.ms) j.ms = -3000; await r.fulfill({ response: a, json: j }); }); await p.click('[data-person]'); await p.waitForSelector('#waitAgain', { timeout: 15000 }); await wait(900); await hush(p); return p; }, screens: { noanswer: { title: 'Не отвечает', root: 'body', still: 1 } } },
    knock: { open: async (t) => { const p = await person(t, 'Дима', { main: 1, vp: t.vp }); await join(t, p, t.id); await wait(500); await prot(p, (h) => h.click('#protApprove')); const q = await person(t, 'Анна Петровна'); await q.goto(`${t.url}/r/${t.id}`); await q.waitForSelector('#lobbyName'); await q.fill('#lobbyName', 'Анна Петровна'); await q.click('#joinBtn'); await p.waitForSelector('.knock'); await wait(700); return p; }, screens: { knock: { title: 'К вам стучатся', root: 'body', still: 1, measure: { noSize: noSize + ',.toast' } } } },
    door: { open: async (t) => { await host(t, (h) => h.click('#protApprove')); const p = await guest(t); await p.waitForSelector('#waitWrap:not([hidden])'); await wait(700); return p; }, screens: {
      door: { title: 'Ждём у двери', root: 'body', still: 1 },
      refused: { title: 'Не впустили', root: 'body', still: 1, to: async (p, t) => { await t.h.click('.knock .btn:not(.primary)'); await p.waitForSelector('#home:not([hidden])'); await wait(700); } },
    } },
    pass: { open: async (t) => { await host(t, (h) => h.fill('#protPass', 'sekret')); const p = await guest(t); await p.waitForSelector('#passWrap:not([hidden])'); await wait(700); return p; }, screens: {
      pass: { title: 'Спрашивают пароль', root: 'body', still: 1 },
      passbad: { title: 'Пароль не подошёл', root: 'body', still: 1, to: async (p) => { await p.fill('#passInput', 'другой'); await p.press('#passInput', 'Enter'); await p.waitForSelector('.lf-pass .field.invalid'); await wait(500); } },
    } },
    nocam: { open: async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp }); await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; }); await p.goto(`${t.url}/r/${t.id}`); await p.waitForSelector('#preview[data-media="denied"]'); await wait(700); return p; }, screens: { nocam: { title: 'Камера запрещена', root: 'body' } } },
    far: { open: async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp }), q = await person(t, 'Анна Петровна', { tz: 'Asia/Vladivostok' }); await join(t, p, t.id); await join(t, q, t.id); await both(p); await wait(1800); await hush(p); return p; }, screens: {
      far: { title: 'Длинное имя и другой час', root: '#call' },
      farchat: { title: 'Длинное имя, другой час, открыт чат', root: '#chat', beside: ['#grid', '#dock', '#topbar'], to: async (p) => { if (await p.isVisible('#bChat')) await p.click('#bChat'); else await pick('#mChat')(p); await wait(500); }, back: esc },
    } },
    sheets: { open: async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp }), q = await person(t, 'Дима'); await join(t, p, t.id); await join(t, q, t.id); await both(p); await wait(1800); await hush(p); return p; }, screens: {
      stats: { title: 'Связь и качество', root: '#stats', beside: ['#dock', '#topbar'], to: async (p) => { await pick('#mStats')(p); await wait(1400); }, back: esc },
      protect: { title: 'Защита комнаты', root: '#protectWrap', beside: ['#dock', '#topbar'], to: pick('#mProtect'), back: esc },
    } },
  };
};
