import {store} from './storage.js';

const protocol=2;
const controls=new Set(['returned','build','rooms','err','lobby','start','left','closed','roomClosed','host','ok']);
const issue=(code,message)=>Object.assign(new Error(message),{code});
const clean=value=>String(value??'').normalize('NFKC').trim().replace(/[\u200b-\u200d\ufeff]/g,'');

// Invitations are data, not navigation. Only contact the address after an explicit click.
export function splitInvite(value){
  const [address,id,...rest]=clean(value).split('#');
  if(id!==undefined && (rest.length || !address.trim() || !/^[a-f0-9]{6}$/i.test(id.trim())))
    throw issue('INVITE','邀请格式为 主机:端口#六位房间号');
  return {address:address.trim(),id:id?.trim().toLowerCase()};
}
export class Net {
  constructor(game){
    this.game=game;
    this.name=store.getItem('mf_netname')||'';
    this.lastAddress=store.getItem('mf_netaddress')||'';
    this.address='';this.handlers=new Map();this.reset();
  }
  on(k,fn){
    if(!this.handlers.has(k))this.handlers.set(k,new Set());
    this.handlers.get(k).add(fn);return ()=>this.handlers.get(k)?.delete(fn);
  }
  emit(k,m){for(const fn of [...(this.handlers.get(k)||[])])try{fn(m);}catch(e){console.error(e);}}
  reset(){
    clearInterval(this.watchdog);this.watchdog=null;
    this.state='off';this.ws=null;this.pend=null;this.cid=0;this.build=null;this.leaving=0;
    this.clearRoom();
  }
  clearRoom(){this.comms?.dispose();this.comms=null;this.room=null;this.isHost=false;this.entering=null;this.starting=false;this.matchKey=null;}
  dispose(){
    const {ws,pend}=this;this.reset();
    pend?.cancel();ws?.close();
  }
  normalizeAddress(value){
    let raw=clean(value).replace(/\s*:\s*(?=\d+\s*(?:\/|$))/,':').replace(/\s+(?=\d+$)/,':').replace(/\s+\/$/,'/');
    if(!raw)return '';
    if(/^\d+$/.test(raw)){
      if(+raw<1 || +raw>65535)throw issue('PORT_RANGE','端口需要在 1–65535 之间');
      const saved=this.address||this.lastAddress;
      if(!saved)throw issue('HOST_REQUIRED','首次连接需要域名或 IP，不能只填公网端口');
      const base=new URL(this.socketURL(saved));raw=base.protocol+'//'+base.hostname+':'+raw;
    }
    if(/[?#@\\\s]/.test(raw))throw issue('FORMAT','不要包含账号、空格或网址参数');
    const scheme=raw.match(/^([a-z]+):\/\//i)?.[1].toLowerCase();
    if(scheme && !['ws','wss','tcp','http','https'].includes(scheme))throw issue('SCHEME','仅支持 TCP、WS、WSS 和网页地址');
    const secure=scheme==='wss'||scheme==='https'||(!scheme&&location.protocol==='https:');
    if(!secure && location.protocol==='https:')throw issue('MIXED_CONTENT','HTTPS 页面需要 WSS；普通 TCP 请从本机启动版连接');
    const tail=raw.replace(/^[a-z]+:\/\//i,'');
    const endpoint=tail.split('/')[0],hostPort=endpoint.replace(/^\[[^\]]+\]/,'ipv6');
    const port=hostPort.split(':');
    if(port.length>2)throw issue('FORMAT','只填一个游戏端口；IPv6 地址请使用 [地址]:端口');
    if(port.length===2){
      if(!/^\d+$/.test(port[1]))throw issue('PORT_FORMAT','端口必须是十进制整数，例如 25822');
      if(+port[1]<1||+port[1]>65535)throw issue('PORT_RANGE',`端口 ${port[1].slice(0,10)} 超出 1–65535`);
    }
    if(!port[0] || /^\d+$/.test(port[0]))throw issue('HOST_REQUIRED','请填写房主域名或完整 IP 地址');
    const prefix=secure?'wss://':'ws://';let u;
    try{u=new URL(prefix+tail);}catch{throw issue('HOST','请检查域名、IP 与端口格式');}
    if(!['/','/ws','/index.html'].includes(u.pathname))throw issue('PATH','游戏使用 /ws，请不要附带其他路径');
    return secure||scheme==='ws'||scheme==='tcp'?prefix+u.host:u.host;
  }
  socketURL(address=this.address){
    const endpoint=address||location.host;
    return (/^wss?:\/\//i.test(endpoint)?endpoint:(location.protocol==='https:'?'wss://':'ws://')+endpoint)+'/ws';
  }
  setAddress(value){
    const address=this.normalizeAddress(value);
    if(this.room)throw issue('IN_ROOM','请先退出当前房间');
    if(address!==this.address)this.shareAddress='';
    if(address!==this.address || this.pend){this.dispose();this.address=address;}
  }
  connect(){
    if(this.ws?.readyState===1)return Promise.resolve();
    if(this.pend)return this.pend.p;
    // A previous close event must not reset the replacement connection.
    if(this.ws)this.dispose();
    const url=this.socketURL(),start=performance.now(),tls=url.startsWith('wss:');
    this.state='connecting';let ws;
    try{ws=new WebSocket(url);}catch(e){
      this.reset();return Promise.reject(issue('BROWSER',`浏览器拒绝该地址或端口 · ${e.name} · ${url}`));
    }
    let resolve,reject,opened=false;
    const p=new Promise((ok,no)=>{resolve=ok;reject=no;});
    const fail=(code,why,closeCode)=>{
      if(this.pend?.ws!==ws)return;
      clearTimeout(timer);this.reset();ws.close();
      const elapsed=Math.round(performance.now()-start);
      reject(issue(code,`${why} · ${opened?'游戏握手':'WebSocket'} · ${url} · ${elapsed} ms${closeCode?' · WS '+closeCode:''}`));
    };
    const timer=setTimeout(()=>fail('TIMEOUT','连接超时，请核对实际游戏端口和转发目标'),10000);
    this.pend={ws,p,cancel:()=>{clearTimeout(timer);ws.close();reject(issue('CANCELLED','已取消'));}};
    ws.onopen=()=>{opened=true;};
    // Browsers hide DNS, TLS and HTTP failure details. Never infer one from close code 1006.
    ws.onerror=()=>{};
    ws.onclose=e=>{
      if(this.pend?.ws===ws)return fail(opened?'NO_WELCOME':'CONNECT',opened?'已连接，但未收到游戏握手':tls?
        '加密连接未建立，核对域名、证书链和 /ws 转发':'连接未建立，检查防火墙、公网游戏端口和 TCP 映射；自动 HTTPS 入口请用 wss://',e.code);
      if(this.ws!==ws)return;
      const room=this.room;this.reset();this.emit('closed',{room,code:e.code,url});
    };
    ws.onmessage=e=>{
      if(this.pend?.ws!==ws && this.ws!==ws)return;
      this.lastSeen=performance.now();
      let m;try{m=JSON.parse(e.data);}catch{return fail('WELCOME','目标未返回游戏数据');}
      if(this.pend?.ws===ws){
        if(m?.t!=='ok'||!Number.isInteger(m.c))return fail('WELCOME','目标不是游戏服务器');
        if(m.protocol!==protocol)return fail('VERSION','联机协议不兼容，请双方更新并启动同一新版服务');
        clearTimeout(timer);this.pend=null;this.ws=ws;this.state='on';this.cid=m.c;this.build=m.b;
        this.watchdog=setInterval(()=>{
          if(this.ws!==ws||performance.now()-this.lastSeen<20000)return;
          const room=this.room;this.reset();ws.close(4001,'heartbeat timeout');
          this.emit('closed',{room,code:4001,url});
        },5000);
        if(this.address){this.lastAddress=this.address;store.setItem('mf_netaddress',this.address);}
        this.send({t:'name',n:this.name,protocol});if(m.b)this.emit('build',m.b);resolve();return;
      }
      if(m)this.recv(m);
    };
    return p;
  }
  send(obj){if(this.ws?.readyState!==1)return false;this.ws.send(JSON.stringify(obj));return true;}
  setName(n){this.name=String(n).trim().slice(0,10)||'指挥官';store.setItem('mf_netname',this.name);this.send({t:'name',n:this.name,protocol});}
  refresh(){this.send({t:'rooms'});}
  enter(m){
    if(this.room||this.entering)return;
    if(!this.send({...m,protocol}))return this.emit('err','尚未连接，请重新连接');
    this.entering=m;
  }
  create(name,cfg){this.enter({t:'create',name,cfg});}
  join(id){this.enter({t:'join',id});}
  leave(){
    if((this.room||this.entering)&&this.send({t:'leave'}))this.leaving++;
    this.clearRoom();
  }
  setCfg(cfg){if(this.isHost)this.send({t:'cfg',cfg});}
  start(cfg){if(this.isHost&&!this.starting)this.starting=this.send({t:'start',cfg});}
  setPlaying(v){if(this.isHost)this.send({t:'playing',v});}
  bc(m){if(this.room)this.send({t:'bc',m});}
  dm(cid,m){if(this.room)this.send({t:'dm',cid,m});}
  recv(m){
    // A quick leave → create can overlap an old lobby update on the same socket.
    // The relay acknowledges leave in FIFO order, before handling the next entry.
    if(m.t==='left'){if(this.leaving)this.leaving--;return;}
    if(this.leaving && m.t!=='rooms' && m.t!=='build')return;
    switch(m.t){
      case 'pulse':break;
      case 'build':this.build=m.b;this.emit('build',m.b);break;
      case 'rooms':if(!this.room && Array.isArray(m.list))this.emit('rooms',m.list);break;
      case 'err':this.entering=null;this.starting=false;this.emit('err',m.msg);break;
      case 'lobby':{
        if(!this.room&&!this.entering || (this.room||this.entering)?.id && (this.room||this.entering).id!==m.id)return;
        if(!/^[a-f0-9]{6}$/.test(m.id)||!Array.isArray(m.players))return;
        const me=m.players.find(p=>p.c===this.cid);
        if(!me||m.players.filter(p=>p.h).length!==1)return;
        this.entering=null;this.isHost=!!me.h;
        this.room={id:m.id,name:m.name,players:m.players,playing:m.playing,cfg:m.cfg};
        this.emit('lobby',this.room);break;
      }
      case 'returned':
        if(this.room?.id===m.id){this.matchKey=null;this.emit('returned',m);}break;
      case 'roomClosed':{
        if(!this.room || this.room.id!==m.id)return;
        this.clearRoom();this.emit('roomClosed',m);break;
      }
      case 'start':
        if(!this.room || this.room.id!==m.id || m.cfg?.hostCid!==this.room.players.find(p=>p.h)?.c)return;
        this.matchKey={};this.starting=false;this.emit('start',m.cfg);break;
      case 'bc':if(this.room && typeof m.m?.e==='string'&&!controls.has(m.m.e))this.emit(m.m.e,{...m.m,s:m.c});break;
    }
  }
}
