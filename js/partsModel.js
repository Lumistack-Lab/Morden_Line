// 视图空间的原创抽象外形，沿用 gunmodel 的材质、几何缓存与合批路径。
import * as THREE from 'three';
import { mat } from './materials.js';

// 重武器沿用原来的 launcher / rocket 行为入口，不生成游戏世界的投射物。
export function buildHeavy(def, view, info, p) {
  const {add, box, tube, dark, steel, furn, body} = p;
  const {stock, recv} = def.model;
  const mag = info.mag = new THREE.Group();
  info.group.add(mag);
  const sky = stock === 'sky', rotary = stock === 'carousel';
  const nose = .24 - recv;
  if (sky || stock === 'seeker') {
    const r = sky ? .044 : .076;
    p.skin([[nose,.06-r,.06+r,r],[nose+.062,.06-r,.06+r,r],[-.21,.063-r,.057+r,r-.003],[.24,.06-r,.06+r,r]],1,furn);
    for (const z of [nose+.042, -.12, .197]) add(tube(r+.012,r+.012,.065,10),dark,0,.06,z);
    mag.position.set(0,.06,nose);
    add(tube(r+.017,r+.017,.04,10),body,0,0,0,0,0,0,mag);
    add(tube(r*.77,r*.77,.013),mat('lensDark'),0,0,-.022,0,0,0,mag);
    if (sky) {
      add(box(.073,.078,.27),body,0,.001,-.133);
      add(box(.05,.052,.13),steel,0,-.043,-.183);
    } else {
      add(box(.134,.128,.19),body,-.091,.043,-.18);
      add(tube(.049,.043,.08),dark,-.094,.06,-.294);
      add(box(.088,.086,.16),furn,.083,.017,-.145);
    }
    info.muzzle.position.set(0,.06,nose-.032);
    info.leftHand.set(-.04,-.04,-.22);
  } else {
    p.skin([[-.239,.002,.074,.037],[-.207,-.023,.083,.047],[-.02,-.023,.083,.047],[.061,-.006,.07,.034]],.35,body);
    add(tube(.033,.033,.235,12),dark,0,.055,nose+.11);
    add(box(.05,.05,.21),furn,0,.014,.132);
    add(box(.06,.132,.033),dark,0,-.012,.224);
    if (rotary) {
      mag.position.set(0,-.014,-.146);
      add(tube(.089,.089,.158,12),furn,0,0,0,0,0,0,mag);
      for (let i=0; i<6; i++) {
        const angle=i*Math.PI/3;
        add(tube(.025,.025,.177,8),dark,.071*Math.cos(angle),.071*Math.sin(angle),0,0,0,0,mag);
      }
      add(box(.045,.118,.047),dark,0,-.036,-.291,.16);
      info.leftHand.set(0,-.047,-.29);
    } else {
      add(box(.164,.125,.319),furn,0,.024,-.19);
      add(box(.141,.032,.251),dark,0,.098,-.193);
      mag.position.set(-.13,-.039,-.169);
      add(box(.129,.155,.184),dark,0,0,0,0,0,0,mag);
      add(box(.135,.022,.192),steel,0,.064,0,0,0,0,mag);
      info.leftHand.set(-.066,-.05,-.306);
    }
    info.muzzle.position.set(0,.055,nose-.01);
  }
  add(box(.042,.107,.055),dark,0,-.059,.017,.2);
  const y = sky || rotary ? .144 : .18;
  add(box(.045,.044,.146),dark,0,y-.036,-.064);
  const optic = view.optic?.fx.optic;
  const opticStart = info.group.children.length;
  if (optic) {
    info.optic = optic;
    add(tube(.036,.033,.18),dark,0,y,-.065);
    add(tube(.03,.03,.014),mat('lensDark'),0,y,.028);
    add(box(.053,.074,.119),dark,-.048,y-.01,-.091);
    info.opticParts = info.group.children.slice(opticStart);
  } else {
    const ironStart = info.group.children.length;
    for (const s of [-1,1]) add(box(.007,.029,.021),steel,s*.015,y-.009,-.008);
    add(box(.005,.02,.015),steel,0,y-.01,-.127);
    info.ironParts = (info.ironParts || []).concat(info.group.children.slice(ironStart));
  }
  // 原机瞄眼线高度略高于导轨顶面（y-.014），保留开镜时的下视透视。
  info.railSight=new THREE.Vector3(0,y,.19);
  if (!optic) info.sight.copy(info.railSight);
  else info.sight.set(0,y,.19);
}

function heavyKit(w, info, p) {
  const {add, box, tube, dark, steel, furn} = p;
  if (w.id === 'law' || w.id === 'rpg') {
    const rpg = w.id === 'rpg';
    const r = rpg ? .078 : .062;
    add(tube(r,r-.004,.046,10),mat('gunTan'),0,.06,rpg ? -.68 : -.386);
    add(box(.048,.042,.084),dark,r*.86,.06,rpg ? -.69 : -.384);
  } else if (w.id === 'mk19') {
    info.mag.scale.y=1.34;
    for (const s of [-1,1]) add(box(.025,.224,.028),dark,.081*s,-.123,-.325,.26,0,.35*s);
  } else if (w.id === 'mgl') {
    for (const z of [-.061,.061]) add(tube(.1,.1,.018,12),steel,0,0,z,0,0,0,info.mag);
    add(box(.058,.033,.112),furn,0,.042,.146);
  }
}

function sight(a, w, info, p) {
  if (!a || a.kind === 'legacy') return;
  const {add, box, tube, dark, steel, furn} = p;
  const sy = info.sight.y, z = w.model.pistol ? -.031 : .07 - w.model.recv*.45;
  switch (a.shape) {
    // Complete low-power housings are built once at the actual rail mount.
    case 'side':
      add(box(.016,.071,.095),dark,-.033,sy-.048,z);
      add(box(.065,.012,.05),steel,-.014,sy-.022,z);
      break;
    case 'flip':
      add(tube(.023,.024,.065),dark,.035,sy,z+.038);
      add(box(.041,.019,.042),steel,.019,sy-.022,z+.04);
      break;
    case 'sensor': case 'rangefinder': case 'clip':
      add(box(.038,.039,.081),dark,-.031,sy,z-.047);
      add(tube(.014,.014,.022),mat('lensDark'),-.031,sy,z-.097);
      if (a.shape === 'clip') add(tube(.031,.032,.094),dark,0,sy,z-.13);
      break;
    case 'variable': {
      const r=.023 + a.fx.zoom*.00042;
      add(tube(r,r,.035,16),dark,0,sy,z+.042);
      add(box(.01,r,.019),steel,r,sy+.009,z+.041,0,0,-.41);
      break;
    }
  }
}

function illuminator(a, w, info, p) {
  if (!a || a.kind === 'legacy') return;
  const {add, box, tube, steel, dark, furn} = p;
  const pistol=w.model.pistol, lamp=a.fx.flashlight;
  const z=pistol ? -.115 : .07-w.model.recv-w.model.hand+.038;
  const x=pistol ? 0 : a.shape==='sideLight' ? -.039 : .039;
  const y=pistol ? -.004 : a.shape==='clamp' ? .009 : .032;
  const len = pistol ? .048 : lamp ? .09 : .062;
  add(box(.029,.028,len),a.shape==='ir'?furn:dark,x,y,z);
  if (lamp) {
    const r = pistol ? .013 : .019;
    add(tube(r,r*.82,len*.72),steel,x,y,z-len*.26);
    add(tube(r*.86,r*.86,.005),mat('whitePaint'),x,y,z-len*.64);
    info.light = new THREE.Object3D();
    info.light.position.set(x,y,z-len*.68);
    info.group.add(info.light);
  }
  if (a.fx.laser || a.fx.irLaser) {
    const lx = x+(lamp ? .016 : 0);
    add(tube(.008,.009,len),dark,lx,y,z-.013);
    add(tube(.005,.005,.005),mat(a.fx.laser?'laserDot':'lensDark'),lx,y,z-len/2-.015);
  }
  if (a.shape==='clamp') add(tube(.026,.026,.021),dark,0,.013,z);
}

const tips = {
  cage:[.055,.017], fork:[.066,.016], comp:[.068,.018], brake:[.079,.02], cone:[.08,.023],
  quiet:[.168,.023], shortQuiet:[.108,.021], flow:[.154,.024], heavyQuiet:[.237,.032], integral:[.211,.027],
  breach:[.062,.023], wideChoke:[.046,.019], tight:[.088,.016], longSlide:[.064,.015], matchSlide:[.032,.017],
};
function front(shape,w,info,p) {
  if (!tips[shape]) return;
  const {add, box, tube, steel, dark, furn} = p;
  const m = info.muzzle.position;
  const scale = w.model.pistol ? .72 : 1;
  const [len,r] = tips[shape].map(v => v*scale);
  const mid = m.z-len*.5;
  if (shape==='brake' || shape==='comp') {
    add(box(r*2.35,r*1.78,len),dark,0,m.y,mid);
    for (const s of [-1,1]) add(box(.01,r*1.13,len*.72),steel,s*r*1.06,m.y,mid);
  } else if (shape==='fork' || shape==='breach') {
    add(tube(r,r,.026),dark,0,m.y,m.z-.013);
    for (const s of [-1,1]) for (const t of [-1,1]) add(box(.008,.008,len),steel,r*.58*s,m.y+r*.58*t,mid);
  } else {
    const tapered = shape==='cone' || shape==='wideChoke';
    add(tube(tapered ? r*.63 : r,r,len,12),shape==='integral'?furn:dark,0,m.y,mid);
    add(tube(r+.002,r+.002,len*.14,12),steel,0,m.y,m.z-len*.84);
    if (shape==='flow' || shape==='cage') {
      for (const t of [-1,0,1]) add(tube(r+.001,r+.001,len*.063,10),furn,0,m.y,mid+t*len*.16);
    }
    if (shape==='longSlide' || shape==='matchSlide') add(box(r*2,r,len+.059),steel,0,m.y-r,mid+.029);
  }
  m.z -= len;
}

function support(shape, info, p, z, end) {
  const {add, box, tube, steel, dark, furn} = p;
  if (['stub','vertical','angled','stop'].includes(shape)) {
    const h = {stub:.058,vertical:.094,angled:.042,stop:.028}[shape];
    add(box(.033,h,shape==='angled' ? .083 : .035),furn,0,-h*.44,z,shape==='angled' ? -.41 : .09);
    add(box(.038,.013,.042),dark,0,-h*.85,z);
    info.leftHand.set(0,-h*.48,z);
  } else if (['pod','foldPod','gimbal','rest'].includes(shape)) {
    const len=shape==='rest' ? .188 : shape==='foldPod' ? .12 : .143;
    add(box(.059,.028,.052),dark,0,-.008,end+.018);
    if (shape==='gimbal') add(tube(.027,.027,.04,12),steel,0,-.028,end+.016,Math.PI/2);
    const hinge=info.rest=new THREE.Group();hinge.position.set(0,-.011,end+.018);info.group.add(hinge);
    for (const side of [-1,1]) {
      add(tube(.008,.011,len,10),dark,side*.046,-len*.47,0,1.57,0,side*.41,hinge);
      add(box(.036,.015,.043),steel,side*.076,-len*.94,0,0,0,0,hinge);
    }
    if(p.low)hinge.rotation.x=1.32;
  } else if (shape==='offset') {
    // 斜置机械瞄具：45° 斜装在右上方，只有前后两组小型照门/准星护耳，不带整段导轨。
    for (const [rear, at] of [[true, .024], [false, end + .044]]) {
      const g = new THREE.Group();
      g.position.set(.029, .068, at);
      g.rotation.z = -.79;
      info.group.add(g);
      // 仅托住瞄具本体的短夹具，不是向前后延伸的导轨。
      add(box(.013, .007, .015), dark, 0, .002, 0, 0, 0, 0, g);
      const h = rear ? .013 : .017;
      for (const side of [-1, 1]) add(box(.003, h, .007), steel, side * .0055, .006 + h / 2, 0, 0, 0, 0, g);
      if (rear) {
        // 后照门：两侧护耳 + 高跨梁形成通透缺口，中央不放置实心挡块，避免遮住前半准星。
        add(box(.014, .002, .007), steel, 0, .006 + h * .88, 0, 0, 0, 0, g);
      } else {
        // 前准星：细柱。
        add(box(.0026, h * .9, .005), steel, 0, .006 + h * .45, 0, 0, 0, 0, g);
      }
      if (!rear) continue;
      // 斜置准线参考点（后照门缺口中心），供侧瞄时把视线拉到镜轴上。
      info.offsetSight=(info.offsetSight||new THREE.Vector3())
        .set(.029,.068,at).add(new THREE.Vector3(0,.012,0).applyEuler(new THREE.Euler(0,0,-.79)));
    }
  }
}

function furniture(shape,w,info,p,z) {
  const {add,box,tube,steel,dark,furn} = p;
  const m = w.model;
  if (shape==='pad' || shape==='mono') {
    const rear = m.bullpup ? .25 : .39;
    add(box(.061,.116,.026),mat('rubber'),0,.009,rear);
    add(box(.054,.02,.114),furn,0,.058,rear-.075);
    if (shape==='mono') {
      const heel=new THREE.Group();heel.position.set(0,-.01,rear-.052);info.group.add(heel);info.heel=heel;
      add(tube(.014,.017,.17),steel,0,-.08,0,Math.PI/2,0,0,heel);
    }
  } else if (shape==='fold') {
    add(tube(.025,.025,.071,12),steel,.022,.021,.086,Math.PI/2);
    add(box(.021,.047,.195),furn,.045,.023,.002);
    add(box(.022,.101,.021),dark,.045,.004,-.085);
  } else if (shape==='brace') {
    add(box(.027,.029,.186),dark,0,.014,.136);
    add(box(.034,.094,.025),furn,0,-.011,.224);
    if (w.id==='m93r') {
      add(box(.026,.074,.033),dark,0,-.031,-.12,.15);
      info.leftHand.set(0,-.042,-.12*m.recv/.2);
    }
  } else if (shape==='wrap' || ['rubber','grain','stip'].includes(shape)) {
    const gz = m.grip==='p90' ? -.04 : m.bullpup ? -.03 : m.grip==='sniper' ? .07 : .034;
    const count = shape==='grain' ? 4 : shape==='stip' ? 3 : 2;
    for (let i=0; i<count; i++) {
      const d=i*.05/count;
      add(box(.039,shape==='wrap' ? .022 : .01,.051),mat('rubber'),0,-.025-d,gz+d*.25,.24);
    }
  } else if (['ring','sling','strap'].includes(shape)) {
    add(tube(.018,.018,.011,12,true),steel,-.032,.005,.042,0,Math.PI/2);
    if (shape!=='ring') {
      const sag = shape==='sling' ? .078 : .052;
      const len = (.042-z)/2;
      for (const s of [-1,1]) add(box(.012,.024,Math.hypot(sag,len)),furn,-.039,-sag/2,
        .042-len+s*len/2,-s*Math.atan2(sag,len));
      add(box(.022,.032,.098),dark,-.039,-sag,.042-len);
    }
  }
}

function feed(shape,w,info,p) {
  const {add,box,tube,steel,dark,furn} = p;
  const g = info.mag, m = w.model;
  if (shape==='longStick' || shape==='stick' || shape==='quick' || shape==='matchBox' || (shape==='fast' && m.pistol)) {
    const stick = shape==='stick' || shape==='longStick';
    if (m.pistol) {
      if (stick) g.scale.y = shape==='longStick' || w.id==='g17' ? 1.82 : 1.59;
      add(box(.034,.018,.049),stick ? dark : steel,0,m.poly ? -.056 : -.05,0,0,0,0,g);
    } else add(box(.041,.021,.091),steel,0,-.064,0,0,0,0,g);
  } else if (shape==='adapter') {
    add(box(.063,.045,.079),furn,0,-.036,-.034);
  } else if (shape==='beltBox' || shape==='halfBox') {
    g.scale.y = shape==='halfBox' ? .72 : 1.47;
    add(box(.111,.016,.142),steel,m.mag==='belt' ? -.05 : -.03,-.102,0,0,0,0,g);
  } else if (shape==='wheel') {
    add(tube(.035,.035,.012,12),steel,0,0,.021,0,0,0,g);
    add(tube(.011,.012,.027,10),dark,-.032,.05,-.021,0,Math.PI/2);
  } else if (shape==='valve' || shape==='twin') {
    add(box(.074,.024,.06),dark,0,-.029,.015);
    add(box(.045,.015,.025),steel,.022,-.04,.019,0,.32);
    if (shape==='twin') add(box(.077,.105,.028),mat('rubber'),0,.012,.253);
  } else if (shape==='saddle' || shape==='tube') {
    const end=.07-m.recv-m.hand;
    add(tube(.018,.018,m.barrel*.42),dark,0,.005,end-m.barrel*.76);
    if (shape==='saddle') {
      add(box(.019,.047,.128),dark,-.032,.024,-.085);
      for (let i=0;i<4;i++) add(tube(.011,.011,.058),mat('brass'),-.044,.025,-.126+i*.027,Math.PI/2);
    }
  }
}

// 在有顶匣、管仓或转轮的型号上也可读：侧面弹种标记使用不同轮廓、颜色与分段。
const ammoMarks = {
  ball:['brass',1], ap:['gunSteel',3], sub:['rubber',2], match:['whitePaint',2], frag:['containerOrange',3],
  trace:['redPaint',1], hollow:['gunTan',2], buck:['redPaint',3], slug:['gunSteel',1], bird:['gunGreen',4], door:['containerOrange',2],
};
function ammoMark(shape,w,p) {
  const {add,box,dark} = p;
  const [color,n]=ammoMarks[shape];
  const pistol=w.model.pistol;
  const x=pistol ? .018 : .031, z=pistol ? -.082 : .029, y=pistol ? .046 : .022;
  add(box(.009,.022,.044),dark,-x,y,z);
  for (let i=0;i<n;i++) add(box(.006,.014,.03/n),mat(color),-x-.006,y,z+(i-(n-1)/2)*.039/n);
}

function silhouette(w,p,z,end) {
  const {add,box,tube,dark,steel,furn} = p;
  const m = w.model;
  // 共用骨架之外，大轮廓在 low 也保留；配件以此为基准增删。
  if (w.id==='dp12') for (const s of [-1,1]) add(tube(.014,.014,m.barrel),steel,.016*s,.036,end-m.barrel/2);
  if (['tac50','ksvk','sg550','qjy88'].includes(w.id)) {
    for (const s of [-1,1]) add(box(.01,.058,m.hand*.79),dark,.031*s,.027,z);
    add(tube(.021,.017,m.barrel*.59),furn,0,.035,end-m.barrel*.27);
  }
  if (['f2000','vhs2','pp2000'].includes(w.id)) {
    add(box(.048,.04,m.hand*.84),furn,0,-.013,z);
    add(box(.029,.096,.037),furn,0,-.039,z+.037,-.28);
  }
  if (['uzi','mac10','apc9'].includes(w.id)) add(box(.064,.071,m.recv*.76),furn,0,.026,.047-m.recv*.44);
  if (w.id==='spas12' || w.id==='m3') for (const s of [-1,1]) add(box(.009,.063,m.hand*.75),dark,s*.032,.028,z);
  if (['m93r','alien','mp443'].includes(w.id)) add(box(.037,.017,.11),furn,0,.025,-.083);
  if (w.id==='rhino') add(box(.038,.054,.151),dark,0,.04,-.121);
  if (w.id==='pmr30' || w.id==='fn57') add(box(.034,.026,.058),furn,0,-.081,.04,.23);
}

export function dressGun(w,view,info,p) {
  const {parts,optic}=view, m=w.model, kit=parts.kit;
  if (m.rpg) {
    if (kit) heavyKit(w,info,p);
    const bands=kit?.shape==='payloadAP' ? 1 : kit?.shape==='payloadTB' ? 2 : 0;
    for (let i=0;i<bands;i++) p.add(p.tube(.081,.081,.009,10),p.steel,0,.06,-.69+i*.019);
    return;
  }
  const end=.07-m.recv-m.hand, z=end+m.hand*.45;
  silhouette(w,p,z,end);
  const sightStart=info.group.children.length;
  sight(optic,w,info,p);
  if (info.group.children.length>sightStart && optic) {
    info.opticParts=(info.opticParts||[]).concat(info.group.children.slice(sightStart));
  }
  illuminator(parts.laser,w,info,p);
  if (parts.ammo) ammoMark(parts.ammo.shape,w,p);
  if (parts.muzzle && parts.muzzle.kind!=='legacy') front(parts.muzzle.shape,w,info,p);
  const supportStart=info.group.children.length;
  if (parts.under) support(parts.under.id==='bipod'?'pod':parts.under.shape,info,p,z,end);
  if (parts.under?.shape==='offset') info.offsetParts=(info.offsetParts||[]).concat(info.group.children.slice(supportStart));
  if (parts.mag) feed(parts.mag.shape,w,info,p);
  if (parts.mag?.shape==='topBox') {
    for (const side of [-1,1]) p.add(p.box(.006,.032,.074),p.steel,side*.026,0,.135,0,0,0,info.mag);
  }
  if (parts.stock?.shape==='topPad') p.add(p.box(.061,.086,.028),mat('rubber'),0,.01,.112);
  if (parts.rear) furniture(parts.rear.shape,w,info,p,z);
  if (parts.stock?.kind==='family') furniture(parts.stock.shape,w,info,p,z);
  const {add,box,tube,steel,dark,furn} = p;
  if (parts.barrel?.shape==='quickBarrel' || parts.barrel?.shape==='quickShort') {
    const length=parts.barrel.shape==='quickShort' ? .065 : .135;
    add(tube(.021,.021,length,10),steel,0,.035,end-length/2);
    add(box(.018,.039,.05),dark,.022,.046,end-.026);
  }
  if (parts.barrel?.id==='fluted') add(tube(.014,.014,m.barrel*.59,8),steel,0,.035,end-m.barrel*.36);
  if (!kit) return;
  const shape=kit.shape;
  front(shape,w,info,p);
  support(shape,info,p,z,end);
  furniture(shape,w,info,p,z);
  feed(shape,w,info,p);
  if (shape==='shroud' || shape==='pump') {
    const pump=shape==='pump';
    add(box(.069,pump ? .069 : .072,m.hand*.84),furn,0,pump ? -.003 : .03,z);
    for (const s of [-1,1]) add(box(.006,.017,m.hand*.73),dark,.036*s,.022,z);
    if (pump) info.leftHand.y=-.036;
    if (kit.fx.auxiliary) {
      add(tube(.032,.032,.224,12),dark,0,-.027,z-.019);
      for (let k=0;k<6;k++)add(tube(.035,.035,.01,12),furn,0,-.027,z-.116+k*.021);
      add(tube(.026,.026,.005,12),mat('rubber'),0,-.027,z-.132);
      info.leftHand.set(0,-.054,z);
    }
  } else if (shape==='upper') {
    for (const s of [-1,1]) add(box(.014,.051,m.recv*.78),furn,s*.031,.038,.046-m.recv*.5);
    add(box(.025,.029,.05),steel,-.041,.026,-.04);
  } else if (shape==='trigger') {
    add(box(.032,.009,.064),steel,0,-.006,-.036);
    add(box(.009,.017,.028),dark,-.019,.026,-.009);
  }
  if (w.id==='ak') front('brake',w,info,p);
  if (w.id==='g18') front('comp',w,info,p);
  if (w.id==='aug') support('stub',info,p,z,end);
  if (w.id==='scarl' || w.id==='sv98') furniture('pad',w,info,p,z);
}
