import {parse} from '/usr/lib/node_modules/ts-node/node_modules/acorn/dist/acorn.mjs';
import fs from 'node:fs';
const CJK=/[\u3400-\u9fff\uf900-\ufaff]/;
const ATTRS=new Set(['placeholder','title','aria-label','alt','aria-description','data-tip','data-placeholder']);
const MARK=/\u0000\d+\u0000/g;
const out=new Map();
const add=(v,src)=>{if(!v||!CJK.test(v)||!/\u0000\d+\u0000/.test(v))return;if(!out.has(v))out.set(v,new Set());out.get(v).add(src);};
const decode=s=>s.replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&mdash;/g,'—').replace(/&times;/g,'×');
function addSeg(seg,src){const s=decode(seg);if(CJK.test(s)&&/\u0000\d+\u0000/.test(s))add(s,src);}
function extractHtml(src,html,file){
  html=html.replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<script[\s\S]*?<\/script>/gi,'');
  for(const m of html.matchAll(/<[a-zA-Z][^>]*>/g)){
    for(const a of m[0].matchAll(/([a-zA-Z-]+)\s*=\s*"([^"]*)"|([a-zA-Z-]+)\s*=\s*'([^']*)'/g)){
      const name=(a[1]||a[3]).toLowerCase(), val=a[2]??a[4];
      if(ATTRS.has(name))addSeg(val,file+':'+src+':attr');
    }
  }
  const stripped=html.replace(/<[^>]*>/g,'\u0002');
  for(const chunk of stripped.split('\u0002'))addSeg(chunk,file+':'+src);
}
function walk(node,file){
  if(!node||typeof node!=='object')return;
  if(Array.isArray(node)){for(const n of node)walk(n,file);return;}
  if(node.type==='TemplateLiteral'){
    let skeleton='',hasCjk=false;
    node.quasis.forEach((q,i)=>{const v=q.value.cooked;if(CJK.test(v))hasCjk=true;skeleton+=v;if(i<node.expressions.length)skeleton+='\u0000'+i+'\u0000';});
    if(hasCjk&&!/uniform\s+sampler|varying\s|#if\s|void\s+main\s*\(|gl_FragColor|gl_FragCoord/.test(skeleton)){
      if(/<[a-zA-Z][^>]*>/.test(skeleton)&&/>/.test(skeleton))extractHtml('tpl',skeleton,file);
    }
  }
  for(const k of Object.keys(node)){if(['type','start','end','loc','range','raw'].includes(k))continue;const v=node[k];if(v&&typeof v==='object')walk(v,file);}
}
const files=fs.readdirSync('js').filter(f=>f.endsWith('.js')&&!['i18n-en.js','i18n.js'].includes(f)).map(f=>'js/'+f);files.push('server.mjs');
for(const file of files){const src=fs.readFileSync(file,'utf8');let ast;try{ast=parse(src,{ecmaVersion:'latest',sourceType:'module',allowHashBang:true});}catch(e){continue;}walk(ast,file);}
const list=[...out.keys()].map(s=>s.replace(/\u0000(\d+)\u0000/g,'{$1}').trim());
const uniq=[...new Set(list)];
fs.writeFileSync('.i18n-work/patterns_dynamic.json',JSON.stringify(uniq,null,2));
console.log('dynamic patterns',uniq.length,'chars',uniq.reduce((n,s)=>n+s.length,0));
for(const s of uniq.slice(0,80))console.log(JSON.stringify(s));
