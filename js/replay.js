import {Vector3 as V} from 'three';
import {tracks,poseAt} from './directorTracks.js';
import {WEAPONS} from './data.js';
import {createSoldierModel,animateSoldier,applyFlashTex} from './soldier.js';
import {Director} from './director.js';
import {armCapture} from './record.js';
const round=x=>Math.round((Number.isFinite(x)?x:0)*1000)/1000;
const vec=p=>[round(p.x),round(p.y),round(p.z)];
const validMap=m=>typeof m==='string'&&Object.hasOwn(tracks,m)&&tracks[m].map===m;
const gun=id=>typeof id==='string'&&Object.hasOwn(WEAPONS,id)?id:'ak';
const limit=32*1024*1024;
function save(t){
 const a=document.createElement('a');a.download=`MF-${t.map}-${Date.now()}.mfr`;
 const url=URL.createObjectURL(new Blob([JSON.stringify(t)],{type:'application/octet-stream'}));a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function beginTape(g,kind){
 if(g.menu.recordChoice?.mode!=='replay'||g.menu.recordChoice.kind!==kind||g.mode?.isNet||g.net?.room||!['mp','training','campaign'].includes(kind))return;
 g.menu.recordChoice=null;
 const t=g.tape={version:1,map:g.world.def.id,filming:!!g.mode?.cfg?.filming,frames:[],events:[]};
 const ids=new WeakMap(),deaths=new WeakMap();let next=1,deadline=0,budget=0;
 const badge=document.createElement('div');badge.style.cssText='position:absolute;right:18px;top:13%;color:var(--acc);background:#090909dd;padding:6px;pointer-events:none;z-index:75';document.getElementById('app').append(badge);
 t.sample=()=>{
  if(g.time<deadline)return;deadline=g.time+.049;
  const rows=[];
  for(const p of new Set([g.player,...g.entities])){
   if(!p?.pos||rows.length>=64)continue;
   if(p.alive)deaths.delete(p);else if(!deaths.has(p))deaths.set(p,g.time);
   const dead=p.alive?-1:round(g.time-deaths.get(p));if(dead>2.5)continue;
   const fall=p._deathFall||p.anim?.fall||[];
   const own=p===g.player,a=p.anim||{};if(!ids.has(p))ids.set(p,own?0:next++);
   const speed=Math.hypot(p.vel?.x||0,p.vel?.z||0);
   rows.push([ids.get(p),...vec(p.pos),round(p.yaw),round(p.pitch),round(speed),round(own?p.ws?.bobPhase:a.phase),round(p.crouchT??a.crouch),+!!p.sliding,+!!p.sprinting,round(p.proneT),+(p.team===g.player?.team),gun(own?p.ws?.w?.id:p.weaponId),dead,...[0,1,2,3].map(k=>round(fall[k]))]);
  }
  t.frames.push([round(g.time),rows]);budget+=40+rows.length*175;
  badge.textContent='● MFR  '+Math.floor(g.time)+' s';
  if(budget>limit*.78||g.time>=1800||next>256)finishTape(g);
 };
 t.event=(type,p,d)=>{if(t.events.length>=60000)return;t.events.push([round(g.time),type,...vec(p),...vec(d)]);budget+=110;};
 t.remove=()=>badge.remove();
}
export function finishTape(g){
 const t=g.tape;if(!t)return;g.tape=null;t.remove();delete t.sample;delete t.event;delete t.remove;
 if(t.frames.length<2)return;g.lastTape=t;save(t);
}
function validate(t){
 const check=x=>{if(!x)throw Error('Invalid replay')};
 check(t?.version===1&&validMap(t.map)&&Array.isArray(t.frames)&&t.frames.length>=2&&t.frames.length<=37000&&Array.isArray(t.events)&&t.events.length<=60000);
 const nums=a=>a.every(n=>Number.isFinite(n)&&Math.abs(n)<=100000);
 let last=-1;const kits=new Set();
 for(const f of t.frames){
  check(Array.isArray(f)&&Number.isFinite(f[0])&&f[0]>=0&&f[0]<=1801&&f[0]>last&&Array.isArray(f[1])&&f[1].length<=64);last=f[0];
  for(const a of f[1]){check(Array.isArray(a)&&a.length===19&&nums(a.slice(0,13))&&nums(a.slice(14))&&Number.isInteger(a[0])&&a[0]>=0&&a[0]<=320&&gun(a[13])===a[13]);kits.add(a[0]+':'+a[13]);check(kits.size<=512);}
 }
 last=-1;for(const e of t.events){check(Array.isArray(e)&&e.length===8&&nums(e)&&e[0]>=last&&e[0]>=0&&[0,1,2].includes(e[1]));last=e[0];}return t;
}
export function replayMenu(menu){
 const g=menu.game,en=g.settings.language==='en';
 const r=menu.render(`<div class="brief" data-i18n-skip><div class="op">MF / REPLAY</div><h1>${en?'Replay':'对局回放'}</h1><p>${en?'Load a local .mfr. Set quality before playback.':'选择本机 .mfr 文件。播放前可在设置里调高画质。回放不计分，声音与动作由引擎重建。'}</p><input data-import-tape type="file" accept=".mfr"><p data-error></p>${g.lastTape?`<button class="btn" data-watch>${en?'Last match':'播放上一局'} · ${g.lastTape.map} ${g.lastTape.filming?'FILM':''}</button> <button class="btn ghost" data-save>MFR ↓</button>`:''} <button class="btn ghost" data-a="back">${en?'Back':'返回'}</button></div>`,'dim','director');
 function play(t){
  if(g.state!=='menu'||g.net?.room||!r.isConnected)return;
  g.audio.init();g.clearWorld();try{
   g.loadMap(t.map);g.renderPass.scene=g.scene;g.renderPass.camera=g.camera;g.vmPass.enabled=false;g.state='director';g.hud.show(false);menu.hide();
   const d=g.director=new Director(g,t.map,en,true);install(d,t,en);
  }catch(e){g.exitToMenu();throw e;}
 }
 menu.on(r,'[data-watch]',()=>play(g.lastTape));menu.on(r,'[data-save]',()=>save(g.lastTape));
 r.querySelector('input').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>limit)throw Error();const t=validate(JSON.parse(await f.text()));if(!r.isConnected)return;g.lastTape=t;play(t);}catch{r.querySelector('[data-error]').textContent=en?'Invalid file or over 32 MiB':'文件无效、版本不兼容或超过 32 MiB';}};
}
function install(d,tape,en){
 const g=d.g,c=g.camera,w=g.world,F=tape.frames,E=tape.events,end=F.at(-1)[0];
 d.tape=tape;d.track={seconds:end};d.cast=new Map();d.id='replay';d.t=0;d.paused=false;
 const panel=d.panel;panel.dataset.i18nSkip='';panel.querySelector('strong').textContent='REPLAY / '+tape.map+(tape.filming?' · FILM':'');
 const options=Object.entries(tracks).filter(([,v])=>v.map===tape.map).map(([k,v])=>`<option value="${k}">${en?v.en:v.zh}</option>`).join('');
 panel.insertAdjacentHTML('beforeend',`<br><input type="range" data-seek min="0" max="${end}" step=".01" style="width:96%"><br><select data-angle><option value="follow">${en?'Follow':'玩家跟拍'}</option><option value="side">${en?'Side':'侧拍'}</option>${options}</select> <select data-speed>${[.25,.5,1,2].map(n=>`<option ${n===1?'selected':''} value="${n}">${n}×</option>`).join('')}</select> <button class="btn small" data-export-tape>${en?'Export from here':'从此处导出'} WebM</button>`);
 const seek=panel.querySelector('[data-seek]'),angle=panel.querySelector('[data-angle]'),speed=panel.querySelector('[data-speed]'),exp=panel.querySelector('[data-export-tape]');
 let i=0,j=0;
 function draw(dt){
  const t=g.time=d.t;while(i+1<F.length&&F[i+1][0]<=t)i++;
  const [start,A]=F[i],[until,B]=F[i+1]||F[i],b=new Map(B.map(r=>[r[0],r])),u=Math.max(0,(t-start)/(until-start||1));let player;
  for(const m of d.cast.values())m.root.visible=false;
  for(const a of A){
   const key=a[0]+':'+a[13];let m=d.cast.get(key);
   if(!m){m=createSoldierModel(a[12]?'ally':'enemy',a[13]);applyFlashTex(m);d.cast.set(key,m);d.group.add(m.root);}
   const root=m.root,q=b.get(a[0])||a;root.visible=true;root.position.fromArray(a,1);const delta=new V().fromArray(q,1).sub(root.position);
   if(delta.lengthSq()<16)root.position.addScaledVector(delta,u);
   const diff=q[4]-a[4];root.rotation.y=a[4]+u*Math.atan2(Math.sin(diff),Math.cos(diff));
   m._t=t;animateSoldier(m,{dead:a[14]>=0,deadT:a[14]+Math.max(0,t-start),fall:a.slice(15),pitch:a[5],speed:a[6],phase:a[7]+u*(q[7]-a[7]),crouch:a[8],slide:!!a[9],sprint:!!a[10],prone:a[11],aim:!a[10]},dt);
   if(!a[0])player=root;
  }
  const id=angle.value;
  if(player&&(id==='follow'||id==='side')){
   if(tape.map==='airfield')g.scene.fog.density=w.def.env.fogDensity;
   d.focus.copy(player.position);d.focus.y+=1.1;const ray=new V(id==='side'?4:1,1.1,id==='side'?.25:3.6).applyAxisAngle(new V(0,1,0),player.rotation.y);
   const len=ray.length();ray.normalize();const hit=w.raycast(d.focus,ray,len);c.position.copy(d.focus).addScaledVector(ray,hit?Math.max(.05,hit.t-.18):len);c.fov=60;c.near=.045;
  }else{
   const k=tracks[id]?id:tape.map,n=tracks[k].seconds,f=poseAt(k,n-Math.abs(t%(2*n)-n));c.position.set(...f.eye);d.focus.set(...f.target);c.fov=f.fov;c.near=k==='yard'?.045:.16;
   if(tape.map==='airfield')g.scene.fog.density=.0026-.00165*Math.min(1,c.position.y/195);
  }
  c.lookAt(d.focus);c.updateProjectionMatrix();c.updateMatrixWorld();g.audio.setListener(c.position,c.rotation.y);w.update(dt,t,c.position,d.focus);g.effects.update(dt,c.position);
  while(j<E.length&&E[j][0]<=t){const e=E[j++],p=new V().fromArray(e,2),v=new V().fromArray(e,5);
   if(e[1]===0){g.effects.muzzle(p,v);g.audio.shot('rifle',p);}else if(e[1]===1)g.effects.tracer(p,v);else g.effects.explosion(p,1);
  }
  seek.value=t;d.readout.textContent=t.toFixed(2)+' / '+end.toFixed(2)+' s';
 }
 function jump(t){for(const m of d.cast.values()){m.falling=null;m.posed=false;animateSoldier(m,{},0);}d.t=t;i=j=0;while(j<E.length&&E[j][0]<t)j++;w.nextLights=0;g.effects.tracers.length=0;g.effects.tgeo.setDrawRange(0,0);g.effects.debris.clear();g.effects.add.clear();g.effects.smoke.clear();for(const l of g.effects.lights)l.t=0;draw(0);}
 d.update=dt=>{if(d.paused)return;const step=Math.min(end-d.t,dt*Number(speed.value));d.t+=step;draw(step);if(d.t>=end)d.paused=true;};
 d.replay=()=>{jump(0);d.paused=false;};seek.oninput=()=>{g.take?.stop();d.paused=true;jump(Number(seek.value));};angle.onchange=()=>draw(0);
 exp.onclick=()=>{if(g.take){g.take.stop();return;}if(d.t>=end)jump(0);g.menu.recordChoice={kind:'director',mode:'pov'};armCapture(g,'director');d.paused=false;};
 const release=d.dispose.bind(d);d.dispose=()=>{d.cast=Array.from(d.cast.values(),m=>({m}));release();};draw(0);
}
