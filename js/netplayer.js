import {unpackOutfit,outfitKey} from './operators.js';
import {fitVisitor} from './visitor.js';
import {receiveStep} from './footfall.js';
import {releaseSuit} from './costume.js';
import { buildBlade,finish } from './blade.js';
// 远端玩家的本地实体：复制士兵模型 + 状态插值 + 命中上报（伤害由受害者本地结算）
// 与 Bot / Player 共享 game.entities 接口：chestPos/eyePos/hitTest/pos/team/name/alive
import * as THREE from 'three';
import { createSoldierModel, animateSoldier, makeNameTag, applyFlashTex } from './soldier.js';
import { buildGun } from './gunmodel.js';
import { damp } from './util.js';
import { bindArms,hitActor,moveAxes,poseHeldBlade,proneFits } from './bodyPose.js';
import { computeStats, WEAPONS } from './data.js';

const _a = new THREE.Vector3();

export class NetPlayer {
  constructor(game, o) {
    this.game = game;
    this.id = o.cid;                        // 不与 Bot.id 混用
    this.cid = o.cid;
    this.name = o.name || '玩家';
    this.team = o.team;
    this.weaponId = o.weaponId || 'm4';
    this.maxHp = 100; this.hp = 100; this.alive = true;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.kills = 0; this.deaths = 0; this.score = 0; this.streak = 0; this.captures = 0;
    this.revealT = 0; this.perks = new Set(); this.stats = computeStats(this.weaponId, {});
    // 联机 AI 的镜像：伤害要投给房主（AI 真身所在端），而不是这个虚拟 cid
    this.hitTo = o.hitTo || null;
    this.hitBot = o.hitBot != null ? o.hitBot : null;
    this.style=o.style||'ally';
    this.outfitKey=outfitKey({});
    this.model = createSoldierModel(this.style, this.weaponId, {}, 'none', this.hitBot==null?{}:{helmet:'standard'});
    applyFlashTex(this.model);
    this.model.root.visible = false;
    game.scene.add(this.model.root);
    if (o.tag) { this.tag = makeNameTag(this.name, '#6cf'); this.model.root.add(this.tag); }
    this.anim = { speed: 0, phase: Math.random() * 6, crouch: 0, pitch: 0, dead: false, deadT: 0, fallDir: 1, fallRoll: 0, recoil: 0 };
    this.startT = 0;
    this.tPos = new THREE.Vector3(); this.tYaw = 0; this.tPitch = 0; this.tCrouch = 0;
    this.hasState = false;
    this.flashT = 0;
    this.radius = 0.35;
  }
  // 状态包: [x,y,z, yaw,pitch, crouch(0..1), hp, alive01, kills, deaths, score, weaponId]
  applyState(d) {
    if(d[24]!==this.outfitKey&&this.hitBot==null)this.setOutfit(d[24]);
    this.tPos.set(d[0], d[1], d[2]);
    this.tYaw = d[3]; this.tPitch = d[4]; this.tCrouch = d[5]; this.tProne = Math.min(1, Math.max(0, +d[12] || 0)); this.anim.ride = d[13] || '';this.anim.slide=!!d[16];this.maxHp=100; this.stationId = Number.isInteger(d[14]) ? d[14] : -1;
    const a=this.anim;
    const nextAction=['reload','cook','throw','melee','switch','use'].includes(d[18])?d[18]:'';
    if(nextAction==='melee'&&a.action!=='melee')this.meleeBackhand=!this.meleeBackhand;
    const progress=Math.max(0,Math.min(1,(+d[19]||0)/100));
    if(a.action!==nextAction||progress<(this.actionTarget??0)-.12)a.progress=progress;
    a.action=nextAction;this.actionTarget=progress;
    this.peekTarget=Math.max(-1,Math.min(1,(+d[27]||0)/100));
    this.aimTarget=Math.max(0,Math.min(1,(+d[20]||0)/100));a.sprint=!!d[21];a.air=!!d[22];
    this.hp = d[6]; const alive = !!d[7];
    this.strikeSync=d.length>26;
    if(this.strikeSync){
      if(this.hasState&&this.alive)receiveStep(this.game,this,d[26],this.tPos);
      else this.footToken=d[26];
    }
    if(!this.hasState||(!this.alive&&alive)){
      this.pos.copy(this.tPos);this.yaw=this.tYaw;this.pitch=this.tPitch;
      this.crouchT=a.crouch=this.tCrouch;a.prone=this.tProne;
      this.model.root.position.copy(this.pos);this.model.root.rotation.y=this.yaw;
    }
    this.kills = d[8]; this.deaths = d[9]; this.score = d[10];
    if (this.weaponId !== d[11] && d[11]) this.setWeapon(d[11]);
    this.syncBlade(alive?d[15]:null);
    if (alive) { if (!this.alive) this.revive(); }
    else if (this.alive) this.die();
    this.hasState = true;
    this.tposT = this.game.time;
  }
  setOutfit(key,surface=null){
    const gear=unpackOutfit(key);if(!gear)return;
    const old=this.model;
    const next=createSoldierModel(this.style,this.weaponId,{},'none',gear);
    if(surface&&!fitVisitor(next,surface)){releaseSuit(next);return;}
    applyFlashTex(next);next.root.position.copy(old.root.position);next.root.quaternion.copy(old.root.quaternion);
    next.root.visible=old.root.visible;if(this.tag)next.root.add(this.tag);
    if(this.blade)next.torso.add(this.blade);
    old.root.removeFromParent();releaseSuit(old);this.model=next;this.gunGroup=null;
    this.game.scene.add(next.root);this.outfitKey=key;
  }
  syncBlade(id) {
    const key=typeof id==='string' && id===finish(id).id?id:null;
    if(this.model.gun)this.model.gun.visible=!key;
    if(this.bladeId===key)return;
    this.blade?.userData.dispose();this.blade=null;this.bladeId=key;
    if(!key)return;
    this.blade=buildBlade(key,false);this.blade.rotation.y=1.35;
    this.blade.position.set(.103,.405,-.36);this.model.torso.add(this.blade);
  }
  setWeapon(id) {
    if (!Object.hasOwn(WEAPONS,id))return;
    this.weaponId = id; this.stats = computeStats(id, {});
    const previous=this.gunGroup || this.model.gun;
    previous?.removeFromParent();
    previous?.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
    const info = buildGun(id, {}, 'none', { low: true, merge: true });
    info.group.updateMatrixWorld(true);
    this.model.gunRear = Math.max(0, new THREE.Box3().setFromObject(info.group).max.z);
    info.group.userData.gunRear = this.model.gunRear;
    info.group.position.set(0.08, 0.4, -0.24 - this.model.gunRear);
    this.model.torso.add(info.group);
    this.gunGroup = info.group;
    this.model.gun = info.group;
    bindArms(this.model,info);
    this.model.muzzle = info.muzzle;
    info.muzzle.add(this.model.flash);
  }
  die(fall) {
    this.alive = false; this.hp = 0;
    if(this.anim.dead){
      if(Array.isArray(fall)&&!this.anim.fall&&this.anim.deadT<.14){
        this.anim.fall=fall;this.model.falling=null;
      }
      return;
    }
    this.anim.dead = true; this.anim.deadT = 0;
    this.anim.fall=Array.isArray(fall)?fall:null;this.model.falling=null;
    this.model.flash.visible = false;
    if (this.tag) this.tag.visible = false;
  }
  revive() {
    this.model.falling=null;this.anim.fall=null;this.alive = true; this.anim.dead = false; this.anim.deadT = 0;
    this.model.root.rotation.set(0, this.yaw, 0);
    if (this.tag) this.tag.visible = true;
    this.model.root.visible = this.hasState;
  }
  markShot(suppressed) { this.anim.recoil=1;this.flashT = suppressed ? 0 : 0.05; if (!suppressed) this.revealT = 1.5; }

  eyeHeight() { return 1.62 - this.anim.crouch * 0.57 - (this.anim.prone || 0) * 0.60; }
  eyePos(out) { return out.set(this.pos.x, this.pos.y + this.eyeHeight(), this.pos.z); }
  chestPos(out) { return out.set(this.pos.x, this.pos.y + Math.max(0.24, this.eyeHeight() - 0.4), this.pos.z); }
  forward(out) { return out.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
  hitTest(o, d, maxT) {
    if (!this.alive || !this.hasState) return null;
    return hitActor(this,o,d,maxT);
  }
  // 被本地武器击中：只做本地表现，真正的结算发回受害者客户端
  takeDamage(dmg, info) {
    if (!this.alive) return false;
    info = info || {};
    this.hp -= dmg;
    this.anim.recoil = 0.6;
    if (this.game.damageNumber) this.game.damageNumber(this, dmg, info, this.hp <= 0);
    const net = this.game.net;
    const pl = this.game.player;
    const attacker = info.attacker;
    const hostBot = net?.isHost && attacker?.netCid != null;
    if (net && (attacker === pl || hostBot)) {
      net.dm(this.hitTo || this.cid, {
        e: 'hit', attackerBot: hostBot ? attacker.netCid : null, dmg: Math.round(dmg * 10) / 10, part: info.part || 'body',
        w: info.weapon || '', pen: info.penetration, quickSwap:!!info.quickSwap, h: !!info.head, exp: !!info.explosive, burn: !!info.burn, melee: !!info.melee,
        bot: this.hitBot != null ? this.hitBot : null,
        from: info.attacker ? [info.attacker.pos.x, info.attacker.pos.y, info.attacker.pos.z] : (info.point ? [info.point.x, info.point.y, info.point.z] : [0, 0, 0]),
      });
    }
    return this.hp <= 0;
  }
  stun() { }
  update(dt) {
    const A = this.anim;
    if (!this.hasState) { this.model.root.visible = false; return; }
    this.model.root.visible = true;
    // 近景才显示精致装饰，远处用合并后的低细节
    const me = this.game.player;
    if (this.model.setDetail && me) {
      const dx = this.pos.x - me.pos.x, dz = this.pos.z - me.pos.z;
      this.model.setDetail(dx*dx+dz*dz < (this.game.quality?.detail??26)**2);
    }
    if (this.alive) {
      const prevX = this.pos.x, prevY=this.pos.y, prevZ = this.pos.z;
      this.pos.x = damp(this.pos.x, this.tPos.x, 18, dt);
      this.pos.y = damp(this.pos.y, this.tPos.y, 18, dt);
      this.pos.z = damp(this.pos.z, this.tPos.z, 18, dt);
      if(this.game.effects?.weather?.splash){
        const dx=this.pos.x-prevX,dz=this.pos.z-prevZ;
        this.waterStride=(this.waterStride||0)+Math.hypot(dx,dz);
        if(this.waterStride>1.7){this.waterStride=0;this.game.effects.weather.splash(this.pos,'foot',Math.atan2(dx,dz));}
      }
      this.crouchT = damp(this.crouchT ?? (this.crouchT = this.tCrouch), this.tCrouch, 12, dt);
      A.crouch = this.crouchT; A.prone = damp(A.prone || 0, this.tProne || 0, 16, dt);
      if (this.tag) this.tag.position.y = 2.15 - 1.25 * A.prone;
      // yaw 最短路径
      this.yaw = this.approachAngle(this.yaw, this.tYaw, 14, dt);
      if(A.prone>.05&&!proneFits(this.game.world,this.pos,this.yaw)){A.prone=0;A.crouch=1;}
      this.pitch = damp(this.pitch, this.tPitch, 12, dt);
      const spd = (A.ride==='zip'?0:Math.hypot(this.pos.x-prevX, this.pos.z-prevZ,A.ride==='ladder'?this.pos.y-prevY:0)) / Math.max(dt,0.001);
      this.vel.set(this.tPos.x - this.pos.x, 0, this.tPos.z - this.pos.z).normalize();
      if(!this.strikeSync&&!A.ride&&!A.air&&A.prone<.5&&spd>.65&&spd<12){
        this.stride=(this.stride||0)+spd*dt;
        if(this.stride>1.52){this.stride=0;this.game.audio?.step?.(this.pos,this.game.world?.def?.surface,spd>4?.16:.095);}
      }
      A.speed=damp(A.speed||0,Math.min(spd,9),14,dt);A.phase+=dt*A.speed*2.2;
      A.aim=damp(A.aim||0,this.aimTarget??0,20,dt);
      A.peek=damp(A.peek||0,this.peekTarget??0,20,dt);
      A.progress=damp(A.progress||0,this.actionTarget??0,22,dt);
      moveAxes(A,this.vel,this.yaw);A.blade=!!this.blade;
      A.pitch = this.pitch;
      this.revealT -= dt; this.flashT -= dt;
      this.model.flash.visible = this.flashT > 0;

      A.recoil = damp(A.recoil, 0, 10, dt);
      A.backhand = !!this.meleeBackhand; A.heavy = false;
    } else {
      A.deadT += dt;
    }
    animateSoldier(this.model, A, dt);
    if(this.blade){
      this.model.gun.visible=false;this.blade.visible=this.alive&&A.ride!=='ladder';
      poseHeldBlade(this.model,this.blade);
    }
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
  }
  approachAngle(a, b, k, dt) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * (1 - Math.exp(-k * dt));
  }
  dispose() { this.blade?.userData.dispose();this.game.scene.remove(this.model.root);releaseSuit(this.model); }
}
