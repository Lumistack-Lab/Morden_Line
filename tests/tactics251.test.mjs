import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {World} from '../js/world.js';
import {layout,regionsFor,districtAt} from '../js/neonLayout.js';
import {mapFrame,chooseDrop,deploy} from '../js/field.js';
import {zoneRadius} from '../js/supportZones.js';
import {FireRadar} from '../js/radar.js';
import {MPMatch} from '../js/mp.js';
import {ZoneDial,HOLD_MS} from '../js/zoneDial.js';
import {fillPlume,plumeDepth} from '../js/plume.js';
import {Player,fallDamage} from '../js/player.js';

function city(mask,boxes=[]){
  return Object.assign(Object.create(World.prototype),{half:400,regions:regionsFor(mask),boxes,
    def:{id:'neon',size:800,layout,playableAt:(x,z)=>!!districtAt(x,z,mask)},
    _boxCell:4,_boxIndexOn:true,indoorRects:[],cityStarts:[]});
}

test('all six Neon City selections: support radii use open land, targeting uses the visible frame',()=>{
  for(const [mask,x,expected] of [[1,-220,[21,9,13,12]],[2,-60,[21,9,13,12]],[4,170,[39,17,25,23]],
    [3,-140,[29,12,19,17]],[6,90,[44,19,28,26]],[7,10,[49,21,31,29]]]){
    const w=city(mask),frame=mapFrame(w);
    assert.deepEqual(['comet','wp','cluster','veil'].map(k=>zoneRadius(k,w)),expected);
    assert.equal(frame.x,x);assert.equal(frame.z,0);
    const dial=Object.create(ZoneDial.prototype);let target;
    dial.reset({radius:expected[0]},frame.size,frame);dial.confirm=(x,z)=>{target=[x,z];};
    dial.pointer={x:.5+5/frame.size,y:.5-8/frame.size};dial.hold={since:0};
    dial.tick(HOLD_MS-1);assert.equal(target,undefined);dial.tick(HOLD_MS);
    assert.ok(Math.hypot(target[0]-x-5,target[1]+8)<1e-6);
    assert.ok(w.def.playableAt(...target));
  }
});

test('hot, remote and selected drops recheck danger, obey bounds and consume only unpinned choices',()=>{
  const w=city(1),g={world:w,time:3,fireRadar:new FireRadar(),entities:[],player:{team:'A',yaw:0},hud:{popup(){}}};
  const hot={x:-216,z:0};
  assert.equal(chooseDrop(g,'hot'),null);
  g.fireRadar.add({x:-168,z:48},2,50);g.fireRadar.add(hot,3,100);
  const near=chooseDrop(g,'hot'),far=chooseDrop(g,'remote');
  const distance=p=>Math.hypot(p.x-hot.x,p.z-hot.z);
  assert.ok(distance(near)>=14&&distance(near)<22&&distance(far)>distance(near));
  assert.ok(w.def.playableAt(far.x,far.z));assert.ok(deploy(g,0,0).error);
  const fallback={pos:new Vector3(-280,0,60)},mode=Object.assign(Object.create(MPMatch.prototype),{game:g,spawnPoint:()=>fallback});
  g.dropStrategy='area';g.dropArea={...hot,radius:9};g.pinDeploy=true;
  assert.ok(distance(mode.respawnPoint('A').pos)<=9);assert.equal(g.dropStrategy,'area');
  g.entities.push({team:'B',alive:true,pos:hot});g.pinDeploy=false;
  assert.equal(mode.respawnPoint('A'),fallback);assert.equal(g.dropStrategy,'point');assert.equal(g.dropArea,null);
  g.time=12;assert.equal(chooseDrop(g,'hot'),null);
});

test('smoke intercepts standing sight lines on small maps but never crosses a sealed thin ceiling or wall',()=>{
  const ceiling={x0:-10,x1:10,y0:2.76,y1:2.88,z0:-10,z1:10},pos=new Vector3(0,.06,0);
  const w=city(7,[ceiling]);
  for(const maxR of [1.45,5.5,8.41]){
    const c={pos,field:fillPlume(w,pos,maxR),t:2,dur:14,maxR};
    const path=y=>plumeDepth(c,{x:-maxR,y,z:0},{x:maxR,y,z:0});
    assert.ok(path(1.62)>1.45);assert.equal(path(3.32),0);
    c.t=0;assert.equal(path(1.62),0);c.t=c.dur;assert.equal(path(1.62),0);
  }
  const wall={x0:1.1,x1:1.15,y0:0,y1:7,z0:-9,z1:9};w.boxes.push(wall);
  const across=()=>plumeDepth({pos,field:fillPlume(w,pos,5.5),t:2,dur:14,maxR:5.5},{x:2,y:1,z:-3},{x:2,y:1,z:3});
  assert.equal(across(),0);wall.disabled=true;assert.ok(across()>1.45);
});

test('jump and chute landings are safe; impact ignores armour, not invulnerability',()=>{
  for(const vy of [5.6,-5.6,-3.1,-7,-11])assert.equal(fallDamage(vy),0);
  const p=Object.assign(Object.create(Player.prototype),{game:{audio:{hurt(){}}},alive:true,maxHp:100,hp:100,dmgMul:.5,bodyMul:.5,punch(){}});
  const info={fallDamage:true};p.takeDamage(fallDamage(-15),info);assert.equal(p.hp,72);
  p.game.godMode=true;p.takeDamage(fallDamage(-25),info);assert.equal(p.hp,72);
  p.game.godMode=false;p.game.infiniteHealth=true;p.takeDamage(fallDamage(-25),info);assert.equal(p.hp,100);
  assert.ok(fallDamage(-22)>=100);
});
