const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {makeEnv,yahooJSON}=require('./harness.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ const E=makeEnv(async(url)=>{ const u=decodeURIComponent(url); const m=u.match(/chart\/([^?]+)\?range=([^&]+)&interval=([^&]+)/); if(!m) return {ok:false,status:404,json:async()=>({})}; return {ok:true,json:async()=>yahooJSON(decodeURIComponent(m[1]).replace(/[^A-Z]/g,''),m[2],m[3])}; });
 const $=id=>E.els.getElementById(id); $('oMA200').checked=true; await sleep(2500); await E.win.redraw(true); await sleep(1500);
 const S=E.win.S; console.log('d200:', S.d200 ? `${S.d200.sym} ${S.d200.v.filter(Number.isFinite).length} values` : 'none');
 console.log('legend has 200:', /200일선/.test($('lgItems').innerHTML||''));
 console.log('range:', ($('rangeBox').innerHTML||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,260));
})().catch(e=>console.log('ERR',e.stack));
