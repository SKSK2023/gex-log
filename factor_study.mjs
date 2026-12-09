// 밸류·퀄리티 팩터 연구 (S&P 500 시점별 구성 · 매달 순위 → 1·3·6개월 뒤 수익) — fundamentals.mjs 다음에 실행. Node 20 이상.
// 미리 고정한 설계 (2026-12-07, 결과를 보기 전):
//   종목: 매달의 실제 S&P 500 구성 (위키백과 편입·편출 기록으로 복원)
//   재무: 그 달 말일보다 "먼저 공시된" 가장 최근 연간 보고서(10-K) · 회계연도 끝이 18개월 넘게 지난 자료는 쓰지 않음
//   시가총액 = 보고서의 발행 주식 수(이후 주식 분할 반영) × 그 달 말일 종가
//   신호: ① 밸류 = 이익수익률(E/P)·장부가/시총(B/P)·매출/시총(S/P)의 순위 평균  ② 퀄리티 = 매출총이익/총자산(GP/A)·ROE·낮은 부채비율의 순위 평균
//         ③ GP/A 단독  ④ 밸류+퀄리티 순위 평균   (각 항목은 그 달 종목들 사이의 백분위 순위, 2개 이상 있을 때만)
//   평가·합격 기준: 모멘텀 연구와 같음 — IC > 0 · t > 2(Newey-West) · 해마다 IC 플러스 60% 이상 · 상위 10% − 전체가 비용 0.2% 뒤 플러스
import fs from 'fs';

export const FAC_VER = '1.0 (2026-12-07)';
const OUT = 'data/fundamentals', fin = x => Number.isFinite(x), r4 = x => fin(x) ? Math.round(x * 1e4) / 1e4 : null;

function rankArr(a){ const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = new Array(a.length); for (let k = 0; k < o.length;){ let e = k; while (e + 1 < o.length && o[e + 1][0] === o[k][0]) e++; for (let q = k; q <= e; q++) r[o[q][1]] = (k + e) / 2; k = e + 1; } return r; }
function spearman(x, y){ const n = x.length; if (n < 20) return NaN; const rx = rankArr(x), ry = rankArr(y), mx = (n - 1) / 2; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++){ sxy += (rx[i] - mx) * (ry[i] - mx); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - mx) ** 2; } return sxy / Math.sqrt(sxx * syy); }
function nwT(a, lag){ const n = a.length; if (n < 12) return NaN; const m = a.reduce((s, v) => s + v, 0) / n, e = a.map(v => v - m); let s = e.reduce((t, v) => t + v * v, 0) / n;
  for (let L = 1; L <= lag; L++){ let c = 0; for (let i = L; i < n; i++) c += e[i] * e[i - L]; s += 2 * (1 - L / (lag + 1)) * c / n; } return s > 0 ? m / Math.sqrt(s / n) : NaN; }
// 백분위 순위(0~1) — 값이 없는 종목은 null
const pctRank = vals => { const ix = vals.map((v, i) => [v, i]).filter(q => fin(q[0])), r = rankArr(ix.map(q => q[0])), out = new Array(vals.length).fill(null); ix.forEach((q, j) => { out[q[1]] = ix.length > 1 ? r[j] / (ix.length - 1) : 0.5; }); return out; };
const avgRanks = (lists, need = 2) => lists[0].map((_, i) => { const v = lists.map(L => L[i]).filter(fin); return v.length >= need ? v.reduce((a, b) => a + b, 0) / v.length : null; });

// 그 날짜에 알 수 있었던 최신 연간 보고서
export function asOf(rec, date){ let best = null; for (const r of rec){ if (r.filed < date) best = r; } if (!best) return null; if ((Date.parse(date) - Date.parse(best.end)) / 864e5 > 548) return null; return best; }
// 보고서 주식 수를 오늘 기준 주식 수로 (보고서 날짜 이후의 분할을 모두 곱함 — Yahoo 종가가 오늘 기준으로 분할 조정돼 있으므로)
export function sharesNow(r, splits){ if (!fin(r.sh) || !(r.sh > 0)) return NaN; const from = r.shDate || r.filed; let f = 1; for (const s of splits || []) if (s.date > from) f *= s.ratio; return r.sh * f; }

export function factorStudy(D, spy, H, memberFn){
  const me = []; for (let i = 0; i < spy.date.length; i++){ const nx = spy.date[i + 1]; if (!nx || nx.slice(0, 7) !== spy.date[i].slice(0, 7)) me.push(spy.date[i]); }
  const cur = new Date().toISOString().slice(0, 7); if (me.length && me[me.length - 1].slice(0, 7) === cur) me.pop();
  const syms = Object.keys(D).filter(s => H[s]), P = {}, C = {};
  for (const s of syms){ const d = D[s], ix = new Map(d.date.map((x, i) => [x, i])); P[s] = me.map(x => { const i = ix.get(x); return i == null ? NaN : d.ac[i]; }); C[s] = me.map(x => { const i = ix.get(x); return i == null ? NaN : d.c[i]; }); }
  // 달마다 신호 계산
  const SIG = { value: [], quality: [], gpa: [], vq: [] }, COV = [];
  for (let m = 0; m < me.length; m++){ const M = memberFn ? memberFn(me[m]) : null, list = syms.filter(s => (!M || M.has(s)) && fin(P[s][m]));
    const raw = list.map(s => { const r = asOf(H[s].rec, me[m]); if (!r) return null; const mc = sharesNow(r, D[s].splits) * C[s][m];
      return { ep: fin(mc) && mc > 0 && fin(r.ni) ? r.ni / mc : NaN, bp: fin(mc) && mc > 0 && fin(r.eq) && r.eq > 0 ? r.eq / mc : NaN, sp: fin(mc) && mc > 0 && fin(r.rev) && r.rev > 0 ? r.rev / mc : NaN,
        gpa: fin(r.gp) && fin(r.assets) && r.assets > 0 ? r.gp / r.assets : NaN, roe: fin(r.ni) && fin(r.eq) && r.eq > 0 ? r.ni / r.eq : NaN, lev: fin(r.liab) && fin(r.assets) && r.assets > 0 ? -(r.liab / r.assets) : NaN }; });
    const col = k => raw.map(q => q ? q[k] : NaN), V = avgRanks([pctRank(col('ep')), pctRank(col('bp')), pctRank(col('sp'))]), Q = avgRanks([pctRank(col('gpa')), pctRank(col('roe')), pctRank(col('lev'))]), G = pctRank(col('gpa'));
    const VQ = V.map((v, i) => fin(v) && fin(Q[i]) ? (v + Q[i]) / 2 : null);
    const mk = A => Object.fromEntries(list.map((s, i) => [s, A[i]]).filter(q => fin(q[1])));
    SIG.value.push(mk(V)); SIG.quality.push(mk(Q)); SIG.gpa.push(mk(G)); SIG.vq.push(mk(VQ)); COV.push(M ? { mem: M.size, used: Object.keys(mk(V)).length } : null); }
  const out = {};
  for (const nm of Object.keys(SIG)){ out[nm] = {};
    for (const h of [1, 3, 6]){ const IC = [], SPD = [], TOP = [], YR = {};
      for (let m = 0; m + h < me.length; m++){ const X = [], Y = []; for (const [s, x] of Object.entries(SIG[nm][m])){ const y = P[s][m + h] / P[s][m] - 1; if (fin(y)){ X.push(x); Y.push(y); } }
        if (X.length < 100) continue; const ic = spearman(X, Y); if (!fin(ic)) continue; IC.push(ic); const yr = me[m].slice(0, 4); (YR[yr] = YR[yr] || []).push(ic);
        const o = X.map((x, i) => [x, Y[i]]).sort((a, b) => b[0] - a[0]), k = Math.max(1, Math.floor(o.length / 10)), mean = a => a.reduce((t, v) => t + v[1], 0) / a.length;
        SPD.push(mean(o.slice(0, k)) - mean(o.slice(-k))); TOP.push(mean(o.slice(0, k)) - mean(o) - 0.002); }
      const avg = a => a.length ? a.reduce((t, v) => t + v, 0) / a.length : NaN, yrs = Object.entries(YR).map(([y, a]) => ({ y, ic: r4(avg(a)), n: a.length }));
      const r = { months: IC.length, ic: r4(avg(IC)), t: r4(nwT(IC, h - 1)), yearPos: yrs.length ? r4(yrs.filter(q => q.ic > 0).length / yrs.length) : null, spread: r4(avg(SPD)), topNet: r4(avg(TOP)), years: yrs };
      r.pass = !!(r.ic > 0 && r.t > 2 && r.yearPos >= 0.6 && r.topNet > 0); out[nm][h] = r; } }
  const cv = COV.filter(Boolean).filter(q => q.used > 0), cover = cv.length ? r4(cv.reduce((t, q) => t + q.used / q.mem, 0) / cv.length) : null;
  const firstM = me.findIndex((_, m) => Object.keys(SIG.value[m]).length >= 100);
  return { months: me.length, first: me[Math.max(0, firstM)], last: me[me.length - 1], res: out, cover }; }

export async function main(opts = {}){
  const fetchFn = opts.fetch || fetch, t0 = Date.now(), MS = await import(new URL('./momentum_study.mjs', import.meta.url));
  const HJ = JSON.parse(fs.readFileSync(`${OUT}/history.json`, 'utf8')), H = HJ.data;
  const U = await MS.constituents(fetchFn, opts.minN || 400); let CH = null; try { CH = await MS.changes(fetchFn); } catch (e) { console.log('⚠ 시점별 구성 복원 실패: ' + e.message); }
  const spy = await MS.dailyLong('SPY', fetchFn), D = {}, queue = Object.keys(H); let k = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length){ const s = queue.shift(); try { const d = await MS.dailyLong(s, fetchFn); if (d.c.length > 300) D[s] = d; } catch (e) {} if (++k % 100 === 0) console.log(`시세 ${k}/${Object.keys(H).length}`); await new Promise(r => setTimeout(r, 120)); } }));
  const cache = new Map(), mf = CH ? d => { if (!cache.has(d)) cache.set(d, MS.membersAt(U.list, CH, d)); return cache.get(d); } : d => new Set(U.list);
  const S = factorStudy(D, spy, H, mf);
  const res = { ver: FAC_VER, date: new Date().toISOString().slice(0, 10), pit: !!CH, fundN: Object.keys(H).length, priceN: Object.keys(D).length, ...S, secs: Math.round((Date.now() - t0) / 1000),
    note: (CH ? '매달의 실제 S&P 500 구성' : '현재 S&P 500 구성(시점별 복원 실패)') + ' · 그 달 말일 전에 공시된 최근 연간 보고서(10-K) · 시가총액 = 보고서 주식 수(분할 반영) × 종가 · 비용 왕복 0.2% · 상장폐지 종목은 SEC·Yahoo 자료가 없으면 빠짐' };
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/factor_result.json`, JSON.stringify(res)); console.log(`완료 ${res.secs}초 · ${OUT}/factor_result.json`);
  // 앱용 current.json 보강: 오늘 기준 주식 수(분할 반영) + S&P 500 안에서의 분포(백분위 비교용, 최근 종가 기준)
  try { const CJ = JSON.parse(fs.readFileSync(`${OUT}/current.json`, 'utf8')), M = {};
    for (const [s, c] of Object.entries(CJ.data)){ const d = D[s]; c.shNow = d ? sharesNow(c, d.splits) : (fin(c.sh) ? c.sh : null); if (!fin(c.shNow)) c.shNow = null;
      const px = d ? d.c[d.c.length - 1] : NaN, mc = fin(c.shNow) && fin(px) ? c.shNow * px : NaN; c.pxRef = fin(px) ? r4(px) : null;
      if (c.inSP && fin(mc) && mc > 0){ const add = (k, v) => { if (fin(v)) (M[k] = M[k] || []).push(v); };
        add('pe', c.ni > 0 ? mc / c.ni : NaN); add('pb', c.eq > 0 ? mc / c.eq : NaN); add('ps', c.rev > 0 ? mc / c.rev : NaN); add('roe', c.eq > 0 && fin(c.ni) ? c.ni / c.eq : NaN);
        add('gpa', c.assets > 0 && fin(c.gp) ? c.gp / c.assets : NaN); add('de', c.eq > 0 && fin(c.liab) ? c.liab / c.eq : NaN); add('g', c.revPrev > 0 && fin(c.rev) ? c.rev / c.revPrev - 1 : NaN); } }
    CJ.dist = Object.fromEntries(Object.entries(M).map(([k, a]) => { const q = a.sort((x, y) => x - y); return [k, Array.from({ length: 21 }, (_, i) => r4(q[Math.min(q.length - 1, Math.round(i / 20 * (q.length - 1)))]))]; }));   /* 5% 간격 분위수 */
    CJ.distN = M.pe ? M.pe.length : 0; CJ.distDate = spy.date[spy.date.length - 1]; fs.writeFileSync(`${OUT}/current.json`, JSON.stringify(CJ)); console.log('current.json 보강 완료'); } catch (e) { console.log('⚠ current.json 보강 실패: ' + e.message); }
  return res; }

if (process.argv[1] && process.argv[1].endsWith('factor_study.mjs')) main().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
