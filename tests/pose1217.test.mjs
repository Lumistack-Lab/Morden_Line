import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V,Scene,PerspectiveCamera} from 'three';
import {createSoldierModel,animateSoldier} from '../js/soldier.js';
import {NetPlayer} from '../js/netplayer.js';
import {Bot} from '../js/ai.js';
import {Player} from '../js/player.js';
import {traceBullet,fireHitscan} from '../js/combat.js';
import {computeStats} from '../js/data.js';
globalThis.window ??= {};
// 只替代二维画布写入；材质、贴图生成、Three.js 几何和低模合并均执行仓库代码。
import { initTextures } from '../js/materials.js';
import { setTextureSize } from '../js/textures.js';
globalThis.ImageData ??= class {};
globalThis.document ??= {createElement:() => ({getContext:() => ({putImageData(){}})})};
setTextureSize(16);
await initTextures();


const base={speed:0,phase:0,crouch:0,pitch:0},side=new V(-1,0,0);
function target(state){
 const game={scene:new Scene(),time:0},np=new NetPlayer(game,{cid:2,team:'B'});
 np.hasState=true; Object.assign(np.anim,base,state);animateSoldier(np.model,np.anim,.1);
 np.model.root.updateMatrixWorld(true);return np;
}
function from(node,y,z){return node.localToWorld(new V(0,y,z)).add(new V(5,0,0));}
test('side shot through visible crawling boot damages legs; empty space above prone misses',()=>{
 const np=target({prone:1,crouch:1}),o=from(np.model.legL.knee,-.44,-.05);
 assert.equal(np.hitTest(o,side,10)?.part,'legs',`boot ${o.toArray()}`);
 assert.equal(np.hitTest(new V(5,1.3,0),side,10),null);
});
test('a partial wall folds only the obstructed leg without shortening bones',()=>{
 const np=target({prone:1,crouch:1});np.anim.actor=np;
 np.game.world={solidAt:(x,y,z,r)=>x+r<0&&z+r>.91};
 animateSoldier(np.model,np.anim,.016);
 const [left,right]=[np.model.legL,np.model.legR];
 const foot=l=>l.foot.getWorldPosition(new V());
 assert.ok(foot(left).z<.91&&foot(right).z>1.2);
 for(const l of [left,right]){
   const k=l.knee.getWorldPosition(new V());
   assert.ok(k.y>.04&&Math.abs(k.distanceTo(foot(l))-.44)<.001);
   assert.ok(Math.abs(k.distanceTo(l.leg.getWorldPosition(new V()))-.44)<.001);
 }
});
test('a thin wall between prone boots and torso blocks both posture and damage',async()=>{
 const {World}=await import('../js/world.js'),{proneFits}=await import('../js/bodyPose.js');
 const wall={x0:-2,x1:2,y0:0,y1:3,z0:.54,z1:.58};
 const w=Object.assign(Object.create(World.prototype),{boxes:[wall],_gatherBoxes:()=>null,_rayCandidates:()=>null});
 const np=target({prone:1,crouch:1}),o=from(np.model.legL.knee,-.44,-.05);
 np.game.world=w;
 assert.ok(o.z>wall.z1);assert.equal(proneFits(w,np.pos,0),false);
 assert.equal(proneFits(w,np.pos,Math.PI),true);
 assert.equal(np.hitTest(o,side,10),null);
 np.anim.actor=np;animateSoldier(np.model,np.anim,.016);
 assert.equal(np.anim.prone,1);
 for(const leg of [np.model.legL,np.model.legR]){
   for(const bone of [leg.leg,leg.knee,leg.foot])assert.ok(bone.getWorldPosition(new V()).z<wall.z0-.1);
 }
 wall.disabled=true;assert.equal(proneFits(w,np.pos,0),true);
 animateSoldier(np.model,np.anim,1);
 assert.equal(np.hitTest(o,side,10)?.part,'legs');
});
test('sliding knee through traceBullet, wall takes priority',()=>{
 const np=target({slide:true,crouch:1}),o=from(np.model.legL.knee,-.04,0);
 const game={entities:[np],world:{raycast:()=>null,def:{size:100}},effects:{blood(){}}};
 assert.equal(traceBullet(game,null,o,side).part,'legs');
 const h=fireHitscan(game,{team:'A'},o,side,computeStats('m4'),'m4');assert.ok(h.dmg>0&&np.hp<100);
 game.world.raycast=()=>({t:2});assert.equal(traceBullet(game,null,o,side).ent,null);
});
test('crouched helmet follows the actual neck, not a second standing box',()=>{
 const np=target({crouch:1}),o=from(np.model.neck,.115,0);
 assert.equal(np.hitTest(o,side,10)?.part,'head');
});

import {NetMatch} from '../js/netmatch.js';
test('player action packet drives remote arm and falls back on legacy state',()=>{
 const pl={pos:new V(),yaw:0,pitch:0,crouchT:0,proneT:0,hp:100,alive:true,stats:{kills:0,deaths:0,score:0},
   ws:{w:{id:'m4'},state:'reload',stateT:1,stateDur:2,adsT:0},onGround:true};
 let packet;NetMatch.prototype.sendState.call({game:{player:pl},net:{bc:m=>packet=m.d}});
 const np=target({}),hand=np.model.arms[0].hand,rest=hand.position.clone();np.applyState(packet);np.update(.016);
 assert.equal(np.anim.action,'reload');assert.ok(hand.position.distanceTo(rest)>.1);
 np.applyState(packet.slice(0,18));np.update(.016);assert.ok(!np.anim.action);
});
test('lateral step, climbing, zip and vault have different limbs, far detail keeps hits',()=>{
 const a=target({speed:5,phase:1.5,side:1,forward:0}),p=a.model;
 assert.ok(p.legL.leg.rotation.z>.12);
 const poses=new Set();for(const ride of ['','ladder','zip','vault']){
  animateSoldier(p,{...base,ride,phase:1.4},.1);poses.add(p.arms[0].hand.position.y.toFixed(2));
 }
 assert.equal(poses.size,4);p.root.rotation.y=1.1;
 const origin=from(p.neck,.115,0),near=a.hitTest(origin,side,10);p.setDetail(false);
 assert.deepEqual(a.hitTest(origin,side,10),near);assert.equal(near?.part,'head');
});
test('local, bot and remote share prone limbs and do not hit a gun barrel',()=>{
 const np=target({prone:1,crouch:1}),o=from(np.model.legR.knee,-.39,0);
 const player=Object.assign(Object.create(Player.prototype),{pos:new V(),crouchT:1,proneT:1,alive:true});
 const bot=Object.assign(Object.create(Bot.prototype),{pos:new V(),model:np.model,alive:true});
 for(const a of [np,player,bot])assert.equal(a.hitTest(o,side,10)?.part,'legs');
 const b=target({});assert.equal(b.hitTest(from(b.model.muzzle,0,0),side,10),null);
});

test('crouch soles, prone hands and muzzle stay out of the floor',()=>{
 for(const state of [{crouch:1},{crouch:1,prone:1},{crouch:1,prone:1,phase:1.4,speed:1.3}]){
  const p=target(state).model;
  for(const l of [p.legL,p.legR])for(const z of [-.18,.08])assert.ok(from(l.foot,-.07,z).y>-.035);
  assert.ok(p.muzzle.getWorldPosition(new V()).y>.07);
  for(const a of p.arms)assert.ok(a.hand.getWorldPosition(new V()).y>.04);
 }
});

test('third-person knife swing carries power through wind-up, cut and follow-through',()=>{
 const p=createSoldierModel('ally','m4',{},'none');
 const s={speed:0,phase:0,crouch:0,pitch:0,action:'melee',progress:0,blade:true,backhand:false,heavy:false};
 const pose=u=>{s.progress=u;animateSoldier(p,s,1/60);return {hand:p.arms[1].hand.position.clone(),
   torso:p.torso.rotation.y,hipsY:p.hips.position.y,lunge:-p.torso.position.z,quat:p.bladePose.quat.clone()};};
 const rest=pose(0),wind=pose(.125),hit=pose(.295),follow=pose(.43);
 assert.ok(wind.hand.x>rest.hand.x+.08,'wind-up pulls the blade to the right');
 assert.ok(hit.hand.x<rest.hand.x-.08&&hit.hand.z<rest.hand.z-.08,'cut crosses forward through the aim line');
 assert.ok(follow.torso>wind.torso+1,'torso whips from right wind-up to left follow-through');
 assert.ok(follow.lunge>hit.lunge&&follow.hipsY<rest.hipsY,'upper body drives forward while knees compress');
 assert.ok(wind.quat.angleTo(hit.quat)>.6&&follow.quat.angleTo(rest.quat)>.5,'blade edge rotates through the arc');
 const smooth=Math.abs(pose(.15).hand.x-pose(.13).hand.x)>0&&Math.abs(pose(.30).hand.x-pose(.28).hand.x)>0;
 assert.ok(smooth,'blade keeps moving across key poses instead of stopping');
});

test('third-person avatar rebuilds gun model when switching to secondary weapon',()=>{
 const game={scene:new Scene(),playerSleeve:'fab_ally'};
 const slot=id=>({id,att:{},camo:'none',stats:{}});
 const ws={slots:[slot('m4'),slot('g17')],cur:0,get w(){return this.slots[this.cur];},skinId:null,adsT:0,
   state:'idle',stateT:0,stateDur:0,bobPhase:0,vmKick:0,flashT:0,bladeEquipped:false,backhand:false,heavyMelee:false};
 const p=Object.assign(Object.create(Player.prototype),{game,ws,alive:true,thirdPerson:true,mounted:null,loadout:{gear:{}},
   pos:new V(),vel:new V(),yaw:0,pitch:0,crouchT:0,proneT:0,sliding:false,sprinting:false,ride:null,vault:null,onGround:true});
 p.updateAvatar(0);
 const primary=p.avatar;
 assert.ok(p._avatarKey.includes('|m4|')&&primary?.gun?.visible,'third-person view starts with the primary gun');
 ws.cur=1;
 p.updateAvatar(0);
 assert.notEqual(p.avatar,primary,'switching to the secondary rebuilds the third-person avatar');
 assert.ok(p._avatarKey.includes('|g17|')&&p.avatar?.gun?.visible,'secondary gun model replaces the primary model');
 p.dispose();
});

test('third-person ADS keeps base FOV and sensitivity while first-person scopes still zoom',()=>{
 const cam=new PerspectiveCamera(78,1,.1,100);cam.rotation.order='YXZ';
 const game={camera:cam,settings:{fov:78},audio:{setListener(){}},scopeState:'sniper',world:{raycast:()=>null}};
 const fake=Object.assign(Object.create(Player.prototype),{game,pos:new V(),vel:new V(),yaw:0,pitch:0,ride:null,
   landDip:0,punchV:0,shakeT:0,onGround:true,eyeSmooth:1.62,sprintFov:0,sprinting:false,sliding:false,mounted:null,
   thirdPerson:true,aimFov:0,ws:{zoomPower:8,adsT:1,usesLensZoom:true,bobPhase:0,rp:0},curEye(){return 1.62;}});
 Player.prototype.updateCamera.call(fake,1/60);
 assert.equal(cam.fov,78);assert.equal(game.scopeFov,78);
 fake.thirdPerson=false;Player.prototype.updateCamera.call(fake,1/60);
 assert.ok(cam.fov<=78&&game.scopeFov<40);
});
