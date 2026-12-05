const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {makeEnv,yahooJSON}=require('./harness.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ const E=makeEnv(async(url)=>{ const u=decodeURIComponent(url); const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); return {ok:true,json:async()=>yahooJSON(decodeURIComponent(m[1]).replace(/[^A-Z]/g,''),m[2],m[3])}; });
 await sleep(200); const $=id=>E.els.getElementById(id);
 for (const [pre,srt] of [['lt','rs20'],['st','stDist'],['rs','rs60'],['hi','dd52'],['drop','vol'],['lowvol','beta']]){ $('cdPre').value=pre; $('cdSort').value=srt; $('cdPre').selectedOptions=[{text:pre}]; $('scrList').value='AAPL, MSFT, NVDA, AMZN, GOOGL, META, TSLA, JPM, XOM, JNJ, PG, KO';
   await E.win.runCond(); console.log(pre, '→', $('cdOut').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,150)); }
 // 오늘 봉 제거 확인
 const now=Math.floor(Date.now()/1000), d={t:[now-86400*2, now-86400, now], c:[1,2,3], o:[1,2,3], h:[1,2,3], l:[1,2,3], v:[1,1,1]}; const r=E.win.dropUnfinished(d); console.log('drop today →', r.c.length, r.droppedToday ? '(오늘 봉 제외됨: 장중)' : '(장 마감 뒤라 유지)');
})().catch(e=>console.log('ERR',e.stack));
