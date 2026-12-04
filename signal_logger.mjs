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
  if (!fs.existsSync(file)) throw new Error(`${file} 파일이 없습니다 — 저장소 rules 폴더에 radar_engine.js · risk_rules.js (· swing_rules.js)를 올렸는지 확인하세요`);
  const ctx = vm.createContext({ console, Math, Date, JSON, Number, String, Array, Object, Map, Set, Intl, isFinite, parseFloat, parseInt });
  vm.runInContext(fs.readFileSync(file, 'utf8') + `\nthis.__API = (${exportsExpr});`, ctx); return ctx.__API; }
const R = load('rules/radar_engine.js', '{ deskEngine, radar2, corrSuite, stressFrom, etfFor, RULE_VER, TOP_US, UNIVERSE, R3_VER: typeof R3_VER !== "undefined" ? R3_VER : null, r3Prep: typeof r3Prep !== "undefined" ? r3Prep : null, r3Series: typeof r3Series !== "undefined" ? r3Series : null, r3Today: typeof r3Today !== "undefined" ? r3Today : null, r3Spear: typeof r3Spear !== "undefined" ? r3Spear : null, ML_VER: typeof ML_VER !== "undefined" ? ML_VER : null, mlSeries: typeof mlSeries !== "undefined" ? mlSeries : null, mlToday: typeof mlToday !== "undefined" ? mlToday : null, mlAUC: typeof mlAUC !== "undefined" ? mlAUC : null }');
// 레이더 3.1 메타러닝: 오늘 종가로 70종목의 20일 뒤 상승 확률을 예측해 기록 (앱과 같은 함수·설정)
function mlTodayRecs(data, today){ if (!R.mlToday) return [];
  const toChart = d => ({ t: d.t, o: d.o, h: d.h, l: d.l, c: d.c, v: d.v, ac: d.ac }), S = R.r3Prep(data.SPY), M = {};
  for (const s of R.TOP_US){ const d = data[s]; if (!d || d.date.at(-1) !== today || d.c.length < 400) continue; const e = data[R.etfFor(s)]; M[s] = R.mlSeries(toChart(d), S, e ? R.r3Prep(e) : null, toChart(data.SPY)); }
  const T = R.mlToday(M, S); if (!T) return []; return T.rows.map(r => ({ date: today, sym: r.s, ver: R.ML_VER, p: r4(r.p), pooled: r4(r.pooled), base: r4(T.base) })); }
function summarizeML(L){ const out = {};
  for (const r of L){ if (r.prov) continue; const V = out[r.ver] = out[r.ver] || { days: new Set(), sc: [] }; V.days.add(r.date); if (r.res && (r.res.y === 0 || r.res.y === 1)) V.sc.push(r); }
  for (const [ver, V] of Object.entries(out)){ const A = V.sc, Y = A.map(r => r.res.y), m = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const bs = m(A.map(r => (r.p - r.res.y) ** 2)), bb = m(A.map(r => (r.base - r.res.y) ** 2));
    out[ver] = { days: V.days.size, scored: A.length, scoredDays: new Set(A.map(r => r.date)).size, auc: A.length > 50 ? r4(R.mlAUC(A.map(r => r.p), Y)) : null, aucPooled: A.length > 50 ? r4(R.mlAUC(A.map(r => r.pooled), Y)) : null, bss: bs != null && bb > 0 ? r4(1 - bs / bb) : null, up: r4(m(Y)) }; }
  return out; }
// 레이더 3.0 실험판: 오늘 종가로 70종목의 상대 순위를 예측해 기록 (학습은 직전 최대 504거래일, 21일 비움 — 앱과 같은 함수)
function radar3Today(data, today){ if (!R.r3Today) return [];
  const S = R.r3Prep(data.SPY), M = {}; for (const s of R.TOP_US){ const d = data[s]; if (!d || d.date.at(-1) !== today || d.c.length < 400) continue; const P = R.r3Prep(d), e = data[R.etfFor(s)]; M[s] = { P, F: R.r3Series(P, S, e ? R.r3Prep(e) : null) }; }
  const T = R.r3Today(M, S); if (!T) return []; return T.rows.map(r => ({ date: today, sym: r.s, ver: R.R3_VER, score: r4(r.score), pct: r4(r.pct), n: T.rows.length })); }
function summarizeR3(L){ const out = {};
  for (const r of L){ if (r.prov) continue; const V = out[r.ver] = out[r.ver] || { days: new Set(), byD: {} }; V.days.add(r.date); if (r.res && fin(r.res.ex20)) (V.byD[r.date] = V.byD[r.date] || []).push(r); }
  for (const [ver, V] of Object.entries(out)){ const ds = Object.keys(V.byD).sort().filter(d => V.byD[d].length >= 20), ic = [], top = [];
    for (const d of ds){ const A = V.byD[d], v = R.r3Spear(A.map(r => r.score), A.map(r => r.res.ex20)); if (fin(v)) ic.push(v); const avg = A.reduce((a, r) => a + r.res.ex20, 0) / A.length, T = A.filter(r => r.pct >= 0.8); if (T.length) top.push(T.reduce((a, r) => a + r.res.ex20, 0) / T.length - avg); }
    const m = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    out[ver] = { days: V.days.size, scoredDays: ds.length, ic: r4(m(ic)), icPos: ic.length ? r4(ic.filter(v => v > 0).length / ic.length) : null, top20: r4(m(top)) }; }
  return out; }
const K = load('rules/risk_rules.js', '{ analyze, classify, plan, RISK_VER, UNI, CLS, pTouchUp, pTouchDn }');
// 스윙 규칙 (없으면 스윙 기록만 건너뜀)
const W = fs.existsSync('rules/swing_rules.js') ? load('rules/swing_rules.js', '{ prep, evalA, evalA2, evalB, evalBO, evalEP, simBNF, simQ, regimeAt, allowed, MEM, SECTORS, SWING_VER, isF }') : null;
const swingD = d => W.prep({ sym: d.sym, d: d.date.slice(), o: d.o.slice(), h: d.h.slice(), l: d.l.slice(), c: d.c.slice(), v: d.v.slice() });
function swingToday(data, today){   // 오늘 종가 기준 스윙 신호 (v1 네 전략 + v2)
  const SD = {}; for (const s of Object.keys(data)) SD[s] = swingD(data[s]);
  const M = SD.SPY, j = M.d.length - 1, reg = W.regimeAt(M, j), stocks = [...W.MEM.keys()].filter(s => SD[s] && SD[s].d.at(-1) === today);
  const v = stocks.map(s => SD[s].r63.at(-1)).filter(Number.isFinite).sort((a, b) => a - b), thr = v.length >= 30 ? v[Math.floor(v.length * 0.85)] : Infinity, out = [];
  for (const s of stocks){ const D = SD[s], t = D.c.length - 1, E = SD[W.MEM.get(s)] || null;
    for (const p of [W.evalA(D, t, E, M), W.evalA2(D, t, E, M), W.evalB(D, t, E, M), W.evalBO(D, t, thr), W.evalEP(D, t)].filter(Boolean))
      out.push({ date: today, sym: s, s: p.s, ver: W.SWING_VER, ok: W.allowed(p.s, reg, p.score), reg, score: p.score, c: r4(p.c), stop: r4(p.stop), t1: r4(p.t1), t2: r4(p.t2), trig: r4(p.trig) }); }
  return { out, SD };
}
function swingScore(rec, SD){   // 청산 규칙대로 끝났으면 채점 (비용 편도 0.1%, 같은 날·같은 비율 기준선)
  const D = SD[rec.sym]; if (!D) return false; const t = D.idx.get(rec.date); if (t == null) return false;
  const p = { s: rec.s, t, stop: rec.stop, t1: rec.t1, t2: rec.t2, trig: rec.trig };
  const z = rec.s === 'A' || rec.s === 'A2' || rec.s === 'B' ? W.simBNF(D, p) : W.simQ(D, p, rec.s === 'BO' ? 's10' : 's20', rec.s === 'BO' ? 0.03 : 0.05);
  if (!z){ if (t + 1 < D.c.length){ rec.res = { skip: true }; return true; } return false; }   // 다음 날 갭이 너무 커서 주문 취소 등
  if (z.nofill){ rec.res = { nofill: true }; return true; }
  if (z.open) return false;
  const evs = z.ex.map(x => ({ d: D.d[x.k], f: x.f, px: x.px, ph: x.ph })), gross = evs.reduce((a, x) => a + x.f * x.px, 0) / z.entry - 1, r = gross - 0.002, d0 = D.d[z.ei];
  let sb = 0, nb = 0; for (const x of [...W.MEM.keys()]){ const B = SD[x]; if (!B) continue; const a = B.idx.get(d0); if (a == null) continue; let v = 0, ok = true;
    for (const e of evs){ const k = B.idx.get(e.d); if (k == null){ ok = false; break; } v += e.f * (e.ph === 'open' ? B.o[k] : B.c[k]) / B.o[a]; } if (ok){ sb += v - 1; nb++; } }
  rec.res = { r: r4(r), ex: nb ? r4(r - sb / nb) : null, R: r4((z.entry - z.stop) / z.entry), d0, d1: evs.at(-1).d }; return true;
}
function summarizeSwing(L){
  const out = {}; for (const r of L){ if (r.prov) continue; const V = out[r.ver] = out[r.ver] || { days: new Set(), groups: {} }; V.days.add(r.date); const G = V.groups[r.s] = V.groups[r.s] || { n: 0, ok: 0, sc: [] };
    G.n++; if (r.ok){ G.ok++; if (r.res && Number.isFinite(r.res.r)) G.sc.push(r.res); } }
  for (const V of Object.values(out)){ V.days = V.days.size; for (const [k, G] of Object.entries(V.groups)){ const rr = G.sc.map(x => x.r), gp = rr.filter(x => x > 0).reduce((a, x) => a + x, 0), gl = -rr.filter(x => x < 0).reduce((a, x) => a + x, 0), ex = G.sc.map(x => x.ex).filter(Number.isFinite);
    V.groups[k] = { n: G.n, ok: G.ok, scored: G.sc.length, months: new Set(G.sc.map(x => x.d0.slice(0, 7))).size, mean: rr.length ? r4(rr.reduce((a, x) => a + x, 0) / rr.length) : null, ex: ex.length ? r4(ex.reduce((a, x) => a + x, 0) / ex.length) : null, pf: gl > 0 ? r4(gp / gl) : null, win: rr.length ? r4(rr.filter(x => x > 0).length / rr.length) : null }; } }
  return out;
}

export function nyNow(d = new Date()){
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(d).forEach(x => { p[x.type] = x.value; });
  return { date: `${p.year}-${p.month}-${p.day}`, wd: p.weekday, min: (+p.hour % 24) * 60 + +p.minute };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Yahoo가 GitHub 서버의 직접 접속을 막는 경우가 있어, 막히면 앱이 쓰는 Cloudflare 프록시를 거쳐 받음
const PROXY = 'https://stock-proxy.schoigatech.workers.dev/?url=';
let viaProxy = false;
// Yahoo 일봉 5년 (직접: query1 → query2, 막히면 프록시) — 레이더 3.0 학습용으로 2년에서 늘림
async function daily(sym, fetchFn = fetch){
  let lastErr = '';
  const urls = h => `https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5y&interval=1d`;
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
    up: P.up, entry: r4(P.entry), stop: r4(P.stop), t2: r4(P.t2), pT2: r4(P.pT2),
    // 앱의 확률 보정 검사와 같은 예측 확률 (60일 변동성, 20거래일 안에 +20% · -10% 도달) → 앞으로의 실제 결과로 보정 검증
    pU: fin(A.vol60[i]) ? r4(K.pTouchUp(d.c[i], 1.2 * d.c[i], A.vol60[i], H / 252)) : null, pD: fin(A.vol60[i]) ? r4(K.pTouchDn(d.c[i], 0.9 * d.c[i], A.vol60[i], H / 252)) : null };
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
  if (kind === 'radar'){ const fh = firstHit(d, i, rec.entry, rec.mode, rec.t1, rec.stop), lo = Math.min(...d.l.slice(i + 1, i + H + 1)), hi = Math.max(...d.h.slice(i + 1, i + H + 1));
    rec.res = { f5: r4(f5), f20: r4(f20), ex20: r4(f20 - spy20), entered: fh.entered, hit: fh.hit, mae: r4(lo / d.c[i] - 1), mfe: r4(hi / d.c[i] - 1) }; }
  else { let h2 = 0; for (let k = i + 1; k <= i + H; k++){ const r = A[k] / A[i] - 1; if (r >= 0.2){ h2 = 1; break; } if (r <= -0.1){ h2 = -1; break; } }
    const fh = firstHit(d, i, rec.entry, rec.up ? 'now' : 'confirm', rec.t2, rec.stop);
    let tu = 0, td = 0; for (let k = i + 1; k <= i + H; k++){ if (d.h[k] >= 1.2 * d.c[i]) tu = 1; if (d.l[k] <= 0.9 * d.c[i]) td = 1; }   // 장중 고저가로 각각 도달했는지
    rec.res = { f20: r4(f20), ex20: r4(f20 - spy20), h2010: h2, planIn: fh.entered, plan: fh.hit, tu, td }; }
  return true;
}

// ---------- 성적표 ----------
export function summarize(all){
  const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null, out = { updated: new Date().toISOString(), radar: {}, risk: {} };
  for (const kind of ['radar', 'risk']){ const key = kind === 'radar' ? 'stance' : 'cls', byVer = {};
    for (const r of all[kind]){ if (r.prov) continue; const v = byVer[r.ver] = byVer[r.ver] || { days: new Set(), groups: {} }; v.days.add(r.date);
      for (const g of [r[key], '전체']){ const G = v.groups[g] = v.groups[g] || { n: 0, sc: [] }; G.n++; if (r.res) G.sc.push(r.res); } }
    for (const [ver, v] of Object.entries(byVer)){ const o = out[kind][ver] = { days: v.days.size, groups: {} };
      for (const [g, G] of Object.entries(v.groups)){ const s = G.sc, f = k => r4(mean(s.map(x => x[k]).filter(fin)));
        o.groups[g] = kind === 'radar'
          ? { n: G.n, scored: s.length, f20: f('f20'), ex20: f('ex20'), entered: s.filter(x => x.entered).length, up: s.filter(x => x.entered && x.hit === 1).length, dn: s.filter(x => x.entered && x.hit === -1).length }
          : { n: G.n, scored: s.length, f20: f('f20'), ex20: f('ex20'), up2010: s.filter(x => x.h2010 === 1).length, dn2010: s.filter(x => x.h2010 === -1).length,
              planIn: s.filter(x => x.planIn).length, planUp: s.filter(x => x.planIn && x.plan === 1).length, planDn: s.filter(x => x.planIn && x.plan === -1).length }; } } }
  // 고위험 확률 보정 (실전): 예측 확률 pU·pD와 실제 도달의 브라이어 점수·기술점수
  for (const [ver, o] of Object.entries(out.risk)){ const S2 = all.risk.filter(r => r.ver === ver && !r.prov && r.res && fin(r.pU) && fin(r.pD) && (r.res.tu === 0 || r.res.tu === 1));
    if (!S2.length){ o.cal = null; continue; } const cal = (pk, yk) => { const y = S2.map(r => r.res[yk]), p = S2.map(r => r[pk]), yb = mean(y), bs = mean(p.map((v, i) => (v - y[i]) ** 2));
      return { pred: r4(mean(p)), real: r4(yb), bs: r4(bs), bss: yb > 0 && yb < 1 ? r4(1 - bs / (yb * (1 - yb))) : null }; };
    o.cal = { n: S2.length, days: new Set(S2.map(r => r.date)).size, up: cal('pU', 'tu'), dn: cal('pD', 'td') }; }
  // 레이더 순위 검증: 채점된 날짜마다 종합 점수(T) 순위와 20일 수익 순위의 상관, 상위 5종목 − 전체
  const rk = a => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = new Array(a.length); o.forEach(([, i], k) => { r[i] = k; }); return r; };
  const cor = (x, y) => { const n = x.length, mx = x.reduce((a, v) => a + v, 0) / n, my = y.reduce((a, v) => a + v, 0) / n; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++){ sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; } return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN; };
  for (const [ver, o] of Object.entries(out.radar)){ const byD = {}; all.radar.filter(r => r.ver === ver && !r.prov && r.res && fin(r.res.f20) && fin(r.T)).forEach(r => { (byD[r.date] = byD[r.date] || []).push(r); });
    const ics = [], tops = []; for (const L of Object.values(byD)){ if (L.length < 20) continue; const T = L.map(r => r.T), F = L.map(r => r.res.f20), ic = cor(rk(T), rk(F)); if (fin(ic)) ics.push(ic);
      const avg = F.reduce((a, v) => a + v, 0) / F.length; tops.push(L.slice().sort((a, b) => b.T - a.T).slice(0, 5).reduce((a, r) => a + r.res.f20, 0) / 5 - avg); }
    o.rank = ics.length ? { dates: ics.length, ic: r4(ics.reduce((a, v) => a + v, 0) / ics.length), icPos: r4(ics.filter(v => v > 0).length / ics.length), top5: r4(tops.reduce((a, v) => a + v, 0) / tops.length) } : null; }
  return out;
}

// ---------- 실행 ----------
const monthFile = (kind, ym) => `${DIR}/${kind}-${ym}.json`;
const SHA = (process.env.GITHUB_SHA || '').slice(0, 7);
const readJ = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
const writeJ = (f, a) => fs.writeFileSync(f, '[\n' + a.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
export async function main(opt = {}){
  const now = opt.now || nyNow(), fetchFn = opt.fetch || fetch, today = now.date;
  if (now.wd === 'Sat' || now.wd === 'Sun' || HOL.has(today)){ console.log(`${today}: 휴장일 — 기록 없음`); return; }
  if (now.min < 16 * 60 + 20 && !opt.force){ console.log(`${today}: 장 마감(16:20 ET) 전이라 기록하지 않음 (판단은 종가 기준)`); return; }
  fs.mkdirSync(DIR, { recursive: true });
  const radarSyms = R.TOP_US, etfs = R.UNIVERSE.map(u => u[0]), riskSyms = K.UNI;
  const swingSyms = W ? [...W.SECTORS.map(x => x[0]), ...W.MEM.keys()] : [];
  const need = [...new Set(['SPY', ...etfs, ...radarSyms.map(R.etfFor), ...radarSyms, ...riskSyms, ...swingSyms])], data = {}, fail = [];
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
  const prov = now.min < 16 * 60 + 20;   // --force로 장 마감 전에 돌린 시험 기록 → 잠정 (그날 장 마감 뒤 자동 실행이 덮어씀)
  const add = (kind, recs) => { const f = monthFile(kind, ym), L = readJ(f).filter(r => r.date !== today); recs.forEach(r => { r.sha = SHA || undefined; if (prov) r.prov = true; }); writeJ(f, L.concat(recs)); return recs.length; };
  const nR = add('radar', radarSyms.map(s => { try { return data[s] && data[s].date.at(-1) === today ? radarRecord(s, data, stressRes, today) : null; } catch (e) { return null; } }).filter(Boolean));
  const nK = add('risk', riskSyms.map(s => { try { return data[s] && data[s].date.at(-1) === today ? riskRecord(s, data[s], today) : null; } catch (e) { return null; } }).filter(Boolean));
  let SW = null, nW = 0; if (W){ try { SW = swingToday(data, today); nW = add('swing', SW.out); } catch (e) { console.error('스윙 기록 실패: ' + e.message); } }
  let n3 = 0; try { n3 = add('radar3', radar3Today(data, today)); } catch (e) { console.error('레이더 3.0 기록 실패: ' + e.message); }
  let nM = 0; try { nM = add('ml', mlTodayRecs(data, today)); } catch (e) { console.error('메타러닝 기록 실패: ' + e.message); }
  console.log(`오늘 기록: 레이더 ${nR}건 · 고위험 ${nK}건 · 스윙 ${nW}건 · 레이더3.0 ${n3}건 · 메타러닝 ${nM}건`);
  // 채점: 종류별로 최근 3개월 파일만 (20거래일은 두 달을 넘지 않음) — 이름순 정렬이라 종류를 섞어 자르면 한쪽 파일이 빠짐
  const files = fs.readdirSync(DIR).filter(f => /^(radar|risk)-\d{4}-\d{2}\.json$/.test(f)).sort();
  const recent = new Set(['radar', 'risk'].flatMap(k => files.filter(f => f.startsWith(k + '-')).slice(-3))); let nS = 0;
  for (const f of files){ if (!recent.has(f)) continue; const kind = f.startsWith('radar') ? 'radar' : 'risk', L = readJ(`${DIR}/${f}`); let ch = false;
    for (const r of L) if (!r.res && !r.prov && score(r, data, kind)){ ch = true; nS++; }
    if (ch) writeJ(`${DIR}/${f}`, L); }
  let nWs = 0; const swFiles = fs.readdirSync(DIR).filter(f => /^swing-\d{4}-\d{2}\.json$/.test(f)).sort();
  if (SW) for (const f of swFiles.slice(-5)){ const L = readJ(`${DIR}/${f}`); let ch = false; for (const r of L) if (!r.res && !r.prov && swingScore(r, SW.SD)){ ch = true; nWs++; } if (ch) writeJ(`${DIR}/${f}`, L); }
  // 레이더 3.0 채점: 20거래일 뒤 SPY 대비 초과수익
  let n3s = 0; const r3Files = fs.readdirSync(DIR).filter(f => /^radar3-\d{4}-\d{2}\.json$/.test(f)).sort();
  for (const f of r3Files.slice(-3)){ const L = readJ(`${DIR}/${f}`); let ch = false;
    for (const r of L){ if (r.res || r.prov) continue; const d = data[r.sym], spy = data.SPY; if (!d || !spy) continue; const i = d.date.indexOf(r.date), j = spy.date.indexOf(r.date);
      if (i < 0 || j < 0 || i + H >= d.ac.length || j + H >= spy.ac.length) continue; r.res = { ex20: r4((d.ac[i + H] / d.ac[i] - 1) - (spy.ac[j + H] / spy.ac[j] - 1)) }; ch = true; n3s++; }
    if (ch) writeJ(`${DIR}/${f}`, L); }
  // 메타러닝 채점: 20거래일 뒤 올랐으면 1, 아니면 0 (수정주가)
  let nMs = 0; const mlFiles = fs.readdirSync(DIR).filter(f => /^ml-\d{4}-\d{2}\.json$/.test(f)).sort();
  for (const f of mlFiles.slice(-3)){ const L = readJ(`${DIR}/${f}`); let ch = false;
    for (const r of L){ if (r.res || r.prov) continue; const d = data[r.sym]; if (!d) continue; const i = d.date.indexOf(r.date); if (i < 0 || i + H >= d.ac.length) continue; r.res = { y: d.ac[i + H] > d.ac[i] ? 1 : 0 }; ch = true; nMs++; }
    if (ch) writeJ(`${DIR}/${f}`, L); }
  console.log(`새로 채점: ${nS}건 · 스윙 ${nWs}건 · 레이더3.0 ${n3s}건 · 메타러닝 ${nMs}건`);
  const all = { radar: [], risk: [] }; for (const f of files) all[f.startsWith('radar') ? 'radar' : 'risk'].push(...readJ(`${DIR}/${f}`));
  const sum = summarize(all); sum.swing = summarizeSwing(swFiles.flatMap(f => readJ(`${DIR}/${f}`))); if (R.r3Spear) sum.radar3 = summarizeR3(r3Files.flatMap(f => readJ(`${DIR}/${f}`))); if (R.mlAUC) sum.ml = summarizeML(mlFiles.flatMap(f => readJ(`${DIR}/${f}`)));
  fs.writeFileSync(`${DIR}/summary.json`, JSON.stringify(sum));
  console.log('성적표 갱신 완료');
}
if (process.argv[1] && process.argv[1].endsWith('signal_logger.mjs')) main({ force: process.argv.includes('--force') }).catch(e => { console.error('❌ 실패: ' + e.message); process.exit(1); });
