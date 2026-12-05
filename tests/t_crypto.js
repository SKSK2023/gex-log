const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const fs=require('fs'),vm=require('vm'); const s=fs.readFileSync(__APP + 'crypto.html','utf8'); const src=s.slice(s.indexOf("<script>\n'use strict'")+8, s.lastIndexOf('</script>'));
const els={}; const mk=id=>({id,innerHTML:'',textContent:'',style:{},disabled:false,value:'',onchange:null}); const $=id=>els[id]||(els[id]=mk(id));
$('cost').value='0.25'; $('rf').value='irx'; $('vt').value='60';
function series(seed,n,vol,drift,p0){ let sd=seed; const U=()=>{sd=(sd*16807)%2147483647;return sd/2147483647}; const G=()=>Math.sqrt(-2*Math.log(U()))*Math.cos(2*Math.PI*U());
  const ts=[],o=[],h=[],l=[],c=[]; let p=p0; const t0=Date.UTC(2017,10,9)/1000;
  for(let i=0;i<n;i++){ const regime=Math.sin(i/300)>0?drift:-drift; const op=p; p=p*Math.exp(regime+vol*G()); ts.push(t0+i*86400); o.push(op); c.push(p); h.push(Math.max(op,p)*(1+0.01*U())); l.push(Math.min(op,p)*(1-0.01*U())); }
  return {chart:{result:[{timestamp:ts,indicators:{quote:[{open:o,high:h,low:l,close:c}]}}]}}; }
const ctx={console,Math,Date,JSON,Number,String,Promise,setTimeout,clearTimeout,AbortController,encodeURIComponent,Object,Array,Set,Map,
  localStorage:{getItem:()=>null},document:{getElementById:$},window:{},
  fetch:async(url)=>{ const u=decodeURIComponent(url); const sym=u.match(/chart\/([^?]+)\?/)[1]; if(sym==='%5EIRX'||sym==='^IRX'){ return {ok:true,json:async()=>series(9,2500,0.001,0,4)}; }
    const seed={'BTC-USD':3,'ETH-USD':5,'XRP-USD':7}[decodeURIComponent(sym)]; return {ok:true,json:async()=>series(seed,3000,0.04,0.003,1000)}; }};
vm.createContext(ctx); vm.runInContext(src,ctx);
const strip=h=>h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
(async()=>{ await $('run').onclick(); console.log('CONCL:', strip($('concl').innerHTML).slice(0,700)); console.log('NOW:', strip($('now').innerHTML).slice(0,400)); console.log('TBL:', strip($('tbl').innerHTML).slice(0,500)); console.log('PROB:', strip($('prob').innerHTML).slice(0,1500)); console.log('ROB:', strip($('rob').innerHTML).slice(0,3200)); console.log('SENS:', strip($('sens').innerHTML).slice(0,300)); console.log('YR:', strip($('yr').innerHTML).slice(0,250)); })().catch(e=>console.log('ERR',e.stack));
