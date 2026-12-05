const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {mkEnv}=require('./t_swing.js'); const vm=require('vm'); const {ctx,$}=mkEnv(5);
const judge=vm.runInContext('judge',ctx), strip=h=>h.replace(/<[^>]+>/g,'').replace(/\s+/g,' ');
const mk=(rows)=>{ const d=rows.map((_,i)=>'2026-12-'+String(1+i).padStart(2,'0')); const D={d,o:rows.map(r=>r[0]),h:rows.map(r=>r[1]),l:rows.map(r=>r[2]),c:rows.map(r=>r[3])}; D.s10=D.c.map((x,i)=>rows[i][4]??0); D.s20=D.s10; return D; };
// BNF: 매수 100, 손절 95, 1차 104, 2차 108
const PB={s:'A',date:'2026-12-01',entry:100,sh:3,stop:95,t1:104,t2:108};
console.log('BNF 보유 2일:', strip(judge(PB, mk([[100,102,99,101],[101,103,100,102]])).msg));
console.log('BNF 1차 도달:', strip(judge(PB, mk([[100,102,99,101],[101,105,100,104]])).msg), '|', judge(PB, mk([[100,102,99,101],[101,105,100,104]])).ev.join(';'));
console.log('BNF 손절:', strip(judge(PB, mk([[100,102,99,101],[99,100,94,96]])).msg));
// 돌파: 매수 100, 손절 96, 5일째 종가 부분 매도 뒤 10일선 이탈
const PQ={s:'BO',date:'2026-12-01',entry:100,sh:10,stop:96};
const rows=[[100,101,99,100,90],[100,102,99,101,90],[101,103,100,102,90],[102,104,101,103,95],[103,105,102,104,98],[104,104,101,101.5,102]];
console.log('돌파 6일째:', strip(judge(PQ, mk(rows)).msg), '|', judge(PQ, mk(rows)).ev.join(';'));
console.log('돌파 3일째:', strip(judge(PQ, mk(rows.slice(0,3))).msg));
