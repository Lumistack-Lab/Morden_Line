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
import {levels,axis,rim,peak,stream,towers,bridgeZ,headLeft,headRight} from '../js/mireLand.js';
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
const gate=new V(axis,6,20),summit=new V(-112,39.06,-45),land=w.land;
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
    if(x<headLeft-.4||x>headRight+.4)assert.equal(w.groundHeight(x,rim-2,peak,.3),peak);
  }
  for(const y of [1,39,60,85])for(const side of [-1,1]){
    const p=new V(136*side,y,25);w.collide(p,new V(),.36,1.8);assert.ok(Math.abs(p.x)<136);
  }
  assert.ok(w.lineBlocked(new V(5,12,-28),new V(5,40,-42)));
});

test('legal crossings: all runs have two clear ends; AI cannot take a cliff shortcut',()=>{
  assert.equal(w.nav.links.size,w.links.length*2);
  assert.equal(w.links.filter(l=>l.type==='ladder').length,towers.length);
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
  for(const p of [gate,foot(90,-6),foot(5,-28),foot(-37,113),foot(130,80)]){
    const crossings=transitions(p,summit);assert.ok(crossings);
    assert.deepEqual(crossings.map(e=>e.link.a.y),levels.slice(0,5));
    assert.deepEqual(transitions(summit,p).map(e=>e.link.a.y),levels.slice(0,5).reverse());
  }
  for(const dest of [new V(12,34,-113),new V(12,45,-116),new V(-22,51,-106),new V(46,51,-114),new V(-23,39,-115),new V(55,39,-116)]){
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
  assert.ok(deploy(game,-65,120,'roof').error);
  assert.ok(w.findPath(summit,new V(-22,51,-112)).at(-1).distanceTo(new V(-22,51,-112))<1);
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
  const z=bridgeZ,x=stream(z);assert.equal(land.surface(new V(x,w.groundHeight(x,z,13,.3),z)),'wood');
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

test('only forest gunfire expands to its audible radius in six discrete colours',()=>{
  const player={pos:foot(19,46)},p=foot(20,46),radar=new FireRadar({world:w,player});
  radar.add(p,0,99,true);radar.add(foot(19,112),0,99);radar.add(foot(39,46),0,8);
  assert.deepEqual(radar.waves(.05),[]);
  const colors=new Set();
  for(const r of [11,24,32,65,81,99]){
    radar.add(p,r,r);radar.add(p,r+.01,r);
    const early=radar.waves(r+.1),late=radar.waves(r+.9*(.63+.006*r));
    assert.equal(early.length,1);assert.equal(late[0].radius,r);colors.add(late[0].color);
    assert.ok(early[0].alpha>late[0].alpha&&early[0].radius<r);
  }
  assert.equal(colors.size,6);player.pos=foot(13,118);assert.deepEqual(radar.waves(100),[]);
});
test('continuous ford, localized rock collision, bridge clearance and drag recovery',()=>{
  for(let z=rim+.5;z<136;z+=.5){
    const x=stream(z),p=foot(x,z);assert.ok(land.deep(x,p.y,z));
    const depth=land.waterAt(p).depth;
    if(Math.abs(z-bridgeZ)>10)assert.ok(depth>.93&&depth<1);
    else if(Math.abs(z-bridgeZ)<5)assert.ok(w.ceilingHeight(x,z,p.y,.36)-p.y>1.9);
  }
  for(const {x,y,z} of land.riverRocks)assert.ok(w.solidAt(x,y+.65,z,.1));
  const ford=foot(stream(58),58);w.collide(ford,new V(),.36,1.8);
  assert.equal(ford.x,stream(58));assert.ok(land.resistance({pos:ford},1)<.5);
  assert.ok(land.sample(axis,-12)<5.9&&w.groundHeight(axis+3,-12,6,.3)===6);
  const a={pos:foot(13,118)};land.wetContact(a);assert.ok(a.inWater&&land.resistance(a,1)<.71);
  a.pos.set(-65,6.16,32);land.wetContact(a);assert.ok(!a.inWater&&land.resistance(a,1)>.99);
  for(const h of land.hoops)assert.ok(h.bottom-h.floor>2.7&&h.beam<h.ceiling);
});
