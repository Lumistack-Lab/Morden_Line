import test from 'node:test';
import assert from 'node:assert/strict';

test('airport pavement retains the union, without duplicate surface area',async()=>{
  const {subtract}=await import('../js/pavement.js');
  for(const [outer,cut,area] of [
    [[-87,139,-13,181],[-71.85,160.15,-28.15,175.85],74*42-686.09],
    [[-99.5,-137,-90.5,-73],[-100,-126.5,-40,-117.5],9*64-81],
    [[-160,9.65,-150,10.35],[-160.5,9.4,-155.5,10.6],7-3.15]
  ]){
    const pieces=subtract(outer,cut);
    let total=0;
    for(const [i,[x,z,X,Z]] of pieces.entries()){
      assert.ok(X>x&&Z>z&&x>=outer[0]&&z>=outer[1]&&X<=outer[2]&&Z<=outer[3]);
      for(const [a,b,c,d] of [cut,...pieces.slice(i+1)])assert.ok(x>=c||X<=a||z>=d||Z<=b);
      total+=(X-x)*(Z-z);
    }
    assert.ok(Math.abs(total-area)<1e-8);
  }
});
