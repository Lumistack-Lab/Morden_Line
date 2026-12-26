// node --test tests/art.test.mjs — real geometry, images, shader pass configuration; no DOM or GPU required.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { MAPS } from '../js/maps.js';
import { World } from '../js/world.js';
import { initTextures, mat, tuneMaterials, camoMaterial } from '../js/materials.js';
import { genTexture, setTextureSize } from '../js/textures.js';
import { qualityOf, PRESETS } from '../js/quality.js';
import { LightField } from '../js/lightField.js';
import { Effects } from '../js/effects.js';
import { STYLES, createSoldierModel, animateSoldier } from '../js/soldier.js';
import { PRIMARY_ORDER } from '../js/armory.js';

// Only stub canvas drawing. Keep the actual generated PBR bytes.
globalThis.window = { innerWidth: 1280, innerHeight: 720 };
globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this, {data,width,height}); } };
globalThis.document = { createElement() {
  const canvas = {};
  const ctx = new Proxy({
    putImageData(image) { canvas.data = image.data; },
    createRadialGradient: () => ({addColorStop(){}}), createLinearGradient: () => ({addColorStop(){}}),
    measureText: () => ({width: 20})
  }, {get: (target,key) => target[key] ?? (() => {})});
  canvas.getContext = () => ctx;
  return canvas;
}};
const V = T.Vector3;
const high = qualityOf('high');
function scene(def = MAPS.dune) {
  const game = { camera: new T.PerspectiveCamera(74,1.6,.05,500), scene:new T.Scene(), settings:{quality:'high'},
    mat, renderer:{capabilities:{maxTextureSize:4096}}, state:'play', time:1.25 };
  game.world = new World(game,def);
  return game;
}
setTextureSize(128);
await initTextures();
tuneMaterials(high, 4);

test('porous surfaces, equipment and weapons use separate PBR channels instead of flat colours', () => {
  for (const name of ['concrete','brick','plaster','sand','snow','dirt','asphalt','asphaltWet','wood','crate',
    'metal','rubber','steel','gunPoly','gunMetal','fab_ally','glove','tarp','sandbag']) {
    const m = mat(name);
    assert.ok(m.map && m.normalMap && m.roughnessMap && m.aoMap, name);
    assert.equal(m.map.colorSpace,T.SRGBColorSpace);
    assert.equal(m.normalMap.colorSpace,T.NoColorSpace);
    assert.equal(m.aoMap,m.roughnessMap);
    assert.equal(m.roughnessMap.colorSpace,T.NoColorSpace);
    assert.equal(m.roughnessMap.anisotropy,4);
    const data = m.roughnessMap.image.data, levels = [new Set(),new Set()];
    for(let i=0; i<data.length; i+=4) { levels[0].add(data[i]); levels[1].add(data[i+1]); }
    assert.ok(levels.every(s => s.size >= 8), name + ' cavity / roughness');
    assert.ok(m.normalMap.image.data.some((v,i) => i%4===0 && Math.abs(v-128)>3), name + ' normals');
  }
  assert.equal(mat('metal').metalnessMap,mat('metal').roughnessMap);
  assert.notEqual(mat('asphalt').roughnessMap,mat('asphaltWet').roughnessMap);
  assert.ok(camoMaterial('digital',mat('gunPoly')).normalMap);
  assert.deepEqual(genTexture('concrete',{size:128}).map.image.data,mat('concrete').map.image.data);
});

test('depth pass budgets view-space sun rays on every day map, and confines reflections to wet streets', () => {
  const rt = () => new T.WebGLRenderTarget(96,64);
  const composer = {renderTarget1:rt(),renderTarget2:rt()};
  const pass = new LightField(composer);
  const game = scene();
  Object.assign(game.world,{env:MAPS.dune.env,sunDir:new V(1,.5,0).normalize(),sun:new T.DirectionalLight()});
  game.camera.rotation.y = 1.2;
  for (const q of PRESETS) {
    pass.configure(q,game.world); pass.prepare(game);
    assert.equal(pass.enabled,q.ao>0);
    if (!pass.enabled) continue;
    assert.ok(q.contactSteps>0);
    assert.equal(pass.material.defines.CONTACT_STEPS,q.contactSteps);
    assert.equal(pass.material.defines.REFLECT_STEPS,0);
    const expected = game.world.sunDir.clone().transformDirection(game.camera.matrixWorldInverse);
    assert.ok(pass.uniforms.sunView.value.distanceTo(expected)<1e-6);
    assert.ok(composer.renderTarget1.depthTexture && composer.renderTarget2.depthTexture);
  }
  game.world.def=MAPS.neon; game.world.env=MAPS.neon.env;
  const cinema=qualityOf('cinema');
  assert.ok(cinema.contactSteps>high.contactSteps && cinema.reflections>0);
  pass.configure(cinema,game.world); pass.prepare(game);
  assert.equal(pass.material.defines.REFLECT_STEPS,cinema.reflections);
  game.state='menu'; pass.prepare(game); assert.equal(pass.enabled,false);
  pass.configure(qualityOf('lite'),null); assert.equal(pass.ready,false);
  pass.dispose(); composer.renderTarget1.dispose(); composer.renderTarget2.dispose();
});

const up = new V(0,1,0);
const local = (angle,x,y,z) => new V(x,y,z).applyAxisAngle(up,angle);
test('sloped car body, separate cabin and roof, yaw-aware cover and fuel hits share coordinates', () => {
  for (const angle of [0,.48,Math.PI/2,2.55]) {
    const w = scene().world;
    const car = w.car(0,0,angle);
    const prop = w.props[0];
    const p = (x,y,z) => local(angle,x,y,z);
    assert.ok(prop.cols.length>=2);
    const hood = w.raycast(p(0,3,-1.76),p(0,-1,0),5);
    assert.ok(hood.point.y < 1.08 && hood.point.y > .8);
    assert.ok(hood.box.hitProp===prop);
    assert.equal(w.lineBlocked(p(-2,1.28,-1.76),p(2,1.28,-1.76)),false);
    assert.ok(w.lineBlocked(p(-2,1.28,0),p(2,1.28,0)));
    assert.ok(w.groundHeight(0,0,1.6,.05)>1.45);
    assert.ok(!w.solidAt(...p(1.45,.63,1.65).toArray(),.1));
    const hit = w.raycast(p(3,.62,1.62),p(-1,0,0),6);
    assert.ok(hit.box.hitProp===prop);
    assert.ok(hit.point.distanceTo(new V(prop.fuel.x,prop.fuel.y,prop.fuel.z))<prop.fuel.r);
    assert.ok(hit.normal.distanceTo(p(1,0,0))<.001);
    const pos=p(1.08,0,1.62), vel=p(-1,0,0);
    w.collide(pos,vel,.32,1.7);
    assert.ok(pos.dot(p(1,0,0))>1.2 && vel.length()<1e-6);
    const paint=car.children.find(o=>o.material.isMeshPhysicalMaterial);
    const normal=paint.geometry.attributes.normal;
    assert.ok(normal.array.some(v => Math.abs(v)>.2 && Math.abs(v)<.91));
    w.breakProp(prop); assert.ok(w.raycast(p(3,.62,1.62),p(-1,0,0),6).box.hitProp===prop);
    w.dispose();
  }
});

test('truck deck is open between side rails; legacy truckCollider must not swallow hits', () => {
  const w=scene().world;
  w.truck(0,0,.37); const prop=w.props[0]; w.truckCollider(0,0,0);
  const drop = (x,z) => w.raycast(local(.37,x,3,z),new V(0,-1,0),4);
  assert.ok(drop(0,-3.18)?.box.hitProp===prop);
  assert.ok(drop(0,-1.6).point.y>1.78);
  assert.ok(drop(0,1.5).point.y<1.12 && drop(.99,1.5).point.y>1.5);
  assert.ok(w.boxes.every(b=>b.hitProp===prop));
});

test('round tanks and barrels do not have invisible square corners and still break', () => {
  const w=scene().world, tank=w.tank(0,0,2,4);
  const ray=(x,z) => w.raycast(new V(x,6,z),new V(0,-1,0),10);
  assert.ok(!ray(1.62,1.62));
  assert.ok(ray(0,0).point.y>4);
  const side=w.raycast(new V(3,1,1),new V(-1,0,0),5);
  assert.ok(side.box.hitTank===tank);
  assert.ok(Math.abs(side.normal.z-.5)<.001);
  assert.ok(!w.solidAt(1.63,1,1.63,.06));
  w.barrel(8,0);
  assert.ok(!ray(8.26,.26));
  assert.ok(ray(8,0).box.hitProp===w.props[0]);
  w.breakProp(w.props[0]); assert.ok(!ray(8,0));
});

test('action effects work with no flash lights and pool physical fragments without stale draw ranges', () => {
  const g=scene(), fx=new Effects(g);
  const p=new V(0,1,0);
  for(const q of PRESETS) {
    fx.setBudget(q);
    fx.muzzle(p,up); fx.explosion(p); fx.tracer(p,new V(0,1,-20));
    fx.impact(p,up,'metal'); fx.impact(p,up,'crate'); fx.spark(p,up);
    fx.update(.016,p);
    assert.equal(fx.lights.filter(s=>s.l.visible).length,q.flashes);
    assert.equal(fx.tgeo.drawRange.count,2);
    const inst=g.scene.children.find(o=>o.isInstancedMesh);
    if(q.chips) {
      assert.ok(inst?.count>0 && inst.count<=q.chips);
      const first=inst.instanceMatrix.array.slice(0,16);
      fx.update(.045,p);assert.notDeepEqual(inst.instanceMatrix.array.slice(0,16),first);
      assert.ok(inst.instanceMatrix.array.every(Number.isFinite));
    } else assert.ok(!inst?.count);
    fx.clear();
    assert.equal(fx.tgeo.drawRange.count,0);
    assert.ok(!inst?.count && !fx.smoke.geo.drawRange.count && !fx.add.geo.drawRange.count);
    assert.ok(fx.lights.every(s=>!s.l.intensity));
  }
});

function triCount(node) {
  let total=0;
  node.traverseVisible(m=>{ if(m.isMesh) total+=(m.geometry.index||m.geometry.attributes.position).count/3; });
  return total;
}
test('soldier near kit, tapered silhouettes, gait counter-rotation, recoil and pose reset', () => {
  for(const [idx,style] of Object.keys(STYLES).entries()) {
    const p=createSoldierModel(style,PRIMARY_ORDER[0],{},'none',idx===1 ? {helmet:'heavy',vest:'heavy'} : {});
    const near=triCount(p.root); p.setDetail(false); assert.ok(near>triCount(p.root)); p.setDetail(true);
    const mats=[]; p.torso.traverse(m=>{if(m.isMesh)mats.push(m.material);});
    assert.ok(mats.some(m=>m.color.getHex()===STYLES[style].vest && m.normalMap && m.roughnessMap));
    const state={speed:5,phase:Math.PI*.5,crouch:0,pitch:0,recoil:0};
    animateSoldier(p,state,.05);
    assert.ok(p.hips.rotation.y*p.torso.rotation.y<0);
    const z=p.gun.position.z;
    animateSoldier(p,{...state,recoil:1},.02); assert.ok(p.gun.position.z>z);
    animateSoldier(p,{...state,dead:true,deadT:.4,fallDir:1,fallRoll:.15},.03);
    animateSoldier(p,{...state,speed:0},.03);
    assert.equal(p.root.rotation.x,0);assert.equal(p.root.rotation.z,0);
    for (const pose of [{prone:1},{crouch:1},{ride:'ladder'}]) {
      animateSoldier(p,{...state,...pose},.03);
      p.root.updateMatrixWorld(true);
      assert.ok(p.muzzle.matrixWorld.elements.every(Number.isFinite));
    }
  }
});

test('wall detail follows real aperture edges; world-space masonry runs through the sill', () => {
  const w=scene().world;
  w.wall(0,0,6,0,3,.3,'brick',[{c:1.4,w:1.4},{c:4,w:1.4,y0:1,y1:2.1}]);
  assert.ok(!w.lineBlocked(new V(1.4,1,-1),new V(1.4,1,1)));
  assert.ok(!w.lineBlocked(new V(4,1.4,-1),new V(4,1.4,1)));
  assert.ok(w.lineBlocked(new V(4,.4,-1),new V(4,.4,1)));
  assert.ok(w.geoLists.size>1);
  for(const geo of w.geoLists.get(mat('brick'))) {
    const {position,normal,uv}=geo.attributes;
    for(let i=0;i<position.count;i++) if(normal.getZ(i)>.99) {
      assert.ok(Math.abs(uv.getX(i)*3-position.getX(i))<.0001);
      assert.ok(Math.abs(uv.getY(i)*3-position.getY(i))<.0001);
    }
  }
});

test('signs and stock labels share an atlas, awnings billow without creating bodies', () => {
  const w=scene(MAPS.neon).world;
  const crate=w.crate(0,0); w.container(5,0,0,'containerRed',0,true);
  const placard=crate.children.find(m=>m.material.map?.name==='field-markings');
  assert.ok(placard);
  assert.ok(w.root.children.some(m=>m.material===placard.material));
  assert.ok(!w.lineBlocked(new V(1.5,1.6,0),new V(9,1.6,0)));
  const before=w.boxes.length;
  const awning=w.awning(2,4,3,2,4,'clothRed');
  const pts=awning.geometry.attributes.position;
  assert.ok(pts.count>12 && awning.userData.keep);
  const start=pts.array.slice();w.update(.1,.1); w.update(.1,.2);
  assert.notDeepEqual(pts.array,start);
  assert.equal(w.boxes.length,before);
  const sign=w.neon(0,4,0,4,1.3,0xff4499);
  assert.ok(sign.children.some(m=>m.material.emissiveMap));
  const tex=placard.material.map; let disposed=0;
  tex.addEventListener('dispose',()=>disposed++);
  w.dispose();assert.equal(disposed,1);
});

test('all maps build with real batches; consistent spawn queries, sky and map teardown', () => {
  for(const def of Object.values(MAPS)) {
    const game=scene(def), w=game.world;
    game.effects={addFireSource(){},smoke:{emit(){}}};
    def.build(w,game); w.finalize(); w.update(.016,1,game.camera.position);
    assert.ok(w.boxes.length && w.topDown && w.grid.length && w.spawns.A.length && w.spawns.B.length,def.id);
    for(const b of w.boxes) assert.ok(b.x1>b.x0 && b.y1>b.y0 && b.z1>b.z0,def.id);
    for(const p of [...w.spawns.A,...w.spawns.B]) {
      const spawn=p.clone();
      w.collide(spawn,new V(),.3,1.76);
      assert.ok(spawn.distanceTo(p)<.001,`${def.id} ${p.x},${p.z} spawns inside cover`);
      const h=w.groundHeight(p.x,p.z,.3,.3);
      assert.ok(h>=0 && h<=.45,`${def.id} ${p.x},${p.z} has floor ${h}`);
    }
    w.root.traverse(o=>{
      if(!o.isMesh) return;
      assert.ok(o.geometry?.attributes?.position,def.id);
      for(const attr of Object.values(o.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite),def.id);
    });
    assert.ok(!window.__matMiss,Array.from(window.__matMiss||[]).join(','));
    if(def.id==='neon') assert.ok(w.streetMap===mat('asphaltWet').roughnessMap);
    w.dispose(); assert.ok(!w.ownedArt.length && !game.scene.children.length);
  }
});

test('rock deformation keeps coincident triangle vertices welded, tree bark and foliage are textured', () => {
  const w=scene().world;
  w.rock(0,0,1);
  const p=w.root.children[0].geometry.attributes.position;
  const points=new Set();
  for(let i=0;i<p.count;i++) points.add([p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(4)).join(','));
  assert.ok(points.size<p.count*.4,'open cracks between every triangle');
  for(const id of ['leaves','trunk','pine','pineSnow','palm']) assert.ok(mat(id).map && mat(id).normalMap,id);
  w.tree(5,0,1,'palm');
  const frond=w.root.children.at(-1).children.find(o=>o.material===mat('palm'));
  assert.ok(frond.geometry.attributes.position.count>120);
  assert.ok(!w.lineBlocked(new V(5.45,1,-1),new V(5.45,1,1)));
});

test('ground surfaces break up short tiling with a low-frequency layer, reset after quality change', () => {
  const grass=mat('grass'), sand=mat('sand');
  const shader=()=>({uniforms:{}, vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader});
  const s=shader(); sand.onBeforeCompile(s);
  assert.ok(s.uniforms.terrainDetail?.value?.isTexture);
  assert.ok(s.fragmentShader.includes('terrainDetail'));
  tuneMaterials(qualityOf('lite'),1);
  const low=shader();grass.onBeforeCompile(low);assert.ok(!low.uniforms.terrainDetail);
  tuneMaterials(high,4);
  const again=shader();grass.onBeforeCompile(again);assert.ok(again.uniforms.terrainDetail?.value?.isTexture);
});

test('shots pass under rotated vehicles, not through tyres or chassis',()=>{
 for(const kind of ['truck','car'])for(const angle of [0,.37,Math.PI/2]){
  const w=scene().world;w[kind](0,0,angle);
  const shot=(y,z)=>w.raycast(local(angle,-4,y,z),local(angle,1,0,0),8);
  assert.ok(!shot(.2,0),kind);assert.ok(shot(.2,kind==='truck'?1.4:1.3)?.box.hitProp);
  assert.ok(shot(.86,0)?.box.hitProp);
 }
});
test('transporters: both headings allow low sight lines but block wheels, struts and skin',()=>{
 const game=scene(MAPS.airfield),w=game.world;MAPS.airfield.build(w,game);
 for(const [x,z,d] of [[30,66,1],[-77,72,-1]]){
  const shot=(u,y)=>w.raycast(new V(x+u*d,y,z-4),new V(0,0,1),8);
  assert.ok(!shot(0,1.15));assert.ok(!shot(-11,1.65));assert.ok(shot(0,2));
  assert.ok(shot(-4,.59));assert.ok(shot(-4,1.3));assert.ok(!shot(-3.3,.55));
  assert.ok(!w.lineBlocked(new V(x,1.15,z-4),new V(x,1.15,z+4)));
 }
});

test('Neon: sky streets, protected stairs, transfer galleries and express lifts',async()=>{
  const g=scene(MAPS.neon),w=g.world;MAPS.neon.build(w,g);w.finalize();
  const towers=w.towers;
  assert.equal(w.ladders.filter(l=>l.b.y-l.a.y>6&&l.b.x>=-140).length,0,'full-height ladder');
  const core=towers.filter(t=>t.district==='core');
  assert.ok(new Set(core.map(t=>t.plan)).size>=4);
  assert.ok(new Set(core.map(t=>Math.round(t.hx0-t.x0))).size>=2);
  assert.ok(core.every(t=>t.wall.startsWith('city')));
  const routes=w.links.filter(l=>l.type==='walk'||l.type==='skyStairs');
  const transfer=routes.filter(l=>l.fromDistrict==='newtown'&&l.toDistrict==='newtown');
  for(const enclosed of [true,false])assert.ok(transfer.some(l=>l.enclosed===enclosed&&Math.abs(l.a.x-l.b.x)>1.5&&Math.abs(l.a.z-l.b.z)>3));
  assert.ok(transfer.some(l=>l.b.y>20)&&transfer.some(l=>l.a.y<12));
  const inside=(t,p)=>p.x>t.x0&&p.x<t.x1&&p.z>t.z0&&p.z<t.z1;
  for(const t of core){
    const levels=[0,...routes.flatMap(l=>[l.a,l.b]).filter(p=>inside(t,p)).map(p=>Math.round(p.y/t.fh)),t.floors].sort((a,b)=>a-b);
    assert.ok(levels.every((f,i)=>!i||f-levels[i-1]<=5),'isolated floors '+[t.x0,t.z0,levels]);
  }
  const clear=(x,y,z)=>{
    const msg=[x,y,z].join(',');
    assert.ok(Math.abs(w.groundHeight(x,z,y,.29,.45)-y)<.05,'floor '+msg);
    assert.ok(w.ceilingHeight(x,z,y,.29)>y+1.8,'ceiling '+msg);
    const p=new T.Vector3(x,y,z);w.collide(p,new T.Vector3(),.32,1.8,.62);
    assert.ok(Math.hypot(p.x-x,p.z-z)<.001,'blocked '+msg);
  };
  assert.ok(new Set(core.map(t=>t.terraces?.[0]?.span)).size>=3,'terrace footprints');
  for(const t of core){
    assert.ok(t.terraces.length>=2,'common gardens');
    for(const {level,reach} of t.terraces){
      for(let dz=-1.2;dz<reach-.48;dz+=.18)clear(t.x,t.fh*level,t.z1+dz);
    }
  }
  for(const t of towers.filter(t=>t.district!=='old')){
    const stairs=w.links.filter(l=>l.type==='stairs'&&l.a.x>t.x0&&l.a.x<t.x1&&l.a.z>t.z0&&l.a.z<t.z1);
    assert.equal(stairs.length,t.floors);
    for(const l of stairs)for(const p of [l.a,l.b])clear(p.x,p.y,p.z);
    if(t.district==='newtown')for(const f of t.galleryFloors){
      const y=f*t.fh;
      for(let z=t.z0-.96;z<t.z1+1;z+=.2)clear(t.x0-1.05,y,z);
      for(const z of [t.z0-1.05,t.z1+1.05])for(let x=t.x0-1.05;x<t.x1-.5;x+=.2)clear(x,y,z);
    }
  }
  for(const l of routes.filter(l=>l.kind)){
    const n=Math.ceil(l.a.distanceTo(l.b)/.22);
    for(let j=0;j<=n;j++){
      const p=l.a.clone().lerp(l.b,j/n);
      if(l.type==='walk')clear(p.x,p.y,p.z);
    }
  }
  const {nearLink,startRide,advanceRide}=await import('../js/traversal.js');
  const lifts=w.links.filter(l=>l.vertical&&l.b.x>=-140);
  assert.equal(lifts.length,towers.filter(t=>t.district!=='old').length);
  for(const t of towers.filter(t=>t.district!=='old'))assert.ok(lifts.some(l=>inside(t,l.b)&&Math.abs(l.b.y-t.H-.3)<.01));
  for(const link of lifts)for(const reverse of [false,true]){
    const a=reverse?link.b:link.a,b=reverse?link.a:link.b;
    const actor={pos:a.clone(),vel:new T.Vector3()};clear(a.x,a.y,a.z);
    const entry=nearLink(w,a);assert.equal(entry.link,link);startRide(actor,entry);
    for(let i=0;i<600&&actor.ride;i++)advanceRide(actor,1/60,{});
    assert.ok(!actor.ride&&actor.pos.distanceTo(b)<.05);
  }
  w.dispose();
});

test('Neon 2.4 physical districts preserve the legacy square and 300 m core',()=>{
  const layout=MAPS.neon.layout;
  assert.ok(layout,'explicit rectangular world and district footprint');
  assert.deepEqual(layout.bounds,{x0:-400,x1:400,z0:-200,z1:200});
  assert.deepEqual(layout.regions,{
    old:{x0:-300,x1:-140,z0:-80,z1:80},
    newtown:{x0:-140,x1:20,z0:-80,z1:80},
    core:{x0:20,x1:320,z0:-150,z1:150}
  });
  const areas={old:0,newtown:0,core:0};
  for(let x=-400;x<400;x++)for(let z=-200;z<200;z++){
    const d=MAPS.neon.districtAt(x+.5,z+.5);if(d)areas[d]++;
  }
  assert.deepEqual(areas,{old:25600,newtown:25600,core:90000});
  let net=0;
  for(let x=20;x<380;x++)for(let z=-180;z<180;z++)if(MAPS.neon.playableAt(x+.5,z+.5))net++;
  assert.equal(net,300*300);
  assert.equal(areas.newtown,areas.old);
  assert.equal(MAPS.neon.playableAt(-300,110),false);
  assert.equal(MAPS.neon.playableAt(21,179),false);
});

test('Neon 2.2 districts: floors, roofs, connectors, capture points and no mounted guns',async()=>{
  const g=scene(MAPS.neon),w=g.world;MAPS.neon.build(w,g);w.finalize();
  assert.equal(w.posts.length,0);assert.equal(w.def.size,800);
  const {old,newtown,core}=Object.groupBy(w.towers,t=>t.district);
  assert.equal(old.length,14);
  for(const [x,z,f] of [[-15,-34,5],[-62,37,4],[62,23,5],[-37,-63,4],[36,-63,5],[-18,18,4]])
    assert.ok(old.some(t=>t.x===x-220&&t.z===z&&t.floors===f),'lost original '+[x,z]);
  assert.equal(w.tanks.length,2);
  assert.ok(newtown.length===12&&new Set(newtown.map(t=>t.x)).size===4);
  assert.ok(core.length===54&&core.every(t=>t.floors>=25&&t.wall==='cityBlack'));
  assert.ok(Math.max(...core.map(t=>t.floors))>=32);
  for(const t of core){
    const x=(t.x0+t.x1)/2,z=(t.z0+t.z1)/2;
    for(const [a,b] of [[x,t.z1],[x,t.z0],[t.x0,z],[t.x1,z]])assert.ok(w.solidAt(a,t.H+1.31,b,.1),'unguarded '+[a,b]);
  }
  for(const t of w.towers)assert.equal(w.districtAt(t.x,t.z),t.district);
  for(const [x,z] of [[-300,81],[25,165],[370,-175],[381,0],[-381,0],[160,181]]){
    assert.ok(w.solidAt(x,80,z,.2));assert.ok(!w.walkable(...w.cellOf(x,z)));
  }
  const transition=w.links.filter(l=>l.fromDistrict&&l.toDistrict);
  for(const l of transition){
    assert.equal(l.fromDistrict,w.districtAt(l.a.x,l.a.z));assert.equal(l.toDistrict,w.districtAt(l.b.x,l.b.z));
  }
  assert.ok(transition.filter(l=>l.fromDistrict==='old'&&l.toDistrict==='newtown').length>=2);
  assert.ok(transition.filter(l=>l.fromDistrict==='newtown'&&l.toDistrict==='core').length>=4);
  assert.ok(!transition.some(l=>l.fromDistrict==='old'&&l.toDistrict==='core'));
  const upper=w.links.filter(l=>l.type==='walk'&&l.a.y>60);
  assert.ok(upper.length/core.length>300/90,`upper routes per tower: ${upper.length}/${core.length}`);
  assert.ok(new Set(w.skySites.map(p=>p.kind)).size>15);
  for(const site of w.skySites){
    const {x,y,z}=site;
    assert.ok(Math.abs(w.groundHeight(x,z,y,.1,.3)-y)<.03&&w.ceilingHeight(x,z,y,.2)>y+1.8,site.kind);
  }
  // Preserve entry order, both directions and the exact vertical tolerance, including band boundaries.
  const entries=w.links.flatMap(link=>[false,true].map(reverse=>({link,reverse,pos:reverse?link.b:link.a})));
  let probes=0;
  for(const {pos} of entries.filter((_,i)=>i%23===0))for(const dy of [0,.89,-.89]){
    const p=pos.clone();p.y+=dy;
    const near=e=>Math.abs(e.pos.y-p.y)<.9 && e.pos.distanceToSquared(p)<169;
    const got=w.routeEntries(p.y).filter(near),want=entries.filter(near);
    assert.equal(got.length,want.length);
    assert.ok(got.every((e,i)=>e.link===want[i].link&&e.reverse===want[i].reverse));probes++;
  }
  console.log('route entry comparisons',probes);
  const cross=w.links.filter(l=>l.type==='skyStairs');assert.ok(cross.length>=6);
  for(const l of cross){
    assert.ok(Math.abs(Math.abs(l.b.y-l.a.y)-3.3)<.001);
    for(const p of [l.a,l.b])assert.ok(Math.abs(w.groundHeight(p.x,p.z,p.y,.28)-p.y)<.06);
  }
  for(const p of [...w.spawns.A,...w.spawns.B,...w.flagPos]){
    assert.ok(!w.solidAt(p.x,.9,p.z,.36)&&w.groundHeight(p.x,p.z,.2,.35)<.46,'bad spawn '+p.toArray());
    for(const to of w.flagPos)assert.ok(w.findPath(p,to)?.length,'unreachable '+p.toArray()+' -> '+to.toArray());
  }

  const {nearLink,startRide,advanceRide}=await import('../js/traversal.js');
  const faults=[];
  const xyz=p=>p.toArray().map(k=>+k.toFixed(2));
  for(const l of w.links.filter(l=>l.type==='zip')){
    for(const p of [l.a,l.b]){
      const h=w.groundHeight(p.x,p.z,p.y,.35,.62);
      if(Math.abs(h-p.y)>.06)faults.push(['deck',xyz(p),h]);
    }
    for(const reverse of [false,true]){
      const from=reverse?l.b:l.a,to=reverse?l.a:l.b;
      const actor={pos:from.clone(),vel:new T.Vector3()},entry=nearLink(w,from);
      if(entry?.link!==l||entry.reverse!==reverse){faults.push(['wrong cable',xyz(from)]);continue;}
      startRide(actor,entry);
      for(let i=0;i<650&&actor.ride;i++)advanceRide(actor,1/60,{});
      if(actor.ride||actor.pos.distanceTo(to)>.01)faults.push(['ride',xyz(from)]);
    }
    let blocked=false;
    for(let i=1;i<l.path.length&&!blocked;i++){
      const a=l.path[i-1],b=l.path[i],n=Math.ceil(a.distanceTo(b)/.18);
      for(let j=0;j<=n;j++){
        const p=a.clone().lerp(b,j/n),q=p.clone();
        w.collide(q,new T.Vector3(),.35,1.8,.05);
        if(q.distanceToSquared(p)>.00001){faults.push(['collision',xyz(l.a),xyz(l.b),xyz(p)]);blocked=true;break;}
      }
    }
  }
  console.log('zip check',w.links.filter(l=>l.type==='zip').length,JSON.stringify(faults));
  assert.equal(faults.length,0);
  // Check exact hit distances vs the unindexed world from street to rooftop.
  let full=0,filtered=0;
  for(const y of [1.6,18,38,63,74])for(let i=0;i<12;i++){
    const o=new T.Vector3(37,y,-103+i*18),d=new T.Vector3(1,(i%3-1)*.17,.09).normalize();
    w._rayCandidates(o.x,o.z,d.x,d.z,220);full+=w._candCount;
    const hit=w.raycast(o,d,220);filtered+=w._candCount;
    const dest=o.clone().addScaledVector(d,182),blocked=w.lineBlocked(o,dest);
    w._boxIndexOn=false;
    try{
      const exact=w.raycast(o,d,220);
      assert.ok(Math.abs((hit?.t??220)-(exact?.t??220))<1e-5);
      assert.equal(blocked,w.lineBlocked(o,dest));
    }finally{w._boxIndexOn=true;}
  }
  console.log('ray candidates',full,filtered);
  assert.ok(filtered<full*.6);
  assert.ok(w.lights.filter(l=>l.visible).length<=96);
  console.log('Neon districts',old.length,newtown.length,core.length,'boxes',w.boxes.length,'routes',cross.length);
  w.dispose();
});

test('Neon: diagonal decks close both jambs and all long cables bend across intermediate roofs',()=>{
  const g=scene(MAPS.neon),w=g.world;MAPS.neon.build(w,g);w.finalize();
  let count=0,missing=0;
  for(const l of w.links.filter(l=>l.kind&&l.type==='walk')){
    const delta=l.b.clone().sub(l.a),x=Math.abs(delta.x)>Math.abs(delta.z);
    if(Math.min(Math.abs(delta.x),Math.abs(delta.z))<1.4)continue;
    count++;
    for(const end of [l.a,l.b])for(const off of [-.73,.73])for(let i=0;i<=20;i++){
      const p=end.clone().addScaledVector(delta,(end===l.a?1:-1)*(.98+i*.04)/delta.length());
      p[x?'z':'x']+=off;
      if(Math.abs(w.groundHeight(p.x,p.z,p.y,.005,.05)-p.y)>.04)missing++;
    }
  }
  assert.equal(missing,0,'holes near oblique landings');assert.ok(count>80);
  const express=w.ziplines.filter(l=>l.fromDistrict==='newtown'&&l.toDistrict==='newtown'&&l.express&&l.a.distanceTo(l.b)>110);
  assert.equal(express.length,4);let through=0;
  for(const l of express){
    assert.ok(l.speed>=34);
    assert.ok(Math.max(...l.path.map(p=>p.y))-Math.min(...l.path.map(p=>p.y))<2.2);
    assert.ok(Math.abs(l.path[l.path.length>>1].z-l.a.z)>3);
    if(w.towers.filter(t=>l.path.some(p=>p.x>t.x0+1&&p.x<t.x1-1&&p.z>t.z0+1&&p.z<t.z1-1&&p.y>t.H)&&t.x0>l.a.x&&t.x1<l.b.x).length===2)through++;
  }
  assert.equal(through,2); // two centre lines cross the open court
  console.log({diagonals:count,missing,express:express.length});w.dispose();
});

test('Neon: normal respawns use supported roofs and streets; cabins actually carry the player',async()=>{
  const {MPMatch}=await import('../js/mp.js');
  const {nearLink,startRide,advanceRide}=await import('../js/traversal.js');
  const g=scene(MAPS.neon),w=g.world;MAPS.neon.build(w,g);w.finalize();g.entities=[];
  const mode=new MPMatch(g,{mode:'tdm'});let high=0;
  const zones=new Set();
  for(let i=0;i<90;i++){
    const {pos:p}=mode.respawnPoint('A');zones.add(w.districtAt(p.x,p.z));
    assert.ok(!w.solidAt(p.x,p.y+.85,p.z,.39));
    assert.ok(Math.abs(w.groundHeight(p.x,p.z,p.y,.35,.42)-p.y)<.04);
    if(p.y>1){assert.ok(w.towers.some(t=>Math.abs(t.H+.3-p.y)<.02));high++;}else assert.ok(!w.indoorRects.some(t=>p.x>t.x0&&p.x<t.x1&&p.z>t.z0&&p.z<t.z1));
  }
  assert.ok(high>=45&&high<90,'rooftop respawns: '+high);assert.equal(zones.size,3);
  assert.ok(w.elevators.length>=90);
  const e=w.elevators[0];assert.ok(e.stops.length>=5&&e.car.parent);
  for(const reverse of [false,true]){
    const actor={pos:e.stops[reverse?e.stops.length-1:0].clone(),vel:new V()};
    const entry=nearLink(w,actor.pos);assert.equal(entry.link.type,'elevator');startRide(actor,entry);
    for(let i=0;i<750&&actor.ride;i++){
      advanceRide(actor,1/60,{});
      if(i===180){assert.ok(actor.pos.y>10&&actor.pos.y<e.stops.at(-1).y-10);assert.ok(Math.abs(actor.pos.y-e.car.position.y)<.01);}
    }
    assert.ok(!actor.ride&&actor.pos.distanceTo(reverse?e.stops[0]:e.stops.at(-1))<.04);
  }
  for(const shaft of w.elevators)for(const p of shaft.stops){
    const q=p.clone();w.collide(q,new V(),.34,1.8,.42);
    assert.ok(p.distanceTo(q)<.01,'blocked elevator lobby '+p.toArray());
  }
  const rider={pos:e.stops[0].clone(),vel:new V()};startRide(rider,nearLink(w,rider.pos));
  let gate=false;
  for(let i=0;i<300&&rider.ride;i++){
    advanceRide(rider,1/60,{interactPressed:i===50});
    if(i===14)gate=!w.solidAt(rider.pos.x,.75,e.stops[0].z-1.26,.08);
  }
  assert.ok(gate,'safety panel withdraws while boarding');
  assert.ok(!rider.ride&&rider.pos.distanceTo(e.stops[1])<.01);
  const l=w.ziplines.find(l=>l.express),drift=[];
  for(const right of [true,false]){
    const a={pos:l.a.clone(),vel:new V(),yaw:0};startRide(a,nearLink(w,a.pos));
    for(let i=0;i<112;i++)advanceRide(a,1/60,{});
    advanceRide(a,1/60,{jumpPressed:true,right,left:!right});
    assert.ok(!a.ride&&!a.onGround);drift.push(a.vel.x);
  }
  assert.ok(drift[0]>0&&drift[1]<0);
  console.log({high,elevators:w.elevators.length,drift});w.dispose();
});

test('Neon 2.3 residences, public space and continuous transit',async()=>{
  const {nearLink,startRide,advanceRide}=await import('../js/traversal.js');
  const g=scene(MAPS.neon),w=g.world;MAPS.neon.build(w,g);w.finalize();
  const core=w.towers.filter(t=>t.district==='core');
  const belt=w.towers.filter(t=>t.district==='newtown');
  assert.ok(new Set(belt.map(t=>t.galleryFloors.join(','))).size>=4,'stagger the open galleries');
  assert.ok(w.towers.filter(t=>t.district==='old').every(t=>t.floors<=5));
  const {data,width}=w.streetMap.image;
  const wetness=(x,z)=>data[4*(Math.floor((.5-z/w.streetScale)*width)*width+Math.floor((.5+x/w.streetScale)*width))+1];
  for(const t of [...core,...belt])assert.equal(wetness(t.x,t.z),255,'dry interior');
  assert.ok(wetness(200,46)<200,'roads retain their wet mask');
  for(const l of w.ziplines.filter(l=>l.express))for(const r of l.relays)for(const reverse of [false,true]){
    const actor={pos:r.pad.clone(),vel:new V()};
    startRide(actor,{...nearLink(w,r.pad),reverse});
    for(let i=0;i<660&&actor.ride;i++)advanceRide(actor,1/60,{});
    assert.ok(!actor.ride&&actor.pos.distanceTo(reverse?l.a:l.b)<.01,'pass every subsequent relay');
  }
  assert.equal(w.plazas?.length,3,'three civic squares');
  for(const p of w.plazas)assert.ok(core.every(t=>Math.abs(t.x-p.x)>t.width/2+p.r||Math.abs(t.z-p.z)>t.depth/2+p.r));
  assert.ok(w.playgrounds.length && w.playgrounds.every(p=>w.districtAt(p.x,p.z)==='newtown'));
  assert.ok(w.outerBlocks>120 && new Set(core.map(t=>t.shape)).size>=3);
  assert.ok(new Set(w.skySites.map(p=>Math.round(p.y/3.3))).size>=27);
  assert.equal(w.elevators.length,core.length*2);
  for(const t of core){
    assert.equal(t.flats.length,4);assert.equal(t.liftXs.length,2);
    for(const {x,z} of t.flats){
      const door=w.panels.find(p=>p.door&&p.x===x&&p.z===z&&Math.abs(p.y-t.fh-1.19)<.01);
      assert.ok(door&&w.solidAt(x,t.fh+.95,z,.35),'closed flat');
      w.alterPanel(door,0,true);assert.ok(!w.solidAt(x,t.fh+.95,z,.35),'open flat entrance');
    }
  }
  for(const e of w.elevators){
    assert.equal(e.stops.length,e.levels.at(-1)+1);
    for(const p of e.stops)assert.ok(!w.solidAt(p.x,p.y+.9,p.z,.35),'lift landing');
  }
  const e=w.elevators[0];
  for(const dir of [1,-1]){
    const actor={pos:e.stops[10].clone(),vel:new V()};
    startRide(actor,{...nearLink(w,actor.pos),reverse:dir<0});
    for(let i=0;i<400&&actor.ride?.phase!=='move';i++)advanceRide(actor,1/60,{});
    for(let i=0;i<5;i++)advanceRide(actor,1/60,{});
    const display=actor.ride.floor;
    advanceRide(actor,1/60,{interactPressed:true});
    for(let i=0;i<60&&actor.ride;i++)advanceRide(actor,1/60,{});
    assert.ok(!actor.ride&&actor.pos.distanceTo(e.stops[display])<.01,'exit on displayed floor');
  }
  const relays=w.ziplines.filter(l=>l.express).flatMap(l=>l.relays);
  assert.equal(relays.filter(r=>r.pad.x<20).length,4);assert.ok(relays.filter(r=>r.pad.x>20).length>=16);
  for(const r of relays){assert.equal(nearLink(w,r.pad)?.relay,r);assert.ok(!w.solidAt(r.pad.x,r.pad.y+.85,r.pad.z,.35));}
  console.log({towers:w.towers.length,core:core.length,lifts:w.elevators.length,relays:relays.length,outer:w.outerBlocks,streets:w.skySites.length});
  w.dispose();
});

test('2.3.1 city surfaces are independent, warm and large-format',()=>{
  const used=new Set(['brick','brickDark','plaster','tiles','concrete','sidewalk','wood'].map(k=>mat(k).map));
  for(const k of ['cityTile','cityPlaster','cityPaving','cityOak'])assert.ok(!used.has(mat(k).map),k+' inherited weathered texture');
  const m=mat('cityTile'),{width:n,data}=m.map.image;
  const seams=(dx,dy)=>{let count=0,inside=false;for(let i=0;i<n;i++){
    const x=dx?i:Math.floor(n*.23),y=dy?i:Math.floor(n*.13);
    const gap=data[(x+y*n)*4]<180;if(gap&&!inside)count++;inside=gap;
  }return count};
  assert.deepEqual([m.userData.texScale,seams(1,0),seams(0,1)],[2.4,2,4]);
  const w=scene(MAPS.neon).world;
  w.tower(0,0,22,20,3,'cityBlack',{unitCore:true,roofStairs:true,floorMat:'cityTile'});
  const stairs=[...w.cityPages.values()].flatMap(page=>{
    const out=[];for(let i=0;i<page.solid.length;i+=8)if(page.solid[i+3]===1.8&&page.solid[i+5]<.5)out.push(page.m);return out;
  });
  assert.ok(stairs.length===34&&stairs.every(m=>m===mat('cityPlaster')));
  w.dispose();
});

test('2.3.1 operator rigs have independent colours, silhouettes and spring motion',()=>{
  const build=(model,tint)=>createSoldierModel('ally','m4',{},'none',{model,tint,helmet:'standard',vest:'standard'});
  const base=build('standard','#257ada'),cat=build('cat','#ff7b50'),grub=build('grub','#eed088');
  assert.equal(base.costume?.cloth.color.getHexString(),'257ada');
  assert.equal(cat.costume.cloth.color.getHexString(),'ff7b50');
  assert.notEqual(base.costume.cloth,cat.costume.cloth);
  assert.ok(cat.costume.ears.length===2&&cat.costume.tail.length>=5);
  const sample=p=>{p.root.updateMatrixWorld(true);return p.neck.getWorldPosition(new V()).toArray()};
  const y=[];for(let i=0;i<100;i++){
    const state={air:i>=10&&i<43,phase:i/18,speed:0};
    for(const p of [base,cat,grub])animateSoldier(p,state,1/60);
    assert.deepEqual(sample(cat),sample(base));assert.deepEqual(sample(grub),sample(base));
    y.push(grub.costume.rings.at(-1).position.y);
  }
  assert.ok(Math.max(...y.slice(10,43))-Math.min(...y.slice(10,43))>.09);
  assert.ok(Math.min(...y.slice(43,56))<y.at(-1)-.08&&Math.abs(y[0]-y.at(-1))<.025);
  for(const id of ['scout','guard'])assert.ok(build(id).root.getObjectByName(id));
});

test('2.4.1 modern districts and Dune share no scenery materials or texture layers',()=>{
  function collect(id){
    const g=scene(id==='neon'?{...MAPS[id],areas:6}:MAPS[id]),w=g.world,materials=new Set(),textures=new Set();
    w.def.build(w,g);w.finalize();
    function visit(m){
      if(!m||materials.has(m))return;
      materials.add(m);
      for(const t of Object.values(m))if(t?.isTexture)textures.add(t);
    }
    w.root.traverse(n=>Array.isArray(n.material)?n.material.forEach(visit):visit(n.material));
    for(const p of w.cityMeshes||[])visit(p.m);
    w.dispose();return {materials,textures};
  }
  const dune=collect('dune'),neon=collect('neon');
  for(const key of ['materials','textures']){
    assert.ok(dune[key].size>5&&neon[key].size>5);
    assert.equal([...neon[key]].filter(m=>dune[key].has(m)).length,0,key+' from the desert map');
  }
});

test('2.4 street cells: cull out-of-view geometry, restore on turn and keep ray blockers',async()=>{
  const {flushCity,cityTier,viewCity}=await import('../js/cityBatch.js');
  const g=scene(MAPS.neon),w=g.world,cam=g.camera;
  for(const z of [-50,50])for(let y=0;y<60;y+=3)w.box(0,y,z,5,2,.3,'cityPlaster');
  flushCity(w);cityTier(w,'flat');cam.position.set(0,1,0);
  const count=()=>w.cityMeshes.reduce((n,p)=>n+(p.mesh.visible?p.mesh.count:0),0);
  const total=count();viewCity?.(w,cam,qualityOf('lite'));
  assert.ok(count()>0&&count()<total*.5,`unfiltered ${count()}/${total}`);
  for(const dir of [-1,1]){
    cam.lookAt(0,1,dir*50);viewCity(w,cam,qualityOf('lite'));
    assert.ok(w.cityMeshes.some(p=>p.mesh.visible&&p.mesh.count&&p.mesh.instanceMatrix.array[14]*dir>0));
    assert.equal(w.lineBlocked(cam.position,new T.Vector3(0,1,dir*55)),true);
  }
});

test('2.4 dense layers: exact blockers and local cylinder candidates despite moving gates',()=>{
  const w=scene(MAPS.neon).world;
  for(let i=0;i<36;i++)w.box(1,i*3,0,1,2,12,'cityPlaster');
  const gate=w.box(-2,0,0,1,1.18,1,'cityPlaster');
  const shot=(x,y,z,u,v,h)=>w.lineBlocked(new T.Vector3(x,y,z),new T.Vector3(u,v,h));
  const probes=Array.from({length:91},(_,i)=>[-6,i*.98,3,7,i*1.12,-3]);
  const expected=probes.map(a=>shot(...a));w._boxIndexOn=true;w._buildBoxIndex();
  assert.deepEqual(probes.map(a=>shot(...a)),expected);
  assert.ok(shot(-3,1,0,-1,1,0));gate.y1=.01;assert.ok(!shot(-3,1,0,-1,1,0));
  assert.ok(w.solidAt(1,91,0));assert.ok(w._candCount<8,`all floors: ${w._candCount}`);
});

test('2.4 districts: six continuous builds, physical borders, local objectives, no station',async()=>{
  const {regionsFor}=await import('../js/neonLayout.js');
  const c=MAPS.neon.layout.regions.core;assert.deepEqual([c.x1-c.x0,c.z1-c.z0],[300,300]);
  assert.throws(()=>regionsFor(5));
  for(const [mask,ids] of [[1,['old']],[2,['newtown']],[3,['old','newtown']],[4,['core']],[6,['newtown','core']],[7,['old','newtown','core']]]){
    assert.deepEqual(regionsFor(mask),ids);
    const g=scene({...MAPS.neon,areas:mask}),w=g.world;w.def.build(w,g);
    assert.deepEqual([...new Set(w.towers.map(t=>t.district))].sort(),[...ids].sort());
    assert.ok(w.towers.every(t=>w.districtAt(t.x,t.z)===t.district));
    for(const p of [...w.flagPos,...w.spawns.A,...w.spawns.B])assert.ok(ids.includes(w.districtAt(p.x,p.z)));
    for(const [id,x]of [['old',-300],['newtown',-100],['core',170]])if(!ids.includes(id))assert.ok(w.solidAt(x,85,0));
    assert.ok(!w.posts.length&&w.flagPos.length===3);
    if(mask&4)assert.ok(w.links.some(l=>l.type==='zip'&&l.fromDistrict==='core'&&Math.abs(l.a.z-l.b.z)>60));
    console.log('area',mask,w.towers.length,w.links.length,w.outerBlocks);
    w.dispose();
  }
});

test('2.4.1 interior cells and original weather',async()=>{
  const {flushCity,cityTier,viewCity}=await import('../js/cityBatch.js');
  const g=scene(MAPS.neon),w=g.world,c=g.camera;
  for(const z of [-10,-146]){w.box(0,0,z,5,3,.2,'cityPlaster');w.box(0,0,z+1,2,.7,1,'cityOak',{inside:true});}
  flushCity(w);cityTier(w,'flat');c.position.set(0,1,0);viewCity(w,c,qualityOf('lite'));
  const count=()=>w.cityMeshes.reduce((n,p)=>n+p.mesh.count,0);
  assert.equal(count(),3);assert.ok(w.solidAt(0,.4,-145));
  c.position.z=-133;viewCity(w,c,qualityOf('lite'));assert.equal(count(),2);
  assert.deepEqual(Object.values(MAPS).filter(m=>m.env.sky==='night').map(m=>m.id).sort(),['kaldash','neon']);
  assert.equal(MAPS.neon.env.exposure,1.16);
  const town=scene(MAPS.dune).world;town.finalize();assert.equal(town.signCount||0,0);town.dispose();
});

test('2.4 panels: real door collision, projectile damage and timed prop rebuild',async()=>{
  const g=scene(MAPS.neon),w=g.world;
  const p=new T.Vector3(2,1,0),v=new T.Vector3(0,0,-1);
  w.windows.push({x:-2,z:-1,nx:0,nz:1,y0:1,y1:2.69,width:1.5});
  w.flatEntries=[{x:2,y:0,z:-1},{x:6,y:0,z:-1},{x:10,y:0,z:-1}];
  w.barrel(15,0);w.car(22,0);w.tank(33,0,2,4);w.finalize();
  const d=w.raycast(p,v,2)?.box?.panel;assert.ok(d,'flat unguarded');assert.equal(new Set(w.panels.filter(x=>x.door).map(x=>x.kind)).size,3);
  w.alterPanel(d,0,true);assert.ok(!w.raycast(p,v,2));assert.ok(!w.solidAt(2,1,-1));
  const glass=w.raycast(new T.Vector3(-2,1.5,0),v,2)?.box?.panel;assert.ok(glass&&!glass.door);
  w.alterPanel(glass,35);assert.ok(glass.broken);
  w.alterPanel(w.panels[1],250);assert.ok(w.panels[1].broken);
  for(const prop of w.props)w.breakProp(prop,{netVis:true});w.breakTank(w.tanks[0],{netVis:true});
  w.tickRepair(119.9);assert.ok(glass.broken&&!w.props[0].alive);w.tickRepair(.11);
  assert.ok(w.props.every(p=>p.alive&&p.hp===p.maxHp&&p.cols.every(c=>w.boxes.includes(c))));
  assert.ok(w.tanks[0].alive&&!glass.broken&&w.raycast(p,v,2));
});

test('2.4 panel streaming: exclude obstructed windows, keep distant collision, restore in view',async()=>{
 const g=scene(MAPS.neon),w=g.world,c=g.camera;
 const {viewCity}=await import('../js/cityBatch.js');
 w.box(0,0,-2.25,.18,3,.55,'cityPlaster');
 w.windows.push({x:0,z:-1,nx:0,nz:1,y0:1,y1:2.68,width:2});
 w.flatEntries=[{x:0,y:0,z:-7},{x:0,y:0,z:150}];w.finalize();
 assert.equal(w.windows.length,0);c.position.set(0,1,0);viewCity(w,c,qualityOf('lite'));
 assert.equal(w.panels[1].mesh.count,0);assert.ok(w.solidAt(0,1,150));
 c.position.z=155;viewCity(w,c,qualityOf('lite'));assert.equal(w.panels[1].mesh.count,1);
});

test('2.4.1 legacy lanes: retain brick, metal and sunset signs, no modern panes or stalls',()=>{
  const g=scene({...MAPS.neon,areas:1}),w=g.world;w.def.build(w,g);
  assert.equal(w.towers.length,14);assert.equal(Math.max(...w.towers.map(t=>t.floors)),5);
  const sources=new Set([...w.cityPages.values()].map(p=>p.m));
  for(const k of ['brick','brickDark','sidewalk'])assert.ok(sources.has(mat(k)),k);
  assert.equal(w.tanks[0].group.children[0].material,mat('metal'));
  w.finalize();assert.equal(w.panels.length,0);assert.ok(w.skyRing);w.dispose();
});

test('2.4.1 sky courts, through road and outdoor pools',()=>{
  const g=scene(MAPS.neon),w=g.world;w.def.build(w,g);
  const belt=w.towers.filter(t=>t.district==='newtown');
  assert.equal(new Set(belt.map(t=>t.x)).size,4);
  assert.ok(w.skyCourts.some(t=>t.district==='core')&&w.skyCourts.some(t=>t.district==='newtown'));
  w.finalize();
  for(let x=-140;x<122;x++)assert.ok(!w.solidAt(x,1.25,0,.45),`blocked road at ${x}`);
  for(const p of w.skyCourts){
    assert.equal(p.paths.length,4);
    for(const l of p.paths)for(let j=0;j<=40;j++){
      const a=l.a.clone().lerp(l.b,j/40);
      assert.ok(Math.abs(w.groundHeight(a.x,a.z,a.y+.15,.25)-a.y)<.06&& !w.solidAt(a.x,a.y+1,a.z,.3),JSON.stringify(a));
    }
  }
  for(const id of w.regions){
    assert.ok(w.cityStarts[id].length&&w.streetStarts[id].length);
    assert.ok(w.cityStarts[id].every(p=>w.towers.some(t=>t.district===id&&Math.abs(p.y-t.H-.3)<.02&&p.x>t.x0&&p.x<t.x1&&p.z>t.z0&&p.z<t.z1)));
    assert.ok(w.streetStarts[id].every(p=>!w.indoorRects.some(t=>p.x>=t.x0&&p.x<=t.x1&&p.z>=t.z0&&p.z<=t.z1)));
  }
  console.log('pools',w.regions.map(id=>[id,w.cityStarts[id].length,w.streetStarts[id].length]));w.dispose();
});

test('2.4.1 glass: no singular transform when opened, public panes shatter, reset restores both',()=>{
  const g=scene(MAPS.neon),w=g.world;
  w.flatEntries=[0,3,6].map(x=>({x,y:0,z:0}));w.plazaGlass=[[10,1.4,0,6,2.8,.09]];w.finalize();
  const door=w.panels[2],m=new T.Matrix4();w.alterPanel(door,0,true);w.tickRepair(.42);
  door.mesh.getMatrixAt(door.index,m);assert.ok(m.determinant()>0);assert.ok(m.elements[13]<-100);
  const pane=w.raycast(new T.Vector3(10,1,1),new T.Vector3(0,0,-1),2).box.panel;
  assert.ok(!pane.door);w.alterPanel(pane,32);assert.ok(!w.solidAt(10,1,0));
  w.tickRepair(120);assert.ok(w.solidAt(10,1,0)&&w.solidAt(6,1,0));w.dispose();
});

test('2.4.1 glide and close lateral vault without recentering',async()=>{
  const {Player}=await import('../js/player.js');
  const g=scene(MAPS.neon),w=g.world;
  const a={x:0,z:0,nz:1,nx:0,width:1.8,y0:1,y1:2.69};w.windows.push(a);
  assert.ok(w.findVaultWindow(new T.Vector3(.69,0,.5),0));
  assert.ok(w.findVaultWindow(new T.Vector3(.45,1.61,2.23),0,true));
  assert.equal(w.findVaultWindow(new T.Vector3(0,0,-1),Math.PI,true),null);
  assert.equal(w.findVaultWindow(new T.Vector3(0,0,3.8),0,true),null);
  const p=Object.assign(Object.create(Player.prototype),{game:g,yaw:.13,onGround:true,pos:new T.Vector3(.3,0,.6),vel:new T.Vector3(0,0,-4),
    ws:{update(){}},updateAvatar(){},updateCamera(){},curEye(){return 1.7;}});g.audio={whoosh(){}};
  assert.ok(p.tryVault());const z=p.pos.z;
  p.updateVault(.016);assert.ok(p.pos.z<z);for(let i=0;i<54&&p.vault;i++)p.updateVault(.016);
  assert.equal(p.yaw,.13);assert.ok(!p.vault&&p.vel.z<0);w.dispose();
});
test('2.4.1 target collision follows live plate and releases after teardown',async()=>{
  const {TrainingRange}=await import('../js/training.js');const g=scene(MAPS.range),w=g.world;g.entities=[];
  const range={game:g,targets:[],speedMul:1,plateMat:mat('steel')};
  const t=TrainingRange.prototype.addTarget.call(range,{from:new T.Vector3(2,0,1),to:new T.Vector3(6,0,1),phase:0});
  const contact=x=>{const p=new T.Vector3(x,0,1.21);w.collide(p,new T.Vector3(0,0,-1),.36,1.8);return p.z>1.35;};
  assert.ok(contact(2));t.t=.95;t.update(.01);assert.ok(!contact(2)&&contact(t.pos.x));t.dispose();assert.ok(!contact(t.pos.x));w.dispose();
});

test('2.4.1 reflex optics have independent lens geometry, no painted centre reticle',async()=>{
  const {buildGun}=await import('../js/gunmodel.js');const shapes=new Set();
  for(const optic of ['OPT-01','OPT-02','OPT-03','OPT-04','OPT-05','reddot','holo']){
    const info=buildGun('mp5',{optic});assert.ok(info.lens,optic);
    info.group.traverse(o=>assert.notEqual(o.material===mat('reticle'),true,optic));
    const {width,height}=info.lens.geometry.parameters;
    if(optic.startsWith('OPT'))shapes.add(width+'/'+height);
    assert.ok(height/(info.sight.z-info.lens.position.z)<.2,optic);
  }
  assert.equal(shapes.size,5);
});

test('2.4.1 facade signs carry backing, clear landing cuts and separate cable controls',()=>{
  const g=scene(MAPS.neon),w=g.world;w.def.build(w,g);w.finalize();
  const pads=w.ziplines.flatMap(l=>[l.a,l.b,...(l.relays||[]).map(r=>r.pad)]);
  const near=[];pads.forEach((p,i)=>{for(const q of pads.slice(i+1))if(p.distanceTo(q)<3.31)near.push([p.toArray(),q.toArray()]);});
  assert.deepEqual(near,[]);
  for(const l of w.links.filter(l=>l.type==='ladder')){
    const x=l.a.x-l.nx*.9,z=l.a.z-l.nz*.9;
    assert.ok(!w.doorways.some(d=>x>d.x0-.72&&x<d.x1+.72&&z>d.z0-.72&&z<d.z1+.72),JSON.stringify(l.a));
    assert.ok(!w.windows.some(a=>Math.abs(x-a.x)<(a.nx?.36:1.34)&&Math.abs(z-a.z)<(a.nz?.36:1.34)),JSON.stringify(l.a));
  }
  assert.ok(w.signMounts?.length>=2*w.towers.filter(t=>t.district!=='old').length);
  for(const {t,side,y,h,x,len} of w.signMounts){
    assert.ok(x-len/2>t.x0&&x+len/2<t.x1);
    assert.ok(y-h/2>2.5&&y+h/2<t.H);
    assert.ok(!t.galleryFloors.includes(Math.floor(y/t.fh)+1));
  }
  w.dispose();
});

test('2.4.1 skyline budgets preserve cover and expose cinema detail on tier switch',async()=>{
  const {viewCity,cityTier}=await import('../js/cityBatch.js');
  const g=scene({...MAPS.neon,areas:2}),w=g.world;w.def.build(w,g);w.finalize();
  const camera=g.camera;camera.position.set(-105,2.25,3);camera.lookAt(-15,18,-5);camera.updateProjectionMatrix();
  const boxes=w.boxes.length,counts=[];for(const id of ['lite','medium','high','cinema','lite']){
    const q=qualityOf(id);cityTier(w,q.surface);viewCity(w,camera,q);
    counts.push(w.cityMeshes.reduce((n,p)=>n+p.mesh.count,0));assert.equal(w.boxes.length,boxes);
  }
  console.log('visible instances',counts);assert.equal(counts[0],counts.at(-1));assert.ok(counts[0]<10500,'clear budget');
  assert.ok(w.cityCells.some(c=>c.cinema),'cinema cladding not present');
  assert.ok(counts[0]<counts[1]&&counts[1]<counts[2]&&counts[2]<counts[3]);w.dispose();
});

test('2.4.1 fog skips distant vehicle groups and rigs, but never revives destroyed props',async()=>{
  const {viewActors}=await import('../js/cityBatch.js');
  const camera=new T.PerspectiveCamera(78,1.8,.05,900),group=new T.Group(),root=new T.Group();
  const game={camera,quality:qualityOf('lite'),bots:[{pos:new T.Vector3(0,0,-300),model:{root}}],
    world:{scene:{fog:new T.FogExp2(0,.0145)},props:[{group,x:0,z:-300,kind:'barrel',r:1,alive:true}]}};
  viewActors(game);assert.ok(!group.visible&&!root.visible);
  camera.position.z=-290;viewActors(game);assert.ok(group.visible&&root.visible);
  game.world.props[0].alive=false;group.visible=false;viewActors(game);assert.equal(group.visible,false);
  game.world.props[0].kind='truck';viewActors(game);assert.equal(group.visible,true);
});

test('2.4.1 cinema facade uses outward LED enamel, with no glow leaking into high or interior-only surfaces',async()=>{
  const {viewCity,cityTier,flushCity}=await import('../js/cityBatch.js');
  const g=scene(MAPS.neon),w=g.world;
  w.box(0,0,-8,4,3,.3,'cityPlaster',{facade:{axis:2,color:new T.Color(.1,.3,.5)}});
  w.box(0,0,-6,3,.4,.5,'cityOak',{inside:true});flushCity(w);
  const keys=[];
  for(const id of ['high','cinema','high']){
    const q=qualityOf(id);cityTier(w,q.surface);viewCity(w,g.camera,q);
    const wall=w.cityMeshes.find(p=>p.m.userData.paintInside).mesh.material;
    keys.push(wall.customProgramCacheKey());
    const shader={...T.ShaderLib.standard,uniforms:{}};wall.onBeforeCompile(shader,g.renderer);
    assert.equal(shader.fragmentShader.includes('vCityBand'),id==='cinema');
    assert.ok(!w.cityMeshes.find(p=>p.m===mat('cityOak')).mesh.material.userData.cityBand);
  }
  assert.notEqual(keys[0],keys[1]);assert.equal(keys[0],keys[2]);w.dispose();
});

test('2.4.1 clear traffic keeps paint, wreck collision and barrel repair with shared draws',async()=>{
  const {viewActors}=await import('../js/cityBatch.js');
  const g=scene(MAPS.neon),w=g.world;g.bots=[];g.quality=qualityOf('lite');
  w.car(-4,-25,0,0xa22d2d);w.car(4,-25,.7,0x2d53a2);w.barrel(0,-14);w.barrel(2,-14);
  w.finalize();
  const [a,b,p]=w.props,src=a.group.children.map(o=>o.material);w.scene.fog=new T.FogExp2(0,.0145);
  viewActors(g);assert.ok(w.traffic?.length);
  const count=()=>w.traffic.reduce((n,t)=>n+t.mesh.count,0);
  assert.equal(count(),w.props.reduce((n,p)=>n+p.group.children.length,0));
  const paint=w.traffic.find(t=>t.mesh.instanceColor?.count===2&&t.mesh.instanceColor.array[0]!==t.mesh.instanceColor.array[3]);
  assert.ok(paint);assert.ok(!a.group.visible&&!b.group.visible);
  const n=count();w.breakProp(a);w.breakProp(p);viewActors(g);
  assert.equal(count(),n-a.group.children.length-p.group.children.length);
  assert.ok(a.group.visible&&!p.group.visible&&w.boxes.includes(a.cols[0])&&!w.boxes.includes(p.cols[0]));
  w.tickRepair(121);viewActors(g);assert.equal(count(),n);assert.ok(!a.group.visible&&!p.group.visible);
  g.quality=qualityOf('high');viewActors(g);assert.ok(w.traffic.every(t=>!t.mesh.visible));
  assert.ok(a.group.visible&&b.group.visible&&p.group.visible);assert.deepEqual(a.group.children.map(o=>o.material),src);
  w.dispose();
});

test('2.4.1 crossing layer boundaries does not re-scan a tower for every grounded actor',()=>{
  const w=scene(MAPS.neon).world;
  for(let i=0;i<64;i++)w.box(1,i*3,1,1,1,1,'cityPlaster');
  w._boxIndexOn=true;w._buildBoxIndex();
  assert.equal(w.groundHeight(1,1,6,.35),4);
  const ids=[];for(const b of w.boxes){let y=b.y0;Object.defineProperty(b,'y0',{get(){ids.push(y);return y;}});}
  assert.equal(w.groundHeight(1,1,6,.35),4);assert.ok(ids.length<16,`upper slabs read ${ids.length}`);
  w.dispose();
});
