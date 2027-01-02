import test from 'node:test';
import assert from 'node:assert/strict';
import {PRESETS,qualityOf,pixelRatio} from '../js/quality.js';
test('independent render budgets, legacy settings map without losing a tier',()=>{
 assert.deepEqual(PRESETS.map(q=>q.id),['lite','medium','high','cinema']);
 assert.deepEqual(['low','basic','ultra'].map(id=>qualityOf(id).id),['lite','medium','cinema']);
 assert.deepEqual(PRESETS.map(q=>q.texture),[128,256,384,512]);
 assert.deepEqual(PRESETS.map(q=>q.surface),['flat','diffuse','pbr','pbr']);
 for(const key of ['budget','shadow','detail','ao','lights','contactSteps'])
   for(let i=1;i<4;i++)assert.ok(PRESETS[i][key]>PRESETS[i-1][key],key);
 assert.equal(PRESETS[0].bloom+PRESETS[0].ao+PRESETS[0].reflections,0);
});
test('clear mode keeps 1:1 at 1366 by 768 and caps HiDPI separately',()=>{
 Object.assign(globalThis,{innerWidth:1366,innerHeight:768,devicePixelRatio:1});
 const ratio=()=>pixelRatio(PRESETS[0],{capabilities:{maxTextureSize:8192}});
 assert.equal(ratio(),1);globalThis.devicePixelRatio=2;assert.equal(ratio(),1);
 globalThis.innerWidth=3840;globalThis.innerHeight=2160;
 assert.ok(Math.abs(ratio()**2*3840*2160-1050000)<1);
});
import * as T from 'three';
test('flat batches merge, preserve labels and restore original PBR materials',async()=>{
 const w={root:new T.Group(),ownedArt:[],sunDir:new T.Vector3(0,1,0),sun:{color:new T.Color(),intensity:2},hemi:{color:new T.Color(),groundColor:new T.Color(),intensity:1}};
 const add=m=>{const o=new T.Mesh(new T.BoxGeometry().toNonIndexed(),m);w.root.add(o);return o};
 const a=add(new T.MeshStandardMaterial()),b=add(new T.MeshStandardMaterial()),label=add(new T.MeshBasicMaterial());
 const original=a.material;
 const {surfaceTier}=await import('../js/surfaceTiers.js');
 surfaceTier(w,'flat');assert.ok(!a.visible&&!b.visible&&label.visible&&w.flatBatch.visible);
 surfaceTier(w,'diffuse');assert.ok(a.visible&&a.material.isMeshLambertMaterial&&!w.flatBatch.visible);
 surfaceTier(w,'pbr');assert.equal(a.material,original);
});
