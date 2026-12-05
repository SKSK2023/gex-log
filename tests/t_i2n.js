const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const fs=require('fs'),vm=require('vm'); const src=fs.readFileSync('i2n.js','utf8');
const {yahooJSON}=require('./harness.js');
const els={}; const mk=id=>({id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,checked:false,open:false,style:{},dataset:{},className:'',
  selectedOptions:[{text:'6M (1d)'}],setAttribute(){},addEventListener(t,f){(this._l=this._l||{})[t]=f},closest(){return null},click(){this.onclick&&this.onclick()},blur(){}});
const $=id=>els[id]||(els[id]=mk(id));
['oST','oDC','oCone'].forEach(id=>$(id).checked=true); $('tf').value='6mo'; $('subSel').value='vol';
const rules=['noLev','noAdd','cap','stop','end'].map(r=>{const e=mk(r);e.dataset.r=r;return e;});
const series=()=>({setData(d){this.n=d.length},setMarkers(){},createPriceLine(){}});
const chart=()=>({applyOptions(){},timeScale(){return{subscribeVisibleLogicalRangeChange(){},setVisibleLogicalRange(){},fitContent(){}}},addCandlestickSeries:series,addLineSeries:series,addHistogramSeries:series,removeSeries(){},subscribeCrosshairMove(){}});
let calls=0; const fail=new Set(['ZZZZ','QUBT']);
const store={}; const ctx={TextEncoder,TextDecoder,btoa,atob,Uint8Array,crypto:globalThis.crypto,console,Math,Date,JSON,Number,String,Promise,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},AbortController,encodeURIComponent,Object,Array,Set,Map,
  localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},confirm:()=>true,prompt:()=>'0',window:{scrollTo(){}},LightweightCharts:{createChart:chart},
  document:{getElementById:$,querySelectorAll:q=>q.includes('rules')?rules:[],hidden:false,addEventListener(){}},
  fetch:async(url)=>{calls++; const u=decodeURIComponent(url); const sym=decodeURIComponent(u.match(/chart\/([^?]+)\?/)[1]); if(fail.has(sym)) return {ok:false,status:404,json:async()=>({})};
    return {ok:true,json:async()=>yahooJSON(sym.replace(/[^A-Z]/g,''),'2y','1d')}; }};
ctx.window.LightweightCharts=ctx.LightweightCharts; ctx.window.scrollTo=()=>{};
vm.createContext(ctx); vm.runInContext(src+';this.__UNI=UNI;this.__load=load;',ctx);
const strip=h=>h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim(); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await sleep(200);
 console.log('UNI count', ctx.__UNI.length, 'unique', new Set(ctx.__UNI).size);
 console.log('VERDICT:', strip($('verdict').innerHTML).slice(0,600));
 console.log('LEGEND:', strip($('lgItems').innerHTML), '| HINT:', $('hint').textContent.slice(0,80));
 $('pDays').value='20';$('pDrift').value='0'; $('pCalc').onclick(); console.log('PROB:', strip($('pOut').innerHTML).slice(0,300));
 $('oType').value='call';$('oK').value='300'; $('oP').value='5';$('oD').value='30';$('oN').value='1'; $('oCalc').onclick(); console.log('OPT:', strip($('oOut').innerHTML).slice(0,250));
 await $('sRun').onclick(); console.log('SCAN:', strip($('sOut').innerHTML).slice(0,400));
 await $('vRun').onclick(); console.log('VAL:', strip($('vOut').innerHTML).slice(0,900));
 console.log('VERDICT2 badge:', strip($('verdict').innerHTML).match(/🧪[^손]{0,120}/)[0]);
 await ctx.__load('ZZZZ'); console.log('FAIL:', strip($('verdict').innerHTML), '|', $('failBox').textContent.slice(0,60));
})().catch(e=>console.log('ERR',e.stack));
setTimeout(async()=>{ await $('cRun').onclick(); console.log('CAL:', $('cOut').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,9000)); }, 4000);
setTimeout(()=>{ try { $('gSim').onclick(); console.log('GSIM:', $('gOut').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,500)); console.log('JSTATS:', $('jStats').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,700)); } catch(e){ console.log('ERR gsim', e.stack); } }, 9000);
