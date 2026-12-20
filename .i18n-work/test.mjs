import fs from 'node:fs';
const exact=JSON.parse(fs.readFileSync('.i18n-work/exact_norm.json','utf8')).slice(0,20);
const body={model:'local',temperature:0,max_tokens:1200,chat_template_kwargs:{enable_thinking:false},messages:[
{role:'system',content:'You are a professional game localization translator. Translate Simplified Chinese game UI strings into concise, natural English (US) that fits tight game menus. Keep numbers, symbols, key names, weapon/model codes, and units exactly as-is. Preserve any leading/trailing spaces. Output STRICT JSON only, mapping each numeric id to its English translation. Do not add explanations, markdown, or extra keys.'},
{role:'user',content:JSON.stringify(Object.fromEntries(exact.map((s,i)=>[String(i+1),s])))}]};
const t0=Date.now();
const r=await fetch('http://127.0.0.1:8088/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(180000)});
const d=await r.json();console.log(d.choices[0].message.content);console.log('elapsed',((Date.now()-t0)/1000).toFixed(1),'usage',d.usage);
