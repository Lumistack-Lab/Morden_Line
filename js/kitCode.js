import {WEAPONS,normalizeKit,CAMOS,LETHALS,TACTICALS,HELMETS,VESTS,PERKS} from './data.js';
import {modelId,tintOf} from './operators.js';
const fields=['name','primary','patt','pcamo','secondary','satt','scamo','perks','lethal','tactical','helmet','vest','blade','model','tint'];
const check=ok=>{if(!ok)throw Error('无效或不兼容的改枪码');};
function pack(prefix,values){
  const bytes=new TextEncoder().encode(JSON.stringify(values));
  return prefix+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function unpack(code,prefix,length){
  const text=code.trim(),body=text.slice(prefix.length);
  check(text.length<=4096 && text.startsWith(prefix) && /^[\w-]+$/.test(body));
  const raw=atob(body.replaceAll('-','+').replaceAll('_','/'));
  const list=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,x=>x.charCodeAt(0))));
  check(Array.isArray(list)&&list.length===length);
  return list;
}
function checkedParts(id,att){
  check(typeof id==='string'&&Object.hasOwn(WEAPONS,id));
  check(att&&typeof att==='object'&&!Array.isArray(att));
  const clean=normalizeKit(id,att);
  check(Object.keys(att).length===Object.keys(clean).length&&Object.keys(clean).every(k=>clean[k]===att[k]));
  return clean;
}

// A gun travels without its source class, slot, perks or operator cosmetics.
function gunKeys(slot){
  check(slot==='primary'||slot==='secondary');
  return slot==='primary'?['patt','pcamo']:['satt','scamo'];
}
export function encodeGun(c,slot){
  const [ak,ck]=gunKeys(slot),id=c[slot],camo=c[ck]??'none';
  check(CAMOS.some(p=>p.id===camo));
  return pack('MFG1-',[id,checkedParts(id,c[ak]??{}),camo]);
}
export function decodeGun(code){
  const [id,att,camo]=unpack(code,'MFG1-',3);
  check(CAMOS.some(p=>p.id===camo));
  return {id,att:checkedParts(id,att),camo};
}
export function withGunCode(c,slot,code){
  const [ak,ck]=gunKeys(slot),{id,att,camo}=decodeGun(code);
  const overkill=slot==='secondary'&&c.perks.includes('overkill');
  check(WEAPONS[id].slot===slot||overkill);
  check(id!==c[slot==='primary'?'secondary':'primary']);
  return {...c,[slot]:id,[ak]:att,[ck]:camo};
}

export function encodeKit(c){
  return pack('MF1-',fields.map(k=>c[k]));
}
export function decodeKit(code){
  const text=code.trim(),body=text.slice(4);
  // Older MF1 codes carry 13 fields and keep the target's operator colours.
  check(text.length<=4096 && text.startsWith('MF1-') && /^[\w-]+$/.test(body));
  const raw=atob(body.replaceAll('-','+').replaceAll('_','/'));
  const list=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,x=>x.charCodeAt(0))));
  check(Array.isArray(list)&&(list.length===13||list.length===fields.length));
  const c=Object.fromEntries(fields.slice(0,list.length).map((k,i)=>[k,list[i]]));
  check(typeof c.name==='string'&&c.name.trim()&&c.name.length<=12);
  if(c.blade==null)delete c.blade;else check(typeof c.blade==='string'&&/^k[0-4][0-5]$/.test(c.blade));
  if(c.model==null)delete c.model;else{check(typeof c.model==='string');check(modelId(c.model)===c.model);}
  if(c.tint==null)delete c.tint;else{check(typeof c.tint==='string'&&tintOf(c.tint)===c.tint);}
  const has=(a,id)=>a.some(e=>e.id===id);
  check(Array.isArray(c.perks)&&c.perks.length===3&&new Set(c.perks).size===3&&c.perks.every(id=>has(PERKS.flat(),id)));
  for(const [k,a] of Object.entries({pcamo:CAMOS,scamo:CAMOS,lethal:LETHALS,tactical:TACTICALS,helmet:HELMETS,vest:VESTS}))check(has(a,c[k]));
  for(const [slot,k] of [['primary','patt'],['secondary','satt']]){
    const id=c[slot];
    c[k]=checkedParts(id,c[k]);
    check(WEAPONS[id].slot===slot || (slot==='secondary'&&c.perks.includes('overkill')));
  }
  return c;
}
