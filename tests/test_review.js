const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {makeEnv,yahooJSON}=require('./harness.js');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 // --- 1) 종목 전환 경쟁: AAPL 응답이 늦게 도착, 그 사이 MSFT 선택 ---
 const delays={AAPL:300, MSFT:20};
 const fetchImpl=async(url)=>{ const u=decodeURIComponent(url); const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); const sym=decodeURIComponent(m[1]);
   await sleep((u.includes('range=6mo')? (delays[sym]||10) : 5)); return {ok:true,json:async()=>yahooJSON(sym,m[2],m[3])}; };
 const E=makeEnv(fetchImpl); const S=E.S; S.settings.proxy='';
 S.symbol='AAPL'; const p1=E.win.__refreshAll('full'); await sleep(50); E.win.__onSymbol('MSFT'); await sleep(800);
 const title=E.els.getElementById('lgTitle').textContent;
 const msftLast=tmp=require('vm'); 
 console.log('[1] dataMeta', JSON.stringify(S.dataMeta), '| title:', title.slice(0,30));
 const vmEngine=require('fs').readFileSync('engine.js','utf8'); const c={console,Intl,Date,Math}; require('vm').createContext(c); require('vm').runInContext(vmEngine+';this.d=demoSeries;',c);
 console.log('    data last close matches MSFT?', Math.abs(S.data.c.at(-1)-c.d('MSFT','6M (1d)').c.at(-1))<1e-9, '| AAPL?', Math.abs(S.data.c.at(-1)-c.d('AAPL','6M (1d)').c.at(-1))<1e-9);
 // --- 2) 조회 실패: 데모로 자동 전환되지 않고 분석 중단 ---
 const E2=makeEnv(async(url)=>({ok:false,status:404,json:async()=>({})})); E2.S.settings.proxy='';
 E2.S.symbol='ZZZZ'; await E2.win.__refreshAll('full'); await sleep(50);
 console.log('[2] active:', E2.S.active, '| data:', E2.S.data, '| vAct:', E2.els.getElementById('vAct').textContent, '| failBox hidden:', E2.els.getElementById('failBox').hidden);
 await E2.win.__refreshAll('full'); console.log('    2nd try still real source:', E2.S.active);
 // --- 2b) 성공 후 다른 종목 실패 → 이전 데이터가 새 종목 분석에 쓰이지 않음 ---
 let fail=false; const E3=makeEnv(async(url)=>{ if(fail) return {ok:false,status:500,json:async()=>({})}; const u=decodeURIComponent(url); const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); return {ok:true,json:async()=>yahooJSON(decodeURIComponent(m[1]),m[2],m[3])}; });
 E3.S.settings.proxy=''; E3.S.symbol='AAPL'; await E3.win.__refreshAll('full'); fail=true; E3.win.__onSymbol('NVDA'); await sleep(100);
 console.log('[2b] after failed switch: data', E3.S.data, '| meta', JSON.stringify(E3.S.dataMeta), '| desk:', E3.els.getElementById('desk').textContent.slice(0,25));
 // --- 15) 알림: 종목별, 데모에서는 안 울림 ---
 E3.S.alerts={AAPL:{target:1,dir:'up',on:true}}; let n0=0; const origToast=E3.win.toast; 
 E3.win.checkAlert(500,{sym:'AAPL',src:'yahoo'}); E3.win.checkAlert(510,{sym:'AAPL',src:'yahoo'}); E3.win.checkAlert(500,{sym:'MSFT',src:'yahoo'}); E3.win.checkAlert(500,{sym:'AAPL',src:'demo'});
 console.log('[15] alertLast', JSON.stringify(E3.S.alertLast));
})();
