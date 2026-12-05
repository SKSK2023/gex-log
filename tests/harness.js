const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
// 브라우저 상태 시뮬레이션: DOM·차트·fetch를 대체 객체로 두고 실제 UI 스크립트를 실행
const fs=require('fs'),vm=require('vm');
const engine=fs.readFileSync('engine.js','utf8'), ui=fs.readFileSync('ui.js','utf8');
function makeEnv(fetchImpl){
  const els={}; const mkEl=id=>({id,textContent:'',innerHTML:'',value:'',hidden:false,disabled:false,style:{},dataset:{},_attr:{},
    classList:{_s:new Set(),toggle(c,f){const on=f===undefined?!this._s.has(c):f; on?this._s.add(c):this._s.delete(c); return on;},contains(c){return this._s.has(c);},add(c){this._s.add(c)},remove(c){this._s.delete(c)}},
    setAttribute(k,v){this._attr[k]=String(v)}, getAttribute(k){return this._attr[k]??null}, addEventListener(){}, appendChild(){}, remove(){}, click(){}, blur(){}, closest(){return null},
    get textContentSafe(){return this.textContent}});
  const document={getElementById:id=>els[id]||(els[id]=mkEl(id)),addEventListener(){},createElement:()=>mkEl('x'),body:{appendChild(){}},hidden:false};
  // 초기값
  document.getElementById('tk').value='AAPL'; document.getElementById('tfSel').value='6M (1d)'; document.getElementById('subSel').value='MACD (12, 26, 9 - 대표 추세/모멘텀)';
  document.getElementById('anchor').value='최저점'; document.getElementById('volTgt').value='15'; document.getElementById('riskPct').value='1'; document.getElementById('alertDir').value='up';
  const series=()=>({setData(){},setMarkers(){},createPriceLine(){}});
  const chart=()=>({applyOptions(){},timeScale(){return{subscribeVisibleLogicalRangeChange(){},setVisibleLogicalRange(){},getVisibleLogicalRange(){return null},fitContent(){}}},
    priceScale(){return{applyOptions(){}}},addCandlestickSeries:series,addLineSeries:series,addHistogramSeries:series,addAreaSeries:series,removeSeries(){},subscribeCrosshairMove(){}});
  const store={}; const localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}};
  const toasts=[];
  const win={document,localStorage,sessionStorage:localStorage,LightweightCharts:{createChart:chart,CrosshairMode:{Normal:0}},fetch:fetchImpl,
    setInterval:()=>0,clearInterval(){},setTimeout,clearTimeout,console,Intl,Date,Math,navigator:{hardwareConcurrency:4,vibrate(){}},URL:{createObjectURL:()=>'',revokeObjectURL(){}},
    Blob:function(){},Worker:function(){this.postMessage=()=>{};this.terminate=()=>{}},AbortController:globalThis.AbortController,crypto:globalThis.crypto,btoa,atob,TextEncoder,TextDecoder,
    AudioContext:function(){return{createOscillator(){return{frequency:{},connect(){},start(){},stop(){}}},createGain(){return{gain:{},connect(){}}},destination:{},currentTime:0}}};
  win.window=win; win.webkitAudioContext=win.AudioContext; win.location={href:'https://x/'};
  vm.createContext(win);
  const html='<script id="engine">'+engine+'</script>';
  document.getElementById('engine').textContent=engine;
  vm.runInContext(engine+'\n'+ui+'\n;this.__S=S;this.__refreshAll=refreshAll;this.__onSymbol=onSymbol;this.__toast=toast;this.runVolStudy=runVolStudy;this.sigLog=sigLog;this.scoreSignals=scoreSignals;this.getDailyCached=getDailyCached;this.store=store;this.renderServerSignals=renderServerSignals;this.runRankTest=runRankTest;this.runR3=runR3;this.runVolForecast=runVolForecast;this.runML=runML;this.runCond=runCond;this.loadMomentum=loadMomentum;this.runScreener=runScreener;this.runProbModel=runProbModel;this.S=S;this.redraw=redraw;this.dropUnfinished=dropUnfinished;this.renderScreener=renderScreener;this.TOP_US=TOP_US;',win);
  return {win,els:document,S:win.__S};
}
// Yahoo 응답 흉내: 데모 시리즈로 만든 JSON
const tmp={console,Intl,Date,Math}; vm.createContext(tmp); vm.runInContext(engine+';this.demoSeries=demoSeries;this.TF=TF;',tmp);
function yahooJSON(sym, range, interval){
  const tf=Object.keys(tmp.TF).find(k=>tmp.TF[k].range===range&&tmp.TF[k].interval===interval)||'6M (1d)';
  const d=tmp.demoSeries(sym==='^IRX'?'SPY':sym.replace('^',''),tf);
  return {chart:{result:[{meta:{regularMarketPrice:d.c.at(-1),chartPreviousClose:d.c.at(-2),regularMarketTime:Math.floor(Date.now()/1000)},
    timestamp:d.t.map(x=>x+14*3600),indicators:{quote:[{open:d.o,high:d.h,low:d.l,close:d.c,volume:d.v}],adjclose:[{adjclose:d.c}]}}]}};
}
module.exports={makeEnv,yahooJSON};
