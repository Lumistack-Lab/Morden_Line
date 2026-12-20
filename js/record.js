import {PerspectiveCamera,Vector3} from 'three';
import {poseAt,tracks} from './directorTracks.js';

// One local opt-in, consumed on deployment. Never read this from a room packet.
const english=g=>g.settings.language==='en';
const supported=()=>!!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && MediaRecorder.isTypeSupported('video/webm'));
export function capturePicker(menu,page,kind){
 const g=menu.game,el=page.querySelector('[data-rec-slot]');if(!el)return;
 const en=english(g),director=kind==='director',net=kind==='net';
 el.style.cssText='grid-column:1/-1;margin:6px 0 10px;text-align:right;line-height:1.5;font-size:13px;color:#9edfd2';
 el.setAttribute('data-i18n-skip','');
 if(!supported()){el.textContent=en?'Recording unavailable in this browser':'当前浏览器不支持本机录制';return;}
 el.innerHTML=`<label>${en?'Local REC':'本机录制'}　<select data-capture style="background:#112028;color:#fff;border:1px solid #588b87;border-radius:4px;padding:6px;max-width:72%;cursor:pointer">
 <option value="off">${en?'Off':'关闭'}</option>
 ${net||director?'':`<option value="replay">${en?'Replay · MFR':'对局回放 · MFR'}</option>`}
 <option value="pov">${director?(en?'Record track':'录制本条运镜'):(en?'Player camera':'玩家视角')}</option>
 ${net||director?'':`<option value="dual">${en?'Player + follow':'双机同录 · 玩家＋跟拍'}</option><option value="track">${en?'Player + map rail':'双机同录 · 玩家＋地图机位'}</option>`}</select></label><div data-hint style="color:#aebac3;font-size:12px"></div>`;
 const select=el.querySelector('select');
 const refresh=()=>{
  const mode=select.value;
  if(mode==='replay'){el.querySelector('[data-hint]').textContent=en?'Auto-save on exit · open in Replay':'结束或退出到主菜单自动下载 · 回放时可换机位';return;}
  el.querySelector('[data-hint]').textContent=mode==='off'?(net?(en?'Your own camera only':'只录自己的游戏视角'):''):
   (en?'Auto WebM · game audio · no mic or HUD':'自动下载 WebM · 游戏原声 · 不含麦克风和网页 HUD')+
   (mode==='pov'?'':(en?' · extra GPU load':' · 额外显卡开销'));
 };
 if(menu.recordChoice?.kind===kind&&(!net||menu.recordChoice.room===g.net.room?.id))select.value=menu.recordChoice.mode;
 select.onchange=()=>{menu.recordChoice={kind,mode:select.value,room:net?g.net.room?.id:null};refresh();};refresh();
}
export function armCapture(g,kind){
 const choice=g.menu.recordChoice;g.menu.recordChoice=null;
 if(!choice||choice.kind!==kind||choice.mode==='off'||choice.mode==='replay'||!supported())return;
 if(kind==='net'&&choice.room!==g.net.room?.id)return;
 const mode=kind==='director'||kind==='net'||g.mode?.isNet?'pov':choice.mode;
 const take=new Take(g,mode);
 try{take.open();g.take=take;}catch(e){take.release();notice(g,english(g)?'Recording unavailable':'录制启动失败，请检查浏览器支持');console.warn(e);}
}
function notice(g,text,download){
 const el=document.createElement('div');el.setAttribute('data-i18n-skip','');
 el.style.cssText='position:absolute;right:16px;top:14px;padding:10px;background:#0a1726ed;color:#eee;z-index:3000;font:13px system-ui;pointer-events:auto';
 el.textContent=text;
 if(download){const b=document.createElement('button');b.className='btn ghost small';b.textContent=english(g)?'Save again':'再次保存';b.onclick=download;el.append(' ',b);}
 document.getElementById('app').append(el);setTimeout(()=>el.remove(),15000);
}
function exportClip(g,blob,name,partial){
 if(!blob.size){notice(g,english(g)?'No video captured':'没有录到有效画面');return;}
 const save=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);};
 g.lastClip={save,name};save();
 notice(g,partial?(english(g)?'Recording stopped early':'录制提前结束，已尝试保留片段'):(english(g)?'Video ready':'录像已生成，检查下载列表'),save);
}
const guard=e=>{e.preventDefault();e.returnValue='';};
class Take {
 constructor(g,mode){this.g=g;this.mode=mode;this.frames=0;this.last=-Infinity;this.age=0;this.chunks=[];this.bytes=0;}
 open(){
  const g=this.g,dual=this.mode!=='pov';this.director=g.director;
  this.map=g.world.def.id;this.width=dual?960:1280;this.height=dual?540:720;
  this.name=`MF-${this.map}-${this.director?.id||this.mode}-${new Date().toISOString().replace(/[:.]/g,'-')}.webm`;
  const canvas=this.canvas=document.createElement('canvas');canvas.width=this.width*(dual?2:1);canvas.height=this.height;
  this.ctx=canvas.getContext('2d',{alpha:false});if(!this.ctx)throw Error('canvas');
  this.stream=canvas.captureStream(30);
  if(g.audio.ctx&&g.audio.comp){
   this.bus=g.audio.ctx.createMediaStreamDestination();g.audio.comp.connect(this.bus);
   this.stream.addTrack(this.bus.stream.getAudioTracks()[0]);
  }
  const mimeType=['video/webm;codecs=vp8,opus','video/webm'].find(v=>MediaRecorder.isTypeSupported(v));
  const rec=this.rec=new MediaRecorder(this.stream,{mimeType,videoBitsPerSecond:dual?6500000:4600000,audioBitsPerSecond:160000});
  rec.ondataavailable=e=>{
   if(!e.data.size)return;this.chunks.push(e.data);this.bytes+=e.data.size;
   if(this.bytes>=224*1024*1024&&!this.done&&!this.stopping){this.stop();notice(g,english(g)?'Size limit reached.':'达到内存保护上限，本段已停止录制。');}
  };
  rec.onerror=()=>{this.partial=true;this.stop();};
  rec.onstop=()=>{this.release();exportClip(g,new Blob(this.chunks,{type:'video/webm'}),this.name,this.partial);this.chunks=[];};
  if(dual)this.cam=new PerspectiveCamera(61,16/9,.08,2100);
  this.badge=document.createElement('div');this.badge.dataset.i18nSkip='';
  this.badge.style.cssText='position:absolute;right:15px;top:12%;z-index:80;pointer-events:none;background:#0a1322cc;color:#ff997e;font:bold 13px monospace;padding:6px 10px;border-radius:4px';
  document.getElementById('app').append(this.badge);window.addEventListener('beforeunload',guard);
 }
 release(){
  if(this.done)return;this.done=true;const g=this.g;if(g.take===this)g.take=null;
  this.badge?.remove();window.removeEventListener('beforeunload',guard);
  if(this.bus)g.audio.comp.disconnect(this.bus);
  this.stream?.getTracks().forEach(t=>t.stop());if(this.canvas)this.canvas.width=1;
 }
 stop(){
  if(this.done||this.stopping)return;
  this.stopping=true;this.ready=false;
  if(this.g.take===this)this.g.take=null;this.badge?.remove();
  // Keep the source canvas and tracks alive through final dataavailable.
  if(this.rec.state!=='inactive')this.rec.stop();else if(!this.frames)this.release();
 }
 // The second camera renders into the same WebGL backbuffer before the main
 // composer. Copy it immediately; the player only sees the final main pass.
 before(now){
  const g=this.g,d=this.director;this.ready=false;
  if(g.ending){this.stop();return;}
  const paused=document.hidden||(d?d.paused&&d.t<d.track.seconds:g.paused||g.editingKit||g.menu.overlayOpen);
  if(paused){if(this.rec.state==='recording')this.rec.pause();this.badge.textContent='Ⅱ REC';return;}
  if(this.rec.state==='paused')this.rec.resume();
  if(now-this.last<32&&!(d&&d.t>=d.track.seconds))return;
  this.last=now;this.ready=true;
  if(this.cam){this.side();this.copy(this.width);}
 }
 side(){
  const g=this.g,p=g.player,c=this.cam,w=g.world,sky=w.skyMesh,ring=w.skyRing;
  const oldSky=sky?.position.clone(),oldRing=ring?.visible,oldFog=g.scene.fog.density;
  const v=g.renderer.shadowMap,auto=v.autoUpdate,needs=v.needsUpdate;
  let body;
  try{
   if(this.mode==='track'||!p?.alive||p.mounted){
    const ids=this.map==='neon'?['neon','cross','window']:[this.map];
    const id=ids[Math.floor(this.age/6)%ids.length],s=tracks[id];
    const t=(1-Math.abs(1-(this.age/s.seconds)%2))*s.seconds;
    const f=poseAt(id,t);c.position.set(...f.eye);c.lookAt(...f.target);c.fov=f.fov;
    if(this.map==='airfield'){
     if(ring)ring.visible=false;g.scene.fog.density=.0013;
     // Stay inside the live terrain footprint; the director-only apron is absent.
     c.position.multiplyScalar(.66);c.lookAt(...f.target);
    }
    if(this.map==='frost')g.scene.fog.density*=.46;
   }else{
    const focus=p.chestPos(new Vector3()),yaw=p.yaw;
    const ray=new Vector3(1.45,1.02,3.35).applyAxisAngle(new Vector3(0,1,0),yaw);
    const length=ray.length();ray.normalize();const hit=w.raycast(focus,ray,length);
    c.position.copy(focus).addScaledVector(ray,hit?Math.max(.01,hit.t-.23):length);
    c.lookAt(focus);c.fov=61;
   }
   c.updateProjectionMatrix();sky?.position.copy(c.position);
   if(p?.alive&&!p.thirdPerson&&!p.mounted){body=p.ensureAvatar();p.updateAvatar(Math.max(0,Math.min(.1,g.time-this.age)),true);}
   // Reuse existing shadow atlas. The recording must not consume a pending player update.
   v.autoUpdate=false;v.needsUpdate=false;
   g.renderer.render(g.scene,c);
  }finally{
   if(body)body.root.visible=false;
   if(sky)sky.position.copy(oldSky);if(ring)ring.visible=oldRing;g.scene.fog.density=oldFog;
   v.autoUpdate=auto;v.needsUpdate=needs;
  }
 }
 copy(x){
  const c=this.g.canvas,k=Math.min(this.width/c.width,this.height/c.height),w=c.width*k,h=c.height*k;
  this.ctx.fillStyle='black';this.ctx.fillRect(x,0,this.width,this.height);
  this.ctx.drawImage(c,x+(this.width-w)/2,(this.height-h)/2,w,h);
 }
 after(){
  if(!this.ready||this.done)return;
  this.copy(0);this.age=this.g.time;
  if(!this.frames)this.rec.start(1000);
  this.frames++;this.badge.textContent='● REC  '+Math.floor(this.frames?this.age:0)+'s';
  const d=this.director;if(d&&d.t>=d.track.seconds)this.stop();
 }
}
export function recordFrame(g,stage,now){
 if(!g.take)return;
 try{g.take[stage](now);}catch(e){console.warn(e);g.take.partial=true;g.take.stop();notice(g,english(g)?'Recording interrupted':'录制中断，游戏可继续');}
}
