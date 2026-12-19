import {WEAPONS,normalizeKit,CAMOS,LETHALS,TACTICALS,HELMETS,VESTS,PERKS} from './data.js';
const fields=['name','primary','patt','pcamo','secondary','satt','scamo','perks','lethal','tactical','helmet','vest','blade'];
const check=ok=>{if(!ok)throw Error('无效或不兼容的改枪码');};
export function encodeKit(c){
  const bytes=new TextEncoder().encode(JSON.stringify(fields.map(k=>c[k])));
  return 'MF1-'+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function decodeKit(code){
  const text=code.trim();check(text.length<=4096&&/^MF1-[\w-]+$/.test(text));
  const raw=atob(text.slice(4).replaceAll('-','+').replaceAll('_','/'));
  const list=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,x=>x.charCodeAt(0))));
  check(Array.isArray(list)&&list.length===fields.length);
  const c=Object.fromEntries(fields.map((k,i)=>[k,list[i]]));
  check(typeof c.name==='string'&&c.name.trim()&&c.name.length<=12);
  if(c.blade==null)delete c.blade;else check(typeof c.blade==='string'&&/^k[0-4][0-5]$/.test(c.blade));
  const has=(a,id)=>a.some(e=>e.id===id);
  check(Array.isArray(c.perks)&&c.perks.length===3&&new Set(c.perks).size===3&&c.perks.every(id=>has(PERKS.flat(),id)));
  for(const [k,a] of Object.entries({pcamo:CAMOS,scamo:CAMOS,lethal:LETHALS,tactical:TACTICALS,helmet:HELMETS,vest:VESTS}))check(has(a,c[k]));
  for(const [slot,k] of [['primary','patt'],['secondary','satt']]){
    const id=c[slot],a=c[k];check(typeof id==='string'&&Object.hasOwn(WEAPONS,id));
    check(WEAPONS[id].slot===slot || (slot==='secondary'&&c.perks.includes('overkill')));
    check(a&&typeof a==='object'&&!Array.isArray(a));const clean=normalizeKit(id,a);
    check(Object.keys(a).length===Object.keys(clean).length&&Object.keys(clean).every(s=>clean[s]===a[s]));c[k]=clean;
  }
  return c;
}
