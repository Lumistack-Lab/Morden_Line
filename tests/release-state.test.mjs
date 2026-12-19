import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {Group} from 'three';
import {Player} from '../js/player.js';
import {WeaponSystem} from '../js/weapons.js';
import {sanitizeBinds} from '../js/keybinds.js';
function weapons(){
 const slot=id=>({id,stats:{fire:'auto',ads:.2},att:{},info:{optic:'sniper'},group:new Group(),mag:5,flash:{},lamp:{visible:true},laserDot:{visible:true}});
 return Object.assign(Object.create(WeaponSystem.prototype),{game:{audio:{ui(){},click(){}}},owner:{alive:true,hasPerk:()=>false},holder:new Group(),state:'idle',cur:0,slots:[slot('awp'),slot('m4')],stateT:0,cool:0,cycleT:0,updateViewmodel(){},fire(){this.w.mag--;}});
}
test('holstering does not skip cycling; holstered timers still drain',()=>{
 const ws=weapons();ws.cycleT=ws.cool=1.5;ws.switchTo(1);ws.update(.4,{});ws.switchTo(0);
 assert.ok(Math.abs(ws.cycleT-1.1)<1e-6);assert.equal(ws.cool,ws.cycleT);
 ws.update(.6,{fire:true});assert.equal(ws.w.mag,5);ws.update(.55,{fire:true});assert.equal(ws.w.mag,4);
});
test('cancelling a live grenade consumes the held trigger until release',()=>{
 const ws=weapons();ws.cur=1;Object.assign(ws,{state:'cook',throwArmT:0,cooking:true,grenade:{type:'frag',fuse:2},releaseGrenade(){this.grenade=null;}});
 ws.update(.02,{reloadPressed:true,fire:true});ws.update(.02,{fire:true});assert.equal(ws.w.mag,5);
 ws.update(.02,{});ws.update(.02,{fire:true});assert.equal(ws.w.mag,4);
});
test('death extinguishes world devices immediately',()=>{
 const ws=weapons(),p=Object.assign(Object.create(Player.prototype),{ws,alive:true,hp:1,bodyMul:1,dmgMul:1,stats:{deaths:0},game:{audio:{hurt(){}},onKill(){}},punch(){}});
 assert.equal(p.takeDamage(5,{}),true);assert.ok(!ws.w.lamp.visible&&!ws.w.laserDot.visible);
});
test('keep legacy actions when suggested replacement keys are taken',()=>{
 const b=sanitizeBinds({lethal:'KeyG',swap:'KeyE',streak1:'Digit3',ping:'Digit6'});
 assert.equal(b.lethal,'KeyG');assert.equal(b.support,'');assert.equal(b.streak1,'Digit3');assert.equal(b.blade,'');
});
test('temporary port announces a reachable address',{timeout:8000},async()=>{
 const child=spawn(process.execPath,['server.mjs','0'],{cwd:new URL('../',import.meta.url),env:{...process.env,MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0'}});
 try{let log='';for await(const c of child.stdout){log+=c;const m=log.match(/localhost:(\d+)\r?\n/);if(m){assert.ok(+m[1]>0);assert.equal((await fetch(`http://127.0.0.1:${m[1]}/version`)).status,200);return;}}assert.fail(log);}finally{child.kill();}
});
test('failure to listen releases background timers',async()=>{
 const script=`import {Server} from 'node:net';Server.prototype.listen=function(){queueMicrotask(()=>this.emit('error',Object.assign(new Error('occupied'),{code:'EADDRINUSE'})));return this};await import('./server.mjs')`;
 const child=spawn(process.execPath,['--input-type=module','-e',script],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'8080'},timeout:2500});let err='';child.stderr.on('data',d=>err+=d);
 const [rc,signal]=await once(child,'close');assert.match(err,/Unable to start server on port 8100/);assert.equal(signal,null);assert.equal(rc,1);
});
test('blocked storage and quota errors leave a usable session',async()=>{
 const {store}=await import('../js/storage.js');const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 try{Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('denied','SecurityError')}});
 assert.equal(store.getItem('test'),null);store.setItem('test','a');assert.equal(store.getItem('test'),'a');
 Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=> 'old',setItem(){throw new DOMException('full','QuotaExceededError')}},configurable:true});
 store.setItem('test','b');assert.equal(store.getItem('test'),'b');store.removeItem('test');assert.equal(store.getItem('test'),null);
 }finally{if(before)Object.defineProperty(globalThis,'localStorage',before);else delete globalThis.localStorage;}
});
