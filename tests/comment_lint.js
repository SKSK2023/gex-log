const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
// 주석에 묻힌 실행 코드 찾기: 줄 주석 안에 "식별자(…);" 또는 "a.b = …;" 같은 코드 모양이 있으면 표시
const fs=require('fs'); const m={exports:{}}; new Function('module','exports','define',fs.readFileSync(__P.join(__dirname, 'acorn.js'),'utf8'))(m,m.exports,undefined); const acorn=m.exports;
const O=__APP + ''; const files=['us_stock_monitor.html','index2.html','index3.html','briefing.html','crypto.html','swing.html'];
const codeLike=/(\b[A-Za-z_$][\w$]*(\.[\w$]+)*\s*\([^)]*\)\s*;)|(\b[A-Za-z_$][\w$]*(\.[\w$]+)+\s*=\s*[^=][^;]*;)|(\}\s*\)\s*;)/;
let bad=0;
for (const f of files){ const s=fs.readFileSync(O+f,'utf8'); const scripts=[...s.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
  scripts.forEach((code,k)=>{ const comments=[]; try { acorn.parse(code,{ecmaVersion:'latest',onComment:(block,text,start)=>{ if(!block) comments.push({text,start}); }}); } catch(e){ console.log(f,'parse',e.message); return; }
    for (const c of comments){ if (codeLike.test(c.text)){ bad++; const ln=code.slice(0,c.start).split('\n').length; console.log(`${f} script${k} line ${ln}: //${c.text.slice(0,140)}`); } } }); }
console.log(bad ? `Error 주석에 묻힌 코드 의심 ${bad}건` : '주석에 묻힌 코드 없음'); process.exitCode = bad ? 1 : 0;
