const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {mkEnv}=require('./t_swing.js');
const {ctx,$}=mkEnv(3);
// 1) 미청산 거래: 돌파 $101, 손절 $95, 마지막 종가 $107 → null이 아니라 open=true
const D={c:[],o:[],h:[],l:[],atr:[],s10:[],s20:[]}; for(let i=0;i<10;i++){ const c=i<2?100:Math.min(107,100+i); D.c.push(c); D.o.push(i===2?100.5:c-0.3); D.h.push(i===2?101.5:c+0.5); D.l.push(i===2?100:c-0.6); D.atr.push(5); D.s10.push(90); D.s20.push(90); }
const z=ctx.simQ(D,{t:1,trig:101,stop:95},'s10',0.03); console.log('1) open trade:', z && z.open, 'rem', z && z.rem.toFixed(2), 'entry', z && z.entry, 'last close', D.c[9]);
// 2) 현금 시간 순서: 전액 투자된 A를 오늘 종가에 팔 예정인데, 같은 날 시가에 B를 사려 하면 거절되어야 함
const mk=(c)=>({ d:['2026-01-01','2026-01-02','2026-01-05'], c, o:c, h:c, l:c, idx:new Map([['2026-01-01',0],['2026-01-02',1],['2026-01-05',2]]) });
const DATA={ SPY:mk([100,100,100]), AAA:mk([100,100,100]), BBB:mk([50,50,50]) }; ctx.setDATA(DATA);
$('risk').value='100'; $('cap').value='100'; $('maxpos').value='100'; $('acct').value='10000'; $('cost').value='0';
const tA={ s:'A', sym:'AAA', ok:true, score:90, d0:'2026-01-01', eph:'open', entry:100, stop:1, ex:[{d:'2026-01-02',f:1,px:100,ph:'close'}], open:false };
const tB={ s:'A', sym:'BBB', ok:true, score:80, d0:'2026-01-02', eph:'open', entry:50, stop:1, ex:[{d:'2026-01-05',f:1,px:50,ph:'close'}], open:false };
const fakeDates=['2026-01-01','2026-01-02','2026-01-05'];
// START=210을 피하려고 날짜 배열 앞에 빈 날 210개를 붙임
const pad=Array.from({length:210},(_,i)=>'2025-0'+(1+Math.floor(i/31))+'-'+String(1+i%28).padStart(2,'0'));
for(const k of ['SPY','AAA','BBB']){ const X=DATA[k]; const n=pad.length; X.d=pad.concat(X.d); X.c=Array(n).fill(X.c[0]).concat(X.c); X.o=X.c; X.h=X.c; X.l=X.c; X.idx=new Map(X.d.map((d,i)=>[d,i])); }
const P=ctx.portfolio([tA,tB], pad.concat(fakeDates), pad.concat(fakeDates).map(()=> 'BNF'), 0);
console.log('2) trades taken (A all-in, B same-day open should be refused):', P.taken);
// 3) 수량: 계좌 $40,000, 위험 0.5%, 매수 $100, 손절 $99, 최대 비중 10% → 40주
console.log('3) sizeShares:', ctx.sizeShares(40000, 0.005, 0.10, 100, 99));
