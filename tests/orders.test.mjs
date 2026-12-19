import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
const mod=await import('../js/orders.js').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return {}});
function setup(){const p={alive:true,pos:new Vector3(0,0,0),vel:new Vector3(),hp:39,maxHp:100,perks:new Set(['ninja']),yaw:0,pitch:0,ws:{cancelThrow(){},clearZoom(){},slots:[{id:'m4',att:{},camo:'none'}],replaceSlot(i,c){this.slots[i]=c;}}};return {player:p,mode:{},world:{half:12,collide(){},groundHeight:()=>0},settings:{sens:1},state:'play'}}
test('commands denied in multiplayer; no eval or partial equipment on conflict',()=>{
 assert.equal(typeof mod.order,'function');const g=setup();g.mode.isNet=true;assert.ok(!mod.order(g,'/gamemode creative').ok);assert.ok(!g.godMode);g.mode.isNet=false;assert.ok(!mod.order(g,'/weapon NotAnId').ok);assert.equal(g.player.ws.slots[0].id,'m4');assert.ok(mod.order(g,'/weapon awp').ok);assert.ok(mod.order(g,'/perk sleight').ok);assert.ok(g.player.perks.has('sleight'));assert.ok(!mod.order(g,'/eval 1').ok);
});
test('spectator flies beyond bounds then returns safely; creative and independent health locks',()=>{
 const g=setup();assert.ok(mod.order(g,'/gamemode spectator').ok);mod.fly(g,1,{jump:true,fwd:true,sprint:true,mdx:0,mdy:0});assert.ok(g.player.pos.y>0&&g.player.pos.z<-12);assert.ok(mod.order(g,'/gamemode survival').ok);assert.ok(g.player.pos.length()<.01);assert.ok(mod.order(g,'/gamemode creative').ok);assert.ok(g.godMode);mod.fly(g,1,{jump:true,mdx:0,mdy:0});assert.ok(g.player.pos.y>0);assert.ok(mod.order(g,'/gamemode survival').ok);assert.ok(!g.godMode);assert.ok(mod.order(g,'/health infinite').ok);assert.ok(g.infiniteHealth);assert.ok(mod.order(g,'/god on').ok);assert.ok(mod.order(g,'/health normal').ok);assert.ok(!g.infiniteHealth&&g.godMode);
});
