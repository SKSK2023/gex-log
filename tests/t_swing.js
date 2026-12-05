const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const fs=require('fs'),vm=require('vm'); const s=fs.readFileSync(__APP + 'swing.html','utf8'); const src=s.slice(s.indexOf("<script>\n'use strict'")+8, s.lastIndexOf('</script>'));
function mkEnv(seed, opts={}){
 const els={}; const mk=id=>({id,innerHTML:'',textContent:'',style:{},disabled:false,value:'',addEventListener(){},onclick:null}); const $=id=>els[id]||(els[id]=mk(id));
 $('per').value='5y'; $('acct').value='10000'; $('risk').value='0.5'; $('cap').value='3'; $('maxpos').value='25'; $('cost').value='0.1';
 let sd=seed; const U=()=>{sd=(sd*16807)%2147483647;return sd/2147483647}, G=()=>Math.sqrt(-2*Math.log(U()))*Math.cos(2*Math.PI*U());
 const N=1250, t0=Date.UTC(2021,11,1)/1000; const ts=[]; for(let i=0,d=0;ts.length<N;d++){ const w=new Date((t0+d*86400)*1000).getUTCDay(); if(w!==0&&w!==6) ts.push(t0+d*86400+14.5*3600); }
 const mkt=Array.from({length:N},(_,i)=>0.0004+0.011*G()-(opts.crash&&i>=700&&i<706?0.035:0)+(opts.crash&&i>=706&&i<712?0.025:0));
 const sec={}; const cache={};
 function series(sym){ if(cache[sym]) return cache[sym]; const secK=sym.slice(0,3); sec[secK]=sec[secK]||Array.from({length:N},()=>0.008*G());
   const isEtf=/^(SPY|X|SMH)/.test(sym)&&sym.length<=4&&!['XOM','XLI'].includes(sym)===false?false:false;
   const o=[],h=[],l=[],c=[],v=[]; let p=50+150*U(), acc=0; const beta=sym==='SPY'?1:1.1;
   for(let i=0;i<N;i++){ let r=beta*mkt[i]+(sym==='SPY'?0:sec[secK][i])+(sym==='SPY'?0:0.016*G())-(opts.rev||0)*acc; acc=0.8*acc+(r-beta*mkt[i]);
     if(!['SPY'].includes(sym) && U()<0.002) r+= (U()<0.5?-1:1)*0.12; const op=p*(1+0.004*G()); p=p*Math.exp(r); o.push(op); c.push(p); h.push(Math.max(op,p)*(1+0.008*U())); l.push(Math.min(op,p)*(1-0.008*U())); v.push(3e6*(1+(Math.abs(r)>0.05?3:0))*(0.7+0.6*U())); }
   return cache[sym]={chart:{result:[{meta:{gmtoffset:-18000},timestamp:ts,indicators:{quote:[{open:o,high:h,low:l,close:c,volume:v}]}}]}}; }
 const store={}; const ctx={console,Math,Date,JSON,Number,String,Promise,setTimeout,clearTimeout,AbortController,encodeURIComponent,Object,Array,Set,Map,isFinite,
  localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},document:{getElementById:$},window:{},
  fetch:async(url)=>{ const u=decodeURIComponent(url); const sym=u.match(/chart\/([^?]+)\?/)[1]; return {ok:true,json:async()=>series(sym)}; }};
 vm.createContext(ctx); vm.runInContext(src+';this.__RES=()=>RES;this.stat=stat;this.simQ=simQ;this.portfolio=portfolio;this.sizeShares=sizeShares;this.setDATA=x=>{DATA=x;};',ctx); return {ctx,$};
}
const strip=h=>h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
if (require.main === module) (async()=>{ const {ctx,$}=mkEnv(7); const t0=Date.now(); await $('run').onclick(); console.log('ms',Date.now()-t0);
 console.log('STATUS:', strip($('status').innerHTML)); console.log('REG:', strip($('reg').innerHTML).slice(0,200));
 console.log('PICKS:', strip($('picks').innerHTML).slice(0,400)); console.log('VAL:', strip($('val').innerHTML).slice(0,900)); console.log('PORT:', strip($('port').innerHTML).slice(0,300)); console.log('YR:', strip($('yr').innerHTML).slice(0,300));
})().catch(e=>console.log('ERR',e.stack));
module.exports={mkEnv,strip};
