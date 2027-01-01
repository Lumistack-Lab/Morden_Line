import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {computeStats,normalizeKit} from '../js/data.js';
import {WeaponSystem} from '../js/weapons.js';
import {sanitizeBinds} from '../js/keybinds.js';
const sim=await import('../js/devices.js').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return {}});
const v=(x,y,z)=>new THREE.Vector3(x,y,z);

test('斜置机械瞄具侧瞄只旋转视野并保持主瞄具，不切换成备用瞄具',()=>{
  assert.equal(computeStats('m4',{under:'UB-09'}).altOptic,undefined);
  const stats=computeStats('m4',{optic:'OPT-02',under:'UB-09'});
  assert.equal(stats.backupSight,true);
  assert.equal(stats.altOptic,undefined);
  const info={optic:stats.optic,offsetParts:[{}]};
  const w={stats,id:'m4',att:{optic:'OPT-02',under:'UB-09'},info,sideAim:false,alt:false,focusZoom:null};
  const click=[];
  const ws=Object.assign(Object.create(WeaponSystem.prototype),{slots:[w],cur:0,state:'idle',adsT:0,game:{audio:{click:(...a)=>click.push(a)}}});
  const main=ws.viewOptic;
  assert.equal(main,'holo');
  assert.ok(ws.toggleOptic());
  assert.equal(ws.sideAim,true);assert.equal(ws.viewOptic,main);assert.equal(ws.w.alt,false);
  assert.equal(ws.zoomPower,1.2);assert.equal(ws.usesOpticLens,false);assert.equal(ws.usesReflexLens,false);
  assert.ok(ws.toggleOptic());
  assert.equal(ws.sideAim,false);assert.equal(ws.viewOptic,main);assert.equal(ws.zoomPower,stats.zoom);assert.equal(click.length,2);
});

test('改装倍率与夜视夹镜可反复切换，原配 AWP 的双段模式不覆盖改装',()=>{
  for(const [id,optic,z,z2,mode] of [['m4','OPT-06',3,1,'reddot'],['m4','OPT-13',4,4,'acog'],['awp','OPT-11',32,4,'sniper']]){
    const stats=computeStats(id,{optic});
    const ws=Object.assign(Object.create(WeaponSystem.prototype),{slots:[{stats,id,att:{optic},info:{optic:stats.optic}}],cur:0,state:'idle',game:{audio:{click(){}}}});
    assert.equal(ws.zoomPower,z);assert.ok(ws.aimInput({ads:true}));
    ws.adsT=1;
    if(z!==z2){assert.ok(!ws.toggleOptic());assert.ok(ws.adjustZoom(0));}else assert.ok(ws.toggleOptic());
    assert.equal(ws.viewOptic,mode);assert.equal(ws.zoomPower,z2);
    if(z!==z2){ws.adjustZoom(-1);assert.equal(ws.zoomPower,z);ws.adjustZoom(1);assert.equal(ws.zoomPower,z2);ws.adjustZoom(-1);}else assert.ok(ws.toggleOptic());
    assert.equal(ws.zoomPower,z);
  }
  assert.equal(sanitizeBinds({reload:'KeyB'}).changeOptic,'');
  assert.equal(sanitizeBinds({reload:'KeyL'}).light,'');
  assert.equal(Object.keys(normalizeKit('m4',{optic:'OPT-06',ammo:'AMM-04',muzzle:'MZL-03',stock:'heavy',under:'UB-01',rear:'rubber'})).length,6);
});

test('红外仅在夜视下显示；脚架在移动、悬空、贴墙时收拢',()=>{
  assert.equal(typeof sim.canBrace,'function');
  const pl={onGround:true,vel:v(0,0,0),crouchT:1};
  assert.equal(sim.canBrace(pl,false),true);assert.equal(sim.canBrace(pl,true),false);
  assert.equal(sim.canBrace({...pl,onGround:false},false),false);
  assert.equal(sim.canBrace({...pl,vel:v(1,0,0)},false),false);
  const ir=computeStats('m4',{laser:'IL-04'});
  assert.ok(!sim.dotVisible(ir,false)&&sim.dotVisible(ir,true));
});

test('声音半径、持续使用积热与弹种护甲效果由实际改装驱动',()=>{
  assert.equal(typeof sim.acoustics,'function');
  const base=computeStats('m4'),soft=computeStats('m4',{muzzle:'MZL-06'}),vent=computeStats('m4',{muzzle:'MZL-07'});
  assert.ok(sim.acoustics(soft)<sim.acoustics(vent) && sim.acoustics(vent)<sim.acoustics(base));
  assert.ok(sim.warmth(soft)>sim.warmth(vent) && sim.warmth(vent)>sim.warmth(base));
  assert.equal(sim.armorFactor(1,1.45),1);assert.ok(sim.armorFactor(.72,1.45)>.72 && sim.armorFactor(.72,.55)<.72);
});

test('重装套件影响对局参数，锁定只能选中可见的正确单位，烟幕或掉线取消',()=>{
  assert.equal(typeof sim.findMark,'function');
  const player={team:0}, enemy={team:1,isAir:true,alive:true,pos:v(0,0,-22)},truck={kind:'truck',alive:true,x:0,z:-8};
  const game={camera:new THREE.PerspectiveCamera(),player,world:{props:[truck],raycast(){return null}},entities:[player,enemy],effects:{smokeBlocks(){return false}}};
  const air=computeStats('stinger'),ground=computeStats('javelin',{kit:'KIT-HW-03'});
  assert.equal(sim.findMark(game,air),enemy);assert.equal(sim.findMark(game,ground),truck);
  enemy.team=0;assert.equal(sim.findMark(game,air),null);enemy.team=1;
  game.effects.smokeBlocks=()=>true;assert.equal(sim.findMark(game,air),null);
  game.effects.smokeBlocks=()=>false;truck.alive=false;assert.equal(sim.findMark(game,ground),null);
  assert.equal(ground.trajectory,'top');assert.ok(ground.lockTime>computeStats('javelin').lockTime);
  const r=sim.payload('rpg','KIT-HW-01');assert.ok(r.blastRadius>6 && r.dmgNear<170);
  assert.equal(sim.payload('law','KIT-HW-04').blastRadius,5);assert.equal(sim.payload('mk19').trajectory,'arc');
});


import {Projectile} from '../js/combat.js';
import {Player} from '../js/player.js';
test('对局实际使用对应改装数值及护甲效果，网络视效不重复结算',()=>{
  const p=Object.assign(Object.create(Player.prototype),{game:{audio:{hurt(){}}},punch(){},hp:100,bodyMul:.72,alive:true,dmgMul:1});
  p.takeDamage(50,{penetration:1.45});assert.ok(p.hp<64);
  let hits=0,name,damage;
  const target={alive:true,team:1,chestPos:o=>o.set(0,.4,0),takeDamage(d,info){++hits;name=info.weapon;damage=d;}};
  const game={scene:new THREE.Scene(),entities:[target],audio:{explosion(){},click(){}},effects:{explosion(){},spark(){}},world:{lineBlocked:()=>false},makeNoise(){}};
  for(const [netVis,age] of [[true,.2],[false,.01],[false,.2]]){
    const shot=Object.assign(Object.create(Projectile.prototype),{alive:true,game,age,mesh:new THREE.Group(),type:'rocket',pos:v(0,0,0),owner:{team:0},payload:sim.payload('mgl','KIT-HW-06'),netVis});
    shot.detonate();
  }
  assert.equal(hits,1);assert.equal(name,computeStats('mgl').name);assert.equal(damage,computeStats('mgl',{kit:'KIT-HW-06'}).dmgNear);
});
