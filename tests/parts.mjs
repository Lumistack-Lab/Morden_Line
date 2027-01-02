// 在仓库根目录执行 node --test tests/parts.mjs；不启动游戏或浏览器。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/data.js';
const { WEAPONS, PRIMARY_ORDER, SECONDARY_ORDER, ATTACHMENTS, SLOT_NAMES, findAttachment,
  attachmentAllowed, kitReason, normalizeKit, computeStats, statBars } = D;
const all = Object.values(WEAPONS);
const report = all.filter(w => !w.legacy);
const optics = new Set(['iron','reddot','holo','acog','sniper','thermal']);
const refs = groups => Object.entries(groups).flatMap(([family,n]) =>
  Array.from({length:n}, (_,i) => family + '-' + String(i+1).padStart(2,'0')));
const mainRefs = refs({AR:20, SMG:16, BR:8, DMR:4, SG:10, SR:10, HW:6, MG:6, PI:20});

test('主表逐号、旧档键、主副武器可选性和基础 kg', () => {
  assert.equal(report.length, 100);
  assert.deepEqual(report.map(w => w.ref).sort(), mainRefs.slice().sort());
  const saved = 'm4 ak ak74 m16 hk416 scarl aug famas tar21 qbz95 qbz191 g36c mp5 mp7 mp9 p90 ump vector bison qcw05 fal g3 m14 scar svd m110 hk417 qbu88 m870 m590 benelli saiga ksg l115 m82 m200 m24 psg1 m249 m240 pkm mg3 g17 g18 m1911 m9 eagle revolver rpg law qbz03 qbb95 qsz92 sks awp carbine rush orbit'.split(' ');
  for (const [i,id] of saved.entries()) assert.equal(WEAPONS[id]?.ref, 'AR-04 AR-01 AR-02 AR-03 AR-05 AR-06 AR-08 AR-09 AR-10 AR-13 AR-14 AR-15 SMG-01 SMG-02 SMG-03 SMG-04 SMG-05 SMG-06 SMG-11 SMG-15 BR-01 BR-02 BR-03 BR-04 DMR-01 DMR-02 DMR-03 DMR-04 SG-01 SG-02 SG-03 SG-07 SG-09 SR-01 SR-02 SR-03 SR-07 SR-10 MG-01 MG-02 MG-03 MG-04 PI-01 PI-02 PI-03 PI-04 PI-10 PI-17 HW-01 HW-02 X-01 X-02 X-03 X-04 X-05 X-06 X-07 X-08'.split(' ')[i], id);
  assert.equal(all.length, 108);
  assert.equal(WEAPONS.awp.legacy, true);
  assert.deepEqual([...PRIMARY_ORDER, ...SECONDARY_ORDER].sort(), Object.keys(WEAPONS).sort());
  for (const w of all) {
    assert.ok((w.slot === 'primary' ? PRIMARY_ORDER : SECONDARY_ORDER).includes(w.id));
    assert.ok(w.weight > 0 && Number.isFinite(w.weight), w.id);
    const s = computeStats(w.id);
    assert.equal(s.weight, w.weight);
    assert.ok(optics.has(s.optic) && s.zoom > 0);
    assert.ok(s.mag > 0 && s.reserve >= 0 && s.ads > 0 && s.reload > 0);
    assert.ok(Object.values(statBars(s)).every(Number.isFinite));
  }
});

import * as THREE from 'three';
import { buildGun, buildArms } from '../js/gunmodel.js';
globalThis.window ??= {};
// 只替代二维画布写入；材质、贴图生成、Three.js 几何和低模合并均执行仓库代码。
import { initTextures } from '../js/materials.js';
import { setTextureSize } from '../js/textures.js';
globalThis.ImageData ??= class {};
globalThis.document ??= {createElement:() => ({getContext:() => ({putImageData(){}})})};
setTextureSize(16);
await initTextures();

test('换弹：左手引用覆盖后十个子节点，保留前十个右手节点和局部坐标', () => {
  const g = buildArms(buildGun('m4'), new THREE.MeshStandardMaterial());
  assert.equal(g.children.length, 20);
  assert.equal(g.userData.leftParts.length, 10);
  g.userData.leftParts.forEach((o,i) => {
    assert.equal(o, g.children[10+i]);
    assert.equal(o.parent, g);
  });
});

const parts = Object.values(ATTACHMENTS).flat();
const group = kind => parts.filter(a => a.kind === kind);
const partRefs = refs({OPT:13, MZL:11, UB:9, IL:6, AMM:11});
const byRef = kind => group(kind).map(a => a.ref).sort();
const accepted = (w,a) => attachmentAllowed(w.id, a.slot, a);
const core = ['dmgNear','dmgFar','rangeNear','rangeFar','rpm','mag','reserve','reload','ads','recoilV','recoilH',
  'hip','adsSpread','mobility','fire','headMul','pellets','sprintFire','suppressed','zoom','optic','laser','flashHide','polar','echo'];

test('50 通用 / 15 枪族 / 107 专属，保留全部旧键', () => {
  assert.equal(group('common').length, 50);
  assert.deepEqual(byRef('common'), partRefs.slice().sort());
  assert.deepEqual(byRef('family'), refs({FAM:15}));
  assert.deepEqual(byRef('exclusive'), [...mainRefs,'PI-02','MG-01','MG-01','HW-01','HW-01','SMG-04','SMG-04'].sort());
  for (const ref of mainRefs) assert.equal(findAttachment('kit','KIT-'+ref)?.ref,ref);
  const legacy = {muzzle:'suppressor comp brake flash',barrel:'long short fluted',laser:'echo tac mw1',
    optic:'polar reddot holo acog thermal sniper', stock:'none tac heavy',under:'vgrip agrip bipod',mag:'ext drum fast',rear:'rubber grain stip'};
  for (const [slot,keys] of Object.entries(legacy)) for (const id of keys.split(' ')) assert.ok(findAttachment(slot,id));
  for (const w of all) for (const slot of w.slots) assert.ok(SLOT_NAMES[slot] && ATTACHMENTS[slot].some(a => accepted(w,a)), w.id+slot);
  for (const c of D.DEFAULT_CLASSES) {
    assert.deepEqual(normalizeKit(c.primary,c.patt),c.patt);
    assert.deepEqual(normalizeKit(c.secondary,c.satt),c.satt);
  }
});

test('每个可装配对都改变实用属性，重量为净增量，拒绝越族安装', () => {
  let count = 0;
  for (const a of parts) {
    assert.ok(a.name && a.desc && a.id && a.fx && Object.keys(a.fx).length && Number.isFinite(a.weight),a.id);
    assert.equal(findAttachment(a.slot,a.id),a);
    const compatible = all.filter(w => accepted(w,a));
    if (a.kind === 'exclusive') assert.deepEqual(compatible.map(w => w.ref),[a.ref]);
    else if (a.kind === 'family') assert.deepEqual(compatible.map(w => w.id).sort(),a.weapons.slice().sort());
    if (a.kind !== 'exclusive') assert.ok(compatible.length >= 2,a.id);
    for (const w of compatible) {
      const kit = {[a.slot]:a.id}, tag = w.id + ':' + a.id;
      assert.equal(kitReason(w.id,a.slot,a,{}),'',tag);
      assert.deepEqual(normalizeKit(w.id,kit),kit,tag);
      const s = computeStats(w.id,kit), base = computeStats(w.id);
      assert.ok(Math.abs(s.weight - w.weight - a.weight) < 1e-6 && s.weight > 0,tag);
      assert.ok(core.some(k => s[k] !== base[k]), tag);
      assert.ok(optics.has(s.optic) && s.zoom > 0 && s.mag > 0 && s.pellets > 0 && s.dmgNear > 0,tag);
      assert.ok(Object.values(s).filter(v => typeof v === 'number').every(Number.isFinite),tag);
      assert.ok(Object.values(statBars(s)).every(Number.isFinite),tag);
      count++;
    }
  }
  console.log('可装配对',count);
});

test('兼容过滤、同槽替换、冲突双向解释与稳定优先级', () => {
  assert.equal(typeof normalizeKit,'function');
  assert.equal(typeof kitReason,'function');
  const a = findAttachment('kit','KIT-AR-04');
  assert.ok(kitReason('ak','kit',a,{}));
  assert.ok(kitReason('m4','muzzle',a,{}));
  assert.ok(kitReason('m4','kit',a,{barrel:'long'}));
  assert.ok(kitReason('m4','barrel',findAttachment('barrel','long'),{kit:a.id}));
  assert.equal(kitReason('m4','barrel',findAttachment('barrel','short'),{barrel:'long'}),'');
  const raw = Object.freeze({barrel:'long',kit:a.id,optic:'OPT-07',mag:'FAM-12',junk:'tac'});
  const filtered = {kit:a.id,optic:'OPT-07'};
  assert.deepEqual(normalizeKit('m4',raw),filtered);
  assert.deepEqual(normalizeKit('m4',filtered),filtered);
  assert.deepEqual(computeStats('m4',raw),computeStats('m4',filtered));
  assert.deepEqual(normalizeKit('m4',null),{});
  assert.deepEqual(normalizeKit('unknown',raw),{});
  assert.deepEqual(normalizeKit('awp',{kit:'KIT-SR-01',optic:'invalid'}),{});
  assert.equal(computeStats('awp',{optic:'invalid'}).optic,'sniper');
  assert.deepEqual(normalizeKit('g17',{optic:'sniper',ammo:'AMM-08',mag:'FAM-14'}),{});
  assert.deepEqual(normalizeKit('m4',{muzzle:'MZL-08',mag:'FAM-13',ammo:'AMM-09'}),{});
  assert.deepEqual(normalizeKit('qcw05',{muzzle:'suppressor'}),{});
  assert.deepEqual(normalizeKit('mp5',{kit:'KIT-SMG-01',muzzle:'suppressor',barrel:'short'}),{kit:'KIT-SMG-01'});
  assert.deepEqual(normalizeKit('m870',{muzzle:'MZL-11',ammo:'AMM-09'}),{ammo:'AMM-09'});
  assert.equal(findAttachment('__proto__','x'),undefined);
  assert.equal(attachmentAllowed('m4','laser',null),false);
  assert.deepEqual(normalizeKit('m4',Object.create({optic:'holo'})),{});
});

test('转换不叠加供弹；瞄具、照明、伤害、特殊属性与收益递减', () => {
  const auto = computeStats('m14',{kit:'KIT-BR-03',mag:'ext'});
  assert.equal(auto.fire,'auto');
  assert.equal(auto.mag,50);
  assert.equal(computeStats('m3',{kit:'KIT-SG-05'}).fire,'pump');
  assert.equal(computeStats('rhino',{kit:'KIT-PI-16'}).shellReload,false);
  assert.equal(computeStats('law',{kit:'KIT-HW-02'}).reserve,0);
  assert.equal(computeStats('stinger',{kit:'KIT-HW-04'}).target,'air');
  assert.equal(computeStats('javelin',{kit:'KIT-HW-03'}).trajectory,'top');
  const slug = computeStats('m870',{ammo:'AMM-09'});
  assert.equal(slug.pellets,1); assert.ok(slug.dmgNear > 60 && slug.adsSpread < 1);
  const s = computeStats('m4',{laser:'IL-05',optic:'OPT-06',ammo:'AMM-02',muzzle:'MZL-06'});
  assert.ok(s.flashlight && s.irLaser && s.laser && s.suppressed && s.penetration>1 && s.noise<1);
  assert.deepEqual([s.optic,s.zoom,s.altOptic,s.altZoom],['acog',3,'reddot',1]);
  const two = computeStats('m4',{stock:'heavy',under:'bipod'});
  const three = computeStats('m4',{stock:'heavy',under:'bipod',rear:'rubber'});
  assert.ok(three.recoilV < two.recoilV && three.recoilV > two.recoilV*.95);
});

const low = {low:true,merge:true,noShadow:true};
function geometry(info) {
  info.group.updateMatrixWorld(true);
  const shape = [];
  info.group.traverse(o => {
    if (!o.isMesh) return;
    assert.ok(o.material && o.geometry.attributes.position.count > 0);
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const {min,max} = g.boundingBox;
    const values = [...o.matrixWorld.elements,...min.toArray(),...max.toArray()];
    assert.ok(values.every(Number.isFinite));
    shape.push([g.attributes.position.count,...values]);
  });
  // 静态低模按材质合并；纯色手枪可只剩一个批次。验证顶点预算而不是故意拆回多次绘制。
  if (info.mergedForCheck) {
    assert.ok(shape.length && shape.reduce((total,row) => total + row[0],0) >= 144);
    assert.equal(shape.length, new Set(info.group.children.filter(x => x.isMesh).map(x => x.material)).size);
  } else assert.ok(shape.length > 2);
  return JSON.stringify(shape);
}
function construct(w,kit,opts={}) {
  const info = buildGun(w.id,kit,'none',opts), s = computeStats(w.id,kit);
  const tag = w.id+JSON.stringify(kit);
  assert.equal(info.optic,s.optic,tag);
  assert.ok(info.feed && info.muzzle.parent && info.sight.y>0 && info.muzzle.position.z<0,tag);
  if (!opts.merge) assert.ok(info.mag?.parent,tag);
  for (const v of [info.sight,info.muzzle.position,info.leftHand,info.eject]) assert.ok(v.toArray().every(Number.isFinite),tag);
  info.mergedForCheck = !!opts.merge;
  return info;
}

test('高低模、混装、实际供弹和瞄点；无非法瞄具泄露到模型', () => {
  assert.equal(buildGun('m4',{optic:'OPT-06'}).optic,'acog');
  assert.equal(buildGun('m4',{mag:'drum'}).feed,'drum');
  assert.equal(buildGun('g36c',{kit:'KIT-AR-15'}).feed,'drum');
  assert.equal(buildGun('ksg',{kit:'KIT-SG-09'}).feed,'twin');
  assert.equal(buildGun('awp',{optic:'xxx'}).optic,'sniper');
  assert.equal(geometry(buildGun('mp5',{kit:'KIT-SMG-01',muzzle:'MZL-03'})),geometry(buildGun('mp5',{kit:'KIT-SMG-01'})));
  for (const w of all) {
    const selection = {};
    for (const slot of w.slots) {
      const a = ATTACHMENTS[slot].findLast(p => accepted(w,p));
      if (a) selection[slot] = a.id;
    }
    const clean = normalizeKit(w.id,selection);
    assert.deepEqual(normalizeKit(w.id,clean),clean);
    assert.ok(computeStats(w.id,selection).weight > 0,w.id);
    for (const opts of [{noShadow:true},low]) {
      const base = construct(w,{},opts), custom = construct(w,selection,opts);
      assert.notEqual(geometry(base) === geometry(custom),true,w.id);
    }
  }
  assert.equal(window.__matMiss?.size ?? 0,0);
});

test('所有新件在合法载体上实际改变高模几何，低模合并也可用', () => {
  const seen = new Set();
  for (const a of parts.filter(a => a.kind !== 'legacy')) {
    const eligible = all.filter(w => accepted(w,a));
    const platforms = new Map(eligible.map(w => [w.family,w]));
    for (const w of platforms.values()) {
      const kit = {[a.slot]:a.id};
      assert.ok(geometry(construct(w,kit)) !== geometry(buildGun(w.id)),w.id+':'+a.id);
      geometry(construct(w,kit,low));
      seen.add(a.id);
    }
  }
  assert.equal(seen.size,172);
});

test('可展开脚架保留独立转轴，垂直握把改变手部锚点，合批低模不重复绘制',()=>{
  const n=buildGun('m4'), grip=buildGun('m4',{under:'UB-01'});
  assert.ok(n.leftHand.distanceTo(grip.leftHand)>.004);
  for(const under of ['UB-05','bipod']) {
    const a=buildGun('m4',{under});assert.ok(a.rest?.children.length>=2,under);
    const original=geometry(a);a.rest.rotation.x=1.32;assert.notEqual(geometry(a),original);
  }
  assert.equal(window.__matMiss?.size??0,0);
});

test('95 family keeps sculpted stock and a connected handle while changing optics',()=>{
 for(const id of ['qbz95','qbb95'])for(const kit of [{},{optic:'holo'}]){
  const model=buildGun(id,kit);assert.ok(model.group.getObjectByName('95-shell'));assert.ok(model.group.getObjectByName('95-bridge'));
  assert.equal(model.feed,id==='qbz95'?'curved':'drum');
 }
 for(const id of ['qbz95','qbb95'])for(const low of [false,true]){
  const g=buildGun(id,{},'none',{low});
  g.group.updateMatrixWorld(true);
  const ch=g.group.getObjectByName('95-charging'),bridge=g.group.getObjectByName('95-bridge');
  assert.ok(ch,id+' charging handle');
  const b=new THREE.Box3().setFromObject(ch),h=new THREE.Box3().setFromObject(bridge);
  assert.ok(b.min.y>=0.07 && b.max.y<h.min.y,id+' charging handle stays under the bridge');
  assert.ok(b.min.z>h.min.z && b.max.z<h.max.z,id+' charging handle inside carry handle span');
  assert.ok(b.min.x>h.min.x && b.max.x<h.max.x,id+' charging handle centered inside carry handle');
 }
 for(const id of ['qbz95','qbb95']){
  const info=buildGun(id),arms=buildArms(info,new THREE.MeshStandardMaterial());
  const w=rigGun({id,info,group:new THREE.Group(),stats:computeStats(id)},arms),r=w.rig,q=reloadSpec(w);
  assert.equal(r.lever,undefined,id+' uses integrated charging handle, not a synthetic side latch');
  assert.equal(r.charging,info.charging,id+' rig follows integrated charging handle');
  const home=r.charging.position.z;
  reloadPose({w,reloadSeq:q,dry:false},.84,new THREE.Vector3());
  assert.ok(Math.abs(r.charging.position.z-home)<1e-9,id+' tactical reload keeps bolt closed');
  reloadPose({w,reloadSeq:q,dry:true},.84,new THREE.Vector3());
  assert.ok(r.charging.position.z-home>.04,id+' dry reload pulls charging handle rearward');
  resetRig(w);
  assert.ok(Math.abs(r.charging.position.z-home)<1e-9,id+' charging handle returns after reload');
 }
});

test('全部武器都有随击发/换弹后移的枪栓或套筒组件',()=>{
 for(const w of all){
  const info=buildGun(w.id),ch=info.charging;
  assert.ok(ch && ch.children.length>0,w.id+' cycling bolt');
  assert.ok(info.chargingTravel>.01 && info.chargingTravel<.09,w.id+' cycling travel');
  const rigged=rigGun({id:w.id,info,group:new THREE.Group(),stats:computeStats(w.id)},{userData:{leftParts:[]},children:[]});
  const r=rigged.rig,home=ch.position.z;
  assert.equal(r.charging,ch,w.id+' rig follows model bolt');
  assert.equal(r.chargingHome,home,w.id+' bolt home');
  assert.equal(r.lever,undefined,w.id+' no synthetic side latch');
  reloadPose({w:rigged,reloadSeq:reloadSpec(rigged),dry:true},.84,new THREE.Vector3());
  assert.ok(r.charging.position.z-home>r.chargingTravel*.8,w.id+' dry reload pulls bolt rearward');
  resetRig(rigged);
  assert.ok(Math.abs(r.charging.position.z-home)<1e-9,w.id+' bolt returns');
 }
});

test('X1: closed indexed body at both detail levels, continuous curved magazine',()=>{
 for(const w of all)for(const low of [false,true]){
  const g=buildGun(w.id,{},'none',{low});
  const core=g.group.getObjectByName('x1-body');assert.ok(core,w.id);
  const geo=core.geometry, p=geo.attributes.position, edges=new Map();
  const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(6)).join(',');
  const a=geo.index.array;
  for(let i=0;i<a.length;i+=3)for(let j=0;j<3;j++){
    const k=[key(a[i+j]),key(a[i+(j+1)%3])].sort().join('/');edges.set(k,(edges.get(k)||0)+1);
  }
  assert.ok([...edges.values()].every(n=>n===2),w.id);
  if(w.model.mag.startsWith('curved'))assert.ok(g.mag.getObjectByName('x1-arc'),w.id);
 }
});

test('X1 II: distinct fore-end contours, no open seam at receiver in either LOD',()=>{
 for(const low of [false,true]){
  const shapes=new Set();
  for(const id of ['m4','ak','qbz95','hk416','scarl','scar','mp5','awp']){
   const {group}=buildGun(id,{},'none',{low});
   const fore=group.getObjectByName('x1-fore'),body=group.getObjectByName('x1-body');
   const bounds=[fore,body].map(o=>{o.geometry.computeBoundingBox();return o.geometry.boundingBox;});
   assert.ok(bounds[0].intersectsBox(bounds[1]),id);
   const p=fore.geometry.attributes.position;
   shapes.add(Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i)]).join());
   assert.ok(group.getObjectByName('x1-'+id),id);
  }
  assert.equal(shapes.size,8);
 }
});

import {rigGun,reloadSpec,reloadPose,resetRig} from '../js/motion.js';
test('AWP reload: elbows stay behind wrists, right hand cycles bolt and both hands reset',()=>{
 const info=buildGun('awp'),arms=buildArms(info,new THREE.MeshStandardMaterial());
 const w=rigGun({id:'awp',info,group:new THREE.Group(),stats:computeStats('awp')},arms),r=w.rig;
 assert.equal(reloadSpec(w).kind,'bolt');
 for(let i=0;i<=100;i++){
   reloadPose({w,dry:true},i/100,new THREE.Vector3());
   for(const arm of [r,r.right]){
     const palm=arm.parts[4].position;
     assert.ok(arm.elbow.z-palm.z>.115,`forearm reversed at ${i}`);
     assert.ok(arm.elbow.distanceTo(palm)>.18);
   }
   if(i===84){assert.ok(r.parts[4].position.distanceTo(r.grip)<.001);assert.ok(r.right.parts[4].position.x>.06);assert.ok(r.charging.rotation.z>.7);}
 }
 reloadPose({w,dry:true},.84,new THREE.Vector3());resetRig(w);
 assert.equal(r.charging.rotation.z,0);
 for(const arm of [r,r.right])for(let i=4;i<arm.parts.length;i++)assert.ok(arm.parts[i].position.distanceTo(arm.rest[i])<1e-6);
});
test('X1 III: feeds clear the well before swinging, hand returns, shell seats centrally',()=>{
 for(const id of ['g17','m1911','m9','eagle','m870','benelli','m249','pkm']){
  const info=buildGun(id),arms=buildArms(info,new THREE.MeshStandardMaterial());
  const w=rigGun({id,info,group:new THREE.Group(),stats:computeStats(id)},arms),r=w.rig,q=reloadSpec(w);
  const pose=t=>reloadPose({w,reloadSeq:q,dry:true},t,new THREE.Vector3());
  pose((q.out+.41)/2);
  if(!r.round){assert.ok(r.mag.position.y<r.magHome.y-.04,id);assert.ok(Math.abs(r.mag.position.x-r.magHome.x)<.001,id);}
  for(let i=0;i<=100;i++){pose(i/100);assert.ok(r.parts.every(o=>o.position.toArray().every(Number.isFinite)),id);}
  if(r.round){pose(q.insert-.001);assert.ok(Math.abs(r.round.position.x)<.002,id);}
  resetRig(w);assert.ok(r.mag.position.distanceTo(r.magHome)<1e-6,id);assert.ok(r.parts[4].position.distanceTo(r.rest[4])<1e-6,id);
 }
});
test('X1 III: four independent slide and fore-end profiles at both LODs',()=>{
 for(const low of [false,true])for(const ids of [['g17','m1911','m9','eagle'],['m870','benelli','m249','pkm']]){
  const profiles=ids.map(id=>{const g=buildGun(id,{},'none',{low});const p=g.group.getObjectByName(WEAPONS[id].model.pistol?'x1-body':'x1-fore').geometry.attributes.position;
   return Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i)]).join();});assert.equal(new Set(profiles).size,ids.length);
 }
});

test('X1 IV: six distinct contours and guided top / grip feeds',()=>{
 for(const low of [true,false]){
  const sections=new Set();
  for(const id of ['p90','vector','mp7','svd','m82','m200']){
   const info=buildGun(id,{},'none',{low}),fore=info.group.getObjectByName('x1-fore');
   const p=fore.geometry.attributes.position;sections.add(Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i)]).join());
   if(!low&&['p90','vector','mp7'].includes(id)){
    const arms=buildArms(info,new THREE.MeshStandardMaterial()),w=rigGun({id,info,group:new THREE.Group(),stats:computeStats(id)},arms);
    const q=reloadSpec(w),r=w.rig;reloadPose({w,reloadSeq:q},(q.out+.41)/2,new THREE.Vector3());
    assert.ok(Math.abs(r.mag.position.x-r.magHome.x)<.001,id);
    assert.ok((r.mag.position.y-r.magHome.y)*(id==='p90'?1:-1)>.035,id);
    resetRig(w);assert.ok(r.mag.position.distanceTo(r.magHome)<1e-6);
   }
  }assert.equal(sections.size,6);
 }
});

test('X1 V: ten rifle profiles join their receivers at both detail levels',()=>{
 for(const low of [false,true]){
  const profiles=new Set();
  for(const id of ['aug','famas','tar21','g36c','qbz191','ak74','m16','hk417','g3','fal']){
   const {group}=buildGun(id,{},'none',{low});
   const [fore,body]=['x1-fore','x1-body'].map(name=>group.getObjectByName(name).geometry);
   fore.computeBoundingBox();body.computeBoundingBox();assert.ok(fore.boundingBox.intersectsBox(body.boundingBox),id);
   const p=fore.attributes.position;
   profiles.add(Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i)]).join());
  }
  assert.equal(profiles.size,10);
 }
});

test('hard surfaces: planar flanks, separate end normals and a narrow bevel in both LODs',()=>{
 for(const low of [false,true])for(const id of ['aug','ak','g17','m4']){
  const {group}=buildGun(id,{under:'vgrip',muzzle:'brake'},'none',{low});
  for(const name of ['x1-body',...(id==='aug'?['x1-fore','bull-tail']:id==='ak'?['x1-fore','x1-ak','dust-cover']:[])]){
   const geo=group.getObjectByName(name).geometry;
   const p=geo.attributes.position,n=geo.attributes.normal,rows=new Map();
   for(let i=0;i<p.count;i++){
    const z=p.getZ(i);if(!rows.has(z))rows.set(z,[]);rows.get(z).push(i);
   }
   const zs=[...rows.keys()].sort((a,b)=>a-b);
   for(const z of [zs[0],zs.at(-1)])assert.ok(rows.get(z).filter(i=>Math.abs(n.getZ(i))>.99999).length>=8,id+' '+name+' cap');
   for(const row of rows.values()){
    const ys=row.map(i=>p.getY(i)),width=Math.max(...row.map(i=>p.getX(i)));
    const side=row.filter(i=>p.getX(i)===width&&Math.abs(n.getY(i))<1e-5&&n.getX(i)>.1).map(i=>p.getY(i));
    assert.ok(Math.max(...side)-Math.min(...side)>.8*(Math.max(...ys)-Math.min(...ys)),id+' '+name+' side');
   }
  }
 }
});

test('AUG and AKM vent inlays touch the handguard instead of hovering',()=>{
 for(const id of ['aug','ak']){
  const {group}=buildGun(id),panel=group.getObjectByName(id==='ak'?'x1-ak':'x1-fore');
  const vents=group.children.filter(m=>m.geometry?.parameters?.width===.003&&m.geometry.parameters.height===.005&&m.position.x>0&&m.position.z<-.19);
  assert.ok(vents.length>=5,id);
  panel.updateWorldMatrix(true,false);
  for(const vent of vents){
   const ray=new THREE.Raycaster(vent.localToWorld(new THREE.Vector3(.0015,0,0)),new THREE.Vector3(-1,0,0),0,.0031);
   assert.ok(ray.intersectObject(panel,false).length,id+' '+vent.position.z);
  }
 }
});

test('枪械拉机柄与枪栓保持在枪身右侧，95 提把内拉柄居中',()=>{
 for(const id of ['m4','ak74','m16','awp','m24','rpg','law','mk19']){
  const g=buildGun(id);g.group.updateMatrixWorld(true);
  const ch=g.group.getObjectByName('bolt-charging-group');
  assert.ok(ch,id+' bolt group');
  const b=new THREE.Box3().setFromObject(ch);
  assert.ok(b.min.x>0,id+' bolt on right side');
 }
 for(const id of ['qbz95','qbb95']){
  const g=buildGun(id);g.group.updateMatrixWorld(true);
  const b=new THREE.Box3().setFromObject(g.group.getObjectByName('95-charging'));
  assert.ok(b.min.x<0&&b.max.x>0,id+' carry-handle charger centered');
 }
});
