// The desktop save is authoritative. Browser-only sessions keep their original storage.
const changes=new Map();
let warned=false;
function warn(message='浏览器未允许保存或存储已满，本次更改仅在当前页面有效。'){
  if(warned)return;
  warned=true;
  if(typeof document==='undefined')return;
  const notice=document.createElement('div');
  notice.setAttribute('role','status');
  notice.style.cssText='position:fixed;top:10px;left:50%;transform:translateX(-50%);background:#171e21;color:#ffe1a0;padding:8px 14px;z-index:99999;pointer-events:none';
  notice.textContent=message;
  document.body?.append(notice);setTimeout(()=>notice.remove(),9000);
}
const keys=['mf_profile','mf_settings','mf_netname','mf_netaddress','mf_range_best'];
function parseSave(text){
  let value;
  try{value=JSON.parse(text);}catch{throw Error('bad save');}
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('bad save');
  const raw=value.data&&typeof value.data==='object'&&!Array.isArray(value.data)?value.data:value;
  const data={};
  for(const [key,val] of Object.entries(raw)){
    if(!keys.includes(key))continue;
    if(typeof val!=='string')throw Error('bad value');
    if(key==='mf_profile'||key==='mf_settings'){
      const obj=JSON.parse(val);
      if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('bad data');
    }
    data[key]=val;
  }
  if(!Object.keys(data).length)throw Error('empty save');
  return data;
}
let disk=null,revision=0,pending=Promise.resolve(),dirty=false,failed=false;
async function request(payload){
  const r=await fetch('/local/save',{method:'POST',headers:{'X-MF-Save':'1'},mode:'same-origin',cache:'no-store',
    keepalive:true,body:JSON.stringify(payload),signal:AbortSignal.timeout(5000)});
  if(r.status===204||r.status===404)return null;
  if(!r.ok)throw Error('save '+r.status);
  return r.json();
}
function saveFailed(){
  failed=true;warn('本机存档未同步。请检查磁盘权限或关闭重复窗口，备份后再重开游戏。');
}
function queueSave(){
  if(!disk||dirty||failed)return;
  dirty=true;
  pending=pending.then(async()=>{
    dirty=false;if(failed)return;
    const result=await request({action:'write',revision,data:disk});
    revision=result.revision;
  }).catch(saveFailed);
}
function mirror(key,value){
  try{
    if(value===null)globalThis.localStorage.removeItem(key);
    else globalThis.localStorage.setItem(key,value);
    changes.delete(key);
  }catch{changes.set(key,value);if(!disk)warn();}
}
function write(key,value){
  mirror(key,value);
  if(!disk||!keys.includes(key))return;
  if(value===null)delete disk[key];else disk[key]=value;
  queueSave();
}
export const store={
  async init(){
    if(!['localhost','127.0.0.1'].includes(location.hostname))return;
    try{
      const state=await request({action:'read'});if(!state)return;
      revision=state.revision;
      if(revision===0){
        const seed={};
        for(const key of keys){const v=globalThis.localStorage.getItem(key);if(v!==null)seed[key]=v;}
        disk=seed;
        if(Object.keys(seed).length){queueSave();await this.flush();}
      }else{
        disk=state.data;
        // Keep a previous origin's progress intact if the first desktop launch used another port.
        try{
          const local=globalThis.localStorage;
          if(local.getItem('mf_profile') && local.getItem('mf_profile')!==disk.mf_profile && !local.getItem('mf_before_disk')){
            local.setItem('mf_before_disk',JSON.stringify(Object.fromEntries(keys.map(k=>[k,local.getItem(k)]))));
          }
          for(const key of keys)mirror(key,disk[key]??null);
        }catch{/* The disk copy is still available when browser storage is disabled. */}
      }
    }catch{saveFailed();}
  },
  async flush(){while(true){const p=pending;await p;if(p===pending)return !failed;}},
  // Snapshot in the same shape as the local player.json so an exported file can
  // also be dropped into Saves to restore progress.
  exportData(){
    const data={};
    for(const key of keys){
      const value=this.getItem(key);
      if(value!==null)data[key]=String(value);
    }
    return {version:1,revision,exportedAt:new Date().toISOString(),data};
  },
  importData(text){
    const data=parseSave(text);
    for(const key of keys)this.setItem(key,Object.hasOwn(data,key)?data[key]:null);
    return Object.keys(data);
  },
  get status(){return failed?'本机存档未同步':disk?'本机存档 · %LOCALAPPDATA% / Modern-Frontline / Saves / player.json':'浏览器存档 · 使用 Windows 启动器可启用本机文件';},
  getItem(key){
    if(disk&&keys.includes(key))return disk[key]??null;
    if(changes.has(key))return changes.get(key);
    try{return globalThis.localStorage.getItem(key);}catch{warn();return null;}
  },
  setItem(key,value){write(key,String(value));},
  removeItem(key){write(key,null);}
};