import test from 'node:test';
import assert from 'node:assert/strict';
import {World} from '../js/world.js';
for(const horizontal of [true,false])for(const mat of ['plasterRed','concrete'])for(const [bottom,top] of [[0,2.4],[0,3],[1,2.1]]){
 test(`reveals ${mat} ${horizontal?'x':'z'} ${bottom}..${top}`,()=>{
  const trim=[],wall={doorways:[],box(x,y,z,w,h,d,m,opt){
   if(opt?.collide!==false)return;
   const u=horizontal?x:z, half=(horizontal?w:d)/2;
   trim.push({a:u-half,b:u+half,y,top:y+h,m});
  }};
  World.prototype.wall.call(wall,0,0,horizontal?8:0,horizontal?0:8,3,.3,mat,[{c:4,w:2,y0:bottom,y1:top}]);
  const [left,right,head,sill]=trim;
  assert.ok(left.b>3.01&&left.b<3.03&&right.a<4.99&&right.a>4.97,'both jambs must cover wall ends');
  if(top===3)assert.ok(left.top>3.01&&right.top>3.01);
  else assert.ok(head.y<top-.01&&Math.abs(left.top-head.y)<1e-6);
  if(bottom)assert.ok(sill.top>bottom+.01&&Math.abs(left.y-sill.top)<1e-6);
  else assert.deepEqual(wall.doorways,horizontal?[{x0:3,x1:5,z0:-.15,z1:.15}]:[{z0:3,z1:5,x0:-.15,x1:.15}]);
 });
}
