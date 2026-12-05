// 앱 규칙과 서버(rules 폴더) 규칙이 같은지: 레이더 엔진은 통째로 같아야 하고, 세 규칙의 버전 문자열이 일치해야 함
const fs = require('fs'), P = require('path'), APP = P.resolve(__dirname, '..', 'app') + '/', ROOT = P.resolve(__dirname, '..') + '/';
const ver = (txt, name) => { const m = txt.match(new RegExp(name + "\\s*=\\s*'([^']+)'")); return m ? m[1] : null; };
let bad = 0; const chk = (ok, msg) => { console.log((ok ? 'ok  ' : 'Error ') + msg); if (!ok) bad++; };
const radar = fs.readFileSync(APP + 'us_stock_monitor.html', 'utf8'), eng = (radar.match(/<script id="engine">([\s\S]*?)<\/script>/) || [])[1] || '';
const RJ = fs.existsSync(ROOT + 'rules/radar_engine.js') ? fs.readFileSync(ROOT + 'rules/radar_engine.js', 'utf8') : '';
chk(!!RJ, 'rules/radar_engine.js 있음');
chk(eng && RJ.includes(eng.trim()), '레이더 엔진: 앱과 서버가 같은 코드 (다르면 rules/radar_engine.js를 앱 최신판으로 다시 올려야 함)');
chk(ver(radar, 'RULE_VER') && ver(radar, 'RULE_VER') === ver(RJ, 'RULE_VER'), `레이더 규칙 버전 앱 ${ver(radar, 'RULE_VER')} = 서버 ${ver(RJ, 'RULE_VER')}`);
for (const [app, file, name] of [['index2.html', 'rules/risk_rules.js', 'RISK_VER'], ['swing.html', 'rules/swing_rules.js', 'SWING_VER']]){
  const a = fs.readFileSync(APP + app, 'utf8'), r = fs.existsSync(ROOT + file) ? fs.readFileSync(ROOT + file, 'utf8') : '';
  chk(!!r, `${file} 있음`); chk(ver(a, name) && ver(a, name) === ver(r, name), `${name} 앱 ${ver(a, name)} = 서버 ${ver(r, name)}`); }
process.exit(bad ? 1 : 0);
