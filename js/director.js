import {capturePicker,armCapture} from './record.js';
import * as T from 'three';
import {tracks,poseAt} from './directorTracks.js';
import {createSoldierModel,animateSoldier,applyFlashTex} from './soldier.js';
import {mat} from './materials.js';

// Offline tableau only. Nothing here enters the match entity list or network stream.
const V=T.Vector3;
export function directorMenu(menu){
 const g=menu.game,en=g.settings.language==='en';
 const page=menu.render(`<div style="margin:auto;padding:20px;max-height:92%;overflow:auto;width:min(760px,94%);box-sizing:border-box" data-i18n-skip>
 <div style="letter-spacing:4px;color:var(--acc);font-size:12px">MF  /  DIRECTOR     +     OFFLINE</div>
 <aside style="float:right" data-rec-slot></aside>
 <h1>${en?'Director':'导演机位'}</h1>
 <p style="color:#c1ced5;line-height:1.75">${en?'Choreographed scenes · no scoring. Space pause · R replay · H clean frame · Esc return.':'独立演出 · 不计分。空格暂停，R 重播，H 隐藏控制，Esc 返回。'}<br>${en?'Set quality in Settings before entering.':'沿用设置中的画质，拍摄前可在主菜单调整。'}</p>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:9px;margin:22px 0">${Object.entries(tracks).map(([id,t],i)=>`<button class="btn ghost" data-track="${id}" style="text-align:left;white-space:normal;padding:14px;font-size:15px"><small style="color:var(--acc)">${String(i+1).padStart(2,'0')} / ${t.seconds}s</small><br>${en?t.en:t.zh}</button>`).join('')}</div>
 <button class="btn small" data-a="back">${en?'Back':'返回主菜单'}</button></div>`,'dim','director');
 capturePicker(menu,page,'director');
 menu.on(page,'[data-a=back]',()=>menu.showMain());
 menu.on(page,'[data-track]',async el=>{
  if(g.state!=='menu'||g.net?.room||g.world||menu.screen!=='director')return;
  const id=el.dataset.track;
  g.audio.init();menu.showLoadingOverlay(en?'Setting the camera…':'正在布置机位…');
  await new Promise(resolve=>setTimeout(resolve,30));
  if(g.state!=='menu'||menu.screen!=='loading'||g.net?.room)return;
  try{
   g.clearWorld();g.loadMap(tracks[id].map);
   g.renderPass.scene=g.scene;g.renderPass.camera=g.camera;g.vmPass.enabled=false;
   g.state='director';g.director=new Director(g,id,en);g.hud.show(false);menu.hide();armCapture(g,'director');
  }catch(e){g.exitToMenu();throw e;}
 });
}

export class Director {
 constructor(g,id,en,replay=false){
  this.g=g;this.id=id;this.track=tracks[id];this.cast=[];this.focus=new V();
  const w=g.world,cam=g.camera;
  this.previous={near:cam.near,fov:cam.fov,position:cam.position.clone(),quaternion:cam.quaternion.clone()};
  cam.near=id==='yard'?.045:id==='airfield'?1:.16;
  this.group=new T.Group();g.scene.add(this.group);
  this.panel=document.createElement('div');this.panel.dataset.directorPanel='';
  this.panel.style.cssText='position:absolute;bottom:5%;left:50%;transform:translateX(-50%);z-index:100;background:#090909ee;color:white;border-left:3px solid var(--acc);padding:10px 16px;max-width:95%;width:max-content;font:14px system-ui;line-height:1.8;text-align:center;pointer-events:auto';
  this.panel.innerHTML=`<strong>${en?this.track.en:this.track.zh}</strong>　<span></span><br>`;
  for(const [key,text] of [['Space',en?'Play / pause':'播放 / 暂停'],['KeyR',en?'Replay':'重播'],['KeyH',en?'Clean':'净屏'],['Escape',en?'Exit':'离开']]){
   const b=document.createElement('button');b.className='btn ghost small';b.textContent=key.replace('Key','')+' '+text;b.style.cssText='padding:4px 8px;font-size:12px;margin:2px';b.onclick=()=>{b.blur();this.key(key);};this.panel.append(b);
  }
  document.getElementById('app').append(this.panel);this.readout=this.panel.querySelector('span');
  if(w.def.id==='airfield'){
   // Far ground under the sculpted valley, kept below all playable surfaces.
   const geo=new T.PlaneGeometry(4600,4600),uv=geo.attributes.uv,material=mat('sand');
   for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*4600/material.userData.texScale,uv.getY(i)*4600/material.userData.texScale);
   const apron=new T.Mesh(geo,material);apron.rotation.x=-Math.PI/2;apron.position.y=-3.5;this.group.add(apron);this.apron=geo;
   if(w.skyRing)w.skyRing.visible=false;
   const sh=w.sun.shadow,c=sh.camera;c.left=c.bottom=-286;c.right=c.top=286;c.near=1;c.far=1240;c.updateProjectionMatrix();
   w.shadowStep=572/sh.mapSize.x;w.directorSunDistance=610;sh.bias=-.00015;sh.normalBias=.10;
  }
  if(id==='kaldash'){
   w.hemi.color.set(0x9dabda);w.hemi.groundColor.set(0x756654);w.hemi.intensity=1.05;
   w.sun.intensity=1.15;g.renderer.toneMappingExposure=1.66;g.scene.fog.density=.007;
  }
  if(w.def.id==='neon'){w.hemi.intensity=1.84;g.renderer.toneMappingExposure=1.42;}
  if(id==='yard'){w.hemi.intensity=.87;g.renderer.toneMappingExposure=.92;}
  if(replay)return;
  if(id==='liftoff'){
   for(const [i,[x,z,X,Z]] of [[49,73,34,71],[51,71,39,69],[46,80,28,80],[20,48,58,48],[-13,12,29,12]].entries()){
    const a=this.actor('street',x,0,z,0,i*2),b=this.actor('street',X,0,Z,1,i*2+1);a.other=b;b.other=a;
   }
  }
  if(w.def.id==='neon')this.city();
  if(id==='yard')for(let i=0;i<2;i++)this.actor('runner',0,0,4.62+i*.32,0,i);
  this.replay();
 }
 actor(zone,x,y,z,side,index){
  const m=createSoldierModel(side?'urbanB':'ally','ak');applyFlashTex(m);m.setDetail(zone==='runner'||this.id==='cross'||this.id==='window');
  m.root.position.set(x,y,z);this.group.add(m.root);
  const a={m,zone,at:new V(x,y,z),side,index,phase:0};this.cast.push(a);return a;
 }
 city(){
  // Pairs face each other across continuous lanes, tower windows and walkable roofs.
  const pair=(zone,p,q)=>{const a=this.actor(zone,...p,0,this.cast.length),b=this.actor(zone,...q,1,this.cast.length);a.other=b;b.other=a;};
  pair('street',[-4,0,2],[4,0,-12]);pair('street',[-1,0,3.8],[4.6,0,-4.3]);
  pair('street',[-6,0,-6],[2,0,-19]);pair('street',[-8,0,1.3],[15,0,-3.6]);
  pair('roof',[-10,49.8,-24],[12,56.4,-23]);pair('roof',[-11,49.8,-15],[15,56.4,-16]);
  pair('window',[10.58,3.3,-14.33],[-5,0,-14.33]);pair('window',[10.66,6.6,-14.33],[-4.5,0,-10.65]);
 }
 key(code){
  if(code==='Escape'){const g=this.g;g.exitToMenu();return;}
  if(code==='KeyH')this.panel.hidden=!this.panel.hidden;
  if(code==='KeyR')this.replay();
  if(code==='Space'){if(this.t>=this.track.seconds)this.replay();else this.paused=!this.paused;}
 }
 replay(){
  this.g.effects.tracers.length=0;this.g.effects.tgeo.setDrawRange(0,0);
  this.g.effects.add.clear();this.g.effects.smoke.clear();
  for(const light of this.g.effects.lights){light.t=0;light.l.intensity=0;}
  this.t=0;this.paused=false;this.fired=0;this.g.world.nextLights=0;
  for(const a of this.cast){a.last=-1;a.fire=-1;a.m._t=0;}
  this.update(0);
 }
 move(a,dt){
  const t=this.t,g=this.g,m=a.m,p=m.root.position;
  if(a.zone==='runner'){
   const elapsed=t-.94-a.index*.84;
   p.x=1.25-4.9*elapsed;m.root.visible=p.x>=-5.8&&p.x<6.9;m.root.rotation.y=Math.PI/2;
   const phase=elapsed*10.78+.4;
   animateSoldier(m,{speed:4.9,phase,pitch:0,crouch:0,sprint:true},dt);
   const tick=Math.floor(phase/Math.PI);if(tick!==a.last&&m.root.visible&&dt)g.audio.step(p,'concrete',.34);a.last=tick;
   return;
  }
  const travel=a.zone==='street'?1.1:a.zone==='roof'?.45:0;
  p.copy(a.at);p.x+=travel*Math.sin(t*1.6+a.index);
  const dest=a.other.m.root.position.clone().add(new V(0,1.32,0));
  const dir=dest.clone().sub(p);dir.y-=1.4;
  m.root.rotation.y=Math.atan2(-dir.x,-dir.z);
  const beat=t-.34-((a.index*7)%13)*.062,round=Math.floor(beat/.128);
  const shoot=beat>=0&&round!==a.last&&round%10<3;
  a.last=round;if(shoot)a.fire=t;
  animateSoldier(m,{speed:travel*Math.abs(1.6*Math.cos(t*1.6+a.index)),phase:t*4+a.index,aim:1,crouch:0,pitch:Math.atan2(dir.y,Math.hypot(dir.x,dir.z)),recoil:Math.max(0,1-(t-a.fire)*8)},dt);
  m.flash.visible=t-a.fire<.06;
  if(!shoot)return;
  const from=m.muzzle.getWorldPosition(new V());dir.subVectors(dest,from).normalize();
  const hit=g.world.raycast(from,dir,from.distanceTo(dest)+6);
  g.effects.muzzle(from,dir,a.zone==='street'?1.2:1.6);g.effects.tracer(from,hit?.point||dest,a.side?[1.1,1.65,2.4]:[2.8,1.3,.55]);
  if(hit)g.effects.spark(hit.point,hit.normal);
  if(round%10===0||a.index<4)g.audio.shot('rifle',from);
  this.fired++;
 }
 update(dt){
  if(this.paused)return;
  const g=this.g,w=g.world,cam=g.camera;
  const t=this.t=Math.min(this.track.seconds,this.t+dt);g.time=t;
  const f=poseAt(this.id,t);cam.position.set(...f.eye);this.focus.set(...f.target);cam.lookAt(this.focus);cam.fov=f.fov;cam.updateProjectionMatrix();cam.updateMatrixWorld();
  if(this.id==='airfield')g.scene.fog.density=.00084+.00072*t/this.track.seconds;
  g.audio.setListener(cam.position,cam.rotation.y);
  if(this.id==='liftoff'){
   g.scene.fog.density=.0022-.00118*Math.min(1,cam.position.y/175);
   cam.near=Math.min(.75,.09+cam.position.y*.004);cam.updateProjectionMatrix();
  }
  if(w.def.id==='airfield')this.focus.set(0,0,0);
  w.update(dt,t,cam.position,this.focus);
  // Gust animation updates density inside world.update. Keep the snow and scale its veil last.
  if(this.id==='frost')g.scene.fog.density*=.40;
  g.effects.update(dt,cam.position);
  for(const a of this.cast)this.move(a,dt);
  this.readout.textContent=t.toFixed(2)+' / '+this.track.seconds+' s';
  if(t>=this.track.seconds)this.paused=true;
 }
 dispose(){
  this.panel.remove();this.group.removeFromParent();this.apron?.dispose();
  const geometries=new Set();
  for(const a of this.cast){a.m.flash.material.dispose();a.m.root.traverse(o=>{if(o.isMesh)geometries.add(o.geometry);});}
  for(const geometry of geometries)geometry.dispose();
  const c=this.g.camera,p=this.previous;c.fov=p.fov;c.near=p.near;c.position.copy(p.position);c.quaternion.copy(p.quaternion);c.updateProjectionMatrix();
 }
}
