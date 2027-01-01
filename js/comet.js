// 单一对局时间线控制预告、空中演出、冲击和余烟。与地图预览共用游戏半径。
import * as THREE from 'three';
import { zoneRadius } from './supportZones.js';
import { mulberry32 } from './util.js';
import { qualityOf } from './quality.js';

const UP=new THREE.Vector3(0,1,0), TAU=2*Math.PI;
const ease=THREE.MathUtils.smoothstep;
export class Comet {
  constructor(mode,point,owner,remote) {
    this.mode=mode; this.game=mode.game; this.pos=point.clone(); this.owner=owner; this.remote=remote;
    this.radius=zoneRadius('comet',this.game.world);
    const h=this.game.world.half;
    this.waveReach=Math.hypot(h+Math.abs(point.x),h+Math.abs(point.z));
    this.alive=true; this.age=0; this.impact=false; this.lastTrail=-1;
    this.rng=mulberry32(1973); this.root=new THREE.Group(); this.game.scene.add(this.root);
    this.current=new THREE.Vector3(); this.ahead=new THREE.Vector3();
    this.epoch=performance.now(); this.reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  mesh(geo,color,opacity=1) {
    const mat=new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,fog:false,side:THREE.DoubleSide});
    const o=new THREE.Mesh(geo,mat); this.root.add(o); return o;
  }
  arrive() {
    this.body=new THREE.Group(); this.root.add(this.body);
    const hull=this.mesh(new THREE.CapsuleGeometry(.84,6,5,12),0x080a10);
    const nose=this.mesh(new THREE.ConeGeometry(.84,2,12),0x11151c);
    const flare=this.mesh(new THREE.ConeGeometry(.7,3,10).rotateX(Math.PI),0xffad48,.88);
    nose.position.y=4; flare.position.y=-5;
    this.body.add(hull,nose,flare);
    for (const a of [0,Math.PI/2]) {
      const fins=this.mesh(new THREE.BoxGeometry(4,1.3,.12),0x06080c);
      fins.rotation.y=a; fins.position.y=-2.65; this.body.add(fins);
    }
    this.body.scale.setScalar(1+this.radius/180);
    this.shadow=this.mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),0x000000,.5);
    this.shadow.material.map=this.game.effects.texSoft;
    this.lastPass=-1;
    this.mode.feed('制导导弹已入场','冲击倒计时 10 秒','warn');
  }
  trace(t,p) {
    // 从目标对侧的天际线掠过战场，最后一帧精确落在确认点。
    const u=1-t, span=Math.max(160,this.game.world.half*2.35);
    const start=this.pos.x<0 ? span : -span;
    return p.set(this.pos.x*t+start*u,this.pos.y+u*(115+span*.16+92*t),this.pos.z*t+span*u*(.43-.78*t));
  }
  approach(t) {
    const g=this.game, w=g.world, p=this.current;
    this.trace(t,p); this.trace(Math.min(1,t+.001),this.ahead);
    const tangent=this.ahead.sub(p).normalize();
    this.body.position.copy(p); this.body.quaternion.setFromUnitVectors(UP,tangent);
    const {x,y,z}=p;
    this.shadow.visible=Math.max(Math.abs(x),Math.abs(z))<w.half;
    if (this.shadow.visible) {
      this.shadow.position.set(x,w.groundHeight(x,z,100,.1)+.08,z);
      this.shadow.rotation.y=Math.atan2(tangent.x,tangent.z);
      this.shadow.scale.set(12+9*t,1,25+10*t);
      this.shadow.material.opacity=.24+.54*t;
    }
    // 2.6s 音效交叠衔接。保留空间声像，压缩听觉距离以免大地图上完全听不见。
    const pass=Math.floor((this.age-20)/2.2);
    if (g.audio.enabled && pass!==this.lastPass) {
      this.lastPass=pass;
      g.audio.whoosh(g.camera.position.clone().lerp(p,.14));
    }
    if(this.age-this.lastTrail>.033) {
      this.lastTrail=this.age;
      g.effects.smoke.emit({x,y,z,vx:.35,vy:.9,vz:.16,life:3.3,s0:2.4,s1:7.8,a0:.84,c0:[.05,.05,.06],c1:[.22,.21,.23]});
    }
  }
  detonate() {
    this.impact=true;
    if (this.body) this.body.visible=this.shadow.visible=false;
    const g=this.game, p=this.pos, d=g.camera.position.distanceTo(p);
    // 距离按本图比例衰减，最远角也有短暂白光、模糊和耳鸣。
    const power=.27+.73*Math.exp(-d/this.radius);
    const gain=this.reduced ? power*.4 : power;
    g.shockLevel=Math.max(g.shockLevel||0,gain);
    // Apply the roll in the post pass so remote, dead and seated views all get one damped sway.
    g.waveTilt=Math.max(g.waveTilt||0,gain);g.waveStart=g.time;
    g.waveSide=p.x<g.camera.position.x?-1:1;
    const flash=1.65*gain;
    if (flash>(g.hud.flashT||0)) g.hud.flash(flash);
    if (g.player?.alive) g.player.shake(gain);
    if (g.audio.enabled) {
      g.audio.ring(1+power*2,.018+.031*power);
      g.audio.tone(118,1.85,.08+.1*power,'sine',null,.34);
    }
    this.wave=this.mesh(new THREE.RingGeometry(.925,1,96),0xffdea2,.68);
    this.wave.rotation.x=-Math.PI/2; this.wave.position.copy(p); this.wave.position.y=(g.world.land?p.y:0)+.38;
    this.shell=this.mesh(new THREE.SphereGeometry(1,48,16,0,TAU,0,Math.PI/2),0xfbc493,.23);
    this.shell.position.copy(this.wave.position);
    this.cloud=new THREE.Group(); this.cloud.position.copy(p); this.root.add(this.cloud);
    const count=Math.round(qualityOf(g.settings.quality).snow/215)+36;
    const smoke=new THREE.SpriteMaterial({map:g.effects.texSmoke,color:0x655550,transparent:true,depthWrite:false,opacity:.66,fog:false});
    const hot=smoke.clone(); hot.color.set(0xf39248);
    for(let i=0;i<count;i++) {
      const t=i/count, a=i*2.39996, r=this.rng(), stem=t<.33, rim=t>.8;
      // 单位半径的烟柱、伞盖和翻卷边缘；不同画质只改变烟团密度。
      const radius=stem ? r*.135 : rim ? .8+r*.09 : Math.sqrt(r)*.78;
      const y=stem ? .08+t*2.9 : rim ? .85+this.rng()*.07 : 1.2-radius*.32+this.rng()*.15;
      const blob=new THREE.Sprite(t>.33 && t<.5 ? hot : smoke);
      blob.position.set(Math.cos(a)*radius,y,Math.sin(a)*radius);
      const size=(stem ? .39 : .64)+this.rng()*.23;
      blob.scale.set(size,size*(rim ? .7 : 1),1); this.cloud.add(blob);
    }
    this.smoke=smoke; this.hot=hot;
    g.effects.explosion(p,3.4); g.audio.explosion(p,3.4);
    g.makeNoise(p,g.world.half*3,this.owner.team);
    if (!this.remote) this.resolveZone();
  }
  resolveZone() {
    // 地图上选的是水平圆域，不走普通手雷的单条遮挡射线或边缘零伤衰减。
    const g=this.game, w=g.world, p=this.pos;
    const hit={attacker:this.owner,weapon:'制导导弹',explosive:true};
    const distance=q=>Math.hypot(q.x-p.x,q.z-p.z);
    for (const e of g.entities) {
      if (!e.alive || !e.chestPos || e.hasState===false) continue;
      if (e!==this.owner && e.team===this.owner.team) continue;
      const point=e.chestPos(new THREE.Vector3()), d=distance(point);
      if (d>this.radius) continue;
      let dmg=330+490*(1-d/this.radius);
      if (e.isPlayer && e.hasPerk?.('eod')) dmg*=.5;
      if (e.isPlayer && e===this.owner) dmg*=.6;
      e.takeDamage(dmg,{...hit,point,dir:point.clone().sub(p).normalize()});
    }
    // 由世界原有破坏回调处理残骸、连锁反应和联机同步，远端不二次结算。
    for (const t of w.tanks||[]) if (t.alive && distance(t)<=this.radius+t.r) w.damageTank(t,2000,{...hit,point:p.clone()});
    for (const q of w.props||[]) if (q.alive && distance(q)<=this.radius+q.r) w.damageProp(q,2000,{...hit,point:p.clone()});
  }
  update(dt) {
    if (!this.alive) return;
    if (this.mode.over || this.game.mode!==this.mode) { this.dispose();return; }
    this.age=this.mode.isNet ? (performance.now()-this.epoch)/1000 : this.age+dt;
    if(this.age<20) return;
    if(!this.body && this.age<30) this.arrive();
    if(this.age<30) return this.approach((this.age-20)*.1);
    if (!this.impact) this.detonate();
    const t=this.age-30;
    if (t>=15) { this.dispose();return; }
    // 冲击波和伤害区域独立，偏心落点也可在淡出前越过最远角。
    const r=1+this.waveReach*Math.min(t*.52,1.4);
    this.wave.scale.setScalar(r); this.wave.material.opacity=.66*(1-ease(t,1.45,2.75));
    this.shell.scale.set(r,r*.42,r); this.shell.material.opacity=.21*(1-ease(t,1.15,2.55));
    this.wave.visible=this.shell.visible=t<2.75;
    const width=this.radius*(.1+.9*ease(t,0,3.1)+.14*ease(t,3.1,13));
    this.cloud.scale.set(width,this.radius*(.08+.92*ease(t,0,3.8)),width);
    this.cloud.position.x=this.pos.x+.31*t; this.cloud.position.y=this.pos.y+t*.22;
    this.cloud.rotation.y=.042*t;
    this.smoke.opacity=.62*(1-ease(t,6,15)); this.hot.opacity=.82*(1-ease(t,.65,5.8));
  }
  dispose() {
    if(!this.alive)return; this.alive=false; this.root.removeFromParent();
    this.root.traverse(o=>{ if(o.isMesh) {o.geometry.dispose();o.material.dispose();} });
    this.smoke?.dispose(); this.hot?.dispose(); this.root.clear();
  }
}
