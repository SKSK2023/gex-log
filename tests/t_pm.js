const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {makeEnv,yahooJSON}=require('./harness.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ const E=makeEnv(async(url)=>{ const u=decodeURIComponent(url); const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); if(!m) return {ok:false,status:404,json:async()=>({})}; return {ok:true,json:async()=>yahooJSON(decodeURIComponent(m[1]).replace(/[^A-Z]/g,''),m[2],m[3])}; });
 await sleep(200); const t0=Date.now(); await E.win.runProbModel(); console.log('ms', Date.now()-t0);
 console.log('PM:', E.els.getElementById('pmOut').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,2600));
 await E.win.redraw(true); await sleep(1500); console.log('RANGE:', (E.els.getElementById('rangeBox').innerHTML||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,900));
})().catch(e=>console.log('ERR',e.stack));
