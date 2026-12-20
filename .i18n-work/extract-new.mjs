import {parse} from '/usr/lib/node_modules/ts-node/node_modules/acorn/dist/acorn.mjs';
import fs from 'node:fs';
const CJK=/[\u3400-\u9fff\uf900-\ufaff]/;
const ATTRS=new Set(['placeholder','title','aria-label','alt','aria-description','data-tip','data-placeholder']);
const MARK=/\u0000\d+\u0000/g;
const exact=new Map(), patterns=new Map();
const addExact=(v,src)=>{if(!v||!CJK.test(v))return;if(!exact.has(v))exact.set(v,new Set());exact.get(v).add(src);};
const addPattern=(v,src)=>{if(!v||!CJK.test(v))return;if(!patterns.has(v))patterns.set(v,new Set());patterns.get(v).add(src);};
const decode=s=>s.replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&mdash;/g,'—').replace(/&times;/g,'×');
const isCode=s=>/uniform\s+sampler|varying\s|#if\s|void\s+main\s*\(|gl_FragColor|gl_FragCoord|,\s*function|=>\s*\{|console\.log\(/.test(s);
function splitMarkers(seg){const out=[];let pos=0;for(const m of seg.matchAll(MARK)){out.push(seg.slice(pos,m.index));pos=m.index+m[0].length;}out.push(seg.slice(pos));return out;}
const hasMarker=s=>/\u0000\d+\u0000/.test(s);
function handleSegment(seg,src){
  for(const part of splitMarkers(seg)){
    if(!CJK.test(part))continue;
    if(hasMarker(part))addPattern(part,src);else addExact(part,src);
  }
}
function extractHtml(src,html,file){
  html=html.replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<script[\s\S]*?<\/script>/gi,'');
  for(const m of html.matchAll(/<[a-zA-Z][^>]*>/g)){
    for(const a of m[0].matchAll(/([a-zA-Z-]+)\s*=\s*"([^"]*)"|([a-zA-Z-]+)\s*=\s*'([^']*)'/g)){
      const name=(a[1]||a[3]).toLowerCase(), val=a[2]??a[4];
      if(!ATTRS.has(name))continue;
      handleSegment(decode(val),file+':'+src+':attr');
    }
  }
  const stripped=html.replace(/<[^>]*>/g,'\u0002');
  for(const chunk of stripped.split('\u0002'))handleSegment(decode(chunk),file+':'+src);
}
function walk(node,file){
  if(!node||typeof node!=='object')return;
  if(Array.isArray(node)){for(const n of node)walk(n,file);return;}
  if(node.type==='Literal'&&typeof node.value==='string'&&!node.regex){
    const v=node.value;
    if(CJK.test(v)&&!isCode(v)){
      if(/<[a-zA-Z][^>]*>/.test(v)&&/>/.test(v))extractHtml('lit',v,file);else addExact(v,file+':lit');
    }
  }else if(node.type==='TemplateLiteral'){
    let skeleton='',hasCjk=false;
    node.quasis.forEach((q,i)=>{const v=q.value.cooked;if(CJK.test(v))hasCjk=true;skeleton+=v;if(i<node.expressions.length)skeleton+='\u0000'+i+'\u0000';});
    if(hasCjk&&!isCode(skeleton)){
      if(/<[a-zA-Z][^>]*>/.test(skeleton)&&/>/.test(skeleton))extractHtml('tpl',skeleton,file);
      else if(hasMarker(skeleton))addPattern(skeleton,file+':tpl');
      else node.quasis.forEach(q=>addExact(q.value.cooked,file+':tpl'));
    }
  }
  for(const k of Object.keys(node)){if(['type','start','end','loc','range','raw'].includes(k))continue;const v=node[k];if(v&&typeof v==='object')walk(v,file);}
}
const files=fs.readdirSync('js').filter(f=>f.endsWith('.js')&&f!=='i18n-en.js'&&f!=='i18n.js').map(f=>'js/'+f);files.push('server.mjs');
for(const file of files){const src=fs.readFileSync(file,'utf8');let ast;try{ast=parse(src,{ecmaVersion:'latest',sourceType:'module',allowHashBang:true});}catch(e){console.error('parse fail',file,e.message);continue;}walk(ast,file);}
extractHtml('','<body>'+fs.readFileSync('index.html','utf8')+'</body>','index.html');
for(const k of [...exact.keys()]){const t=k.trim();if(t!==k&&CJK.test(t))addExact(t,k+':trim');}
const exactList=[...exact.keys()].sort((a,b)=>b.length-a.length);
const patternList=[...patterns.keys()];
fs.writeFileSync('.i18n-work/exact_new.json',JSON.stringify(exactList,null,2));
fs.writeFileSync('.i18n-work/patterns_new.json',JSON.stringify(patternList,null,2));
console.log('exact',exactList.length,'chars',exactList.reduce((n,s)=>n+s.length,0));
console.log('patterns',patternList.length,'chars',patternList.reduce((n,s)=>n+s.length,0));
console.log('--- patterns sample ---');
for(const p of patternList.slice(0,40))console.log(JSON.stringify(p.replace(/\u0000(\d+)\u0000/g,'{$1}').slice(0,200)));
