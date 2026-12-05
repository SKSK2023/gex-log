const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {mkEnv}=require('./t_swing.js'); const {ctx,$}=mkEnv(3);
// 1-2) 매수 100, 손절 90, 1차 105, 2차 110, 다음 날 시가 115·저가 85
const D={c:[100,100,100,100],o:[100,100,115,100],h:[100,101,116,100],l:[100,99,85,100]}; 
vm=require('vm'); const z=vm.runInContext('simBNF', ctx)(D,{t:0,stop:90,t1:105,t2:110});
console.log('1-2) BNF exits:', JSON.stringify(z.ex.map(e=>[e.px,e.ph,e.f])));
// 1-1) 같은 날 장중 돌파 주문 3개: 첫 주문 체결 여부와 관계없이 둘째·셋째 수량이 같아야 함
const pad=Array.from({length:212},(_,i)=>'2025-'+String(1+Math.floor(i/28)).padStart(2,'0')+'-'+String(1+i%28).padStart(2,'0'));
function run(firstFill){ const data={}; for(const k of ['SPY','A1','A2','A3']){ const c=pad.map(()=>100); data[k]={d:pad,c,o:c,h:c,l:c,idx:new Map(pad.map((d,i)=>[d,i]))}; }
  vm.runInContext('x=>{DATA=x}',ctx)(data); $('risk').value='0.5'; $('cap').value='3'; $('maxpos').value='25'; $('acct').value='10000'; $('cost').value='0';
  const d=pad[211], mk=(sym,score,nofill)=>({s:'BO',sym,ok:true,reg:'Q',score,d0:d,eph:'intra',entry:100,stop:99,nofill,ex:nofill?undefined:[{d:pad[211],f:1,px:100,ph:'close',all:true}],open:false});
  const P=ctx.portfolio([mk('A1',90,!firstFill),mk('A2',80,false),mk('A3',70,false)], pad, pad.map(()=>'Q'), 0); return P.taken; }
console.log('1-1) taken when first fills:', run(true), '| when first does not fill:', run(false), '(2nd·3rd sizes fixed at open → 3 vs 2)');
