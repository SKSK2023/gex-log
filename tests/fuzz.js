const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
// 범용 버튼 퍼저: 앱 스크립트를 가짜 DOM에서 실행하고, 만들어진 모든 요소의 클릭·변경 핸들러를 호출해 런타임 오류를 모음
const fs=require('fs'),vm=require('vm'); const {yahooJSON}=require('./harness.js');
const file=process.argv[2], O=__APP + '';
const html=fs.readFileSync(O+file,'utf8'); const code=[...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join('\n;\n');
const errs=[]; process.on('unhandledRejection',e=>errs.push('UNHANDLED '+(e&&e.stack||e).toString().split('\n').slice(0,3).join(' | ')));
const els={}; const mk=id=>{ const e={id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,checked:false,open:false,style:{},dataset:{},className:'',min:0,max:100,options:[],selectedOptions:[{text:'6M (1d)'}],files:[],
  classList:{_s:new Set(),add(c){this._s.add(c)},remove(c){this._s.delete(c)},toggle(c,v){(v===undefined?!this._s.has(c):v)?this._s.add(c):this._s.delete(c)},contains(c){return this._s.has(c)}},
  setAttribute(){},getAttribute(){return null},removeAttribute(){},appendChild(c){return c},removeChild(){},insertAdjacentHTML(p,h){this.innerHTML+=h},querySelector(){return null},querySelectorAll(){return []},
  addEventListener(t,f){(this._l=this._l||{})[t]=(this._l[t]||[]).concat(f)},removeEventListener(){},closest(){return null},click(){this.onclick&&this.onclick({target:this,preventDefault(){}})},focus(){},blur(){},scrollIntoView(){},getContext(){return new Proxy({},{get:()=>()=>{}})},getBoundingClientRect(){return {width:300,height:200,top:0,left:0}}};
  return e; };
const $=id=>els[id]||(els[id]=mk(id));
const store={}; const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]},key:i=>Object.keys(store)[i],get length(){return Object.keys(store).length}};
const series=()=>({setData(){},setMarkers(){},createPriceLine(){return{}},removePriceLine(){},applyOptions(){},priceScale(){return{applyOptions(){}}},update(){}});
const chart=()=>({applyOptions(){},timeScale(){return{subscribeVisibleLogicalRangeChange(){},setVisibleLogicalRange(){},fitContent(){},getVisibleLogicalRange(){return null},scrollToRealTime(){}}},addCandlestickSeries:series,addLineSeries:series,addHistogramSeries:series,addAreaSeries:series,addBarSeries:series,removeSeries(){},subscribeCrosshairMove(){},unsubscribeCrosshairMove(){},priceScale(){return{applyOptions(){}}},resize(){},remove(){}});
function chainJSON(){ const S0=600,opts=[],now=new Date(); for(const dd of [0.3,3,10,24,45]){ const ex=new Date(now.getTime()+dd*864e5),ys=String(ex.getUTCFullYear()).slice(2),ms=String(ex.getUTCMonth()+1).padStart(2,'0'),ds=String(ex.getUTCDate()).padStart(2,'0');
  for(let K=540;K<=660;K+=5) for(const cp of ['C','P']) opts.push({option:`SPY${ys}${ms}${ds}${cp}${String(K*1000).padStart(8,'0')}`,open_interest:Math.round(1000*Math.exp(-Math.abs(K-600)/40)),iv:0.18,gamma:0.01,bid:2,ask:2.2,last_trade_price:2.1}); }
  return {timestamp:'2026-12-01 16:15:00',data:{current_price:S0,options:opts}}; }
const sig=p=>{ try { return JSON.parse(fs.readFileSync(__FX + 'sigtest/'+p,'utf8')); } catch(e){ return null; } };
const KV={};
const fetchMock=async(url,opt={})=>{ const u=decodeURIComponent(String(url));
  const ok=j=>({ok:true,status:200,json:async()=>j,text:async()=>JSON.stringify(j)}), nf={ok:false,status:404,json:async()=>({}),text:async()=>''};
  if(/journal-sync/.test(u)){ const id=(u.match(/id=([0-9a-f]+)/)||[])[1]; if((opt.method||'GET')==='PUT'){ KV[id]=opt.body; return ok({ok:true}); } return ok(KV[id]?JSON.parse(KV[id]):{v:0}); }
  if(/cdn\.cboe\.com/.test(u)) return ok(chainJSON());
  if(/raw\.githubusercontent/.test(u)){ const m=u.match(/data\/(.+?)(\?|$)/); const j=m && sig(m[1]); if(/gex_log/.test(u)) return ok([{date:'2026-12-01',sym:'SPY',S0:600,net30:1e9,zero30:595}]); return j?ok(j):nf; }
  const m=u.match(/chart\/([^?]+)\?/); if(m){ const sym=decodeURIComponent(m[1]), rg=(u.match(/range=([^&]+)/)||[])[1]||(/period1/.test(u)?'10y':'2y'), iv=(u.match(/interval=([^&]+)/)||[])[1]||'1d'; try { return ok(yahooJSON(sym.replace(/[^A-Z]/g,'')||'X', rg, iv)); } catch(e){ return ok(yahooJSON(sym.replace(/[^A-Z]/g,'')||'X','2y','1d')); } }
  return nf; };
class ChartStub{ constructor(){ this.data={datasets:[]}; this.options={}; } destroy(){} update(){} }
const win={ scrollTo(){}, addEventListener(){}, removeEventListener(){}, matchMedia:()=>({matches:false,addEventListener(){}}), innerWidth:400, devicePixelRatio:2, location:{hash:'',search:'',origin:'https://x'}, Chart:ChartStub, LightweightCharts:{createChart:chart,CrosshairMode:{Normal:0}} };
const ctx={ window:win, self:win, globalThis:null, document:{ getElementById:$, querySelector:()=>null, querySelectorAll:()=>[], createElement:t=>mk('_'+t), body:mk('body'), documentElement:mk('html'), hidden:false, addEventListener(){}, activeElement:null, visibilityState:'visible' },
  localStorage:ls, sessionStorage:ls, navigator:{userAgent:'node',clipboard:{writeText:async()=>{}}}, location:win.location, history:{replaceState(){},pushState(){}},
  fetch:fetchMock, console:{log(){},warn(){},error:(...a)=>errs.push('console.error '+a.join(' ').slice(0,200)),info(){}}, alert(){}, confirm:()=>true, prompt:()=>'',
  setTimeout:(f,ms)=>setTimeout(()=>{ try{ f(); }catch(e){ errs.push('TIMER '+e.stack.split('\n').slice(0,2).join(' | ')); } }, Math.min(ms||0,50)), clearTimeout, setInterval:()=>0, clearInterval(){},
  requestAnimationFrame:f=>setTimeout(f,0), AbortController, TextEncoder, TextDecoder, crypto:globalThis.crypto, btoa, atob, URL:{createObjectURL:()=>'blob:x',revokeObjectURL(){}}, Blob:function(){}, Worker:function(){ this.postMessage=()=>{}; this.terminate=()=>{}; },
  Intl, Math, Date, JSON, Number, String, Array, Object, Promise, Set, Map, Symbol, Error, RegExp, Uint8Array, Float64Array, ArrayBuffer, Infinity, NaN, isFinite, isNaN, parseFloat, parseInt, encodeURIComponent, decodeURIComponent, Chart:ChartStub, LightweightCharts:win.LightweightCharts, structuredClone, performance, queueMicrotask };
ctx.globalThis=ctx; win.document=ctx.document; win.localStorage=ls; win.fetch=fetchMock;
// 미리 저장된 상태 (일부 화면이 이 값을 읽음)
ls.setItem('gemai_hold','"AMZN 2 200 180, ABBV 1.46 287.04 276.82"'); ls.setItem('swing_pos', JSON.stringify([{id:1,sym:'AAPL',s:'BO',date:'2026-11-20',entry:100,sh:3,stop:95}]));
vm.createContext(ctx);
try { vm.runInContext(code, ctx, {filename:file}); } catch(e){ errs.push('LOAD '+e.stack.split('\n').slice(0,3).join(' | ')); }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ await sleep(1500);
  const fire=async(el,label,fn)=>{ try{ const r=fn(); if(r&&r.then) await Promise.race([r,sleep(20000)]); }catch(e){ errs.push(`${label} ${el.id}: `+e.stack.split('\n').slice(0,2).join(' | ')); } };
  for (let round=0; round<2; round++){
    for (const el of Object.values(els)){ if(typeof el.onclick==='function') await fire(el,'click',()=>el.onclick({target:el,preventDefault(){},stopPropagation(){}}));
      for (const t of ['click','change','input']) for (const f of (el._l&&el._l[t])||[]) await fire(el,t,()=>f({target:el,preventDefault(){},stopPropagation(){}}));
      if(typeof el.onchange==='function') await fire(el,'onchange',()=>el.onchange({target:el})); if(typeof el.oninput==='function') await fire(el,'oninput',()=>el.oninput({target:el})); } }
  await sleep(3000);
  const nanEls=Object.values(els).filter(e=>/\bNaN\b|undefined|Infinity/.test(e.innerHTML+e.textContent)).map(e=>e.id+': '+(e.innerHTML+e.textContent).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').match(/.{0,50}(NaN|undefined|Infinity).{0,40}/)[0]);
  console.log(`== ${file}: elements ${Object.keys(els).length} · errors ${errs.length}`); errs.slice(0,25).forEach(e=>console.log('  ✗', e.slice(0,300)));
  nanEls.slice(0,15).forEach(e=>console.log('  ? ', e.slice(0,200)));
  process.exit(0); })();
