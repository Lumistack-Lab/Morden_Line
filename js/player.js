import {proneFits} from './bodyPose.js';
import {sightKick} from './wheel.js';
import {footfall} from './footfall.js';
import {releaseSuit} from './costume.js';
import {hitActor,turnSlide} from './actorMotion.js';
import {armorFactor,hideDevice} from './devices.js';
import {carryFactor} from './field.js';
import { catchLadder, nearLink, startRide, advanceRide } from './traversal.js';
// 玩家控制器
import * as THREE from 'three';
import { WeaponSystem } from './weapons.js';
import { clamp, damp, lerp, raySphere, rayAABB, DEG, MAX_VIEW_PITCH, injurySpeed } from './util.js';
import { WEAPONS, LETHALS, TACTICALS, gearOf } from './data.js';
import { createSoldierModel, animateSoldier, applyFlashTex } from './soldier.js';
import { fallPacket, moveAxes, poseHeldBlade } from './bodyPose.js';
import { buildBlade } from './blade.js';

// 滑铲结束后到下一次可滑铲的最短间隔（秒）；滑铲本身持续 SLIDE_DURATION 秒。
export const SLIDE_DURATION = 0.82;
export const SLIDE_INTERVAL = 0;
const TP_DISTANCE = 3.2, TP_SHOULDER = 0.55;
const _tpPivot = new THREE.Vector3(), _tpBack = new THREE.Vector3();

// 11 m/s impact tolerance; a normal jump or a controlled chute landing is safe.
export const fallDamage=vy=>vy>=-11?0:Math.floor((vy*vy-121)/3.6);

export class Player {
  constructor(game, opts) {
    this.game = game;
    this.isPlayer = true;
    this.name = opts.name || '你';
    this.team = opts.team || 'A';
    this.pos = opts.pos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = opts.yaw || 0; this.pitch = 0;
    this.maxHp = 100; this.hp = 100; this.alive = true;
    this.proneT = 0; this.prone = false; this.ride = null; this.crouchT = 0; this.crouching = false; this.sprinting = false; this.sprintFov = 0; this.sliding = false; this.slideT = 0; this.slideCooldown = 0; this.slideBuffer = 0;
    // 本地视角：默认第一人称，按视角键（默认 P）切换到第三人称。
    this.thirdPerson = false;
    this.avatar = null; this.avatarBlade = null; this._avatarKey = ''; this._avatarAnim = null; this._deathFall = null;
    this.onGround = true; this.eyeH = 1.62; this.eyeSmooth = this.pos.y + 1.62;
    this.dmgT = 99; this.shakeT = 0; this.shakeAmt = 0; this.punchV = 0; this.landDip = 0;
    this.stepDist = 0; this.revealT = 0;
    this.perks = new Set(opts.perks || []);
    this.stats = { kills: 0, deaths: 0, shots: 0, hits: 0, headshots: 0, score: 0, streak: 0, assists: 0, captures: 0 };
    this.dmgMul = opts.dmgMul || 1;
    // 配装头盔/防弹衣：头部与躯干减伤、移动速度倍率（未配置配装时保持 1，不影响战役）
    this.headMul = 1; this.bodyMul = 1; this.gearSpeed = 1;
    this.ws = new WeaponSystem(game, this);
    this.lethal = null; this.tactical = null;
    this.lastAttacker = null;
    this.interactHold = 0;
    this.vault = null;
    this.chute = null;     // 降落伞（高空主动开收）
    this.radius = 0.35;
  }
  hasPerk(id) { return this.perks.has(id); }
  equip(loadout) {
    // loadout: {primary:{id,att,camo}, secondary:{...}, lethal, tactical, perks}
    this.perks = new Set(loadout.perks || []);
    const list = [loadout.primary];
    if (loadout.secondary) list.push(loadout.secondary);
    this.ws.setLoadout(list,loadout.gear);if(loadout.blade)this.ws.setBlade(loadout.blade);
    const L = LETHALS.find(l => l.id === loadout.lethal), T = TACTICALS.find(t => t.id === loadout.tactical);
    // 投掷物：基础数量 + 配装加成 + 技能加成（军需官 +1 致命，战术投掷 +2 战术）
    const extraLethal = (loadout.extraLethal || 0) + (this.hasPerk('quartermaster') ? 1 : 0);
    const extraTac = (loadout.extraTac || 0) + (this.hasPerk('quartermaster') ? 1 : 0) + (this.hasPerk('tactician') ? 2 : 0);
    this.lethal = L ? { id: L.id, name: L.name, count: L.count + extraLethal, max: L.count + extraLethal } : null;
    this.tactical = T ? { id: T.id, name: T.name, count: T.count + extraTac, max: T.count + extraTac } : null;
    // 补给计时器：基础每 40 秒补一个致命、每 32 秒补一个战术；军需官让两者减半
    this.lethalT = 0; this.tacT = 0;
    // 头盔 / 防弹衣数值：只在配装明确携带 gear 时生效
    const gear = loadout.gear || {};
    const H = gear.helmet ? gearOf(gear.helmet, 'helmet') : null;
    const V = gear.vest ? gearOf(gear.vest, 'vest') : null;
    this.headMul = 1 - (H ? H.headArmor : 0);
    this.bodyMul = 1 - (V ? V.bodyArmor : 0);
    this.gearSpeed = (H ? H.mobility : 1) * (V ? V.mobility : 1);
    this.loadout = loadout;
    if (this.avatar) this.disposeAvatar();
  }
  respawn(pos, yaw) {
    if (this.mounted) this.game.mode?.stations?.leave(this);
    this.pos.copy(pos); this.vel.set(0, 0, 0); this.slideBlend=0;this.yaw = yaw; this.pitch = 0;
    this.hp = this.maxHp; this.alive = true; this.dmgT = 99; this.proneT = 0; this.prone = false; this.ride = null; this.crouchT = 0; this.crouching = false; this.sliding = false; this.slideCooldown = 0; this.slideBuffer = 0;
    this._deathFall = null;
    if (this._avatarAnim) { Object.assign(this._avatarAnim, { dead: false, deadT: 0, fall: null }); }
    if (this.avatar) { this.avatar.falling = null; this.avatar.posed = false; this.avatar.root.visible = false; }
    this.lastEyeBase=pos.y; this.eyeAir=false; this.eyeSmooth = pos.y + 1.62; this.stats.streak = 0;
    this.ladderLock=0; this.travelHint=''; this.onGround=true;
    this.vault = null;
    if (this.chute) this.stowChute();
    if (this.ws.nadeRig) this.ws.hideNade();
    this.ws.grenade = null;this.ws.cooking=false; this.ws.state = 'idle';
    this.ws.clearZoom();this.ws.showCurrent();
    this.ws.fullAmmo();
    if (this.lethal) this.lethal.count = this.lethal.max;
    if (this.tactical) this.tactical.count = this.tactical.max;
    this.lethalT = 0; this.tacT = 0;
    this.ws.state = 'switch'; this.ws.stateT = 0; this.ws.stateDur = 0.5; this.ws.adsT = 0;
    this.updateAvatar(0);
  }
  // ---------- 第一 / 第三人称视角 ----------
  get thirdPersonActive() { return !!(this.thirdPerson && !this.mounted); }
  toggleView() { this.setThirdPerson(!this.thirdPerson); return this.thirdPerson; }
  setThirdPerson(on) {
    on = !!on;
    if (this.thirdPerson === on) return;
    this.thirdPerson = on;
    if (on) {
      if (this.avatar) { this.avatar.posed = false; this.avatar.root.visible = !!(this.alive && !this.mounted); }
      else if (this.alive) this.ensureAvatar();
    } else if (this.avatar) this.avatar.root.visible = false;
    this.game.scopeState = null;
    this.game.hud?.popup?.(on ? '第三人称视角' : '第一人称视角', '#9cf');
    this.game.audio?.click?.(on ? 760 : 920, 0.05, 0.16);
  }
  avatarKey() {
    const ws = this.ws, w = ws?.w;
    if (!ws || !w) return '';
    const gear = (this.loadout && this.loadout.gear) || {};
    const style = this.game?.playerSleeve === 'fab_snowA' ? 'snowA' : 'ally';
    return [style, gear.helmet || '', gear.vest || '',gear.model,gear.tint,w.id, JSON.stringify(w.att || {}), w.camo || 'none', ws.skinId || ''].join('|');
  }
  ensureAvatar() {
    if (!this.alive || this.mounted) return null;
    const game = this.game, ws = this.ws, w = ws?.w, scene = game?.scene;
    if (!scene || !ws || !w) return null;
    const key = this.avatarKey();
    if (this.avatar && this._avatarKey === key) return this.avatar;
    this.disposeAvatar();
    const gear = (this.loadout && this.loadout.gear) || {};
    const style = game.playerSleeve === 'fab_snowA' ? 'snowA' : 'ally';
    const model = createSoldierModel(style, w.id, w.att || {}, w.camo || 'none', gear);
    applyFlashTex(model);
    model.root.visible = false;
    scene.add(model.root);
    this.avatar = model; this._avatarKey = key; this.avatarBlade = null;
    this._avatarAnim = { speed: 0, phase: ws.bobPhase || 0, crouch: this.crouchT || 0, prone: this.proneT || 0,
      slide: false, pitch: this.pitch || 0, dead: false, deadT: 0, fallDir: 1, fallRoll: 0, recoil: 0,
      side: 0, forward: 1, ride: '', sprint: false, air: false, aim: 0, action: '', progress: 0, blade: false, fall: null };
    if (ws.skinId) {
      const blade = buildBlade(ws.skinId, false);
      blade.position.set(.105, .4, -.36);
      blade.rotation.y = 1.35;
      model.torso.add(blade);
      this.avatarBlade = blade;
    }
    return model;
  }
  disposeAvatar() {
    if (this.avatarBlade) { this.avatarBlade.userData.dispose?.(); this.avatarBlade = null; }
    if (this.avatar) {
      this.avatar.gun?.traverse(o => { if (o.isMesh && !o.userData.shared) o.geometry?.dispose?.(); });
      this.avatar.root.removeFromParent();releaseSuit(this.avatar); this.avatar = null;
    }
    this._avatarKey = ''; this._avatarAnim = null;
  }
  dispose() { this.disposeAvatar(); }
  localMuzzle(out) {
    if (!this.avatar) return null;
    this.avatar.root.updateMatrixWorld(true);
    return this.avatar.muzzle.getWorldPosition(out);
  }
  updateAvatar(dt,forRecording=false) {
    // 切换主/副武器或更换配件后按当前配装重建第三人称模型。
    if (this.alive && (this.thirdPerson||forRecording) && !this.mounted) this.ensureAvatar();
    const model = this.avatar;
    if (!model) return;
    const visible = !!(this.alive && (this.thirdPerson||forRecording) && !this.mounted);
    model.root.visible = visible;
    if (!visible) return;
    const ws = this.ws, A = this._avatarAnim;
    if (!this.alive) {
      A.dead = true; A.deadT = (A.deadT || 0) + dt; A.fall = this._deathFall || null;
      A.crouch = this.crouchT || 0; A.prone = this.proneT || 0; A.slide = !!this.sliding;
      model.flash.visible = false; model.falling = null;
      if (this.avatarBlade) this.avatarBlade.visible = false;
      if (model.gun) model.gun.visible = true;
      model.root.position.copy(this.pos); model.root.rotation.set(0, this.yaw, 0);
      animateSoldier(model, A, dt);
      return;
    }
    A.dead = false; A.deadT = 0; A.fall = null; model.falling = null;
    A.speed = Math.min(Math.hypot(this.vel.x, this.vel.z), 14);
    A.phase = ws?.bobPhase || 0;
    A.crouch = this.crouchT || 0; A.prone = this.proneT || 0; A.slide = !!this.sliding;
    A.ride = this.ride?.type || (this.vault ? 'vault' : '');
    A.sprint = !!this.sprinting; A.peek=this.lean||0;
    A.air = !this.onGround && !this.ride && !this.vault && !this.chute;
    A.pitch = this.pitch || 0; A.aim = ws?.adsT || 0;
    A.action = ws?.state || ''; A.progress = ws?.stateDur ? ws.stateT / ws.stateDur : 0;
    A.blade = !!ws?.bladeEquipped;
    A.backhand = !!ws?.backhand; A.heavy = !!ws?.heavyMelee;
    A.recoil = Math.min(1, (ws?.vmKick || 0) * 7);
    moveAxes(A, this.vel, this.yaw);
    model.root.position.copy(this.pos); model.root.rotation.set(0, this.yaw, 0);
    model.flash.visible = !!(ws && ws.flashT > 0 && !A.blade);
    animateSoldier(model, A, dt);
    if (model.gun) model.gun.visible = !A.blade;
    if (this.avatarBlade) {
      const showBlade = A.blade && A.ride !== 'ladder';
      this.avatarBlade.visible = showBlade;
      if (showBlade) poseHeldBlade(model, this.avatarBlade);
    }
  }
  eyePos(out) { return out.set(this.pos.x, this.pos.y + this.curEye(), this.pos.z); }
  chestPos(out) { return out.set(this.pos.x, this.pos.y + Math.max(0.24, this.curEye() - 0.4), this.pos.z); }
  curEye() { return lerp(1.62, 1.05, this.crouchT) - 0.60 * this.proneT; }
  forward(out) { return out.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
  hitTest(o,d,maxT){return hitActor(this,o,d,maxT);}
  takeDamage(dmg, info) {
    if (!this.alive || this.game.godMode || this.game.playMode==='spectator') return false;
    // 头盔挡爆头、防弹衣挡躯干（爆炸与燃烧按躯干结算）
    if(this.game.mode?.cfg?.filming && info.explosive && info.attacker && info.attacker!==this && info.attacker.team!==this.team)dmg*=.5;
    if(this.game.infiniteHealth)this.hp=this.maxHp;
    else this.hp -= info.fallDamage ? dmg : dmg * this.dmgMul * armorFactor(info.head ? this.headMul : this.bodyMul,info.penetration);
    this.dmgT = 0;
    this.lastAttacker = info.attacker;
    if (info.attacker && info.attacker.pos) this.game.hud.damageFrom(info.attacker.pos);
    else if (info.point) this.game.hud.damageFrom(info.point);
    if (!info.burn || Math.random() < 0.1) this.game.audio.hurt();
    this.punch(0.02);
    if (this.hp <= 0) {
      this.hp = 0; this.alive = false; this.stats.deaths++;
      if(this.game.pings)this.game.pings=this.game.pings.filter(p=>!p.echo||p.by!==this.game.pingOwner());
      this.lean=0;
      this._deathFall = fallPacket(this, info || {});
      if (this._avatarAnim) { this._avatarAnim.dead = true; this._avatarAnim.deadT = 0; this._avatarAnim.fall = this._deathFall; }
      hideDevice(this.ws.w);
      this.ws.cancelThrow();
      if (this.mounted) this.game.mode?.stations?.leave(this);
      this.game.onKill(info.attacker, this, info.weapon, info.head, info);
      return true;
    }
    return false;
  }
  shake(a) { const cur = this.shakeT > 0 ? this.shakeAmt * (this.shakeT / 0.6) : 0; this.shakeAmt = Math.max(cur, a); this.shakeT = 0.6; }
  chuteInput(world,pressed) {
    if (!pressed || this.onGround) return;
    if (this.chute) { this.stowChute(); return; }
    const below=world.groundHeight(this.pos.x,this.pos.z,this.pos.y+.05,this.radius,.1);
    if (this.pos.y-below>4.5) this.deployChute();
  }
  deployChute() {
    if (this.chute) return;
    const game = this.game;
    const g = new THREE.Group();
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x5f6b3a, roughness: 0.9, side: THREE.DoubleSide })
    );
    canopy.scale.set(2.7, 1.0, 1.9);
    g.add(canopy);
    const lm = new THREE.LineBasicMaterial({ color: 0x1a1a1a });
    for (const [ax, az] of [[-1.9, -1.2], [1.9, -1.2], [-1.9, 1.2], [1.9, 1.2]]) {
      const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, 0.15, az), new THREE.Vector3(0, -2.9, 0)]);
      g.add(new THREE.Line(lg, lm));
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    game.scene.add(g);
    this.chute = g;
    this.vel.y = Math.max(this.vel.y, -7);           // 开伞瞬间把下坠速度拉回来一点
    game.hud.popup('降落伞已展开', '#9cf');
    game.audio.whoosh(this.pos);
    game.audio.loop('chute', 'wind', 0.22);
    this.updateChute();
  }
  updateChute() {
    if (!this.chute) return;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    this.chute.position.set(this.pos.x + fx * 0.9, this.pos.y + 3.2, this.pos.z + fz * 0.9);
    this.chute.rotation.y = this.yaw;
  }
  stowChute() {
    if (!this.chute) return;
    this.game.scene.remove(this.chute);
    this.chute.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.chute = null;
    this.game.audio.stopLoop('chute');
  }
  // 翻越窗洞：从窗外直接跨进屋内（近窗按跳跃触发）
  tryVault() {
    const gliding = !this.onGround && !!this.chute;
    if (this.vault || this.ride || (!this.onGround && !gliding)) return false;
    const w = this.game.world.findVaultWindow(this.pos, this.yaw, gliding);
    if (!w) return false;
    if (gliding) this.stowChute();
    this.vault = {
      t: 0, dur: gliding?.38:.43, speed:clamp(Math.hypot(this.vel.x,this.vel.z),1.4,5.2),
      cross:Math.hypot(this.pos.x-w.win.x,this.pos.z-w.win.z), air: w.air, sill:w.sill,top:w.win.y1,
      from: this.pos.clone(),
      to: new THREE.Vector3(w.x, w.y, w.z),
      arc: Math.max(0.35, w.sill - (this.pos.y + w.y) * .5 + 0.25),
    };
    this.vel.y=0;
    this.sprinting = false; this.sliding = false; this.crouching = false;
    this.game.audio.whoosh(this.pos);
    this.ws.state = this.ws.state === 'reload' ? 'idle' : this.ws.state;
    return true;
  }
  updateVault(dt) {
    const v = this.vault;
    v.t += dt;
    const k = Math.min(1, v.t / v.dur);
    const ease=u=>{u=Math.min(1,Math.max(0,u));return u*u*(3-2*u);};
    const contact=v.cross/(v.cross+1.25),u=Math.max(.08,contact-.17),a=Math.min(.84,contact+.19);
    const horizontal=k*.56+.44*ease(k),rise=ease(k/u),fall=ease((k-a)/(1-a));
    const x=this.pos.x,z=this.pos.z;
    this.pos.x=lerp(v.from.x,v.to.x,horizontal);this.pos.z=lerp(v.from.z,v.to.z,horizontal);
    this.pos.y=lerp(lerp(v.from.y,v.sill+.06,rise),v.to.y,fall);
    if(dt>0)this.vel.set((this.pos.x-x)/dt,0,(this.pos.z-z)/dt);
    this.onGround = false;
    this.updateAvatar(dt);
    // 翻越途中仍让枪跟随视角，避免手臂卡在半空
    this.ws.update(dt, { mdx: 0, mdy: 0, ads: false, fire: false });
    this.updateCamera(dt);
    if (k >= 1) {
      this.pos.copy(v.to);
      this.vault = null;
      this.onGround = !v.air;
      const dx=v.to.x-v.from.x,dz=v.to.z-v.from.z,len=Math.hypot(dx,dz)||1;
      this.vel.set(dx/len*v.speed,v.air?-1.2:0,dz/len*v.speed);
    }
  }
  punch(a) { this.punchV += a; }
  cancelSprint() { this.sprinting = false; this.sprintLock = 0.25; }

  steerSlide(dt) {
    turnSlide(this,dt);
  }
  update(dt, input) {
    const game = this.game, world = game.world;
    if (!this.alive) return;
    this.slideCooldown = Math.max(0, (this.slideCooldown || 0) - dt);
    if (input.viewPressed) this.toggleView();
    // 视角
    const ws = this.ws;
    const zoom = this.thirdPerson && !this.mounted ? 1 : lerp(1, ws.zoomPower, ws.adsT);
    const sens = game.settings.sens * 0.0022 * (ws.adsT > 0.5 ? game.settings.adsSens / Math.pow(zoom, 0.85) : 1);
    const previousYaw = this.yaw,previousX=this.pos.x,previousZ=this.pos.z;
    this.yaw -= input.mdx * sens;
    this.pitch -= input.mdy * sens * (game.settings.invertY ? -1 : 1);
    this.pitch = clamp(this.pitch, -1.5, 1.5);
    if (this.vault || (this.chute && input.jumpPressed && this.tryVault())) {
      this.updateVault(dt); return;
    }
    this.ladderLock=Math.max(0,(this.ladderLock||0)-dt);
    const link = !this.ride && this.onGround ? nearLink(world,this.pos) : null;
    const grab = catchLadder(world,this,input);
    const stations = game.mode?.stations;
    const nearby = !this.mounted && !this.ride && !this.chute && this.onGround && stations?.near(this.pos);
    if(link?.link.type==='elevator'&&link.index>0&&input.shift)link.reverse=true;
    if(link?.relay)link.reverse=!!input.shift;
    this.travelHint=link?.relay?'中继上索 · Shift + F 反向':link?.link.type==='elevator'?(link.reverse?'乘电梯下行':'乘电梯上行 · Shift + F 下行'):link ? (link.link.vertical ? (link.reverse?'快速下降':'快速上升') : '搭乘滑索') : '';
    if(link?.link.type==='elevator')this.travelHint=(link.index===link.link.lift.stops.length-1?'RF':(link.index+1)+'F')+' · '+this.travelHint;
    if (this.mounted) {
      const s = this.mounted;
      if (input.interactPressed || input.jumpPressed) {
        input.interactPressed = input.jumpPressed = false;
        stations.leave(this);
      } else {
        this.travelHint = `离开${s.name} · ${s.lock ? '过热冷却' : '热量 '+Math.min(100,Math.round(s.heat*100))+'%'}`;
        this.pitch = clamp(this.pitch,-1.17,1.25);
        this.updateCamera(dt);
        if (input.fire) stations.fire(this);
        return;
      }
    } else if (nearby && !link) {
      this.travelHint = stations.occupied(nearby) ? `${nearby.name}（使用中）` : `操作${nearby.name}`;
      if (input.interactPressed && stations.mount(this,nearby)) {
        input.interactPressed = false;
        this.prone = this.sliding = this.crouching = this.sprinting = false;
        this.proneT = this.crouchT = ws.adsT = 0; ws.cancelThrow(); game.scopeState = null;
        if (this.avatar) this.avatar.root.visible = false;
        this.updateCamera(dt); return;
      }
    }
    const entry = link && input.interactPressed ? link : grab;
    if (entry && !this.mounted) {
      input.interactPressed=false;
      this.prone=this.sliding=this.crouching=this.sprinting=false;
      this.proneT=this.crouchT=0;
      if (entry.link.type==='ladder') { ws.cancelThrow(); ws.burstLeft=0; ws.adsT=0; game.scopeState=null; }
      startRide(this,entry);
    }
    if (this.ride) {
      const zip=this.ride.type==='zip';
      advanceRide(this,dt,input);
      this.travelHint=this.ride ? (zip?'滑行中':this.ride.type==='elevator'?'电梯运行中':'攀爬中') : '';
      this.stunT=Math.max(0,(this.stunT||0)-dt);
      this.updateAvatar(dt);
      this.updateSupplies(dt);
      if (zip) this.updateEquipment(dt,input);
      else this.updateCamera(dt);
      return;
    }
    if (input.pronePressed && this.onGround && !this.mounted) {
      this.prone = !this.prone; this.crouching = this.prone;
      this.sliding = this.sprinting = false;
    }
    if (this.prone && (input.jumpPressed || input.crouchPressed || input.sprint)) {
      this.prone = false; this.crouching = input.crouchPressed;
      input.jumpPressed = input.crouchPressed = false;
    }
    if (!this.prone && this.proneT > 0.05 && world.ceilingHeight(this.pos.x,this.pos.z,this.pos.y,this.radius) < this.pos.y + 1.27) {
      this.prone = this.crouching = true;
    }
    if((this.prone||this.proneT>.05)&&!proneFits(world,this.pos,this.yaw)){
      if(this.proneT>.05&&proneFits(world,this.pos,previousYaw))this.yaw=previousYaw;
      else {this.prone=false;this.crouching=true;this.proneT=0;}
    }
    this.proneT = damp(this.proneT, this.prone ? 1 : 0, 12, dt);
    // 移动输入
    const fx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const fz = (input.fwd ? 1 : 0) - (input.back ? 1 : 0);
    this.sprintLock = (this.sprintLock || 0) - dt;
    const sprintIntent = !this.prone && input.sprint && fz > 0 && this.sprintLock <= 0 && ws.adsT < 0.3 && !input.fire && !input.ads;
    const wantSprint = sprintIntent && !this.sliding;
    const lowRoof = (this.crouching || this.crouchT > .1) && world.ceilingHeight(this.pos.x,this.pos.z,this.pos.y,this.radius) < this.pos.y + 1.85;
    // Carry one tap through acceleration, landing or the end of a slide; never restart mid-slide.
    this.slideBuffer = sprintIntent && !lowRoof ? (input.crouchPressed ? .22 : Math.max(0,(this.slideBuffer || 0)-dt)) : 0;
    if (input.crouchPressed && !wantSprint && !this.sliding) this.crouching = !this.crouching;
    if (!this.sliding && this.slideBuffer > 0 && this.onGround && !this.slideCooldown && Math.hypot(this.vel.x,this.vel.z) >= 1.8) {
      this.slideBuffer = 0;
      this.slideYaw = previousYaw; this.slideTurn = 0;
      this.sliding = true; this.slideT = SLIDE_DURATION; this.crouching = true; this.sprinting = false;
      this.slideCooldown = SLIDE_DURATION + SLIDE_INTERVAL;
      const f = new THREE.Vector3(this.vel.x, 0, this.vel.z).normalize();
      const launch = Math.max(10.8, Math.hypot(this.vel.x, this.vel.z) * 1.18);
      this.vel.x = f.x * launch; this.vel.z = f.z * launch;
      game.audio.click(500, 0.3, 0.3);
    }
    if (this.sliding) {
      this.slideT -= dt;
      if (this.slideT <= 0) {
        this.sliding = false;
        if (!this.prone) this.crouching = false;
      }
    }
    this.sprinting = wantSprint && !this.sliding && !lowRoof;
    if (this.sprinting) this.crouching = false;
    // 头顶空间检查（蹲伏时不能站起）
    if (!this.crouching && this.crouchT > 0.1) {
      const c = world.ceilingHeight(this.pos.x, this.pos.z, this.pos.y, this.radius);
      if (c < this.pos.y + 1.85) this.crouching = true;
    }
    this.slideBlend=damp(this.slideBlend||0,this.sliding?1:0,this.sliding?16:10,dt);
    this.crouchT = damp(this.crouchT, this.crouching ? 1 : 0, 12, dt);
    const mob = ws.bladeEquipped?1.06:ws.w?.stats.mobility??1;
    let speed = 4.7 * mob;
    if (this.sprinting) speed = 7.1 * mob * (this.hasPerk('doubletime') ? 1.08 : 1);
    else if (this.prone) speed = 1.1;
    else if (this.crouchT > 0.5) speed = 2.4 * (this.hasPerk('doubletime') ? 1.3 : 1);
    speed *= carryFactor(ws.bladeEquipped ? .45:ws.w?.stats.weight)*lerp(1,0.55,ws.adsT)*this.gearSpeed;
 speed *= injurySpeed(this.hp, this.maxHp);
    const resistance=world.land?.resistance(this,dt)??1;
    speed*=resistance;
    if (this.stunT > 0) { this.stunT -= dt; speed *= 0.5; }
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let wx = fx * cy - fz * sy, wz = -fx * sy - fz * cy;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) { wx /= wl; wz /= wl; }
    if (this.sliding) {
      this.steerSlide(dt);
      if(resistance<1){const drag=Math.pow(resistance,dt*9);this.vel.x*=drag;this.vel.z*=drag;}
    } else if (this.onGround) {
      const k = 1 - Math.exp(-14 * dt);
      this.vel.x += (wx * speed - this.vel.x) * k;
      this.vel.z += (wz * speed - this.vel.z) * k;
    } else if (!this.chute) {
      const k = 1 - Math.exp(-2 * dt);
      this.vel.x += (wx * speed - this.vel.x) * k;
      this.vel.z += (wz * speed - this.vel.z) * k;
    }
    this.chuteInput(world,input.jumpPressed);
    if (input.jumpPressed && this.onGround) {
      if (this.prone) this.crouching = true;
      else if (this.crouching) this.crouching = false;
      else if (this.tryVault()) { this.updateVault(dt);return; }
      else { this.vel.y = 5.6; this.onGround = false; this.sliding = false; }
    }
    // 开伞后按目标速度阻尼，不再叠加自由落体重力或跑步加速。
    if (!this.chute) this.vel.y -= 18 * dt;
    if (this.chute) {
      this.vel.y = damp(this.vel.y, -3.1, 5, dt);
      this.vel.x = damp(this.vel.x, wx * 4.25, 4.5, dt);
      this.vel.z = damp(this.vel.z, wz * 4.25, 4.5, dt);
      this.sprinting = false;
      this.updateChute();
    }
    // 积分与碰撞
    const px = this.pos.x, pz = this.pos.z;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const h = lerp(1.8, 1.25, this.crouchT) - 0.6 * this.proneT;
    world.collide(this.pos, this.vel, this.radius, h, 0.62);
    if(this.proneT>.05&&!proneFits(world,this.pos,this.yaw)){
      const z=this.pos.z;this.pos.z=previousZ;
      if(!proneFits(world,this.pos,this.yaw)){this.pos.x=previousX;this.pos.z=z;this.vel.x=0;}
      if(!proneFits(world,this.pos,this.yaw))this.pos.z=previousZ;
      if(this.pos.z===previousZ)this.vel.z=0;
    }
    this.pos.y += this.vel.y * dt;
    const g = world.groundHeight(this.pos.x, this.pos.z, this.pos.y - this.vel.y * dt, this.radius, 0.62);
    const wasGround = this.onGround;
    if (this.pos.y <= g) {
      const damage=wasGround?0:fallDamage(this.vel.y);
      if (this.chute) this.stowChute();
      const impact=-this.vel.y;
      this.pos.y = g; this.vel.y = 0; this.onGround = true;
      if (!wasGround && impact > 6) { this.landDip = Math.min(0.15, impact * 0.012); this.stepDist=0; footfall(game,this,0,false,impact); }
      if(damage && this.takeDamage(damage,{weapon:'摔落伤害',fallDamage:true}))return;
    } else if (this.pos.y > g + 0.05) {
      if (wasGround && this.vel.y <= 0 && this.pos.y - g < 0.5) { this.pos.y = g; this.vel.y = 0; }
      else this.onGround = false;
    }
    // 天花板
    const ceil = world.ceilingHeight(this.pos.x, this.pos.z, this.pos.y, this.radius);
    if (this.pos.y + h > ceil && this.vel.y > 0) { this.vel.y = 0; this.pos.y = ceil - h; }
    // 脚步
    world.land?.wetContact(this);
    const moved = Math.hypot(this.pos.x - px, this.pos.z - pz);
    if (this.onGround && !this.sliding) {
      this.stepDist += moved;
      const stride = this.sprinting ? 1.93 : 1.6;
      if (this.stepDist > stride) {
        this.stepDist = 0;
        game.effects?.weather?.splash?.(this.pos,'foot',Math.atan2(this.pos.x-px,this.pos.z-pz));
        footfall(game,this,moved/Math.max(.001,dt),this.sprinting);
      }
    }
    this.updateAvatar(dt);
    this.updateSupplies(dt);
    this.updateEquipment(dt,input);
  }
  updateSupplies(dt) {
    const game=this.game;
    // 生命恢复
    this.dmgT += dt;
    const delay = this.hasPerk('quickfix') ? 2.2 : 4;
    if (this.dmgT > delay && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + 40 * dt);
    this.revealT -= dt;
    // 投掷物补给：时间推移自动恢复（军需官把间隔砍半），上限由技能决定
    this.lethalT = (this.lethalT || 0) + dt;
    this.tacT = (this.tacT || 0) + dt;
    const qm = this.hasPerk('quartermaster');
    if (this.lethal && this.lethal.count < this.lethal.max && this.lethalT >= (qm ? 20 : 40)) {
      this.lethalT = 0; this.lethal.count++;
      game.hud.popup(`补给 +1 ${this.lethal.name}`, '#9cf');
      game.audio.click(1800, 0.05, 0.2);
    }
    if (this.tactical && this.tactical.count < this.tactical.max && this.tacT >= (qm ? 16 : 32)) {
      this.tacT = 0; this.tactical.count++;
      game.hud.popup(`补给 +1 ${this.tactical.name}`, '#9cf');
      game.audio.click(2000, 0.05, 0.2);
    }
  }
  updateEquipment(dt,input) {
    const game=this.game, ws=this.ws;
    // 武器输入
    if (input.reloadPressed) ws.startReload();
    if (input.swapPressed) ws.switchTo((ws.cur + 1) % ws.slots.length);
    if (input.slot1) ws.switchTo(0);
    if (input.slot2) ws.switchTo(1);
    if (input.blade) ws.drawBlade();
    else if (input.meleePressed) ws.melee();
    if (input.throwSlot && !ws.cooking && ['idle','reload','cook'].includes(ws.state)) {
      const previous = ws.grenade?.kind;
      ws.cancelThrow();
      const next = (previous === 'lethal' ? ['tactical','lethal'] : ['lethal','tactical'])
        .find(k => this[k]?.count > 0);
      if (next) ws.beginThrow(next, this[next].id, true);
      else game.hud.popup('暂无投掷物', '#fc9');
    }
    if (input.lethalPressed && this.lethal) ws.beginThrow('lethal', this.lethal.id);
    if (input.tacticalPressed && this.tactical) ws.beginThrow('tactical', this.tactical.id);
    // 先提交本帧的转向、镜头震动和眼高，再从屏幕中心取射线。回弹仅在出膛后叠加。
    this.updateLean(dt,input.lean||0);
    ws.trackRecoil?.(dt);
    this.updateCamera(dt);
    ws.update(dt, input);
  }
  updateLean(dt,axis){
    if(this.sprinting||this.sliding||this.mounted||this.ride||this.chute||this.vault||this.proneT>.2||!this.onGround)axis=0;
    let a=damp(this.lean||0,axis,16,dt);
    if(Math.abs(a)<.001){this.lean=0;return;}
    const {x,y,z}=this.pos,dx=Math.cos(this.yaw)*.29*a,dz=-Math.sin(this.yaw)*.29*a;
    for(let i=1;i<=6;i++){
      const t=i/6;
      if(this.game.world?.solidAt?.(x+dx*t,y+this.curEye()-.06,z+dz*t,.125)){
        a*=(i-1)/6;break;
      }
    }
    this.lean=a;
  }
  updateCamera(dt) {
    const cam = this.game.camera, ws = this.ws;
    const eyeT = this.pos.y + this.curEye() - ((this.slideBlend||0)*.25);
    // Follow continuous vertical motion exactly. Only smooth stance, steps and landing.
    const dy=this.pos.y-(this.lastEyeBase??this.pos.y);
    this.lastEyeBase=this.pos.y;
    if(this.ride?.type==='elevator'||Math.abs(dy)>4)this.eyeSmooth=eyeT;
    else this.eyeSmooth=damp(this.eyeSmooth+(!this.onGround||this.eyeAir?dy:0),eyeT,18,dt);
    this.eyeAir=!this.onGround;
    if(this.vault)this.eyeSmooth=Math.min(this.vault.top-.19,Math.max(this.vault.sill+.3,this.eyeSmooth));
    this.landDip = damp(this.landDip, 0, 8, dt);
    this.punchV = damp(this.punchV, 0, 10, dt);
    let sx = 0, sy = 0;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmt * (this.shakeT / 0.6);
      sx = (Math.random() - 0.5) * a * 0.05; sy = (Math.random() - 0.5) * a * 0.05;
    }
    const spd = Math.hypot(this.vel.x, this.vel.z);
    const bob = this.onGround ? Math.sin(ws.bobPhase * 2) * 0.02 * Math.min(1, spd / 6) * (1 - ws.adsT) : 0;
    const camYaw = this.yaw + sx + (ws.viewYaw??ws.recoilYaw??0), camPitch = clamp(this.pitch + (ws.viewRise??ws.rp) + this.punchV + sy,-MAX_VIEW_PITCH,MAX_VIEW_PITCH) - sightKick(ws,this.game.settings);
    const peek=this.lean||0;
    cam.position.set(this.pos.x+.29*peek*Math.cos(this.yaw), this.eyeSmooth-this.landDip+bob-.06*peek*peek, this.pos.z-.29*peek*Math.sin(this.yaw));
    cam.rotation.order = 'YXZ';
    cam.rotation.y = camYaw;
    cam.rotation.x = camPitch;
    if(this.mounted){
      // A sight just above the rotating breech keeps the barrel below the reticle.
      cam.position.copy(this.mounted.pos);cam.position.y+=1;
      cam.rotation.set(this.pitch+this.punchV+sy,this.yaw+sx,0,'YXZ');
      cam.translateY(.34);
    } else if (this.thirdPerson) {
      // 越肩第三人称：镜头沿准星射线后移，射线仍穿过角色右肩前方。
      const pivotY = Math.max(0.55, this.curEye() - ((this.slideBlend||0)*.6)) + 0.06;
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const cp = Math.cos(camPitch);
      const fx = -Math.sin(camYaw) * cp, fy = Math.sin(camPitch), fz = -Math.cos(camYaw) * cp;
      _tpPivot.set(this.pos.x + rx * (TP_SHOULDER+.29*peek), this.pos.y + pivotY, this.pos.z + rz * (TP_SHOULDER+.29*peek));
      _tpBack.set(-fx, -fy, -fz);
      let dist = TP_DISTANCE;
      if (this.ride?.type==='elevator') {
        // The moving cabin isn't in the static ray index. Keep the shoulder
        // camera inside its ceiling, glass and floor while looking up or down.
        const car=this.ride.link.lift.car.position;
        if(Math.abs(this.pos.z-car.z)<.98){
          _tpPivot.x=this.pos.x;_tpPivot.z=this.pos.z;
          dist=Math.min(dist,.94);
          if(_tpBack.y>0)dist=Math.min(dist,(car.y+2.26-_tpPivot.y)/_tpBack.y);
        }
      }
      const world = this.game.world;
      if (world?.raycast) {
        const hit = world.raycast(_tpPivot, _tpBack, dist + 0.25);
        if (hit) dist = Math.min(dist, Math.max(0.12, hit.t - 0.22));
      }
      // 抬头时镜头会向下绕，别沉到角色脚下的地面里。
      const floor = this.pos.y + 0.22;
      if (_tpBack.y < -1e-4 && _tpPivot.y + _tpBack.y * dist < floor) {
        dist = Math.max(0.12, Math.min(dist, (floor - _tpPivot.y) / _tpBack.y));
      }
      cam.position.copy(_tpPivot).addScaledVector(_tpBack, dist);
    }
    const sideRoll = ws.sideAim ? -.79 * ws.adsT : 0;
    const rollTarget = lerp(ws.sprintT*Math.sin(ws.bobPhase)*.01,-.06,this.slideBlend||0) + sideRoll - peek*.21;
    this.rollStance = damp(this.rollStance||0, rollTarget, 9, dt);
    // 开火瞬时侧倾：独立于姿态缓动直接叠加，保留脆快的枪口冲击感。
    cam.rotation.z = this.rollStance + (ws.camRoll || 0);
    // 后推：只沿视线反向平移镜头几厘米，不改准星指向。
    const push = ws.camPush || 0;
    if (push) {
      const cp = Math.cos(camPitch), fx = -Math.sin(camYaw) * cp, fy = Math.sin(camPitch), fz = -Math.cos(camYaw) * cp;
      cam.position.x -= fx * push; cam.position.y -= fy * push; cam.position.z -= fz * push;
    }
    // 第三人称开镜不放大主镜头 FOV（否则视野会被镜倍率拉近）；仅第一人称沿用镜倍率。
    const tp = this.thirdPerson && !this.mounted;
    const zoom = tp ? 1 : lerp(1, ws.zoomPower, ws.adsT * ws.adsT);
    const base = this.game.settings.fov;
    const f = 2 * Math.atan(Math.tan(base * DEG / 2) / zoom) / DEG;
    this.sprintFov = damp(this.sprintFov, this.sprinting ? 4 : 0, 8, dt);
    const aimFov = f + this.sprintFov * (1 - ws.adsT) - (ws.fovKick || 0);
    this.aimFov = aimFov;
    // 第一人称光学瞄具只在镜片区域内放大；主场景维持原 FOV，镜外仍显示枪身与导轨。
    const lensView = !this.thirdPerson && !this.mounted && ws.usesLensZoom;
    cam.fov = lensView ? base + this.sprintFov * (1 - ws.adsT) : aimFov;
    this.game.scopeFov = lensView ? aimFov : cam.fov;
    cam.updateProjectionMatrix();
    this.game.audio.setListener(cam.position, this.yaw);
  }
}