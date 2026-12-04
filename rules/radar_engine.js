// ⚠️ 자동 생성 파일: 앱(레이더 탭)의 계산 엔진을 그대로 복사한 것입니다. 규칙을 바꾸면 이 파일도 함께 바꾸고 RULE_VER를 올리세요.

'use strict';
const TF = {
  '1D (5m)':  {range:'1d',  interval:'5m',  td:'5min',  size:78,  intraday:true,  sec:300,    unit:0.0022},
  '5D (15m)': {range:'5d',  interval:'15m', td:'15min', size:130, intraday:true,  sec:900,    unit:0.0038},
  '1M (1d)':  {range:'1mo', interval:'1d',  td:'1day',  size:22,  intraday:false, sec:86400,  unit:0.018},
  '3M (1d)':  {range:'3mo', interval:'1d',  td:'1day',  size:63,  intraday:false, sec:86400,  unit:0.018},
  '6M (1d)':  {range:'6mo', interval:'1d',  td:'1day',  size:126, intraday:false, sec:86400,  unit:0.018},
  '1Y (1wk)': {range:'1y',  interval:'1wk', td:'1week', size:52,  intraday:false, sec:604800, unit:0.04},
  '2Y (1d)':  {range:'2y',  interval:'1d',  td:'1day',   size:504, intraday:false, sec:86400,   unit:0.018},
  '5Y (1wk)': {range:'5y',  interval:'1wk', td:'1week',  size:260, intraday:false, sec:604800,  unit:0.04},
  '10Y (1mo)':{range:'10y', interval:'1mo', td:'1month', size:120, intraday:false, sec:2592000, unit:0.08},
  'MAX (1mo)':{range:'max', interval:'1mo', td:'1month', size:480, intraday:false, sec:2592000, unit:0.08},  // 상장 이후 전체
  'BT (2y)':  {range:'2y',  interval:'1d',  td:'1day',  size:504, intraday:false, sec:86400,  unit:0.018}, // 백테스트 전용
  'LT (10y)': {range:'10y', interval:'1d',  td:'1day',  size:2520, intraday:false, sec:86400, unit:0.018}, // 장기 검증 전용
};

/* ---------- 기본 수학 ---------- */
const nanArr = n => new Array(n).fill(NaN);
const isF = Number.isFinite;
const nz = (x, d = 0) => isF(x) ? x : d;
const last = a => a[a.length - 1];
const sign = x => x > 0 ? 1 : x < 0 ? -1 : 0;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sum = a => a.reduce((s, v) => s + v, 0);
function mean(a){ let s = 0, n = 0; for (const v of a) if (isF(v)) { s += v; n++; } return n ? s / n : NaN; }
function std(a){ const f = a.filter(isF), n = f.length; if (n < 2) return NaN; const m = mean(f); let s = 0; for (const v of f) s += (v - m) ** 2; return Math.sqrt(s / (n - 1)); }
function median(a){ const f = a.filter(isF).sort((x, y) => x - y), n = f.length; if (!n) return NaN; return n % 2 ? f[(n - 1) / 2] : (f[n / 2 - 1] + f[n / 2]) / 2; }
const zs = a => { const m = mean(a), s = Math.max(nz(std(a)), 1e-8); return a.map(v => (v - m) / s); };
const logret = c => c.map((v, i) => i === 0 ? 0 : Math.log(Math.max(v, 1e-6)) - Math.log(Math.max(c[i - 1], 1e-6)));
function corr(x, y){ const mx = mean(x), my = mean(y); let a = 0, b = 0, c = 0;
  for (let i = 0; i < x.length; i++){ const dx = x[i] - mx, dy = y[i] - my; a += dx * dy; b += dx * dx; c += dy * dy; }
  const d = Math.sqrt(b * c); return d > 0 ? a / d : NaN; }

/* trailing 이동창 (MATLAB [p-1 0], 'Endpoints','fill') */
function roll(a, p, fn){ const n = a.length, o = nanArr(n); for (let i = p - 1; i < n; i++) o[i] = fn(a, i - p + 1, i); return o; }
const movMean = (a, p) => roll(a, p, (x, s, e) => { let t = 0; for (let k = s; k <= e; k++) t += x[k]; return t / p; });
const movSum  = (a, p) => roll(a, p, (x, s, e) => { let t = 0; for (let k = s; k <= e; k++) t += x[k]; return t; });
const movStdP = (a, p) => roll(a, p, (x, s, e) => { let m = 0; for (let k = s; k <= e; k++) m += x[k]; m /= p; let v = 0; for (let k = s; k <= e; k++) v += (x[k] - m) ** 2; return Math.sqrt(v / p); });
const movMax  = (a, p) => roll(a, p, (x, s, e) => { let t = -Infinity; for (let k = s; k <= e; k++) t = Math.max(t, x[k]); return t; });
const movMin  = (a, p) => roll(a, p, (x, s, e) => { let t = Infinity; for (let k = s; k <= e; k++) t = Math.min(t, x[k]); return t; });

/* ---------- 기존 10대 기술적 지표 ---------- */
function ema(d, p){ const n = d.length, o = nanArr(n); if (n < p) return o; const a = 2 / (p + 1);
  o[p - 1] = mean(d.slice(0, p)); for (let i = p; i < n; i++) o[i] = a * d[i] + (1 - a) * o[i - 1]; return o; }
function wilder(d, p){ const n = d.length, o = nanArr(n); if (n < p) return o;
  o[p - 1] = mean(d.slice(0, p)); for (let i = p; i < n; i++) o[i] = (o[i - 1] * (p - 1) + d[i]) / p; return o; }
function trueRange(H, L, C){ const n = C.length, t = new Array(n); t[0] = H[0] - L[0];
  for (let i = 1; i < n; i++) t[i] = Math.max(H[i] - L[i], Math.abs(H[i] - C[i - 1]), Math.abs(L[i] - C[i - 1])); return t; }
function bollinger(C, p, m){ const mid = movMean(C, p), sd = movStdP(C, p);
  return { up: mid.map((v, i) => v + m * sd[i]), mid, lo: mid.map((v, i) => v - m * sd[i]) }; }
function kamaF(C, er, f, s){ const n = C.length, o = nanArr(n); if (n <= er) return o;
  const fs = 2 / (f + 1), ss = 2 / (s + 1); o[er - 1] = C[er - 1];
  for (let i = er; i < n; i++){ const ch = Math.abs(C[i] - C[i - er]); let v = 0;
    for (let k = i - er + 1; k <= i; k++) v += Math.abs(C[k] - C[k - 1]);
    const e = ch / Math.max(v, 1e-10), sc = (e * (fs - ss) + ss) ** 2; o[i] = o[i - 1] + sc * (C[i] - o[i - 1]); }
  return o; }
function supertrend(H, L, C, p, m){ const n = C.length, up = nanArr(n), dn = nanArr(n); if (n <= p) return { up, dn };
  const atr = wilder(trueRange(H, L, C), p), bu = [], bl = [];
  for (let i = 0; i < n; i++){ const hl = (H[i] + L[i]) / 2; bu[i] = hl + m * atr[i]; bl[i] = hl - m * atr[i]; }
  const fu = bu.slice(), fl = bl.slice(), dir = new Array(n).fill(1);
  for (let i = p; i < n; i++){
    fu[i] = (bu[i] < fu[i - 1] || C[i - 1] > fu[i - 1]) ? bu[i] : fu[i - 1];
    fl[i] = (bl[i] > fl[i - 1] || C[i - 1] < fl[i - 1]) ? bl[i] : fl[i - 1];
    dir[i] = dir[i - 1] === 1 ? (C[i] < fl[i] ? -1 : 1) : (C[i] > fu[i] ? 1 : -1);
    if (dir[i] === 1) up[i] = fl[i]; else dn[i] = fu[i];
  }
  return { up, dn }; }
function avwapF(H, L, C, V, mode){ const n = C.length, o = nanArr(n); let i0 = 0;
  if (mode === '최저점') i0 = L.indexOf(Math.min(...L)); else if (mode === '최고점') i0 = H.indexOf(Math.max(...H));
  let pv = 0, vv = 0; for (let i = i0; i < n; i++){ const vi = isF(V[i]) && V[i] > 0 ? V[i] : 0; pv += (H[i] + L[i] + C[i]) / 3 * vi; vv += vi; o[i] = vv > 0 ? pv / vv : NaN; }
  return { v: o, i0, valid: vv > 0 }; }   // 거래량 정보가 없으면 계산 불가(NaN)
function macdF(C, f, s, g){ const n = C.length, ef = ema(C, f), es = ema(C, s), ml = ef.map((v, i) => v - es[i]), sl = nanArr(n);
  if (n >= s + g - 1){ const sub = ema(ml.slice(s - 1), g); for (let k = 0; k < sub.length; k++) sl[s - 1 + k] = sub[k]; }
  return { ml, sl, h: ml.map((v, i) => v - sl[i]) }; }
function rsiF(C, p){ const n = C.length, o = nanArr(n); if (n <= p) return o; const g = [], l = [];
  for (let i = 1; i < n; i++){ const d = C[i] - C[i - 1]; g.push(Math.max(d, 0)); l.push(Math.max(-d, 0)); }
  const ag = wilder(g, p), al = wilder(l, p);
  for (let i = 0; i < n - 1; i++){ if (!isF(ag[i]) || !isF(al[i])) continue;
    if (ag[i] + al[i] <= 1e-12){ o[i + 1] = NaN; continue; }   // 가격 변동이 전혀 없음 → 과매도가 아니라 계산 불가
    const rs = ag[i] / Math.max(al[i], 1e-10); o[i + 1] = 100 - 100 / (1 + rs); }
  return o; }
function adxF(H, L, C, p){ const n = C.length, adx = nanArr(n), pdi = nanArr(n), mdi = nanArr(n);
  if (n < 2 * p) return { adx, pdi, mdi }; const pdm = [], mdm = [];
  for (let i = 1; i < n; i++){ const u = H[i] - H[i - 1], d = L[i - 1] - L[i]; pdm.push(u > d && u > 0 ? u : 0); mdm.push(d > u && d > 0 ? d : 0); }
  const st = wilder(trueRange(H, L, C).slice(1), p), sp = wilder(pdm, p), sm = wilder(mdm, p), dx = [];
  for (let i = 0; i < n - 1; i++){ const a = 100 * sp[i] / Math.max(st[i], 1e-10), b = 100 * sm[i] / Math.max(st[i], 1e-10);
    pdi[i + 1] = a; mdi[i + 1] = b; dx.push(100 * Math.abs(a - b) / Math.max(a + b, 1e-10)); }
  const as = wilder(dx.slice(p - 1), p); for (let k = 0; k < as.length; k++) adx[p + k] = as[k];
  return { adx, pdi, mdi }; }
function ttmF(H, L, C, len, bm, km){ const n = C.length, bb = bollinger(C, len, bm), atr = movMean(trueRange(H, L, C), len), sqz = new Array(n);
  for (let i = 0; i < n; i++){ const ku = bb.mid[i] + km * atr[i], kl = bb.mid[i] - km * atr[i]; sqz[i] = (bb.lo[i] > kl) && (bb.up[i] < ku); }
  const hh = movMax(H, len), ll = movMin(L, len), delta = C.map((c, i) => c - (((hh[i] + ll[i]) / 2) + bb.mid[i]) / 2);
  const xb = (len + 1) / 2; let den = 0; for (let k = 1; k <= len; k++) den += (k - xb) ** 2;
  const w = []; for (let k = 1; k <= len; k++) w.push(1 / len + ((k - xb) * (len - xb)) / den);
  const mom = nanArr(n);
  for (let i = 2 * len - 2; i < n; i++){ let s = 0, ok = true;
    for (let k = 0; k < len; k++){ const v = delta[i - len + 1 + k]; if (!isF(v)) { ok = false; break; } s += w[k] * v; }
    if (ok) mom[i] = s; }
  return { mom, sqz }; }
function chopF(H, L, C, p){ const st = movSum(trueRange(H, L, C), p), mh = movMax(H, p), ml = movMin(L, p);
  return st.map((s, i) => mh[i] - ml[i] > 1e-12 ? 100 * Math.log10(s / (mh[i] - ml[i])) / Math.log10(p) : NaN); }

/* ---------- GemAI 5대 AI 패턴 엔진 ---------- */
function waveletTrend(C, levels){ const N = C.length, pad = Math.min(2 ** (levels + 1), N - 1), lft = [], rgt = [];
  for (let k = pad; k >= 1; k--) lft.push(C[k]);
  for (let k = N - 2; k >= N - 1 - pad; k--) rgt.push(C[k]);
  const cp = lft.concat(C, rgt), M = cp.length; let a = cp.slice(); const det = [];
  for (let j = 1; j <= levels; j++){ const st = 2 ** (j - 1), prev = a; a = new Array(M);
    for (let i = 0; i < M; i++) a[i] = 0.25 * prev[Math.max(0, i - st)] + 0.5 * prev[i] + 0.25 * prev[Math.min(M - 1, i + st)];
    det.push(prev.map((v, i) => v - a[i])); }
  const sig = median(det[0].map(Math.abs)) / 0.6745, th0 = sig * Math.sqrt(2 * Math.log(N)), rec = a.slice();
  for (let j = 1; j <= levels; j++){ const th = th0 / (2 ** ((j - 1) * 0.5)), d = det[j - 1];
    for (let i = 0; i < M; i++) rec[i] += sign(d[i]) * Math.max(Math.abs(d[i]) - th, 0); }
  return rec.slice(pad, pad + N); }

function waveletCausal(C, levels, minN = 16){ const N = C.length, o = nanArr(N);   // 각 시점까지의 데이터만으로 계산한 값
  for (let i = minN - 1; i < N; i++) o[i] = last(waveletTrend(C.slice(0, i + 1), levels)); return o; }
function hmmF(C, K = 3){
  const N = C.length, ret = logret(C);
  const vol = ret.map((_, t) => { const w = ret.slice(Math.max(0, t - 5), t + 1), m = sum(w) / w.length;
    return Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / w.length); });
  const mv = median(vol.filter(v => v > 0)); for (let i = 0; i < N; i++) if (vol[i] === 0) vol[i] = nz(mv, 1e-6);
  const rm = mean(ret), rs = Math.max(nz(std(ret)), 1e-8), vm = mean(vol), vs = Math.max(nz(std(vol)), 1e-8);
  const X = ret.map((r, i) => [(r - rm) / rs, (vol[i] - vm) / vs]);
  const mu = [[0.7, -0.3], [0.0, -0.7], [-0.8, 1.1]];
  const Sg = [0, 1, 2].map(() => [[0.6, 0], [0, 0.6]]);
  let A = [[0.82, 0.12, 0.06], [0.15, 0.75, 0.10], [0.10, 0.15, 0.75]];
  const pi0 = [0.34, 0.33, 0.33]; let gamma = [], filt = [];
  for (let it = 0; it < 15; it++){
    const B = X.map(() => new Array(K));
    for (let k = 0; k < K; k++){
      const a = Sg[k][0][0] + 1e-4, b = Sg[k][0][1], c = Sg[k][1][0], d = Sg[k][1][1] + 1e-4, dr = a * d - b * c;
      const dt = Math.max(dr, 1e-8), ia = d / dr, ib = -b / dr, ic = -c / dr, id = a / dr;
      for (let t = 0; t < N; t++){ const x0 = X[t][0] - mu[k][0], x1 = X[t][1] - mu[k][1];
        const q = x0 * (x0 * ia + x1 * ic) + x1 * (x0 * ib + x1 * id);
        B[t][k] = Math.exp(Math.max(-0.5 * q, -50)) / (2 * Math.PI * Math.sqrt(dt)) + 1e-12; }
    }
    const al = [], sc = [];
    al[0] = pi0.map((p, k) => p * B[0][k]); sc[0] = 1 / Math.max(sum(al[0]), 1e-12); al[0] = al[0].map(v => v * sc[0]);
    for (let t = 1; t < N; t++){ const r = [];
      for (let j = 0; j < K; j++){ let s = 0; for (let i = 0; i < K; i++) s += al[t - 1][i] * A[i][j]; r.push(s * B[t][j]); }
      sc[t] = 1 / Math.max(sum(r), 1e-12); al[t] = r.map(v => v * sc[t]); }
    const be = new Array(N); be[N - 1] = new Array(K).fill(sc[N - 1]);
    for (let t = N - 2; t >= 0; t--){ const r = [];
      for (let i = 0; i < K; i++){ let s = 0; for (let j = 0; j < K; j++) s += A[i][j] * B[t + 1][j] * be[t + 1][j]; r.push(s * sc[t]); }
      be[t] = r; }
    filt = al.map(a => a.slice());   // 필터링 확률 P(상태 | 그 시점까지의 데이터)
    gamma = al.map((a, t) => { const g = a.map((v, k) => v * be[t][k]), s = Math.max(sum(g), 1e-12); return g.map(v => v / s); });
    const xs = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let t = 0; t < N - 1; t++){ const xi = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let s = 0;
      for (let i = 0; i < K; i++) for (let j = 0; j < K; j++){ const v = al[t][i] * B[t + 1][j] * be[t + 1][j] * A[i][j]; xi[i][j] = v; s += v; }
      if (s > 0) for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) xs[i][j] += xi[i][j] / s; }
    A = xs.map(row => { const s = Math.max(sum(row), 1e-8), r = row.map(v => Math.max(v / s, 0.01)), s2 = sum(r); return r.map(v => v / s2); });
    for (let k = 0; k < K; k++){
      let sw = 0, m0 = 0, m1 = 0;
      for (let t = 0; t < N; t++){ const w = gamma[t][k]; sw += w; m0 += w * X[t][0]; m1 += w * X[t][1]; }
      sw = Math.max(sw, 1e-6); mu[k] = [m0 / sw, m1 / sw];
      let s00 = 0, s01 = 0, s11 = 0;
      for (let t = 0; t < N; t++){ const w = gamma[t][k], d0 = X[t][0] - mu[k][0], d1 = X[t][1] - mu[k][1];
        s00 += w * d0 * d0; s01 += w * d0 * d1; s11 += w * d1 * d1; }
      Sg[k] = [[s00 / sw + 0.05, s01 / sw], [s01 / sw, s11 / sw + 0.05]];
    }
  }
  // 상태 라벨 고정: 평균 수익률 최고 = 상승, 나머지 중 변동성 최고 = 하락, 남은 것 = 매집
  const bull = [0, 1, 2].reduce((b, k) => mu[k][0] > mu[b][0] ? k : b, 0);
  const rest = [0, 1, 2].filter(k => k !== bull);
  const bear = mu[rest[0]][1] >= mu[rest[1]][1] ? rest[0] : rest[1];
  const ord = [bull, rest.find(k => k !== bear), bear];
  gamma = gamma.map(g => ord.map(k => g[k])); filt = filt.map(g => ord.map(k => g[k]));
  A = ord.map(i => ord.map(j => A[i][j]));
  // 이름은 학습된 상태의 실제 평균수익률·변동성(표준화 단위)으로 결정. 억지로 상승·하락에 배정하지 않음
  const mus = ord.map(k => mu[k]), names = mus.map(([mr, mv]) =>
    `${mv > 0.4 ? '고변동' : mv < -0.3 ? '저변동' : '보통 변동'} · ${mr > 0.15 ? '상승' : mr < -0.15 ? '하락' : '방향 약함'}`);
  return { gamma, filt, A, names, mus };
}
const hmmNext = (cur, A) => [0, 1, 2].map(j => cur.reduce((s, p, i) => s + p * A[i][j], 0));

function fracDiff(C, d){ const N = C.length, lp = C.map(c => Math.log(Math.max(c, 1e-6)));
  const ml = 30, w = [1];   // 데이터 길이와 무관하게 고정 (길이에 따라 과거 값이 바뀌지 않게)
  for (let j = 1; j < ml; j++) w.push(-w[j - 1] * (d - j + 1) / j);
  const fd = nanArr(N); for (let t = ml - 1; t < N; t++){ let s = 0; for (let k = 0; k < ml; k++) s += w[k] * lp[t - k]; fd[t] = s; }
  const z = nanArr(N); let n = 0, s1 = 0, s2 = 0;   // 확장 창: 각 시점까지의 평균·표준편차로만 표준화
  for (let t = 0; t < N; t++){ if (!isF(fd[t])) continue; n++; s1 += fd[t]; s2 += fd[t] * fd[t];
    if (n >= 20){ const m = s1 / n, sd = Math.sqrt(Math.max((s2 - n * m * m) / (n - 1), 1e-16)); z[t] = (fd[t] - m) / sd; } }
  return { fd, z }; }

function dtwDist(a, b){ const n = a.length, m = b.length; let prev = new Array(m + 1).fill(Infinity); prev[0] = 0;
  for (let i = 1; i <= n; i++){ const cur = new Array(m + 1).fill(Infinity);
    for (let j = 1; j <= m; j++) cur[j] = Math.abs(a[i - 1] - b[j - 1]) + Math.min(prev[j], cur[j - 1], prev[j - 1]);
    prev = cur; }
  return prev[m] / (n + m); }
function dtwPattern(C, q, pl, K = 5){ const N = C.length; if (N < q * 2 + pl + 5) return { ok: false };
  const qn = zs(C.slice(N - q)), cands = [];
  const lens = [...new Set([Math.round(q * 0.75), q, Math.round(q * 1.35)])], lim = N - q - pl;
  for (const Lc of lens){ if (Lc < 6) continue;
    for (let s = 0; s + Lc <= lim; s++){ const e = s + Lc - 1; cands.push({ s, e, d: dtwDist(qn, zs(C.slice(s, e + 1))) }); } }
  if (!cands.length) return { ok: false };
  cands.sort((a, b) => a.d - b.d);
  const pick = [];   // 서로 겹치지 않는 유사 구간 최대 K개
  for (const c of cands){ if (pick.length >= K) break; if (pick.every(p => c.e < p.s - 2 || c.s > p.e + 2)) pick.push(c); }
  const sims = pick.map(p => clamp(100 * Math.exp(-p.d * 1.4), 0, 99)), wts = sims.map(x => x + 1e-6), ws = sum(wts);
  const paths = pick.map(p => { const a = Math.max(C[p.e], 1e-6), r = []; for (let k = 1; k <= pl; k++) r.push(C[p.e + k] / a); return r; });
  const avg = []; for (let k = 0; k < pl; k++) avg.push(sum(paths.map((pa, i) => pa[k] * wts[i])) / ws);
  const rets = paths.map(pa => (last(pa) - 1) * 100), up = rets.filter(r => r > 0).length, dn = rets.filter(r => r < 0).length;
  return { ok: true, twin: [pick[0].s, pick[0].e], proj: avg.map(r => last(C) * r), sim: mean(sims), bestSim: sims[0],
    k: pick.length, up, dn, agree: Math.abs(up - dn) / pick.length, lo: Math.min(...rets), hi: Math.max(...rets) }; }

// D: 대상 {t, c}, macro: {이름: {t, c}} — 같은 날짜(봉)끼리만 비교. sym과 같은 자산은 제외
function leadLag(D, macro, maxLag, sym){ const res = { ok: false, leader: '', lag: 1, r: 0, sig: [], dir: '', signif: false, thr: 0 };
  const N = D.c.length, names = Object.keys(macro || {}).filter(nm => nm !== sym && macro[nm] && macro[nm].t && macro[nm].c); if (!names.length) return res;
  const comp = new Array(N).fill(0), tIdx = new Map(D.t.map((x, i) => [x, i])); let ws = 0, best = -1;
  for (const nm of names){ const a = alignRet([{ t: D.t, c: D.c }, macro[nm]]), cl = a.t.length; if (cl < maxLag + 30) continue;
    const tz = zs(a.r[0]), mz = zs(a.r[1]);
    for (let lag = 1; lag <= maxLag; lag++){ const r = corr(mz.slice(0, cl - lag), tz.slice(lag)); if (!isF(r)) continue;
      const thr = 3.0 / Math.sqrt(cl - lag);   // 자산 수 × 시차 수만큼 검정 → 보수적 기준
      if (Math.abs(r) > best){ best = Math.abs(r); res.leader = nm; res.lag = lag; res.r = r; res.thr = thr; res.signif = Math.abs(r) > thr; }
      if (Math.abs(r) > Math.max(0.15, thr)){ for (let k = lag; k < cl; k++){ const i = tIdx.get(a.t[k]); if (i !== undefined) comp[i] += r * mz[k - lag]; } ws += Math.abs(r); } } }
  if (best < 0) return res;
  if (ws > 0) for (let i = 0; i < N; i++) comp[i] /= ws;
  const e = last(comp); res.ok = true; res.sig = comp; res.n = names.length;
  res.dir = !res.signif ? '유의한 선행관계 없음' : e > 0.15 ? '상승 전이 우세' : e < -0.15 ? '하락 전이 경고' : '중립/혼조'; return res; }

/* ---------- 보유 신호 배열 → 성과 (종가 기준, pos[i]=1 이면 i→i+1 보유) ---------- */
// opt.cost: 편도 거래비용(비율), opt.rf: 날짜별 일간 무위험 이자(현금일 때 적용)
// opt.exec === 'open' 이고 opt.O(수정 시가)가 있으면: 종가에 나온 신호를 다음 날 시가에 체결 (밤사이 구간은 이전 보유 상태로)
function simPos(C, pos, from, to, opt = {}){ const cost = opt.cost || 0, rf = opt.rf, O = opt.O, open = opt.exec === 'open' && O;
  let eq = 1, peak = 1, mdd = 0, inB = 0, trades = 0, prev = 0; const path = [1];
  for (let i = from + 1; i <= to; i++){ const p = pos[i - 1] ? 1 : 0;
    if (open){ const ok = isF(O[i]) && O[i] > 0, g1 = prev ? (ok ? O[i] / C[i - 1] : C[i] / C[i - 1]) : 1, g2 = p && ok ? C[i] / O[i] : 1;
      if (p !== prev){ eq *= 1 - cost; if (p) trades++; }
      eq *= g1 * g2; if (!prev && !p && rf && isF(rf[i])) eq *= 1 + rf[i]; if (p) inB++; prev = p; }
    else { if (p !== prev){ eq *= 1 - cost; if (p) trades++; prev = p; }
      if (p){ eq *= C[i] / C[i - 1]; inB++; } else if (rf && isF(rf[i])) eq *= 1 + rf[i]; }
    peak = Math.max(peak, eq); mdd = Math.min(mdd, eq / peak - 1); path.push(eq); }
  const yrs = (to - from) / 252;
  return { total: (eq - 1) * 100, cagr: yrs > 0.5 ? (Math.pow(eq, 1 / yrs) - 1) * 100 : NaN, mdd: mdd * 100,
    exposure: inB / Math.max(1, to - from) * 100, trades, path }; }
// 단기국채 수익률(^IRX, 연 %)을 각 날짜의 일간 이자로 (이전 값 유지)
function rfAlign(t, irx){ if (!irx || !irx.t || !irx.t.length) return null; const out = new Array(t.length); let j = 0, y = NaN;
  for (let i = 0; i < t.length; i++){ while (j < irx.t.length && irx.t[j] <= t[i]){ if (isF(irx.c[j])) y = irx.c[j]; j++; } out[i] = isF(y) ? y / 100 / 252 : 0; }
  return out; }
const adjOf = d => d.ac && d.ac.length === d.c.length ? d.ac : d.c;   // 배당 반영 수정종가 (없으면 종가)
const adjOpenOf = d => { const A = adjOf(d); return d.o && d.o.length === d.c.length ? d.o.map((x, i) => isF(x) && d.c[i] > 0 ? x * A[i] / d.c[i] : NaN) : null; };   // 수정 시가
// 연도별 수익률: path[k]는 t[from + k]일의 누적 자산
function yearlyRet(path, t, from){ const out = {}; let prevEq = path[0], prevY = null;
  for (let k = 0; k < path.length; k++){ const y = new Date(t[from + k] * 1000).getUTCFullYear(); if (prevY !== null && y !== prevY){ out[prevY] = path[k - 1] / prevEq - 1; prevEq = path[k - 1]; } prevY = y; }
  if (prevY !== null) out[prevY] = path[path.length - 1] / prevEq - 1; return out; }
// [3] 이 앱에서 지금까지 시험한 규칙 (다중 검정 경고용 · 새 규칙을 시험할 때마다 추가)
const RULE_VER = '2.1 (2026-11-29)';
const RULES_TESTED = ['구 레이더(GemAI 앙상블)', '레이더 규칙', '레이더 2.0', '200일선', '12개월 모멘텀', 'CHOP 돌파', 'CHOP 복귀', 'CHOP 복귀+200일선', '시장 위험 필터',
  '더블 히트', '장기 매물대 돌파', 'BII 다이버전스', '거래량 급증'];
// 고정 혼합: 매일 자산 w, 현금 1−w로 맞춤 (레이더와 같은 평균 투자 비중의 기준선 — 낮은 낙폭이 "예측력" 덕인지 "현금 비중" 덕인지 구분)
function simMix(C, w, from, to, opt = {}){ const rf = opt.rf; let eq = 1, peak = 1, mdd = 0; const path = [1];
  for (let i = from + 1; i <= to; i++){ eq *= 1 + w * (C[i] / C[i - 1] - 1) + (1 - w) * (rf && isF(rf[i]) ? rf[i] : 0); peak = Math.max(peak, eq); mdd = Math.min(mdd, eq / peak - 1); path.push(eq); }
  const yrs = (to - from) / 252; return { total: (eq - 1) * 100, cagr: (Math.pow(eq, 1 / Math.max(yrs, 1e-9)) - 1) * 100, mdd: mdd * 100, exposure: w * 100, trades: 0, path }; }
// 요소 제거 비교: 레이더 2.0의 재료를 하나씩만 쓴 보유 규칙 (점수 합산이 단순 규칙보다 나은지 확인용 · 고르는 용도 아님)
function radar2Parts(s){ const N = s.score.length;
  return { st: s.up.map((u, i) => isF(s.score[i]) && u ? 1 : 0), lt: s.lt.map((v, i) => isF(s.score[i]) && v > 0 ? 1 : 0), both: s.up.map((u, i) => isF(s.score[i]) && u && s.lt[i] > 0 ? 1 : 0) }; }
function simplePos(C){ const sma = movMean(C, 200);
  return { ma: C.map((c, i) => isF(sma[i]) && c > sma[i] ? 1 : 0), mom: C.map((c, i) => i >= 252 && c > C[i - 252] ? 1 : 0), bh: C.map(() => 1) }; }

/* ---------- 상관관계 지표 4종 ----------
   원칙: ① 가격이 아닌 로그수익률 ② 창 60일 이상 ③ 상관 유의성은 Fisher 변환 ④ 장기 평균 대비 z로 판단 */
const fz = r => Math.atanh(clamp(r, -0.999999, 0.999999));
function alignRet(list){   // 공통 거래일만 남기고 로그수익률로 변환
  const maps = list.map(x => { const m = new Map(); x.t.forEach((d, i) => m.set(d, x.c[i])); return m; });
  const dates = list[0].t.filter(d => maps.every(m => m.has(d))), t = [], r = list.map(() => []);
  for (let k = 1; k < dates.length; k++){ t.push(dates[k]); maps.forEach((m, j) => r[j].push(Math.log(m.get(dates[k]) / m.get(dates[k - 1])))); }
  return { t, r };
}
function wcorr(x, y, s, e){ const n = e - s + 1; let mx = 0, my = 0;
  for (let k = s; k <= e; k++){ mx += x[k]; my += y[k]; } mx /= n; my /= n;
  let a = 0, b = 0, c = 0; for (let k = s; k <= e; k++){ const dx = x[k] - mx, dy = y[k] - my; a += dx * dy; b += dx * dx; c += dy * dy; }
  return { r: b > 0 && c > 0 ? a / Math.sqrt(b * c) : NaN, beta: b > 0 ? a / b : NaN, mx, my, syy: c, sxy: a }; }
// ① 시장 베타 + 고유 움직임: 직전 60일로 추정한 베타로 오늘 잔차 계산(표본 밖)
function betaResid(rs, rm, W = 60){
  const n = rs.length, beta = nanArr(n), rho = nanArr(n), z = nanArr(n), z5 = nanArr(n), e = nanArr(n);
  for (let i = W; i < n; i++){ const w = wcorr(rm, rs, i - W, i - 1), b = w.beta, a = w.my - b * w.mx;
    const sg = Math.sqrt(Math.max(w.syy - b * w.sxy, 1e-12) / (W - 2));
    beta[i] = b; rho[i] = w.r; e[i] = rs[i] - a - b * rm[i]; z[i] = e[i] / sg;
    if (i >= W + 4){ let se = 0; for (let k = i - 4; k <= i; k++) se += e[k]; z5[i] = se / (sg * Math.sqrt(5)); } }
  return { beta, rho, z, z5, W };
}
// ② 시장 평균 상관(업종·자산 ETF 묶음): 쌍별 상관을 Fisher z로 평균 → 1년 이력 대비 z
function stressSeries(R, W = 60, L = 252){
  const n = R[0].length, k = R.length, avg = nanArr(n), mu = nanArr(n), up = nanArr(n), z = nanArr(n);
  for (let i = W - 1; i < n; i++){ let s = 0, c = 0;
    for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++){ const r = wcorr(R[a], R[b], i - W + 1, i).r; if (isF(r)){ s += fz(r); c++; } }
    avg[i] = c ? Math.tanh(s / c) : NaN; }
  for (let i = W - 1; i < n; i++){ const s0 = Math.max(W - 1, i - L + 1); if (i - s0 + 1 < 120) continue;
    const h = avg.slice(s0, i + 1).filter(isF).map(fz), m = mean(h), sd = Math.max(nz(std(h)), 1e-6);
    mu[i] = Math.tanh(m); up[i] = Math.tanh(m + 1.5 * sd); z[i] = (fz(avg[i]) - m) / sd; }
  return { avg, mu, up, z, k, W };
}
// ③ 자기상관 + 분산비율(Lo-MacKinlay, 이분산 보정 z*)
function vrStat(x, q){ const n = x.length, mu = mean(x); let sa = 0; for (const v of x) sa += (v - mu) ** 2;
  let sc = 0, S = 0; for (let t = 0; t < n; t++){ S += x[t]; if (t >= q) S -= x[t - q]; if (t >= q - 1) sc += (S - q * mu) ** 2; }
  const vr = (sc / (q * (n - q + 1) * (1 - q / n))) / (sa / (n - 1));
  let th = 0; for (let j = 1; j < q; j++){ let num = 0; for (let t = j; t < n; t++) num += (x[t] - mu) ** 2 * (x[t - j] - mu) ** 2;
    th += (2 * (q - j) / q) ** 2 * (n * num / (sa * sa)); }
  return { vr, z: (vr - 1) * Math.sqrt(n / th), band: 1.96 * Math.sqrt(th / n) }; }
function acSeries(r, Wn = 250, q = 5){ const n = r.length, ac1 = nanArr(n), vr = nanArr(n), vz = nanArr(n), band = nanArr(n);
  for (let i = Wn - 1; i < n; i++){ const x = r.slice(i - Wn + 1, i + 1); ac1[i] = corr(x.slice(0, -1), x.slice(1));
    const v = vrStat(x, q); vr[i] = v.vr; vz[i] = v.z; band[i] = v.band; }
  return { ac1, vr, vz, band, Wn, q }; }
// ④ 관계 붕괴: 60일 상관 vs 1년 상관 (Fisher z 차이)
function breakSeries(rs, re, Ws = 60, Wl = 252){ const n = rs.length, rS = nanArr(n), rL = nanArr(n), zd = nanArr(n);
  const se = Math.sqrt(1 / (Ws - 3) + 1 / (Wl - 3));
  for (let i = Ws - 1; i < n; i++){ rS[i] = wcorr(rs, re, i - Ws + 1, i).r;
    if (i >= Wl - 1){ rL[i] = wcorr(rs, re, i - Wl + 1, i).r; zd[i] = (fz(rS[i]) - fz(rL[i])) / se; } }
  return { rS, rL, zd, Ws, Wl }; }
const SECTOR_ETF = { NVDA: 'SOXX', AMD: 'SOXX', AVGO: 'SOXX', INTC: 'SOXX', MU: 'SOXX', TSM: 'SOXX', QCOM: 'SOXX', ARM: 'SOXX',
  AAPL: 'XLK', MSFT: 'XLK', ORCL: 'XLK', CRM: 'XLK', ADBE: 'XLK', PLTR: 'XLK', GOOGL: 'XLC', GOOG: 'XLC', META: 'XLC', NFLX: 'XLC',
  AMZN: 'XLY', TSLA: 'XLY', HD: 'XLY', JPM: 'XLF', BAC: 'XLF', GS: 'XLF', XOM: 'XLE', CVX: 'XLE', LLY: 'XLV', UNH: 'XLV', JNJ: 'XLV', SPY: 'QQQ', QQQ: 'SPY' };
Object.assign(SECTOR_ETF, { MRK: 'XLV', AZN: 'XLV', NVS: 'XLV', AMGN: 'XLV', GILD: 'XLV', TMO: 'XLV', ABBV: 'XLV',
  AMAT: 'SOXX', LRCX: 'SOXX', TXN: 'SOXX', KLAC: 'SOXX', ASML: 'SOXX', CSCO: 'XLK', PANW: 'XLK', CRWD: 'XLK', IBM: 'XLK', SAP: 'XLK', ANET: 'XLK', DELL: 'XLK',
  MS: 'XLF', WFC: 'XLF', AXP: 'XLF', C: 'XLF', TD: 'XLF', RY: 'XLF', HSBC: 'XLF', MUFG: 'XLF', V: 'XLF', MA: 'XLF', 'BRK-B': 'XLF',
  GE: 'XLI', CAT: 'XLI', RTX: 'XLI', GEV: 'XLI', SHEL: 'XLE', LIN: 'XLB', BHP: 'XLB', DIS: 'XLC',
  WMT: 'XLP', COST: 'XLP', KO: 'XLP', PG: 'XLP', PM: 'XLP', TM: 'XLY', BABA: 'EEM' });
const etfFor = sym => SECTOR_ETF[sym] || 'QQQ';
function stressFrom(D, list){ const sl = list.filter(x => D[x]); if (sl.length < 3) return null;
  const a = alignRet(sl.map(x => D[x])); return a.r[0].length >= 90 ? { t: a.t, ...stressSeries(a.r, 60, 252), syms: sl } : null; }
function corrSuite(o){
  const T = o.D[o.sym]; if (!T) return { err: '종목 일봉 데이터를 불러오지 못했습니다.' };
  const out = { sym: o.sym, etf: o.etf }, ret20 = x => (last(x.c) / x.c[x.c.length - 21] - 1) * 100;
  if (o.D.SPY && o.sym !== 'SPY'){ const a = alignRet([T, o.D.SPY]); if (a.r[0].length >= 90) out.beta = { t: a.t, ...betaResid(a.r[0], a.r[1], 60) }; }
  out.stress = o.stressRes !== undefined ? o.stressRes : stressFrom(o.D, o.stressList || o.watch);
  if (o.D.SPY) out.spy20 = ret20(o.D.SPY);
  { const a = alignRet([T]); if (a.r[0].length >= 260) out.ac = { t: a.t, ...acSeries(a.r[0], 250, 5) }; }
  if (o.D[o.etf] && o.etf !== o.sym){ const a = alignRet([T, o.D[o.etf]]);
    if (a.r[0].length >= 90){ out.brk = { t: a.t, ...breakSeries(a.r[0], a.r[1], 60, 252) }; out.rel20 = ret20(T) - ret20(o.D[o.etf]); } }
  return out;
}

/* ---------- 종합 의사결정 (일봉 기준) ---------- */
const tail = (d, n) => { const s0 = Math.max(0, d.c.length - n), f = a => a.slice(s0);
  return { t: f(d.t), o: f(d.o), h: f(d.h), l: f(d.l), c: f(d.c), v: f(d.v), ac: d.ac ? f(d.ac) : undefined, live: d.live }; };
function toWeekly(d){ const o = { t: [], o: [], h: [], l: [], c: [], v: [] };
  d.t.forEach((x, i) => { const wk = x - ((new Date(x * 1000).getUTCDay() + 6) % 7) * 86400, n = o.t.length;
    if (n && o.t[n - 1] === wk){ o.h[n - 1] = Math.max(o.h[n - 1], d.h[i]); o.l[n - 1] = Math.min(o.l[n - 1], d.l[i]); o.c[n - 1] = d.c[i]; o.v[n - 1] += d.v[i]; }
    else { o.t.push(wk); o.o.push(d.o[i]); o.h.push(d.h[i]); o.l.push(d.l[i]); o.c.push(d.c[i]); o.v.push(d.v[i]); } });
  return o; }
function pivots(H, L, look = 60, k = 3){ const N = H.length, lows = [], highs = [];
  for (let i = Math.max(k, N - look); i < N - k; i++){ let isL = true, isH = true;
    for (let j = i - k; j <= i + k; j++){ if (L[j] < L[i]) isL = false; if (H[j] > H[i]) isH = false; }
    if (isL) lows.push(L[i]); if (isH) highs.push(H[i]); }
  return { lows, highs }; }
function mergeLevels(list, gap){ const out = [];   // 가까운 가격대는 하나로 합침
  for (const [nm, v] of list){ const p = out[out.length - 1];
    if (p && Math.abs(p[1] - v) < gap){ if (!p[0].includes(nm)) p[0] += '·' + nm; } else out.push([nm, v]); }
  return out; }
function deskEngine(o){
  const d = o.d, C = d.c, H = d.h, L = d.l, N = C.length, px = last(C);
  const tr = trueRange(H, L, C), atr = last(wilder(tr, 14)), atr22 = last(wilder(tr, 22));
  const e20 = last(ema(C, 20)), s50 = N >= 50 ? last(movMean(C, 50)) : NaN, s200 = N >= 200 ? last(movMean(C, 200)) : NaN;
  const bb = bollinger(C, 20, 2), st = supertrend(H, L, C, 10, 3.0), stUp = last(st.up), stDn = last(st.dn);
  const w6 = tail(d, 126), av = last(avwapF(w6.h, w6.l, w6.c, w6.v, '최저점').v);
  const hi20 = Math.max(...H.slice(-20)), lo20 = Math.min(...L.slice(-20)), hi52 = Math.max(...H.slice(-252));
  const chand = Math.max(...H.slice(-22)) - 3 * atr22;
  const sd = nz(std(logret(C).slice(-60)), 0.02), mv5 = Math.exp(sd * Math.sqrt(5)) - 1;
  const mom12 = N > 252 ? px / C[N - 1 - 252] - 1 : NaN, rsi = last(rsiF(C, 14)), fdz = last(fracDiff(C, 0.35).z), pv = pivots(H, L, 60, 3);
  const sup = mergeLevels([['20일 지수이평', e20], ['50일선', s50], ['볼린저 중심', last(bb.mid)], ['저점 AVWAP', av], ['Supertrend', stUp],
    ['200일선', s200], ['20일 저점', lo20], ...pv.lows.map(x => ['스윙 저점', x])].filter(x => isF(x[1]) && x[1] < px * 0.998).sort((a, b) => b[1] - a[1]), 0.3 * atr);
  const res = mergeLevels([['20일 고점', hi20], ['볼린저 상단', last(bb.up)], ['52주 고점', hi52], ['50일선', s50], ['200일선', s200],
    ['Supertrend 저항', stDn], ['20일 지수이평', e20], ...pv.highs.map(x => ['스윙 고점', x])].filter(x => isF(x[1]) && x[1] > px * 1.002).sort((a, b) => a[1] - b[1]), 0.3 * atr);

  // 근거별 점수 (-2 ~ +2) · 근거가 강한 순서로 비중 배정
  const comps = [], f1 = (x, dg = 1) => (x >= 0 ? '+' : '') + x.toFixed(dg);
  const r2 = o.r2 || {}, has2 = isF(r2.lt), dr = o.dr || {};
  comps.push({ name: '장기 추세', s: has2 ? r2.lt * 2 : NaN, w: 0.30,
    txt: has2 ? `12-1개월 모멘텀 ${f1(r2.mom * 100)}% · 200일선 ${r2.aboveMA ? '위' : '아래'}` : '1년 이상 일봉 필요' });
  comps.push({ name: '중기 추세', s: isF(stUp) ? 2 : -2, w: 0.20, txt: isF(stUp) ? `Supertrend 상승 · 기준선 $${stUp.toFixed(2)}` : `Supertrend 하락 · 저항 $${nz(stDn).toFixed(2)}` });
  comps.push({ name: '단기 반전', s: has2 ? r2.rev * 2 : NaN, w: 0.10,
    txt: has2 ? `최근 1개월 ${f1(r2.r21 * 100)}% (${f1(r2.z21)}σ) · 많이 빠지면 가점, 급등하면 감점` : '-' });
  comps.push({ name: '구 레이더', s: isF(dr.close) ? clamp(dr.finalScore / 30, -2, 2) : NaN, w: 0,
    txt: isF(dr.close) ? `${f1(dr.finalScore, 0)}점 · 일괄 검증에서 효과 없음 → 비중 0 (참고만)` : '계산 생략' });
  let cs = 0, shock = false, danger = false, alertVol = false; const cflags = [], c = o.corr || {};
  const fOn = o.filterOn !== false;   // 일괄 검증에서 효과가 없다고 나오면 꺼짐
  if (c.stress){ const z = last(c.stress.z);
    if (isF(z) && z >= 1.5) alertVol = true;   // 경보 뒤 변동성이 커지는 경향(일괄 검증 D)은 확인됨 → 방향 판단이 아니라 수량 조절에 씀
    if (isF(z) && z >= 1.5 && c.spy20 < 0){ if (fOn){ cs -= 2; danger = true; cflags.push('시장 동반 하락 위험'); } else cflags.push('시장 동반 하락 신호(방향 예측 효과 없음 → 판단 미반영, 수량만 축소)'); }
    else if (isF(z) && z >= 1.5){ if (fOn){ cs -= 1; cflags.push('종목 간 상관 급등'); } else cflags.push('상관 급등 신호(판단 미반영, 수량만 축소)'); } }
  if (c.beta){ const z5 = last(c.beta.z5), z1 = last(c.beta.z);
    if (Math.abs(nz(z5)) >= 2.5 || Math.abs(nz(z1)) >= 2.5){ shock = true; cflags.push(`고유 움직임 ${f1(nz(z5))}σ(5일)`); if (nz(z5) < 0) cs -= 1; } }
  if (c.brk){ const zd = last(c.brk.zd); if (isF(zd) && zd <= -2 && nz(c.rel20) < 0){ cs -= 1; cflags.push(`${c.etf} 대비 이탈·약세`); } }
  comps.push({ name: '상관 리스크', s: Math.max(cs, -2), w: 0.15, txt: cflags.length ? cflags.join(', ') : '특이 신호 없음' });
  const act = comps.filter(x => isF(x.s)), W = sum(act.map(x => x.w)), T = W ? sum(act.map(x => x.w * x.s)) / W : 0;
  const agree = W ? sum(act.filter(x => x.s !== 0 && sign(x.s) === sign(T)).map(x => x.w)) / W : 0;

  const STANCE = [[1.0, '매수 검토 가능', '#00E676'], [0.4, '눌림목 분할 매수 검토', '#26A69A'], [-0.4, '관망', '#FFCA28'],
    [-1.0, '보유분 점검 · 비중 축소 검토', '#FF9100'], [-Infinity, '회피 · 보유분 청산 검토', '#FF5252']];
  let lv = STANCE.findIndex(x => T >= x[0]); const caps = [], rawLv = lv;
  if (lv === 0 && !(isF(stUp) && (!isF(s200) || px > s200))){ lv = 1; caps.push('중기·장기 추세가 모두 상승일 때만 "매수 검토 가능"으로 올립니다'); }
  if (danger && lv < 2){ lv = 2; caps.push('시장 동반 하락 위험(업종·자산 ETF 기준)으로 관망 이하로 제한'); }
  if (shock && lv === 0){ lv = 1; caps.push('큰 고유 움직임이 있어 뉴스·실적을 먼저 확인하세요'); }
  let volScale = r2.volScale || 1; if (volScale < 1) caps.push('최근 변동성이 평소의 1.5배 이상 → 계산 수량 50% 축소');
  if (alertVol && !fOn){ volScale *= 0.5; caps.push('시장 동반 경보(경보 뒤 변동성 증가 경향) → 계산 수량 50% 축소 · 매수 여부 판단에는 미반영'); }
  const conf = Math.abs(T) >= 1 && agree >= 0.7 ? '높음' : Math.abs(T) >= 0.4 && agree >= 0.55 ? '보통' : '낮음';

  // 매수 계획
  let plan;
  if (!isF(stUp) && (!isF(s200) || px < s200)){
    const trig = isF(stDn) ? stDn : (res[0] ? res[0][1] : px + atr), stop = trig - 2 * atr, R = trig - stop;
    const t1c = res.find(x => x[1] >= trig + 1.5 * R), t1 = t1c ? t1c[1] : trig + 2 * R;
    plan = { mode: 'confirm', atr, entry: trig, stop, t1, t1src: t1c ? t1c[0] : '위험 대비 2배', t2: Math.max(trig + 3 * R, t1 + atr), rr: (t1 - trig) / R };
  } else {
    const s1 = sup[0], s2 = sup.find(x => x[1] < (s1 ? s1[1] - 0.3 * atr : px));
    let top = s1 ? s1[1] : px - 0.5 * atr, bot = s2 ? Math.max(s2[1], top - 1.5 * atr) : top - atr, stop;
    if (isF(stUp)){   // Supertrend 아래로 내려가면 청산 규칙에 걸리므로 매수 구간은 그 위로 제한
      bot = Math.max(bot, stUp); if (top < bot + 0.2 * atr) top = Math.min(px, bot + 0.5 * atr);
      stop = stUp - 0.3 * atr;
    } else stop = bot - 0.5 * atr;
    stop = Math.max(stop, bot - 2.5 * atr);
    const entry = (top + bot) / 2, R = entry - stop;
    const t1c = res.find(x => x[1] >= entry + 1.5 * R), t1 = t1c ? t1c[1] : entry + 2 * R;
    const near = res[0] && res[0][1] < entry + 1.5 * R ? res[0] : null;
    plan = { mode: 'pullback', atr, top, bot, entry, stop, t1, t1src: t1c ? t1c[0] : '위험 대비 2배', t2: Math.max(entry + 3 * R, t1 + atr), rr: (t1 - entry) / R,
      s1name: s1 ? s1[0] : '현재가 부근', s2name: s2 ? s2[0] : 'ATR 기준', near, nearRR: near ? (near[1] - entry) / R : NaN };
  }
  // 보유 중일 때 (매도 계획)
  const hot = []; if (rsi > 72) hot.push(`RSI ${rsi.toFixed(0)} 과매수`); if (fdz > 2) hot.push(`분수차분 z ${fdz.toFixed(1)} 과열`); if (px > last(bb.up)) hot.push('볼린저 상단 위');
  const sell = { trail: stUp, chand, broken: !isF(stUp), stDn, tp: res.slice(0, 2), hot };

  // 한 줄 요약
  const $2 = x => '$' + x.toFixed(2);
  let summary = `${comps[0].txt}, 중기 추세는 ${isF(stUp) ? '상승' : '하락'}입니다. `;
  if (lv <= 1) summary += plan.mode === 'pullback'
    ? `규칙상 매수를 검토할 수 있는 쪽이며, ${$2(plan.bot)}~${$2(plan.top)} 구간에서 나눠 사고 ${$2(plan.stop)} 아래에서 손절하는 계획의 위험:보상은 1:${plan.rr.toFixed(1)}입니다.`
    : `다만 아직 하락 구간이라 종가가 ${$2(plan.entry)} 위로 올라선 뒤에 매수를 검토하는 것이 규칙상 결론입니다.`;
  else if (lv === 2){ summary += T >= 0.4 ? '강세 근거가 우세하지만 아래 ※ 제한 조건에 걸려 관망이 규칙상 결론입니다. ' : '근거가 엇갈려 관망이 규칙상 결론입니다. ';
    summary += plan.mode === 'pullback' ? `산다면 ${$2(plan.bot)}~${$2(plan.top)} 눌림 구간까지 기다리는 방법이 있습니다.` : `종가가 ${$2(plan.entry)} 위로 올라서면 다시 검토하세요.`; }
  else summary += `약세 근거가 우세합니다. 보유 중이라면 ${sell.broken ? '이미 중기 추세가 꺾인 상태라 비중 점검' : `${$2(sell.trail)} 이탈 시 청산`}을 고려할 수 있고, 신규 매수는 ${plan.mode === 'confirm' ? `종가 ${$2(plan.entry)} 위 확인 전까지` : '추세 회복 전까지'} 보류가 규칙상 결론입니다.`;
  return { sdAnn: sd * Math.sqrt(252), rawStance: STANCE[rawLv][1], rawColor: STANCE[rawLv][2], volScale, px, atr, mv5, T, agree, conf, stance: STANCE[lv][1], color: STANCE[lv][2], caps, comps, plan, sell, summary, sup: sup.slice(0, 3), res: res.slice(0, 3) };
}

/* ---------- 꼬리 위험: 과거 · 정규 · Cornish-Fisher · 르장드르 PCE(L-모멘트) · 에르미트 PCE · 극값 이론(GPD) ---------- */
const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
const legC = (r, k) => (((r - k) % 2) ? -1 : 1) * binom(r, k) * binom(r + k, k);   // 이동 르장드르 P*_r(u)의 u^k 계수
function lmoments(x, R = 6){   // 표본 L-모멘트 λ1..λR (확률가중모멘트 경유, Hosking 1990)
  const sv = x.slice().sort((a, b) => a - b), n = sv.length, b = [];
  for (let r = 0; r < R; r++){ let acc = 0; for (let i = 0; i < n; i++){ let w = 1; for (let j = 0; j < r; j++) w *= (i - j) / (n - 1 - j); acc += w * sv[i]; } b.push(acc / n); }
  return Array.from({ length: R }, (_, r) => { let v = 0; for (let k = 0; k <= r; k++) v += legC(r, k) * b[k]; return v; }); }
const phiN = z => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
function invPhi(p){   // Acklam 근사 (오차 ~1e-9)
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239],
    b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
    c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
    d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416], pl = 0.02425;
  if (p < pl){ const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) return -invPhi(1 - p);
  const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
function hermite(z, K){ const h = [1, z]; for (let k = 1; k < K; k++) h.push(z * h[k] - k * h[k - 1]); return h.slice(0, K + 1); }
function solveLS(Xm, y){   // 최소제곱 (정규방정식 + 가우스 소거)
  const m = Xm[0].length, A = Array.from({ length: m }, () => new Array(m + 1).fill(0));
  for (let i = 0; i < Xm.length; i++) for (let j = 0; j < m; j++){ A[j][m] += Xm[i][j] * y[i]; for (let k = 0; k < m; k++) A[j][k] += Xm[i][j] * Xm[i][k]; }
  for (let c = 0; c < m; c++){ let pv = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[pv][c])) pv = r; [A[c], A[pv]] = [A[pv], A[c]];
    for (let r = 0; r < m; r++) if (r !== c){ const f = A[r][c] / A[c][c]; for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k]; } }
  return A.map((row, i) => row[m] / row[i]); }
function tailRisk(x){   // x: 일간 수익률 (비율). 반환값의 VaR·ES는 손실을 양수로 표시
  const n = x.length; if (n < 120) return null;
  const sv = x.slice().sort((a, b) => a - b), mu = mean(x), sd = nz(std(x));
  let m3 = 0, m4 = 0; for (const v of x){ const z = (v - mu) / sd; m3 += z ** 3; m4 += z ** 4; }
  const S = m3 / n, K = m4 / n - 3, lam = lmoments(x, 6), out = { n, mu, sd, skew: S, exkurt: K, t3: lam[2] / lam[1], t4: lam[3] / lam[1], rows: [] };
  const P = [0.05, 0.01], add = (name, f, note) => out.rows.push({ name, note, v: P.map(p => f(p)) });
  // 1) 과거 실제
  add('과거 실제', p => { const k = Math.max(1, Math.floor(p * n)); return [-sv[k - 1], -mean(sv.slice(0, k))]; }, '데이터 그대로');
  // 2) 정규분포
  add('정규분포', p => { const z = invPhi(p); return [-(mu + sd * z), -(mu - sd * phiN(z) / p)]; }, '평균·표준편차만');
  // 3) Cornish-Fisher (왜도·첨도 보정)
  const cfq = u => { const z = invPhi(u); return mu + sd * (z + (z * z - 1) * S / 6 + (z ** 3 - 3 * z) * K / 24 - (2 * z ** 3 - 5 * z) * S * S / 36); };
  add('Cornish-Fisher', p => { let a = 0; const G = 400; for (let g = 0; g < G; g++) a += cfq(p * (g + 0.5) / G); return [-cfq(p), -a / G]; }, '왜도·첨도 보정');
  // 4) 르장드르 PCE: Q(u) = Σ (2r+1) λ_{r+1} P*_r(u)  (균등 germ, 계수 = L-모멘트)
  const legQ = u => { let q = 0; for (let r = 0; r < 6; r++){ let pr = 0; for (let k = 0; k <= r; k++) pr += legC(r, k) * u ** k; q += (2 * r + 1) * lam[r] * pr; } return q; };
  const legInt = p => { let q = 0; for (let r = 0; r < 6; r++){ let pr = 0; for (let k = 0; k <= r; k++) pr += legC(r, k) * p ** (k + 1) / (k + 1); q += (2 * r + 1) * lam[r] * pr; } return q / p; };
  add('르장드르 PCE', p => [-legQ(p), -legInt(p)], 'L-모멘트 6개 항 (최대 5차)');
  // 5) 에르미트 PCE: X = Σ a_k He_k(ξ), ξ = Φ⁻¹(경험 누적확률)  — 최소제곱 사영
  const KH = 6, Xm = sv.map((_, i) => hermite(invPhi((i + 0.5) / n), KH)), a = solveLS(Xm, sv);
  out.herm = a;
  add('에르미트 PCE', p => { const z = invPhi(p), h = hermite(z, KH); let q = 0, es = a[0] * p; for (let k = 0; k <= KH; k++) q += a[k] * h[k];
    for (let k = 1; k <= KH; k++) es -= a[k] * h[k - 1] * phiN(z);   // ∫_{-∞}^{z} He_k φ = −He_{k−1}(z) φ(z)
    return [-q, -es / p]; }, '가우시안 germ 6차');
  // 6) 극값 이론: 손실 상위 10% 초과분에 일반화 파레토 분포 (L-모멘트 추정)
  const loss = x.map(v => -v).sort((a2, b2) => a2 - b2), u0 = loss[Math.floor(0.9 * n)], y = loss.filter(v => v > u0).map(v => v - u0), Nu = y.length;
  if (Nu >= 20){ const ly = lmoments(y, 2); let xi = 2 - ly[0] / ly[1]; xi = Math.min(xi, 0.9); const beta = ly[0] * (1 - xi);
    out.xi = xi; out.alpha = xi > 0 ? 1 / xi : Infinity;
    add('극값 이론(GPD)', p => { const v = Math.abs(xi) < 1e-6 ? u0 - beta * Math.log(n * p / Nu) : u0 + beta / xi * (Math.pow(n * p / Nu, -xi) - 1);
      return [v, (v + beta - xi * u0) / (1 - xi)]; }, '꼬리 상위 10% 전용'); }
  return out;
}

/* ---------- 강건성 분석: 르장드르 PCE 대리 모형 + Sobol 지수 ---------- */
// 이름, 하한, 상한, 기본값, 정수 여부 — Python 버전(radar2_robustness.py)과 같은 범위
const ROB_P = [['모멘텀 기간(일)', 189, 315, 252, 1, 'lb'], ['모멘텀 제외 기간(일)', 10, 42, 21, 1, 'skip'], ['장기 이동평균(일)', 150, 250, 200, 1, 'ma'],
  ['Supertrend 기간', 7, 14, 10, 1, 'stP'], ['Supertrend 배수', 2, 4, 3, 0, 'stM'], ['장기 추세 비중', 0.25, 0.55, 0.40, 0, 'wLt'],
  ['단기 반전 비중', 0.05, 0.35, 0.20, 0, 'wRev'], ['매수 기준 점수', 15, 35, 25, 0, 'thr']];
const ROB_START = 320;   // 모든 표본을 같은 기간으로 평가 (최장 모멘텀 315일 + 여유)
function robPrm(x){ const o = {}; ROB_P.forEach((q, j) => { o[q[5]] = q[4] ? Math.round(x[j]) : x[j]; }); return o; }
function lhsDesign(n, seed){   // 라틴 하이퍼큐브 표본 (재현 가능)
  const r = rng(seed), d = ROB_P.length, X = Array.from({ length: n }, () => new Array(d));
  for (let j = 0; j < d; j++){ const perm = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--){ const k = Math.floor(r() * (i + 1)); [perm[i], perm[k]] = [perm[k], perm[i]]; }
    for (let i = 0; i < n; i++){ const u = (perm[i] + r()) / n; X[i][j] = ROB_P[j][1] + u * (ROB_P[j][2] - ROB_P[j][1]); } }
  return X; }
function legOrtho(xi, p){ const P = [1, xi]; for (let n = 1; n < p; n++) P.push(((2 * n + 1) * xi * P[n] - n * P[n - 1]) / (n + 1));
  return P.slice(0, p + 1).map((v, n) => v * Math.sqrt(2 * n + 1)); }   // 균등분포에서 정규직교
function multiIdx(d, p){ const out = []; const rec = (pre, left) => { if (pre.length === d){ out.push(pre); return; } for (let k = 0; k <= left; k++) rec([...pre, k], left - k); };
  rec([], p); return out.sort((a, b) => sum(a) - sum(b)); }
function invMat(G){ const m = G.length, A = G.map((r, i) => [...r, ...Array.from({ length: m }, (_, j) => +(i === j))]);
  for (let c = 0; c < m; c++){ let pv = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[pv][c])) pv = r; [A[c], A[pv]] = [A[pv], A[c]];
    const dv = A[c][c] || 1e-12; for (let k = 0; k < 2 * m; k++) A[c][k] /= dv;
    for (let r = 0; r < m; r++) if (r !== c){ const f = A[r][c]; if (f) for (let k = 0; k < 2 * m; k++) A[r][k] -= f * A[c][k]; } }
  return A.map(r => r.slice(m)); }
function pceFit(Xi, y, p){   // Xi: [-1,1]^d 로 변환한 입력
  const d = Xi[0].length, idx = multiIdx(d, p), Phi = Xi.map(x => { const L = x.map(v => legOrtho(v, p)); return idx.map(a => a.reduce((acc, k, j) => acc * L[j][k], 1)); });
  const m = idx.length, G = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => sum(Phi.map(r => r[i] * r[j])) + (i === j ? 1e-9 : 0)));
  const Gi = invMat(G), rhs = idx.map((_, i) => sum(Phi.map((r, t) => r[i] * y[t]))), c = Gi.map(r => sum(r.map((v, j) => v * rhs[j])));
  const ym = mean(y); let sse = 0, sst = 0;
  Phi.forEach((r, t) => { const h = sum(r.map((v, i) => v * sum(Gi[i].map((g, j) => g * r[j])))), e = y[t] - sum(r.map((v, i) => v * c[i])); sse += (e / Math.max(1 - h, 1e-6)) ** 2; sst += (y[t] - ym) ** 2; });
  return { idx, c, p, q2: 1 - sse / Math.max(sst, 1e-12) }; }
function sobolFromPCE(f){ const d = f.idx[0].length, v = f.c.map((c, k) => k ? c * c : 0), V = sum(v) || 1e-12;
  return Array.from({ length: d }, (_, j) => ({ S1: sum(f.idx.map((a, k) => a[j] > 0 && sum(a) === a[j] ? v[k] : 0)) / V, ST: sum(f.idx.map((a, k) => a[j] > 0 ? v[k] : 0)) / V })); }
function mainEffect(f, j, xi){ return f.c[0] + sum(f.idx.map((a, k) => a[j] > 0 && sum(a) === a[j] ? f.c[k] * legOrtho(xi, f.p)[a[j]] : 0)); }
// 워커에서 실행: 표본마다 12개 자산에 레이더 2.0 10년 백테스트 → 수익÷낙폭(Calmar) 중앙값
function robustMain(e){
  const { assets, cost, X, start, exec } = e.data, cal = r => r.mdd < 0 && isF(r.cagr) ? r.cagr / Math.abs(r.mdd) : NaN, out = [];
  const bh = median(assets.map(a => { const C = adjOf(a); return cal(simPos(C, C.map(() => 1), start, C.length - 1, { cost, rf: a.rf, O: a.O, exec })); }));
  X.forEach((x, k) => { const prm = robPrm(x), cs = [], gs = [];
    for (const a of assets){ const C = adjOf(a), r = simPos(C, radar2Pos(radar2Series(a, prm), prm.thr), start, C.length - 1, { cost, rf: a.rf, O: a.O, exec }); cs.push(cal(r)); gs.push(r.cagr); }
    out.push({ cal: median(cs), cagr: median(gs) }); if (k % 4 === 0) self.postMessage({ prog: (k + 1) / X.length }); });
  self.postMessage({ done: true, out, bh });
}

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
// 신호 뒤 H일 수익률 − 같은 종목 아무 날의 H일 평균 − 왕복 비용. 신호는 20일 간격으로 하나만 (같은 종목의 20일 결과 구간이 겹치지 않게)
function volEventStudy(list, cost, H = 20, COOL = 20){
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
    <table class="bt"><tr><th>신호</th><th>횟수</th><th>20일 초과 (중앙)</th><th>5일 초과</th><th>나은 종목</th><th>판정</th></tr>
    ${VSIG.map(([k, nm]) => { const r = R[k]; return `<tr><td>${nm}</td><td>${r.n}</td><td style="color:${r.med > 0 ? '#4DD0A0' : '#FF7B7B'}">${f(r.med)}</td><td>${f(r.med5)}</td>
      <td>${r.m ? `${r.w}/${r.m} (p=${r.p < 0.001 ? '<0.001' : r.p.toFixed(3)})` : '-'}</td><td style="font-weight:700;color:${r.pass ? '#4DD0A0' : r.n < 30 ? 'var(--muted)' : '#FF7B7B'}">${r.pass ? '합격' : r.n < 30 ? '표본 부족' : '불합격'}</td></tr>`; }).join('')}</table>
    <div style="font-size:11px;color:var(--muted);margin-top:4px">${VSIG.map(([, nm, ds]) => `<b>${nm}</b>: ${ds}`).join('<br>')}</div>
    <div style="font-size:12px;margin-top:6px">합격 기준(미리 고정): 신호 30회 이상 · 비용을 뺀 20일 초과수익 중앙값 플러스 · 종목의 70% 이상에서 플러스 · p &lt; ${(0.05 / VSIG.length).toFixed(4)} (신호 ${VSIG.length}개를 함께 시험하므로 0.05 ÷ ${VSIG.length}).</div>
    <div style="font-size:12px;margin-top:4px">결론: <b style="color:${passN ? '#4DD0A0' : '#FF7B7B'}">${passN ? `${passN}개 신호가 기준을 통과` : '어떤 신호도 기준을 통과하지 못함'}</b>${passN ? ' — 통과해도 점수에 넣지 않고 진입 시점 필터 후보로만 봅니다.' : ' — 이 종목군에서는 글의 지표에 비용을 넘는 우위가 확인되지 않았습니다.'}</div>
    <div style="font-size:11px;color:var(--muted);margin-top:4px">한계: ${universeNote} 종목들이 함께 움직여 p값은 낙관적입니다. 수익률은 신호일 종가부터 측정한 사건 연구입니다(실제 매매의 체결 가정과는 별개). 세금은 빠졌습니다.</div>`;
}

/* ---------- 포트폴리오 위험 (과거 1년 일봉, 공분산 비대각 20% 축소) ---------- */
function portfolioRisk(D, hold){
  const H = hold.filter(h => D[h.sym] && h.qty > 0); if (!H.length) return { err: '계산할 수 있는 종목이 없습니다.' };
  const syms = H.map(h => h.sym), a = alignRet(syms.map(x => ({ t: D[x].t, c: adjOf(D[x]) })));
  const n = a.r[0].length, W = Math.min(250, n); if (W < 60) return { err: '공통 거래일이 부족합니다 (60일 이상 필요).' };
  const k = syms.length, R = a.r.map(r => r.slice(n - W).map(x => Math.exp(x) - 1));
  const px = syms.map(x => last(D[x].c)), val = H.map((h, i) => h.qty * px[i]), tot = sum(val), w = val.map(v => v / tot), mu = R.map(mean), S0 = [];
  for (let i = 0; i < k; i++){ S0.push([]); for (let j = 0; j < k; j++){ let c = 0; for (let t = 0; t < W; t++) c += (R[i][t] - mu[i]) * (R[j][t] - mu[j]); S0[i].push(c / (W - 1)); } }
  const Sg = S0.map((row, i) => row.map((v, j) => i === j ? v : 0.8 * v));
  const Sw = Sg.map(row => sum(row.map((v, j) => v * w[j]))), pv = sum(w.map((x, i) => x * Sw[i]));
  const volA = Math.sqrt(pv * 252), rc = w.map((x, i) => x * Sw[i] / pv), iv = Sg.map((r, i) => Math.sqrt(r[i] * 252));
  let cs = 0, cc = 0, maxP = null;
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++){ const r = S0[i][j] / Math.sqrt(S0[i][i] * S0[j][j]); cs += r; cc++; if (!maxP || r > maxP.r) maxP = { a: syms[i], b: syms[j], r }; }
  const pr = []; for (let t = 0; t < W; t++) pr.push(sum(w.map((x, i) => x * R[i][t])));
  const srt = pr.slice().sort((x, y) => x - y), var95 = -srt[Math.floor(0.05 * W)];
  let eq = 1, pk = 1, mdd = 0, worst20 = 0; const path = [1];
  for (const x of pr){ eq *= 1 + x; pk = Math.max(pk, eq); mdd = Math.min(mdd, eq / pk - 1); path.push(eq); }
  for (let t = 20; t < path.length; t++) worst20 = Math.min(worst20, path[t] / path[t - 20] - 1);
  const prAll = []; for (let t = 0; t < n; t++) prAll.push(sum(w.map((x, i) => x * (Math.exp(a.r[i][t]) - 1))));   // 꼬리 분석은 가능한 전체 기간(최대 약 2년)
  return { syms, w, val, tot, volA, rc, iv, dr: sum(w.map((x, i) => x * iv[i])) / volA, avgCorr: cc ? cs / cc : NaN, maxP, var95, mdd, worst20,
    effN: 1 / sum(w.map(x => x * x)), riskN: 1 / sum(rc.map(x => x * x)), W, tail: tailRisk(prAll) };
}

/* ---------- 📡 레이더 2.0: 근거 있는 3요소 (수치는 연구 관례값으로 미리 고정) ----------
   ① 장기 추세 40%: 12-1개월 모멘텀 부호 + 200일선 위·아래   ② 중기 추세 40%: Supertrend(10, 3)
   ③ 단기 반전 20%: 최근 21일 수익률을 1년 변동성으로 표준화한 값의 반대 방향   ※ 변동성은 점수가 아닌 수량 조절에만 사용
   모든 값은 그날까지의 데이터만 쓰는 후행 계산이라, 전체 시계열로 한 번에 계산해도 미래 정보가 섞이지 않음 */
const R2W = [0.4, 0.4, 0.2], R2EDGE = [-60, -25, 25, 60];
const r2Near = sc => R2EDGE.some(e => Math.abs(sc - e) <= 5);
const R2DEF = { lb: 252, skip: 21, ma: 200, stP: 10, stM: 3, wLt: 0.4, wRev: 0.2, thr: 25 };   // 앱 기본값 (강건성 분석의 기준점)
function radar2Series(d, prm){
  const P = Object.assign({}, R2DEF, prm || {}), W3 = [P.wLt, 1 - P.wLt - P.wRev, P.wRev], i0 = Math.max(252, P.lb);
  const C = adjOf(d), N = C.length, sma = movMean(C, P.ma), st = supertrend(d.h, d.l, d.c, P.stP, P.stM), lr = logret(C);
  const score = nanArr(N), lt = nanArr(N), mt = nanArr(N), rev = nanArr(N), z21 = nanArr(N), mom = nanArr(N), r21 = nanArr(N), volR = nanArr(N), up = new Array(N).fill(false);
  let s1 = 0, s2 = 0, a1 = 0, a2 = 0;
  for (let i = 1; i < N; i++){
    s1 += lr[i]; s2 += lr[i] * lr[i]; if (i > 252){ s1 -= lr[i - 252]; s2 -= lr[i - 252] * lr[i - 252]; }
    a1 += lr[i]; a2 += lr[i] * lr[i]; if (i > 20){ a1 -= lr[i - 20]; a2 -= lr[i - 20] * lr[i - 20]; }
    if (i < i0) continue;
    const m = C[i - P.skip] / C[i - P.lb] - 1, sm = sign(m), sa = isF(sma[i]) ? sign(C[i] - sma[i]) : 0;
    const sd = Math.sqrt(Math.max(s2 / 252 - (s1 / 252) ** 2, 1e-12)), sd20 = Math.sqrt(Math.max(a2 / 20 - (a1 / 20) ** 2, 1e-12));
    mom[i] = m; lt[i] = (sm + sa) / 2; up[i] = isF(st.up[i]); mt[i] = up[i] ? 1 : isF(st.dn[i]) ? -1 : 0;
    r21[i] = C[i] / C[i - 21] - 1; z21[i] = Math.log(C[i] / C[i - 21]) / (sd * Math.sqrt(21)); rev[i] = clamp(-z21[i] / 2, -1, 1); volR[i] = sd20 / sd;
    score[i] = Math.round(100 * (W3[0] * lt[i] + W3[1] * mt[i] + W3[2] * rev[i]));
  }
  return { score, lt, mt, rev, z21, mom, r21, volR, up, sma, st, C };
}
// 레이더 2.0 매매 규칙: 매수 = Supertrend 상승 & 점수 ≥ 25 & 경계 아님 & 장기 추세 상승 / 청산 = Supertrend 하락 또는 장기 추세 하락
function radar2Pos(s, thr = 25){ const N = s.score.length, pos = new Array(N).fill(0); let p = false;
  const near = sc => [-60, -thr, thr, 60].some(e => Math.abs(sc - e) <= 5);
  for (let i = 0; i < N; i++){ const sc = s.score[i]; if (!isF(sc)) continue;
    if (!p && s.up[i] && sc >= thr && !near(sc) && s.lt[i] > 0) p = true; else if (p && (!s.up[i] || s.lt[i] < 0)) p = false; pos[i] = p ? 1 : 0; }
  return pos; }
function radar2(D, sym){
  const s = radar2Series(D), N = D.c.length, i = N - 1;
  const base = { symbol: sym, finalScore: 0, actionText: '데이터 부족 (HOLD)', actionColor: '#FFCA28', consensus: 0, close: NaN, near: false, veto: false, volScale: 1,
    regimeLines: ['• 레이더 2.0은 일봉 260개(약 1년) 이상이 필요합니다.'], buckets: [['① 장기 추세', 0.4, 0], ['② 중기 추세', 0.4, 0], ['③ 단기 반전', 0.2, 0]], reasons: ['데이터가 쌓이면 계산됩니다.'] };
  if (N < 260 || !isF(s.score[i])) return base;
  const fin = s.score[i], near = r2Near(fin), cl = last(D.c), k = cl / s.C[i], smaRaw = s.sma[i] * k;   // 표시는 실제 가격 기준
  let at, ac;
  if (fin >= 60){ at = '강력 매수 (STRONG BUY)'; ac = '#00E676'; } else if (fin >= 25){ at = '분할 매수 (BUY)'; ac = '#26A69A'; }
  else if (fin <= -60){ at = '강력 매도 (STRONG SELL)'; ac = '#FF1744'; } else if (fin <= -25){ at = '분할 매도 (SELL)'; ac = '#FF7043'; } else { at = '관망 / 중립 (HOLD)'; ac = '#FFCA28'; }
  if (near) at += ' · 경계';
  const comp = [s.lt[i], s.mt[i], s.rev[i]], sg = sign(fin), cons = sg ? Math.round(comp.filter(x => sign(x) === sg).length / 3 * 100) : 0;
  const stUp = s.st.up[i], stDn = s.st.dn[i], vs = s.volR[i] > 1.5 ? 0.5 : 1, p1 = x => (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + '%';
  const reasons = [
    `[${s.mom[i] > 0 ? '+' : '-'}] 12-1개월 모멘텀 ${p1(s.mom[i])} (최근 1개월을 뺀 11개월 수익률, 배당 반영)`,
    `[${cl > smaRaw ? '+' : '-'}] 200일선 $${smaRaw.toFixed(2)} ${cl > smaRaw ? '위' : '아래'} (현재가 대비 ${p1(smaRaw / cl - 1)})`,
    isF(stUp) ? `[+] Supertrend 상승 유지 (손절 기준선: $${stUp.toFixed(2)})` : `[-] Supertrend 하락 구간 (전환 확인 가격: $${nz(stDn).toFixed(2)})`,
    `[~] 최근 1개월 ${p1(s.r21[i])} = 평소 변동성의 ${fs2(s.z21[i], 1)}σ → ${s.rev[i] > 0.25 ? '많이 빠진 상태라 반등 가능성 가점' : s.rev[i] < -0.25 ? '단기 과열이라 감점' : '중립'}`];
  if (vs < 1) reasons.push(`[!] 최근 20일 변동성이 1년 평균의 ${s.volR[i].toFixed(1)}배 → 매수 수량 50% 축소`);
  if (near) reasons.push(`[~] 점수 ${fin}점이 판정 경계 ±5 이내 → 신호가 약해 다음 봉에서 바뀔 수 있음`);
  return { symbol: sym, finalScore: fin, actionText: at, actionColor: ac, consensus: cons, close: cl, stUp, stDn, near, veto: false, volScale: vs, highVol: vs < 1,
    lt: s.lt[i], mt: s.mt[i], rev: s.rev[i], mom: s.mom[i], r21: s.r21[i], z21: s.z21[i], aboveMA: cl > smaRaw, smaRaw,
    regimeLines: ['• 구성: 장기 추세 40% · 중기 추세 40% · 단기 반전 20% (연구 관례값으로 미리 고정, 결과 보고 바꾸지 않음)',
      '• 변동성은 점수에 넣지 않고 매수 수량 조절에만 사용', `• 세 요소 중 점수 방향과 같은 요소: ${cons}%`, D.live ? `• 마지막 봉에 실시간 시세 반영됨 (${D.live})` : ''].filter(Boolean),
    buckets: [['① 장기 추세 (12-1개월·200일선)', 0.4, s.lt[i]], ['② 중기 추세 (Supertrend)', 0.4, s.mt[i]], ['③ 단기 반전 (최근 1개월)', 0.2, s.rev[i]]], reasons };
}

/* ---------- 3단계 앙상블 의사결정 레이더 (구 레이더: 검증에서 효과 없음, 비교용으로만 유지) ---------- */
const fs2 = (x, d = 2) => (x >= 0 ? '+' : '') + x.toFixed(d);
function decisionRadar(D, macro, sym){
  const H = D.h, L = D.l, C = D.c, V = D.v, N = C.length;
  const res = { symbol: sym, finalScore: 0, actionText: '데이터 부족 (HOLD)', actionColor: '#FFCA28', consensus: 0,
    regimeLines: ['최소 60개 이상의 봉 데이터가 필요합니다 (MACD·TTM·DTW 등 모든 지표가 준비되는 길이).'],
    buckets: [['① 추세 방향', .25, 0], ['② 변동성·에너지', .20, 0], ['③ 가치·과열', .25, 0], ['④ AI패턴·거시', .30, 0]],
    reasons: ['타임프레임을 3M(1d) 이상으로 변경해 주세요.'] };
  if (N < 60) return res;
  const R = [], cl = last(C);

  // [1단계] 시장 국면 게이트키퍼
  const hm = hmmF(C, 3), cur = [0, 1, 2].map(k => mean(hm.filt.slice(-3).map(g => g[k]))), nxt = hmmNext(last(hm.filt), hm.A); // 최근 3봉 평균으로 과민 반응 완화
  const chop = last(chopF(H, L, C, 14));
  const ax = adxF(H, L, C, 14), cADX = nz(last(ax.adx), 20), cPDI = nz(last(ax.pdi), 20), cMDI = nz(last(ax.mdi), 20);
  const ll = leadLag(D, macro, 5, sym);
  let veto = false, vetoReason = '', regime, wm, dirTrend = 0;
  const strong = cADX >= 25 || (cADX >= 20 && (cur[0] > 0.55 || cur[2] > 0.55 || chop < 38.2));
  const upDir = cPDI > cMDI;   // 방향은 +DI / -DI 로 판정 (ADX는 강도만 알려줌)
  const st = supertrend(H, L, C, 10, 3.0);
  // 고변동 자체는 하락이 아님 → 하락 방향 확인(가격이 Supertrend 아래, 또는 ADX≥20 & -DI 우위)이 있어야 거부권
  const downConfirm = !isF(last(st.up)) || (cADX >= 20 && cMDI > cPDI);
  const highVol = cur[2] > 0.60;
  if ((highVol && downConfirm) || (cur[2] > 0.45 && cMDI > cPDI && cADX > 23)){
    regime = '🚨 위험 경보 (고변동 + 하락 확인)'; wm = [1.2, 1.0, 0.6, 1.2]; veto = true; dirTrend = -1;
    vetoReason = `HMM 고변동 국면 ${(cur[2] * 100).toFixed(0)}% + 하락 방향 확인(${!isF(last(st.up)) ? 'Supertrend 하락' : 'ADX·-DI 우위'}) → 신규 매수 거부권`;
  } else if (strong && upDir){
    regime = '📈 강한 상승 추세장 (Uptrend)'; wm = [1.45, 1.15, 0.65, 1.10]; dirTrend = 1;
  } else if (strong){
    regime = '📉 강한 하락 추세장 (Downtrend)'; wm = [1.45, 1.15, 0.65, 1.10]; dirTrend = -1;
  } else if (chop > 61.8 || cur[1] > 0.52 || cADX < 19){
    regime = '📦 횡보·매집장 (Ranging / Squeeze)'; wm = [0.35, 1.35, 1.40, 1.00];
  } else { regime = '⚖️ 전환·혼합 국면 (Transitional)'; wm = [1, 1, 1, 1]; }
  const pcN = x => (x * 100).toFixed(0);
  let regimeNote = '';
  if (dirTrend === -1 && !veto && cur[0] > 0.55) regimeNote = `• ※ HMM은 상승(${pcN(cur[0])}%)이지만 +DI < -DI 하락 추세 → 추세 지표 우선`;
  else if (dirTrend === 1 && cur[2] > 0.45) regimeNote = `• ※ HMM은 하락(${pcN(cur[2])}%) 쪽이지만 +DI > -DI 상승 추세 → 추세 지표 우선`;
  else if (!strong && !veto && cur[0] > 0.55) regimeNote = `• ※ HMM은 상승(${pcN(cur[0])}%)이지만 ADX ${cADX.toFixed(1)}로 추세가 약해 추세장으로 인정하지 않음`;
  const volScale = highVol && !veto ? 0.5 : 1;
  const volNote = volScale < 1 ? `• ※ 고변동 국면(HMM ${pcN(cur[2])}%)이지만 하락 방향은 미확인 → 거부권 대신 매수 수량 50% 축소` : '';
  let w = [0.25, 0.20, 0.25, 0.30].map((b, i) => b * wm[i]); const wsum = sum(w); w = w.map(x => x / wsum);

  // [2단계-①] 추세 방향 위원회
  let sST;
  if (isF(last(st.up))){ sST = 1; R.push(`[+] Supertrend 상승 추세 유지 (손절 기준선: $${last(st.up).toFixed(2)})`); }
  else { sST = -1; R.push(`[-] Supertrend 하락 추세 구간 (저항선: $${nz(last(st.dn)).toFixed(2)})`); }
  const km = kamaF(C, 10, 2, 30), kS = (last(km) - km[Math.max(0, N - 3)]) / Math.max(last(km), 1e-6);
  const sK = (cl > last(km) && kS > 0) ? 0.8 : (cl < last(km) && kS < 0) ? -0.8 : 0;
  const wt = waveletTrend(C, 3), wS = (last(wt) - wt[N - 3]) / Math.max(last(wt), 1e-6); let sW;
  if (cl > last(wt) && wS > 0){ sW = 1; R.push('[+] GemAI Wavelet 추세선 위에서 상승 중'); }
  else if (cl < last(wt) && wS < 0){ sW = -1; R.push('[-] GemAI Wavelet 추세선 아래에서 하락 중'); }
  else sW = sign(cl - last(wt)) * 0.3;
  const mc = macdF(C, 12, 26, 9), h1 = mc.h[N - 1], h0 = mc.h[N - 2]; let sM;
  if (!isF(h1) || h1 === 0) sM = 0; else if (h1 > 0 && h1 >= h0) sM = 1; else if (h1 > 0) sM = 0.35; else if (h1 < 0 && h1 <= h0) sM = -1; else sM = -0.35;
  const sTrend = clamp((sST + sK + sW + sM) / 4, -1, 1);

  // [2단계-②] 변동성·에너지 위원회
  const tt = ttmF(H, L, C, 20, 2.0, 1.5), mE = nz(last(tt.mom));
  const mN = Math.tanh(mE / Math.max(nz(std(tt.mom.filter(isF))), 1e-4)), sq = tt.sqz; let sS;
  if (!sq[N - 1] && sq[N - 2]){ sS = sign(mE); R.push(`[!] TTM Squeeze 압축 해제(Fire) 포착 → ${mE >= 0 ? '상방' : '하방'} 에너지 발산`); }
  else if (!sq[N - 1] && sq.slice(Math.max(0, N - 4), N - 1).some(Boolean)) sS = 0.85 * sign(mE);
  else if (sq[N - 1]){ sS = 0.25 * mN; R.push('[~] TTM Squeeze 변동성 압축 진행 중 (돌파 임박 대기)'); }
  else sS = 0.55 * mN;
  const bb = bollinger(C, 20, 2), bW = last(bb.up) - last(bb.lo), pB = isF(bW) && bW > 1e-9 * Math.abs(cl) ? (cl - last(bb.lo)) / bW : NaN;   // 밴드 폭 0이면 판단 안 함
  const sB = !isF(pB) ? 0 : pB > 0.95 ? 0.85 : pB < 0.05 ? -0.85 : (pB - 0.5) * 1.4;
  const sVol = clamp(0.65 * sS + 0.35 * sB, -1, 1);

  // [2단계-③] 가치·과열 위원회
  const av = avwapF(H, L, C, V, '최저점'), avL = last(av.v), avOK = isF(avL) && avL > 0, aD = avOK ? (cl - avL) / avL : NaN, sA = avOK ? Math.tanh(aD / 0.04) : 0;
  if (!avOK) R.push('[~] 거래량 정보가 없어 Anchored VWAP 판단을 제외했습니다'); else R.push(aD >= 0 ? `[+] 저점 기준 Anchored VWAP($${avL.toFixed(2)}) 상회 (매수세 평균단가 위)` : `[-] 저점 기준 Anchored VWAP($${avL.toFixed(2)}) 하회 (매물대 저항)`);
  const rsi = nz(last(rsiF(C, 14)), 50); let sR;
  if (rsi >= 52 && rsi <= 68) sR = 0.65;
  else if (rsi > 72){ sR = -0.60; R.push(`[!] RSI(14)=${rsi.toFixed(1)} 과매수 구간 진입 (추격매수 주의)`); }
  else if (rsi < 30){ sR = 0.75; R.push(`[+] RSI(14)=${rsi.toFixed(1)} 과매도 침체권 (기술적 반등 영역)`); }
  else if (rsi < 48) sR = -0.50; else sR = 0;
  const fz = nz(last(fracDiff(C, 0.35).z)), sF = fz > 2 ? -0.65 : fz < -2 ? 0.70 : Math.tanh(fz / 1.5) * 0.6;
  const sVal = clamp(0.45 * sA + 0.30 * sR + 0.25 * sF, -1, 1);

  // [2단계-④] AI 패턴·거시 전이 위원회
  const dt = dtwPattern(C, 15, 5); let sD = 0;
  if (dt.ok){ const er = (last(dt.proj) - cl) / cl * 100; sD = Math.tanh(er / 2.2) * (dt.sim / 100) * dt.agree;
    R.push(`[AI] DTW 과거 유사구간 ${dt.k}개(형태 유사 점수 ${dt.sim.toFixed(0)}, 확률 아님) 5봉 후 상승 ${dt.up} / 하락 ${dt.dn} → 이후 경로 가중평균 ${fs2(er)}%` +
      (dt.agree < 0.6 ? ' (방향 엇갈림 → 반영 축소)' : '')); }
  let sL = 0;
  if (ll.ok && ll.signif){ sL = clamp(last(ll.sig) * 1.4, -1, 1); R.push(`[AI] Lead-Lag 최강선행 [${ll.leader}](${ll.lag}봉 선행, r=${fs2(ll.r)}) → ${ll.dir}`); }
  else if (ll.ok){ R.push(`[~] Lead-Lag [${ll.leader}] r=${fs2(ll.r)}는 유의 기준(|r|>${ll.thr.toFixed(2)}) 미달 → 점수에서 제외`); }
  const sAI = clamp(0.55 * sD + 0.45 * sL, -1, 1);

  // [3단계] 가중 합산 + 거부권 + 최종 판정
  const sc = [sTrend, sVol, sVal, sAI], raw = 100 * sum(sc.map((x, i) => w[i] * x));
  let fin = raw, reasons = R;
  if (veto && raw > 0){ fin = 0; reasons = [`[거부권] ${vetoReason} — 원점수 ${fs2(raw, 0)}점이지만 매수 차단(0점 처리)`, ...R]; }
  else if (dirTrend === -1 && raw > 0){ fin = raw * 0.5; reasons = ['[주의] 강한 하락 추세 중 매수 쪽 점수 → 역추세 신호로 보고 50% 축소', ...R]; }
  else if (dirTrend === 1 && raw < 0){ fin = raw * 0.5; reasons = ['[주의] 강한 상승 추세 중 매도 쪽 점수 → 역추세 신호로 보고 50% 축소', ...R]; }
  fin = Math.round(clamp(fin, -100, 100));
  const pos = sc.filter(x => x > 0.15).length, neg = sc.filter(x => x < -0.15).length;
  let at, ac;
  if (fin >= 60){ at = '강력 매수 (STRONG BUY)'; ac = '#00E676'; }
  else if (fin >= 25){ at = '분할 매수 (BUY)'; ac = '#26A69A'; }
  else if (fin <= -60){ at = '강력 매도 (STRONG SELL)'; ac = '#FF1744'; }
  else if (fin <= -25){ at = '분할 매도 (SELL)'; ac = '#FF7043'; }
  else { at = '관망 / 중립 (HOLD)'; ac = '#FFCA28'; }
  const edge = [-60, -25, 25, 60].find(e => Math.abs(fin - e) <= 5);
  if (edge !== undefined){ at += ' · 경계'; reasons.push(`[~] 점수 ${fin}점이 판정 경계(${edge > 0 ? '+' : ''}${edge}) ±5 이내 → 신호가 약해 다음 봉에서 바뀔 수 있음`); }
  const pc = x => (x * 100).toFixed(0);
  const extra = [regimeNote, volNote, D.live ? `• 마지막 봉에 실시간 시세 반영됨 (${D.live})` : ''].filter(Boolean);
  return { symbol: sym, finalScore: fin, actionText: at, actionColor: ac, consensus: Math.round(Math.max(pos, neg) / 4 * 100),
    regimeLines: [`• 판정 국면: ${regime}`,
      `• HMM 상태 소속 확률(최근 3봉 평균, 가격 상승 확률 아님): [${hm.names[0]}] ${pc(cur[0])}% · [${hm.names[2]}] ${pc(cur[2])}% | CHOP ${isF(chop) ? chop.toFixed(1) : '-'}`,
      `• 추세 강도 ADX ${cADX.toFixed(1)} | 방향 +DI ${cPDI.toFixed(1)} / -DI ${cMDI.toFixed(1)} → ${upDir ? '상승 우위' : '하락 우위'}`,
      `• 적용 비중: 추세 ${pc(w[0])}% | 변동성 ${pc(w[1])}% | 가치 ${pc(w[2])}% | AI·거시 ${pc(w[3])}%`, ...extra],
    buckets: [['① 추세 방향', w[0], sTrend], ['② 변동성·에너지', w[1], sVol], ['③ 가치·과열', w[2], sVal], ['④ AI패턴·거시', w[3], sAI]],
    reasons, close: cl, stUp: last(st.up), stDn: last(st.dn), near: edge !== undefined, veto, dirTrend, volScale, highVol };
}

/* ---------- 시간 유틸 (뉴욕 현지 시각으로 표시) ---------- */
const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
function nyWallSec(epochSec){ const p = {}; for (const x of nyFmt.formatToParts(new Date(epochSec * 1000))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) / 1000; }
const isWeekend = s => { const d = new Date(s * 1000).getUTCDay(); return d === 0 || d === 6; };
// NYSE 휴장일·조기 폐장일 (2025~2027). 이후 연도는 주말만 반영되므로 목록을 갱신해야 함
const NYSE_HOL = new Set(['2025-01-01', '2025-01-09', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25',
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']);
const NYSE_EARLY = new Set(['2025-07-03', '2025-11-28', '2025-12-24', '2026-11-27', '2026-12-24', '2027-11-26']);   // 13:00 폐장
const ymdOf = x => new Date(Math.floor(x / 86400) * 86400 * 1000).toISOString().slice(0, 10);
const isTradingDay = x => !isWeekend(x) && !NYSE_HOL.has(ymdOf(x));
function futureTimes(t, cfg, k){ const out = []; let x = last(t);
  for (let i = 0; i < k; i++){
    if (cfg.intraday){ x += cfg.sec; let day = Math.floor(x / 86400) * 86400;
      const close = day + (NYSE_EARLY.has(ymdOf(day)) ? 13 : 16) * 3600;
      if (!isTradingDay(day) || x >= close){ do { day += 86400; } while (!isTradingDay(day)); x = day + 34200; } else if (x < day + 34200) x = day + 34200; }
    else if (cfg.sec === 604800) x += 7 * 86400;
    else if (cfg.sec >= 2592000){ const d = new Date(x * 1000); x = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000; }
    else { do { x += 86400; } while (!isTradingDay(x)); }
    out.push(x); }
  return out; }

/* ---------- 데모 데이터 생성기 (오프라인 시뮬레이션) ---------- */
function rng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hashStr(s){ let h = 2166136261; for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function gauss(r){ let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function demoTimes(tf){ const cfg = TF[tf], n = cfg.size, day = 86400, now = nyWallSec(Date.now() / 1000), t = [];
  let d = Math.floor(now / day) * day;
  if (!cfg.intraday && cfg.sec === day){ while (t.length < n){ if (!isWeekend(d)) t.unshift(d); d -= day; } }
  else if (cfg.sec >= 2592000){ const dt = new Date(d * 1000); let y = dt.getUTCFullYear(), m = dt.getUTCMonth();
    while (t.length < n){ t.unshift(Date.UTC(y, m, 1) / 1000); if (--m < 0){ m = 11; y--; } } }
  else if (!cfg.intraday){ d -= ((new Date(d * 1000).getUTCDay() + 6) % 7) * day; while (t.length < n){ t.unshift(d); d -= 7 * day; } }
  else { const per = Math.round(23400 / cfg.sec), ds = []; while (ds.length < Math.ceil(n / per)){ if (!isWeekend(d)) ds.unshift(d); d -= day; }
    for (const dd of ds) for (let k = 0; k < per; k++) t.push(dd + 34200 + k * cfg.sec); t.splice(0, t.length - n); }
  return t; }
const demoCache = {};
function demoGen(sym, tf){
  const cfg = TF[tf], t = demoTimes(tf), n = t.length, u = cfg.unit;
  const rf = rng(hashStr('MKT|' + tf)), f = []; for (let i = 0; i < n + 5; i++) f.push(gauss(rf));
  const r = rng(hashStr(sym + '|' + tf)), h0 = hashStr(sym);
  const kind = ({ '__QQQ': 1, '__SOXX': 2, '__VIX': 3, '__US10Y': 4 })[sym] || 0;
  let p = kind === 3 ? 17 : kind === 4 ? 4.2 : 30 + (h0 % 470); let state = 0;
  const drift = [0.08, 0, -0.10], volm = [1.0, 0.6, 1.7];
  const out = { t, o: [], h: [], l: [], c: [], v: [], demo: true };
  for (let i = 0; i < n; i++){
    if (r() < 0.05) state = Math.floor(r() * 3);
    let ret;
    if (kind === 1) ret = u * (0.8 * f[i + 5] + 0.35 * gauss(r));
    else if (kind === 2) ret = u * (1.25 * f[i + 5] + 0.5 * gauss(r));
    else if (kind === 3) ret = u * (-2.6 * f[i + 5] + 1.2 * gauss(r)) - 0.02 * u * Math.log(p / 17);
    else if (kind === 4) ret = u * 0.35 * gauss(r);
    else ret = u * (drift[state] + volm[state] * (0.55 * f[i + 3] + 0.8 * gauss(r)));
    const o = p * (1 + gauss(r) * u * 0.15), c = p * Math.exp(ret);
    out.o.push(o); out.c.push(c);
    out.h.push(Math.max(o, c) * (1 + Math.abs(gauss(r)) * u * 0.4));
    out.l.push(Math.min(o, c) * (1 - Math.abs(gauss(r)) * u * 0.4));
    out.v.push(Math.round((2e6 + (h0 % 9) * 1e6) * (1 + Math.abs(ret) / u * 0.6) * (0.6 + r() * 0.8)));
    p = c;
  }
  if (!kind && tf !== '6M (1d)'){ // 기간별 가격 수준 일치
    const k = last(demoSeries(sym, '6M (1d)').c) / last(out.c);
    ['o', 'h', 'l', 'c'].forEach(f2 => { out[f2] = out[f2].map(x => x * k); });
  }
  return out;
}
function demoSeries(sym, tf, tick = false){ const key = sym + '|' + tf;
  if (!demoCache[key]) demoCache[key] = demoGen(sym, tf);
  else if (tick){ const s = demoCache[key], i = s.c.length - 1, nc = s.c[i] * (1 + (Math.random() - 0.5) * TF[tf].unit * 0.5);
    s.c[i] = nc; s.h[i] = Math.max(s.h[i], nc); s.l[i] = Math.min(s.l[i], nc); s.v[i] += Math.round(s.v[i] * 0.01 * Math.random()); }
  return demoCache[key]; }

/* ---------- 레이더 3.0 실험판 (2026-12-02, 결과를 보기 전에 고정) ----------
   목표: 20거래일 뒤 SPY 대비 초과수익의 "순위" · 특성 8개(그 날 종가까지의 정보만) · 날짜별로 순위화 · 릿지 회귀(λ = 0.1 × 표본 수)
   학습: 직전 최대 504거래일, 평가 시점과 겹치지 않게 21거래일 비움 · 5거래일 간격 표본 · 이 설계는 바꾸지 않고 한 번만 검증 */
const R3_VER = '3.0-exp (2026-12-02)', R3_H = 20, R3_STEP = 5, R3_TRAIN = 504, R3_PURGE = 21, R3_LAMBDA = 0.1;
const R3_FEATS = ['12-1개월 모멘텀', '1개월 수익률', '5일 수익률', '60일 변동성', '1년 베타', '업종 대비 60일', '200일선 거리', '52주 고점 대비'];
function r3Prep(d){ const c = (d.ac && d.ac.length === d.c.length ? d.ac : d.c).slice(), day = d.t.map(x => Math.floor(x / 86400)); return { c, day, idx: new Map(day.map((x, i) => [x, i])) }; }
function r3Series(P, S, E){   // 종목 하나의 날짜별 특성 (i번째 값은 i일 종가까지의 정보만 사용)
  const c = P.c, n = c.length, F = new Array(n).fill(null), lr = new Array(n).fill(NaN), sr = new Array(n).fill(NaN);
  for (let i = 1; i < n; i++){ lr[i] = Math.log(c[i] / c[i - 1]); const j = S.idx.get(P.day[i]), j0 = S.idx.get(P.day[i - 1]); if (j != null && j0 === j - 1) sr[i] = Math.log(S.c[j] / S.c[j - 1]); }
  for (let i = 253; i < n; i++){
    let s1 = 0, s2 = 0; for (let k = i - 59; k <= i; k++){ s1 += lr[k]; s2 += lr[k] * lr[k]; } const vol = Math.sqrt(Math.max(0, s2 / 60 - (s1 / 60) ** 2) * 252);
    let m = 0, ax = 0, ay = 0, axy = 0, ayy = 0; for (let k = i - 251; k <= i; k++){ if (isF(lr[k]) && isF(sr[k])){ m++; ax += lr[k]; ay += sr[k]; axy += lr[k] * sr[k]; ayy += sr[k] * sr[k]; } }
    const beta = m > 120 ? (axy / m - ax / m * ay / m) / Math.max(1e-12, ayy / m - (ay / m) ** 2) : NaN;
    let sm = 0, mx = 0; for (let k = i - 199; k <= i; k++) sm += c[k]; for (let k = i - 251; k <= i; k++) mx = Math.max(mx, c[k]);
    let rs = NaN; if (E){ const e = E.idx.get(P.day[i]); if (e != null && e >= 60) rs = (c[i] / c[i - 60] - 1) - (E.c[e] / E.c[e - 60] - 1); }
    F[i] = [c[i - 21] / c[i - 252] - 1, c[i] / c[i - 21] - 1, c[i] / c[i - 5] - 1, vol, beta, rs, c[i] / (sm / 200) - 1, c[i] / mx - 1]; }
  return F; }
function r3Rank(a){ const ok = a.map((v, i) => [v, i]).filter(p => isF(p[0])).sort((p, q) => p[0] - q[0]), r = a.map(() => 0), n = ok.length;   // -0.5~+0.5, 값 없음 = 0(가운데)
  for (let k = 0; k < n;){ let e = k; while (e + 1 < n && ok[e + 1][0] === ok[k][0]) e++; const avg = (k + e) / 2;   // 동점은 평균 순위 (모두 같으면 전부 0)
    for (let q = k; q <= e; q++) r[ok[q][1]] = n > 1 ? avg / (n - 1) - 0.5 : 0; k = e + 1; }
  return r; }
// 날짜별 횡단면: 같은 날 모든 종목의 특성·목표를 순위로 바꿈. M = { sym: { P, F } }, S = SPY prep
function r3Panel(M, S, onlyLast){ const out = [], syms = Object.keys(M);
  const start = 253, idxs = []; for (let j = S.c.length - 1; j >= start; j -= R3_STEP) idxs.unshift(j); if (onlyLast) idxs.splice(0, idxs.length - 1);
  for (const j of idxs){ const dd = S.day[j], rows = [];
    for (const s of syms){ const { P, F } = M[s], i = P.idx.get(dd); if (i == null || !F[i]) continue;
      const k = i + R3_H, jk = j + R3_H, y = k < P.c.length && jk < S.c.length && P.day[k] === S.day[jk] ? (P.c[k] / P.c[i] - 1) - (S.c[jk] / S.c[j] - 1) : NaN; rows.push({ s, f: F[i], y }); }
    if (rows.length < 20) continue;
    const X = rows.map(() => []); for (let q = 0; q < R3_FEATS.length; q++){ const r = r3Rank(rows.map(x => x.f[q])); r.forEach((v, i) => X[i].push(v)); }
    out.push({ j, dd, syms: rows.map(x => x.s), X, y: rows.map(x => x.y), yr: r3Rank(rows.map(x => x.y)) }); }
  return out; }
function r3Fit(panel){ const p = R3_FEATS.length, A = Array.from({ length: p }, () => new Array(p).fill(0)), b = new Array(p).fill(0); let N = 0;
  for (const t of panel) t.X.forEach((x, i) => { if (!isF(t.y[i])) return; N++; for (let a = 0; a < p; a++){ b[a] += x[a] * t.yr[i]; for (let c = 0; c < p; c++) A[a][c] += x[a] * x[c]; } });
  if (N < 200) return null; for (let a = 0; a < p; a++) A[a][a] += R3_LAMBDA * N / 12;   // 순위 특성 분산(1/12) 기준으로 정규화한 릿지
  for (let a = 0; a < p; a++){ let mx = a; for (let r = a + 1; r < p; r++) if (Math.abs(A[r][a]) > Math.abs(A[mx][a])) mx = r; [A[a], A[mx]] = [A[mx], A[a]]; [b[a], b[mx]] = [b[mx], b[a]];
    for (let r = a + 1; r < p; r++){ const f = A[r][a] / A[a][a]; for (let c = a; c < p; c++) A[r][c] -= f * A[a][c]; b[r] -= f * b[a]; } }
  const w = new Array(p).fill(0); for (let a = p - 1; a >= 0; a--){ let s = b[a]; for (let c = a + 1; c < p; c++) s -= A[a][c] * w[c]; w[a] = s / A[a][a]; } return { w, N }; }
const r3Score = (w, x) => x.reduce((s, v, q) => s + v * w[q], 0);
function r3Spear(a, b){ const ok = a.map((v, i) => [v, b[i]]).filter(p => isF(p[0]) && isF(p[1])); if (ok.length < 10) return NaN; const ra = r3Rank(ok.map(p => p[0])), rb = r3Rank(ok.map(p => p[1]));
  let sxy = 0, sxx = 0, syy = 0; ra.forEach((v, i) => { sxy += v * rb[i]; sxx += v * v; syy += rb[i] * rb[i]; }); return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN; }
// 오늘 예측 (서버 기록용): 직전 최대 504거래일·21일 비운 표본으로 학습해 오늘 순위
function r3Today(M, S){ const panel = r3Panel(M, S), last = panel[panel.length - 1]; if (!last || last.j !== S.c.length - 1) return null;
  const tr = panel.filter(t => t.j <= last.j - R3_PURGE && t.j >= last.j - R3_TRAIN), fit = r3Fit(tr); if (!fit) return null;
  const sc = last.X.map(x => r3Score(fit.w, x)), rk = r3Rank(sc); return { dd: last.dd, w: fit.w, N: fit.N, rows: last.syms.map((s, i) => ({ s, score: sc[i], pct: rk[i] + 0.5 })) }; }

/* ---------- 레이더 3.1 메타러닝 실험 (2026-12-03, 결과를 보기 전에 고정) ----------
   질문: 20거래일 뒤 주가가 오를까(1) 내릴까(0) · 특성 30개 = 앱의 지표들(그날 종가까지만) + 시장(SPY) 상태
   모델: 로지스틱 회귀. 메타러닝 = Reptile(1차 MAML): 종목 하나 = 과제 하나로 보고 "빨리 적응하기 좋은 시작점"을 70종목에서 학습한 뒤,
   예측할 때 그 종목의 최근 120거래일(결과가 이미 나온 표본만)로 5단계 적응 · 학습 창: 직전 504거래일, 21일 비움
   비교: 같은 조건의 (1) 전체 묶음 로지스틱(적응 없음) (2) 종목별로 처음부터 10단계 학습 (3) 학습 기간 상승 비율(기본 확률) */
const ML_VER = '3.1-meta (2026-12-03)', ML_H = 20, ML_STEP = 5, ML_TRAIN = 504, ML_PURGE = 21, ML_ADAPT = 120;
// 적응 단계(내부 학습): 메타학습과 예측 때 똑같이 5단계 · 학습률 0.1 · 시작점에서 멀어지지 않게 0.5 — 표본 24개에 특성 30개라 과하게 맞추지 않도록 보수적으로 (실제 데이터를 보기 전에 정함)
const ML_IN = { steps: 5, lr: 0.1, l2: 0.5 };
const ML_FEATS = ['12-1개월 모멘텀', '1개월 수익률', '5일 수익률', '60일 변동성', '1년 베타', '업종 대비 60일', '200일선 거리', '52주 고점 대비',
  '50일선 거리', 'RSI(14)', 'MACD 히스토그램', '볼린저 %B', 'Supertrend 방향', 'Supertrend 거리', 'ATR(14)%', 'CHOP(14)', 'TTM 압축', 'TTM 모멘텀',
  'ADX(14)', 'DI 차이', 'KAMA 5일 기울기', '거래량 비율(20일)', 'OBV 20일 기울기', '1일 자기상관(60일)', '분산비율 VR(5)', 'SPY 상관(60일)', '레이더 2.0 점수',
  'SPY 3개월 수익률', 'SPY 200일선 거리', 'SPY 20일 변동성'];
// 종목 하나의 날짜별 특성 행렬 (i번째 = i일 종가까지의 정보만) · d: 일봉(t,o,h,l,c,v,ac), S·E: SPY·업종 ETF 일봉(r3Prep 형식), Sd: SPY 일봉 원본
function mlSeries(d, S, E, Sd){
  const C = adjOf(d), H = d.h, L = d.l, Cr = d.c, V = d.v || [], n = C.length, P = r3Prep(d), F3 = r3Series(P, S, E);
  const rsi = rsiF(C, 14), mac = macdF(C, 12, 26, 9), bb = bollinger(C, 20, 2), st = supertrend(H, L, Cr, 10, 3), atr = wilder(trueRange(H, L, Cr), 14), chop = chopF(H, L, Cr, 14);
  const ttm = ttmF(H, L, Cr, 20, 2, 1.5), adx = adxF(H, L, Cr, 14), kama = kamaF(C, 10, 2, 30), s50 = movMean(C, 50); let r2 = null; try { r2 = radar2Series(d); } catch (e) {}
  const lr = C.map((x, i) => i ? Math.log(x / C[i - 1]) : NaN), sl = new Array(n).fill(NaN); for (let i = 1; i < n; i++){ const j = S.idx.get(P.day[i]), j0 = S.idx.get(P.day[i - 1]); if (j != null && j0 === j - 1) sl[i] = Math.log(S.c[j] / S.c[j - 1]); }
  const obv = new Array(n).fill(0); for (let i = 1; i < n; i++) obv[i] = obv[i - 1] + (isF(V[i]) ? Math.sign(C[i] - C[i - 1]) * V[i] : 0);
  const Sc = Sd ? adjOf(Sd) : null, Sday = Sd ? Sd.t.map(x => Math.floor(x / 86400)) : null, Sidx = Sd ? new Map(Sday.map((x, i) => [x, i])) : null;
  const F = new Array(n).fill(null);
  for (let i = 260; i < n; i++){ const f3 = F3[i]; if (!f3) continue;
    let vs = 0, vm = 0; for (let k = i - 19; k <= i; k++) if (isF(V[k])){ vs += V[k]; vm++; }
    const vrat = vm && vs > 0 && isF(V[i]) && V[i] > 0 ? Math.log(V[i] / (vs / vm)) : NaN, obvS = vs > 0 ? (obv[i] - obv[i - 20]) / vs : NaN;
    const a = lr.slice(i - 59, i), b = lr.slice(i - 58, i + 1), ac1 = corr(a, b), x120 = lr.slice(i - 119, i + 1).filter(isF), vr5 = x120.length > 60 ? vrStat(x120, 5).vr : NaN;
    const pa = [], pb = []; for (let k = i - 59; k <= i; k++) if (isF(lr[k]) && isF(sl[k])){ pa.push(lr[k]); pb.push(sl[k]); } const cs = pa.length > 30 ? corr(pa, pb) : NaN;
    const line = isF(st.up[i]) ? st.up[i] : st.dn[i];
    let m63 = NaN, sd200 = NaN, sv20 = NaN; if (Sc){ const j = Sidx.get(P.day[i]); if (j != null && j >= 252){ m63 = Sc[j] / Sc[j - 63] - 1; let s = 0; for (let k = j - 199; k <= j; k++) s += Sc[k]; sd200 = Sc[j] / (s / 200) - 1;
      let q1 = 0, q2 = 0; for (let k = j - 19; k <= j; k++){ const r = Math.log(Sc[k] / Sc[k - 1]); q1 += r; q2 += r * r; } sv20 = Math.sqrt(Math.max(0, q2 / 20 - (q1 / 20) ** 2) * 252); } }
    F[i] = [...f3, C[i] / s50[i] - 1, isF(rsi[i]) ? rsi[i] / 100 - 0.5 : NaN, mac.h[i] / C[i], bb.up[i] - bb.lo[i] > 0 ? (C[i] - bb.lo[i]) / (bb.up[i] - bb.lo[i]) : NaN,
      isF(st.up[i]) ? 1 : -1, isF(line) ? Cr[i] / line - 1 : NaN, atr[i] / Cr[i], chop[i] / 100, ttm.sqz[i] ? 1 : 0, ttm.mom[i] / Cr[i], adx.adx[i] / 100, (adx.pdi[i] - adx.mdi[i]) / 100,
      isF(kama[i - 5]) && kama[i - 5] > 0 ? kama[i] / kama[i - 5] - 1 : NaN, vrat, obvS, ac1, vr5, cs, r2 && isF(r2.score[i]) ? r2.score[i] / 100 : NaN, m63, sd200, sv20]; }
  return { P, F, C }; }
// 표본: SPY 달력에서 5거래일마다, 종목별 특성과 정답(20일 뒤 상승 1 / 하락 0)
function mlSamples(M, S){ const out = [], js = []; for (let j = S.c.length - 1; j >= 260; j -= ML_STEP) js.unshift(j);   // 마지막 날(오늘)이 반드시 포함되도록 끝에서부터 5일 간격
  for (const j of js){ const dd = S.day[j];
    for (const s of Object.keys(M)){ const { P, F, C } = M[s], i = P.idx.get(dd); if (i == null || !F[i]) continue; const y = i + ML_H < C.length ? (C[i + ML_H] > C[i] ? 1 : 0) : NaN, ret = i + ML_H < C.length ? C[i + ML_H] / C[i] - 1 : NaN; out.push({ j, dd, s, x: F[i], y, ret }); } }
  return out; }
function mlStdz(rows){ const p = ML_FEATS.length, mu = new Array(p).fill(0), sd = new Array(p).fill(0), cnt = new Array(p).fill(0);
  for (const r of rows) r.x.forEach((v, q) => { if (isF(v)){ mu[q] += v; cnt[q]++; } }); mu.forEach((_, q) => { mu[q] = cnt[q] ? mu[q] / cnt[q] : 0; });
  for (const r of rows) r.x.forEach((v, q) => { if (isF(v)) sd[q] += (v - mu[q]) ** 2; }); sd.forEach((_, q) => { sd[q] = cnt[q] > 1 ? Math.sqrt(sd[q] / (cnt[q] - 1)) || 1 : 1; });
  return x => x.map((v, q) => isF(v) ? Math.max(-4, Math.min(4, (v - mu[q]) / sd[q])) : 0); }
const mlSig = z => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
const mlP = (w, z) => mlSig(w[0] + z.reduce((a, v, q) => a + v * w[q + 1], 0));
// 로지스틱 경사하강 (전체 묶음): anchor가 있으면 그 점에서 멀어지지 않게(적응용), 없으면 0 쪽으로 L2
function mlGD(w0, Z, Y, steps, lr, l2, anchor){ const w = w0.slice(), p = w.length;
  for (let it = 0; it < steps; it++){ const g = new Array(p).fill(0); for (let i = 0; i < Z.length; i++){ const e = mlP(w, Z[i]) - Y[i]; g[0] += e; for (let q = 1; q < p; q++) g[q] += e * Z[i][q - 1]; }
    for (let q = 0; q < p; q++) w[q] -= lr * (g[q] / Math.max(1, Z.length) + l2 * (w[q] - (anchor ? anchor[q] : 0)) * (q ? 1 : 0)); }
  return w; }
// Reptile 메타학습: 과제(종목)를 돌아가며 10단계 학습 → 시작점을 그 결과 쪽으로 조금씩 이동
function mlReptile(tasks, iters = 400){ const p = ML_FEATS.length + 1; let th = new Array(p).fill(0); const keys = Object.keys(tasks).filter(k => tasks[k].Z.length >= 20); if (!keys.length) return null;
  let seed = 12345; const U = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let it = 0; it < iters; it++){ const T = tasks[keys[Math.floor(U() * keys.length)]], phi = mlGD(th, T.Z, T.Y, ML_IN.steps, ML_IN.lr, ML_IN.l2, th), eps = 0.2 * (1 - it / iters) + 0.02;
    th = th.map((v, q) => v + eps * (phi[q] - v)); }
  return th; }
// 하나의 학습 시점: 표준화·메타 시작점·묶음 모델·기본 확률
function mlTrain(rows){ const tr = rows.filter(r => isF(r.y)); if (tr.length < 500) return null; const zf = mlStdz(tr), tasks = {};
  for (const r of tr){ const T = tasks[r.s] = tasks[r.s] || { Z: [], Y: [] }; T.Z.push(zf(r.x)); T.Y.push(r.y); }
  const Z = tr.map(r => zf(r.x)), Y = tr.map(r => r.y), base = Y.reduce((a, v) => a + v, 0) / Y.length;
  return { zf, meta: mlReptile(tasks), pooled: mlGD(new Array(ML_FEATS.length + 1).fill(0), Z, Y, 300, 0.5, 0.001, null), base }; }
// 종목 하나 예측: 그 종목의 최근 120거래일 표본(결과가 이미 나온 것만)으로 적응
function mlPredict(model, hist, x){ const z = model.zf(x), Zh = hist.map(r => model.zf(r.x)), Yh = hist.map(r => r.y);
  const meta = Zh.length >= 5 ? mlGD(model.meta, Zh, Yh, ML_IN.steps, ML_IN.lr, ML_IN.l2, model.meta) : model.meta, scratch = Zh.length >= 5 ? mlGD(new Array(ML_FEATS.length + 1).fill(0), Zh, Yh, ML_IN.steps, ML_IN.lr, ML_IN.l2, null) : null;
  return { meta: mlP(meta, z), pooled: mlP(model.pooled, z), scratch: scratch ? mlP(scratch, z) : model.base, base: model.base }; }
function mlAUC(P, Y){ const o = P.map((p, i) => [p, Y[i]]).sort((a, b) => a[0] - b[0]); let rs = 0, np = 0;   // 동점은 평균 순위 (예측이 모두 같으면 정확히 0.5)
  for (let k = 0; k < o.length;){ let e = k; while (e + 1 < o.length && o[e + 1][0] === o[k][0]) e++; const avg = (k + e) / 2 + 1; for (let q = k; q <= e; q++) if (o[q][1]){ rs += avg; np++; } k = e + 1; }
  const nn = o.length - np; return np && nn ? (rs - np * (np + 1) / 2) / (np * nn) : NaN; }
// 오늘 예측 (서버 기록용)
function mlToday(M, S){ const rows = mlSamples(M, S), J = S.c.length - 1, today = rows.filter(r => r.j === J); if (!today.length) return null;
  const model = mlTrain(rows.filter(r => r.j <= J - ML_PURGE && r.j >= J - ML_TRAIN)); if (!model || !model.meta) return null;
  return { dd: S.day[J], base: model.base, rows: today.map(r => { const hist = rows.filter(h => h.s === r.s && h.j <= J - ML_PURGE && h.j >= J - ML_PURGE - ML_ADAPT && isF(h.y)), p = mlPredict(model, hist, r.x); return { s: r.s, p: p.meta, pooled: p.pooled }; }) }; }

const UNIVERSE = [['SPY', '미국 대형주'], ['QQQ', '나스닥100'], ['IWM', '미국 소형주'], ['XLK', '기술'], ['XLF', '금융'], ['XLE', '에너지'],
  ['XLV', '헬스케어'], ['XLU', '유틸리티'], ['EFA', '선진국(미국 외)'], ['EEM', '신흥국'], ['TLT', '미 장기국채'], ['GLD', '금']];
const TOP_US = ['AAPL', 'NVDA', 'MSFT', 'GOOGL', 'AMZN', 'TSM', 'AVGO', 'META', 'TSLA', 'LLY', 'BRK-B', 'WMT', 'MU', 'JPM',
  'AMD', 'V', 'XOM', 'JNJ', 'ASML', 'MA', 'ABBV', 'COST', 'KO', 'CVX', 'PLTR', 'ORCL', 'CSCO', 'PG',
  'MRK', 'UNH', 'GE', 'HD', 'BAC', 'INTC', 'AMAT', 'HSBC', 'PM', 'NVS', 'MS', 'LRCX', 'AZN', 'TXN', 'RY', 'SHEL', 'CAT', 'PANW',
  'RTX', 'SAP', 'GS', 'TMO', 'NFLX', 'WFC', 'AMGN', 'BABA', 'TM', 'ANET', 'MUFG', 'LIN', 'DELL', 'IBM', 'CRWD', 'ARM', 'AXP',
  'GEV', 'GILD', 'KLAC', 'BHP', 'DIS', 'C', 'TD'];
