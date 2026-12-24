import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V} from 'three';
import {order} from '../js/orders.js';
import {Player} from '../js/player.js';
import {nearLink,startRide,advanceRide} from '../js/traversal.js';
import {readFileSync} from 'node:fs';

test('return from spectator at the current position',()=>{
  const player={pos:new V(),vel:new V(),alive:true,ws:{cancelThrow(){},clearZoom(){}}};
  const g={state:'play',mode:{},player};
  order(g,'/gamemode creative');order(g,'/gamemode spectator');
  player.pos.set(28,53,-45);order(g,'/gamemode survival');
  assert.deepEqual(player.pos.toArray(),[28,53,-45]);
});
test('manual chute: jump height, freefall, deploy and stow',()=>{
  const p={pos:new V(1,31,1),radius:.34,deployChute(){this.chute=true;},stowChute(){this.chute=false;}};
  const press=(height,key)=>Player.prototype.chuteInput.call(p,{groundHeight:()=>31-height},key);
  press(.9,true);press(20,false);assert.ok(!p.chute);
  press(20,true);assert.equal(p.chute,true);press(20,true);assert.equal(p.chute,false);
});
test('pause and tactical map have no blocking resume layer',()=>{
  for(const file of ['index.html','js/menu.js','js/main.js'])assert.ok(!readFileSync(new URL('../'+file,import.meta.url),'utf8').includes('clickToPlay'));
});
test('relay enters either half without forcing through riders to exit',()=>{
  const path=[0,6,12,18,24].map(x=>new V(x,32,0)),pad=new V(12,30,0);
  const l={type:'zip',path,a:path[0],b:path[4],relays:[{pad,index:2}]};
  for(const reverse of [true,false]){
    const actor={pos:pad.clone(),vel:new V()};const choice=nearLink({links:[l]},actor.pos);
    assert.ok(choice?.relay);startRide(actor,{...choice,reverse});advanceRide(actor,.6,{});
    assert.equal(actor.pos.x>12,!reverse);assert.ok(actor.ride);
    advanceRide(actor,1,{});assert.equal(actor.pos.x,reverse?0:24);
  }
});
