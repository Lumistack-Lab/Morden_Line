import {mountTeams,setTeamLevel} from './squads.js';
import {areas} from './neonLayout.js';
function areaPicker(o){
  return `<label class="areaChoice" ${o.map==='neon'?'':'hidden'}>作战区域 <select aria-label="作战区域">${areas.map(([n,text])=>`<option value="${n}" ${(o.areas??7)===n?'selected':''}>${text}</option>`).join('')}<option disabled>老城巷 + 主城区 · 不相连</option></select></label>`;
}
function areaEvents(root,o,push){
  const field=root.querySelector('.areaChoice');if(!field)return;
  field.querySelector('select').onchange=e=>{o.areas=+e.target.value;push?.();};
  root.querySelectorAll('.segnet[data-k=map] div,.mapc').forEach(b=>b.addEventListener('click',()=>{
    field.hidden=(b.dataset.v||b.dataset.map)!=='neon';
  }));
}
import {openOutfit,outfitFrame} from './wardrobe.js';
import {costumeGear} from './operators.js';
import {releaseSuit} from './costume.js';
import {replayMenu} from './replay.js';
import {capturePicker} from './record.js';
import {directorMenu} from './director.js';
import {encodeKit,decodeKit,encodeGun,withGunCode} from './kitCode.js';
import {store} from './storage.js';
import {workbench} from './workbench.js';
import {drawReticle,reticleDefaults} from './reticle.js';
import { consolePanel } from './orders.js';
import { bladeDrawer, finish } from './blade.js';
import {selectSpeaker} from './audio.js';
import { openLocker } from './locker.js';
import { PRESETS, qualityLabel } from './quality.js';
import { setLang } from './i18n.js';
// 菜单系统：主菜单、战役简报、多人大厅、配装、枪匠、设置、暂停、结算
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPONS, MAX_CLASSES, PRIMARY_ORDER, SECONDARY_ORDER, SLOT_NAMES, ATTACHMENTS, CAMOS, computeStats, statBars, PERKS, LETHALS, TACTICALS, KILLSTREAKS, MP_MAPS, MP_MODES, HELMETS, VESTS, attachmentAllowed, findAttachment } from './data.js';
import { buildGun } from './gunmodel.js';
import { createSoldierModel, animateSoldier } from './soldier.js';
import { mat, camoSwatch } from './materials.js';
import { damp, fmtTime } from './util.js';
import { buildNetCfg } from './netmatch.js';
import { BIND_ACTIONS, BIND_GROUPS, bindLabel, keyName } from './keybinds.js';

const modeNotice = mode => `<div class="modeNotice" role="status" ${mode==='dom'||mode==='campaign'?'':'hidden'} style="margin:6px 0;color:#ffcc82;font-size:13px;line-height:1.5">该模式并不是目前主推内容，体验效果可能不佳</div>`;
const NET_MODE_NAMES = { tdm: '团队死斗', dom: '占领', ffa: '自由混战' };

const DIFF_NAMES = ['新兵', '正规军', '老兵'];
// AI 强度档位：-1 禁用。拍摄规则由房主广播。
const filmInfo='敌方 AI 90 血、降两档 · 敌方爆炸减半 · 闪光短闪';
const AI_LEVELS = [
  [-1,'Off 关闭','不生成 AI，保留人数设置，仅限真人或独自探索。'],
  [0,'Min 入门','基础反应 660 ms · 瞄准 560 ms · 转向上限 105°/秒，适合练习。'],
  [1,'Med 标准','基础反应 520 ms · 瞄准 440 ms · 转向上限 130°/秒，巡查与搜索。'],
  [2,'High 进阶','基础反应 340 ms · 瞄准 280 ms · 转向上限 195°/秒，会利用楼层和固定设施。'],
  [3,'Max 精英','基础反应 250 ms · 瞄准 210 ms · 转向上限 245°/秒，会使用战略支援。'],
  [4,'Ultra 极限','基础反应 190 ms · 瞄准 160 ms · 转向上限 295°/秒，仍受武器举枪时间和视线限制。'],
];
const aiHelp = v => (AI_LEVELS.find(x=>x[0]===Number(v)) || AI_LEVELS[2])[2];
const aiLevelName = v => (AI_LEVELS.find(x => String(x[0]) === String(v)) || AI_LEVELS[1])[1];


// 地图缩略插画（内联SVG）
const MAP_ART = {
  dune: `<svg viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2c98a"/><stop offset="1" stop-color="#b3773d"/></linearGradient></defs><rect width="300" height="150" fill="url(#gd)"/><circle cx="230" cy="40" r="18" fill="#fff4d6" opacity=".9"/><path d="M0 110 L20 110 20 80 60 80 60 95 75 95 75 70 95 70 95 60 105 60 105 70 120 70 120 100 150 100 150 75 190 75 190 90 210 90 210 65 235 65 235 90 260 90 260 78 300 78 300 150 0 150Z" fill="#6b4520"/><path d="M85 60 Q100 40 115 60Z" fill="#6b4520"/><rect x="98" y="30" width="4" height="30" fill="#6b4520"/></svg>`,
  frost: `<svg viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe7ee"/><stop offset="1" stop-color="#8395a6"/></linearGradient></defs><rect width="300" height="150" fill="url(#gf)"/><path d="M0 70 L50 40 90 65 140 30 200 70 250 45 300 65 300 150 0 150Z" fill="#b8c5d2"/><rect x="30" y="80" width="40" height="45" fill="#46566a"/><ellipse cx="50" cy="80" rx="20" ry="5" fill="#56677b"/><rect x="90" y="70" width="50" height="55" fill="#3b4a5c"/><ellipse cx="115" cy="70" rx="25" ry="6" fill="#4d5d70"/><rect x="170" y="45" width="6" height="80" fill="#3b4a5c"/><rect x="190" y="90" width="100" height="35" fill="#34414f"/><rect x="0" y="125" width="300" height="25" fill="#eef3f7"/></svg>`,
  neon: `<svg viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice"><rect width="300" height="150" fill="#0d0f2a"/><rect x="10" y="30" width="50" height="120" fill="#16183a"/><rect x="70" y="10" width="45" height="140" fill="#1b1d45"/><rect x="125" y="50" width="60" height="100" fill="#15173a"/><rect x="195" y="20" width="40" height="130" fill="#1d2050"/><rect x="245" y="45" width="55" height="105" fill="#14163a"/><rect x="20" y="60" width="30" height="6" fill="#ff3fa4"/><rect x="80" y="40" width="25" height="5" fill="#3ff4ff"/><rect x="135" y="70" width="40" height="6" fill="#ffdd3f"/><rect x="205" y="55" width="20" height="30" fill="none" stroke="#ff3fa4" stroke-width="2"/><rect x="255" y="80" width="35" height="5" fill="#3ff4ff"/><rect x="0" y="130" width="300" height="20" fill="#20234f" opacity=".8"/><g stroke="#8fa0ff" stroke-width=".6" opacity=".35"><line x1="30" y1="0" x2="25" y2="20"/><line x1="120" y1="10" x2="115" y2="30"/><line x1="220" y1="0" x2="215" y2="20"/><line x1="270" y1="30" x2="265" y2="50"/><line x1="160" y1="20" x2="155" y2="40"/></g></svg>`,
  yard: `<svg viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb05a"/><stop offset=".6" stop-color="#c8554a"/><stop offset="1" stop-color="#4a2437"/></linearGradient></defs><rect width="300" height="150" fill="url(#gy)"/><circle cx="80" cy="85" r="26" fill="#ffe0a0" opacity=".8"/><path d="M180 20 L185 20 185 125 180 125Z M150 22 L280 22 280 27 150 27Z M240 27 L242 60 238 60Z" fill="#2c1824"/><rect x="0" y="95" width="70" height="30" fill="#6a2a24"/><rect x="75" y="100" width="70" height="25" fill="#24425e"/><rect x="20" y="70" width="70" height="25" fill="#2d4a2d"/><rect x="150" y="90" width="80" height="35" fill="#8a4a1e"/><rect x="235" y="98" width="65" height="27" fill="#3a3e44"/><rect x="0" y="125" width="300" height="25" fill="#2a1a22"/></svg>`,
  airfield: `<svg viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gaf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c98f"/><stop offset=".55" stop-color="#c98a63"/><stop offset="1" stop-color="#4a3a32"/></linearGradient></defs><rect width="300" height="150" fill="url(#gaf)"/><circle cx="66" cy="47" r="14" fill="#ffe8b8" opacity=".95"/><path d="M0 82 L42 66 82 76 128 58 178 74 224 62 268 76 300 70 300 92 0 92Z" fill="#7a6752" opacity=".55"/><rect x="0" y="90" width="300" height="60" fill="#8c7a64"/><path d="M112 150 L136 92 176 92 200 150Z" fill="#3a3b40"/><path d="M150 150 L155 92 160 92 164 150Z" fill="#e0dcc8" opacity=".85"/><rect x="18" y="84" width="46" height="26" fill="#4c535c"/><ellipse cx="41" cy="84" rx="23" ry="6" fill="#5d6670"/><rect x="70" y="88" width="38" height="22" fill="#424950"/><ellipse cx="89" cy="88" rx="19" ry="5" fill="#525b64"/><rect x="238" y="52" width="9" height="58" fill="#3e444b"/><rect x="231" y="46" width="23" height="12" fill="#59626b"/><rect x="231" y="46" width="23" height="3" fill="#8fa0ad"/><rect x="0" y="124" width="300" height="26" fill="#6d5c4a"/><path d="M0 126 L300 126" stroke="#b9a98c" stroke-width="1" opacity=".5"/></svg>`,
};

const FX_LABEL = {
  recoilV: ['垂直后坐力', -1], recoilH: ['水平后坐力', -1], ads: ['开镜时间', -1], range: ['有效射程', 1], mobility: ['移动速度', 1],
  mag: ['弹匣容量', 1], reload: ['换弹时间', -1], hip: ['腰射扩散', -1], sprintFire: ['冲刺后射击延迟', -1],
};
function fxList(fx) {
  const out = [];
  for (const k in fx) {
    const v = fx[k];
    if (FX_LABEL[k]) {
      const [n, dir] = FX_LABEL[k];
      const pct = Math.round((v - 1) * 100);
      const good = pct * dir > 0;
      out.push(`<span style="color:${good ? '#8fe06a' : '#ff6a5a'}">${good ? '▲' : '▼'} ${n} ${pct > 0 ? '+' : ''}${pct}%</span>`);
    } else if (k === 'suppressed') out.push('<span style="color:#8fe06a">▲ 雷达隐身</span>');
    else if (k === 'flashHide') out.push('<span style="color:#8fe06a">▲ 隐藏枪口火光</span>');
    else if (k === 'zoom') out.push(`<span style="color:#ccc">● 放大倍率 ${v}x</span>`);
    else if (k === 'laser') out.push('<span style="color:#ccc">● 可见激光</span>');
  }
  return out.join('');
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Menu {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('menu');
    this.overlayOpen = false;
    this.camTarget = { pos: new THREE.Vector3(-0.3, 1.45, 4.2), look: new THREE.Vector3(0.6, 1.15, 0) };
    this.camLook = this.camTarget.look.clone();
    this.gunRotY = -Math.PI / 2; this.gunRotX = 0; this.gunSpin = true;
    this.lobby = { filming:0, mode: 'tdm', map: 'dune', diff: 1, allies: 5, enemies: 6, time: 10 };
    this.campDiff = 1;
    this.selClass = Math.min(Math.max(0, game.profile.selClass || 0), Math.max(0, (game.profile.classes?.length || 1) - 1));
    this.buildScene();
    this.el.addEventListener('pointerdown', () => game.audio.init());
    this.el.addEventListener('mouseover', e => { const t = e.target.closest('.mbtn,.btn,.pick,.cls,.slotc,.gs-att,.gs-slot,.mode,.mapc,.diff'); if (t && t !== this._hov) { this._hov = t; game.audio.ui('hover'); } });
    this.el.addEventListener('click', e => { if (e.target.closest('.mbtn,.btn,.pick,.cls,.slotc,.gs-att,.gs-slot,.mode,.mapc,.diff,.seg div,.camo')) game.audio.ui('click'); });
    window.addEventListener('keydown', e => {
      if (this._keybindCapture) return;
      if (e.code !== 'Escape' || e.repeat) return;
      if (this.back()) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    // 枪匠拖拽旋转
    let drag = null;
    this.el.addEventListener('pointerdown', e => { if (this.screen==='gunsmith' && e.target.closest('.bench-stage') && !e.target.closest('button')) { drag = { x: e.clientX, y: e.clientY }; this.gunSpin = false; } });
    window.addEventListener('pointermove', e => { if (drag) { this.gunRotY += (e.clientX - drag.x) * 0.01; this.gunRotX = Math.max(-0.6, Math.min(0.6, this.gunRotX + (e.clientY - drag.y) * 0.006)); drag.x = e.clientX; drag.y = e.clientY; } });
    window.addEventListener('pointerup', () => { drag = null; });
    this.el.addEventListener('wheel', e => {
      if(this.screen!=='gunsmith'||!e.target.closest('.bench-stage')||e.ctrlKey)return;
      e.preventDefault();
      const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?240:1);
      this.gsZoom=Math.max(.8,Math.min(4.2,this.camTarget.pos.z+Math.max(-.16,Math.min(.16,dy*.001))));
      this.camTarget.pos.z=this.gsZoom;
    }, { passive:false });
    // 局域网联机：对局控制信号（任何界面下收到即开局）
    game.net.on('start', cfg => this.game.startGame('net', cfg));
    game.net.on('err', msg => { if (this.screen === 'netLobby' || this.screen === 'netRoom') this.showNetMsg(msg); });
    game.net.on('lobby', room => {
      if (this.screen === 'netRoom') this.showNetRoom();
      else if (this.screen === 'netLobby' && this._netWantRoom) { this._netWantRoom = false; this.showNetRoom(); }
    });
    game.net.on('closed', () => { if (this.screen === 'netRoom' || this.screen === 'netLobby') this.showNetMsg('与服务器连接已断开'); });
  }

  // ---------------- 3D 场景 ----------------
  buildScene() {
    const game = this.game;
    const s = this.scene3d = new THREE.Scene();
    s.background = new THREE.Color(0x06080a);
    s.fog = new THREE.FogExp2(0x06080a, 0.07);
    const pm = new THREE.PMREMGenerator(game.renderer);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.3;
    pm.dispose();
    const cam = this.camera3d = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.05, 100);
    cam.position.copy(this.camTarget.pos);
    const plane = (w, h, m, sc) => {
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / sc, uv.getY(i) * h / sc);
      const me = new THREE.Mesh(g, m); me.receiveShadow = true; return me;
    };
    const floor = plane(40, 40, mat('concreteDark'), 3); floor.rotation.x = -Math.PI / 2; s.add(floor);
    const wall = plane(40, 12, mat('concreteDark'), 3); wall.position.set(0, 6, -5); s.add(wall);
    // 道具：箱子、沙袋、油桶
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('crate')); crate.position.set(-1.4, 0.5, -1.6); crate.rotation.y = 0.3; crate.castShadow = crate.receiveShadow = true; s.add(crate);
    const crate2 = crate.clone(); crate2.scale.setScalar(0.7); crate2.position.set(-1.35, 1.35, -1.6); crate2.rotation.y = 0.7; s.add(crate2);
    const case1 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 0.5), mat('darkMetal')); case1.position.set(2.4, 0.175, -1.2); case1.rotation.y = -0.4; case1.castShadow = true; s.add(case1);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 20), mat('containerGreen')); barrel.position.set(2.9, 0.45, -2.4); barrel.castShadow = true; s.add(barrel);
    const sb = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.5, 4, 8).rotateZ(Math.PI / 2), mat('sandbag'));
    for (let i = 0; i < 5; i++) { const b = sb.clone(); b.position.set(-3 + (i % 3) * 0.75 + (i > 2 ? 0.37 : 0), 0.18 + (i > 2 ? 0.32 : 0), -2.6); b.castShadow = true; s.add(b); }
    // 灯光
    const key = new THREE.SpotLight(0xffe2c0, 60, 20, 0.55, 0.6, 1.4);
    key.position.set(3, 5, 4); key.target.position.set(0.6, 1, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005;
    s.add(key, key.target);
    const rim = new THREE.SpotLight(0x6aa8ff, 70, 20, 0.6, 0.7, 1.3);
    rim.position.set(-3, 4, -3); rim.target.position.set(0.6, 1.2, 0); s.add(rim, rim.target);
    const rim2 = new THREE.PointLight(0xffa040, 6, 8, 1.5); rim2.position.set(3.5, 1.2, -1.5); s.add(rim2);
    this.fireLight = rim2;
    s.add(new THREE.HemisphereLight(0x8090a0, 0x201810, 0.25));
    // 浮尘
    const N = 400, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 10; pos[i * 3 + 1] = Math.random() * 4; pos[i * 3 + 2] = (Math.random() - 0.5) * 8; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; const dc = dot.getContext('2d'); const gr = dc.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); dc.fillStyle = gr; dc.fillRect(0, 0, 32, 32);
    this.dust = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.025, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe0c0 }));
    s.add(this.dust);
    // 枪械展示
    this.gunHolder = new THREE.Group(); this.gunHolder.position.set(0, 1.25, 0); s.add(this.gunHolder);
    const gl = new THREE.SpotLight(0xffffff, 45, 6, 0.6, 0.5, 1.2); gl.position.set(0.6, 2.8, 1.6); gl.target = this.gunHolder; s.add(gl);
    const gl2 = new THREE.PointLight(0x9fc4ff, 4, 5, 1.5); gl2.position.set(-1, 1.6, 1.2); s.add(gl2);
    this.gunLight = gl; gl.visible = false; this.gunLight2 = gl2; gl2.visible = false;
    this.soldierAnim = { speed: 0, phase: 0, crouch: 0, pitch: -0.12, dead: false, recoil: 0 };
    this.setSoldier(this.game.profile.classes[this.selClass]);
  }
  setSoldier(cls) {
    const key = [cls.primary, JSON.stringify(cls.patt), cls.pcamo, cls.helmet, cls.vest,cls.model||'standard',!!cls.tint].join('|');
    if (this.soldierKey === key) {this.soldier.costume?.paint(cls.tint);return;}
    this.soldierKey = key;
    if (this.soldier) {this.scene3d.remove(this.soldier.root);releaseSuit(this.soldier);}
    const p = this.soldier = createSoldierModel('ally', cls.primary, cls.patt, cls.pcamo, costumeGear(cls));
    p.root.position.set(0.95, 0, 0.2);
    p.root.rotation.y = Math.PI - 0.95;
    this.scene3d.add(p.root);
  }
  showGun(id, att, camo) {
    const key = id + JSON.stringify(att) + camo;
    if (this.gunKey === key) return;
    this.gunKey = key;
    if(this.gun)this.gunHolder.remove(this.gun);
    // Geometries shared by the builder stay alive. Keep a small hot cache for hovering back and forth.
    const cache=this.gunPreviewCache??=new Map();
    if(cache.has(key)){this.gun=cache.get(key);this.gunHolder.add(this.gun);return;}
    const info = buildGun(id, att, camo);
    const g = new THREE.Group(); g.add(info.group);
    const box = new THREE.Box3().setFromObject(info.group);
    const c = box.getCenter(new THREE.Vector3());
    info.group.position.sub(c);
    const size = box.getSize(new THREE.Vector3());
    const sc = 1.25 / Math.max(size.x, size.y, size.z);
    g.scale.setScalar(Math.min(2.2, sc));
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    this.gun=g;this.gunHolder.add(g);cache.set(key,g);
    if(cache.size>8){const oldest=cache.keys().next().value;const evicted=cache.get(oldest);cache.delete(oldest);evicted.traverse(o=>o.geometry?.dispose());}
  }
  setCam(kind) {
    this.camKind = kind;
    const T = this.camTarget;
    if (kind === 'gunsmith') { T.pos.set(0, 1.3, this.gsZoom || 1.45); T.look.set(0, 1.22, 0); }
    else if (kind === 'loadout') { T.pos.set(-1.1, 1.35, 3.5); T.look.set(-0.55, 1.1, 0); }
    else if (kind === 'lobby') { T.pos.set(-1.2, 1.2, 3.8); T.look.set(-0.3, 1.2, 0); }
    else { T.pos.set(-0.3, 1.45, 4.2); T.look.set(0.6, 1.15, 0); }
    const gs = kind === 'gunsmith';
    this.gunHolder.visible = gs; this.gunLight.visible = gs; this.gunLight2.visible = gs;
    if (this.soldier) this.soldier.root.visible = !gs;
    if (gs) { this.gunSpin = true; this.gunRotX = 0.05; }
  }
  update(dt) {
    const t = performance.now() * 0.001;
    if(this.soldier)outfitFrame(this,dt);
    const cam = this.camera3d, T = this.camTarget;
    cam.position.x = damp(cam.position.x, T.pos.x + Math.sin(t * 0.3) * 0.04, 4, dt);
    cam.position.y = damp(cam.position.y, T.pos.y + Math.sin(t * 0.4) * 0.02, 4, dt);
    cam.position.z = damp(cam.position.z, T.pos.z, 4, dt);
    this.camLook.x = damp(this.camLook.x, T.look.x, 4, dt); this.camLook.y = damp(this.camLook.y, T.look.y, 4, dt); this.camLook.z = damp(this.camLook.z, T.look.z, 4, dt);
    cam.lookAt(this.camLook);
    if (this.soldier && this.soldier.root.visible) {
      const a = this.soldierAnim;
      a.pitch = -0.1 + Math.sin(t * 1.3) * 0.015;
      animateSoldier(this.soldier, a, dt);
      this.soldier.torso.rotation.z = Math.sin(t * 0.9) * 0.015;
      this.soldier.hips.position.y = 0.95 + Math.sin(t * 2.6) * 0.004;
    }
    if (this.gunHolder.visible) {
      if (this.gunSpin) this.gunRotY += dt * 0.35;
      this.gunHolder.rotation.y = damp(this.gunHolder.rotation.y, this.gunRotY, 8, dt);
      this.gunHolder.rotation.x = damp(this.gunHolder.rotation.x, this.gunRotX, 8, dt);
      const locker=this.screen==='locker', aspect=cam.aspect, halfH=Math.tan(cam.fov*Math.PI/360)*T.pos.z;
      this.gunHolder.position.x=locker?halfH*aspect*(innerWidth<830 ? .38 : .31):0;
      this.gunHolder.position.y=1.25+Math.sin(t*1.2)*.01+(locker?halfH*.12:0);
      this.gunHolder.scale.setScalar(locker?Math.min(1.28,aspect*.54):Math.min(1.15,aspect*.475));
      if(this.screen==='gunsmith'){this.gunHolder.position.x=-.065*halfH*aspect;this.gunHolder.position.y=1.24+halfH*.12;}

    }
    const p = this.dust.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * 0.03; if (y > 4) y = 0;
      p.setXYZ(i, p.getX(i) + Math.sin(t * 0.5 + i) * dt * 0.02, y, p.getZ(i));
    }
    p.needsUpdate = true;
    this.fireLight.intensity = 5 + Math.sin(t * 13) * 0.8 + Math.sin(t * 7.3) * 0.8;
  }
  onResize() {
    this.camera3d.aspect = window.innerWidth / window.innerHeight;
    this.camera3d.updateProjectionMatrix();
  }

  // ---------------- 工具 ----------------
  confirmAi(count, action) {
    if(this._dismissAi)return Promise.resolve(false);
    const dialog=document.createElement('dialog');
    dialog.id='aiLimit';dialog.setAttribute('aria-labelledby','aiLimitTitle');
    dialog.innerHTML=`<h2 id="aiLimitTitle">AI 人数较多</h2>
      <p>已设置 <strong>${Number(count)}</strong> 个 AI，超过 30 个可能导致卡顿。</p>
      <div><button type="button" class="btn ghost" data-cancel autofocus>返回调整</button>
      <button type="button" class="btn" data-continue>仍要${action}</button></div>`;
    this.el.append(dialog);
    return new Promise(resolve=>{
      const finish=ok=>{
        this._dismissAi=null;dialog.close();dialog.remove();resolve(ok);
      };
      this._dismissAi=()=>finish(false);
      dialog.oncancel=e=>{e.preventDefault();finish(false);};
      dialog.querySelector('[data-cancel]').onclick=this._dismissAi;
      dialog.querySelector('[data-continue]').onclick=()=>finish(true);
      dialog.showModal();
    });
  }
  render(html, cls = 'dim', screen = '') {
    this._dismissAi?.();
    this._releaseCapture && this._releaseCapture();   // 换页时结束正在监听的改键
    this._pickerClose = null;
    this.screen = screen;
    this.el.innerHTML = `<div class="screen ${cls}">${html}</div>`;
    const page=this.el.firstChild;
    this.bindBack(page);
    return page;
  }
  on(root, sel, fn) { root.querySelectorAll(sel).forEach((el, i) => el.addEventListener('click', e => fn(el, e, i))); }
  hide() {
    this._dismissAi?.();
    this._releaseCapture && this._releaseCapture();
    this._releaseCapture = null;
    this.el.innerHTML = '';
    this.screen = '';
    this.overlayOpen = false;
  }
  bindBack(page) {
    const action=page.querySelector('[data-a="back"],[data-a="kbback"],[data-a="leave"],[data-a="close"],[data-action="back"]');
    if (!action)return;
    action.type='button';action.title='返回 · Esc';action.classList.add('navReturn');
    action.addEventListener('click',e=>{e.stopImmediatePropagation();this.back();},true);
  }
  back() {
    if(this._dismissAi){this._dismissAi();return true;}
    if (this._pickerClose) { this._pickerClose(); return true; }
    const screen = this.screen;
    if (!screen || screen === 'main' || screen === 'loading') return false;
    if (screen === 'director' || screen === 'campaign' || screen === 'training' || screen === 'lobby' || screen === 'netHelp') { this.showMain(); return true; }
    if(screen==='orders'){this.closeOrders();return true;}
    if (screen === 'netLobby') {
      if (this._netTimer) clearInterval(this._netTimer);
      this._netTimer = null;
      this.showMain(); return true;
    }
    if (screen === 'netRoom') {
      this.game.net.leave(); this._netWantRoom = false; this.showNetLobbyUI(); return true;
    }
    if (screen === 'loadout') { this.backFromLoadout(); return true; }
    if (screen === 'gunsmith') { this.gsSlot = null; this.showLoadouts(); return true; }
    if (screen === 'outfit') {this.game.saveProfile();this.showLoadouts();return true;}
    if (screen === 'locker') { this.showLoadouts(); return true; }
    if (screen === 'settings') { if (this.settingsFrom === 'pause') this.showPause(); else this.showMain(); return true; }
    if (screen === 'keybinds') { this._releaseCapture?.(); this.showSettings(this.keybindFrom || 'main',this.settingsCategory||'controls'); return true; }
    if (screen === 'pause') {
      if (performance.now() - this.pauseAt > 300) this.resume();
      return true;
    }
    if (screen === 'classSelect') { this.hideClassSelect(); return true; }
    if (screen === 'results') { this.overlayOpen = false; this.game.exitToMenu(); return true; }
    return false;
  }
  closeOrders(resume=false) {
    this.overlayOpen=false;
    if(this.consoleFromPause && !resume)this.showPause();else this.resume();
  }
  openFieldKit() {
    const g=this.game;
    if(g.mode?.isNet||g.playMode==='spectator'||!g.player?.alive)return;
    this.overlayOpen=true;g.editingKit=true;this.selClass=g.profile.selClass;
    g.hud.show(false);this.showLoadouts('field');
  }
  closeFieldKit(apply) {
    const g=this.game;g.editingKit=false;this.overlayOpen=false;this.loadoutFrom='main';
    if(apply){
      const c=g.profile.classes[this.selClass];g.profile.selClass=this.selClass;g.saveProfile();
      g.player.equip({primary:{id:c.primary,att:c.patt,camo:c.pcamo},secondary:{id:c.secondary,att:c.satt,camo:c.scamo},
        lethal:c.lethal,tactical:c.tactical,gear:costumeGear(c),blade:c.blade,perks:[...c.perks]});
      if(g.mode.nextLoadout)g.mode.nextLoadout=g.player.loadout;
    }
    g.hud.show(true);g.renderPass.scene=g.scene;g.renderPass.camera=g.camera;
    if(apply)this.resume();else this.showPause();
  }
  backFromLoadout() {
    if(this.game.editingKit){this.closeFieldKit(false);return;}
    if (this.loadoutFrom === 'lobby') this.showLobby();
    else if (this.loadoutFrom === 'netRoom') this.showNetRoom();
    else if (this.loadoutFrom === 'training') this.showTraining();
    else if (this.loadoutFrom === 'pause') this.showPause();
    else this.showMain();
  }
  level() {
    const xp = this.game.profile.xp || 0;
    const lv = Math.min(55, Math.floor(Math.sqrt(xp / 300)) + 1);
    const a = Math.pow(lv - 1, 2) * 300, b = Math.pow(lv, 2) * 300;
    return { lv, frac: lv >= 55 ? 1 : (xp - a) / (b - a), xp };
  }
  playerCard() {
    const L = this.level();
    return `<div class="player-card"><div class="lvl">${L.lv}</div><div><div style="font-weight:700;letter-spacing:2px">指挥官</div><div style="font-size:11px;color:#999">等级 ${L.lv} · ${L.xp} XP</div><div class="xpbar"><div style="width:${Math.round(L.frac * 100)}%"></div></div></div></div>`;
  }
  showLoadingOverlay(text) {
    this.render(`<div style="margin:auto;text-align:center"><div class="logo"><div class="l1">现代战线</div><div class="l2">MODERN FRONTLINE</div></div><div class="load-bar" style="width:420px;margin:0 auto"><div style="height:100%;width:100%;background:var(--acc);animation:ldpulse 1s infinite"></div></div><div style="margin-top:14px;color:#999;letter-spacing:3px;font-size:13px">${esc(text)}</div></div><style>@keyframes ldpulse{0%{opacity:.2}50%{opacity:1}100%{opacity:.2}}</style>`, 'solid', 'loading');
  }

  // ---------------- 主菜单 ----------------
  showMain() {
    this.recordChoice=null;
    this.setCam('main');
    this.setSoldier(this.game.profile.classes[this.game.profile.selClass || 0]);
    const best = this.game.profile.campaignBest;
    // 主菜单右下角的按键提示跟着自定义键位走
    const kbd1 = a => `<span class="kbd">${this.game.bindLabel(a)}</span>`;
    const kbdMv = () => {
      const k = ['fwd', 'left', 'back', 'right'].map(a => this.game.bindLabel(a));
      return `<span class="kbd">${k.join('') === 'WASD' ? 'WASD' : k.join(' ')}</span>`;
    };
    const r = this.render(`
      <div class="menu-left">
        <button class="btn ghost small" data-replays data-i18n-skip style="align-self:flex-start;color:#8ce5dc">▶ ${this.game.settings.language==='en'?'Replay':'对局回放'}</button>
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><div class="menu-title">现代战线</div><button data-a="director" class="btn ghost small" data-i18n-skip style="font-size:13px;border-left:2px solid #79e1d3;letter-spacing:1px">▷ ${this.game.settings.language==='en'?'Director':'导演机位'}</button></div>
        <div class="menu-sub">MODERN FRONTLINE</div>
        <div class="mbtn" data-a="campaign"><div class="ico">◈</div><div><div class="mt">战役</div><div class="md">行动代号：午夜清道夫 ${best ? '· 最佳 ' + fmtTime(best) : ''}</div></div></div>
        <div class="mbtn" data-a="mp"><div class="ico">⚔</div><div><div class="mt">多人对战</div><div class="md">团队死斗 · 自由混战 · 占领（对战AI）</div></div></div>
        <div class="mbtn" data-a="range"><div class="ico">◎</div><div><div class="mt">射击训练场</div><div class="md">固定靶 · 移动靶 · 没有敌人 · 熟悉枪械</div></div></div>
        <div class="mbtn" data-a="net"><div class="ico">⇄</div><div><div class="mt">局域网 / 跨局域网联机</div><div class="md">团队死斗 · 自由混战 · FRP 直连</div></div></div>
        <div class="mbtn" data-a="loadout"><div class="ico">⚙</div><div><div class="mt">武器装备</div><div class="md">自定义配装 · 枪匠 · 技能 · 战略支援</div></div></div>
        <div class="mbtn" data-a="settings"><div class="ico">☰</div><div><div class="mt">设置</div><div class="md">画面 · 操作 · 音频</div></div></div>
      </div>
      ${this.playerCard()}
      ${this.game.lastClip?`<button class="btn small ghost" data-last-clip data-i18n-skip style="position:absolute;right:40px;bottom:135px">${this.game.settings.language==='en'?'Save last clip':'保存上段录像'}</button>`:''}
      <div style="position:absolute;right:40px;bottom:30px;text-align:right;font-size:12px;color:#777;line-height:1.9;pointer-events:none;max-width:52vw">
        <div>${kbdMv()}移动 ${kbd1('sprint')}冲刺 ${kbd1('crouch')}蹲/滑铲 ${kbd1('jump')}跳跃 ${kbd1('reload')}换弹 ${kbd1('melee')}近战 ${kbd1('blade')}持刀</div>
        <div>${kbd1('lethal')}致命装备 ${kbd1('tactical')}战术装备 ${kbd1('interact')}互动 ${kbd1('ping')}标点 ${kbd1('map')}战术地图 ${kbd1('nvg')}夜视仪 ${kbd1('support')}战略轮盘 ${kbd1('throwSlot')}投掷物 ${kbd1('prone')}趴下 · Enter 聊天/麦克风 ${kbd1('scoreboard')}记分板</div>
        <div style="color:#555;margin-top:6px">现代战线 v2.4.5 · ${kbd1('commands')} 单机指令</div>
      </div>`, 'dim', 'main');
    this.on(r,'[data-replays]',()=>replayMenu(this));
    this.on(r,'[data-last-clip]',()=>this.game.lastClip?.save());
    this.on(r, '[data-a]', el => {
      const a = el.dataset.a;
      if (a === 'campaign') this.showCampaign();
      else if (a === 'mp') this.showLobby();
      else if (a === 'director') directorMenu(this);
      else if (a === 'range') this.showTraining();
      else if (a === 'net') this.showNetLobby();
      else if (a === 'loadout') this.showLoadouts('main');
      else if (a === 'settings') this.showSettings('main');
    });
  }

  // ---------------- 战役简报 ----------------
  showCampaign() {
    this.setCam('lobby');
    const best = this.game.profile.campaignBest;
    const diffDesc = ['敌人反应和转向较慢。适合初次体验。', '标准的战斗体验，需要合理利用掩体。', '敌人反应更快，更善于追踪移动目标。'];
    const r = this.render(`
      <div class="brief">
        <div data-rec-slot style="float:right"></div><div class="op">行动代号</div>
        <h1>午夜清道夫</h1>${modeNotice('campaign')}
        <p>卡尔达什边境，当地时间凌晨 02:40。情报确认，军火走私网络头目 <b style="color:#fff">「铁蝎」萨米尔</b> 今夜藏身于边境村落深处的一座武装大院中。他掌握着一批失踪的便携式防空导弹的下落。</p>
        <p>你将与 <b style="color:#fff">布雷克上尉</b> 和狙击手 <b style="color:#fff">渡鸦</b> 一同夜间渗透：拔除外围前哨，穿越村庄，突入大院，击毙目标并夺取情报，随后在敌人的反扑中坚守直至撤离。</p>
        <div class="meta"><div>地点<b>卡尔达什边境</b></div><div>时间<b>02:40 夜间</b></div><div>小队<b>3 人</b></div><div>最佳用时<b>${best ? fmtTime(best) : '—'}</b></div></div>
        <div class="diffs">${DIFF_NAMES.map((n, i) => `<div class="diff ${i === this.campDiff ? 'sel' : ''}" data-d="${i}"><b>${n}</b><span>${diffDesc[i]}</span></div>`).join('')}</div>
        <div style="display:flex;gap:12px"><button class="btn" data-a="go">开始任务</button><button class="btn ghost" data-a="back">返回</button></div>
      </div>`, 'dim', 'campaign');
    capturePicker(this,r,'campaign');
    this.on(r, '.diff', el => { this.campDiff = +el.dataset.d; r.querySelectorAll('.diff').forEach(d => d.classList.toggle('sel', d === el)); });
    this.on(r, '[data-a=go]', () => this.game.startGame('campaign', { diff: this.campDiff }));
  }

  // ---------------- 射击训练场 ----------------
  showTraining() {
    this.setCam('lobby');
    const T = this.training = this.training || { speed: 1 };
    const P = this.game.profile;
    const cls = P.classes[P.selClass || 0];
    const best = +(store.getItem('mf_range_best') || 0);
    const r = this.render(`
      <div class="brief">
        <div data-rec-slot style="float:right"></div><div class="op">TRAINING</div>
        <h1>射击训练场</h1>
        <p>这里没有敌人，只有靶子。10 个固定靶与 3 条移动靶轨道分布在 12 至 37 米的距离上，命中靶心可以获得更高分数。靶子被击中后会向前倒下，并在短暂延迟后重新立起，可以反复练习。</p>
        <div class="meta"><div>固定靶<b>10 个</b></div><div>移动靶<b>3 条轨道</b></div><div>距离<b>12–37 米</b></div><div>最高分<b>${best}</b></div></div>
        <div class="diffs">
          <div class="diff ${T.speed === 0.6 ? 'sel' : ''}" data-s="0.6"><b>慢速</b><span>移动靶缓慢横移，适合熟悉枪械与瞄准。</span></div>
          <div class="diff ${T.speed === 1 ? 'sel' : ''}" data-s="1"><b>标准</b><span>移动靶以正常速度往返。</span></div>
          <div class="diff ${T.speed === 1.5 ? 'sel' : ''}" data-s="1.5"><b>高速</b><span>移动靶快速横移，考验跟枪与压枪。</span></div>
        </div>
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:16px;font-size:14px;color:#aaa">
          当前配装：<b style="color:#fff">${esc(cls.name)}</b> · ${WEAPONS[cls.primary].name} / ${WEAPONS[cls.secondary].name}
          <button class="btn small ghost" data-a="loadout">编辑配装</button>
        </div>
        <div style="display:flex;gap:12px"><button class="btn" data-a="go">开始训练</button><button class="btn ghost" data-a="back">返回</button></div>
      </div>`, 'dim', 'training');
    capturePicker(this,r,'training');
    this.on(r, '.diff', el => {
      T.speed = +el.dataset.s;
      r.querySelectorAll('.diff').forEach(d => d.classList.toggle('sel', d === el));
    });
    this.on(r, '[data-a=go]', () => {
      this.showLoadingOverlay('正在布置靶场…');
      setTimeout(() => this.game.startGame('training', { kind: 'training', map: 'range', speed: T.speed }), 500);
    });
    this.on(r, '[data-a=loadout]', () => this.showLoadouts('training'));
  }

  // ---------------- 多人大厅 ----------------
  showLobby() {
    this.setCam('lobby');
    const L = this.lobby, P = this.game.profile;
    const cls = P.classes[P.selClass || 0];
    const seg = (key, vals, labels) => `<div class="seg" data-k="${key}">${vals.map((v, i) => `<div data-v="${v}" class="${L[key] == v ? 'sel' : ''}">${labels ? labels[i] : v}</div>`).join('')}</div>`;
    const num = (key, min, max, label) => `<label class="lobby-setting"><span class="lobby-setting-name">${label}</span><span class="lobby-number"><input class="lobby-num" data-k="${key}" type="number" min="${min}" max="${max}" step="1" value="${L[key]}"><span class="lobby-setting-unit">${key === 'time' ? '\u5206\u949f' : '\u540d'}</span></span></label>`;
    const r = this.render(`
      <div class="lobby">
        <div class="hdr">多人对战<small>对战 AI · 本地对局</small></div>
        <div class="lobby-body">
          <div class="lobby-col">
            <div style="font-size:12px;color:#888;letter-spacing:3px">游戏模式</div>
            <div class="modes">${MP_MODES.map(m => `<div class="mode ${m.id === L.mode ? 'sel' : ''}" data-m="${m.id}"><b>${m.name}</b><span>${m.desc}</span></div>`).join('')}</div>
            ${modeNotice(L.mode)}
            <div style="font-size:12px;color:#888;letter-spacing:3px;margin-top:10px">地图</div>
            <div class="maps">${MP_MAPS.map(m => `<div class="mapc ${m.id === L.map ? 'sel' : ''}" data-map="${m.id}"><div class="mapart">${MAP_ART[m.id] || ''}</div><div class="mapinfo"><b>${m.name}</b><span>${m.style} — ${m.desc}</span></div></div>`).join('')}</div>
            ${areaPicker(L)}
          </div>
          <div class="lobby-col" style="flex:1;max-width:460px;overflow-y:auto">
            <div class="panel"><div class="opts">
              <div>AI 强度</div>${seg('diff', AI_LEVELS.map(a=>a[0]),AI_LEVELS.map(a=>a[1]))}<div></div><div class="ai-help">${aiHelp(L.diff)}</div>
              <div data-rec-slot></div>
              <div>素材拍摄模式</div>${seg('filming',[0,1],['关闭','开启'])}<div></div><div class="ai-help film-note">${filmInfo}</div>
              <div class="tm-only">${num('allies', 0, 2147483647, '队友 AI')}</div>
              ${num('enemies', 0, 2147483647, '敌人 AI')}
              ${num('time', 0, 2147483647, '时间限制')}
              <div>胜利条件</div><div id="limitTxt" style="color:var(--acc)"></div>
            </div></div>
            <div class="panel">
              <div style="font-size:12px;color:#888;letter-spacing:3px;margin-bottom:8px">当前配装</div>
              <div style="display:flex;justify-content:space-between;align-items:center">
                <div><div style="font-size:20px;font-weight:800">${esc(cls.name)}</div><div style="font-size:12px;color:#aaa;margin-top:4px">${WEAPONS[cls.primary].name} · ${WEAPONS[cls.secondary].name} · ${cls.perks.map(id => this.perk(id).name).join(' / ')}</div></div>
                <button class="btn small ghost" data-a="loadout">编辑</button>
              </div>
              <div style="font-size:12px;color:#888;margin-top:10px">战略支援：${P.streaks.map(id => KILLSTREAKS.find(k => k.id === id)).map(k => `${k.icon} ${k.name}(${k.kills * 100}分)`).join('　')}</div>
            </div>
            <div class="lobby-foot" style="margin-top:auto"><button class="btn ghost" data-a="back">返回</button><button class="btn" data-a="go">开始对局</button></div>
          </div>
        </div>
      </div>`, 'solid', 'lobby');
    capturePicker(this,r,'mp');areaEvents(r,L);
    const upd = () => {
      r.querySelector('.modeNotice').hidden = L.mode !== 'dom';
      r.querySelector('#limitTxt').textContent = '\u4ec5\u5728\u5bf9\u5c40\u65f6\u95f4\u7ed3\u675f\u65f6\u7ed3\u7b97\u80dc\u8d1f';
      r.querySelectorAll('.tm-only').forEach(e => e.style.opacity = L.mode === 'ffa' ? 0.3 : 1);
      const allies = r.querySelector('.lobby-num[data-k=allies]');
      if (allies) allies.disabled = L.mode === 'ffa';
    };
    upd();
    this.on(r, '.mode', el => { L.mode = el.dataset.m; r.querySelectorAll('.mode').forEach(d => d.classList.toggle('sel', d === el)); upd(); });
    this.on(r, '.mapc', el => { L.map = el.dataset.map; r.querySelectorAll('.mapc').forEach(d => d.classList.toggle('sel', d === el)); });
    r.querySelectorAll('.seg').forEach(sg => sg.querySelectorAll('div').forEach(d => d.addEventListener('click', () => { L[sg.dataset.k] = +d.dataset.v; if(sg.dataset.k==='diff') r.querySelector('.ai-help').textContent=aiHelp(L.diff); sg.querySelectorAll('div').forEach(x => x.classList.toggle('sel', x === d)); })));
    r.querySelectorAll('.lobby-num').forEach(inp => {
      // Preserve the user's edit while typing; normalize after leaving the field.
      inp.addEventListener('change', () => {
        const key = inp.dataset.k;
        const entered = inp.value.trim();
        let n = entered === '' ? 0 : Number(entered);
        if (!Number.isFinite(n)) { inp.value = String(L[key]); return; }
        n = Math.trunc(n);
        if (key === 'time' && n <= 0) {
          n = 1;
          this.game.hud.popup('\u5bf9\u5c40\u65f6\u95f4\u4e0d\u80fd\u4e3a 0\uff0c\u5df2\u6539\u4e3a 1 \u5206\u949f', '#fc9');
        }
        L[key] = Math.max(+inp.min, Math.min(+inp.max, n));
        inp.value = String(L[key]);
        upd();
      });
    });
    this.on(r, '[data-a=loadout]', () => this.showLoadouts('lobby'));
    this.on(r, '[data-a=go]', async () => {
      const aiTotal = (L.mode === 'ffa' ? 0 : L.allies) + L.enemies;
      if (aiTotal > 30 && !(await this.confirmAi(aiTotal, '开始'))) return;
      const scoreLimit = L.mode === 'dom' ? 200 : L.mode === 'ffa' ? 25 : 50;
      this.showLoadingOverlay('正在匹配对局…');
      setTimeout(() => this.game.startGame('mp', { mode: L.mode, map: L.map, areas:L.areas??7, diff: L.diff, allies: L.mode === 'ffa' ? 0 : L.allies, enemies: L.enemies, scoreLimit, timeLimit: L.time, filming:!!L.filming }), 600);
    });
  }
  perk(id) { for (const col of PERKS) for (const p of col) if (p.id === id) return p; return { name: id, desc: '', icon: '' }; }

  // ---------------- 局域网联机 ----------------
  showNetMsg(msg) {
    // 用一个小提示条覆盖在当前联机界面上
    if (this.screen !== 'netLobby' && this.screen !== 'netRoom') return;
    let el = document.getElementById('netMsg');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._netMsgT);
    this._netMsgT = setTimeout(() => el.classList.remove('show'), 4000);
  }

  discoverLan(r) {
    const list=r.querySelector('#lanList');
    if(!['localhost','127.0.0.1'].includes(location.hostname)){
      list.textContent='自动发现需要本机启动版，也可手动输入服务器地址。';return;
    }
    let last='';
    const poll=async()=>{
      if(!r.isConnected || this.screen!=='netHelp')return;
      try{
        const res=await fetch('/local/lan',{method:'POST',headers:{'X-MF-LAN':'1'},signal:AbortSignal.timeout(3000)});
        if(!res.ok)throw Error();
        const servers=await res.json();
        if(!r.isConnected)return;
        const sig=JSON.stringify(servers.map(s=>[s.host,s.port,s.rooms]));
        if(last!==sig){
          list.replaceChildren(...servers.map(s=>{
            const el=document.createElement('button'),addr=s.host+':'+s.port;
            el.className='btn ghost small';el.dataset.port=s.port;
            el.textContent=`${s.host==='127.0.0.1'?'本机':s.host}:${s.port} · ${s.rooms} 个房间`;
            el.onclick=()=>{r.querySelector('#netAddress').value=addr;r.querySelector('#netConnect').click();};
            return el;
          }));last=sig;
        }
      }catch{last='';list.textContent='自动发现暂不可用，请手动填写地址。';}
      if(r.isConnected)setTimeout(poll,1600);
    };
    poll();
  }

  async showNetLobby() {
    this.setCam('lobby');
    const net = this.game.net;
    const hint = `<div class="brief" style="max-height:70vh;overflow-y:auto">
      <div class="op">LAN / FRP</div>
      <h1>局域网 / 跨局域网联机</h1>
      <p>房主：启动本机游戏服务器，进入本机大厅建房。跨网请把 FRP 的 TCP 隧道转到本机游戏服务 <b>${esc(location.host)}</b>；若重开后端口改变，记得更新隧道。</p>
      <p>加入：在此输入房主的局域网地址或 FRP 公网地址。无需换网页，使用本机配装和存档。</p>
      <div style="margin-top:14px;padding:14px;background:#0d1013;border:1px solid #29323a;border-radius:7px">
        <label for="netAddress" style="display:block;color:#aaa;font-size:13px;margin-bottom:7px">房主地址 · 域名或 IP + 端口（可粘贴完整网址）</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><input id="netAddress" value="${esc(net.address)}" placeholder="例如 frp-rib.com:25822" autocomplete="url" style="flex:1;min-width:240px;background:#101418;border:1px solid #333;border-radius:5px;color:#fff;padding:9px 12px;font-size:15px;outline:none"><button class="btn" id="netConnect">连接此地址</button></div>
        <div id="netAddrMsg" style="color:#888;font-size:12px;margin-top:7px">普通 TCP：粘贴 域名:公网端口 或 tcp:// 地址。网页前缀会忽略；TLS 反代请使用 wss://。</div>
      </div>
      <div style="margin-top:14px;font-size:14px;color:#aad7ec">自动发现 · 本机与局域网服务器</div>
      <div id="lanList" style="display:flex;gap:8px;flex-wrap:wrap;max-height:18vh;overflow:auto;padding:8px 0;color:#aaa;font-size:13px">正在等待局域网服务器…</div>
      <div style="margin-top:20px"><button class="btn" id="netGo">进入本机大厅</button> <button class="btn ghost" data-a="back">返回</button></div>
    </div>`;
    const r = this.render(hint, 'dim', 'netHelp');
    this.discoverLan(r);
    this.on(r, '#netGo', () => { net.setAddress(''); this.showNetLobbyUI(); });
    this.on(r, '#netConnect', async () => {
      const input = r.querySelector('#netAddress'), msg = r.querySelector('#netAddrMsg'), button = r.querySelector('#netConnect');
      try {
        net.setAddress(input.value);
        button.disabled = true; button.textContent = '正在连接…'; msg.style.color = '#aaa'; msg.textContent = '正在等待游戏握手 · '+net.socketURL();
        await net.connect();
        if (!r.isConnected) return;
        this.showNetLobbyUI();
      } catch (e) {
        msg.style.color = '#ff6a5a'; msg.textContent = `连接失败：${e.message}。请确认服务器地址、端口和 FRP 隧道可用。`;
      } finally { button.disabled = false; button.textContent = '连接此地址'; }
    });
    r.querySelector('#netAddress').addEventListener('keydown', e => { if (e.key === 'Enter') r.querySelector('#netConnect').click(); });
  }

  netCfgSeg(key, list, sel) {
    return `<div class="seg segnet" data-k="${key}">${list.map(([v, n]) => `<div data-v="${v}" class="${String(v) === String(sel) ? 'sel' : ''}">${n}</div>`).join('')}</div>`;
  }
  netCfgNum(key, min, max, value, label, unit) {
    return `<label style="display:flex;align-items:center;gap:8px;margin:10px 0 6px"><span style="min-width:96px;color:#888;font-size:12px;letter-spacing:2px">${label}</span><input class="netnum" data-k="${key}" type="number" min="${min}" max="${max}" step="1" value="${value}" style="width:100px;background:#101418;border:1px solid #333;border-radius:5px;color:#fff;padding:7px 9px"><span style="color:#888;font-size:12px">${unit}</span></label>`;
  }

  async showNetLobbyUI() {
    this.setCam('lobby');
    const game = this.game, net = game.net;
    this._netTimer && clearInterval(this._netTimer);
    const S = this._netSet = this._netSet || { mode: 'tdm', map: 'dune', time: 10, ai: 2, diff: 1 };
    const r = this.render(`
      <div class="lobby" style="max-width:1100px">
        <div class="hdr">联机大厅<small>当前服务器：${esc(net.address || location.host)} · 可输入其他 FRP 地址切换</small></div>
        <div style="display:flex;gap:20px;margin-top:18px;align-items:center">
          <div style="font-size:13px;color:#999">你的昵称</div>
          <input id="netName" value="${esc(net.name)}" maxlength="10" placeholder="指挥官" style="background:#101418;border:1px solid #333;border-radius:5px;color:#fff;padding:8px 12px;font-size:15px;width:180px;outline:none">
          <button class="btn small ghost" id="netSetName" style="margin-left:4px">保存昵称</button>
        </div>
        <div style="margin-top:14px;padding:14px;background:#0d1013;border:1px solid #29323a;border-radius:7px">
          <label for="netRoomAddress" style="display:block;color:#aaa;font-size:13px;margin-bottom:7px">切换到其他房间服务器</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><input id="netRoomAddress" value="${esc(net.address)}" placeholder="frp-rib.com:25822（留空使用当前网页服务器）" autocomplete="url" style="flex:1;min-width:240px;background:#101418;border:1px solid #333;border-radius:5px;color:#fff;padding:9px 12px;font-size:15px;outline:none"><button class="btn" id="netRoomConnect">连接服务器</button></div>
          <div id="netRoomAddrMsg" style="color:#888;font-size:12px;margin-top:7px">请输入房主的公网游戏端口，不是本机端口或 FRP 控制端口。</div>
        </div>
        <div id="netBody" style="flex:1;min-height:0;margin-top:12px"><div style="color:#999;letter-spacing:2px;padding:30px 0">正在连接房间服务器…</div></div>
        <div style="margin-top:12px"><button class="btn ghost" data-a="back">返回</button></div>
        <div id="netMsg" class="netmsg"></div>
      </div>`, 'solid', 'netLobby');
    r.querySelector('#netSetName').addEventListener('click', () => net.setName(r.querySelector('#netName').value.trim() || '指挥官'));
    r.querySelector('#netRoomConnect').addEventListener('click', async () => {
      const button = r.querySelector('#netRoomConnect'), msg = r.querySelector('#netRoomAddrMsg');
      try {
        net.setAddress(r.querySelector('#netRoomAddress').value);
        this._netWantRoom=false;
        return this.showNetLobbyUI();
      } catch (e) {
        msg.style.color = '#ff6a5a'; msg.textContent = `连接失败：${e.message}`;
      } finally { button.disabled = false; button.textContent = '连接服务器'; }
    });
    r.querySelector('#netRoomAddress').addEventListener('keydown', e => { if (e.key === 'Enter') r.querySelector('#netRoomConnect').click(); });
    const timer=this._netTimer = setInterval(async () => {
      if (!r.isConnected) { clearInterval(timer); return; }
      // 服务器中途重启 / 掉线后自动重连，否则大厅会一直停在「连接已断开」
      if (net.state !== 'on') {
        try { await net.connect(); } catch { return; }
        if (!r.isConnected) return;
        if (!r.querySelector('#netRooms')) return this.showNetLobbyUI();
      }
      net.refresh();
    }, 2500);
    try {
      if (net.state !== 'on') await net.connect();
      if (!r.isConnected) return;
      r.querySelector('#netRoomAddrMsg').textContent='已连接：'+(net.address||location.host);
      // 房间列表和「创建房间」面板分开渲染：自动刷新只替换列表区域。
      // 若整块重建，正在输入的房名会被清空、按钮也可能在点击的瞬间被换成新节点。
      r.querySelector('#netBody').innerHTML = `
        <div style="display:flex;gap:24px;align-items:stretch;flex-wrap:wrap">
          <div style="flex:1.2;min-width:380px">
            <div style="font-size:12px;color:#888;letter-spacing:3px;margin-bottom:8px">房间列表（自动刷新）</div>
            <div id="netRooms"></div>
          </div>
          <div style="flex:1;min-width:340px;background:#0d1013;border:1px solid #23282e;border-radius:8px;padding:18px;max-height:calc(100vh - 290px);overflow-y:auto">
            <div style="font-size:12px;color:#888;letter-spacing:3px;margin-bottom:10px">创建房间</div>
            <div style="display:flex;gap:8px;margin-bottom:10px"><input id="netRName" placeholder="房间名称（留空自动命名）" maxlength="16" style="flex:1;background:#101418;border:1px solid #333;border-radius:5px;color:#fff;padding:8px 12px;font-size:14px;outline:none"></div>
            ${this.netCfgSeg('mode', MP_MODES.map(m => [m.id, m.name]), S.mode)}${modeNotice(S.mode)}
            ${this.netCfgSeg('map', MP_MAPS.map(m => [m.id, m.name+' · '+m.desc.split(' · ')[0]]), S.map)}${areaPicker(S)}
            <div style="font-size:12px;color:#bbb;margin:8px 0">素材拍摄模式 · ${filmInfo}</div>${this.netCfgSeg('filming',[[0,'关闭'],[1,'开启']],+!!S.filming)}
            ${this.netCfgNum('time', 0, 2147483647, S.time ?? 10, '对局时间', '分钟')}
            ${this.netCfgNum('ai', 0, 2147483647, S.ai ?? 2, 'AI 数量（自由混战）', '名')}
            <div style="font-size:12px;color:#888;letter-spacing:2px;margin:10px 0 6px">AI 强度</div>
            ${this.netCfgSeg('diff', AI_LEVELS, S.diff ?? 1)}<div class="ai-help">${aiHelp(S.diff ?? 1)}</div>
            <div style="color:#888;font-size:12px;margin:6px 0 12px">团队死斗请在房间中逐队添加 AI，自由混战按总数添加（由房主的机器运算，状态实时同步）· 得分目标：团队死斗 50 杀 · 自由混战 25 杀 · 占领 200 分</div>
            <button class="btn" id="netCreate" style="width:100%">创建并等待玩家</button>
          </div>
        </div>`;
      const listEl = r.querySelector('#netRooms');
      let lastSig = '';
      const paint = list => {
        // 内容没变就不碰 DOM：2.5 秒一次的自动刷新如果把「加入」按钮换掉，
        // 正好落在点击的按下/抬起之间就会变成一次无效点击
        const sig = JSON.stringify(list.map(rm => [rm.id, rm.name, rm.n, rm.playing, (rm.cfg && rm.cfg.mode) || '', (rm.cfg && rm.cfg.map) || '']));
        if (sig === lastSig) return;
        lastSig = sig;
        listEl.innerHTML = list.length ? list.map(rm => `
          <div class="netroom ${rm.playing ? 'playing' : ''}" data-id="${rm.id}">
            <div style="flex:1"><b>${esc(rm.name)}</b><span style="color:#888;font-size:12px;margin-left:8px">${NET_MODE_NAMES[rm.cfg?.mode] || '对局'} · ${(MP_MAPS.find(m => m.id === rm.cfg?.map) || {}).name || ''} · ${rm.playing ? '进行中' : '等待中'}</span>${rm.cfg?.mode==='dom'?modeNotice('dom'):''}</div>
            <div style="color:#aaa;font-size:13px;display:flex;align-items:center">${rm.n} 人 ${rm.playing ? '<span class="btn small ghost" style="margin-left:8px;pointer-events:none;opacity:.45">进行中</span>' : '<button class="btn small" style="margin-left:8px">加入</button>'}</div>
          </div>`).join('') : '<div style="color:#666;padding:20px 0;font-size:14px">还没有房间 · 在右侧创建一个</div>';
        listEl.querySelectorAll('.netroom').forEach(rv => rv.addEventListener('click', e => {
          // 进行中的房间不可加入（对局名单在开局时就固定了，中途进来只会卡在房间界面）
          if (rv.classList.contains('playing')) { this.showNetMsg('该房间对局已开始，等这一局结束再进'); return; }
          if (e.target.disabled) return;
          this._netWantRoom = true;
          net.join(rv.dataset.id);
        }));
      };
      paint([]);areaEvents(r,S);
      r.querySelectorAll('.segnet').forEach(sg => sg.querySelectorAll('div').forEach(d => d.addEventListener('click', () => {
        S[sg.dataset.k] = isNaN(+d.dataset.v) ? d.dataset.v : +d.dataset.v;
        if (sg.dataset.k==='mode') r.querySelector('.segnet[data-k=mode] + .modeNotice').hidden=S.mode!=='dom';
        if (sg.dataset.k==='diff') r.querySelector('.ai-help').textContent=aiHelp(S.diff);
        sg.querySelectorAll('div').forEach(x => x.classList.toggle('sel', x === d));
      })));
      r.querySelectorAll('.netnum').forEach(inp => {
        const apply = () => {
          const key = inp.dataset.k;
          const text = inp.value.trim();
          let value = text === '' ? 0 : Number(text);
          if (!Number.isFinite(value)) { inp.value = String(S[key]); return; }
          value = Math.trunc(value);
          if (key === 'time' && value <= 0) {
            value = 1;
            this.game.hud.popup('\u5bf9\u5c40\u65f6\u95f4\u4e0d\u80fd\u4e3a 0\uff0c\u5df2\u6539\u4e3a 1 \u5206\u949f', '#fc9');
          }
          S[key] = Math.max(+inp.min, Math.min(+inp.max, value));
          inp.value = String(S[key]);

        };
        inp.addEventListener('change', apply);
      });
      r.querySelector('#netCreate').addEventListener('click', async () => {
        if (S.mode === 'ffa' && S.ai > 30 && !(await this.confirmAi(S.ai, '创建'))) return;
        const nameEl = r.querySelector('#netRName');
        const name = (nameEl.value || '').trim() || ((net.name || '指挥官') + ' 的房间');
        const scoreLimit = S.mode === 'dom' ? 200 : S.mode === 'ffa' ? 25 : 50;
        this._netWantRoom = true;
        net.create(name, { mode: S.mode, map: S.map, areas:S.areas??7, scoreLimit, timeLimit: S.time, ai: S.mode === 'ffa' ? (S.ai ?? 2) : 0, diff: S.diff ?? 1, filming:!!S.filming });
      });
      net.refresh();
      const off = net.on('rooms', list => {
        if (this.screen !== 'netLobby' || !listEl.isConnected) { off(); return; }
        paint(list);
      });
    } catch (e) {
      r.querySelector('#netBody').innerHTML = `<div style="color:#ff6a5a;padding:14px 0">连接失败：${esc(e.message)}<br><span style="color:#999;font-size:13px">请检查房主的游戏服务器、TCP 转发端口和协议。可在上方改地址，留空回到当前网页服务器。</span></div>`;
    }
  }

  showNetRoom() {
    this.setCam('lobby');
    const game = this.game, net = game.net;
    const room = net.room;
    if (!room) { this.showNetLobbyUI(); return; }
    this._netTimer && clearInterval(this._netTimer);
    const host = !!net.isHost;
    const playing = !!room.playing;
    // 首次进入（或切换房间）时用服务器广播的 cfg 初始化偏好
    if (room.cfg && (!this._netSet || this._netSetRoomId !== room.id)) this._netSet = { areas:room.cfg.areas??7, filming:+!!room.cfg.filming, mode: room.cfg.mode || 'tdm', map: room.cfg.map || 'dune', time: room.cfg.timeLimit || 10, ai: room.cfg.ai ?? 2, diff: room.cfg.diff ?? 1 };
    const S = this._netSet = this._netSet || { mode: 'tdm', map: 'dune', time: 10, ai: 2, diff: 1 };
    this._netSetRoomId = room.id;
    const cfgText = host ? S : { mode: room.cfg?.mode || 'tdm', map: room.cfg?.map || 'dune', time: room.cfg?.timeLimit || 10, ai: room.cfg?.ai ?? 0, diff: room.cfg?.diff ?? 1 };
    const playersHtml = room.players.map(p => `
      <div class="netroom" style="cursor:default"><b style="color:${p.h ? 'var(--acc)' : '#fff'}">${esc(p.n)}${p.h ? ' <span style="color:var(--acc);font-size:12px">房主</span>' : ''}${p.c === net.cid ? ' <span style="color:#888;font-size:12px">· 你</span>' : ''}</b></div>`).join('');
    const r = this.render(`
      <div class="lobby" style="max-width:1000px">
        <div class="hdr">联机房间<small>${esc(room.name)} · ${host ? '房主' : '成员'} · 房间号 ${room.id}</small></div>
        ${playing ? '<div style="margin-top:14px;color:#d4f24a;font-size:13px">▶ 对局进行中</div>' : ''}
        <div style="display:flex;gap:26px;margin-top:16px;flex-wrap:wrap">
          <div style="flex:1;min-width:330px">
            <div style="font-size:12px;color:#888;letter-spacing:3px;margin-bottom:8px">玩家（${room.players.length}/16）</div>
            ${playersHtml}
            <section data-squads></section>
            <div style="margin-top:18px"><button class="btn" data-a="start" ${host ? '' : 'disabled style="opacity:.45"'}>${playing ? '重新开始对局' : '开始对局'}</button>
            ${host ? '' : `<div style="color:#888;font-size:12px;margin-top:8px">等待房主开始对局${playing ? '（进行中的下一局）' : ''}…</div>`}</div>
            <div style="margin-top:14px"><button class="btn ghost small" data-a="loadout">编辑当前配装</button> <button class="btn ghost small" data-a="leave">退出房间</button></div>
            <div style="color:#888;font-size:12px;margin-top:10px">配装与战略支援在「编辑当前配装」里设置，联机时每位玩家使用各自的配装。</div>
          </div>
          <div style="flex:1;min-width:330px;background:#0d1013;border:1px solid #23282e;border-radius:8px;padding:18px;max-height:calc(100vh - 290px);overflow-y:auto">
            <div style="font-size:12px;color:#888;letter-spacing:3px;margin-bottom:10px">对局设置${host ? '' : '（由房主控制）'}</div>
            <div data-rec-slot></div>
            ${host ? `
              ${this.netCfgSeg('mode', MP_MODES.map(m => [m.id, m.name]), S.mode)}${modeNotice(S.mode)}
              ${this.netCfgSeg('map', MP_MAPS.map(m => [m.id, m.name+' · '+m.desc.split(' · ')[0]]), S.map)}${areaPicker(S)}
              <div style="font-size:12px;color:#bbb;margin:8px 0">素材拍摄模式 · ${filmInfo}</div>${this.netCfgSeg('filming',[[0,'关闭'],[1,'开启']],+!!S.filming)}
            ${this.netCfgNum('time', 0, 2147483647, S.time ?? 10, '对局时间', '分钟')}
              ${this.netCfgNum('ai', 0, 2147483647, S.ai ?? 2, 'AI 数量（自由混战）', '名')}
              <div style="font-size:12px;color:#888;letter-spacing:2px;margin:10px 0 6px">AI 强度${S.mode==='tdm'?' · 一键设置全部队伍':''}</div>
              ${this.netCfgSeg('diff', AI_LEVELS, S.diff ?? 1)}<div class="ai-help">${aiHelp(S.diff ?? 1)}</div>
              <div style="color:#888;font-size:12px;margin:6px 0">团队死斗请在房间中逐队添加 AI，自由混战按总数添加（由房主的机器运算，状态实时同步）· 得分目标：团队死斗 50 杀 · 自由混战 25 杀 · 占领 200 分</div>` : `
              <div style="font-size:14px;color:#ccc;line-height:2">${NET_MODE_NAMES[cfgText.mode]}${modeNotice(cfgText.mode)}${room.cfg?.filming?' · 素材拍摄模式<br>'+filmInfo:''}<br>${(MP_MAPS.find(m => m.id === cfgText.map) || {}).name || esc(cfgText.map)}${cfgText.map==='neon'?' · '+(areas.find(([v])=>v===room.cfg?.areas)?.[1]||'全城'):''}<br>${cfgText.time} 分钟${cfgText.mode === 'ffa' && cfgText.ai ? ` · AI ${cfgText.ai}（${aiLevelName(cfgText.diff)}）` : ''}</div>`}
          </div>
        </div>
        <div id="netMsg" class="netmsg"></div>
      </div>`, 'solid', 'netRoom');
    capturePicker(this,r,'net');
    if(!playing)mountTeams(r,room,net,host,AI_LEVELS);
    this.on(r, '[data-a=loadout]', () => this.showLoadouts('netRoom'));
    if (host) {
      const pushCfg = () => {
        const scoreLimit = S.mode === 'dom' ? 200 : S.mode === 'ffa' ? 25 : 50;
        net.setCfg({ ...net.room.cfg,mode: S.mode, map: S.map, areas:S.areas??7, scoreLimit, timeLimit: S.time, ai: S.mode === 'ffa' ? (S.ai ?? 2) : 0, diff: S.diff ?? 1, filming:!!S.filming });
      };
      areaEvents(r,S,pushCfg);
      r.querySelectorAll('.segnet').forEach(sg => sg.querySelectorAll('div').forEach(d => d.addEventListener('click', () => {
        S[sg.dataset.k] = isNaN(+d.dataset.v) ? d.dataset.v : +d.dataset.v;
        if (sg.dataset.k==='mode') r.querySelector('.segnet[data-k=mode] + .modeNotice').hidden=S.mode!=='dom';
        if (sg.dataset.k==='diff') {
          r.querySelector('.ai-help').textContent=aiHelp(S.diff);
          if(S.mode==='tdm'){
            const squads=structuredClone(net.room.cfg?.squads?.length?net.room.cfg.squads:[{bots:[]},{bots:[]}]);
            squads.forEach(s=>setTeamLevel(s,S.diff));
            net.setCfg({...net.room.cfg,squads,diff:S.diff});return;
          }
        }
        sg.querySelectorAll('div').forEach(x=>x.classList.toggle('sel',x===d));
        pushCfg();
      })));
      r.querySelectorAll('.netnum').forEach(inp => {
        const apply = () => {
          const key = inp.dataset.k;
          const text = inp.value.trim();
          let value = text === '' ? 0 : Number(text);
          if (!Number.isFinite(value)) { inp.value = String(S[key]); return; }
          value = Math.trunc(value);
          if (key === 'time' && value <= 0) {
            value = 1;
            this.game.hud.popup('\u5bf9\u5c40\u65f6\u95f4\u4e0d\u80fd\u4e3a 0\uff0c\u5df2\u6539\u4e3a 1 \u5206\u949f', '#fc9');
          }
          S[key] = Math.max(+inp.min, Math.min(+inp.max, value));
          inp.value = String(S[key]);
          pushCfg();
        };
        inp.addEventListener('change', apply);
      });
    }
    this.on(r, '[data-a=start]', async () => {
      if (!host || !net.room.players.length) return;
      const total=S.mode==='tdm'?(net.room.cfg?.squads||[]).reduce((n,s)=>n+s.bots.filter(b=>b.d!==-1).length,0):S.mode==='ffa'?S.ai:0;
      if(total>30&&!(await this.confirmAi(total,'开始')))return;
      const scoreLimit = S.mode === 'dom' ? 200 : S.mode === 'ffa' ? 25 : 50;
      const cfg = buildNetCfg(net.room, { mode: S.mode, map: S.map, areas:S.areas??7, scoreLimit, timeLimit: S.time, ai: S.mode === 'ffa' ? (S.ai ?? 2) : 0, diff: S.diff ?? 1, filming:!!S.filming });
      net.start(cfg);
      this.game.startGame('net', cfg);
      // 旧对局 dispose 会下发 playing=false，补一条 true 保证房间状态正确（在测试赛的「重新开始」时）
      net.setPlaying(true);
    });
  }

  // ---------------- 配装 ----------------
  showLoadouts(from) {
    this.loadoutFrom = from || this.loadoutFrom || 'main';
    this.setCam('loadout');
    const P = this.game.profile;
    const ci = Math.max(0, Math.min(this.selClass, P.classes.length - 1));
    this.selClass = ci;
    const c = P.classes[ci];
    this.setSoldier(c);
    const attNames = (id, att) => Object.entries(att || {}).map(([s, a]) => (findAttachment(s, a) || {}).name).filter(Boolean).join(' · ') || '无配件';
    const L = LETHALS.find(x => x.id === c.lethal), T = TACTICALS.find(x => x.id === c.tactical);
    const H = HELMETS.find(x => x.id === (c.helmet || 'standard')) || HELMETS[1];
    const V = VESTS.find(x => x.id === (c.vest || 'standard')) || VESTS[2];
    const streaks = P.streaks.map(id => KILLSTREAKS.find(k => k.id === id));
    const r = this.render(`
      <div class="loadout">
        <div class="hdr">武器装备<small>自定义配装 · ${P.selClass === ci ? '当前使用中' : '未装备'}</small> <button class="btn small" data-i18n-skip data-a="outfit">${this.game.settings.language==='en'?'Operator · Colour':'人物外观 · 配色'}</button> <button class="btn small ghost" data-a="shareKit">整套配装码 · 导入 / 导出</button></div>
        <div style="display:flex;gap:24px;margin-top:26px;flex:1;min-height:0">
          <div class="classes">${P.classes.map((k, i) => `<div class="cls ${i === ci ? 'sel' : ''}" data-i="${i}">${esc(k.name)}${i === P.selClass ? ' <span style="color:var(--acc)">●</span>' : ''}<small>${WEAPONS[k.primary].name} · ${WEAPONS[k.secondary].name}</small></div>`).join('')}
            <div style="margin-top:14px;display:flex;flex-direction:column;gap:8px">
              <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#aaa">配装数量
                <input type="number" min="1" max="${MAX_CLASSES}" step="1" value="${P.classes.length}" data-k="classCount" aria-label="配装数量" style="width:64px;padding:6px 8px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);color:#fff;font:inherit">
              </label>
              <button class="btn small" data-a="addClass" ${P.classes.length >= MAX_CLASSES ? 'disabled style="opacity:.45"' : ''}>＋ 新建配装</button>
              <button class="btn small ghost" data-a="removeClass" ${P.classes.length <= 1 ? 'disabled style="opacity:.45"' : ''}>删除配装</button>
              <button class="btn small" data-a="equip" ${P.selClass === ci ? 'disabled style="opacity:.5"' : ''}>设为当前配装</button>
              <button class="btn small ghost" data-a="rename">重命名</button>
            </div>
          </div>
          <div class="cls-detail" style="max-width:640px">
            <div class="slotc" data-s="primary"><div class="sl">主武器 · ${WEAPONS[c.primary].cls}</div><div class="sv">${WEAPONS[c.primary].name}</div><div class="ss">${attNames(c.primary, c.patt)}</div><div class="gun-actions"><button class="btn small" data-g="primary">枪匠</button><button class="btn small ghost" data-w="primary">更换武器</button><button class="btn small ghost" data-gun-code="primary">改枪码</button></div></div>
            <div class="slotc" data-s="secondary"><div class="sl">副武器 · ${WEAPONS[c.secondary].cls}</div><div class="sv">${WEAPONS[c.secondary].name}</div><div class="ss">${attNames(c.secondary, c.satt)}</div><div class="gun-actions"><button class="btn small" data-g="secondary">枪匠</button><button class="btn small ghost" data-w="secondary">更换武器</button><button class="btn small ghost" data-gun-code="secondary">改枪码</button></div></div>
            <button class="slotc wide knifeEntry" type="button" data-knife><span class="sl">近战刀　[${this.game.bindLabel('blade')}] · 轻击 35 / 重击 75</span><b>${finish(c.blade).name}　›</b></button>
            <div class="slotc" data-p="lethal"><div class="sl">致命装备</div><div class="sv">${L ? L.name : '无'}</div><div class="ss">${L ? L.desc : ''}</div></div>
            <div class="slotc" data-p="tactical"><div class="sl">战术装备</div><div class="sv">${T ? T.name : '无'}</div><div class="ss">${T ? T.desc : ''}</div></div>
            <div class="slotc" data-p="helmet"><div class="sl">头盔</div><div class="sv">${H.icon} ${H.name}</div><div class="ss">${H.desc}</div><div class="ss" style="color:var(--acc)">头部减伤 ${Math.round(H.headArmor * 100)}% · 机动 ${Math.round(H.mobility * 100)}%</div></div>
            <div class="slotc" data-p="vest"><div class="sl">防弹衣 · 可选</div><div class="sv">${V.icon} ${V.name}</div><div class="ss">${V.desc}</div><div class="ss" style="color:var(--acc)">躯干减伤 ${Math.round(V.bodyArmor * 100)}% · 机动 ${Math.round(V.mobility * 100)}%</div></div>
            <div class="slotc wide" data-p="perks"><div class="sl">技能 PERK</div><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">${c.perks.map(id => { const p = this.perk(id); return `<div class="perkpill">${p.icon} ${p.name}</div>`; }).join('')}</div></div>
            <div class="slotc wide" data-p="streaks"><div class="sl">战略支援（全配装通用）</div><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">${streaks.map(k => `<div class="perkpill" style="background:rgba(255,180,0,.12);border-color:rgba(255,180,0,.4)">${k.icon} ${k.name} · ${k.kills * 100}分</div>`).join('')}</div></div>
          </div>
        </div>
        ${this.game.editingKit?'<button class="btn small fieldApply" data-a="applyKit">立即装备并返回对局</button>':''}
        <button class="btn ghost back" data-a="back">返回</button>
      </div>`, 'dim', 'loadout');
    this.on(r, '[data-a=applyKit]',()=>this.closeFieldKit(true));
    this.on(r,'[data-a=outfit]',()=>openOutfit(this));
    this.on(r,'[data-a=shareKit]',()=>this.shareKit(ci));
    this.on(r, '.cls', el => { this.selClass = +el.dataset.i; this.showLoadouts(); });
    this.on(r, '[data-a=equip]', () => { P.selClass = ci; this.game.saveProfile(); this.showLoadouts(); });
    this.on(r, '[data-a=rename]', () => { const n = prompt('配装名称', c.name); if (n && n.trim()) { c.name = n.trim().slice(0, 12); this.game.saveProfile(); this.showLoadouts(); } });
    this.on(r, '[data-a=addClass]', () => this.addLoadout());
    this.on(r, '[data-a=removeClass]', () => this.removeLoadout());
    const countField = r.querySelector('[data-k=classCount]');
    if (countField) countField.addEventListener('change', () => this.setLoadoutCount(countField.value));
    this.on(r, '[data-g]', (el, e) => { e.stopPropagation(); this.showGunsmith(ci, el.dataset.g); });
    this.on(r, '[data-gun-code]', (el,e) => { e.stopPropagation(); this.shareKit(ci,el.dataset.gunCode); });
    this.on(r, '[data-w]', (el, e) => { e.stopPropagation(); this.pickWeapon(ci, el.dataset.w); });
    this.on(r, '.slotc[data-s]', el => this.pickWeapon(ci, el.dataset.s));
    this.on(r,'[data-knife]',()=>bladeDrawer(this,ci));
    this.on(r, '[data-p=lethal]', () => this.pickSimple(ci, 'lethal'));
    this.on(r, '[data-p=tactical]', () => this.pickSimple(ci, 'tactical'));
    this.on(r, '[data-p=helmet]', () => this.pickGear(ci, 'helmet'));
    this.on(r, '[data-p=vest]', () => this.pickGear(ci, 'vest'));
    this.on(r, '[data-p=perks]', () => this.pickPerks(ci));
    this.on(r, '[data-p=streaks]', () => this.pickStreaks());
  }
  cloneLoadout(P, src) {
    if (!src) return null;
    const copy = JSON.parse(JSON.stringify(src));
    let n = 1;
    while (P.classes.some(c => c.name === `新配装 ${n}`)) n++;
    copy.name = `新配装 ${n}`.slice(0, 12);
    return copy;
  }
  setLoadoutCount(value) {
    const P = this.game.profile;
    const text = String(value ?? '').trim();
    const raw = text === '' ? NaN : Number(text);
    if (!Number.isFinite(raw)) { this.showLoadouts(); return; }
    const n = Math.max(1, Math.min(MAX_CLASSES, Math.floor(raw)));
    const src = P.classes[this.selClass] || P.classes[0];
    while (P.classes.length > n) P.classes.pop();
    while (P.classes.length < n) {
      const copy = this.cloneLoadout(P, src);
      if (!copy) break;
      P.classes.push(copy);
    }
    P.classCount = P.classes.length;
    if (P.selClass >= P.classes.length) P.selClass = P.classes.length - 1;
    if (this.selClass >= P.classes.length) this.selClass = P.classes.length - 1;
    this.game.saveProfile();
    this.showLoadouts();
  }
  addLoadout() {
    const P = this.game.profile;
    if (P.classes.length >= MAX_CLASSES) return;
    const src = P.classes[this.selClass] || P.classes[0];
    const copy = this.cloneLoadout(P, src);
    if (!copy) return;
    P.classes.push(copy);
    P.classCount = P.classes.length;
    this.selClass = P.classes.length - 1;
    this.game.saveProfile();
    this.showLoadouts();
  }
  removeLoadout() {
    const P = this.game.profile;
    if (P.classes.length <= 1) return;
    const ci = Math.max(0, Math.min(this.selClass, P.classes.length - 1));
    P.classes.splice(ci, 1);
    P.classCount = P.classes.length;
    if (P.selClass > ci) P.selClass--;
    else if (P.selClass >= P.classes.length) P.selClass = P.classes.length - 1;
    if (this.selClass > ci) this.selClass--;
    this.selClass = Math.max(0, Math.min(this.selClass, P.classes.length - 1));
    this.game.saveProfile();
    this.showLoadouts();
  }
  picker(title, sub, inner, onBack) {
    const scr = this.el.firstChild;
    const d = document.createElement('div');
    d.className = 'picker';
    d.innerHTML = `<div class="hdr">${title}<small>${sub}</small></div>${inner}<button class="btn ghost back" data-a="pback">返回</button>`;
    scr.appendChild(d);d.querySelector('button[data-a=pback]').classList.add('navReturn');
    const close = () => { d.remove(); this._pickerClose = null; onBack && onBack(); };
    this._pickerClose = close;
    d.querySelector('[data-a=pback]').addEventListener('click', close);
    return d;
  }
  shareKit(ci,slot){
    const g=this.game,c=g.profile.classes[ci],single=!!slot;
    const label=slot==='primary'?'主武器':'副武器';
    const target=single?`${label} · ${WEAPONS[c[slot]].name}`:'整套配装 · 主副武器、配件、迷彩、刀、装备与技能';
    const d=this.picker(single?'单枪改枪码':'整套配装码',`目标：第 ${ci+1} 套 · ${esc(c.name)}　｜　${target}`,
      `<div class="kit-sharing">
        <button class="btn small" data-export>${single?'复制这把枪的改枪码':'复制当前配装码'}</button>
        <textarea maxlength="4096" spellcheck="false" aria-label="改枪码" placeholder="粘贴 ${single?'MFG1 单枪改枪码':'MF1 整套配装码'}，预览后再替换"></textarea>
        <div role="status">${single?'只替换'+label+'及其配件和迷彩，其他装备与技能不变。':'只替换当前选中的一套，不影响等级或其他配装。'}</div>
        <button class="btn" data-import disabled>确认替换${single?label:`第 ${ci+1} 套`}</button></div>`);
    const area=d.querySelector('textarea'),note=d.querySelector('[role=status]'),apply=d.querySelector('[data-import]');
    const read=()=>single?withGunCode(c,slot,area.value):decodeKit(area.value);
    area.oninput=()=>{
      apply.disabled=true;
      try{
        const v=read();
        if(single){
          const parts=slot==='primary'?v.patt:v.satt,paint=slot==='primary'?v.pcamo:v.scamo;
          const names=Object.entries(parts).map(([k,id])=>findAttachment(k,id).name);
          note.textContent=`${WEAPONS[v[slot]].name} · ${CAMOS.find(x=>x.id===paint).name} · ${names.join(' / ')||'无配件'}`;
        }else note.textContent=`${v.name} · ${WEAPONS[v.primary].name} + ${WEAPONS[v.secondary].name} · ${Object.keys(v.patt).length+Object.keys(v.satt).length} 件配件`;
        apply.disabled=false;
      }catch{
        note.textContent=single?'请检查 MFG1 码与目标栏位。主副武器不可重复，副武器栏装主武器需火力过载。':'请粘贴完整且兼容的 MF1 配装码。现有配装未改变。';
      }
    };
    d.querySelector('[data-export]').onclick=async()=>{
      area.value=single?encodeGun(c,slot):encodeKit(c);area.select();apply.disabled=true;
      try{await navigator.clipboard.writeText(area.value);note.textContent='已复制，可直接发给其他玩家。';}
      catch{note.textContent='已选中改枪码，请按 Ctrl+C 复制。';}
    };
    apply.onclick=()=>{
      let v;try{v=read();}catch{area.oninput();return;}
      if(c.model)v.model=c.model;if(c.tint)v.tint=c.tint;
      g.profile.classes[ci]=v;g.saveProfile();this._pickerClose();this.showLoadouts();
    };
    area.focus();
  }
  pickWeapon(ci,slot) { openLocker(this,ci,slot); }
  pickSimple(ci, kind) {
    const c = this.game.profile.classes[ci];
    const list = kind === 'lethal' ? LETHALS : TACTICALS;
    const d = this.picker(kind === 'lethal' ? '致命装备' : '战术装备', '按 ' + this.game.bindLabel(kind === 'lethal' ? 'lethal' : 'tactical') + ' 使用', `<div class="pick-grid">${list.map(x => `<div class="pick ${c[kind] === x.id ? 'sel' : ''}" data-id="${x.id}"><b>${x.name}</b><span>${x.desc}</span><span style="color:var(--acc)">携带数量 ×${x.count}</span></div>`).join('')}</div>`);
    this.on(d, '.pick', el => { c[kind] = el.dataset.id; this.game.saveProfile(); this.showLoadouts(); });
  }
  pickGear(ci, kind) {
    const c = this.game.profile.classes[ci];
    const cur = c[kind] || 'standard';
    const list = kind === 'helmet' ? HELMETS : VESTS;
    const isHelmet = kind === 'helmet';
    // 与武器卡片一致：数值条 + 特性标签
    const armorMax = isHelmet ? 0.3 : 0.22;
    const bar = (k, v, text) => `<div class="stat" style="margin-top:6px">${k}${text ? ` <span style="color:#bbb">${text}</span>` : ''}<div class="bar"><div class="b0" style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></div></div></div>`;
    const card = (x) => {
      const armor = isHelmet ? x.headArmor : x.bodyArmor;
      const tags = x.tags.map(t => `<div class="perkpill" style="font-size:11px;padding:4px 8px">${t}</div>`).join('');
      return `<div class="pick ${cur === x.id ? 'sel' : ''}" data-id="${x.id}">
        <div class="cat">${isHelmet ? '头部防护' : '躯干防护'} · ${Math.round(armor * 100)}%</div>
        <b>${x.icon} ${x.name}</b>
        <span>${x.desc}</span>
        ${bar(isHelmet ? '头部减伤' : '躯干减伤', armor / armorMax, `${Math.round(armor * 100)}%`)}
        ${bar('机动性', (x.mobility - 0.85) / 0.15, `${Math.round(x.mobility * 100)}%`)}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${tags}</div>
      </div>`;
    };
    const d = this.picker(
      isHelmet ? '选择头盔' : '选择防弹衣',
      isHelmet ? '每套配装可单独选择 · 数值越高防护越好' : '防弹衣为可选项，也可以不穿 · 数值越高防护越好',
      `<div class="pick-grid" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">${list.map(card).join('')}</div>`);
    this.on(d, '.pick', el => { c[kind] = el.dataset.id; this.game.saveProfile(); this.showLoadouts(); });
  }
  pickPerks(ci) {
    const c = this.game.profile.classes[ci];
    const sel = [...c.perks];
    const d = this.picker('技能选择', '每个栏位选择一项技能', `<div class="perk-cols">${PERKS.map((col, i) => `<div class="perk-col"><div style="font-size:12px;color:var(--acc);letter-spacing:4px">技能 ${i + 1}</div>${col.map(p => `<div class="pick ${sel[i] === p.id ? 'sel' : ''}" data-c="${i}" data-id="${p.id}"><b>${p.icon} ${p.name}</b><span>${p.desc}</span></div>`).join('')}</div>`).join('')}</div><div style="margin-top:20px"><button class="btn" data-a="ok">确认</button></div>`);
    this.on(d, '.pick', el => { const i = +el.dataset.c; sel[i] = el.dataset.id; d.querySelectorAll(`.pick[data-c="${i}"]`).forEach(x => x.classList.toggle('sel', x === el)); });
    this.on(d, '[data-a=ok]', () => {
      c.perks = sel;
      if (!sel.includes('overkill') && !SECONDARY_ORDER.includes(c.secondary)) { c.secondary = 'm1911'; c.satt = {}; }
      this.game.saveProfile(); this.showLoadouts();
    });
  }
  pickStreaks() {
    const P = this.game.profile;
    const sel = new Set(P.streaks);
    const d = this.picker('战略支援', '3 个快捷位 · G 打开轮盘 · 各项按个人本局使用次数涨价，每次加首价的 25%', `<div class="pick-grid">${KILLSTREAKS.map(k => `<div class="pick ${sel.has(k.id) ? 'sel' : ''}" data-id="${k.id}"><div class="cat">${k.kills * 100} 积分</div><b>${k.icon} ${k.name}</b><span>${k.desc}</span></div>`).join('')}</div><div style="margin-top:20px;display:flex;gap:14px;align-items:center"><button class="btn" data-a="ok">确认</button><span id="skc" style="color:#aaa;font-size:13px"></span></div>`);
    const upd = () => { d.querySelector('#skc').textContent = `已选择 ${sel.size}/3`; };
    upd();
    this.on(d, '.pick', el => {
      const id = el.dataset.id;
      if (sel.has(id)) sel.delete(id); else if (sel.size < 3) sel.add(id);
      el.classList.toggle('sel', sel.has(id)); upd();
    });
    this.on(d, '[data-a=ok]', () => { if (sel.size !== 3) { d.querySelector('#skc').innerHTML = '<span style="color:#ff6a5a">必须选择 3 项战略支援</span>'; return; } P.streaks = [...sel]; this.game.saveProfile(); this.showLoadouts(); });
  }

  // ---------------- 枪匠 ----------------
  showGunsmith(ci,which,draft) { workbench(this,ci,which,fxList,draft); }
  async tryGunAtRange(draft){
    const g=this.game,{ci,which,id,att,camo}=draft;
    // Never replace a running match or leave a LAN room to preview a gun.
    if(g.editingKit||g.net?.room||g.profile.classes[ci]?.[which]!==id)return;
    const primary=which==='primary';
    const trial={...g.profile.classes[ci],[primary?'patt':'satt']:{...att},[primary?'pcamo':'scamo']:camo};
    const cfg={kind:'training',map:'range',speed:this.training?.speed||1};
    await g.startGame('training',cfg);
    if(g.mode?.cfg!==cfg||!g.player)return;
    // TrainingRange starts with the equipped class. Replace only the live loadout,
    // before the first frame, leaving even an unequipped preset untouched.
    const kit=g.mode.loadout(trial);
    if(trial.blade)kit.blade=trial.blade;
    g.player.equip(kit);
    if(!primary)g.player.ws.switchTo(1);
    g.mode.benchDraft=draft;
  }

  // ---------------- 设置 ----------------
  showSettings(from,initialCategory='common') {
    this.settingsFrom = from;
    const S = this.game.settings;
    const inGame = from === 'pause';
    if (!inGame) this.setCam('lobby');
    const rng = (k, label, min, max, step, fmt = v => v) => `<div class="set-row"><span>${label}</span><div style="display:flex;align-items:center;gap:12px"><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${S[k]}"><span class="val" data-v="${k}">${fmt(S[k])}</span></div></div>`;
    const tog = (k, label) => `<div class="set-row"><span>${label}</span><div class="seg" data-t="${k}"><div data-v="1" class="${S[k] ? 'sel' : ''}">开</div><div data-v="0" class="${!S[k] ? 'sel' : ''}">关</div></div></div>`;
    const word=(zh,en)=>S.language==='en'?en:zh;
    for(const [key,value] of Object.entries(reticleDefaults))S[key]??=value;
    const categories=[['common','常用','Quick'],['display','画面','Display'],['controls','操作','Controls'],
      ['reticle','准星','Reticle'],['audio','声音','Audio'],['interface','界面与存档','Interface & saves']];
    const pixels=(k,label)=>`<label class="set-row"><span>${label}</span><span class="pixel-input"><input type="number" min="0" step="any" data-k="${k}" value="${Number.isFinite(S[k])&&S[k]>=0?S[k]:reticleDefaults[k]}"> px</span></label>`;
    const color=(k,label)=>`<label class="set-row"><span>${label}</span><input type="color" data-setting="${k}"></label>`;
    const select=(k,label,values)=>`<label class="set-row"><span>${label}</span><select data-setting="${k}">${values.map(([v,zh,en])=>`<option value="${v}" ${v===S[k]?'selected':''}>${word(zh,en)}</option>`).join('')}</select></label>`;
    const fmts = { crosshairOpacity:v=>Math.round(v*100)+'%', sens: v => (+v).toFixed(2), adsSens: v => (+v).toFixed(2), fov: v => v, volume: v => Math.round(v * 100), renderScale: v => Math.round(v * 100) + '%', buttonScale: v => Math.round(v * 100) + '%' };
    const r = this.render(`
      <div class="settings settings-index">
        <header><div class="hdr">设置</div><button class="btn small ghost" data-a="back">返回</button></header>
        <nav class="settings-tabs" aria-label="设置分类">${categories.map(([id,zh,en])=>`<button type="button" data-category="${id}">${word(zh,en)}</button>`).join('')}</nav>
        <div class="settings-body">
          <section data-panel="common interface">
            <div class="set-row"><span>语言</span><div class="seg" data-lang data-i18n-skip><div data-v="zh" class="${S.language==='en'?'':'sel'}">中文</div><div data-v="en" class="${S.language==='en'?'sel':''}">English</div></div></div>
          </section>
          <section data-panel="common display">
            <div class="set-row"><span>全屏模式</span><button class="btn ghost small" data-a="fullscreen">${document.fullscreenElement?'退出全屏':'进入全屏'}</button></div>
            <div class="qualityNote" data-full-note>请允许浏览器锁定 Esc，用于暂停和返回。长按 Esc 仍可紧急退出。</div>
          </section>
          <section data-panel="common interface">
            ${tog('quiet','免打扰模式')}
            <div class="qualityNote">隐藏战斗弹窗、击杀播报与方向提示。系统通知请开启 Windows「请勿打扰」。<br><span data-osd></span></div>
          </section>
          <section data-panel="common controls">
            <div class="set-row"><span>按键设置</span><button class="btn ghost small" data-a="keybinds">自定义键位…</button></div>
            <div class="set-row"><span>瞄准方式</span><div class="seg" data-t="toggleAim"><div data-v="0" class="${S.toggleAim?'':'sel'}">长按瞄准</div><div data-v="1" class="${S.toggleAim?'sel':''}">切换瞄准</div></div></div>
          </section>
          <section data-panel="controls">
            <div class="qualityNote">可变倍镜开镜后：近战键（默认 V）循环倍率，滚轮上推放大、下拉缩小。B 切换独立副镜。</div>
            ${rng('sens', '鼠标灵敏度', 0.2, 3, 0.05, fmts.sens)}
            ${rng('adsSens', '开镜灵敏度倍率', 0.3, 1.5, 0.05, fmts.adsSens)}
            ${tog('invertY', '反转 Y 轴')}
          </section>
          <section data-panel="display">
            <div class="set-row gradeRow"><span>画面质量</span><div class="seg" data-q="1">${PRESETS.map(q => `<div data-v="${q.id}" class="${S.quality === q.id ? 'sel' : ''}">${q.name}</div>`).join('')}</div></div>
            <div class="qualityNote" data-quality-note>${qualityLabel(S.quality)}</div>
            <div class="qualityNote">建议先保持 100% 渲染比例。切档即时生效，基础贴图尺寸重启后更新。</div>
            ${rng('renderScale', '渲染分辨率比例', 0.5, 1, 0.05, fmts.renderScale)}
            <div class="set-row"><span>帧率上限</span><select data-setting="frameLimit"><option value="0">跟随浏览器 / 显示器</option><option value="30">30 FPS</option><option value="60">60 FPS</option><option value="90">90 FPS</option><option value="120">120 FPS</option><option value="144">144 FPS</option><option value="165">165 FPS</option><option value="240">240 FPS</option></select></div>
            <div class="qualityNote">网页无法切换显卡驱动垂直同步；实际帧率也受浏览器和显示器刷新率限制。渲染分辨率比例会降低画面内部像素数，不会更改 Windows 桌面分辨率。</div>
            ${rng('fov', '视野 (FOV)', 65, 100, 1, fmts.fov)}
            <div style="font-size:11px;color:#777;margin-top:8px">阴影、过滤和泛光立即生效。天气密度在换图后生效，纹理分辨率在刷新页面后生效。</div>
          </section>
          <section data-panel="audio">
            <label class="set-row">音效库<select data-sound><option value="cs2">CS2 采样</option><option value="original">原版合成</option></select></label>
            ${rng('volume', '主音量', 0, 1, 0.01, fmts.volume)}
            ${tog('voice', '语音播报')}
          </section>
          <section data-panel="common audio">
            <div class="set-row"><span>播报音色</span><div class="voiceSelect"><select aria-label="播报音色" data-bank><option value="field">前线 · 沉稳男声</option><option value="tower">塔台 · 清晰女声</option></select><button type="button" class="btn ghost small" data-listen>试听</button></div></div>
            <div class="qualityNote" data-voice-note>优先使用自然普通话音色，可选声音取决于浏览器和系统语音包。</div>
          </section>
          <section data-panel="interface">
            ${rng('buttonScale', '界面按钮尺寸', 0.75, 1.25, 0.05, fmts.buttonScale)}
            ${tog('showFps', '显示帧数')}
            ${tog('damageNumbers', '伤害数字')}
            <div class="save-settings"><div class="qualityNote">${store.status}</div><button class="btn ghost small" data-a="resetp">重置存档</button></div>
          </section>
          <section data-panel="reticle">
            <div class="sightDemo">
              <canvas width="420" height="140" data-preview></canvas>
              <span>${word('实时预览 · 按住试射','Live · Hold to fire')}</span>
              <button type="button" data-motion aria-pressed="true">${word('模拟移动','Simulate movement')}</button>
              <small data-phase></small>
            </div>
            ${select('crosshairShape',word('准星类型','Shape'),[['cross','十字','Cross'],['t','T 型','T'],['circle','圆形','Circle']])}
            ${tog('crosshairDynamic',word('动态准星 · 移动扩散','Dynamic spread'))}
            ${tog('followKick','跟随后坐力')}
            <div class="reticle-grid">
              ${pixels('crosshairSize',word('长度 / 圆半径','Length / radius'))}
              ${pixels('crosshairGap','准星间距')}
              ${pixels('crosshairThickness','准星粗细')}
              ${color('crosshairColor','准星颜色')}
              ${tog('crosshairDot','中心点')}
              ${tog('crosshairOutline',word('轮廓','Outline'))}
              ${pixels('crosshairOutlineThickness',word('轮廓粗细','Outline width'))}
              ${color('crosshairOutlineColor',word('轮廓颜色','Outline color'))}
            </div>
            ${select('crosshairOutlineSide',word('轮廓位置','Outline edge'),[['full','完整轮廓','Full'],['top','半轮廓 · 上','Top only'],['bottom','半轮廓 · 下','Bottom only'],['left','半轮廓 · 左','Left only'],['right','半轮廓 · 右','Right only']])}
            ${rng('crosshairOpacity','准星不透明度',0,1,.05,fmts.crosshairOpacity)}
          </section>
        </div>
      </div>`, inGame ? 'solid' : 'dim', 'settings');
    r.querySelectorAll('input[type=range]').forEach(inp => inp.addEventListener('input', () => {
      const k = inp.dataset.k; S[k] = +inp.value;
      r.querySelector(`[data-v="${k}"]`).textContent = fmts[k](S[k]);
      if (k === 'volume') this.game.audio.setVolume(S[k]);
      if (k === 'renderScale') this.game.onResize();
      if (k === 'buttonScale') document.documentElement.style.setProperty('--ui-scale', S[k]);
      this.game.saveSettings();
    }));
    r.querySelector('[data-setting="frameLimit"]').value = String(S.frameLimit);
    const bank=r.querySelector('[data-bank]'), audio=this.game.audio;
    const library=r.querySelector('[data-sound]');library.value=S.soundLibrary==='original'?'original':'cs2';
    library.onchange=()=>{audio.library=S.soundLibrary=library.value;this.game.saveSettings();};
    const preview=r.querySelector('[data-preview]'),ctx=preview.getContext('2d');
    const motion=r.querySelector('[data-motion]'),phase=r.querySelector('[data-phase]');
    let firing=false,moving=true,started=0,raf=0;
    const draw=()=>{
      if(!preview.isConnected||this.settingsCategory!=='reticle')return;
      const t=performance.now()-started;
      const stride=moving?Math.max(0,Math.min(1,.5-Math.cos(t*Math.PI/1500))):0;
      const kick=firing?1-.65*((t%150)/150):0;
      const title=firing?word('射击','Firing'):stride?word('移动','Moving'):word('静止','Still');
      if(phase.textContent!==title)phase.textContent=title;
      ctx.clearRect(0,0,preview.width,preview.height);
      drawReticle(ctx,preview.width/2,preview.height/2-(S.followKick?kick*16:0),S,10*stride+8*kick);
      if((moving||firing)&&!raf)raf=requestAnimationFrame(()=>{raf=0;draw();});
    };
    const activate=category=>{
      this.settingsCategory=category;
      r.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===category)));
      r.querySelectorAll('[data-panel]').forEach(p=>{p.hidden=!p.dataset.panel.split(' ').includes(category);});
      r.querySelector('.settings-body').scrollTop=0;
      started=performance.now();draw();
    };
    this.on(r,'[data-category]',b=>activate(b.dataset.category));
    motion.onclick=()=>{moving=!moving;motion.setAttribute('aria-pressed',String(moving));started=performance.now();draw();};
    preview.onpointerdown=e=>{preview.setPointerCapture(e.pointerId);firing=true;draw();};
    preview.onlostpointercapture=()=>{firing=false;draw();};
    r.querySelectorAll('.pixel-input input').forEach(inp=>{
      const k=inp.dataset.k;
      inp.oninput=()=>{
        const value=inp.valueAsNumber;
        if(!Number.isFinite(value)||value<0)return;
        S[k]=value;draw();this.game.saveSettings();
      };
      inp.onblur=()=>{inp.value=Number.isFinite(S[k])&&S[k]>=0?S[k]:reticleDefaults[k];};
    });
    r.querySelectorAll('input[type=color]').forEach(inp=>{
      const k=inp.dataset.setting;
      inp.value=/^#[0-9a-f]{6}$/i.test(S[k])?S[k]:reticleDefaults[k];
      inp.oninput=()=>{S[k]=inp.value;draw();};
      inp.onchange=()=>{S[k]=inp.value;this.game.saveSettings();};
    });
    r.querySelectorAll('select[data-setting^="crosshair"]').forEach(inp=>{
      inp.onchange=()=>{S[inp.dataset.setting]=inp.value;draw();this.game.saveSettings();};
    });
    r.querySelector('[data-k="crosshairOpacity"]').addEventListener('input',draw);
    r.querySelector('[data-panel="reticle"]').addEventListener('click',draw);
    activate(initialCategory);
    bank.value=audio.bank;
    bank.onchange=()=>{audio.stopVoice();S.voiceBank=audio.bank=bank.value;this.game.saveSettings();};
    r.querySelector('[data-listen]').onclick=()=>{audio.stopVoice();
      const ok=audio.say(bank.value==='field'?'前线收到。保持警戒，准备行动。':'这里是塔台。信号清晰，祝你好运。',1,1,true);
      const who=selectSpeaker(window.speechSynthesis?.getVoices()||[],bank.value);
      r.querySelector('[data-voice-note]').textContent=!ok?'当前浏览器不支持语音合成。':who?'当前语音：'+who.name:'使用系统默认声线；可在系统中添加普通话语音包。';
    };
    r.querySelector('[data-setting="frameLimit"]').addEventListener('change', e => {
      S.frameLimit = Number(e.target.value) || 0; this.game._lastRenderedAt = 0; this.game.saveSettings();
    });
    this.on(r,'[data-a=fullscreen]',async()=>{
      try{
        if(document.fullscreenElement)await document.exitFullscreen();
        else {
          await document.documentElement.requestFullscreen({navigationUI:'hide'});
          try{
            await navigator.keyboard.lock(['Escape']);
            r.querySelector('[data-full-note]').textContent='短按 Esc 暂停或返回，使用这里的按钮退出全屏。';
          }catch{
            r.querySelector('[data-full-note]').textContent='未获键盘锁定权限。请允许此站点锁定键盘，或退出网页全屏后按 F11。';
          }
        }
      }catch{r.querySelector('[data-full-note]').textContent='浏览器拒绝了全屏请求，请按 F11。';}
    });
    r.querySelectorAll('.seg[data-t]').forEach(sg => sg.querySelectorAll('div').forEach(d => d.addEventListener('click', () => {
      const k = sg.dataset.t; S[k] = d.dataset.v === '1';
      sg.querySelectorAll('div').forEach(x => x.classList.toggle('sel', x === d));
      if(k==='quiet'){r.querySelector('[data-osd]').textContent='';this.game.applyQuiet();}
      if(k==='toggleAim')this.game.player?.ws?.clearZoom();
      if (k === 'voice') {audio.voice=S[k];if(!audio.voice)audio.stopVoice();}
      if (k === 'showFps') { const f = document.getElementById('fps'); if (f) f.classList.toggle('hidden', !S[k]); }
      if (k === 'damageNumbers' && !S[k]) this.game.hud.clearDamageNumbers();
      this.game.saveSettings();
    })));
    r.querySelectorAll('.seg[data-q] div').forEach(d => d.addEventListener('click', () => {
      S.quality = d.dataset.v; r.querySelectorAll('.seg[data-q] div').forEach(x => x.classList.toggle('sel', x === d));
      r.querySelector('[data-quality-note]').textContent=qualityLabel(S.quality);
      this.game.saveSettings(); this.game.qualityPending=true;
    }));
    r.querySelectorAll('.seg[data-lang] div').forEach(d => d.addEventListener('click', () => {
      S.language = d.dataset.v;
      r.querySelectorAll('.seg[data-lang] div').forEach(x => x.classList.toggle('sel', x === d));
      setLang(S.language);
      this.game.saveSettings();
      this.showSettings(from,this.settingsCategory);
    }));
    this.on(r, '[data-a=keybinds]', () => this.showKeybinds(from));
    this.on(r, '[data-a=resetp]', async () => { if (confirm('确定要重置所有配装与经验值吗？')) { store.removeItem('mf_profile'); if(await store.flush())location.reload(); } });
  }

  // ---------------- 自定义键位 ----------------
  showKeybinds(from) {
    this.keybindFrom = from || this.keybindFrom || 'main';
    const source = this.keybindFrom;
    const inGame = source === 'pause';
    const g = this.game;
    const row = a => `<div class="bind-row"><span>${a.name}</span><button type="button" class="bind-key" data-bind="${a.id}" title="点击改键 · 右键解绑">${esc(g.bindLabel(a.id))}</button></div>`;
    const groups = BIND_GROUPS.map(gr => `<div class="bind-group"><div class="bind-gt">${gr}</div>${BIND_ACTIONS.filter(a => a.group === gr).map(row).join('')}</div>`).join('');
    const r = this.render(`
      <div class="bindpage">
        <div class="hdr" style="margin-bottom:14px">自定义键位<small>点击键位即可修改 · Esc 取消 · 右键解绑</small></div>
        <div class="bind-note">「切换武器」始终支持鼠标滚轮，这里可额外绑一个键；冲刺和近战各带一个备用键（右 Shift / 鼠标侧键）。同一按键可绑定多个动作，冲突仅提示，不自动交换。</div>
        <div class="bind-grid">${groups}</div>
        <div id="kbConflicts" role="status" aria-live="polite" hidden style="flex:none;max-height:16vh;overflow:auto;white-space:pre-line;font-size:13px;line-height:1.55;color:#ffc478;padding:8px 12px;margin-top:8px;border-left:3px solid #efa753;background:#efa75312"></div>
        <div class="bind-actions">
          <button type="button" class="btn" data-a="kbback">返回</button>
          <button type="button" class="btn ghost small" data-a="kbreset">恢复默认键位</button>
          <span id="kbTip" style="color:var(--acc);font-size:13px"></span>
        </div>
      </div>`, inGame ? 'solid' : 'dim', 'keybinds');

    const paintAll = () => {
      const owners=new Map();
      for(const a of BIND_ACTIONS)for(const code of g.bindCodes(a.id)){
        if(!owners.has(code))owners.set(code,[]);
        owners.get(code).push(a);
      }
      const conflicts=new Set(),messages=[];
      for(const [code,actions] of owners){
        if(actions.length<2)continue;
        for(const a of actions)conflicts.add(a.id);
        messages.push(`${keyName(code)}：${actions.map(a=>a.name+(g.bindOf(a.id)===code?'':'（备用键）')).join('、')}`);
      }
      const note=r.querySelector('#kbConflicts');
      note.hidden=!messages.length;
      note.textContent=messages.length?'键位冲突（已保留全部绑定）\n'+messages.join('\n'):'';
      r.querySelectorAll('.bind-key').forEach(b=>{
        const id=b.dataset.bind;
        b.classList.remove('waiting');b.textContent=g.bindLabel(id);
        b.style.borderColor=conflicts.has(id)?'#efa753':'';
      });
    };
    paintAll();
    const tip = (txt) => { const el = r.querySelector('#kbTip'); if (el) { el.textContent = txt; clearTimeout(this._kbTipT); this._kbTipT = setTimeout(() => { if (el.isConnected) el.textContent = ''; }, 2200); } };
    let capture = null;
    const stopCapture = () => {
      if (!capture) return;
      const current = capture;
      capture = null;
      window.removeEventListener('keydown', current.onKey, true);
      window.removeEventListener('mousedown', current.onMouse, true);
      window.removeEventListener('blur', current.onBlur);
      this._keybindCapture = false;
      this._releaseCapture = null;
      if (current.btn.isConnected) current.btn.classList.remove('waiting');
      paintAll();
    };
    this._releaseCapture = stopCapture;
    const startCapture = (btn) => {
      if (capture) stopCapture();
      const act = btn.dataset.bind;
      const action = BIND_ACTIONS.find(a => a.id === act);
      const finish = (code) => {
        if (!capture || capture.btn !== btn) return;
        stopCapture();
        if (code) {
          g.setBind(act, code);
          tip(`已绑定 ${g.bindLabel(act)}`);
        } else {
          tip(`已取消修改「${action ? action.name : act}」`);
        }
        paintAll();
      };
      const onKey = e => {
        if (e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (e.code === 'Escape') {
          e.preventDefault(); e.stopImmediatePropagation();
          finish('');
          return;
        }
        if (!e.code || e.code === 'Unidentified' || e.code === 'Process') {
          e.preventDefault(); e.stopImmediatePropagation();
          tip('没有识别到物理按键，请关闭中文输入法后重试');
          return;
        }
        e.preventDefault(); e.stopImmediatePropagation();
        finish(e.code);
      };
      const onMouse = e => {
        if(e.target.closest?.('.navReturn')) { stopCapture(); return; }
        e.preventDefault(); e.stopImmediatePropagation();
        const block = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); };
        window.addEventListener('click', block, true);
        window.addEventListener('contextmenu', block, true);
        setTimeout(() => {
          window.removeEventListener('click', block, true);
          window.removeEventListener('contextmenu', block, true);
        }, 0);
        finish('Mouse' + e.button);
      };
      const onBlur = () => finish('');
      capture = { btn, onKey, onMouse, onBlur };
      this._keybindCapture = true;
      btn.classList.add('waiting');
      btn.textContent = '按任意键…';
      tip(`正在修改「${action ? action.name : act}」：按键盘或鼠标键，Esc 取消`);
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('mousedown', onMouse, true);
      window.addEventListener('blur', onBlur);
      try { btn.focus({ preventScroll: true }); } catch { btn.focus(); }
    };
    r.querySelectorAll('.bind-key').forEach(btn => {
      btn.addEventListener('click', () => startCapture(btn));
      btn.addEventListener('contextmenu', e => {
        e.preventDefault(); e.stopPropagation();
        if (capture) stopCapture();
        g.setBind(btn.dataset.bind, '');
        paintAll();
        tip(`已解绑「${BIND_ACTIONS.find(a => a.id === btn.dataset.bind).name}」`);
      });
    });
    this.on(r, '[data-a=kbreset]', () => { stopCapture(); g.resetBinds(); this.showKeybinds(source); });
  }

  // ---------------- 暂停 ----------------
  showPause() {
    this.pauseAt = performance.now();
    const g = this.game;
    const camp = g.mode && g.mode.constructor.name === 'Campaign';
    const training = g.mode && g.mode.kind === 'training';
    const draft=training&&g.mode.benchDraft;
    const canReturn=draft&&g.profile.classes[draft.ci]?.[draft.which]===draft.id;
    const r = this.render(`
      <div class="pause">
        <div class="hdr" style="margin-bottom:30px">${g.mode?.isNet?'仅本机暂停 · 对局继续':'已暂停'}<small>${camp ? '战役 · 午夜清道夫' : training ? '训练场' : '多人对战'}</small></div>
        ${!g.mode?.isNet&&g.player?.alive?'<div class="mbtn" data-a="commands"><div class="ico">/</div><div class="mt">演练指令与局内改装</div></div>':''}
        ${g.take?`<button class="btn small" data-stop-take data-i18n-skip>${g.settings.language==='en'?'Stop and save video':'停止录制并保存'}</button>`:''}
        <div class="mbtn" data-a="resume"><div class="ico">▶</div><div class="mt">继续游戏</div></div>
        ${camp ? '<div class="mbtn" data-a="cp"><div class="ico">↺</div><div class="mt">读取检查点</div></div>' : '<div class="mbtn" data-a="class"><div class="ico">⚙</div><div class="mt">更换配装</div></div>'}
        ${(camp || !(g.mode && g.mode.isNet && !g.net.isHost)) ? `<div class="mbtn" data-a="restart"><div class="ico">⟲</div><div class="mt">${camp ? '重新开始任务' : training ? '重新开始训练' : '重新开始对局'}</div></div>` : ''}
        <div class="mbtn" data-a="settings"><div class="ico">☰</div><div class="mt">设置</div></div>
        ${canReturn?'<div class="mbtn" data-a="backToBench"><div class="ico">⚙</div><div class="mt">返回枪匠 · 继续改装</div></div>':''}
        <div class="mbtn" data-a="quit"><div class="ico">✕</div><div class="mt">退出到主菜单</div></div>
        <div style="margin-top:20px;font-size:12px;color:#777">按 Esc 继续</div>
      </div>`, 'solid', 'pause');
    this.on(r,'[data-stop-take]',el=>{g.take?.stop();el.remove();});
    this.on(r,'[data-a=commands]',()=>consolePanel(this,true));
    this.on(r, '[data-a=resume]', () => this.resume());
    this.on(r, '[data-a=cp]', () => { g.paused = false; this.hide(); if (g.player.alive) { g.player.alive = false; g.dead = true; } g.mode.respawn(); });
    this.on(r, '[data-a=class]', () => this.showClassSelect(true));
    this.on(r, '[data-a=restart]', () => {
      const cfg = g.mode.cfg;
      g.paused = false;
      // 局域网对局：房主重开必须广播新 start（按下当前房间名单重新编队），否则各端不同帧
      if (!camp && g.mode.isNet) {
        if (g.net && g.net.isHost && g.net.room) {
          const nc = buildNetCfg(g.net.room, { ...cfg, ai:cfg.bots?.length || 0 });
          g.net.start(nc);
          g.startGame('net', nc);
          g.net.setPlaying(true);
        }
        return;
      }
      if(canReturn)return this.tryGunAtRange(draft);
      g.startGame(camp ? 'campaign' : (cfg && cfg.kind) || 'mp', cfg);
    });
    this.on(r, '[data-a=settings]', () => this.showSettings('pause'));
    this.on(r,'[data-a=backToBench]',()=>{
      g.exitToMenu();
      this.selClass=draft.ci;
      this.loadoutFrom=draft.from;
      this.showGunsmith(draft.ci,draft.which,draft);
    });
    this.on(r, '[data-a=quit]', () => { if (!camp && g.mode.isNet) g.net?.setPlaying(false); g.exitToMenu(); });
  }
  resume() {
    const g = this.game;
    g.pause(false);
  }

  // ---------------- 局内更换配装 ----------------
  showClassSelect(fromPause) {
    const g = this.game, P = g.profile;
    this.overlayOpen = true;
    if (document.pointerLockElement) document.exitPointerLock();
    const r = this.render(`
      <div style="margin:auto;width:760px">
        <div class="hdr" style="margin-bottom:18px">选择配装<small>${g.mode && g.mode.kind === 'training' ? '立即生效' : '将在下次部署时生效'}</small></div>
        <div class="pick-grid" style="grid-template-columns:1fr">${P.classes.map((c, i) => `<div class="pick ${i === P.selClass ? 'sel' : ''}" data-i="${i}" style="display:flex;justify-content:space-between;align-items:center"><div><b>${esc(c.name)}</b><span>${WEAPONS[c.primary].name}${Object.keys(c.patt || {}).length ? ' (' + Object.keys(c.patt).length + '配件)' : ''} · ${WEAPONS[c.secondary].name} · ${(LETHALS.find(x => x.id === c.lethal) || {}).name || ''} · ${(TACTICALS.find(x => x.id === c.tactical) || {}).name || ''}</span></div><div style="font-size:12px;color:#aaa;text-align:right">${c.perks.map(id => this.perk(id).icon + ' ' + this.perk(id).name).join('<br>')}</div></div>`).join('')}</div>
        <div style="margin-top:16px"><button class="btn ghost" data-a="close">取消</button></div>
      </div>`, 'solid', 'classSelect');
    this.classFromPause = !!fromPause;
    this.on(r, '.pick', el => {
      const i = +el.dataset.i;
      if (g.mode && g.mode.applyClass) g.mode.applyClass(i);
      this.selClass = i;
      g.hud.popup(g.mode && g.mode.kind === 'training' ? `已更换为「${P.classes[i].name}」` : `配装「${P.classes[i].name}」将在下次部署时生效`, '#d4f24a');
      this.hideClassSelect();
    });
  }
  hideClassSelect() {
    if (this.screen !== 'classSelect') return;
    this.overlayOpen = false;
    if (this.classFromPause && this.game.paused) { this.showPause(); return; }
    this.hide();
  }

  // ---------------- 结算 ----------------
  showResults(res) {
    this.overlayOpen = true;
    const g = this.game;
    g.hud.showScoreboard(false);
    const L = this.level();
    const r = this.render(`
      <div class="results">
        <div class="big ${res.win === 'win' ? 'win' : res.win === 'lose' ? 'lose' : ''}">${esc(res.title)}</div>
        <div style="font-size:18px;color:#ccc;letter-spacing:4px">${esc(res.sub || '')}</div>
        <div class="res-stats">${res.stats.map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('')}</div>
        ${res.board ? `<div id="sbCopy" style="max-height:38vh;overflow-y:auto;text-align:left;margin-bottom:20px">${res.board}</div>` : ''}
        <div style="font-size:13px;color:#999;margin-bottom:20px">等级 ${L.lv} · <div style="display:inline-block;width:200px;height:4px;background:#333;vertical-align:middle"><div style="height:100%;width:${Math.round(L.frac * 100)}%;background:var(--acc)"></div></div></div>
        <div style="display:flex;gap:12px;justify-content:center">${res.noAgain ? '<div style="color:#888;font-size:13px;align-self:center">等待房主开始下一局…</div>' : '<button class="btn" data-a="again">再来一局</button>'}<button class="btn ghost" data-a="menu">返回主菜单</button></div>
      </div>`, 'solid', 'results');
    this.on(r, '[data-a=again]', () => { this.overlayOpen = false; res.again(); });
    this.on(r, '[data-a=menu]', () => { this.overlayOpen = false; g.exitToMenu(); });
  }
}