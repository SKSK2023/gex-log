// 앱 HTML에서 시험용 스크립트를 뽑아 tests 폴더에 씀 (harness가 engine.js·ui.js를, 고위험·수급 시험이 i2n.js·i3.js를 읽음)
const fs = require('fs'), P = require('path'), APP = P.resolve(__dirname, '..', 'app');
const scripts = f => [...fs.readFileSync(P.join(APP, f), 'utf8').matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)].map(m => ({ attr: m[1], code: m[2] }));
const R = scripts('us_stock_monitor.html'), eng = R.find(s => /id="engine"/.test(s.attr)), ui = R.filter(s => !/id="engine"/.test(s.attr));
if (!eng || !ui.length) throw new Error('레이더 앱에서 engine/ui 스크립트를 찾지 못함');
fs.writeFileSync(P.join(__dirname, 'engine.js'), eng.code); fs.writeFileSync(P.join(__dirname, 'ui.js'), ui[0].code);
fs.writeFileSync(P.join(__dirname, 'i2n.js'), scripts('index2.html')[0].code); fs.writeFileSync(P.join(__dirname, 'i3.js'), scripts('index3.html')[0].code);
console.log('prepare ok');
