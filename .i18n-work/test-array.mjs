import fs from 'node:fs';
const todo=JSON.parse(fs.readFileSync('.i18n-work/todo_exact.json','utf8')).slice(0,20);
const sys='You are a professional game localization translator. Translate each Simplified Chinese game UI string into concise, natural English (US) for a modern first-person shooter. Translate each whole string. Keep numbers, symbols, key names, model codes and units exactly as-is. Return a JSON array of strings with exactly the same number of items, in the same order. No ids, no explanations, no markdown.';
const body={model:'local',temperature:0,max_tokens:1600,chat_template_kwargs:{enable_thinking:false},messages:[{role:'system',content:sys},{role:'user',content:JSON.stringify(todo)}]};
const t0=Date.now();
const r=await fetch('http://127.0.0.1:8088/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(300000)});
const d=await r.json(); console.log(d.choices[0].message.content); console.log('elapsed',((Date.now()-t0)/1000).toFixed(1),'usage',d.usage);
