import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {World} from '../js/world.js';
import {Player} from '../js/player.js';
const world=Object.assign(Object.create(World.prototype),{half:70,def:{id:'neon'},boxes:[{x0:-5,x1:5,z0:-6,z1:6,y0:12,y1:12.3},{x0:-5,x1:5,z0:-6,z1:6,y0:3,y1:3.18}],indoorRects:[{x0:-4.8,x1:4.8,z0:-5.8,z1:5.8}]});
const field=await import('../js/field.js').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return {}});
test('surface/indoor calculate different real floors and reject obstructions and enemy zones',()=>{
 assert.equal(typeof field.deploy,'function');const g={world,player:{team:'A'},entities:[]};
 assert.equal(field.deploy(g,0,0,'roof').y,12.3);assert.equal(field.deploy(g,0,0,'inside').y,0);
 assert.ok(field.deploy(g,10,10,'inside').error);assert.ok(field.deploy(g,69,10,'roof').error);
 g.entities.push({pos:new Vector3(3,0,0),team:'B',alive:true});assert.ok(field.deploy(g,0,0,'inside').error);
 g.entities=[];world.boxes.push({x0:-1,x1:1,y0:0,y1:13,z0:-1,z1:1,mat:'steel'});assert.ok(field.deploy(g,0,0,'inside').error);
});
test('net host/peer menu keeps simulation stepping with neutral input; solo pauses',()=>{
 assert.equal(typeof field.frameInput,'function');const g={paused:true,mode:{isNet:true}};
 const real={fire:true,slot1:true,mdx:7};const idle=field.frameInput(g,real);assert.equal(idle.mdx,0);assert.ok(idle.suspended&&!idle.fire&&!idle.slot1);assert.equal(idle.streak,-1);
 g.mode.isNet=false;assert.equal(field.frameInput(g,real),null);g.paused=false;assert.equal(field.frameInput(g,real),real);
});
test('night vision remains usable in ordinary scopes and rejects other daylight maps',()=>{
 assert.equal(typeof field.canNight,'function');assert.ok(field.canNight({world,mode:{}}));assert.ok(!field.canNight({world:{def:{id:'dune'}},mode:{}}));assert.ok(field.canNight({mode:{nvgAvailable:true}}));
});
test('weight slows the current load, with a safe fallback for legacy equipment',()=>{assert.equal(typeof field.carryFactor,'function'); assert.ok(field.carryFactor(2)>field.carryFactor(7));assert.equal(field.carryFactor(undefined),1)});
