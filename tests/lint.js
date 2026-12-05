const fs=require('fs'); const m={exports:{}}; new Function('module','exports','define',fs.readFileSync(require('path').join(__dirname,'acorn.js'),'utf8'))(m,m.exports,undefined); const acorn=m.exports;
const GLOBALS=new Set(('window document localStorage sessionStorage console Math JSON Date Number String Array Object Promise Set Map WeakMap Symbol Error TypeError RangeError isFinite isNaN parseInt parseFloat setTimeout clearTimeout setInterval clearInterval fetch AbortController URL URLSearchParams Blob Worker navigator location history alert confirm prompt Intl crypto TextEncoder TextDecoder atob btoa encodeURIComponent decodeURIComponent requestAnimationFrame cancelAnimationFrame Chart LightweightCharts Infinity NaN undefined globalThis performance Response Request Headers addEventListener getComputedStyle matchMedia FileReader Uint8Array ArrayBuffer Float64Array Int32Array Uint32Array DataView arguments self structuredClone queueMicrotask screen innerWidth innerHeight scrollTo devicePixelRatio Event CustomEvent MutationObserver ResizeObserver IntersectionObserver HTMLElement Element Node Image Audio process require module exports __dirname Buffer import BigInt Reflect Proxy eval escape unescape caches indexedDB postMessage parent top opener frames visualViewport').split(/\s+/));
function lint(name, code, extraGlobals=[]){
  let ast; try { ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module',allowHashBang:true,allowReturnOutsideFunction:true}); } catch(e){ try{ ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'script',allowReturnOutsideFunction:true}); }catch(e2){ console.log(name,'PARSE ERROR',e2.message); return; } }
  const decl=new Set(extraGlobals), refs=new Map();
  const addPat=p=>{ if(!p) return; switch(p.type){ case 'Identifier': decl.add(p.name); break; case 'ObjectPattern': p.properties.forEach(q=>addPat(q.type==='RestElement'?q.argument:q.value)); break; case 'ArrayPattern': p.elements.forEach(addPat); break; case 'RestElement': addPat(p.argument); break; case 'AssignmentPattern': addPat(p.left); break; } };
  const walk=(n,parent,key)=>{ if(!n||typeof n.type!=='string') return;
    switch(n.type){
      case 'VariableDeclarator': addPat(n.id); break;
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': if(n.id) decl.add(n.id.name); n.params.forEach(addPat); break;
      case 'ClassDeclaration': case 'ClassExpression': if(n.id) decl.add(n.id.name); break;
      case 'CatchClause': addPat(n.param); break;
      case 'ImportSpecifier': case 'ImportDefaultSpecifier': case 'ImportNamespaceSpecifier': decl.add(n.local.name); break;
      case 'Identifier': {
        const skip = (parent && ((parent.type==='MemberExpression' && key==='property' && !parent.computed) || ((parent.type==='Property'||parent.type==='MethodDefinition'||parent.type==='PropertyDefinition') && key==='key' && !parent.computed) || parent.type==='LabeledStatement' || parent.type==='BreakStatement' || parent.type==='ContinueStatement' || (parent.type==='ExportSpecifier') || (parent.type==='ImportSpecifier')));
        if(!skip){ if(!refs.has(n.name)) refs.set(n.name, n.start); } break; } }
    for(const k in n){ if(k==='type'||k==='start'||k==='end') continue; const v=n[k]; if(Array.isArray(v)) v.forEach(c=>c&&typeof c.type==='string'&&walk(c,n,k)); else if(v&&typeof v.type==='string') walk(v,n,k); } };
  walk(ast,null,null);
  const bad=[...refs].filter(([nm])=>!decl.has(nm)&&!GLOBALS.has(nm));
  const lineOf=pos=>code.slice(0,pos).split('\n').length;
  console.log(name, bad.length? 'UNDEFINED: '+bad.map(([nm,pos])=>`${nm}@${lineOf(pos)}`).join(', ') : 'ok');
}
const scriptsOf=f=>{ const s=fs.readFileSync(f,'utf8'); return [...s.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]); };
const P=require('path'), APP=P.resolve(__dirname,'..','app')+'/', ROOT=P.resolve(__dirname,'..')+'/';
lint('radar(engine+ui)', scriptsOf(APP+'us_stock_monitor.html').join('\n;\n'));
for (const f of ['index2.html','index3.html','briefing.html','crypto.html','swing.html']) lint(f, scriptsOf(APP+f).join('\n;\n'));
for (const f of ['signal_logger.mjs','gex_logger.mjs','momentum_study.mjs','rules/radar_engine.js','rules/risk_rules.js','rules/swing_rules.js']) { if (fs.existsSync(ROOT+f)) lint(f, fs.readFileSync(ROOT+f,'utf8')); else console.log(f,'missing'); }
