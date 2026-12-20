import fs from 'node:fs';
const cache=JSON.parse(fs.readFileSync('.i18n-work/translations.json','utf8'));
const keys=JSON.parse(fs.readFileSync('.i18n-work/exact_norm.json','utf8')).filter(k=>!(k in cache.exact)).slice(0,12);
const sys='Translate each Simplified Chinese game UI string to concise English (US). Keep numbers, symbols, key names, weapon codes and units unchanged. Output a JSON array of English translations, one per item in the same order.';
const body={model:'local',temperature:0,max_tokens:1500,chat_template_kwargs:{enable_thinking:false},
 response_format:{type:'json_schema',json_schema:{name:'translations',strict:true,schema:{type:'array',minItems:keys.length,maxItems:keys.length,items:{type:'string'}}}},
 messages:[{role:'system',content:sys},{role:'user',content:JSON.stringify(keys)}]};
const t=Date.now();
const r=await fetch('http://127.0.0.1:8088/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(300000)});
const txt=await r.text();let d;try{d=JSON.parse(txt)}catch{console.log('RAW',txt.slice(0,500));process.exit(0)}
console.log('status',r.status,'elapsed',((Date.now()-t)/1000).toFixed(1),'usage',d.usage);
console.log(d.choices?.[0]?.message?.content??txt.slice(0,500));
