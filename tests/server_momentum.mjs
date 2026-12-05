// 가짜 데이터: (1) 종목마다 고정된 추세가 있는 "모멘텀 있음" 시장 → 통과해야 정상 (2) 추세 없는 시장 → 불통과여야 정상
import path from 'path'; import os from 'os'; import fsx from 'fs';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'); const tmp = fsx.mkdtempSync(path.join(os.tmpdir(), 'mom-')); fsx.mkdirSync(path.join(tmp, 'rules'));
fsx.copyFileSync(path.join(ROOT, 'momentum_study.mjs'), path.join(tmp, 'momentum_study.mjs')); fsx.copyFileSync(path.join(ROOT, 'rules/radar_engine.js'), path.join(tmp, 'rules/radar_engine.js')); process.chdir(tmp);
const { main } = await import(path.join(tmp, 'momentum_study.mjs')); let bad = 0;
import fs from 'fs';
function gen(withMom){ const N = 160, days = 2900, t0 = Math.floor(Date.UTC(2015, 9, 1) / 1000), syms = Array.from({ length: N }, (_, i) => 'S' + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26)));
  let seed = 11; const U = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, G = () => { let u = 0, v = 0; while (!u) u = U(); while (!v) v = U(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const ts = []; for (let k = 0, d = 0; k < days; d++){ const t = t0 + d * 86400, w = new Date(t * 1000).getUTCDay(); if (w === 0 || w === 6) continue; ts.push(t + 14.5 * 3600); k++; }
  const make = mu => { let p = 100; const c = ts.map(() => { const r = mu + 0.018 * G(); p *= Math.exp(r); return p; }); return { chart: { result: [{ timestamp: ts, indicators: { quote: [{ open: c, high: c.map(x => x * 1.01), low: c.map(x => x * 0.99), close: c, volume: c.map(() => 1e6) }], adjclose: [{ adjclose: c }] } }] } }; };
  const DATA = { SPY: make(0.0003) }; syms.forEach(s => { DATA[s] = make(withMom ? (U() - 0.5) * 0.002 : 0.0003); }); return { syms, DATA }; }
for (const withMom of [true, false]){ const { syms, DATA } = gen(withMom);
  const fakeFetch = async url => { if (/constituents\.csv/.test(url)) return { ok: true, text: async () => 'Symbol,Name\n' + syms.map(s => s + ',x').join('\n') };
    const m = decodeURIComponent(url).match(/chart\/([^?]+)\?/); const s = m && decodeURIComponent(m[1]); return DATA[s] ? { ok: true, json: async () => DATA[s] } : { ok: false, status: 404 }; };
  const r = await main({ fetch: fakeFetch, minN: 100 }); const M = r.res.mom12_1;
  const passAll = [1, 3, 6].every(h => M[h].pass), passNone = [1, 3, 6].every(h => !M[h].pass); if (withMom ? !passAll : !passNone){ bad++; console.log('Error 대조 시험 실패: ' + (withMom ? '모멘텀 있는 시장에서 통과해야 함' : '모멘텀 없는 시장에서 불통과여야 함')); }
  console.log(withMom ? '[모멘텀 있음]' : '[모멘텀 없음]', `months ${r.months} · ok ${r.ok}`, [1, 3, 6].map(h => `${h}m IC ${M[h].ic} t ${M[h].t} yr+ ${M[h].yearPos} top-all ${M[h].topNet} → ${M[h].pass ? '통과' : '불통과'}`).join(' | '), '| radar2', r.res.radar2 ? `1m IC ${r.res.radar2[1].ic}` : 'none'); }

process.exit(bad ? 1 : 0);
