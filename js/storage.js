// Only shadow failed writes. A successful read still sees the original browser profile.
const changes=new Map();
let warned=false;
function warn(){
  if(warned)return;
  warned=true;
  if(typeof document==='undefined')return;
  const notice=document.createElement('div');
  notice.setAttribute('role','status');
  notice.style.cssText='position:fixed;top:10px;left:50%;transform:translateX(-50%);background:#171e21;color:#ffe1a0;padding:8px 14px;z-index:99999;pointer-events:none';
  notice.textContent='浏览器未允许保存或存储已满，本次更改仅在当前页面有效。';
  document.body?.append(notice);setTimeout(()=>notice.remove(),9000);
}
function write(key,value){
  try{
    if(value===null)globalThis.localStorage.removeItem(key);
    else globalThis.localStorage.setItem(key,value);
    changes.delete(key);
  }catch{changes.set(key,value);warn();}
}
export const store={
  getItem(key){
    if(changes.has(key))return changes.get(key);
    try{return globalThis.localStorage.getItem(key);}catch{warn();return null;}
  },
  setItem(key,value){write(key,String(value));},
  removeItem(key){write(key,null);}
};