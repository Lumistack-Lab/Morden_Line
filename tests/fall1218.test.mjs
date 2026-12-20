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

function fall(a,packet,t){a.die(packet);a.update(t);return a.model.neck.getWorldPosition(new V());}
test('lateral impacts mirror, running carries the hips, gameplay position stays fixed',()=>{
 const l=target({}),r=target({}),moving=target({speed:7});
 const left=fall(l,[-1,0,0,0],1),right=fall(r,[1,0,0,0],1);
 assert.ok(left.x<-.45&&right.x>.45);
 fall(moving,[1,0,0,-7],1);assert.ok(moving.model.hips.position.z<-.14);
 assert.deepEqual(moving.pos.toArray(),[0,0,0]);
});
test('prone death never pops upright, settles and resets cleanly',()=>{
 const a=target({prone:1,crouch:1});const before=a.model.neck.getWorldPosition(new V());
 const start=fall(a,[1,0,0,0],0);assert.ok(start.distanceTo(before)<.001);
 for(let i=0;i<60;i++){a.update(1/60);assert.ok(a.model.neck.getWorldPosition(new V()).y<.56);}
 const last=a.model.neck.getWorldPosition(new V());a.update(.15);assert.ok(last.distanceTo(a.model.neck.getWorldPosition(new V()))<1e-5);
 a.revive();a.anim.crouch=a.anim.prone=0;a.update(.05);assert.ok(a.model.neck.getWorldPosition(new V()).y>1.4);
});
test('bot side fall uses world direction at rotated yaw, no dead hit',()=>{
 const a=target({});a.yaw=a.model.root.rotation.y=Math.PI/2;a.game.onKill=()=>{};
 Bot.prototype.die.call(a,{dir:new V(1,0,0)});a.update(1);
 assert.ok(a.model.neck.getWorldPosition(new V()).x>.5);assert.equal(a.hitTest(new V(3,.2,0),side,8),null);
});

test('feet and muzzle clear ground during forward and backward falls',()=>{
 for(const z of [-1,1]){
  const a=target({});a.die([0,z,0,0]);const p=a.model;
  for(let i=0;i<50;i++){a.update(1/60);for(const n of [p.legL.foot,p.legR.foot,p.muzzle])assert.ok(n.getWorldPosition(new V()).y>=0);}
 }
});
