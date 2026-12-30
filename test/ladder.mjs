// The ladder that chooses size and bits of the picture, run second by second against a simple model of a line (no browser, a few seconds). Compares nothing with Chrome's own congestion control:
// it only proves that the ladder does not get stuck small, does not pump, and stays below a line that is really narrow.
import fs from 'node:fs'; import { createEngine } from '../public/engine.js';
export function build(file, {mobile=false, quality='max', patch}={}) {
  let s = fs.readFileSync(file,'utf8'); if (patch) for (const [a,b] of patch) { if(!s.includes(a)) throw new Error('nopatch '+a.slice(0,60)); s=s.replace(a,()=>b); }
  const L = s.split('\n'), from=(re)=>L.findIndex(x=>re.test(x));
  const a = L.slice(from(/^const CEIL = /), from(/^const shareNeed =/)+1).join('\n'), base=L[from(/^const baseScale =/)], b = L.slice(from(/^const RUNGS =/), from(/^\/\/ The other side|^async function adaptTick/)).join('\n');
  const i=from(/^async function adaptTick/); let j=i; while(L[j]!=='}') j++; const c=L.slice(i,j+1).join('\n');
  return (W) => new Function('W', `const roundTick=()=>{}; const {S,peers,performance,window,document,Fx,toast,t,applyPeerQuality,shareCapDown,wantedLayer,E}=W; const IS_MOBILE=${mobile}, IS_IOS=false, lineSay=()=>{}, shareCapUp=()=>{}, filmFace=()=>false, camHeld=()=>false, sharpNow=()=>S.sharp;
  ${base}\n${a}\n${b}\n${c}\n return {adaptTick,netPlan,capFor,line:(typeof lineFor==='function'?lineFor:capFor)};`)({ ...W, E: (W.E ||= createEngine({ now: () => W.performance.now(), ...W.eng })) });
}
// line(t, kbps) -> {loss, capacity}
export async function run(file, o) { const {secs=300, line, rtt=()=>40, codec='video/H264', use=1, target=true, mobile, quality='max', patch, n=1, src=[1920,1080], log, sharp=false, fps0=30, net}=o;
  let T=0; const mk=build(file,{mobile,patch}); const S={live:true,quality,sharp,netBusy:false}; const peers=new Map();
  const p={id:'a',startK:1000,codec,pc:{connectionState:'connected'},vSender:{track:{getSettings:()=>({width:src[0],height:src[1],frameRate:30})}},aSender:{track:{}}}; for(let k=1;k<n;k++) peers.set('x'+k,{pc:null}); peers.set('a',p);
  const plan={max:0,h:0}; let mx=1000, avail=1000, sent=1000, bytes=0, hist=[], loss=0, tgt=1000, changes=0;
  const W={S,peers,performance:{now:()=>T*1000},window:{},document:{visibilityState:'visible'},Fx:{running:()=>false},toast(){},t:x=>x,shareCapDown(){},applyPeerQuality:(q)=>{ if(q!==p) return; const pl=X.netPlan(p); mx=pl.paused?0:X.line(p)/1000; if(pl.h!==plan.h) changes++; plan.h=pl.h; }};
  const X=mk(W); p.pc.getStats=async()=>new Map([['o',{type:'outbound-rtp',kind:'video',id:'o',mediaSourceId:'m',codecId:'c',bytesSent:bytes,framesPerSecond:fps0,qualityLimitationReason:'none',...(target?{targetBitrate:tgt*1000}:{})}],['m',{type:'media-source',kind:'video',id:'m',trackIdentifier:p.vSender.track.id,width:src[0],height:src[1],framesPerSecond:30}],['c',{type:'codec',id:'c',mimeType:codec}],['p',{type:'candidate-pair',nominated:true,state:'succeeded',availableOutgoingBitrate:(avail+100)*1000,currentRoundTripTime:rtt(T)/1000}],['r',{type:'remote-inbound-rtp',kind:'video',localId:'o',fractionLost:loss,roundTripTime:rtt(T)/1000}]].map(([k,v])=>[k,v]));
  W.applyPeerQuality(p);
  for(T=1;T<=secs;T++){ tgt=Math.min(avail,mx); const h=X.netPlan(p).h; const want=o.need?o.need(h):1e9; sent=Math.min(tgt*use,want); bytes+=sent*125; const r=line(T,sent); loss=r.loss; const cap=r.cap??1e9;
    if(loss>0.1) avail=Math.max(100,avail*(1-0.5*loss)); else if(sent>cap&&!r.quiet) avail=cap*0.85; else avail=Math.min(Math.max(avail, Math.min(avail*1.08, sent*1.5+10)),20000);

    await X.adaptTick(); const L=p.net?.ls||{}; hist.push({T,h:X.netPlan(p).h,mx:Math.round(mx),sent:Math.round(sent),loss,ema:p.net?.loss,rk:Math.round(p.net?.rateK||0),st:L.st,hold:L.hold}); }
  return {hist,changes,n:p.net}; }
export const summ=(r,from=60)=>{const a=r.hist.filter(x=>x.T>from),m={};a.forEach(x=>m[x.h]=(m[x.h]||0)+1);return Object.entries(m).map(([h,c])=>h+'p '+Math.round(c/a.length*100)+'%').join(', ')+` mean ${Math.round(a.reduce((s,x)=>s+x.sent,0)/a.length)}k, size changes ${r.changes}, last h=${a.at(-1).h} rk=${a.at(-1).rk} st=${a.at(-1).st} hold=${a.at(-1).hold}`;};

const file = new URL('../public/app.js', import.meta.url).pathname; let ok = true;
const part = (r, from, f) => { const a = r.hist.filter((x) => x.T > from); return a.filter(f).length / a.length; }, check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }, pc = (x) => Math.round(x * 100) + ' %';
const wide = (T, sent) => ({ loss: 0, cap: 20000 }), radio = (l) => () => ({ loss: l, cap: 20000 }), narrow = (k) => (T, sent) => ({ loss: sent > k ? Math.min(0.5, (sent - k) / sent) : 0, cap: k });
for (const target of [true, false]) { const w = target ? '' : ' (a browser that does not tell the encoder\'s target)', go = (line, o = {}) => run(file, { secs: 600, target, line, ...o });
  let r = await go(wide); check(part(r, 30, (x) => x.h === 1080) > 0.98, `a good line: always the full picture${w}`);
  r = await go((T, s) => (T % 30 === 0 ? { loss: 0.3, cap: 20000 } : wide(T, s))); check(part(r, 60, (x) => x.h >= 1080) > 0.9, `one bad second every half minute does not make the picture small: ${pc(part(r, 60, (x) => x.h >= 1080))} of the time full${w}`);
  r = await go((T, s) => (T < 60 && T > 30 ? narrow(700)(T, s) : radio(0.05)(T, s))); check(part(r, 150, (x) => x.h >= 1080) > 0.8, `narrow for half a minute, then wide with 5 % loss at a short round trip: full again (${pc(part(r, 150, (x) => x.h >= 1080))})${w}`);
  r = await go((T, s) => (T < 120 && T > 30 ? narrow(700)(T, s) : wide(T, s))); const back = r.hist.find((x) => x.T > 120 && x.h >= 1080); check(back && back.T < 180 && r.hist.at(-1).h >= 1080, `a line that recovers: the full picture is back after ${back ? back.T - 120 : '-'} s${w}`);
  r = await go(narrow(1000)); check(part(r, 90, (x) => x.sent > 1600) < 0.1 && r.changes < 80, `a line that is really narrow is not flooded (${pc(part(r, 90, (x) => x.sent > 1600))} of the time above it, ${r.changes} changes)${w}`);
  const till = async (k, need) => (await go(narrow(k), { secs: 30 })).hist.find((x) => x.h <= need)?.T ?? 99, w4 = await till(400, 540), w7 = await till(700, 720); check(w4 <= 4 && w7 <= 6, `a weak line that nobody knows: the size that fits is found after ${w4} s (400 kbit/s) and ${w7} s (700 kbit/s)${w}`);
  let small = 0; for (const k of [2500, 5000, 20000]) small += (await go(narrow(k), { secs: 15 })).hist.filter((x) => x.h < 1080).length; check(small === 0, `a good line starts with the full picture and keeps it (${small} s smaller)${w}`);
  r = await go((T, s) => (T < 4 ? narrow(400)(T, s) : wide(T, s)), { secs: 60 }); const full = r.hist.findLast((x) => x.h < 1080)?.T ?? 0; check(full <= 30, `bad only for the first three seconds: the full picture is back after ${full} s${w}`);
  r = await go((T) => ({ loss: T > 30 && T < 200 ? 0.09 : 0, cap: 20000 }), { rtt: () => 260 }); check(part({ hist: r.hist.filter((x) => x.T < 200) }, 60, (x) => x.mx <= 1000) > 0.9, `small because of losses on a long line: the stream is small too (${pc(part({ hist: r.hist.filter((x) => x.T < 200) }, 60, (x) => x.mx <= 1000))} of the time below 1 Mbit/s)${w}`); check(r.hist.at(-1).h >= 1080, `and the full picture returns afterwards${w}`);
}
console.log(ok ? 'LADDER OK' : 'LADDER FAILED'); process.exit(ok ? 0 : 1);
