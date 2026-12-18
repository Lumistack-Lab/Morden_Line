// 单一对局时间线控制预告、空中演出、冲击和余烟。与地图预览共用游戏半径。
import * as THREE from 'three';
import { explode } from './combat.js';
import { mulberry32 } from './util.js';
import { qualityOf } from './quality.js';

export const ZONES=Object.freeze({comet:46,cluster:23,veil:15,sentry:45});
const UP=new THREE.Vector3(0,1,0), TAU=2*Math.PI;
const ease=THREE.MathUtils.smoothstep;
export class Comet {
  constructor(mode,point,owner,remote) {
    this.mode=mode; this.game=mode.game; this.pos=point.clone(); this.owner=owner; this.remote=remote;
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
    const hull=this.mesh(new THREE.CapsuleGeometry(.56,3.3,5,10),0xe1e7ee);
    const stripe=this.mesh(new THREE.CylinderGeometry(.572,.572,.55,10),0xf15329);
    const spark=this.mesh(new THREE.ConeGeometry(.64,3.4,10).rotateX(Math.PI),0xffb452,.88);
    spark.position.y=-3.65; stripe.position.y=.9; this.body.add(hull,stripe,spark);
    this.game.audio.whoosh(this.pos);
    this.mode.feed('制导导弹已入场','冲击倒计时 10 秒','warn');
  }
  trace(t,p) {
    // 美术曲线，最后一帧精确落在玩家确认的游戏坐标。
    const u=1-t, a=t*6.8+.4, span=Math.min(95,this.game.world.half*1.34);
    return p.set(this.pos.x+span*u*Math.cos(a),this.pos.y+u*(101+39*t),this.pos.z+span*u*Math.sin(a)*.78);
  }
  detonate() {
    this.impact=true;
    if (this.body) this.body.visible=false;
    const g=this.game, p=this.pos, d=g.camera.position.distanceTo(p);
    const power=.24+.76*Math.exp(-d/65);
    const gain=this.reduced ? power*.4 : power;
    g.shockLevel=Math.max(g.shockLevel||0,gain);
    if (g.player?.alive) g.player.shake(gain);
    if (g.audio.enabled) {
      g.audio.ring(1+power*2,.018+.031*power);
      g.audio.tone(118,1.85,.18,'sine',null,.34);
    }
    this.wave=this.mesh(new THREE.RingGeometry(.925,1,96),0xffdea2,.68);
    this.wave.rotation.x=-Math.PI/2; this.wave.position.copy(p); this.wave.position.y+=.34;
    this.shell=this.mesh(new THREE.SphereGeometry(1,36,12,0,TAU,0,Math.PI/2),0xfbc493,.23);
    this.shell.position.copy(p);
    this.cloud=new THREE.Group(); this.cloud.position.copy(p); this.root.add(this.cloud);
    const count=Math.round(qualityOf(g.settings.quality).snow/215)+36;
    const smoke=new THREE.SpriteMaterial({map:g.effects.texSmoke,color:0x755e56,transparent:true,depthWrite:false,opacity:.66});
    const hot=smoke.clone(); hot.color.set(0xf39248);
    for(let i=0;i<count;i++) {
      const t=i/count, a=i*2.39996, r=this.rng(), stem=t<.33, rim=t>.8;
      const radius=stem ? r*3.2 : rim ? 10+r*7 : Math.sqrt(r)*15;
      const y=stem ? 3+t*82 : rim ? 24+this.rng()*3 : 34-radius*.4+this.rng()*5;
      const blob=new THREE.Sprite(t>.33 && t<.5 ? hot : smoke);
      blob.position.set(Math.cos(a)*radius,y,Math.sin(a)*radius);
      const size=(stem?7:11)+this.rng()*6;
      blob.scale.set(size,size*(rim ? .7 : 1),1); this.cloud.add(blob);
    }
    this.smoke=smoke; this.hot=hot;
    explode(g,p,ZONES.comet,390,this.owner,'制导导弹',{netVis:this.remote,scale:3.4,cinematic:true});
  }
  update(dt) {
    if (!this.alive) return;
    if (this.mode.over || this.game.mode!==this.mode) { this.dispose();return; }
    this.age=this.mode.isNet ? (performance.now()-this.epoch)/1000 : this.age+dt;
    if(this.age<20) return;
    if(!this.body && this.age<30) this.arrive();
    if(this.age<30) {
      const t=(this.age-20)*.1;
      this.trace(t,this.current); this.trace(Math.min(1,t+.001),this.ahead);
      this.body.position.copy(this.current); this.body.quaternion.setFromUnitVectors(UP,this.ahead.sub(this.current).normalize());
      if(this.age-this.lastTrail>.033) {
        const {x,y,z}=this.current; this.lastTrail=this.age;
        this.game.effects.smoke.emit({x,y,z,vx:.35,vy:.9,vz:.16,life:2.8,s0:1.4,s1:5.2,a0:.68,c0:[.83,.63,.42],c1:[.36,.34,.35]});
      }
      return;
    }
    if (!this.impact) this.detonate();
    const t=this.age-30;
    if (t>=15) { this.dispose();return; }
    const r=1+(1-Math.exp(-t*1.45))*ZONES.comet*1.65;
    this.wave.scale.setScalar(r); this.wave.material.opacity=.66*(1-ease(t,.1,2.3));
    this.shell.scale.set(r,r*.42,r); this.shell.material.opacity=.21*(1-ease(t,.03,1.8));
    const width=.13+.88*ease(t,0,3.1)+t*.017;
    this.cloud.scale.set(width,.09+.91*ease(t,0,3.8),width);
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
