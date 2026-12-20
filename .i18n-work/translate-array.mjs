import fs from 'node:fs';
const ENDPOINT='http://127.0.0.1:8088/v1/chat/completions';
const exact=JSON.parse(fs.readFileSync('.i18n-work/exact_norm.json','utf8'));
const patternsRaw=JSON.parse(fs.readFileSync('.i18n-work/patterns.json','utf8')).map(s=>s.trim());
const CACHE='.i18n-work/translations.json';
let cache=fs.existsSync(CACHE)?JSON.parse(fs.readFileSync(CACHE,'utf8')):{exact:{},patterns:{}};
const save=()=>fs.writeFileSync(CACHE,JSON.stringify(cache,null,2));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ph=s=>[...s.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort().join(',');
const SYS='Translate each Simplified Chinese game UI string to concise English (US). Keep numbers, symbols, key names, weapon/model codes and units unchanged. Output ONLY a valid JSON array of English translations, one per item in the same order. Never include analysis, alternatives, notes or markdown.';
const SYS_PAT='Translate each Simplified Chinese game UI string to concise English (US). Strings may contain placeholders like {0}, {1}, {2}; copy every placeholder exactly as-is and keep the same set of placeholders. Output ONLY a valid JSON array of English translations, one per item in the same order. Never include analysis, alternatives, notes or markdown.';
function stripFence(c){return c.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();}
function parseArray(content, expected=Infinity){
  const c=stripFence(content);
  // Prefer a valid JSON array if the model emitted clean JSON.
  const a=c.indexOf('['),b=c.lastIndexOf(']');
  if(a>=0&&b>a){
    try{const arr=JSON.parse(c.slice(a,b+1));if(Array.isArray(arr))return arr.map(x=>String(x));}catch{}
  }
  // Fall back to one translation per line, tolerating missing commas/quotes.
  let body=c;
  if(a>=0&&b>a)body=c.slice(a+1,b);
  const out=[];
  for(let line of body.split(/\r?\n/)){
    line=line.trim();
    if(!line||line==='['||line===']'||line===',')continue;
    line=line.replace(/^[,\s]+/,'').replace(/[,\s]+$/,'');
    if(line.startsWith('['))line=line.slice(1).trim();
    if(line.endsWith(']'))line=line.slice(0,-1).trim();
    line=line.replace(/^[,\s]+/,'').replace(/[,\s]+$/,'');
    if(!line)continue;
    if(line.startsWith('"')&&line.endsWith('"')){
      try{out.push(JSON.parse(line));continue;}catch{}
    }
    if(line.endsWith('"'))line=line.slice(0,-1);
    if(line.startsWith('"'))line=line.slice(1);
    out.push(line.replace(/\\"/g,'"').replace(/\\n/g,'\n'));
  }
  return out;
}
async function ask(items, kind){
  const sys=kind==='exact'?SYS:SYS_PAT;
  const chars=items.reduce((n,z)=>n+z.length,0);
  const body={model:'local',temperature:0,max_tokens:Math.min(4096,400+chars*2),
    chat_template_kwargs:{enable_thinking:false},
    response_format:{type:'json_schema',json_schema:{name:'translations',strict:true,schema:{type:'array',minItems:items.length,maxItems:items.length,items:{type:'string'}}}},
    messages:[{role:'system',content:sys},{role:'user',content:JSON.stringify(items)}]};
  const res=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(600000)});
  if(!res.ok)throw new Error('HTTP '+res.status+' '+(await res.text()).slice(0,200));
  const data=await res.json();
  return parseArray(data.choices?.[0]?.message?.content??'',items.length);
}
async function run(list, kind, batchSize){
  const cacheMap=cache[kind];
  const todo=list.filter(s=>!(s in cacheMap));
  console.log(`[${kind}] total=${list.length} todo=${todo.length}`);
  const maxBatch=batchSize;
  let batch=maxBatch,i=0;const misses=[];
  while(i<todo.length){
    const chunk=todo.slice(i,i+batch);
    try{
      const out=await ask(chunk,kind);
      if(out.length===chunk.length){
        let got=0;
        for(let j=0;j<chunk.length;j++){
          const zh=chunk[j],en=out[j];
          if(typeof en==='string'&&en.trim()&&(kind!=='patterns'||ph(zh)===ph(en))){cacheMap[zh]=en.trim();got++;}
        }
        for(const zh of chunk)if(!(zh in cacheMap))misses.push(zh);
        save();
        console.log(`[${kind}] i=${i} n=${chunk.length} got=${got} total=${Object.keys(cacheMap).length}`);
        i+=chunk.length;
        if(batch<maxBatch)batch=Math.min(maxBatch,batch*2);
      }else if(batch>1){
        batch=Math.max(1,Math.floor(batch/2));
        // don't advance; retry the same slice with a smaller batch
      }else{
        misses.push(chunk[0]);i+=1;batch=maxBatch;
      }
    }catch(e){
      console.error(`[${kind}] error i=${i} batch=${batch}:`,e.message.slice(0,200));
      if(batch>1)batch=Math.max(1,Math.floor(batch/2));else{misses.push(chunk[0]);i+=1;batch=maxBatch;}
      await sleep(500);
    }
  }
  let pending=[...new Set(misses)].filter(s=>!(s in cacheMap));
  console.log(`[${kind}] recovery pending=${pending.length}`);
  for(const zh of pending){
    for(let attempt=0;attempt<5&&!(zh in cacheMap);attempt++){
      try{
        const out=await ask([zh],kind);
        if(out.length===1&&out[0]&&out[0].trim()&&(kind!=='patterns'||ph(zh)===ph(out[0]))){cacheMap[zh]=out[0].trim();save();}
      }catch(e){console.error(`[${kind}] recovery fail`,JSON.stringify(zh.slice(0,30)),e.message.slice(0,100));}
      await sleep(200);
    }
  }
  const still=todo.filter(s=>!(s in cacheMap));
  console.log(`[${kind}] done have=${Object.keys(cacheMap).length} still=${still.length}`);
  if(still.length)fs.writeFileSync(`.i18n-work/missing_${kind}.json`,JSON.stringify(still,null,2));
}
await run(exact,'exact',50);
await run(patternsRaw,'patterns',25);
console.log('ALL DONE');
