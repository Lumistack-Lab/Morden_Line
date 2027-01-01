// 程序化枪械模型（含配件可视化）
import * as THREE from 'three';
import {loft,receiver,arcOutline,sculptFore,slides} from './x1Profiles.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WEAPONS, findAttachment, normalizeKit } from './data.js';
import { dressGun, buildHeavy } from './partsModel.js';
import { mat, camoMaterial } from './materials.js';
import {finishView, milled, knurl} from './armorer.js';

const geoCache = new Map();
function bgeo(w, h, d) {
  const k = `b${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d));
  return geoCache.get(k);
}
function cgeo(r1, r2, len, seg = 14, open = false) {
  const k = `c${r1},${r2},${len},${seg},${open ? 1 : 0}`;
  if (!geoCache.has(k)) { const g = new THREE.CylinderGeometry(r1, r2, len, seg, 1, open); g.rotateX(Math.PI / 2); geoCache.set(k, g); }
  return geoCache.get(k);
}

// 显示、属性共用同一份合法装配；旧骨架只接收它认识的形态，而非存档编号。
function visualKit(weaponId, raw) {
  const ids = normalizeKit(weaponId, raw);
  const parts = Object.fromEntries(Object.entries(ids).map(([slot,id]) => [slot, findAttachment(slot,id)]));
  const kit = parts.kit, shape = kit?.shape;
  const optic = parts.optic || (kit?.fx.optic ? kit : null);
  const bones = {};
  for (const [slot,a] of Object.entries(parts)) if (a.kind === 'legacy') bones[slot] = a.id;
  bones.optic = optic?.fx.optic || WEAPONS[weaponId].defaultOptic;
  if (shape === 'short' || shape === 'long') bones.barrel = shape;
  if (shape === 'carbine') bones.barrel = 'long';
  if (['drum','doubleDrum'].includes(shape)) bones.mag = 'drum';
  if (['longMag','carbine'].includes(shape) || parts.mag?.shape === 'adapter') bones.mag = 'ext';
  if (shape === 'fold' || parts.stock?.shape === 'fold') bones.stock = 'none';
  if (shape === 'pad' || parts.stock?.shape === 'pad') bones.stock = 'heavy';
  return {parts, bones, optic};
}

export function buildGun(weaponId, att = {}, camo = 'none', opts = {}) {
  const view = visualKit(weaponId, att);
  const info = buildGunInner(weaponId, view, camo, opts);
  if (opts.merge) mergeStaticMeshes(info.group);
  else if(opts.view)finishView(info);
  return info;
}

// 把静态枪模按材质合并，大幅减少 AI 士兵/掉落武器的 draw call（第一人称枪模不走这里）
function mergeStaticMeshes(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const byMat = new Map();
  const meshes = [];
  root.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const mesh of meshes) {
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(new THREE.Matrix4().copy(inv).multiply(mesh.matrixWorld));
    if (!byMat.has(mesh.material)) byMat.set(mesh.material, []);
    byMat.get(mesh.material).push(geo);
    mesh.parent.remove(mesh);
  }
  for (const [material, geos] of byMat) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = false; mesh.receiveShadow = false;
    root.add(mesh);
  }
}

// 机械瞄具只作第一人称展示，不参与瞄准：枪模不再为隐藏的准星做俯仰校准。
// railSight 记录原机瞄眼线高度（略高于可见导轨顶面）；开镜时相机落在这条线上，
// 枪身/导轨因此位于视线下方并呈现近大远小的透视，弹道仍沿屏幕中心直线飞行。

function buildGunInner(weaponId, view, camo, opts) {
  const { bones:att, parts } = view;
  const def = WEAPONS[weaponId];
  const M = def.model;
  const root = new THREE.Group();
  const info = { group: root, muzzle: new THREE.Object3D(), sight: new THREE.Vector3(), railSight: null, mag: null, leftHand: new THREE.Vector3(0, 0, -0.2), eject: new THREE.Vector3(0.03, 0.05, -0.05), optic: 'iron', reticle: null, ironParts: [], chargingX: 0 };
  const low = !!opts.low;
  // 第一人称/近景用高精度几何，AI、掉落武器和网络玩家用 low 低模
  const machined=!low && opts.machined;
  const SEG = low ? 14 : machined ? 32 : 18;
  // 只在近景级别添加的小细节（螺钉、销钉、刻槽等）
  const det = low ? () => null : (...args) => {
    const mesh=add(...args);mesh.userData.fineTrim=true;return mesh;
  };
  const steel = mat('gunSteel');
  const dark = mat('darkMetal');

  const furnBase = M.color === 'wood' ? mat('gunWood') : M.color === 'tan' ? mat('gunTan') : M.color === 'green' ? mat('gunGreen') : M.color === 'steel' ? mat('gunSteel') : mat('gunPoly');
  const metal = M.color === 'steel' ? mat('gunSteel') : mat('gunMetal');
  const furn = camoMaterial(camo, furnBase);
  const body = camo !== 'none' ? camoMaterial(camo, metal) : metal;
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = root) => {
    const mesh = new THREE.Mesh(machined ? milled(geo) : geo, m);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = !opts.noShadow; mesh.receiveShadow = false;
    parent.add(mesh); return mesh;
  };

  info.feed = att.mag === 'drum' ? 'drum' : M.mag;
  info.zoom = view.optic?.fx.zoom ?? (def.defaultOptic ? def.defaultZoom : 1.2);
  function skin(stations,round,material,name='x1-body',parent=root){
    const mesh=add(loft(stations,round,low),material,0,0,0,0,0,0,parent);mesh.name=name;return mesh;
  }
  const paint = { skin, add, det, box:bgeo, tube:cgeo, metal, dark, steel, furn, body, low };
  // One physical housing per variant. The HUD projects the sole aiming mark
  // from the hitscan ray; neither the lens nor the slide carries a painted dot.
  function reflex(kind,y,z,parent=root,pistol=false){
    const form=view.optic?.shape,shape=['open','closed','wide','prism','micro'].includes(form)?form:kind==='holo'?'wide':'micro';
    const [width,height,depth]=({micro:[.026,.019,.009],open:[.030,.018,.006],closed:[.024,.022,.039],wide:[.042,.026,.027],prism:[.029,.029,.046]})[shape];
    const r=width/2,b=height/2,lip=shape==='wide'?.0027:.0019;
    const block=(x,v,u,w,h,d,m=dark,roll=0)=>add(bgeo(w,h,d),m,x,y+v,z+u,0,0,roll,parent);
    const knob=(x,v,u,rad,l)=>add(cgeo(rad,rad,l,12),steel,x,y+v,z+u,0,0,Math.PI/2,parent);
    const drop=pistol?.023:.036;
    block(0,-(drop+b)/2,.004,width+.005,drop-b,Math.max(.036,depth+.006),metal);
    block(0,-drop+.002,.004,width+.009,.004,Math.max(.04,depth+.012));
    if(shape==='prism'){
      for(const k of [-1,1])add(cgeo(r+.002,r+.002,.006,24,true),steel,0,y,z+k*.021,Math.PI/2,0,0,parent);
      add(cgeo(r+.001,r+.001,.039,24,true),dark,0,y,z,Math.PI/2,0,0,parent);
      knob(-r-.004,0,0,.006,.008);
    }else for(const s of [-1,1]){
      if(shape==='open'){
        block(s*(r+.0008),-b+.002,.001,.003,.009,.011,steel,-s*.33);
        block(s*(r+.0004),.001,0,.00065,height-.002,.0015,steel);
      }else{
        const chamfer=shape==='micro'?.004:shape==='wide'?.0025:0;
        block(s*(r+lip/2),-chamfer/2,0,lip,height-chamfer,depth);
        if(chamfer)block(s*(r+lip/2-chamfer/2),b-chamfer/2,0,lip,chamfer*1.52,depth,metal,s*.7854);
        if(s===1)block(0,b+lip/2,0,width+lip*2-chamfer*2,lip,depth);
        if(shape==='wide'){
          block(s*(r+.0048),.001,0,.0018,height+.003,depth+.003,steel);
          block(s*(r+.0028),b+.002,0,.005,.002,depth+.003,steel);
          block(s*.008,-b-.005,.023,.01,.005,.002,steel);
        }
      }
      knob(s*(r+.003),-b-.005,.005,.0026,.003);
    }
    if(shape==='closed')knob(r+.004,0,-.004,.006,.006);
    if(shape==='wide')block(-r-.005,-b-.008,-.005,.013,.013,.045,metal);
    info.lens=add(new THREE.PlaneGeometry(width,height),mat('lens'),0,y,z-depth*.28,0,0,0,parent);
    info.lens.userData.aperture=shape;
    info.sight.set(0,y,z+(pistol?.078:shape==='wide'?.205:.184));info.optic=kind;
  }
  const finish = () => {
    // 发射器/重武器也带一个随击发后移的装填拉柄，保证所有武器都有后坐枪栓表现。
    if (M.rpg && !info.charging) {
      // 拉柄/枪栓装在枪身右侧（正 X）并外凸，保持枪械右侧布局。
      const spot = weaponId==='rpg' ? [.056,.06,.02] : weaponId==='law' ? [.056,.06,.02]
        : weaponId==='stinger' ? [.046,.06,.03] : weaponId==='javelin' ? [.072,.075,-.08]
        : weaponId==='mk19' ? [.052,.066,.03] : [.052,.072,.03];
      const chg = new THREE.Group();
      chg.name = 'bolt-charging-group';
      chg.position.set(spot[0],spot[1],spot[2]);
      root.add(chg);
      add(bgeo(0.016,0.012,0.034), steel, 0,0,0, 0,0,0, chg);
      add(cgeo(0.007,0.007,0.026,10), steel, 0.011,0,0, 0,Math.PI/2,0, chg);
      info.charging = chg;
      info.chargingX = spot[0] + 0.011;
      info.chargingTravel = 0.05;
    }
    root.add(info.muzzle);
    dressGun(def, view, info, paint);
    if (!info.railSight) info.railSight = info.sight.clone();
    return info;
  };
  if (M.rpg && !['short','tube'].includes(M.stock)) {
    buildHeavy(def, view, info, paint);
    return finish();
  }
  if (M.rpg && M.stock==='short') {
    skin([[-.445,.016,.104,.044],[-.422,.012,.108,.048],[-.18,.012,.108,.048],[-.15,.016,.104,.044],[.231,.016,.104,.044]],1,furn);
    for (const z of [-.439,-.31,-.02,.12,.226])add(cgeo(.052,.052,.025,SEG),dark,0,.06,z);
    add(bgeo(.042,.034,.31),metal,0,.116,-.06);
    add(bgeo(.008,.045,.009),steel,0,.15,-.2);
    for(const side of [-1,1]) add(bgeo(.005,.042,.013),dark,side*.018,.148,.083);
    add(bgeo(.04,.087,.05),dark,0,-.013,.018,.12);
    info.mag = add(bgeo(.098,.038,.19),mat('gunTan'),0,.052,-.15);
    info.sight.set(0,.172,.17);info.muzzle.position.set(0,.06,-.46);
    info.leftHand.set(0,.004,-.18);return finish();
  }
  if (M.rpg) {
    skin([[-.625,.021,.099,.039],[-.55,.018,.102,.042],[.25,.018,.102,.042],[.33,.012,.108,.048]],1,furn);
    add(cgeo(0.05, 0.05, 0.25), mat('gunWood'), 0, 0.06, -0.05);
    add(cgeo(0.06, 0.03, 0.14), metal, 0, 0.06, 0.37);
    const wh = new THREE.Group(); wh.position.set(0, 0.06, -0.62); root.add(wh);
    add(cgeo(0.04, 0.045, 0.12), mat('gunGreen'), 0, 0, 0, 0, 0, 0, wh);
    add(new THREE.ConeGeometry(0.07, 0.25, 14).rotateX(-Math.PI / 2), mat('gunGreen'), 0, 0, -0.18, 0, 0, 0, wh);
    add(cgeo(0.07, 0.07, 0.12), mat('gunGreen'), 0, 0, -0.03, 0, 0, 0, wh);
    add(bgeo(0.03, 0.1, 0.04), mat('gunPoly'), 0, -0.03, 0.02, 0.2);
    add(bgeo(0.03, 0.1, 0.04), mat('gunPoly'), 0, -0.03, -0.2, 0.1);
    add(bgeo(0.02, 0.05, 0.02), metal, 0, 0.12, -0.1);
    add(bgeo(0.02, 0.04, 0.02), metal, 0, 0.12, 0.08);
    info.mag = wh;
    info.muzzle.position.set(0, 0.06, -0.8);
    info.sight.set(0, 0.14, 0.14);
    info.leftHand.set(0, -0.02, -0.2);
    return finish();
  }

  // 手枪套筒（或左轮转轮/击锤）独立成组，射击时后移再复位。
  const slideGroup = new THREE.Group();
  slideGroup.name = M.revolver ? 'revolver-cylinder-group' : 'pistol-slide-group';
  root.add(slideGroup);

  function slideFrame(y,rake){
    const open=M.stock==='open',heel=M.stock==='classic'?.012:.016;
    const slide=slides[weaponId];
    if(slide)skin(slide[1].map(row=>row.map(v=>v/1000)),slide[0],body,'x1-body',slideGroup);
    else skin([[-.18,y-.012,y+.009,.011],[-.168,y-.016,y+.016,.015],[-.137,y-.016,y+.016,.015],
      [-.131,y-.016,y+(open?.004:.016),.015],[-.078,y-.016,y+(open?.004:.016),.015],
      [-.068,y-.016,y+.016,.015],[.021,y-.016,y+.016,.015],[.032,y-.014,y+.01,heel]],M.stock==='classic'?.56:.26,body,'x1-body',slideGroup);
    add(cgeo(.008,.008,.125,SEG),steel,0,y,-.119);
    shell('x1-frame',[[-.149,.038],[.032,.038],[.057,.027],[.046,.015],[.034,.012],[.006,-.005],[-.013,.009],[-.136,.011],[-.149,.019]],.027,metal);
    const grip=shell('x1-grip',[[-.024,.046],[.022,.048],[.024,.025],[.02,-.013],[.026,-.044],[.019,-.052],[-.024,-.052],[-.021,-.008],[-.026,.021]],.029,furn);
    grip.position.set(0,-.03,.03);grip.rotation.x=rake;
  }
  if (M.pistol) {
    if (M.revolver) {
      const lug=weaponId==='rhino'?.009:weaponId==='model29'?.039:.027;
      skin([[-.242,lug+.008,.069,.011],[-.226,lug,.073,.014],[-.081,lug,.073,.014],[-.065,.013,.074,.017],[.014,.008,.074,.017],[.044,.012,.06,.014]],.38,body);
      add(cgeo(0.011, 0.011, 0.2), body, 0, 0.06, -0.14);
      info.mag = add(cgeo(0.028, 0.028, 0.05, 12), metal, 0, 0.05, -0.02, 0, 0, 0, slideGroup);
      shell('x1-grip',[[.005,.028],[.035,.042],[.055,.014],[.051,-.012],[.074,-.061],[.067,-.077],[.022,-.072],[.012,-.035],[.018,-.008],[.005,.003]],.032,mat('gunWood'));
      info.ironParts.push(add(bgeo(0.004, 0.012, 0.01), metal, 0, 0.078, -0.23));
      info.muzzle.position.set(0, 0.06, -0.25);
      info.sight.set(0, 0.083, 0.02);
    } else if (M.poly) {
      // QSZ-92：多边形套筒、平移击针、无外露击锤、双排长弹匣
      slideFrame(.052,.22);
      add(bgeo(0.005, 0.03, 0.04), metal, 0, 0.0, -0.035);
      info.ironParts.push(add(bgeo(0.004, 0.01, 0.008), metal, 0, 0.073, -0.16, 0, 0, 0, slideGroup));
      info.ironParts.push(add(bgeo(0.018, 0.01, 0.01), metal, 0, 0.073, 0.02, 0, 0, 0, slideGroup));
      info.mag = add(bgeo(0.024, 0.11, 0.036), metal, 0, -0.04, 0.03, 0.22);
      info.muzzle.position.set(0, 0.052, -0.18);
      info.sight.set(0, 0.08, 0.03);
      if (att.mag === 'ext') info.mag.scale.y = 1.5;
    } else {
      slideFrame(.05,.25);
      add(bgeo(0.005, 0.03, 0.04), metal, 0, 0.0, -0.035);
      info.ironParts.push(add(bgeo(0.004, 0.01, 0.008), metal, 0, 0.071, -0.16, 0, 0, 0, slideGroup));
      info.ironParts.push(add(bgeo(0.02, 0.01, 0.01), metal, 0, 0.071, 0.02, 0, 0, 0, slideGroup));
      info.mag = add(bgeo(0.024, 0.09, 0.035), metal, 0, -0.03, 0.03, 0.25);
      info.muzzle.position.set(0, 0.05, -0.18);
      info.sight.set(0, 0.076, 0.03);
      if (att.mag === 'ext') info.mag.scale.y = 1.6;
    }
    const railZ = info.sight.z;
    if (!low) {
      // —— 近景细节：套筒防滑纹、抛壳窗、扳机、导轨、弹匣底板 ——
      const sy = M.revolver ? 0.055 : (M.poly ? 0.052 : 0.05);
      const sz0 = M.revolver ? -0.05 : -0.02;
      for (let i = 0; i < 5; i++) add(bgeo(0.0315, 0.024, 0.0025), dark, 0, sy, sz0 + i * 0.012, 0, 0, 0, M.revolver ? root : slideGroup);
      add(bgeo(0.002, 0.014, 0.028), dark, 0.0155, sy + 0.004, -0.07, 0, 0, 0, M.revolver ? root : slideGroup);          // 抛壳窗
      add(bgeo(0.008, 0.02, 0.006), steel, 0, M.revolver ? 0.02 : 0.012, -0.035, -0.3); // 扳机
      add(bgeo(0.018, 0.004, 0.036), metal, 0, M.revolver ? -0.004 : 0.0, -0.035);      // 扳机护圈下缘
      add(bgeo(0.022, 0.006, 0.05), dark, 0, 0.008, -0.1);                       // 下挂导轨
      for (let i = 0; i < 3; i++) add(bgeo(0.024, 0.002, 0.004), metal, 0, 0.006, -0.085 - i * 0.012);
      if (M.revolver) {
        add(cgeo(0.03, 0.03, 0.045, SEG), steel, 0, 0.05, -0.02, 0, 0, Math.PI / 2, slideGroup); // 转轮
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(cgeo(0.006, 0.006, 0.048, 8), dark, 0, 0.05 + Math.cos(a) * 0.019, -0.02 + Math.sin(a) * 0.019, 0, 0, Math.PI / 2, slideGroup); }
        add(bgeo(0.008, 0.022, 0.012), steel, 0, 0.078, 0.03, 0.3, 0, 0, slideGroup);                // 击锤
        add(bgeo(0.004, 0.028, 0.006), steel, 0, 0.02, 0.04, 0.3);                 // 转轮锁
      }
      if (!M.revolver && info.mag?.isMesh) {
        const my = M.revolver ? 0 : (M.poly ? -0.052 : -0.042);
        add(bgeo(0.03, 0.008, 0.042), dark, 0, my, 0, 0, 0, 0, info.mag);
      }
    }
    if (att.muzzle === 'suppressor') { add(cgeo(0.018, 0.018, 0.14), mat('gunPoly'), 0, 0.05, -0.25); info.muzzle.position.z -= 0.14; }
    else if (att.muzzle) { add(cgeo(0.014, 0.014, 0.04), metal, 0, 0.05, -0.2); info.muzzle.position.z -= 0.04; }
    if (att.laser) { add(bgeo(0.025, 0.022, 0.05), mat('gunPoly'), 0, 0.005, -0.12); addLaser(add, 0, 0.005, -0.146); }
    const opticParent = M.revolver ? root : slideGroup;
    const opticStart = opticParent.children.length;
    if (att.optic === 'reddot'||att.optic==='holo') {
      reflex(att.optic,.09,-.035,opticParent,true);
      info.opticParts=opticParent.children.slice(opticStart);
    }
    if(weaponId==='eagle'){
      skin([[-.167,.05,.064,.007],[-.159,.05,.069,.009],[-.07,.05,.069,.009],[-.062,.05,.064,.007]],.32,metal,'slide-rib',slideGroup);
    }else if(M.stock==='heavy') {
      add(bgeo(.037,.045,.142),body,0,.044,-.10,0,0,0,slideGroup);
      add(cgeo(.016,.017,.155,SEG),steel,0,.048,-.112,0,0,0,slideGroup);
    } else if(weaponId==='m9'){
      add(cgeo(.009,.009,.132,SEG),steel,0,.055,-.108);
    } else if(M.stock==='open') {
      add(cgeo(.011,.011,.141,SEG),steel,0,.059,-.097);
      for(const s of [-1,1]) add(bgeo(.004,.027,.107),dark,.016*s,.041,-.086);
    } else if(weaponId==='g18') {
      add(bgeo(.009,.013,.024),steel,-.019,.05,.009);
      add(bgeo(.028,.057,.037),dark,0,-.108,.049,.22);
    }
    if(!low) for(const side of [-1,1]) for(let i=0;i<7;i++)
      add(bgeo(.002,.003,.026),mat('rubber'),side*.0145,-.014-i*.008,.028+i*.002,.24);
    const scale=M.recv/(M.revolver ? .27 : .20);
    root.scale.z=scale;info.sight.z*=scale;
    info.railSight=new THREE.Vector3(0,info.sight.y,railZ*scale);
    if (!att.optic) info.sight.copy(info.railSight);
    info.leftHand.set(-.01,-.03,.02*scale);
    info.charging=slideGroup;
    info.chargingTravel=M.revolver ? 0.014 : 0.032;
    return finish();
  }

  // ---------- 长枪 ----------
  const is95=weaponId==='qbz95'||weaponId==='qbb95';
  // Bevelled side profiles in the Z/Y plane. Keep indexed buffers for distant material batches.
  function shell(name,outline,width,material,parent=root,holes=[]){
    const holeKey=holes.length?':'+holes.map(h=>h.join(';')).join('|'):'';
    const key=name+':'+width+':'+outline.join(';')+holeKey+':'+low;
    if(!geoCache.has(key)){
      const shape=new THREE.Shape(outline.map(([z,y])=>new THREE.Vector2(-z,y)));
      if(holes.length)shape.holes=holes.map(h=>new THREE.Path(h.map(([z,y])=>new THREE.Vector2(-z,y))));
      const geo=new THREE.ExtrudeGeometry(shape,{depth:width,bevelEnabled:!low,bevelThickness:.002,bevelSize:.002,bevelSegments:2});
      geo.translate(0,0,-width/2);geo.rotateY(Math.PI/2);
      geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));geoCache.set(key,geo);
    }
    const mesh=add(geoCache.get(key),material,0,0,0,0,0,0,parent);mesh.name=name;return mesh;
  }
  const recv = M.recv, hand = M.hand;
  const bullpup = !!M.bullpup;          // 无托：握把前移、弹匣移到握把后方
  const topMag = M.mag === 'top';       // P90 顶置弹匣
  let barrel = M.barrel;
  if (att.barrel === 'long') barrel += 0.1;
  if (att.barrel === 'short') barrel = Math.max(.035,barrel-.08);
  if (parts.kit?.shape === 'integral') barrel *= .65;
  const zRear = 0.07, zFront = zRear - recv;
  const recvH = M.stock === 'scar' ? 0.075 : 0.065;
  // 95/88 无托枪族：沿用真实布局的抛壳窗位置、提把和一体式枪托细节。
  const qbzBull = ['qbz95','qbb95','qbu88'].includes(weaponId);
  const qbzCarry = is95;
  const portZ = qbzBull ? zRear - recv * 0.56 : -0.03;
  // 机匣
  skin(receiver(weaponId,M,recvH), M.stock==='ak'?.52:bullpup?.46:.29,body);
  const railY = 0.03 + recvH / 2;
  const railParts = [];
  railParts.push(add(bgeo(0.024, 0.012, recv), metal, 0, railY + 0.006, (zRear + zFront) / 2));
  const cz = (zRear + zFront) / 2;
  // 默认开镜眼线取原照门/准星顶端高度（约高于可见导轨顶面 2.2cm），提把/顶置弹匣在分支内调整。
  const railEyeZ = zRear + 0.13;
  const frontLift = topMag ? 0.05 : 0;
  info.railSight = new THREE.Vector3(0, railY + 0.038 + frontLift, railEyeZ);
  let boltGroup = null;
  if (!low) {
    if (!qbzCarry) for (let i = 0; i < Math.floor(recv / 0.02); i++) railParts.push(add(bgeo(0.026, 0.004, 0.008), metal, 0, railY + 0.014, zRear - 0.01 - i * 0.02));
    // 抛壳窗：外框 + 深色内衬 + 半开的挡板
    add(bgeo(0.004, 0.03, 0.068), metal, 0.0265, 0.035, portZ);
    add(bgeo(0.002, 0.022, 0.056), dark, 0.0286, 0.035, portZ);
    add(bgeo(0.002, 0.02, 0.05), steel, 0.0305, 0.033, portZ, 0, 0, 0.12);
    // 上下机匣分界缝
    add(bgeo(0.054, 0.003, recv * 0.94), dark, 0, 0.002, cz);
    // 冲压机匣侧面的加强凹槽
    for (const sx of [-1, 1]) add(bgeo(0.002, 0.016, recv * 0.5), dark, sx * 0.0268, 0.042, cz);
    // 快慢机拨杆 + 销轴
    add(cgeo(0.004, 0.004, 0.006, 10), steel, 0.027, 0.005, zRear - 0.055, 0, 0, Math.PI / 2);
    add(bgeo(0.003, 0.018, 0.005), steel, 0.028, 0.014, zRear - 0.055, 0, 0, 0.4);
    // 机匣销钉
    for (const zz of [zRear - 0.03, zRear - recv * 0.72]) for (const sx of [-1, 1]) add(cgeo(0.0035, 0.0035, 0.004, 8), steel, sx * 0.0265, 0.012, zz, 0, 0, Math.PI / 2);
    // 弹匣井喇叭口
    add(bgeo(0.058, 0.014, 0.02), metal, 0, -0.028, bullpup ? 0.12 : -0.03);
    // 拉机柄：柄体 + 横向圆柱柄头，整组后移实现枪栓往复（95 族位于提把内，见下方提把分支）。
    // 枪栓装在枪身右侧（正 X）并外凸；栓动狙击枪由下方大栓柄驱动同一组。
    if (!qbzCarry) {
      boltGroup = new THREE.Group();
      boltGroup.name = 'bolt-charging-group';
      boltGroup.position.set(0, 0.045, zRear - 0.04);
      root.add(boltGroup);
      if (!(def.type==='sniper' && def.fire==='bolt')) {
        add(bgeo(0.022, 0.012, 0.04), steel, 0.03, 0, 0, 0, 0, 0, boltGroup);
        add(cgeo(0.007, 0.007, 0.026, 10), steel, 0.044, 0, 0, 0, Math.PI / 2, 0, boltGroup);
      }
      info.charging = boltGroup;
      info.chargingX = def.type==='sniper' && def.fire==='bolt' ? 0.05 : 0.032;
      info.chargingTravel = 0.055;
    }
    // 后部背带环
    add(cgeo(0.006, 0.006, 0.004, 8), steel, -0.028, 0.02, zRear - 0.01, 0, 0, Math.PI / 2);
  }
  // 护木
  const hz0 = zFront, hz1 = zFront - hand;
  const handH = M.color === 'wood' ? 0.05 : 0.06;
  const tube=M.mag==='tube'||M.mag==='twin',round=M.color==='wood'||tube||M.stock==='mp5';
  const floor=.03-handH/2,crest=.03+handH/2;
  const customFore=sculptFore(weaponId,hz1,hz0,paint);
  if(!customFore)skin([[hz1-.002,floor+.006,crest-.005,.022],[hz1+.009,floor,crest,.028],
    [hz1+hand*.36,floor-(tube?.009:0),crest,.028],[hz0-.012,floor,crest,.028],
    [hz0+.006,floor+.003,crest-.002,.026]],round?.85:qbzBull?.64:.39,furn,'x1-fore');
  if (!low && !customFore) {
    if (qbzBull) {
      // 95 族圆角护木：用多边形护木套筒取代方盒轮廓，再叠加防滑棱/长槽。
      add(cgeo(0.032, 0.032, hand, 14), furn, 0, 0.031, (hz0 + hz1) / 2);
      add(bgeo(0.06, 0.012, hand * 0.82), furn, 0, 0.058, (hz0 + hz1) / 2);
      if (weaponId === 'qbu88') {
        // 88 式护木沿枪管方向开长槽，并在靠机匣处留圆形背带座。
        for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) add(bgeo(0.0022, 0.007, hand * 0.78), dark, sx * 0.0326, 0.014 + i * 0.014, (hz0 + hz1) / 2);
      } else {
        for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) add(bgeo(0.0022, 0.038, 0.0045), furn, sx * 0.0326, 0.03, hz0 - 0.02 - i * (hand / 8));
      }
    } else if (M.color !== 'wood') {
      for (let i = 0; i < 4; i++) add(bgeo(0.058, 0.006, 0.03), metal, 0, 0.03 + (i % 2 ? -0.012 : 0.012), hz0 - 0.03 - i * (hand / 4.5));
      // M-LOK 槽：两侧与底部各开一组，用深色内衬表现
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) add(bgeo(0.002, 0.01, 0.026), dark, sx * 0.0285, 0.024, hz0 - 0.035 - i * (hand / 5));
      for (let i = 0; i < 3; i++) add(bgeo(0.022, 0.002, 0.024), dark, 0, 0.002, hz0 - 0.045 - i * (hand / 4));
    } else {
      // 木质护木：上下护木之间的接缝与散热缝
      for (let i = 0; i < 4; i++) add(bgeo(0.058, 0.002, 0.006), mat('rubber'), 0, 0.012, hz0 - 0.035 - i * (hand / 5));
    }
    // 护木端帽 + 前端 QD 背带孔
    add(bgeo(0.06, handH + 0.008, 0.014), metal, 0, 0.03, hz1 + 0.007);
    add(cgeo(0.0055, 0.0055, 0.005, 10), steel, -0.03, 0.018, hz1 + 0.02, 0, 0, Math.PI / 2);
    // 护木底部导轨
    add(bgeo(0.026, 0.008, hand * 0.8), metal, 0, 0.03 - handH / 2 - 0.004, (hz0 + hz1) / 2);
  }
  if (!customFore && M.color !== 'wood' && !qbzBull) add(bgeo(0.022, 0.01, hand), metal, 0, 0.03 + handH / 2 + 0.005, (hz0 + hz1) / 2);
  if (weaponId === 'qbz191') {
    // 191 护木顶导轨：与机匣顶共用 railY、metal 方齿与 0.02 齿距，从 hz0 连续排到护木前端，
    // 与机匣段严丝合缝，两段外观一致。
    const bed = add(bgeo(0.024, 0.012, hand), metal, 0, railY + 0.006, (hz0 + hz1) / 2);
    railParts.push(bed);
    if (!low) {
      for (let i = 0; i < Math.floor(hand / 0.02); i++) {
        const zz = hz0 - 0.01 - i * 0.02;
        if (zz < hz1 + 0.01) break;
        railParts.push(add(bgeo(0.026, 0.004, 0.008), metal, 0, railY + 0.014, zz));
      }
    }
  }
  info.leftHand.set(0, -0.005, hz0 - hand * 0.55);
  if(weaponId==='m870'||weaponId==='benelli')info.leftHand.set(-.009,-.026,hz0-hand*.49);
  if(weaponId==='m249')info.leftHand.set(-.012,-.029,hz0-hand*.5);
  if(weaponId==='aug'&&!att.under)info.leftHand.set(0,-.045,hz0-hand*.55);
  if(weaponId==='mp7'&&!att.under)info.leftHand.set(0,-.045,-.2);
  if(weaponId==='p90')info.leftHand.set(-.008,-.035,-.223);
  if(weaponId==='pkm')info.leftHand.set(-.008,-.017,hz0-hand*.45);
  if (weaponId === 'qbu88') {
    // 88 式护木靠机匣处的圆形背带座：外圈凸缘 + 深色内凹。
    const ringZ = hz0 - 0.035;
    add(new THREE.TorusGeometry(0.017, 0.0045, 8, 20), metal, -0.0335, 0.048, ringZ, 0, -Math.PI / 2, 0);
    add(new THREE.CircleGeometry(0.013, 20), dark, -0.032, 0.048, ringZ, 0, -Math.PI / 2, 0);
  }
  if (weaponId === 'qbb95' && !parts.under) {
    // 95 班机的一体式脚架，按图展开：两腿向下、略向外撇，带脚掌。
    const pz = hz1 + 0.06;
    add(bgeo(0.038, 0.022, 0.05), dark, 0, -0.012, pz);
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Vector3(sx * 0.018, -0.022, pz);
      const foot = new THREE.Vector3(sx * 0.085, -0.27, pz + 0.015);
      const dir = foot.clone().sub(pivot), len = dir.length();
      const leg = add(cgeo(0.0055, 0.0055, len, 8), metal, (pivot.x + foot.x) / 2, (pivot.y + foot.y) / 2, (pivot.z + foot.z) / 2);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
      add(bgeo(0.022, 0.012, 0.04), dark, sx * 0.018, -0.02, pz);
      add(bgeo(0.028, 0.008, 0.028), steel, foot.x, foot.y, foot.z);
    }
  }
  // 用家族轮廓区分握持、通风罩、供弹和肩托。饰件只进渲染图层。
  if ((def.type==='lmg' && weaponId!=='qbb95') || ['m82','m200'].includes(weaponId)) {
    add(bgeo(.068,.057,recv*.55),furn,0,.033,cz-.022);
    for (const side of [-1,1]) {
      add(cgeo(.009,.008,.21,10),metal,side*.031,-.018,hz1+.075,-.13,side*.08);
      det(bgeo(.024,.012,.038),dark,side*.039,-.027,hz1+.16);
    }
    if(def.type==='lmg') {
      add(bgeo(.082,.047,.085),dark,-.018,.024,zFront+.052);
      for(let j=0;j<6;j++)det(cgeo(.006,.006,.064,8),mat('brass'),-.043-.006*j,.045-.011*j,zFront+.06);
    }
  }
  if (M.stock==='ak' || weaponId==='ak74' || weaponId==='bison') {
    add(cgeo(.019,.019,recv*.83,12),metal,0,.05,cz);
    add(cgeo(.011,.011,hand*.84,12),dark,0,.063,hz0-hand*.47);
  }
  if (['mp5','m14','m590'].includes(weaponId)) {
    add(cgeo(.035,.032,hand*.96,SEG),furn,0,.03,(hz0+hz1)*.5);
    for(let i=1;i<=9;i++)det(cgeo(.037,.037,.006,SEG),dark,0,.03,hz0-hand*i/10);
  }
  if (weaponId==='vector') {
    shell('vector-lower',[[-.18,.024],[-.014,.021],[-.018,-.028],[-.051,-.099],[-.117,-.098],[-.14,-.066],[-.164,-.031]],.058,furn);
    shell('vector-well',[[-.131,-.065],[-.072,-.07],[-.068,-.112],[-.124,-.112]],.048,dark);
  }
  if(weaponId==='mp7'&&!att.under){
    shell('folding-grip',[[-.226,.009],[-.184,.009],[-.186,-.014],[-.177,-.081],[-.209,-.084],[-.218,-.025]],.03,furn);
  }
  if(weaponId==='aug'&&!att.under){
    const pivot=hz0-hand*.55;
    const grip=shell('aug-grip',[[-.021,.025],[.019,.025],[.027,-.081],[.02,-.096],[-.016,-.095],[-.022,-.076]],.033,furn);
    grip.position.z=pivot;
  }
  if(weaponId==='aug'||weaponId==='tar21'){
    const tip=weaponId==='aug'?-.139:-.177;
    shell('guard-loop',[[tip,.012],[tip+.024,.012],[tip+.038,-.049],[-.06,-.076],[-.019,-.076],[-.017,-.09],[-.066,-.09],[tip+.018,-.063]],.025,furn);
  }
  if (weaponId==='ksg') {
    for(const side of [-1,1]) add(bgeo(.011,.056,recv*.82),furn,side*.027,.012,cz-.022);
    add(bgeo(.025,.018,.153),furn,0,-.084,-.062,-.25);
    add(bgeo(.024,.098,.028),furn,0,-.041,-.133,.06);
  }
  if (M.mag==='twin') for (const s of [-1,1]) add(cgeo(.017,.017,hand+barrel*.85),dark,.018*s,-.005,hz0-(hand+barrel*.85)/2);
  if (def.type==='sniper' && def.fire==='bolt') {
    const parent=boltGroup||root;
    const by=boltGroup ? .035-boltGroup.position.y : .035;
    const bz=boltGroup ? -boltGroup.position.z : 0;
    if (weaponId==='awp') {
      // AWP 下弯栓柄与黑色椭圆栓球，保留在枪身右侧（正 X）随拉栓后移。
      const hzz = bz - 0.042;
      add(cgeo(.0078,.0078,.028,10),steel,.036,by+.001,hzz,0,Math.PI/2,0,parent);
      const a=new THREE.Vector3(.046,by+.001,hzz), b=new THREE.Vector3(.066,by-.016,hzz+.012);
      const dir=b.clone().sub(a), len=dir.length();
      const arm=add(cgeo(.0062,.0062,len,10),steel,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,0,0,0,parent);
      arm.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),dir.normalize());
      add(cgeo(.0088,.0088,.006,12),dark,b.x-.004,b.y+.002,b.z-.004,0,Math.PI/2,0,parent);
      const knob=add(new THREE.SphereGeometry(.0155,12,9),mat('rubber'),b.x+.002,b.y-.004,b.z+.003,0,0,0,parent);
      knob.scale.set(1,.86,1.22);
    } else {
      add(cgeo(.009,.009,.058,10),steel,.044,by,bz,0,Math.PI/2,0,parent);
      add(new THREE.SphereGeometry(.016,10,7),steel,.074,by,bz,0,0,0,parent);
    }
  }
  if (!low) {
    const cuts=def.type==='smg'?5:def.type==='lmg'?10:7;
    for(const sign of [-1,1])for(let i=0;i<cuts;i++){
      // Seat the inlays on the actual flat rather than the old generic radius.
      const span=hand+.009;
      let x=.0286,z=hz0-hand*(i+.5)/cuts,angle=0,length=hand/(cuts*1.6);
      if(weaponId==='aug'){
        const t=.1+.136*i;
        x=.021+Math.min(1,Math.max(0,(t-.44)/.31))*.005;
        if(t>.44&&t<.75)angle=Math.atan2(.005,.31*span);
        z=hz1-.003+span*t;length=span*.079;
      }else if(weaponId==='ak'){
        x=.021;z=hz1-.003+span*(.19+i*.096);length=span*.061;
      }
      det(bgeo(.003,.005,length),mat('rubber'),sign*x,.048,z,0,sign*angle,0);
    }
  }
  // 枪管
  const bz0 = hz1, bz1 = hz1 - barrel;
  let muzzleZ = bz1;
  if (weaponId === 'awp') {
    // AWP 自由浮动重枪管：机匣前轴承座、粗枪管段、前段阶梯收细；没有导气管。
    add(cgeo(0.0185, 0.0185, 0.056, SEG), metal, 0, 0.035, bz0 - 0.016);
    add(cgeo(0.0138, 0.0142, barrel * 0.46 + 0.035, SEG), metal, 0, 0.035, bz0 - (barrel * 0.46) / 2 - 0.012);
    add(cgeo(0.0118, 0.0108, barrel * 0.58 + 0.03, SEG), metal, 0, 0.035, bz0 - barrel * 0.46 - (barrel * 0.58) / 2 + 0.022);
    if (!low) {
      // 枪管根部环形台阶与纵向铣槽
      det(cgeo(0.0146, 0.0146, 0.012, SEG), dark, 0, 0.035, bz0 - barrel * 0.46 + 0.004);
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        det(bgeo(0.0022, 0.0022, barrel * 0.34), dark, Math.cos(a) * 0.0132, 0.035 + Math.sin(a) * 0.0132, bz0 - barrel * 0.25);
      }
    }
  } else {
    add(cgeo(0.0095, 0.0095, barrel + 0.05, SEG), mat('gunMetal'), 0, 0.035, (bz0 + bz1) / 2 + 0.025);
    if (!low) {
      // 枪管螺母 + 导气箍 + 前段加粗枪管
      add(cgeo(0.0135, 0.0135, 0.018, SEG), metal, 0, 0.035, bz0 - 0.008);
      if (barrel > 0.18) {
        add(bgeo(0.026, 0.026, 0.026), metal, 0, 0.052, bz0 - barrel * 0.36);
        add(cgeo(0.0042, 0.0042, hand * 0.16, 8), steel, 0, 0.066, bz0 - barrel * 0.22);
        add(cgeo(0.0115, 0.0115, barrel * 0.3, SEG), metal, 0, 0.035, bz1 + barrel * 0.2);
      }
    }
  }
  if (M.mag === 'tube') add(cgeo(0.015, 0.015, hand + barrel * 0.7), metal, 0, 0.005, hz0 - (hand + barrel * 0.7) / 2);
  if (M.stock === 'ak' && M.color === 'wood') add(cgeo(0.012, 0.012, hand * 0.9), metal, 0, 0.07, (hz0 + hz1) / 2); // 导气管
  // 枪口
  const mz = att.muzzle;
  if (M.integralSupp) {
    // 一体式消音器（QCW-05）：粗大的管状消音器
    add(cgeo(0.024, 0.026, 0.21, SEG), mat('gunPoly'), 0, 0.035, muzzleZ - 0.105);
    add(cgeo(0.026, 0.026, 0.012, SEG), metal, 0, 0.035, muzzleZ - 0.01);
    for (let i = 0; i < 4; i++) det(cgeo(0.0245, 0.0245, 0.004, SEG), dark, 0, 0.035, muzzleZ - 0.045 - i * 0.04);
    det(cgeo(0.021, 0.021, 0.006, SEG), dark, 0, 0.035, muzzleZ - 0.212);
    muzzleZ -= 0.21;
  } else if (parts.muzzle?.kind && parts.muzzle.kind !== 'legacy' || parts.kit?.blocks.includes('muzzle')) {
    // 替换原装端帽，实际前沿及锚点在 dressGun 中一并更新。
    muzzleZ = bz1;
  } else if (mz === 'suppressor') {
    add(cgeo(0.022, 0.022, 0.19, SEG), mat('gunPoly'), 0, 0.035, muzzleZ - 0.095);
    for (let i = 0; i < 3; i++) det(cgeo(0.0225, 0.0225, 0.004, SEG), dark, 0, 0.035, muzzleZ - 0.04 - i * 0.05);
    muzzleZ -= 0.19;
  } else if (mz === 'comp') {
    add(bgeo(0.03, 0.03, 0.06), metal, 0, 0.035, muzzleZ - 0.03);
    for (let i = 0; i < 2; i++) { det(cgeo(0.007, 0.007, 0.002, 10), dark, 0.0155, 0.035, muzzleZ - 0.018 - i * 0.02, 0, 0, Math.PI / 2); det(cgeo(0.007, 0.007, 0.002, 10), dark, -0.0155, 0.035, muzzleZ - 0.018 - i * 0.02, 0, 0, Math.PI / 2); }
    muzzleZ -= 0.06;
  } else if (mz === 'brake') {
    add(cgeo(0.017, 0.017, 0.06, SEG), metal, 0, 0.035, muzzleZ - 0.03);
    add(bgeo(0.04, 0.008, 0.02), metal, 0, 0.035, muzzleZ - 0.03);
    for (let i = 0; i < 3; i++) det(bgeo(0.004, 0.012, 0.008), dark, 0.019, 0.035, muzzleZ - 0.014 - i * 0.016);
    muzzleZ -= 0.06;
  } else if (mz === 'flash') {
    add(cgeo(0.014, 0.018, 0.07, SEG), metal, 0, 0.035, muzzleZ - 0.035);
    for (let i = 0; i < 4; i++) det(bgeo(0.003, 0.008, 0.014), dark, 0.017 - i * 0.0008, 0.035, muzzleZ - 0.018 - i * 0.013, 0, 0.5, 0);
    muzzleZ -= 0.07;
  } else if (qbzBull) {
    // 95 族原装鸟笼消焰器：纵向开槽和加强底环。
    add(cgeo(0.0145, 0.0145, 0.078, SEG), metal, 0, 0.035, muzzleZ - 0.039);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) det(bgeo(0.004, 0.01, 0.012), dark, sx * 0.0125, 0.035, muzzleZ - 0.022 - i * 0.02);
    det(cgeo(0.0125, 0.0125, 0.002, SEG), dark, 0, 0.035, muzzleZ - 0.079);
    muzzleZ -= 0.08;
  } else if (weaponId === 'awp') {
    // AWP 原装双室制退器：粗端帽、两侧泄气口和前端内凹膛口。
    add(cgeo(0.0155, 0.0168, 0.072, SEG), dark, 0, 0.035, muzzleZ - 0.036);
    add(cgeo(0.0188, 0.0188, 0.02, SEG), metal, 0, 0.035, muzzleZ - 0.012);
    add(cgeo(0.0182, 0.0182, 0.01, SEG), metal, 0, 0.035, muzzleZ - 0.063);
    for (const sx of [-1, 1]) for (let i = 0; i < 2; i++)
      det(bgeo(0.004, 0.009, 0.016), dark, sx * 0.0162, 0.035, muzzleZ - 0.032 - i * 0.024);
    if (!low) for (let i = 0; i < 2; i++)
      det(cgeo(0.0173, 0.0173, 0.003, SEG, true), steel, 0, 0.035, muzzleZ - 0.021 - i * 0.024);
    add(new THREE.CircleGeometry(0.0105, 16), mat('lensDark'), 0, 0.035, muzzleZ - 0.0725, 0, Math.PI, 0);
    muzzleZ -= 0.072;
  } else {
    add(cgeo(0.013, 0.013, 0.04, SEG), metal, 0, 0.035, muzzleZ - 0.02);
    det(cgeo(0.0125, 0.0125, 0.003, SEG), steel, 0, 0.035, muzzleZ - 0.038);
    muzzleZ -= 0.04;
  }
  info.muzzle.position.set(0, 0.035, muzzleZ);
  // 机械瞄具
  const optic = att.optic;
  const opticLift = (topMag ? 0.05 : 0) + (qbzCarry && optic ? 0.052 : 0); // P90 顶匣 / 95 提把顶梁把瞄具整体抬高
  const sightY = railY + 0.035 + opticLift;
  if (!optic && !qbzCarry) {
    const ironStart = root.children.length;
    const fy = railY + 0.006 + opticLift, py = railY + 0.02 + opticLift;
    add(bgeo(0.02, 0.012, 0.012), metal, 0, fy, hz1 + 0.02);                 // 准星座
    add(bgeo(0.004, 0.035, 0.006), steel, 0, py, hz1 + 0.02);                // 准星柱
    det(bgeo(0.0035, 0.03, 0.004), metal, -0.014, py + 0.004, hz1 + 0.02);   // 准星护翼
    det(bgeo(0.0035, 0.03, 0.004), metal, 0.014, py + 0.004, hz1 + 0.02);
    add(bgeo(0.022, 0.022, 0.016), metal, 0, py, zRear - 0.02);              // 后照门座
    det(bgeo(0.014, 0.005, 0.006), metal, 0, py + 0.014, zRear - 0.02);      // 照门横梁
    det(bgeo(0.003, 0.006, 0.003), dark, 0, py + 0.018, zRear - 0.02);       // 缺口
    info.ironParts.push(...root.children.slice(ironStart));
    info.railSight.set(0, py + 0.018, railEyeZ);
  }
  // 提把：95 式 / 95 班机的标志性造型
  const oz = zRear - recv * 0.45;
  if (M.carry) {
    // 95/QBB 是机匣上方的镂空提把，准星座在护木前端；其余无托枪沿用原提把。
    const cy = railY + (qbzCarry ? 0.05 : 0.032);
    const cf = qbzCarry ? zFront + 0.012 : hz1 + 0.02;
    const cb = qbzCarry ? zRear - recv * 0.08 : zFront + recv * 0.3;
    const qbzFrontZ = hz1 + 0.025;
    const qbzPostTop = cy + 0.018;
    if (qbzCarry) {
      // 95 前端准星座：高基座、两侧护耳和准星柱。
      const frontIron = root.children.length;
      const baseTop = 0.047, postH = qbzPostTop - baseTop;
      add(bgeo(0.024, 0.03, 0.028), metal, 0, 0.032, qbzFrontZ);
      add(bgeo(0.012, postH, 0.016), metal, 0, (qbzPostTop + baseTop) / 2, qbzFrontZ);
      for (const sx of [-1, 1]) add(bgeo(0.005, postH, 0.022), metal, sx * 0.013, (qbzPostTop + baseTop) / 2, qbzFrontZ);
      add(bgeo(0.004, 0.012, 0.006), steel, 0, qbzPostTop - 0.006, qbzFrontZ);
      info.ironParts.push(...root.children.slice(frontIron));
    }
    if (qbzCarry) {
      // 95/QBB：提把始终保留；装瞄具时底座落在提把顶梁上方。
      const postH = cy - railY + 0.012;
      add(bgeo(0.022, 0.014, cb - cf), metal, 0, cy, (cf + cb) / 2).name='95-bridge';
      add(bgeo(0.014, postH, 0.018), metal, 0, railY + (cy - railY) / 2, cf - 0.006, 0.35);
      add(bgeo(0.016, postH, 0.02), metal, 0, railY + (cy - railY) / 2, cb);
      // 提把内拉机柄：机匣顶面伸入提把镂空的钩形柄片与转轴销，随枪栓一起前后滑动。
      const chZ = cf + (cb - cf) * 0.22;
      const chg = new THREE.Group();
      chg.name = '95-charging-group';
      chg.position.set(0, railY + 0.0125, chZ);
      root.add(chg);
      info.charging = chg;
      info.chargingX = 0;
      info.chargingTravel = 0.062;
      add(bgeo(0.016, 0.006, 0.044), metal, 0, -0.0005, 0, 0, 0, 0, chg);
      shell('95-charging', [[-0.014,0],[-0.018,0.006],[-0.019,0.012],[-0.016,0.017],[-0.010,0.020],[-0.004,0.019],[-0.002,0.015],[0.002,0.011],[0.010,0.008],[0.014,0.004],[0.013,0]], .008, steel, chg);
      add(cgeo(0.0034, 0.0034, 0.012, 10), steel, 0, 0.0055, -0.001, 0, Math.PI / 2, 0, chg);
      det(cgeo(0.0018, 0.0018, 0.0126, 8), dark, 0, 0.0055, -0.001, 0, Math.PI / 2, 0, chg);
      if (!optic) {
        const rearIron = root.children.length;
        add(bgeo(0.022, 0.012, 0.02), metal, 0, cy + 0.012, cb - 0.012);
        det(bgeo(0.006, 0.005, 0.008), dark, 0, cy + 0.016, cb - 0.012);
        info.ironParts.push(...root.children.slice(rearIron));
        info.railSight.set(0, qbzPostTop, zRear + 0.12);
      } else {
        // 提把顶梁上的短导轨。
        add(bgeo(0.026, 0.007, 0.13), metal, 0, cy + 0.0105, oz);
        for (let i = 0; i < 6; i++) det(bgeo(0.028, 0.003, 0.012), metal, 0, cy + 0.0155, oz + 0.0525 - i * 0.021);
        info.railSight.set(0, cy + 0.028, railEyeZ);
      }
    } else if (optic) {
      // 其余无托枪装瞄具时提把让位，只保留两侧矮安装座。
      add(bgeo(0.007, 0.016, cb - cf), metal, -0.026, railY + 0.012, (cf + cb) / 2);
      add(bgeo(0.007, 0.016, cb - cf), metal, 0.026, railY + 0.012, (cf + cb) / 2);
      add(bgeo(0.024, 0.018, 0.014), metal, 0, railY + 0.016, zRear - 0.025);
    } else {
      add(bgeo(0.017, 0.014, cb - cf), metal, 0, cy, (cf + cb) / 2);
      add(bgeo(0.013, 0.045, 0.016), metal, 0, railY + 0.022, cf - 0.03);      // 前支柱
      add(bgeo(0.022, 0.032, 0.016), metal, 0, railY + 0.018, cb + 0.02);      // 后支柱
      const frontIron = root.children.length;
      add(bgeo(0.026, 0.018, 0.02), metal, 0, cy + 0.014, cf - 0.03);          // 前准星护圈
      add(bgeo(0.004, 0.022, 0.006), metal, 0, cy + 0.022, cf - 0.03);         // 准星
      add(bgeo(0.024, 0.02, 0.014), metal, 0, railY + 0.04, zRear - 0.025);    // 后照门
      info.ironParts.push(...root.children.slice(frontIron));
      info.railSight.set(0, cy + 0.013, zRear + 0.12);
    }
  }
  // 瞄具
  info.optic = optic || 'iron';
  if (!optic) info.sight.copy(info.railSight);
  const opticStart = root.children.length;
  if (optic === 'reddot'||optic==='holo') {
    reflex(optic,sightY+.002,oz-.016);
  } else if (optic === 'acog' || optic === 'thermal') {
    add(bgeo(0.03, 0.02, 0.05), metal, 0, railY + 0.02 + opticLift, oz);
    add(cgeo(0.019, 0.019, 0.12, SEG), metal, 0, sightY + 0.005, oz);
    add(cgeo(0.024, 0.019, 0.03, SEG), metal, 0, sightY + 0.005, oz - 0.07);
    add(cgeo(0.022, 0.019, 0.025, SEG), metal, 0, sightY + 0.005, oz + 0.065);
    if (optic === 'thermal') {
      add(bgeo(0.03, 0.03, 0.05), mat('gunPoly'), 0.025, sightY + 0.005, oz + 0.02);
      det(bgeo(0.016, 0.014, 0.02), mat('gunPoly'), -0.026, sightY + 0.008, oz + 0.015);
    }
    // 镜筒防滑纹 + 顶部/侧面调节旋钮 + 镜片镀膜圈
    for (let i = 0; i < 3; i++) det(cgeo(0.0202, 0.0202, 0.004, SEG), dark, 0, sightY + 0.005, oz + 0.03 - i * 0.02);
    det(cgeo(0.007, 0.007, 0.01, 12), steel, 0, sightY + 0.028, oz + 0.005, Math.PI / 2);
    det(cgeo(0.006, 0.006, 0.01, 12), steel, 0.024, sightY + 0.005, oz + 0.005, 0, 0, Math.PI / 2);
    det(new THREE.RingGeometry(0.0195, 0.0215, SEG), steel, 0, sightY + 0.005, oz - 0.0865);
    add(new THREE.CircleGeometry(0.02, SEG), mat('lensDark'), 0, sightY + 0.005, oz - 0.086);
    if(!low){
      const y=sightY+.005;
      det(new THREE.RingGeometry(.0177,.0224,36),dark,0,y,oz+.078);
      info.eyepiece=add(new THREE.CircleGeometry(.0178,36),mat('lensDark'),0,y,oz+.0778);
    }
    info.sight.set(0, sightY + 0.005, oz + 0.14);
  } else if (optic === 'sniper') {
    const sy = sightY + 0.018;
    const factory = weaponId === 'awp' && !parts.optic;
    const K = factory ? 1.1 : 0.94;
    const r = v => +(v * K).toFixed(4);
    const so = low ? 16 : machined ? 64 : 32;
    const rubber = mat('rubber');
    const scopeM = factory ? dark : metal;
    const baseY = railY + opticLift;
    // 一体式双镜环底座：底部咬住导轨，上方托住镜筒，带横向锁紧螺母
    add(bgeo(0.03, 0.014, 0.15), metal, 0, baseY + 0.012, oz);
    for (const s of [-1, 1]) {
      const zz = oz + s * 0.06;
      add(bgeo(0.02, 0.02, 0.016), metal, 0, baseY + 0.028, zz);
      add(cgeo(r(0.0192), r(0.0192), 0.012, so), dark, 0, sy, zz);
      det(bgeo(0.008, 0.003, 0.014), steel, 0, sy + r(0.0192), zz);
      det(cgeo(0.0055, 0.0055, 0.006, 6), steel, 0.017, baseY + 0.018, zz, 0, 0, Math.PI / 2);
      det(cgeo(0.0055, 0.0055, 0.006, 6), steel, -0.017, baseY + 0.018, zz, 0, 0, Math.PI / 2);
    }
    // 主镜筒
    add(cgeo(r(0.0158), r(0.0158), 0.23, so), scopeM, 0, sy, oz);
    // 物镜：收腰过渡 → 喇叭形物镜罩 → 遮光筒，前端收一圈细倒角
    add(cgeo(r(0.0215), r(0.0158), 0.022, so), scopeM, 0, sy, oz - 0.125);
    add(cgeo(r(0.0292), r(0.0215), 0.06, so), scopeM, 0, sy, oz - 0.165);
    add(cgeo(r(0.03), r(0.03), 0.026, so), dark, 0, sy, oz - 0.207);
    det(cgeo(r(0.0306), r(0.0306), 0.0028, so, true), metal, 0, sy, oz - 0.197);
    det(cgeo(r(0.0306), r(0.0306), 0.0028, so, true), steel, 0, sy, oz - 0.2135);
    det(new THREE.RingGeometry(r(0.0262), r(0.0298), so), dark, 0, sy, oz - 0.2205, 0, Math.PI, 0);
    add(new THREE.CircleGeometry(r(0.0262), so), mat('lensDark'), 0, sy, oz - 0.2204, 0, Math.PI, 0);
    add(new THREE.CircleGeometry(r(0.024), so), mat('lens'), 0, sy, oz - 0.2208, 0, Math.PI, 0);
    // 后段：变倍环、目镜锥与带防滑纹的橡胶眼罩
    det(cgeo(r(0.0194), r(0.0194), 0.026, so), dark, 0, sy, oz + 0.105);
    if(machined){
      det(knurl(r(.0206),.023,44),metal,0,sy,oz+.105);
      det(knurl(r(.0257),.011,64),rubber,0,sy,oz+.1755);
      for(let i=-9;i<=9;i++){
        const a=i*.133,len=i%3===0?.005:.002;
        det(bgeo(.00065,.00055,len),i===0?mat('yellowPaint'):steel,
          Math.sin(a)*r(.0233),sy+Math.cos(a)*r(.0233),oz+.161-len/2,0,0,-a);
      }
    } else for (let i = 0; i < 4; i++) det(cgeo(r(0.0201), r(0.0201), 0.0024, so, true), steel, 0, sy, oz + 0.094 + i * 0.007);
    add(cgeo(r(0.0232), r(0.0164), 0.044, so), scopeM, 0, sy, oz + 0.142);
    add(cgeo(r(0.0246), r(0.0246), 0.022, so, true), rubber, 0, sy, oz + 0.176);
    det(cgeo(r(0.0252), r(0.0252), 0.003, so, true), dark, 0, sy, oz + 0.169);
    det(cgeo(r(0.0252), r(0.0252), 0.003, so, true), dark, 0, sy, oz + 0.182);
    det(new THREE.RingGeometry(r(0.0196), r(0.0238), so), rubber, 0, sy, oz + 0.187);
    info.eyepiece=add(new THREE.CircleGeometry(r(.0196),so),mat('lensDark'),0,sy,oz+.1864);
    if(machined){
      det(new THREE.RingGeometry(r(.0195),r(.0201),so),metal,0,sy,oz+.1873);
      det(new THREE.RingGeometry(r(.0236),r(.0247),so),dark,0,sy,oz+.1873);
      det(new THREE.TorusGeometry(r(.0204),.00032,6,so),steel,0,sy,oz+.1872);
      det(knurl(r(.0119),.009,30),dark,0,sy+r(.0158)+.010,oz,Math.PI/2);
    }
    // 顶部高低旋钮、右侧风偏旋钮、左侧视差旋钮：底座 + 滚花旋帽 + 顶盖
    const tubeTop = sy + r(0.0158), tubeSide = r(0.0158);
    add(cgeo(r(0.0138), r(0.0138), 0.006, 16), scopeM, 0, tubeTop + 0.0005, oz, Math.PI / 2, 0, 0);
    add(cgeo(r(0.011), r(0.011), 0.018, 16), dark, 0, tubeTop + 0.0105, oz, Math.PI / 2, 0, 0);
    det(cgeo(r(0.0118), r(0.0118), 0.0024, 16, true), steel, 0, tubeTop + 0.005, oz, Math.PI / 2, 0, 0);
    det(cgeo(r(0.0118), r(0.0118), 0.0024, 16, true), steel, 0, tubeTop + 0.015, oz, Math.PI / 2, 0, 0);
    add(cgeo(r(0.0078), r(0.0078), 0.003, 14), steel, 0, tubeTop + 0.021, oz, Math.PI / 2, 0, 0);
    add(cgeo(r(0.0122), r(0.0122), 0.005, 16), scopeM, tubeSide + 0.0005, sy, oz, 0, Math.PI / 2, 0);
    add(cgeo(r(0.0102), r(0.0102), 0.015, 16), dark, tubeSide + 0.009, sy, oz, 0, Math.PI / 2, 0);
    det(cgeo(r(0.0109), r(0.0109), 0.0022, 16, true), steel, tubeSide + 0.0105, sy, oz, 0, Math.PI / 2, 0);
    add(cgeo(r(0.0072), r(0.0072), 0.0026, 14), steel, tubeSide + 0.0178, sy, oz, 0, Math.PI / 2, 0);
    add(cgeo(r(0.0104), r(0.0104), 0.004, 16), scopeM, -tubeSide - 0.0005, sy, oz + 0.012, 0, Math.PI / 2, 0);
    add(cgeo(r(0.0084), r(0.0084), 0.011, 16), dark, -tubeSide - 0.007, sy, oz + 0.012, 0, Math.PI / 2, 0);
    add(cgeo(r(0.0058), r(0.0058), 0.0024, 14), steel, -tubeSide - 0.0138, sy, oz + 0.012, 0, Math.PI / 2, 0);
    info.sight.set(0, sy, oz + 0.2);
  }
  info.opticParts = root.children.slice(opticStart);
  info.railParts = railParts;
  // 激光
  if (att.laser) {
    add(bgeo(0.022, 0.025, 0.06), mat('gunPoly'), 0.038, 0.03, hz1 + 0.05);
    addLaser(add, 0.038, 0.03, hz1 + 0.019);
  }
  // 下挂
  if (att.under === 'vgrip') add(bgeo(0.03, 0.09, 0.03), mat('gunPoly'), 0, -0.035, hz0 - hand * 0.55);
  else if (att.under === 'agrip') add(bgeo(0.03, 0.035, 0.08), mat('gunPoly'), 0, -0.01, hz0 - hand * 0.5, -0.4);
  if (att.under === 'vgrip' || att.under === 'agrip') info.leftHand.set(0, att.under === 'vgrip' ? -.046 : -.019, hz0 - hand * .55);
  // 握把
  const gripM = att.rear === 'rubber' ? mat('rubber') : furnBase === mat('gunWood') ? mat('gunPoly') : furnBase;
  if (M.grip === 'p90') {
    shell('p90-loop',[[-.235,.01],[-.188,.013],[-.185,-.04],[-.167,-.066],[-.141,-.075],[-.073,-.075],[-.054,-.061],[-.04,-.005],[-.009,.008],[-.021,-.063],[-.007,-.077],[.042,-.074],[.065,-.043],[.064,.022],[.112,.02],[.108,-.084],[.084,-.103],[-.155,-.103],[-.197,-.089],[-.224,-.06]],.045,gripM);
  } else if(weaponId==='mp7'){
    shell('grip-well',[[.001,.012],[.056,.012],[.064,-.09],[.06,-.102],[.012,-.102],[.008,-.064]],.037,gripM);
  } else if (M.grip === 'sniper') {
    // AWP 的握把与拇指孔枪托一体成型，由枪托轮廓负责；其余栓狙保留独立握把。
    if (!(weaponId === 'awp' && !att.stock)) {
      const gg = new THREE.Group(); gg.position.set(0, -0.035, bullpup ? -0.02 : 0.07); gg.rotation.x = 0.35; root.add(gg);
      add(bgeo(0.03, 0.09, 0.045), gripM, 0, 0, 0, 0, 0, 0, gg);
      if (!low) { for (let i = 0; i < 3; i++) add(bgeo(0.032, 0.006, 0.004), mat('rubber'), 0, -0.022 + i * 0.02, -0.024, 0, 0, 0, gg); add(bgeo(0.031, 0.008, 0.047), dark, 0, -0.046, 0, 0, 0, 0, gg); }
    }
  } else {
    const gz = bullpup ? -0.03 : 0.035, gr = bullpup ? 0.18 : 0.3;
    const gg = new THREE.Group(); gg.position.set(0, -0.04, gz); gg.rotation.x = gr; root.add(gg);
    add(bgeo(0.028, 0.095, 0.04), gripM, 0, 0, 0, 0, 0, 0, gg);
    if (!low) {
      for (let i = 0; i < 3; i++) add(bgeo(0.03, 0.006, 0.004), mat('rubber'), 0, -0.03 + i * 0.022, -0.021, 0, 0, 0, gg);
      add(bgeo(0.03, 0.008, 0.044), dark, 0, -0.048, 0, 0, 0, 0, gg);
    }
  }
  if (qbzBull) {
    // 95/88 扳机护圈只在握把前方围住扳机，不延伸到弹匣井。
    const guardLen = 0.11, guardZ = -0.065;
    for (const sx of [-1, 1]) {
      add(bgeo(0.004, 0.007, guardLen), furn, sx * 0.025, -0.052, guardZ);
      add(bgeo(0.004, 0.04, 0.012), furn, sx * 0.025, -0.032, guardZ - guardLen / 2);
    }
    add(bgeo(0.006, 0.006, guardLen), furn, 0, -0.052, guardZ);
  } else if (!(weaponId === 'awp' && !att.stock)) add(bgeo(0.006, 0.006, 0.07), metal, 0, -0.032, bullpup ? -0.055 : -0.005); // 扳机护圈
  det(bgeo(0.006, 0.022, 0.008), steel, 0, -0.026, bullpup ? -0.045 : 0.005, 0.28); // 扳机
  // 弹匣
  const magG = new THREE.Group();
  magG.position.set(0, topMag ? railY + 0.033 : -0.01, topMag ? -recv * 0.25 : (bullpup ? 0.14 : -0.035));
  root.add(magG);
  info.mag = magG;
  const ext = att.mag === 'ext' ? 1.45 : 1;
  const mm = mat('gunMetal');
  if(M.mag==='helical') {
    magG.position.set(0,-.025,zFront-.066);
    add(cgeo(.039,.039,.356,SEG),furn,0,0,0,0,0,0,magG);
    for(let i=-5;i<=5;i++)add(cgeo(.041,.041,.008,12),metal,0,0,i*.032,0,0,0,magG);
  } else if (parts.kit?.shape === 'doubleDrum') {
    for (const side of [-1,1]) add(cgeo(.053,.053,.091,16),furn,.055*side,-.088,0,0,0,0,magG);
    add(bgeo(.086,.066,.048),mm,0,-.045,0,0,0,0,magG);
  } else if (att.mag === 'drum') {
    add(cgeo(0.075, 0.075, 0.07, 20), mm, 0, -0.1, 0, 0, Math.PI / 2, 0, magG);
    add(bgeo(0.028, 0.06, 0.05), mm, 0, -0.03, 0, 0, 0, 0, magG);
  } else if (M.mag === 'top') {
    magG.position.y=railY+.014;
    shell('top-feed',[[-.195,-.013],[-.188,.012],[.173,.012],[.193,.004],[.195,-.014]],.046,mat('gunPoly'),magG);
    shell('feed-cap',[[.163,.014],[.189,.014],[.199,.007],[.199,-.015],[.163,-.015]],.05,dark,magG);
  } else if (weaponId==='mp7'||weaponId==='vector'){
    const compact=weaponId==='mp7',L=(compact?.158:.19)*ext;
    magG.position.set(0,-.006,compact?.029:-.103);magG.rotation.x=compact?-.083:-.065;
    shell('slim-feed',[[-.019,0],[.019,0],[.019,-L],[-.019,-L]],.025,mm,magG);
    shell('baseplate',[[-.022,-L+.009],[.022,-L+.009],[.022,-L-.004],[-.024,-L-.004]],.03,dark,magG);
    if(att.mag==='fast')add(bgeo(.025,L,.038),mm,.027,-L/2,0,0,0,0,magG);
  } else if (M.mag === 'straight' || M.mag === 'pistol_long') {
    const L = (M.mag === 'pistol_long' ? 0.15 : 0.17) * ext;
    const tilt = bullpup ? -0.06 : 0.12;
    add(bgeo(0.026, L, 0.065), M.color === 'tan' && M.mag === 'straight' ? mat('gunTan') : mm, 0, -L / 2, 0, tilt, 0, 0, magG);
    if (att.mag === 'fast') add(bgeo(0.026, L, 0.065), mm, 0.03, -L / 2, 0, tilt, 0, 0, magG);
    det(bgeo(0.03, 0.014, 0.07), dark, 0, -L + 0.004, 0, tilt, 0, 0, magG);              // 底板
    det(bgeo(0.004, L * 0.55, 0.018), steel, 0.0135, -L * 0.52, 0, tilt, 0, 0, magG);    // 侧面加强筋
    det(bgeo(0.004, 0.008, 0.02), dark, 0.0145, -L * 0.18, 0, tilt, 0, 0, magG);         // 观察孔
  } else if (M.mag==='curved'||M.mag==='curved_small') {
    const small=M.mag==='curved_small',angle=(small?.41:weaponId==='qbz95'?.5:.72)*Math.sqrt(ext);
    const len=(small?.158:.204)*ext,depth=small?.04:.062;
    const outline=arcOutline(len,depth,angle,low);
    const curved=shell('x1-arc',outline,.026,mm,magG);
    if(att.mag==='fast'){const spare=curved.clone();spare.position.x=.032;magG.add(spare);}
    const r=len/angle;
    add(bgeo(.031,.012,depth+.004),dark,0,.012-r*Math.sin(angle),r*(Math.cos(angle)-1),angle,0,0,magG);
    if(!low)for(const side of [-1,1])for(const offset of [-.22,.22]){
      const rib=shell('x1-flute',arcOutline(len*.83,.003,angle*.83,false),.0015,dark,magG);
      rib.position.set(side*.014,-.009,depth*offset-.003);rib.rotation.x=.07;
    }
  } else if (M.mag === 'drum') {
    // 95 班机的圆形弹鼓
    add(cgeo(0.085, 0.085, 0.065, 20), weaponId === 'qbb95' ? mat('gunPoly') : mat('gunGreen'), 0, -0.09, 0, 0, Math.PI / 2, 0, magG);
    add(cgeo(0.03, 0.03, 0.075, 16), mm, 0, -0.02, 0, 0, Math.PI / 2, 0, magG);
    if (weaponId === 'qbb95') for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      det(cgeo(0.006, 0.006, 0.07, 8), dark, 0, -0.09 + Math.sin(a) * 0.062, Math.cos(a) * 0.062, 0, Math.PI / 2, 0, magG);
    }
  } else if(weaponId==='m249'||weaponId==='pkm'){
    const saw=weaponId==='m249',width=saw?.091:.104;
    magG.position.z=zFront+.075;
    const outline=saw?[[-.068,.002],[.059,.002],[.066,-.096],[.05,-.129],[-.052,-.129],[-.068,-.11]]:
      [[-.075,.002],[.072,.002],[.072,-.126],[.059,-.141],[-.062,-.141],[-.075,-.12]];
    const box=shell('feed-case',outline,width,mat('gunGreen'),magG);box.position.x=saw?-.027:0;
    const rim=shell('feed-lip',[[-.076,.011],[.074,.011],[.074,-.009],[-.076,-.009]],width+.004,dark,magG);rim.position.x=box.position.x;
    info.caseGrip=new THREE.Vector3(box.position.x-width/2-.019,-.08,0);
  } else if (M.mag === 'belt') {
    // M249 弹链箱 + 供弹链
    add(bgeo(0.095, 0.11, 0.135), mat('gunGreen'), -0.05, -0.075, 0, 0, 0, 0, magG);
    add(bgeo(0.03, 0.02, 0.11), mm, 0.02, 0.03, 0, 0, 0, 0, magG);
    add(bgeo(0.02, 0.012, 0.1), mat('brass'), 0.01, 0.045, -0.02, 0.5, 0, 0, magG);
  } else if (M.mag === 'box') {
    add(bgeo(0.1, 0.11, 0.12), mat('gunGreen'), -0.03, -0.07, 0, 0, 0, 0, magG);
    add(bgeo(0.03, 0.02, 0.1), mm, 0.02, 0.03, 0, 0, 0, 0, magG);
  } else if (M.mag === 'box5' || M.mag === 'box10') {
    if (weaponId === 'qbu88') {
      // 88 式 10 发弯弹匣：短一些的弧形匣体、侧壁压筋与底板。
      const R = 0.35, maxA = 0.42, n = 9, stepH = R * maxA / n;
      for (let i = 0; i < n; i++) {
        const phi = maxA * (i + 0.5) / n;
        const y = -R * Math.sin(phi), z = -R * (1 - Math.cos(phi));
        add(bgeo(0.028, stepH * 1.6, 0.068), mm, 0, y, z, phi, 0, 0, magG);
        for (const sx of [-1, 1]) {
          if (i % 2 === 0) det(bgeo(0.002, stepH * 1.35, 0.007), dark, sx * 0.0144, y, z - 0.018, phi, 0, 0, magG);
          det(bgeo(0.002, 0.006, 0.062), dark, sx * 0.0144, y, z, phi, 0, 0, magG);
        }
      }
      add(bgeo(0.031, 0.012, 0.072), dark, 0, -R * Math.sin(maxA), -R * (1 - Math.cos(maxA)), maxA, 0, 0, magG);
    } else if (weaponId === 'awp') {
      // AWP 方形弹匣：加宽匣体、底板、侧面观察窗与竖向压筋。
      const L = 0.078 * ext;
      add(bgeo(0.034, L, 0.092), mm, 0, -L / 2, 0, 0, 0, 0, magG);
      add(bgeo(0.038, 0.009, 0.098), dark, 0, -L + 0.002, 0, 0, 0, 0, magG);
      add(bgeo(0.037, 0.008, 0.095), dark, 0, -0.004, 0, 0, 0, 0, magG);
      for (const sx of [-1, 1]) {
        det(bgeo(0.0022, L * 0.56, 0.005), dark, sx * 0.0176, -L * 0.48, 0.033, 0, 0, 0, magG);
        det(bgeo(0.0022, L * 0.56, 0.005), dark, sx * 0.0176, -L * 0.48, -0.033, 0, 0, 0, magG);
        for (let i = 0; i < 2; i++)
          det(bgeo(0.0022, 0.009, 0.018), steel, sx * 0.0178, -L * (0.30 + i * 0.28), 0.010, 0, 0, 0, magG);
      }
      if (att.mag === 'fast') add(bgeo(0.034, L, 0.092), mm, 0.038, -L / 2, 0, 0, 0, 0, magG);
    } else {
      const L = (M.mag === 'box10' ? 0.07 : 0.06) * ext;
      add(bgeo(0.03, L, 0.08), mm, 0, -L / 2, 0, 0, 0, 0, magG);
      if (att.mag === 'fast') add(bgeo(0.03, L, 0.08), mm, 0.035, -L / 2, 0, 0, 0, 0, magG);
    }
  } else if (M.mag === 'tube' || M.mag==='twin') {
    magG.position.set(0, -0.02, -0.03);
    add(bgeo(0.02, 0.012, 0.03), mat('brass'), 0, 0, 0, 0, 0, 0, magG);
  }
  // 枪托
  const st = att.stock || null;
  const sz = zRear;
  if (bullpup) {
    if(['aug','tar21','famas'].includes(weaponId)){
      const tail={
        aug:[[.055,-.01,.058,.024],[.091,-.014,.064,.027],[.169,-.014,.064,.027],[.222,-.04,.064,.027],[.232,-.04,.059,.027]],
        tar21:[[.055,-.014,.06,.027],[.116,-.02,.067,.03],[.194,-.025,.074,.032],[.232,-.049,.066,.03]],
        famas:[[.055,-.008,.06,.025],[.12,-.009,.061,.026],[.205,-.015,.063,.027],[.232,-.033,.061,.026]]
      }[weaponId];
      skin(tail,weaponId==='famas'?.37:.64,furn,'bull-tail');
      const [,bottom,top,width]=tail.at(-1);
      skin([[.226,bottom,top,width],[.238,bottom-.004,top+.001,width+.002],[.248,bottom,top-.004,width]],.45,mat('rubber'),'pad');
    }else if (weaponId === 'qbu88') {
      // 88 式拇指孔枪托：握把与后托之间留出大型通孔，弹匣夹在中间。
      add(bgeo(0.05, 0.075, 0.14), furn, 0, 0.025, sz + 0.17);             // 后托主体
      add(bgeo(0.054, 0.1, 0.02), mat('rubber'), 0, 0.012, sz + 0.24);      // 托底板
      add(bgeo(0.046, 0.018, 0.24), furn, 0, railY + 0.009, sz + 0.11);     // 上托桥
      add(bgeo(0.044, 0.016, 0.10), furn, 0, railY + 0.022, sz + 0.16);     // 贴腮垫
      add(bgeo(0.046, 0.02, 0.12), furn, 0, -0.024, sz - 0.02);             // 拇指孔下缘
      for (const sx of [-1, 1]) add(bgeo(0.004, 0.045, 0.014), furn, sx * 0.025, -0.028, sz + 0.105); // 拇指孔后缘
      for (let i = 0; i < 4; i++) det(bgeo(0.04, 0.005, 0.004), dark, 0, 0.004 + i * 0.017, sz + 0.251);
      for (const sx of [-1, 1]) det(bgeo(0.002, 0.018, 0.08), dark, sx * 0.0258, 0.032, sz + 0.17);
      det(cgeo(0.005, 0.005, 0.005, 8), steel, -0.027, 0.012, sz + 0.262, 0, 0, Math.PI / 2);
    } else {
      // 无托布局：机匣直接延伸成一体式枪托
      if (qbzCarry) {
        shell('95-shell',[[.07,.062],[.217,.062],[.235,.046],[.235,-.013],[.07,-.013]],.05,furn);
      } else add(bgeo(0.05, 0.075, 0.165), furn, 0, 0.025, sz + 0.0825);
      add(bgeo(0.054, 0.1, 0.02), mat('rubber'), 0, 0.012, sz + 0.17);
      add(bgeo(0.03, 0.014, 0.08), furn, 0, railY + 0.012, sz + 0.05); // 贴腮板
      if (qbzCarry) add(bgeo(0.032, 0.016, 0.085), furn, 0, railY + 0.014, sz - 0.005); // 提把后端到托腮的过渡
      if (qbzBull) {
        // 95：加高一体托腮、托底板防滑筋、侧面减重槽和托底背带环。
        add(bgeo(0.046, 0.034, 0.145), furn, 0, 0.0795, sz + 0.1025);
        add(bgeo(0.046, 0.034, 0.02), mat('rubber'), 0, 0.0795, sz + 0.17);
        for (let i = 0; i < 4; i++) det(bgeo(0.04, 0.005, 0.004), dark, 0, 0.004 + i * 0.017, sz + 0.181);
        for (const sx of [-1, 1]) det(bgeo(0.002, 0.014, 0.15), dark, sx * 0.0258, 0.034, sz + 0.1);
        det(bgeo(0.002, 0.01, 0.055), steel, -0.0265, 0.036, sz + 0.035);
        det(cgeo(0.006, 0.006, 0.004, 10), steel, -0.0268, 0.04, sz + 0.02, 0, Math.PI / 2, 0);
        det(cgeo(0.005, 0.005, 0.005, 8), steel, -0.027, 0.012, sz + 0.192, 0, 0, Math.PI / 2);
      }
    }
  } else if (st === 'none') {
    add(bgeo(0.03, 0.04, 0.03), metal, 0, 0.03, sz + 0.015);
  } else {
    const kind = st === 'heavy' ? 'heavy' : st === 'tac' ? 'tac' : M.stock;
    const sm = furn;
    if(!st&&['g3','fal','m16','ak74'].includes(weaponId)){
      const shape={
        g3:[[.058,-.003,.049,.021],[.103,-.012,.052,.025],[.227,-.026,.046,.026],[.343,-.066,.042,.029]],
        fal:[[.058,.002,.047,.021],[.139,-.006,.034,.022],[.208,-.025,.032,.024],[.343,-.084,.025,.027]],
        m16:[[.058,.009,.052,.022],[.118,.001,.056,.025],[.301,-.054,.056,.027],[.343,-.064,.054,.028]],
        ak74:[[.058,-.002,.049,.021],[.129,-.013,.042,.023],[.257,-.037,.039,.024],[.343,-.061,.035,.026]]
      }[weaponId];
      skin(shape,.61,sm,'fixed-comb');
      const [,b,h,w]=shape.at(-1);
      skin([[.338,b,h,w],[.35,b-.003,h+.002,w+.002],[.358,b,h,w]],.48,mat('rubber'),'pad');
    }else if(!st&&weaponId==='g36c'){
      shell('g36-loop',[[.06,.051],[.313,.051],[.327,.04],[.327,-.059],[.3,-.059],[.067,-.002],[.067,.014],[.297,-.03],[.297,.026],[.06,.026]],.038,sm);
    }else if(!st&&['qbz191','hk417'].includes(weaponId)){
      add(cgeo(.017,.017,.19,SEG),metal,0,.03,.151);
      const deep=weaponId==='hk417'?-.065:-.05;
      shell('telescoping-stock',[[.146,.045],[.18,.058],[.303,.058],[.336,.044],[.327,deep],[.298,deep],[.239,-.019],[.153,.001]],weaponId==='hk417'?.052:.044,sm);
      shell('pad',[[.328,.045],[.347,.044],[.338,deep-.005],[.32,deep]],.054,mat('rubber'));
    }else if(weaponId==='svd'&&!st){
      shell('svd-comb',[[.059,.047],[.116,.048],[.173,.036],[.349,.032],[.36,-.076],[.316,-.077],[.308,.004],[.134,.014],[.088,-.004],[.059,-.012]],.04,sm);
      shell('svd-brace',[[.042,-.053],[.103,-.063],[.322,-.043],[.335,-.069],[.09,-.088],[.035,-.078]],.034,sm);
      skin([[.14,.026,.043,.018],[.157,.024,.058,.025],[.259,.021,.057,.025],[.27,.022,.038,.019]],.6,mat('rubber'),'cheek');
    }else if(weaponId==='m200'&&!st){
      for(const side of [-1,1])add(cgeo(.009,.009,.29,SEG),metal,side*.018,.022,.205);
      skin([[.055,.005,.046,.026],[.08,-.003,.054,.03],[.113,.002,.049,.028]],.38,sm,'collar');
      shell('sliding-rest',[[.19,.01],[.199,.061],[.313,.061],[.337,.043],[.342,-.067],[.317,-.068],[.309,.008]],.047,sm);
      skin([[.329,-.068,.046,.024],[.35,-.073,.049,.028],[.365,-.066,.046,.024]],.42,mat('rubber'),'pad');
    }else if(weaponId==='m82'&&!st){
      skin([[.058,-.008,.064,.03],[.105,-.011,.064,.032],[.271,-.022,.064,.031],[.321,-.062,.062,.032],[.344,-.065,.061,.031]],.28,sm,'long-stock');
      skin([[.338,-.066,.06,.032],[.352,-.071,.063,.034],[.366,-.064,.058,.031]],.44,mat('rubber'),'pad');
    }else if(weaponId==='awp'&&!st){
      // AICS 风格拇指孔枪托：整块橄榄绿轮廓 + 贯通拇指孔 + 可调贴腮 + 橡胶托底。
      const rub=mat('rubber');
      const awpOuter=[
        [.048,.020],[.078,.036],[.110,.048],[.148,.070],[.322,.070],
        [.346,.056],[.376,.050],[.382,.038],[.382,-.072],[.342,-.078],
        [.258,-.076],[.188,-.078],[.122,-.084],[.094,-.094],[.064,-.094],
        [.046,-.084],[.035,-.063],[.037,-.041],[.045,-.015],[.047,.002]
      ];
      const awpHole=[
        [.112,-.008],[.132,.010],[.170,.013],[.208,.002],[.242,-.016],
        [.258,-.038],[.248,-.055],[.216,-.062],[.172,-.058],[.134,-.044],[.112,-.026]
      ];
      shell('awp-stock',awpOuter,.05,sm,root,[awpHole]);
      // 可调贴腮板与两侧定位螺钉
      shell('awp-cheek',[[.150,.060],[.164,.084],[.308,.084],[.322,.062]],.044,sm);
      for(const sx of [-1,1]){
        for(const zz of [.172,.300]){
          det(cgeo(.0075,.0075,.004,12),dark,sx*.0248,.052,zz,0,Math.PI/2,0);
          det(cgeo(.0035,.0035,.005,8),steel,sx*.0258,.052,zz,0,Math.PI/2,0);
        }
        // 贴腮板侧面浅槽、握把防滑板、机匣固定销
        det(bgeo(.002,.012,.12),dark,sx*.0223,.073,.235);
        det(bgeo(.002,.026,.044),rub,sx*.0253,-.058,.074,0,0,-.06);
        for(let i=0;i<3;i++)det(bgeo(.0025,.004,.036),dark,sx*.0262,-.066+i*.010,.074,0,0,-.06);
        det(cgeo(.0045,.0045,.003,8),steel,sx*.0253,.014,.094,0,Math.PI/2,0);
        det(cgeo(.0045,.0045,.003,8),steel,sx*.0253,-.022,.124,0,Math.PI/2,0);
      }
      // 橡胶托底板与防滑筋
      shell('awp-pad',[[.374,.052],[.392,.046],[.400,.030],[.400,-.060],[.388,-.074],[.374,-.075]],.054,rub);
      if(!low){
        for(let i=0;i<4;i++)det(bgeo(.055,.003,.016),dark,0,.028-i*.024,.391);
        det(bgeo(.052,.006,.004),steel,0,.054,.379);
      }
      // 一体式扳机护圈
      shell('awp-guard',[[-.024,-.033],[-.031,-.055],[-.019,-.078],[.008,-.088],[.050,-.088],[.074,-.070],[.077,-.040],[.066,-.038],[.063,-.061],[.046,-.075],[.011,-.075],[-.010,-.067],[-.017,-.052],[-.013,-.035]],.026,metal);
      // 后托背带环与两侧 QD 座
      add(bgeo(.014,.008,.022),dark,0,-.080,.330);
      add(new THREE.TorusGeometry(.010,.0022,6,14),steel,0,-.091,.330,0,Math.PI/2,0);
      for(const sx of [-1,1])add(cgeo(.0075,.0075,.004,12),steel,sx*.0252,-.032,.300,0,0,Math.PI/2);
      // 护木前背带环 + 内置哈里斯脚架（有下挂配件时让位）
      if(!att.under){
        add(bgeo(.020,.010,.030),metal,0,-.014,hz1+.070);
        add(new THREE.TorusGeometry(.0075,.0018,6,12),steel,0,-.024,hz1+.070,0,Math.PI/2,0);
        const bz=hz1+.085;
        add(bgeo(.034,.020,.062),dark,0,-.012,bz);
        add(cgeo(.011,.011,.058,10),metal,0,-.022,bz,0,0,Math.PI/2);
        const rest=new THREE.Group();rest.position.set(0,-.022,bz);root.add(rest);info.rest=rest;
        for(const s of [-1,1]){
          const p0=new THREE.Vector3(s*.024,0,0),p1=new THREE.Vector3(s*.072,-.166,-.022);
          const dir=p1.clone().sub(p0),len=dir.length();
          const leg=add(cgeo(.0062,.0092,len,10),dark,(p0.x+p1.x)/2,(p0.y+p1.y)/2,(p0.z+p1.z)/2,0,0,0,rest);
          leg.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),dir.clone().normalize());
          add(bgeo(.018,.020,.024),steel,s*.028,-.023,-.003,0,0,0,rest);
          if(!low){
            add(cgeo(.0095,.0095,.014,8),steel,s*.066,-.150,-.020,0,0,0,rest);
            add(bgeo(.028,.009,.032),rub,s*.074,-.172,-.023,0,0,s*.12,rest);
          }else add(bgeo(.026,.008,.028),rub,s*.073,-.169,-.022,0,0,s*.12,rest);
        }
      } else {
        add(bgeo(.020,.010,.030),metal,0,-.014,hz1+.045);
        add(new THREE.TorusGeometry(.0075,.0018,6,12),steel,0,-.024,hz1+.045,0,Math.PI/2,0);
      }
      for(const sx of [-1,1])det(cgeo(.0055,.0055,.005,8),steel,sx*.026,-.003,hz1+.14,0,0,Math.PI/2);
    }else if(weaponId==='hk416'&&!st){
      add(cgeo(.017,.017,.21,SEG),metal,0,.03,.17);
      shell('416-stock',[[.158,.044],[.184,.058],[.315,.058],[.353,.046],[.342,-.052],[.31,-.049],[.259,-.021],[.187,-.009],[.158,.008]],.048,sm);
      shell('416-pad',[[.345,.05],[.361,.045],[.35,-.057],[.335,-.051]],.052,mat('rubber'));
    }else if (kind === 'm4' || kind === 'tac') {
      add(cgeo(0.016, 0.016, 0.2, SEG), metal, 0, 0.03, sz + 0.1);
      shell('x1-stock',[[.184,.038],[.208,.05],[.34,.05],[.345,-.046],[.32,-.046],[.264,-.006],[.21,-.003],[.184,.01]],.043,sm);
      add(bgeo(0.047, 0.1, 0.02), mat('rubber'), 0, 0.0, sz + 0.28);
      if (kind === 'tac') add(bgeo(0.03, 0.03, 0.1), sm, 0, 0.06, sz + 0.2);
      // 缓冲管调节孔 + 托底 QD 背带环 + 贴腮板螺钉
      for (let i = 0; i < 4; i++) det(cgeo(0.003, 0.003, 0.004, 8), dark, 0, 0.03, sz + 0.035 + i * 0.035, 0, 0, Math.PI / 2);
      det(cgeo(0.0055, 0.0055, 0.005, 10), steel, -0.022, -0.01, sz + 0.285, 0, 0, Math.PI / 2);
      det(bgeo(0.005, 0.005, 0.008), steel, 0.021, 0.03, sz + 0.19);
    } else if (kind === 'ak' || kind === 'fixed') {
      const g = new THREE.Group(); g.position.set(0, 0.015, sz); g.rotation.x = kind === 'ak' ? -0.12 : -0.06; root.add(g);
      shell('x1-stock',[[-.006,.03],[.084,.032],[.128,.04],[.288,.035],[.303,.017],[.302,-.075],[.26,-.07],[.136,-.031],[.082,-.018],[.027,-.026],[-.006,-.019]],.042,sm,g);
      add(bgeo(0.046, 0.12, 0.015), mat('gunPoly'), 0, -0.02, 0.305, 0, 0, 0, g);
      // 托底钢制底板 + 固定螺钉 + 背带环
      det(bgeo(0.042, 0.1, 0.01), steel, 0, -0.02, 0.312, 0, 0, 0, g);
      det(cgeo(0.004, 0.004, 0.006, 8), dark, 0, -0.02, 0.318, 0, 0, Math.PI / 2, g);
      det(cgeo(0.006, 0.006, 0.004, 8), steel, -0.026, 0.02, 0.3, Math.PI / 2, 0, 0, g);
    } else if (kind === 'mp5') {
      add(bgeo(0.008, 0.008, 0.22), metal, -0.02, 0.04, sz + 0.11);
      add(bgeo(0.008, 0.008, 0.22), metal, 0.02, 0.04, sz + 0.11);
      add(bgeo(0.05, 0.08, 0.02), metal, 0, 0.02, sz + 0.22);
      det(bgeo(0.05, 0.02, 0.025), dark, 0, -0.012, sz + 0.22);
    } else if (kind === 'scar') {
      if(!st&&['scar','scarl'].includes(weaponId)){
        skin([[.067,.002,.062,.024],[.084,-.009,.068,.03],[.1,-.005,.065,.029]],.48,metal,'hinge');
        shell('cheek-rest',[[.117,.056],[.146,.078],[.229,.078],[.254,.062],[.254,.048],[.118,.048]],.046,sm);
      }
      shell('x1-stock',[[.064,.052],[.088,.066],[.26,.066],[.29,.048],[.293,-.044],[.251,-.044],[.19,-.013],[.067,.006]],.043,sm);
      add(bgeo(0.048, 0.12, 0.02), mat('rubber'), 0, 0.01, sz + 0.23);
      det(cgeo(0.0055, 0.0055, 0.005, 10), steel, 0, 0.005, sz + 0.238, 0, 0, Math.PI / 2);
      det(bgeo(0.004, 0.016, 0.06), dark, 0.023, 0.02, sz + 0.14);
    } else if (kind === 'skeleton') {
      // 191 式镂空枪托：上下两根梁 + 中空 + 橡胶托底
      add(bgeo(0.042, 0.028, 0.22), sm, 0, 0.052, sz + 0.12);
      add(bgeo(0.042, 0.024, 0.22), sm, 0, -0.022, sz + 0.12);
      add(bgeo(0.044, 0.09, 0.018), sm, 0, 0.014, sz + 0.23);
      add(bgeo(0.048, 0.02, 0.08), sm, 0, 0.062, sz + 0.02);
      add(bgeo(0.05, 0.11, 0.02), mat('rubber'), 0, 0.012, sz + 0.245);
      det(bgeo(0.03, 0.014, 0.06), dark, 0, 0.01, sz + 0.11);
      det(cgeo(0.005, 0.005, 0.005, 8), steel, -0.026, 0.014, sz + 0.25, 0, 0, Math.PI / 2);
    } else if (kind === 'fold') {
      // 折叠骨架托：两侧细金属管 + 托底板
      add(cgeo(0.01, 0.012, 0.24, 8), metal, -0.019, 0.045, sz + 0.12, 0, 0, Math.PI / 2);
      add(cgeo(0.01, 0.012, 0.24, 8), metal, 0.019, 0.045, sz + 0.12, 0, 0, Math.PI / 2);
      add(bgeo(0.046, 0.085, 0.018), mat('rubber'), 0, 0.02, sz + 0.24);
      add(bgeo(0.022, 0.02, 0.03), metal, 0, 0.045, sz + 0.015);
      det(bgeo(0.012, 0.03, 0.02), dark, 0, 0.045, sz + 0.02);
    } else if (kind === 'mp7') {
      // MP7 短伸缩托
      add(cgeo(0.009, 0.009, 0.13, 10), metal, -0.016, 0.04, sz + 0.07);
      add(cgeo(0.009, 0.009, 0.13, 10), metal, 0.016, 0.04, sz + 0.07);
      add(bgeo(0.04, 0.075, 0.02), mat('rubber'), 0, 0.02, sz + 0.135);
      det(bgeo(0.045, 0.012, 0.016), dark, 0, 0.02, sz + 0.142);
    } else if (kind === 'p90') {
      skin([[.057,-.04,.061,.025],[.094,-.098,.065,.032],[.169,-.104,.063,.032],[.184,-.099,.057,.03]],.56,sm,'p90-tail');
      skin([[.174,-.103,.061,.031],[.193,-.103,.06,.033],[.202,-.094,.052,.031]],.55,mat('rubber'),'pad');
    } else if (kind === 'sniper' || kind === 'heavy') {
      shell('x1-stock',[[.064,.043],[.19,.047],[.234,.058],[.368,.053],[.374,-.078],[.31,-.078],[.257,-.058],[.221,-.021],[.066,-.018]],.048,sm);
      add(bgeo(0.04, 0.025, 0.14), sm, 0, 0.06, sz + 0.16);
      add(bgeo(0.052, 0.14, 0.02), mat('rubber'), 0, -0.01, sz + 0.31);
      // 贴腮板调节螺钉 + 托底缓冲垫分缝 + 背带环
      det(bgeo(0.006, 0.012, 0.006), steel, 0, 0.075, sz + 0.1);
      det(bgeo(0.006, 0.012, 0.006), steel, 0, 0.075, sz + 0.22);
      for (let i = 0; i < 3; i++) det(bgeo(0.05, 0.003, 0.004), dark, 0, -0.012 + i * 0.02, sz + 0.322);
      det(cgeo(0.0055, 0.0055, 0.005, 10), steel, -0.026, 0.01, sz + 0.18, 0, 0, Math.PI / 2);
    }
  }
  return finish();
}

function addLaser(add, x, y, z) {
  add(new THREE.CircleGeometry(0.004, 8), mat('laserDot'), x, y, z, 0, Math.PI, 0);
}

// 第一人称手臂
export function buildArms(gunInfo, sleeveMat) {
  const g = new THREE.Group();
  const glove = mat('glove');
  const dark = mat('darkMetal');
  // 锥形肢体：a 端半径 rA，b 端半径 rB
  const limb = (a, b, rA, rB, m) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(rB, rA, len, 8, 3);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.add(mesh);
    return mesh;
  };
  // 右手（握把）
  const rh = new THREE.Vector3(0.0, -0.035, 0.05);
  const re = new THREE.Vector3(0.1, -0.16, 0.22);
  const rs = new THREE.Vector3(0.16, -0.3, 0.5);
  limb(rh, re, 0.032, 0.04, glove);
  limb(re.clone().lerp(rh, 0.3), re, 0.044, 0.04, sleeveMat);
  limb(re, rs, 0.05, 0.062, sleeveMat);
  limb(rh.clone().lerp(re, 0.08), rh.clone().lerp(re, 0.24), 0.046, 0.049, dark);
  const rhand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.09), glove); rhand.position.copy(rh).add(new THREE.Vector3(0.012, 0, 0)); g.add(rhand);
  // 右手手指与拇指
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.055, 0.03), glove);
    f.position.copy(rh).add(new THREE.Vector3(-0.018 + i * 0.012, -0.006, -0.014));
    f.rotation.z = 0.12; g.add(f);
  }
  const rthumb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.045), glove);
  rthumb.position.copy(rh).add(new THREE.Vector3(0.024, 0.008, -0.004)); rthumb.rotation.z = -0.4; g.add(rthumb);
  // 保留原平铺顺序，换弹直接驱动左手各节点，不改变父级坐标系。
  const leftStart = g.children.length;
  // 左手（护木）
  const lh = gunInfo.leftHand.clone().add(new THREE.Vector3(-0.012, -0.015, 0));
  const le = new THREE.Vector3(-0.14, -0.14, lh.z + 0.2);
  const ls = new THREE.Vector3(-0.22, -0.3, lh.z + 0.55);
  limb(lh, le, 0.032, 0.04, glove);
  limb(le.clone().lerp(lh, 0.3), le, 0.044, 0.04, sleeveMat);
  limb(le, ls, 0.05, 0.062, sleeveMat);
  limb(lh.clone().lerp(le, 0.08), lh.clone().lerp(le, 0.24), 0.046, 0.049, dark);
  const lhand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.1), glove); lhand.position.copy(lh); lhand.rotation.z = 0.5; g.add(lhand);
  // 左手手指沿护木排布
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.016, 0.052), glove);
    f.position.copy(lh).add(new THREE.Vector3(0.004, -0.028 + i * 0.003, -0.022 + i * 0.014));
    f.rotation.x = 0.12; g.add(f);
  }
  const lthumb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.038, 0.04), glove);
  lthumb.position.copy(lh).add(new THREE.Vector3(0.018, 0.012, 0.036)); lthumb.rotation.z = 0.5; g.add(lthumb);
  g.userData.leftParts = g.children.slice(leftStart);
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return g;
}
