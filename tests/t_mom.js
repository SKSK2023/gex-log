const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {makeEnv,yahooJSON}=require('./harness.js'); const fs=require('fs'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const RES=fs.readFileSync(__FX + 'momentum_result.json','utf8');
(async()=>{ const E=makeEnv(async(url)=>{ const u=decodeURIComponent(url); if(/momentum\/result\.json/.test(u)) return {ok:true,status:200,json:async()=>JSON.parse(RES)}; const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); if(!m) return {ok:false,status:404,json:async()=>({})}; return {ok:true,json:async()=>yahooJSON(decodeURIComponent(m[1]).replace(/[^A-Z]/g,''),m[2],m[3])}; });
 await sleep(200); E.win.fetch && 0; await E.win.loadMomentum(); console.log((E.els.getElementById('momOut').innerHTML||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,6000)); })().catch(e=>console.log('ERR',e.stack));
