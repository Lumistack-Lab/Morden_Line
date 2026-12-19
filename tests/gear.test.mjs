import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WeaponSystem} from '../js/weapons.js';
const blade=await import('../js/blade.js').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return {}});
const motion=await import('../js/motion.js').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return {}});
test('30 mapped blade finishes with real geometry and 35 base melee, blocked by wall',()=>{
 assert.equal(blade.FINISHES?.length,30);assert.equal(new Set(blade.FINISHES.map(x=>x.id)).size,30);
 const shapes=new Set();for(const f of blade.FINISHES){const g=blade.buildBlade(f.id,false);assert.ok(g.getObjectByName('edge').geometry.attributes.position.count>20);shapes.add(g.userData.profile);g.userData.dispose();}assert.ok(shapes.size>=5);
 const ws=Object.create(WeaponSystem.prototype);let hp=100,wall=true;
 const target={alive:true,team:'B',chestPos:v=>v.set(0,0,-1),takeDamage:d=>{hp-=d}};
 Object.assign(ws,{owner:{team:'A'},game:{camera:new THREE.PerspectiveCamera(),entities:[target],world:{raycast(){return null},lineBlocked(){return wall}},hud:{hitmarker(){}},audio:{hit(){}},effects:{blood(){}}}});
 ws.doMelee();assert.equal(hp,100);wall=false;ws.doMelee();assert.equal(hp,65);
});
test('reload signatures vary by feed; insertion is not the same event as cycling',()=>{
 assert.equal(typeof motion.reloadSpec,'function');
 const kinds=new Set(['belt','drum','top','helical','straight','curved','twin'].map(feed=>motion.reloadSpec({id:'m4',stats:{shellReload:feed==='twin'},info:{feed}}).kind));
 assert.ok(kinds.size>=6);
 const w={id:'m4',mag:3,reserve:5,info:{feed:'straight'},stats:{mag:30,fire:'auto',reload:2}};
 const ws={w,state:'reload',stateT:1.8,stateDur:2,game:{audio:{reload(){}}},reloadStage:0};
 motion.advanceReload(ws,{});assert.equal(w.mag,8);assert.equal(w.reserve,0);assert.equal(ws.state,'reload');ws.stateT=2.1;motion.advanceReload(ws,{});assert.equal(w.mag,8);assert.equal(ws.state,'idle');
});
test('AWP right-click scopes, V/wheel adjusts focal length, fire unscopes then resumes zoom',()=>{
 const ws=Object.create(WeaponSystem.prototype);Object.assign(ws,{slots:[{id:'awp',stats:{zoom:6},info:{optic:'sniper'}}],cur:0,owner:{},game:{audio:{click(){}},hud:{popup(){}}},cycleT:0,state:'idle',scopeOn:false,scopeHigh:false,adsT:1});
 assert.equal(typeof ws.aimInput,'function');assert.ok(ws.aimInput({adsPressed:true}));assert.equal(ws.zoomPower,3.2);
 assert.ok(ws.canAdjustZoom());assert.ok(ws.adjustZoom(-1));assert.equal(ws.zoomPower,3.2);
 assert.ok(ws.adjustZoom(1));assert.equal(ws.zoomPower,8);
 assert.ok(ws.adjustZoom(0));assert.equal(ws.zoomPower,3.2);
 assert.ok(ws.adjustZoom(0));assert.equal(ws.zoomPower,8);
 ws.cycleT=1;assert.ok(!ws.aimInput({}));ws.cycleT=0;assert.ok(ws.aimInput({}));assert.equal(ws.zoomPower,8);
 assert.ok(!ws.aimInput({adsPressed:true}));assert.ok(!ws.aimInput({}));
});

import {NetPlayer} from '../js/netplayer.js';
test('remote blade swaps are reversible and ignore unknown appearance keys',()=>{
 const remote=Object.assign(Object.create(NetPlayer.prototype),{model:{torso:new THREE.Group(),gun:new THREE.Group()}});
 assert.equal(typeof remote.syncBlade,'function');remote.syncBlade('k45');assert.equal(remote.model.gun.visible,false);
 const old=remote.blade;remote.syncBlade('k45');assert.equal(old,remote.blade);
 remote.syncBlade('invalid');assert.equal(remote.model.gun.visible,true);assert.equal(old.parent,null);
});
test('knife edge points up and forward, with opposite cuts and stable recovery',()=>{
 const ws={knifeRig:new THREE.Group(),state:'idle',stateDur:.39,stateT:0,bladeEquipped:true,bobPhase:0};
 const tip=()=>{blade.poseBlade(ws,.01);return ws.knifeRig.localToWorld(new THREE.Vector3(.3,0,0));};
 const rest=tip(),axis=rest.clone().sub(ws.knifeRig.position);assert.ok(axis.y>.12&&axis.z<-.15);
 for(const backhand of [false,true]){Object.assign(ws,{state:'melee',backhand,stateT:.07});const a=tip();ws.stateT=.17;const b=tip();assert.ok((b.x-a.x)*(backhand?1:-1)>.22);ws.stateT=.39;assert.ok(tip().distanceTo(rest)<.001);}
});
