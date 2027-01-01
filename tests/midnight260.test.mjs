// Collision, navigation, and acoustic regressions. Exercises the shipped generator.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {World} from '../js/world.js';
import {MAPS} from '../js/maps.js';
import {MP_MAPS} from '../js/data.js';
import {initTextures,mat} from '../js/materials.js';
import {setTextureSize} from '../js/textures.js';
import {Bot} from '../js/ai.js';
import {levels,axis,rim,peak,stream,towers,bridges} from '../js/mireLand.js';
import {FireRadar} from '../js/radar.js';
import {footfall,receiveStep,hearing} from '../js/footfall.js';
import {deploy} from '../js/field.js';
import {mulberry32} from '../js/util.js';

const V=T.Vector3;
globalThis.window={};
globalThis.ImageData=class{constructor(data,width,height){Object.assign(this,{data,width,height});}};
globalThis.document={createElement(){const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),measureText:()=>({width:20})},{get:(o,k)=>o[k]??(()=>{})});return {getContext:()=>ctx};}};
setTextureSize(128);await initTextures();
const game={camera:new T.PerspectiveCamera(),scene:new T.Scene(),settings:{quality:'high'},mat,renderer:{capabilities:{maxTextureSize:4096}},entities:[],bots:[],time:0,noises:[],mode:{},audio:{step(){}},effects:{smokeBlocks:()=>false}};
const w=game.world=new World(game,MAPS.midnight);
w.def.build(w);w.finalize();
const gate=new V(axis,6,86),summit=new V(-112,39.06,-45),land=w.land;
const foot=(x,z)=>new V(x,land.sample(x,z),z);
const transitions=(a,b)=>w.findPath(a,b)?.filter(p=>p.transit).map(p=>p.transit);

test('sixth map, terrain matches rendered triangles and combat rays; cliff spans east boundary',()=>{
  assert.deepEqual(MP_MAPS.map(d=>d.id),['dune','frost','neon','yard','airfield','midnight']);
  assert.equal(window.__matMiss,undefined);assert.ok(land.trunks.length>770&&land.brush.length>1700);
  const floor=w.root.children.find(m=>m.material?.vertexColors&&m.isMesh&&!m.isInstancedMesh);
  assert.ok(floor);
  for(const [x,z] of [[19.39,58.21],[53.7,92.7],[-49.12,129.72],[99.1,-4.98]]){
    const ground=foot(x,z),ray=new T.Raycaster(new V(x,15,z),new V(0,-1,0));
    const sample=ray.intersectObject(floor)[0];assert.ok(sample&&Math.abs(sample.point.y-ground.y)<1e-4);
    assert.ok(Math.abs(land.cast(ray.ray.origin,ray.ray.direction,30)-sample.distance)<1e-4);
  }
  assert.ok(foot(0,-30).y>foot(0,60).y+2&&foot(0,60).y>foot(0,128).y+3);
  for(let x=-82;x<136;x+=.5){
    const p=foot(x,rim+1),v=new V(0,0,-7);
    for(let i=0;i<12;i++){
      p.z-=.25;p.y=land.sample(x,rim)+.9*Math.abs(Math.sin(i));w.collide(p,v,.36,1.8,.62);
      assert.ok(p.z>=rim+.35,`cliff breach at ${x}`);
    }
    assert.equal(w.groundHeight(x,rim-2,peak,.3),peak);
  }
  for(const y of [1,39,60,85])for(const side of [-1,1]){
    const p=new V(136*side,y,25);w.collide(p,new V(),.36,1.8);assert.ok(Math.abs(p.x)<136);
  }
  assert.ok(w.lineBlocked(new V(5,12,-28),new V(5,40,-42)));
});

test('legal crossings: all runs have two clear ends; AI cannot take a cliff shortcut',()=>{
  assert.equal(w.nav.links.size,w.links.length*2);
  assert.equal(w.links.filter(l=>l.type==='ladder').length,towers.length+1);
  for(const link of w.links){
    for(const p of [link.a,link.b]){
      assert.ok(Math.abs(w.groundHeight(p.x,p.z,p.y,.36)-p.y)<.1);
      assert.ok(w.ceilingHeight(p.x,p.z,p.y,.36)>p.y+1.88);
      assert.ok(!w.solidAt(p.x,p.y+.85,p.z,.36),`blocked landing ${p.toArray()}`);
    }
    assert.ok(transitions(link.a,link.b)?.some(e=>e.link===link));
    assert.ok(transitions(link.b,link.a)?.some(e=>e.link===link&&e.reverse));
  }
  for(let i=0;i<5;i++)assert.ok(w.links.filter(l=>l.a.x<-82&&l.type==='stairs'&&Math.abs(l.a.y-levels[i])<.01).length>=2);
  for(const p of [gate,foot(90,-6),foot(5,-28),foot(-61,113),foot(130,80)]){
    const crossings=transitions(p,summit);assert.ok(crossings);
    assert.deepEqual(crossings.map(e=>e.link.a.y),levels.slice(0,5));
    assert.deepEqual(transitions(summit,p).map(e=>e.link.a.y),levels.slice(0,5).reverse());
  }
  for(const dest of [new V(0,34,-113),new V(0,45,-120),new V(-48,51,-106),new V(57,60,-114),new V(-52,39,-115),new V(55,39,-116)]){
    const path=w.findPath(summit,dest);assert.ok(path&&path.at(-1).distanceTo(dest)<2,`inaccessible room ${dest.toArray()}`);
  }
});

test('walkers, indoor and exposed drops have support, not treetops or underground spawns',t=>{
  t.mock.method(Math,'random',mulberry32(282));
  for(let i=0;i<90;i++)for(const team of ['A','B','F']){
    const {pos:p}=w.nav.spawn(team,team==='F',[]);
    assert.ok(Math.abs(w.groundHeight(p.x,p.z,p.y,.35)-p.y)<.025);
    assert.ok(!w.solidAt(p.x,p.y+.82,p.z,.35));
    if(team==='B')assert.ok(p.y>=39);if(team==='A')assert.ok(p.y<12);
  }
  assert.ok(deploy(game,0,-90,'inside').y>=39);
  assert.ok(deploy(game,10,-44).y>=39);
  assert.equal(deploy(game,23,47).y,land.sample(23,47));
  // The central roof runs out at -113. The east roof walk actually reaches it.
  assert.equal(deploy(game,0,-112,'roof').y,51);
  assert.ok(w.findPath(summit,new V(0,51,-112)).at(-1).distanceTo(new V(0,51,-112))<1);
  const [tx,tz]=land.trunks.find(([x,z])=>z>25&&z<70&&x>0);
  assert.ok(deploy(game,tx,tz,'roof').error,'trunk is not a legal roof');
  for(const p of w.flagPos)assert.ok(!w.solidAt(p.x,p.y+.84,p.z,.36));
});

test('bot steering follows the five successive ascents and returns to the gate',t=>{
  t.mock.method(Math,'random',mulberry32(187));
  const bot=new Bot(game,{name:'route',team:'A',pos:gate,weaponId:'m4',role:'mp'});
  game.bots=[bot];game.entities=[bot];
  try{
    for(const dest of [summit,gate]){
      bot.command={point:dest,kind:'guard',until:game.time+140};const seen=new Set();
      for(let i=0;i<4200&&bot.pos.distanceTo(dest)>3;i++){
        game.time+=1/30;game.pathBudget=1;bot.update(1/30);
        if(bot.ride)seen.add(bot.ride.link);
      }
      assert.ok(bot.pos.distanceTo(dest)<3.1,`stuck at ${bot.pos.toArray()} moving to ${dest.toArray()}`);
      assert.equal(seen.size,5);
    }
  }finally{game.bots=[];game.entities=[];bot.dispose();}
});

test('spatial audio: river, bridge, mud, vegetation, elevation, occlusion, stealth and replica token',()=>{
  const origin=foot(stream(44),44);assert.equal(land.surface(origin),'water');
  const z=bridges[0],x=stream(z);assert.equal(land.surface(new V(x,w.groundHeight(x,z,13,.3),z)),'wood');
  assert.equal(land.surface(foot(42,115)),'mud');
  const [a,b]=land.brush.find(([x,z])=>land.surface(foot(x,z))==='brush');
  assert.equal(land.surface(foot(a,b)),'brush');
  assert.ok(hearing(w,new V(10,41,-45),foot(5,-30))<.02);
  assert.ok(hearing(w,new V(0,40,-89),new V(0,39,-90))>.8);
  const actor={pos:foot(a,b),team:'A'},heard=[],g={world:w,player:actor,makeNoise:(pos,r)=>heard.push(r)};
  footfall(g,actor,7,true);const peer={team:'A'};
  receiveStep(g,peer,actor.footToken,actor.pos);receiveStep(g,peer,actor.footToken,actor.pos);
  actor.crouchT=1;footfall(g,actor,2,false);assert.deepEqual(heard,[34,34,6]);
  assert.ok(!land.sight(foot(12,49),foot(45,49),33));
});

test('ordinary pulses merge, stay put, fade and yield to real shots without creating hot drops',()=>{
  const radar=new FireRadar(),p=new V(19,6,19);
  radar.add(p,0,9,true);assert.equal(radar.waves(0).length,0);
  radar.add(p,.1,16,true);radar.add(p,.12,33,true);p.x=60;
  const first=radar.waves(.2);assert.equal(first.length,1);assert.equal(first[0].x,18);
  assert.ok(radar.waves(.6)[0].radius>first[0].radius);assert.ok(radar.waves(.6)[0].alpha<first[0].alpha);
  radar.add(new V(19,0,19),.61,17,true);assert.equal(radar.waves(.62).length,2);assert.deepEqual(radar.sample(.62),[]);
  radar.add(new V(19,0,19),.7,65);assert.deepEqual(radar.waves(.72).map(p=>p.kind),['fire']);
  assert.deepEqual(radar.waves(3),[]);assert.equal(radar.sample(3).length,1);
  const custom=new FireRadar({ambient:{threshold:20,limit:3}});
  custom.add(p,0,16,true);assert.deepEqual(custom.waves(.1),[]);
  for(let i=0;i<500;i++)custom.add({x:i*19,z:5},.2,25,true);
  assert.equal(custom.waves(.3).length,3);
});
