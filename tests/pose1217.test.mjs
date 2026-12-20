import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V,Scene} from 'three';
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
