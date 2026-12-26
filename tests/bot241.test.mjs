import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V, Group} from 'three';
import {updateCrowd} from '../js/crowd.js';
import {MPMatch} from '../js/mp.js';
import {Bot} from '../js/ai.js';
import {computeStats, WEAPONS, normalizeKit} from '../js/data.js';

function seeded(t){
  let n=17;
  t.mock.method(Math,'random',()=>((n=n*16807%2147483647)/2147483647));
}
const starts=(...core)=>({old:[],newtown:[],core});
test('city: both pools, roof bias, no indoor fallback or interior redeploy',t=>{
  seeded(t);
  const top=new V(1,36,2),street=new V(12,0,2),inside=new V(1,6,2);
  const world={cityStarts:starts(top),streetStarts:starts(street),regions:['core'],
    solidAt:()=>false,insideBuilding:p=>p.y===6,randomWalkable:()=>inside,spawns:{A:[inside],B:[]}};
  const game={world,entities:[]},m=new MPMatch(game,{map:'neon'});
  let roofs=0;
  for(let i=0;i<200;i++){
    const {pos}=m.spawnPoint(i%2?'A':'B');
    assert.ok(pos.equals(top)||pos.equals(street));
    if(pos.equals(top))roofs++;
    pos.y=-1;
  }
  assert.ok(roofs>100&&roofs<150,`rooftops: ${roofs}`);
  game.entities.push({alive:true,team:'B',pos:top});
  game.redeployAt={...inside,layer:'inside'};
  assert.deepEqual(m.respawnPoint('A').pos,street);
  game.entities.push({alive:true,team:'B',pos:street});
  assert.notDeepEqual(m.spawnPoint('A').pos,inside);
  world.cityStarts=starts();game.entities=[];
  assert.deepEqual(m.spawnPoint('A').pos,street);
});

test('loadout: varied yard primaries, legal kits and retained IDs',t=>{
  seeded(t);
  const m=new MPMatch({}, {map:'yard'}), ids=new Set(),counts={};
  for(let i=0;i<100;i++){
    const {weaponId,att}=m.botLoadout();
    const type=WEAPONS[weaponId].type;
    ids.add(weaponId);counts[type]=(counts[type]||0)+1;
    assert.deepEqual(normalizeKit(weaponId,att),att);
    assert.ok(Object.keys(att).length>=3);
  }
  assert.ok(ids.size>=50 && counts.ar>=20 && counts.smg>=20);
  assert.ok(counts.shotgun>0 && counts.shotgun<=15 && !counts.launcher);
  const city=new MPMatch({}, {map:'neon'});
  assert.ok(Array.from({length:20},()=>WEAPONS[city.botLoadout().weaponId].type)
    .filter(type=>type==='sniper').length>=2);
  for(const [id,w] of Object.entries(WEAPONS))if(w.type!=='launcher'){
    const {weaponId,att}=city.botLoadout(id);
    assert.equal(weaponId,id);assert.deepEqual(normalizeKit(id,att),att);
    assert.ok(Object.keys(att).length>=3,id);
  }
});

function observer(id='mp5'){
  const enemy={alive:true,team:'B',onGround:false,pos:new V(0,32,-14),
    chestPos(v){return v.copy(this.pos).setY(this.pos.y+1.2);}};
  const g={time:10,world:{def:{},lineBlocked:()=>false},effects:{smokeBlocks:()=>false},
    entities:[enemy],noises:[],mode:{}};
  const b=Object.assign(Object.create(Bot.prototype),{game:g,pos:new V(),yaw:0,anim:{crouch:0},team:'A',
    role:'mp',stats:computeStats(id),difficulty:4,diff:{aim:.16,react:.19},alerted:true,accuracyMul:1});
  return {g,b,enemy};
}
test('air: no high SMG lock, feasible shots keep sampled range and extra delay',t=>{
  seeded(t);
  const {b,g,enemy}=observer();b.perceive();assert.ok(!b.targetVisible);
  enemy.pos.y=0;enemy.onGround=true;b.perceive();assert.ok(b.targetVisible);
  enemy.pos.y=32;enemy.onGround=false;g.time+=.2;b.perceive();assert.ok(!b.targetVisible);
  const s=observer('l115');s.b.perceive();assert.ok(!s.b.targetVisible);
  s.enemy.pos.set(0,16,-32);s.b.perceive();assert.ok(s.b.targetVisible);
  const delay=s.b.acquireT-s.b.reactUntil-s.b.stats.ads;
  assert.ok(delay>s.b.trackingDelay(s.enemy.pos.length())+.12);
  assert.ok(s.b.airError>0);s.enemy.pos.y=0;assert.ok(s.b.aimPoint.y>16);
  s.enemy.onGround=true;s.g.time+=.3;s.b.perceive();assert.equal(s.b.airError,0);
});

test('roof: hold a low firing position, peek over cover and obey movement orders',()=>{
  const {b,g}=observer('l115');b.pos.y=25;
  g.world.cityStarts=starts(b.pos.clone());
  Object.assign(b,{onGround:true,proneT:0,crouchT:0,vel:new V(),anim:{crouch:0}});
  assert.ok(b.holdRoof(.5));assert.ok(b.anim.prone>.9 && b.curEye()<.6);
  assert.ok(b.chestPos(new V()).y>b.pos.y+.2);
  b.targetVisible=true;b.aimPoint=new V(0,26,-28);
  g.world.lineBlocked=from=>from.y<26.2;g.time+=1;
  assert.ok(b.holdRoof(.5));assert.ok(b.curEye()>1.3);
  b.command={until:g.time+3,point:new V(),kind:'attack'};
  assert.ok(!b.holdRoof(.5));assert.ok(b.anim.prone<.1);
  const street=observer('l115').b;street.game.world.cityStarts=g.world.cityStarts;
  street.onGround=true;assert.ok(!street.holdRoof(.5));
});

test('exit: detour through a doorway, descend, then walk beyond the outside door',()=>{
  const {b,g}=observer('ak'),v=new V(),bottom=new V(4,0,0),top=new V(4,3.3,0);
  const link={type:'stairs',a:bottom,b:top};
  const wall=(x,z)=>Math.abs(x-2)<.48&&z<1.4;
  Object.assign(g.world,{cityStarts:starts(),insideBuilding:p=>p.x<6,
    links:[link],rooms:[{inside:bottom,door:new V(6,0,0)}],
    solidAt:(x,y,z)=>wall(x,z),groundHeight:(x,z,y)=>y,
    lineBlocked:(a,c)=>a.x<2&&c.x>=2&&a.z<1.4});
  Object.assign(b,{onGround:true,pos:new V(0,3.3,0),vel:new V(),id:3,stuckT:0});
  let detour=false;
  for(let i=0;i<240&&!b.ride;i++){
    g.time+=.1;
    if(!b.seekExit(v))continue;
    b.pos.addScaledVector(v,.1);
    assert.ok(!wall(b.pos.x,b.pos.z));detour||=b.pos.z>=1.4;
  }
  assert.ok(detour&&b.ride?.type==='stairs');
  assert.ok(b.ride.path.at(-1).equals(bottom));
  b.ride=null;b.onGround=true;b.pos.copy(bottom);
  for(let i=0;i<50&&b.pos.x<6.5;i++){
    g.time+=.1;if(b.seekExit(v))b.pos.addScaledVector(v,.1);
  }
  assert.ok(b.pos.x>=6.5);
  g.time+=1;assert.ok(!b.seekExit(v));
});

test('crowd: cull distant sight work but keep radar hints and cell crossings',()=>{
  const {g,b,enemy}=observer('m4');
  let checks=0;
  const far=Array.from({length:120},(_,i)=>({...enemy,onGround:true,pos:new V(240+i,0,-20),
    chestPos(out){checks++;return enemy.chestPos.call(this,out);}}));
  far[0].revealT=1;
  g.entities=g.bots=far;g.botFrame=1;
  b.perceive();assert.ok(checks<5,`distant chest queries: ${checks}`);
  assert.ok(!b.targetVisible&&b.lastSeenPos.x>230);
  far[1].pos.set(0,0,-8);g.botFrame++;g.time+=.25;
  b.perceive();assert.equal(b.target,far[1]);
  far[1].pos.z=220;g.botFrame++;g.time+=.25;
  b.perceive();assert.ok(!b.targetVisible);
});

test('LOD: no empty pool, far crowd batches, scope and flash restore rigs',()=>{
  const game={camera:{position:new V()},world:{root:new Group(),ownedArt:[]},quality:{id:'high'},bots:[]};
  const model={hips:new Group(),root:new Group(),torso:new Group(),neck:new Group(),gun:new Group(),
    arms:[0,1].map(()=>({upper:new Group(),lower:new Group()})),flash:{visible:false}};
  for(const key of ['legL','legR'])model[key]={leg:new Group(),knee:new Group(),foot:new Group()};
  const b={alive:true,role:'mp',pos:new V(0,0,75),model};game.bots=[b];
  updateCrowd(game);assert.ok(!game.world.crowd);
  game.bots.push(...Array.from({length:100},()=>({alive:false})));
  updateCrowd(game);assert.equal(model.hips.visible,false);assert.ok(game.world.crowd.count>0);
  game.opticPass={enabled:true};updateCrowd(game);assert.equal(model.hips.visible,true);
  game.opticPass.enabled=false;model.flash.visible=true;updateCrowd(game);
  assert.ok(model.hips.visible&&!game.world.crowd.visible);
});

test('shot: slant range and separation across a crowd cell boundary',()=>{
  const {b,g,enemy}=observer('m4');let range=0;
  b.pos.x=3.95;
  Object.assign(b,{alive:true,targetVisible:true,target:enemy,anim:{phase:0,crouch:0,recoil:0},
    vel:new V(),model:{root:new Group(),flash:{}},_offScreen:true,gearSpeed:1,
    aimPoint:new V(b.pos.x,13.62,-16),pitch:Math.atan2(12,16),aimOffset:new V(),
    acquireT:1,reactUntil:1,stunT:0,perceiveT:1,reloadT:0,strafeT:1,strafeDir:1,
    wantCrouch:true,crouchT:0,fireT:0,heat:0,kick:0,stuckT:0,dmgT:0,
    tryFire(dt,t,d){range=d;}});
  Object.assign(g.world,{collide(){},groundHeight:()=>0,cellOf:()=>[0,0],walkable:()=>true});
  g.botFrame=1;g.bots=[b,{pos:new V(4.35,0,0),alive:true},
    ...Array.from({length:100},(_,i)=>({alive:true,pos:new V(60+i,0,0)}))];
  b.update(.016);
  assert.ok(b.vel.x<0);assert.equal(range,20);
});

test('upper floor steering never spends ground path budget or reuses street paths',()=>{
  const {g,b}=observer('ak');g.world.cityStarts=starts();g.pathBudget=1;
  g.world.findPath=()=>[new V(-2,0,0)];
  b.pos.y=7;b.path=[new V(-1,0,0)];
  const direction=b.steer(new V(3,7,0),3,new V());
  assert.equal(g.pathBudget,1);assert.ok(direction.x>0);
});
test('clear crowd keeps distant shots and falls in the same batch, and restores close rigs',async()=>{
  const {Sprite}=await import('three');
  const p={root:new Group(),hips:new Group(),neck:new Group(),torso:new Group(),gun:new Group(),
    muzzle:new Group(),flash:new Sprite(),arms:[0,1].map(()=>({upper:new Group(),lower:new Group()}))};
  for(const k of ['legL','legR'])p[k]={leg:new Group(),knee:new Group(),foot:new Group()};
  p.root.add(p.hips);p.hips.add(p.torso);p.torso.add(p.gun);p.gun.add(p.muzzle);p.muzzle.add(p.flash);
  p.muzzle.position.z=-.73;p.root.position.set(0,0,-50);
  const b={alive:true,role:'mp',pos:p.root.position,model:p};
  const g={bots:[b],quality:{id:'lite'},camera:{position:new V()},world:{root:new Group(),ownedArt:[]}};
  updateCrowd(g);assert.ok(!p.hips.visible&&g.world.crowd.count===16);
  const flash=p.root.children.find(x=>x.isSprite);assert.ok(flash?.visible);
  assert.ok(flash.getWorldPosition(new V()).distanceTo(p.muzzle.getWorldPosition(new V()))<1e-5);
  b.alive=p.flash.visible=false;updateCrowd(g);assert.ok(!flash.visible&&!p.hips.visible&&g.world.crowd.count===16);
  b.pos.z=-3;updateCrowd(g);assert.ok(p.hips.visible&&!flash.visible&&!g.world.crowd.visible);
});
test('distant AI fights stagger without skipping time or lowering nearby player response',()=>{
  let elapsed=0,calls=0;const g={bots:new Array(104),camera:{position:new V()}};
  const b={id:2,game:g,pos:new V(0,0,56),alive:true,model:{_simple:true},targetVisible:true,target:{},
    update(dt){assert.ok(dt<=.055);elapsed+=dt;calls++;}};
  for(g.botFrame=1;g.botFrame<=60;g.botFrame++)Bot.prototype.advance.call(b,1/60);
  assert.ok(calls<=31);assert.ok(Math.abs(elapsed+(b._debt||0)-1)<1e-6);
  b.target.isPlayer=true;calls=0;
  for(;g.botFrame<=120;g.botFrame++)Bot.prototype.advance.call(b,1/60);
  assert.equal(calls,60);assert.ok(Math.abs(elapsed-2)<1e-6);
});

test('steady 45 Hz offscreen actors avoid split catch-up and keep full elapsed time',()=>{
  const g={bots:new Array(104),camera:{position:new V()}};
  const ticks=[];
  const b={id:2,game:g,pos:new V(50,0,10),alive:true,_offScreen:true,model:{},onGround:true,
    update(dt){ticks.push(dt);}};
  for(g.botFrame=1;g.botFrame<=90;g.botFrame++)Bot.prototype.advance.call(b,1/45);
  assert.ok(ticks.length<=46,`unnecessary steps: ${ticks.length}`);
  b.target={isPlayer:true}; Bot.prototype.advance.call(b,1/45);
  assert.ok(ticks.every(v=>v<=.055));
  assert.ok(Math.abs(ticks.reduce((a,b)=>a+b,0)-91/45)<1e-6);
});
