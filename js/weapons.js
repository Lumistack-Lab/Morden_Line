import {sightDirection} from './wheel.js';
import {makeSuit} from './costume.js';
import {acoustics,warmth,updateLock,hideDevice,updateDevices,pointOf} from './devices.js';
import { buildBlade, buildGrip, finish, poseBlade } from './blade.js';
import { advanceReload, reloadPose, reloadSpec, rigGun, resetRig } from './motion.js';
// 玩家武器系统 + 第一人称视图模型
import * as THREE from 'three';
import { computeStats, WEAPONS, normalizeKit } from './data.js';
import { buildGun, buildArms } from './gunmodel.js';
import { mat } from './materials.js';
import { fireHitscan, traceBullet, Projectile, launchState, FUSES } from './combat.js';
import { clamp, damp, lerp, rand, spreadDir, DEG, recoilCeiling } from './util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _sideV = new THREE.Vector3(), _q = new THREE.Quaternion();

export class WeaponSystem {
  constructor(game, owner) {
    this.game = game; this.owner = owner;
    this.slots = [];
    this.cur = 0;
    this.state = 'idle'; this.stateT = 0; this.stateDur = 0;
    this.adsT = 0; this.cool = 0; this.triggerHeld = false; this.cycleT = 0;
    this.boltT = 0; this.boltDur = 0;
    this.rp = 0; this.lastShot = -Infinity; this.shotsInRow = 0;
    this.vmKick = 0; this.vmRot = 0; this.vmRoll = 0; this.bobPhase = 0;
    this.fovKick = 0; this.camRoll = 0; this.camPush = 0;
    this.sway = new THREE.Vector2(); this.flashT = 0; this.flashDur = 0;
    this.scopeSwayX = 0; this.scopeSwayY = 0; this.scopeRoll = 0;
    this.pivot = new THREE.Group();
    game.vmScene.add(this.pivot);
    this.holder = new THREE.Group();
    this.pivot.add(this.holder);
    this.sprintT = 0; this.equipT = 1;
    this.grenade = null; this.cookT = 0; this.cooking = false;
    this.throwStyle = 'high'; this.throwArmT = 0; this.pendingThrowStyle = 'high';
    this.nadeVMs = new Map(); this.nadeVM = null;
    this.nadeRig = null; this.nadeHand = null; this.throwReleased = false;
    this._scopeEl = null; this._gapStr = '';
    this.reloadStage = 0;
    this.meleeHit = false;
  }
  dispose() {
    this.knife?.userData.dispose();this.suit?.owned.forEach(m=>m.dispose());
    for(const w of this.slots)this.dropSlot(w);
    this.game.vmScene.remove(this.pivot);
  }
  dropSlot(w){
    resetRig(w);w.group.removeFromParent();w.info.disposeView?.();
    if(w.laserDot){w.laserDot.removeFromParent();w.laserDot.geometry.dispose();w.laserDot.material.dispose();}
    if(w.lamp){w.lamp.target.removeFromParent();w.lamp.removeFromParent();w.lamp.dispose();}
    w.flash.material.dispose();
    w.group.traverse(o=>{if(o.isMesh && ['charging latch','swing out','feed cover','brass','reload cartridge'].includes(o.name)){o.material.dispose();o.geometry.dispose();}});
    w.arms.traverse(o=>o.geometry?.dispose());
  }
  get factoryScope(){return this.w?.id==='awp' && this.w.info.optic==='sniper' && !this.w.att?.optic;}
  get viewOptic(){return this.w?.alt ? this.w.stats.altOptic : this.w?.info.optic;}
  // 斜置机械瞄具：不切换主瞄具，仅侧倾视野并沿斜置准线瞄准。
  get sideAim(){return !!(this.w?.sideAim && this.w.stats?.backupSight && this.w.info?.offsetParts);}
  // 仅高倍瞄具用镜内放大通道；红点/全息/侧置备用机瞄保持原版实模 ADS。
  get usesOpticLens(){return !this.bladeEquipped && !this.sideAim && ['sniper','acog','thermal'].includes(this.viewOptic);}
  // 红点/全息保留实模与 3D 镜片：只按镜片投影区域放大镜内画面，镜外维持原始视野。
  get scopeBlend(){
    return this.usesOpticLens ? THREE.MathUtils.smoothstep(this.adsT,.46,.98) : 0;
  }
  get usesReflexLens(){return !this.bladeEquipped && !this.sideAim && !this.w?.alt && ['reddot','holo'].includes(this.viewOptic) && this.zoomPower>1.001;}
  get usesLensZoom(){return this.usesOpticLens || this.usesReflexLens;}
  get adjustable(){
    const s=this.w?.stats;
    return !this.bladeEquipped && (this.factoryScope || !!(s?.altZoom && s.altZoom!==s.zoom && (s.altOptic===this.w.info.optic || this.w.att?.optic==='OPT-06')));
  }
  adjustZoom(step){
    if(!this.adjustable || this.state!=='idle')return false;
    const w=this.w,lo=this.factoryScope?3.2:w.stats.altZoom,hi=this.factoryScope?8:w.stats.zoom;
    const stages=this.factoryScope||w.att?.optic==='OPT-06'?[lo,hi]:[lo,...[2,3,4,6,8,10,12,15,16,20,24,28].filter(x=>x>lo&&x<hi),hi];
    const i=stages.indexOf(this.zoomPower);
    const n=stages.length;
    const next=stages[((Math.max(0,i)+(Math.trunc(step)||1))%n+n)%n];
    if(next===this.zoomPower)return true; // a full revolution in one frame
    if(this.factoryScope){this.scopeStage=next===8?2:1;w.focusZoom=next;}
    else {w.focusZoom=next;w.alt=next===lo;}
    this.game.audio.click(950+next*35,.035,.11);return true;
  }
  toggleOptic(){
    if(this.w?.stats?.backupSight && this.w.info?.offsetParts && !this.bladeEquipped && this.state==='idle'){
      this.w.sideAim=!this.w.sideAim;this.scopeStage=0;
      this.game.audio.click(this.w.sideAim?850:1320,.05,.13);return true;
    }
    if(this.adjustable)return false; // zoomStep handles B and wheel while aiming.
    if(!this.w?.stats.altOptic || this.bladeEquipped || this.state!=='idle')return false;
    this.w.alt=!this.w.alt;this.scopeStage=0;
    this.game.audio.click(this.w.alt?850:1320,.05,.13);return true;
  }
  clearZoom(){this.aimLatched=false;this.mark=null;this.lockProgress=0;this.scopeStage=0;this.adsT=0;if(this.w)this.w.sideAim=false;this.game.scopeState=null;}
  get zoomPower(){
    if(this.bladeEquipped)return 1;
    if(this.sideAim)return 1.2;
    if(this.adjustable && this.w.focusZoom)return this.w.focusZoom;
    if(this.w?.alt)return this.w.stats.altZoom;
    if(this.factoryScope)return this.scopeStage===2?8:3.2;
    return this.w?.stats.zoom || 1;
  }
  aimInput(input){
    if(this.bladeEquipped || ['melee','throw','cook','use','switch','reload'].includes(this.state)){
      this.scopeStage=0;this.aimLatched=false;return false;
    }
    if(!this.game.settings?.toggleAim){this.aimLatched=false;return !!input.ads;}
    if(input.adsPressed)this.aimLatched=!this.aimLatched;
    return !!this.aimLatched;
  }
  confirmAWP(head){
    if(performance.now()-(this.lastConfirm??-1000)<90)return;
    this.lastConfirm=performance.now();
    const a=this.game.audio;
    a.tone(head?1540:970,.09,.093,'triangle',null,.63);a.tone(98,.21,.16,'sine',null,.47);
    this.game.hud.popup(head?'一击 · 爆头':'一击 · 确认',head?'#ffd682':'#e0eceb',true);
    this.game.awpMark=this.game.time+.42;
  }
  setBlade(skin){
    const entry=finish(skin);if(this.knife && entry.id===this.skinId)return;
    if(!this.knifeRig){
      this.knifeRig=new THREE.Group();this.pivot.add(this.knifeRig);this.knifeRig.visible=false;
      this.knifeArm=buildGrip(this.knifeRig,mat('glove'),this.sleeve||mat(this.game.playerSleeve||'fab_ally'));
      this.pivot.add(this.knifeArm);
    }
    this.skinId=entry.id;this.knife?.userData.dispose();this.knife=buildBlade(entry.id);
    this.knife.position.set(.082,0,0);this.knifeRig.add(this.knife);
  }
  drawBlade(){
    if(this.state==='throw'||this.state==='melee'||this.bladeEquipped)return;
    this.cancelThrow();this.clearZoom();resetRig(this.w);this.reloadSeq=null;
    this.bladeEquipped=true;this.state='switch';this.stateT=0;this.stateDur=.23;this.burstLeft=0;
    if(!this.game.audio.bladeDeploy?.()) this.game.audio.ui('equip');
  }

  makeSlot(cfg) {
    const att=normalizeKit(cfg.id,cfg.att);
    const stats = computeStats(cfg.id, att);
    const info = buildGun(cfg.id, att, cfg.camo || 'none', {
      noShadow:true,view:true,machined:this.game.quality?.surface==='pbr',
    });
    const sleeve = this.sleeve||mat(this.game.playerSleeve || 'fab_ally');
    const arms = buildArms(info, sleeve);
    const g = new THREE.Group();
    g.add(info.group); g.add(arms);
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.game.effects.texFlash, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: new THREE.Color(4.4, 3.0, 1.8) }));
    flash.userData.base = stats.suppressed ? 0.11 : 0.42;
    flash.scale.setScalar(flash.userData.base); flash.visible = false;
    info.muzzle.add(flash);
    // 激光点
    let laserDot = null;
    let lamp=null;
    if(stats.flashlight){
      lamp=new THREE.SpotLight(0xfff4d5,42,cfg.att?.laser==='IL-02'?34:19,.32,.64,1.3);
      lamp.visible=false;this.game.scene.add(lamp,lamp.target);
    }
    if (stats.laser || stats.irLaser) {
      laserDot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: stats.laser?new THREE.Color(8,.5,.5):new THREE.Color(.15,6,.6) }));
      this.game.scene.add(laserDot); laserDot.visible = false;
    }
    const pairedFeed=stats.selectFeed ? [stats,computeStats(cfg.id,{...att,kit:undefined,ammo:'AMM-09'})] : null;
    if(pairedFeed){
      // Both tubes belong to one attachment: changing the shell never alters its mass or reload speed.
      const slug=pairedFeed[1];
      pairedFeed[1]={...stats,ammo:slug.ammo,pellets:slug.pellets,dmgNear:slug.dmgNear,dmgFar:slug.dmgFar,
        hip:slug.hip,adsSpread:slug.adsSpread,rangeNear:slug.rangeNear,rangeFar:slug.rangeFar,penetration:slug.penetration};
    }
    return rigGun({ id:cfg.id,att,pairedFeed,tube:0,leftCount:Math.ceil(stats.mag/2),aux:stats.auxiliary?1:0, camo:cfg.camo,stats,info,arms,bull:!!WEAPONS[cfg.id].model.bullpup, group:g,flash,mag:stats.mag,reserve:stats.reserve,laserDot,lamp,heat:0 },arms);
  }
  setLoadout(list,gear={}) {
    const old=this.sleeve;
    this.suit?.owned.forEach(m=>m.dispose());this.suit=makeSuit(gear);
    this.sleeve=this.suit?.cloth||mat(this.game.playerSleeve||'fab_ally');
    if(old)for(const group of [this.knifeArm,this.nadeHand])group?.traverse(o=>{if(o.material===old)o.material=this.sleeve;});
    this.cancelThrow();this.hideNade();this.clearZoom();this.grenade=null;
    this.setBlade(this.game.profile?.classes?.[this.game.profile.selClass||0]?.blade);
    for (const s of this.slots)this.dropSlot(s);
    this.slots = list.map(c => this.makeSlot(c));
    this.cur = 0;
    this.showCurrent();
    this.state = 'switch'; this.stateT = 0; this.stateDur = 0.5;
  }
  replaceSlot(i, cfg, mag, reserve) {
    const old = this.slots[i];
    this.cancelThrow();if(old)this.dropSlot(old);
    const s = this.makeSlot(cfg);
    if (mag !== undefined) { s.mag = mag; s.reserve = reserve; s.leftCount=Math.ceil(mag/2); }
    this.slots[i] = s;
    this.cur = i; this.showCurrent();
    this.state = 'switch'; this.stateT = 0; this.stateDur = 0.45;
  }
  get w() { return this.slots[this.cur]; }
  get cameraOwnsRecoil() { return true; }
  showCurrent() {
    this.bladeEquipped=false;this.reloadSeq=null;this.clearZoom();
    this.cycleT=this.w?.remainingCycle??0;this.cool=this.w?.remainingCool??0;
    this.boltT=0;this.boltDur=0;this.cycleSound=null;this.lastEquipAt=-Infinity;
    if(this.knifeRig)this.knifeArm.visible=this.knifeRig.visible=false;
    this.rp=this.recoilYaw=this.viewRise=this.viewYaw=this.riseVelocity=this.yawVelocity=this.kickDrive=0;this.vmKick=this.vmRot=this.vmRoll=0;this.fovKick=this.camRoll=this.camPush=0;this.sprintWait=0;this.pendingTap=false;this.flashT=0;this.flashDur=0;
    this.burstLeft=0; this.burstGap=0; this.lastShot=-Infinity; this.shotsInRow=0;
    this.slots.forEach((s, i) => { if (i === this.cur) { if (!s.group.parent) this.holder.add(s.group); } else if (s.group.parent) this.holder.remove(s.group); hideDevice(s); });
  }
  switchTo(i) {
    if (!this.slots[i] || this.state==='throw' || this.state==='melee') return;
    // Grenades return to inventory when the player switches before throwing.
    if (this.state === 'cook') this.cancelThrow();
    if(i===this.cur && !this.bladeEquipped)return;
    resetRig(this.w);this.clearZoom();
    this.w.remainingCycle=this.cycleT;this.w.remainingCool=this.cool;
    this.cur = i; this.showCurrent();
    this.state = 'switch'; this.stateT = 0;
    this.stateDur = (this.owner.hasPerk('amped') ? 0.3 : 0.55)*(this.w.stats.swap||1);
    this.lastEquipAt=this.game.time;
    this.game.audio.ui('equip');
    this.adsT = Math.min(this.adsT, 0.3);
  }
  canAct() { return this.state === 'idle'; }
  startReload() {
    const w = this.w;
    if (!w || this.bladeEquipped || this.state !== 'idle' || w.mag >= w.stats.mag || w.reserve <= 0) return;
    this.reloadSeq=reloadSpec(w);this.dry=!w.mag;this.shellIndex=0;this.scopeStage=0;
    this.state = 'reload'; this.stateT = 0; this.reloadStage = 0;
    this.game.audio.click?.(1450,.055,.32);
    let t = w.stats.reload;
    if (this.owner.hasPerk('sleight')) t *= 0.65;
    if (w.stats.type === 'launcher' && this.owner.hasPerk('amped')) t *= 0.6;
    if (w.stats.shellReload) t = w.stats.reload * (this.owner.hasPerk('sleight') ? 0.65 : 1);
    this.stateDur=t*(w.stats.shellReload||this.dry?1:.91);
  }
  refill(frac = 1) {
    for (const s of this.slots) s.reserve = Math.min(s.stats.reserve * 2, s.reserve + Math.ceil(s.stats.reserve * frac));
  }
  fullAmmo() {
    for (const s of this.slots) {
      s.mag=s.stats.mag; s.reserve=s.stats.reserve; s.leftCount=Math.ceil(s.mag/2);
      s.firstFired=false;if(s.stats.auxiliary)s.aux=1;
    }
  }
  operateKit() {
    const w=this.w, g=this.game;
    if(this.bladeEquipped || this.state!=='idle' || this.cycleT>0 || this.cool>0 || this.owner.sprinting)return;
    if(w.pairedFeed){
      w.tube=1-w.tube;w.stats=w.pairedFeed[w.tube];this.clearZoom();
      this.state='switch';this.stateT=0;this.stateDur=.32;
      g.audio.reload('bolt',w.id);return;
    }
    if(!w.stats.auxiliary)return;
    if(!w.aux){g.hud.popup('下挂已空 · 需要补给','#ffc083');return;}
    const origin=this.muzzleWorld(new THREE.Vector3()),dir=g.camera.getWorldDirection(new THREE.Vector3());
    const v=dir.multiplyScalar(30),pl=this.owner;
    const shot=new Projectile(g,'rocket',origin,v,pl,6,{launcher:w.id,kit:w.att.kit});
    g.projectiles.push(shot);g.onNetNade?.('rocket',origin,v,6,w.id,w.att.kit);
    w.aux=0;this.burstLeft=0;this.cool=.65;this.vmKick+=.046;
    g.audio.shot('rpg',null,false);g.makeNoise(pl.pos,70,pl.team);pl.revealT=1.5;
  }

  // Exact critically damped response to the accumulated shot impulse. Sample before
  // camera/trace; the shot itself never teleports the reticle on its firing frame.
  trackRecoil(dt){
    // 纯反馈通道（视场冲击、微侧倾、后推）快速回弹，不改变准星指向。
    this.fovKick=damp(this.fovKick||0,0,16,dt);
    this.camRoll=damp(this.camRoll||0,0,11,dt);
    this.camPush=damp(this.camPush||0,0,20,dt);
    if(this.w?.stats?.type==='sniper'){
      this.viewRise=this.rp;this.viewYaw=this.recoilYaw||0;
      this.vmKick=damp(this.vmKick,0,14,dt);this.vmRot=damp(this.vmRot,0,10,dt);
      return;
    }
    const rate=39, decay=Math.exp(-rate*dt);
    for(const [key,v,target] of [['viewRise','riseVelocity',this.rp],['viewYaw','yawVelocity',this.recoilYaw||0]]){
      const x=(this[key]||0)-target, speed=this[v]||0, c=speed+rate*x;
      this[key]=target+(x+c*dt)*decay;
      this[v]=(speed-rate*c*dt)*decay;
    }
    this.viewRise=clamp(this.viewRise,0,recoilCeiling(this.owner.pitch,this.owner.punchV));
    const push=this.kickDrive||0;
    this.vmKick=damp(this.vmKick,push,36,dt);
    this.vmRot=damp(this.vmRot,push*1.35,29,dt);
    this.kickDrive=damp(push,0,16,dt);
  }
  update(dt, input) {
    if(this.cycleSound&&(this.cycleSound.t-=dt)<=0){
      const {slot,stage}=this.cycleSound;this.cycleSound=null;
      if(this.owner.alive&&this.w===slot&&!this.bladeEquipped&&this.state==='idle')this.game.audio.reload(stage,slot.id);
    }
    const game = this.game, pl = this.owner, w = this.w;
    if (!w) return;
    const st = w.stats;
    this.stateT += dt;
    this.cool -= dt; this.cycleT -= dt; this.boltT = Math.max(0, this.boltT - dt);
    for(const other of this.slots)if(other!==w){
      other.remainingCycle=Math.max(0,(other.remainingCycle||0)-dt);
      other.remainingCool=Math.max(0,(other.remainingCool||0)-dt);
    }
    // 开火或开镜会立即收枪退出冲刺；视角模型同步结束冲刺姿势，避免长按左键时在两种姿势间来回抽动。
    if (pl.sprinting && (input.fire || input.firePressed || input.ads)) {
      pl.cancelSprint();
    }
    const sprinting = pl.sprinting;
    this.sprintWait=sprinting?Math.min(.048,st.sprintFire):Math.max(0,(this.sprintWait||0)-dt);
    if(input.devicePressed)this.operateKit();
    // 状态机
    if (this.state === 'reload') {
      advanceReload(this,input);
    } else if (this.state === 'switch' || this.state === 'melee' || this.state === 'throw' || this.state === 'use') {
      if (this.state === 'melee' && !this.meleeHit && this.stateT >= (this.heavyMelee ? .265 : .115)) { this.meleeHit = true; this.doMelee(); }
      if (this.stateT >= this.stateDur) {
        this.state = 'idle';
        if (this.nadeRig) this.hideNade();
        this.throwReleased = false;
      }
    }
    if (this.state==='cook' && this.grenade)this.handlePin(dt,input);
    if(!pl.alive)return;
    if(this.waitForTriggerRelease){
      this.pendingTap=false;this.burstLeft=0;
      if(!input.fire && !input.firePressed && !input.ads && !input.adsPressed)this.waitForTriggerRelease=false;
      else input={...input,fire:false,firePressed:false,ads:false,adsPressed:false};
    }
    // 瞄准
    if(this.bladeEquipped && this.state==='idle' && !input.blade){
      if(input.adsPressed || input.ads)this.melee(true);
      else if(input.firePressed || input.fire)this.melee();
    }
    const popup = input.zoomStep!=null && this.adjustZoom(input.zoomStep) ? `瞄具 · ${this.zoomPower}×`
      : input.changeOptic && this.toggleOptic() ? (this.sideAim ? '侧瞄 · 开' : this.w?.stats?.backupSight ? '侧瞄 · 关' : `瞄具 · ${this.zoomPower}×`) : null;
    if(popup)game.hud.popup(popup,'#b9e7e9');
    if(input.lightPressed && w.lamp && !this.bladeEquipped) {w.lightOn=!w.lightOn;game.audio.click(720,.04,.1);}
    for(const slot of this.slots)slot.heat=Math.max(0,(slot.heat||0)-dt*.21);
    const wantAds=this.aimInput(input) && !sprinting;
    if(st.lockTime)updateLock(this,dt,wantAds);
    updateDevices(this,dt);
    const aimTime=st.type==='sniper'?clamp(st.ads*.45,.16,.23):st.ads;
    this.adsT=clamp(this.adsT+(wantAds?dt/aimTime:-dt/(aimTime*.8)),0,1);
    this.sprintT = damp(this.sprintT, sprinting ? 1 : 0, 10, dt);
    // 射击
    const burst=st.fire==='burst';
    const winding=this.sprintWait>0;
    if(this.bladeEquipped || this.state!=='idle' || game.tacOpen || sprinting)this.pendingTap=false;
    else if(winding && (input.firePressed || (input.fire && !this.triggerHeld)))this.pendingTap=true;
    const tap=!winding && this.pendingTap;
    if(tap)this.pendingTap=false;
    this.burstGap=(this.burstGap||0)-dt;
    if (sprinting || this.state!=='idle' || game.tacOpen) this.burstLeft=0;
    if (!this.bladeEquipped && burst && !winding && (tap || ((input.fire || input.firePressed) && !this.triggerHeld)) && this.cool<=0 && this.burstGap<=0 && this.state==='idle' && !sprinting)
      this.burstLeft=Math.min(w.mag,3);
    const fireInput=burst ? this.burstLeft>0 || (!w.mag && input.fire && !this.triggerHeld) : tap || (input.fire||input.firePressed) && (st.fire==='auto' || !this.triggerHeld);
    if (input.fire && sprinting) pl.cancelSprint();
    if (!this.bladeEquipped && !winding && fireInput && this.state === 'idle' && this.cool <= 0 && this.cycleT <= 0 ) {
      if (w.mag > 0) {
        if(w.pairedFeed && !(w.tube ? w.mag-w.leftCount : w.leftCount)){
          game.hud.popup(`当前仓空 · [${game.bindLabel('device')}] 切仓或装填`,'#ffc083');
        }else if(st.lockTime && this.lockProgress!==1){
          if(!this.triggerHeld)game.hud.popup(st.target==='air'?'瞄准敌方空中单位并等待锁定':'瞄准可破坏的载具并等待锁定','#ffd580');
        }else this.fire();
        if (burst && (--this.burstLeft<=0 || !w.mag)) { this.burstLeft=0; this.burstGap=.235; }
      }
      else if (!this.triggerHeld) { game.audio.empty(); if (w.reserve > 0) this.startReload(); }
    } else if (fireInput && this.state === 'reload' && st.shellReload && w.mag > 0) {
      this.state = 'idle';
    }
    this.triggerHeld = input.fire;
    if (!this.bladeEquipped && w.mag === 0 && this.state === 'idle' && w.reserve > 0 && this.cool < -0.15) this.startReload();
    // 后坐力上限按当前绝对视角计算：压枪下移视角会腾出空间，抬头则收紧。
    const recoilCap = recoilCeiling(pl.pitch, pl.punchV);
    if (this.rp > recoilCap) this.rp = recoilCap;
    // 后坐力恢复
    if (performance.now() - this.lastShot > 120) { this.rp = damp(this.rp, 0, 7, dt); this.recoilYaw=damp(this.recoilYaw||0,0,9,dt); this.shotsInRow = 0; }
    // Viewmodel translation and rise are integrated with the camera in trackRecoil.
    this.vmRoll = damp(this.vmRoll || 0, 0, 12, dt);
    this.flashT -= dt;
    w.flash.visible = this.flashT > 0;
    if (w.flash.visible) {
      const base = w.flash.userData.base || (st.suppressed ? 0.09 : 0.32);
      const pulse = this.flashDur > 0 ? clamp(this.flashT / this.flashDur, 0, 1) : 0;
      w.flash.scale.setScalar(base * (0.85 + 1.05 * pulse) * (0.9 + Math.random() * 0.2));
      w.flash.material.rotation = Math.random() * 6;
    }
    this.updateViewmodel(dt, input);
  }

  currentSpread() {
    const pl = this.owner, st = this.w.stats;
    const spd = Math.hypot(pl.vel.x, pl.vel.z);
    let hip = st.hip * (1 + spd / 6 * 0.6) * (pl.onGround ? 1 : 2.2) * (pl.crouchT > 0.5 ? 0.8 : 1);
    hip *= 1 + Math.min(this.shotsInRow, 10) * 0.03;
    const precision=st.type==='sniper' || st.type==='marksman';
    const ads=st.adsSpread*(1+spd/6*(precision?5:1.2));
    const condition=(this.w.braced?.73:1)*(1+Math.max(0,(this.w.heat||0)-.6)*.44);
    if (!precision) return lerp(hip,ads,this.adsT)*condition;
    // 镜片显现时不再混入腰射散布；镜心不吸附目标。精确类急速补射会有额外散布。
    const steady=pl.onGround && spd<.18 && !pl.sliding && !pl.ride;
    const recovery=st.fire==='bolt' ? 0 : Math.max(0,1-(performance.now()-this.lastShot)/410);
    const cone=(steady?0:ads+(pl.onGround?0:.65))+recovery*st.recoilV*.105;
    return lerp(hip,cone,Math.min(1,this.adsT/.85))*condition;
  }

  fire() {
    const game = this.game, pl = this.owner, w = this.w, st = w.stats;
    w.mag--;
    this.cool = 60 / st.rpm;
    // 所有枪击发时枪栓/套筒后移：在整个射击循环内后坐再复位。
    this.boltDur = 60 / st.rpm; this.boltT = this.boltDur;
    if(w.pairedFeed && !w.tube)w.leftCount--;
    if(st.paired && !w.firstFired && w.mag){
      w.firstFired=true;this.cool=.15;this.cycleT=0;
    }else if(st.fire==='bolt'||st.fire==='pump'){
      w.firstFired=false;this.cycleT=60/st.rpm;
    }
    const cone=this.currentSpread();
    w.heat=Math.min(1.3,(w.heat||0)+warmth(st));
    this.lastShot = performance.now();
    this.shotsInRow++;
    pl.stats.shots++;
    const cam = game.camera;
    const cameraOrigin = cam.position.clone();
    const cameraForward=sightDirection(cam,this,game.settings,new THREE.Vector3());
    const muzzleW = this.muzzleWorld(new THREE.Vector3());
    // Aim through the exact screen-center ray, then send the shot from the muzzle
    // toward that same world-space point. This removes the camera/muzzle parallax.
    const reach = st.type === 'sniper' || st.type === 'marksman'
      ? Math.max(400, Math.hypot(game.world.def.size, game.world.def.size, 80)) : 400;
    const aimPoint = traceBullet(game, pl, cameraOrigin, cameraForward, reach).point;
    const origin = muzzleW.clone();
    const fwd = aimPoint.sub(muzzleW).normalize();
    if (st.projectile === 'rocket') {
      const mark=this.mark?pointOf(this.mark,new THREE.Vector3()):null;
      const vel=mark?mark.clone().sub(origin).normalize():fwd.clone();
      if(st.trajectory==='top')vel.y+=.63;
      vel.normalize().multiplyScalar(st.trajectory==='arc'?35:55);
      const p=new Projectile(game,'rocket',origin,vel,pl,10,{launcher:st.id,kit:w.att.kit,mark,follow:this.mark});
      this.mark=null;this.lockProgress=0;
      game.projectiles.push(p);
      if (game.onNetNade) game.onNetNade('rocket', p.pos, p.vel, 10,st.id,w.att.kit,mark?.toArray());
    } else {
      const spread = cone * DEG * 0.5;
      let anyHit = false, kill = false, head = false, rHit = null;
      for (let i = 0; i < st.pellets; i++) {
        const d = spread>1e-8 ? spreadDir(fwd, spread, new THREE.Vector3()) : fwd.clone();
        const r = fireHitscan(game, pl, origin, d, st, st.name,{quickSwap:game.time-this.lastEquipAt<=1.35});
        if (st.echo && r.ent?.alive && r.ent.pos && game.time >= (this.echoAfter || 0)) {
          this.echoAfter = game.time + 4;
          game.addPing(r.ent.pos, '回声', pl.team, true, 'enemy', game.pingOwner(), true);
        }
        if (i === 0) rHit = r;
        if (r.ent) { anyHit = true; if (r.killed) kill = true; if (r.part === 'head') head = true; }
        if (i < 3 && (st.tracer || this.shotsInRow % 2 === 1 || st.pellets > 1 || st.fire !== 'auto')) game.effects.tracer(muzzleW.clone().addScaledVector(fwd, 0.5), r.point, st.tracer?[6.2,3.4,1.7]:[3.4,2.2,1.05]);
      }
      if (anyHit) { pl.stats.hits++; game.hud.hitmarker(kill, head); game.audio.hit(kill, head); }
      if (game.onNetShot) game.onNetShot(origin, fwd, rHit ? Math.min(600, rHit.t) : 60, st);
    }
    // 特效
    this.flashDur = st.flashHide ? 0 : st.suppressed ?.025 :.075;
    this.flashT = this.flashDur;
    if (!st.suppressed && !st.flashHide) game.effects.flashLight(muzzleW, 0xffb050, 17, 0.09, 17);
    // 近场枪口粒子只做短促点缀，避免连射时叠加的加色粒子遮住准星与目标。
    game.effects.muzzle?.(muzzleW, fwd, st.suppressed ?.32 :.9, false);
    if (st.type !== 'launcher' && st.type !== 'shotgun') {
      const right = _v2.set(1, 0, 0).applyQuaternion(cam.quaternion);
      if (st.fire !== 'pump') game.effects.shell(muzzleW.clone().addScaledVector(fwd, -0.4).addScaledVector(right, 0.05), right);
    }
    game.audio.shot(st.sound, null, st.suppressed, w.id);
    if(st.fire==='bolt'||st.fire==='pump'&&!w.firstFired)this.cycleSound={slot:w,stage:st.fire==='bolt'?'bolt':'shell',t:st.fire==='bolt'?.25:.2};
    game.makeNoise(pl.pos, acoustics(st), pl.team, false, true);
    if (!st.suppressed) pl.revealT = 1.5;
    // 后坐力
    const adsMul = (w.braced?.74:1)*lerp(1, 0.75, this.adsT) * (pl.crouchT > 0.5 ? 0.85 : 1);
    const sniper=st.type==='sniper';
    const kick = st.recoilV * (sniper?2.3:1.95) * DEG * adsMul;
    const side = (Math.random() - 0.4) * st.recoilH * 1.35 * DEG * adsMul;
    // Recover independently of mouse pitch/yaw. The cap follows the current absolute angle:
    // pulling down opens headroom, looking overhead spends it. Per-shot kick is unchanged.
    const recoilCap = recoilCeiling(pl.pitch, pl.punchV);
    this.rp=Math.min(recoilCap,this.rp+kick);
    this.recoilYaw=clamp((this.recoilYaw||0)-side,-.095,.095);
 this.viewRise=this.rp; this.viewYaw=this.recoilYaw; this.riseVelocity=0; this.yawVelocity=0;
    // 开火当帧就落到枪模/镜头上的瞬时冲击，不等阻尼渐入：这是“顶肩”的手感来源。
    // 镜头通道只做视场、侧倾与后推，不改变准星指向，因此不破坏准星稳定性。
    const feel = st.recoilV * (sniper ? 1.25 : st.type === 'shotgun' ? 1.15 : st.type === 'pistol' ? .72 : st.type === 'launcher' ? 1.4 : 1) * adsMul;
    const vmPunch = (.11 + st.recoilV *.06) * adsMul * (sniper ? 1.7 : 1);
    this.kickDrive = Math.min(.32, (this.kickDrive||0) + (.095 + st.recoilV *.07) * adsMul);
    this.vmKick = Math.min(.5, (this.vmKick||0) + vmPunch);
    this.vmRot = Math.min(.75, (this.vmRot||0) + vmPunch * 1.4);
    this.vmRoll = clamp((this.vmRoll||0) + side * 1.25, -.09,.09);
    this.fovKick = Math.min(5.5, (this.fovKick||0) + (.65 + feel *.75) * (sniper ? 1.3 : 1));
    this.camRoll = clamp((this.camRoll||0) + side * 3.0 + (Math.random() -.5) *.01 * adsMul, -.09,.09);
    this.camPush = Math.min(.1, (this.camPush||0) + (.032 + feel *.016));
    if(sniper){
      this.viewRise=this.rp;this.viewYaw=this.recoilYaw;
      this.vmRoll=clamp((this.vmRoll||0)+(Math.random()-.5)*.05,-.12,.12);
      pl.punch(st.recoilV*.02);
    }
  }
  muzzleWorld(out) {
    const w = this.w;
    if (this.owner.thirdPerson && !this.owner.mounted && this.owner.localMuzzle) {
      const m = this.owner.localMuzzle(out);
      if (m) return m;
    }
    this.pivot.updateMatrixWorld(true);
    w.info.muzzle.getWorldPosition(out);
    // 视图模型坐标系与世界同步（pivot = 相机变换）
    return out;
  }
  doMelee() {
    const game = this.game, pl = this.owner, cam = game.camera;
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    // 第三人称镜头在角色身后，近战距离与射线必须从角色眼睛起算。
    const origin = pl.thirdPerson && !pl.mounted && pl.eyePos ? pl.eyePos(new THREE.Vector3()) : cam.position;
    let best = null, bd = 2.3;
    for (const e of game.entities) {
      if (!e.alive || !e.chestPos || e===pl || e.team===pl.team || e.targetable===false) continue;
      const c = e.chestPos(new THREE.Vector3());
      const d = c.distanceTo(origin);
      if (d > bd) continue;
      const dir = c.clone().sub(origin).normalize();
      if (dir.dot(fwd)<.66 || game.world.lineBlocked(origin,c))continue;
      best = e; bd = d;
    }
    if (best) {
      const killed = best.takeDamage(this.heavyMelee ? 75 : 35, { attacker: pl, dir: fwd, weapon: '战术刀', melee: true });
      game.hud.hitmarker(killed, false); if(!(this.bladeEquipped && game.audio.bladeHit?.(true,this.heavyMelee))) game.audio.hit(killed);
      game.effects.blood(best.chestPos(new THREE.Vector3()), fwd, false);
    } else {
      const hit = game.world.raycast(origin, fwd, 1.8);
      if (hit) { if(hit.box.panel)game.world.alterPanel(hit.box.panel,this.heavyMelee?75:35);game.effects.impact(hit.point, hit.normal, hit.box.mat || 'concrete',!hit.box.panel); if(!(this.bladeEquipped && game.audio.bladeHit?.(false,this.heavyMelee))) game.audio.click(700, 0.08, 0.4); }
    }
  }
  melee(heavy=false) {
    if (this.state !== 'idle' && this.state !== 'reload') return;
    this.backhand=!this.backhand;this.clearZoom();resetRig(this.w);this.reloadSeq=null;
    this.heavyMelee=!!this.bladeEquipped && heavy;
    this.state = 'melee'; this.stateT = 0; this.stateDur = this.heavyMelee ? .72 : this.bladeEquipped ? .39:.53; this.meleeHit = false;
    if(this.bladeEquipped && this.game.audio.bladeSwing?.(this.heavyMelee)) return;
    this.game.audio.swipe?.();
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
    const sleeve = this.sleeve||mat(this.game.playerSleeve || 'fab_ally');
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
  handlePin(dt,input) {
    const g=this.grenade;
    this.throwArmT-=dt;
    if (this.throwArmT<=0 && (input.lethalPressed||input.tacticalPressed||input.reloadPressed||input.meleePressed)) {this.cancelThrow();return;}
    const pulling=input.firePressed||input.adsPressed;
    if(g.type==='stim'){
      if(pulling){this.cancelThrow();this.beginThrow(g.kind,g.type);}
      return;
    }
    if(input.fire||input.ads||pulling)this.throwStyle=this.styleOf({fire:input.fire||input.firePressed,ads:input.ads||input.adsPressed});
    if(g.type==='frag') {
      if(!this.cooking && pulling){this.cooking=true;g.fuse=FUSES.frag;if(!this.game.audio.grenadePinPop?.())this.game.audio.click(2740,.066,.24);}
      if(!this.cooking)return;
      g.fuse=Math.max(0,g.fuse-dt);this.cookT=FUSES.frag-g.fuse;
      if(!g.fuse){this.waitForTriggerRelease=true;this.releaseGrenade('low',true);this.state='idle';this.hideNade();return;}
      if(input.fire||input.ads)return;
    }else if(!pulling)return;
    // Freeze the exact position and velocity used by the last preview. Only the arm follows through.
    if(!this.cooking)this.game.audio.grenadePinPop?.();
    this.waitForTriggerRelease=true;
    this.pendingThrowStyle=this.throwStyle;this.throwReleased=true;
    this.state='throw';this.stateT=0;this.stateDur=this.owner.hasPerk('amped') ? .24:.32;
    this.releaseGrenade(this.pendingThrowStyle);
  }
  beginThrow(kind, id, select=false) {
    const pl = this.owner;
    const inv = kind === 'lethal' ? pl.lethal : pl.tactical;
    if (!inv || inv.count <= 0 || (this.state !== 'idle' && this.state !== 'reload')) return false;
    if (id === 'stim' && !select) {
      inv.count--; pl.hp = pl.maxHp; pl.dmgT = 99;
      this.state = 'use'; this.stateT = 0; this.stateDur = 0.5;
      this.game.audio.tone(900, 0.15, 0.15, 'triangle'); this.game.hud.popup('兴奋剂 生命已恢复', '#7cf');
      return false;
    }
    inv.count--;
    this.clearZoom();this.bladeEquipped=false;this.grenade = { type: id, kind };
    this.cooking = false; this.cookT = 0;
    // 破片手雷在按住鼠标后才启用引信；其他投掷物保留点按出手。
    this.state = 'cook'; this.stateT = 0;
    this.throwArmT = 0.14; this.throwStyle = 'high'; this.pendingThrowStyle = 'high';
    this.throwReleased = false;
    if(id==='stim')return true;
    this.showNade(id);
    if(!this.game.audio.grenadePinStart?.()){
      this.game.audio.click(2100, 0.04, 0.25);
      this.game.audio.click(900, 0.05, 0.2, null);
    }
    return true;
  }
  // 再按一次同类键 / 切枪 / 近战 / 换弹：把投掷物收回去
  cancelThrow() {
    if (this.state !== 'cook' || !this.grenade) return;
    this.waitForTriggerRelease=true;
    if(this.cooking){this.releaseGrenade('low',true);this.cooking=false;this.state='idle';this.hideNade();return;}
    const inv = this.grenade.kind === 'lethal' ? this.owner.lethal : this.owner.tactical;
    if (inv) inv.count=Math.min(inv.max,inv.count+1);
    this.grenade = null;
    this.state = 'idle';
    this.hideNade();
    this.game.audio.click(1200, 0.05, 0.2);
  }
  styleOf(input) { return (input.fire && input.ads) ? 'power' : input.ads ? 'low' : 'high'; }
  releaseGrenade(style='high',drop=false) {
    const g=this.grenade;if(!g)return;
    this.grenade=null;this.cooking=false;this.cookT=0;
    const game=this.game,pl=this.owner;
    const {p:pos,vel}=launchState(game,style,drop);
    const fuse=g.fuse??FUSES[g.type];
    const shell=new Projectile(game,g.type,pos,vel,pl,fuse);
    game.onNetNade?.(g.type,pos,vel,fuse);
    if(fuse<=0)shell.detonate();else game.projectiles.push(shell);
    if(!drop&&!game.audio.grenadeThrow?.(pl.pos,g.type))game.audio.whoosh(pl.pos);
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
    const scopedAim=st.type==='sniper'&&this.adsT>.35;
    this.sway.x = damp(this.sway.x, clamp(-input.mdx * 0.0006, -0.05, 0.05), scopedAim?42:8, dt);
    this.sway.y = damp(this.sway.y, clamp(input.mdy * 0.0006, -0.05, 0.05), scopedAim?42:8, dt);
    const spd = Math.hypot(pl.vel.x, pl.vel.z);
    if (pl.onGround) this.bobPhase += dt * spd * (pl.sprinting ? 1.5 : 1.9);
    const bobAmt = Math.min(1, spd / 5) * (1 - this.adsT * 0.9);
    const a = this.adsT, ae = a * a * (3 - 2 * a);
    const hip = st.type === 'pistol' ? _v2.set(0.12, -0.105, -0.3) : st.type === 'launcher' ? _v2.set(0.15, -0.135, -0.25) : _v2.set(0.15, -0.135, -0.3);
    const optic=this.viewOptic, sideAim=this.sideAim;
    const extra = (st.type === 'pistol' ? 0.26 : st.type === 'launcher' ? 0.12 : optic === 'iron' ? 0.03 : 0.0)
      + (sideAim ? 0.12 : 0);
    // 机瞄 ADS 使用原机瞄眼线高度（略高于可见导轨），使枪身/导轨位于视线下方并形成近大远小透视；
    // 光学瞄具继续用各自镜片轴线；侧瞄横向对准斜置机械瞄具，纵深保持主瞄具眼距避免枪体贴脸。
    const baseSight = optic === 'iron' && w.info.railSight ? w.info.railSight : w.info.sight;
    const sight = sideAim && w.info.offsetSight
      ? _sideV.set(w.info.offsetSight.x, w.info.offsetSight.y, baseSight.z) : baseSight;
    const ads = _v.set(-sight.x, -sight.y, -sight.z - extra);
    const pos = _v3.copy(hip).lerp(ads, ae);
    // 高倍镜与红点/全息共用 sway（1 - ae*0.8），镜圈投影与枪身刚性绑定，幅度天然一致。
    const bx = Math.sin(this.bobPhase) * 0.012 * bobAmt, by = -Math.abs(Math.cos(this.bobPhase)) * 0.012 * bobAmt;
    pos.x += bx + this.sway.x * (1 - ae * (scopedAim?1:0.8)); pos.y += by + this.sway.y * (1 - ae * (scopedAim?1:0.8));
    pos.z += this.vmKick * (1 - ae * 0.5);
    // 呼吸（开镜时保留轻微起伏）
    const t = performance.now() * 0.001;
    pos.y += Math.sin(t * 1.6) * (0.002 * (1 - ae) + 0.0009 * ae);
    pos.x += Math.sin(t * 0.9) * 0.0012 * ae;
    // 落地缓冲：枪身随相机一起下沉并上抬枪口
    const land = pl.landDip || 0;
    pos.y -= land * 0.55; pos.z += land * 0.2;
    let rx = this.vmRot * (1 - ae * 0.6) + land * 1.1, ry = 0, rz = bx * 2 + (this.vmRoll || 0) * (1 - ae * 0.5);
    // 步伐带来的轻微侧倾与俯仰
    rz += Math.sin(this.bobPhase) * 0.012 * bobAmt;
    rx += Math.cos(this.bobPhase * 2) * 0.004 * bobAmt;
    // 冲刺姿势
    const s = this.sprintT;
    pos.x += -0.06 * s; pos.y += -0.05 * s; pos.z += 0.03 * s;
    rx += -0.25 * s; ry += 0.7 * s; rz += 0.35 * s;
    // 滑铲
    rz -= .3*(pl.slideBlend||0);
    // 状态动画
    const k = this.stateDur ? clamp(this.stateT / this.stateDur, 0, 1) : 1;
    if(this.state==='reload'){
      const gesture=reloadPose(this,k,pos);rx+=gesture.pitch;ry+=gesture.yaw;rz+=gesture.roll;
    }else resetRig(w);
    // 射击时枪栓/套筒随枪机后坐：后移再复位（换弹时由 reloadPose 接管）。
    if(w.info.charging && this.state!=='reload'){
      const cycle=this.boltT>0&&this.boltDur>0 ? Math.sin(clamp(this.boltT/this.boltDur,0,1)*Math.PI) : 0;
      w.info.charging.position.z=w.rig.chargingHome+cycle*w.rig.chargingTravel;
    }
    if (this.state === 'switch') { const e = 1 - k; pos.y -= e * 0.3; rx -= e * 0.6; }
    if (this.state === 'melee') { const e = Math.sin(k * Math.PI); pos.z -= e * 0.15; pos.x -= e * 0.1; ry += e * 0.8; rz -= e * 0.4; }
    if (this.state === 'throw' || this.state === 'cook' || this.state === 'use') {
      const e = this.state === 'cook' ? 1 : Math.sin(k * Math.PI);
      pos.y -= e * 0.25; rx -= e * 0.5; pos.x += e * 0.05;
    }
    if (st.fire === 'bolt' && this.cycleT > 0) { const e = Math.sin((1 - this.cycleT / (60 / st.rpm)) * Math.PI); rz += e * 0.2 * (1 - ae * 0.5); pos.y -= e * 0.02; }
    if (st.fire === 'pump' && this.cycleT > 0) { const e = Math.sin((1 - this.cycleT / (60 / st.rpm)) * Math.PI); pos.z += e * 0.04; }
    // 侧瞄：视野侧倾，同时让枪身在画面内反向回正，使斜置照门与准星保持水平对正。
    const sideRoll = sideAim ? -.79 * a : 0;
    rz -= sideRoll;
    // Rotate around the eye line, not the weapon origin. Keep the glass on the shot ray.
    if(this.state==='idle' && !this.bladeEquipped && a>.35){
      const lock=clamp((a-.35)/.5,0,1);
      const tight=sideAim||optic==='holo'||optic==='reddot'||this.usesOpticLens;
      const weight=lock*(tight?.985:.93);
      rx*=1-weight;ry*=1-weight;
      this.holder.rotation.set(rx,ry,rz);
      _v2.copy(sight).applyEuler(this.holder.rotation);
      pos.x=lerp(pos.x,-_v2.x,weight);pos.y=lerp(pos.y,-_v2.y,weight);
      pos.z=lerp(pos.z,-_v2.z-extra,weight*.9);
    }
    // Solve eye relief in camera space. The old sight depth left just 13.6 mm
    // behind the rear glass, projecting it well beyond the final aperture.
    const glass=this.usesOpticLens&&w.info.eyepiece;
    const fov = lerp(52, st.type === 'pistol' ? 45 : 40, ae);
    const scale=game.settings.buttonScale||1;
    const diameter=Math.min(innerHeight*(optic==='thermal'?.62:.70),innerWidth*(optic==='thermal'?.68:.76))*scale;
    this.scopeScale=1;
    if(glass){
      const anchor=_v2.copy(glass.position).multiply(w.info.group.scale).add(w.info.group.position);
      const radius=glass.geometry.parameters.radius*w.info.group.scale.x;
      const focal=innerHeight*.5/Math.tan(fov*DEG*.5);
      const relief=Math.max(.035,2*radius*focal/diameter);
      const lock=THREE.MathUtils.smoothstep(a,.05,.8);
      rx*=1-lock;ry*=1-lock;
      this.holder.rotation.set(rx,ry,rz);
      anchor.applyEuler(this.holder.rotation);
      pos.x=lerp(pos.x,-anchor.x,lock);pos.y=lerp(pos.y,-anchor.y,lock);
      const depth=lerp(Math.max(relief,-pos.z-anchor.z),relief,ae);
      pos.z=-depth-anchor.z;
      this.scopeScale=Math.min(1,2*radius*focal/(depth*diameter));
    }
    this.holder.position.copy(pos);
    this.holder.rotation.set(rx, ry, rz);
    // 高倍镜的镜圈/准星随枪身一起运动；下面在更新完 vmCamera 后按实际投影计算屏幕偏移。
    // 瞄具遮罩：高倍镜在 ADS 时收起瞄具体、保留枪身导轨，由镜内通道重绘放大画面；
    // 机瞄全程不显示原装准星/照门，只保留导轨与枪身；备用机瞄也不叠加旧准星层；
    // 红点/全息/折叠副镜保持原版表现。
    const third = !!(pl.thirdPerson && !pl.mounted);
    const scoped = !third && !sideAim && (['sniper','acog','thermal'].includes(optic) || w.alt) && this.adsT > 0.85;
    const lensAds = !third && this.scopeBlend>=1 && !glass;
    const ironAds = !third && !this.bladeEquipped && !sideAim && optic === 'iron' && this.adsT > 0.5;
    const legacyReflex = scoped && !this.usesOpticLens && optic !== 'iron';
    const nadeOut = this.state === 'cook' || (this.state === 'throw' && this.grenade);
    poseBlade(this,dt);
    this.holder.visible = !third && !this.bladeEquipped && !['melee','cook','throw'].includes(this.state) && !legacyReflex;
    if (w.info.opticParts) {
      for (const part of w.info.opticParts) part.visible = !(lensAds || ironAds);
    }
    // 备用机瞄使用斜置机械瞄具时收起顶部导轨；斜置瞄具本身随持枪显示，开镜时只留它。
    const offsetAds = ironAds && !!w.info.offsetParts;
    if (w.info.railParts) {
      for (const part of w.info.railParts) part.visible = !lensAds && !offsetAds;
    }
    if (w.info.ironParts) {
      for (const part of w.info.ironParts) part.visible = false;
    }
    if (w.info.offsetParts) {
      const show = !lensAds && (sideAim || !(a > .5 && optic !== 'iron'));
      for (const part of w.info.offsetParts) part.visible = show;
    }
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
    const showScope = this.usesOpticLens ? !third && this.scopeBlend>0 : scoped;
    game.scopeState = showScope && !sideAim && optic !== 'iron' ? (w.alt && optic === 'reddot' ? 'reflex' : optic) : null;
    const cone = this.currentSpread();
    const fovHalf = Math.max(0.01, (game.scopeFov ?? game.camera.fov) * DEG * 0.5);
    const gapPx = Math.min(innerHeight * 0.18, innerHeight * 0.5 * Math.tan(cone * DEG * 0.5) / Math.tan(fovHalf));
    const sc = this._scopeEl || (this._scopeEl = document.getElementById('scope'));
    if (sc) {
      const gapStr = gapPx + 'px';
      if (this._gapStr !== gapStr) { this._gapStr = gapStr; sc.style.setProperty('--gap', gapStr); }
    }
    const vmCam = game.vmCamera;
    if (vmCam.fov !== fov) { vmCam.fov = fov; vmCam.updateProjectionMatrix(); }
    // 高倍镜镜口与枪身刚性绑定：投影目镜等效深度处的点得到镜圈中心/倾角，
    // 与红点/全息镜片同源的 sway，使摆动、行走起伏与后坐时镜框和枪身同幅跟随。
    if (game.scopeState && this.usesOpticLens && w.info?.sight) {
      this.pivot.updateMatrixWorld(true);
      vmCam.updateMatrixWorld(true);
      const s = w.info.sight, D = 0.135, R = 0.05;
      _v2.set(s.x, s.y, s.z - D).applyMatrix4(this.holder.matrixWorld).project(vmCam);
      _v3.set(s.x + R, s.y, s.z - D).applyMatrix4(this.holder.matrixWorld).project(vmCam);
      const hw = innerWidth * 0.5, hh = innerHeight * 0.5;
      this.scopeSwayX = 0; this.scopeSwayY = 0;
      if(glass){
        _v.setFromMatrixPosition(glass.matrixWorld).project(vmCam);
        this.scopeSwayX=_v.x*hw/scale;this.scopeSwayY=-_v.y*hh/scale;
      }
      this.scopeRoll = Math.atan2(-(_v3.y - _v2.y) * hh, (_v3.x - _v2.x) * hw);
    }
  }
}