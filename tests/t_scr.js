const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {makeEnv,yahooJSON}=require('./harness.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ const E=makeEnv(async(url)=>{ const u=decodeURIComponent(url); const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); if(!m) return {ok:false,status:404,json:async()=>({})}; return {ok:true,json:async()=>yahooJSON(decodeURIComponent(m[1]).replace(/[^A-Z]/g,''),m[2],m[3])}; });
 await sleep(300); const $=id=>E.els.getElementById(id); $('scrList').value='AAPL, MSFT, NVDA, AMZN, ABBV, WMT';
 await E.win.runScreener(); const t=$('scrOut').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 console.log(t.slice(0,1800)); console.log('has 매수 검토?', /매수 검토/.test(t), '| 📏 rows', (t.match(/📏/g)||[]).length);
})().catch(e=>console.log('ERR',e.stack));
