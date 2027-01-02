import {makePanels,change,tick,sealWindows} from './panels.js';
import {neonLetters} from './nightSigns.js';
import { wetMap } from './rain.js';
import { localLandmarks } from './localLandmarks.js';
import { surfaceTier } from './surfaceTiers.js';
import { facadeTier } from './facades.js';
import { fieldTier } from './fieldKit.js';
import { bakeLightVolume } from './irradiance.js';
import { cityBox, flushCity, cityTier } from './cityBatch.js';
import { setHorizon, updateSkyline } from './horizon.js';
import { qualityOf } from './quality.js';
// 世界：几何构建、碰撞、射线、导航网格、光照天空
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mat, citySurface } from './materials.js';
import { blizzard } from './blizzard.js';
import { fixture, ladder } from './mapKit.js';
import { oriented, drum, intersects, rayCover, coverNormal, resolveCover } from './artCover.js';
import { placard, trimOpenings, billow } from './artSet.js';
import { addShell, rimDetail } from './artForms.js';
import { TileNoise, mulberry32, clamp, rand } from './util.js';

const PATH_DX = [1, -1, 0, 0, 1, 1, -1, -1];
const PATH_DZ = [0, 0, 1, -1, 1, -1, 1, -1];
const PATH_COST = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

function boxGeo(w, h, d, s) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * dims[f][0] / s, uv.getY(i) * dims[f][1] / s);
    }
  }
  return g;
}

// 把静态道具组内的 mesh 按材质合并，减少树木/车辆的 draw call
function mergeGroup(group) {
  const meshes = group.children.filter(o => o.isMesh);
  if (meshes.length < 2) return;
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map();
  for (const mesh of meshes) {
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(new THREE.Matrix4().copy(inv).multiply(mesh.matrixWorld));
    if (!byMat.has(mesh.material)) byMat.set(mesh.material, []);
    byMat.get(mesh.material).push(geo);
    group.remove(mesh);
  }
  for (const [material, geos] of byMat) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
}

// Single folded skin, not dozens of narrow boxes casting shadows onto each other.
function freightShell(w,h,d,{along,side}) {
  const g=boxGeo(w,h,d,2.5),idx=Array.from(g.index.array);
  const {position,normal,uv}=g.attributes,xyz=Array.from(position.array),ns=Array.from(normal.array),st=Array.from(uv.array);
  for(const s of [-1,1]){
    if(side&&s!==side)continue;
    const face=(along?0:4)+(s<0?1:0);
    const pieces=[],profile=[[-3.03,0,0]];
    for(let i=-6;i<=6;i++)for(const [du,r,slope] of [[-.152,0,0],[-.11,.014,.28],[-.065,.033,.08],[.065,.033,-.08],[.11,.014,-.28],[.152,0,0]])profile.push([i*.428+du,r,slope]);
    profile.push([3.03,0,0]);
    let last;
    for(const [u,r,slope] of profile){
      const a=xyz.length/3,outer=s*((along?w:d)/2+r),len=Math.hypot(1,slope);
      for(const v of [-h/2,h/2]){
        xyz.push(along?outer:u,v,along?u:outer);ns.push((along?s:-slope)/len,0,(along?-slope:s)/len);st.push((u+3.03)/2.5,(v+h/2)/2.5);
      }
      if(last!=null)pieces.push(...(s===(along?-1:1)?[last,a,a+1,last,a+1,last+1]:[last,a+1,a,last,last+1,a+1]));
      last=a;
    }
    idx.splice(face*6,6,...pieces);
  }
  g.setIndex(idx);for(const [key,data,size] of [['position',xyz,3],['normal',ns,3],['uv',st,2]])g.setAttribute(key,new THREE.Float32BufferAttribute(data,size));
  return g;
}

export class World {
  constructor(game, def) {
    this.game = game;
    this.scene = game.scene;
    this.def = def;
    this.boxes = [];
    this.geoLists = new Map();
    this.staticBoxes = new Set();
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.half = def.size / 2;
    this.spawns = { A: [], B: [], ffa: [] };
    this.flags = []; this.flagPos = [];
    this.points = {};
    // 可通行门洞（导航网格打通用）与可进入建筑的室内区域
    this.links = [];          // {a: Vector3, b: Vector3, type: 'ladder'|'zip'}，双向脚下落点
    this.posts = [];          // {x,y,z,kind: 'turret'|'mg'}，仅坐标，模型由玩法层管理
    this.rooms = [];          // {door,inside,corner}，地面层导航参考点
    this.doorways = [];
    this.indoorRects = [];
    this.indoorCells = [];
    this.lights = [];
    this.animated = []; this.ownedArt=[];
    this.tanks = [];          // 可炸毁的储油罐
    this.windows = [];        // 可翻越的窗洞（玩家靠近按跳跃翻进去）
    this.towers = [];         // 可进入的多层楼（楼梯井位置，供导航/测试用）
    this.props = [];          // 可打爆的载具/油桶（汽车、卡车、油桶）
    this.rng = mulberry32(def.seed || 7);
    // 碰撞盒空间索引：finalize 后启用，boxes 被替换/增删时惰性重建
    this._boxGrid = null; this._boxGridRef = null; this._boxGridLen = -1;
    this._boxIndexOn = false; this._boxCell = 4; this._boxGN = 1;
    this._boxStamp = null; this._stampSeq = 0; this._cand = null; this._candCount = 0;
  }

  // All scenery including dynamic props uses the current map's finishes.
  surfaceMat(name) { return this.palette?.[name] ?? mat(this.def.id==='neon'&&!this.legacyStreet?citySurface(name):name); }
  // ---------- 基础构建 ----------
  box(cx, y0, cz, w, h, d, matName = 'concrete', opt = {}) {
    if (!(w>0 && h>0 && d>0)) return null;
    const finish=this.def.id==='neon'&&!this.legacyStreet?citySurface(matName):matName;
    const m = this.palette?.[finish] ?? mat(finish);
    const key=[cx,y0,cz,w,h,d,opt.rotY||0].join('/');
    if (opt.visible !== false && !this.staticBoxes.has(key)) {
      this.staticBoxes.add(key);
      if(this.def.id==='neon' && !opt.panel && !this.staticReady && matName!=='asphaltWet'){
        const trim=opt.collide===false && Math.max(w,h,d)<=3.5 && ((w<=.14)+(h<=.14)+(d<=.14)>=2) && /^(metal|steel|darkMetal|wood|concreteDark|container)/.test(matName);
        cityBox(this,m,cx,y0+h/2,cz,w,h,d,opt.texScale||m.userData.texScale||2,
          !opt.rotY&&(opt.worldUV||/^(brick|plaster|concrete|tiles|sidewalk|city)/.test(finish)),trim,opt.rotY,opt.facade,opt.inside||this.furnishing,opt.cinema,
          opt.collide===false&&!opt.cinema&&!opt.inside&&Math.min(w,h,d)<.16&&Math.max(w,h,d)<8&&
          !/lamp|Paint|Azure|Rose|Jade|Warm|tailLamp|Glass/.test(finish));
      }else{
      const g = opt.panel ? freightShell(w,h,d,opt.panel) : boxGeo(w, h, d, opt.texScale || m.userData.texScale || 2);
      if (opt.rotY) g.rotateY(opt.rotY);
      g.translate(cx, y0 + h / 2, cz);
      // Align the courses and formwork across adjacent cutouts instead of
      // restarting the entire pattern at every door, sill, stair or floor slab.
      if (!opt.rotY && (this.palette || opt.worldUV || /^(brick|plaster|concrete|tiles|sidewalk|city)/.test(matName))) {
        const scale=opt.texScale||m.userData.texScale||2;
        const {position:p,normal:n,uv}=g.attributes;
        for(let i=0;i<p.count;i++) {
          const ax=n.getX(i), ay=n.getY(i), az=n.getZ(i);
          const u=ax ? -ax*p.getZ(i) : (az||1)*p.getX(i);
          const v=ay ? -ay*p.getZ(i) : p.getY(i);
          uv.setXY(i,u/scale,v/scale);
        }
      }
      if (!this.geoLists.has(m)) this.geoLists.set(m, []);
      // Thin, non-solid trim only. Keep markings, lamps, traversal and cover.
      const dims=[w,h,d].sort((a,b)=>a-b);
      g.userData.trim=opt.collide===false && dims[1]<=.14 && dims[2]<=3.5 &&
        /^(metal|steel|darkMetal|wood|concreteDark|container)/.test(matName);
      this.geoLists.get(m).push(g);
      }
    }
    if (opt.collide !== false) {
      const b=oriented(this,cx,cz,opt.rotY||0,0,0,y0,y0+h,w,d,this.paletteTags?.[matName]??matName);
      b.pen=opt.pen;
      return b;
    }
    return null;
  }
  collider(x0, y0, z0, x1, y1, z1) {
    const b = { x0, y0, z0, x1, y1, z1 };
    this.boxes.push(b); return b;
  }
  mesh(geo, matName, x, y, z, opt = {}) {
    const m = new THREE.Mesh(geo, typeof matName === 'string' ? this.surfaceMat(matName) : matName);
    m.position.set(x, y, z);
    if (opt.rotY) m.rotation.y = opt.rotY;
    m.castShadow = opt.cast !== false; m.receiveShadow = true;
    (opt.parent || this.root).add(m);
    return m;
  }

  // 带开口的墙 (轴对齐)
  wall(x0, z0, x1, z1, h, t, matName, openings = [], y0 = 0, facade = null) {
    const horiz = Math.abs(z1 - z0) < 0.001;
    const len = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const sx = Math.min(x0, x1), sz = Math.min(z0, z1);
    const wallOpt=facade?{facade}:undefined;
    const seg = (a, b, ya, yb) => {
      if (b - a < 0.01 || yb - ya < 0.01) return;
      const c = (a + b) / 2;
      if (horiz) this.box(sx + c, y0 + ya, z0, b - a, yb - ya, t, matName,wallOpt);
      else this.box(x0, y0 + ya, sz + c, t, yb - ya, b - a, matName,wallOpt);
    };
    const ops = openings.map(o => ({ a: o.c - o.w / 2, b: o.c + o.w / 2, y0: o.y0 || 0, y1: o.y1 || 2.3 })).sort((p, q) => p.a - q.a);
    // 记录人能走过的门洞：导航网格把墙体膨胀了 0.4 米，1.5 米宽的门缝常被完全堵死
    for (const o of ops) {
      const top = Math.min(o.y1, h);
      if (y0 + o.y0 > 0.45 || top - o.y0 < 1.9) continue;
      if (horiz) this.doorways.push({ x0: sx + o.a, x1: sx + o.b, z0: z0 - t / 2, z1: z0 + t / 2 });
      else this.doorways.push({ x0: x0 - t / 2, x1: x0 + t / 2, z0: sz + o.a, z1: sz + o.b });
    }
    let cur = 0;
    // 分割所有开口边界，求每一段实际可见墙面。窗洞与门洞交叠时保留并集。
    const edges=[...new Set([0,len,...ops.flatMap(o=>[clamp(o.a,0,len),clamp(o.b,0,len)])])].sort((a,b)=>a-b);
    for (const edge of edges.slice(1)) {
      let y=0;
      for(const o of ops.filter(o=>o.a<edge && o.b>cur).sort((a,b)=>a.y0-b.y0)) {
        seg(cur,edge,y,Math.min(o.y0,h)); y=Math.max(y,o.y1);
      }
      seg(cur,edge,y,h); cur=edge;
    }
    if(!this.palette)trimOpenings(this,ops,horiz,sx,sz,len,h,t,y0,matName);
  }

  // 可进入建筑 doors/windows: {n:[offset...], s:[], e:[], w:[]}, offset 以墙中心为0
  building(cx, cz, w, d, h, opt = {}) {
    const m = opt.mat || 'plaster', t = 0.3;
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    const mk = (side, len) => {
      const arr = [];
      for (const c of (opt.doors?.[side] || [])) arr.push({ c: len / 2 + c, w: opt.doorWidth ?? 1.5, y0: 0, y1: opt.doorHeight ?? 2.4 });
      for (const c of (opt.windows?.[side] || [])) arr.push({ c: len / 2 + c, w: 1.3, y0: 1.0, y1: 2.1 });
      return arr;
    };
    this.wall(x0, z0, x1, z0, h, t, m, mk('n', w));
    this.wall(x0, z1, x1, z1, h, t, m, mk('s', w));
    this.wall(x0, z0 + t / 2, x0, z1 - t / 2, h, t, m, mk('w', d - t));
    this.wall(x1, z0 + t / 2, x1, z1 - t / 2, h, t, m, mk('e', d - t));
    if (w > 2 && d > 2) this.indoorRects.push({ x0: x0 + t / 2, x1: x1 - t / 2, z0: z0 + t / 2, z1: z1 - t / 2, roofY: opt.roof === false ? 0 : h + 0.3 });
    // 记录窗洞：靠近窗边按跳跃可以翻进去（y0/y1 是窗台与窗楣的高度）
    for (const c of (opt.windows?.n || [])) this.windows.push({ x: x0 + w / 2 + c, z: z0, nx: 0, nz: -1, y0: 1.0, y1: 2.1 });
    for (const c of (opt.windows?.s || [])) this.windows.push({ x: x0 + w / 2 + c, z: z1, nx: 0, nz: 1, y0: 1.0, y1: 2.1 });
    for (const c of (opt.windows?.w || [])) this.windows.push({ x: x0, z: (z0 + t / 2) + (d - t) / 2 + c, nx: -1, nz: 0, y0: 1.0, y1: 2.1 });
    for (const c of (opt.windows?.e || [])) this.windows.push({ x: x1, z: (z0 + t / 2) + (d - t) / 2 + c, nx: 1, nz: 0, y0: 1.0, y1: 2.1 });
    if (opt.roof !== false) {
      this.box(cx, h, cz, w + 0.4, 0.3, d + 0.4, opt.roofMat || 'concreteDark');
      if (opt.parapet) {
        const pm = opt.roofMat || m;
        this.box(cx, h + 0.3, z0 - 0.05, w + 0.4, 0.6, 0.3, m);
        this.box(cx, h + 0.3, z1 + 0.05, w + 0.4, 0.6, 0.3, m);
        this.box(x0 - 0.05, h + 0.3, cz, 0.3, 0.6, d, m);
        this.box(x1 + 0.05, h + 0.3, cz, 0.3, 0.6, d, m);
      }
    }
    if (opt.floor !== false) this.box(cx, 0, cz, w - 0.3, 0.03, d - 0.3, opt.floor || 'tiles', { collide: false });
    if (opt.light) this.pointLight(cx, h - 0.4, cz, opt.light, 1.2, 10);
    return { x0, x1, z0, z1 };
  }

  // 实心建筑（大楼）
  block(cx, cz, w, h, d, matName = 'concrete', opt = {}) {
    this.box(cx, 0, cz, w, h, d, matName);
    if (opt.windows) {
      // 窗户面板（装饰）
      const rows = Math.floor((h - 1) / 3.2);
      const wm = opt.windowMat || 'windowDark';
      for (let r = 0; r < rows; r++) {
        const y = 1.6 + r * 3.2 + (r === 0 && opt.shopfront ? 0 : 0);
        const colsX = Math.floor(w / 3), colsZ = Math.floor(d / 3);
        for (let c = 0; c < colsX; c++) {
          const x = cx - w / 2 + (c + 0.5) * (w / colsX);
          const lit = typeof wm === 'function' ? wm() : wm;
          this.box(x, y, cz - d / 2 - 0.02, 1.4, 1.6, 0.06, lit, { collide: false });
          this.box(x, y, cz + d / 2 + 0.02, 1.4, 1.6, 0.06, typeof wm === 'function' ? wm() : wm, { collide: false });
        }
        for (let c = 0; c < colsZ; c++) {
          const z = cz - d / 2 + (c + 0.5) * (d / colsZ);
          this.box(cx - w / 2 - 0.02, y, z, 0.06, 1.6, 1.4, typeof wm === 'function' ? wm() : wm, { collide: false });
          this.box(cx + w / 2 + 0.02, y, z, 0.06, 1.6, 1.4, typeof wm === 'function' ? wm() : wm, { collide: false });
        }
      }
    }
    if (opt.roofEdge) this.box(cx, h, cz, w + 0.3, 0.4, d + 0.3, opt.roofEdge);
  }

  crate(x, z, s = 1.2, y = 0, rot = 0) {
    const g = new THREE.Group();
    const o = s / 2, t = s * 0.075;
    const panel = new THREE.Mesh(boxGeo(s * 0.96, s * 0.96, s * 0.96, s), this.surfaceMat('crate'));
    panel.position.y = s / 2; g.add(panel);
    const wm = this.surfaceMat('wood');
    const bar = (w, h, d, px, py, pz) => {
      const m = new THREE.Mesh(boxGeo(w, h, d, s * 0.7), wm);
      m.position.set(px, py, pz); g.add(m);
    };
    // 四根竖框
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(t, s, t, sx * (o - t / 2), s / 2, sz * (o - t / 2));
    // 上下横框
    for (const sy of [t / 2 + 0.01, s - t / 2 - 0.01]) {
      for (const sz of [-1, 1]) bar(s, t, t, 0, sy, sz * (o - t / 2));
      for (const sx of [-1, 1]) bar(t, t, s, sx * (o - t / 2), sy, 0);
    }
    // 前后交叉斜撑
    const diag = s * 0.88;
    for (const sz of [-1, 1]) for (const dir of [-1, 1]) {
      const m = new THREE.Mesh(boxGeo(diag, t * 0.8, t * 0.5, s * 0.7), wm);
      m.position.set(0, s / 2, sz * (o + 0.001));
      m.rotation.z = dir * Math.PI / 4; g.add(m);
    }
    // 四角包角铁皮：贴在外表面并略微凸出，避免与木框共面造成闪烁
    const ct = s * 0.02, cl = s * 0.18;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const sy of [-1, 1]) {
      const py = s / 2 + sy * (o - cl / 2 - t * 0.4);
      const inner = o - cl / 2 - t * 0.4;
      const bx = new THREE.Mesh(boxGeo(ct, cl, cl, s), this.surfaceMat('darkMetal'));
      bx.position.set(sx * (o + ct / 2 + 0.002), py, sz * inner); g.add(bx);
      const bz = new THREE.Mesh(boxGeo(cl, cl, ct, s), this.surfaceMat('darkMetal'));
      bz.position.set(sx * inner, py, sz * (o + ct / 2 + 0.002)); g.add(bz);
    }
    // 前面的喷漆标识
    const label=placard(this,Math.abs(Math.floor(x*5+z*3))%4,s*.29,s*.146);
    label.position.set(.26*s,.5*s,o-.017*s); g.add(label);
    // 正面金属锁扣与背面铰链
    const latchM = this.surfaceMat('darkMetal');
    for (const sx of [-1, 1]) {
      const plate = new THREE.Mesh(boxGeo(s * 0.07, s * 0.12, s * 0.012, s), latchM);
      plate.position.set(sx * s * 0.24, s * 0.55, o + 0.01); g.add(plate);
      const hook = new THREE.Mesh(boxGeo(s * 0.035, s * 0.03, s * 0.022, s), latchM);
      hook.position.set(sx * s * 0.24, s * 0.49, o + 0.02); g.add(hook);
      const hinge = new THREE.Mesh(boxGeo(s * 0.08, s * 0.1, s * 0.014, s), latchM);
      hinge.position.set(sx * s * 0.22, s * 0.78, -o - 0.01); g.add(hinge);
    }
    // 底部磨损与泥污
    const wearM = this.surfaceMat('rust');
    for (const sz of [-1, 1]) {
      const strip = new THREE.Mesh(boxGeo(s * 0.92, s * 0.05, 0.006, s), wearM);
      strip.position.set(0, s * 0.06, sz * (o + 0.004)); g.add(strip);
    }
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(boxGeo(0.006, s * 0.05, s * 0.92, s), wearM);
      strip.position.set(sx * (o + 0.004), s * 0.06, 0); g.add(strip);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    mergeGroup(g);
    g.position.set(x, y, z); g.rotation.y = rot;
    this.root.add(g);
    this.box(x, y, z, s, s, s, 'crate', { visible: false, rotY: rot });
    return g;
  }
  crateStack(x, z) {
    this.crate(x, z, 1.2); this.crate(x + 1.25, z, 1.2); this.crate(x + 0.6, z, 1.1, 1.2, 0.3);
  }
  container(x, z, rotY = 0, color = 'containerRed', y = 0, doorOpen = false) {
    const along=Math.abs(Math.sin(rotY))>.7, trim={collide:false};
    (this.fixtureSites??=[]).push({x,y,z,along,doorOpen});
    // 局部 u 轴始终沿箱长。关闭箱用单个碰撞体，贯通箱只挡侧壁与顶板。
    const part=(u,v,h,len,depth,rise,material,solid=false)=>this.box(
      x+(along?v:u),y+h,z+(along?u:v),along?depth:len,rise,along?len:depth,material,solid?(material===color&&rise>2?{panel:{along,side:Math.sign(v)}}:{}):trim);
    if (doorOpen) {
      for (const s of [-1,1]) part(0,1.15*s,0,6.06,.14,2.45,color,true);
      part(0,0,2.45,6.06,2.44,.15,color,true);
      part(0,0,.015,6.04,2.15,.035,'metalRoof');
      part(0,0,2.36,2.54,.24,.085,'darkMetal');
      part(0,0,2.32,2.39,.13,.04,'lampCold');
    } else part(0,0,0,6.06,2.44,2.6,color,true);
    for (const s of [-1,1]) {
      // 沿外壁布置窄框，避免叠箱的上下两块大平板重叠。
      for(const v of [.012,2.473]) part(0,1.243*s,v,5.84,.047,.115,'darkMetal');
      const label=placard(this,s<0 ? 4 : 5,1.28,.52);
      label.position.set(x+(along ? s*1.266 : -1.79),y+1.91,z+(along ? -1.79 : s*1.266));
      label.rotation.y=(along ? Math.PI/2 : 0)+(s<0 ? Math.PI : 0);
      label.receiveShadow=true;this.root.add(label);
      for(const c of [-1,1]) {
        part(2.979*s,c*1.17,.009,.16,.19,2.582,'darkMetal');
        for (const off of [.06,2.37]) part(3.071*s,c*1.17,off,.03,.15,.14,'steel');
      }
      part(3.047*s,0,2.435,.049,2.14,.132,doorOpen?'yellowPaint':'darkMetal');
      if (!doorOpen) {
        for (const k of [-1,1]) {
          part(s*3.056,k*.53,.15,.05,.059,2.24,'steel');
          part(s*3.101,k*.41,1.04,.043,.29,.075,'darkMetal');
          for(const off of [.26,2.1])part(s*3.074,k*.53,off,.077,.105,.072,'darkMetal');
        }
        part(s*3.047,0,.08,.045,.044,2.34,'darkMetal');
        part(s*3.046,.81,1.74,.032,.29,.24,'whitePaint');
        part(s*3.07,.81,1.9,.018,.25,.054,'redPaint');
      }
    }
  }
  sandbags(x, z, len, rotY = 0, h = 1.0) {
    const along = Math.abs(Math.sin(rotY)) > 0.7;
    const rows = Math.round(h / 0.25);
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * 0.25;
      const n = Math.floor((len - off) / 0.55);
      const places=this.sackPlaces??=[],m=this.surfaceMat('sandbag');
      for (let i = 0; i < n; i++) {
        const t = -len / 2 + off + 0.28 + i * 0.55;
        const angle=(along?Math.PI/2:0)+(this.rng()-.5)*.2;
        const shift=.036*Math.sin(13.4*i+7.2*r+x);
        places.push([along?x+shift:x+t,r*.24+.12,along?z+t:z+shift,angle,shift*.78,m]);
      }
    }
    this.box(x, 0, z, along ? 0.6 : len, h, along ? len : 0.6, 'sandbag', { visible: false });
  }
  barrier(x, z, rotY = 0) { // 混凝土防爆墙
    const along = Math.abs(Math.sin(rotY)) > 0.7;
    this.box(x, 0, z, along ? 0.9 : 2.2, 0.35, along ? 2.2 : 0.9, 'concrete');
    this.box(x, 0.35, z, along ? 0.35 : 2.2, 2.6, along ? 2.2 : 0.35, 'concrete');
  }
  jersey(x, z, rotY = 0) {
    const along = Math.abs(Math.sin(rotY)) > 0.7;
    this.box(x, 0, z, along ? 0.6 : 3, 0.3, along ? 3 : 0.6, 'concrete');
    this.box(x, 0.3, z, along ? 0.3 : 3, 0.6, along ? 3 : 0.3, 'concrete');
  }
  car(x, z, rotY = 0, color = 0x8a1c1c, burnt = false) {
    const g = new THREE.Group();
    const paint = burnt ? this.surfaceMat('burnt') : new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.15 });
    if (!burnt) { paint.roughnessMap=this.surfaceMat('steel').roughnessMap; this.ownedArt.push(paint); }
    // Rolled sills, fenders, belt line, raked glazing and a separate floating roof.
    addShell(g,paint,[[.30,.82,-2.01,2,.15],[.43,.91,-2.11,2.1,.11],
      [.78,.916,-2.12,2.11,.13],[.91,.884,-2.08,2.08,.14],[1,.828,-1.52,1.67,.13]]);
    addShell(g,burnt ? paint : this.surfaceMat('windowDark'),[[.985,.808,-1.12,1.55,.102],[1.455,.685,-.54,1.064,.12]]);
    addShell(g,paint,[[1.445,.702,-.555,1.08,.114],[1.506,.676,-.505,1.02,.13],[1.53,.52,-.31,.86,.13]]);
    for (const side of [-1,1]) {
      for (const [z,width,lean] of [[-.78,.058,.54],[.15,.092,0],[1.23,.14,-.42]]) {
        const rail=new THREE.Mesh(new THREE.BoxGeometry(.045,Math.hypot(.48,.13,lean),width),paint);
        rail.position.set(side*.751,1.219,z);
        rail.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-side*.13,.47,lean).normalize());
        g.add(rail);
      }
      const sill=new THREE.Mesh(new THREE.BoxGeometry(.043,.105,1.94),this.surfaceMat('darkMetal'));
      sill.position.set(side*.898,.422,0); g.add(sill);
    }
    const wg = new THREE.CylinderGeometry(0.34, 0.34, 0.25, 16); wg.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) {
      const w = new THREE.Mesh(wg, this.surfaceMat('rubber')); w.position.set(wx, 0.34, wz); g.add(w);
    }
    const lg = new THREE.BoxGeometry(0.3, 0.12, 0.05);
    if (!burnt) {
      for (const lx of [-0.6, 0.6]) {
        const l = new THREE.Mesh(lg, this.surfaceMat('lampCold')); l.position.set(lx, 0.75, -2.11); g.add(l);
        const r = new THREE.Mesh(lg, this.surfaceMat('tailLamp')); r.position.set(lx, 0.8, 2.11); g.add(r);
      }
    }
    // 保险杠、格栅、后视镜、轮毂与车牌
    const trim = burnt ? this.surfaceMat('burnt') : this.surfaceMat('darkMetal');
    for (const bz of [-2.14, 2.14]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.16, 0.18), trim); b.position.set(0, 0.5, bz); g.add(b);
    }
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 0.07), trim); grille.position.set(0, 0.72, -2.13); g.add(grille);
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.05), this.surfaceMat('steel')); bar.position.set(i * 0.18, 0.72, -2.17); g.add(bar);
    }
    for (const sx of [-1, 1]) {
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.1), trim); mir.position.set(sx * 0.95, 1.2, -0.85); g.add(mir);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.03), trim); arm.position.set(sx * 0.86, 1.2, -0.85); g.add(arm);
    }
    for (const [wx, wz] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) {
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.27, 12), this.surfaceMat('steel'));
      hub.rotation.z = Math.PI / 2; hub.position.set(wx, 0.34, wz); g.add(hub);
      rimDetail(g,wx,wz,.34,.14,trim,this.surfaceMat('steel'));
    }
    // 车门缝、门把手与油箱盖
    for (const sx of [-1, 1]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.52, 0.02), this.surfaceMat('burnt'));
      seam.position.set(sx * .916, .7, -.1); g.add(seam);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.12), trim);
      handle.position.set(sx*.899, .875,.25); g.add(handle);
      const fuel = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.077, 0.022, 12), this.surfaceMat('steel'));
      fuel.rotation.z = Math.PI / 2; fuel.position.set(sx * .918, .62, 1.62); g.add(fuel);
    }
    if (!burnt) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.03), this.surfaceMat('whitePaint')); plate.position.set(0, 0.48, 2.23); g.add(plate);
    }
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.75, 5), trim); antenna.position.set(0.6, 1.6, 1.0); g.add(antenna);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    mergeGroup(g);
    g.position.set(x, 0, z); g.rotation.y = rotY;
    this.root.add(g);
    const cols = [
      oriented(this,x,z,rotY,0,0,.30,.973,1.85,4.26,'metal'),
      oriented(this,x,z,rotY,0,.22,.973,1.22,1.58,2.48,'metal'),
      oriented(this,x,z,rotY,0,.24,1.22,1.53,1.43,1.93,'metal')
    ];
    for(const side of [-1,1])for(const axle of [-1.3,1.3])
      cols.push(...this._wheelParts(x,z,rotY,side*.85,axle,.34,.25));
    // 油箱弱点：右侧后翼子板的加油口。打中这里伤害 ×3.4，两三枪就能把车打爆
    const fl = new THREE.Vector3(.918, .62, 1.62).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    if (!burnt) this.addProp('car', x, z, 140, g, cols, 2.4, { x: x + fl.x, y: fl.y, z: z + fl.z, r: 0.5 });
    return g;
  }
  truck(x, z, rotY = 0, color = 0xd9d4c4) {
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.3 });
    this.ownedArt.push(paint);
    paint.roughnessMap=this.surfaceMat('steel').roughnessMap;
    addShell(g,paint,[[.53,.88,-2.48,-.7,.13],[.77,1,-2.56,-.69,.09],[1.30,1,-2.54,-.69,.095]]);
    addShell(g,this.surfaceMat('windowDark'),[[1.29,.97,-2.53,-.72,.083],[1.8,.93,-2.28,-.75,.08]]);
    addShell(g,paint,[[1.79,.99,-2.36,-.7,.1],[1.895,.94,-2.3,-.74,.115]]);
    addShell(g,paint,[[.59,.91,-3.51,-2.4,.1],[1.19,1,-3.51,-2.4,.13],[1.34,.74,-3.36,-2.4,.08]]);
    for(const sx of [-1,1]) {
      for(const front of [false,true]) {
        const pillar=new THREE.Mesh(new THREE.BoxGeometry(.09,.59,front ? .092 : .20),paint);
        pillar.position.set(sx*.946,1.55,front ? -2.35 : -.84); pillar.rotation.x=front ? .45 : 0;g.add(pillar);
      }
      for(let i=0;i<5;i++) {
        const brace=new THREE.Mesh(new THREE.BoxGeometry(.046,.53,.088),this.surfaceMat('darkMetal'));
        brace.position.set(sx*1.054,1.31,-.56+i*.726);g.add(brace);
      }
    }
    for(let i=0;i<5;i++) {
      const fin=new THREE.Mesh(new THREE.BoxGeometry(1.06,.041,.049),this.surfaceMat('darkMetal'));
      fin.position.set(0,.82+i*.077,-3.525);g.add(fin);
    }
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.3, 3.2), paint); bed.position.set(0, 0.9, 0.9);
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 3.2), paint); s1.position.set(-1.0, 1.3, 0.9);
    const s2 = s1.clone(); s2.position.x = 1.0;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.5, 0.08), paint); tail.position.set(0, 1.3, 2.5);
    g.add(bed, s1, s2, tail);
    const wg = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16); wg.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-0.95, -2.7], [0.95, -2.7], [-0.95, 1.4], [0.95, 1.4]]) {
      const w = new THREE.Mesh(wg, this.surfaceMat('rubber')); w.position.set(wx, 0.42, wz); g.add(w);
    }
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.05), this.surfaceMat('lampCold'));
    hl.position.set(-0.7, 1.05, -3.52); g.add(hl); const hl2 = hl.clone(); hl2.position.x = 0.7; g.add(hl2);
    // 轮毂、侧护栏、油箱、排气管与踏板
    for (const [wx, wz] of [[-0.95, -2.7], [0.95, -2.7], [-0.95, 1.4], [0.95, 1.4]]) {
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 12), this.surfaceMat('steel'));
      hub.rotation.z = Math.PI / 2; hub.position.set(wx, 0.42, wz); g.add(hub);
      rimDetail(g,wx,wz,.42,.165,this.surfaceMat('darkMetal'),this.surfaceMat('steel'));
    }
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 3.1), this.surfaceMat('darkMetal')); rail.position.set(sx * 1.04, 1.62, 0.9); g.add(rail);
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.7), this.surfaceMat('darkMetal')); step.position.set(sx * 1.02, 0.4, -1.5); g.add(step);
    }
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 0.8), this.surfaceMat('darkMetal')); tank.position.set(-0.98, 0.72, 0.05); g.add(tank);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8), this.surfaceMat('steel')); pipe.position.set(0.99, 0.68, -0.9); g.add(pipe);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.14), this.surfaceMat('darkMetal')); bumper.position.set(0, 0.62, -3.6); g.add(bumper);
    // 车门缝、门把手与后视镜
    for (const sx of [-1, 1]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.85, 0.02), this.surfaceMat('burnt'));
      seam.position.set(sx * 1.002, 1.32, -1.0); g.add(seam);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.14), this.surfaceMat('darkMetal'));
      handle.position.set(sx * 1.012, 1.4, -1.35); g.add(handle);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.06), this.surfaceMat('darkMetal'));
      mirror.position.set(sx * 1.14, 1.62, -2.35); g.add(mirror);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    mergeGroup(g);
    g.position.set(x, 0, z); g.rotation.y = rotY;
    this.root.add(g);
    const cols=this._truckParts(x,z,rotY);
    // 卡车侧面的油箱也是弱点
    const fl = new THREE.Vector3(-0.98, 0.72, 0.05).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    this.addProp('truck', x, z, 320, g, cols, 3.6, { x: x + fl.x, y: fl.y, z: z + fl.z, r: 0.55 });
    return g;
  }
  // 登记一个可被打爆的东西：碰撞盒上挂引用，子弹命中就能顺着找回它
  addProp(kind, x, z, hp, group, cols, r, fuel = null) {
    const p = { kind, x, z, r, hp, maxHp: hp, alive: true, group, cols, smokeAcc: 0, fuel };
    group.traverse(o=>{if(o.isMesh)o.userData.keep=true;});
    for (const c of cols) c.hitProp = p;
    this.props.push(p);
    return p;
  }
  alterPanel(p,dmg,open=false,remote=false){change(this,p,dmg,open,remote);}
  tickRepair(dt){tick(this,dt);}
  damageProp(p, dmg, opts = {}) {
    if (!p || !p.alive || !(dmg > 0)) return false;
    p.hp -= dmg;
    if (p.hp > 0) return false;
    this.breakProp(p, opts);
    return true;
  }
  breakProp(p, opts = {}) {
    if (!p || !p.alive) return;
    p.alive = false; p.hp = 0;
    this.game.makeNoise?.(new THREE.Vector3(p.x,1,p.z),27,null,true);
    if(!p.savedMaterials){p.savedMaterials=[];p.group.traverse(o=>{if(o.isMesh)p.savedMaterials.push([o,o.material]);});}
    if (p.kind === 'barrel') {
      if(p.flame)p.flame.dur=0;
      if(p.glow){p.glow.userData.extinguished=true;p.glow.intensity=0;}
      this.boxes = this.boxes.filter(b => !p.cols.includes(b));
      p.group.visible = false;
    } else {
      // 车辆：烧成焦黑残骸，仍是能挡子弹的掩体
      if (p.group) p.group.traverse(o => { if (o.isMesh) o.material = this.surfaceMat('burnt'); });
    }
    const fx = this.game.effects;
    if (fx) {
      fx.addFireSource(new THREE.Vector3(p.x, p.kind === 'barrel' ? 0.06 : 1.1, p.z), p.kind === 'barrel' ? 0.5 : 1.2, p.kind === 'barrel' ? .65 : 18);
      if (p.kind !== 'barrel') fx.addFireSource(new THREE.Vector3(p.x + 1.2, 0.5, p.z - 0.6), 0.7, 12);
    }
    // 连锁引爆
    for (const o of this.props) {
      if (o === p || !o.alive) continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d > p.r + o.r + (p.kind === 'barrel' ? 5 : 9)) continue;
      const cycle=this.epoch;
      setTimeout(() => {
        if (this.game.world !== this||cycle!==this.epoch) return;
        this.damageProp(o, 9999, { chain: true, weapon: '连锁爆炸', netVis: opts.netVis });
      }, 180 + d * 10);
    }
    if (this.game.onPropBreak) this.game.onPropBreak(p, opts);
  }
  _wheelParts(x,z,angle,u,v,r,width){
    // Match the curved tyre silhouette instead of blocking its empty corners.
    return [[0,.16,.74],[.16,.43,.99],[.43,.57,.99],[.57,.84,.99],[.84,1,.74]].map(([a,b,f])=>
      oriented(this,x,z,angle,u,v,2*r*a,2*r*b,width,2*r*f,'rubber'));
  }
  _truckParts(x,z,angle) {
    const part=(u,v,y0,y1,w,d)=>oriented(this,x,z,angle,u,v,y0,y1,w,d,'metal');
    const cols=[part(0,-2.995,.59,1.30,2.02,1.16), part(0,-1.57,.53,1.89,2.02,1.77),
      part(0,.91,.75,1.05,2.12,3.21),part(-1,.9,1.05,1.65,.13,3.2),
      part(1,.9,1.05,1.65,.13,3.2),part(0,2.49,1.05,1.55,2.1,.1)];
    for(const side of [-1,1]){
      for(const axle of [-2.7,1.4])cols.push(...this._wheelParts(x,z,angle,side*.95,axle,.42,.30));
      cols.push(part(side*1.02,-1.5,.37,.43,.3,.7));
    }
    cols.push(part(-.98,.05,.57,.87,.38,.8),part(0,-3.6,.53,.71,2.1,.14));
    return cols;
  }
  truckCollider(x, z, rotY=0) {
    // Some old maps call this immediately after truck(), sometimes with rounded yaw.
    if (!this.props.some(p=>p.kind==='truck' && p.x===x && p.z===z)) this._truckParts(x,z,rotY);
  }
  barrel(x, z, matName = 'containerBlue', fire = false) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 20, 1), this.surfaceMat(matName));
    body.position.y = 0.45; g.add(body);
    // 桶箍
    for (const yy of [0.14, 0.45, 0.76]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.055, 20), this.surfaceMat('darkMetal'));
      ring.position.y = yy; g.add(ring);
    }
    // 顶盖、底圈、加注口
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.035, 20), this.surfaceMat('darkMetal'));
    lid.position.y = 0.925; g.add(lid);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.312, 0.312, 0.045, 20), this.surfaceMat('darkMetal'));
    rim.position.y = 0.03; g.add(rim);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), this.surfaceMat('steel'));
    cap.position.set(0.15, 0.95, 0.02); g.add(cap);
    // 纵向焊缝与出口塞
    const weld = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.86, 5), this.surfaceMat('darkMetal'));
    weld.position.set(0.3, 0.45, 0); g.add(weld);
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 8), this.surfaceMat('steel'));
    vent.position.set(-0.16, 0.94, 0.02); g.add(vent);
    // Clean factory enamel in Neon; only aged barrels have rust decals.
    if(this.def.id!=='neon')for (const [ang, yy, w, h] of [[0.7, 0.34, 0.11, 0.14], [-1.2, 0.62, 0.08, 0.1], [2.4, 0.2, 0.12, 0.08]]) {
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.surfaceMat('rust'));
      patch.position.set(Math.sin(ang) * 0.302, yy, Math.cos(ang) * 0.302);
      patch.rotation.y = ang;
      g.add(patch);
    }
    // 桶身标识
    const label=placard(this,Math.abs(Math.floor(x+z))%2+6,.26,.155);
    // Wrap a subdivided label around the drum, so the corners do not float.
    const wrapped=new THREE.PlaneGeometry(.26,.155,6,1);
    const uv=label.geometry.attributes.uv, target=wrapped.attributes.uv;
    for(let i=0;i<target.count;i++) {
      const a=wrapped.attributes.position.getX(i)/.304;
      wrapped.attributes.position.setXYZ(i,Math.sin(a)*.304,wrapped.attributes.position.getY(i),Math.cos(a)*.304);
      target.setXY(i,uv.getX(0)+target.getX(i)*(uv.getX(1)-uv.getX(0)),i<7?uv.getY(0):uv.getY(2));
    }
    wrapped.computeVertexNormals(); label.geometry.dispose(); label.geometry=wrapped;
    label.position.y=.596;g.add(label);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    mergeGroup(g);
    g.position.set(x, 0, z);
    this.root.add(g);
    const bc = drum(this,x,z,0,.945,.304,matName);
    const barrel=this.addProp('barrel', x, z, 45, g, [bc], 0.5);
    if (fire) {
      barrel.flame=this.game.effects?.addFireSource(new THREE.Vector3(x, 0.95, z), 0.4);
      barrel.glow=this.pointLight(x, 1.6, z, 0xff8a3a, 2.5, 12, true);
    }
    return g;
  }
  tank(x, z, r, h, matName = 'metal') {
    // 可破坏储油罐：单独一个 Group，网格标记 keep=true 让 batchStatic 跳过，
    // 打爆时才能整组隐藏换成残骸（合并进静态大网格后就再也拿不出来了）
    const group = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 64), this.surfaceMat(matName));
    shell.position.y = h / 2; group.add(shell);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2), this.surfaceMat(matName));
    dome.position.y = h; dome.scale.y = 0.25; group.add(dome);
    // 罐身加强箍
    for (const f of [0.32, 0.66]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.055, 8, 64), this.surfaceMat('darkMetal'));
      ring.rotation.x = Math.PI / 2; ring.position.y = h * f; group.add(ring);
    }
    // 顶部人孔 + 侧壁爬梯
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.11, r * 0.14, 0.5, 10), this.surfaceMat('darkMetal'));
    hatch.position.y = h + r * 0.2; group.add(hatch);
    // Rungs and hoop cage with real gaps; bundle into the tank's two material batches.
    const metal=this.surfaceMat('darkMetal');
    for(const s of [-1,1]) {
      const rail=new THREE.Mesh(new THREE.CylinderGeometry(.037,.037,h+.42,6),metal);
      rail.position.set(s*.32,h*.5+.21,r+.12); group.add(rail);
    }
    for(let i=.24;i<h+.25;i+=.34) {
      const rung=new THREE.Mesh(new THREE.CylinderGeometry(.024,.024,.64,6),metal);
      rung.rotation.z=Math.PI/2; rung.position.set(0,i,r+.12); group.add(rung);
    }
    for(let i=2.25;i<h;i+=1.1) {
      const hoop=new THREE.Mesh(new THREE.TorusGeometry(.42,.024,4,12,Math.PI),metal);
      hoop.rotation.x=Math.PI/2;hoop.position.set(0,i,r+.12);group.add(hoop);
    }
    shell.geometry.attributes.uv.array.forEach((v,i,a)=>{a[i]=v*(i%2 ? h : 2*Math.PI*r)/3;});
    mergeGroup(group);
    group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.keep = true; } });
    group.position.set(x, 0, z);
    this.root.add(group);
    // The shallow dome is approximated by two climbable concentric steps.
    const cols=[drum(this,x,z,0,h,r,matName),drum(this,x,z,h,h+r*.14,r*.91,matName),
      drum(this,x,z,h+r*.14,h+r*.24,r*.59,matName)];
    const tk = {
      x, z, r, h, alive: true, group, cols, matName,
      maxHp: 300 + r * 20, hp: 0, smokeAcc: 0, hitT: 0,
    };
    tk.hp = tk.maxHp;
    for (const c of cols) { c.hitTank = tk; c.mat = matName; }
    this.tanks.push(tk);
    return tk;
  }

  // ---------- 油罐破坏 ----------
  // 返回是否被这一下打爆（伤害结算与广播由 game.onTankBreak 负责）
  damageTank(tk, dmg, opts = {}) {
    if (!tk || !tk.alive || !(dmg > 0)) return false;
    tk.hp -= dmg;
    tk.hitT = 0.22;
    if (tk.hp > 0) return false;
    this.breakTank(tk, opts);
    return true;
  }
  breakTank(tk, opts = {}) {
    if (!tk || !tk.alive) return;
    tk.alive = false; tk.hp = 0;
    // 碰撞体移除：子弹/人都不再被已炸掉的罐体挡住
    const dead = new Set(tk.cols);
    this.boxes = this.boxes.filter(b => !dead.has(b));
    if (tk.group) tk.group.visible = false;
    // 残骸：被掀掉顶盖的敞口罐底 + 焦黑碎片
    const stumpH = Math.max(1.1, tk.h * 0.26);
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(tk.r * 1.03, tk.r * 0.98, stumpH, 24, 1, true), this.surfaceMat('rust'));
    body.position.y = stumpH / 2; g.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(tk.r * 1.01, 0.1, 6, 24), this.surfaceMat('darkMetal'));
    rim.rotation.x = Math.PI / 2; rim.position.y = stumpH; g.add(rim);
    const rr = mulberry32(Math.floor(tk.x * 17 + tk.z * 5));
    for (let i = 0; i < 4; i++) {
      const a = rr() * Math.PI * 2, d = tk.r * (0.7 + rr() * 1.5);
      const shard = new THREE.Mesh(new THREE.BoxGeometry(0.7 + rr() * 0.6, 0.1, 0.9 + rr() * 0.6), this.surfaceMat('metal'));
      shard.position.set(Math.cos(a) * d, 0.06, Math.sin(a) * d);
      shard.rotation.set((rr() - 0.5) * 0.3, rr() * 6.28, (rr() - 0.5) * 0.3);
      g.add(shard);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(tk.x, 0, tk.z);
    this.root.add(g);
    // 残骸留一个矮碰撞：还能当掩体 / 爬上去
    tk.stump=g;tk.stumpBox=drum(this,tk.x,tk.z,0,stumpH,tk.r,'metal');
    // 余火
    if (this.game.effects) {
      this.game.effects.addFireSource(new THREE.Vector3(tk.x, stumpH + 0.25, tk.z), tk.r * 0.6, 1.25);
      this.game.effects.addFireSource(new THREE.Vector3(tk.x + tk.r * 0.4, 0.3, tk.z - tk.r * 0.3), 0.9, .85);
    }
    // 连锁引爆邻近油罐（延迟一点点，做出"一个接一个"的观感）
    for (const o of this.tanks) {
      if (o === tk || !o.alive) continue;
      const d = Math.hypot(o.x - tk.x, o.z - tk.z);
      if (d > tk.r + o.r + 16) continue;
      const cycle=this.epoch;
      setTimeout(() => {
        if (this.game.world !== this||cycle!==this.epoch) return;
        this.damageTank(o, 9999, { chain: true, weapon: '连锁爆炸', netVis: opts.netVis });
      }, 180 + d * 8);
    }
    if (this.game.onTankBreak) this.game.onTankBreak(tk, opts);
  }
  pipe(x0, z0, x1, z1, y, r = 0.4, collide = true) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const g = new THREE.CylinderGeometry(r, r, len, 16);
    g.rotateZ(Math.PI / 2);
    const m = this.mesh(g, 'metal', (x0 + x1) / 2, y, (z0 + z1) / 2);
    m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    if(collide)oriented(this,(x0+x1)/2,(z0+z1)/2,Math.atan2(x1-x0,z1-z0),0,0,y-r,y+r,2*r,Math.hypot(x1-x0,z1-z0),'steel');
    // 支架
    const n = Math.floor(len / 6);
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0.5;
      const px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
      this.box(px, 0, pz, 0.2, y - r, 0.2, 'darkMetal');
    }
  }
  tree(x, z, s = 1, kind = 'broad') {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 3 * s, 8), this.surfaceMat('trunk'));
    trunk.position.y = 1.5 * s; g.add(trunk);
    if (kind === 'pine' || kind === 'pineSnow') {
      const rng=mulberry32(Math.floor(x*11+z*17));
      for (let i=0;i<5;i++) {
        const size=(1.67-i*.293)*s;
        const geo=new THREE.ConeGeometry(size,2.08*s,14,3, false);
        const p=geo.attributes.position;
        for(let j=0;j<p.count;j++) {
          const a=Math.atan2(p.getZ(j),p.getX(j)), v=.5-p.getY(j)/(2.08*s);
          const scallop=Math.cos(a*7)*.15+Math.sin(3*a+i)*.12;
          const k=1+scallop*v;
          p.setXYZ(j,p.getX(j)*k,p.getY(j)-scallop*v*s,p.getZ(j)*k);
        }
        geo.computeVertexNormals();
        const boughs=new THREE.Mesh(geo,this.surfaceMat('pine'));
        boughs.position.y=(2.3+i*.93)*s; boughs.rotation.y=i*.74+rng()*.35; g.add(boughs);
        if(kind==='pineSnow') {
          const cap=boughs.clone(); cap.material=this.surfaceMat('pineSnow');
          cap.scale.set(.94,.813,.94);cap.position.y+=.26*s; g.add(cap);
        }
      }
    } else if (kind === 'palm') {
      trunk.scale.set(.8,2,.8); trunk.position.y=3*s;
      const count=qualityOf(this.game.settings.quality).ao ? 12 : 8;
      for (let i=0;i<count;i++) {
        const lg=new THREE.PlaneGeometry(.94*s,3.4*s,2,10);
        const pos=lg.attributes.position;
        for(let v=0;v<pos.count;v++) {
          const t=pos.getY(v)/(3.4*s)+.5, edge=Math.abs(pos.getX(v))>.01;
          const spread=(.13+.91*Math.sin(Math.PI*t))*(Math.floor(v/3)%2 ? .72 : 1);
          const lift=t*(i%3===0 ? 3.65 : 2.65)-t*t*3.18;
          pos.setXYZ(v,pos.getX(v)*spread,(lift-(edge ? spread*.126 : 0))*s,-t*3.19*s);
        }
        lg.computeVertexNormals();
        const leaf=new THREE.Mesh(lg,this.surfaceMat('palm')); leaf.position.y=6*s;
        leaf.rotation.y=i/count*2*Math.PI;g.add(leaf);
      }
    } else {
      const r = mulberry32(Math.floor(x * 13 + z * 7));
      for (let i = 0; i < 5; i++) {
        const c = new THREE.Mesh(new THREE.IcosahedronGeometry((1.1 + r() * 0.6) * s, 1), this.surfaceMat('leaves'));
        c.position.set((r() - 0.5) * 1.6 * s, (3.2 + r() * 1.4) * s, (r() - 0.5) * 1.6 * s); g.add(c);
      }
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    mergeGroup(g);
    g.position.set(x, 0, z);
    this.root.add(g);
    drum(this,x,z,0,(kind==='palm'?6:3)*s,(kind==='palm' ? .148 : .185)*s,'wood');
  }
  rock(x, z, s = 1, matName = 'rock', collide = true) {
    const g = new THREE.DodecahedronGeometry(s, 1);
    const p = g.attributes.position; const r = mulberry32(Math.floor(x * 31 + z * 17));
    // DodecahedronGeometry is non-indexed. A per-index RNG splits the seams;
    // evaluate the strata at the undeformed position so neighbouring triangles agree.
    const phase=r()*6.28;
    for(let i=0;i<p.count;i++) {
      const a=p.getX(i)/s,b=p.getY(i)/s,c=p.getZ(i)/s;
      const k=s*(.956+.112*Math.sin(5*a+3*b+phase)*Math.cos(4*c-phase)+.08*Math.cos(7*b-3*a));
      p.setXYZ(i,a*k,Math.min(b*.7*k,s*(.56+.13*c)),c*k);
    }
    g.computeVertexNormals();
    const m = this.mesh(g, matName, x, s * 0.25, z);
    m.rotation.y = r() * 6;
    if(collide) {
      drum(this,x,z,0,s*.5,s*.88,matName);
      drum(this,x,z,s*.5,s*.8,s*.64,matName);
    }
  }
  lampPost(x, z, color = 0xffd8a0, rotY = 0, intensity = 18, light = true) {
    (this.fixtureSites??=[]).push({x,z,lamp:true});
    // 底座 + 基座 + 分段灯杆
    this.box(x, 0, z, 0.46, 0.1, 0.46, 'darkMetal');
    this.box(x, 0.1, z, 0.3, 0.42, 0.3, 'darkMetal');
    this.box(x, 0.52, z, 0.17, 5.0, 0.17, 'darkMetal');
    this.box(x, 5.42, z, 0.24, 0.12, 0.24, 'darkMetal', { collide: false });
    this.box(x, 5.86, z, 0.1, 0.2, 0.1, 'darkMetal', { collide: false });
    // 检修门
    this.box(x, 0.8, z + 0.09, 0.14, 0.4, 0.03, 'steel', { collide: false });
    const ax = Math.sin(rotY) * 1.25, az = Math.cos(rotY) * 1.25;
    // 横臂
    this.box(x + ax / 2, 5.58, z + az / 2, Math.abs(ax) + 0.1, 0.09, Math.abs(az) + 0.1, 'darkMetal', { collide: false });
    // 灯罩：外壳 + 底部发光面
    this.box(x + ax, 5.48, z + az, 0.52, 0.16, 0.52, 'darkMetal', { collide: false });
    this.box(x + ax, 5.39, z + az, 0.4, 0.05, 0.4, 'lamp', { collide: false });
    this.box(x + ax, 5.57, z + az, 0.58, 0.04, 0.58, 'darkMetal', { collide: false });
    if (light) this.spotLight(x + ax, 5.3, z + az, color, intensity);
  }
  pointLight(x, y, z, color, intensity, dist, flicker = false) {
    if (this.lights.length >= (this.def.layout?300:96)) return null;
    const l = new THREE.PointLight(color, intensity*(this.def.id==='neon' ? .74 : 1), dist, 2);
    l.position.set(x, y, z);
    this.root.add(l); this.lights.push(l);
    if (flicker) this.animated.push(t => { l.intensity = l.userData.extinguished?0:intensity * (0.8 + Math.sin(t * 17 + x) * 0.1 + Math.random() * 0.15); });
    return l;
  }
  spotLight(x, y, z, color, intensity) {
    if (this.lights.length >= (this.def.layout?300:96)) return null;
    const l = new THREE.SpotLight(color, intensity * 3, 24, 0.9, 0.6, 1.6);
    l.position.set(x, y, z); l.target.position.set(x, 0, z);
    this.root.add(l, l.target); this.lights.push(l);
    return l;
  }
  neon(x, y, z, w, h, color, rotY = 0) {
    const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: 3.1 });
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), this.surfaceMat('darkMetal'));
    const tube = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.08, 0.1), m); tube.position.set(0, h / 2 - 0.12, 0.05);
    const tube2 = tube.clone(); tube2.position.y = -h / 2 + 0.12;
    const vt = new THREE.Mesh(new THREE.BoxGeometry(0.08, h - 0.2, 0.1), m); vt.position.set(-w / 2 + 0.12, 0, 0.05);
    const vt2 = vt.clone(); vt2.position.x = w / 2 - 0.12;
    g.add(frame, tube, tube2, vt, vt2);
    const sign=placard(this,8+Math.abs(Math.floor(x*7+z*3))%8,w-.36,h-.32,color);
    sign.position.z=.052;g.add(sign);
    g.position.set(x, y, z); g.rotation.y = rotY;
    this.root.add(g); this.ownedArt.push(m);
    const flick=Math.cos(x+z)>.4;
    if(flick) this.animated.push(t=>{
      const pulse=Math.sin(t*23+x)>.93 ? .3 : 3.45+.25*Math.sin(t*4);
      m.emissiveIntensity=sign.material.emissiveIntensity=pulse;
    });
    return g;
  }
  awning(x, z, w, d, y, matName, rotY = 0) {
    const m=this.mesh(new THREE.PlaneGeometry(w,d,16,6),matName,x,y,z);
    m.rotation.set(-Math.PI/2+.25,rotY,0,'YXZ');
    billow(this,m,x,z,w,d);
    const c=Math.cos(rotY),s=Math.sin(rotY),front=d*.5*Math.cos(.25);
    for(const side of [-1,1]) {
      const u=side*(w*.5-.055);
      this.box(x+c*u+s*front,0,z-s*u+c*front,.08,y-d*.5*Math.sin(.25),.08,'wood',{collide:false});
    }
    return m;
  }
  stairs(x, z, w, len, h, dir = 'n', matName = 'concrete', y0 = 0) {
    // Register the actual flight, including its landings, for bidirectional bot navigation.
    const dx=dir==='e'?1:dir==='w'?-1:0,dz=dir==='s'?1:dir==='n'?-1:0;
    const pt=(offset,elevation)=>new THREE.Vector3(x+dx*offset,y0+elevation,z+dz*offset);
    const a=pt(-len/2-.65,0), b=pt(len/2+.65,h);
    this.links.push({type:'stairs',a,b,speed:3.8,path:[a,pt(-len/2,0),pt(len/2,h),b]});
    const n = Math.ceil(h / 0.3), sh = h / n, sl = len / n;
    for (let i = 0; i < n; i++) {
      const hh = sh * (i + 1);
      let cx = x, cz = z, bw = w, bd = sl;
      if (dir === 'n') cz = z + len / 2 - sl * (i + 0.5);
      if (dir === 's') cz = z - len / 2 + sl * (i + 0.5);
      if (dir === 'e') { bw = sl; bd = w; cx = x - len / 2 + sl * (i + 0.5); }
      if (dir === 'w') { bw = sl; bd = w; cx = x + len / 2 - sl * (i + 0.5); }
      this.box(cx, y0, cz, bw, hh, bd, matName,{inside:!!this.stairCore});
    }
  }

  // 可进入的多层楼房：每层开窗、地面层开门，楼板留楼梯井，楼梯连通上下层
  tower(cx, cz, w, d, floors, matName = 'concrete', opt = {}) {
    const t = 0.35, fh = opt.floorH || 3.3;
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    const H = floors * fh;
    // Solid piers between the corner and the first window. Keep water off open doors.
    if(this.def.id==='neon')for(const s of [-1,1])for(const k of [-1,1]){
      (this.drains??=[]).push({x:cx+k*(w/2-.84),z:cz+s*(d/2+t/2+.028),y:H,nx:0,nz:s},
        {x:cx+s*(w/2+t/2+.028),z:cz+k*(d/2-.84),y:H,nx:s,nz:0});
    }
    // 住宅中梯、其他楼梯井贴东西侧：井宽 2 条楼梯（3.6m），相邻楼层分别在左右两条道上折返，
    // 上下两段楼梯不重叠，爬楼时脑袋不会顶到上一层的踏步
    const lane = 1.8, hw = lane * 2, hd = Math.min(4.6, d * 0.34);
    const hx0 = opt.unitCore ? cx-hw/2 : opt.eastCore ? x1-t-.2-hw : x0+t+.2;
    const hz0 = z0 + (opt.unitCore?3.1:t+1.9), hx1 = hx0 + hw, hz1 = hz0 + hd;
    const wins = opt.windows || {};
    for (let f = 0; f < floors; f++) {
      const y = f * fh;
      // Register exactly the cutouts we build, excluding door bays and blank service walls.
      const ops = (len, side, nx, nz) => {
        const arr = [];
        if (!f) for (const c of opt.doors?.[side] || []) arr.push({c:len/2+c,w:1.7,y0:0,y1:2.4});
        if(side==='n')for(const offset of opt.liftOffsets||[]){
          arr.push({c:len/2+offset,w:2,y0:0,y1:2.45});
          if(f)this.box(cx+offset,y-.14,z0,2,.14,t,'steel');
        }
        const offset = opt.landings?.[f]?.[side];
        if (offset != null) {
          arr.push({c:len/2+offset,w:2.1,y0:0,y1:2.52});
          this.box(cx+nx*w/2+(nz?offset:0),y-.14,cz+nz*d/2+(nx?offset:0),nz?2.1:t,.14,nx?2.1:t,'steel');
        }
        const width=opt.windowWidth??1.3, top=opt.windowTop??2.1;
        for (const c of wins[side] || [-len/4,len/4]) {
          // A flight directly behind a side window must be a solid bay.
          if(nx&&((nx<0&&hx0-x0<1.5)||(nx>0&&x1-hx1<1.5))&&cz+c+width/2>hz0&&cz+c-width/2<hz1)continue;
          if (arr.some(o=>Math.abs(o.c-len/2-c)<(width+o.w)/2+.12)) continue;
          arr.push({c:len/2+c,w:width,y0:1,y1:top});
          this.windows.push({x:cx+nx*w/2+(nz?c:0),z:cz+nz*d/2+(nx?c:0),nx,nz,width,legacy:!!this.legacyStreet,axis:nx||2*nz,coat:opt.bands?.[f]||matName,y0:y+1,y1:y+top});
        }
        return arr;
      };
      const cladding=opt.bands?.[f]||matName;
      const city=this.def.id==='neon'&&!this.legacyStreet,finish=city?'cityPlaster':cladding;
      const face=axis=>city?{axis,color:mat(citySurface(cladding)).color}:null;
      this.wall(x0,z0,x1,z0,fh,t,finish,ops(w,'n',0,-1),y,face(-2));
      this.wall(x0,z1,x1,z1,fh,t,finish,ops(w,'s',0,1),y,face(2));
      this.wall(x0,z0+t/2,x0,z1-t/2,fh,t,finish,ops(d-t,'w',-1,0),y,face(-1));
      this.wall(x1,z0+t/2,x1,z1-t/2,fh,t,finish,ops(d-t,'e',1,0),y,face(1));
      // 折返平台留足转身空间，灯槽和横梁均避开楼梯井。
      const lightX = opt.eastCore ? (x0+hx0)/2 : (hx1+x1)/2;
      if(!opt.unitCore)for (const dz of [-d * 0.23, d * 0.23]) fixture(this, lightX, y + fh - 0.14, cz + dz, 3.6, f % 2 === 1);
      const roof = f === floors - 1;
      if (!roof || opt.roofStairs) {
        const rise = roof ? fh + 0.3 : fh;
        const thickness = roof ? 0.3 : 0.14;
        const sy = y + rise - thickness;
        const slab = roof ? (opt.roofMat || 'concreteDark') : (opt.floorMat || 'tiles');
        const left = roof ? x0 - 0.2 : x0 + t / 2, right = roof ? x1 + 0.2 : x1 - t / 2;
        const far = roof ? z0 - 0.2 : z0 + t / 2, near = roof ? z1 + 0.2 : z1 - t / 2;
        // Four strips around a reversible stair core, no overlapping slab tops.
        this.box((hx1+right)/2,sy,cz,right-hx1,thickness,near-far,slab);
        this.box((left+hx0)/2,sy,cz,hx0-left,thickness,near-far,slab);
        this.box((hx0+hx1)/2,sy,(hz1+near)/2,hw,thickness,near-hz1,slab);
        this.box((hx0+hx1)/2,sy,(far+hz0)/2,hw,thickness,hz0-far,slab);
        // 顶层只留实际梯道，另一半补齐平台。
        if (roof || (!opt.roofStairs && f === floors - 2)) {
          this.box(hx0 + (f % 2 ? 0.5 : 1.5) * lane, sy, (hz0 + hz1) / 2, lane, thickness, hd, slab);
        }
        // 连通上一层的楼梯：偶数层在左道朝北爬，奇数层在右道朝南折返
        const north = f % 2 === 0;
        this.stairCore=city;
        this.stairs((north ? hx0 : hx0 + lane) + lane / 2, (hz0 + hz1) / 2, lane, hd, rise, north ? 'n' : 's', city?'cityPlaster':matName, y);
        this.stairCore=false;
      }
    }
    // 楼内主光：点光不投影，一盏就能把各层都照亮（比每层一盏省得多）
    this.pointLight(cx, Math.max(fh * 0.9, H * 0.45), cz, opt.lightColor || 0xffdcb0, 62, Math.max(w, d, H) * 1.5);
    if (!opt.roofStairs) this.box(cx, H, cz, w + 0.4, 0.3, d + 0.4, opt.roofMat || 'concreteDark');
    if (opt.parapet) {
      this.box(cx, H + 0.3, z0 - 0.05, w + 0.4, 0.6, 0.3, matName);
      this.box(cx, H + 0.3, z1 + 0.05, w + 0.4, 0.6, 0.3, matName);
      this.box(x0 - 0.05, H + 0.3, cz, 0.3, 0.6, d, matName);
      this.box(x1 + 0.05, H + 0.3, cz, 0.3, 0.6, d, matName);
    }
    this.indoorRects.push({ x0: x0 + t / 2, x1: x1 - t / 2, z0: z0 + t / 2, z1: z1 - t / 2 });
    this.towers.push({ x0, x1, z0, z1, floors, fh, H, hw, hd, hx0, hx1, hz0, hz1 });
    return { x0, x1, z0, z1, H };
  }
  watchtower(x, z, h = 4, accessible = false) {
    if (accessible) {
      // 机场开放式观察台，南侧留梯口，东西两侧给滑索让路。h 为甲板面标高。
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const px = x + sx * 2.35, pz = z + sz * 2.35;
        this.box(px, 0, pz, 0.33, h, 0.33, 'darkMetal');
        this.box(px, 0, pz, 0.72, 0.7, 0.72, 'concrete');
        this.box(px, h, pz, 0.18, 1.35, 0.18, 'yellowPaint');
        this.box(px, h + 1.35, pz, 0.23, 0.15, 0.23, 'lamp');
        this.box(x + sx * 2.65, h, z + sz * 2, 0.18, 0.94, 1.5, 'metal');
      }
      this.box(x, h - 0.3, z, 5.6, 0.3, 5.6, 'metalRoof');
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
        this.box(x + sx * 1.84, h, z + sz * 2.65, 1.85, 0.94, 0.18, 'metal');
        this.box(x + sx * 1.84, h + 0.94, z + sz * 2.65, 1.85, 0.07, 0.2, 'yellowPaint', { collide: false });
      }
      fixture(this, x, h - 0.3, z);
      ladder(this, x, z + 2.8, 's', h);
      return;
    }
    for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) this.box(x + dx, 0, z + dz, 0.2, h + 1.2, 0.2, 'wood');
    this.box(x, h, z, 3.2, 0.2, 3.2, 'wood');
    this.box(x, h + 0.2, z - 1.55, 3.2, 1.0, 0.1, 'wood');
    this.box(x, h + 0.2, z + 1.55, 3.2, 1.0, 0.1, 'wood');
    this.box(x - 1.55, h + 0.2, z, 0.1, 1.0, 3.2, 'wood');
    this.box(x + 1.55, h + 0.2, z, 0.1, 1.0, 3.2, 'wood');
    this.box(x, h + 2.2, z, 3.6, 0.15, 3.6, 'metalRoof');
    for (const [dx, dz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) this.box(x + dx, h + 1.2, z + dz, 0.12, 1.0, 0.12, 'wood', { collide: false });
  }
  tent(x, z, w, d, rotY = 0) {
    const g = new THREE.CylinderGeometry(w / 2, w / 2, d, 3, 1, true);
    g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2 + rotY);
    const m = this.mesh(g, 'tarp', x, w * 0.25, z);
    m.rotation.x = 0;
    const along = Math.abs(Math.sin(rotY)) > 0.7;
    // 四角地钉 + 门口踏板
    const hw = along ? d / 2 : w / 2, hd = along ? w / 2 : d / 2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      this.box(x + sx * hw * 0.92, 0, z + sz * hd * 0.92, 0.06, 0.14, 0.06, 'darkMetal', { collide: false });
    }
    this.box(x, 0, z + hd, along ? 1.0 : 0.6, 0.03, along ? 0.6 : 1.0, 'wood', { collide: false });
    this.collider(x - (along ? d / 2 : w / 2) * 0.9, 0, z - (along ? w / 2 : d / 2) * 0.9, x + (along ? d / 2 : w / 2) * 0.9, w * 0.6, z + (along ? w / 2 : d / 2) * 0.9);
  }

  // ---------- 环境 ----------
  setupEnvironment(env) {
    const game = this.game, scene = this.scene;
    this.env = env;
    scene.fog = new THREE.FogExp2(env.fog, env.fogDensity);
    game.renderer.toneMappingExposure = env.exposure ?? 1;
    const hemi = new THREE.HemisphereLight(env.sky2 || 0xbfd6ff, env.ground || 0x6b5a45, env.hemi ?? 0.6);
    this.root.add(hemi);
    // 夜雨都市：补一层很低的整体环境光，让屋檐下、楼内和背光面不至于全黑
    // （只对标记了 nightBoost 的地图生效，战役夜景仍然保持潜行的暗度）
    if (env.nightBoost) {
      this.ambient = new THREE.AmbientLight(0xaab6e0, 0.17);
      this.root.add(this.ambient);
    }
    const sun = new THREE.DirectionalLight(env.sunColor, env.sun);
    const sd = new THREE.Vector3(...env.sunDir).normalize();
    this.sunDir = sd;
    sun.castShadow = true;
    this.shadowU=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),sd).normalize();
    if (this.shadowU.lengthSq()<.01) this.shadowU.set(1,0,0);
    this.shadowV=new THREE.Vector3().crossVectors(sd,this.shadowU).normalize();
    this.shadowFocus=new THREE.Vector3();
    sun.position.copy(sd).multiplyScalar(150);
    this.root.add(sun, sun.target);
    this.sun = sun; this.hemi = hemi;
    this.applyLighting(qualityOf(game.settings.quality));
    // 天空
    let skyMesh;
    if (env.sky === 'night') {
      skyMesh = nightSky(sd, env);
    } else {
      const sky = new Sky();
      sky.scale.setScalar(1800);
      const u = sky.material.uniforms;
      u.turbidity.value = env.turbidity ?? 6; u.rayleigh.value = env.rayleigh ?? 1.5;
      u.mieCoefficient.value = env.mie ?? 0.005; u.mieDirectionalG.value = 0.85;
      u.sunPosition.value.copy(sd);
      // 在泛光采样前压住日盘峰值。环境探针另设上限，防止金属远处闪白。
      const airport=this.def.id==='airfield';
      u.mieDirectionalG.value=airport ? .72 : .8;
      sky.material.uniforms.peakLimit={value:airport ? 3.1 : 4.5};
      sky.material.fragmentShader='uniform float peakLimit;\n'+sky.material.fragmentShader
        .replace('gl_FragColor = vec4( retColor, 1.0 );', `
          float lMax=max(max(retColor.r,retColor.g),retColor.b);
          if(lMax>0.85){
            float room=peakLimit-0.85;
            retColor*=(0.85+room*(1.0-exp(-(lMax-0.85)/room)))/lMax;
          }
          gl_FragColor=vec4(retColor,1.0);`);
      skyMesh = sky;
    }
    this.skyMesh=skyMesh; this.root.add(skyMesh);
    // 环境贴图
    const pm = new THREE.PMREMGenerator(game.renderer);
    const envScene = new THREE.Scene();
    const probe=skyMesh.clone();
    probe.material=skyMesh.material.clone();
    if (probe.material.uniforms.peakLimit) probe.material.uniforms.peakLimit.value=1.35;
    envScene.add(probe);
    // Lower hemisphere: reflected terrain and a horizon band, not another sky.
    // Model vertical contrast so polished corners read as the camera turns.
    const bounce=new THREE.Mesh(new THREE.CircleGeometry(520,32),new THREE.MeshBasicMaterial({color:env.ground||0x7c6d5d}));
    bounce.material.color.multiplyScalar(env.sky==='night'?.18:.44*Math.min(2.4,env.sun));
    bounce.rotation.x=-Math.PI/2;bounce.position.y=-3;envScene.add(bounce);
    const skyline=new THREE.Mesh(new THREE.CylinderGeometry(95,95,26,64,1,true),new THREE.MeshBasicMaterial({color:env.fog,side:THREE.BackSide}));
    const pts=skyline.geometry.attributes.position;
    for(let i=0;i<pts.count;i++)if(pts.getY(i)>0)pts.setY(i,2+Math.abs(Math.sin(i%64*3.93))*(env.nightBoost?27:6));
    skyline.material.color.multiplyScalar(env.sky==='night'?.65:.31);envScene.add(skyline);
    const rt=pm.fromScene(envScene,0.035,0.1,2000);
    for(const o of [bounce,skyline]){o.geometry.dispose();o.material.dispose();}
    probe.material.dispose();
    scene.environment = rt.texture;
    scene.environmentIntensity = env.envIntensity ?? 0.6;
    this._envRT = rt; pm.dispose();
    // 远山
    // Match the snowy skyline to the scene fog, without recolouring the lighting probe.
    if (this.def.id==='frost') {
      const mat=skyMesh.material, fog=scene.fog;
      mat.uniforms.snowMist={value:fog.density};
      mat.uniforms.mistColor={value:fog.color};
      mat.fragmentShader='uniform float snowMist; uniform vec3 mistColor;\n'+mat.fragmentShader.replace(
        'gl_FragColor=vec4(retColor,1.0);', `
        float elevation=max(0.0,direction.y);
        float air=snowMist*115.0/(1.0+elevation*4.0);
        float veil=(1.0-exp(-air*air))*(1.0-smoothstep(0.11,0.65,elevation));
        gl_FragColor=vec4(mix(retColor,mistColor,veil),1.0);`);
      mat.onBeforeRender=()=>{mat.uniforms.snowMist.value=fog.density;};
    }
    if (env.mountains && this.def.id!=='yard') this.mountains(env.mountains);
  }
  applyLighting(q) {
    if (!this.sun) return;
    // Always derive from the map, never multiply the previous tier's lighting.
    const id=this.def.id,snow=id==='frost',night=this.env.sky==='night',pbr=q.surface==='pbr';
    const {sun,hemi,env}=this;
    hemi.color.set(env.sky2||0xbfd6ff);hemi.groundColor.set(env.ground||0x6b5a45);
    hemi.intensity=(snow?1.05:env.hemi??.6)*(pbr&&!night?.84:1);
    sun.color.set(env.sunColor);sun.intensity=env.sun*(snow?.89:night?1:pbr?1.07:1);
    sun.shadow.intensity=snow?.58:night?.76:id==='yard'?.84:pbr?.95:.87;
    this.scene.fog.color.set(env.fog);
    if(id==='neon')this.scene.fog.density=env.fogDensity;
    if(this.staticReady){
      cityTier(this,q.surface);surfaceTier(this,q.surface);updateSkyline(this,q);localLandmarks(this,q);
      facadeTier(this,q);fieldTier(this,q);
      if(pbr&&!this.lightVolume){this.lightVolume=bakeLightVolume(this);this.ownedArt.push(this.lightVolume.texture);}
    }
    this.sun.castShadow=q.shadow>0;
    const s=this.sun.shadow, sc=s.camera;
    const ss=Math.min(this.game.renderer.capabilities.maxTextureSize,q.shadow);
    if (ss!==s.mapSize.x) {
      s.map?.dispose(); s.map=null; s.mapPass?.dispose(); s.mapPass=null;
      s.mapSize.set(ss,ss);
    }
    const size=Math.min(this.half+7,q.span);
    sc.left=sc.bottom=-size; sc.right=sc.top=size; sc.near=8; sc.far=316;
    sc.updateProjectionMatrix();
    this.shadowStep=2*size/ss;
    s.bias=-Math.min(.00032,.000055+.0016*this.shadowStep);
    s.normalBias=.007+(pbr?.69:1.02)*this.shadowStep;
    s.radius=1.2;
    s.autoUpdate=q.interval===1; s.needsUpdate=true;
    this.shadowTick=0; this.shadowInterval=q.interval;
    this.lightBudget=Math.min(q.lights,this.game.settings.maxLights??q.lights);
    this.nextLights=0;
    this.selectLights(this.game.camera.position);
  }
  selectLights(p) {
    for (const light of this.lights) {
      light.userData.rank=light.position.distanceToSquared(p)*(light.visible ? .84 : 1);
    }
    this.lights.sort((a,b)=>a.userData.rank-b.userData.rank);
    // WebGL keys programs by light TYPE counts. Keep both constant across blocks.
    const n=this.lights.length, budget=Math.min(this.lightBudget??8,n);
    let spots=0;
    for(const l of this.lights) if(l.isSpotLight) spots++;
    let spotSlots=Math.min(spots,Math.max(budget-(n-spots),Math.round(budget/4)));
    let pointSlots=budget-spotSlots;
    for(const l of this.lights) l.visible=l.isSpotLight ? spotSlots-- > 0 : pointSlots-- > 0;
  }
  mountains(matName) {
    const n = new TileNoise(3, 64);
    const segs = 96, rIn = this.half*Math.SQRT2+58, rOut = rIn-35;
    const g = new THREE.CylinderGeometry(rIn, rOut, 1, segs, 1, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      const a = (Math.atan2(z, x) / (Math.PI * 2) + 1) % 1;
      if (y > 0) { p.setY(i, 4 + n.fbm(a, 0.3, 6, 4) * (this.def.id==='frost'?45:23)); }
      else p.setY(i, -1);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(matName));
    m.material = m.material.clone(); m.material.side = THREE.DoubleSide; this.ownedArt.push(m.material);
    m.receiveShadow = false;
    this.root.add(m);
  }
  ground(matName, size) {
    const s = size || this.def.size*1.5 + 160;
    const surface = mat(matName), scale = surface.userData.texScale;
    this.box(0,-1,0,s,1,s,matName,{texScale:scale});
    if (matName==='asphaltWet') {
      const span=this.def.size+8,original=surface.roughnessMap,mask=wetMap(s,span);
      this.streetMap=surface.roughnessMap=mask;this.streetScale=span;this.streetOffset=.5;
      this.ownedArt.push(mask,{dispose(){if(surface.roughnessMap===mask)surface.roughnessMap=original;}});
    }
  }
  bounds() {
    const h = this.half;
    const cap=this.def.boundHeight??(this.def.id==='neon'?140:30);
    this.collider(-h - 1, -1, -h - 1, h + 1, cap, -h);
    this.collider(-h - 1, -1, h, h + 1, cap, h + 1);
    this.collider(-h - 1, -1, -h, -h, cap, h);
    this.collider(h, -1, -h, h + 1, cap, h);
  }

  finalize() {
    neonLetters(this);
    if(!this.def.ownHorizon)setHorizon(this);
    for (const [m, list] of this.geoLists) {
      // 移除非索引/索引差异：统一非索引
      list.sort((a,b)=>Number(!!a.userData.trim)-Number(!!b.userData.trim));
      const geos = list.map(g => g.index ? g.toNonIndexed() : g);
      const trimCount=geos.reduce((n,g,i)=>n+(list[i].userData.trim?g.attributes.position.count:0),0);
      geos.forEach(g => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); });
      const merged = mergeGeometries(geos, false);
      list.forEach(g => g.dispose());
      const mesh = new THREE.Mesh(merged, m);
      mesh.userData.trimCount=trimCount;
      mesh.castShadow = m !== mat('sand') && m !== mat('snow');
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    this.geoLists.clear(); this.staticBoxes.clear();
    this.batchStatic();
    sealWindows(this);
    flushCity(this);
    makePanels(this);
    this.staticReady=true;
    if (this.def.env.blizzard) this.storm = blizzard(this);
    this._boxIndexOn = true;
    this._buildBoxIndex();
    this.buildGrid();
    // Static routes: keep both directions in insertion order. Include neighbours
    // within a metre so the caller's .8/.9 m height tests work across bands.
    this.ziplines=this.links.filter(l=>l.type==='zip');
    this.ladders=this.links.filter(l=>l.type==='ladder');
    this.routeBands=new Map();
    for(const link of this.links)for(const reverse of [false,true]){
      const pos=reverse?link.b:link.a,entry={link,reverse,pos};
      for(let i=Math.floor((pos.y-1)/3);i<=Math.floor((pos.y+1)/3);i++){
        if(!this.routeBands.has(i))this.routeBands.set(i,[]);
        this.routeBands.get(i).push(entry);
      }
    }
    if(this.def.id==='yard'){
      // Every occupied sector gets a turn, regardless of how many cells the outer lanes have.
      const sectors=Array.from({length:25},()=>[]);
      for(let z=1;z<this.gn-1;z++)for(let x=1;x<this.gn-1;x++){
        if(!this.walkable(x,z))continue;
        const px=(x+.5)*this.cs-this.half,pz=(z+.5)*this.cs-this.half;
        if(Math.max(Math.abs(px),Math.abs(pz))>this.half-2||this.solidAt(px,.8,pz,.42)||this.ceilingHeight(px,pz,0,.4)<2||this.groundHeight(px,pz,.2,.4)>.1)continue;
        sectors[Math.floor(5*z/this.gn)*5+Math.floor(5*x/this.gn)].push(new THREE.Vector3(px,0,pz));
      }
      this.spawnSectors=sectors.filter(s=>s.length);
    }
    if(this.def.layout){
      this.selectLights(this.game.camera.position);
      this.cityStarts={old:[],newtown:[],core:[]};
      this.streetStarts={old:[],newtown:[],core:[]};
      const clear=(x,y,z)=>!this.solidAt(x,y+.32,z,.51)&&!this.solidAt(x,y+1.35,z,.51)&&
        Math.abs(this.groundHeight(x,z,y,.42)-y)<.035&&this.ceilingHeight(x,z,y,.46)>y+2;
      for(const t of this.towers){
        const y=t.H+.3;
        for(const a of [-.28,0,.28])for(const b of [-.25,0,.25]){
          const x=t.x+a*t.width,z=t.z+b*t.depth;
          if(clear(x,y,z))this.cityStarts[t.district].push(new THREE.Vector3(x,y,z));
        }
      }
      for(const id of this.regions||[]){
        const r=this.def.layout.regions[id];
        for(let x=r.x0+4;x<r.x1-3;x+=6)for(let z=r.z0+4;z<r.z1-3;z+=6){
          if(this.indoorRects.some(t=>x>t.x0-1&&x<t.x1+1&&z>t.z0-1&&z<t.z1+1))continue;
          const y=this.groundHeight(x,z,0,.43);
          if(y<=.2&&clear(x,y,z))this.streetStarts[id].push(new THREE.Vector3(x,y,z));
        }
      }
    }
    this.buildTopDown();
  }

  // 把所有静态道具按材质合并成少量大网格：显著降低 draw call（AI/载具/树木较多的地图收益最大）
  batchStatic() {
    const meshes = [];
    this.root.updateMatrixWorld(true);
    this.root.traverse(o => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || o.material.isShaderMaterial) return;
      if (o.userData.keep) return;   // 可破坏物（储油罐）保持独立，炸毁时要整组替换
      meshes.push(o);
    });
    if (meshes.length < 2) return;
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const byMat = new Map();
    for (const mesh of meshes) {
      let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      geo.applyMatrix4(new THREE.Matrix4().copy(inv).multiply(mesh.matrixWorld));
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      let e = byMat.get(mesh.material);
      if (!e) { e = { geos: [], cast: false, receive: false }; byMat.set(mesh.material, e); }
      if(mesh.userData.trimCount){
        e.trim=[e.count||0,geo.attributes.position.count,mesh.userData.trimCount];
      }
      e.count=(e.count||0)+geo.attributes.position.count;
      e.geos.push(geo);
      e.cast = e.cast || mesh.castShadow;
      e.receive = e.receive || mesh.receiveShadow;
      mesh.parent.remove(mesh);
    }
    for (const [material, e] of byMat) {
      const merged = e.geos.length === 1 ? e.geos[0] : mergeGeometries(e.geos, false);
      if (!merged) {
        // 合并失败时退回独立网格，绝不丢几何
        for (const geo of e.geos) this.root.add(new THREE.Mesh(geo, material));
        continue;
      }
      const mesh = new THREE.Mesh(merged, material);
      mesh.userData.trim=e.trim;
      mesh.castShadow = e.cast; mesh.receiveShadow = e.receive;
      this.root.add(mesh);
    }
  }

  setClarity(enabled, full = false) {
    this.storm?.setClarity(enabled, full);
  }

  update(dt, t, camPos, focus=camPos) {
    if(this.panels)this.tickRepair(dt);
    for (const f of this.animated) f(t, dt);
    // 受损油罐冒黑烟（血量越低越浓），给"还能打"的视觉反馈
    if (this.tanks.length && this.game.effects) {
      for (const tk of this.tanks) {
        if (!tk.alive) continue;
        if (tk.hitT > 0) tk.hitT -= dt;
        const hurt = 1 - tk.hp / tk.maxHp;
        if (hurt < 0.35) continue;
        tk.smokeAcc += dt;
        if (tk.smokeAcc < (0.34 - hurt * 0.26)) continue;
        tk.smokeAcc = 0;
        const a = Math.random() * 6.28, rr = tk.r * 0.6 * Math.random();
        this.game.effects.smoke.emit({
          x: tk.x + Math.cos(a) * rr, y: tk.h * (0.55 + Math.random() * 0.4), z: tk.z + Math.sin(a) * rr,
          vx: Math.cos(a) * 0.5, vy: rand(1.2, 2.8), vz: Math.sin(a) * 0.5,
          drag: 0.6, life: rand(1.6, 3), s0: tk.r * 0.26, s1: tk.r * 0.75,
          c0: [0.1, 0.1, 0.1], c1: [0.35, 0.34, 0.33], a0: 0.55,
        });
      }
    }
    if (this.sun && camPos) {
      if (this.skyMesh) this.skyMesh.position.copy(camPos);
      if (this.lightBudget && t>=this.nextLights) { this.nextLights=t+.25; this.selectLights(focus); }
      // 按光源的投影平面锁定阴影纹素，避免旧版每四米跳一次。
      if(!this.sun.castShadow)return;
      if(this.sun.shadow.autoUpdate || this.shadowTick++%this.shadowInterval===0 || this.sun.target.position.distanceToSquared(focus)>36) {
      this.sun.shadow.needsUpdate=true;
      const p=this.shadowFocus.copy(focus), step=this.shadowStep;
      const u=p.dot(this.shadowU), v=p.dot(this.shadowV);
      p.addScaledVector(this.shadowU,Math.round(u/step)*step-u);
      p.addScaledVector(this.shadowV,Math.round(v/step)*step-v);
      this.sun.target.position.copy(p);
      this.sun.position.copy(p).addScaledVector(this.sunDir,this.directorSunDistance||150);
      }
    }
  }

  // ---------- 碰撞盒空间索引 ----------
  // 碰撞查询每帧会被玩家、AI、雨水和 HUD 调用多次；没有索引时每次都线性扫描全部碰撞盒
  // （霓虹城 3000+ 个盒子）。这里按 4m 栅格做 CSR 桶，查询只访问相关格子里的候选盒。
  _buildBoxIndex() {
    const boxes = this.boxes, n = this._boxGN = Math.max(1, Math.ceil(this.def.size / this._boxCell));
    const cell = this._boxCell, half = this.half;
    const offsets = new Int32Array(n * n + 1);
    const count = new Int32Array(n * n);
    const span = (b) => {
      const ix0 = Math.max(0, Math.min(n - 1, Math.floor((b.x0 + half) / cell)));
      const ix1 = Math.max(0, Math.min(n - 1, Math.floor((b.x1 + half) / cell)));
      const iz0 = Math.max(0, Math.min(n - 1, Math.floor((b.z0 + half) / cell)));
      const iz1 = Math.max(0, Math.min(n - 1, Math.floor((b.z1 + half) / cell)));
      return [ix0, ix1, iz0, iz1];
    };
    for (const b of boxes) {
      const [ix0, ix1, iz0, iz1] = span(b);
      for (let z = iz0; z <= iz1; z++) for (let x = ix0; x <= ix1; x++) count[z * n + x]++;
    }
    for (let i = 0; i < n * n; i++) offsets[i + 1] = offsets[i] + count[i];
    const items = new Int32Array(offsets[n * n]);
    const fill = offsets.slice(0, n * n);
    for (let bi = 0; bi < boxes.length; bi++) {
      const [ix0, ix1, iz0, iz1] = span(boxes[bi]);
      for (let z = iz0; z <= iz1; z++) for (let x = ix0; x <= ix1; x++) items[fill[z * n + x]++] = bi;
    }
    this._boxGrid = { n, cell, half, offsets, items, layers:new Map() };
    this._boxGridRef = boxes; this._boxGridLen = boxes.length;
    this._boxStamp = new Uint32Array(boxes.length);
    this._stampSeq = 0;
  }
  _ensureBoxIndex() {
    if (!this._boxIndexOn) return null;
    const bx = this.boxes;
    if (!this._boxGrid || this._boxGridRef !== bx || this._boxGridLen !== bx.length) this._buildBoxIndex();
    return this._boxGrid;
  }
  _nextStamp() {
    if (++this._stampSeq === 0xffffffff) { this._boxStamp.fill(0); this._stampSeq = 1; }
    return this._stampSeq;
  }
  _pushCand(bi) {
    const stamp = this._boxStamp, seen = this._stampSeq;
    if (stamp[bi] === seen || this.boxes[bi].disabled) return;
    stamp[bi] = seen;
    let c = this._cand;
    if (!c) c = this._cand = new Int32Array(256);
    if (this._candCount >= c.length) {
      const grown = new Int32Array(c.length * 2);
      grown.set(c); this._cand = c = grown;
    }
    c[this._candCount++] = bi;
  }
  // 收集与 xz 矩形相交格子中的候选盒索引；返回 null 表示未启用索引（调用方走线性回退）
  // A storey cache only for densely stacked columns. Preserve the original
  // candidate order, including movable gates at their largest extent.
  _layer(G,c,y,pair=false){
    // Crossing a six-metre boundary is common at street level. Cache the
    // overlapping pair in source order, distinct from a single row.
    const row=Math.floor(y/6),key=(2*row+Number(pair))*G.n*G.n+c;
    let ids=G.layers.get(key);
    if(!ids){
      ids=[];
      for(let i=G.offsets[c];i<G.offsets[c+1];i++){
        const id=G.items[i],b=this.boxes[id];
        if(b.y0<=row*6+(pair?12:6) && (b.maxY??b.y1)>=row*6)ids.push(id);
      }
      G.layers.set(key,ids);
    }
    return ids;
  }
  _gatherBoxes(x0, z0, x1, z1, low=-Infinity, high=Infinity) {
    const G = this._ensureBoxIndex();
    if (!G) return null;
    this._nextStamp(); this._candCount = 0;
    const n = G.n, half = G.half, cell = G.cell, offsets = G.offsets, items = G.items;
    const ix0 = Math.max(0, Math.min(n - 1, Math.floor((x0 + half) / cell)));
    const ix1 = Math.max(0, Math.min(n - 1, Math.floor((x1 + half) / cell)));
    const iz0 = Math.max(0, Math.min(n - 1, Math.floor((z0 + half) / cell)));
    const iz1 = Math.max(0, Math.min(n - 1, Math.floor((z1 + half) / cell)));
    for (let z = iz0; z <= iz1; z++) for (let x = ix0; x <= ix1; x++) {
      const c = z * n + x;
      if(offsets[c+1]-offsets[c]>24&&high-low<6){
        const pair=Math.floor(low/6)!==Math.floor(high/6);
        for(const id of this._layer(G,c,low,pair))this._pushCand(id);
      }else for (let k = offsets[c], e = offsets[c + 1]; k < e; k++) this._pushCand(items[k]);
    }
    return this._cand;
  }
  // 沿 xz 线段做 2D DDA，收集经过格子中的候选盒索引；起点在地图外时返回 null 回退线性扫描
  _rayCandidates(ox, oz, dx, dz, maxT, oy, dy, any=false) {
    const G = this._ensureBoxIndex();
    if (!G) return null;
    const n = G.n, half = G.half, cell = G.cell, offsets = G.offsets, items = G.items;
    if (ox < -half || ox > half || oz < -half || oz > half) return null;
    this._nextStamp(); this._candCount = 0;
    let ix = Math.max(0, Math.min(n - 1, Math.floor((ox + half) / cell)));
    let iz = Math.max(0, Math.min(n - 1, Math.floor((oz + half) / cell)));
    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0, stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;
    const tDeltaX = stepX ? cell / Math.abs(dx) : Infinity, tDeltaZ = stepZ ? cell / Math.abs(dz) : Infinity;
    let tMaxX = stepX > 0 ? (((ix + 1) * cell - half) - ox) / dx : stepX < 0 ? ((ix * cell - half) - ox) / dx : Infinity;
    let tMaxZ = stepZ > 0 ? (((iz + 1) * cell - half) - oz) / dz : stepZ < 0 ? ((iz * cell - half) - oz) / dz : Infinity;
    // Only floors touched in this cell can intercept the ray. A wide box may
    // span several cells: do not stamp it until it overlaps the local Y range.
    const clipY=(any||this.def.id==='neon') && oy!==undefined && Number.isFinite(maxT);
    let enter=0;
    for (let guard = 0; guard < 2048; guard++) {
      const c = iz * n + ix;
      if(clipY){
        const exit=Math.min(maxT,tMaxX,tMaxZ),a=oy+dy*enter,b=oy+dy*exit;
        const lo=Math.min(a,b)-.001,hi=Math.max(a,b)+.001;
        const band=offsets[c+1]-offsets[c]>32&&Math.floor(lo/6)===Math.floor(hi/6)?this._layer(G,c,lo):null;
        const list=band||items;
        for(let k=band?0:offsets[c],e=band?band.length:offsets[c+1];k<e;k++){
          const id=list[k],box=this.boxes[id];
          if(box.disabled||box.y0>hi||box.y1<lo)continue;
          if(any){
            if(rayCover(ox,oy,oz,dx,dy,dz,box,maxT-.05)>=0)return true;
          }else this._pushCand(id);
        }
        enter=exit;
      }else for(let k=offsets[c],e=offsets[c+1];k<e;k++)this._pushCand(items[k]);
      if (tMaxX < tMaxZ) {
        if (tMaxX > maxT) break;
        ix += stepX; tMaxX += tDeltaX;
        if (ix < 0 || ix >= n) break;
      } else {
        if (tMaxZ > maxT) break;
        iz += stepZ; tMaxZ += tDeltaZ;
        if (iz < 0 || iz >= n) break;
      }
    }
    return any?false:this._cand;
  }
  // ---------- 碰撞查询 ----------
  raycast(o, d, maxT, ignorePen = false) {
    let best = maxT, hit = null;
    const bx = this.boxes;
    const cand = this._rayCandidates(o.x, o.z, d.x, d.z, maxT, o.y, d.y);
    if (cand) {
      for (let i = 0; i < this._candCount; i++) {
        const b = bx[cand[i]];
        const t = rayCover(o.x, o.y, o.z, d.x, d.y, d.z, b, best);
        if (t >= 0 && t < best) { best = t; hit = b; }
      }
    } else {
      for (let i = 0; i < bx.length; i++) {
        const b = bx[i];if(b.disabled)continue;
        const t = rayCover(o.x, o.y, o.z, d.x, d.y, d.z, b, best);
        if (t >= 0 && t < best) { best = t; hit = b; }
      }
    }
    if(this.land){
      const t=this.land.cast(o,d,best);
      if(t<best){
        const point=new THREE.Vector3(o.x+t*d.x,o.y+t*d.y,o.z+t*d.z);
        return {t,point,normal:this.land.normal(point.x,point.z),box:this.land.box};
      }
    }
    if (!hit) return null;
    const px = o.x + d.x * best, py = o.y + d.y * best, pz = o.z + d.z * best;
    const point=new THREE.Vector3(px,py,pz);
    return { t:best, point, normal:coverNormal(hit,point,new THREE.Vector3()), box:hit };
  }
  // 两点之间是否有遮挡
  lineBlocked(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const L = Math.hypot(dx, dy, dz);
    if (L < 0.01) return false;
    const ix = dx / L, iy = dy / L, iz = dz / L;
    const bx = this.boxes;
    if(this.land&&this.land.cast(a,{x:ix,y:iy,z:iz},L-.05)<L-.05)return true;
    const blocked=this._rayCandidates(a.x,a.z,ix,iz,L,a.y,iy,true);
    if(blocked!==null)return blocked;
    for (let i = 0; i < bx.length; i++) {
      if (!bx[i].disabled&&rayCover(a.x, a.y, a.z, ix, iy, iz, bx[i], L - 0.05) >= 0) return true;
    }
    return false;
  }
  // 圆柱体与方块碰撞，修改 pos，返回是否着地
  collide(pos, vel, radius, height, step = 0.45) {
    // Range plates are moving entities; don't put them in the static ray grid,
    // which would intercept their own scored hits before RangeTarget.hitTest.
    if(this.rangePlates)for(const t of this.rangePlates)t.block(pos,vel,radius,height);
    this.land?.current?.(pos,vel,radius);
    const bx = this.boxes;
    for (let iter = 0; iter < 2; iter++) {
      const beforeX=pos.x,beforeZ=pos.z;
      const cand = this._gatherBoxes(pos.x - radius, pos.z - radius, pos.x + radius, pos.z + radius,pos.y+step,pos.y+height);
      if (cand) {
        for (let ci = 0; ci < this._candCount; ci++) {
          const b = bx[cand[ci]];
          if (b.y1 <= pos.y + step || b.y0 >= pos.y + height) continue;
          if (pos.x + radius < b.x0 || pos.x - radius > b.x1 || pos.z + radius < b.z0 || pos.z - radius > b.z1) continue;
          if (b.frame) { resolveCover(b.frame,pos,vel,radius); continue; }
          const cx = clamp(pos.x, b.x0, b.x1), cz = clamp(pos.z, b.z0, b.z1);
          let dx = pos.x - cx, dz = pos.z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 > radius * radius) continue;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2), push = radius - d;
            dx /= d; dz /= d;
            pos.x += dx * push; pos.z += dz * push;
            const vn = vel.x * dx + vel.z * dz;
            if (vn < 0) { vel.x -= vn * dx; vel.z -= vn * dz; }
          } else {
            // 中心在盒内
            const l = pos.x - b.x0, r = b.x1 - pos.x, n = pos.z - b.z0, s = b.z1 - pos.z;
            const m = Math.min(l, r, n, s);
            if (m === l) pos.x = b.x0 - radius; else if (m === r) pos.x = b.x1 + radius;
            else if (m === n) pos.z = b.z0 - radius; else pos.z = b.z1 + radius;
          }
        }
        if(pos.x===beforeX&&pos.z===beforeZ)return;
        continue;
      }
      for (let i = 0; i < bx.length; i++) {
        const b = bx[i];if(b.disabled)continue;
        if (b.y1 <= pos.y + step || b.y0 >= pos.y + height) continue;
        if (pos.x + radius < b.x0 || pos.x - radius > b.x1 || pos.z + radius < b.z0 || pos.z - radius > b.z1) continue;
        if (b.frame) { resolveCover(b.frame,pos,vel,radius); continue; }
        const cx = clamp(pos.x, b.x0, b.x1), cz = clamp(pos.z, b.z0, b.z1);
        let dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 > radius * radius) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2), push = radius - d;
          dx /= d; dz /= d;
          pos.x += dx * push; pos.z += dz * push;
          const vn = vel.x * dx + vel.z * dz;
          if (vn < 0) { vel.x -= vn * dx; vel.z -= vn * dz; }
        } else {
          const l = pos.x - b.x0, r = b.x1 - pos.x, n = pos.z - b.z0, s = b.z1 - pos.z;
          const m = Math.min(l, r, n, s);
          if (m === l) pos.x = b.x0 - radius; else if (m === r) pos.x = b.x1 + radius;
          else if (m === n) pos.z = b.z0 - radius; else pos.z = b.z1 + radius;
        }
      }
    }
  }
  groundHeight(x, z, feetY, radius, step = 0.45) {
    let g = this.land?.sample(x,z)??0;
    const bx = this.boxes, r = radius * 0.7;
    const low=feetY-2,city=this.def?.id==='neon';
    let cand = this._gatherBoxes(x - r, z - r, x + r, z + r,city?low:-Infinity,feetY+step);
    if (cand) {
      for (let i = 0; i < this._candCount; i++) {
        const b = bx[cand[i]];
        if (b.y1 > feetY + step || b.y1 <= g) continue;
        if (x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1) continue;
        if (b.frame && !intersects(b.frame,x,z,r)) continue;
        g = b.y1;
      }
      if(g<low&&city&&step<4){
        // Looking down a shaft or off a roof: search the entire column.
        cand=this._gatherBoxes(x-r,z-r,x+r,z+r);
        for(let i=0;i<this._candCount;i++){
          const b=bx[cand[i]];
          if(b.y1>feetY+step||b.y1<=g||x+r<b.x0||x-r>b.x1||z+r<b.z0||z-r>b.z1)continue;
          if(!b.frame||intersects(b.frame,x,z,r))g=b.y1;
        }
      }
      return g;
    }
    for (let i = 0; i < bx.length; i++) {
      const b = bx[i];if(b.disabled)continue;
      if (b.y1 > feetY + step || b.y1 <= g) continue;
      if (x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1) continue;
      if (b.frame && !intersects(b.frame,x,z,r)) continue;
      g = b.y1;
    }
    return g;
  }
  ceilingHeight(x, z, feetY, radius) {
    let c = Infinity;
    const r = radius * 0.7, bx = this.boxes;
    const cand = this._gatherBoxes(x - r, z - r, x + r, z + r);
    if (cand) {
      for (let i = 0; i < this._candCount; i++) {
        const b = bx[cand[i]];
        if (b.y0 < feetY + 0.5 || b.y0 >= c) continue;
        if (x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1) continue;
        if (b.frame && !intersects(b.frame,x,z,r)) continue;
        c = b.y0;
      }
      return c;
    }
    for (const b of bx) {
        if(b.disabled)continue;
      if (b.y0 < feetY + 0.5 || b.y0 >= c) continue;
      if (x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1) continue;
      if (b.frame && !intersects(b.frame,x,z,r)) continue;
      c = b.y0;
    }
    return c;
  }
  insideBuilding(p) { // 头顶有遮挡
    return this.ceilingHeight(p.x, p.z, p.y, 0.1) < p.y + 8;
  }
  solidAt(x, y, z, r = 0.3) {
    if(this.land&&y<this.land.sample(x,z)-.01)return this.land.box;
    const bx = this.boxes;
    const cand = this._gatherBoxes(x - r, z - r, x + r, z + r,y-.15,y+.15);
    if (cand) {
      for (let i = 0; i < this._candCount; i++) {
        const b = bx[cand[i]];
        if (b.y1 - b.y0 < 0.2) continue;                 // 地毯/薄板不算
        if (y + 0.15 < b.y0 || y - 0.15 > b.y1) continue;
        if (x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1) continue;
        if (b.frame && !intersects(b.frame,x,z,r)) continue;
        return b;
      }
      return null;
    }
    for (const b of bx) {
        if(b.disabled)continue;
      if (b.y1 - b.y0 < 0.2) continue;
      if (y + 0.15 < b.y0 || y - 0.15 > b.y1) continue;
      if (x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1) continue;
      if (b.frame && !intersects(b.frame,x,z,r)) continue;
      return b;
    }
    return null;
  }
  // 找玩家正前方、够得着的窗洞（返回翻过去之后的落点）。
  // 窗户内外两侧均允许翻越；无地面的高处会进入下坠，按空格开伞。
  // 但高层（窗外没有同层地面、掉下去能开伞）允许翻出跳伞。
  findVaultWindow(pos, yaw, gliding = false) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let best = null;
    for (const w of this.windows) {
      if(w.pane&&!w.pane.broken)continue;
      const dx = w.x - pos.x, dz = w.z - pos.z;
      const normal=-(dx*w.nx+dz*w.nz),side=Math.sign(normal),depth=Math.abs(normal);
      const lateral=Math.abs(dx*w.nz-dz*w.nx),half=(w.width||1.3)*.5;
      if(depth>(gliding?2.65:1.95)||depth<.025||lateral>half+(gliding?.23:.025))continue;
      // Measure approach against the wall normal, not the vector to the window centre.
      if(-side*(fx*w.nx+fz*w.nz)<(gliding?.2:Math.cos(Math.PI/6)))continue;
      if(gliding){
        if(side<0||w.y0>pos.y+1.9||pos.y>w.y0+.86)continue;
      }else if(w.y0>pos.y+1.5||w.y0<pos.y+.2)continue;
      const d=depth+.68*lateral+.23*Math.abs(w.y0-pos.y-1);
      if(best&&d>=best.d)continue;
      const nearY=Math.min(w.y1-.18,w.y0+.46);
      if(this.lineBlocked(new THREE.Vector3(pos.x,nearY,pos.z),new THREE.Vector3(w.x,nearY,w.z)))continue;
      const tx = w.x - w.nx * Math.sign(side) * 1.25, tz = w.z - w.nz * Math.sign(side) * 1.25;
      // A tall lintel may be less than one step below the next floor. Probe
      // from the sill, never from the lintel, for both directions of a vault.
      const gy = this.groundHeight(tx, tz, w.y0, .25, .38);
      if(!gliding){
        if(this.solidAt(w.x,w.y0+.51,w.z,.26))continue;
        if(gy>=pos.y-1.4&&(this.ceilingHeight(tx,tz,gy,.33)<gy+1.82||this.solidAt(tx,gy+.45,tz,.33)))continue;
      }
      if (gliding) {
        if (Math.abs(gy - (w.y0 - 1)) > .22 || this.ceilingHeight(tx,tz,gy,.36) < gy+1.82) continue;
        const landing=new THREE.Vector3(tx,gy,tz);
        this.collide(landing,new THREE.Vector3(),.36,1.8,.05);
        if (Math.hypot(landing.x-tx,landing.z-tz)>.001 || this.solidAt(w.x,w.y0+.52,w.z,.26)) continue;
      }
      const air = !gliding&&gy < pos.y - 1.4;                   // 翻出高楼：外面没有同层地面
      const inside = side < 0;
      if (!gliding&&!air && Math.abs(gy - pos.y) > 1.4) continue;
      if (this.solidAt(tx, (air ? pos.y : gy) + 0.9, tz, 0.3)) continue;
      if (!best || d < best.d) best = { d, x: tx, z: tz, y: air ? pos.y : gy, sill: w.y0, air, inside, win: w };
    }
    return best;
  }

  // ---------- 导航网格 ----------
  routeEntries(y) { return this.routeBands.get(Math.floor(y/3)) || []; }
  buildGrid() {
    if(this.land?.buildNav){this.nav=this.land.buildNav(this);return;}
    const cs = this.cs = 1;
    const n = this.gn = Math.ceil(this.def.size / cs);
    this.grid = new Uint8Array(n * n);
    const inf = 0.4;
    for (const b of this.boxes) {
      if (b.panel||b.y1 <= 0.45 || b.y0 >= 1.7) continue;
      const ix0 = Math.floor((b.x0 - inf + this.half) / cs), ix1 = Math.floor((b.x1 + inf + this.half) / cs);
      const iz0 = Math.floor((b.z0 - inf + this.half) / cs), iz1 = Math.floor((b.z1 + inf + this.half) / cs);
      for (let z = Math.max(0, iz0); z <= Math.min(n - 1, iz1); z++)
        for (let x = Math.max(0, ix0); x <= Math.min(n - 1, ix1); x++) {
          // 细检查：单元中心是否在膨胀盒内
          const wx = (x + 0.5) * cs - this.half, wz = (z + 0.5) * cs - this.half;
          if (wx > b.x0 - inf - 0.5 && wx < b.x1 + inf + 0.5 && wz > b.z0 - inf - 0.5 && wz < b.z1 + inf + 0.5) {
            if (wx >= b.x0 - inf && wx <= b.x1 + inf && wz >= b.z0 - inf && wz <= b.z1 + inf && intersects(b.frame,wx,wz,inf)) this.grid[z * n + x] = 1;
          }
        }
    }
    for (let i = 0; i < n; i++) { this.grid[i] = 1; this.grid[(n - 1) * n + i] = 1; this.grid[i * n] = 1; this.grid[i * n + n - 1] = 1; }
    // 门洞强制打通：墙体按 0.4 米膨胀后，1.5 米宽的门缝经常一格都不剩，
    // 结果机器人寻路永远绕着房子走。这里把门洞两侧各扩展一格重新标为可走。
    for (const d of this.doorways) {
      const alongX = (d.x1 - d.x0) >= (d.z1 - d.z0);
      const ex = alongX ? 0.05 : 0.75, ez = alongX ? 0.75 : 0.05;
      const ix0 = Math.max(1, Math.floor((d.x0 - ex + this.half) / cs));
      const ix1 = Math.min(n - 2, Math.floor((d.x1 + ex + this.half) / cs));
      const iz0 = Math.max(1, Math.floor((d.z0 - ez + this.half) / cs));
      const iz1 = Math.min(n - 2, Math.floor((d.z1 + ez + this.half) / cs));
      for (let z = iz0; z <= iz1; z++) for (let x = ix0; x <= ix1; x++) {
        const wx = (x + 0.5) * cs - this.half, wz = (z + 0.5) * cs - this.half;
        if (wx >= d.x0 - ex && wx <= d.x1 + ex && wz >= d.z0 - ez && wz <= d.z1 + ez) this.grid[z * n + x] = 0;
      }
    }
    if(this.def.playableAt)for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      if(!this.def.playableAt((x+.5)*cs-this.half,(z+.5)*cs-this.half))this.grid[z*n+x]=1;
    }
    // 收集建筑内部的可行走格子，供 AI 进屋搜索/巡逻时选点
    this.indoorCells = [];
    for (const r of this.indoorRects) {
      const ix0 = Math.max(1, Math.floor((r.x0 + this.half) / cs)), ix1 = Math.min(n - 2, Math.floor((r.x1 + this.half) / cs));
      const iz0 = Math.max(1, Math.floor((r.z0 + this.half) / cs)), iz1 = Math.min(n - 2, Math.floor((r.z1 + this.half) / cs));
      for (let z = iz0; z <= iz1; z++) for (let x = ix0; x <= ix1; x++) {
        if (this.grid[z * n + x] !== 0) continue;
        const wx = (x + 0.5) * cs - this.half, wz = (z + 0.5) * cs - this.half;
        if (wx < r.x0 + 0.4 || wx > r.x1 - 0.4 || wz < r.z0 + 0.4 || wz > r.z1 - 0.4) continue;
        if (this.ceilingHeight(wx, wz, 0, 0.3) < 1.9) continue;
        this.indoorCells.push(new THREE.Vector3(wx, 0, wz));
      }
    }
  }
  cellOf(x, z) { return [Math.floor((x + this.half) / this.cs), Math.floor((z + this.half) / this.cs)]; }
  walkable(ix, iz) { return ix >= 0 && iz >= 0 && ix < this.gn && iz < this.gn && this.grid[iz * this.gn + ix] === 0; }
  nearestWalkable(ix, iz) {
    if (this.walkable(ix, iz)) return [ix, iz];
    for (let r = 1; r < 8; r++)
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++)
        if ((Math.abs(dx) === r || Math.abs(dz) === r) && this.walkable(ix + dx, iz + dz)) return [ix + dx, iz + dz];
    return null;
  }
  randomWalkable(cx = 0, cz = 0, rad = 1e9) {
    if(this.nav)return this.nav.random(cx,cz,rad);
    for (let i = 0; i < 60; i++) {
      const x = cx + (Math.random() * 2 - 1) * Math.min(rad, this.half - 2), z = cz + (Math.random() * 2 - 1) * Math.min(rad, this.half - 2);
      const [ix, iz] = this.cellOf(x, z);
      if (this.walkable(ix, iz) && this.ceilingHeight(x, z, 0, 0.3) > 2) return new THREE.Vector3(x, 0, z);
    }
    return new THREE.Vector3(cx, 0, cz);
  }
  // 随机取一个建筑内部点（AI 进屋用），可选限定在以 (cx,cz) 为心、rad 为半径的圆内
  randomIndoor(cx = 0, cz = 0, rad = 1e9) {
    const list = this.indoorCells;
    if (!list.length) return null;
    for (let i = 0; i < 32; i++) {
      const p = list[(Math.random() * list.length) | 0];
      if (rad >= 1e8 || Math.hypot(p.x - cx, p.z - cz) <= rad) return p.clone();
    }
    return null;
  }
  gridLOS(ax, az, bx, bz) {
    let x0 = ax, z0 = az; const dx = Math.abs(bx - ax), dz = Math.abs(bz - az);
    const sx = ax < bx ? 1 : -1, sz = az < bz ? 1 : -1; let err = dx - dz;
    while (true) {
      if (!this.walkable(x0, z0)) return false;
      if (x0 === bx && z0 === bz) return true;
      const e2 = 2 * err;
      if (e2 > -dz) { err -= dz; x0 += sx; }
      if (e2 < dx) { err += dx; z0 += sz; }
      if (e2 > -dz && e2 < dx && (!this.walkable(x0 - sx, z0) || !this.walkable(x0, z0 - sz))) return false;
    }
  }
  findPath(from, to, budget=Infinity) {
    if(this.nav)return this.nav.path(from,to);
    const n = this.gn;
    let s = this.cellOf(from.x, from.z), e = this.cellOf(to.x, to.z);
    s = this.nearestWalkable(s[0], s[1]); e = this.nearestWalkable(e[0], e[1]);
    if (!s || !e) return null;
    const si = s[1] * n + s[0], ei = e[1] * n + e[0];
    // 复用寻路缓冲区：400×400 大地图每帧 3 次寻路，避免反复分配数 MB 内存
    let buf = this._pathBuf;
    if (!buf || buf.n !== n) {
      buf = this._pathBuf = { n, g: new Float32Array(n * n), par: new Int32Array(n * n), closed: new Uint8Array(n * n), f: new Float32Array(n * n), heap: [] };
    }
    const g = buf.g, par = buf.par, closed = buf.closed, f = buf.f, grid = this.grid;
    // Lazy generations avoid clearing all 640,000 cells for a short route.
    if(!buf.seen)buf.seen=new Uint32Array(n*n);
    const seen=buf.seen,turn=buf.turn=((buf.turn||0)+1)>>>0;
    if(!turn){seen.fill(0);buf.turn=1;return this.findPath(from,to,budget);}
    seen[si]=turn;par[si]=-1;closed[si]=0;
    // 复用堆数组并内联节点比较，避免每次寻路分配大量对象与闭包（400m 地图最明显）
    const heap = buf.heap; heap.length = 0;
    let hs = 0;
    const hpush = (cell) => {
      const sc = f[cell]; let i = hs++;
      while (i > 0) {
        const p = (i - 1) >> 1, pc = heap[p];
        if (f[pc] <= sc) break;
        heap[i] = pc; i = p;
      }
      heap[i] = cell;
    };
    const hpop = () => {
      const top = heap[0], last = heap[--hs];
      if (hs > 0) {
        const sc = f[last]; let i = 0;
        for (;;) {
          const l = (i << 1) + 1; if (l >= hs) break;
          const r = l + 1;
          const m = r < hs && f[heap[r]] < f[heap[l]] ? r : l;
          if (f[heap[m]] >= sc) break;
          heap[i] = heap[m]; i = m;
        }
        heap[i] = last;
      }
      return top;
    };
    g[si] = 0; f[si] = 0; hpush(si);
    const ex = e[0], ez = e[1];
    // Prefer progress over exploring thousands of equivalent detours on the dense city grid.
    const weight=this.def.id==='neon'?1.12:1;
    const maxIter = Math.min(budget,n > 500 ? 90000 : n > 250 ? 24000 : 12000);
    let nearest=si,remaining=Infinity;
    let iter = 0, found = false;
    while (hs > 0 && iter++ < maxIter) {
      const c = hpop();
      if (c === ei) { found = true; break; }
      if (closed[c]) continue; closed[c] = 1;
      const cx = c % n, cz = (c / n) | 0;
      const left=(ex-cx)**2+(ez-cz)**2;
      if(left<remaining){nearest=c;remaining=left;}
      const base = g[c];
      for (let d = 0; d < 8; d++) {
        const dx = PATH_DX[d], dz = PATH_DZ[d];
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= n || nz >= n || grid[nz * n + nx] !== 0) continue;
        if (dx && dz && (grid[cz * n + nx] !== 0 || grid[nz * n + cx] !== 0)) continue;
        const ni = nz * n + nx;
        if(seen[ni]!==turn){seen[ni]=turn;closed[ni]=0;g[ni]=Infinity;}
        else if (closed[ni]) continue;
        const ng = base + PATH_COST[d];
        if (ng < g[ni]) {
          g[ni] = ng; par[ni] = c;
          const hx = nx > ex ? nx - ex : ex - nx, hz = nz > ez ? nz - ez : ez - nz;
          f[ni] = ng + weight*((hx + hz) + (1.414 - 2) * (hx < hz ? hx : hz));
          hpush(ni);
        }
      }
    }
    if(!found&&(!Number.isFinite(budget)||nearest===si))return null;
    const cells = [];
    for (let c = found?ei:nearest; c !== -1; c = par[c]) cells.push(c);
    cells.reverse();
    // 路径平滑
    const pts = [];
    let anchor = 0;
    pts.push(cells[0]);
    for (let i = 2; i < cells.length; i++) {
      const a = cells[anchor], b = cells[i];
      if (!this.gridLOS(a % n, (a / n) | 0, b % n, (b / n) | 0)) { anchor = i - 1; pts.push(cells[anchor]); }
    }
    pts.push(cells[cells.length - 1]);
    const out = pts.map(c => new THREE.Vector3((c % n + 0.5) * this.cs - this.half, 0, (((c / n) | 0) + 0.5) * this.cs - this.half));
    out.shift();
    if(found)out.push(new THREE.Vector3(to.x, 0, to.z));
    else out.partial=true;
    return out;
  }

  // ---------- 小地图 ----------
  buildTopDown() {
    if(this.land?.chart)return this.land.chart(this);
    const N = this.def.layout?3072:1536, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const ctx = cv.getContext('2d');
    ctx.fillStyle='#1e343e';ctx.fillRect(0,0,N,N);
    const k = N / this.def.size;
    const sorted=this.boxes.filter(b=>!b.disabled&&b.y1>.3&&b.y1<150&&b.x1-b.x0<this.def.size).sort((a,b)=>a.y1-b.y1);
    for(const b of sorted){
      const x=(b.x0+this.half)*k,y=(b.z0+this.half)*k,dx=(b.x1-b.x0)*k,dz=(b.z1-b.z0)*k;
      const h=Math.min(1,Math.log2(1+b.y1)/6),d=(.22+h*1.6)*k;
      if(Math.min(dx,dz)>k){ctx.fillStyle='#0e202a';ctx.fillRect(x+d,y+d,dx,dz);}
      ctx.fillStyle=`rgb(${57+99*h},${80+96*h},${90+89*h})`;ctx.fillRect(x,y,dx,dz);
      if(Math.min(dx,dz)>1.2*k){
        ctx.strokeStyle='#afdbdf90';ctx.lineWidth=Math.max(1,.125*k);ctx.strokeRect(x,y,dx,dz);
        ctx.fillStyle='#deffff5c';ctx.fillRect(x,y,dx,.18*k);
      }
    }
    if(this.districtAt){
      // Tint the same ground regions used by the district lookup, once per build.
      const ink={null:'#07111fe6',old:'#f08d4127',newtown:'#ffd04a33',core:'#2398ce30'};
      for(let row=0;row<this.def.size;row++){
        let left=0;
        while(left<this.def.size){
          const region=x=>this.def.playableAt(x-this.half+.5,row-this.half+.5)?this.districtAt(x-this.half+.5,row-this.half+.5):null;
          const district=region(left);
          let right=left+1;
          while(right<this.def.size&&region(right)===district)right++;
          const x=Math.round(left*k),y=Math.round(row*k);
          ctx.fillStyle=ink[district];ctx.fillRect(x,y,Math.round(right*k)-x,Math.round((row+1)*k)-y);
          left=right;
        }
      }
    }
    this.topDown = cv; this.topK = k;
  }

  dispose() {
    this.sun?.shadow.dispose(); this.skyMesh?.material.dispose();
    this.storm?.dispose();
    this.storm = null;
    this.animated.length = 0;
    for(const a of this.ownedArt)a.dispose();this.ownedArt.length=0;
    this.root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
    });
    this.scene.remove(this.root);
    if (this._envRT) this._envRT.dispose();
    this.scene.environment = null;
    this.scene.fog = null;
  }
}

function nightSky(sunDir, env) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { moon: { value: sunDir.clone() }, top: { value: new THREE.Color(env.skyTop || 0x040814) }, hor: { value: new THREE.Color(env.skyHorizon || 0x1a2238) }, glow: { value: new THREE.Color(env.cityGlow || 0x000000) } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 moon; uniform vec3 top; uniform vec3 hor; uniform vec3 glow;
      float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 c = mix(hor, top, pow(h, 0.45));
        c += glow * pow(1.0 - h, 6.0);
        vec3 sp = floor(d * 420.0);
        float s = hash(sp);
        if (s > 0.9975 && d.y > 0.05) c += vec3(0.8 + 0.2*hash(sp+1.0)) * (s - 0.9975) * 380.0 * h;
        float md = dot(d, normalize(moon));
        c += vec3(0.9,0.95,1.0) * smoothstep(0.9993, 0.9996, md) * 3.0;
        c += vec3(0.25,0.3,0.4) * pow(max(md,0.0), 60.0) * 0.4;
        if (d.y < 0.0) c = hor * 0.6;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m);
  s.frustumCulled = false;
  return s;
}
