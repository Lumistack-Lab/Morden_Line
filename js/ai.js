import {seekFloorExit} from './botExit.js';
import {hearing,footfall} from './footfall.js';
import {moveAxes,fallPacket,proneFits} from './bodyPose.js';
import {hitActor,turnSlide} from './actorMotion.js';
// AI 士兵
import * as THREE from 'three';
import { startRide, advanceRide } from './traversal.js';
import { createSoldierModel, animateSoldier, makeNameTag, applyFlashTex } from './soldier.js';
import {carryFactor} from './field.js';
import {armorFactor,acoustics,warmth} from './devices.js';
import { computeStats, WEAPONS, gearOf } from './data.js';
import { fireHitscan, Projectile, FUSES, traceBullet } from './combat.js';
import { clamp, damp, lerp, rand, angleDiff, spreadDir, DEG, pick, injurySpeed } from './util.js';

// Delays and motor control only: no extra damage, vision or movement stats.
const DIFF = [
 [.66,.56,105,.23,2.2,2.2], [.52,.44,130,.20,1.85,3.2], [.34,.28,195,.15,1.5,5], [.25,.21,245,.12,1.2,7], [.19,.16,295,.10,1,9]
].map(([react,aim,degrees,sample,recoil,settle])=>({react,aim,turn:degrees*DEG,sample,recoil,settle}));
const helmet=gearOf('standard','helmet'),vest=gearOf('standard','vest');
const ADS_RANGE={shotgun:8,smg:11,pistol:12,ar:15,lmg:16,battle:16,marksman:20,sniper:24};
const jitter=(p,r)=>p.clone().add(new THREE.Vector3(rand(-r,r),0,rand(-r,r)));

// Penalty in degrees, or -1 when the shot is not credible. Sample only at
// observation time: neither the aim point nor the penalty follows a live actor.
const airLimits={shotgun:18,pistol:26,smg:31,ar:46,lmg:50,battle:54,marksman:62,sniper:72};
function airPenalty(type,e,dy,range){
  const flying=e.chute||e.anim?.air||e.onGround===false;
  const high=dy>5,limit=airLimits[type]??44;
  if(!high&&(!flying||range<9))return 0;
  if(high&&(dy>limit*.65||dy>range*.83||range>limit*(flying?1:1.35)))return -1;
  if(flying&&range>limit)return -1;
  return (flying?1.4:.35)+Math.max(0,dy-4)*.055+range/limit;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
let botId = 0;

// Lightweight simulations may supply only raw links; live worlds build the index once.
function nearItems(w,key,p){
  const items=w[key];if(items.length<128)return items;
  const index=w._levels??={};
  if(!index[key]){
    const bins=index[key]=new Map();
    for(const v of items){
      const y=v.door?.y??v.y0-1;
      for(let i=Math.floor((y-1)/3);i<=Math.floor((y+1)/3);i++){
        if(!bins.has(i))bins.set(i,[]);bins.get(i).push(v);
      }
    }
  }
  return index[key].get(Math.floor(p.y/3))||[];
}
function routeCandidates(w,y){
  if(w.routeEntries)return w.routeEntries(y);
  const entries=[];
  for(const link of w.links||[]){
    if(Math.abs(link.a.y-y)<=.9)entries.push({link,reverse:false,pos:link.a});
    if(Math.abs(link.b.y-y)<=.9)entries.push({link,reverse:true,pos:link.b});
  }
  return entries;
}
// One reusable index per simulation frame, not a full bot scan per actor.
// A 2 m margin covers integration since the frame snapshot, including slides.
function neighbours(g,p){
  if(g.bots.length<40||g.botFrame==null)return g.bots;
  const grid=g.botGrid??={bins:new Map(),pool:[],out:[]};
  const {bins,pool,out}=grid;
  if(grid.frame!==g.botFrame){
    grid.frame=g.botFrame;bins.clear();let i=0;
    for(const b of g.bots){
      if(!b.alive)continue;
      const key=Math.floor(b.pos.x/4)*65536+Math.floor(b.pos.z/4);
      let list=bins.get(key);
      if(!list){list=pool[i]??=[];i++;list.length=0;bins.set(key,list);}
      list.push(b);
    }
  }
  out.length=0;
  for(let x=Math.floor((p.x-2)/4);x<=Math.floor((p.x+2)/4);x++){
    for(let z=Math.floor((p.z-2)/4);z<=Math.floor((p.z+2)/4);z++){
      const list=bins.get(x*65536+z);
      if(list)for(const b of list)out.push(b);
    }
  }
  return out;
}

export class Bot {
  constructor(game, o) {
    this.game = game;
    this.id = ++botId;
    this.name = o.name || '士兵';
    this.team = o.team;
    this.style = o.style || 'enemy';
    this.role = o.role || 'mp';
    this.difficulty = DIFF[o.difficulty] ? Number(o.difficulty) : 1;
    this.diff = DIFF[this.difficulty];
    this.weaponId = o.weaponId || 'ak';
    this.att = o.att || {};
    this.stats = computeStats(this.weaponId, this.att);
    this.gearSpeed=helmet.mobility*vest.mobility;
    this.sliding=false;this.onGround=true;this.slideAfter=0;this.heat=0;this.lastFire=-99;
    this.reserve=this.stats.reserve;this.dmgT=99;this.kick=0;
    this.maxHp = 100; this.hp = this.maxHp;
    this.pos = o.pos.clone(); this.vel = new THREE.Vector3();
    this.yaw = o.yaw || 0; this.pitch = 0;
    this.alive = true;
    this.model = createSoldierModel(o.style || 'enemy', this.weaponId, this.att, o.camo || 'none', o.role==='mp'?{helmet:'standard'}:{});
    applyFlashTex(this.model);
    this.model.root.rotation.y=this.yaw;
    this.model.root.position.copy(this.pos);
    // Three normally walks even invisible subtrees. Keep getWorldPosition working
    // for the muzzle and catch up the pose as soon as the rig enters the view.
    const root=this.model.root,update=root.updateMatrixWorld;
    root.updateMatrixWorld=function(force){if(!this.userData.culled)update.call(this,force);};
    const hips=this.model.hips,tree=hips.updateMatrixWorld;
    hips.updateMatrixWorld=function(force){if(this.visible)tree.call(this,force);};
    game.scene.add(root);
    if (o.tag) { this.tag = makeNameTag(this.name, o.tagColor || '#6cf'); this.model.root.add(this.tag); }
    this.anim = { speed: 0, phase: Math.random() * 6, crouch: 0, pitch: 0, dead: false, deadT: 0, fallDir: 1, fallRoll: 0, recoil: 0 };
    this.mag = this.stats.mag;
    this.target = null; this.targetVisible = false; this.lastSeenPos = null; this.lastSeenT = -99; this.acquireT = 0; this.adsT = 0; this.adsChoice = false; this.adsDecideAt = 0; this.adsBias = rand(-.18,.18);
    this.perceiveT = Math.random() * 0.2; this.fireT = 0; this.burstLeft = 0; this.reloadT = 0;
    this.path = null; this.pathT = -99; this.pathGoal = null; this.goal = null; this.goalT = 0;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0; this.wantCrouch = false; this.crouchT = 0;
    this.stunT = 0; this.flashT = 0; this.revealT = 0;
    // 携带量不随强度档位增加。
    this.grenades = o.grenades ?? 2;
    this.tacs = o.tacs ?? 2;
    this.grenadeCD = rand(3, 9); this.tacCD = rand(5, 12);
    this.throwCount = 0;
    this.home = o.home ? o.home.clone() : this.pos.clone();
    this.leash = o.leash || 0;
    this.group = o.group || null;
    this.alerted = o.alerted || false;
    this.isHVT = !!o.isHVT;
    this.stuckT = 0; this.lastProgPos = this.pos.clone();
    this.searchT = 0; this.searchCount = 0;
    this.kills = 0; this.deaths = 0; this.score = 0; this.streak = 0; this.captures = 0;
    this.scanBase = this.yaw; this.scanT = Math.random() * 10;
    this.static = !!o.static;
    this.accuracyMul = o.accuracyMul || 1;
    this.patrol = o.patrol || null; this.patrolI = 0;
    this.assaultTarget = o.assaultTarget || null;
    this.radius = 0.35;
    this.dmgTaken = new Map();
  }
  get crouch() { return this.anim.crouch; }
  curEye(){return 1.62-.57*this.anim.crouch-.60*(this.anim.prone||0);}
  eyePos(out){return out.copy(this.pos).setY(this.pos.y+this.curEye());}
  chestPos(out){return out.copy(this.pos).setY(this.pos.y+Math.max(.24,this.curEye()-.4));}
  forward(out){return out.set(-Math.sin(this.yaw),0,-Math.cos(this.yaw));}
  hitTest(o,d,maxT){return this.alive?hitActor(this,o,d,maxT):null;}
  trackingDelay(distance){return .0035*distance + Math.max(0,distance-25)*.004;}
  beginSlide(){
    const speed=Math.hypot(this.vel.x,this.vel.z);
    if(speed<=4.5||!this.onGround||this.sliding||this.mounted||this.ride||this.vaultMove||this.game.time<this.slideAfter)return false;
    this.sliding=true;this.slideYaw=this.yaw;this.slideTurn=0;this.slideT=.82;this.slideAfter=this.game.time+rand(4,8);
    this.vel.setY(0).setLength(Math.max(10.8,speed*1.18));return true;
  }
  stepSlide(dt){
    turnSlide(this,dt);this.slideT-=dt;
    if(this.slideT<=0||this.vel.lengthSq()<3)this.sliding=false;
  }
  takeDamage(dmg, info) {
    if (!this.alive) return false;
    info = info || {};
    this.dmgT=0;
    dmg*=armorFactor(1-(info.head?helmet.headArmor:vest.bodyArmor),info.penetration);
    this.hp -= dmg;
    if (this.game.damageNumber) this.game.damageNumber(this, dmg, info, this.hp <= 0);
    const a = info.attacker;
    if (a) this.dmgTaken.set(a, (this.dmgTaken.get(a) || 0) + dmg);
    this.anim.recoil = 0.5;
    // Damage suggests a direction, not the attacker's current coordinates.
    if(a?.alive && a.pos && !this.targetVisible){
      const bearing=a.pos.clone().sub(this.pos).setY(0).normalize();
      this.hint(this.pos.clone().addScaledVector(bearing,9));
      if(this.group)this.game.alertGroup?.(this.group,this.lastSeenPos);
    }
    if (this.hp <= 0) {
      this.die(info);
      return true;
    }
    return false;
  }
  die(info) {
    this.game.mode?.stations?.leave(this); this.ride = this.route = this.vaultMove = null;
    this.alive = false; this.hp = 0; this.deaths++;
    this.anim.dead = true; this.anim.deadT = 0;
    this.anim.fall=fallPacket(this,info);
    this.model.falling=null;
    this.model.flash.visible = false;
    if (this.tag) this.tag.visible = false;
    this.deadTime = this.game.time;
    this.game.onKill(info.attacker, this, info.weapon, info.head, info);
  }
  respawn(pos, yaw) {
    this.pos.copy(pos); this.vel.set(0, 0, 0); this.yaw = yaw; this.hp = this.maxHp; this.alive = true;
    this.anim.dead = false; this.anim.deadT = 0; this.model.root.rotation.set(0, yaw, 0);
    this.model.root.position.copy(pos);this.throwPose=0;
    this.post=null;this.proneT=this.checkPost=this.airError=this._debt=0;
    this.lastProgPos.copy(pos);this.stuckT=0;this.pathGoal=null;
    Object.assign(this.anim,{action:'',air:false,ride:'',speed:0,aim:0,recoil:0,pitch:0,prone:0});
    this.mag = this.stats.mag; this.target = null; this.lastSeenPos = null; this.path = null; this.goal = null;
    this.stunT = 0; this.reloadT = 0; this.streak = 0;this.crouchT=this.anim.crouch=0;this.anim.slide=false;this.routeYaw=null;
    this.sliding=false;this.onGround=true;this.slideAfter=0;this.heat=0;this.lastFire=-99;
    this.reserve=this.stats.reserve;this.dmgT=99;this.kick=this.fireT=this.burstLeft=0;
    this.targetVisible=false;this.aimPoint=this.searchGoal=null;this.pitch=0;this.nextRadar=0;this.adsT=0;this.adsChoice=false;this.adsDecideAt=0;
    this.ride = this.route = this.vaultMove = null; this.routeAfter = this.game.time + rand(3,8);
    this.exitPlan=this.indoorSince=null;this.exitAttempt=this.exitCheck=0;this.exitStuck=false;
    this.grenades = 2;
    this.tacs = 2;
    this.grenadeCD = rand(3, 8); this.tacCD = rand(4, 10);
    if (this.tag) this.tag.visible = true;
    animateSoldier(this.model,this.anim,1);
    this.model.root.visible = true;
    this.dmgTaken.clear();
  }
  stun(t) { this.stunT = Math.max(this.stunT, t); this.targetVisible=false; this.acquireT=0; this.burstLeft=0; this.adsT=0; this.adsChoice=false; this.kick=0; this.fireT=Math.max(this.fireT, this.stunT); }
  hint(pos) { if (!this.target || !this.targetVisible) { this.lastSeenPos = jitter(pos,2.5); this.searchGoal=null;this.lastSeenT = this.game.time - 1; this.alerted = true; } }

  isEnemy(e) { return e.team !== this.team && e.alive && e.targetable !== false; }

  perceive() {
    const game = this.game;
    const eye = this.eyePos(_a);
    const fwd = this.forward(_b);
    let best = null, bestD = 1e9, penalty=0;
    const view = game.world.def.night && !game.nightVisionForBots ? 58 : 92;
    const scan=game.time>=(this.nextRadar||0);
    let clue=null,nearest=Infinity;
    if(scan)this.nextRadar=game.time+rand(.65,1.05);
    const radar=scan&&game.mode?.uavActive?.(this.team);
    for (const e of game.entities) {
      if (!this.isEnemy(e)) continue;
      const dx=e.pos.x-eye.x,dz=e.pos.z-eye.z,flat2=dx*dx+dz*dz;
      if(scan&&(e.revealT>0||(radar&&!e.hasPerk?.('ghost')))){
        const d2=flat2+(e.pos.y-eye.y)**2;
        if(d2<nearest){clue=e.pos;nearest=d2;}
      }
      const weight=e===this.target?.7:1;
      const tracking=e===this.target&&game.time-this.lastSeenT<1.5;
      const stealthCheck=!this.alerted&&this.role==='guard'&&!tracking;
      if(flat2>view*view||Math.abs(e.pos.y-eye.y)>view+2||(!stealthCheck&&flat2*weight*weight>=bestD*bestD))continue;
      const cos=(dx*fwd.x+dz*fwd.z)/Math.max(.01,Math.sqrt(flat2));
      if(cos<=(tracking?.37:.55))continue;
      const tc=e.chestPos(_c),dy=tc.y-eye.y,dist=Math.sqrt(flat2+dy*dy);
      if(dist>view||(stealthCheck?dist>view*.75:dist*weight>=bestD))continue;
      const error=airPenalty(this.stats.type,e,dy,dist);
      if(error<0)continue;
      if (game.world.lineBlocked(eye, tc) && game.world.lineBlocked(eye, e.eyePos(_d))) continue;
      if (game.effects.smokeBlocks(eye, tc)||game.world.land?.sight(eye,tc,dist)===false) continue;
      if (stealthCheck) {
        // 警戒值累积：距离越近、越显眼，发现越快
        let detect = dist < 7 ? 1 : Math.pow(7 / dist, 2);
        if (e.crouchT > 0.5 || e.crouch > 0.5) detect *= 0.5;
        if (e.stealthy) detect *= 0.5;
        if (game.world.def.night) detect *= 0.6;
        if (e.revealT > 0) detect = Math.max(detect, 0.5);
        if (cos < 0.7) detect *= 0.5;
        this.susp = (this.susp || 0) + detect * 0.3;
        this.suspSeen = game.time;
        if (this.susp < 1) continue;
      }
      const score = dist * (e === this.target ? 0.7 : 1);
      if (score < bestD) { bestD = score; best = e; penalty=error; }
    }
    if (this.susp && game.time - (this.suspSeen || 0) > 0.5) this.susp = Math.max(0, this.susp - 0.04);
    if (best) {
      if (best !== this.target || !this.targetVisible || (penalty>1&&!this.airError)) {
        if(this.difficulty>=3&&this.role==='mp'&&!game.mode?.ffa&&game.addPing&&game.time>=(game.botCallAt||0)){
          game.botCallAt=game.time+7;
          game.addPing(best.pos,this.name,this.team,false,'enemy','bot'+this.id);
          if(game.mode?.isHost&&this.netCid)game.mode.net.bc({e:'ping',p:best.pos.toArray(),botCid:this.netCid,n:this.name,k:'enemy'});
        }
        let react = this.diff.react * rand(0.8, 1.3);
        if (best.isPlayer && best.hasPerk('coldblooded')) react *= 1.8;
        if (!this.alerted) react *= 1.5;
        this.reactUntil=game.time+react;
        this.acquireT=this.reactUntil+Math.max(this.stats.ads,this.diff.aim*rand(.92,1.18))+this.trackingDelay(this.pos.distanceTo(best.pos))+penalty*.13;
        this.aimDrift=0;this.nextCorrection=0;
        this.burstLeft=0;
      }
      this.airError=penalty;
      this.target = best; this.targetVisible = true;
      this.aimPoint=best.chestPos(this.aimPoint||new THREE.Vector3());this.searchGoal=null;
      // Hold a small hand-tracking error between observations instead of centering every round.
      const range=eye.distanceTo(this.aimPoint);
      if(game.time>=this.nextCorrection){
        const radius=(.0015*range+Math.max(0,range-16)*.012+penalty*.008*range)*(this.accuracyMul??1);
        this.aimDrift=rand(-radius,radius);this.aimLift=rand(-.75*radius,.5*radius);
        this.nextCorrection=game.time+this.diff.aim*rand(.85,1.4);
      }
      (this.aimOffset??=new THREE.Vector3()).set(this.aimDrift*Math.cos(this.yaw),this.aimLift,-this.aimDrift*Math.sin(this.yaw));
      this.route=null;
      (this.lastSeenPos??=new THREE.Vector3()).copy(best.pos);this.lastSeenT=game.time;
      this.searchCount = 0;
      if (!this.alerted) { this.alerted = true; if (this.group && game.alertGroup) game.alertGroup(this.group, best.pos); }
    } else {
      this.targetVisible = false;this.airError=0;
      if (this.target && (!this.target.alive || game.time - this.lastSeenT > 6)) this.target = null;
    }
    // 听觉
    if (!this.targetVisible) {
      if(clue && (!this.lastSeenPos||game.time-this.lastSeenT>1.5))this.hint(clue);
      for (const n of game.noises) {
        if (n.team === this.team || game.time - n.t > 0.5) continue;
        const d = n.pos.distanceTo(this.pos);
        if (d < n.r && (!n.footstep||d<n.r*hearing(game.world,eye,n.pos))) {
          if (!this.lastSeenPos || game.time - this.lastSeenT > 2) {
            this.lastSeenPos = jitter(n.pos,Math.min(6,.6+d*.13));this.searchGoal=null; this.lastSeenT = game.time - 1;
            if (!this.alerted && this.group && game.alertGroup && !n.footstep) game.alertGroup(this.group, n.pos);
            this.alerted = true;
          }
        }
      }
    }
  }

  requestPath(goal) {
    const game = this.game;
    if (game.pathBudget <= 0) return;
    game.pathBudget--;
    this.path = game.world.findPath(this.pos,goal,game.world.cityStarts?1300:Infinity);
    this.pathT = game.time; this.pathGoal = goal.clone();
  }
  // 沿路径移动，返回期望速度方向
  steer(goal, speed, out) {
    const game = this.game;
    if (!goal) return out.set(0, 0, 0);
    const dGoal = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
    if (dGoal < 0.8 && (!game.world.nav||Math.abs(this.pos.y-goal.y)<1)) { this.path = null; return out.set(0, 0, 0); }
    if(game.world.nav){
      if(!this.pathGoal||this.pathGoal.distanceToSquared(goal)>4||game.time-this.pathT>(this.path?.length?9:.85))this.requestPath(goal);
      while(this.path?.length){
        const node=this.path[0],dx=node.x-this.pos.x,dz=node.z-this.pos.z,l=Math.hypot(dx,dz);
        if(l>(node.transit?.55:.32))return out.set(dx,0,dz).setLength(Math.min(speed,l*7.5));
        this.path.shift();
        if(node.transit){
          if(Math.abs(this.pos.y-node.y)<.54){this.sliding=false;startRide(this,node.transit);}
          else this.path=this.pathGoal=null;
          break;
        }
      }
      return out.set(0,0,0);
    }
    if(this.role==='mp'&&game.world.cityStarts&&this.pos.y>1.5){
      // Steer locally until a landing or the incremental floor planner takes over.
      this.path=this.pathGoal=null;
      return out.set(goal.x-this.pos.x,0,goal.z-this.pos.z).setLength(speed);
    }
    const expired=this.path?.partial&&this.path.length===1&&this.pos.distanceToSquared(this.path[0])<1;
    if(expired||!this.pathGoal||this.pathGoal.distanceToSquared(goal)>6.25||game.time-this.pathT>(this.path?4:.75))this.requestPath(goal);
    let next = goal;
    if (this.path && this.path.length) {
      while (this.path.length > 1 && Math.hypot(this.path[0].x - this.pos.x, this.path[0].z - this.pos.z) < 0.8) this.path.shift();
      next = this.path[0];
    }
    const dx = next.x - this.pos.x, dz = next.z - this.pos.z, l = Math.hypot(dx, dz);
    if (l < 0.01) return out.set(0, 0, 0);
    return out.set(dx / l * speed, 0, dz / l * speed);
  }

  _nearDetail(game) {
    const p = game.player;
    if (!p) return true;
    const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z;
    return dx*dx+dz*dz < (game.quality?.detail??26)**2;
  }
  advance(dt){
    // Stagger remote bot-on-bot decisions, never a duel with the player.
    // Carry simulation time rather than dropping movement or cooldowns.
    const g=this.game;
    if(this._offScreen&&g.bots.length>=40&&this.alive&&!this.mounted&&!this.ride&&!this.vaultMove&&
       !this.sliding&&!this.target?.isPlayer&&this.pos.distanceToSquared(g.camera.position)>625){
      this._debt=(this._debt||0)+dt;
      // Three frames at 45 Hz would exceed the safe physics step and
      // immediately undo the saving with two catch-up updates.
      const stride=this.targetVisible||3*dt>.055?2:3;
      if(this._debt<.049&&((g.botFrame+this.id)%stride))return;
      dt=this._debt;
    }else dt+=this._debt||0;
    this._debt=0;
    if(dt>.055){this.update(dt/2);this.update(dt/2);}else this.update(dt);
  }
  holdRoof(dt){
    const {world:w,time:now}=this.game;
    if(this.role!=='mp'||this.stats.type!=='sniper'||!w.cityStarts)return false;
    const close=this.targetVisible&&this.aimPoint&&this.pos.distanceToSquared(this.aimPoint)<100;
    const free=this.onGround&&!this.mounted&&!this.static&&!this.sliding&&!(this.stunT>0)&&
      !(this.command?.until>now)&&!close;
    if(this.post&&(!free||now>this.postUntil||this.pos.distanceToSquared(this.post)>3)){
      this.post=null;this.checkPost=now+8;
    }
    if(free&&!this.post&&this.pos.y>2&&now>=(this.checkPost||0)){
      this.checkPost=now+2;
      for(const sites of Object.values(w.cityStarts)){
        const site=sites.find(p=>Math.abs(p.y-this.pos.y)<.45&&p.distanceToSquared(this.pos)<2.25);
        if(!site)continue;
        this.post=site;this.postUntil=now+rand(28,48);this.scanBase=this.yaw;
        this.peekAt=now+4;this.peekUntil=0;this.postSight=0;
        this.route=this.path=this.goal=null;
        break;
      }
    }
    if(this.post){
      // Check the low sightline against the sampled position. Periodic peeks
      // also let a covered lookout discover targets beyond a roof guard rail.
      if(this.targetVisible&&this.aimPoint&&now>=this.postSight){
        this.postSight=now+.25;
        if(w.lineBlocked(_c.copy(this.pos).setY(this.pos.y+.45),this.aimPoint))this.peekUntil=now+1.5;
      }else if(!this.targetVisible&&now>=this.peekAt){
        this.peekUntil=now+1.7;this.peekAt=now+rand(5,8);
      }
    }
    const low=this.post&&now>=this.peekUntil;
    this.proneT=this.anim.prone=(low||this.proneT>.05)&&!proneFits(this.game.world,this.pos,this.yaw)?0:damp(this.proneT||0,low?1:0,10,dt);
    if(this.post)this.crouchT=this.anim.crouch=this.proneT;
    if(this.tag)this.tag.position.y=2.15-1.25*this.proneT;
    return !!this.post;
  }

  update(dt) {
    const game = this.game;
    const A = this.anim;
    // 近景才显示精致装饰（口袋、NVG 支架、天线等），远处用合并后的低细节
    const nearDetail = this._nearDetail(game);
    if (this._detailOn !== nearDetail) { this._detailOn = nearDetail; this.model.setDetail?.(nearDetail); }
    if (!this.alive) {
      A.deadT += dt;
      animateSoldier(this.model, A, dt);
      this.model.root.position.copy(this.pos);
      return;
    }
    if (this.ride || this.vaultMove) {
      this.post=null;this.proneT=A.prone=0;
      this.revealT-=dt;
      A.slide=false;A.ride = this.ride?.type || 'vault'; A.speed = 3; A.phase += dt*7;
      if (this.ride) advanceRide(this,dt);
      else {
        const v=this.vaultMove, t=Math.min(1,(v.t+=dt)/0.44);
        this.pos.copy(v.from).lerp(v.to,t); this.pos.y+=Math.sin(t*Math.PI)*v.arc;
        if (t===1) this.vaultMove=null;
      }
      A.action='';A.air=false;A.aim=0;A.sprint=false;A.crouch=0;A.pitch=0;A.side=0;A.forward=1;
      animateSoldier(this.model,A,dt); this.model.root.position.copy(this.pos); this.model.root.rotation.y=this.yaw; return;
    }
    A.ride = '';
    this.dmgT+=dt;if(this.dmgT>4)this.hp=Math.min(this.maxHp,this.hp+40*dt);
    this.heat=Math.max(0,this.heat-dt*.21);this.fireT-=dt;this.kick=damp(this.kick,0,this.diff.settle,dt);
    this.perceiveT -= dt;
    if (this.perceiveT <= 0) { this.perceiveT = this.diff.sample * rand(.88,1.12); this.perceive(); }
    this.stunT -= dt; this.flashT -= dt; this.revealT -= dt; this.grenadeCD -= dt; this.tacCD -= dt; this.reloadT -= dt;
    this.model.flash.visible = this.flashT > 0;
    A.recoil = damp(A.recoil, 0, 10, dt);

    const desired = _d.set(0, 0, 0);
    let lookYaw = null, lookPitch = 0;
    const mobility=this.stats.mobility*this.gearSpeed*carryFactor(this.stats.weight);
    let speed=4.7*mobility;
    const t = this.target;
    const stunned = this.stunT > 0;
    const holding=this.holdRoof(dt);
 let wantCrouch = false, wantAds = false;
 if (t?.alive && this.targetVisible) {
  const eye=this.eyePos(_a), tc=_b.copy(this.aimPoint).add(this.aimOffset);
  if(game.effects?.smokeBlocks?.(eye,tc)){
   this.targetVisible=false; this.acquireT=0; this.burstLeft=0; this.adsChoice=false;
  }
 }

    if (stunned) {
      desired.set(Math.sin(game.time * 2 + this.id) * 1.2, 0, Math.cos(game.time * 1.7 + this.id) * 1.2);
      lookYaw = this.yaw + Math.sin(game.time * 3) * 0.05;
    } else if (t?.alive && this.targetVisible && game.time<this.reactUntil){
      desired.copy(this.vel).setY(0);lookYaw=this.yaw;lookPitch=this.pitch;
    } else if (t && this.targetVisible && t.alive) {
      // 战斗
      const eye = this.eyePos(_a);
      const tc = _b.copy(this.aimPoint).add(this.aimOffset);
      const dx = tc.x - eye.x, dy = tc.y - eye.y, dz = tc.z - eye.z;
      const dist = Math.hypot(dx, dz);
      lookYaw = Math.atan2(-dx, -dz);
      lookPitch = Math.atan2(dy, dist);
      // 移动：侧移 + 距离调整
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = rand(0.8, 2.2); this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.wantCrouch = Math.random() < (this.stats.type === 'sniper' || this.stats.type === 'lmg' ? 0.6 : 0.3); }
      wantCrouch = this.wantCrouch;
 if (game.time >= this.adsDecideAt) {
  this.adsDecideAt = game.time + rand(.45,1.1);
  const type=this.stats.type, sniper=type==='sniper'||type==='marksman';
  const hipRange=(ADS_RANGE[type]||15)*(1+this.adsBias);
  const speedNow=Math.hypot(this.vel.x,this.vel.z);
  let want=sniper ? dist>8 : dist>hipRange;
  if (wantCrouch || this.static || this.mounted) want = want || dist>hipRange*.55;
  if (speedNow>6 && !sniper) want=false;
  if (this.difficulty<=1 && !sniper && dist>hipRange*1.5 && Math.random()<.25) want=false;
  this.adsChoice=want;
 }
 wantAds=this.adsChoice && game.time>=this.acquireT;
      if (!this.static&&!holding) {
        const sx = Math.cos(lookYaw), sz = -Math.sin(lookYaw);
        const pref = this.stats.type === 'shotgun' ? 6 : this.stats.type === 'smg' ? 12 : this.stats.type === 'sniper' ? 35 : 20;
        const fx = -Math.sin(lookYaw), fz = -Math.cos(lookYaw);
        const adv = this.reloadT>0 || dist<pref*.48 ? -.65 : dist>pref*1.4 && !wantCrouch ? .28 : 0;
        const ss = wantCrouch ? 0 : 2.2;
        desired.set(sx * this.strafeDir * ss + fx * adv * 3, 0, sz * this.strafeDir * ss + fz * adv * 3);
        // 撞墙检测：若侧移方向被阻挡则反向
        const probe = _c.copy(this.pos).addScaledVector(desired, 0.4);
        const [ix, iz] = game.world.cellOf(probe.x, probe.z);
        if (!game.world.walkable(ix, iz)) { this.strafeDir *= -1; desired.set(0, 0, 0); }
      }
      // 射击
      speed*=.55;
      const facing = Math.abs(angleDiff(this.yaw, lookYaw)) < .032 && Math.abs(lookPitch-this.pitch)<.028;
      if (!this.mounted && game.time > this.acquireT && facing && this.reloadT <= 0) this.tryFire(dt, t, Math.hypot(dist,dy));
      // 投掷物（手雷 / 闪光 / 烟雾）
      if (!this.mounted&&!holding) this.maybeThrow(dt, t, dist, true);
      // 高度警觉提示
      if (t.isPlayer && t.hasPerk('highalert')) game.hud.highAlert(this.pos);
    } else if(holding){
      lookYaw=this.scanBase+1.35*Math.sin(game.time*.44+this.id);
      if(this.lastSeenPos&&game.time-this.lastSeenT<5)
        lookYaw=Math.atan2(this.pos.x-this.lastSeenPos.x,this.pos.z-this.lastSeenPos.z);
      if(this.mag<this.stats.mag&&this.reloadT<=0)this.reload();
    } else if(this.role==='mp'&&this.seekExit(desired)){
      if(this.mag<this.stats.mag*.5&&this.reloadT<=0)this.reload();
    } else if (this.lastSeenPos && game.time - this.lastSeenT < 12 && (this.alerted) && !this.static) {
      // 搜索：追到最后目击点后继续在附近扫楼，进屋把躲在里面的敌人清出来
      const lp = this.lastSeenPos;
      if(!this.searchGoal){
        const side=rand(3,7)*this.strafeDir,dx=lp.x-this.pos.x,dz=lp.z-this.pos.z,len=Math.max(1,Math.hypot(dx,dz));
        const spot=lp.clone();spot.x+=(-dz*side-dx*3)/len;spot.z+=(dx*side-dz*3)/len;
        this.searchGoal=game.world.walkable(...game.world.cellOf(spot.x,spot.z))?spot:game.world.randomWalkable(lp.x,lp.z,7);
      }
      if(this.pos.distanceTo(lp)>14 && this.reloadT<=0)speed=7.1*mobility;
      if(this.role==='mp' && (this.route?.entry||this.route?.window||this.routeToward(lp)))this.mapRoute(desired);
      else this.steer(this.searchGoal,speed,desired);
      if(this.pos.distanceTo(lp)<14)lookYaw=Math.atan2(this.pos.x-lp.x,this.pos.z-lp.z)+.32*Math.sin(game.time*2+this.id);
      if (desired.lengthSq() < 0.01 && game.time - this.lastSeenT > 3) {
        this.searchT += dt;
        if (this.searchT > 1.2) {
          this.searchT = 0;
          this.searchCount++;
          // 优先进入最后目击点附近的建筑，其次在周围随机巡一小段
          const next = game.world.randomIndoor(lp.x, lp.z, 14) || game.world.randomWalkable(lp.x, lp.z, 9);
          if (this.searchCount > 8 || (this.leash && next.distanceTo(this.home) > this.leash)) {
            this.lastSeenPos = null; this.searchCount = 0;
          } else {
            this.lastSeenPos = next;this.searchGoal=null;
            this.lastSeenT = Math.max(this.lastSeenT, game.time - 10);
          }
        }
      }
      // 投掷手雷：追不上、看不见的时候往最后目击点砸
      this.maybeThrow(dt, null, 0, false);
      if (this.mag < this.stats.mag * 0.5 && this.reloadT <= 0) this.reload();
    } else {
      // 常规行为
      if (this.mag < this.stats.mag && this.reloadT <= 0 && this.mag < this.stats.mag * 0.6) this.reload();
      this.behave(dt, desired);
      if(this.role==='mp'&&desired.lengthSq()>22&&this.reloadT<=0)speed=7.1*mobility;
      if (this.role === 'guard' && !this.alerted) speed = 1.6;
      if (this.route?.wait > game.time) wantCrouch=true;
    }
    if (this.mounted) {
      if (this.stunT > 0 || game.time > this.stationUntil || game.mode.over) game.mode.stations.leave(this);
      else {
        this.vel.set(0,0,0); desired.set(0,0,0);
        if (t?.alive && this.targetVisible && lookYaw !== null && game.time > this.acquireT && Math.abs(angleDiff(this.yaw,lookYaw)) < .035 && Math.abs(this.pitch-lookPitch)<.035)
          game.mode.stations.fire(this);
      }
    }
    if(this.ride||this.vaultMove)return;
    if(this.routeYaw!=null){lookYaw=this.routeYaw;this.routeYaw=null;}
    if (this.static||holding) desired.set(0, 0, 0);
    // 限速
    const dl = Math.hypot(desired.x, desired.z);
    const maxS=(wantCrouch ? 2.4*this.gearSpeed*carryFactor(this.stats.weight)*(this.targetVisible?.55:1) : speed)*(stunned?.5:1)*injurySpeed(this.hp,this.maxHp);
    if (dl > maxS) desired.multiplyScalar(maxS / dl);
    // 分离
    if(!holding&&!this.mounted)for (const o of neighbours(game,this.pos)) {
      if (o === this || !o.alive || Math.abs(o.pos.y-this.pos.y)>1.7) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d2 = dx * dx + dz * dz;
      if (d2 < 0.7 && d2 > 0.0001) { const d = Math.sqrt(d2); desired.x += dx / d * 1.5; desired.z += dz / d * 1.5; }
    }
    if(desired.length()>maxS)desired.setLength(maxS);
    const drag=game.world.land?.resistance(this,dt)??1;
    desired.multiplyScalar(drag);
    if(!this.targetVisible && desired.lengthSq()>.1 && !stunned && lookYaw===null){
      lookYaw=Math.atan2(-desired.x,-desired.z);
      desired.multiplyScalar(clamp(1-Math.abs(angleDiff(this.yaw,lookYaw))/2.1,.08,1));
    }
    if(!holding && !this.static && !stunned && this.role==='mp' && game.time>=(this.nextSlideTest||0) && this.vel.lengthSq()>21){
      this.nextSlideTest=game.time+.42;
      const threat=this.targetVisible&&game.time>=this.reactUntil;
      const lane=_c.copy(this.vel).setY(0).normalize().multiplyScalar(4).add(this.pos);lane.y+=.75;
      if((threat||Math.random()<.24)&&!game.world.lineBlocked(this.eyePos(_a),lane)&&(!game.world.nav||Math.abs(game.world.groundHeight(lane.x,lane.z,this.pos.y,.35)-this.pos.y)<.5))this.beginSlide();
    }
    if(this.sliding){this.stepSlide(dt);wantCrouch=true;}
    else {
      const k=1-Math.exp(-14*dt);
      this.vel.x+=(desired.x-this.vel.x)*k;this.vel.z+=(desired.z-this.vel.z)*k;
    }
    if(this.sliding&&drag<1){this.vel.x*=drag;this.vel.z*=drag;}
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    if(game.world.flatEntries&&this.vel.lengthSq()>.1&&(game.botFrame+this.id)%6===0){
      const origin=this.pos.clone();origin.y+=1.2;
      const panel=game.world.raycast(origin,this.vel.clone().normalize(),1.55)?.box.panel;
      if(panel?.door)game.world.alterPanel(panel,0,true);
    }
    game.world.collide(this.pos, this.vel, this.radius, 1.7);
    const gh = game.world.groundHeight(this.pos.x, this.pos.z, this.pos.y, this.radius);
    if (this.static) { /* 固定位置（塔楼） */ }
    else {
      this.onGround=this.pos.y<=gh+.08;
      if(this.onGround){const impact=-this.vel.y;this.pos.y=gh;this.vel.y=0;if(impact>6)footfall(game,this,0,false,impact);}
      else {this.vel.y-=19*dt;this.pos.y=Math.max(gh,this.pos.y+this.vel.y*dt);}
    }
    // 卡住检测
    this.stuckT += dt;
    if (this.stuckT > 1.5) {
      if(this.lastProgPos.distanceToSquared(this.pos)<.16&&!holding&&!this.mounted&&!this.static&&
         !this.targetVisible&&!(this.route?.wait>game.time)&&(dl>.5||this.route||this.goal||this.searchGoal)){
        this.path=this.pathGoal=this.goal=this.route=this.searchGoal=null;this.strafeDir*=-1;
        if(this.exitPlan){this.exitAttempt++;this.exitPlan=null;}
        this.exitStuck=true;this.exitCheck=0;
      }
      this.lastProgPos.copy(this.pos); this.stuckT = 0;
    }
    // 朝向
    const spd = Math.hypot(this.vel.x, this.vel.z);
    if (lookYaw === null) {
      if (spd > 0.5) lookYaw = Math.atan2(-this.vel.x, -this.vel.z);
      else if (this.role === 'guard' && !this.alerted) { this.scanT += dt; lookYaw = this.scanBase + Math.sin(this.scanT * 0.4) * 0.8; }
      else lookYaw = this.yaw;
    }
    const turn = this.diff.turn * (this.targetVisible ? 1 : 0.7);
    const ad = angleDiff(this.yaw, lookYaw);
    const gain=1-Math.exp(-3.5*dt/this.diff.aim);
    this.yaw+=clamp(ad*gain,-turn*dt,turn*dt);
    this.pitch+=clamp((lookPitch-this.pitch)*gain,-turn*.7*dt,turn*.7*dt);
    if(!holding)this.crouchT = damp(this.crouchT, wantCrouch ? 1 : 0, 8, dt);
 if (stunned || !(t?.alive && this.targetVisible)) { this.adsChoice=false; wantAds=false; }
 const adsSpeed=Math.max(.08,this.stats.ads||.2);
 this.adsT=clamp(this.adsT+(wantAds?dt/adsSpeed:-dt/(adsSpeed*.8)),0,1);
    // 动画
    moveAxes(A,this.vel,this.yaw);
    A.air=!this.onGround; A.sprint=spd>5.7&&!this.targetVisible; A.aim=this.adsT;
    this.throwPose=Math.max(0,(this.throwPose||0)-dt);
    A.action=this.throwPose>0?'throw':this.reloadT>0?'reload':'';
    A.progress=this.throwPose>0?1-this.throwPose/.4:this.reloadT>0?1-this.reloadT/this.poseDuration:0;
    A.slide=this.sliding; A.speed = spd; A.phase += dt * spd * 2.2; A.crouch = this.crouchT; A.pitch = this.pitch;
    // Physics, senses, shot timing and animation phase stay live. Sample only
    // cosmetic joint IK less frequently when no camera sees the rig.
    this.poseTime=(this.poseTime||0)+dt;
    const crowded=game.bots.length>=40;
    const cadence=!crowded||this.model.flash.visible?0:this._offScreen?.125:0;
    if(this.poseTime>=cadence){animateSoldier(this.model,A,this.poseTime);this.poseTime=0;}
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
    // 脚步声
    if(this.onGround&&!this.sliding&&!this.ride&&spd>.65&&this.proneT<.5){
      this.stride=(this.stride||0)+spd*dt;
      if(this.stride>1.52){this.stride=0;footfall(game,this,spd,A.sprint);}
    }
    if (spd > 3 && Math.random() < dt * 3) {game.effects?.weather?.splash?.(this.pos,'foot',this.yaw);}
  }

  seekExit(out){return !this.game.world.nav&&seekFloorExit(this,out,routeCandidates);}

  behave(dt, desired) {
    const game = this.game;
    const role = this.role;
    if (role === 'guard') {
      if (this.patrol && !this.alerted) {
        const p = this.patrol[this.patrolI];
        this.steer(p, 1.6, desired);
        if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1) this.patrolI = (this.patrolI + 1) % this.patrol.length;
      } else if (this.pos.distanceTo(this.home) > 1.5) this.steer(this.home, 3, desired);
      return;
    }
    if (role === 'ally') {
      const pl = game.player;
      if (!pl) return;
      const off = this.followOffset || (this.followOffset = new THREE.Vector3(rand(-3, 3), 0, rand(2, 4)));
      const goal = _c.set(pl.pos.x + Math.cos(pl.yaw) * off.x + Math.sin(pl.yaw) * off.z, 0, pl.pos.z - Math.sin(pl.yaw) * off.x + Math.cos(pl.yaw) * off.z);
      if (this.leadTarget) goal.copy(this.leadTarget);
      const d = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
      if (d > 2.5) this.steer(goal.clone(), d > 8 ? 5 : 3.5, desired);
      return;
    }
    if (role === 'assault') {
      if (this.assaultTarget) {
        this.steer(this.assaultTarget, 4.5, desired);
        if (this.pos.distanceTo(this.assaultTarget) < 3) {
          this.assaultTarget = null;
          this.goal=null;
        }
      } else {
        if(!this.goal||this.pos.distanceTo(this.goal)<2)this.goal=game.world.randomWalkable(this.pos.x,this.pos.z,16);
        this.steer(this.goal,4.7,desired);
      }
      return;
    }
    if(role==='mp'&&this.command?.until>game.time&&!this.static){
      const {point,kind}=this.command;
      if(this.pos.distanceToSquared(point)<9){
        if(kind==='guard'){desired.set(0,0,0);return;}
        this.command=null;
      }else{
        if(this.route?.entry||this.routeToward(point))this.mapRoute(desired);
        else this.steer(point,kind==='guard'?4.2:6.1,desired);
        return;
      }
    }
    if (this.role==='mp' && !this.static && this.mapRoute(desired)) return;
    // 多人：由模式决定目标
    this.goalT -= dt;
    if (!this.goal || this.goalT <= 0 || (game.world.nav?this.pos.distanceTo(this.goal):Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z)) < 1.5) {
      this.goal = game.mode && game.mode.botGoal ? game.mode.botGoal(this) : game.world.randomWalkable();
      this.goalT = game.world.nav?rand(36,70):rand(6, 14);
    }
    if(this.routeToward(this.goal)){this.mapRoute(desired);return;}
    this.steer(this.goal, (this.goal&&this.pos.distanceTo(this.goal)>10?7.1:4.7)*this.stats.mobility, desired);
  }

  routeToward(goal) {
    const {world:w,time:now}=this.game;
    if(w.nav||!goal||this.mounted||this.static||this.sliding||now<this.nextLink)return false;
    this.nextLink=now+.65;
    const p=this.pos;let entry=null,best=p.distanceTo(goal);
    for(const candidate of routeCandidates(w,p.y)){
      const {link,reverse,pos:from}=candidate,to=reverse?link.a:link.b;
      if(Math.abs(from.y-p.y)>.8||p.distanceToSquared(from)>18*18)continue;
      const rise=Math.abs(goal.y-p.y)-Math.abs(goal.y-to.y);
      const cost=p.distanceTo(from)+to.distanceTo(goal)+from.distanceTo(to)*(link.type==='zip'?.35:.8)-rise*2;
      if(cost<best-.4){best=cost;entry=candidate;}
    }
    if(!entry)return false;
    this.route={points:[entry.pos],entry,i:0,end:now+12};this.path=null;return true;
  }
  mapRoute(desired) {
    const g=this.game, w=g.world, d=this.difficulty, now=g.time, stations=g.mode?.stations;
    if(w.nav)return false;
    const stopped = () => { desired.set(0,0,0); return true; };
    if (this.mounted) return stopped();
    let r=this.route;
    if (r && now>r.end) r=this.route=null;
    if (!r && now>(this.routeAfter || 0)) {
      this.routeAfter=now+rand(5,12)-0.5*d;
      const near = (p,dist,y=0.9) => Math.abs(p.y-this.pos.y)<y && p.distanceToSquared(this.pos)<dist*dist;
      const stationsNear=d>=2 ? stations?.items.filter(s=>near(s.pos,12) && !stations.occupied(s)) : null;
      const links=routeCandidates(w,this.pos.y).filter(x=>near(x.pos,13));
      const rooms=nearItems(w,'rooms',this.pos).filter(x=>near(x.door,15));
      const roll=Math.random();
      if (stationsNear?.length && roll<0.20+0.05*d) {
        const s=pick(stationsNear); r={points:[s.pos],station:s,end:now+13};
      } else if (links.length && roll<0.38+0.06*d) {
        const entry=pick(links); r={points:[entry.pos],entry,end:now+15};
      } else if (rooms.length && roll<0.64+0.07*d) {
        const room=pick(rooms); r={points:[room.door,room.inside,room.corner,room.inside,room.door],room,end:now+23};
      } else if (roll<0.96) {
        const win=nearItems(w,'windows',this.pos).filter(x=>Math.abs(x.y0-this.pos.y-1)<0.65 && Math.hypot(x.x-this.pos.x,x.z-this.pos.z)<10);
        if (win.length) {
          const x=pick(win), side=Math.sign((this.pos.x-x.x)*x.nx+(this.pos.z-x.z)*x.nz)||1;
          r={points:[new THREE.Vector3(x.x+x.nx*side*1.1,this.pos.y,x.z+x.nz*side*1.1)],window:x,end:now+10};
        }
      }
      if (r) { r.i=0; this.route=r; }
    }
    if (!r) return false;
    if (r.wait>now) { this.wantCrouch=true; return stopped(); }
    const to=r.points[r.i];
    if (!to) { this.route=null; return false; }
    if(this.pos.distanceTo(to)>(r.entry?.link.type==='stairs'?.72:r.window?.64:1.02)){
      const speed=3.65*this.stats.mobility;
      if(this.pos.y>1.5&&w.cityStarts)desired.subVectors(to,this.pos).setY(0).setLength(speed);
      else if((this.pos.y>1.5||this.pos.distanceToSquared(to)<4)&&
        !w.lineBlocked(this.eyePos(_a),_b.copy(to).setY(to.y+1.1)))desired.subVectors(to,this.pos).setY(0).setLength(speed);
      else this.steer(to,speed,desired);
      return true;
    }
    if (r.entry) {
      if(w.lineBlocked(this.eyePos(_a),_b.copy(to).add(new THREE.Vector3(0,1.2,0)))){this.route=null;return false;}
      this.targetVisible=false;this.sliding=false;startRide(this,r.entry); this.route=null; this.routeAfter=now+rand(5,11); return stopped(); }
    if (r.station) {
      if (stations.near(this.pos)===r.station && stations.mount(this,r.station)) this.stationUntil=now+rand(6,12);
      this.route=null; return stopped();
    }
    if (r.window) {
      const yaw=Math.atan2(this.pos.x-r.window.x,this.pos.z-r.window.z);
      if(Math.abs(angleDiff(this.yaw,yaw))>.24){this.routeYaw=yaw;return stopped();}
      const v=w.findVaultWindow(this.pos,yaw);
      if (v && !v.air) { this.targetVisible=false; this.vel.set(0,0,0); this.vaultMove={t:0,from:this.pos.clone(),to:new THREE.Vector3(v.x,v.y,v.z),arc:Math.max(.35,v.sill-this.pos.y+.2)}; }
      this.route=null; return stopped();
    }
    if (r.room && r.i===2) r.wait=now+rand(1,2+d*0.7);
    r.i++; this.path=null; return stopped();
  }

  reload() {
    const count=Math.min(this.stats.mag-this.mag,this.reserve);if(!count)return;
    this.poseDuration=this.reloadT=this.stats.reload*(this.stats.shellReload?count:1);
    this.mag+=count;this.reserve-=count;
    this.game.audio.reload('out', this.weaponId, this.pos);
  }

  tryFire(dt, target, dist) {
    const game = this.game, st = this.stats;
    if(this.fireT>0 || this.sliding || this.stunT>0 || this.holdFire?.())return;
    if(this.mag<=0){this.reload();return;}
    const eye=this.eyePos(new THREE.Vector3());
    if(game.world.lineBlocked(eye,this.aimPoint)||game.effects.smokeBlocks(eye,this.aimPoint)||game.world.land?.sight(eye,this.aimPoint,eye.distanceTo(this.aimPoint))===false)return;
    const muzzle=this.model.muzzle.getWorldPosition(new THREE.Vector3());
    if(game.world.lineBlocked(eye,muzzle))return;
    if(this.burstLeft<=0)this.burstLeft=st.fire==='burst'?3:st.fire==='auto'?Math.floor(rand(2,dist>30?5:8)):1;
    this.burstLeft--;this.mag--;
    this.fireT=60/st.rpm;
    if(!this.burstLeft)this.fireT=Math.max(this.fireT,rand(.14,.32)+this.diff.aim*.4);
    // Shoot along the delayed view, never a ray snapped to the live target.
    const speed=Math.hypot(this.vel.x,this.vel.z),precision=['sniper','marksman'].includes(st.type);
 const hipSpread=st.hip*(1+speed/6*.6)*(this.onGround?1:2.2)*(this.crouchT>.5?.8:1);
 const adsSpread=st.adsSpread*(1+speed/6*(precision?5:1.2));
 const steady=precision&&this.onGround&&speed<.18&&!this.sliding;
 const base=precision?lerp(hipSpread,steady?0:adsSpread,this.adsT):lerp(hipSpread,adsSpread,this.adsT);
    const recovery=precision&&st.fire!=='bolt'?Math.max(0,1-(game.time-this.lastFire)/.41)*st.recoilV*.105:0;
    const spread=(base+recovery)*(1+Math.max(0,this.heat-.6)*.44)+(.42+Math.min(2.6,dist*.027)+speed*.14)*this.accuracyMul+(this.airError||0);
    this.heat=Math.min(1.3,this.heat+warmth(st));this.lastFire=game.time;
    const pitch=this.pitch+this.kick,cp=Math.cos(pitch);
    const dir=new THREE.Vector3(-Math.sin(this.yaw)*cp,Math.sin(pitch),-Math.cos(this.yaw)*cp);
 const rc=this.diff.recoil*lerp(.16,1.15,this.adsT)*(this.crouchT>.5?.85:1);
    this.kick+=st.recoilV*.55*DEG*.75*rc;
    this.yaw-=(Math.random()-.4)*st.recoilH*.5*DEG*.75*rc;
    const pellets = st.pellets;
    // Same muzzle obstruction and range origin as the local weapon.
    const origin=muzzle;
    const center=traceBullet(game,this,eye,dir,400).point;
    dir.subVectors(center,origin).normalize();
    let r;
    for (let i = 0; i < pellets; i++) {
      const d = spreadDir(dir, spread * DEG * 0.5, new THREE.Vector3());
      r = fireHitscan(game, this, origin, d, st, st.name);
      if (i === 0) {
        if (Math.random() < 0.5) game.effects.tracer(muzzle, r.point, [1.5, 1.0, 0.5]);
        if (this.netCid != null) game.mode?.netShot?.(origin,d,r.t,st,this.netCid);
      }
    }
    this.flashT = 0.05;
    this.model.flash.material.rotation = Math.random() * 6;
    this.anim.recoil = 1;
    if (Math.random() < 0.25) game.effects.flashLight(muzzle, 0xffb060, 2.5, 0.05, 7);
    const reach=acoustics(st);
    game.audio.shot(st.sound,this.pos,st.suppressed,this.weaponId,reach);
    game.makeNoise(this.pos,reach,this.team,false,true);
    if (!st.suppressed) this.revealT = 1.5;
    // 子弹掠过音效
    if (game.player && game.player.alive && !r.ent?.isPlayer) {
      const pe = game.player.eyePos(_c);
      const toP = pe.clone().sub(eye); const proj = toP.dot(dir);
      if (proj > 0 && proj < r.t) { const perp = toP.clone().addScaledVector(dir, -proj).length(); if (perp < 1.2) game.audio.click(5000 + Math.random() * 2000, 0.06, 0.25); }
    }
  }
  // ---------------- 投掷物 ----------------
  // 看得到人时边走边扔（闪光压视野、烟雾断枪线、手雷赶掩体），
  // 看不到人时按最后目击点盲扔，把躲在箱子后面对枪的玩家炸出来。
  maybeThrow(dt, target, dist, visible) {
    const game = this.game;
    if (this.stunT > 0 || this.sliding || this.game.time<this.acquireT) return;
    if(!(this.grenades>0&&this.grenadeCD<=0)&&!(visible&&this.tacs>0&&this.tacCD<=0))return;
    const seen = this.lastSeenPos;
    if (!seen) return;
    if (!visible && game.time - this.lastSeenT > 5) return;
    const d = Math.hypot(seen.x - this.pos.x, seen.z - this.pos.z);
    if (d < 6.5 || d > 30 || Math.abs(seen.y-this.pos.y)>6 || (visible&&this.airError>1)) return;
    const chest = new THREE.Vector3(seen.x, seen.y + 1.1, seen.z);
    const blocked = !visible || game.world.lineBlocked(this.eyePos(new THREE.Vector3()), chest);

    // 1) 破片手雷：目标在掩体后（看不见/枪线被挡）时高概率；都看得见时偶尔也扔
    if (this.grenades > 0 && this.grenadeCD <= 0) {
      const chance = blocked ? 0.6 : 0.16;
      if (Math.random() < chance) {
        this.throwGrenade('frag', seen);
        this.grenadeCD = rand(7, 14);
      } else this.grenadeCD = rand(3, 6);
    }
    // 2) 战术投掷物：闪光（近中距离压视野）/ 烟雾（远一点断枪线）
    if (this.tacs > 0 && this.tacCD <= 0 && visible) {
      this.tacCD = rand(9, 18);
      const type = d > 17 ? 'smoke' : (Math.random() < 0.65 ? 'flash' : 'smoke');
      this.throwGrenade(type, seen);
    }
  }

  throwGrenade(type, target) {
    const game = this.game;
    const tac = type === 'flash' || type === 'smoke';
    if (tac) { if (this.tacs <= 0) return; this.tacs--; }
    else { if (this.grenades <= 0) return; this.grenades--; }
    const fuse = FUSES[type] ?? 2.4;
    const from = this.eyePos(new THREE.Vector3());
    // 预估目标在这颗雷落地前会走到哪（对横移的玩家提前量）
    const vel = target.vel || null;
    const g = 16;
    const dist = Math.hypot(target.x - from.x, target.z - from.z);
    let T = clamp(dist / 13, 0.55, fuse * 0.82);
    const err = Math.random() < .32 ? 4.2 : .8;
    const tx = target.x + (vel ? vel.x * T * 0.55 : 0) + rand(-err,err);
    const tz = target.z + (vel ? vel.z * T * 0.55 : 0) + rand(-err,err);
    const ty = game.world.groundHeight(tx, tz, target.y + 1.2, 0.2) + 0.12;
    const v = new THREE.Vector3((tx - from.x) / T, (ty - from.y) / T + 0.5 * g * T, (tz - from.z) / T);
    const proj = new Projectile(game, type, from, v, this, fuse);
    game.projectiles.push(proj);
    this.throwCount++;
    this.anim.recoil = 1;
    this.throwPose=.4;
    game.audio.click(1500, 0.05, 0.2, this.pos);
    // 联机：房主端的真 AI 扔的雷要广播出去，否则其他端只看到人突然被炸
    if (this.netCid != null && game.net && game.net.state === 'on' && game.mode && game.mode.netBotNade) {
      game.mode.netBotNade(this.netCid, type, from, v, fuse);
    }
  }
  dispose() { this.game.scene.remove(this.model.root); }
}
