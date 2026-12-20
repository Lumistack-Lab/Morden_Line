import test from 'node:test';
import assert from 'node:assert/strict';
import {PRESETS} from '../js/quality.js';
test('panorama and ray budgets distinguish all tiers',()=>{
 assert.deepEqual(PRESETS.map(p=>p.skyWidth),[1536,3072,5120,8192]);
 assert.ok(PRESETS[3].reflections>=48 && PRESETS[3].contactSteps>=20);
});
import * as T from 'three';
test('distant districts are deterministic, batched and outside gameplay',async()=>{
 const {district}=await import('../js/district.js');
 for(const id of ['neon','dune','yard','frost','airfield','range','kaldash']){
  const w={def:{id,seed:17},half:64,ownedArt:[]};const a=district(w),b=district(w);
  assert.ok(a.children.length<=4 && a.children[0].count>100);
  const m=new T.Matrix4();for(const [j,mesh] of a.children.entries()){
   assert.deepEqual(mesh.instanceMatrix.array,b.children[j].instanceMatrix.array);
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m);assert.ok(m.elements.every(Number.isFinite));
    const box=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position).applyMatrix4(m);
    assert.ok(!box.intersectsBox(new T.Box3(new T.Vector3(-64,-100,-64),new T.Vector3(64,300,64))));
   }
  }
 }
});
