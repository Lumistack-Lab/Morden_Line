import {payload,pointOf} from './devices.js';
// 战斗系统：弹道判定、伤害、爆炸、投掷物
import * as THREE from 'three';
import { mat } from './materials.js';
import { rand, clamp } from './util.js';

const _p = new THREE.Vector3(), _q = new THREE.Vector3();

export const FUSES=Object.freeze({frag:3,semtex:2,molotov:99,flash:1.4,smoke:1.3});
export const THROW_TICK=1/90;
const ray=new THREE.Vector3(), floorN=new THREE.Vector3(0,1,0), shell=.06;
export function launchState(game,style,drop=false){
  const {world,camera,player}=game, dir=camera.getWorldDirection(new THREE.Vector3());
  // 第三人称镜头在角色身后，投掷物应从角色眼睛而不是镜头位置出手。
  const p=player && player.thirdPerson && !player.mounted && player.eyePos ? player.eyePos(new THREE.Vector3()) : camera.position.clone();
  const delta=dir.clone().multiplyScalar(drop ? .08 : .45);delta.y-=.12;
  const len=delta.length();delta.normalize();
  const h=world.raycast(p,delta,len+shell);
  p.addScaledVector(delta,h?Math.max(0,h.t-shell-.006):len);
  const vel=drop?new THREE.Vector3(0,-1,0):throwVelocity(style,dir,player.vel,player.onGround,new THREE.Vector3());
  return {p,vel};
}
// One deterministic step for the in-world projectile and its prediction. No audio, DOM, random or render calls here.
export function throwStep(p,world) {
  const timed=p.type!=='smoke' && p.type!=='molotov';
  const dt=timed?Math.min(THROW_TICK,Math.max(0,p.fuse)):THROW_TICK;
  p.age+=dt;p.fuse-=dt;p.impact=0;
  if(p.hostBody){
    if(p.hostBody.alive)p.pos.copy(p.hostBody.pos).add(p.bodyOffset);
    else {p.hostBody=null;p.stuck=false;}
  }
  if(!p.stuck && !p.resting && dt>0){
    const v=p.vel,point=p.pos;
    v.y-=16*dt;
    const speed=v.length(),distance=speed*dt;
    ray.copy(v).divideScalar(speed||1);
    const hit=distance>1e-8?world.raycast(point,ray,distance+shell):null;
    if(p.type==='semtex'&&world.game?.entities){
      // Segment / vertical capsule. Compare the entry distance to the wall hit.
      let target,best=Math.min(distance+.00001,hit?.t??Infinity);
      for(const e of world.game.entities){
        if(!e?.alive||e===p.owner||!e.pos||e.noBlood)continue;
        const x=e.pos.x-point.x,z=e.pos.z-point.z,r=(e.radius||.32)+.06;
        const y=THREE.MathUtils.clamp(point.y-e.pos.y,.32,e.crouching?.95:1.46)+e.pos.y-point.y;
        const dot=x*ray.x+y*ray.y+z*ray.z,disc=dot*dot-x*x-y*y-z*z+r*r;
        if(disc<0||dot+Math.sqrt(disc)<0)continue;
        const t=Math.max(0,dot-Math.sqrt(disc));if(t<best){best=t;target=e;}
      }
      if(target){point.addScaledVector(ray,best);p.hostBody=target;p.bodyOffset=point.clone().sub(target.pos);p.stuck=true;v.setScalar(0);return 'stick';}
    }
    let normal=null;
    if(hit && v.dot(hit.normal)<-1e-6){
      normal=hit.normal;point.copy(hit.point).addScaledVector(normal,shell+.0005);
    }else point.addScaledVector(v,dt);
    if(point.y<=shell){point.y=shell;normal=floorN;}
    if(normal){
      const vn=v.dot(normal);
      p.contact=normal;
      if(p.type==='molotov')return 'burst';
      if(p.type==='semtex'){p.stuck=true;v.setScalar(0);return 'stick';}
      if(vn<-.85){bounceGrenade(v,normal);p.bounces++;p.impact=-vn;}
      else if(vn<0){v.addScaledVector(normal,-vn);v.multiplyScalar(Math.exp(-5.8*dt));}
      if(normal.y>.9 && v.lengthSq()<.115){p.resting=true;v.setScalar(0);}
    }
  }
  if(p.type==='smoke' && p.resting){p.stillTime=(p.stillTime||0)+dt;if(p.stillTime>=.16)return 'smoke';}
  if(timed && p.fuse<=1e-8)return 'burst';
  if(p.age>25)return 'expired';
  return '';
}

export function damageAt(stats, dist, part) {
  let d;
  if (dist <= stats.rangeNear) d = stats.dmgNear;
  else if (dist >= stats.rangeFar) d = stats.dmgFar;
  else d = stats.dmgNear + (stats.dmgFar - stats.dmgNear) * (dist - stats.rangeNear) / (stats.rangeFar - stats.rangeNear);
  if (part === 'head') d *= stats.headMul;
  else if (part === 'legs') d *= 0.85;
  return d;
}

// 投掷初速（视图模型、预览弧线、真实投掷共用同一份参数，保证“看到的就是扔到的”）
// high：左键高抛 | low：右键低抛 | power：双键力投。空中（跳投）完整继承自身速度，落地前只继承一半。
export const THROW_STYLES = { high: { speed: 17, lift: 4.6 }, low: { speed: 8.5, lift: 1.0 }, power: { speed: 21, lift: 5.6 } };
export function throwVelocity(style, fwd, vel, onGround, out) {
  const s = THROW_STYLES[style] || THROW_STYLES.high;
  out.copy(fwd).multiplyScalar(s.speed);
  out.y += s.lift;
  out.addScaledVector(vel, onGround ? 0.5 : 1);
  return out;
}

// 投掷物撞墙/落地：法向按恢复系数弹回，切向只损失一点速度。
// 以前是「法向×1.4、整体×0.55」，贴地滑行时每个子步都乘一次，手雷会像粘在地上一样立刻停住。
export function bounceGrenade(vel, normal, rest = 0.38, fric = 0.35) {
  const vn = vel.dot(normal);
  if (vn >= 0) return vn;
  vel.addScaledVector(normal, -vn * (1 + rest));
  const vn2 = vel.dot(normal);
  // 切向分量摩擦
  const tx = vel.x - normal.x * vn2, ty = vel.y - normal.y * vn2, tz = vel.z - normal.z * vn2;
  vel.x -= tx * fric; vel.y -= ty * fric; vel.z -= tz * fric;
  return vn;
}

export function traceBullet(game, shooter, o, d, maxDist = 400) {
  const wh = game.world.raycast(o, d, maxDist);
  let best = wh ? wh.t : maxDist, ent = null, part = null;
  for (const e of game.entities) {
    if (e === shooter || !e.alive) continue;
    if (shooter && e.team === shooter.team) continue;
    const h = e.hitTest(o, d, best);
    if (h && h.t < best) { best = h.t; ent = e; part = h.part; }
  }
  const point = new THREE.Vector3().copy(o).addScaledVector(d, best);
  return { t: best, point, ent, part, world: ent ? null : wh };
}

// 统一的射击：返回命中信息
export function fireHitscan(game, shooter, o, d, stats, weaponName, opts = {}) {
  // 射线与地图对角线相容；不改变载具、固定设施的显式距离限制。
  const reach=stats.type==='sniper' || stats.type==='marksman' ? Math.max(400,Math.hypot(game.world.def.size,game.world.def.size,80)) : 400;
  const r = traceBullet(game, shooter, o, d, opts.maxDist ?? reach);
  if (r.ent) {
    const dmg = damageAt(stats, r.t, r.part) * (opts.dmgMul || 1);
    const killed = r.ent.takeDamage(dmg, { attacker: shooter, head: r.part === 'head', dir: d, weapon: weaponName, point: r.point, wtype: stats.type, penetration:stats.penetration, quickSwap:opts.quickSwap });
    if (r.ent.noBlood) game.effects.spark(r.point, { x: -d.x, y: -d.y, z: -d.z });
    else game.effects.blood(r.point, d, r.part === 'head');
    r.killed = killed; r.dmg = dmg;
  } else if (r.world) {
    const box = r.world.box;
    game.effects.impact(r.point, r.world.normal, box.mat || 'concrete',!box.panel);
    // 打在车辆/油桶上：累积结构损伤，打爆后由 game.onPropBreak 引发爆炸
    if(box.panel)game.world.alterPanel(box.panel,damageAt(stats,r.t)*(stats.breach||1));
    if (box.hitProp) {
      const p = box.hitProp;
      let dmg = damageAt(stats, r.t) * (opts.dmgMul || 1)*(stats.breach||1)*(stats.penetration||1);
      // 车辆油箱弱点：击中加油口/侧油箱附近伤害 ×3.4
      let fuel = false;
      if (p.fuel) {
        const fx = r.point.x - p.fuel.x, fy = r.point.y - p.fuel.y, fz = r.point.z - p.fuel.z;
        if (fx * fx + fy * fy + fz * fz < p.fuel.r * p.fuel.r) { dmg *= 3.4; fuel = true; }
      }
      r.prop = p; r.fuel = fuel;
      if (fuel) {
        game.effects.spark(r.point, { x: -r.world.normal.x, y: 0.4, z: -r.world.normal.z });
        game.audio.click(2400, 0.05, 0.35, r.point);
      }
      game.world.damageProp(p, dmg, {
        attacker: shooter, weapon: weaponName, point: r.point.clone(), fuel,
      });
    }
    // 打在储油罐上：累积结构损伤，打爆后由 game.onTankBreak 引发爆炸
    if (box.hitTank) {
      r.tank = box.hitTank;
      game.world.damageTank(box.hitTank, damageAt(stats, r.t) * (opts.dmgMul || 1)*(stats.breach||1), {
        attacker: shooter, weapon: weaponName, point: r.point.clone(),
      });
    }
  }
  return r;
}

export function explode(game, pos, radius, maxDmg, attacker, weapon, opts = {}) {
  game.effects.explosion(pos, opts.scale || 1);
  // muteBoom：投掷物已播 CS2 的专属爆炸采样（hegrenade_detonate / 燃烧瓶爆燃）时，不再叠加合成的爆炸声
  if (!opts.muteBoom) game.audio.explosion(pos, opts.scale || 1);
  const pl = game.player;
  if (!opts.cinematic && pl && pl.alive) {
    const d = pl.pos.distanceTo(pos);
    if (d < radius * 4) pl.shake(clamp(1.2 - d / (radius * 4), 0, 1) * 1.2);
    if (d < radius * 1.2) game.audio.ring(1.5, 0.05);
  }
  // netVis：联机时远端的表现副本——只做特效，伤害由发起端通过玩家复制实体路由结算
  if (opts.netVis) { game.makeNoise(pos, 80, attacker ? attacker.team : null); return; }
  // 注意：这里不用模块级共享的 _p/_q —— 炸油罐会在本函数内部递归触发新的 explode，
  // 共享向量会被内层改写，外层随后算出的距离就全错了（表现为"油罐炸了但不伤人"）
  for(const p of game.world?.panels||[]){
    if(p.broken||p.open||Math.abs(p.x-pos.x)>radius)continue;
    const d=pos.distanceTo(p);if(d>radius)continue;
    const dir=new THREE.Vector3(p.x,p.y,p.z).sub(pos).normalize();
    const hit=game.world.raycast(pos,dir,d+.2);
    if(!hit||hit.box===p.box)game.world.alterPanel(p,Math.max(p.maxHp,maxDmg));
  }
  const src = new THREE.Vector3(pos.x, pos.y + 0.4, pos.z);
  for (const e of game.entities) {
    if (!e.alive || !e.chestPos) continue;
    const c = e.chestPos(new THREE.Vector3());
    const dist = c.distanceTo(src);
    if (dist > radius) continue;
    if (attacker && e !== attacker && e.team === attacker.team && !opts.ff) continue;
    // ignoreBlock：储油罐这类大当量环境爆炸按气浪处理，矮墙/残骸不该把伤害挡掉
    if (!opts.ignoreBlock && game.world.lineBlocked(src, c)) continue;
    let dmg = maxDmg * Math.pow(1 - dist / radius, 0.8);
    if (e.isPlayer && e.hasPerk && e.hasPerk('eod')) dmg *= 0.5;
    if (e === attacker && e.isPlayer) dmg *= 0.6;
    const dir = new THREE.Vector3().subVectors(c, src).normalize();
    e.takeDamage(dmg, { attacker, dir, weapon, explosive: true, point: c.clone() });
    // 环境爆炸（油罐）：攻击者若不是本机玩家，复制实体不会自己上报伤害，
    // 这里补一条定向 hit，让远端玩家的本地端结算（否则联机里炸不动真人）
    const hostBot=game.net?.isHost&&attacker?.netCid!=null;
    if (opts.envRoute && game.net && game.net.state === 'on' && e.cid != null && attacker !== pl && !hostBot) {
      game.net.dm(e.hitTo != null ? e.hitTo : e.cid, {
        e: 'hit', dmg: Math.round(dmg * 10) / 10, part: 'body', w: weapon || '环境爆炸',
        h: false, exp: true, burn: false, melee: false, source:attacker?.cid!=null?'peer':'world', attackerCid:attacker?.cid??null,
        bot: e.hitBot != null ? e.hitBot : null,
        from: [pos.x, pos.y + 0.4, pos.z],
      });
    }
  }
  // 爆炸波及储油罐：结构损伤 ×2.4，打空血量后由世界触发更大的油罐爆炸。
  // 放在实体伤害之后：油罐爆炸会递归调用本函数，先结算人再触发罐体更稳。
  if (game.world && game.world.tanks && game.world.tanks.length) {
    for (const tk of game.world.tanks) {
      if (!tk.alive) continue;
      const dx = tk.x - pos.x, dz = tk.z - pos.z;
      const dy = Math.max(pos.y - tk.h, 0) + Math.max(tk.h * 0.4 - pos.y, 0);
      if (Math.hypot(dx, dz, dy * 0.6) > radius * 1.15 + tk.r) continue;
      game.world.damageTank(tk, maxDmg * 2.4 * (opts.structure||1), {
        attacker, weapon, explosive: true, point: pos.clone(),
        netVis: !!opts.netVis,
      });
    }
  }
  // 爆炸波及车辆与油桶：结构损伤 ×2.5，打空后由世界触发载具爆炸/油桶爆炸（可连锁）
  if (game.world && game.world.props && game.world.props.length) {
    for (const p of game.world.props) {
      if (!p.alive) continue;
      const dx = p.x - pos.x, dz = p.z - pos.z;
      const dy = Math.max(pos.y - 2.2, 0);
      if (Math.hypot(dx, dz, dy) > radius * 1.15 + p.r) continue;
      game.world.damageProp(p, maxDmg * 2.5 * (opts.structure||1), { attacker, weapon, explosive: true, point: pos.clone(), netVis: !!opts.netVis });
    }
  }
  game.makeNoise(pos, 80, attacker ? attacker.team : null);
}

export function flashAt(game, pos, owner) {
  game.effects.flashbang(pos);
  // 先播放独立的空间爆音。朝向与遮挡只参与后续视觉判定。
  game.audio.flashPop(pos);
  const eye = new THREE.Vector3();
  for (const e of game.entities) {
    if (!e.alive || !e.eyePos) continue;
    e.eyePos(eye);
    const d = eye.distanceTo(pos);
    // 70 米有效范围；正面直视保证致盲时间，侧视按角度和距离衰减。
    if (d > 70) continue;
    if (owner && e.team === owner.team && e !== owner) continue;
    if (game.world.lineBlocked(pos.clone().setY(pos.y + 0.2), eye)) continue;
    const dir = new THREE.Vector3().subVectors(pos, eye).normalize();
    const dot = e.forward ? e.forward(new THREE.Vector3()).dot(dir) : 1;
    // 背对爆点（dot < 0）完全不吃闪；侧看越正越强
    if (dot < 0.05) continue;
    const facing = Math.pow(dot, 1.25);
    const distK = d <= 10 ? 1 : Math.max(0.06, 1 - (d - 10) / 55);
    let t = 3.2 * distK * (0.08 + 0.92 * facing);
    if (t < 0.08) continue;
    if (e.isPlayer) {
      const protection=e.hasPerk('eod') ? .5 : 1;
      const direct=clamp((dot-.8)/.17,0,1);
      if(game.mode?.cfg?.filming){game.hud.flash(Math.min(.42,t)*protection,0);continue;}
      const hold=2.2*direct;
      t=Math.max(t,2.85*direct)*protection;
      game.hud.flash(Math.min(4.5,t),hold*protection);
      if (t > 0.7) game.audio.ring(Math.min(4, t), 0.15);
    } else if (e.stun) e.stun(Math.min(4.5, t + 0.25));
  }
}

export class Projectile {
  constructor(game, type, pos, vel, owner, fuse, opts = {}) {
    this.game = game; this.type = type; this.pos = pos.clone(); this.vel = vel.clone(); this.owner = owner;
    this.fuse = fuse; this.alive = true; this.stuck = false; this.age = 0; this.bounces = 0;
    this.netVis = !!opts.netVis;
    this.zoneSize=opts.zoneSize;
    if(type==='rocket') {
      this.payload=payload(opts.launcher,opts.kit);
      this.mark=opts.mark;this.follow=opts.follow;
      this.travel=0;
    }
    this.mesh = this.buildMesh(type);
    this.mesh.castShadow = true;
    this.mesh.position.copy(this.pos);
    game.scene.add(this.mesh);
    if (type === 'semtex') { this.light = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.3) })); this.light.position.set(0.02, 0.04, 0); this.mesh.add(this.light); }
  }
  buildMesh(type) {
    const g = new THREE.Group();
    const add = (geo, matName, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, typeof matName === 'string' ? mat(matName) : matName);
      mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true;
      g.add(mesh); return mesh;
    };
    if (type === 'frag') {
      const body = add(new THREE.SphereGeometry(0.058, 24, 16), 'gunGreen'); body.scale.set(1, 1.22, 1);
      for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.057, 0.005, 4, 14), 'gunMetal', 0, -0.028 + i * 0.028, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.018, 0.021, 0.035, 8), 'steel', 0, 0.088, 0);
      add(new THREE.BoxGeometry(0.012, 0.05, 0.028), 'steel', 0.021, 0.08, 0);
      add(new THREE.TorusGeometry(.015,.003,6,20),'steel',-.018,.098,0);
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5;
        add(new THREE.BoxGeometry(.003,.071,.004),'darkMetal',.056*Math.sin(a),0,.056*Math.cos(a),0,a);
      }
      add(new THREE.CylinderGeometry(.033,.045,.013,20),'yellowPaint',0,.052,0);
      add(new THREE.BoxGeometry(.014,.098,.018),'metal',.054,.033,.003,0,0,.31);
    } else if (type === 'semtex') {
      add(new THREE.BoxGeometry(0.09, 0.05, 0.06), 'yellowPaint');
      add(new THREE.BoxGeometry(0.07, 0.012, 0.045), 'darkMetal', 0, 0.031, 0);
      add(new THREE.BoxGeometry(0.022, 0.01, 0.02), 'steel', 0.02, 0.04, 0);
      add(new THREE.BoxGeometry(0.05, 0.004, 0.04), 'redPaint', 0, -0.028, 0);
    } else if (type === 'molotov') {
      add(new THREE.CylinderGeometry(0.037, 0.033, 0.15, 10), 'glass', 0, -0.01, 0);
      add(new THREE.CylinderGeometry(0.018, 0.033, 0.06, 10), 'glass', 0, 0.095, 0);
      add(new THREE.CylinderGeometry(0.019, 0.019, 0.035, 8), 'clothRed', 0, 0.14, 0);
      add(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 10), 'yellowPaint', 0, 0.02, 0);
    } else if (type === 'flash') {
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 12), 'metal');
      for (const y of [-0.04, 0.04]) add(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 12), 'darkMetal', 0, y, 0);
      add(new THREE.CylinderGeometry(0.031, 0.031, 0.012, 12), 'yellowPaint', 0, 0.061, 0);
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 8), 'steel', 0, 0.07, 0);
    } else if (type === 'smoke') {
      add(new THREE.CylinderGeometry(0.034, 0.034, 0.12, 12), 'metal');
      for (const y of [-0.045, 0.045]) add(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 12), 'darkMetal', 0, y, 0);
      add(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), 'containerGreen', 0, 0, 0);
      add(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 8), 'steel', 0, 0.07, 0);
    } else if (type === 'rocket') {
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 12), 'gunGreen', 0, 0, 0, Math.PI / 2);
      add(new THREE.ConeGeometry(0.06, 0.14, 12).rotateX(Math.PI / 2), 'gunGreen', 0, 0, 0.2);
      add(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 12), 'darkMetal', 0, 0, -0.19, Math.PI / 2);
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const fin = add(new THREE.BoxGeometry(0.006, 0.1, 0.09), 'darkMetal', Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.15);
        fin.rotation.z = a;
      }
    } else if (type === 'bomb') {
      add(new THREE.CapsuleGeometry(0.12, 0.6, 4, 10), 'darkMetal', 0, 0, 0, Math.PI / 2);
      for (const z of [-0.2, 0.2]) add(new THREE.TorusGeometry(0.13, 0.012, 4, 14), 'redPaint', 0, 0, z, 0, Math.PI / 2);
      add(new THREE.BoxGeometry(0.12, 0.06, 0.16), 'yellowPaint', 0, 0.14, 0);
      add(new THREE.BoxGeometry(0.06, 0.15, 0.12), 'darkMetal', 0, 0.02, -0.36);
    }
    return g;
  }
  update(dt) {
    if (!this.alive) return;
    const g = this.game;
    if(this.type!=='rocket' && this.type!=='bomb'){
      if(this.smoking){this.fuse-=dt;if(this.fuse<=0)this.remove();return;}
      this.acc=(this.acc||0)+dt;
      while(this.acc>=THROW_TICK-1e-9){
        this.acc-=THROW_TICK;
        const action=throwStep(this,g.world);
        if(this.impact>1.5)g.audio.bounce(this.pos);
        if(action==='burst')return this.detonate();
        if(action==='expired')return this.remove();
        if(action==='stick')g.audio.click(900,.05,.3,this.pos);
        if(action==='smoke'){
          // 烟雾弹喷烟：CS2 的 can 采样 + 14 秒 smoke_emit 嘶声；未载入时退回原来的合成气流声
          this.smoking=true;this.fuse=16;g.effects.smokeGrenade(this.pos,14,this.zoneSize);if(!g.audio.smokePop?.(this.pos))g.audio.click(600,.6,.3,this.pos);break;
        }
      }
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.x+=dt*this.vel.length()*3;this.mesh.rotation.z+=dt*this.vel.length()*2;
      if(this.light)this.light.visible=Math.sin(this.age*20)>0;
      return;
    }
    this.age += dt;
    this.fuse -= dt;
    if (this.type === 'rocket') {
      const spec=this.payload;
      if(this.follow?.alive && !this.follow.dying)pointOf(this.follow,this.mark);
      if(this.mark && spec.lockTime){
        // Cosmetic flight and impact share the selected game object; cover still stops it.
        const track=_p.copy(this.mark).sub(this.pos);
        if(spec.trajectory==='top' && this.age<.4 && track.length()>12)track.y+=14;
        const speed=this.vel.length();
        this.vel.lerp(track.normalize().multiplyScalar(speed),1-Math.exp(-14*dt)).normalize().multiplyScalar(speed);
      }
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        const sd = dt / steps;
        const next = _p.copy(this.pos).addScaledVector(this.vel, sd);
        const dir = _q.copy(this.vel).normalize();
        const len = this.vel.length() * sd;
        const hit = g.world.raycast(this.pos, dir, len + 0.1);
        this.travel+=hit?Math.min(len,hit.t):len;
        let entHit = null;
        for (const e of g.entities) { if (e === this.owner || !e.alive || (this.owner && e.team === this.owner.team)) continue; const h = e.hitTest(this.pos, dir, len + 0.3); if (h) entHit = e; }
        if (hit || entHit || this.pos.y < 0.05 || this.age > 6) {
          if (hit) this.pos.copy(hit.point).addScaledVector(hit.normal, 0.2);
          return this.detonate();
        }
        this.pos.copy(next);
      }
      if(!spec.lockTime)this.vel.y -= (spec.trajectory==='arc'?14:1.5)*dt;
      g.effects.smoke.emit({ x: this.pos.x, y: this.pos.y, z: this.pos.z, vx: rand(-0.3, 0.3), vy: rand(0, 0.4), vz: rand(-0.3, 0.3), drag: 1, life: 1.6, s0: 0.2, s1: 1.2, c0: [0.7, 0.7, 0.7], a0: 0.4 });
      g.effects.add.emit({ x: this.pos.x, y: this.pos.y, z: this.pos.z, vx: 0, vy: 0, vz: 0, life: 0.06, s0: 0.4, s1: 0.2, c0: [5, 3, 1], a0: 1 });
      this.mesh.position.copy(this.pos);
      this.mesh.lookAt(_p.copy(this.pos).add(this.vel));
      return;
    }
    if (this.type === 'bomb') {
      this.vel.y -= 12 * dt;
      this.pos.addScaledVector(this.vel, dt);
      this.mesh.position.copy(this.pos);
      this.mesh.lookAt(_p.copy(this.pos).add(this.vel));
      const gh = g.world.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.5, 0.1);
      if (this.pos.y <= gh + 0.2) { this.pos.y = gh + 0.1; return this.detonate(); }
      return;
    }
  }
  detonate() {
    const g = this.game;
    this.alive = false;
    g.scene.remove(this.mesh);
    const wn = { frag: '破片手雷', semtex: '粘性炸弹', molotov: '燃烧瓶', rocket: this.payload?.name, bomb: '炮击集火' }[this.type];
    // envRoute：AI（或环境）扔的爆炸物在本端结算后，还要把伤害定向发给远端真人玩家，
    // 否则联机里只有房主自己会掉血。本机玩家自己扔的由 NetPlayer.takeDamage 负责回报，这里会自动跳过。
    const nv = { netVis: this.netVis, envRoute: true };
    // 破片/粘性炸弹：优先播 CS2 的 hegrenade_detonate 爆炸采样，播了就跳过 explode() 里的合成爆炸声
    if (this.type === 'frag' || this.type === 'semtex') {
      const he = g.audio.heDetonate?.(this.pos);
      explode(g, this.pos, 7, 160, this.owner, wn, he ? { ...nv, muteBoom: true } : nv);
    }
    else if (this.type === 'rocket') {
      if (this.age<.075 || this.travel<(this.payload.armDistance ?? 2.5)) { g.effects.spark(this.pos,{x:0,y:1,z:0}); g.audio.click(670,.12,.17,this.pos); return; }
      const s=this.payload;
      explode(g,this.pos,s.blastRadius,s.dmgNear,this.owner,wn,{
        scale:s.blastRadius/5,structure:s.penetration*(s.ammo==='antiArmor'?1.3:1),netVis:this.netVis,
      });
    }
    else if (this.type === 'bomb') explode(g, this.pos, this.zoneSize??8, 180, this.owner, wn, { scale: 1.3, netVis: this.netVis });
    else if (this.type === 'flash') flashAt(g, this.pos, this.owner);
    else if (this.type === 'molotov') {
      const owner = this.owner;
      const center = this.pos.clone(); center.y = g.world.groundHeight(center.x, center.z, center.y + 0.2, 0.1) + 0.05;
      // 燃烧瓶摔碎：CS2 的玻璃碎裂 + 爆燃采样；未载入时退回合成爆炸与爆裂声
      if (!g.audio.molotovBurst?.(center)) {
        g.audio.explosion(center, 0.35);
        g.audio.click(2500, 0.3, 0.4, center);
      }
      g.effects.addFireSource(center, 3, 7, (dt, f) => {
        if (this.netVis) return; // 远端表现副本不结算燃烧伤害
        for (const e of g.entities) {
          if (!e.alive) continue;
          if (owner && e.team === owner.team && e !== owner) continue;
          const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z;
          if (dx * dx + dz * dz < 9 && Math.abs(e.pos.y - f.pos.y) < 1.5) {
            let d = 35 * dt; if (e.isPlayer && e.hasPerk('eod')) d *= 0.5;
            e.takeDamage(d, { attacker: owner, weapon: '燃烧瓶', explosive: true, burn: true, fireSource:f, dir: new THREE.Vector3(0, 1, 0) });
          }
        }
      });
      // 只在点燃瞬间给一次短促火光，不能让橙光持续数秒把附近角色和场景染黄。
      g.effects.flashLight(center.clone().setY(1), 0xff7020, 9, 0.45, 9);
    }
  }
  remove() { this.alive = false; this.game.scene.remove(this.mesh); }
}