// 전체 회귀 시험: node tests/run_all.js  (GitHub Actions의 tests.yml이 실행)
// 각 시험의 종료 코드와 출력의 오류 표시를 모두 검사 · 하나라도 실패하면 종료 코드 1
const { spawnSync } = require('child_process'), P = require('path'), fs = require('fs'), T = __dirname;
const run = (args, timeout = 600000) => { const t0 = Date.now(), r = spawnSync('node', args, { cwd: T, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 }); return { code: r.status, out: (r.stdout || '') + (r.stderr || ''), ms: Date.now() - t0, timedOut: r.error && r.error.code === 'ETIMEDOUT' }; };
const ERR = /(Error|\bERR\b|Unhandled|UNHANDLED|NaN%|>undefined|undefined<|\$NaN|\bNaN\b|Infinity%)/;
const results = [], ONLY = process.argv[2] || '', want = g => !ONLY || ONLY.split(',').includes(g);   /* 부분 실행: node run_all.js static,app,fuzz,server */
const check = (name, r, allow = null) => { const lines = r.out.split('\n').filter(l => ERR.test(l) && !(allow && allow.test(l)));
  const ok = !r.timedOut && r.code === 0 && !lines.length; results.push({ name, ok, ms: r.ms, why: r.timedOut ? '시간 초과' : r.code !== 0 ? `종료 코드 ${r.code}` + (lines[0] ? ' · ' + lines[0].slice(0, 200) : ' · ' + r.out.trim().split('\n').slice(-2).join(' | ').slice(0, 200)) : lines.slice(0, 3).map(l => l.slice(0, 200)).join(' || ') });
  console.log(`${ok ? '✅' : '❌'} ${name} (${(r.ms / 1000).toFixed(1)}초)${ok ? '' : ' — ' + results.at(-1).why}`); };
const pre = run(['prepare.js']); check('준비: 앱 스크립트 추출', pre); if (pre.code !== 0) process.exit(1);
// 1. 정적 검사
if (want('static')){
check('문법·정의되지 않은 이름 (lint)', run(['lint.js']), /Boolean/);   /* Boolean은 알려진 오탐 */
{ const r = run(['lint.js']); const bad = r.out.split('\n').filter(l => /PARSE ERROR|UNDEFINED/.test(l) && !/^[^:]*UNDEFINED: Boolean@\d+$/.test(l.trim())); if (bad.length){ results.push({ name: 'lint 상세', ok: false, why: bad.join(' || ').slice(0, 300) }); console.log('❌ lint 상세 — ' + bad.join(' || ').slice(0, 300)); } }
check('주석에 묻힌 실행 코드', run(['comment_lint.js']));
check('앱 규칙 = 서버 규칙 (rules 폴더)', run(['rules_sync.js'])); }
// 2. 앱 기능 시험 (가짜 시세)
if (want('app') || want('app1') || want('app2')) for (const t of ['test_review.js', 'test_ui2.js', 't_srv.js', 't_r30.js', 't_rank.js', 't_i2n.js', 't_i3.js', 't_brief.js', 't_brief2.js', 't_crypto.js', 't_swing.js', 't_swing_units.js', 't_swing_fpr2.js', 't_hold.js', 't_sw_r3.js', 't_gate.js', 't_rob.js', 't_sync2.js', 't_cond.js', 't_ma200.js', 't_vf.js', 't_pm.js', 't_scr.js', 't_mom.js'].filter((t, i) => want('app') || (want('app1') ? i < 12 : i >= 12))) check('앱: ' + t, run([t]));
// 3. 모든 버튼 눌러 보기 (btnSigCsv의 a.remove 오류는 가짜 DOM에만 있는 알려진 오류)
if (want('fuzz')) for (const f of ['us_stock_monitor.html', 'index2.html', 'index3.html', 'briefing.html', 'crypto.html', 'swing.html']){ const r = run(['fuzz.js', f]); const errLines = r.out.split('\n').filter(l => /✗/.test(l) && !/btnSigCsv/.test(l));
  results.push({ name: '버튼 전수: ' + f, ok: r.code === 0 && !errLines.length && !r.timedOut, ms: r.ms, why: errLines.slice(0, 3).join(' || ').slice(0, 300) || (r.code ? '종료 코드 ' + r.code : '') });
  console.log(`${results.at(-1).ok ? '✅' : '❌'} 버튼 전수: ${f}${results.at(-1).ok ? '' : ' — ' + results.at(-1).why}`); }
// 4. 서버 스크립트
if (want('server')){ check('서버: 신호 기록·채점 모의 실행', run(['server_logger.mjs'])); check('서버: 모멘텀 연구 양성·음성 대조', run(['server_momentum.mjs'])); }
const bad = results.filter(r => !r.ok); console.log(`\n결과: ${results.length - bad.length}/${results.length} 통과`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## 회귀 시험 ${results.length - bad.length}/${results.length} 통과\n\n| 시험 | 결과 |\n|---|---|\n` + results.map(r => `| ${r.name} | ${r.ok ? '✅' : '❌ ' + (r.why || '').replace(/\|/g, '/')} |`).join('\n') + '\n');
process.exit(bad.length ? 1 : 0);
