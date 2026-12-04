// ⚠️ 자동 생성 파일: 앱(스윙 탭)의 신호·청산 규칙을 그대로 복사한 것입니다. 규칙을 바꾸면 이 파일도 함께 바꾸고 SWING_VER를 올리세요.
// v2(evalA2)는 2026-12-02에 결과를 보기 전 정의해 고정했습니다 — 서버 기록으로만 판정합니다.
'use strict';
const $ = id => document.getElementById(id), isF = x => typeof x === 'number' && isFinite(x);
const clip = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const pct = (x, d = 1) => isF(x) ? (x >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%' : '-';
const usd = x => isF(x) ? '$' + (Math.abs(x) >= 1000 ? x.toLocaleString('en-US', { maximumFractionDigits: 0 }) : x.toFixed(2)) : '-';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ls = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const PROXY = ls('if_proxy', 'https://stock-proxy.schoigatech.workers.dev/?url=');
const yUrl = u => { const p = (PROXY || '').trim(); return !p ? u : p.includes('{url}') ? p.replace('{url}', encodeURIComponent(u)) : p + encodeURIComponent(u); };
const num = (id, def) => { const v = String($(id).value).trim(); if (v === '') return def; const x = parseFloat(v); return isF(x) ? x : def; };   // 빈칸만 기본값, 0은 0
const EARLY = new Set(['2025-07-03', '2025-11-28', '2025-12-24', '2026-11-27', '2026-12-24', '2027-11-26']);
// 수량 (후보 화면과 포트폴리오가 같은 규칙): 계획 손실 한도와 한 종목 비중 한도 중 작은 쪽, 정수 주
const sizeShares = (acct, riskPct, maxPos, entry, stop) => { const per = entry - stop; return acct > 0 && per > 0 ? Math.max(0, Math.floor(Math.min(riskPct * acct / per, maxPos * acct / entry))) : 0; };

/* ---------- 종목 (BNF 코드의 업종 구성 그대로) ---------- */
const SECTORS = [['XLK', '소프트웨어·하드웨어', 'AAPL MSFT ORCL CRM ADBE CSCO ACN IBM INTU NOW PLTR'], ['SMH', '반도체', 'NVDA AVGO AMD QCOM TXN AMAT MU LRCX KLAC INTC MRVL ADI'],
  ['XLC', '커뮤니케이션', 'GOOGL META NFLX DIS TMUS VZ T CMCSA'], ['XLY', '경기소비재', 'AMZN TSLA HD MCD NKE LOW SBUX BKNG TJX CMG'], ['XLP', '필수소비재', 'WMT COST PG KO PEP PM MDLZ CL MO'],
  ['XLV', '헬스케어', 'LLY UNH JNJ ABBV MRK PFE TMO ABT ISRG AMGN DHR BMY'], ['XLF', '금융', 'JPM BAC WFC GS MS C SCHW BLK AXP V MA'], ['XLE', '에너지', 'XOM CVX COP EOG SLB OXY MPC PSX'],
  ['XLI', '산업재', 'GE CAT HON UNP UPS RTX LMT DE BA ETN'], ['XLU', '유틸리티', 'NEE DUK SO D AEP'], ['XLB', '소재', 'LIN FCX NEM SHW APD'], ['XLRE', '부동산', 'PLD AMT EQIX O SPG']];
const MEM = new Map(); SECTORS.forEach(([e, , l]) => l.split(' ').forEach(s => MEM.set(s, e)));
const STRAT = { A: ['BNF형 이격 반등', 't-A'], B: ['BNF형 업종 후발주', 't-B'], BO: ['Qullamägi형 돌파 (일봉 근사)', 't-BO'], EP: ['EP형 대량 갭 상승 (재료 미확인)', 't-EP'], A2: ['BNF형 이격 반등 v2 (반등 확인)', 't-A'] };
// 규칙 버전 (서버 실전 기록과 같은 값). v2는 2026-12-02에 결과를 보기 전 한 번만 정의해 고정 — 과거 데이터로는 검증하지 않고 앞으로 쌓이는 기록으로만 판정
const SWING_VER = '1.0 (2026-12-02)';
const REG = { BNF: '투매', Q: '상승', N: '중립' };

/* ---------- 데이터 ---------- */
async function getJSON(u, ms = 20000){ const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms); try { const r = await fetch(u, { cache: 'no-store', signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } }
async function getDaily(sym, range){
  let err; for (const h of ['query1', 'query2']){ try {
    const j = await getJSON(yUrl(`https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=1d`)), r = j.chart.result[0], q = r.indicators.quote[0], off = r.meta.gmtoffset || 0;
    const D = { sym, d: [], o: [], h: [], l: [], c: [], v: [] };
    r.timestamp.forEach((t, i) => { const c = q.close[i]; if (!isF(c) || c <= 0) return; const o = isF(q.open[i]) && q.open[i] > 0 ? q.open[i] : c, day = new Date((t + off) * 1000).toISOString().slice(0, 10);
      const row = [day, o, isF(q.high[i]) ? Math.max(q.high[i], c, o) : Math.max(c, o), isF(q.low[i]) ? Math.min(q.low[i], c, o) : Math.min(c, o), c, isF(q.volume[i]) ? q.volume[i] : 0];
      const n = D.d.length; if (n && D.d[n - 1] === day) ['d', 'o', 'h', 'l', 'c', 'v'].forEach((k, x) => D[k][n - 1] = row[x]); else ['d', 'o', 'h', 'l', 'c', 'v'].forEach((k, x) => D[k].push(row[x])); });
    if (D.c.length < 260) throw new Error('데이터가 짧음'); return D; } catch (e) { err = e; } }
  throw err;
}

/* ---------- 지표 ---------- */
const sma = (a, n) => { const o = new Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++){ s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
function rsi(c, n = 14){ const o = new Array(c.length).fill(NaN); let g = 0, l = 0; for (let i = 1; i < c.length; i++){ const ch = c[i] - c[i - 1], up = Math.max(ch, 0), dn = Math.max(-ch, 0);
  if (i <= n){ g += up / n; l += dn / n; if (i === n) o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return o; }
function atr(D, n){ const o = new Array(D.c.length).fill(NaN); let a = 0; for (let i = 1; i < D.c.length; i++){ const tr = Math.max(D.h[i] - D.l[i], Math.abs(D.h[i] - D.c[i - 1]), Math.abs(D.l[i] - D.c[i - 1]));
  if (i <= n){ a += tr / n; if (i === n) o[i] = a; } else { a = (a * (n - 1) + tr) / n; o[i] = a; } } return o; }
function prep(D){
  const n = D.c.length; D.s10 = sma(D.c, 10); D.s20 = sma(D.c, 20); D.s25 = sma(D.c, 25); D.s50 = sma(D.c, 50); D.s200 = sma(D.c, 200); D.rsi = rsi(D.c);
  D.atr = atr(D, 14); D.atr5 = atr(D, 5); D.atr30 = atr(D, 30); D.dv = sma(D.c.map((x, i) => x * D.v[i]), 20); D.v20 = sma(D.v, 20);
  D.ret = D.c.map((x, i) => i ? x / D.c[i - 1] - 1 : 0); D.dev = D.c.map((x, i) => isF(D.s25[i]) ? x / D.s25[i] - 1 : NaN); D.idx = new Map(D.d.map((d, i) => [d, i]));
  D.r63 = D.c.map((x, i) => i >= 63 ? x / D.c[i - 63] - 1 : NaN);
  // 이격의 과거 백분위: 그날 이전 값만으로 (정렬 배열에 하나씩 넣으며)
  D.devPct = new Array(n).fill(NaN); const srt = [];
  for (let t = 25; t < n; t++){ const x = D.dev[t]; if (!isF(x)) continue; let lo = 0, hi = srt.length; while (lo < hi){ const m = (lo + hi) >> 1; if (srt[m] <= x) lo = m + 1; else hi = m; }
    if (srt.length > 100) D.devPct[t] = lo / srt.length; srt.splice(lo, 0, x); }
  return D;
}
const volX = (D, k) => k >= 1 && D.v20[k - 1] > 0 ? D.v[k] / D.v20[k - 1] : 0;
function corr(D, E, t, n = 60){ const xs = [], ys = []; for (let k = t - n + 1; k <= t; k++){ if (k < 1) continue; const j = E.idx.get(D.d[k]); if (j == null || j < 1) continue; xs.push(D.ret[k]); ys.push(E.ret[j]); }
  if (xs.length < n * 0.8) return NaN; const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length; let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++){ const a = xs[i] - mx, b = ys[i] - my; sxy += a * b; sxx += a * a; syy += b * b; } return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN; }
const at = (E, day) => { if (!E) return -1; const j = E.idx.get(day); return j == null ? -1 : j; };

/* ---------- 시장 국면 (그날까지의 SPY만) ---------- */
function regimeAt(M, j){ if (j < 200) return 'N'; const dev = M.dev[j], up50 = M.c[j] > M.s50[j], r10 = M.c[j] / M.c[j - 10] - 1;
  if (dev <= -0.03 || (!up50 && r10 < -0.03)) return 'BNF'; if (up50 && M.s50[j] > M.s50[j - 10] && M.c[j] > M.s200[j]) return 'Q'; return 'N'; }
const allowed = (s, reg, score) => s === 'A' || s === 'A2' ? reg === 'BNF' || (reg === 'N' && score >= 70) : s === 'BO' ? reg === 'Q' : reg !== 'BNF';

/* ---------- 신호 (BNF 코드 규칙 그대로 + Qullamägi 일봉 근사) ---------- */
function evalA(D, t, E, M){ if (t < 60) return null; const c = D.c[t], dev = D.dev[t], r = D.rsi[t], a = D.atr[t]; if (!isF(dev) || !isF(a)) return null;
  const strong = dev <= -0.15; if (!strong && !(dev <= -0.08 && r <= 30)) return null; if (!(D.dv[t] >= 1e8)) return null;
  const vx = Math.max(volX(D, t), volX(D, t - 1), volX(D, t - 2)), je = at(E, D.d[t]), jm = at(M, D.d[t]), eDev = je >= 0 ? E.dev[je] : NaN, mDev = jm >= 0 ? M.dev[jm] : NaN;
  const herd = (isF(eDev) && eDev <= -0.04) || (isF(mDev) && mDev <= -0.03), solo = !herd && isF(eDev) && eDev > -0.02 && dev <= -0.12, rebound = D.c[t] > D.c[t - 1] && D.c[t] > D.o[t], rare = D.devPct[t] <= 0.03;
  const score = Math.round(clip(40 * clip((-dev - 0.05) / 0.20) + (vx >= 1.5 ? 15 : 0) + (herd ? 15 : 0) + (r <= 30 ? 10 : 0) + (rebound ? 10 : 0) + (rare ? 10 : 0) - (solo ? 25 : 0), 0, 100));
  if (score < 50 || solo) return null;
  const lo5 = Math.min(...D.l.slice(t - 4, t + 1)); let stop = Math.min(lo5 - 0.5 * a, c - a, c * 0.97); stop = Math.max(stop, c * 0.88);
  return { s: 'A', t, score, c, stop, t1: c + (D.s25[t] - c) / 2, t2: D.s25[t], why: `25일선 ${pct(dev)} · RSI ${r.toFixed(0)}${herd ? ' · 동반 투매' : ''}${rebound ? ' · 반등 양봉' : ''}` }; }
// v2 (2026-12-02 고정): 이격 반등 규칙을 모두 만족하고, 신호일이 "반등 양봉"일 때만 — 종가 > 시가, 종가 > 전날 종가, 종가가 그날 범위의 위쪽 절반
function evalA2(D, t, E, M){ const p = evalA(D, t, E, M); if (!p) return null; const rg = D.h[t] - D.l[t];
  if (!(D.c[t] > D.o[t] && D.c[t] > D.c[t - 1] && rg > 0 && (D.c[t] - D.l[t]) / rg >= 0.5)) return null;
  return Object.assign(p, { s: 'A2', why: p.why + ' · 반등 양봉 확인' }); }
function evalB(D, t, E, M){ if (t < 60 || !E) return null; const je = at(E, D.d[t]); if (je < 25) return null; const eRet = E.c[je] / E.c[je - 10] - 1;
  if (!(eRet >= 0.03 && E.c[je] > E.s25[je])) return null; const sRet = D.c[t] / D.c[t - 10] - 1, gap = eRet - sRet; if (gap < 0.04 || sRet < -0.06 || !(D.c[t] >= D.s50[t] * 0.97) || !(D.dv[t] >= 1e8)) return null;
  const cr = corr(D, E, t, 60); if (!(cr >= 0.5)) return null; let shock = false; for (let k = t - 9; k <= t; k++) if (D.ret[k] <= -0.05 && volX(D, k) >= 2) shock = true; if (shock) return null;
  const jm = at(M, D.d[t]), mkUp = jm >= 0 && M.c[jm] > M.s50[jm], start = D.c[t] > D.c[t - 1];
  const score = Math.round(clip(40 * clip((gap - 0.02) / 0.08) + 20 * clip((cr - 0.4) / 0.4) + (mkUp ? 15 : 0) + (eRet >= 0.05 ? 15 : 0) + (start ? 10 : 0), 0, 100)); if (score < 50) return null;
  const c = D.c[t], a = D.atr[t], lo5 = Math.min(...D.l.slice(t - 4, t + 1)), stop = Math.max(c * 0.92, Math.min(c - 1.2 * a, lo5 - 0.3 * a));
  return { s: 'B', t, score, c, stop, t1: c * (1 + gap / 2), t2: c * (1 + gap), why: `${E.sym} 10일 ${pct(eRet)} vs 본인 ${pct(sRet)} · 상관 ${cr.toFixed(2)}` }; }
function evalBO(D, t, thr){ if (t < 130) return null; const c = D.c[t], a = D.atr[t], r63 = D.r63[t];
  if (!(c >= 10 && D.dv[t] >= 1e8 && isF(r63) && r63 >= Math.max(0.15, thr) && c > D.s20[t] && c > D.s50[t] && D.s50[t] > D.s50[t - 10])) return null;
  const hi15 = Math.max(...D.h.slice(t - 14, t + 1)), lo15 = Math.min(...D.l.slice(t - 14, t + 1)), rng = hi15 / lo15 - 1, ratio = D.atr5[t] / D.atr30[t];
  const lo5 = Math.min(...D.l.slice(t - 4, t + 1)), loPrev = Math.min(...D.l.slice(t - 14, t - 4));
  if (!(rng <= 0.15 && ratio <= 0.85 && lo5 > loPrev && c >= 0.95 * hi15)) return null;
  const trig = hi15 * 1.001, stop = Math.max(trig - 1.5 * a, lo5); if (trig - stop < 0.3 * a) return null;
  const score = Math.round(clip(40 * clip((r63 - 0.15) / 0.35) + 20 * clip((0.85 - ratio) / 0.35) + 20 * clip((0.15 - rng) / 0.10) + 20 * clip((c / hi15 - 0.95) / 0.05), 0, 100));
  return { s: 'BO', t, score, c, trig, stop, why: `63일 ${pct(r63, 0)} · 15일 폭 ${pct(rng, 0)} · 변동 수축 ${ratio.toFixed(2)}` }; }
function evalEP(D, t){ if (t < 130) return null; const gap = D.o[t] / D.c[t - 1] - 1, vx = volX(D, t), rg = D.h[t] - D.l[t], cs = rg > 0 ? (D.c[t] - D.l[t]) / rg : 0, prior = D.c[t - 1] / D.c[t - 127] - 1;
  if (!(gap >= 0.10 && vx >= 3 && cs >= 0.5 && prior >= -0.20 && prior <= 0.30 && D.dv[t - 1] >= 1e8 && D.c[t] >= 10)) return null;
  const hi6 = Math.max(...D.h.slice(t - 126, t)), lo6 = Math.min(...D.l.slice(t - 126, t)); if (hi6 / lo6 - 1 > 0.6) return null;   // 추가 규칙: 직전 6개월 고저 폭 60% 이하 (시작·끝 가격만 비교하던 "횡보" 검사 보완)
  const a = D.atr[t - 1] || D.atr[t], trig = D.h[t], stop = Math.max(D.l[t], trig - 1.5 * a);
  const score = Math.round(clip(40 * clip((gap - 0.10) / 0.15) + 30 * clip((vx - 3) / 5) + 30 * clip((cs - 0.5) / 0.5), 0, 100));
  return { s: 'EP', t, score, c: D.c[t], trig, stop, why: `갭 ${pct(gap, 0)} · 거래량 ${vx.toFixed(1)}배 · 직전 6개월 ${pct(prior, 0)}` }; }

/* ---------- 거래 시뮬레이션 (신호 다음 날부터) ----------
   모든 체결에는 시점(phase)을 붙임: open(시가) → intra(장중) → close(종가). 포트폴리오는 이 순서대로 현금을 갱신해,
   종가에 생길 돈을 같은 날 시가·장중 매수에 쓰지 않음. 검증 마지막 날까지 안 끝난 거래는 open=true로 남겨 마지막 종가로 평가. */
const RISK_ATR = 1.5;   // 체결 뒤 실제 손절폭이 이보다 크면(ATR 배수) 거래하지 않음 — 미리 고정
function simBNF(D, p){ const t = p.t, n = D.c.length; if (t + 1 >= n) return null; const e = D.o[t + 1]; if (!(e > p.stop && e < p.t1 && p.t1 <= p.t2)) return null;   // 시가가 손절 이하·1차 목표 이상이면 진입 안 함
  const ex = []; let rem = 1, half = false; const end = Math.min(t + 6, n - 1);
  for (let k = t + 1; k <= end && rem > 1e-9; k++){
    if (k > t + 1){   // ① 시가: 이미 알려진 가격부터 처리
      if (D.o[k] <= p.stop){ ex.push({ k, f: rem, px: D.o[k], all: true, ph: 'open' }); rem = 0; break; }
      if (!half && D.o[k] >= p.t1){ ex.push({ k, f: 0.5, px: D.o[k], ph: 'open' }); rem -= 0.5; half = true; }
      if (D.o[k] >= p.t2){ ex.push({ k, f: rem, px: D.o[k], all: true, ph: 'open' }); rem = 0; break; } }
    // ② 장중: 남은 수량만. 같은 봉에서 손절·목표가 모두 닿으면 순서를 모르므로 손절 먼저(보수적)
    if (D.l[k] <= p.stop){ ex.push({ k, f: rem, px: p.stop, all: true, ph: 'intra' }); rem = 0; break; }
    if (!half && D.h[k] >= p.t1){ ex.push({ k, f: 0.5, px: p.t1, ph: 'intra' }); rem -= 0.5; half = true; }
    if (D.h[k] >= p.t2){ ex.push({ k, f: rem, px: p.t2, ph: 'intra', all: true }); rem = 0; break; }
    if (k === t + 6){ ex.push({ k, f: rem, px: D.c[k], all: true, ph: 'close' }); rem = 0; } }
  return { ei: t + 1, eph: 'open', entry: e, stop: p.stop, ex, open: rem > 1e-9, rem }; }
function simQ(D, p, maKey, chase){ const t = p.t, n = D.c.length; if (t + 1 >= n) return null; const k0 = t + 1;
  if (D.o[k0] > p.trig * (1 + chase)) return null;   // 너무 큰 갭이면 시가에 주문 취소
  const gapIn = D.o[k0] >= p.trig, e = gapIn ? D.o[k0] : p.trig; let stop = p.stop; const a = D.atr[t];
  if (!(e > stop) || (isF(a) && e - stop > RISK_ATR * a)) return null;   // 체결 예정가 기준으로 손절폭을 다시 확인 (시가에 알 수 있음)
  if (!(D.h[k0] >= p.trig)) return { nofill: true, ei: k0, eph: 'intra', entry: e, stop: p.stop };   // 주문은 냈지만 돌파가 없어 체결 안 됨 — 포트폴리오는 이 주문에도 시가에 현금을 잡아 둠
  const ex = []; let rem = 1, part = false;
  if (D.l[k0] <= stop) return { ei: k0, eph: gapIn ? 'open' : 'intra', entry: e, stop: p.stop, ex: [{ k: k0, f: 1, px: stop, ph: 'intra', all: true }], open: false, rem: 0 };
  for (let k = k0 + 1; k < n && rem > 1e-9; k++){
    if (D.o[k] <= stop){ ex.push({ k, f: rem, px: D.o[k], all: true, ph: 'open' }); rem = 0; break; }
    if (D.l[k] <= stop){ ex.push({ k, f: rem, px: stop, ph: 'intra', all: true }); rem = 0; break; }
    if (!part && k === k0 + 4){ ex.push({ k, f: 1 / 3, px: D.c[k], ph: 'close', be: true }); rem -= 1 / 3; part = true; stop = Math.max(stop, e); }
    if (part && D.c[k] < D[maKey][k]){ if (k + 1 < n){ ex.push({ k: k + 1, f: rem, px: D.o[k + 1], ph: 'open', all: true }); rem = 0; } break; }
    if (k - k0 >= 60){ ex.push({ k, f: rem, px: D.c[k], all: true, ph: 'close' }); rem = 0; break; } }
  return { ei: k0, eph: gapIn ? 'open' : 'intra', entry: e, stop: p.stop, ex, open: rem > 1e-9, rem }; }

