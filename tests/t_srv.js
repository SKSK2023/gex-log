const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {makeEnv,yahooJSON}=require('./harness.js'); const fs=require('fs'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const SUM=JSON.parse(fs.readFileSync(__FX + 'sigtest/signals/summary.json','utf8'));
(async()=>{ const E=makeEnv(async(url)=>{ const u=decodeURIComponent(url); if(u.includes('raw.githubusercontent')) return {ok:true,json:async()=>SUM};
   const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); return {ok:true,json:async()=>yahooJSON(decodeURIComponent(m[1]).replace(/[^A-Z]/g,''),m[2],m[3])}; });
 E.win.fetch = E.win.fetch; E.els.getElementById('sigVer').value='srv'; await sleep(200); await E.win.renderServerSignals(true);
 const t=E.els.getElementById('sigOut').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' '); console.log('RADAR SRV:', t.slice(0,700));
})().catch(e=>console.log('ERR',e.stack));
