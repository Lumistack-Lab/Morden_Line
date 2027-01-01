import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {WEAPONS} from '../js/armory.js';
import * as sound from '../js/audio.js';
import * as wheel from '../js/wheel.js';
test('sidearms each select one sample family, never a mixed pool',()=>{
  const pistols=Object.values(WEAPONS).filter(w=>w.type==='pistol');assert.equal(pistols.length,22);
  for(const w of pistols){
    const list=sound.fireBank?.(w.sound,w.id)?.loud||[];
    assert.ok(list.length,w.id);assert.equal(new Set(list.map(n=>n.split('_')[0])).size,1);
  }
  assert.ok(sound.fireBank('pistol','g18').loud.every(x=>x.startsWith('glock_')));
  assert.ok(sound.fireBank('pistol','eagle').loud.every(x=>x.startsWith('deagle_')));
});
test('persistent north sector, no timed ping evicts a pin or moves another owner',()=>{
  assert.equal(wheel.PINGS[0][0],'pin');let list=[];
  for(const by of ['a','b','a'])list=wheel.insertPing(list,{kind:'pin',by,id:list.length});
  for(let i=0;i<24;i++)list=wheel.insertPing(list,{kind:'mark',by:'a',id:i});
  assert.deepEqual(list.filter(p=>p.kind==='pin').map(p=>p.by),['b','a']);assert.equal(list.length,5);
});
test('reticle projects the same camera ray as hitscan, including recoil and FOV',()=>{
  const cam=new T.PerspectiveCamera(72,1.6,.02,800);cam.position.set(4,6,11);cam.rotation.set(.17,.7,.02,'YXZ');cam.updateMatrixWorld();
  for(const f of [72,43])for(const kick of [0,.034])for(const adsT of [0,.25,.95]){
    cam.fov=f;cam.updateProjectionMatrix();
    const ws={rp:.12,viewRise:kick,usesOpticLens:false,adsT};
    const ray=wheel.sightDirection?.(cam,ws,{followKick:true},new T.Vector3());assert.ok(ray);
    const point=cam.position.clone().addScaledVector(ray,80).project(cam);
    assert.ok(Math.abs(point.y-Math.tan(kick*Math.max(0,1-adsT*2))*cam.projectionMatrix.elements[5])<1e-6);
    assert.ok(Math.abs(point.y*270+wheel.sightOffset(cam,ws,{followKick:true},540))<1e-6);
    assert.ok(Math.abs(point.x)<1e-6);
  }
});

test('2.4 semtex tracks the player it actually touched, not someone behind glass',async()=>{
  const {throwStep}=await import('../js/combat.js');
  const actor={alive:true,pos:new T.Vector3(0,0,-.64)};
  const world={game:{entities:[actor]},raycast:()=>null};
  const make=()=>({type:'semtex',age:0,vel:new T.Vector3(0,0,-38),pos:new T.Vector3(0,1,0),fuse:2});
  const p=make();throwStep(p,world);assert.equal(p.hostBody,actor);actor.pos.x=1.5;throwStep(p,world);assert.equal(p.pos.x,1.5);
  actor.pos.x=0;world.raycast=()=>({point:new T.Vector3(0,1,-.06),normal:new T.Vector3(0,0,1),t:.06});
  const q=make();throwStep(q,world);assert.ok(q.stuck&&!q.hostBody);
});

test('TDM: team levels, random callsigns and Off slots',async()=>{
  const {buildNetCfg}=await import('../js/netmatch.js');
  const {randomCallsign,setTeamLevel}=await import('../js/squads.js');
  const s={bots:[{n:'Fox',d:0}]},room={players:[{n:'猎鹰'}],cfg:{squads:[s,{bots:[]}]}};
  for(let i=0;i<30;i++)s.bots.push({n:randomCallsign(room.players,[s]),d:1});
  assert.equal(new Set([...room.players,...s.bots].map(b=>b.n)).size,32);
  setTeamLevel(s,4);s.bots[1].d=-1;
  const cfg=buildNetCfg(room,{mode:'tdm',map:'neon'});
  assert.equal(cfg.bots.length,30);assert.ok(cfg.bots.every(b=>b.d===4));assert.equal(cfg.bots[0].n,'Fox');
  setTeamLevel(s,-1);assert.equal(buildNetCfg(room,{mode:'tdm',map:'neon'}).bots.length,0);assert.equal(s.bots.length,31);
});

test('2.4 formation: preserve 27 teams, assigned players and bot difficulty',async()=>{
  const {buildNetCfg,NetMatch}=await import('../js/netmatch.js');
  const squads=Array.from({length:27},(_,i)=>({bots:i===26?[{n:'Fox',d:4},{n:'Ivy',d:0}]:[]}));
  const room={players:[{c:71,h:true},{c:73}],cfg:{squads,picks:{71:1,73:26}}};
  const cfg=buildNetCfg(room,{mode:'tdm',map:'neon',areas:3,...room.cfg});
  assert.equal(cfg.squads?.length,27);assert.deepEqual(cfg.roster.map(p=>p.t),['B','T27']);
  assert.deepEqual(cfg.bots.map(p=>[p.t,p.n,p.d]),[['T27','Fox',4],['T27','Ivy',0]]);
  const m=new NetMatch({net:{cid:71,isHost:true},player:{team:'B'}},cfg);
  m.teamPoint('A');m.teamPoint('T27');assert.equal(m.teamWinner(),'draw');m.teamPoint('T27');assert.equal(m.teamWinner(),'T27');
});
test('2.4 commands: redeploy only oneself in a match, never enable remote cheats',async()=>{
  const {order}=await import('../js/orders.js');
  const g={mode:{isNet:true,respawns:[]},player:{alive:true,takeDamage(d,info){this.alive=false;return true;}},state:'play'};
  assert.equal(order(g,'/god on').ok,false);assert.equal(order(g,'/kill').ok,true);assert.equal(g.player.alive,false);
});
test('2.4 F5 camera loop only while filming',async()=>{
  const {cycleView}=await import('../js/filmView.js');
  const game={state:'play',mode:{cfg:{}},player:{alive:true,setThirdPerson(v){this.thirdPerson=v;}},camera:new T.PerspectiveCamera()};
  assert.ok(!cycleView(game));game.mode.cfg.filming=true;
  for(const i of [1,2,3,0]){assert.ok(cycleView(game));assert.equal(game.filmView,i);assert.equal(game.player.thirdPerson,i!==0);}
});
