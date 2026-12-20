import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {tracks,poseAt} from '../js/directorTracks.js';
test('seven maps, safe finite frames, no wrap at end',()=>{
 assert.deepEqual([...new Set(Object.values(tracks).map(r=>r.map))].sort(),['airfield','dune','frost','kaldash','neon','range','yard']);
 for(const id in tracks){const s=tracks[id];let last;
  for(let i=0;i<=120;i++){
   const f=poseAt(id,i*s.seconds/120);assert.ok([...f.eye,...f.target,f.fov].every(Number.isFinite));
   assert.ok(f.eye[1]>=.12 && f.fov>20 && f.fov<90);
   if(last)assert.ok(Math.hypot(...f.eye.map((v,k)=>v-last.eye[k]))<5);last=f;
  }
  assert.deepEqual(poseAt(id,s.seconds+1),last);
 }
});
test('airport master contains four playable corners in 16:9',()=>{
 const f=poseAt('airfield',0),cam=new PerspectiveCamera(f.fov,16/9,.5,2100);
 cam.position.set(...f.eye);cam.lookAt(...f.target);cam.updateMatrixWorld();
 for(const x of [-200,200])for(const z of [-200,200]){
  const p=new Vector3(x,0,z).project(cam);assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1);
 }
});

test('airport reveal starts at eye level by the apron and rises continuously',()=>{
 const r=tracks.liftoff;assert.equal(r?.map,'airfield');let y=poseAt('liftoff',0).eye[1];assert.ok(y<1.7);
 for(let i=1;i<=240;i++){const p=poseAt('liftoff',i*r.seconds/240);assert.ok(p.eye[1]>y);y=p.eye[1];}
 assert.ok(y>175);
});
