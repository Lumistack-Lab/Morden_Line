// 玩家武器系统 + 第一人称视图模型
import * as THREE from 'three';
import { computeStats, WEAPONS } from './data.js';
import { buildGun, buildArms } from './gunmodel.js';
import { mat } from './materials.js';
import { fireHitscan, traceBullet, Projectile, throwVelocity } from './combat.js';
import { clamp, damp, lerp, rand, spreadDir, DEG } from './util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();

export class WeaponSystem {
  constructor(game, owner) {
    this.game = game; this.owner = owner;
    this.slots = [];
    this.cur = 0;
    this.state = 'idle'; this.stateT = 0; this.stateDur = 0;
    this.adsT = 0; this.cool = 0; this.triggerHeld = false; this.cycleT = 0;
    this.rp = 0; this.lastShot = -Infinity; this.shotsInRow = 0;
    this.vmKick = 0; this.vmRot = 0; this.bobPhase = 0;
    this.sway = new THREE.Vector2(); this.flashT = 0;
    this.pivot = new THREE.Group();
    game.vmScene.add(this.pivot);
    this.holder = new THREE.Group();
    this.pivot.add(this.holder);
    this.sprintT = 0; this.equipT = 1;
    this.grenade = null; this.cookT = 0; this.cooking = false;
    this.throwStyle = 'high'; this.throwArmT = 0; this.pendingThrowStyle = 'high';
    this.nadeVMs = new Map(); this.nadeVM = null;
    this.nadeRig = null; this.nadeHand = null; this.throwReleased = false;
    this.reloadStage = 0;
    this.meleeHit = false;
  }
  dispose() { this.game.vmScene.remove(this.pivot); }

  makeSlot(cfg) {
    const stats = computeStats(cfg.id, cfg.att || {});
    const info = buildGun(cfg.id, cfg.att || {}, cfg.camo || 'none', { noShadow: true });
    const sleeve = mat(this.game.playerSleeve || 'fab_ally');
    const arms = buildArms(info, sleeve);
    const g = new THREE.Group();
    g.add(info.group); g.add(arms);
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.game.effects.texFlash, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: new THREE.Color(3, 2.2, 1.4) }));
    flash.scale.setScalar(stats.suppressed ? 0.08 : 0.22); flash.visible = false;
    info.muzzle.add(flash);
    // 激光点
    let laserDot = null;
    if (stats.laser) {
      laserDot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.5, 0.5) }));
      this.game.scene.add(laserDot); laserDot.visible = false;
    }
    return { id: cfg.id, att: cfg.att || {}, camo: cfg.camo, stats, info, group: g, flash, mag: stats.mag, reserve: stats.reserve, laserDot };
  }
  setLoadout(list) {
    for (const s of this.slots) { this.holder.remove(s.group); if (s.laserDot) this.game.scene.remove(s.laserDot); }
    this.slots = list.map(c => this.makeSlot(c));
    this.cur = 0;
    this.showCurrent();
    this.state = 'switch'; this.stateT = 0; this.stateDur = 0.5;
  }
  replaceSlot(i, cfg, mag, reserve) {
    const old = this.slots[i];
    if (old) { this.holder.remove(old.group); if (old.laserDot) this.game.scene.remove(old.laserDot); }
    const s = this.makeSlot(cfg);
    if (mag !== undefined) { s.mag = mag; s.reserve = reserve; }
    this.slots[i] = s;
    this.cur = i; this.showCurrent();
    this.state = 'switch'; this.stateT = 0; this.stateDur = 0.45;
  }
  get w() { return this.slots[this.cur]; }
  showCurrent() {
    this.burstLeft=0; this.burstGap=0; this.lastShot=-Infinity; this.shotsInRow=0;
    this.slots.forEach((s, i) => { if (i === this.cur) { if (!s.group.parent) this.holder.add(s.group); } else if (s.group.parent) this.holder.remove(s.group); if (s.laserDot) s.laserDot.visible = false; });
  }
  switchTo(i) {
    if (i === this.cur || !this.slots[i] || this.state === 'throw') return;
    // Grenades return to inventory when the player switches before throwing.
    if (this.state === 'cook') this.cancelThrow();
    this.cur = i; this.showCurrent();
    this.state = 'switch'; this.stateT = 0;
    this.stateDur = this.owner.hasPerk('amped') ? 0.3 : 0.55;
    this.game.audio.ui('equip');
    this.adsT = Math.min(this.adsT, 0.3);
  }
  canAct() { return this.state === 'idle'; }
  startReload() {
    const w = this.w;
    if (!w || this.state !== 'idle' || w.mag >= w.stats.mag || w.reserve <= 0) return;
    this.state = 'reload'; this.stateT = 0; this.reloadStage = 0;
    let t = w.stats.reload;
    if (this.owner.hasPerk('sleight')) t *= 0.65;
    if (w.stats.type === 'launcher' && this.owner.hasPerk('amped')) t *= 0.6;
    if (w.stats.shellReload) t = w.stats.reload * (this.owner.hasPerk('sleight') ? 0.65 : 1);
    this.stateDur = t;
  }
  refill(frac = 1) {
    for (const s of this.slots) s.reserve = Math.min(s.stats.reserve * 2, s.reserve + Math.ceil(s.stats.reserve * frac));
  }
  fullAmmo() { for (const s of this.slots) { s.mag = s.stats.mag; s.reserve = s.stats.reserve; } }

  update(dt, input) {
    const game = this.game, pl = this.owner, w = this.w;
    if (!w) return;
    const st = w.stats;
    this.stateT += dt;
    this.cool -= dt; this.cycleT -= dt;
    // 开火或开镜会立即收枪退出冲刺；视角模型同步结束冲刺姿势，避免长按左键时在两种姿势间来回抽动。
    if (pl.sprinting && (input.fire || input.ads)) {
      pl.cancelSprint();
    }
    const sprinting = pl.sprinting;
    // 状态机
    if (this.state === 'reload') {
      const k = this.stateT / this.stateDur;
      if (st.shellReload) {
        if (this.stateT >= this.stateDur) {
          w.mag++; w.reserve--; game.audio.reload('shell');
          if (w.mag < st.mag && w.reserve > 0 && !input.fire) { this.stateT = 0; }
          else { this.state = 'idle'; game.audio.reload('bolt'); }
        }
      } else {
        if (this.reloadStage === 0 && k > 0.2) { this.reloadStage = 1; game.audio.reload('out'); }
        if (this.reloadStage === 1 && k > 0.62) { this.reloadStage = 2; game.audio.reload('in'); }
        if (this.stateT >= this.stateDur) {
          const need = st.mag - w.mag, take = Math.min(need, w.reserve);
          w.mag += take; w.reserve -= take;
          this.state = 'idle';
          if (st.fire === 'bolt' || st.type === 'lmg') game.audio.reload('bolt');
        }
      }
    } else if (this.state === 'switch' || this.state === 'melee' || this.state === 'throw' || this.state === 'use') {
      if (this.state === 'melee' && !this.meleeHit && this.stateT > 0.12) { this.meleeHit = true; this.doMelee(); }
      if (this.state === 'throw' && this.grenade && !this.throwReleased && this.stateT > 0.09) {
        this.throwReleased = true;
        this.releaseGrenade(this.pendingThrowStyle);
      }
      if (this.stateT >= this.stateDur) {
        this.state = 'idle';
        if (this.nadeRig) this.hideNade();
        this.throwReleased = false;
      }
    }
    // 手里拿着投掷物：选择投法 / 投出 / 收回
    if (this.state === 'cook' && this.grenade) {
      this.throwStyle = this.styleOf(input);
      this.throwArmT -= dt;
      const again = input.lethalPressed || input.tacticalPressed;
      const other = input.swapPressed || input.slot1 || input.slot2 || input.meleePressed || input.reloadPressed;
      if (this.throwArmT <= 0 && (again || other)) this.cancelThrow();
      else if (input.firePressed || input.adsPressed) {
        this.pendingThrowStyle = this.throwStyle;
        this.state = 'throw'; this.stateT = 0;
        this.throwReleased = false;
        // 出手动作 0.3 秒；跳投/疾跑投掷同样走这条链路，速度在 releaseGrenade 里继承
        this.stateDur = pl.hasPerk('amped') ? 0.24 : 0.32;
      }
    }
    // 瞄准
    const wantAds = input.ads && !sprinting && !['switch', 'melee', 'throw', 'cook', 'use'].includes(this.state) && !(this.state === 'reload' && st.shellReload === false && false);
    this.adsT = clamp(this.adsT + (wantAds ? dt / st.ads : -dt / (st.ads * 0.8)), 0, 1);
    this.sprintT = damp(this.sprintT, sprinting ? 1 : 0, 10, dt);
    // 射击
    const burst=st.fire==='burst';
    this.burstGap=(this.burstGap||0)-dt;
    if (sprinting || this.state!=='idle' || game.tacOpen) this.burstLeft=0;
    if (burst && input.fire && !this.triggerHeld && this.cool<=0 && this.burstGap<=0 && this.state==='idle' && !sprinting)
      this.burstLeft=Math.min(w.mag,3);
    const fireInput=burst ? this.burstLeft>0 || (!w.mag && input.fire && !this.triggerHeld) : input.fire && (st.fire==='auto' || !this.triggerHeld);
    if (input.fire && sprinting) pl.cancelSprint();
    if (fireInput && this.state === 'idle' && this.cool <= 0 && this.cycleT <= 0 ) {
      if (w.mag > 0) {
        this.fire();
        if (burst && (--this.burstLeft<=0 || !w.mag)) { this.burstLeft=0; this.burstGap=.235; }
      }
      else if (!this.triggerHeld) { game.audio.empty(); if (w.reserve > 0) this.startReload(); }
    } else if (fireInput && this.state === 'reload' && st.shellReload && w.mag > 0) {
      this.state = 'idle';
    }
    this.triggerHeld = input.fire;
    if (w.mag === 0 && this.state === 'idle' && w.reserve > 0 && this.cool < -0.15) this.startReload();
    // 后坐力恢复
    if (performance.now() - this.lastShot > 120) { this.rp = damp(this.rp, 0, 4, dt); this.shotsInRow = 0; }
    this.vmKick = damp(this.vmKick, 0, 14, dt);
    this.vmRot = damp(this.vmRot, 0, 10, dt);
    this.flashT -= dt;
    w.flash.visible = this.flashT > 0;
    if (w.flash.visible) w.flash.material.rotation = Math.random() * 6;
    this.updateViewmodel(dt, input);
    // 激光
    if (w.laserDot) {
      const cam = game.camera;
      const d = cam.getWorldDirection(_v);
      const hit = game.world.raycast(cam.position, d, 60);
      w.laserDot.visible = !!hit && this.adsT < 0.5 && this.sprintT < 0.3;
      if (hit) w.laserDot.position.copy(hit.point).addScaledVector(hit.normal, 0.02);
    }
  }

  currentSpread() {
    const pl = this.owner, st = this.w.stats;
    const spd = Math.hypot(pl.vel.x, pl.vel.z);
    let hip = st.hip * (1 + spd / 6 * 0.6) * (pl.onGround ? 1 : 2.2) * (pl.crouchT > 0.5 ? 0.8 : 1);
    hip *= 1 + Math.min(this.shotsInRow, 10) * 0.03;
    const precision=st.type==='sniper' || st.type==='marksman';
    const ads=st.adsSpread*(1+spd/6*(precision?5:1.2));
    if (!precision) return lerp(hip,ads,this.adsT);
    // 镜片显现时不再混入腰射散布；镜心不吸附目标。精确类急速补射会有额外散布。
    const steady=pl.onGround && spd<.18 && !pl.sliding && !pl.ride;
    const recovery=st.fire==='bolt' ? 0 : Math.max(0,1-(performance.now()-this.lastShot)/410);
    const cone=(steady?0:ads+(pl.onGround?0:.65))+recovery*st.recoilV*.105;
    return lerp(hip,cone,Math.min(1,this.adsT/.85));
  }

  fire() {
    const game = this.game, pl = this.owner, w = this.w, st = w.stats;
    w.mag--;
    this.cool = 60 / st.rpm;
    if (st.fire === 'bolt' || st.fire === 'pump') { this.cycleT = 60 / st.rpm; }
    const cone=this.currentSpread();
    this.lastShot = performance.now();
    this.shotsInRow++;
    pl.stats.shots++;
    const cam = game.camera;
    const cameraOrigin = cam.position.clone();
    const cameraForward = cam.getWorldDirection(new THREE.Vector3());
    const muzzleW = this.muzzleWorld(new THREE.Vector3());
    // Aim through the exact screen-center ray, then send the shot from the muzzle
    // toward that same world-space point. This removes the camera/muzzle parallax.
    const reach = st.type === 'sniper' || st.type === 'marksman'
      ? Math.max(400, Math.hypot(game.world.def.size, game.world.def.size, 80)) : 400;
    const aimPoint = traceBullet(game, pl, cameraOrigin, cameraForward, reach).point;
    const origin = muzzleW.clone();
    const fwd = aimPoint.sub(muzzleW).normalize();
    if (st.projectile === 'rocket') {
      const p = new Projectile(game, 'rocket', origin, fwd.clone().multiplyScalar(55), pl, 10, {launcher:st.id});
      game.projectiles.push(p);
      if (game.onNetNade) game.onNetNade('rocket', p.pos, p.vel, 10,st.id);
    } else {
      const spread = cone * DEG * 0.5;
      let anyHit = false, kill = false, head = false, rHit = null;
      for (let i = 0; i < st.pellets; i++) {
        const d = spread>1e-8 ? spreadDir(fwd, spread, new THREE.Vector3()) : fwd.clone();
        const r = fireHitscan(game, pl, origin, d, st, st.name);
        if (st.echo && r.ent?.alive && r.ent.pos && game.time >= (this.echoAfter || 0)) {
          this.echoAfter = game.time + 4;
          game.addPing(r.ent.pos, '回声', pl.team, true, 'enemy', game.pingOwner());
        }
        if (i === 0) rHit = r;
        if (r.ent) { anyHit = true; if (r.killed) kill = true; if (r.part === 'head') head = true; }
        if (i < 3 && (this.shotsInRow % 2 === 1 || st.pellets > 1 || st.fire !== 'auto')) game.effects.tracer(muzzleW.clone().addScaledVector(fwd, 0.5), r.point, [1.4, 1.0, 0.55]);
      }
      if (anyHit) { pl.stats.hits++; game.hud.hitmarker(kill, head); game.audio.hit(kill, head); }
      if (game.onNetShot) game.onNetShot(origin, fwd, rHit ? Math.min(600, rHit.t) : 60, st);
    }
    // 特效
    this.flashT = 0.035;
    if (!st.suppressed) game.effects.flashLight(muzzleW, 0xffb060, st.flashHide ? 1.5 : 4, 0.05, 8);
    if (st.type !== 'launcher' && st.type !== 'shotgun') {
      const right = _v2.set(1, 0, 0).applyQuaternion(cam.quaternion);
      if (st.fire !== 'pump') game.effects.shell(muzzleW.clone().addScaledVector(fwd, -0.4).addScaledVector(right, 0.05), right);
    }
    game.audio.shot(st.sound, null, st.suppressed);
    if (st.fire === 'bolt') setTimeout(() => game.audio.reload('bolt'), 250);
    if (st.fire === 'pump') setTimeout(() => game.audio.reload('shell'), 200);
    game.makeNoise(pl.pos, st.suppressed ? 12 : 70, pl.team);
    if (!st.suppressed) pl.revealT = 1.5;
    // 后坐力
    const adsMul = lerp(1, 0.75, this.adsT) * (pl.crouchT > 0.5 ? 0.85 : 1);
    const kick = st.recoilV * 0.55 * DEG * adsMul;
    const side = (Math.random() - 0.4) * st.recoilH * 0.5 * DEG * adsMul;
    pl.pitch += kick * 0.55;
    this.rp += kick * 0.45;
    pl.yaw -= side;
    this.vmKick += 0.02 + st.recoilV * 0.012;
    this.vmRot += 0.02 + st.recoilV * 0.02;
    pl.punch(st.recoilV * 0.004);
  }
  muzzleWorld(out) {
    const w = this.w;
    this.pivot.updateMatrixWorld(true);
    w.info.muzzle.getWorldPosition(out);
    // 视图模型坐标系与世界同步（pivot = 相机变换）
    return out;
  }
  doMelee() {
    const game = this.game, pl = this.owner, cam = game.camera;
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    let best = null, bd = 2.3;
    for (const e of game.entities) {
      if (!e.alive || e === pl || e.team === pl.team) continue;
      const c = e.chestPos(new THREE.Vector3());
      const d = c.distanceTo(cam.position);
      if (d > bd) continue;
      const dir = c.clone().sub(cam.position).normalize();
      if (dir.dot(fwd) < 0.6) continue;
      best = e; bd = d;
    }
    if (best) {
      const killed = best.takeDamage(135, { attacker: pl, dir: fwd, weapon: '近战', melee: true });
      game.hud.hitmarker(killed, false); game.audio.hit(killed);
      game.effects.blood(best.chestPos(new THREE.Vector3()), fwd, false);
    } else {
      const hit = game.world.raycast(cam.position, fwd, 1.8);
      if (hit) { game.effects.impact(hit.point, hit.normal, hit.box.mat || 'concrete'); game.audio.click(700, 0.08, 0.4); }
    }
  }
  melee() {
    if (this.state !== 'idle' && this.state !== 'reload') return;
    this.state = 'melee'; this.stateT = 0; this.stateDur = 0.55; this.meleeHit = false;
    this.game.audio.whoosh && this.game.audio.click(500, 0.12, 0.25);
  }
  // ---------------- 投掷（CS 式：按键选取 → 鼠标左/右/双键投出） ----------------
  nadeMesh(type) {
    if (!this.nadeVMs.has(type)) {
      const g = Projectile.prototype.buildMesh.call({}, type);
      g.scale.setScalar(1.0);
      g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      this.nadeVMs.set(type, g);
    }
    return this.nadeVMs.get(type);
  }
  showNade(type) {
    if (!this.nadeRig) {
      this.nadeRig = new THREE.Group();
      this.nadeHand = this.buildNadeHand();
      this.nadeRig.add(this.nadeHand);
    }
    if (this.nadeVM && this.nadeVM.parent) this.nadeVM.parent.remove(this.nadeVM);
    this.nadeVM = this.nadeMesh(type);
    this.nadeVM.visible = true;
    this.nadeVM.position.set(0, 0, 0);
    this.nadeVM.rotation.set(0, 0, 0);
    this.nadeRig.add(this.nadeVM);
    this.nadeHand.visible = true;
    if (!this.nadeRig.parent) this.pivot.add(this.nadeRig);
  }
  // 一只戴着战术手套的手：护腕、前臂、握拳的指节，托住雷体（以前只有一个光秃秃的雷飘在半空）
  buildNadeHand() {
    const g = new THREE.Group();
    const glove = mat('glove');
    const sleeve = mat(this.game.playerSleeve || 'fab_ally');
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), glove);
    fist.scale.set(0.95, 1.18, 1.0);
    fist.position.set(0, -0.012, 0.015);
    g.add(fist);
    // 指节：四根手指绕过雷体正面
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.05, 0.03), glove);
      f.position.set(-0.045 + i * 0.03, 0.005, 0.062);
      f.rotation.x = -0.25;
      g.add(f);
    }
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.055, 0.032), glove);
    thumb.position.set(0.062, 0.005, 0.025);
    thumb.rotation.z = -0.7;
    g.add(thumb);
    // 前臂：从画面右下伸过来，避免像被截断
    const elbow = new THREE.Vector3(0.11, -0.3, 0.34);
    const wrist = new THREE.Vector3(0.015, -0.055, 0.05);
    const dir = wrist.clone().sub(elbow);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.055, dir.length(), 8), sleeve);
    fore.position.copy(elbow).addScaledVector(dir, 0.5);
    fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.add(fore);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.05, 10), glove);
    cuff.position.copy(wrist).addScaledVector(dir.normalize(), 0.02);
    cuff.quaternion.copy(fore.quaternion);
    g.add(cuff);
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return g;
  }
  hideNade() {
    if (this.nadeRig && this.nadeRig.parent) this.nadeRig.parent.remove(this.nadeRig);
    this.nadeVM = null;
  }
  beginThrow(kind, id) {
    const pl = this.owner;
    const inv = kind === 'lethal' ? pl.lethal : pl.tactical;
    if (!inv || inv.count <= 0 || (this.state !== 'idle' && this.state !== 'reload')) return false;
    if (id === 'stim') {
      inv.count--; pl.hp = pl.maxHp; pl.dmgT = 99;
      this.state = 'use'; this.stateT = 0; this.stateDur = 0.5;
      this.game.audio.tone(900, 0.15, 0.15, 'triangle'); this.game.hud.popup('兴奋剂 生命已恢复', '#7cf');
      return false;
    }
    inv.count--;
    this.grenade = { type: id, kind };
    this.cooking = false; this.cookT = 0;
    // 选取后拿在手里，不按时间蓄力；左键高抛、右键低抛、双键力投
    this.state = 'cook'; this.stateT = 0;
    this.throwArmT = 0.14; this.throwStyle = 'high'; this.pendingThrowStyle = 'high';
    this.throwReleased = false;
    this.showNade(id);
    this.game.audio.click(2100, 0.04, 0.25);
    this.game.audio.click(900, 0.05, 0.2, null);
    return true;
  }
  // 再按一次同类键 / 切枪 / 近战 / 换弹：把投掷物收回去
  cancelThrow() {
    if (this.state !== 'cook' || !this.grenade) return;
    const inv = this.grenade.kind === 'lethal' ? this.owner.lethal : this.owner.tactical;
    if (inv) inv.count++;
    this.grenade = null;
    this.state = 'idle';
    this.hideNade();
    this.game.audio.click(1200, 0.05, 0.2);
  }
  styleOf(input) { return (input.fire && input.ads) ? 'power' : input.ads ? 'low' : 'high'; }
  releaseGrenade(style = 'high') {
    const g = this.grenade; if (!g) return;
    this.grenade = null;
    const game = this.game, pl = this.owner, cam = game.camera;
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    const fuse = { frag: 3.0, semtex: 2.0, molotov: 99, flash: 1.4, smoke: 1.3 }[g.type];
    const pos = cam.position.clone().addScaledVector(fwd, 0.45).add(new THREE.Vector3(0, -0.12, 0));
    const vel = throwVelocity(style, fwd, pl.vel, pl.onGround, new THREE.Vector3());
    game.projectiles.push(new Projectile(game, g.type, pos, vel, pl, fuse));
    if (game.onNetNade) game.onNetNade(g.type, pos, vel, fuse);
    game.audio.whoosh(pl.pos);
    // 雷已经离手：只隐藏雷体，手继续完成挥臂动作，避免“雷突然消失”的黏滞感
    if (this.nadeVM) this.nadeVM.visible = false;
  }
  updateViewmodel(dt, input) {
    const game = this.game, pl = this.owner, w = this.w, st = w.stats;
    const cam = game.camera;
    this.pivot.position.copy(cam.position);
    this.pivot.quaternion.copy(cam.quaternion);
    game.vmCamera.position.copy(cam.position);
    game.vmCamera.quaternion.copy(cam.quaternion);
    // 摆动
    this.sway.x = damp(this.sway.x, clamp(-input.mdx * 0.0006, -0.05, 0.05), 8, dt);
    this.sway.y = damp(this.sway.y, clamp(input.mdy * 0.0006, -0.05, 0.05), 8, dt);
    const spd = Math.hypot(pl.vel.x, pl.vel.z);
    if (pl.onGround) this.bobPhase += dt * spd * (pl.sprinting ? 1.5 : 1.9);
    const bobAmt = Math.min(1, spd / 5) * (1 - this.adsT * 0.9);
    const a = this.adsT, ae = a * a * (3 - 2 * a);
    const hip = st.type === 'pistol' ? new THREE.Vector3(0.12, -0.13, -0.3) : st.type === 'launcher' ? new THREE.Vector3(0.15, -0.16, -0.25) : new THREE.Vector3(0.15, -0.16, -0.3);
    const extra = st.type === 'pistol' ? 0.26 : st.type === 'launcher' ? 0.12 : w.info.optic === 'iron' ? 0.03 : 0.0;
    const ads = _v.set(-w.info.sight.x, -w.info.sight.y, -w.info.sight.z - extra);
    const pos = hip.clone().lerp(ads, ae);
    const bx = Math.sin(this.bobPhase) * 0.012 * bobAmt, by = -Math.abs(Math.cos(this.bobPhase)) * 0.012 * bobAmt;
    pos.x += bx + this.sway.x * (1 - ae * 0.8); pos.y += by + this.sway.y * (1 - ae * 0.8);
    pos.z += this.vmKick * (1 - ae * 0.5);
    // 呼吸（开镜时保留轻微起伏）
    const t = performance.now() * 0.001;
    pos.y += Math.sin(t * 1.6) * (0.002 * (1 - ae) + 0.0009 * ae);
    pos.x += Math.sin(t * 0.9) * 0.0012 * ae;
    // 落地缓冲：枪身随相机一起下沉并上抬枪口
    const land = pl.landDip || 0;
    pos.y -= land * 0.55; pos.z += land * 0.2;
    let rx = this.vmRot * (1 - ae * 0.6) + land * 1.1, ry = 0, rz = bx * 2;
    // 步伐带来的轻微侧倾与俯仰
    rz += Math.sin(this.bobPhase) * 0.012 * bobAmt;
    rx += Math.cos(this.bobPhase * 2) * 0.004 * bobAmt;
    // 冲刺姿势
    const s = this.sprintT;
    pos.x += -0.06 * s; pos.y += -0.05 * s; pos.z += 0.03 * s;
    rx += -0.25 * s; ry += 0.7 * s; rz += 0.35 * s;
    // 滑铲
    if (pl.sliding) { rz -= 0.3; }
    // 状态动画
    const k = this.stateDur ? clamp(this.stateT / this.stateDur, 0, 1) : 1;
    if (this.state === 'reload') {
      if (st.shellReload) { rz += 0.25; rx += 0.1 + Math.sin(k * Math.PI) * 0.08; pos.y -= 0.03; }
      else {
        const e = Math.sin(k * Math.PI);
        rz += e * 0.55; rx += e * 0.25; pos.y -= e * 0.05; pos.x -= e * 0.03;
        if (w.info.mag) {
          const m = w.info.mag;
          if (!m.userData.base) m.userData.base = m.position.clone();
          let off = 0;
          if (k > 0.2 && k < 0.62) off = Math.min(1, (k - 0.2) / 0.12);
          if (k >= 0.62 && k < 0.75) off = 1 - (k - 0.62) / 0.13;
          const feed=w.info.feed;
          m.position.copy(m.userData.base);
          if(feed==='top'){m.position.y+=off*.16;m.position.z+=off*.23;rz-=e*.35;}
          else if(feed==='helical'){m.position.y-=off*.095;m.position.z-=off*.32;}
          else if(feed==='belt'||feed==='box'){m.position.x-=off*.22;m.position.y-=off*.13;rz+=e*.28;}
          else {m.position.y-=off*.25;m.position.z+=off*.05;}
          m.visible = !(k > 0.33 && k < 0.5);
        }
      }
    } else if (w.info.mag && w.info.mag.userData.base) { w.info.mag.position.copy(w.info.mag.userData.base); w.info.mag.visible = true; }
    if (this.state === 'switch') { const e = 1 - k; pos.y -= e * 0.3; rx -= e * 0.6; }
    if (this.state === 'melee') { const e = Math.sin(k * Math.PI); pos.z -= e * 0.15; pos.x -= e * 0.1; ry += e * 0.8; rz -= e * 0.4; }
    if (this.state === 'throw' || this.state === 'cook' || this.state === 'use') {
      const e = this.state === 'cook' ? 1 : Math.sin(k * Math.PI);
      pos.y -= e * 0.25; rx -= e * 0.5; pos.x += e * 0.05;
    }
    if (st.fire === 'bolt' && this.cycleT > 0) { const e = Math.sin((1 - this.cycleT / (60 / st.rpm)) * Math.PI); rz += e * 0.2 * (1 - ae * 0.5); pos.y -= e * 0.02; }
    if (st.fire === 'pump' && this.cycleT > 0) { const e = Math.sin((1 - this.cycleT / (60 / st.rpm)) * Math.PI); pos.z += e * 0.04; }
    this.holder.position.copy(pos);
    this.holder.rotation.set(rx, ry, rz);
    // 瞄具遮罩：高倍镜隐藏模型
    const scoped = (w.info.optic === 'sniper' || w.info.optic === 'acog' || w.info.optic === 'thermal') && this.adsT > 0.85;
    const nadeOut = this.state === 'cook' || (this.state === 'throw' && this.grenade);
    this.holder.visible = !scoped && !(this.state === 'cook' || this.state === 'throw');
    if (this.nadeRig) {
      // 手里托着雷：右下角、雷体前倾（引信朝前上方），投出时先向后引臂再挥出
      const sty = this.state === 'cook' ? this.throwStyle : this.pendingThrowStyle;
      const low = sty === 'low', power = sty === 'power';
      const raise = this.state === 'cook' ? clamp(this.stateT / 0.15, 0, 1) : 1;
      let px = 0.185 + this.sway.x * 0.35;
      let py = -0.155 + this.sway.y * 0.35 + Math.sin(t * 1.7) * 0.0035;
      let pz = -0.5;
      let rx = -0.55, ry = -0.32, rz = 0.16;
      if (low) { py -= 0.035; px += 0.012; rx = -0.22; rz = 0.48; }
      if (power) { py += 0.02; rx = -0.68; ry = -0.26; rz = 0.08; }
      py -= (1 - raise) * 0.22; px += (1 - raise) * 0.02;
      this.nadeHand.visible = true;
      if (this.state === 'throw') {
        const k3 = clamp(this.stateT / this.stateDur, 0, 1);
        const wind = Math.min(1, k3 / 0.3), fw = Math.max(0, (k3 - 0.3) / 0.7);
        pz += wind * 0.1 - fw * 0.6;
        py += wind * 0.055 + fw * 0.15;
        px -= fw * 0.03;
        rx += wind * 0.32 - fw * 1.2;
        rz -= fw * 0.5;
        if (fw >= 0.78) this.nadeHand.visible = false;
      }
      this.nadeRig.position.set(px, py, pz);
      this.nadeRig.rotation.set(0, 0, 0);
      if (this.nadeVM) this.nadeVM.rotation.set(rx, ry, rz);
      // 手腕只跟随一点点，避免整条前臂像根棍子一样乱转
      this.nadeHand.rotation.set(rx * 0.12, 0, rz * 0.15);
    }
    game.scopeState = scoped ? w.info.optic : null;
    const cone = this.currentSpread();
    const fovHalf = Math.max(0.01, game.camera.fov * DEG * 0.5);
    const gapPx = Math.min(innerHeight * 0.18, innerHeight * 0.5 * Math.tan(cone * DEG * 0.5) / Math.tan(fovHalf));
    document.getElementById('scope')?.style.setProperty('--gap', gapPx + 'px');
    game.vmCamera.fov = lerp(52, st.type === 'pistol' ? 45 : 40, ae);
    game.vmCamera.updateProjectionMatrix();
  }
}
