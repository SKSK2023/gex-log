const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {makeEnv,yahooJSON}=require('./harness.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ const E=makeEnv(async(url)=>{ const u=decodeURIComponent(url); const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); return {ok:true,json:async()=>yahooJSON(decodeURIComponent(m[1]).replace(/[^A-Z]/g,''),m[2],m[3])}; });
 await sleep(200); E.els.getElementById('scrList').value=E.win.TOP_US.join(', '); await E.win.runRankTest();
 console.log('RANK:', E.els.getElementById('rankOut').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,900));
})().catch(e=>console.log('ERR',e.stack));
