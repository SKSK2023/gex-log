const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {mkEnv}=require('./t_swing.js');
(async()=>{ let pass={A:0,B:0,BO:0,EP:0}, tested={A:0,B:0,BO:0,EP:0}; const T=12;
 for(let s=1;s<=T;s++){ const {ctx,$}=mkEnv(s*977); await $('run').onclick(); const R=ctx.__RES();
   for(const k of ['A','B','BO','EP']){ const st=ctx.stat(R.trades.filter(x=>x.s===k&&x.ok)); if(st&&st.n>=40&&st.m>=12){ tested[k]++; if(st.lo>0&&st.pf>=1.1) pass[k]++; } } }
 console.log('무작위 시장', T, '개: 판정 가능', JSON.stringify(tested), '/ 거짓 합격', JSON.stringify(pass));
 let pr=0, tr=0; for(let s=1;s<=4;s++){ const {ctx,$}=mkEnv(s*577,{rev:0.12}); await $('run').onclick(); const R=ctx.__RES(); const st=ctx.stat(R.trades.filter(x=>x.s==='A'&&x.ok)); if(st&&st.n>=40&&st.m>=12){tr++; if(st.lo>0&&st.pf>=1.1) pr++; console.log('  rev A: n',st.n,'ex',(st.ex*100).toFixed(2)+'%','CI',(st.lo*100).toFixed(2)+'~'+(st.hi*100).toFixed(2),'pf',st.pf.toFixed(2)); } }
 console.log('되돌림 심은 시장: 이격 반등 합격', pr, '/', tr);
})().catch(e=>console.log('ERR',e.stack));
