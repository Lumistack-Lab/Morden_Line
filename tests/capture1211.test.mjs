import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V} from 'three';
import {MPMatch} from '../js/mp.js';
import {Bot} from '../js/ai.js';
import {Player} from '../js/player.js';
import {flashAt} from '../js/combat.js';
import {buildNetCfg} from '../js/netmatch.js';

test('capture settings follow room host and exclude friendly AI',()=>{
 const cfg=buildNetCfg({players:[{c:1,h:true}]},{map:'yard',mode:'ffa',ai:1,diff:4,filming:true});
 assert.equal(cfg.filming,true);const m=new MPMatch({player:{team:'A'}},cfg);
 for(let d=0;d<=4;d++)assert.equal(m.botProfile('B',d).hp,100);assert.deepEqual(m.botProfile('B',4),{difficulty:2,hp:100});assert.deepEqual(m.botProfile('A',4),{difficulty:4,hp:100});
 cfg.filming=false;assert.deepEqual(m.botProfile('B',4),{difficulty:4,hp:100});
});
test('brief flash and enemy blasts only in capture',()=>{
 const p={alive:true,isPlayer:true,team:'P',pos:new V(),eyePos:v=>v.set(0,0,0),forward:v=>v.set(0,0,-1),hasPerk:()=>false,dmgMul:1,bodyMul:1,punch(){}};
 const g=p.game={mode:{cfg:{filming:true}},entities:[p],effects:{flashbang(){}},audio:{flashPop(){},ring(){},hurt(){}},hud:{flash(t,h){p.flash=[t,h]}},world:{lineBlocked:()=>false}};
 flashAt(g,new V(0,0,-6));assert.ok(p.flash[0]>0&&p.flash[0]<=.45&&!p.flash[1]);
 const damage=(team,explosive=true)=>{p.hp=100;Player.prototype.takeDamage.call(p,40,{attacker:{team},explosive});return 100-p.hp;};
 assert.equal(damage('B'),20);assert.equal(damage('P'),40);assert.equal(damage('B',false),40);g.mode.cfg.filming=false;assert.equal(damage('B'),40);
});
test('pin survives repeated spawns, invalid point temporarily falls back; clear restores random',()=>{
 const game={world:{solidAt:()=>false},redeployAt:{x:4,y:0,z:3},pinDeploy:true};const m=new MPMatch(game,{});m.spawnPoint=()=>({pos:new V(9,0,0)});
 for(let i=0;i<2;i++)assert.equal(m.respawnPoint('A').pos.x,4);game.validDeploy=()=>false;assert.equal(m.respawnPoint('A').pos.x,9);assert.equal(game.redeployAt.x,4);
 game.validDeploy=()=>true;game.pinDeploy=false;assert.equal(m.respawnPoint('A').pos.x,4);assert.equal(m.respawnPoint('A').pos.x,9);
});

test('bot and player share standing and crouched silhouette; distant contact needs longer tracking',()=>{
 const b=Object.assign(Object.create(Bot.prototype),{pos:new V(),alive:true,anim:{crouch:0},crouchT:0,proneT:0});
 for(const c of [0,1]){b.anim.crouch=b.crouchT=c;const p=Object.assign(Object.create(Player.prototype),{pos:b.pos,crouchT:c,proneT:0});
  assert.ok(Math.abs(b.eyePos(new V()).y-p.curEye())<1e-12);for(let y=.1;y<2;y+=.05){const o=new V(.23,y,5),d=new V(0,0,-1);assert.deepEqual(b.hitTest(o,d,10),p.hitTest(o,d,10));}}
 assert.ok(b.trackingDelay(80)>b.trackingDelay(12));
});
test('AI slide retains momentum, cooldown and visible exit; no stationary slide',()=>{
 const b=Object.assign(Object.create(Bot.prototype),{game:{time:4},pos:new V(),vel:new V(),yaw:0,onGround:true});
 assert.equal(b.beginSlide(),false);b.vel.z=-6;assert.ok(b.beginSlide());assert.ok(b.vel.z< -10);
 for(let i=0;i<51;i++)b.stepSlide(1/60);assert.ok(!b.sliding);assert.ok(!b.beginSlide());
});
test('even Min uses a useful zip or staircase from a sound clue, not enemy coordinates',()=>{
 for(const type of ['stairs','zip','ladder']){
  const link={type,a:new V(),b:new V(0,4,-10)};
  const b=Object.assign(Object.create(Bot.prototype),{anim:{crouch:0},difficulty:0,game:{time:4,mode:{},world:{links:[link],rooms:[],windows:[],lineBlocked:()=>false}},pos:new V(),vel:new V(),yaw:0});
  assert.ok(b.routeToward(new V(0,4,-12)));assert.ok(b.mapRoute(new V()));assert.equal(b.ride.type,type);
 }
});

test('yard samples occupied lanes by sector instead of maximizing edge distance',()=>{
 const w={def:{id:'yard'},spawns:{A:[new V(-25,0,0)],B:[new V(25,0,0)]},randomWalkable:()=>new V(-24,0,0),lineBlocked:()=>true,
   spawnSectors:[[new V(-8,0,0)],[new V(0,0,9)],[new V(7,0,0)],[new V(25,0,0)]]};
 const m=new MPMatch({world:w,entities:[{team:'B',alive:true,pos:new V(24,0,0)}]},{map:'yard'});
 const points=new Set(Array.from({length:3},()=>m.spawnPoint('A').pos.x));assert.deepEqual(points,new Set([-8,0,7]));
});
