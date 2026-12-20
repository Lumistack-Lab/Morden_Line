import test from 'node:test';
import assert from 'node:assert/strict';
import {PointLight,SpotLight,Vector3} from 'three';
import {World} from '../js/world.js';
test('moving between neon blocks changes active lights without shader permutations',()=>{
 const lights=Array.from({length:12},(_,i)=>{const l=i<6?new PointLight():new SpotLight();l.position.x=i;return l});
 for(const lightBudget of [0,2,8,16]){
  const w={lights,lightBudget,def:{id:'neon'}};
  const at=x=>{World.prototype.selectLights.call(w,new Vector3(x,0,0));return lights.filter(l=>l.visible)};
  const a=at(0),b=at(12);
  assert.equal(a.length,Math.min(lightBudget,12));assert.equal(b.length,a.length);
  assert.equal(a.filter(l=>l.isSpotLight).length,b.filter(l=>l.isSpotLight).length);
  if(lightBudget===2){assert.notDeepEqual(a.map(l=>l.id),b.map(l=>l.id));assert.ok(b.some(l=>l.isSpotLight))}
 }
});
