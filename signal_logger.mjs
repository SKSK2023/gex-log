// 매 거래일 장 마감 뒤: 레이더(70종목)·고위험(100종목) 판단을 앱과 같은 규칙으로 계산해 저장하고,
// 20거래일이 지난 기록은 실제 결과로 채점한 뒤 성적표(summary.json)를 만듭니다.
// GitHub Actions(.github/workflows/signal-log.yml)가 자동 실행. Node 20 이상.
import fs from 'node:fs';
import vm from 'node:vm';

const DIR = 'data/signals', H = 20;
const FILTER_ON = false;   // 시장 위험 필터: 2026-11-28 일괄 검증에서 효과 없음 → 꺼짐 (앱 기본값과 같음)
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const HOL = new Set(['2025-01-01', '2025-01-09', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25',
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']);

// 앱 규칙을 각자 독립된 공간에서 불러옴 (두 앱의 함수 이름이 겹치므로)
function load(file, exportsExpr){
  if (!fs.existsSync(file)) throw new Error(`${file} 파일이 없습니다 — 저장소에 rules 폴더와 그 안의 두 파일을 올렸는지 확인하세요`);
  const ctx = vm.createContext({ console, Math, Date, JSON, Number, String, Array, Object, Map, Set, Intl, isFinite, parseFloat, parseInt });
  vm.runInContext(fs.readFileSync(file, 'utf8') + `\nthis.__API = (${exportsExpr});`, ctx); return ctx.__API; }
const R = load('rules/radar_engine.js', '{ deskEngine, radar2, corrSuite, stressFrom, etfFor, RULE_VER, TOP_US, UNIVERSE }');
const K = load('rules/risk_rules.js', '{ analyze, classify, plan, RISK_VER, UNI, CLS }');

export function nyNow(d = new Date()){
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(d).forEach(x => { p[x.type] = x.value; });
  return { date: `${p.year}-${p.month}-${p.day}`, wd: p.weekday, min: (+p.hour % 24) * 60 + +p.minute };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Yahoo가 GitHub 서버의 직접 접속을 막는 경우가 있어, 막히면 앱이 쓰는 Cloudflare 프록시를 거쳐 받음
const PROXY = 'https://stock-proxy.schoigatech.workers.dev/?url=';
let viaProxy = false;
// Yahoo 일봉 2년 (직접: query1 → query2, 막히면 프록시)
async function daily(sym, fetchFn = fetch){
  let lastErr = '';
  const urls = h => `https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=2y&interval=1d`;
  const tries = viaProxy ? [PROXY + encodeURIComponent(urls('query1'))] : [urls('query1'), urls('query2'), PROXY + encodeURIComponent(urls('query1'))];
  for (const url of tries){
    try { const r = await fetchFn(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' } });
      if (!r.ok){ lastErr = 'HTTP ' + r.status; continue; }
      const j = await r.json(), res = j && j.chart && j.chart.result && j.chart.result[0]; if (!res || !res.timestamp) throw new Error('데이터 없음');
      const q = res.indicators.quote[0], adj = res.indicators.adjclose && res.indicators.adjclose[0] && res.indicators.adjclose[0].adjclose;
      const d = { sym, t: [], date: [], o: [], h: [], l: [], c: [], v: [], ac: [] };
      res.timestamp.forEach((ts, i) => { const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i]; if (![o, h, l, c].every(Number.isFinite) || c <= 0) return;
        const day = Math.floor(ts / 86400) * 86400, ds = new Date(day * 1000).toISOString().slice(0, 10);
        if (d.t.length && d.t[d.t.length - 1] === day){ d.c[d.c.length - 1] = c; return; }
        d.t.push(day); d.date.push(ds); d.o.push(o); d.h.push(h); d.l.push(l); d.c.push(c); d.v.push(Number.isFinite(q.volume[i]) ? q.volume[i] : 0);
        d.ac.push(adj && Number.isFinite(adj[i]) && adj[i] > 0 ? adj[i] : c); });
      if (url.startsWith(PROXY) && !viaProxy){ viaProxy = true; console.log('Yahoo 직접 접속이 막혀 프록시로 전환합니다'); }
      return d; }
    catch (e) { lastErr = e.message; }
  }
  throw new Error(lastErr);
}
const fin = x => Number.isFinite(x), r4 = x => fin(x) ? Math.round(x * 1e4) / 1e4 : null;

// ---------- 오늘의 판단 계산 ----------
export function radarRecord(sym, data, stressRes, date){
  const d = data[sym]; if (!d || d.c.length < 130) return null;
  const r2 = R.radar2(d, sym), etf = R.etfFor(sym), D = {};
  for (const x of [sym, 'SPY', etf]) if (data[x] && data[x].c.length >= 150) D[x] = { t: data[x].t, c: data[x].c };
  const k = R.deskEngine({ d, dr: null, wr: null, r2, corr: R.corrSuite({ sym, etf, D, watch: [], stressRes }), bt: null, filterOn: FILTER_ON });
  if (!k || k.err) return null;
  const sc = nm => { const c = k.comps.find(x => x.name === nm); return c && fin(c.s) ? r4(c.s) : null; };
  return { date, sym, ver: R.RULE_VER, stance: k.stance, T: r4(k.T), r2: r2 && fin(r2.finalScore) ? r2.finalScore : null, px: r4(k.px),
    mode: k.plan.mode, entry: r4(k.plan.entry), stop: r4(k.plan.stop), t1: r4(k.plan.t1), lt: sc('장기 추세'), mt: sc('중기 추세'), rev: sc('단기 반전'), cr: sc('상관 리스크'), filterOn: FILTER_ON };
}
export function riskRecord(sym, d, date){
  if (!d || d.c.length < 80) return null;
  const A = K.analyze(d), i = d.c.length - 1, cls = K.classify(A, i), P = K.plan(A, i);
  return { date, sym, ver: K.RISK_VER, cls, c: r4(d.c[i]), r20: r4(A.r20[i]), r60: r4(A.r60[i]), s60: r4(A.vol60[i]), vr: r4(A.vr[i]), rsi: r4(A.rsi[i]),
    up: P.up, entry: r4(P.entry), stop: r4(P.stop), t2: r4(P.t2), pT2: r4(P.pT2) };
}

// ---------- 20거래일 뒤 채점 ----------
function firstHit(d, i, entry, mode, tgt, stop){   // 진입 조건이 충족된 뒤 목표·손절 중 먼저 닿은 쪽 (종가 기준)
  let entered = mode === 'now', hit = 0;
  for (let k = i + 1; k <= i + H; k++){ const c = d.c[k];
    if (!entered){ entered = mode === 'pullback' ? (d.l[k] <= entry || c <= entry) : c > entry; if (!entered) continue; }
    if (c >= tgt){ hit = 1; break; } if (c <= stop){ hit = -1; break; } }
  return { entered, hit };
}
export function score(rec, data, kind){
  const d = data[rec.sym], spy = data.SPY; if (!d || !spy) return false;
  const i = d.date.indexOf(rec.date), j = spy.date.indexOf(rec.date); if (i < 0 || i + H >= d.c.length) return false;
  const A = d.ac, f20 = A[i + H] / A[i] - 1, f5 = A[i + 5] / A[i] - 1, spy20 = j >= 0 && j + H < spy.ac.length ? spy.ac[j + H] / spy.ac[j] - 1 : NaN;
  if (kind === 'radar'){ const fh = firstHit(d, i, rec.entry, rec.mode, rec.t1, rec.stop); rec.res = { f5: r4(f5), f20: r4(f20), ex20: r4(f20 - spy20), entered: fh.entered, hit: fh.hit }; }
  else { let h2 = 0; for (let k = i + 1; k <= i + H; k++){ const r = A[k] / A[i] - 1; if (r >= 0.2){ h2 = 1; break; } if (r <= -0.1){ h2 = -1; break; } }
    const fh = firstHit(d, i, rec.entry, rec.up ? 'now' : 'confirm', rec.t2, rec.stop);
    rec.res = { f20: r4(f20), ex20: r4(f20 - spy20), h2010: h2, planIn: fh.entered, plan: fh.hit }; }
  return true;
}

// ---------- 성적표 ----------
export function summarize(all){
  const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null, out = { updated: new Date().toISOString(), radar: {}, risk: {} };
  for (const kind of ['radar', 'risk']){ const key = kind === 'radar' ? 'stance' : 'cls', byVer = {};
    for (const r of all[kind]){ const v = byVer[r.ver] = byVer[r.ver] || { days: new Set(), groups: {} }; v.days.add(r.date);
      for (const g of [r[key], '전체']){ const G = v.groups[g] = v.groups[g] || { n: 0, sc: [] }; G.n++; if (r.res) G.sc.push(r.res); } }
    for (const [ver, v] of Object.entries(byVer)){ const o = out[kind][ver] = { days: v.days.size, groups: {} };
      for (const [g, G] of Object.entries(v.groups)){ const s = G.sc, f = k => r4(mean(s.map(x => x[k]).filter(fin)));
        o.groups[g] = kind === 'radar'
          ? { n: G.n, scored: s.length, f20: f('f20'), ex20: f('ex20'), entered: s.filter(x => x.entered).length, up: s.filter(x => x.entered && x.hit === 1).length, dn: s.filter(x => x.entered && x.hit === -1).length }
          : { n: G.n, scored: s.length, f20: f('f20'), ex20: f('ex20'), up2010: s.filter(x => x.h2010 === 1).length, dn2010: s.filter(x => x.h2010 === -1).length,
              planIn: s.filter(x => x.planIn).length, planUp: s.filter(x => x.planIn && x.plan === 1).length, planDn: s.filter(x => x.planIn && x.plan === -1).length }; } } }
  return out;
}

// ---------- 실행 ----------
const monthFile = (kind, ym) => `${DIR}/${kind}-${ym}.json`;
const readJ = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
const writeJ = (f, a) => fs.writeFileSync(f, '[\n' + a.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
export async function main(opt = {}){
  const now = opt.now || nyNow(), fetchFn = opt.fetch || fetch, today = now.date;
  if (now.wd === 'Sat' || now.wd === 'Sun' || HOL.has(today)){ console.log(`${today}: 휴장일 — 기록 없음`); return; }
  if (now.min < 16 * 60 + 20 && !opt.force){ console.log(`${today}: 장 마감(16:20 ET) 전이라 기록하지 않음 (판단은 종가 기준)`); return; }
  fs.mkdirSync(DIR, { recursive: true });
  const radarSyms = R.TOP_US, etfs = R.UNIVERSE.map(u => u[0]), riskSyms = K.UNI;
  const need = [...new Set(['SPY', ...etfs, ...radarSyms.map(R.etfFor), ...radarSyms, ...riskSyms])], data = {}, fail = [];
  try { data.SPY = await daily('SPY', fetchFn); } catch (e) { throw new Error(`SPY 데이터를 받지 못했습니다 (직접·프록시 모두 실패: ${e.message})`); }
  console.log(`접속 방식: ${viaProxy ? 'Cloudflare 프록시' : 'Yahoo 직접'}`);
  need.splice(need.indexOf('SPY'), 1);
  for (let k = 0; k < need.length; k += 4){ await Promise.all(need.slice(k, k + 4).map(async s => { try { data[s] = await daily(s, fetchFn); } catch (e) { fail.push(s); } })); if (!opt.fetch) await sleep(250); }
  console.log(`가격 ${Object.keys(data).length}/${need.length + 1}종목${fail.length ? ' · 실패: ' + fail.join(',') : ''}`);
  if (!data.SPY) throw new Error('SPY 데이터를 받지 못했습니다 (Yahoo 접속 차단 가능성)');
  if (data.SPY.date[data.SPY.date.length - 1] !== today){ console.log(`SPY 마지막 날짜 ${data.SPY.date.at(-1)} ≠ 오늘 ${today} — 오늘 데이터가 아직 없어 기록하지 않음`); return; }
  const DU = {}; for (const x of etfs) if (data[x] && data[x].c.length >= 150) DU[x] = { t: data[x].t, c: data[x].c };
  const stressRes = R.stressFrom(DU, etfs), ym = today.slice(0, 7);
  // 오늘 기록 (같은 날 다시 돌리면 덮어씀)
  const add = (kind, recs) => { const f = monthFile(kind, ym), L = readJ(f).filter(r => r.date !== today); writeJ(f, L.concat(recs)); return recs.length; };
  const nR = add('radar', radarSyms.map(s => { try { return data[s] && data[s].date.at(-1) === today ? radarRecord(s, data, stressRes, today) : null; } catch (e) { return null; } }).filter(Boolean));
  const nK = add('risk', riskSyms.map(s => { try { return data[s] && data[s].date.at(-1) === today ? riskRecord(s, data[s], today) : null; } catch (e) { return null; } }).filter(Boolean));
  console.log(`오늘 기록: 레이더 ${nR}건 · 고위험 ${nK}건`);
  // 채점: 최근 3개월 파일만 (20거래일은 두 달을 넘지 않음)
  const files = fs.readdirSync(DIR).filter(f => /^(radar|risk)-\d{4}-\d{2}\.json$/.test(f)).sort(), recent = new Set(files.slice(-6)); let nS = 0;
  for (const f of files){ if (!recent.has(f)) continue; const kind = f.startsWith('radar') ? 'radar' : 'risk', L = readJ(`${DIR}/${f}`); let ch = false;
    for (const r of L) if (!r.res && score(r, data, kind)){ ch = true; nS++; }
    if (ch) writeJ(`${DIR}/${f}`, L); }
  console.log(`새로 채점: ${nS}건`);
  const all = { radar: [], risk: [] }; for (const f of files) all[f.startsWith('radar') ? 'radar' : 'risk'].push(...readJ(`${DIR}/${f}`));
  fs.writeFileSync(`${DIR}/summary.json`, JSON.stringify(summarize(all)));
  console.log('성적표 갱신 완료');
}
if (process.argv[1] && process.argv[1].endsWith('signal_logger.mjs')) main({ force: process.argv.includes('--force') }).catch(e => { console.error('❌ 실패: ' + e.message); process.exit(1); });
