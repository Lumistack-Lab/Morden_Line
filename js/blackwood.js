// Seeded stands share their physical trunks and acoustic understory with every peer.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {drum} from './artCover.js';
import {bank,trail,marsh,bridgeZ,towers,undergrowth,stream,rim,inTemple,fallsDistance} from './mireLand.js';
import {ladder} from './mapKit.js';
import {trim,breach,pier,effigy,rod} from './abbey.js';

// Build botanical prototypes once, not one Object3D per leaf or root.
function bole(kind,coarse=false){
  const bend=[.3,-1.7,1.2,-.6,0][kind],top=kind===4?3:6;
  const pieces=[];
  function branch(a,b,r,t){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a)),g=new T.CylinderGeometry(t,r,v.length(),coarse?(r>.3?6:3):r>.3?9:5,1,true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
    g.translate(...a.map((p,i)=>(p+b[i])/2));
    const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setY(i,uv.getY(i)*Math.max(1,g.parameters.height*.42));
    pieces.push(g.toNonIndexed());g.dispose();
  }
  branch([0,-.6,0],[0,top,0],.54,.34);
  if(kind!==4)branch([0,6,0],[bend,13,0],.35,.14);
  for(let j=0;j<(coarse?3:6+kind%3);j++){
    const a=(2.4+.21*kind)*j,x=Math.cos(a),z=Math.sin(a);
    branch([0,1.25,0],[x*1.85,-.18,z*1.85],.28,.055);
    if(kind===4)continue;
    const h=4.7+j*.88,end=[x*(2.4+kind*.26),h+2.5,z*2.4];
    branch([bend*Math.max(0,h-6)/7,h,0],end,.19,.092);
    if(!coarse)branch(end,[x*3.65,end[1]+1.67,z*3.65],.105,.012);
  }
  const geo=mergeGeometries(pieces);for(const g of pieces)g.dispose();return geo;
}
function sprays(kind,coarse=false,compact=false){
  const p=[],uv=[],colors=[];
  function blade(a,b,c,d,k){
    for(const v of [a,b,c,c,d,a])p.push(...v);
    uv.push(0,0,1,0,1,1,1,1,0,1,0,0);
    for(const u of [.42,.55,1,1,.89,.42])colors.push(k*u,k*u,k*u);
  }
  const blades=coarse?7:compact?11:kind==='reed'?18:kind==='fern'?21:28;
  for(let j=0;j<blades;j++){
    const a=2.399*j,x=Math.cos(a),z=Math.sin(a),out=.42+(kind==='thorn'?.79:.5)*((j*13)%17)/17,h=(kind==='thorn'?1.05:.7)+(j*3%13)*.069;
    const v=(r,y,s=0)=>[x*r+z*s,y,z*r-x*s];
    if(kind==='reed'){
      blade(v(out*.55,-.13,-.032),v(out*.55,-.13,.032),v(out,h,.01),v(out,h,-.01),1);
      if(j%3===0)blade(v(out,h,-.046),v(out,h,.046),v(out,h+.24,.03),v(out,h+.24,-.03),.5);
      continue;
    }
    if(coarse){
      // Broad fans preserve the patch silhouette and height, not individual leaves.
      blade(v(0,0,-.32),v(0,0,.32),v(out+.31,h+.18,.4),v(out+.31,h+.18,-.32),.79);
      continue;
    }
    blade(v(.06,0,-.024),v(.06,0,.024),v(out,h,.013),v(out,h,-.013),.51);
    for(let l=1;l<=4;l++){
      const t=l*.215,r=out*t,y=h*t,s=l%2?1:-1;
      blade(v(r,y),v(r+.36,y+.29,.06*s),v(r+.5,y+.34,.43*s),v(r-.08,y+.12,.42*s),.67+.32*(j%3)/2);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}
function crown(){
  const parts=[];
  for(let j=0;j<6;j++){
    const a=j*2.4,g=new T.IcosahedronGeometry(1,j===0?1:0);
    g.scale(j?2.9:4,2.5,3.37).translate(j?2.45*Math.cos(a):0,j?j%3:3,j?2.45*Math.sin(a):0);parts.push(g);
  }
  const merged=mergeGeometries(parts);for(const g of parts)g.dispose();return merged;
}
function lookout(w,x,z){
  const ground=w.land.sample,base=ground(x,z+3.4),y=base+6;
  for(const a of [-1,1])for(const b of [-1,1]){
    const u=x+2.17*a,v=z+2.1*b,g=ground(u,v)-.31;
    w.box(u,g,v,.29,y+2.42-g,.29,'wood');
    rod(w,[u,g+.6,v],[x-2.17*a,y-.4,v],.12,.1,'trunk');
  }
  w.box(x,y-.28,z,5,.28,5,'wood');
  w.box(x,y,z-2.4,5,.94,.2,'wood');
  for(const s of [-1,1]){
    w.box(x+2.4*s,y,z,.2,.94,4.66,'wood');w.box(x+1.7*s,y,z+2.4,1.54,.94,.2,'wood');
    const g=new T.BoxGeometry(3.04,.2,5.5);g.rotateZ(-s*.39);w.mesh(g,'wood',x+s*1.4,y+2.97,z);
  }
  w.box(x,y+2.45,z,5,.21,5,'wood');ladder(w,x,z+2.5,'s',y,base,true);
  w.box(x-2,y+1.24,z-2,.24,.39,.24,'windowLit',trim);w.pointLight(x-1.8,y+1.35,z-1.8,0xffb865,3,5);
}
function crossing(w,z){
  const x=stream(z),base=w.land.sample;
  for(let i=-9;i<=9;i++){
    const a=x+i,y=base(a,z)+.2+.18*Math.cos(i*.18);
    w.box(a,y-.28,z,1,.28,3.6,'wood');
    if(i%3===0)for(const s of [-1,1]){
      w.box(a,y-.77,z+1.77*s,.22,1.66,.22,'wood');
      if(i<9)rod(w,[a,y+.8,z+1.77*s],[a+3,base(a+3,z)+1+.18*Math.cos((i+3)*.18),z+1.77*s],.077,.077,'trunk');
    }
  }
}
function plaza(w){
  w.box(91,9.81,-7,74,.38,42,'sidewalk');
  for(const x of [61,72,106,117])for(const z of [-22,5])pier(w,x,10.19,z,3+w.rng()*6,.85,'brickDark');
  for(const [x,z,n] of [[67,-15,8],[81,-3,6],[111,-10,9],[104,2,5],[125,-17,4],[89,10,5],[74,-25,4]])breach(w,x,10.19,z,n);
  effigy(w,94,10.19,-13,1.64,true);
  for(const x of [58,114])w.box(x,10.19,-5,1.46,1.15,7,'cityTile',{rotY:.37});
  for(const x of [68,89,110])for(const z of [-27,13])w.box(x,10.19,z,13,.87,1,'brickDark');
}
export function blackwood(w){
  const land=w.land,ground=land.sample,r=w.rng,rows=new Map(),matrix=new T.Object3D();
  const brush=[],trunks=[],buckets=new Map();
  const key=(x,z)=>Math.floor(x/4)*256+Math.floor(z/4);
  const clear=(x,z)=>inTemple(x-4,z-4)||x<-77&&z<92||x>49&&z<20||towers.some(([u,v])=>Math.hypot(u-x,v-z)<5.9)||Math.abs(z-bridgeZ)<8&&Math.abs(x+65)<27||Math.hypot(x-23,z-47)<6;
  const geo={crown:crown(),thorn:sprays('thorn'),brush:sprays('fern'),reed:sprays('reed'),rock:new T.DodecahedronGeometry(1)};
  const mat={rock:w.surfaceMat('rock'),crown:w.palette.leaflet.clone()};
  for(let i=0;i<5;i++){
    geo['bole'+i]=bole(i);const m=mat['bole'+i]=w.palette.bark.clone();m.color.setHex([0xe0efbf,0xbcc499,0xf6e8cb,0xaca69c,0x938779][i]);w.ownedArt.push(m);
  }
  for(const k of ['reed','brush','thorn']){
    mat[k]=new T.MeshLambertMaterial({color:k==='reed'?0xb1a066:k==='thorn'?0xaeb66f:0x8db078,map:w.palette.leaflet.map,vertexColors:true,side:T.DoubleSide});w.ownedArt.push(mat[k]);
  }
  w.ownedArt.push(mat.crown);mat.crown.color.setHex(0x507360);
  function plant(kind,x,y,z,a,b,c,ang=0){
    const span=kind==='brush'||kind==='thorn'?22:36;
    const k=kind+':'+Math.floor(x/span)+':'+Math.floor(z/span);
    let row=rows.get(k);if(!row)rows.set(k,row={kind,items:[]});
    matrix.position.set(x,y,z);matrix.rotation.y=ang;matrix.scale.set(a,b,c);matrix.updateMatrix();row.items.push(matrix.matrix.clone());
  }
  function tree(x,y,z,k,live){
    const angle=r()*6.28,type=live?Math.floor(3*r()):r()<.55?3:4,rad=k*[.69,1.24,.92,.68,1.34][type];
    plant('bole'+type,x,y,z,rad,k,rad,angle);
    if(live){plant('crown',x,y+10.2*k,z,k*(.81+.43*r()),k,k*(.87+.29*r()),angle);(w.roofShades??=[]).push({x0:x-3.9*k,x1:x+3.9*k,z0:z-3.9*k,z1:z+3.9*k,y0:y+9*k,y1:y+13*k,mat:'leaves'});}
    if(Math.max(Math.abs(x),Math.abs(z))<w.half){drum(w,x,z,y-.48,y+(type===4?3:10)*k,.45*rad,'trunk');trunks.push([x,z,k]);}
  }
  for(let u=-135;u<135;u+=4.06)for(let v=-30;v<134;v+=4.06){
    const x=u+.2+3.6*r(),z=v+.2+3.6*r();
    if(clear(x,z)||trail(x,z)<2.24||bank(x,z)<.35||marsh(x,z)<1||r()>.1+(.78+.22*Math.sin(.13*x+.16*z))*undergrowth(x,z))continue;
    tree(x,ground(x,z),z,.74+.68*r(),z<102&&r()>.04);
  }
  for(let j=0;j<11500;j++){
    const x=270*r()-135,z=163*r()-28,b=bank(x,z),m=undergrowth(x,z),y=ground(x,z);
    if(clear(x,z)||trail(x,z)<1.1)continue;
    if(z>104||Math.abs(b)<1.9){
      if(b>-.7&&r()<.52)plant('reed',x,y,z,1.12,.4+.7*r(),1.12,r()*6.28);continue;
    }
    if(r()>m*.52||b<0)continue;
    const k=.78+r()*.59;plant(k>1.09?'thorn':'brush',x,y-.12,z,k,k,k,r()*6.28);
    const row=[x,z,k];brush.push(row);
    for(const i of [-1,0,1])for(const j of [-1,0,1]){
      const id=key(x+4*i,z+4*j);if(!buckets.has(id))buckets.set(id,[]);buckets.get(id).push(row);
    }
  }
  for(let i=0;i<360;i++){
    const z=-27+r()*157,x=i%2?r()*264-132:stream(z)+(i%4?1:-1)*(5+r()*4);
    if(clear(x,z)||trail(x,z)<2||bank(x,z)<-.78)continue;
    const y=ground(x,z),k=.48+r()*1.53;
    if(i%5===1){
      const a=r()*3,c=Math.cos(a)*2.52,s=Math.sin(a)*2.52;
      rod(w,[x-c,ground(x-c,z+s)+.32,z+s],[x+c,ground(x+c,z-s)+.39,z-s],.48,.41,'trunk');
      w.box(x,y-.25,z,5,.99,.81,'trunk',{visible:false,rotY:a});
    }else{
      plant('rock',x,y+.1,z,k,k*.83,k*.95,r()*6.28);drum(w,x,z,y-.5,y+k*.78,k*.85,'rock');
    }
  }
  // Two deep, continuous faces. Overlapping short blocks could push a cylinder
  // *into* the escarpment at the seam. Leave the fall itself flush with the rim.
  w.box(-65,-3,rim-5,26,41.24,10,'strata');
  w.collider(-144,-4,rim-12,144,33,rim).mat='rock';
  for(let j=0;j<54;j++){
    const north=j<26,x=north?-171+j*14:(j%2?1:-1)*(169+r()*19),z=north?-173-r()*14:-150+Math.floor((j-26)/2)*11;
    const height=53+r()*49;
    plant('rock',x,18,z,29+r()*13,height,32+r()*13,r()*3);
    for(let k=0;k<6;k++)plant('rock',x+r()*31-15,37,z+r()*26-13,14,height*(.32+.38*r()),17,r()*3);
  }
  for(let x=-81;x<139;x+=3.7){
    if(x<-86||Math.abs(x+65)<6)continue;
    const d=.62+1.33*r();w.box(x,5,rim+.55,3.86,33.8,1.6,'rock',trim);
    for(let j=0;j<5;j++)plant('rock',x,12+j*5.3,rim,2.7,4.53,d*1.16,r()*.12);
  }
  for(const side of [-1,1]){
    for(let i=0;i<110;i++){
      const z=-135+270*r(),x=side*(140+r()*9);tree(x,z<rim?39:ground(x,z),z,.9+r()*.86,z<97);
      const u=-139+278*r();tree(u,side<0?39:.5,side*(139+r()*6),1+r()*.7,true);
    }
    for(let j=0;j<42;j++){
      const z=-131+r()*76,x=side*(104+r()*30);tree(x,39,z,.45+.7*r(),false);
    }
  }
  for(const [x,z] of towers)lookout(w,x,z);plaza(w);
  const coarse={crown:new T.IcosahedronGeometry(1,0).scale(5.3,4,5.3).translate(0,1.4,0),
    thorn:sprays('thorn',true),brush:sprays('fern',true),reed:sprays('reed',true)};
  for(let i=0;i<5;i++)coarse['bole'+i]=bole(i,true);
  const compact={thorn:sprays('thorn',false,true),brush:sprays('fern',false,true)};
  const diffuse=new Map(),stands=[];
  function cheap(m){
    if(!m.isMeshStandardMaterial)return m;
    if(!diffuse.has(m)){
      const alt=new T.MeshLambertMaterial({color:m.color,map:m.map,vertexColors:m.vertexColors,side:m.side});
      diffuse.set(m,alt);w.ownedArt.push(alt);
    }
    return diffuse.get(m);
  }
  w.ownedArt.push(...Object.values(geo),...Object.values(coarse),...Object.values(compact));
  for(const {kind,items} of rows.values()){
    const obj=new T.InstancedMesh(geo[kind],mat[kind],items.length);
    for(let i=0;i<items.length;i++)obj.setMatrixAt(i,items[i]);
    obj.userData.keep=true;obj.castShadow=kind!=='reed'&&kind!=='brush';obj.receiveShadow=true;
    obj.computeBoundingBox();
    if(coarse[kind]){
      const full=obj.boundingBox.clone();obj.geometry=coarse[kind];obj.computeBoundingBox();
      obj.boundingBox.union(full);obj.geometry=geo[kind];
    }
    obj.boundingSphere=obj.boundingBox.getBoundingSphere(new T.Sphere());w.root.add(obj);w.ownedArt.push(obj);
    stands.push({obj,kind,casts:obj.castShadow});
  }
  // Keep collision and rustle buckets immutable. Reuse the same transforms at
  // both LODs; only change the prototype when a stand crosses a distance band.
  let preset,lastX=Infinity,lastZ=Infinity,lastFog=0;
  const groundMat=land.ground.material;
  land.setTier=q=>{
    preset=q;lastX=Infinity;
    land.ground.material=q.surface==='pbr'?groundMat:cheap(groundMat);
    for(const {obj,kind,casts} of stands){
      obj.material=q.surface==='pbr'?mat[kind]:cheap(mat[kind]);
      obj.castShadow=casts&&(kind!=='thorn'||q.surface==='pbr');
    }
  };
  w.animated.push(()=>{
    if(!preset)return;
    const {x,z}=w.game.camera.position,fog=w.scene.fog.density;
    if((x-lastX)**2+(z-lastZ)**2<1&&Math.abs(fog-lastFog)<.0005)return;
    lastX=x;lastZ=z;lastFog=fog;
    // Only reject cells entirely beyond dense fog, including screen corners.
    const far=3.9/Math.max(fog,.001);
    for(const {obj,kind} of stands){
      const {min,max}=obj.boundingBox,dist=Math.max(min.x-x,0,x-max.x)**2+Math.max(min.z-z,0,z-max.z)**2;
      obj.visible=dist<far*far;
      if(!obj.visible||!coarse[kind])continue;
      const near=preset.id==='lite'&&compact[kind]||geo[kind];
      const limit=preset.detail+(obj.geometry===near?3:0);
      obj.geometry=dist>limit*limit?coarse[kind]:near;
    }
  });
  land.trunks=trunks;land.brush=brush;
  land.rustle=(x,z)=>buckets.get(key(x,z))?.some(([u,v,k])=>(x-u)**2+(z-v)**2<(k+.18)**2)??false;
  land.density=(x,z)=>Math.min(1,(buckets.get(key(x,z))||[]).reduce((a,[u,v,k])=>a+Math.max(0,k-Math.hypot(x-u,z-v)*.76),0));
  land.surface=({x,y,z})=>{
    if(land.waterAt({x,y,z}))return 'water';
    if(z<rim||inTemple(x,z)||x>=54&&x<=128&&z>=-28&&z<=14)return 'concrete';
    if(y>ground(x,z)+.17)return 'wood';

    if(z>101||bank(x,z)<1)return 'mud';
    if(land.rustle(x,z))return 'brush';
    if(undergrowth(x,z)>.21&&trail(x,z)>1)return (Math.floor(x*3+z*7)&7)===1?'twig':'leaf';
    return 'dirt';
  };
  land.mask=p=>.56+.44*T.MathUtils.smoothstep(fallsDistance(p),3,25);
  land.sight=(a,b,d)=>{
    if(d<6||a.y>23&&b.y>23)return true;
    let loss=0;
    for(let i=2;i<d;i+=2){
      const t=i/d,x=T.MathUtils.lerp(a.x,b.x,t),z=T.MathUtils.lerp(a.z,b.z,t);
      if(z<rim||inTemple(x,z))continue;
      const h=T.MathUtils.lerp(a.y,b.y,t)-ground(x,z);
      if(h<11)loss+=undergrowth(x,z)*(h<1.65&&land.rustle(x,z)?4:1);
      if(loss>9)return false;
    }
    return true;
  };
}
