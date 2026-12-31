import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera,Group} from 'three';
import {Stations} from '../js/stations.js';
import {Net} from '../js/net.js';
import {HUD} from '../js/hud.js';

test('FPS display uses wall time even when the simulation step is capped',()=>{
 const hud=Object.create(HUD.prototype);hud.fpsN=0;hud.sampleFPS(0);
 let fps;for(let i=1;i<=5;i++)fps=hud.sampleFPS(i*100);
 assert.equal(fps,10);
});

test('preserve HTTPS as WSS, plain TCP stays WS even on port 443',()=>{
 globalThis.location=new URL('http://localhost:8080');
 try {
  const n=Object.create(Net.prototype);
  for(const value of ['https://example.org:443/','HTTPS://example.org:443/ws']){
   n.address=n.normalizeAddress(value);assert.equal(n.socketURL(),'wss://example.org/ws');
  }
  n.address=n.normalizeAddress('example.org:443');assert.equal(n.socketURL(),'ws://example.org:443/ws');
  assert.equal(n.normalizeAddress('wss://example.org:9443'),'wss://example.org:9443');
  assert.throws(()=>n.normalizeAddress('https://abc@example.org/'));
 } finally {delete globalThis.location;}
});
for(const kind of ['mg','turret'])test(kind+' converges on camera target, stays cool and respects cover',()=>{
 const camera=new PerspectiveCamera(75,1,.1,600);camera.position.set(0,1.34,0);
 const s={kind,pos:new Vector3(),cd:0,heat:0,head:new Group()},actor=s.user={mounted:s,alive:true,isPlayer:true,yaw:0,pitch:0,pos:new Vector3()};
 const end=[],target=new Vector3(0,1.34,-12);let blocked=false;
 const game={camera,player:actor,entities:[],bots:[],world:{lineBlocked:()=>blocked,raycast:(o,d,max)=>{const t=(-12-o.z)/d.z;return t<max?{t,box:{},normal:new Vector3()}:null;}},effects:{impact(){},tracer:(o,p)=>end.push(p),flashLight(){}},audio:{shot(){}},makeNoise(){}};
 const posts=Object.assign(Object.create(Stations.prototype),{game,mode:{},items:[s]});posts.fire(actor);
 assert.ok(end[0].distanceTo(target)<.001);game.world.raycast=()=>null;
 for(let i=0;i<240;i++){posts.update(1/60);posts.fire(actor);assert.ok(!s.lock);}
 assert.ok(end.at(-1).length()>= (kind==='mg'?200:320));
 for(let i=0;i<1200&&!s.lock;i++){posts.update(1/60);posts.fire(actor);}assert.ok(s.lock);
 for(let i=0;i<100;i++)posts.update(1/60);assert.ok(!s.lock);
 const n=end.length;blocked=true;posts.fire(actor);assert.equal(end.length,n);
});
