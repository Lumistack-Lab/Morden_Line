import fs from 'node:fs';
const ENDPOINT='http://127.0.0.1:8088/v1/chat/completions';
const raw=JSON.parse(fs.readFileSync('.i18n-work/patterns_new.json','utf8'));
const toKey=s=>s.replace(/\u0000(\d+)\u0000/g,'{$1}').trim();
const CACHE='.i18n-work/translations.json';
let cache=JSON.parse(fs.readFileSync(CACHE,'utf8'));
const save=()=>fs.writeFileSync(CACHE,JSON.stringify(cache,null,2));
const ph=s=>[...s.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort().join(',');
const SYS='Translate each Simplified Chinese game UI string to concise English (US). Strings contain placeholders like {0}, {1}, {2}; copy every placeholder exactly as-is, keep the same set of placeholders, and place them where they read naturally in English. Keep numbers, symbols, key names and command names unchanged. Return ONLY a JSON array of [id, translation] pairs, using the 1-based ids in the input. Never include analysis, alternatives, notes or markdown.';
function parsePairs(content,count){
  const c=content.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
  const a=c.indexOf('['),b=c.lastIndexOf(']'); let arr;
  if(a>=0&&b>a){try{arr=JSON.parse(c.slice(a,b+1));}catch{}}
  if(!Array.isArray(arr))return null;
  const map=new Map();
  for(const p of arr){if(!Array.isArray(p)||p.length<2)return null;const id=Number(p[0]),en=p[1];if(!Number.isInteger(id)||id<1||id>count||typeof en!=='string'||map.has(id))return null;map.set(id,en);}
  if(map.size!==count)return null;
  return Array.from({length:count},(_,i)=>map.get(i+1));
}
async function ask(items){
  const payload=Object.fromEntries(items.map((s,i)=>[String(i+1),s]));
  const body={model:'local',temperature:0,max_tokens:2500,chat_template_kwargs:{enable_thinking:false},
    response_format:{type:'json_schema',json_schema:{name:'pairs',strict:true,schema:{type:'array',minItems:items.length,maxItems:items.length,items:{type:'array',prefixItems:[{type:'integer'},{type:'string'}]}}}},
    messages:[{role:'system',content:SYS},{role:'user',content:JSON.stringify(payload)}]};
  const res=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(600000)});
  if(!res.ok)throw new Error('HTTP '+res.status);
  const d=await res.json();const out=parsePairs(d.choices?.[0]?.message?.content??'',items.length);
  if(!out)throw new Error('bad pairs');return out;
}
const list=raw.map(toKey);
const todo=[...new Set(list)].filter(k=>!(k in cache.patterns));
console.log('pattern todo',todo.length);
let i=0,batch=20;
while(i<todo.length){
  const chunk=todo.slice(i,i+batch);
  try{
    const out=await ask(chunk);let got=0;
    for(let j=0;j<chunk.length;j++){
      const zh=chunk[j],en=out[j];
      if(typeof en==='string'&&en.trim()&&ph(zh)===ph(en)){cache.patterns[zh]=en.trim();got++;}
    }
    save();console.log('patterns',i,chunk.length,got,Object.keys(cache.patterns).length);
    i+=chunk.length;if(batch<20)batch=Math.min(20,batch*2);
  }catch(e){console.error('pattern error',i,e.message.slice(0,120));if(batch>1)batch=Math.max(1,Math.floor(batch/2));else i+=1;}
}
console.log('PATTERNS DONE',Object.keys(cache.patterns).length);
