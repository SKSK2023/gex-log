// ⚠️ 자동 생성 파일: 앱(고위험 탭)의 판정 규칙을 그대로 복사한 것입니다. 규칙을 바꾸면 이 파일도 함께 바꾸고 RISK_VER를 올리세요.
// 2026-12-01: 2R 목표 확률(pT2) 계산을 '가격 기대값 일정' 가정으로 통일 (판정 규칙 자체는 그대로라 버전 유지)
'use strict';
/* ================= 공통 ================= */
const $ = id => document.getElementById(id), isF = Number.isFinite;
const store = { get(k, d){ try { const v = localStorage.getItem('hr_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v){ try { localStorage.setItem('hr_' + k, JSON.stringify(v)); } catch (e) {} } };
const usd = x => isF(x) ? (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: Math.abs(x) < 1000 ? 2 : 0, maximumFractionDigits: 2 }) : '-';
const pct = (x, d = 1) => isF(x) ? (x * 100).toFixed(d) + '%' : '-';
const sp = (x, d = 1) => isF(x) ? (x >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%' : '-';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nanArr = n => new Array(n).fill(NaN), last = a => a[a.length - 1];
const mean = a => a.reduce((s, v) => s + v, 0) / a.length, std = a => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, a.length - 1)); };
let tt; const toast = m => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, 3500); };
const status = m => { $('status').textContent = m; };
const today = () => new Date().toISOString().slice(0, 10);

/* ================= 수학 ================= */
function Phi(x){ const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989422804014327 * Math.exp(-x * x / 2);
  const p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? 1 - p : p; }
function invPhi(p){ const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239],
  b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
  c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
  d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416], pl = 0.02425;
  if (p < pl){ const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) return -invPhi(1 - p);
  const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
const pEndAbove = (S, X, s, T) => Phi((Math.log(S / X) - s * s * T / 2) / (s * Math.sqrt(T)));   // 가격이 평균적으로 변하지 않는다는 가정
function pTouchUp(S, B, s, T){ if (B <= S) return 1; const b = Math.log(B / S), nu = -s * s / 2, q = s * Math.sqrt(T); return Phi((-b + nu * T) / q) + (S / B) * Phi((-b - nu * T) / q); }
function pTouchDn(S, L, s, T){ if (L >= S) return 1; const b = Math.log(S / L), nu = -s * s / 2, q = s * Math.sqrt(T); return Phi((-b - nu * T) / q) + (S / L) * Phi((-b + nu * T) / q); }
function bs(type, S, K, T, s, r = 0.04){ const q = s * Math.sqrt(T), d1 = (Math.log(S / K) + (r + s * s / 2) * T) / q, d2 = d1 - q;
  return type === 'call' ? S * Phi(d1) - K * Math.exp(-r * T) * Phi(d2) : K * Math.exp(-r * T) * Phi(-d2) - S * Phi(-d1); }
// 평균 추세가 없을 때(가격의 기대값이 변하지 않는다는 가정 — pTouchUp·pEndAbove와 같은 가정) 목표가에 손절가보다 먼저 닿을 확률.
// 기간 제한 없이 결국 둘 중 하나에 닿는다는 이론값: S = p·U + (1−p)·L → p = (S−L)/(U−L). 2R 목표면 정확히 1/3.
const pFirst = (S, U, L) => (S - L) / (U - L);
function binomP(k, n){ let p = 0, c = 1; for (let i = 0; i <= n; i++){ if (i >= k) p += c; c = c * (n - i) / (i + 1); } return p / Math.pow(2, n); }

/* ================= 지표 ================= */
function ema(x, p){ const o = nanArr(x.length), a = 2 / (p + 1); let e = NaN; for (let i = 0; i < x.length; i++){ if (!isF(x[i])) continue; e = isF(e) ? a * x[i] + (1 - a) * e : x[i]; if (i >= p - 1) o[i] = e; } return o; }
function sma(x, p){ const o = nanArr(x.length); let s = 0; for (let i = 0; i < x.length; i++){ s += x[i]; if (i >= p) s -= x[i - p]; if (i >= p - 1) o[i] = s / p; } return o; }
function wilder(x, p){ const o = nanArr(x.length); let s = 0, e = NaN; for (let i = 0; i < x.length; i++){ if (i < p){ s += x[i]; if (i === p - 1){ e = s / p; o[i] = e; } } else { e = (e * (p - 1) + x[i]) / p; o[i] = e; } } return o; }
function atrF(h, l, c, p){ const tr = c.map((_, i) => i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i]); return wilder(tr, p); }
function supertrend(h, l, c, p = 10, m = 3){ const n = c.length, at = atrF(h, l, c, p), line = nanArr(n), dir = new Array(n).fill(0); let ub = NaN, lb = NaN, d = 1;
  for (let i = 0; i < n; i++){ if (!isF(at[i])) continue; const hl = (h[i] + l[i]) / 2, bu = hl + m * at[i], bl = hl - m * at[i];
    ub = !isF(ub) || bu < ub || c[i - 1] > ub ? bu : ub; lb = !isF(lb) || bl > lb || c[i - 1] < lb ? bl : lb;
    if (d === 1 && c[i] < lb) d = -1; else if (d === -1 && c[i] > ub) d = 1; dir[i] = d; line[i] = d === 1 ? lb : ub; }
  return { line, dir }; }
function rsiF(c, p = 14){ const n = c.length, o = nanArr(n), g = [], l = []; for (let i = 1; i < n; i++){ const d = c[i] - c[i - 1]; g.push(Math.max(d, 0)); l.push(Math.max(-d, 0)); }
  const ag = wilder(g, p), al = wilder(l, p); for (let i = 0; i < n - 1; i++){ if (!isF(ag[i])) continue; o[i + 1] = ag[i] + al[i] <= 1e-12 ? NaN : 100 - 100 / (1 + ag[i] / Math.max(al[i], 1e-12)); } return o; }
function rollMax(x, p){ return x.map((_, i) => i < p - 1 ? NaN : Math.max(...x.slice(i - p + 1, i + 1))); }
function rollMin(x, p){ return x.map((_, i) => i < p - 1 ? NaN : Math.min(...x.slice(i - p + 1, i + 1))); }
function rollVol(lr, p){ const o = nanArr(lr.length + 1); for (let i = p; i <= lr.length; i++) o[i] = std(lr.slice(i - p, i)) * Math.sqrt(252); return o; }   // o[i]: i일 종가까지

/* ================= 판정 규칙 (미리 고정, 결과 보고 바꾸지 않음) ================= */
const CLS = {
  hot: { name: '과열 주의', col: '#F2B33D', ord: 4, desc: '단기 급등(RSI 80 이상 또는 20일 +50% 이상). 급등 뒤에는 큰 되돌림이 잦습니다.' },
  brk: { name: '모멘텀 돌파', col: '#3DD68C', ord: 1, desc: 'Supertrend 상승 · 20일 고점 부근 · 60일 수익률 플러스 · 거래량 1.5배 이상.' },
  trd: { name: '추세 진행', col: '#26A69A', ord: 2, desc: 'Supertrend 상승 · 60일 수익률 플러스 · 50일선 위.' },
  reb: { name: '급락 후 반등 시도', col: '#4FC3F7', ord: 3, desc: '20일 -25% 이상 급락 뒤 Supertrend가 상승으로 바뀜. 실패하면 다시 급락할 수 있습니다.' },
  wait: { name: '관망', col: '#9AA0AE', ord: 5, desc: '뚜렷한 모멘텀이 없습니다.' },
  down: { name: '하락 추세', col: '#EF5350', ord: 6, desc: 'Supertrend 하락 · 60일 수익률 마이너스.' }
};
function analyze(d){
  const { h, l, c, ac, v } = d, n = c.length, lr = []; for (let i = 1; i < n; i++) lr.push(Math.log(ac[i] / ac[i - 1]));
  const st = supertrend(h, l, c, 10, 3), rsi = rsiF(ac, 14), s50 = sma(c, 50), hh = rollMax(c, 20), ll = rollMin(c, 20), at = atrF(h, l, c, 14);
  const vol20 = rollVol(lr, 20), vol60 = rollVol(lr, 60), vr = v.map((x, i) => { if (i < 20) return NaN; let s = 0; for (let k = i - 20; k < i; k++) s += v[k]; return s > 0 ? x / (s / 20) : NaN; });
  const ret = k => ac.map((x, i) => i >= k ? x / ac[i - k] - 1 : NaN);
  return { n, c, ac, lr, st, rsi, s50, hh, ll, at, vol20, vol60, vr, r20: ret(20), r60: ret(60) };
}
function classify(A, i){
  if (i < 60 || !A.st.dir[i]) return 'wait';
  const up = A.st.dir[i] === 1, c = A.c[i];
  if (A.rsi[i] >= 80 || A.r20[i] >= 0.5) return 'hot';
  if (up && c >= 0.98 * A.hh[i] && A.r60[i] > 0 && A.vr[i] >= 1.5) return 'brk';
  if (up && A.r60[i] > 0 && c > A.s50[i]) return 'trd';
  if (up && A.r20[i] <= -0.25) return 'reb';
  if (!up && A.r60[i] < 0) return 'down';
  return 'wait';
}
// 거래 계획: 상승 추세면 지금 가격 기준, 하락이면 Supertrend 위 종가가 확인가
function plan(A, i){
  const c = A.c[i], at = A.at[i], up = A.st.dir[i] === 1, line = A.st.line[i];
  // 손절은 Supertrend와 2ATR 중 가까운 쪽, 단 최소 1ATR은 떨어뜨림 (너무 가까우면 잡음에 걸림)
  const entry = up ? c : line, stop = up ? Math.min(Math.max(line, c - 2 * at), c - at) : line - 2 * at, risk = entry - stop, t2 = entry + 2 * risk;
  return { up, entry, stop, t2, risk, riskPct: risk / entry, pT2: pFirst(entry, t2, stop) };
}

/* ================= 당일 매매 판정 (매수만 · 미리 고정) ================= */
const ICLS = {
  pre: { name: '장 시작 전 / 장 마감', col: '#9AA0AE' }, form: { name: '개장 30분 범위 형성 중', col: '#9AA0AE' },
  hot: { name: '이미 크게 움직임 — 추격 주의', col: '#F2B33D' }, orb: { name: '개장 범위 상향 돌파 (VWAP 위)', col: '#3DD68C' },
  inUp: { name: '범위 안 · VWAP 위', col: '#26A69A' }, below: { name: 'VWAP 아래 — 매수 쪽 불리', col: '#9AA0AE' }, brk: { name: '개장 범위 하향 이탈', col: '#EF5350' }
};
function classifyIntra(J){
  if (J.closed) return 'pre'; if (!J.orOK) return 'form';
  if (J.rangeUse >= 1.5) return 'hot';
  if (J.c > J.orH && J.c > J.vw[J.n - 1]) return 'orb';
  if (J.c < J.orL) return 'brk';
  if (J.c >= J.vw[J.n - 1]) return 'inUp';
  return 'below';
}
// 개장 범위 돌파 계획: 진입 = 개장 30분 고점, 손절 = 개장 30분 저점 (단, 하루 ATR의 절반 이내), 목표 = 2R, 15:50 미도달 시 청산
function planIntra(J){ const entry = J.orH, stop = Math.max(J.orL, entry - 0.5 * J.atrD), risk = entry - stop; return { entry, stop, risk, riskPct: risk / entry, t2: entry + 2 * risk }; }

/* ---------- 거래량 신호 검증 ("고수 비법" 글의 주장 · 정의는 미리 고정) ---------- */
const VSIG = [['dbl', '더블 히트', '장대양봉(몸통 ≥ ATR, 종가가 그날 범위 위쪽 25%) + 거래량 ≥ 20일 평균 2배'],
  ['base', '장기 매물대 돌파', '1년 최고 종가 돌파 + 직전 6개월 종가 범위 30% 이내 + 거래량 ≥ 20일 평균 1.5배'],
  ['bii', 'BII 다이버전스', '종가가 20일 최저가 2% 이내인데 21일 Intraday Intensity %가 플러스(매수 우위)'],
  ['vspike', '거래량 급증', '거래량 ≥ 직전 50일 평균 3배 (방향 무관)']];
function volSignals(d){
  const { o, h, l, c, v } = d, n = c.length, S = {}; VSIG.forEach(([k]) => { S[k] = new Array(n).fill(false); });
  const tr = c.map((x, i) => i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i]);
  const II = c.map((x, i) => h[i] > l[i] ? (2 * x - h[i] - l[i]) / (h[i] - l[i]) * (v[i] || 0) : 0);   // 올바른 BII: 종가의 범위 내 위치 × 거래량
  let atr = NaN;
  for (let i = 0; i < n; i++){
    if (i === 13){ let s = 0; for (let k = 0; k < 14; k++) s += tr[k]; atr = s / 14; } else if (i > 13) atr = (atr * 13 + tr[i]) / 14;
    if (i < 60) continue;
    let s20 = 0, s50 = 0; for (let k = i - 50; k < i; k++){ s50 += v[k] || 0; if (k >= i - 20) s20 += v[k] || 0; }
    const av20 = s20 / 20, av50 = s50 / 50; if (!(av20 > 0)) continue;
    const rng = h[i] - l[i], strong = rng > 0 && (c[i] - l[i]) / rng >= 0.75;
    S.dbl[i] = isF(atr) && c[i] - o[i] >= atr && strong && v[i] >= 2 * av20;
    if (i >= 253){ let mx = -Infinity, bx = -Infinity, bn = Infinity;
      for (let k = i - 252; k < i; k++){ mx = Math.max(mx, c[k]); if (k >= i - 126){ bx = Math.max(bx, c[k]); bn = Math.min(bn, c[k]); } }
      S.base[i] = c[i] > mx && bx / bn - 1 <= 0.30 && v[i] >= 1.5 * av20; }
    let mn = Infinity, si = 0, sv = 0; for (let k = i - 20; k <= i; k++){ if (k > i - 20) mn = Math.min(mn, c[k]); si += II[k]; sv += v[k] || 0; }
    S.bii[i] = c[i] <= 1.02 * mn && sv > 0 && si / sv > 0;
    S.vspike[i] = av50 > 0 && v[i] >= 3 * av50;
  }
  return S;
}
function vsBinom(k, n){ let p = 0, c = 1; for (let i = 0; i <= n; i++){ if (i >= k) p += c; c = c * (n - i) / (i + 1); } return n ? p / Math.pow(2, n) : 1; }
// 신호 뒤 H일 수익률 − 같은 종목 아무 날의 H일 평균 − 왕복 비용. 신호는 10일 간격으로 하나만 (겹침 방지)
function volEventStudy(list, cost, H = 20, COOL = 10){
  const R = {}; VSIG.forEach(([k]) => { R[k] = { n: 0, ex: [], ex5: [], per: [] }; }); let m = 0;
  for (const d of list){ const C = d.ac && d.ac.length === d.c.length ? d.ac : d.c, n = C.length; if (n < 300) continue; m++;
    const S = volSignals(d); let b20 = 0, b5 = 0, cnt = 0;
    for (let i = 60; i < n - H; i++){ b20 += C[i + H] / C[i] - 1; b5 += C[i + 5] / C[i] - 1; cnt++; } b20 /= cnt; b5 /= cnt;
    VSIG.forEach(([k]) => { let lastI = -1e9; const ex = [];
      for (let i = 60; i < n - H; i++){ if (!S[k][i] || i - lastI < COOL) continue; lastI = i;
        const e = C[i + H] / C[i] - 1 - b20 - 2 * cost; ex.push(e); R[k].ex.push(e); R[k].ex5.push(C[i + 5] / C[i] - 1 - b5 - 2 * cost); R[k].n++; }
      if (ex.length >= 3) R[k].per.push(ex.reduce((a, b) => a + b, 0) / ex.length); }); }
  const med = a => { const s = a.filter(isF).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
  VSIG.forEach(([k]) => { const r = R[k]; r.m = r.per.length; r.w = r.per.filter(x => x > 0).length; r.p = vsBinom(r.w, r.m); r.med = med(r.ex); r.med5 = med(r.ex5);
    r.avg = r.ex.length ? r.ex.reduce((a, b) => a + b, 0) / r.ex.length : NaN;
    // 합격 기준 (미리 고정): 신호 30회 이상 · 비용 뺀 20일 초과수익 중앙값 > 0 · 종목 10개 이상 중 70% 이상에서 플러스 · p < 0.05 ÷ 신호 수
    r.pass = r.n >= 30 && r.med > 0 && r.m >= 10 && r.w / r.m >= 0.7 && r.p < 0.05 / VSIG.length; });
  return { R, m, H };
}
function volStudyHTML(res, cost, universeNote){
  const { R, m, H } = res, f = (x, d = 1) => isF(x) ? (x >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%p' : '-';
  const passN = VSIG.filter(([k]) => R[k].pass).length;
  return `<div style="font-size:11.5px;color:var(--muted)">${m}종목 · 신호 뒤 ${H}거래일 · 초과수익 = 신호 뒤 수익률 − 같은 종목 아무 날 평균 − 왕복 비용 ${(2 * cost * 100).toFixed(2)}%</div>
    <table ><tr><th>신호</th><th>횟수</th><th>20일 초과 (중앙)</th><th>5일 초과</th><th>나은 종목</th><th>판정</th></tr>
    ${VSIG.map(([k, nm]) => { const r = R[k]; return `<tr><td>${nm}</td><td>${r.n}</td><td style="color:${r.med > 0 ? '#4DD0A0' : '#FF7B7B'}">${f(r.med)}</td><td>${f(r.med5)}</td>
      <td>${r.m ? `${r.w}/${r.m} (p=${r.p < 0.001 ? '<0.001' : r.p.toFixed(3)})` : '-'}</td><td style="font-weight:700;color:${r.pass ? '#4DD0A0' : r.n < 30 ? 'var(--muted)' : '#FF7B7B'}">${r.pass ? '합격' : r.n < 30 ? '표본 부족' : '불합격'}</td></tr>`; }).join('')}</table>
    <div style="font-size:11px;color:var(--muted);margin-top:4px">${VSIG.map(([, nm, ds]) => `<b>${nm}</b>: ${ds}`).join('<br>')}</div>
    <div style="font-size:12px;margin-top:6px">합격 기준(미리 고정): 신호 30회 이상 · 비용을 뺀 20일 초과수익 중앙값 플러스 · 종목의 70% 이상에서 플러스 · p &lt; ${(0.05 / VSIG.length).toFixed(4)} (신호 ${VSIG.length}개를 함께 시험하므로 0.05 ÷ ${VSIG.length}).</div>
    <div style="font-size:12px;margin-top:4px">결론: <b style="color:${passN ? '#4DD0A0' : '#FF7B7B'}">${passN ? `${passN}개 신호가 기준을 통과` : '어떤 신호도 기준을 통과하지 못함'}</b>${passN ? ' — 통과해도 점수에 넣지 않고 진입 시점 필터 후보로만 봅니다.' : ' — 이 종목군에서는 글의 지표에 비용을 넘는 우위가 확인되지 않았습니다.'}</div>
    <div style="font-size:11px;color:var(--muted);margin-top:4px">한계: ${universeNote} 종목들이 함께 움직여 p값은 낙관적입니다. 신호 당일 종가 매수 가정이며 세금은 빠졌습니다.</div>`;
}


const RISK_VER = '1.0 (2026-11-30)';
// 종목 목록 (앱 고위험 스크리너와 같음)
const UNIVERSE = {
  '대형 반도체·하드웨어': 'NVDA AMD TSLA AVGO MU SMCI ARM MRVL AMAT LRCX KLAC ASML TSM INTC ON MPWR QCOM',
  '고성장 소프트웨어·AI': 'PLTR SNOW CRWD NET DDOG MDB ZS PANW SHOP APP U PATH AI SOUN TTD ORCL',
  '암호화폐 관련': 'COIN MSTR MARA RIOT CLSK HUT HOOD IBIT',
  '핀테크': 'SOFI AFRM UPST PYPL XYZ NU LMND',
  '전기차·에너지 전환': 'RIVN LCID NIO XPEV LI ENPH FSLR PLUG QS',
  '우주·드론·방산 기술': 'RKLB ASTS LUNR JOBY ACHR KTOS AVAV',
  '원자력·AI 전력': 'OKLO SMR VST CEG NNE CCJ LEU VRT',
  '양자컴퓨팅': 'IONQ RGTI QBTS QUBT',
  '중국 인터넷': 'BABA PDD JD BIDU',
  '고변동 바이오': 'MRNA VKTX CRSP NTLA BEAM',
  '고변동 소비·플랫폼': 'GME CVNA DKNG RBLX ROKU SNAP UBER ABNB',
  '레버리지·테마 ETF': 'TQQQ SOXL UPRO TNA LABU TECL ARKK'
};
const UNI = Object.values(UNIVERSE).join(' ').split(' ');
