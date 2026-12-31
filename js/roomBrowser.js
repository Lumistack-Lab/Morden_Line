import {splitInvite} from './net.js';

const localPage=()=>['localhost','127.0.0.1'].includes(location.hostname);
async function nearby(){
  if(!localPage())return [];
  const response=await fetch('/local/lan',{method:'POST',headers:{'X-MF-LAN':'1'},signal:AbortSignal.timeout(3000)});
  if(!response.ok)throw Error('LAN '+response.status);
  return response.json();
}
function button(text,action){
  const b=document.createElement('button');b.className='btn ghost small';b.textContent=text;b.onclick=action;return b;
}
async function copy(text,output){
  output.textContent=text;
  try{await navigator.clipboard.writeText(text);output.textContent='已复制 · '+text;}catch{/* HTTP LAN pages may only allow manual copy. */}
}
export function mountInvitation(root,net,room){
  const box=root.querySelector('[data-invitation]');if(!box)return;
  const input=box.querySelector('input'),out=box.querySelector('output'),links=box.querySelector('[data-links]');
  const invite=()=>{
    try{
      const raw=splitInvite(input.value).address;
      if(!raw||/^\d+$/.test(raw))throw Error('请填完整的房主地址和游戏端口');
      const addr=net.normalizeAddress(raw);
      if(['localhost','127.0.0.1','[::1]'].includes(new URL(net.socketURL(addr)).hostname))throw Error('请使用局域网 IP 或公网映射地址，不能分享本机回环地址');
      copy(addr+'#'+room.id,out);
    }catch(e){out.textContent=e.message;}
  };
  input.value=net.shareAddress||net.address||(!localPage()?location.host:'');
  input.oninput=()=>{net.shareAddress=input.value;};
  box.querySelector('button').onclick=invite;
  if(!net.address)nearby().then(list=>{
    if(!box.isConnected)return;
    const self=list.find(s=>s.local);
    for(const ip of self?.ips||[]){
      const addr=ip+':'+self.port;
      links.append(button(addr,()=>copy(addr+'#'+room.id,out)));
    }
  }).catch(()=>{});
}

// The page owns one directory subscription. Switching endpoints never navigates away
// from the local origin (save, microphone, hardware settings and loadout stay local).
export function mountDirectory(root,net,paint){
  const get=id=>root.querySelector('#'+id);
  const input=get('netRoomAddress'),status=get('netRoomAddrMsg'),servers=get('lanList');
  const name=get('netName'),join=get('netRoomConnect'),create=get('netCreate');
  let seq=0,timer,stopped=false,signature='',connected=false;
  const current=()=>root.isConnected&&!stopped;
  const report=(text,error=false)=>{
    status.textContent=text;status.classList.toggle('failure',error);get('copyError').hidden=!error;
    get('copyError').textContent='复制详情';
  };
  const ready=value=>{
    connected=value;create.disabled=!value;
    if(value)create.textContent=net.address?'在当前服务器建房':'一键建房';
  };
  const saveName=()=>{if(name.value.trim()!==net.name)net.setName(name.value);};
  const connect=async(value,roomId)=>{
    let target;
    try{target=splitInvite(value);net.setAddress(target.address);}
    catch(e){
      // Do not let an earlier pending invitation silently take over after a typo.
      if(net.pend){seq++;net.dispose();ready(false);}
      report(`[${e.code||'INPUT'}] ${e.message}`,true);return;
    }
    const ticket=++seq;
    ready(false);paint([]);saveName();input.value=roomId?value+'#'+roomId:value;
    get('netEndpoint').textContent=net.address||location.host;
    report('正在连接 · '+net.socketURL());
    try{
      await net.connect();
      if(!current()||ticket!==seq)return;
      ready(true);get('netEndpoint').textContent=net.address||location.host;
      report('已连接 · '+net.socketURL());
      net.refresh();
      const id=roomId||target.id;
      if(id)net.join(id);
    }catch(e){
      if(current()&&ticket===seq&&e.code!=='CANCELLED')report(`[${e.code||'CONNECT'}] ${e.message}`,true);
    }
  };
  const off=[net.on('rooms',list=>{if(current()&&connected)paint(list);}),
    net.on('closed',e=>{if(current()){ready(false);paint([]);report(`[CLOSED] ${e.url} · WS ${e.code} · 请重新连接`,true);}}),
    net.on('err',msg=>{if(current())report('[ROOM] '+msg,true);})];
  get('copyError').onclick=async()=>{
    const text=status.textContent;
    try{await navigator.clipboard.writeText(text);if(text===status.textContent)get('copyError').textContent='已复制';}
    catch{const range=document.createRange();range.selectNodeContents(status);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);}
  };
  get('netGo').onclick=()=>connect('');
  get('netSetName').onclick=saveName;name.onchange=saveName;
  join.onclick=()=>connect(input.value);
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();join.click();}};
  const poll=async()=>{
    if(!current())return;
    try{
      const list=await nearby();if(!current())return;
      const sig=JSON.stringify(list.map(s=>[s.host,s.port,s.rooms,s.entries]));
      if(sig!==signature){
        signature=sig;servers.replaceChildren();
        for(const s of list.filter(s=>!s.local).sort((a,b)=>b.rooms-a.rooms||a.port-b.port)){
          const addr=s.host+':'+s.port,label=(s.host==='127.0.0.1'?'本机':s.host)+':'+s.port;
          for(const [id,n,playing] of s.entries||[]){
            const b=button(`${label} · #${id} · ${n}/16 · ${playing?'进行中':n===16?'已满':'加入'}`,()=>connect(addr,id));
            b.dataset.room=id;b.disabled=!!playing||n>=16;servers.append(b);
          }
          if(!s.entries?.length||s.rooms>s.entries.length){
            const b=button(`${label} · ${s.rooms} 个房间`,()=>connect(addr));b.dataset.port=s.port;servers.append(b);
          }
        }
        if(!servers.childElementCount)servers.textContent=localPage()?'未发现其他服务器，可直接粘贴邀请。':'自动发现需本机启动版，可直接粘贴邀请。';
      }
    }catch{if(!current())return;signature='';servers.textContent='自动发现暂不可用，请填写房主地址。';}
    if(current())timer=setTimeout(poll,1500);
  };
  poll();connect(net.address);
  if(!net.address&&net.lastAddress)input.value=net.lastAddress;
  return ()=>{stopped=true;clearTimeout(timer);off.forEach(fn=>fn());};
}
