const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {makeEnv,yahooJSON}=require('./harness.js');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const E=makeEnv(async(url)=>{ const u=decodeURIComponent(url); const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); return {ok:true,json:async()=>yahooJSON(decodeURIComponent(m[1]),m[2],m[3])}; });
 const S=E.S; S.settings.proxy=''; ['oST','oWav','oDTW'].forEach(id=>E.els.getElementById(id).checked=true);
 E.els.getElementById('acct').value='10000';
 S.symbol='TSLA'; await E.win.__refreshAll('full'); await sleep(300);
 const strip=h=>h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
 console.log('CARD:', strip(E.els.getElementById('decision').innerHTML).slice(0,700));
 console.log('TITLE:', E.els.getElementById('lgTitle').textContent, '| ITEMS:', strip(E.els.getElementById('lgItems').innerHTML));
 console.log('HELP:', strip(E.els.getElementById('lgHelp').innerHTML).slice(0,300));
 console.log('OV:', E.els.getElementById('ovCount').textContent, E.els.getElementById('ovSummary').textContent);
 S.batchSum={date:'2026-11-28',m:12,wCal:2,wDD:12}; E.win.renderDecision(); console.log('BADGE:', strip(E.els.getElementById('decision').innerHTML).match(/📊[^※]{0,90}/)[0]);
 // 실패 시 카드
 const E2=makeEnv(async()=>({ok:false,status:404,json:async()=>({})})); E2.S.settings.proxy=''; E2.S.symbol='ZZZ'; await E2.win.__refreshAll('full');
 console.log('FAIL CARD:', strip(E2.els.getElementById('decision').innerHTML));
})().catch(e=>console.log('ERR',e));
