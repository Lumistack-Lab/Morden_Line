import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {rain,poolAt} from '../js/rain.js';
test('wet contacts, persistent tier changes and runoff',()=>{
 const s=new T.Scene(),c=new T.Vector3(0,1.6,0),w={groundHeight:()=>0,drains:[{x:1,y:4,z:1,nx:1,nz:0}]};
 const r=rain(s,w,'lite');let x=-5;while(x<5&&poolAt(x,1)<.7)x+=.05;assert.ok(x<5);
 const p={x,y:0,z:1};assert.equal(r.splash(p,'foot'),true);assert.equal(r.splash(p,'bullet'),true);assert.equal(r.splash({...p,y:2},'foot'),false);
 r.step(.016,c);const start=r.pos.slice(0,6);r.budget('cinema');assert.deepEqual(r.pos.slice(0,6),start);assert.ok(r.N>1200);
 for(let j=0;j<r.N*6;j+=6)assert.ok(Math.hypot(r.pos[j]-r.pos[j+3],r.pos[j+1]-r.pos[j+4],r.pos[j+2]-r.pos[j+5])<1,'streak reaches the origin before weather resumes');
 for(let i=0;i<70;i++)r.step(.016,c);
 assert.ok(r.runoff.count>0&&r.drips.count>0&&r.jets.count>0);assert.ok(r.jets.instanceMatrix.array.every(Number.isFinite));r.dispose();assert.equal(s.children.length,0);
});
