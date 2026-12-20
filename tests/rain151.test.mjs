import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
test('wet mask is spatially coherent without five metre repeats',async()=>{
 const {poolAt}=await import('../js/rain.js');let near=0,far=0,wet=0;
 for(let i=0;i<1000;i++){
  const x=i*.13-65,z=Math.sin(i)*3,p=poolAt(x,z);
  near+=Math.abs(p-poolAt(x+.04,z));far+=Math.abs(p-poolAt(x+5,z));wet+=p;
 }
 assert.ok(far>150&&near<far*.3&&wet>90&&wet<700);
});
test('travel tilts rain, stopping relaxes it, impacts stay in the world and respect cover',async()=>{
 const {rain}=await import('../js/rain.js');const scene=new T.Scene(),w={groundHeight:()=>0},c=new T.Vector3(0,1.6,0);
 const r=rain(scene,w,'lite');r.step(.02,c);
 for(let i=0;i<12;i++){c.x+=.16;r.step(.02,c);}
 assert.ok(r.pos[0]-r.pos[3]>.08);assert.ok(r.rings.count>0);
 const m=new T.Matrix4();r.rings.getMatrixAt(0,m);const x=m.elements[12];c.x+=.16;r.step(.02,c);r.rings.getMatrixAt(0,m);assert.equal(x,m.elements[12]);
 for(let i=0;i<30;i++)r.step(.02,c);
 assert.ok(Math.abs(r.pos[0]-r.pos[3])<.06);w.groundHeight=()=>8;
 for(let i=0;i<35;i++)r.step(.02,c);
 assert.equal(r.rings.count,0);r.dispose();assert.equal(scene.children.length,0);
});
test('rain follows rooftop riders without falling through the roof into rooms',async()=>{
 const {rain}=await import('../js/rain.js');const scene=new T.Scene(),w={groundHeight:()=>72.9};
 const r=rain(scene,w,'lite'),c=new T.Vector3(0,74.5,0);
 for(let i=0;i<12;i++)r.step(.02,c);
 let near=0,inside=0;
 for(let j=0;j<r.N*6;j+=6){
  const y=r.pos[j+4]+r.obj.position.y;
  if(y>=72.9&&y<79)near++;
  if(y<72.9&&r.pos[j]!==r.pos[j+3])inside++;
 }
 assert.ok(near>80);assert.equal(inside,0);assert.ok(r.rings.count>0);r.dispose();
});
