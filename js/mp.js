import {teamKey,squadName,rankedName} from './squads.js';
import {costumeGear} from './operators.js';
// 多人模式：团队死斗 / 占领 / 自由混战 + 连杀奖励
import * as THREE from 'three';
import { Player } from './player.js';
import { Stations } from './stations.js';
import { Bot } from './ai.js';
import { MAPS } from './maps.js';
import { KILLSTREAKS, BOT_NAMES, WEAPONS, ATTACHMENTS, attachmentAllowed, normalizeKit } from './data.js';
import { fireHitscan, Projectile } from './combat.js';
import { Comet } from './comet.js';
import { chooseDrop } from './field.js';
import { Phosphorus, dropPoint, zoneRadius } from './supportZones.js';
import { mat } from './materials.js';
import { rand, pick, fmtTime, spreadDir, DEG, clamp, rayAABB } from './util.js';

// 玩家/AI 名字要进 innerHTML，统一转义
const escName = s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
// 按名字给一个稳定的色相：各端看到的同一个人颜色一致
// 判断比分榜上的条目是不是真人：本机玩家 / 远端玩家（NetPlayer）。
// 联机 AI 的镜像是 NetPlayer 且带 hitBot 标记；房主端的真 AI 是 Bot，没有 cid。
const isHumanE = e => !!(e && (e.isPlayer || (e.cid != null && e.hitBot == null)));
const supportCost = (def, hardline=false) => Math.max(100, def.kills*100 - (hardline && def.id!=='comet' ? 100 : 0));
const hueOf = s => { let h = 0; const t = String(s); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 360; return h; };

// Draw roles without replacement, then rotate every available model in that class.
const classes=['ar','smg','battle','marksman','shotgun','sniper','lmg','pistol'];
const arsenals=classes.map(type=>Object.keys(WEAPONS).filter(id=>WEAPONS[id].type===type));
const weights={
  yard:   [5,5,2,1,2,1,2,2],
  neon:   [5,3,2,2,1,4,2,1],
  open:   [5,2,3,3,1,3,2,1],
  mixed:  [6,4,2,2,2,1,2,1],
};
const kits={
  range:{optic:'sniper',barrel:'long',under:'bipod',muzzle:'brake',stock:'heavy'},
  patrol:{optic:'acog',under:'vgrip',muzzle:'comp',mag:'ext',rear:'rubber'},
  rush:{optic:'reddot',barrel:'short',rear:'stip',stock:'tac',laser:'tac'},
  quiet:{optic:'reddot',muzzle:'suppressor',laser:'mw1',mag:'fast',under:'agrip'},
};
function botKit(id){
  const type=WEAPONS[id].type;
  const preset=type==='sniper'?kits.range:type==='marksman'||type==='battle'||type==='lmg'?kits.patrol:
    type==='pistol'?kits.quiet:type==='shotgun'?kits.rush:pick([kits.patrol,kits.rush,kits.quiet]);
  const att=normalizeKit(id,preset);
  for(const s of WEAPONS[id].slots){
    if(Object.keys(att).length>=4)break;
    if(!att[s]&&s!=='kit'&&(s!=='ammo'||Object.keys(att).length<3)){
      const part=ATTACHMENTS[s].find(a=>attachmentAllowed(id,s,a,att));
      if(part)att[s]=part.id;
    }
  }
  return att;
}
function draw(bag){return bag.splice(Math.floor(Math.random()*bag.length),1)[0];}

export class MPMatch {
  constructor(game, cfg) {
    this.game = game; this.cfg = cfg;
    this.type = cfg.mode; this.ffa = cfg.mode === 'ffa';
    this.scoreLimit = cfg.scoreLimit || (cfg.mode === 'dom' ? 200 : cfg.mode === 'ffa' ? 25 : 50);
    this.timeLeft = (cfg.timeLimit || 10) * 60;
    this.scores = { A: 0, B: 0 };
    if(cfg.mode==='tdm'&&cfg.squads?.length)this.teamScores=new Map(cfg.squads.map((_,i)=>[teamKey(i),0]));
    this.respawns = [];
    this.flags = null;
    this.uav = {}; this.uavFlights = []; this.active = [];
    this.canChangeClass = true;
    this.nextLoadout = null;
    this.firstBlood = false;
    this.spent = 0;
    this.over = false;
    this.lastKillTimes = [];
  }
  start() {
    const game = this.game, w = game.world, def = MAPS[this.cfg.map];
    const pteam = this.ffa ? 'P' : 'A';
    // 玩家
    const lo = this.buildLoadout(game.profile.classes[game.profile.selClass]);
    game.playerSleeve = def.styles[0] === 'snowA' ? 'fab_snowA' : 'fab_ally';
    const sp = this.spawnPoint(pteam);
    const pl = game.player = new Player(game, { team: pteam, pos: sp.pos, yaw: sp.yaw, name: '你' });
    pl.equip(lo);
    game.entities.push(pl);
    // 连杀
    this.setupSupport();
    // 机器人
    const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    let ni = 0;
    const allyCount = this.ffa || Number(this.cfg.diff) === -1 ? 0 : this.cfg.allies ?? 5;
    const enemyCount = Number(this.cfg.diff) === -1 ? 0 : this.ffa ? (this.cfg.enemies ?? 7) : this.cfg.enemies ?? 6;
    const used=new Set([this.game.player?.name]);
    const nextName=()=>this.cfg.rankNames?rankedName(this.cfg.diff??1,used):names[ni++ % names.length];
    for (let i = 0; i < allyCount; i++) this.addBot('A', nextName(), def.styles[0]);
    for (let i = 0; i < enemyCount; i++) this.addBot(this.ffa ? 'F' + i : 'B', nextName(), this.ffa ? pick([def.styles[1], 'enemy', 'insurgent']) : def.styles[1]);
    const mname = { tdm: '团队死斗', dom: '占领', ffa: '自由混战' }[this.type];
    if (this.type === 'dom') {
      this.flags = w.flagPos.map((p, i) => ({ name: 'ABC'[i], pos: p.clone(), owner: null, prog: 0, capTeam: null, mesh: this.flagMesh(p) }));
    }
    game.hud.reset();
    game.hud.announce(mname, def.name + ' \u00b7 \u5bf9\u5c40\u7ed3\u675f\u65f6\u95f4\u4ee5\u5012\u8ba1\u65f6\u4e3a\u51c6', 4);
    game.audio.say(mname + '，行动开始');
    this.updateStreakHUD();
  }
  flagMesh(p) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.6, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 8), mat('steel')); pole.position.y = 1.6; g.add(pole);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.2 }));
    cloth.position.set(0.56, 2.8, 0); g.add(cloth);
    g.position.set(p.x, this.game.world.groundHeight(p.x, p.z, p.y+0.1, 0.3), p.z);
    this.game.world.root.add(g);
    g.userData = { ring, cloth };
    return g;
  }
  botDiff(d = this.cfg.diff) {
    const v = Number(d ?? 1);
    return Number.isFinite(v) ? clamp(Math.trunc(v),0,4) : 1;
  }
  botProfile(team,level) {
    const easy=this.cfg.filming && team!==this.game.player?.team;
    return {difficulty:Math.max(0,this.botDiff(level)-(easy?2:0)),hp:100};
  }
  botLoadout(previousWeapon) {
    let weaponId=previousWeapon;
    if(!Object.hasOwn(WEAPONS,weaponId)||WEAPONS[weaponId].type==='launcher'){
      const map=this.cfg.map;
      const mix=weights[map]||(['frost','airfield'].includes(map)?weights.open:weights.mixed);
      if(!this.roleBag?.length)this.roleBag=mix.flatMap((n,i)=>arsenals[i].length?Array(n).fill(i):[]);
      const i=draw(this.roleBag),bags=this.gunBags??=[];
      if(!bags[i]?.length)bags[i]=arsenals[i].slice();
      weaponId=draw(bags[i]);
    }
    return {weaponId,att:botKit(weaponId)};
  }
  addBot(team, name, style, diff, previousWeapon) {
    const game=this.game,loadout=this.botLoadout(previousWeapon);
    const sp=this.spawnPoint(team,WEAPONS[loadout.weaponId].type==='sniper');
    const bot = new Bot(game, { team, name, style: style || 'enemy', ...loadout, ...this.botProfile(team,diff), pos: sp.pos, yaw: sp.yaw, role: 'mp', tag: team === game.player?.team && !this.ffa, tagColor: '#6cf', camo: 'none' });
    game.addBot(bot);
    return bot;
  }
  buildLoadout(cls) {
    const pl = this.game.player;
    return {
      primary: { id: cls.primary, att: cls.patt || {}, camo: cls.pcamo },
      secondary: { id: cls.secondary, att: cls.satt || {}, camo: cls.scamo },
      lethal: cls.lethal, tactical: cls.tactical, perks: cls.perks,
      gear: costumeGear(cls),
    };
  }
  applyClass(idx) {
    this.nextLoadout = this.buildLoadout(this.game.profile.classes[idx]);
    this.game.profile.selClass = idx; this.game.saveProfile();
  }
  enemiesOf(team) { return this.game.entities.filter(e => e.alive && e.team !== team && e.pos && e.targetable !== false); }
  // 玩家复活点：战术地图里选定过部署点就用它（可固定），否则走常规出生点
  respawnPoint(team) {
    const g=this.game, strategy=g.dropStrategy;
    const auto=strategy&&strategy!=='point';
    const rd=auto?chooseDrop(g,strategy,g.dropArea,team):g.redeployAt;
    if(auto&&!g.pinDeploy){g.dropStrategy='point';g.dropArea=null;}
    if(auto&&!rd)g.hud.popup('没有合适的战术落点，改用安全出生点','#ffb35a');
    if (rd) {
      if(!g.pinDeploy) g.redeployAt = null;
      const w = g.world;
      const indoor=w?.cityStarts&&(rd.layer==='inside'||w.insideBuilding?.(rd));
      if (w && !indoor && !w.solidAt(rd.x, rd.y + 0.9, rd.z, 0.35) && g.validDeploy?.(rd,team)!==false) {
        return { pos: new THREE.Vector3(rd.x, rd.y, rd.z), yaw: g.player ? g.player.yaw : 0 };
      }
    }
    return this.spawnPoint(team);
  }
  yardSpawn(team,sectors){
    const actors=this.game.entities.filter(e=>e.alive&&e.pos),w=this.game.world;
    if(!this.remainingSectors?.length)this.remainingSectors=sectors.slice();
    const choices=[];
    for(const sector of this.remainingSectors){
      const start=Math.floor(Math.random()*sector.length);let best=null;
      for(let i=0;i<Math.min(10,sector.length);i++){
        const p=sector[(start+i)%sector.length];let risk=0;
        for(const actor of actors){
          const d=p.distanceToSquared(actor.pos);
          if(d<2.25){risk+=1000;continue;}
          if(actor.team===team)continue;
          if(d<36)risk+=100-d;
          else if(d<144&&!w.lineBlocked(p.clone().setY(1.35),actor.pos.clone().add(new THREE.Vector3(0,1.35,0))))risk+=10;
        }
        if(!best||risk<best.risk)best={p,risk,sector};
        if(!risk)break;
      }
      if(best)choices.push(best);
    }
    const lowest=Math.min(...choices.map(c=>c.risk));
    // Reopen safe lanes rather than forcing the last unsafe sector in the cycle.
    if(lowest>0&&this.remainingSectors.length<sectors.length){this.remainingSectors=null;return this.yardSpawn(team,sectors);}
    const {p,sector}=pick(choices.filter(c=>c.risk===lowest));
    this.remainingSectors.splice(this.remainingSectors.indexOf(sector),1);
    return {pos:p.clone(),yaw:Math.atan2(p.x,p.z)};
  }
  citySpawn(team,preferRoof) {
    const {world:w,entities}=this.game;
    const actors=entities.filter(e=>e.alive&&e.pos);
    // Bias most waves toward a nearby fight, but allow new fronts in other districts.
    // A deserted match has no front: never anchor every future spawn to
    // the first roof. Occasionally seed another district once a fight exists.
    const focus=!actors.length?null:Math.random()<.3?pick(actors).pos:
      actors.find(e=>e.isPlayer)?.pos||this.cityFocus;
    const roofs=w.cityStarts,streets=w.streetStarts;
    const roofFirst=preferRoof||Math.random()<.60;
    let best,score=Infinity;
    for(const pool of roofFirst?[roofs,streets]:[streets,roofs]){
      const groups=Object.values(pool||{}).filter(list=>list.length);
      if(!groups.length)continue;
      const first=Math.floor(Math.random()*groups.length);
      for(let i=0;i<groups.length;i++){
        const list=groups[(first+i)%groups.length];
        const count=Math.min(list.length,Math.ceil(36/groups.length));
        const offset=Math.random()*list.length;
        for(let j=0;j<count;j++){
          const p=list[Math.floor(offset+j*list.length/count)%list.length];
          let risk=0;
          for(const e of actors){
            const d=p.distanceToSquared(e.pos);
            if(d<2.25)risk+=100;
            else if(d<(e.team===team?5:196))risk+=1+(196-d)/196;
          }
          const cost=risk*2000+(focus?Math.abs(p.distanceTo(focus)-38):0)+Math.random()*32;
          if(cost<score){score=cost;best=p;}
        }
      }
      if(score<2000)break;
    }
    // Never fall through to randomWalkable: that grid also includes apartments.
    if(!best){
      const fixed=[...w.spawns.A,...w.spawns.B].filter(p=>!w.insideBuilding?.(p)&&!w.solidAt?.(p.x,p.y+.9,p.z,.35));
      if(!fixed.length)throw new Error('City has no outdoor starts');
      best=pick(fixed);
    }
    if(!actors.length||!this.cityFocus)this.cityFocus=best.clone();
    return {pos:best.clone(),yaw:focus?Math.atan2(best.x-focus.x,best.z-focus.z):rand(-Math.PI,Math.PI)};
  }
  spawnPoint(team,preferRoof=false) {
    const w = this.game.world;
    if(w.nav)return w.nav.spawn(team,this.ffa,this.game.entities);
    if(w.cityStarts)return this.citySpawn(team,preferRoof);
    if(w.spawnSectors?.length)return this.yardSpawn(team,w.spawnSectors);
    const fixed = this.ffa ? [...w.spawns.A, ...w.spawns.B]
      : team === 'A' ? w.spawns.A : team === 'B' ? w.spawns.B : [...w.spawns.A, ...w.spawns.B];
    const cands = [];
    const enemies = this.game.entities.filter(e => e.alive && e.team !== team && e.pos);
    // 随机采样大量可行走点：出生点以随机为主，固定出生点只在采样失败时兜底
    for (let i = 0; i < 20; i++) {
      const p = w.randomWalkable();
      let md = 1e9;
      for (const e of enemies) md = Math.min(md, e.pos.distanceTo(p));
      if (md > 12) cands.push(p); // 不刷在对手眼皮底下
    }
    if (cands.length < 4) cands.push(...fixed);
    if (!enemies.length) {
      const p = cands[(Math.random() * cands.length) | 0];
      return { pos: p.clone(), yaw: Math.atan2(p.x, p.z) };
    }
    // 计算每个候选到最近对手的距离，取「足够远」的那一批随机挑一个
    let best = cands[0], bestMd = -1;
    const scored = cands.map(c => {
      let md = 1e9;
      for (const e of enemies) md = Math.min(md, e.pos.distanceTo(c));
      if (md > bestMd) { bestMd = md; best = c; }
      return { c, md };
    });
    const pool = scored.filter(s => s.md >= Math.max(18, bestMd * 0.6));
    const chosen = pool.length ? pool[(Math.random() * pool.length) | 0].c : best;
    const pos = chosen.clone();
    const yaw = Math.atan2(pos.x, pos.z); // 面向中心
    return { pos, yaw };
  }
  uavActive(team) { return (this.uav[team] || 0) > 0; }

  // ---------- 机器人目标 ----------
  botGoal(bot) {
    const w = this.game.world;
    if (this.type === 'dom' && Math.random() < 0.75) {
      const cands = this.flags.filter(f => f.owner !== bot.team);
      const list = cands.length ? cands : this.flags;
      list.sort((a, b) => a.pos.distanceTo(bot.pos) - b.pos.distanceTo(bot.pos));
      const f = Math.random() < 0.7 ? list[0] : pick(list);
      return f.pos.clone().add(new THREE.Vector3(rand(-2.5, 2.5), 0, rand(-2.5, 2.5)));
    }
    if(w.nav&&Math.random()<.54)return w.nav.push();
    if(w.cityStarts&&bot.pos.y>3){
      const routes=w.routeEntries(bot.pos.y).filter(e=>e.link.type==='walk'&&Math.abs(e.pos.y-bot.pos.y)<.7&&e.pos.distanceToSquared(bot.pos)<400);
      if(routes.length){const e=pick(routes);return (e.reverse?e.link.a:e.link.b).clone();}
    }
    // 巡屋：有一定概率把下一个目标设在建筑内部，逼 AI 进屋清人
    if (Math.random() < 0.28) {
      const p = w.randomIndoor();
      if (p) return p;
    }
    return w.randomWalkable();
  }

  // ---------- 击杀 ----------
  onKill(killer, victim, weapon, head, info) {
    const game = this.game, pl = game.player;
    game.hud.killfeed(killer, victim, weapon, head);
    const kTeam = killer ? killer.team : null;
    if (killer && killer !== victim) {
      if (killer.isPlayer) this.playerKill(victim, weapon, head, info);
      else if (killer.kills !== undefined) {
        killer.kills++; killer.score += 100; killer.streak = (killer.streak || 0) + 1;
        this.botStreak(killer);
      }
      if (!this.ffa && this.type === 'tdm') this.teamPoint(kTeam);
    }
    // 助攻
    if (victim.dmgTaken && pl.alive !== undefined) {
      const d = victim.dmgTaken.get(pl);
      if (d && killer !== pl) { pl.stats.assists++; pl.stats.score += 25; game.hud.popup('+25 助攻', '#ddd'); this.chargeStreak(0.5); }
    }
    if (!this.firstBlood && killer && killer !== victim) {
      this.firstBlood = true;
      if (killer.isPlayer) { game.hud.popup('首杀', '', true); pl.stats.score += 50; }
    }
    // 掉落武器
    if (!victim.isPlayer && victim.weaponId && Math.random() < 0.6) game.spawnPickup(victim.weaponId, victim.att, victim.pos, Math.ceil(victim.stats.mag * 0.5), victim.stats.mag);
    // 复活安排
    if (victim.isPlayer) {
      game.dead = true; game.deathKiller = killer;
      this.respawns.push({ e: victim, t: 0 });
      document.getElementById('respawnText').textContent=`[空格] 重新部署　·　[${game.bindLabel('map')}] 地图选点`;
      const el = document.getElementById('deathScreen');
      el.classList.remove('hidden');
      document.getElementById('killerInfo').innerHTML = killer && killer !== victim ? `被 <b>${escName(killer.name)}</b> 使用 ${escName(weapon)} ${head ? '爆头' : ''}击杀` : info?.fallDamage ? '高处摔落阵亡' : '你自杀了';
      pl.stats.streak = 0;
      this.updateStreakHUD();
      if (document.pointerLockElement) document.exitPointerLock();
    } else {
      victim.streak = 0;
      this.respawns.push({ e: victim, t: 4 + Math.random() * 2 });
    }
    // FFA 分数
  }
  playerKill(victim, weapon, head, info) {
    const game = this.game, pl = game.player;
    pl.stats.kills++; pl.stats.streak++;
    let pts = 100;
    game.hud.popup('+100 击杀', '#fff');
    if (head) { pl.stats.headshots++; pts += 50; game.hud.popup('爆头 +50', '', true); }
    if(info?.melee){pts+=50;game.hud.popup('近战击杀 +50','',true);}
    if(info?.quickSwap){pts+=35;game.hud.popup('切枪制敌 +35','',true);}
    if(info?.explosive){pts+=30;game.hud.popup('爆破击杀 +30','',true);}
    if(pl.hp>0&&pl.hp<=25){pts+=40;game.hud.popup('绝境反击 +40','',true);}
    const dist = victim.pos.distanceTo(pl.pos);
    if (dist > 30 && !info?.explosive) {
      const distanceBonus = Math.max(0, Math.round(dist));
      pts += distanceBonus;
      game.hud.popup(dist.toFixed(0) + 'm \u51fb\u6740 \u00b7 \u8ddd\u79bb\u5956\u52b1 +' + distanceBonus, '', true);
    }
    const now = game.time;
    this.lastKillTimes = this.lastKillTimes.filter(t => now - t < 4); this.lastKillTimes.push(now);
    const n = this.lastKillTimes.length;
    if(n>=2){
      const rank=Math.min(n,6),name=['','','双杀','三杀','四杀','暴走','无人可挡'][rank];
      game.hud.popup(name+` +${n*50}`,'',true);pts+=n*50;
      game.audio.sayMultiKill(rank,name,now);
    }
    if (pl.lastAttacker === victim) { game.hud.popup('复仇 +50', '', true); pts += 50; pl.lastAttacker = null; }
    if (pl.stats.streak % 5 === 0) game.hud.popup(`连杀 ×${pl.stats.streak}`, '', true);
    pl.stats.score += pts;
    if (pl.hasPerk('scavenger')) { pl.ws.refill(0.35); if (pl.lethal && pl.lethal.count < pl.lethal.max) pl.lethal.count++; game.hud.popup('拾荒者：弹药补给', '#9cf'); }
    // 击杀补给：每次击杀 +1 战术装备（战术投掷再 +1）；连续击杀每满 3 杀补满致命装备
    if (pl.tactical && pl.tactical.count < pl.tactical.max) pl.tactical.count++;
    if (pl.hasPerk('tactician') && pl.tactical && pl.tactical.count < pl.tactical.max) pl.tactical.count++;
    if (pl.stats.streak > 0 && pl.stats.streak % 3 === 0 && pl.lethal && pl.lethal.count < pl.lethal.max) {
      pl.lethal.count = pl.lethal.max;
      game.hud.popup('连杀 ×' + pl.stats.streak + '：致命装备已补满', '#ffd24a');
      game.audio.click(2300, 0.07, 0.25);
    }
    if (pl.hasPerk('quickfix')) { pl.dmgT = 99; pl.hp = Math.min(pl.maxHp, pl.hp + 40); }
    if (this.type === 'ffa') { }
    this.chargeStreak(1);
  }
  setupSupport() {
    this.supportUses=Object.create(null);
    this.seenSupport=new Set();
    this.lastAirAlert=-Infinity;
    this.spent = 0;
    this.stations = new Stations(this);
    this.bulletins=document.createElement('div'); this.bulletins.id='supportFeed';
    this.bulletins.setAttribute('role','status'); document.body.append(this.bulletins);
    this.countdown=document.createElement('div'); this.countdown.id='impactClock';
    this.countdown.hidden=true; document.body.append(this.countdown);
    const pinned = this.game.profile.streaks.filter(id=>KILLSTREAKS.some(k=>k.id===id));
    this.streakDefs = [...pinned.map(id=>KILLSTREAKS.find(k=>k.id===id)), ...KILLSTREAKS.filter(k=>!pinned.includes(k.id))];
    this.streakState = this.streakDefs.map(d=>({id:d.id}));
  }
  balance() { return Math.max(0, this.game.player.stats.score + (this.pointAdjustment||0) - this.spent - (this.supportRequest?.cost||0)); }
  supportLimit(id) { return id==='comet'?2:id==='uav'||id==='wp'||id==='heli'?3:0; }
  supportFull(id,cid=this.myCid) {
    if(id==='heli')return this.active.filter(a=>a instanceof Heli && a.alive && !a.dying && a.ownerCid===cid).length>=this.supportLimit(id);
    const limit=this.supportLimit(id);
    if(!limit)return false;
    if(id==='uav')return this.uavFlights.length>=limit;
    const Type=id==='wp'?Phosphorus:Comet;
    return this.active.filter(a=>a.alive && a instanceof Type).length>=limit;
  }
  supportDenied(id) {
    const n=this.supportLimit(id), en=this.game.settings.language==='en';
    if(id==='heli'){this.game.hud.popup(en?'Your helicopters: 3/3 · no charge':'个人武装直升机已满 3/3 · 未扣分','#ffa973');return false;}
    this.game.hud.popup(en?`Support full (${n}/${n}) · no charge`:`${KILLSTREAKS.find(d=>d.id===id).name} 全场已满 ${n}/${n} · 未扣分`,'#ffa973');
    return false;
  }
  launchUav(team,duration) {
    this.uavFlights.push(duration);
    this.uav[team]=Math.max(this.uav[team]||0,duration);
  }
  paySupport(id,cost) {
    this.spent+=cost;
    this.supportUses[id]=(this.supportUses[id]||0)+1;
  }
  chargeStreak() { this.updateStreakHUD(); }
  updateStreakHUD() {
    const pl = this.game.player;
    this.lastSupportScore = pl.stats.score;
    this.streakState.forEach((s,i)=>{
      s.cost = supportCost(this.streakDefs[i],pl.hasPerk('hardline'))*(1+(this.supportUses[s.id]||0)/4);
      s.ready = this.balance() >= s.cost && (s.id !== 'clear' || !!this.game.world.storm);
    });
    this.game.hud.streaks(this.streakState.slice(0,3), this.balance());
  }
  supportOptions() {
    this.updateStreakHUD();
    return this.streakDefs.map((d,i)=>{
      const s = this.streakState[i];
      return [d.id, d.name+' · '+(d.id==='clear' && !this.game.world.storm ? '雪地' : s.cost), d.icon, s.ready?'#dcff75':'#acb5bf'];
    });
  }
  feed(title,detail,side) {
    if (this.over || !this.bulletins) return;
    const line=document.createElement('div'), badge=document.createElement('b');
    line.className=side; badge.textContent=title;
    line.append(badge,document.createTextNode(detail)); this.bulletins.append(line);
    while(this.bulletins.childElementCount>4) this.bulletins.firstChild.remove();
    line.addEventListener('animationend',()=>line.remove(),{once:true});
  }
  notice(id,team,ai=false) {
    const def=KILLSTREAKS.find(d=>d.id===id);
    if(!def || this.over)return;
    const side=this.ffa ? (ai?'AI 玩家':'人类玩家') : `${team} 阵营`;
    this.feed(side,`已调用 ${def.name}`,this.ffa?'neutral':team===this.game.player.team?'friend':'foe');
  }
  broadcastSupport(id,actor) {
    this.notice(id,actor.team,actor!==this.game.player);
    this.net?.bc({e:'notice',id,botCid:actor.netCid??null});
  }
  updateSupport(dt) {
    for(let i=this.uavFlights.length-1;i>=0;i--)if((this.uavFlights[i]-=dt)<=0)this.uavFlights.splice(i,1);
    let left=Infinity;
    this.game.grade.uniforms.wp.value=0;
    for (const a of this.active) {
      a.update(dt);
      if(a instanceof Comet && a.alive && a.age<30)left=Math.min(left,Math.ceil(30-a.age));
    }
    this.active=this.active.filter(a=>a.alive);
    if(left!==this.lastClock) {
      this.countdown.hidden=!Number.isFinite(left);
      if(Number.isFinite(left))this.countdown.textContent='制导导弹  /  T−'+String(left).padStart(2,'0')+' s';
      this.lastClock=left;
    }
  }
  botStreak(bot) {
    if (this.over || bot.difficulty < 3 || Math.random() > 0.42 || this.game.time < (bot.supportAfter || 0)) return;
    const bank = bot.score - (bot.supportSpent || 0);
    const uses=bot.supportUses??=Object.create(null);
    const uav = supportCost(KILLSTREAKS.find(d=>d.id==='uav'))*(1+(uses.uav||0)/4);
    const cluster = supportCost(KILLSTREAKS.find(d=>d.id==='cluster'))*(1+(uses.cluster||0)/4);
    if (bank < Math.min(uav,cluster)) return;
    const targets = this.enemiesOf(bot.team).filter(e=>e.revealT>0 || e===bot.target&&bot.targetVisible || this.uavActive(bot.team)&&!e.hasPerk?.('ghost'));
    const strike = targets.length>0 && bank >= cluster && (bank < uav || Math.random() < 0.6);
    if(!strike && bank<uav)return;
    if (strike) {
      const pos = pick(targets).pos.clone();
      const angle = rand(0,Math.PI*2);
      this.clusterStrike(pos,bot,angle); this.net?.bc({e:'cluster',p:pos.toArray(),a:angle});
    } else {
      if(this.supportFull('uav'))return;
      this.launchUav(bot.team,25); this.net?.bc({e:'uav',t:bot.team,d:25});
    }
    const id=strike?'cluster':'uav';uses[id]=(uses[id]||0)+1;
    bot.supportSpent=(bot.supportSpent || 0)+(strike ? cluster : uav);
    this.broadcastSupport(strike ? 'cluster' : 'uav',bot);
    bot.supportAfter=this.game.time+30;
  }
  useStreak(i,point=null) {
    const game=this.game, pl=game.player, def=this.streakDefs[i];
    if (!def || !pl.alive || this.over) return false;
    this.updateStreakHUD();
    const s=this.streakState[i], team=pl.team, id=s.id;
    if (!s.ready) { game.hud.popup(id==='clear' && !game.world.storm ? '仅暴雪地图可用' : '积分不足','#ffa973'); return false; }
    if(this.supportFull(id))return this.supportDenied(id);
    const radius=zoneRadius(id,game.world);
    if (!point && radius) {
      game.openTacMap({index:i,id,name:def.name,radius}); return false;
    }
    if(this.supportLimit(id) && this.isNet && this.hostCid!=null && !this.isHost){
      if(this.supportRequest)return false;
      const seq=this.supportSeq=(this.supportSeq||0)+1;
      this.supportRequest={seq,id,cost:s.cost,at:performance.now()};
      this.net.dm(this.hostCid,{e:'supportAsk',seq,id,p:point?.toArray()});
      this.updateStreakHUD();return true;
    }
    switch (id) {
      case 'cluster': {
        const a=pl.yaw+Math.PI/2;
        this.clusterStrike(point,pl,a); this.net?.bc({e:'cluster',p:point.toArray(),a}); break;
      }
      case 'veil': case 'comet': case 'wp':
        this.areaEffect(id,point,pl,false); this.net?.bc({e:'area',kind:id,p:point.toArray()}); break;
      case 'sentry':
        if (game.world.solidAt(point.x,point.y+0.7,point.z,0.45)) return false;
        this.active.push(new Sentry(game,point,pl)); this.net?.bc({e:'sentry',p:point.toArray(),y:pl.yaw}); break;
      case 'clear': this.clearUntil=Math.max(game.time,this.clearUntil||0)+35; break;
      case 'uav': this.launchUav(team,30); this.net?.bc({e:'uav',t:team,d:30}); break;
      case 'heli': {
        this.airSeq=this.supportSeq=(this.supportSeq||0)+1;
        this.spawnHeli(team,pl,`${this.myCid}:${this.airSeq}`);
        this.net?.bc({e:'heli',seq:this.airSeq}); break;
      }
      default: return false;
    }
    this.broadcastSupport(id,pl);
    const paid=s.cost; this.paySupport(id,paid); this.updateStreakHUD(); game.hud.popup(`${def.name}  −${paid} 积分`, '#d4f24a'); return true;
  }
  areaEffect(kind,pos,owner,remote) {
    const game=this.game, w=game.world;
    if (kind==='veil') {
      // 中心 + 两圈错位落点，沿用普通烟雾弹的落地判定和遮蔽逻辑。
      const radius=zoneRadius(kind,w);
      for (const [n,r,offset] of [[1,0,0],[6,radius*.37,0],[12,radius*.73,Math.PI/12]]) {
        for (let i=0;i<n;i++) {
          const start=dropPoint(w,pos,i*Math.PI*2/n+offset,r);
          start.y+=1.3;
          game.projectiles.push(new Projectile(game,'smoke',start,new THREE.Vector3(0,-1,0),owner,1,{netVis:remote,zoneSize:radius*.29}));
        }
      }
      return;
    }
    if (kind==='comet') this.active.push(new Comet(this,pos,owner,remote));
    if (kind==='wp') this.active.push(new Phosphorus(this,pos,owner,remote));
  }
  spawnHeli(team, owner, airId) { this.active.push(new Heli(this.game, team, owner,{airId,ownerCid:this.myCid})); }
  clusterStrike(pos, owner, ang, remote=false) {
    const game = this.game, radius=zoneRadius('cluster',game.world);
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    game.audio.whoosh(pos);
    setTimeout(() => {
      if (game.mode !== this || this.over) return;
      for (let i = 0; i < 9; i++) {
        const p=pos.clone().addScaledVector(dir,(i-4)*radius*.16);
        const offset=radius*.08*Math.sin(i*2.4);p.x-=dir.z*offset;p.z+=dir.x*offset;
        p.y=game.world.groundHeight(p.x,p.z,150,.1);
        const start=p.clone().addScaledVector(dir,-radius*.2);start.y+=45;
        const v = p.clone().sub(start); const T = 1.6;
        const vel = new THREE.Vector3(v.x / T, (v.y + 0.5 * 12 * T * T) / T, v.z / T);
        setTimeout(() => { if (game.mode === this && !this.over) game.projectiles.push(new Projectile(game, 'bomb', start, vel, owner, 10,{netVis:remote,zoneSize:radius*.35})); }, i * 110);
      }
    }, 1400);
  }

  // ---------- 更新 ----------
  update(dt, inp) {
    const game = this.game, pl = game.player;
    if (this.over) { return; }
    this.timeLeft -= dt;
    // 复活
    for (let i = this.respawns.length - 1; i >= 0; i--) {
      const r = this.respawns[i];
      r.t -= dt;
      if (r.e.isPlayer) {
        if (inp?.deployPressed) {
          if (game.tacOpen) game.closeTacMap(false);
          const sp = this.respawnPoint(pl.team);
          if (this.nextLoadout) { pl.equip(this.nextLoadout); this.nextLoadout = null; this.updateStreakHUD(); }
          pl.respawn(sp.pos, sp.yaw);
          game.dead = false;
          document.getElementById('deathScreen').classList.add('hidden');
          game.menu.hideClassSelect();
          this.respawns.splice(i, 1);
          game.lock();
        }
      } else if (r.t <= 0) {
        const sp = this.spawnPoint(r.e.team,r.e.stats?.type==='sniper');
        r.e.respawn(sp.pos, sp.yaw);
        this.respawns.splice(i, 1);
      }
    }
    // 占领
    if (this.flags) {
      for (const f of this.flags) {
        const cnt = {};
        for (const e of game.entities) {
          if (!e.alive || !e.pos || e.targetable === false || e.isTurret) continue;
          if (Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z) < 4.5 && Math.abs(e.pos.y - f.pos.y) < 3) cnt[e.team] = (cnt[e.team] || 0) + 1;
        }
        const teams = Object.keys(cnt);
        if (teams.length === 1 && teams[0] !== f.owner) {
          const t = teams[0];
          if (f.capTeam !== t) { f.capTeam = t; f.prog = 0; }
          f.prog += dt * (0.18 + 0.07 * Math.min(3, cnt[t]));
          if (pl.alive && t === pl.team && Math.hypot(pl.pos.x - f.pos.x, pl.pos.z - f.pos.z) < 4.5 && Math.abs(pl.pos.y-f.pos.y)<3) game.hud.progress(f.prog);
          if (f.prog >= 1) {
            f.owner = t; f.prog = 0; f.capTeam = null;
            const mine = t === pl.team;
            game.hud.announce(`${mine ? '已占领' : '失去'} ${f.name} 点`, '', 2);
            game.audio.say(mine ? `已占领${f.name}点` : `${f.name}点已失守`);
            if (mine && pl.alive && Math.hypot(pl.pos.x - f.pos.x, pl.pos.z - f.pos.z) < 4.5 && Math.abs(pl.pos.y-f.pos.y)<3) { pl.stats.score += 200; pl.stats.captures++; game.hud.popup('+200 占领', '', true); }
            for (const b of game.bots) if (b.team === t && b.alive && Math.hypot(b.pos.x - f.pos.x, b.pos.z - f.pos.z) < 4.5 && Math.abs(b.pos.y-f.pos.y)<3) { b.score += 200; b.captures++; }
            game.hud.progress(null);
          }
        } else if (teams.length !== 1) {
          if (f.capTeam && teams.length === 0) f.prog = Math.max(0, f.prog - dt * 0.1);
          if (pl.alive && Math.hypot(pl.pos.x - f.pos.x, pl.pos.z - f.pos.z) < 4.5 && Math.abs(pl.pos.y-f.pos.y)<3 && teams.length > 1) game.hud.progress(f.prog);
        } else if (f.owner === teams[0] && pl.alive && Math.hypot(pl.pos.x - f.pos.x, pl.pos.z - f.pos.z) < 4.5 && Math.abs(pl.pos.y-f.pos.y)<3) game.hud.progress(null);
        if (pl.alive && Math.hypot(pl.pos.x - f.pos.x, pl.pos.z - f.pos.z) >= 4.5 && this.nearFlag === f) game.hud.progress(null);
        if (pl.alive && Math.hypot(pl.pos.x - f.pos.x, pl.pos.z - f.pos.z) < 4.5 && Math.abs(pl.pos.y-f.pos.y)<3) this.nearFlag = f; else if (this.nearFlag === f) this.nearFlag = null;
        const col = f.owner === pl.team ? 0x4fb4ff : f.owner ? 0xff4a3d : 0xffffff;
        f.mesh.userData.ring.material.color.setHex(col);
        f.mesh.userData.cloth.material.color.setHex(col); f.mesh.userData.cloth.material.emissive.setHex(col);
        f.mesh.userData.cloth.rotation.y = Math.sin(game.time * 2 + f.pos.x) * 0.3;
        if (f.owner) this.scores[f.owner === pl.team ? 'A' : 'B'] += dt * 0.6;
      }
    }
    // UAV
    for (const t in this.uav) {
      this.uav[t] -= dt;
    }

    // 连杀奖励
    this.stations.update(dt);
    this.updateSupport(dt);
    if (pl.alive && inp.streak >= 0) this.useStreak(inp.streak);
    if (pl.stats.score !== this.lastSupportScore) this.updateStreakHUD();
    // HUD
    this.hudScore();
    const markers = [];
    if (this.flags) for (const f of this.flags) markers.push({ id: 'f' + f.name, pos: f.pos.clone().setY(f.mesh.position.y + 3.6), label: f.name, cls: 'flag ' + (f.owner === pl.team ? 'ally' : f.owner ? 'enemy' : 'neutral') });
    game.hud.setMarkers(markers);
    // 结束
    if (this.timeLeft <= 0) {
      if (this.ffa) { const all = this.ranking(); this.end(all[0].e); }
      else this.end(this.scores.A > this.scores.B ? 'A' : this.scores.B > this.scores.A ? 'B' : 'draw');
    }
  }
  get interactPrompt() { return !!this.game.player?.mounted; }
  teamPoint(team){
    if(this.teamScores){
      if(this.teamScores.has(team))this.teamScores.set(team,this.teamScores.get(team)+1);
    }else this.scores[team===this.game.player.team?'A':'B']++;
  }
  teamWinner(){
    let high=-1,winner='draw';
    for(const [team,n]of this.teamScores)if(n>high){high=n;winner=team;}else if(n===high)winner='draw';
    return winner;
  }
  hudScore() {
    const game = this.game, pl = game.player;
    const t = fmtTime(this.timeLeft);
    if(this.teamScores){
      const rows=Array.from(this.teamScores,([k,v],i)=>({k,v,i})).sort((a,b)=>b.v-a.v);
      const visible=rows.filter((r,i)=>i<3||r.k===pl.team);
      return game.hud.scorebar(`<div class="sb-time">${t}</div>`+visible.map(r=>`<div class="sb-team ${r.k===pl.team?'a':'b'}">${r.i+1}队 ${r.v}</div>`).join(''));
    }
    let html;
    if (this.ffa) {
      // 自由混战：没有队伍。顶部条只显示「每位真人一条 + 所有 AI 合计一条」，
      // 否则六七个 AI 会把比分条撑成两行、挡视线。完整名单在记分板（Tab）里看。
      const all = this.ranking();
      const humans = all.filter(x => isHumanE(x.e));
      const ai = all.filter(x => !isHumanE(x.e));
      const aiKills = ai.reduce((s, x) => s + x.k, 0);
      const place = humans.findIndex(x => x.e.isPlayer) + 1;
      const bar = x => `<div class="sb-p${x.e.isPlayer ? ' me' : ''}" style="--pc:hsl(${hueOf(x.e.name)} 82% 62%)"><span class="nm">${escName(x.e.name)}</span><b>${x.k}</b></div>`;
      const aiBar = ai.length ? `<div class="sb-p ai" title="共 ${ai.length} 个 AI"><span class="nm">AI ×${ai.length}</span><b>${aiKills}</b></div>` : '';
      html = `<div class="sb-ffa">${humans.map(bar).join('')}${aiBar}</div>
        <div class="sb-time">${t}<br><small style="font-size:11px;color:#aaa">第 ${place} 名 / ${humans.length} 人</small></div>`;
    } else {
      let flags = '';
      if (this.flags) flags = `<div class="sb-flags">${this.flags.map(f => `<div class="sb-flag ${f.owner === pl.team ? 'A' : f.owner ? 'B' : ''}">${f.name}</div>`).join('')}</div>`;
      html = `<div class="sb-team a">${Math.floor(this.scores.A)}</div>${flags}<div class="sb-time">${t}</div><div class="sb-team b">${Math.floor(this.scores.B)}</div>`;
    }
    game.hud.scorebar(html);
  }
  ranking() {
    const game = this.game, pl = game.player;
    const list = [{ e: pl, k: pl.stats.kills, d: pl.stats.deaths, s: pl.stats.score }];
    for (const b of game.bots) list.push({ e: b, k: b.kills, d: b.deaths, s: b.score });
    return list.sort((a, b) => b.k - a.k || b.s - a.s);
  }
  scoreboardHTML() {
    const game = this.game, pl = game.player;
    const row = (x, i) => `<tr class="${x.e.isPlayer ? 'me' : ''} ${x.e.alive ? '' : 'dead'}"><td>${i + 1}. ${escName(x.e.name)}</td><td>${x.s}</td><td>${x.k}</td><td>${x.d}</td><td>${x.e.isPlayer ? pl.stats.assists : '-'}</td></tr>`;
    const head = (t, cls) => `<table class="sbt ${cls}"><tr><th>${t}</th><th>得分</th><th>击杀</th><th>死亡</th><th>助攻</th></tr>`;
    const all = this.ranking();
    if(this.teamScores)return Array.from(this.teamScores,([k,n],i)=>head(squadName(i)+' · '+n,k===pl.team?'A':'B')+all.filter(x=>x.e.team===k).map(row).join('')+'</table>').join('');
    if (this.ffa) return head('自由混战', 'A') + all.map(row).join('') + '</table>';
    const A = all.filter(x => x.e.team === pl.team), B = all.filter(x => x.e.team !== pl.team);
    return head(`联合特遣队 · ${Math.floor(this.scores.A)}`, 'A') + A.map(row).join('') + '</table>' + head(`敌方部队 · ${Math.floor(this.scores.B)}`, 'B') + B.map(row).join('') + '</table>';
  }
  minimapMarkers() { return []; }
  end(winner) {
    if (this.over) return;
    this.over = true;
    for(const fx of this.active) if(fx instanceof Comet || fx instanceof Phosphorus) fx.dispose();
    this.game.grade.uniforms.wp.value=0;
    this.countdown.hidden=true; this.bulletins.replaceChildren();
    if(this.game.tacOpen) this.game.closeTacMap(false);
    const game = this.game, pl = game.player;
    game.ending = true;
    let win;
    if (this.ffa) win = winner === pl ? 'win' : 'lose';
    else win = winner === 'draw' ? 'draw' : winner === pl.team ? 'win' : 'lose';
    const r = this.ranking();
    const place = r.findIndex(x => x.e.isPlayer) + 1;
    const xp = Math.max(0,pl.stats.score-(this.manualScore||0)) + (win === 'win' ? 500 : 150);
    game.profile.xp += xp; game.saveProfile();
    game.audio.say(win === 'win' ? '胜利' : win === 'draw' ? '平局' : '失败');
    game.hud.announce(win === 'win' ? '胜利' : win === 'draw' ? '平局' : '失败', '', 3);
    setTimeout(() => {
      // The room can dissolve or restart during the victory announcement.
      if (game.mode !== this || game.state !== 'play') return;
      if (document.pointerLockElement) document.exitPointerLock();
      game.menu.showResults({
        win, title: win === 'win' ? '胜利' : win === 'draw' ? '平局' : '失败',
        sub: this.teamScores?Array.from(this.teamScores.values()).join(' : '):this.ffa ? `第 ${place} 名` : `${Math.floor(this.scores.A)} : ${Math.floor(this.scores.B)}`,
        stats: [['得分', pl.stats.score], ['击杀', pl.stats.kills], ['死亡', pl.stats.deaths], ['K/D', (pl.stats.kills / Math.max(1, pl.stats.deaths)).toFixed(2)], ['命中率', Math.round(pl.stats.hits / Math.max(1, pl.stats.shots) * 100) + '%'], ['经验值', '+' + xp]],
        board: this.scoreboardHTML(), again: () => this.again ? this.again() : game.startGame(this.cfg.kind || 'mp', this.cfg), noAgain: this.noAgain,
      });
    }, 2500);
  }
  dispose() {
    this.countdown?.remove(); this.bulletins?.remove();
    this.stations?.dispose();
    for (const a of this.active) a.dispose && a.dispose();
    this.game.grade.uniforms.wp.value=0;
    this.game.hud.progress(null);
  }
}

// ---------- 哨戒机枪 ----------
export class Sentry {
  constructor(game, pos, owner, opts = {}) {
    this.game = game; this.owner = owner; this.team = owner.team; this.name = '哨戒机枪'; this.isTurret = true;
    this.noFire = !!opts.noFire;
    this.pos = pos.clone(); this.pos.y = game.world.groundHeight(pos.x, pos.z, pos.y + 0.5, 0.3);
    this.hp = 300; this.alive = true; this.t = 60; this.yaw = owner.yaw; this.fireT = 0; this.target = null; this.scanT = 0;
    this.stats = { dmgNear: 20, dmgFar: 16, rangeNear: 20, rangeFar: 50, headMul: 1.2, name: '哨戒机枪' };
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), mat('darkMetal')); const a = i / 3 * Math.PI * 2; l.position.set(Math.cos(a) * 0.3, 0.45, Math.sin(a) * 0.3); l.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(l); }
    const head = new THREE.Group(); head.position.y = 0.95; g.add(head);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.5), mat('gunGreen')));
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8).rotateX(Math.PI / 2), mat('gunMetal')); b.position.set(0, 0.02, -0.55); head.add(b);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.25), mat('gunGreen')); box.position.set(0.25, -0.05, 0); head.add(box);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: owner.isPlayer ? new THREE.Color(0.3, 1.5, 3) : new THREE.Color(3, 0.3, 0.3) })); lamp.position.set(0, 0.17, 0.1); head.add(lamp);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.02, -0.92); head.add(this.muzzle);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.position.copy(this.pos); game.scene.add(g);
    this.mesh = g; this.head = head;
    game.entities.push(this);
  }
  eyePos(o) { return o.set(this.pos.x, this.pos.y + 1.0, this.pos.z); }
  chestPos(o) { return o.set(this.pos.x, this.pos.y + 0.8, this.pos.z); }
  hitTest(o, d, maxT) {
    if (!this.alive) return null;
    const b = { x0: this.pos.x - 0.3, x1: this.pos.x + 0.3, y0: this.pos.y, y1: this.pos.y + 1.15, z0: this.pos.z - 0.3, z1: this.pos.z + 0.3 };
    const t = rayAABB(o.x, o.y, o.z, d.x, d.y, d.z, b, maxT);
    return t >= 0 ? { t, part: 'body' } : null;
  }
  takeDamage(d, info) {
    if (!this.alive) return false;
    const dmg = info.explosive ? d * 2 : d * 0.5;
    this.hp -= dmg;
    if (this.game.damageNumber) this.game.damageNumber(this, dmg, info, this.hp <= 0);
    if (this.hp <= 0) { this.destroy(); if (info.attacker && info.attacker.isPlayer) this.game.hud.popup('摧毁哨戒机枪 +100', '', true); return true; }
    return false;
  }
  destroy() {
    this.alive = false;
    this.game.effects.explosion(this.pos.clone().setY(this.pos.y + 0.8), 0.6); this.game.audio.explosion(this.pos, 0.5);
    this.dispose();
  }
  dispose() { this.game.scene.remove(this.mesh); this.game.entities = this.game.entities.filter(e => e !== this); }
  update(dt) {
    const game = this.game;
    this.t -= dt;
    if (this.t <= 0) { this.alive = false; this.dispose(); return; }
    this.fireT -= dt; this.scanT -= dt;
    const eye = this.eyePos(new THREE.Vector3());
    if (this.scanT <= 0 && !this.noFire) {
      this.scanT = 0.25; this.target = null;
      let bd = 45;
      for (const e of game.entities) {
        if (!e.alive || e.team === this.team || !e.chestPos || e.isTurret || e.isAir) continue;
        const c = e.chestPos(new THREE.Vector3());
        const d = c.distanceTo(eye);
        if (d > bd) continue;
        if (e.isPlayer && e.hasPerk('coldblooded')) continue;
        if (game.world.lineBlocked(eye, c)) continue;
        bd = d; this.target = e;
      }
    }
    if (this.target && this.target.alive) {
      const c = this.target.chestPos(new THREE.Vector3());
      const want = Math.atan2(-(c.x - eye.x), -(c.z - eye.z));
      let da = want - this.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      this.yaw += clamp(da, -5 * dt, 5 * dt);
      if (!this.noFire && Math.abs(da) < 0.15 && this.fireT <= 0) {
        this.fireT = 0.1;
        const dir = spreadDir(c.sub(eye).normalize(), 2.2 * DEG, new THREE.Vector3());
        const r = fireHitscan(game, this.owner.alive !== undefined ? this.owner : this, eye, dir, this.stats, '哨戒机枪');
        const m = this.muzzle.getWorldPosition(new THREE.Vector3());
        game.effects.tracer(m, r.point, [2, 1.4, 0.6]); game.effects.muzzle(m, dir, 0.7, false);
        game.audio.shot('turret', this.pos);
        if (r.ent && this.owner.isPlayer) { game.hud.hitmarker(r.killed); }
      }
    } else this.yaw += dt * 0.6;
    this.head.rotation.y = this.yaw;
  }
}

// 射线与球求交（命中判定用；返回最近的正向 t，未命中返回 -1）
function raySphere(o, d, cx, cy, cz, r) {
  const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const c = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const sq = Math.sqrt(disc);
  if (-b - sq >= 0) return -b - sq;
  return -b + sq >= 0 ? 0 : -1;
}

// ---------- 武装直升机 ----------
export class Heli {
  constructor(game, team, owner, opts = {}) {
    this.airId=opts.airId;this.ownerCid=opts.ownerCid;
    this.game = game; this.team = team; this.owner = owner; this.alive = true;
    this.name = '武装直升机';
    this.noFire = !!opts.noFire;
    this.t = opts.duration || 45; this.ang = Math.random() * 6; this.fireT = 0; this.target = null; this.scanT = 0;
    this.radius = Math.min(28, game.world.half * 0.55); this.height = opts.height || game.world.def?.flightHeight || 24;
    this.stats = { dmgNear: 26, dmgFar: 22, rangeNear: 30, rangeFar: 80, headMul: 1.2, name: '武装直升机' };
    // 可被击落：480 结构值 · 轻武器伤害 ×0.6（约一个步枪弹匣）· 爆炸伤害 ×2（两发 RPG）
    this.maxHp = this.hp = opts.hp || 480;
    this.dying = false; this.spin = 0; this.fallV = 0; this.smokeT = 0;
    this.isAir = true;          // 空中单位：地面 AI / 哨戒机枪不会当普通敌兵去追
    this.targetable = false;    // 也不参与据点占领、连杀自动锁定等地面逻辑
    this.noBlood = true;        // 命中出火花而不是血
    this.mesh = buildHeli(team === game.player.team ? 0x3a4a3a : 0x2a2a2a);
    this.rotor = this.mesh.userData.rotor; this.tail = this.mesh.userData.tail;
    game.scene.add(this.mesh);
    // 进场起点就先把位置算好，否则第一帧前射线/爆炸会拿 (0,0,0) 当机体中心
    this.pos = new THREE.Vector3(Math.cos(this.ang) * (this.radius + 120), this.height + 20, Math.sin(this.ang) * (this.radius + 120));
    this.mesh.position.copy(this.pos);
    game.entities.push(this);   // 进入命中列表：子弹 / 火箭才打得到它
    this.enter = 1;
    game.audio.loop('heli' + this.ang, 'rotor', 0.0);
    this.loopName = 'heli' + this.ang;
  }
  // Cheap enclosing sphere first; only nearby shots test the posed model.
  hitTest(o,d,maxT) {
    if(!this.alive || this.dying)return null;
    const p=this.pos, near=raySphere(o,d,p.x,p.y,p.z,8.5);
    if(near<0 || near>maxT)return null;
    this.mesh.updateWorldMatrix(true,true);
    const ray=this.hitRay??=new THREE.Raycaster();
    ray.set(o,d);ray.far=maxT;
    const hit=ray.intersectObject(this.mesh,true)[0];
    return hit && hit.distance<maxT ? {t:hit.distance,part:hit.object.userData.hub?'head':'body'} : null;
  }
  chestPos(o) { return o.set(this.pos.x, this.pos.y, this.pos.z); }
  takeDamage(d, info = {}) {
    if (!this.alive || this.dying) return false;
    // 装甲目标：步枪/冲锋枪几乎打不动，轻机枪、狙击枪和爆炸物才见效；旋翼毂（要害）任何武器都能打
    let mul;
    if (info.explosive) mul = /Stinger/.test(info.weapon||'') ? 3.6 : /RPG|火箭|炸/.test(info.weapon || '') ? 2.8 : 1.6;
    else if (info.wtype === 'lmg') mul = 1.35;
    else if (info.wtype === 'sniper') mul = 0.9;
    else mul = 0.18;
    if (info.head) mul = Math.max(mul, info.explosive ? 3.2 : 3.2);
    const dmg = d * mul;
    this.hp -= dmg;
    if (this.game.damageNumber) this.game.damageNumber(this, dmg, info, this.hp <= 0);
    if (this.hp <= 0) { this.shootDown(info.attacker); return true; }
    return false;
  }
  // 被击落：先失控坠落，落地再炸一次（remote = 联机远端广播来的，不重复结算奖励）
  shootDown(attacker, remote) {
    if (!this.alive || this.dying) return;
    const game = this.game;
    this.dying = true; this.hp = 0; this.target = null;
    this.fallV = 3.5; this.spin = 0.05;
    game.effects.explosion(this.pos.clone(), 1.1);
    game.audio.explosion(this.pos, 1.0);
    if (!remote && attacker && attacker.isPlayer && attacker.stats) {
      attacker.stats.score += 200;
      game.hud.popup('击落武装直升机 +200', '#ffd166', true);
    }
    const mine = game.player && this.team === game.player.team;
    // Group simultaneous losses, never suppress individual damage, rewards or sync.
    if (!game.mode || game.time-(game.mode.lastAirAlert??-Infinity)>=4) {
      if(game.mode)game.mode.lastAirAlert=game.time;
      game.hud.announce('武装直升机被击落', mine ? '我方载具损失' : '空中威胁已解除', 3);
      game.audio.say('直升机被击落');
    }
    if (!remote && game.mode && game.mode.onHeliDown) game.mode.onHeliDown(this);
  }
  // 掉血后拖黑烟：让地面上的人看得出它快被打下来了
  smoke(dt) {
    this.smokeT -= dt;
    if (this.smokeT > 0) return;
    const hurt = 1 - this.hp / Math.max(1, this.maxHp);
    this.smokeT = Math.max(0.03, 0.1 - 0.06 * hurt);
    const fx = this.game.effects, p = this.pos;
    fx.smoke.emit({ x: p.x + rand(-0.6, 0.6), y: p.y + rand(-0.2, 0.6), z: p.z + rand(-0.6, 0.6), vx: rand(-1, 1), vy: rand(0.6, 1.8), vz: rand(-1, 1), drag: 1.2, life: 1.3, s0: 0.3, s1: 1.7, c0: [0.16, 0.16, 0.18], a0: 0.45 });
    if (hurt > 0.55 && Math.random() < 0.5) fx.add.emit({ x: p.x + rand(-0.4, 0.4), y: p.y + rand(-0.3, 0.4), z: p.z + rand(-0.4, 0.4), vx: rand(-0.5, 0.5), vy: rand(0.5, 1.5), vz: rand(-0.5, 0.5), drag: 1.4, life: 0.35, s0: 0.5, s1: 0.9, c0: [4, 1.6, 0.4], a0: 0.9 });
  }
  fall(dt) {
    const game = this.game;
    this.fallV -= 11 * dt;
    this.pos.y += this.fallV * dt;
    this.spin = Math.min(1.35, this.spin + dt * 1.8);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(-0.15 + this.spin * 0.3, this.mesh.rotation.y + dt * 1.4, this.spin);
    this.rotor.rotation.y += dt * 4; this.tail.rotation.x += dt * 2;
    this.smokeT = 0; this.smoke(dt);
    game.audio.setLoopVol(this.loopName, 0.35);
    const gh = game.world.groundHeight(this.pos.x, this.pos.z, this.pos.y + 3, 0.4);
    if (this.pos.y <= gh + 1.4) { this.pos.y = gh + 1.4; this.crash(); }
  }
  crash() {
    const game = this.game;
    this.alive = false;
    game.effects.explosion(this.pos.clone(), 1.9);
    game.audio.explosion(this.pos, 1.6);
    game.effects.addFireSource(this.pos.clone().setY(this.pos.y - 1), 1.5, 12);
    if (game.player && game.player.alive) game.player.shake(0.8);
    this.dispose();
  }
  update(dt) {
    const game = this.game;
    if (this.dying) { this.fall(dt); return; }
    this.t -= dt;
    if (this.t <= 0) { this.alive = false; this.dispose(); return; }
    if (this.hp < this.maxHp * 0.7) this.smoke(dt);
    this.ang += dt * 0.18;
    this.enter = Math.max(0, this.enter - dt * 0.3);
    const r = this.radius + this.enter * 120;
    this.pos.set(Math.cos(this.ang) * r, this.height + this.enter * 20, Math.sin(this.ang) * r);
    this.mesh.position.copy(this.pos);
    this.rotor.rotation.y += dt * 30; this.tail.rotation.x += dt * 40;
    const d = game.player ? this.pos.distanceTo(game.camera.position) : 100;
    game.audio.setLoopVol(this.loopName, clamp(0.5 - d / 150, 0.02, 0.5));
    this.scanT -= dt; this.fireT -= dt;
    if (this.scanT <= 0 && !this.noFire) {
      this.scanT = 0.5; this.target = null; let bd = 90;
      for (const e of game.entities) {
        if (!e.alive || e.team === this.team || !e.chestPos || e.isAir) continue;
        if (e.isPlayer && e.hasPerk('coldblooded')) continue;
        const c = e.chestPos(new THREE.Vector3());
        const dd = c.distanceTo(this.pos);
        if (dd > bd || game.world.lineBlocked(this.pos, c)) continue;
        bd = dd; this.target = e;
      }
    }
    let look = this.ang + Math.PI;
    if (this.target && this.target.alive && !this.noFire) {
      const c = this.target.chestPos(new THREE.Vector3());
      look = Math.atan2(-(c.x - this.pos.x), -(c.z - this.pos.z));
      if (this.fireT <= 0 && this.enter <= 0) {
        this.fireT = 0.09;
        const dir = spreadDir(c.clone().sub(this.pos).normalize(), 2.6 * DEG, new THREE.Vector3());
        const shooter = { team: this.team, isPlayer: false, name: '武装直升机', kills: undefined, alive: true };
        const res = fireHitscan(game, this.owner && this.owner.isPlayer ? this.owner : shooter, this.pos.clone().add(new THREE.Vector3(0, -1, 0)), dir, this.stats, '武装直升机');
        game.effects.tracer(this.pos.clone().add(new THREE.Vector3(0, -1.2, 0)), res.point, [2, 1.3, 0.5]);
        game.audio.shot('turret', this.pos);
        if (res.ent && this.owner && this.owner.isPlayer) game.hud.hitmarker(res.killed);
      }
    } else look = this.ang + Math.PI;
    this.mesh.rotation.y = look;
    this.mesh.rotation.z = Math.sin(this.ang * 3) * 0.05;
    this.mesh.rotation.x = -0.1;
  }
  dispose() {
    if (this.gone) return;
    this.gone = true;
    this.game.scene.remove(this.mesh);
    this.game.audio.stopLoop(this.loopName);
    this.game.entities = this.game.entities.filter(e => e !== this);
  }
}

export function buildHeli(color = 0x3a4a3a) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.4 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 3.2, 6, 12).rotateX(Math.PI / 2), paint); g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), mat('windowDark')); nose.position.set(0, 0.2, -2.2); nose.scale.set(0.9, 0.8, 0.8); g.add(nose);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 5.5, 8).rotateX(Math.PI / 2), paint); boom.position.set(0, 0.4, 4.6); g.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 1), paint); fin.position.set(0, 1.1, 7.1); g.add(fin);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.6, 8), mat('darkMetal')); mast.userData.hub=true; mast.position.y = 1.5; g.add(mast);
  const rotor = new THREE.Group(); rotor.position.y = 1.8; g.add(rotor);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 7.5), mat('darkMetal')); b.rotation.y = i * Math.PI / 4 * 2 / 2 + i * Math.PI / 4; b.position.z = 0; rotor.add(b); }
  const tail = new THREE.Group(); tail.position.set(0.2, 1.2, 7.1); g.add(tail);
  for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.6, 0.15), mat('darkMetal')); b.rotation.x = i * Math.PI / 2; tail.add(b); }
  for (const x of [-0.9, 0.9]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3), mat('darkMetal')); s.position.set(x, -1.35, 0); g.add(s); const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), mat('darkMetal')); st.position.set(x, -1.15, 0); g.add(st); }
  for (const x of [-1.3, 1.3]) { const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.2, 8).rotateX(Math.PI / 2), mat('darkMetal')); pod.position.set(x, -0.3, -0.3); g.add(pod); }
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.3) })); light.position.set(0, -1.2, 0); g.add(light);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { rotor, tail };
  return g;
}
