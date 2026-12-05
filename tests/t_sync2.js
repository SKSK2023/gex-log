const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const fs=require('fs'),vm=require('vm'); const src=fs.readFileSync('i2n.js','utf8');
const KV=new Map(); let puts=0, conflicts=0;
async function server(url,opt={}){ const u=new URL(url); const id=u.searchParams.get('id'); if(!/^[a-f0-9]{64}$/.test(id)) return {ok:false,status:400};
  if((opt.method||'GET')==='PUT'){ const prev=u.searchParams.get('prev'); const cur=KV.get(id); const cv=cur?JSON.parse(cur).v:0; if(prev!==null && String(cv)!==String(prev)){ conflicts++; return {ok:false,status:409,json:async()=>({v:cv})}; } puts++; KV.set(id,opt.body); return {ok:true,status:200,json:async()=>({ok:true})}; } const v=KV.get(id); return {ok:true,json:async()=>v?JSON.parse(v):{v:0}}; }
function device(name){
  const els={}; const mk=id=>({id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,checked:false,open:false,style:{},dataset:{},selectedOptions:[{text:''}],setAttribute(){},addEventListener(){},closest(){return null},blur(){}});
  const $=id=>els[id]||(els[id]=mk(id)); $('tf').value='6mo'; $('subSel').value='vol';
  const rules=['noLev','noAdd','cap','stop','end'].map(r=>{const e=mk(r);e.dataset.r=r;return e;});
  const chart=()=>({applyOptions(){},timeScale(){return{subscribeVisibleLogicalRangeChange(){},setVisibleLogicalRange(){},fitContent(){}}},addCandlestickSeries:()=>({setData(){}}),addLineSeries:()=>({setData(){},createPriceLine(){}}),addHistogramSeries:()=>({setData(){},createPriceLine(){}}),removeSeries(){},subscribeCrosshairMove(){}});
  const store={}; const ctx={console,Math,Date,JSON,Number,String,Promise,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},AbortController,encodeURIComponent,Object,Array,Set,Map,Intl,URL,
    crypto:globalThis.crypto,TextEncoder,TextDecoder,btoa,atob,Uint8Array,
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},confirm:()=>true,prompt:()=>'120',window:{scrollTo(){}},LightweightCharts:{createChart:chart},
    document:{getElementById:$,querySelectorAll:q=>q.includes('rules')?rules:[],hidden:false,addEventListener(){}},
    fetch:async(url,opt)=>{ if(String(url).startsWith('https://journal-sync')) return server(url,opt); return {ok:false,status:500,json:async()=>({})}; }};
  ctx.window.LightweightCharts=ctx.LightweightCharts; vm.createContext(ctx); vm.runInContext(src+';this.__S=S;this.syncNow=syncNow;',ctx);
  return {$,S:ctx.__S,ctx,store};
}
const strip=h=>h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim(); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const A=device('A'), B=device('B'); await sleep(100);
 A.$('jSym').value='TSLA'; A.$('jIn').value='80'; A.$('jOut').value=''; A.$('jDate').value='2026-11-30'; A.$('jAdd').onclick(); A.$('iBudget').value='400';
 A.$('syncPw').value='my-secret-123'; await A.$('syncOn').onclick(); console.log('A:', strip(A.$('syncStatus').innerHTML), '| KV entries', KV.size, 'puts', puts, '| 평문 비밀번호 저장:', JSON.stringify(A.store).includes('my-secret-123'));
 console.log('KV stored is ciphertext:', !/TSLA/.test([...KV.values()][0]));
 B.$('syncPw').value='my-secret-123'; await B.$('syncOn').onclick(); console.log('B log:', B.S.log.map(e=>e.sym+':'+e.in).join(','), '|', strip(B.$('syncStatus').innerHTML).slice(0,40));
 // B: 회수 입력 + 새 기록, A: 동시에 다른 기록 추가
 const id=B.S.log[0].id; B.$('jList').addEventListener; const it=B.S.log.find(z=>z.id===id); it.out=120; it.mt=Date.now(); B.store['hr_log']=JSON.stringify(B.S.log);
 await sleep(5); B.$('jSym').value='SOXL'; B.$('jIn').value='50'; B.$('jDate').value='2026-11-30'; B.$('jAdd').onclick(); await B.syncNow;
 await B.ctx.syncNow(); A.$('jSym').value='NVDA'; A.$('jIn').value='30'; A.$('jDate').value='2026-11-30'; A.$('jAdd').onclick(); await A.ctx.syncNow(); await B.ctx.syncNow();
 const show=D=>D.S.log.map(e=>e.sym+':'+e.in+'→'+(e.out??'진행')).join(', ');
 console.log('A:', show(A), '\nB:', show(B));
 const C=device('C'); C.$('syncPw').value='wrong-password'; await C.$('syncOn').onclick(); console.log('C (다른 비밀번호):', C.S.log.length, 'entries', '| conflicts seen', conflicts);
})().catch(e=>console.log('ERR',e.stack));
setTimeout(async()=>{ const A2=device('A2'), B2=device('B2'); for (const D of [A2,B2]){ D.$('syncPw').value='del-test-123'; }
 A2.$('jSym').value='X1'; A2.$('jIn').value='10'; A2.$('jDate').value='2026-11-30'; A2.$('jAdd').onclick(); await A2.$('syncOn').onclick(); await B2.$('syncOn').onclick();
 const id=A2.S.log[0].id; A2.S.log=A2.S.log.filter(z=>z.id!==id); A2.S.deleted.push(id); await A2.ctx.syncNow(); await B2.ctx.syncNow();
 console.log('after delete — A2:', A2.S.log.length, 'B2:', B2.S.log.length); }, 1500);
setTimeout(async()=>{ const A3=device('A3'), B3=device('B3'); for (const D of [A3,B3]){ D.$('syncPw').value='race-test-123'; }
 await A3.$('syncOn').onclick(); await B3.$('syncOn').onclick(); const c0=conflicts;
 A3.$('jSym').value='AAA'; A3.$('jIn').value='10'; A3.$('jDate').value='2026-11-30'; A3.$('jAdd').onclick();
 B3.$('jSym').value='BBB'; B3.$('jIn').value='20'; B3.$('jDate').value='2026-11-30'; B3.$('jAdd').onclick();
 await Promise.all([A3.ctx.syncNow(), B3.ctx.syncNow()]); await A3.ctx.syncNow(); await B3.ctx.syncNow();
 console.log('race: conflicts', conflicts-c0, '| A3', A3.S.log.map(e=>e.sym).join(','), '| B3', B3.S.log.map(e=>e.sym).join(',')); }, 3000);
