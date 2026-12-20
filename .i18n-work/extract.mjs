import {parse} from '/usr/lib/node_modules/ts-node/node_modules/acorn/dist/acorn.mjs';
import fs from 'node:fs';

const CJK=/[\u3400-\u9fff\uf900-\ufaff]/;
const ATTRS=new Set(['placeholder','title','aria-label','alt','aria-description','data-tip','data-placeholder']);
const MARK=/\u0000\d+\u0000/g;
const keys=new Map(); // key -> Set(files)
const add=(v,src)=>{
  if(!v||!CJK.test(v))return;
  if(!keys.has(v))keys.set(v,new Set());
  keys.get(v).add(src);
};
const decode=s=>s.replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&mdash;/g,'—').replace(/&times;/g,'×');
function splitMarkers(seg){
  const out=[];let pos=0;
  for(const m of seg.matchAll(MARK)){out.push(seg.slice(pos,m.index));pos=m.index+m[0].length;}
  out.push(seg.slice(pos));
  return out;
}
function extractHtml(src,html,file){
  html=html.replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<script[\s\S]*?<\/script>/gi,'');
  // attributes
  for(const m of html.matchAll(/<[a-zA-Z][^>]*>/g)){
    const tag=m[0];
    for(const a of tag.matchAll(/([a-zA-Z-]+)\s*=\s*"([^"]*)"|([a-zA-Z-]+)\s*=\s*'([^']*)'/g)){
      const name=(a[1]||a[3]).toLowerCase(), val=a[2]??a[4];
      if(!ATTRS.has(name))continue;
      for(const part of splitMarkers(decode(val)))add(part,file+':'+src+':attr');
    }
  }
  // text nodes
  const stripped=html.replace(/<[^>]*>/g,'\u0002');
  for(const chunk of stripped.split('\u0002')){
    for(const part of splitMarkers(decode(chunk)))add(part,file+':'+src);
  }
}
function walk(node,file){
  if(!node||typeof node!=='object')return;
  if(Array.isArray(node)){for(const n of node)walk(n,file);return;}
  if(node.type==='Literal'&&typeof node.value==='string'&&!node.regex){
    const v=node.value;
    if(CJK.test(v)){
      if(/<[a-zA-Z][^>]*>/.test(v)&&/>/.test(v))extractHtml('lit',v,file);
      else add(v,file+':lit');
    }
  } else if(node.type==='TemplateLiteral'){
    let skeleton='',hasCjk=false;
    node.quasis.forEach((q,i)=>{
      const v=q.value.cooked;
      if(CJK.test(v))hasCjk=true;
      skeleton+=v;
      if(i<node.expressions.length)skeleton+='\u0000'+i+'\u0000';
    });
    if(hasCjk){
      if(/<[a-zA-Z][^>]*>/.test(skeleton)&&/>/.test(skeleton))extractHtml('tpl',skeleton,file);
      else node.quasis.forEach(q=>add(q.value.cooked,file+':tpl'));
    }
  }
  for(const k of Object.keys(node)){
    if(['type','start','end','loc','range','raw'].includes(k))continue;
    const v=node[k];
    if(v&&typeof v==='object')walk(v,file);
  }
}
const files=fs.readdirSync('js').filter(f=>f.endsWith('.js')).map(f=>'js/'+f);
files.push('server.mjs');
for(const file of files){
  const src=fs.readFileSync(file,'utf8');
  let ast;
  try{ast=parse(src,{ecmaVersion:'latest',sourceType:'module',allowHashBang:true});}
  catch(e){console.error('parse fail',file,e.message);continue;}
  walk(ast,file);
}
// index.html
{
  const html=fs.readFileSync('index.html','utf8');
  extractHtml('','<body>'+html+'</body>','index.html');
}
// trim duplicates
for(const k of [...keys.keys()]){
  const t=k.trim();
  if(t!==k&&CJK.test(t))add(t,k+':trim');
}
const sorted=[...keys.keys()].sort((a,b)=>b.length-a.length);
fs.writeFileSync('.i18n-work/keys.json',JSON.stringify(sorted,null,2));
console.log('keys',sorted.length,'chars',sorted.reduce((n,s)=>n+s.length,0));
console.log('longest:');
for(const s of sorted.slice(0,15))console.log(JSON.stringify(s.slice(0,160)));
console.log('short keys:',sorted.filter(s=>s.trim().length<=1).slice(0,50).join('|'));
