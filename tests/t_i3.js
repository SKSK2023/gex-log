const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const fs=require('fs'),vm=require('vm'); const src=fs.readFileSync('i3.js','utf8'); const {yahooJSON}=require('./harness.js');
const els={}; const mk=id=>({id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,style:{},dataset:{},min:0,max:100,setAttribute(){},addEventListener(){},closest(){return null}});
const $=id=>els[id]||(els[id]=mk(id));
Object.assign($('qBond'),{value:'AGG'}); $('qAum').value='15'; $('qPart').value='50'; $('gSym').value='SPY'; $('gExp').value='30'; $('iIdx').value='0.24'; $('iPass').value='24'; $('iCap').value='45'; $('iFloat').value='85'; $('iAdv').value='650'; $('eType').value='add';
const tabs=['ov','qt','gx','ix'].map(t=>{const e=mk('t'+t); e.dataset.t=t; return e;}), secs=['ov','qt','gx','ix'].map(t=>$('sec-'+t));
function chainJSON(){ const S0=600, opts=[], now=new Date(); const exps=[3,10,24,45]; let seed=5; const U=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
  for(const dd of exps){ const ex=new Date(now.getTime()+dd*864e5); const ys=String(ex.getUTCFullYear()).slice(2), ms=String(ex.getUTCMonth()+1).padStart(2,'0'), ds=String(ex.getUTCDate()).padStart(2,'0');
    for(let K=540;K<=660;K+=5){ for(const cp of ['C','P']){ const oi=Math.round((cp==='P'? (K<600?3:1):(K>600?2.5:1))*2000*U()*Math.exp(-Math.abs(K-600)/40)); const iv=0.16+ (cp==='P'?0.0015*(600-K):0)+0.02*U();
      opts.push({option:`SPY${ys}${ms}${ds}${cp}${String(K*1000).padStart(8,'0')}`, open_interest:oi, iv:Math.max(0.08,iv), gamma: U()<0.5? undefined : 0.01*U()}); } } }
  return {timestamp:'2026-11-27 16:15:00', data:{symbol:'SPY', current_price:S0, options:opts}}; }
let chartN=0; function Chart(el,cfg){ chartN++; this.cfg=cfg; } Chart.prototype.destroy=function(){};
const store={}; const ctx={console,Math,Date,JSON,Number,String,Promise,setTimeout,clearTimeout,AbortController,encodeURIComponent,Object,Array,Set,Map,Intl,alert:()=>{},
  localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v}, window:{}, Chart,
  document:{getElementById:$,querySelectorAll:q=>q.includes('nav')?tabs:secs},
  fetch:async(url)=>{ const u=decodeURIComponent(url); if(u.includes('cboe')) return {ok:true,json:async()=>chainJSON()}; const sym=decodeURIComponent(u.match(/chart\/([^?]+)\?/)[1]); return {ok:true,json:async()=>yahooJSON(sym.replace(/[^A-Z]/g,''),'10y','1d')}; }};
ctx.window.Chart=Chart; vm.createContext(ctx); vm.runInContext(src+';this.__S=S;this.loadGex=loadGex;this.validateQuarter=validateQuarter;this.runEvents=runEvents;',ctx);
const strip=h=>h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim(); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ await sleep(300);
 console.log('CAL:', strip($('cal').innerHTML).slice(0,420));
 console.log('QNOW:', strip($('qNow').innerHTML).slice(0,420));
 await ctx.validateQuarter(); console.log('QVAL:', strip($('qValOut').innerHTML).slice(0,520));
 await ctx.loadGex(); console.log('GEX:', strip($('gOut').innerHTML).slice(0,420)); console.log('WHAT:', strip($('gWhat').innerHTML).slice(0,200), '| charts', chartN);
 console.log('IDX:', strip($('iCalc').innerHTML).slice(0,200));
 $('eEx').onclick(); await ctx.runEvents(); console.log('EV:', strip($('eOut').innerHTML).slice(0,300));
 console.log('OV:', strip($('ovQ').innerHTML).slice(0,150), '|', strip($('ovG').innerHTML).slice(0,150));
})().catch(e=>console.log('ERR',e.stack));
