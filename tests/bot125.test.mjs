import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Bot} from '../js/ai.js';
import {computeStats} from '../js/data.js';
function scene(){
 const enemy={alive:true,team:'B',pos:new Vector3(0,0,30),chestPos(v){return v.copy(this.pos).setY(1.2)}};
 const g={world:{def:{},lineBlocked:()=>false},mode:{},effects:{smokeBlocks:()=>false},entities:[enemy],noises:[],time:10};
 const b=Object.assign(Object.create(Bot.prototype),{team:'A',pos:new Vector3(),yaw:0,anim:{crouch:0},game:g,stats:computeStats('m4'),diff:{view:100,react:.4,aim:.25,turn:3},alerted:true});return {b,g,enemy};
}
test('rear radar contact is a clue, not visual acquisition',()=>{
 const {b,g,enemy}=scene();b.perceive();assert.ok(!b.targetVisible&&!b.lastSeenPos);
 enemy.revealT=1;g.time+=2;b.perceive();assert.ok(!b.targetVisible&&b.lastSeenPos);assert.notEqual(b.lastSeenPos,enemy.pos);
});
test('reaction precedes ADS and tracking uses a sampled position',()=>{
 const {b,g,enemy}=scene();enemy.pos.z=-30;b.perceive();assert.ok(b.targetVisible);assert.ok(b.reactUntil>g.time);assert.ok(b.acquireT>=b.reactUntil+b.stats.ads);
 enemy.pos.x=15;assert.equal(b.aimPoint.x,0);g.effects.smokeBlocks=()=>true;b.perceive();assert.ok(!b.targetVisible);
});
