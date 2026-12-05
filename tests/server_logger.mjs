// 서버 기록 스크립트(signal_logger.mjs) 모의 실행: 가짜 시세로 하루 기록 → 30거래일 전 기록 채점 → 주말·장중 실행은 기록하지 않음
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import os from 'os';
const require = createRequire(import.meta.url), { yahooJSON } = require('./harness.js'), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'siglog-')); fs.mkdirSync(path.join(tmp, 'rules'));
for (const f of ['signal_logger.mjs', 'rules/radar_engine.js', 'rules/risk_rules.js', 'rules/swing_rules.js']) fs.copyFileSync(path.join(ROOT, f), path.join(tmp, f));
process.chdir(tmp); const { main } = await import(path.join(tmp, 'signal_logger.mjs'));
const fakeFetch = async url => { const m = decodeURIComponent(url).match(/chart\/([^?]+)\?/); if (!m) return { ok: false, status: 404 }; const sym = decodeURIComponent(m[1]); return { ok: true, json: async () => yahooJSON(sym.replace(/[^A-Z]/g, '') || 'X', '2y', '1d') }; };
const spy = yahooJSON('SPY', '2y', '1d').chart.result[0], dts = spy.timestamp.map(t => new Date(Math.floor(t / 86400) * 86400 * 1000).toISOString().slice(0, 10)), last = dts.at(-1), old = dts[dts.length - 30];
let bad = 0; const chk = (ok, msg) => { console.log((ok ? 'ok  ' : 'Error ') + msg); if (!ok) bad++; };
await main({ now: { date: last, wd: 'Mon', min: 17 * 60 }, fetch: fakeFetch });
const files = fs.readdirSync('data/signals'), R = JSON.parse(fs.readFileSync('data/signals/' + files.find(f => f.startsWith('radar-'))));
chk(R.length >= 60 && R.every(r => r.date === last && r.sym && r.stance), `레이더 기록 ${R.length}건`);
chk(files.some(f => f.startsWith('risk-')), '고위험 기록 파일');
const ym = old.slice(0, 7); fs.writeFileSync(`data/signals/radar-${ym}.json`, JSON.stringify(R.map(r => Object.assign({}, r, { date: old }))));
await main({ now: { date: last, wd: 'Mon', min: 17 * 60 }, fetch: fakeFetch });
const S = JSON.parse(fs.readFileSync('data/signals/summary.json')); chk(S && S.radar, 'summary.json 채점 결과');
const before = fs.readdirSync('data/signals').length; await main({ now: { date: last, wd: 'Sat', min: 17 * 60 }, fetch: fakeFetch }); chk(fs.readdirSync('data/signals').length === before, '주말 실행은 새 파일 없음');
process.exit(bad ? 1 : 0);
