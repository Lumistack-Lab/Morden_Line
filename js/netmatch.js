import {teamKey,chosen} from './squads.js';
import { canTeamPing } from './radarTeams.js';
import {reset as repairWorld} from './panels.js';
import {outfitKey} from './operators.js';
import {cabinState,observeCabin} from './skyLift.js';
import {stationRange} from './stations.js';
import {acoustics} from './devices.js';
import { Comms } from './comms.js';
// 局域网联机对局：继承 MPMatch，真人玩家互射
// 权威模型：每个客户端对自己玩家的位置/血量权威；伤害按「击中者上报 → 受害者本地结算」路由；
// 爆炸/投掷物只在发起端结算伤害，其余端只做表现。比分/计时/据点由本地事件流推导，双方一致。
import * as THREE from 'three';
import { MPMatch, Heli, Sentry } from './mp.js';
import { Player } from './player.js';
import { NetPlayer } from './netplayer.js';
import { MAPS } from './maps.js';
import { BOT_NAMES, WEAPONS } from './data.js';
import { Projectile } from './combat.js';
import { clamp } from './util.js';

const validMark = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
const escName = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const rp = v => Math.round(v * 100) / 100;

import {fallPacket} from './bodyPose.js';
export class NetMatch extends MPMatch {
  constructor(game, cfg) {
    cfg.kind = 'net';
    super(game, cfg);
    this.net = game.net;
    this.myCid = game.net.cid;
    this.roster = cfg.roster || [];
    this.isHost = game.net.isHost;
    this.players = new Map();   // cid -> NetPlayer
    // 自由混战 AI：房主运行真 Bot 并广播状态，其余端按 NetPlayer 镜像
    this.botCfg = cfg.bots || [];
    this.aiBots = [];           // [{c, bot}] 只有房主有
    this.hostCid = cfg.hostCid ?? null;
    this.sendT = 0; this.dropT = 0; this.stResetT = 0;
    const me = this.roster.find(r => r.c === this.myCid) || {};
    this.nameOf = me.n || game.net.name || '玩家';
  }
  get isNet() { return true; }
  teamOf(cid) { const r = this.roster.find(x => x.c === cid); return r ? r.t : ''; }
  styleOf(cid) { const r = this.roster.find(x => x.c === cid); return r ? r.s : 'ally'; }
  who(p) {
    if (!p) return null;
    if (p.c === this.myCid) return this.game.player;
    return this.aiBots.find(x=>x.c===p.c)?.bot || this.players.get(p.c) || { name: p.n || '?', team: p.t || 'B', pos: new THREE.Vector3() };
  }
  myMeta() { const pl = this.game.player; return { c: this.myCid, n: pl.name, t: pl.team }; }

  start() {
    const game = this.game, def = MAPS[this.cfg.map];
    const pteam = this.teamOf(this.myCid) || 'A';
    game.playerSleeve = def.styles[0] === 'snowA' ? 'fab_snowA' : 'fab_ally';
    const lo = this.buildLoadout(game.profile.classes[game.profile.selClass]);
    const sp = this.spawnPoint(pteam);
    const pl = game.player = new Player(game, { team: pteam, pos: sp.pos, yaw: sp.yaw, name: this.nameOf });
    pl.stats.name = this.nameOf;
    pl.equip(lo);
    game.entities.push(pl);
    this.setupSupport();
    if (this.type === 'dom') this.flags = def ? this.initFlags() : null;
    const mname = { tdm: '团队死斗', dom: '占领', ffa: '自由混战' }[this.type];
    game.hud.reset();
    game.hud.announce(mname, '\u5c40\u57df\u7f51 \u00b7 ' + def.name + ' \u00b7 \u5bf9\u5c40\u7ed3\u675f\u65f6\u95f4\u4ee5\u5012\u8ba1\u65f6\u4e3a\u51c6', 4);
    game.audio.say(mname + '，行动开始');
    this.updateStreakHUD();
    // 向别人通报自己的出生点，远端立即渲染
    this.net.bc({ e: 'spawn', p: [+sp.pos.x.toFixed(2), +sp.pos.y.toFixed(2), +sp.pos.z.toFixed(2)], y: +sp.yaw.toFixed(3) });
    // 绑定消息
    this.comms = new Comms(this);
    this.unsub = [];
    for (const k of ['p', 'supportAsk', 'supportReply', 'stationShot', 'notice', 'area', 'shot', 'nade', 'hit', 'kill', 'drop', 'spawn', 'uav', 'cluster', 'heli', 'helidown', 'sentry', 'tank','panel','repair', 'ping', 'end', 'err', 'lobby', 'closed'])
      this.unsub.push(this.net.on(k, m => this.handle(k, m)));
    // 房主生成自由混战 AI（真身），其余端等状态包建镜像
    if (this.isHost) this.takeBotControl();
  }
  takeBotControl() {
    for (const b of this.botCfg) {
      if (this.aiBots.some(a=>a.c===b.c)) continue;
      const old=this.players.get(b.c);
      if (old) {
        this.game.entities=this.game.entities.filter(e=>e!==old);
        this.game.bots=this.game.bots.filter(e=>e!==old);
        this.players.delete(b.c);old.dispose();
      }
      const bot=this.addBot(b.t,b.n,b.s,b.d,old?.weaponId);
      bot.netCid=b.c;
      if (old?.hasState) {
        bot.pos.copy(old.tPos);bot.model.root.position.copy(bot.pos);bot.yaw=old.tYaw;
        bot.kills=old.kills;bot.deaths=old.deaths;bot.score=old.score;bot.hp=old.hp;
        if (!old.alive) {
          bot.alive=false;bot.anim.dead=true;bot.deadTime=this.game.time;
          this.respawns.push({e:bot,t:4});
        }
      }
      this.aiBots.push({c:b.c,bot});
    }
    this.sendBotState();
  }
  initFlags() {
    // 与 MPMatch 一致：占用开始时由 update 计算
    const w = this.game.world;
    return w.flagPos.map((p, i) => ({ name: 'ABC'[i], pos: p.clone(), owner: null, prog: 0, capTeam: null, mesh: this.flagMesh(p) }));
  }

  dispose() {
    this.comms?.dispose();
    if (this.unsub) for (const u of this.unsub) u();
    this.unsub = null;
    // 这里不再下发 playing=false：重启对局时 dispose 紧跟在 start 之后，
    // 会把刚置为「进行中」的房间冲掉（房主在房间界面 / 结算界面重开都会踩到）
    super.dispose();
  }

  // ---------------- 网络事件调度 ----------------
  handle(kind, m) {
    const fn = this['on_' + kind];
    if (fn) fn.call(this, m);
  }
  on_lobby(m) {
    const game = this.game;
    // The relay elects a new host; update both simulation and damage routing.
    const next=m.players.find(p=>p.h)?.c;
    if (next!=null && next!==this.hostCid) {
      this.supportRequest=null;
      this.hostCid=next;this.isHost=next===this.myCid;
      if (this.isHost && !this.over) this.takeBotControl();
      else for (const b of this.botCfg) {
        const mirror=this.players.get(b.c);
        if (mirror) mirror.hitTo=next;
      }
    }
    const seen = this._seen || new Set();
    for (const p of m.players) {
      if (p.c !== this.myCid && !seen.has(p.c)) game.hud.popup(`${p.n} 加入了房间`, '#9cf');
    }
    // 移除已经离开房间的远端玩家
    for (const [cid, np] of this.players) {
      if (!this.botCfg.some(b=>b.c===cid) && !m.players.find(p => p.c === cid)) {
        game.bots = game.bots.filter(b => b !== np);
        game.entities = game.entities.filter(e => e !== np);
        np.dispose();
        this.players.delete(cid);
        game.hud.popup(`${np.name} 已离开对局`, '#aaa');
      }
    }
    this._seen = new Set(m.players.map(p => p.c));
  }
  on_err(m) { if (this.game.hud) this.game.hud.popup('联机错误：' + m, '#f66'); }
  on_closed() { if (!this.over && this.game.hud) this.game.hud.announce('连接已断开', '检查房主的服务器是否在运行', 4); }

  on_spawn(m) {
    const cid = m.s;
    if (cid === this.myCid) return;
    let np = this.players.get(cid);
    if (!np) { np = this.ensureNP(cid); if (!np) return; }
    np.tPos.set(m.p[0], m.p[1], m.p[2]);
    np.pos.set(m.p[0], m.p[1], m.p[2]);
    np.tYaw = m.y || 0; np.tPitch = 0;
    np.hasState = true; np.alive = true; np.revive();
    np.model.root.position.copy(np.pos);
  }
  ensureNP(cid) {
    const game = this.game;
    const roster = this.roster.find(r => r.c === cid);
    const bi = this.botCfg.findIndex(b => b.c === cid);
    if (!roster && bi < 0) return null;
    const info = roster || this.botCfg[bi];
    const isBot = !roster;
    const np = new NetPlayer(game, {
      cid, name: info.n || '玩家' + cid, team: info.t || 'B', style: (info.s || 'ally'),
      weaponId: 'm4', tag: info.t === game.player.team && !this.ffa,
      // AI 的伤害要上报给房主（它才是 bot 的权威端）
      hitTo: isBot ? this.hostCid : null, hitBot: isBot ? cid : null,
    });
    this.players.set(cid, np);
    game.addBot(np);
    return np;
  }
  on_p(m) {
    const cid = m.s === this.hostCid && this.botCfg.some(b => b.c === m.botCid) ? m.botCid : m.s;
    if (cid === this.myCid) return;
    let np = this.players.get(cid);
    if (!np) { np = this.ensureNP(cid); if (!np) return; }
    np.applyState(m.d);
    observeCabin(this.game.world,m.d[23]);
  }
  on_shot(m) {
    const cid = m.s===this.hostCid && this.botCfg.some(b=>b.c===m.botCid) ? m.botCid : m.s;
    const np = cid === this.myCid ? this.game.player : this.players.get(cid);
    if (!np) return;
    if (np !== this.game.player && np.model) {
      np.model.root.rotation.y = np.yaw;
      np.markShot(!!m.sup || !!m.hide);
    }
    const p = m.s === this.myCid ? new THREE.Vector3() : (np.model && np.model.muzzle ? np.model.muzzle.getWorldPosition(new THREE.Vector3()) : np.pos.clone());
    const d = V3(m.d);
    this.game.audio.shot(m.sn || 'm4', p, !!m.sup,m.weapon);
    if (!m.sup && !m.hide) this.game.effects.flashLight(p, 0xffb060, 3, 0.05, 8);
    if (m.sup && np.team===this.game.player.team && np.pos.distanceTo(this.game.player.pos)<18)this.game.audio.click(460,.04,.04,p);
    if (np !== this.game.player) {
      const noise = Number.isFinite(m.noise) ? clamp(m.noise,3,100) : (m.sup ? 12 : 70);
      if (!m.sup && np.hasState !== false) this.game.fireRadar?.add(np.pos, this.game.time, noise);
      // The host also feeds bot hearing. Don't count this same shot twice.
      if (this.net.isHost) this.game.makeNoise(np.pos, noise, np.team, false, false);
    }
    if (m.tr) this.game.effects.tracer(p.clone().addScaledVector(d, 0.5), p.clone().addScaledVector(d, m.tr), m.tracer?[4.7,.64,.22]:[1.4,1,.55]);
  }
  // 各端直升机轨迹独立，用呼叫者和序号定位；旧包才使用同队顺序。
  airTargets() {
    return this.game.entities.filter(e => e.isAir && e.alive && !e.dying);
  }
  on_nade(m) {
    const owner = this.who({ c: m.s===this.hostCid && this.botCfg.some(b=>b.c===m.b) ? m.b : m.s });
    if (m.ty === 'rocket' && owner) {
      owner.revealT = 1.5;
      if (owner.hasState !== false) this.game.fireRadar?.add(owner.pos, this.game.time, 70);
    }
    const mark = validMark(m.mark) ? V3(m.mark) : null;
    const proj = new Projectile(this.game, m.ty, V3(m.p), V3(m.v), owner, m.f,
      { netVis:true, launcher:m.launcher, kit:m.kit, mark });
    const air = m.air;
    if (mark && proj.payload?.target === 'air' && typeof air?.team === 'string' &&
        air.team !== owner?.team && Number.isSafeInteger(air.index) && air.index >= 0) {
      const candidates=this.airTargets().filter(e=>e.team===air.team);
      proj.follow = air.id == null ? candidates[air.index] : candidates.find(e=>e.airId===air.id);
    }
    this.game.projectiles.push(proj);
  }
  // 别人打爆了储油罐：本端把同一个罐也炸掉（只做表现，伤害由打爆的那一端结算）
  on_panel(m){
    const w=this.game.world;
    if(!w||w.epoch!==m.epoch||!Number.isSafeInteger(m.id)||!Number.isFinite(m.dmg))return;
    if(!this.isHost&&m.s!==this.hostCid)return;
    w.alterPanel(w.panels[m.id],Math.min(999,m.dmg),!!m.open,!this.isHost);
  }
  on_repair(m){const w=this.game.world;if(m.s===this.hostCid&&w&&m.epoch===w.epoch+1)repairWorld(w);}
  on_tank(m) {
    const ws = this.game.world;
    if (!ws || !ws.tanks) return;
    if (m.k && m.k !== 'tank') {
      const p = ws.props.find(q => q.alive && q.kind === m.k && Math.abs(q.x - m.p[0]) < 2 && Math.abs(q.z - m.p[2]) < 2);
      if (p) ws.breakProp(p, { netVis: true });
      return;
    }
    let tk = ws.tanks[m.i];
    if (!tk || !tk.alive || Math.abs(tk.x - m.p[0]) > 2 || Math.abs(tk.z - m.p[2]) > 2) {
      tk = ws.tanks.find(t => t.alive && Math.abs(t.x - m.p[0]) < 2 && Math.abs(t.z - m.p[2]) < 2);
    }
    if (tk) ws.breakTank(tk, { netVis: true });
  }
  // Never trust a client-supplied team or owner ID, even on older relays.
  on_ping(m) {
    const who = this.roster.find(r => r.c === m.s);
    if (this.over || !who || !Array.isArray(m.p) || m.p.length !== 3 || !m.p.every(Number.isFinite)) return;
    if (m.k === 'team' && (m.botCid != null || !canTeamPing(this, who.t) ||
        who.t !== this.teamOf(this.myCid) || who.t !== this.game.player?.team)) return;
    const bot = m.s === this.hostCid && this.botCfg.find(b => b.c === m.botCid);
    const owner = bot || who;
    const name = m.k === 'pin' || m.k === 'team' ? owner.n : String(m.n || '').slice(0,32);
    this.game.addPing(V3(m.p), name, owner.t, false, m.k || 'mark', 'c' + owner.c);
  }
  on_drop(m) {
    if (m.s === this.myCid) return;
    if(WEAPONS[m.w])this.game.spawnPickup(m.w, m.att || {}, V3(m.p), m.mag, m.res);
  }
  on_hit(m) {
    const head = !!(m.h ?? m.head); // 兼容旧版 hit
    const game = this.game, pl = game.player;
    // 打中了 AI：由房主（唯一持有真 Bot 的端）结算
    if (m.bot != null) {
      const a = this.aiBots.find(x => x.c === m.bot);
      if (!a || !a.bot.alive) return;
      const bot = a.bot;
      const atk = this.players.get(m.s) || { name: '玩家', team: '?', pos: new THREE.Vector3(m.from[0], m.from[1], m.from[2]), alive: true };
      const point = new THREE.Vector3(m.from[0], m.from[1], m.from[2]);
      const dir = new THREE.Vector3(m.from[0] - bot.pos.x, m.from[1] - (bot.pos.y + 1.2), m.from[2] - bot.pos.z).normalize().negate();
      const dead = bot.takeDamage(m.dmg, { attacker: atk, dir, weapon: m.w || '', head, penetration:m.pen, explosive: m.exp, burn: m.burn, melee: m.melee, point });
      if (dead) {
        this.net.bc({ e: 'kill', fall:bot.anim?.fall, k: { c: m.s, n: atk.name || '玩家', t: atk.team }, v: { c: m.bot, n: bot.name, t: bot.team }, w: m.w, h: head, i: { melee: !!m.melee, explosive: !!m.exp } });
      }
      return;
    }
    if (!pl || !pl.alive || m.s === this.myCid) return;
    const c = m.s===this.hostCid && this.botCfg.some(b=>b.c===m.attackerBot) ? m.attackerBot : m.s;
    const atk = this.who({c, t:this.teamOf(c)||'B'});
    const dir = new THREE.Vector3(m.from[0] - pl.pos.x, m.from[1] - (pl.pos.y + 1.2), m.from[2] - pl.pos.z).normalize().negate();
    pl.takeDamage(m.dmg, {
      penetration:Number.isFinite(m.pen)?m.pen:1, attacker: atk, dir, weapon: m.w || '', head, explosive: m.exp, burn: m.burn, melee: m.melee,
      point: new THREE.Vector3(m.from[0], m.from[1], m.from[2]),
    });
  }
  on_kill(m) {
    if (this.over) return;
    const game = this.game, pl = game.player;
    const vSelf = m.v.c === this.myCid;
    const self = m.k && !vSelf && m.k.c === this.myCid;
    const suicide = !m.k || m.k.c === m.v.c;
    const K = suicide ? null : this.who(m.k);
    const V = this.who(m.v);
    // AI 击杀了别人：房主这边给真身补统计（远端击杀是别人结算后广播回来的）
    if (K && m.k && m.v && m.k.c !== m.v.c) {
      const kb = this.aiBots.find(x => x.c === m.k.c);
      if (kb) { kb.bot.kills++; kb.bot.score += 100; kb.bot.streak = (kb.bot.streak || 0) + 1; this.botStreak(kb.bot); }
    }
    game.hud.killfeed(K, V, m.w, m.h);
    if (!this.firstBlood && K) this.firstBlood = true;
    if (K && K !== V) {
      const kTeam = K.team;
      if (!this.ffa && this.type === 'tdm') this.teamPoint(kTeam);
      const knp = this.players.get(m.k.c);
      if (knp) { knp.kills++; knp.score += 100; knp.streak = (knp.streak || 0) + 1; }
      if (self) {
        if (WEAPONS.awp && m.w===WEAPONS.awp.name) pl?.ws?.confirmAWP?.(!!m.h);
        const victimEnt = this.players.get(m.v.c) || Object.assign(Object.create(null), { pos: pl.pos.clone() });
        this.playerKill(victimEnt, m.w, m.h, m.i || {});
      }
    }
    const vnp = this.players.get(m.v.c);
    if (vnp) vnp.die(m.fall);
  }
  // 连杀奖励广播
  // Only the current host admits a call. Apply it here before handling the next packet.
  on_supportAsk({s,id,p,seq}) {
    if(!this.isHost || this.over || !this.supportLimit(id) || !this.teamOf(s) || !Number.isSafeInteger(seq))return;
    if(id!=='uav' && id!=='heli' && (!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)||
      Math.max(Math.abs(p[0]),Math.abs(p[2]))>this.game.world.half||this.game.world.def?.playableAt?.(p[0],p[2])===false||Math.abs(p[1])>150))return;
    if(this.seenSupport.has(`${s}:${seq}`))return;
    const reply={e:'supportReply',cid:s,id,p,seq,ok:!this.supportFull(id,s)};
    if(!reply.ok)return this.net.dm(s,reply);
    this.net.bc(reply);
    this.on_supportReply({...reply,s:this.myCid});
  }
  on_supportReply(m) {
    if(this.over || m.s!==this.hostCid || !this.supportLimit(m.id))return;
    const {cid,id}=m, mine=cid===this.myCid,team=this.teamOf(cid);
    const key=`${cid}:${m.seq}`;
    if(this.seenSupport.has(key))return;
    this.seenSupport.add(key);
    if(mine){
      const r=this.supportRequest;
      if(!r || r.seq!==m.seq || r.id!==id)return;
      this.supportRequest=null;
      if(m.ok)this.paySupport(id,r.cost);
      this.updateStreakHUD();
      if(!m.ok)return this.supportDenied(id);
      this.game.hud.popup(`${this.streakDefs.find(d=>d.id===id).name}  −${r.cost} 积分`,'#d4f24a');
    }
    if(!m.ok)return;
    if(id==='uav')this.on_uav({s:this.hostCid,t:team,d:30});
    else if(id==='heli'){
      if(mine)this.spawnHeli(team,this.game.player,key);
      else {
        this.spawnHeliVis(team,cid,key);
        this.alertIncomingHeli(team);
      }
    }
    else this.areaEffect(id,V3(m.p),this.who({c:cid,t:team}),!mine);
    this.notice(id,team);
  }
  on_uav(m) {
    if(this.hostCid!=null && m.s!==this.hostCid)return;
    this.launchUav(m.t,m.d||30); if (m.t === this.game.player.team) this.game.hud.announce('UAV 已上线', '', 2); else this.game.hud.announce('敌方UAV已上线', '保持移动或使用幽灵Perk', 3); this.game.audio.say(m.t === this.game.player.team ? '友方无人机已上线' : '敌方无人机已上线'); }
  on_cluster(m) { this.clusterVisual(V3(m.p), m.a, m.s); }
  on_heli(m) {
    if((this.hostCid!=null && m.s!==this.hostCid) || !Number.isSafeInteger(m.seq) || this.supportFull('heli',m.s))return;
    const team = this.teamOf(m.s) || 'B';
    const key=`${m.s}:${m.seq}`;
    if(this.seenSupport.has(key))return;
    this.seenSupport.add(key);
    this.spawnHeliVis(team,m.s,key);
    this.alertIncomingHeli(team);
  }
  alertIncomingHeli(team) {
    const pl = this.game.player;
    if (pl && team !== pl.team) { this.game.hud.announce('敌方武装直升机', '可用步枪 / RPG 击落', 3); this.game.audio.say('敌方武装直升机进入战区'); }
  }
  on_helidown(m) {
    if(!m.airId)return;
    const a=this.active.find(a=>a instanceof Heli && a.airId===m.airId && (!m.t||m.t===a.team));
    if(a?.alive && !a.dying)a.shootDown(null,true);
  }
  on_sentry(m) { this.spawnSentryVis(V3(m.p), m.y, m.s); }
  on_end(m) {
    // m.w: 'draw' | { t: 'A'|'B' } | { k: cid }   —— t 为绝对战队字母（与 pl.team 直接比较）
    if (this.over) return;
    let winner;
    if (m.w === 'draw') winner = 'draw';
    else if (m.w && m.w.t) winner = m.w.t;
    else if (m.w && m.w.k !== undefined) winner = this.who({ c: m.w.k });
    else return;
    this.setupRestart();
    this.comms?.dispose();
    super.end(winner);
  }

  // 结束后「再来一局」：房主按当前房间名单重新编排并广播新 cfg
  setupRestart() {
    this.again = () => {
      const g = this.game;
      if (g.net.isHost && g.net.room) {
        const cfg = buildNetCfg(g.net.room, { ...this.cfg, ai: this.cfg.bots?.length || 0 });
        g.net.start(cfg);
        g.startGame('net', cfg);
        g.net.setPlaying(true);
      }
    };
    this.noAgain = !this.game.net.isHost;
  }

  // ---------------- 发送 ----------------
  netStationShot(actor, station, origin, dir, tr, sound) {
    this.net.bc({e:'stationShot',botCid:actor.netCid??null,i:station.id,p:origin.toArray(),d:dir.toArray(),tr,sound});
  }
  on_stationShot(m) {
    if (!this.stations.items[m.i] || ![m.p,m.d].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)) || !Number.isFinite(m.tr)) return;
    const p=V3(m.p), d=V3(m.d).normalize(), s=this.stations.items[m.i];
    if (p.distanceToSquared(s.pos)>9) return;
    const cid=m.s===this.hostCid && this.botCfg.some(b=>b.c===m.botCid)?m.botCid:m.s;
    const who=this.players.get(cid); if(who)who.revealT=1.5;
    this.game.fireRadar?.add(p, this.game.time, 65);
    this.game.audio.shot(s.kind==='turret'?'rifle_heavy':'m4',p);
    this.game.effects.tracer(p,p.clone().addScaledVector(d,clamp(m.tr,0,stationRange(s.kind))),[1.4,1,0.45]);
    this.game.effects.flashLight(p,0xffb060,3,0.06,8);
  }
  netShot(origin, dir, tr, st, botCid=null) {
    this.net.bc({
      e: 'shot', botCid,
      // 远端直接用自己的复制实体模型枪口位置渲染
      d: [+dir.x.toFixed(3), +dir.y.toFixed(3), +dir.z.toFixed(3)],
      tr: tr || 60,
      sup: st.suppressed ? 1 : 0, sn: st.sound || 'm4', weapon:st.id, noise:acoustics(st),tracer:!!st.tracer,hide:!!st.flashHide,
    });
  }
  netNade(type, pos, vel, fuse, launcher,kit,mark) {
    let air;
    if (type === 'rocket' && WEAPONS[launcher]?.target === 'air' && validMark(mark)) {
      const targets = this.airTargets();
      const point = V3(mark);
      const target = targets.find(e => e.team !== this.game.player.team && e.pos.equals(point));
      if (target) air = {id:target.airId, team:target.team, index:targets.filter(e => e.team === target.team).indexOf(target)};
    }
    this.net.bc({ e: 'nade', launcher, kit, mark, air, ty: type, p: [rp(pos.x), rp(pos.y), rp(pos.z)], v: [+vel.x.toFixed(2), +vel.y.toFixed(2), +vel.z.toFixed(2)], f: +fuse.toFixed(2) });
  }
  // 房主端 AI 扔出的投掷物：其他端也要看到同一颗雷的飞行与落点
  netBotNade(cid, type, pos, vel, fuse) {
    if (!this.net || this.net.state !== 'on') return;
    this.net.bc({ e: 'nade', ty: type, p: [rp(pos.x), rp(pos.y), rp(pos.z)], v: [+vel.x.toFixed(2), +vel.y.toFixed(2), +vel.z.toFixed(2)], f: +fuse.toFixed(2), b: cid });
  }
  netTank(tk) {
    if (!this.net || this.net.state !== 'on') return;
    if (tk.kind) { this.net.bc({ e: 'tank', k: tk.kind, p: [rp(tk.x), 1, rp(tk.z)] }); return; }
    const i = this.game.world ? this.game.world.tanks.indexOf(tk) : -1;
    this.net.bc({ e: 'tank', i, p: [rp(tk.x), Math.round(tk.h), rp(tk.z)] });
  }
  netPing(pos, kind = 'mark', name = '') {
    if (this.over || !this.net || this.net.state !== 'on') return;
    const pl = this.game.player;
    if (kind === 'team' && (!canTeamPing(this, pl?.team) || pl.team !== this.teamOf(this.myCid))) return;
    this.net.bc({ e: 'ping', p: [rp(pos.x), rp(pos.y), rp(pos.z)], n: name || pl?.name || '', k: kind });
  }
  netDrop(weaponId, att, pos, mag, reserve) {
    this.net.bc({ e: 'drop', w: weaponId, att: att || {}, p: [rp(pos.x), rp(pos.y), rp(pos.z)], mag, res: reserve });
  }
  sendState() {
    const pl = this.game.player;
    if (!pl) return;
    const w = pl.ws && pl.ws.w;
    const d = [
      rp(pl.pos.x), rp(pl.pos.y), rp(pl.pos.z),
      +pl.yaw.toFixed(3), +pl.pitch.toFixed(3), +pl.crouchT.toFixed(2),
      Math.round(pl.hp), pl.alive ? 1 : 0,
      pl.stats.kills, pl.stats.deaths, pl.stats.score,
      w ? w.id : '', +pl.proneT.toFixed(2), pl.ride?.type || (pl.vault?'vault':''), pl.mounted?.id ?? -1,
      pl.ws?.bladeEquipped ? pl.ws.skinId ?? null : null, // d[15]：刀具外观，收刀时清空
      !!pl.sliding,pl.maxHp,
      // Append-only: pre-1.2.17 clients keep the first 18 fields unchanged.
      pl.ws?.state||'',pl.ws?.stateDur?Math.round(pl.ws.stateT/pl.ws.stateDur*100):0,
      Math.round((pl.ws?.adsT||0)*100),!!pl.sprinting,pl.onGround===false,cabinState(pl),outfitKey(pl.loadout?.gear),

    ];
    this.net.bc({ e: 'p', d });
  }
  // 房主把 AI 状态广播出去（格式与玩家状态包一致，远端按 NetPlayer 插值）
  sendBotState() {
    if (!this.aiBots || !this.aiBots.length) return;
    for (const a of this.aiBots) {
      const b = a.bot;
      if (!b) continue;
      this.net.bc({ e: 'p', botCid: a.c, d: [
        rp(b.pos.x), rp(b.pos.y), rp(b.pos.z),
        +b.yaw.toFixed(3), +(b.pitch || 0).toFixed(3), +(b.crouchT || 0).toFixed(2),
        Math.round(b.hp), b.alive ? 1 : 0,
        b.kills, b.deaths, b.score,
        b.weaponId || 'm4', 0, b.ride?.type || (b.vaultMove?'vault':''), b.mounted?.id ?? -1, null, !!b.sliding, b.maxHp,
        b.anim?.action||'',Math.round((b.anim?.progress||0)*100),b.anim?.aim?100:0,!!b.anim?.sprint,b.onGround===false,cabinState(b),
      ] });
    }
  }

  // ---------------- 连杀奖励（广播版） ----------------
  on_notice(m) {
    if(this.over || !this.roster.some(r=>r.c===m.s)) return;
    const bot=m.s===this.hostCid && this.botCfg.find(b=>b.c===m.botCid);
    this.notice(m.id,bot ? bot.t : this.teamOf(m.s),!!bot);
  }
  on_area(m) {
    if(m.kind!=='veil' && this.hostCid!=null && m.s!==this.hostCid)return;
    if (!['comet','veil','wp'].includes(m.kind) || !Array.isArray(m.p) || m.p.length!==3 || !m.p.every(Number.isFinite)) return;
    const pos=V3(m.p), w=this.game.world;
    if(this.over || !w || Math.abs(pos.x)>w.half || Math.abs(pos.z)>w.half || w.def?.playableAt?.(pos.x,pos.z)===false || Math.abs(pos.y)>150)return;
    this.areaEffect(m.kind,pos,this.who({c:m.s}),true);
  }
  spawnHeliVis(team, fromCid, airId) {
    if(!airId || this.active.some(a=>a.airId===airId))return;
    const owner = { team, isPlayer: false, name: '武装直升机', alive: true };
    this.active.push(new Heli(this.game, team, owner, { noFire: true, airId, ownerCid:fromCid }));
  }
  // 本端打掉了直升机 → 通知其他人一起收掉
  onHeliDown(heli) {
    if (this.net && this.net.bc) this.net.bc({ e: 'helidown', t: heli.team, airId:heli.airId });
  }
  spawnSentryVis(pos, yaw, fromCid) {
    const owner = { team: this.teamOf(fromCid) || 'B', isPlayer: false, alive: true, name: '哨戒机枪' };
    const se = new Sentry(this.game, pos, owner, { noFire: true });
    se.yaw = yaw || owner.yaw;
    this.active.push(se);
  }
  // 空袭表现（远端）：全套特效但不结算伤害
  clusterVisual(pos, ang, fromCid) {
    const game = this.game;
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    game.audio.whoosh(pos);
    setTimeout(() => {
      if (game.mode !== this || this.over) return;
      for (let i = 0; i < 9; i++) {
        const p = pos.clone().addScaledVector(dir, (i - 4) * 3.2).add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));
        const start = p.clone().addScaledVector(dir, -25); start.y = 45;
        const v = p.clone().sub(start); const T = 1.6;
        const vel = new THREE.Vector3(v.x / T, (v.y + 0.5 * 12 * T * T) / T, v.z / T);
        setTimeout(() => {
          if (game.mode !== this || this.over) return;
          const b = new Projectile(game, 'bomb', start, vel, { team: this.teamOf(fromCid) || 'B', isPlayer: false, alive: true }, 2, { netVis: true });
          b.netVis = true;
          game.projectiles.push(b);
        }, i * 110);
      }
    }, 1400);
  }
  onKill(killer, victim, weapon, head, info) {
    const game = this.game, pl = game.player;
    if (this.over) return;
    if (!victim.isPlayer) {
      if (!this.over && victim.netCid != null && (killer?.isPlayer || killer?.netCid != null || killer === victim)) {
        const k = killer===victim ? null : killer.isPlayer ? this.myMeta() : {c:killer.netCid,n:killer.name,t:killer.team};
        this.net.bc({e:'kill',fall:victim.anim?.fall,k,v:{c:victim.netCid,n:victim.name,t:victim.team},w:weapon,h:head,i:{melee:!!info?.melee,explosive:!!info?.explosive}});
      }
      super.onKill(killer, victim, weapon, head, info); return;
    }
    // 本地玩家死亡：本地 killfeed（自己收不到自己的广播）+ 广播击杀事件 + 掉落武器
    game.hud.killfeed(killer, victim, weapon, !!head);
    // 本地玩家被房主端的 AI 打死：真身的击杀统计也要加上（广播回其他端时会再同步一次）
    const kb = killer && killer !== victim && killer.netCid != null ? this.aiBots.find(x => x.c === killer.netCid) : null;
    if (kb) { killer.kills++; killer.score += 100; killer.streak = (killer.streak || 0) + 1; this.botStreak(killer); }
    const kMeta = killer && killer !== victim ? (killer.isPlayer ? this.myMeta() : (killer.cid != null ? { c: killer.cid, n: killer.name, t: killer.team } : (killer.netCid != null ? { c: killer.netCid, n: killer.name, t: killer.team } : null))) : null;
    this.net.bc({ e: 'kill', fall:fallPacket(victim,info), k: killer && killer !== victim ? kMeta : null, v: this.myMeta(), w: weapon, h: head, i: { melee: !!(info && info.melee), explosive: !!(info && info.explosive) } });
    // 自己收不到自己的广播：补上 on_kill 对其他客户端做的簿记（击杀者远端统计 + 团队比分）
    const K = kMeta ? this.who(kMeta) : null;
    if (K && K !== pl) {
      if (!this.ffa && this.type === 'tdm') this.teamPoint(K.team);
      const knp = kMeta && this.players.get(kMeta.c);
      if (knp) { knp.kills++; knp.score += 100; knp.streak = (knp.streak || 0) + 1; }
    }
    const cur = pl.ws && pl.ws.slots[pl.ws.cur];
    if (cur && cur.id) {
      this.game.spawnPickup(cur.id, cur.att, pl.pos, cur.mag, cur.reserve);
      this.netDrop(cur.id, cur.att, pl.pos, cur.mag, cur.reserve);
    }
    // 死亡画面
    game.dead = true; game.deathKiller = killer;
    this.respawns.push({ e: victim, t: 0 });
    document.getElementById('respawnText').textContent=`[空格] 重新部署　·　[${game.bindLabel('map')}] 地图选点`;
    const el = document.getElementById('deathScreen');
    el.classList.remove('hidden');
    document.getElementById('killerInfo').innerHTML = killer && killer !== victim ? `被 <b>${escName(killer.name)}</b> 使用 ${escName(weapon)} ${head ? '爆头' : ''}击杀` : '你自杀了';
    pl.stats.streak = 0;
    this.updateStreakHUD();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // ---------------- 主循环（广播版） ----------------
  update(dt, inp) {
    if (this.over) { return; }
    const game = this.game, pl = game.player;
    this.timeLeft -= dt;
    this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 0.05; this.sendState(); this.sendBotState(); }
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
          this.net.bc({ e: 'spawn', p: [+sp.pos.x.toFixed(2), +sp.pos.y.toFixed(2), +sp.pos.z.toFixed(2)], y: +sp.yaw.toFixed(3) });
        }
      } else if (r.t <= 0) {
        // AI（房主端的真身）复活；远端镜像没有 respawn，交给状态包 revive
        if (r.e.respawn) { const sp = this.spawnPoint(r.e.team); r.e.respawn(sp.pos, sp.yaw); }
        this.respawns.splice(i, 1);
      }
    }
    // 占领（本地模拟；远端位置已复制，各端结果一致）
    if (this.flags) {
      for (const f of this.flags) {
        const cnt = {};
        for (const e of game.entities) {
          if (!e.alive || !e.pos || e.targetable === false || e.isTurret || (e instanceof NetPlayer && !e.hasState)) continue;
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
    if(this.supportRequest && performance.now()-this.supportRequest.at>10000){
      this.supportRequest=null;this.updateStreakHUD();this.game.hud.popup('支援请求超时 · 未扣分','#ffa973');
    }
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
      else if(this.teamScores)this.end(this.teamWinner());
      else this.end(this.scores.A > this.scores.B ? 'A' : this.scores.B > this.scores.A ? 'B' : 'draw');
    }
  }

  // 「相对本机」的 A/B 记分键 → 绝对战队的字母（实体与 'draw' 原样返回）
  absOf(winner) {
    if(this.teamScores||winner !== 'A' && winner !== 'B') return winner;
    return winner === 'A' ? this.game.player.team : (this.game.player.team === 'A' ? 'B' : 'A');
  }

  end(winner) {
    this.comms?.dispose();
    if (this.over) return;
    // 广播一次终局信号（其余端几乎同时判出，重复广播被 over 守卫吞掉）
    // A/B 都是「相对本机」的记分键，转成绝对战队字母后再广播，避免各端胜负解读相反
    let bw;
    if (winner === 'draw') bw = 'draw';
    else if (this.teamScores||winner === 'A' || winner === 'B') bw = { t: this.absOf(winner) };
    else bw = { k: winner && winner.isPlayer ? this.myCid : (winner ? winner.cid : null) };
    this.net.bc({ e: 'end', w: bw });
    this.setupRestart();
    // 这一局结束，房间回到「等待中」：其他人可以进来，房主点「再来一局」再置为进行中
    this.net.setPlaying(false);
    super.end(this.absOf(winner));
  }
}

// 房间 → 对局配置（menu 与 NetMatch 复用）
export function buildNetCfg(room, o) {
  const def = MAPS[o.map];
  const styles = ['ally', 'snowA', 'urbanB', 'insurgent', 'snowB'];
  const squads=o.mode==='tdm'?(room.cfg?.squads||o.squads):null;
  const picks=room.cfg?.picks||o.picks||{};
  const roster = (room.players || []).map((p, i) => ({
    c: p.c, n: p.n || '玩家' + p.c,
    t: o.mode === 'ffa' ? 'P' + p.c : teamKey(chosen(picks,p.c,squads?.length||2,i)),
    s: styles[i % styles.length],
  }));
  // 自由混战 AI：名单写进 cfg（各端一致），房主按名单生成真身
  const bots = [];
  squads?.forEach((s,i)=>s.bots.forEach((b,j)=>b.d!==-1 && bots.push({c:`ai:${i}:${j}`,t:teamKey(i),
    n:String(b.n||'队员').slice(0,18),d:clamp(Math.trunc(+b.d||0),0,4),s:styles[i%styles.length]})));
  const v = Number(o.diff ?? 1);
  const diff = Number.isFinite(v) ? clamp(Math.trunc(v),-1,4) : 1;
  const aiN = o.mode === 'ffa' && diff !== -1 ? Math.max(0,Math.min(2147483647,Math.trunc(+o.ai || 0))) : 0;
  const pool = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  for (let i = 0; i < aiN; i++) bots.push({ c: 'ai:'+i, n: pool[i % pool.length], t: 'F' + i, s: 'enemy', d: diff });
  const hostCid = ((room.players || []).find(p => p.h) || {}).c ?? null;
  return { kind: 'net', squads,picks,mode: o.mode, map: o.map, areas:o.areas??7, scoreLimit: o.scoreLimit, timeLimit: o.timeLimit, roster, bots, hostCid, diff, filming:!!o.filming };
}
