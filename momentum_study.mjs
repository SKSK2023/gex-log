// 모멘텀 연구 (S&P 500 · 매달 순위 → 1·3·6개월 뒤 수익) — GitHub Actions(.github/workflows/momentum.yml)가 실행합니다. Node 20 이상.
// 미리 고정한 설계 (2026-12-05, 결과를 보기 전):
//   종목: 현재 S&P 500 구성 (생존 편향 있음 — 결과에 명시) · 기간: 최근 약 10년 + 신호 계산용 1년
//   신호(매달 마지막 거래일 종가 기준): 12-1개월 모멘텀, 6-1개월 모멘텀, 레이더 2.0 점수
//   평가: 다음 1·3·6개월 수정주가 수익과의 순위 상관(IC), 상위 10% − 하위 10%, 상위 10% − 전체 평균(비용 0.2% 차감)
//   합격: IC 평균 > 0 · t > 2 (기간 겹침은 Newey-West로 보정) · 해마다 IC 플러스인 비율 60% 이상 · 상위 10% − 전체가 비용 뒤 플러스
import fs from 'fs';
import vm from 'vm';

export const MOM_VER = '1.1 (2026-12-05)';   // 1.1: 시점별 구성(생존 편향 제거) 추가 — 신호·기간·합격 기준은 1.0과 같음
const OUT = 'data/momentum', UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const PROXY = 'https://stock-proxy.schoigatech.workers.dev/?url=';
const fin = x => Number.isFinite(x), r4 = x => fin(x) ? Math.round(x * 1e4) / 1e4 : null;

function loadEngine(file = 'rules/radar_engine.js'){
  if (!fs.existsSync(file)) return null;
  const ctx = vm.createContext({ console, Math, Date, JSON, Number, String, Array, Object, Map, Set, Intl, isFinite, parseFloat, parseInt });
  vm.runInContext(fs.readFileSync(file, 'utf8') + `\nthis.__API = ({ radar2Series: typeof radar2Series !== "undefined" ? radar2Series : null, RULE_VER });`, ctx); return ctx.__API; }

// S&P 500 구성: 공개 CSV(datasets/s-and-p-500-companies) → 실패하면 위키백과 표
export async function constituents(fetchFn = fetch, minN = 400){
  const fix = s => s.trim().toUpperCase().replace(/\./g, '-');
  try { const r = await fetchFn('https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv', { headers: { 'User-Agent': UA } });
    if (r.ok){ const t = await r.text(), rows = t.split(/\r?\n/).slice(1).map(l => l.split(',')[0]).filter(s => /^(?=.*[A-Za-z])[A-Za-z0-9.\-]{1,6}$/.test(s)).map(fix); if (rows.length >= minN) return { list: [...new Set(rows)], src: 'datasets/s-and-p-500-companies' }; } } catch (e) {}
  const r = await fetchFn('https://en.wikipedia.org/wiki/List_of_S%26P_500_companies', { headers: { 'User-Agent': UA } }); const h = await r.text();
  const tb = h.slice(h.indexOf('id="constituents"')), end = tb.indexOf('</table>'), body = tb.slice(0, end > 0 ? end : undefined), out = [];
  for (const m of body.matchAll(/<tr>\s*<td>\s*<a[^>]*>([A-Z.]{1,6})<\/a>/g)) out.push(fix(m[1]));
  if (out.length < minN) throw new Error('S&P 500 목록을 받지 못했습니다'); return { list: [...new Set(out)], src: 'wikipedia' }; }

// 위키백과 "Selected changes to the list of S&P 500 components" 표 → [{ date, add, rem }]
const WIKI_UA = 'gex-log-momentum/1.1 (https://github.com/SKSK2023/gex-log; research script)';   /* 위키미디어 정책: 스크립트는 자신을 밝히는 User-Agent */
// 2026년 위키백과 개편: 편입·편출 표가 별도 문서 "Historical components of the S&P 500"(여러 표)로 옮겨짐 → 새 문서 먼저, 옛 문서는 예비
const WIKI_PAGES = ['Historical_components_of_the_S%26P_500', 'List_of_S%26P_500_companies'];
const hasChanges = h => /Removed/i.test(h) && /Added/i.test(h) && /(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}/.test(h);
async function wikiHTML(fetchFn){ const errs = [];
  for (const pg of WIKI_PAGES){
    const tries = [['API', `https://en.wikipedia.org/w/api.php?action=parse&page=${pg}&prop=text&format=json&formatversion=2`, WIKI_UA, true], ['페이지', `https://en.wikipedia.org/wiki/${pg}`, WIKI_UA, false]];
    for (const [nm, url, ua, isApi] of tries){ try { const r = await fetchFn(url, { headers: { 'User-Agent': ua, 'Api-User-Agent': WIKI_UA, 'Accept': isApi ? 'application/json' : 'text/html' } }); if (!r.ok){ errs.push(`${pg.slice(0, 10)} ${nm} HTTP ${r.status}`); continue; }
        const h = isApi ? ((await r.json()).parse || {}).text || '' : await r.text();
        const tabs = (h.match(/<table[\s\S]*?<\/table>/g) || []).filter(t => /id="changes"/.test(t) || (/Removed/i.test(t) && /Added/i.test(t)));   /* 편입·편출 표만 (여러 개면 모두) */
        if (tabs.length && hasChanges(tabs.join(''))) return { html: tabs.join(''), page: pg }; errs.push(`${pg.slice(0, 10)} ${nm}: 표 없음`); } catch (e) { errs.push(`${pg.slice(0, 10)} ${nm}: ${e.message}`); } } }
  throw new Error('위키백과 접속 실패 — ' + errs.join(' · ')); }
export async function changes(fetchFn = fetch){
  const W = await wikiHTML(fetchFn), tb = W.html, txt = x => x.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#160;|&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(), fix = s => s.toUpperCase().replace(/\./g, '-');
  const out = []; let lastDate = null;
  for (const tr of tb.split(/<tr[^>]*>/).slice(1)){ const cells = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => txt(m[1])); if (!cells.length || /<th/.test(tr) && !/<td/.test(tr)) continue;
    const dm = (cells[0] || '').match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}/);
    let c = cells.map(x => x.replace(/\[[^\]]*\]/g, '').trim()), dt = dm ? Date.parse(dm[0] + ' UTC') : NaN; if (fin(dt) && c.length >= 5){ lastDate = dt; c = c.slice(1); } else if (!lastDate) continue;   /* 날짜 칸이 rowspan으로 합쳐진 줄은 앞 날짜 */
    const add = /^(?=.*[A-Za-z])[A-Za-z0-9.\-]{1,6}$/.test(c[0] || '') ? fix(c[0]) : null, rem = /^(?=.*[A-Za-z])[A-Za-z0-9.\-]{1,6}$/.test(c[2] || '') ? fix(c[2]) : null;
    if (add || rem) out.push({ date: new Date(lastDate).toISOString().slice(0, 10), add, rem }); }
  if (out.length < 50) throw new Error('편입·편출 기록이 너무 적습니다 (' + out.length + ')');
  const seen = new Set(), uniq = out.filter(c => { const k = c.date + '|' + c.add + '|' + c.rem; if (seen.has(k)) return false; seen.add(k); return true; });   /* 두 문서·여러 표에서 겹친 줄 제거 */
  uniq.sort((a, b) => a.date < b.date ? 1 : -1); uniq.page = W.page; return uniq; }
// 날짜 d 시점의 구성 = 현재 구성에서 d 이후의 변경을 거꾸로 되돌린 것
export function membersAt(current, CH, d){ const S = new Set(current); for (const c of CH.slice().sort((a, b) => a.date < b.date ? 1 : -1)){ if (c.date <= d) break; if (c.add) S.delete(c.add); if (c.rem) S.add(c.rem); } return S; }

let viaProxy = false;
export async function dailyLong(sym, fetchFn = fetch, years = 11.2){
  const p2 = Math.floor(Date.now() / 1000), p1 = p2 - Math.floor(years * 365.25 * 86400), q0 = `period1=${p1}&period2=${p2}&interval=1d&events=split`;   /* 분할 기록도 받음 (재무 팩터 연구가 주식 수 환산에 사용) */
  const urls = h => `https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?${q0}`, tries = viaProxy ? [PROXY + encodeURIComponent(urls('query1'))] : [urls('query1'), urls('query2'), PROXY + encodeURIComponent(urls('query1'))];
  let last = '';
  for (let att = 0; att < 2; att++) for (const url of tries){
    try { const r = await fetchFn(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' } }); if (!r.ok){ last = 'HTTP ' + r.status; continue; }
      const j = await r.json(), res = j && j.chart && j.chart.result && j.chart.result[0]; if (!res || !res.timestamp) throw new Error('데이터 없음');
      const q = res.indicators.quote[0], adj = res.indicators.adjclose && res.indicators.adjclose[0] && res.indicators.adjclose[0].adjclose, d = { sym, t: [], date: [], o: [], h: [], l: [], c: [], v: [], ac: [] };
      d.splits = Object.values((res.events && res.events.splits) || {}).map(x => ({ date: new Date(x.date * 1000).toISOString().slice(0, 10), ratio: x.numerator && x.denominator ? x.numerator / x.denominator : NaN })).filter(x => fin(x.ratio) && x.ratio > 0).sort((a, b) => a.date < b.date ? -1 : 1);
      res.timestamp.forEach((ts, i) => { const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i]; if (![o, h, l, c].every(fin) || c <= 0) return;
        const day = Math.floor(ts / 86400) * 86400; if (d.t.length && d.t[d.t.length - 1] === day){ d.c[d.c.length - 1] = c; return; }
        d.t.push(day); d.date.push(new Date(day * 1000).toISOString().slice(0, 10)); d.o.push(o); d.h.push(h); d.l.push(l); d.c.push(c); d.v.push(fin(q.volume[i]) ? q.volume[i] : 0); d.ac.push(adj && fin(adj[i]) && adj[i] > 0 ? adj[i] : c); });
      if (url.startsWith(PROXY) && !viaProxy){ viaProxy = true; console.log('Yahoo 직접 접속이 막혀 프록시로 전환'); }
      return d; } catch (e) { last = e.message; } }
  throw new Error(last); }

// 순위(동점 평균) 상관
function rankArr(a){ const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = new Array(a.length); for (let k = 0; k < o.length;){ let e = k; while (e + 1 < o.length && o[e + 1][0] === o[k][0]) e++; for (let q = k; q <= e; q++) r[o[q][1]] = (k + e) / 2; k = e + 1; } return r; }
function spearman(x, y){ const n = x.length; if (n < 20) return NaN; const rx = rankArr(x), ry = rankArr(y), mx = (n - 1) / 2; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++){ sxy += (rx[i] - mx) * (ry[i] - mx); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - mx) ** 2; } return sxy / Math.sqrt(sxx * syy); }
// Newey-West t값 (겹치는 기간 보정, lag = 보유 개월 − 1)
function nwT(a, lag){ const n = a.length; if (n < 12) return NaN; const m = a.reduce((s, v) => s + v, 0) / n, e = a.map(v => v - m); let s = e.reduce((t, v) => t + v * v, 0) / n;
  for (let L = 1; L <= lag; L++){ let c = 0; for (let i = L; i < n; i++) c += e[i] * e[i - L]; s += 2 * (1 - L / (lag + 1)) * c / n; } return s > 0 ? m / Math.sqrt(s / n) : NaN; }

export function study(D, spy, R2, memberFn = null){
  // 달마다 마지막 거래일 (SPY 기준)
  const me = []; for (let i = 0; i < spy.date.length; i++){ const nx = spy.date[i + 1]; if (!nx || nx.slice(0, 7) !== spy.date[i].slice(0, 7)) me.push(spy.date[i]); }
  const cur = new Date().toISOString().slice(0, 7); if (me.length && me[me.length - 1].slice(0, 7) === cur) me.pop();   /* 진행 중인 달 제외 */
  const syms = Object.keys(D), P = {}, SC = {};
  for (const s of syms){ const d = D[s], ix = new Map(d.date.map((x, i) => [x, i])); P[s] = me.map(x => { const i = ix.get(x); return i == null ? NaN : d.ac[i]; });
    if (R2) SC[s] = me.map(x => { const i = ix.get(x); return i == null || !R2[s] ? NaN : R2[s][i]; }); }
  const SIG = { mom12_1: (s, m) => m >= 12 ? P[s][m - 1] / P[s][m - 12] - 1 : NaN, mom6_1: (s, m) => m >= 6 ? P[s][m - 1] / P[s][m - 6] - 1 : NaN, ...(R2 ? { radar2: (s, m) => SC[s][m] } : {}) };
  const out = {}, COVG = {};
  for (const [nm, f] of Object.entries(SIG)){ out[nm] = {};
    for (const h of [1, 3, 6]){ const IC = [], SPD = [], TOP = [], YR = {};
      for (let m = 12; m + h < me.length; m++){ const X = [], Y = [];
        const M = memberFn ? memberFn(me[m]) : null;
        for (const s of syms){ if (M && !M.has(s)) continue; const x = f(s, m), y = P[s][m + h] / P[s][m] - 1; if (fin(x) && fin(y)){ X.push(x); Y.push(y); } }
        if (X.length < 100) continue; if (M){ (COVG[m] = COVG[m] || { mem: M.size, used: 0 }).used = Math.max(COVG[m].used, X.length); } const ic = spearman(X, Y); if (!fin(ic)) continue; IC.push(ic); const yr = me[m].slice(0, 4); (YR[yr] = YR[yr] || []).push(ic);
        const o = X.map((x, i) => [x, Y[i]]).sort((a, b) => b[0] - a[0]), k = Math.max(1, Math.floor(o.length / 10)), mean = a => a.reduce((t, v) => t + v[1], 0) / a.length;
        const top = mean(o.slice(0, k)), bot = mean(o.slice(-k)), all = mean(o); SPD.push(top - bot); TOP.push(top - all - 0.002); }
      const avg = a => a.length ? a.reduce((t, v) => t + v, 0) / a.length : NaN, yrs = Object.entries(YR).map(([y, a]) => ({ y, ic: r4(avg(a)), n: a.length }));
      const r = { months: IC.length, ic: r4(avg(IC)), t: r4(nwT(IC, h - 1)), yearPos: yrs.length ? r4(yrs.filter(q => q.ic > 0).length / yrs.length) : null, spread: r4(avg(SPD)), topNet: r4(avg(TOP)), years: yrs };
      r.pass = !!(r.ic > 0 && r.t > 2 && r.yearPos >= 0.6 && r.topNet > 0); out[nm][h] = r; } }
  const cv = Object.values(COVG), cover = cv.length ? Math.round(cv.reduce((t, q) => t + q.used / q.mem, 0) / cv.length * 1000) / 1000 : null;
  return { months: me.length, first: me[0], last: me[me.length - 1], res: out, cover }; }

export async function main(opts = {}){
  const fetchFn = opts.fetch || fetch, t0 = Date.now(), E = loadEngine();
  const U = await constituents(fetchFn, opts.minN || 400); console.log(`S&P 500 구성 ${U.list.length}종목 (${U.src})`);
  let CH = null, pitError = null; try { CH = await changes(fetchFn); console.log(`편입·편출 기록 ${CH.length}건 (${CH[CH.length - 1].date} ~ ${CH[0].date})`); } catch (e) { pitError = e.message; console.log('⚠ 시점별 구성 복원 실패: ' + e.message); }
  const spy = await dailyLong('SPY', fetchFn), startD = spy.date[0];
  const removed = CH ? [...new Set(CH.filter(c => c.rem && c.date >= startD).map(c => c.rem))].filter(s => !U.list.includes(s)) : [];
  const D = {}, fail = []; let k = 0;
  const queue = [...U.list, ...removed]; await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length){ const s = queue.shift(); try { const d = await dailyLong(s, fetchFn); if (d.c.length > 300) D[s] = d; else fail.push(s); } catch (e) { fail.push(s); } if (++k % 50 === 0) console.log(`${k}/${U.list.length + removed.length}`); await new Promise(r => setTimeout(r, 120)); } }));
  console.log(`받음 ${Object.keys(D).length} · 실패 ${fail.length}`);
  let R2 = null; if (E && E.radar2Series){ R2 = {}; for (const s of Object.keys(D)){ try { R2[s] = E.radar2Series(D[s]).score; } catch (e) {} } }
  const DC = Object.fromEntries(U.list.filter(s => D[s]).map(s => [s, D[s]]));   /* 1.0과 같은 "현재 구성" 계산 */
  const S = study(DC, spy, R2 ? Object.fromEntries(Object.keys(DC).map(s => [s, R2[s]])) : null);
  let PIT = null; if (CH){ const cache = new Map(), mf = d => { if (!cache.has(d)) cache.set(d, membersAt(U.list, CH, d)); return cache.get(d); };
    const P2 = study(D, spy, R2, mf), remOK = removed.filter(s => D[s]).length;
    PIT = { res: P2.res, cover: P2.cover, removed: removed.length, removedOK: remOK, changes: CH.length, chPage: CH.page || null, note: '위키백과 편입·편출 기록으로 매달의 실제 구성을 복원. 상장폐지(인수·파산)된 종목은 Yahoo에 자료가 없어 빠짐 → 생존 편향이 줄었지만 완전히 없어지지는 않음' }; }
  const res = { ver: MOM_VER, ruleVer: E ? E.RULE_VER : null, date: new Date().toISOString().slice(0, 10), universe: U.list.length, src: U.src, ok: Object.keys(DC).length, pit: PIT, pitError, failed: fail.slice(0, 60), failN: fail.length, ...S, secs: Math.round((Date.now() - t0) / 1000),
    note: '현재 S&P 500 구성으로 과거를 계산(생존 편향: 그사이 빠진 부진 종목이 없음). 수정주가 · 매달 마지막 거래일 종가 기준 · 비용 왕복 0.2%' };
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/result.json`, JSON.stringify(res)); console.log(`완료 ${res.secs}초 · ${OUT}/result.json`);
  return res; }

if (process.argv[1] && process.argv[1].endsWith('momentum_study.mjs')) main().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
