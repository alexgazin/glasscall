// Cloudflare Realtime SFU client. One RTCPeerConnection to the SFU: we push 4 tracks (mic, cam, share-audio, sharev = the screen picture) and pull everyone else's.
// The API secret never reaches the browser: calls go through our server (/api/sfu/*).
// What a line has carried without harm, kbit/s of all pictures that come in: the best of what two looks in a row have seen (one alone may be a queue that empties itself). known: the Map of the page (S.bigOk), so it comes from a direct call as well as from a session before this one; another network clears it.
// It counts in full for three minutes and then halves every five: lines change, and the less it says the more careful is the next step. top: it was too much for the line (lineFull), and the number is what came through then
export function lineRoom(known, now) { const L = known.get(' line'); return L?.kb ? { kb: L.kb * 0.5 ** (Math.max(0, now - L.at - 180000) / 300000), top: !!L.top } : null; }
export function carried(known, kb, ok, now) { const L = known.get(' line') || { kb: 0, at: now, was: 0 }, m = ok ? Math.min(kb, L.was || 0) : 0, r = lineRoom(known, now)?.kb || 0; if (m > r) { L.kb = m; L.at = now; L.top = false; } else if (m > r * 0.9 && m > 0) { L.kb = r; L.at = now; } L.was = ok ? kb : 0; known.set(' line', L); }
export function lineFull(known, kb, now) { known.set(' line', { kb, at: now, was: 0, top: true }); } // (whatever was known before: this is what it carries now)
export class Sfu {
  constructor({ peerId, ice, tune, tuneIn, tuneAns, onTrack, onState, onLost, onStale, stand, known }) { this.known = known || new Map(); this.quick = new Map(); this.seen = new Map(); this.peerId = peerId; this.stand = stand; this.real = {}; this.idle = {}; this.ice = ice || []; this.tune = tune; this.tuneAns = tuneAns; this.tuneIn = tuneIn; this.onTrack = onTrack; this.onState = onState; this.onLost = onLost; this.onStale = onStale; this.live = {}; this.errs = 0; this.midMap = new Map(); this.owners = new Map(); this.camMid = new Map(); this.layer = new Map(); this.forced = new Map(); this.senders = {}; this.chain = Promise.resolve(); this.closed = false; }
  // No call may hang: everything below runs through one queue, and a lost response would block every later pull, layer switch and close.
  // err.lost = nobody knows whether the SFU carried the call out (no answer in time, no network, or our server got none); err.status = the SFU or our server said no.
  // 429 = our server's limit for the room (everybody comes back at the same moment) or the SFU's own: the call was not carried out, so it is simply made again a little later.
  async api(path, method, body, ms = 10000) {
    for (let n = 0; ; n++) { try { return await this.call(path, method, body, ms); } catch (e) { if (e.status !== 429 || n > 11 || this.closed) throw e; this.heldAt = performance.now(); await new Promise((r) => setTimeout(r, Math.min(400 * 1.5 ** n, 4000) * (0.6 + Math.random() * 0.8))); if (this.closed) throw e; } }
  }
  async call(path, method, body, ms) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null, tm = ac && setTimeout(() => ac.abort(), ms), fail = (why, o) => Object.assign(new Error(`sfu ${path} ${why}`), o);
    try {
      let r, j; try { r = await fetch('/api/sfu' + path, { method, headers: { 'content-type': 'application/json', 'x-peer': this.peerId }, body: body ? JSON.stringify(body) : undefined, signal: ac?.signal }); j = await r.json().catch(() => ({})); }
      catch { throw fail(ac?.signal.aborted ? 'timeout' : 'network', { lost: true }); }
      if (!r.ok) throw fail(`${r.status} ${j.error || j.errorDescription || ''}`, { status: r.status, lost: r.status === 502 || r.status === 504 }); return j;
    } finally { clearTimeout(tm); }
  }
  // Renegotiations must not overlap. After a call with an unknown outcome our m-lines and the SFU's may differ: the session cannot be trusted any more and its owner replaces it (onLost).
  queue(fn) { const run = this.chain.then(fn); this.chain = run.catch((e) => { if (e?.lost && !this.closed) this.onLost?.(e); }); return run; }
  async start() {
    const s = await this.api('/sessions/new', 'POST'); if (this.closed) throw new Error('closed'); this.sessionId = s.sessionId; // (given up while it was still starting: nobody would close it any more)
    const mk = (ice) => new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle', iceCandidatePoolSize: 1 }), ice = this.ice.length ? this.ice : [{ urls: 'stun:stun.cloudflare.com:3478' }]; let pc;
    try { pc = mk(ice); } catch { pc = mk(ice.map((x) => ({ ...x, urls: [].concat(x.urls).filter((u) => !String(u).includes('?')) })).filter((x) => x.urls.length)); } // some WebKit builds throw on TURN URLs with "?transport=": go on without those
    this.pc = pc;
    pc.ontrack = (e) => { const who = this.midMap.get(e.transceiver.mid); if (who) this.onTrack(e, who); };
    pc.oniceconnectionstatechange = pc.onconnectionstatechange = () => this.path(pc);
    return this.sessionId;
  }
  // The way to the server is there only when the encryption stands as well. ICE can say 'connected' while the handshake never ends (a network that swallows big packets, a server that lost us in the middle of it), and then nothing goes through, no word of ours and none of theirs.
  // An ordinary handshake takes two round trips, with a few lost packets three or four seconds: after eight it is dead (L), and a new session is the only cure. A browser without connectionState: ICE alone, as before.
  sound() { const pc = this.pc; return !!pc && /^(connected|completed)$/.test(pc.iceConnectionState) && (typeof pc.connectionState !== 'string' || pc.connectionState === 'connected'); }
  path(pc) {
    if (this.closed) return; const ice = pc.iceConnectionState, half = /^(connected|completed)$/.test(ice) && !this.sound(), broken = pc.connectionState === 'failed'; if (!half || broken) { clearTimeout(this.cryptT); this.cryptT = 0; } if (broken) return this.onState?.('failed');
    if (half) { this.cryptT ||= setTimeout(() => { this.cryptT = 0; if (this.closed) return; if (/^(connected|completed)$/.test(pc.iceConnectionState) && !this.sound()) this.onState?.('failed'); }, window.__sfuCrypt || 8000); return; }
    this.onState?.(ice);
  }
  // push: mic / cam / screen-share audio / screen-share picture ('sharev', protocol 5: the screen on a line of its own, so the camera stays on air while someone presents).
  // A null track still reserves the m-line, so replaceTrack() later needs no renegotiation.
  publish({ audio, video, shareAudio, screen }) {
    return this.queue(async () => {
      if (this.closed) throw new Error('closed');
      const pc = this.pc, mine = { mic: audio, cam: video, share: shareAudio, sharev: screen }; this.real = { ...mine }; for (const k of ['cam', 'share', 'sharev']) if (!mine[k]) mine[k] = this.idler(k); const defs = [['mic', audio || 'audio'], ['cam', mine.cam || 'video'], ['share', mine.share || 'audio'], ['sharev', mine.sharev || 'video']];
      // camera goes up as 3 simulcast layers (f = full, h = half, q = quarter resolution): every receiver picks the one that fits its tile and link
      const SIM = [{ rid: 'f', scaleResolutionDownBy: 1 }, { rid: 'h', scaleResolutionDownBy: 2 }, { rid: 'q', scaleResolutionDownBy: 4 }];
      const trs = defs.map(([n, src]) => {
        if (n === 'cam') { try { return pc.addTransceiver(src, { direction: 'sendonly', sendEncodings: SIM }); } catch { /* browser cannot simulcast: single stream */ } }
        if (n === 'share' && !mine.share) { try { return pc.addTransceiver(src, { direction: 'sendonly', sendEncodings: [{ active: false }] }); } catch {} } // an idle audio sender still takes its share of the bitrate estimate away from the camera: off until there is share sound (setEncoding)
        if (n === 'sharev' && !mine.sharev) { try { return pc.addTransceiver(src, { direction: 'sendonly', sendEncodings: [{ active: false }] }); } catch {} } // (the same for the idle screen picture: no share of the bitrate estimate until someone presents)
        return pc.addTransceiver(src, { direction: 'sendonly' });
      });
      this.senders = { mic: trs[0].sender, cam: trs[1].sender, share: trs[2].sender, sharev: trs[3].sender }; this.note('mic', audio); this.note('cam', mine.cam); this.note('share', mine.share); this.note('sharev', mine.sharev);
      try { // CF speaks H.264 and VP8. H.264: packetization-mode 1 first, then High > Main > Baseline and the higher level first (the same order as in direct calls)
        const caps = RTCRtpSender.getCapabilities('video'); const h264 = (c) => { const f = c.sdpFmtpLine || '', prof = (f.match(/profile-level-id=([0-9a-fA-F]{6})/) || [])[1] || ''; return (/packetization-mode=1/.test(f) ? 0 : 0.5) + (prof.startsWith('64') ? 0 : prof.startsWith('4d') ? 0.1 : 0.2) + (1 - Math.min(parseInt(prof.slice(4), 16) || 0, 255) / 256) * 0.09; };
        const rank = (c) => (c.mimeType === 'video/H264' ? h264(c) : c.mimeType === 'video/VP8' ? 2 : /rtx|red|ulpfec/.test(c.mimeType) ? 3 : 9);
        const pref = [...caps.codecs].filter((c) => rank(c) < 9).sort((a, b) => rank(a) - rank(b)); trs[1].setCodecPreferences(pref); trs[3].setCodecPreferences(pref); this.pref = pref;
      } catch {}
      // SDP tuning is a nicety (see tuneLocal / tuneRemote in app.js): whenever the browser refuses an edited text, the description goes in exactly as it was written
      const offer = await pc.createOffer(), raw = offer.sdp; try { if (this.tune) offer.sdp = this.tune(raw); } catch {}
      try { await pc.setLocalDescription(offer); } catch (e) { if (offer.sdp === raw) throw e; offer.sdp = raw; await pc.setLocalDescription(offer); }
      const res = await this.api(`/sessions/${this.sessionId}/tracks/new`, 'POST', { sessionDescription: { type: 'offer', sdp: offer.sdp }, tracks: defs.map(([n], i) => ({ location: 'local', mid: trs[i].mid, trackName: n })) });
      const bad = res.tracks?.find((t) => t.errorCode); if (bad) throw new Error('publish: ' + (bad.errorDescription || bad.errorCode));
      await this.setRemote(res.sessionDescription);
    });
  }
  // One more line in a session that runs already: the smaller copy of a screen, made only once somebody needs it (lowCare in app.js). The other lines go on untouched. Refused: everything is as before, and the caller does without.
  addLine(kind, track) {
    if (this.senders[kind]) { this.replace(kind, track); return Promise.resolve(!!this.senders[kind]); }
    return this.queue(async () => {
      if (this.closed) return false; const pc = this.pc, tx = pc.addTransceiver(track, { direction: 'sendonly', sendEncodings: [{ maxBitrate: 450000, maxFramerate: 8 }] }); try { if (this.pref) tx.setCodecPreferences(this.pref); } catch {}
      const offer = await pc.createOffer(), raw = offer.sdp; try { if (this.tune) offer.sdp = this.tune(raw); } catch {} try { await pc.setLocalDescription(offer); } catch (e) { if (offer.sdp === raw) throw e; offer.sdp = raw; await pc.setLocalDescription(offer); }
      try { const res = await this.api(`/sessions/${this.sessionId}/tracks/new`, 'POST', { sessionDescription: { type: 'offer', sdp: offer.sdp }, tracks: [{ location: 'local', mid: tx.mid, trackName: kind }] }), bad = res.tracks?.find((t) => t.errorCode); if (bad || !res.sessionDescription) throw new Error('line: ' + (bad?.errorCode || 'no answer')); await this.setRemote(res.sessionDescription); }
      catch (e) { try { if (!e.lost) { await pc.setLocalDescription({ type: 'rollback' }); tx.stop?.(); } } catch { e.lost = true; } throw e; } // (the two sides are out of step only if even that fails)
      this.senders[kind] = tx.sender; this.real[kind] = track; this.note(kind, track); return true;
    });
  }
  // pull someone else's tracks (named mic / cam / share inside THEIR session). The SFU only has a track once the publisher is
  // connected and actually sending packets, so a track can come back as "not found" and must be retried by the caller.
  pull(remoteSession, owner, names, rid = 'h') {
    return this.queue(async () => {
      const now = performance.now(), sure = rid !== 'q' && names.includes('cam') && !this.sick && !this.bads && (now - (this.known.get(owner) ?? -1e9) < 300000 || (!this.rests({ id: owner, want: rid, got: 540 }, now) && this.fits([{ id: owner, want: rid }], now))), none = sure || rid === 'q'; // (their big picture did come through to us a moment ago, or our line is known to carry one more: asked for in that way at once, also in a new session of theirs or ours. And the smallest one: nobody looks, so the big one must not come first)
      if (this.closed) return { ok: [], failed: names }; const ok = [], failed = [];
      const res = await this.api(`/sessions/${this.sessionId}/tracks/new`, 'POST', { tracks: names.map((n) => (n === 'cam' ? { location: 'remote', sessionId: remoteSession, trackName: n, simulcast: { preferredRid: rid, priorityOrdering: none ? 'none' : 'asciibetical', ridNotAvailable: 'asciibetical' } } : { location: 'remote', sessionId: remoteSession, trackName: n })) });
      const mids = []; res.tracks?.forEach((t, i) => { if (t.errorCode || t.mid === '' || t.mid == null) { failed.push(names[i]); return; } this.midMap.set(String(t.mid), { owner, name: names[i] }); mids.push(String(t.mid)); ok.push(names[i]); if (names[i] === 'cam') { this.camMid.set(owner, String(t.mid)); this.layer.set(owner, rid); if (sure) { this.forced.set(owner, { at: performance.now(), from: 0, w: 1 }); this.step([owner], performance.now()); } else if (none) this.quick.set(owner, { at: performance.now(), rid }); } });
      if (mids.length) this.owners.set(owner, [...(this.owners.get(owner) || []), ...mids]);
      if (res.requiresImmediateRenegotiation && res.sessionDescription) await this.answer(res.sessionDescription);
      this.errs = 0; return { ok, failed };
    });
  }
  // Which copy of somebody's camera we receive (no renegotiation needed). (again: the same copy, asked for in another way, see judge)
  setLayer(owner, rid, again) { return this.setLayers([{ id: owner, want: rid }], again); }
  // Several people at once, the most important ones first: a window comes to the front, or goes to the back. One call to the server for all of them.
  // A smaller copy has to come NOW: the room it makes is meant for somebody else. Asked for in the ordinary way the server went on with the big one for 6 to 14 seconds (seen in a call of six: 7 Mbit/s into a window that nobody saw), so it is asked for without the server's judgement, and gets it back once the small one is here (quick, see look).
  // A bigger one: whatever the line is known to carry is asked for at once and in the same way; where nothing is known the first one is, and judge goes on from there.
  setLayers(list, again) {
    const now = performance.now(), rank = (k) => 'qhf'.indexOf(k), ids = [], up = [];
    for (const x of list) {
      const { id, want } = x, was = this.layer.get(id); if (!this.camMid.has(id) || this.closed || (!again && (was === want || now < (this.noTill?.get(id) || 0)))) continue;
      (this.was ||= new Map()).set(id, this.was.has(id) ? this.was.get(id) : was); const old = this.asks(id); this.layer.set(id, want); ids.push(id); if (again) continue;
      const F = this.forced.get(id); if (F) F.at = now; /* (another copy was asked for: it gets its time to arrive before it is judged) */ if (rank(this.asks(id)) < rank(old || 'f')) { const c = this.seen.get(id)?.k; if (c && rank(c) <= rank(this.asks(id))) this.quick.delete(id); /* (no bigger one is coming: the half one instead of a big one that the server never sent would be MORE than now, for everybody at once and without its judgement) */ else this.quick.set(id, { at: now, rid: this.asks(id) }); { const s = this.seen.get(id); if (s) s.ran = 0; } if (this.asked) this.asked.ids = this.asked.ids.filter((y) => y !== id); } else { this.quick.delete(id); up.push(x); }
    }
    if (up.length) { const back = up.filter((x) => this.forced.has(x.id)), more = this.sick ? [] : this.pick(up.filter((x) => !this.forced.has(x.id) && !this.rests(x, now)), now, back, back.length || (this.asked && !this.asked.ok && now - this.asked.at < 10000) ? 0 : this.beyond(now)); more.forEach((x) => this.forced.set(x.id, { at: now, from: this.seen.get(x.id)?.got || 0, w: x.w || 1, hush: x.hush || 0 })); if (back.length + more.length) this.step([...back, ...more].map((x) => x.id), now); }
    return ids.length ? this.put(ids) : undefined;
  }
  // Which copy, and whether the server may judge by itself what our line carries: 'none' = it may not. A big copy that we answer for ourselves (forced), and the change to a smaller one while it is on its way
  way(owner) { const q = this.quick.get(owner), rid = q?.rid || this.asks(owner); return { preferredRid: rid, priorityOrdering: this.alone(owner) ? 'none' : 'asciibetical', ridNotAvailable: 'asciibetical' }; }
  alone(owner) { return this.quick.has(owner) || (this.forced.has(owner) && this.asks(owner) !== 'q'); } // (nothing is smaller than the smallest one: on a line that does not even carry those the server must be free to do what it can)
  // All that has been asked for until our turn comes goes into ONE call: each of them takes a round trip in the queue of this session, and the fifth of five waited for the four before it
  put(ids) {
    const due = (this.due ||= new Set()); ids.forEach((id) => due.add(id)); return (this.putting ||= this.queue(async () => {
      this.putting = null; const all = [...due].filter((id) => this.camMid.has(id)), rid = new Map(all.map((id) => [id, this.layer.get(id)])), was = new Map(all.map((id) => [id, this.was?.get(id)])); due.clear(); this.was?.clear(); if (!all.length || this.closed) return;
      const redo = (this.redo ||= new Map()); // (whom the server refused, and how often)
      const send = async (l) => { const r = await this.api(`/sessions/${this.sessionId}/tracks/update`, 'PUT', { tracks: l.map((id) => ({ mid: this.camMid.get(id), simulcast: this.way(id) })) }); const out = l.filter((id, i) => r.tracks?.find((x, j) => x.errorCode && (l.length < 2 || (x.mid == null || x.mid === '' ? i === j : String(x.mid) === this.camMid.get(id))))); l.forEach((id) => out.includes(id) || redo.delete(id)); return out; }; // (a "200" can still say no for a track; the answers stand in the order of the questions)
      const no = (l) => { for (const id of l) { (this.noTill ||= new Map()).set(id, performance.now() + 4000); if (this.layer.get(id) !== rid.get(id)) continue; this.quick.delete(id); if (was.get(id)) this.layer.set(id, was.get(id)); } for (const id of l) redo.set(id, (redo.get(id) || 0) + 1); }; // (refused: what they really send is still the old one, so it is asked for again)
      try { no(await send(all)); } catch (e) { // The one call that may simply be repeated: asking twice for the same copy changes nothing
        if (e.lost && !this.closed) { try { return no(await send(all)); } catch (e2) { no(all); throw e2; } } if (all.length < 2 || this.closed || e.status === 429) return no(all);
        for (const id of all) try { no(await send([id])); } catch (e2) { no([id]); if (e2.lost) throw e2; } // (all of them refused because of one)
      }
    })).catch(() => {});
  }
  // ---- What is known of this line, all of it measured: what it has carried without harm (carried, lineRoom below; in this call or in the one of two before it) and how much each copy costs. It is kept where the page keeps it (known), so it outlives a session; another network clears it.
  // How many kbit/s this copy of theirs takes: seen, or that of somebody with the same camera, or a first guess
  size(id, rid) { const Z = this.known.get(' size'), me = this.seen.get(id)?.full || Z?.get(id + ' f')?.full || 1080, z = Z?.get(id + ' ' + rid); if (z) return z.kb; let n = 0, s = 0; for (const [k, v] of Z || []) if (k.endsWith(' ' + rid) && Math.abs(v.full - me) < me * 0.1) { n++; s += v.kb; } return n ? s / n : { f: 2600, h: 1040, q: 200 }[rid] * Math.min(1, me / 1080) ** 1.5; }
  // What will come in once everything that has been asked for is here, and these as well (list: [{ id, want }])
  needs(list, now) { const A = this.asked, all = new Map((A && !A.ok && now - A.at < 10000 ? A.ids : []).filter((id) => this.camMid.has(id)).map((id) => [id, this.asks(id)])); for (const x of list) all.set(x.id, x.want); let n = this.sum || 0; for (const [id, rid] of all) n += Math.max(0, this.size(id, rid) - (this.seen.get(id)?.kb || 0)); return n; }
  fits(list, now) { const r = lineRoom(this.known, now); return !!r && this.needs(list, now) <= r.kb * (r.top ? 1 : 1.25); } // (it carried so much, and nobody has seen its end: a quarter more is the same set of pictures in a livelier moment. top: this number IS its end)
  // (somebody who counts more and does not fit is not passed over for others: their place would be gone)
  // Which of them to ask for now: all that the line is known to carry, and of the others as many as 'more' says (we do not know: one, then twice as many with every step that did no harm)
  pick(list, now, with_ = [], more = 0) { const take = []; let w = 0; for (const x of list) { if ((x.w || 1) < w) break; if (this.fits([...with_, ...take, x], now)) take.push(x); else w = Math.max(w, x.w || 1); } return take.length ? take : list.slice(0, more); }
  beyond(now) { return this.end || lineRoom(this.known, now)?.top ? 1 : this.grow || 1; } // (beyond the end that we have met only one at a time)
  step(ids, now, re) { const A = this.asked, on = A && !A.ok && now - A.at < 4000; this.asked = { ids: on ? [...new Set([...A.ids, ...ids])] : ids, at: now, was: on ? A.was : this.calmKb || 0, re: !!re || (on && A.re) }; this.askAt = now; }
  rests(x, now, again) { const w = this.slow?.get(x.id); return now < (w?.till || 0) || (!again && now < (this.restTill || 0)) || ((this.halfWait || 0) >= 30000 && x.want === 'f' && (x.got ?? this.seen.get(x.id)?.got ?? 0) < (x.full ?? this.seen.get(x.id)?.full ?? 1080) * 0.3); } // (the last thing known is that not even a half one fits: a half one asks first, five times less is too much then)
  // Every look, also in a page that nobody sees. list as for judge, with kb = kbit/s of each; kb: of everything that comes in; bad: what harm says
  look(list, kb, bad, now) {
    if (!this.known.has(' line')) { this.grow = 1; this.end = 0; if (this.air) this.air.test = null; } /* (another network: what is known was cleared, and the session may live on) */ const two = Math.min(kb, this.sum || 0); this.sum = kb; this.sick = bad; if (!bad) this.calmKb = kb; if (!bad && this.end && two > this.end * 1.1) { this.end = 0; this.wide = true; }
    if (this.wide && !bad && now - (this.fullAt || 0) >= Math.max(30000, (this.rest || 0) / 4)) { this.wide = false; this.restTill = Math.min(this.restTill || 0, now); for (const w of this.slow?.values() || []) w.till = Math.min(w.till, now); } /* (twice in a row more than came through when the line was full: it has become wider, and the waiting, up to eight minutes after a few failures, was meant for the narrow one. A quarter of it stays: some lines go up and down all the time) */ carried(this.known, kb, !bad, now); let Z = this.known.get(' size'); if (!Z) this.known.set(' size', (Z = new Map())); const back = [];
    for (const x of list) {
      const p = this.seen.get(x.id), own = !this.alone(x.id), k = !x.got || !x.full ? '' : x.got >= x.full * 0.6 ? 'f' : x.got > x.full * 0.3 ? 'h' : 'q', z = Z.get(x.id + ' ' + k); if (!bad && k && p?.k === k && x.kb > 0) Z.set(x.id + ' ' + k, { kb: z ? z.kb * 0.7 + x.kb * 0.3 : x.kb, full: x.full }); this.seen.set(x.id, { k, kb: x.kb || 0, got: x.got, full: x.full, ran: own && k === 'f' && this.asks(x.id) === 'f' ? now : p?.ran }); // (two looks in a row with the same copy: the first one is half of the one before)
      const q = this.quick.get(x.id), r = q?.rid || this.asks(x.id); if (k === 'q' || (k === 'h' && r === 'h')) { if (q && !q.keep) { this.quick.delete(x.id); (this.came ||= new Map()).set(x.id, r); back.push(x.id); } } else if (!q && k && r !== 'f' && !this.alone(x.id) && this.came?.get(x.id) === r && p?.k === k) { this.quick.set(x.id, { at: now, rid: r, keep: true }); back.push(x.id); } // (the small one had come, and by its own judgement the server went back to a big one that nobody asked for: then it is not asked any more)
    }
    for (const [id, n] of this.redo || []) if (now >= (this.noTill?.get(id) || 0) + 4000 * (n - 1)) { if (n > 5) this.redo.delete(id); else if (this.camMid.has(id)) back.push(id); } // (a big copy that was given back, and the server said no to that: nobody else would ever ask again, and it would go on for good)
    for (const [id, q] of this.quick) if (!q.keep && now - q.at > 8000) { this.quick.delete(id); if (this.camMid.has(id)) back.push(id); } if (back.length) this.put(back);
  }
  // Our line is full: whose big copy may x have? A pinned person that of anybody who counts less. Somebody who speaks that of a person who has been silent for half a minute, the longest silent one first: a conversation of three takes nothing from anybody in it.
  placeFor(x) { return [...this.forced].filter(([id, f]) => id !== x.id && (f.w || 1) < x.w && (x.w >= 2 || (x.talks && f.hush >= 30000))).sort(([, a], [, b]) => (a.w || 1) - (b.w || 1) || (b.hush || 0) - (a.hush || 0))[0]?.[0]; }
  // What really arrives. Asked for the big copy, the SFU sends a smaller one when it believes that our line is short, and it finds out that there is room only by sending more: seen in a real room of five on a very good line,
  // everybody at 270 lines in tiles that need 900. So a copy that stays too small although nothing is lost is asked for without the SFU's own judgement ('none'): how many at once, see judge.
  // Our line then has the say: losses or a standing picture twice in a row take the last step back, and the next try waits longer. The same when nothing bigger comes (their line, or their processor, does not send it).
  // Who first, and who gives way when our line is full: the caller sorts the list by what each big copy brings, and w says how much a person counts (2 = pinned: that one may even take the place of another).
  // list: [{ id, want: 'f'|'h'|'q', got, full, w }] (short sides, got 0 = no picture now); called every two seconds. -> what was done, for the tests and the log
  // Between the big copy (2.6 Mbit/s and more) and the 270 lines that the SFU leaves us with lies the half one: whose line does not carry a fourth big one still has room for that. Eight seconds after a big one had to go it is asked for in the same way (this.low: whose), one person at a time; it stays while the line is calm, and from there the big one is tried again.
  asks(owner, rid = this.layer.get(owner)) { return rid === 'f' && this.low?.has(owner) ? 'h' : rid; }
  halve(x, w, now, from) { (this.low ||= new Set()).add(x.id); this.forced.set(x.id, { at: now, from, w: x.w, hush: x.hush || 0 }); this.stepAt = now; w.n = 0; this.quick.delete(x.id); this.setLayer(x.id, 'f', true); return ['half', x.id]; }
  // One copy less and it is still too much: the line has broken down, and one every four seconds is too slow for it (five big ones on a line of 2 Mbit/s tore the voice for twenty seconds). What comes through is measured, so everything beyond it goes now, whoever counts least first.
  tooMuch(list) {
    let n = this.sum || 0; for (const x of list) if (this.forced.has(x.id)) n += Math.max(0, this.size(x.id, this.asks(x.id)) - (x.kb || 0)); const ids = [];
    for (const [id] of [...this.forced].reverse().sort(([, a], [, b]) => (a.w || 1) - (b.w || 1))) { if (ids.length && n <= (this.sum || 0)) break; ids.push(id); n -= this.size(id, this.asks(id)) - this.size(id, 'q'); } return ids;
  }
  // A big copy that comes with a few frames a second and hardly any bits, while our line is well: it is their line that has nothing left for it (or an old page that does not see it). Their own page needs two seconds to put that right (groupCrumbs in app.js), so three looks are waited for; then we take the half copy, and nothing is held against our line or against them.
  // Does that one come with no more frames, it is their camera or their computer: the big one is asked for again, and that is not tried any more for five minutes. Otherwise the big one is tried after a quarter of a minute, half a minute, one ... -> what was done, for judge
  limps(x, w, now) {
    const f = this.forced.get(x.id), low = this.low.has(x.id); if (x.want !== 'f' || !(x.fps >= 0.5)) return null; // (nothing at all comes: others look after that)
    if (low && w.lim) { if (x.got >= x.full * 0.6 || !f || now - f.at < 3500) return null; if (x.fps >= Math.max(12, w.lim.fps * 2)) { w.lim = null; return null; } const own = w.lim.own; w.lim = null; w.limTill = now + 300000; this.low.delete(x.id); this.stepAt = now; if (own) { this.forced.set(x.id, { at: now, from: 0, w: x.w, hush: x.hush || 0 }); this.setLayer(x.id, 'f', true); return ['force', x.id]; } this.forced.delete(x.id); this.setLayer(x.id, 'f', true); return ['free', x.id]; }
    w.lp = !low && x.fps < 10 && x.got >= x.full * 0.6 && x.kb < x.full * 0.4 ? (w.lp || 0) + 1 : 0; if (w.lp < 3 || now < (w.limTill || 0)) return null;
    w.lp = 0; w.lim = { fps: x.fps, own: !!f }; w.limWait = now - (w.limAt ?? -1e9) < 180000 ? Math.min((w.limWait || 15000) * 2, 240000) : 15000; w.limAt = now; return this.halve(x, w, now, 0);
  }
  halfRest(now, sick) { if (sick) this.halfWait = Math.min((this.halfWait || 15000) * 2, 120000); this.halfTill = Math.max(this.halfTill || 0, now + (sick ? this.halfWait : 8000)); } // (sick: not even the half ones fit)
  // Does it hurt? The lines of people lose packets in two ways. A full line loses more the more is asked of it, and gives back all of it with the copy that was one too many. Bad Wi-Fi loses its two to eight per cent of whatever comes, the server sends them again, and nobody sees anything:
  // "more than 3 % is bad" kept everybody on such a line at the small copies, for a quarter of a minute or for good, and took away the big ones that ran well. So what counts is what the losses are compared with: with this line as it is without our asking (usual: over about six seconds).
  // More than usual in two looks while copies are asked for: the last one goes. If just as much is lost without it, it was not the copy: it comes back after four seconds, and this is the new usual. A standing picture, a queue or a tenth of everything lost is bad whatever is usual.
  // x: loss (0-1) in n packets, kb = kbit/s of all pictures that come in, hurt = pictures stand or the queue grows. -> bad, for judge
  harm({ loss, n, kb, hurt }, now) {
    this.usual ??= this.known.get(''); // (a new session on the same line begins with what the last one found out; another network clears it)
    const H = (this.air ||= { l: 0, n: 0, top: (this.usual || 0) + 0.005, ml: 0, mn: 0, sum: 0, cnt: 0, cause: null, test: null }), on = this.forced.size > 0, T = H.test, bar = (n) => Math.max(0.03, (this.usual || 0) + 0.02 + 2 * Math.sqrt((this.usual || 0) / Math.max(n, 50))); // (few packets say little: the margin is wider then)
    if (T) { if (hurt) H.test = null; else { T.l += loss * n; T.n += n; T.kb = kb; if (now - T.at >= 3500) { H.test = null; const l = T.n ? T.l / T.n : 0; if (kb < T.was * 0.9 && l >= T.usual + (T.loss - T.usual) * 0.7) this.notIt(T, l, H, now); } } } // (kb: the server may go on sending the big one by itself; then nothing was tried out)
    { const step = Math.max(this.stepAt ?? -1e9, this.askAt ?? -1e9); if (H.step !== step) { H.step = step; H.ml = H.mn = 0; } } H.ml = H.ml * 0.7 + Math.min(loss, bar(n)) * n; H.mn = H.mn * 0.7 + n; // (a little too much, for a long time: one look alone does not show it, several since the last change do. No look counts for more than it takes to be bad by itself: one second of trouble must not make the clean ones after it bad)
    const first = !H.n && !this.usual && !on, over = !first && (loss > bar(n) || (on && loss > (this.usual || 0) + 0.01 && H.ml / Math.max(1, H.mn) > bar(H.mn))), bad = hurt || loss >= 0.1 || over; H.sharp = loss >= (this.usual || 0) + (hurt ? 0.1 : 0.2); H.sum = bad ? H.sum + loss : 0; H.cnt = bad ? H.cnt + 1 : 0; H.cause = bad && !hurt && loss < 0.1 ? { loss: H.sum / H.cnt, was: kb } : null;
    if (!hurt && n > 0 && (!on || !bad)) { H.l = H.l * 0.7 + loss * n; H.n = H.n * 0.7 + n; const u = H.l / H.n; H.top = on ? Math.min(H.top, u + 0.02) : u + 0.005; this.usual = Math.min(u, H.top); this.known.set('', this.usual); } // (while copies are asked for it grows by half a per cent at most: a line that fills up slowly must not become the usual one)
    return bad;
  }
  // Between two looks, once a second: a copy was asked for a moment ago, or the last look was bad, and a fifth more than usual is lost: the next look comes now. Every second in which far too much is sent into a line costs several in which the server repairs it. lost, recv: all the packets of the pictures so far
  glance(lost, recv, now) {
    const g = this.seenPk, A = this.asked; this.seenPk = { lost, recv }; if (A && !A.ok && !this.sick && now - A.at >= 3500 && now - A.at < 4600) return true; /* (a step has been watched for long enough: the next one need not wait for the beat of the looks) */ if (!g || !this.forced.size || !(now - (this.askAt ?? -1e9) < 6000 || this.bads > 0)) return false; const l = Math.max(0, lost - g.lost), r = Math.max(0, recv - g.recv); return l + r > 60 && l / (l + r) >= (this.usual || 0) + 0.2;
  }
  notIt(T, l, H, now) { // the copies were taken away for nothing: all as it was before, and the next look asks for them again
    this.rest = T.rest; this.halfWait = T.halfWait; this.restTill = T.restTill; this.halfTill = T.halfTill; this.grow = T.grow; this.again = false; if (T.line) this.known.set(' line', T.line); this.swap = new Set();
    for (const x of T.of) { const w = this.slow?.get(x.id), f = this.forced.get(x.id); if (w) { w.till = x.till; w.wait = x.wait; w.hTill = 0; w.n = 2; } /* (a real failure of somebody else a moment ago still counts, and where only the half one fitted it is the half one that comes back) */ if (f) f.at = now - 15001; /* (it went back to the half one, and that one runs: the big one can be asked for from there at once) */ if (!x.low) this.swap.add(x.id); }
    H.l = l * 1000; H.n = 1000; H.top = l + 0.005; this.usual = l; this.bads = 0;
  }
  // How many at once. All that this line is known to carry goes in one step (pick); beyond that nobody knows, so it is one, then two, then four: each step only after the one before has arrived and a whole look has seen no harm in it. Asked for one at a time, whatever was known, all five others were big half a minute after a window came to the front.
  // A step that hurts goes back as a whole and at once. Which of them was too much nobody can tell, so nobody is blamed for it, and it is ONE failure. It has measured something, though: so much came through while it was too much. What fits into that is asked for once more as soon as the line is calm, and only what is beyond it has to wait.
  judge(list, bad, now) {
    const F = this.forced, W = (this.slow ||= new Map()), rec = (id) => { let w = W.get(id); if (!w) W.set(id, (w = { n: 0, till: 0, wait: 30000 })); return w; }, free = now - (this.stepAt ?? -1e9) >= 4000, A = this.asked, by = new Map(list.map((x) => [x.id, x]));
    const least = () => [...F].reduce((a, b) => (!a || (b[1].w || 1) <= (a[1].w || 1) ? b : a), null)?.[0], L = (this.low ||= new Set()), drop = (id, { swap, all, quiet } = {}) => { // (swap: its place is for somebody else; all: one of a whole step; quiet: nothing bigger came, so there is nothing to stop either)
      const w = rec(id), f = F.get(id), up = f?.up; if (!all) this.halfRest(now, L.has(id) && !swap); if (!swap && !all) { w.till = now + w.wait; w.wait = Math.min(w.wait * 2, 480000); } if (up) return this.halve({ id, w: f.w, hush: f.hush }, w, now, 0); /* (the half one was there a moment ago) */
      L.delete(id); F.delete(id); this.known.delete(id); w.n = 0; w.lim = null; /* (whether the half copy has more frames is not asked any more, see limps) */ this.stepAt = now; if (!quiet) this.quick.set(id, { at: now, rid: 'q' }); this.setLayer(id, this.layer.get(id) || 'h', true); return ['drop', id]; };
    if (bad) this.okAt = 0; else { this.okAt ||= now; if (now - this.okAt > 300000) this.rest = this.halfWait = 0; } // (five good minutes: patience starts from the beginning)
    if (A && !A.ok && !bad && now - A.at >= 3500 /* (longer than one whole look) */) { const left = A.ids.filter((id) => F.has(id)), here = left.filter((id) => { const x = by.get(id); return !x || !x.full || x.got >= x.full * (this.asks(id) === 'f' ? 0.6 : 0.3); }); if (here.length === left.length || now - A.at >= 6000) { A.ok = true; if (here.length && !A.re) this.grow = Math.max(this.grow || 1, here.length) * 2; } } // (it is here, and it does no harm)
    const fresh = A && !A.ok && now - A.at < 10000 ? A.ids.filter((id) => F.has(id)) : [], sharp = bad && this.air?.sharp && now - (this.askAt ?? -1e9) < 6000 && fresh.length > 0; /* (just asked for, and at once a fifth more is lost, or a tenth and it stands or queues: no second look is needed, and it is that step that goes) */
    this.bads = bad ? (this.bads || 0) + 1 : 0; if (!bad) this.calm = true;
    if ((this.bads >= 2 || sharp) && F.size) {
      if (!free && !sharp) return null; this.askAt = -1e9; const c = this.air?.cause, ids = sharp || fresh.length > 1 ? fresh : this.calm ? [least()] : this.tooMuch(list), line = this.known.get(' line');
      if (c) this.air.test = { ...c, usual: this.usual || 0, at: now, l: 0, n: 0, rest: this.rest, halfWait: this.halfWait, restTill: this.restTill, halfTill: this.halfTill, grow: this.grow, line: line && { ...line }, of: ids.map((id) => ({ id, till: rec(id).till, wait: rec(id).wait, low: L.has(id) })) };
      if (this.calm || !this.rest) this.rest = Math.min((this.rest || 15000) * 2, 480000); this.calm = false; this.swap = null; this.restTill = now + this.rest; // (our line is full: nobody else is tried either for a while. calm: a good look since the last one went. A line that breaks down takes three copies in ten seconds, and that is one failure, not three: counted as three, nobody was big again for eight minutes)
      this.end = this.sum || 0; this.fullAt = now; this.wide = false; if (this.sum > 0) lineFull(this.known, Math.max(this.sum * 0.9, fresh.length ? Math.min(A.was, this.sum) : 0), now); /* (what ran well just before it still fits, unless even that does not come through any more) */ this.again = fresh.length > 1 && !A.re; this.grow = 1; this.asked = null; if (ids.length > 1) { this.halfRest(now, false); ids.forEach((id) => drop(id, { all: true })); return ['drop', ...ids]; } return drop(ids[0]);
    }
    if (this.bads >= 2 && this.air?.sharp) { this.restTill = Math.max(this.restTill || 0, now + 15000); this.halfTill = Math.max(this.halfTill || 0, now + 15000); this.halfWait = Math.max(this.halfWait || 0, 30000); } // (nothing asked for, and a fifth is lost: the line has just broken down, the first good moment is no time to ask it for more. And halfWait: there is no room for a half one now, so once one of them holds, the line has recovered)
    let act = null; const can = [], back = []; if (now >= (this.restTill || 0)) this.again = false;
    for (const x of list) {
      const w = rec(x.id), f = F.get(x.id), sw = this.swap?.has(x.id), low = L.has(x.id); if (f) { f.w = x.w; f.hush = x.hush || 0; f.z = (f.z || 0) * 0.6 + (x.frz || 0); } if (!act && !bad && free) { act = this.limps(x, w, now); if (act) continue; } if (f) { if (f.z >= 1 && this.usual >= 0.02 && !act && free) { act = drop(x.id); continue; } } /* (a line that loses, and this very copy is too much for the repair: it stutters) */ const ok = !x.got || !x.full || x.got >= x.full * ({ f: low ? 0.3 : 0.6, h: 0.3 }[x.want] || 0); if (ok && !(low && f && x.want === 'f' && x.got && now - f.at > Math.max(15000, now - (w.limAt ?? -1e9) < 300000 ? w.limWait || 0 : 0))) { w.n = 0; if (low) { if (f && now - f.at > 12000 && this.halfWait >= 30000 && !this.end) { this.halfWait = 0; this.restTill = now; for (const y of W.values()) y.till = Math.min(y.till, now); } continue; } /* (a half one holds where none did before, and more comes in than came through when the line was full: it has become wider, so the big ones need not wait for their turn, whoever they were tried with while it was down) */ if (f) f.up = f.up && now - f.at < 10000; if (f && x.got && now - f.at > 60000) w.wait = 30000; if (f && x.got && now - f.at > 10000) this.known.set(x.id, now); continue; }
      if (f && !ok) { if (now - f.at > 10000 && (!f.from || x.got < f.from * 1.3) && !act && free) act = drop(x.id, { quiet: true }); continue; }
      ++w.n; if (act || bad) continue; const y = { ...x, want: L.has(x.id) ? 'f' : x.want };
      if (sw) { if (w.n >= 3 && free) back.push(y); continue; } if (!this.rests(x, now, this.again)) { if (w.n >= 3 || !(now - (this.seen.get(x.id)?.ran || -1e9) < 20000)) can.push(y); continue; } /* (it came big by the server's own judgement until a moment ago: then the server has seen something, or the copy has just become bigger, and that gets its three looks) */
      if (w.n < 3 || !free || can.length || back.length) continue; const l = now - (this.swapAt ?? -1e9) > 60000 && this.placeFor(x); if (l) { act = drop(l, { swap: true }); this.swap = new Set([x.id]); this.swapAt = now; this.restTill = Math.max(this.restTill || 0, now + 30000); } else if (!f && x.want === 'f' && x.got < x.full * 0.3 && now >= (this.halfTill || 0) && now >= (w.hTill || 0)) { w.hTill = now + (w.hWait = Math.min((w.hWait || 30000) * 2, 120000)); act = this.halve(x, w, now, x.got); }
    }
    if (act || bad || !(can.length || back.length)) return act;
    // Known to fit: the first look that sees it too small is enough, and a step that is still on its way counts with what it will bring. Not known: two looks, and the step before must have arrived. After a failure the line gets its four seconds in any case
    const calm = now - (this.stepAt ?? -1e9) >= 4000 || (A && this.stepAt === A.at), open = !A || A.ok || now - A.at >= 10000, more = open && (free || (A?.ok && this.stepAt === A.at)) && !this.again ? this.beyond(now) : 0, take = back.length ? back : !calm ? [] : this.pick(can, now, [], 0); if (!take.length && more) take.push(...can.filter((x) => rec(x.id).n >= 2).slice(0, more)); if (!take.length) return null;
    this.step(take.map((x) => x.id), now, this.again); this.stepAt = now; this.again = false; for (const x of take) { this.swap?.delete(x.id); const up = L.has(x.id); L.delete(x.id); this.quick.delete(x.id); F.set(x.id, { at: now, from: x.got, w: x.w, up }); rec(x.id).n = 0; this.setLayer(x.id, x.want, true); }
    return ['force', ...take.map((x) => x.id)];
  }
  // Our encoders are set up from the description we RECEIVE, every time one arrives (each pull brings a new one that covers our own three lines too): always tuned the same way, so nothing restarts in between.
  // The value the estimate starts from stands only in the lines of the first description (begun: their mids). In a line that comes later Chrome takes it for a new start of the whole connection: every person who came in threw 6 Mbit/s back to 1.
  async setRemote(d) { let sdp = d.sdp; try { if (this.tuneIn) sdp = this.tuneIn(d.sdp, (this.begun ||= new Set([...d.sdp.matchAll(/^a=mid:(\S+)/gm)].map((m) => m[1])))); } catch {} try { await this.pc.setRemoteDescription({ type: d.type, sdp }); } catch (e) { if (sdp === d.sdp) throw e; await this.pc.setRemoteDescription(d); } }
  async answer(offer) { // an offer of the SFU that we could not answer to the end leaves the two sides out of step, whatever the reason
    try { const pc = this.pc; await this.setRemote(offer); const a = await pc.createAnswer(), raw = a.sdp; try { if (this.tuneAns) a.sdp = this.tuneAns(raw); } catch {} try { await pc.setLocalDescription(a); } catch (e) { if (a.sdp === raw) throw e; a.sdp = raw; await pc.setLocalDescription(a); } await this.api(`/sessions/${this.sessionId}/renegotiate`, 'PUT', { sessionDescription: { type: 'answer', sdp: a.sdp } }); }
    catch (e) { if (e && typeof e === 'object') e.lost = true; throw e; }
  }
  forget(owner) { this.camMid.delete(owner); this.layer.delete(owner); this.forced.delete(owner); this.low?.delete(owner); /* (a line that begins anew: 'only the half copy' was said about the old one, and would hold for good) */ this.quick.delete(owner); this.seen.delete(owner); this.came?.delete(owner); this.redo?.delete(owner); if (this.asked) this.asked.ids = this.asked.ids.filter((x) => x !== owner); }
  dropLine(owner, name) { // one line of somebody (their picture stands for good): closed here, so that it can be pulled anew
    const mid = [...this.midMap].find(([, x]) => x.owner === owner && x.name === name)?.[0]; if (!mid || this.closed) return; this.midMap.delete(mid); this.owners.set(owner, (this.owners.get(owner) || []).filter((m) => m !== mid)); if (name === 'cam') this.forget(owner);
    return this.queue(async () => { const res = await this.api(`/sessions/${this.sessionId}/tracks/close`, 'PUT', { tracks: [{ mid }], force: true }); if (res.requiresImmediateRenegotiation && res.sessionDescription) await this.answer(res.sessionDescription); }).catch(() => {});
  }
  dropOwner(owner) {
    this.forget(owner); this.slow?.delete(owner); const mids = this.owners.get(owner) || []; this.owners.delete(owner); mids.forEach((m) => this.midMap.delete(m)); if (!mids.length || this.closed) return;
    return this.queue(async () => { const res = await this.api(`/sessions/${this.sessionId}/tracks/close`, 'PUT', { tracks: mids.map((mid) => ({ mid })), force: true }); if (res.requiresImmediateRenegotiation && res.sessionDescription) await this.answer(res.sessionDescription); }).catch(() => {});
  }
  // The SFU forgets a published track that brought no packets for 30 s, and packets that come later lead nowhere. So we remember since when each of our four tracks has been silent
  // (no track, or muted by the system, or a canvas that stands still in a hidden tab: app.js says so with mark()); when media comes back after more than 25 s the owner is told (onStale) and publishes everything again in a new session.
  note(kind, tr, idle) {
    const w = this.live[kind], fn = () => { if (!tr.muted) this.letGo(kind); this.mark(kind, !tr.muted); }; if (w?.tr) { try { w.tr.removeEventListener('mute', w.fn); w.tr.removeEventListener('unmute', w.fn); } catch {} }
    const live = tr && typeof tr === 'object' ? tr : null; this.live[kind] = { tr: live, fn, since: w ? w.since : 0 }; if (live) { try { live.addEventListener('mute', fn); live.addEventListener('unmute', fn); } catch {} }
    return idle && this.live[kind].since ? false : this.mark(kind, !!live && !live.muted); // (a stand-in needs no new session: what is dead may stay dead until something real wants to go out)
  }
  mark(kind, on) { const w = this.live[kind], now = Date.now(); if (!w) return false; if (!on) { w.since = w.since || now; return false; } const stale = !!w.since && now - w.since > (window.__sfuQuiet || 25000); w.since = 0; if (stale && this.kept?.[kind]) this.kept[kind].b = null; if (stale && kind === 'sharel') { try { this.senders.sharel?.replaceTrack(null); } catch {} this.senders.sharel = this.real.sharel = null; return true; } /* (the small copy of a screen is not worth a new session: its line is made anew, see addLine) */ if (stale && !this.closed) this.onStale?.(kind); return stale; }
  // The browser itself can stop a capture for as long as it likes: the shared window was minimised, another app took the camera. The line would be forgotten after half a minute of silence, and only a new session, which cuts the voice, brought it back.
  // So the last picture goes out in its place, a few kbit/s (still(kind), see stillOf in app.js): as long as the track is muted, or, when nothing goes out although nobody calls it muted (Safari and a page that stands), for two seconds of every ten: the real one is back at once then, a new picture must not wait.
  keepLines(by, now) {
    const most = Math.min(10000, (window.__sfuQuiet || 25000) * 0.4); for (const k of ['cam', 'sharev', ...(this.senders.sharel ? ['sharel'] : [])]) {
      const tr = this.real[k], s = this.senders[k], w = this.live[k], H = ((this.kept ||= {})[k] ||= { b: null, at: now, on: null }); if (!tr || typeof tr !== 'object' || !s || !w) { this.letGo(k, true); H.b = null; continue; }
      if (by[k] !== H.b) { if (H.b != null && now - H.at > 28000 && k !== 'cam' && !w.since) w.since = H.at; H.b = by[k]; H.at = now; if (H.on) { if (now - (w.since || now) < 25000) w.since = 0; } else if (w.since) { if (!tr.muted) this.mark(k, true); else if (now - w.since < (window.__sfuQuiet || 25000)) w.since = now; } } // (it was silent for too long all the same: that line is dead)
      if (H.on) { if (!tr.muted && now - H.from > 2000) this.letGo(k); } else if (now - H.at > (tr.muted ? 900 : most) && now - (H.from || 0) > 3000) { const t = this.still?.(k); H.from = now; if (t) { H.on = t; s.replaceTrack(t).catch(() => {}); } }
    }
  }
  nudge(kind) { const s = this.senders[kind], tr = this.real[kind]; if (s && tr && !this.kept?.[kind]?.on) s.replaceTrack(null).then(() => new Promise((ok) => setTimeout(ok, 150))).then(() => (this.closed || s.track ? null : s.replaceTrack(this.real[kind] || null))).catch(() => {}); } // the encoder of one line starts again, with a whole picture
  letGo(kind, gone) { const H = this.kept?.[kind], t = H?.on; if (!t) return; H.on = null; H.at = Date.now(); if (!gone) this.senders[kind]?.replaceTrack(this.real[kind] || null).catch(() => {}); setTimeout(() => { try { t.stop(); } catch {} }, 300); }
  idler(kind) { const t = this.stand?.(kind) || null; try { this.idle[kind]?.stop(); } catch {} this.idle[kind] = t; return t; } // what an idle line carries (see standIn in app.js); null: nothing, then the line dies after half a minute as before
  idleCheck(rep) { // does the stand-in really go out? (a browser may stop painting for a page in the background.) A line that was silent for too long is as dead as one with no track: it stays marked, and real media on it asks for a new session
    const mids = {}; for (const t of this.pc?.getTransceivers() || []) if (t.mid != null) for (const k of ['cam', 'share', 'sharev', 'sharel']) if (this.senders[k] && this.senders[k] === t.sender) mids[t.mid] = k; const by = {};
    rep.forEach((x) => { const k = x.type === 'outbound-rtp' && mids[x.mid]; if (k) by[k] = (by[k] || 0) + (x.bytesSent || 0); }); const now = Date.now();
    for (const k in by) { const w = this.live[k]; if (!w) continue;
      if (k === 'cam' && this.real.cam) { if (w.rb == null || by[k] !== w.rb) { const dead = w.rb != null && !w.since && now - w.rbAt > 28000; w.rb = by[k]; w.rbAt = now; if (dead && !this.closed) { w.rb = null; this.onStale?.(k); return; } } } else w.rb = null; // (the browser had stopped the real camera for so long that the server has forgotten the line: what goes out now leads nowhere)
      if (this.real[k] || !this.idle[k]) { w.by = null; continue; } if (by[k] !== w.by || w.by == null) { w.by = by[k]; if (w.since && now - w.since < 25000) w.since = 0; w.byAt = now; } else if (!w.since && now - w.byAt > 4000) w.since = w.byAt; }
    this.keepLines(by, now);
  }
  replace(kind, track) { this.letGo(kind, true); this.real[kind] = track || null; const idle = !track && kind !== 'mic'; if (idle) track = this.idler(kind); const s = this.senders[kind]; if (s && this.note(kind, track, idle)) return; return s && Promise.race([s.replaceTrack(track).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]); } // (stale: the new session takes the track itself. The clock: WebKit never answers for a connection that closes meanwhile)
  async rxBytes() { // everything that has reached us from the SFU so far (null = cannot tell)
    try { let n = 0, tp = 0, any = false; (await this.pc.getStats()).forEach((r) => { if (r.type === 'candidate-pair') { n += r.bytesReceived || 0; any = true; } else if (r.type === 'transport') { tp += r.bytesReceived || 0; any = true; } }); return any ? Math.max(n, tp) : null; } catch { return null; }
  }
  setEncoding(o) { return (this.encChain = (this.encChain || Promise.resolve()).then(() => Promise.race([this.encode(o), new Promise((r) => setTimeout(r, 8000))]))); } // one at a time (and never longer than eight seconds: a browser that does not answer must not hold up all later changes): overlapping getParameters/setParameters pairs throw
  async encode({ videoBps, fBps = videoBps, hBps = 0, half = false, hOff = false, qBps = 0, pause = false, fScale = 1, fps, camScale, audioBps, share, screen, low }) { // each sender on its own: one refused setting must not leave the others (above all the switched-off share sound) as they were
    try {
      const v = this.senders.cam; if (v) {
        const p = v.getParameters(); if (!p.encodings?.length) p.encodings = [{}];
        // Three layers: the small ones never get more than such a size can use (540p 1.2 Mbit/s, 270p 450 kbit/s), whatever the preset. No degradationPreference here: with several layers the browser
        // drops them from the top when the link cannot carry them, and 'maintain-resolution' would only stop it from reacting to an overloaded processor.
        if (p.encodings.length > 1) { const cs = camScale || 1, part = { f: 1, h: 0.4, q: 0.15 }, top = { h: 1.2e6, q: 4.5e5 }, sc = { f: 1, h: 2, q: 4 }; p.encodings.forEach((e) => { const k = e.rid || 'f'; Object.assign(e, { maxBitrate: Math.round(k === 'f' ? fBps : k === 'h' && hBps ? hBps : k === 'q' && qBps ? qBps : Math.min(videoBps * (part[k] ?? 0.3), top[k] || Infinity)), maxFramerate: k === 'q' ? Math.min(fps, 20) : fps, scaleResolutionDownBy: (k === 'f' ? fScale : sc[k] ?? 1) * cs, active: !(k === 'f' && half) && !(k === 'h' && hOff) }); }); }
        else { Object.assign(p.encodings[0], { maxBitrate: Math.round(fBps), maxFramerate: fps, scaleResolutionDownBy: camScale || 1, networkPriority: 'high' }); p.degradationPreference = 'maintain-resolution'; }
        if (pause) p.encodings.forEach((e, i, a) => { const last = a.length < 2 || e.rid === 'q'; Object.assign(e, last ? { active: true, maxBitrate: 20000, maxFramerate: 2, scaleResolutionDownBy: 4 * (camScale || 1) } : { active: false }); }); // (the camera pauses for the voice, see groupPause: a trickle keeps its line at the server alive)
        await v.setParameters(p);
      }
    } catch { /* before negotiation completes */ }
    try { // the screen picture: ONE layer (a document is read, not watched: no simulcast), resolution first, the frame rate gives way. screen = null (idle) or { bps, fps, scale }
      const sv = this.senders.sharev; if (sv) { const p = sv.getParameters(); if (!p.encodings?.length) p.encodings = [{}]; Object.assign(p.encodings[0], screen ? { active: true, maxBitrate: Math.round(screen.bps), maxFramerate: screen.fps, scaleResolutionDownBy: Math.max(1, screen.scale), priority: 'high', networkPriority: 'high' }  : this.idle.sharev && !this.real.sharev ? { active: true, maxBitrate: 20000, maxFramerate: 2, scaleResolutionDownBy: 1, priority: 'very-low', networkPriority: 'very-low' } : { active: false }); p.degradationPreference = screen?.motion ? 'maintain-framerate' : 'maintain-resolution'; await sv.setParameters(p); }
    } catch {}
    try { // the smaller copy of the screen, where there is one: the big one and the voices come first
      const sl = this.senders.sharel; if (sl) { const p = sl.getParameters(); if (!p.encodings?.length) p.encodings = [{}]; Object.assign(p.encodings[0], low && this.real.sharel ? { active: true, maxBitrate: Math.round(low.bps), maxFramerate: low.fps, scaleResolutionDownBy: Math.max(1, low.scale), priority: 'low', networkPriority: 'low' } : { active: !!this.idle.sharel, maxBitrate: 20000, maxFramerate: 2, scaleResolutionDownBy: 1, priority: 'very-low', networkPriority: 'very-low' }); p.degradationPreference = 'maintain-resolution'; await sl.setParameters(p); }
    } catch {}
    try { const sh = this.senders.share; if (sh) { const p = sh.getParameters(); if (!p.encodings?.length) p.encodings = [{}]; const idle = !share && this.idle.share && !this.real.share; Object.assign(p.encodings[0], { maxBitrate: idle ? 6000 : 128000, active: !!share || !!idle }); await sh.setParameters(p); } } catch {}
    try { const a = this.senders.mic; if (a) { const p = a.getParameters(); if (!p.encodings?.length) p.encodings = [{}]; Object.assign(p.encodings[0], { maxBitrate: audioBps, priority: 'high' }); await a.setParameters(p); } } catch {}
  }
  close() { this.closed = true; clearTimeout(this.dcT); clearTimeout(this.cryptT); for (const t of [...Object.values(this.idle), ...Object.values(this.kept || {}).map((x) => x.on)]) try { t?.stop(); } catch {} for (const w of Object.values(this.live)) { try { w.tr?.removeEventListener('mute', w.fn); w.tr?.removeEventListener('unmute', w.fn); } catch {} } try { this.pc?.close(); } catch {} }
}
