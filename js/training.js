import {costumeGear} from './operators.js';
import {store} from './storage.js';
// 训练场：没有敌人，只有固定人形和移动人形
import * as THREE from 'three';
import { Player } from './player.js';
import {createSoldierModel,animateSoldier} from './soldier.js';
import {hitActor} from './bodyPose.js';
import { damp, fmtTime } from './util.js';

const V = (x, z, y = 0) => new THREE.Vector3(x, y, z);
class RangeTarget {
  constructor(range, cfg) {
    this.range = range;
    this.game = range.game;
    this.isTarget = true;
    this.noBlood = true;              // 命中时溅火花而不是血
    this.moving = !!cfg.to;
    this.name = this.moving ? '移动人形' : '固定人形';
    this.team = 'R';                  // 与玩家队伍不同，弹道检测才会命中
    this.alive = true;
    // 人形靶有耐久：单发命中只会让它后仰，累计伤害达到上限才倒下
    this.maxHp = cfg.hp || 160;
    this.hp = this.maxHp;
    this.down = false; this.downT = 0; this.flip = 0; this.kick = 0;
    this.a = (cfg.from || cfg.pos).clone();
    this.b = cfg.to ? cfg.to.clone() : null;
    this.baseY = this.a.y;this.burns=new WeakSet();
    this.pos = this.a.clone();
    this.len = this.b ? this.a.distanceTo(this.b) : 0;
    this.t = cfg.phase ?? Math.random();
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.speed = (cfg.speed || 3) * range.speedMul;
    this.center = new THREE.Vector3();
    this.mesh = this.build();
    this.sync();
    this.game.scene.add(this.mesh);
    (this.game.world.rangePlates??=new Set()).add(this);
  }

  build() {
    this.model=createSoldierModel('enemy','m4',{},'none');
    this.anim={phase:this.t*6,speed:0,crouch:0,aim:.45,prone:0,pitch:0,side:0,forward:0,recoil:0,dead:false};
    this.model.root.rotation.y=Math.PI;
    this.model.setDetail?.(false);
    return this.model.root;
  }
  sync(dt=0){
    const a=this.anim;
    a.speed=this.moving&&!this.down?this.speed:0;a.phase+=dt*a.speed*2.2;
    a.side=this.dir;a.recoil=this.kick;
    animateSoldier(this.model,a,dt);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(-this.flip*1.54+this.kick,Math.PI,0,'YXZ');
    this.center.copy(this.pos);this.center.y+=1.27;
  }

  update(dt) {
    if (!this.down && this.moving && this.len > 0.01) {
      this.t += dt * this.speed / this.len * this.dir;
      if (this.t >= 1) { this.t = 1; this.dir = -1; }
      else if (this.t <= 0) { this.t = 0; this.dir = 1; }
      this.pos.lerpVectors(this.a, this.b, this.t);
    }
    if (this.down) {
      this.downT -= dt;
      if (this.downT <= 0) this.down = false;
    }
    this.flip = damp(this.flip, this.down ? 1 : 0, 14, dt);
    this.kick = damp(this.kick, 0, 16, dt);
    this.sync(dt);
  }

  chestPos(out) { return out.copy(this.center); }

  hitTest(o, d, maxT) {
    if (!this.alive || this.down || this.flip > 0.15) return null;
    return hitActor(this,o,d,maxT);
  }

  takeDamage(dmg,info={}){
    if(!this.alive||this.down||this.flip>.2||!(dmg>0))return false;
    const ring=info.head?0:info.explosive||info.point?.y<this.pos.y+.83?2:1;
    const source=info.fireSource;
    const repeat=info.burn && (source?this.burns.has(source):this.game.time<(this.nextBurn||0));
    if(info.burn){if(source)this.burns.add(source);else this.nextBurn=this.game.time+.5;}
    this.hp -= dmg;
    if(!repeat)this.kick = Math.min(0.085, this.kick + 0.04);
    const knocked = this.hp <= 0;
    if ((!repeat||knocked)&&this.game.damageNumber) this.game.damageNumber(this, dmg, info || {}, knocked);
    if (knocked) {
      // 打空耐久才翻倒，立起后耐久回满
      this.hp = this.maxHp;
      this.down = true;
      this.downT = this.moving ? 1.3 : 1.8;
    }
    if(!repeat||knocked)this.range.onHit(this, ring, info, knocked, repeat);
    return knocked;
  }

  block(p,v,r,h) {
    if(this.down||p.y>this.pos.y+1.85||p.y+h<this.pos.y)return;
    const x=p.x-this.pos.x,z=p.z-this.pos.z,len=Math.hypot(x,z);
    if(len>=r+.29)return;
    const nx=len?x/len:0,nz=len?z/len:1;
    p.x+=nx*(r+.29-len);p.z+=nz*(r+.29-len);
    const inward=Math.min(0,nx*v.x+nz*v.z);v.x-=inward*nx;v.z-=inward*nz;
  }
  dispose() { this.game.world.rangePlates?.delete(this);this.game.scene.remove(this.mesh); }
}

export class TrainingRange {
  constructor(game, cfg = {}) {
    this.game = game; this.cfg = cfg;
    this.kind = 'training';
    this.canChangeClass = true;
    this.nvgAvailable = false;
    this.interactPrompt = false;
    this.score = 0; this.hits = 0; this.hitShots = 0; this.bullseyes = 0; this.downs = 0;
    this.lastHitTime = -1;
    this.elapsed = 0; this.respawnT = 0; this.over = false;
    this.speedMul = cfg.speed || 1;
    this.targets = [];
    this.best = +(store.getItem('mf_range_best') || 0);
  }

  start() {
    const game = this.game, w = game.world;
    game.playerSleeve = 'fab_ally';
    this.spawn = ((w.spawns.A && w.spawns.A[0]) || V(0, 22)).clone();
    const pl = game.player = new Player(game, { team: 'A', pos: this.spawn.clone(), yaw: 0, name: '你' });
    pl.equip(this.loadout(game.profile.classes[game.profile.selClass || 0]));
    game.entities.push(pl);
    this.crate = (w.ammoCrate || V(3, 22)).clone();
    // 训练场里没有任何敌人，只有人形靶
    const defs = w.rangeTargets || { static: [], moving: [] };
    for (const pos of defs.static) this.addTarget({ pos });
    for (const m of defs.moving) this.addTarget(m);
    // 死亡界面可能被战役/训练隐藏过按钮，这里恢复默认
    const btns = document.querySelector('#deathScreen .death-btns');
    if (btns) btns.style.display = '';
    game.hud.reset();
    game.hud.announce('射击训练场', '固定人形 · 移动人形 · 无敌人', 4);
    game.audio.say('射击训练，自由开火');
    this.updateHud();
  }

  addTarget(cfg) {
    const t = new RangeTarget(this, cfg);
    this.targets.push(t);
    this.game.entities.push(t);
    return t;
  }

  loadout(cls) {
    return {
      primary: { id: cls.primary, att: cls.patt || {}, camo: cls.pcamo },
      secondary: { id: cls.secondary, att: cls.satt || {}, camo: cls.scamo },
      lethal: cls.lethal, tactical: cls.tactical, perks: cls.perks,
      gear: costumeGear(cls),
    };
  }

  applyClass(idx) {
    const P = this.game.profile;
    P.selClass = idx; this.game.saveProfile();
    if (this.game.player) this.game.player.equip(this.loadout(P.classes[idx]));
  }

  // 命中结算：0=头部 1=躯干 2=下肢或爆炸；knocked 表示这一发打空了耐久、人形靶倒下
  onHit(target, ring, info, knocked = false, repeat=false) {
    const pts = [150, 100, 50][ring] ?? 50;
    if(!repeat){this.score += pts; this.hits++;}
    // 同一次射击（霰弹的多发弹丸）命中多个靶时，只算一次有效射击
    if (!info?.explosive && this.lastHitTime !== this.game.time) { this.lastHitTime = this.game.time; this.hitShots++; }
    if (!repeat && ring === 0) this.bullseyes++;
    const hud = this.game.hud;
    if (knocked) {
      this.downs++; this.score += 50;
      hud.popup('人形靶击倒 +50', '#8fe06a', true);
    } else {
      hud.popup(`+${pts}${ring === 0 ? ' 爆头' : ''}`, ring === 0 ? '#ffd24a' : '#fff', ring === 0);
    }
    this.game.audio.click(ring === 0 ? 2600 : 1750, 0.06, 0.45, target.center);
    if (this.score > this.best) {
      this.best = this.score;
      store.setItem('mf_range_best', String(this.best));
    }
  }

  update(dt, inp) {
    const game = this.game, pl = game.player;
    if (this.over) return;
    this.elapsed += dt;
    for (const t of this.targets) t.update(dt);

    // 弹药箱：靠近按互动键（默认 F）补满弹药与装备
    this.interactPrompt = false;
    if (pl && pl.alive) {
      const d = Math.hypot(pl.pos.x - this.crate.x, pl.pos.z - this.crate.z);
      if (d < 2.4) {
        this.interactPrompt = true;
        game.hud.prompt('<b>F</b> 补充弹药与装备');
        if (inp.interactPressed) {
          pl.ws.fullAmmo();
          for (const s of pl.ws.slots) s.reserve = s.stats.reserve * 2;
          if (pl.lethal) pl.lethal.count = pl.lethal.max;
          if (pl.tactical) pl.tactical.count = pl.tactical.max;
          game.hud.popup('弹药与装备已补充', '#9cf');
          game.audio.reload('in');
        }
      }
    }

    this.updateHud();

    // 训练中只会因自己扔的手雷等自伤阵亡
    if (game.dead) {
      this.respawnT -= dt;
      document.getElementById('respawnText').textContent = this.respawnT > 0 ? '正在重新部署…' : `按 [${game.bindLabel('jump')}] 重新部署`;
      if (this.respawnT <= 0 && (game.down('jump') || this.respawnT < -4)) this.respawn();
    }
  }

  updateHud() {
    const pl = this.game.player;
    const shots = pl ? pl.stats.shots : 0;
    const acc = shots ? Math.min(100, Math.round(this.hitShots / shots * 100)) : 0;
    this.game.hud.scorebar(`<div class="sb-time">${fmtTime(this.elapsed)}　得分 <b>${this.score}</b>　精度 <b>${acc}%</b>　爆头 <b>${this.bullseyes}</b></div>`);
    this.game.hud.objective('射击训练场', `命中 ${this.hitShots} / ${shots} 发 · 击倒 ${this.downs} 个人形靶`, `弹药箱：靠近后按 ${this.game.bindLabel('interact')} 补给 · 最高分 ${this.best}`);
  }

  onKill(killer, victim) {
    if (!victim || !victim.isPlayer) return;
    const game = this.game;
    game.dead = true; game.deathKiller = killer;
    this.respawnT = 3;
    document.getElementById('deathScreen').classList.remove('hidden');
    document.getElementById('killerInfo').innerHTML = '你在训练中阵亡了';
    if (document.pointerLockElement) document.exitPointerLock();
  }

  respawn() {
    const game = this.game, pl = game.player;
    pl.respawn(this.spawn, 0);
    game.dead = false;
    this.respawnT = 0;
    document.getElementById('deathScreen').classList.add('hidden');
    game.lock();
  }

  scoreboardHTML() {
    const pl = this.game.player;
    const shots = pl ? pl.stats.shots : 0;
    const acc = shots ? Math.min(100, Math.round(this.hitShots / shots * 100)) : 0;
    const rows = [
      ['得分', this.score], ['命中 / 射击', `${this.hitShots} / ${shots}`], ['精度', acc + '%'],
      ['爆头', this.bullseyes], ['击倒人形靶', this.downs], ['用时', fmtTime(this.elapsed)], ['最高分', this.best],
    ];
    return `<table class="sbt A"><tr><th>射击训练场</th><th>数值</th></tr>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>`;
  }

  minimapMarkers() {
    return this.targets.map(t => ({ x: t.pos.x, z: t.pos.z, color: t.moving ? '#ffd24a' : '#8fe06a' }));
  }

  dispose() {
    for (const t of this.targets) {
      t.dispose();
      this.game.entities = this.game.entities.filter(e => e !== t);
    }
    this.targets = [];
    const hud = this.game.hud;
    if (hud) { hud.scorebar(''); hud.objective('', ''); hud.prompt(null); }
  }
}