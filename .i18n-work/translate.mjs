import fs from 'node:fs';
const ENDPOINT='http://127.0.0.1:8088/v1/chat/completions';
const exact=JSON.parse(fs.readFileSync('.i18n-work/exact_norm.json','utf8'));
const patternsRaw=JSON.parse(fs.readFileSync('.i18n-work/patterns.json','utf8')).map(s=>s.trim());
const CACHE='.i18n-work/translations.json';
let cache=fs.existsSync(CACHE)?JSON.parse(fs.readFileSync(CACHE,'utf8')):{exact:{},patterns:{}};
const save=()=>fs.writeFileSync(CACHE,JSON.stringify(cache,null,2));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const placeholders=s=>[...s.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort().join(',');
async function ask(items, kind){
  const sys = kind==='exact'
    ? 'You are a professional game localization translator. Translate each Simplified Chinese game UI string into concise, natural English (US) for a modern first-person shooter. Keep numbers, symbols, key names (WASD, Esc, Tab, M, N, B, L, T, F, G, E, Q, R, V, Z, FPS, AI, etc), command names like /gamemode, weapon/model codes (M4, AK, AWP, QBZ-95-1), and units exactly as-is. Translate entire strings, not fragments. Output STRICT JSON only, mapping each numeric id to its English translation. No explanations or markdown.'
    : 'You are a professional game localization translator. Translate each Simplified Chinese game UI string into concise, natural English (US). Strings contain placeholders like {0}, {1}, {2}; copy every placeholder exactly as-is, keep the same set of placeholders, and place them where they read naturally in English. Keep numbers, symbols, key names, and command names exactly as-is. Output STRICT JSON only, mapping each numeric id to its English translation. No explanations or markdown.';
  const payload=Object.fromEntries(items.map(([id,zh])=>[String(id),zh]));
  const chars=items.reduce((n,[,z])=>n+z.length,0);
  const body={model:'local',temperature:0,max_tokens:Math.min(4096,500+chars*3),
    chat_template_kwargs:{enable_thinking:false},
    messages:[{role:'system',content:sys},{role:'user',content:JSON.stringify(payload)}]};
  const res=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(600000)});
  if(!res.ok)throw new Error('HTTP '+res.status+' '+(await res.text()).slice(0,200));
  const data=await res.json();
  let content=data.choices?.[0]?.message?.content??'';
  content=content.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
  return parseObj(content);
}
function parseObj(content){
  content=content.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
  const attempts=[];attempts.push(content);
  const a=content.indexOf('{'),b=content.lastIndexOf('}');
  if(a>=0&&b>a)attempts.push(content.slice(a,b+1));
  for(const cand of attempts){
    try{const o=JSON.parse(cand);if(o&&typeof o==='object')return o;}catch{}
  }
  // Recover quoted "id": "value" pairs even if the model wrapped or appended text.
  const out={};
  for(const m of content.matchAll(/"?(\d+)"?\s*:\s*"((?:\\.|[^"\\])*)"/g)){
    try{out[m[1]]=JSON.parse('"'+m[2].replace(/\n/g,'\\n')+'"');}catch{out[m[1]]=m[2];}
  }
  if(Object.keys(out).length)return out;
  fs.appendFileSync('.i18n-work/failed_raw.txt',content+'\n---\n');
  throw new Error('not json: '+content.slice(0,300));
}
function accept(kind,zh,en){
  if(typeof en!=='string')return false;
  en=en.trim();
  if(!en)return false;
  if(kind==='patterns'){
    if(placeholders(zh)!==placeholders(en))return false;
  }
  return true;
}
async function run(list, kind, batchSize){
  const cacheMap=cache[kind];
  let todo=list.filter(s=>!(s in cacheMap));
  console.log(`[${kind}] total=${list.length} todo=${todo.length}`);
  const maxBatch=batchSize;
  let batch=maxBatch, i=0;
  const misses=[];
  while(i<todo.length){
    const items=todo.slice(i,i+batch).map((s,j)=>[j+1,s]);
    try{
      const obj=await ask(items,kind);
      let got=0;
      for(const [id,zh] of items){
        const en=obj[String(id)];
        if(accept(kind,zh,en)){cacheMap[zh]=en.trim();got++;}
      }
      save();
      console.log(`[${kind}] i=${i} n=${items.length} got=${got} total=${Object.keys(cacheMap).length}`);
      for(const [,zh] of items) if(!(zh in cacheMap)) misses.push(zh);
      i+=items.length;
      if(batch<maxBatch)batch=Math.min(maxBatch,batch*2);
    }catch(e){
      console.error(`[${kind}] error i=${i} batch=${batch}:`,e.message.slice(0,200));
      if(batch>1){batch=Math.max(1,Math.floor(batch/2));}
      else{for(const [,zh] of items)misses.push(zh);i+=items.length;batch=maxBatch;}
      await sleep(500);
    }
  }
  let pending=[...new Set(misses)].filter(s=>!(s in cacheMap));
  console.log(`[${kind}] recovery pending=${pending.length}`);
  for(const zh of pending){
    for(let attempt=0;attempt<4&&!(zh in cacheMap);attempt++){
      try{
        const obj=await ask([[1,zh]],kind);
        const en=obj['1'];
        if(accept(kind,zh,en)){cacheMap[zh]=en.trim();save();}
      }catch(e){console.error(`[${kind}] recovery fail`,JSON.stringify(zh.slice(0,40)),e.message.slice(0,120));}
      await sleep(200);
    }
  }
  const stillMissing=list.filter(s=>!(s in cacheMap));
  console.log(`[${kind}] done have=${Object.keys(cacheMap).length} stillMissing=${stillMissing.length}`);
  if(stillMissing.length)fs.writeFileSync(`.i18n-work/missing_${kind}.json`,JSON.stringify(stillMissing,null,2));
}

await run(exact,'exact',40);
await run(patternsRaw,'patterns',20);
console.log('ALL DONE');
