const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const fs=require('fs'),vm=require('vm'); const {yahooJSON}=require('./harness.js');
const s=fs.readFileSync(__APP + 'briefing.html','utf8'); const src=s.slice(s.indexOf('<script>')+8, s.lastIndexOf('</script>'));
const els={}; const mk=id=>({id,innerHTML:'',textContent:'',style:{},disabled:false}); const $=id=>els[id]||(els[id]=mk(id));
const dir=__FX + 'sigtest/signals/'; const files=fs.readdirSync(dir);
const GEX=[{date:'2026-11-30',sym:'SPY',S0:733.56,net30:1.5e9,zero30:731.32,intraday:true}];
const store={'gemai_sizing':JSON.stringify({acct:'10000',rp:'1'}),'gemai_hold':JSON.stringify('AAPL 10, NVDA 5, ZZZ 3'),'hr_cfg':JSON.stringify({budget:400,maxPct:25}),'hr_log':JSON.stringify([{in:100,out:80,cost:0.2}]),'if_qVal':JSON.stringify({date:'2026-11-30',q:false})};
const ctx={console,Math,Date,JSON,Number,String,Promise,setTimeout,clearTimeout,AbortController,encodeURIComponent,Object,Array,Set,Map,Intl,
  localStorage:{getItem:k=>store[k]??null},document:{getElementById:$},
  fetch:async(url)=>{ const u=decodeURIComponent(String(url)); if(u.includes('gex_log.json')) return {ok:true,json:async()=>GEX};
    const m=u.match(/signals\/([a-z]+-\d{4}-\d{2}\.json|summary\.json)/); if(m){ return files.includes(m[1])?{ok:true,json:async()=>JSON.parse(fs.readFileSync(dir+m[1],'utf8'))}:{ok:false,status:404}; }
    const y=u.match(/chart\/([^?]+)\?/); if(y && /-USD/.test(y[1])){ let sd=y[1].length*7; const U=()=>{sd=(sd*16807)%2147483647;return sd/2147483647}; const ts=[],h=[],l=[],c=[]; let p=100; for(let i=0;i<730;i++){ p*=Math.exp(0.001+0.03*(U()-0.5)*2); ts.push(1700000000+i*86400); c.push(p); h.push(p*1.01); l.push(p*0.99);} return {ok:true,json:async()=>({chart:{result:[{timestamp:ts,indicators:{quote:[{open:c,high:h,low:l,close:c}]}}]}})}; } if(y) return {ok:true,json:async()=>yahooJSON(y[1].replace(/[^A-Z]/g,''),'6mo','1d')}; return {ok:false,status:404}; }};
vm.createContext(ctx); vm.runInContext(src,ctx);
const strip=h=>h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
setTimeout(()=>{ for(const k of ['concl','coin','todo','hold','swing','evid','status','env']) console.log(k.toUpperCase()+':', strip($(k).innerHTML).slice(0, 900)); }, 1500);
