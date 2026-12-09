// 재무 데이터 수집 (미국 SEC EDGAR 공식 XBRL 데이터) — GitHub Actions(.github/workflows/fundamentals.yml)가 매달 실행합니다. Node 20 이상.
// 결과: data/fundamentals/history.json (종목별 연간 보고서 기록 · 공시일 포함 → 그 당시 알 수 있었던 값만 쓰는 연구용)
//       data/fundamentals/current.json (종목별 최근 연간 보고서 · 앱의 회사 정보 상자와 조건 검색용)
// 연간 보고서(10-K) 기준: 매출, 매출총이익, 순이익, 총자산, 자기자본, 총부채, 발행 주식 수. 분기 보고서는 쓰지 않음(단순·일관성).
import fs from 'fs';

export const FUND_VER = '1.0 (2026-12-07)';
const OUT = 'data/fundamentals';
// SEC 정책: 자동 요청은 이름과 연락처를 밝혀야 함 (초당 10회 이하)
export const SEC_UA = 'gex-log research bot gexlog@users.noreply.github.com';
const fin = x => Number.isFinite(x);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TAGS = {
  rev: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueGoodsNet'],
  gp: ['GrossProfit'],
  cogs: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold'],
  ni: ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'],
  assets: ['Assets'],
  eq: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  liab: ['Liabilities'],
};

// 한 개념의 연간 값: { 회계연도 끝 날짜 → { val, filed } } — 같은 기간이 여러 번 보고되면 처음 공시된 값(그 당시 알 수 있었던 값)
function annualMap(facts, tags, instant){
  const out = {};
  for (const tag of tags){ const node = facts && facts['us-gaap'] && facts['us-gaap'][tag]; if (!node || !node.units) continue;
    const arr = node.units.USD || []; for (const f of arr){ if (!/^10-K/.test(f.form || '') || !fin(f.val) || !f.end || !f.filed) continue;
      if (!instant){ if (!f.start) continue; const days = (Date.parse(f.end) - Date.parse(f.start)) / 864e5; if (days < 350 || days > 380) continue; }
      const cur = out[f.end]; if (!cur || f.filed < cur.filed) out[f.end] = { val: f.val, filed: f.filed, tag }; }
    /* 앞 순위 태그가 이미 채운 기간은 덮어쓰지 않음 (다음 태그는 빈 기간만 채움) */ }
  return out; }
function mergeTags(facts, tags, instant){ const out = {}; for (const t of tags){ const m = annualMap(facts, [t], instant); for (const [k, v] of Object.entries(m)) if (!out[k]) out[k] = v; } return out; }
// 발행 주식 수: 표지(dei)의 EntityCommonStockSharesOutstanding — 주식 종류가 여럿이면 같은 날짜끼리 합산
function sharesSeries(facts){ const node = facts && facts.dei && facts.dei.EntityCommonStockSharesOutstanding; if (!node || !node.units || !node.units.shares) return [];
  const by = {}; for (const f of node.units.shares){ if (!fin(f.val) || !f.end || !f.filed) continue; const k = f.accn + '|' + f.end; (by[k] = by[k] || { end: f.end, filed: f.filed, val: 0 }).val += f.val; }
  return Object.values(by).sort((a, b) => a.filed < b.filed ? -1 : 1); }

export function extract(facts){
  const M = Object.fromEntries(Object.entries(TAGS).map(([k, tags]) => [k, mergeTags(facts, tags, ['assets', 'eq', 'liab'].includes(k))]));
  const SH = sharesSeries(facts), ends = Object.keys(M.ni).concat(Object.keys(M.rev)).filter((v, i, a) => a.indexOf(v) === i).sort();
  const rec = [];
  for (const end of ends){ const g = k => M[k][end] ? M[k][end].val : null;
    const filed = [M.ni[end], M.rev[end]].filter(Boolean).map(x => x.filed).sort()[0]; if (!filed) continue;
    const rev = g('rev'), cogs = g('cogs'), gp = g('gp') != null ? g('gp') : (rev != null && cogs != null ? rev - cogs : null), assets = g('assets'), eq = g('eq'), liab = g('liab') != null ? g('liab') : (assets != null && eq != null ? assets - eq : null);
    const sh = SH.filter(x => x.filed <= filed && x.filed >= end).slice(-1)[0] || SH.filter(x => x.filed <= filed).slice(-1)[0] || null;   /* 같은 보고서(또는 그 전)의 주식 수 */
    rec.push({ end, filed, rev, gp, ni: g('ni'), assets, eq, liab, sh: sh ? sh.val : null, shDate: sh ? sh.end : null }); }
  return rec.filter(r => r.ni != null || r.rev != null).slice(-14); }

export async function cikMap(fetchFn = fetch){
  const r = await fetchFn('https://www.sec.gov/files/company_tickers.json', { headers: { 'User-Agent': SEC_UA, 'Accept': 'application/json' } }); if (!r.ok) throw new Error('SEC 티커 목록 HTTP ' + r.status);
  const j = await r.json(), m = {}; for (const v of Object.values(j)) m[String(v.ticker).toUpperCase().replace(/\./g, '-')] = String(v.cik_str).padStart(10, '0'); return m; }

export async function fetchFacts(cik, fetchFn = fetch){
  for (let a = 0; a < 3; a++){ try { const r = await fetchFn(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { headers: { 'User-Agent': SEC_UA, 'Accept': 'application/json' } });
      if (r.status === 404) return null; if (r.status === 429 || r.status === 403){ await sleep(2000 * (a + 1)); continue; } if (!r.ok) throw new Error('HTTP ' + r.status); return (await r.json()).facts; } catch (e) { if (a === 2) throw e; await sleep(1000); } }
  return null; }

export async function main(opts = {}){
  const fetchFn = opts.fetch || fetch, t0 = Date.now();
  const { constituents, changes } = await import(new URL('./momentum_study.mjs', import.meta.url));
  const U = await constituents(fetchFn, opts.minN || 400); let removed = [];
  try { const CH = await changes(fetchFn); removed = [...new Set(CH.filter(c => c.rem && c.date >= '2014-01-01').map(c => c.rem))].filter(s => !U.list.includes(s)); } catch (e) { console.log('⚠ 편입·편출 기록 없음: ' + e.message); }
  const extra = opts.extra || [], tickers = [...new Set([...U.list, ...removed, ...extra])], CIK = await cikMap(fetchFn);
  console.log(`대상 ${tickers.length}종목 (현재 ${U.list.length} · 빠진 종목 ${removed.length}) · SEC 티커 목록 ${Object.keys(CIK).length}`);
  const H = {}, miss = []; let k = 0;
  for (const s of tickers){ const cik = CIK[s]; if (!cik){ miss.push(s); continue; }
    try { const facts = await fetchFacts(cik, fetchFn); if (facts){ const rec = extract(facts); if (rec.length) H[s] = { cik, rec }; else miss.push(s); } else miss.push(s); } catch (e) { miss.push(s); }
    if (++k % 50 === 0) console.log(`${k}/${tickers.length}`); await sleep(opts.delay != null ? opts.delay : 130); }   /* 초당 약 7회 */
  // 앱용 최신 값: 최근 연간 보고서 + 전년 매출(성장률)
  const cur = {}; for (const [s, h] of Object.entries(H)){ const r = h.rec, a = r[r.length - 1], p = r[r.length - 2];
    cur[s] = { end: a.end, filed: a.filed, rev: a.rev, gp: a.gp, ni: a.ni, assets: a.assets, eq: a.eq, liab: a.liab, sh: a.sh, shDate: a.shDate, revPrev: p && p.end < a.end ? p.rev : null, inSP: U.list.includes(s) }; }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(`${OUT}/history.json`, JSON.stringify({ ver: FUND_VER, date: new Date().toISOString().slice(0, 10), src: 'SEC EDGAR companyfacts (10-K 연간)', data: H }));
  fs.writeFileSync(`${OUT}/current.json`, JSON.stringify({ ver: FUND_VER, date: new Date().toISOString().slice(0, 10), n: Object.keys(cur).length, data: cur }));
  console.log(`완료 ${Math.round((Date.now() - t0) / 1000)}초 · 재무 ${Object.keys(H).length}종목 · 없음 ${miss.length}`);
  return { H, cur, miss }; }

if (process.argv[1] && process.argv[1].endsWith('fundamentals.mjs')) main({ extra: (process.env.EXTRA_TICKERS || '').split(',').filter(Boolean) }).catch(e => { console.error('❌ ' + e.message); process.exit(1); });
