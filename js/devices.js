// In-game equipment behaviour shared by the active player and visual replays.
import * as THREE from 'three';
import {computeStats, WEAPONS} from './data.js';

export const canBrace=(player,blocked)=>!blocked && player.onGround && !player.sliding && !player.ride &&
  (player.prone || player.crouchT>.55) && Math.hypot(player.vel.x,player.vel.z)<.32;
export const dotVisible=(s,night)=>!!(s.laser || (s.irLaser && night));
const report={pistol:32,smg:45,pistol_heavy:55,rifle:65,rifle_heavy:75,shotgun:81,lmg:84,sniper:90,awp:99};
export const acoustics=s=>Math.max(3,Math.min(100,Math.round((report[s.sound]??65)*(s.suppressed?.46:1)*(s.noise??1))));
export const warmth=s=>(s.heatGain??1)*(s.suppressed ? ((s.noise??1)>.6?.042:.077) : .019);
export function armorFactor(factor,power=1) {
  return Math.max(.1,1-(1-factor)/THREE.MathUtils.clamp(power||1,.5,1.6));
}
export function payload(id,kit) {
  if(id==='m16' && kit==='KIT-AR-03'){
    const s=computeStats('mgl');
    return {...s,name:WEAPONS.m16.name+' · 下挂',blastRadius:3.8,dmgNear:98,trajectory:'arc'};
  }
  const source=WEAPONS[id]?.projectile==='rocket'?id:'rpg';
  return computeStats(source, typeof kit==='string'?{kit}:{});
}
export function pointOf(mark,out) {
  return mark.isAir?out.copy(mark.pos):out.set(mark.x,1.05,mark.z);
}
const ray=new THREE.Vector3(), aim=new THREE.Vector3(), span=new THREE.Vector3();
export function findMark(game,stats) {
  const air=stats.target==='air';
  if(!air && stats.target!=='vehicle')return null;
  const eye=game.camera.position;
  game.camera.getWorldDirection(ray);
  let best=null,score=.98;
  for(const mark of (air?game.entities:game.world.props) || []) {
    if(!mark.alive || mark.dying)continue;
    if(air?(!mark.isAir || mark.team===game.player.team):!['car','truck'].includes(mark.kind))continue;
    pointOf(mark,aim);span.subVectors(aim,eye);
    const dist=span.length(), dot=span.normalize().dot(ray);
    if(dot<=score || game.effects.smokeBlocks?.(eye,aim))continue;
    const wall=game.world.raycast(eye,span,dist);
    if(wall && wall.box?.hitProp!==mark)continue;
    best=mark;score=dot;
  }
  return best;
}
export function updateLock(ws,dt,aiming) {
  const w=ws.w,s=w.stats;
  const mark=aiming && s.lockTime && w.mag>0?findMark(ws.game,s):null;
  if(!mark || ws.mark!==mark){ws.mark=mark;ws.lockProgress=0;}
  if(!mark || ws.lockProgress===1)return;
  ws.lockProgress=Math.min(1,ws.lockProgress+dt/s.lockTime);
  if(ws.lockProgress===1)ws.game.audio.click(1520,.11,.12);
}
export function hideDevice(w) {
  if(!w)return;
  if(w.lamp)w.lamp.visible=false;
  if(w.laserDot)w.laserDot.visible=false;
  w.braced=false;
}
export function updateDevices(ws,dt) {
  const {game,w,owner}=ws,s=w.stats,cam=game.camera;
  const active=!ws.bladeEquipped && ws.state==='idle' && !owner.mounted && !owner.ride && !owner.sprinting;
  if(!active)hideDevice(w);
  if(!s.laser && !s.irLaser && !s.flashlight && !s.bipod)return;
  const d=cam.getWorldDirection(ray);
  if(active && w.laserDot) {
    const show=dotVisible(s,game.nvg)&&ws.adsT<.5 && ws.sprintT<.3;
    const hit=show && game.world.raycast(cam.position,d,60);
    w.laserDot.visible=!!hit;
    if(hit)w.laserDot.position.copy(hit.point).addScaledVector(hit.normal,.02);
  }
  if(active && w.lamp) {
    w.lamp.visible=!!w.lightOn;
    if(w.lamp.visible){
      w.lamp.position.copy(cam.position).addScaledVector(d,.08);
      w.lamp.target.position.copy(cam.position).addScaledVector(d,9);
    }
  }
  if(s.bipod){
    w.braced=!!(active && canBrace(owner,!!game.world.raycast(cam.position,d,1)));
    w.fold=THREE.MathUtils.damp(w.fold??0,w.braced?1:0,12,dt);
    if(w.info.rest)w.info.rest.rotation.x=(1-w.fold)*1.32;
    if(w.info.heel)w.info.heel.rotation.x=(w.fold-1)*1.25;
  }
}
