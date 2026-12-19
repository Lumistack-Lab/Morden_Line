import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Group} from 'three';
import {World} from '../js/world.js';
import {Projectile} from '../js/combat.js';
import * as arc from '../js/trajectory.js';
import {WeaponSystem} from '../js/weapons.js';
const world=Object.assign(Object.create(World.prototype),{boxes:[{x0:-4,x1:4,y0:0,y1:5,z0:-4.04,z1:-4}]});
const pos=new Vector3(0,1.65,0),vel=new Vector3(.3,2,-14);
for(const type of ['frag','semtex','molotov','smoke','flash'])test('projected endpoint matches live fixed-step '+type+' through a thin wall and bounce',()=>{
 assert.equal(typeof arc.predictThrow,'function');const fuse=type==='frag' ? .74 : 1.6;
 const prediction=arc.predictThrow(world,type,pos,vel,fuse);
 assert.ok(prediction.points.length>2 && prediction.points.every(p=>p.z>=-4));
 const p=Object.assign(Object.create(Projectile.prototype),{game:{world,audio:{click(){},bounce(){}},effects:{smokeGrenade(){}}},type,pos:pos.clone(),vel:vel.clone(),mesh:new Group(),age:0,fuse,alive:true,bounces:0,detonate(){this.alive=false}});
 for(let i=0;i<900&&p.alive&&!p.smoking;i++)p.update([.05,.007,.016][i%3]);
 assert.ok(!p.alive||p.smoking);assert.ok(p.pos.distanceTo(prediction.end)<.0001,`${type}: ${p.pos.toArray()} != ${prediction.end.toArray()}`);
 if(type==='frag')assert.ok(Math.abs(p.age-fuse)<.012);
});
test('frag is safe before committing, then cooks, drops live on switch and bursts on timeout',()=>{
 assert.equal(typeof WeaponSystem.prototype.handlePin,'function');
 const s=Object.create(WeaponSystem.prototype);let released=[];
 Object.assign(s,{game:{audio:{click(){}}},owner:{hasPerk:()=>false},state:'cook',grenade:{type:'frag'},throwArmT:0,throwStyle:'high',releaseGrenade(style,drop){released.push([this.grenade.fuse,drop]);this.grenade=null;},hideNade(){}});
 s.handlePin(.4,{});assert.ok(!s.cooking);s.handlePin(.1,{fire:true,firePressed:true});s.handlePin(1,{fire:true});assert.ok(s.cooking&&s.grenade.fuse<=2);s.cancelThrow();assert.equal(released[0][1],true);
 s.grenade={type:'frag'};s.state='cook';s.handlePin(.02,{firePressed:true,fire:true});s.handlePin(3.1,{fire:true});assert.equal(released.length,2);assert.equal(released[1][0],0);
});
