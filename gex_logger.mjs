// 매 거래일 장 마감 뒤 CBOE 지연 옵션체인으로 감마(GEX) 지표를 계산해 data/gex_log.json에 한 줄씩 추가합니다.
// GitHub Actions(.github/workflows/gex-log.yml)가 자동으로 실행합니다. Node 20 이상 (fetch 내장).
import fs from 'node:fs';

const SYMS = ['SPY', 'QQQ', '_SPX'];          // 기록할 기초자산
const FILE = 'data/gex_log.json';
const MAX_DAYS = 30;                         // 감마 전환점·벽 계산에 쓰는 만기 범위 (앱 기본값과 같음)
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
// NYSE 휴장일 (2025~2027). 이후 연도는 추가 필요
const HOL = new Set(['2025-01-01', '2025-01-09', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25',
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']);

export function nyDate(d = new Date()){
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(d).forEach(x => { p[x.type] = x.value; });
  return { date: `${p.year}-${p.month}-${p.day}`, wd: p.weekday, min: (+p.hour % 24) * 60 + +p.minute };
}
const bsGamma = (S0, K, T, iv, r = 0.04) => { if (!(T > 0 && iv > 0)) return 0; const v = iv * Math.sqrt(T), d1 = (Math.log(S0 / K) + (r + iv * iv / 2) * T) / v;
  return Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI) / (S0 * v); };

// CBOE 응답 하나로 지표 계산 (index3.html의 감마 탭과 같은 방식)
export function compute(sym, j, date, now = Date.now()){
  const d = j && j.data; if (!d || !Array.isArray(d.options)) throw new Error('옵션체인 형식이 다름');
  const S0 = +(d.current_price || d.close || d.prev_day_close); if (!(S0 > 0)) throw new Error('기초자산 가격 없음');
  const rows = []; let netAll = 0; const unit = S0 * S0 * 0.01 * 100;
  const b = sym.replace(/^_/, ''), std = root => root === b || root === b + 'W' || root === b + 'P', hasStd = d.options.some(o => { const m = /^([A-Z0-9_]+?)\d{6}[CP]\d{8}$/.exec(o.option || ''); return m && std(m[1]); });
  for (const o of d.options){ const m = /^([A-Z0-9_]+?)(\d{6})([CP])(\d{8})$/.exec(o.option || ''); if (!m || (hasStd && !std(m[1]))) continue;   // 표준 계약만
    const ex = Date.UTC(2000 + +m[2].slice(0, 2), +m[2].slice(2, 4) - 1, +m[2].slice(4, 6), 21), days = (ex - now) / 864e5; if (days < -0.1) continue;
    const K = +m[4] / 1000, oi = +o.open_interest || 0, iv = +o.iv || 0; if (!(oi > 0)) continue;
    const T = Math.max(days, 1 / 24) / 365, g = Number.isFinite(+o.gamma) && +o.gamma > 0 ? +o.gamma : bsGamma(S0, K, T, iv), call = m[3] === 'C';
    netAll += g * oi * unit * (call ? 1 : -1);
    if (days <= MAX_DAYS) rows.push({ K, call, oi, iv, T, g }); }
  if (!rows.length) throw new Error('30일 이내 계약 없음');
  let net = 0; const byK = new Map();
  for (const r of rows){ const v = r.g * r.oi * unit * (r.call ? 1 : -1); net += v; const b = byK.get(r.K) || { c: 0, p: 0 }; if (r.call) b.c += v; else b.p += v; byK.set(r.K, b); }
  const near = [...byK.keys()].filter(k => Math.abs(k / S0 - 1) <= 0.08);
  const callWall = near.reduce((a, k) => a === null || byK.get(k).c > byK.get(a).c ? k : a, null), putWall = near.reduce((a, k) => a === null || byK.get(k).p < byK.get(a).p ? k : a, null);
  let zero = null, prevX = null, prevV = null;
  for (let i = -40; i <= 40; i++){ const x = S0 * (1 + i * 0.0025), u = x * x * 0.01 * 100; let v = 0;
    for (const r of rows) v += bsGamma(x, r.K, r.T, r.iv) * r.oi * u * (r.call ? 1 : -1);
    if (prevV !== null && Math.sign(v) !== Math.sign(prevV)){ const z = prevX + (x - prevX) * (-prevV) / (v - prevV); if (zero === null || Math.abs(z - S0) < Math.abs(zero - S0)) zero = z; }
    prevX = x; prevV = v; }
  const r2 = x => x === null ? null : Math.round(x * 100) / 100;
  return { date, sym, S0: r2(S0), net30: Math.round(net), netAll: Math.round(netAll), zero30: r2(zero), callWall, putWall, n30: rows.length, ts: j.timestamp || null };
}

// CBOE 옵션체인: 직접(브라우저 헤더) → 막히면 앱의 Cloudflare 프록시(v2.1) 경유
const PROXY = 'https://stock-proxy.schoigatech.workers.dev/?url=';
const HDR = { 'User-Agent': UA, 'Accept': 'application/json, text/plain, */*', 'Referer': 'https://www.cboe.com/', 'Origin': 'https://www.cboe.com', 'Accept-Language': 'en-US,en;q=0.9' };
let viaProxy = false;
async function getChain(sym){
  const url = `https://cdn.cboe.com/api/global/delayed_quotes/options/${sym}.json`, tries = viaProxy ? [PROXY + encodeURIComponent(url)] : [url, PROXY + encodeURIComponent(url)];
  let lastErr = '';
  for (const u of tries){ try { const r = await fetch(u, { headers: HDR }); if (!r.ok){ lastErr = 'HTTP ' + r.status; continue; }
      const j = await r.json(); if (!j || !j.data) { lastErr = '응답 형식이 다름'; continue; }
      if (u.startsWith(PROXY) && !viaProxy){ viaProxy = true; console.log('CBOE 직접 접속이 막혀 프록시로 전환합니다'); }
      return j; } catch (e) { lastErr = e.message; } }
  throw new Error(lastErr);
}
async function main(){
  const { date, wd, min } = nyDate(), intraday = min < 16 * 60 + 20;   // 16:20 전(장중)에 돌리면 임시 기록 → 장 마감 뒤 자동 실행이 덮어씀
  if (wd === 'Sat' || wd === 'Sun' || HOL.has(date)){ console.log(`${date}: 휴장일이라 기록하지 않음`); return; }
  fs.mkdirSync('data', { recursive: true });
  const log = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : [];
  for (const sym of SYMS){
    const k = log.findIndex(r => r.date === date && r.sym === sym);
    if (k >= 0 && !log[k].intraday){ console.log(`${date} ${sym}: 이미 기록됨`); continue; }
    try { const rec = compute(sym, await getChain(sym), date); if (intraday) rec.intraday = true;
      if (k >= 0) log[k] = rec; else log.push(rec); console.log((intraday ? '[장중 임시] ' : '') + JSON.stringify(rec)); }
    catch (e) { console.error(`${date} ${sym}: 실패 — ${e.message}`); }
  }
  const got = log.filter(r => r.date === date).length;
  if (!got){ console.error(`❌ 실패: ${date} 감마를 하나도 기록하지 못했습니다 (CBOE·프록시 모두 실패)`); process.exitCode = 1; }
  log.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.sym < b.sym ? -1 : 1);
  fs.writeFileSync(FILE, JSON.stringify(log, null, 0).replace(/},{/g, '},\n{'));
}
if (process.argv[1] && process.argv[1].endsWith('gex_logger.mjs')) main();
