import fs from 'node:fs';
const cache=JSON.parse(fs.readFileSync('.i18n-work/translations.json','utf8')).exact;
const keys=JSON.parse(fs.readFileSync('.i18n-work/exact_norm.json','utf8')).filter(k=>!(k in cache)).slice(0,8);
const sys='Translate each Simplified Chinese game UI string to concise English (US). Keep numbers, symbols, key names, weapon codes and units unchanged. Return ONLY a JSON array of [id, translation] pairs, one per item, using the 1-based ids below. No analysis, alternatives, notes or markdown.';
const payload=Object.fromEntries(keys.map((s,i)=>[String(i+1),s]));
const body={model:'local',temperature:0,max_tokens:1200,chat_template_kwargs:{enable_thinking:false},
 response_format:{type:'json_schema',json_schema:{name:'pairs',strict:true,schema:{type:'array',minItems:keys.length,maxItems:keys.length,items:{type:'array',prefixItems:[{type:'integer'},{type:'string'}]}}}},
 messages:[{role:'system',content:sys},{role:'user',content:JSON.stringify(payload)}]};
const t=Date.now();
const r=await fetch('http://127.0.0.1:8088/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(300000)});
const raw=await r.text(); console.log('status',r.status,raw.slice(0,400)); let d; try{d=JSON.parse(raw)}catch{process.exit(0)}; console.log('elapsed',((Date.now()-t)/1000).toFixed(1),'usage',d.usage);
console.log(JSON.stringify(d.choices?.[0]?.message?.content));
console.log(d.choices?.[0]?.message?.content);
