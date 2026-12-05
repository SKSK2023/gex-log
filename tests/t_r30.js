const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const fs=require('fs'),vm=require('vm');
const s=fs.readFileSync(__APP + 'us_stock_monitor.html','utf8'); const sc=[...s.matchAll(/<script(?: id="engine")?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const tmp={console,Intl,Date,Math}; vm.createContext(tmp); vm.runInContext(sc[0]+';this.demoSeries=demoSeries;this.TF=TF;this.radar2Series=radar2Series;this.radar2Parts=radar2Parts;this.simMix=simMix;this.simPos=simPos;this.radar2Pos=radar2Pos;this.adjOf=adjOf;this.simplePos=simplePos;',tmp);
const d=tmp.demoSeries('NVDA', 'LT (10y)'); const C=tmp.adjOf(d), s2=tmp.radar2Series(d), pt=tmp.radar2Parts(s2), from=252, to=C.length-1;
const r2=tmp.simPos(C,tmp.radar2Pos(s2),from,to,{cost:0.001}), fix=tmp.simMix(C,r2.exposure/100,from,to,{}), bh=tmp.simPos(C,tmp.simplePos(C).bh,from,to,{});
const row=(n,r)=>console.log(n.padEnd(14),'CAGR',r.cagr.toFixed(1),'MDD',r.mdd.toFixed(1),'expo',r.exposure.toFixed(0));
row('radar2',r2); row('fixed mix',fix); row('hold',bh); row('ST only',tmp.simPos(C,pt.st,from,to,{cost:0.001})); row('LT only',tmp.simPos(C,pt.lt,from,to,{cost:0.001})); row('LT+ST',tmp.simPos(C,pt.both,from,to,{cost:0.001}));
// btStats의 독립 사건 계산
const ui=sc[1], i=ui.indexOf('function btStats'), j=ui.indexOf('\nfunction ', i+20); const c2={console,Math,Infinity,NaN}; vm.createContext(c2);
vm.runInContext(sc[0]+'\n'+ui.slice(i,j)+';this.btStats=btStats;this.radar2Series=radar2Series;',c2);
const d2=tmp.demoSeries('NVDA', 'LT (10y)'); const s3=c2.radar2Series(d2); const rows=[]; for(let k=260;k<d2.c.length;k++) if(Number.isFinite(s3.score[k])) rows.push({i:k,s:s3.score[k],up:s3.up[k],near:false,veto:false});
const st=c2.btStats(d2, rows, {cost:0.001}); console.log('buy group days', st.buy && st.buy.count, 'events', st.buy && st.buy.evN, '| r2 buy days', st.r2 && st.r2.buy.count, 'events', st.r2 && st.r2.buy.evN);
