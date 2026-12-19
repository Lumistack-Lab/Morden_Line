import test from 'node:test';
import assert from 'node:assert/strict';
import {Player} from '../js/player.js';
import {DEG} from '../js/util.js';

function slide(turn,hz=60,ground=true){
  const p=Object.assign(Object.create(Player.prototype),{vel:{x:0,y:-1,z:-10.8},slideYaw:0,slideTurn:0,yaw:turn*DEG,onGround:ground});
  for(let i=0;i<hz*.6;i++)p.steerSlide(1/hz);
  assert.equal(p.vel.y,-1);
  assert.ok(Math.abs(Math.hypot(p.vel.x,p.vel.z)-10.8*Math.exp(-.92*.6))<1e-8);
  return Math.atan2(-p.vel.x,-p.vel.z)/DEG;
}
test('slide follows small view changes symmetrically without adding speed',()=>{
  assert.ok(Math.abs(slide(0))<1e-8);
  const a=slide(20);assert.ok(a>6&&a<12);assert.ok(Math.abs(a+slide(-20))<1e-8);
});
test('fast flicks cannot spin a slide; airborne steering is disabled',()=>{
  const a=slide(160,30);assert.ok(a>14&&a<=18.001);
  assert.ok(Math.abs(slide(160,120)-a)<.25);assert.ok(Math.abs(slide(90,60,false))<1e-8);
});
