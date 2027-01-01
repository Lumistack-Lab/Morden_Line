import {drawReticle} from './reticle.js';
import {finish} from './blade.js';
import {canNight} from './field.js';
import { pingInfo, sightOffset, visiblePings } from './wheel.js';
import { drawCompass, drawHotspots, drawMapPings } from './radar.js';
// HUD 显示
import * as THREE from 'three';
import { KILLSTREAKS } from './data.js';
import { fmtTime, clamp } from './util.js';
import { t } from './i18n.js';

const _els = {};
const $ = id => _els[id] ??= document.getElementById(id);
const _v = new THREE.Vector3();
const _cText = (c, k, el, v) => { if (c[k] !== v) { c[k] = v; el.textContent = v; } };
const _cClass = (c, k, el, cls, on) => { if (c[k] !== on) { c[k] = on; el.classList.toggle(cls, on); } };
const _cStyle = (c, k, el, p, v) => { if (c[k] !== v) { c[k] = v; el.style[p] = v; } };

export class HUD {
  constructor(game) {
    this.game = game;
    this.el = $('hud');
    this.mm = $('minimap').getContext('2d');
    const sight=document.createElement('canvas');
    sight.style.cssText='position:absolute;left:0;top:0;transform:translate(-50%,-50%);pointer-events:none';
    $('crosshair').replaceChildren(sight);
    this.sight=sight.getContext('2d');
    this.hitT = 0; this.hitPop = 0; this.hitKill = false; this.hitKick = 0; this.flashT = 0; this.flashMax = 1; this.alertT = 0;
    this.dmgDirs = [];
    this.dmgNums = []; this.dmgMerges = new Map();
    this.subQueue = []; this.subT = 0;
    this.announceT = 0;
    this.buildCompass();
    this.fpsStart = null; this.fpsN = 0;
    this._c = {};
    const pin = $('pinTimer'), sc = $('scope');
    this._pin = pin; this._pinTxt = pin.firstElementChild; this._pinB = pin.querySelector('b'); this._pinBar = pin.lastElementChild;
    this._scope = sc; this._awpPower = sc.querySelector('.awpPower');
  }
  show(v) { this.el.classList.toggle('hidden', !v); }
  buildCompass() {
    const strip = $('compassStrip');
    const names = { 0: '北', 45: '东北', 90: '东', 135: '东南', 180: '南', 225: '西南', 270: '西', 315: '西北' };
    let html = '';
    for (let rep = -1; rep <= 1; rep++) {
      for (let a = 0; a < 360; a += 15) {
        const x = (a + rep * 360) * 4;
        html += names[a] !== undefined ? `<span style="left:${x}px">${names[a]}</span>` : `<span class="minor" style="left:${x}px">${a}</span>`;
      }
    }
    strip.innerHTML = html;
    // Separate track directly below the heading scale.
    const cv = document.createElement('canvas');
    cv.id = 'radarCompass'; cv.width = 460; cv.height = 30; cv.style.cssText='position:absolute;left:50%;top:44px;transform:translateX(-50%);width:460px;height:30px;pointer-events:none';
    cv.setAttribute('aria-hidden','true');
    $('compass').after(cv);
    this.radarCompass = cv.getContext('2d');
  }
  reset() {
    this.popupQueue=[];this.popupWait=0;
    $('killfeed').innerHTML = ''; $('popups').innerHTML = ''; $('subtitles').innerHTML = ''; $('objective').innerHTML = '';
    $('markers').innerHTML = ''; $('dmgDirs').innerHTML = ''; this.dmgDirs = []; this.subQueue = []; this.subT = 0;
    $('fade').style.opacity = 0; $('flashOverlay').style.opacity = 0; this.flashT = 0;
    const hm = $('hitmarker');
    if (hm) { hm.classList.remove('kill', 'head'); hm.style.opacity = 0; hm.style.setProperty('--hit-scale', 1); }
    this.hitT = 0; this.hitPop = 0; this.hitKill = false; this.hitKick = 0;
    $('announce').style.opacity = 0; $('announce').style.transform = 'translate(-50%, -10px)'; $('scorebar').innerHTML = ''; $('streaks').innerHTML = '';
    this.markerEls = {};
    this._c = {};
    this.clearDamageNumbers();
  }
  hitmarker(kill, head) {
    const h = $('hitmarker');
    h.classList.toggle('kill', !!kill);
    h.classList.toggle('head', !!head);
    h.style.opacity = 1; this.hitT = kill ? 0.42 : 0.24;
    this.hitPop = 1; this.hitKill = !!kill; this.hitKick = kill ? 1.7 : 1;
    h.style.setProperty('--hit-scale',kill?'1.3':'1');
    if (this._c) this._c.hit_op = 1;
  }
  flash(t,hold=0) {
    const remaining=Math.max(0,this.flashT-(this.flashMax??0));
    if(this.flashT>t && remaining>=hold)return;
    this.flashHold=Math.max(hold,remaining);
    this.flashT=Math.max(this.flashT,t);
    this.flashMax=Math.max(.001,this.flashT-this.flashHold);
    this.flashPower=this.flashHold>0?1:clamp(t/1.5,.12,1);
  }
  stepFlash(dt){
    this.flashT=Math.max(0,this.flashT-dt);
    return Math.pow(clamp(this.flashT/this.flashMax,0,1),1.25)*(this.flashPower??1);
  }
  damageFrom(pos) {
    const el = document.createElement('div'); el.className = 'dmgdir';
    $('dmgDirs').appendChild(el);
    this.dmgDirs.push({ el, pos: pos.clone(), t: 1.6 });
  }
  highAlert(pos) {
    const pl = this.game.player; if (!pl) return;
    const cam = this.game.camera;
    _v.copy(pos).project(cam);
    if (_v.z > 1 || Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1) this.alertT = 0.4;
  }
  killfeed(killer, victim, weapon, head) {
    const kf = $('killfeed');
    const cls = e => !e ? '' : e.isPlayer ? 'me' : this.game.mode && this.game.mode.ffa ? 'B' : (e.team === this.game.player.team ? 'A' : 'B');
    const d = document.createElement('div'); d.className = 'kf';
    const label=(text,kind)=>{const e=document.createElement('span');e.className=kind;e.textContent=text;d.append(e);};
    if(killer&&killer!==victim)label(killer.name,cls(killer));
    label((weapon||'击杀')+(head?' ✹':''),'w');label(victim.name,cls(victim));
    kf.prepend(d);
    while (kf.children.length > 6) kf.lastChild.remove();
    setTimeout(() => d.remove(), 6000);
  }
  // 伤害数字：point 为世界坐标；opts.merge 用于燃烧/白磷这类每帧结算的持续伤害
  damageNumber(point, amount, opts = {}) {
    if (!this.game.camera) return;
    if (opts.merge) {
      const key = opts.target;
      let m = this.dmgMerges.get(key);
      if (!m) {
        m = { amount: 0, point: point.clone(), start: this.game.time, head: !!opts.head };
        this.dmgMerges.set(key, m);
      }
      m.amount += amount; m.point.copy(point); m.head = m.head || !!opts.head;
      return;
    }
    this.spawnDamageNum(point, amount, opts);
  }
  spawnDamageNum(point, amount, opts = {}) {
    const v = _v.copy(point).project(this.game.camera);
    if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.08) return;
    const el = document.createElement('div');
    el.className = 'dmgnum' + (opts.head ? ' head' : '') + (opts.kill ? ' kill' : '');
    const val = Math.round(amount * 10) / 10;
    el.textContent = (Number.isInteger(val) ? String(val) : val.toFixed(1)) + (opts.head ? ' ✹' : '');
    // Keep the most recent six hits in a side column, clear of the target.
    el.style.left = '86%';
    $('dmgNums').appendChild(el);
    const rec = { el };
    this.dmgNums.push(rec);
    if (this.dmgNums.length > 6) this.dmgNums.shift().el.remove();
    this.dmgNums.forEach((d,i) => {
      d.el.style.top = `calc(50% + ${(i - this.dmgNums.length + 3) * 32}px)`;
    });
    setTimeout(() => {
      el.remove();
      const i = this.dmgNums.indexOf(rec);
      if (i >= 0) this.dmgNums.splice(i, 1);
    }, 900);
  }
  flushDamageMerges() {
    if (!this.dmgMerges.size) return;
    const now = this.game.time;
    for (const [target, m] of this.dmgMerges) {
      if (now - m.start >= 0.3) {
        this.spawnDamageNum(m.point, m.amount, { head: m.head });
        this.dmgMerges.delete(target);
      } else if (!target.alive) {
        this.dmgMerges.delete(target);
      }
    }
  }
  clearDamageNumbers() {
    for (const d of this.dmgNums) d.el.remove();
    this.dmgNums = [];
    this.dmgMerges.clear();
    const box = $('dmgNums');
    if (box) box.innerHTML = '';
  }
  popup(text, color = '#fff', medal = false) {
    const q=this.popupQueue??=[];
    if(q.length>=32)q.shift();
    q.push([text,color,medal]);
  }
  advancePopups(dt){
    this.popupWait=Math.max(0,(this.popupWait||0)-dt);
    if(this.popupWait||!this.popupQueue?.length)return;
    const [text,color,medal]=this.popupQueue.shift(),p=$('popups');
    this.popupWait=.24;
    const d = document.createElement('div'); d.className = 'pop' + (medal ? ' medal' : ''); d.style.color = medal ? '' : color; d.textContent = text;
    p.appendChild(d);
    while (p.children.length > 5) p.firstChild.remove();
    setTimeout(() => d.remove(), 2200);
  }
  announce(title, sub = '', dur = 3) {
    const a = $('announce');
    a.innerHTML = title + (sub ? `<small>${sub}</small>` : '');
    a.style.opacity = 1; a.style.transform = 'translate(-50%, 0)'; this.announceT = dur;
  }
  subtitle(speaker, text, dur) {
    this.subQueue.push({ speaker, text, dur: dur || Math.max(2.5, text.length * 0.16) });
  }
  objective(title, desc, sub = '') {
    $('objective').innerHTML = title ? `<div class="obj-t">${title}</div><div class="obj-d">${desc}</div>${sub ? `<div class="obj-s">${sub}</div>` : ''}` : '';
  }
  prompt(text) {
    const p = $('prompt');
    if (!text) {
      if (this._promptShown !== false) { this._promptShown = false; p.style.display = 'none'; }
      return;
    }
    if (this._promptShown === true && this._promptHtml === text) return;
    this._promptShown = true; this._promptHtml = text;
    p.style.display = 'block'; p.innerHTML = text;
  }
  progress(v) {
    const p = $('progress');
    if (v === null || v === undefined) { p.style.display = 'none'; return; }
    p.style.display = 'block'; $('progressFill').style.width = (v * 100) + '%';
  }
  fade(v, dur = 1) { const f = $('fade'); f.style.transition = `opacity ${dur}s`; f.style.opacity = v; }
  scorebar(html) { $('scorebar').innerHTML = html; }
  streaks(list, kills) {
    const el = $('streaks');
    if (!list) { el.innerHTML = ''; return; }
    el.innerHTML = list.map((s, i) => {
      const def = KILLSTREAKS.find(k => k.id === s.id);
      return `<div class="stk ${s.ready ? 'ready' : ''}"><span>${s.ready ? `[${this.game.bindLabel('streak'+(i+1))}] ` : ''}${def.name}</span><span class="k">${s.ready ? '✓ ' : ''}${s.cost}</span><span class="ic">${def.icon}</span></div>`;
    }).join('') + `<div class="stk"><span>[${this.game.bindLabel('support')}] 积分</span><span class="k">${kills}</span></div>`;
  }

  sampleFPS(now) {
    if(this.fpsStart==null){ this.fpsStart=now;return; }
    const elapsed=now-this.fpsStart;
    this.fpsN++;
    if(elapsed<500)return;
    const fps=Math.round(1000*this.fpsN/elapsed);
    this.fpsN=0;this.fpsStart=now;return fps;
  }
  update(dt) {
    this.advancePopups(dt);
    const game = this.game, pl = game.player;
    if (!pl) return;
    const C = this._c || (this._c = {});
    this.flushDamageMerges();
    // Simulation dt is capped; report elapsed wall time instead.
    const fps=this.sampleFPS(performance.now());
    if(fps!==undefined)$('fps').textContent=game.settings.showFps?fps+' FPS':'';
    const ws = pl.ws, w = ws.w;
    // 准星
    const ch = $('crosshair');
    const scoped = game.scopeState;
    const thirdView = !!(pl.thirdPerson && !pl.mounted);
    const hideCross = !pl.alive || (!pl.mounted && ((ws.adsT > 0.4 && !thirdView) || pl.sprinting));
    _cClass(C, 'ch_station', ch, 'station', !!pl.mounted);
    _cClass(C, 'ch_overheat', ch, 'overheat', !!pl.mounted?.lock);
    // 侧瞄使用斜置机械瞄具时，主红点/全息镜不在视线上，隐藏屏幕中心的投影红点。
    const dot=pl.alive&&!pl.mounted&&!thirdView&&!scoped&&!ws.sideAim&&ws.adsT>.4&&
      (ws.viewOptic==='reddot'||ws.viewOptic==='holo')&&!ws.bladeEquipped;
    const hidden=game.playMode==='spectator'||(hideCross&&!dot);
    _cStyle(C,'ch_disp',ch,'display',hidden?'none':'block');
    _cClass(C,'ch_sight',ch,'dotSight',!!dot);
    // One projected dot in ADS. The model supplies the lens, not a second mark.
    const yKick=pl.mounted?0:sightOffset(game.camera,ws,game.settings,window.innerHeight);
    _cStyle(C,'ch_follow',ch,'transform',`translateY(${yKick.toFixed(2)}px)`);
    const ctx=this.sight,cv=ctx.canvas;
    _cStyle(C,'ch_canvas',cv,'display',dot?'none':'block');
    if(!hidden&&!dot){
      const s=game.settings;
      const hitSpread=(this.hitKick||0)*5;
      const target=w&&!pl.mounted&&s.crosshairDynamic ? ws.currentSpread()*window.innerHeight/(2*game.camera.fov) : 0;
      const spread=this.spreadPx=THREE.MathUtils.damp(this.spreadPx??target,target,24,Math.min(.1,game.time-(this.spreadTime??game.time)));
      this.spreadTime=game.time;
      // Round up the backing store in steps, not once per recoil frame. The
      // viewport clips huge settings without imposing a cap on saved values.
      const radius=(s.crosshairGap??4)+(s.crosshairSize??9)+(s.crosshairThickness??2)+(s.crosshairOutlineThickness??1)+spread+hitSpread+4;
      const side=Math.max(128,64*Math.ceil(radius/32));
      const width=Math.min(side,2*Math.ceil(innerWidth/2)),height=Math.min(side,2*Math.ceil(innerHeight/2+Math.abs(yKick)));
      if(width!==cv.width||height!==cv.height){
        cv.width=width;cv.height=height;
        cv.style.setProperty('width',width+'px','important');cv.style.setProperty('height',height+'px','important');
      }else ctx.clearRect(0,0,width,height);
      drawReticle(ctx,width/2,height/2,s,spread+hitSpread);
    }
    const pin=this._pin,gr=ws.grenade;
    _cClass(C, 'pin_hidden', pin, 'hidden', !(gr && pl.alive && ws.state==='cook'));
    if(gr && ws.state==='cook'){
      const countdown=gr.type==='frag'&&ws.cooking;
      _cText(C, 'pin_txt', this._pinTxt, gr.type==='stim'?'左右键使用兴奋剂':countdown ? (game.throwArc?.hasBlast?'空爆 · 松开投掷':'松开投掷') : gr.type==='frag'?'按住鼠标拔销 · 松开投掷':'左键高抛 · 右键低抛');
      _cText(C, 'pin_b', this._pinB, countdown?`${gr.fuse.toFixed(2)} s`:'');
      _cStyle(C, 'pin_bar', this._pinBar, 'transform', `scaleX(${countdown ? gr.fuse/3:1})`);
      _cClass(C, 'pin_imm', pin, 'imminent', !!countdown&&gr.fuse<1);
    }
    // 瞄准镜
    const sc = this._scope;
    if (scoped) {
      if (C.scopeCls !== scoped || C.scopeHidden) {
        sc.classList.remove('hidden'); sc.className = scoped;
        C.scopeCls = scoped; C.scopeHidden = false;
        delete C.scope_glass; delete C.scope_steady;
      }
    } else if (!C.scopeHidden) { sc.classList.add('hidden'); C.scopeHidden = true; }
    _cStyle(C, 'scope_op', sc, 'opacity', scoped&&ws.usesOpticLens ? ws.scopeBlend : 1);
    const awp=ws.factoryScope&&scoped==='sniper';
    if(awp)_cText(C,'awpPow',this._awpPower,`极夜  /  ${ws.zoomPower.toFixed(1)}×`);
    _cClass(C, 'scope_glass', sc, 'heavyGlass', !!awp);
    _cClass(C, 'scope_steady', sc, 'unsteady', !!(awp&&ws.currentSpread()>.045));
    // 高倍镜镜体跟随枪身晃动/后坐：镜圈、刻度与镜内放大区域同步偏移和侧倾；
    // 低倍实模瞄具/备用机瞄不套用此层，保持原版表现。
    const scopeTf = scoped && ws.usesOpticLens
      ? `translate3d(${ws.scopeSwayX.toFixed(2)}px,${ws.scopeSwayY.toFixed(2)}px,0) rotate(${ws.scopeRoll.toFixed(4)}rad) scale(${ws.scopeScale})`
      : '';
    _cStyle(C, 'scope_tf', sc, 'transform', scopeTf);
    const hitPop=this.hitPop>0 ? (this.hitPop=Math.max(0,this.hitPop-dt*12)) : 0;
    this.hitKick=this.hitKick>0 ? Math.max(0,this.hitKick-dt*9) : 0;
    const hitScale=hitPop>0 ? ((this.hitKill?1.3:1)*(1+hitPop*hitPop*.42)).toFixed(3) : 'var(--hit-scale,1)';
    _cStyle(C,'hit_follow',$('hitmarker'),'transform',`${scoped && ws.usesOpticLens ? scopeTf : ch.style.transform} scale(${hitScale})`);
    _cClass(C, 'awp_conf', $('hitmarker'), 'awpConfirmed', game.awpMark>game.time);
    // 命中
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) _cStyle(C, 'hit_op', $('hitmarker'), 'opacity', 0); }
    // 闪光
    _cStyle(C, 'flash_op', $('flashOverlay'), 'opacity', this.flashT>0 ? this.stepFlash(dt) : 0);
    // 受伤
    const hpk = pl.hp / pl.maxHp;
    _cStyle(C, 'vig_op', $('vignette'), 'opacity', clamp((1 - hpk) * 1.3, 0, 1));
    const hf = $('healthFill'); _cStyle(C, 'hf_w', hf, 'width', (hpk * 100) + '%'); _cClass(C, 'hf_low', hf, 'low', hpk < 0.35);
    // 伤害方向
    for (let i = this.dmgDirs.length - 1; i >= 0; i--) {
      const d = this.dmgDirs[i];
      d.t -= dt;
      if (d.t <= 0) { d.el.remove(); this.dmgDirs.splice(i, 1); continue; }
      const dx = d.pos.x - pl.pos.x, dz = d.pos.z - pl.pos.z;
      const ang = Math.atan2(dx, -dz) + pl.yaw; // 屏幕角
      d.el.style.transform = `rotate(${ang}rad)`;
      d.el.style.opacity = Math.min(1, d.t);
    }
    // 警觉
    this.alertT -= dt;
    _cStyle(C, 'alert_op', $('alertEdge'), 'opacity', this.alertT > 0 ? 1 : 0);
    // 弹药
    if (w) {
      let wname=ws.bladeEquipped?'战术刀 · '+finish(ws.skinId).name:w.stats.name+(w.stats.suppressed?' · 消音':'');
      let mag=w.mag, magLow=w.mag <= Math.ceil(w.stats.mag * 0.25);
      let res=ws.bladeEquipped?'近战':'/ '+w.reserve;
      if(ws.bladeEquipped){mag='35';res='/ 75';magLow=false;}
      if(pl.mounted){
        const s=pl.mounted;
        wname=s.name;
        mag=Math.round(s.heat*100)+'%'; magLow=!!s.lock;
        res=s.lock?'过热冷却':'热量';
      }
      _cText(C, 'wname', $('weaponName'), wname);
      const m=$('ammoMag'); _cText(C, 'mag', m, String(mag)); _cClass(C, 'mag_low', m, 'low', magLow);
      _cText(C, 'res', $('ammoRes'), res);
      let eq = `<span>[${game.bindLabel('blade')}] 近战刀</span>`;
      for(const k of ['lethal','tactical'])if(pl[k]){
        const held=gr?.kind===k;
        eq+=`<span${held?' style="color:#ffdb87"':''}>[${game.bindLabel('throwSlot')}] ${held?'▶ ':''}${pl[k].name}<b>×${pl[k].count+Number(held)}</b></span>`;
      }
      if (canNight(game)) eq += `<span>[${game.bindLabel('nvg')}] 夜视仪 · ${game.nvg ? (scoped==='thermal'?'热像优先':'开'):'关'}</span>`;
      const s=w.stats;
      if(!ws.bladeEquipped){
        if(s.backupSight)eq+=`<span>[${game.bindLabel('changeOptic')}] 侧瞄 · ${ws.sideAim?'开':'关'}</span>`;
        if(ws.adjustable)eq+=`<span>[${game.bindLabel('changeOptic')}] / [${game.bindLabel('melee')}] / 滚轮 · ${ws.zoomPower}×</span>`;
        else if(s.altOptic)eq+=`<span>[${game.bindLabel('changeOptic')}] ${ws.zoomPower}× · 换镜</span>`;
        if(w.lamp)eq+=`<span>[${game.bindLabel('light')}] 枪灯 · ${w.lightOn?'开':'关'}</span>`;
        if(s.bipod)eq+=`<span>脚架 · ${w.braced?'已展开':'蹲卧静止展开'}</span>`;
        if(w.pairedFeed)eq+=`<span>[${game.bindLabel('device')}] ${w.tube?'独头弹':'鹿弹'} · 左 ${w.leftCount} / 右 ${w.mag-w.leftCount}</span>`;
        if(s.auxiliary)eq+=`<span>[${game.bindLabel('device')}] 下挂 ×${w.aux}</span>`;
        if(s.paired)eq+=`<span>${w.firstFired?'可追击':'双发窗口'}</span>`;
        if(s.lockTime)eq+=`<span>${ws.lockProgress===1?'已锁定':ws.mark?'锁定 '+Math.floor(ws.lockProgress*100)+'%':s.target==='air'?'瞄准敌方空中单位':'瞄准可破坏载具'}</span>`;
        if(w.heat>.6)eq+='<span>积热 · 散布增加</span>';
      }
      if(eq!==this.lastEquip){$('equipRow').innerHTML=eq;this.lastEquip=eq;}
    }
    // Compass follows the rendered view, including third-person and death cameras.
    const forward = game.camera.getWorldDirection(_v);
    const deg = (Math.atan2(forward.x, -forward.z) * 180 / Math.PI + 360) % 360;
    _cStyle(C, 'compass', $('compassStrip'), 'left', Math.round(230 - deg * 4) + 'px');
    const pings = visiblePings(game);
    drawCompass(this.radarCompass, game.camera.position, deg, pings);
    // 字幕
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) $('subtitles').innerHTML = ''; }
    if (this.subT <= 0 && this.subQueue.length) {
      const s = this.subQueue.shift();
      $('subtitles').innerHTML = `<span class="sp">${s.speaker}：</span>${s.text}`;
      this.subT = s.dur;
      game.audio.say(s.text, 1.15, s.speaker.includes('指挥部') ? 0.7 : 0.9);
      if (s.speaker) game.audio.beep(1);
    }
    if (this.announceT > 0) { this.announceT -= dt; if (this.announceT <= 0) { const a = $('announce'); a.style.opacity = 0; a.style.transform = 'translate(-50%, -10px)'; } }
    // 瞄准敌人名称
    const en = $('enemyName');
    let name = '';
    if (pl.alive) {
      const cam = game.camera;
      const d = cam.getWorldDirection(_v);
      let best = 60;
      const wh = game.world.raycast(cam.position, d, 60);
      if (wh) best = wh.t;
      for (const e of game.entities) {
        if (e === pl || !e.alive || e.team === pl.team || !e.hitTest) continue;
        const h = e.hitTest(cam.position, d, best);
        if (h) { name = e.name; best = h.t; }
      }
    }
    _cText(C, 'enemyName', en, name);
    this.drawMinimap(pings, deg * Math.PI / 180);
    this.updatePings(pings);
    this.updateMarkers(pings);
  }

  // ---------- 中键标点：世界内光柱 + 屏幕标记 ----------
  clearPings() {
    this.radarCompass?.clearRect(0,0,460,44);
    if (this.pingObjs) {
      for (const o of this.pingObjs.values()) this.disposePing(o);
      this.pingObjs.clear();
    }
  }
  disposePing(o) {
    const g = o.g;
    if (g.parent) g.parent.remove(g);
    g.traverse(m => {
      if (m.geometry) m.geometry.dispose();
      if (m.material) m.material.dispose();
    });
  }
  updatePings(list = visiblePings(this.game)) {
    const game = this.game;
    if (!list.length && (!this.pingObjs || this.pingObjs.size === 0)) return;
    if (!this.pingObjs) this.pingObjs = new Map();
    const seen = new Set();
    for (const p of list) {
      seen.add(p.id);
      let o = this.pingObjs.get(p.id);
      if (!o) {
        const col = pingInfo(p.kind)[3];
        const g = new THREE.Group();
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 26, 8, 1, true),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.34, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
        );
        beam.position.y = 13; g.add(beam);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.6, 0.85, 32),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; g.add(ring);
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.32),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false })
        );
        gem.position.y = 2.3; g.add(gem);
        g.position.copy(p.pos);
        g.renderOrder = 12;
        // Overlay-only: never enter the world, shadow, reflection or lens passes.
        (this.pingScene??=new THREE.Scene()).add(g);
        for(const m of [beam,ring,gem]){
          m.castShadow=m.receiveShadow=false;
          m.material.onBeforeCompile=shader=>{
            shader.uniforms.uHole=this.pingHole;
            shader.fragmentShader='uniform vec4 uHole;\n'+shader.fragmentShader.replace('void main() {',`void main() {
              if(uHole.z>0. && length((gl_FragCoord.xy-uHole.xy)/uHole.zw)<1.)discard;
            `);
          };
        }
        o = { g, beam, ring, gem, col };
        this.pingObjs.set(p.id, o);
      }
      const remaining = p.dur - p.t;
      const fade = Math.min(1, Math.max(0, remaining / 2));
      const blink = remaining < 2 && Math.sin(p.t * 16) <= 0 ? 0.25 : 1;
      o.gem.rotation.y += 0.045;
      o.gem.position.y = 2.3 + Math.sin(p.t * 2.6) * 0.14;
      const pulse = p.t % 1.2 / 1.2;
      o.ring.scale.setScalar(0.8 + pulse * 1.6);
      o.ring.material.opacity = (1 - pulse) * 0.85 * fade * blink;
      o.beam.material.opacity = 0.3 * fade * blink;
      o.gem.material.opacity = fade * blink;
    }
    for (const [id, o] of this.pingObjs) {
      if (!seen.has(id)) { this.disposePing(o); this.pingObjs.delete(id); }
    }
  }

  drawPingOverlay(renderer,buffer){
    const g=this.game,pass=g.opticPass,box=$('markers');
    const u=(this.pingHole??={value:new THREE.Vector4()}).value;
    u.set(0,0,0,0);
    let mask='';
    if(pass.enabled){
      const {cx,cy,hx,hy,shape}=pass.mask,k=shape?1.48:1.005;
      u.set(cx*buffer.width,cy*buffer.height,k*hx*buffer.width,k*hy*buffer.height);
      mask=`radial-gradient(ellipse ${100*k*hx}% ${100*k*hy}% at ${100*cx}% ${100*(1-cy)}%, transparent 100%, black 100%)`;
    }
    if(this.markerMask!==mask){box.style.maskImage=mask;this.markerMask=mask;}
    if(!this.pingObjs?.size)return;
    const prev=renderer.getRenderTarget(),auto=renderer.autoClear;
    try{renderer.setRenderTarget(buffer);renderer.autoClear=false;renderer.render(this.pingScene,g.camera);}
    finally{renderer.setRenderTarget(prev);renderer.autoClear=auto;}
  }
  // 3D标记
  setMarkers(list) { this.markerList = list; }
  updateMarkers(visible = visiblePings(this.game)) {
    const base = this.markerList || [];
    if (!base.length && !visible.length && (!this.markerEls || Object.keys(this.markerEls).length === 0)) return;
    // 中键标点：和据点标记走同一套投影，屏幕外自动贴边，隔墙也可见
    const pings = [];
    const me = this.game.player;
    if (me) for (const p of visible) {
      pings.push({
        id: 'ping' + p.id,
        pos: p.pos,
        label: pingInfo(p.kind)[2],
        cls: 'ping '+pingInfo(p.kind)[0],
        text: p.name ? `<b>${String(p.name).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}</b>` : '',
      });
    }
    const list = pings.length ? base.concat(pings) : base;
    const box = $('markers');
    if (!this.markerEls) this.markerEls = {};
    const seen = new Set();
    const cam = this.game.camera, pl = this.game.player;
    cam.updateWorldMatrix(true,false);
    for (const m of list) {
      seen.add(m.id);
      let el = this.markerEls[m.id];
      if (!el) { el = document.createElement('div'); box.appendChild(el); this.markerEls[m.id] = el; }
      const cls = 'marker ' + (m.cls || '');
      if (el._cls !== cls) { el._cls = cls; el.className = cls; }
      // The HUD's CSS zoom changes its layout size. Project into percentages of
      // the actual marker layer, not window pixels, and avoid dividing by z=0.
      _v.copy(m.pos).applyMatrix4(cam.matrixWorldInverse);
      const behind = _v.z >= -1e-6;
      if (!behind) _v.applyMatrix4(cam.projectionMatrix);
      const x = behind ? 50 + 100 * Math.atan2(_v.x, Math.max(0,_v.z)) / Math.PI : 50 * (1 + _v.x);
      const y = behind ? 100 : 50 * (1 - _v.y);
      const dist = Math.round(m.pos.distanceTo(pl.pos));
      const left = `clamp(40px, ${clamp(x,0,100)}%, 100% - 40px)`;
      const top = `clamp(60px, ${clamp(y,0,100)}%, 100% - 40px)`;
      if (el._l !== left) { el._l = left; el.style.left = left; }
      if (el._t !== top) { el._t = top; el.style.top = top; }
      const html = `<div class="dia"><span>${m.label || ''}</span></div>${m.text ? m.text + ' ' : ''}${m.hideDist ? '' : dist + 'm'}`;
      if (el._html !== html) { el._html = html; el.innerHTML = html; }
    }
    for (const id in this.markerEls) if (!seen.has(id)) { this.markerEls[id].remove(); delete this.markerEls[id]; }
  }

  drawMinimap(pings = visiblePings(this.game), heading = -this.game.player.yaw) {
    const game = this.game, pl = game.player, world = game.world;
    const ctx = this.mm, S = ctx.canvas.width, R = clamp(world.def.size * .3, 90, 140);
    const scale = S / (R * 2);
    ctx.save();
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(20,24,20,.6)'; ctx.fillRect(0, 0, S, S);
    ctx.translate(S / 2, S / 2);
    // North stays up; only the player's arrow and field of view turn.
    const src = world.topDown;
    const mpp = src.width / world.def.size;
    const sx = (pl.pos.x + world.half) * mpp - R * mpp;
    const sy = (pl.pos.z + world.half) * mpp - R * mpp;
    const sw = R * 2 * mpp;
    const cx0 = Math.max(0, sx), cy0 = Math.max(0, sy);
    const cx1 = Math.min(src.width, sx + sw), cy1 = Math.min(src.height, sy + sw);
    ctx.globalAlpha = 0.9;
    if (cx1 > cx0 && cy1 > cy0) {
      ctx.drawImage(src, cx0, cy0, cx1 - cx0, cy1 - cy0,
        (cx0 - sx) / mpp * scale - R * scale, (cy0 - sy) / mpp * scale - R * scale,
        (cx1 - cx0) / mpp * scale, (cy1 - cy0) / mpp * scale);
    }
    ctx.globalAlpha = 1;
    drawHotspots(ctx, game.fireRadar?.waves(game.time), scale, pl.pos.x, pl.pos.z, game.fireRadar?.sample(game.time));
    ctx.save(); ctx.rotate(heading);
    ctx.fillStyle = 'rgba(225,245,160,.1)';
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(-S*.45,-S*.72); ctx.lineTo(S*.45,-S*.72); ctx.closePath(); ctx.fill();
    ctx.restore();
    const dot = (x, z, color, r = 4, tri = false, yaw = 0) => {
      const px = (x - pl.pos.x) * scale, pz = (z - pl.pos.z) * scale;
      ctx.save(); ctx.translate(px, pz);
      ctx.fillStyle = color;
      if (tri) { ctx.rotate(-yaw); ctx.beginPath(); ctx.moveTo(0, -r * 1.4); ctx.lineTo(r, r); ctx.lineTo(-r, r); ctx.closePath(); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); }
      ctx.restore();
    };
    // 目标点
    const mode = game.mode;
    if (mode && mode.flags) for (const f of mode.flags) {
      const px = (f.pos.x - pl.pos.x) * scale, pz = (f.pos.z - pl.pos.z) * scale;
      ctx.save(); ctx.translate(px, pz);
      ctx.fillStyle = f.owner === pl.team ? '#4fb4ff' : f.owner ? '#ff4a3d' : '#fff';
      ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillText(t(f.name), 0, 1);
      ctx.restore();
    }
    if (mode && mode.minimapMarkers) for (const m of mode.minimapMarkers()) dot(m.x, m.z, m.color || '#ffb400', 5);
    const uav = mode && mode.uavActive && mode.uavActive(pl.team);
    for (const e of game.entities) {
      if (e === pl || !e.alive || !e.pos) continue;
      // 空中单位（直升机）对小地图常显：地面上的人才知道该往天上打
      if (e.isAir) { dot(e.pos.x, e.pos.z, e.team === pl.team && !(mode && mode.ffa) ? '#4fb4ff' : '#ff3b30', 5); continue; }
      if (e.team === pl.team && !(mode && mode.ffa)) dot(e.pos.x, e.pos.z, '#4fb4ff', 3.5, true, e.yaw || 0);
      else {
        if (uav) dot(e.pos.x, e.pos.z, '#ff3b30', 4);
      }
    }
    drawMapPings(ctx, pings, pl.pos, R, S/2);
    ctx.rotate(heading);
    ctx.fillStyle = '#d4f24a'; ctx.strokeStyle = '#202810'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0,-9); ctx.lineTo(6,6); ctx.lineTo(0,3); ctx.lineTo(-6,6); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    if (uav) { ctx.strokeStyle = 'rgba(212,242,74,.6)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, S - 2, S - 2); }
  }

  showScoreboard(v) {
    const el = $('scoreboard');
    if (!v) { el.classList.add('hidden'); return; }
    const mode = this.game.mode;
    if (!mode || !mode.scoreboardHTML) return;
    el.innerHTML = mode.scoreboardHTML();
    el.classList.remove('hidden');
  }
}