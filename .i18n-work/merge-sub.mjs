import fs from 'node:fs';
const todo=JSON.parse(fs.readFileSync('.i18n-work/todo_exact_remaining.json','utf8'));
const cachePath='.i18n-work/translations.json';
const cache=JSON.parse(fs.readFileSync(cachePath,'utf8'));
const got=new Map();
for(let n=0;n<6;n++){
  const f=`.i18n-work/sub_out_${n}.txt`;
  if(!fs.existsSync(f)){console.log('missing',f);continue;}
  const lines=fs.readFileSync(f,'utf8').split(/\r?\n/).filter(l=>l.trim());
  for(const line of lines){
    const m=line.match(/^(\d+)\t([^\t]+)$/);
    if(!m){console.error('bad line',f,JSON.stringify(line.slice(0,120)));continue;}
    const id=Number(m[1]);
    if(got.has(id)){console.error('dup id',id);continue;}
    got.set(id,m[2].trim());
  }
  console.log(f,lines.length,'lines');
}
let filled=0;const missing=[];
for(let i=0;i<todo.length;i++){
  const en=got.get(i);
  if(en){cache.exact[todo[i]]=en;filled++;}
  else missing.push([i,todo[i]]);
}
fs.writeFileSync(cachePath,JSON.stringify(cache,null,2));
console.log('filled',filled,'missing',missing.length,'cache exact',Object.keys(cache.exact).length);
if(missing.length){console.log(missing.slice(0,20).map(([i,k])=>`${i}\t${k}`).join('\n'));fs.writeFileSync('.i18n-work/missing_sub.txt',missing.map(([i,k])=>`${i}\t${k}`).join('\n')+'\n');}
