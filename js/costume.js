import * as T from 'three';
import {mat} from './materials.js';
import {modelId,tintOf,baseTint} from './operators.js';

let camoMap;
function suitCamo(){
  if(camoMap)return camoMap;
  const cv=document.createElement('canvas');cv.width=cv.height=128;
  const g=cv.getContext('2d');g.fillStyle='#d2d2d2';g.fillRect(0,0,128,128);
  let seed=7;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  const shades=['#f5f5f5','#bdbdbd','#8e8e8e'];
  for(let i=0;i<26;i++){
    const x=rnd()*128,y=rnd()*128,a=5+rnd()*15,b=4+rnd()*10,rot=rnd()*Math.PI;
    g.fillStyle=shades[i%3];
    for(const ox of [-128,0,128])for(const oy of [-128,0,128]){
      g.beginPath();g.ellipse(x+ox,y+oy,a,b,rot,0,Math.PI*2);g.fill();
    }
  }
  camoMap=new T.CanvasTexture(cv);
  camoMap.wrapS=camoMap.wrapT=T.RepeatWrapping;
  camoMap.colorSpace=T.SRGBColorSpace;
  camoMap.anisotropy=4;
  return camoMap;
}
// Colour changes mutate only this actor's textiles. GPU textures stay shared.
export function makeSuit(gear){
  const id=modelId(gear.model),tint=tintOf(gear.tint);
  if(id==='standard'&&!tint)return null;
  const cloth=mat('tarp').clone();
  if(id==='standard'&&tint)cloth.map=suitCamo();
  const plate=cloth.clone();
  cloth.side=plate.side=T.FrontSide;
  const c={id,cloth,plate,owned:[cloth,plate],paint(hex){
    cloth.color.set(tintOf(hex)||baseTint(id));this.skin?.color.copy(cloth.color);plate.color.copy(cloth.color).multiplyScalar(.52);
  }};
  c.paint(tint);return c;
}
export function releaseSuit(p){
  if(!p)return;
  p.costume?.owned.forEach(m=>m.dispose());
  // Do not dispose shared weapon geometry or the floating name marker.
  p.hips.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.geometry&&!o.userData.shared){
    for(let parent=o;parent;parent=parent.parent)if(parent===p.gun)return;
    o.geometry.dispose();
  }});
  p.flash?.material.dispose();
}
const V=T.Vector3;
function mesh(parent,g,m,x,y,z){const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;}
function oval(parent,m,x,y,z,a,b,c){
  const o=mesh(parent,new T.SphereGeometry(1,16,12),m,x,y,z);o.scale.set(a,b,c);return o;
}
function solid(c,color,roughness=.66){
  const m=new T.MeshStandardMaterial({color,roughness});c.owned.push(m);return m;
}
function band(parent,m,r,w,y){
  const o=mesh(parent,new T.TorusGeometry(r,w,7,24),m,0,y,0);o.rotation.x=Math.PI/2;o.scale.y=.83;return o;
}
function ear(parent,m,s,x,y,scale){
  const shape=new T.Shape();shape.moveTo(-.089,0);shape.quadraticCurveTo(-.014,.085,.044,.157);
  shape.quadraticCurveTo(.069,.176,.073,.129);shape.lineTo(.083,-.012);shape.quadraticCurveTo(0,-.039,-.089,0);
  const g=new T.ExtrudeGeometry(shape,{depth:.034,bevelThickness:.008,bevelSize:.007,bevelSegments:2,curveSegments:6});
  const o=mesh(parent,g,m,s*x,y,scale===1?-.045:-.056);o.scale.set(s*scale,scale,scale);return o;
}
function lynx(p,c){
  const {neck,hips,torso}=p,hair=solid(c,0x302b40),cream=solid(c,0xffdfc4),pink=solid(c,0xf39b99),jade=solid(c,0x62d9bb,.21);
  // Narrower jacket, tapered limbs and flared hem. Only rendered meshes are
  // resized; the skeleton, weapon, elbow solver and damage volumes are untouched.
  for(const o of torso.children)if(o.isMesh){o.scale.x*=.83;o.scale.z*=.88;}
  for(const a of p.arms)for(const node of [a.upper,a.lower])for(const o of node.children){o.scale.x*=.86;o.scale.z*=.86;}
  for(const l of [p.legL,p.legR])for(const o of l.leg.children)if(o.isMesh)o.scale.x*=.84;
  const coat=mesh(torso,new T.CylinderGeometry(.155,.244,.237,22,1,true),c.cloth,0,.001,0);coat.scale.z=.72;
  const belt=band(torso,c.plate,.171,.028,.105);belt.scale.y=.78;
  oval(neck,hair,0,.123,.022,.153,.164,.142);
  oval(neck,cream,0,.101,-.046,.128,.124,.114);
  c.ears=[];c.tail=[];
  for(const s of [-1,1]){
    const pivot=new T.Group();neck.add(pivot);pivot.position.set(.092*s,.221,0);c.ears.push(pivot);
    ear(pivot,hair,s,0,0,1);ear(pivot,pink,s,.013,.015,.67);
    const lock=oval(neck,hair,s*.124,.058,.014,.043,.181,.102);lock.rotation.x=-.21;
    const fringe=oval(neck,hair,s*.058,.204,-.113,.083,.059,.051);fringe.rotation.z=s*.33;
    oval(neck,hair,s*.05,.11,-.15,.025,.034,.011);
    oval(neck,jade,s*.05,.105,-.16,.017,.023,.006);
    oval(neck,hair,s*.05,.108,-.165,.005,.019,.003);
    oval(neck,cream,s*.05+.007,.119,-.17,.005,.005,.003);
    for(let j=0;j<2;j++)oval(neck,c.plate,s*.089,.072-j*.014,-.124,.016,.003,.004).rotation.z=s*.24;
  }
  oval(neck,pink,0,.068,-.156,.01,.006,.005);
  let parent=hips;
  for(let i=0;i<9;i++){
    const joint=new T.Group();joint.position.set(0,i?0:.02,i?.103:.143);parent.add(joint);
    const r=.047-i*.0018;oval(joint,i>6?cream:i===5?c.cloth:hair,0,0,.051,r,r,.078);
    parent=joint;c.tail.push(joint);
  }
}
function grub(p,c){
  // Keep hands, weapon and the original pose rig; replace the humanoid shell.
  for(const o of [...p.torso.children,...p.neck.children,...p.hips.children])if(o.isMesh)o.visible=false;
  for(const o of [p.legL.leg,p.legR.leg,p.neck,...p.arms.flatMap(a=>[a.upper,a.lower])])o.visible=false;
  const root=new T.Group();p.hips.add(root);root.name='grub';c.rings=[];
  const pearl=solid(c,0xfff2d5),eye=solid(c,0x291e29,.19),mouth=solid(c,0x74523e);
  const skin=solid(c,0xffffff,.46);skin.color.copy(c.cloth.color);c.skin=skin;
  for(let i=0;i<11;i++){
    const r=new T.Group();root.add(r);c.rings.push(r);
    const radius=[.202,.249,.233,.217,.242,.255,.247,.24,.227,.209,.196][i];
    const body=oval(r,skin,0,0,0,radius,i===10?.197:.152,radius*.91);
    if(i===0){body.scale.set(.215,.109,.268);body.position.z=.042;}
    if(i===10){
      for(const s of [-1,1]){
        oval(r,eye,.084*s,.021,-.151,.034,.043,.023);
        oval(r,pearl,.084*s-.01,.035,-.173,.009,.011,.006);
        oval(r,mouth,.034*s,-.056,-.17,.03,.019,.015).rotation.z=s*.22;
        oval(r,c.plate,.094*s,.161,-.023,.029,.061,.029).rotation.z=-s*.35;
      }
    }else if(i%2)for(const s of [-1,1])oval(r,c.plate,s*radius*.986,.004,0,.009,.024,.029);
  }
  c.air=false;c.age=2;c.base=new V();c.top=new V();c.mid=new V();c.foot=new V();c.inverse=new T.Matrix4();
}
export function dress(p,c){
  if(!c)return;
  p.costume=c;
  if(c.id==='cat')lynx(p,c);
  if(c.id==='grub')grub(p,c);
  if(c.id==='scout'||c.id==='guard'){
    const kit=new T.Group();p.torso.add(kit);kit.name=c.id;
    if(c.id==='scout'){
      const hood=mesh(p.neck,new T.SphereGeometry(.176,20,14,-.46,Math.PI+ .92),c.cloth,0,.094,.021);
      hood.scale.set(1,1.21,1.02);hood.material.side=T.DoubleSide;
      for(let j=0;j<3;j++)band(kit,j===1?c.plate:c.cloth,.16-j*.009,.042,.518+j*.035).rotation.y=(j-1)*.19;
      const flap=mesh(kit,new T.ConeGeometry(.107,.29,4),c.cloth,-.093,.42,-.17);flap.rotation.z=2.88;flap.scale.z=.33;
    }else{
      band(kit,c.plate,.177,.055,.55);
      for(const s of [-1,1])for(let i=0;i<3;i++){
        const shell=oval(kit,i===1?c.cloth:c.plate,s*(.241+.026*i),.507-.055*i,0,.117,.065,.169);
        shell.rotation.z=-s*.26;
      }
      mesh(kit,new T.BoxGeometry(.37,.062,.11),c.cloth,0,.401,-.137);
    }
  }
}
export function settleSuit(p,s,dt){
  const c=p.costume;if(!c)return;
  const t=p._t||0,walk=Math.min(1,(s.speed||0)/5);
  if(c.tail){
    const still=s.dead?0:1;
    c.tail.forEach((joint,i)=>{
      joint.rotation.x=i===0?.52-(s.air?.63:0)-.76*(s.prone||0):-.14+.082*Math.sin(t*3-i*.32)*still;
      joint.rotation.y=(.113+.115*walk)*Math.sin(t*2.7-i*.3)*still+.058;
    });
    c.ears.forEach((o,i)=>o.rotation.z=still*(.045*Math.sin(t*2.1+i)+.16*Math.pow(Math.max(0,Math.cos(t*2.9+i)),28)));
  }
  if(!c.rings)return;
  const air=!!s.air&&!s.ride&&!s.dead;
  if(air!==c.air){c.air=air;c.age=0;}else c.age+=Math.min(dt,.1);
  // Anchor the soft body between the animated feet and neck in hip space.
  // Use a decaying travelling wave on take-off and an inverted one on impact.
  p.hips.updateWorldMatrix(true,true);c.inverse.copy(p.hips.matrixWorld).invert();
  const local=(v,node)=>v.setFromMatrixPosition(node.matrixWorld).applyMatrix4(c.inverse);
  local(c.base,p.legL.foot).lerp(local(c.foot,p.legR.foot),.5);
  local(c.top,p.neck);c.top.y+=.102;
  c.mid.set(0,-.03,.06);
  const flat=s.dead||s.prone>.4||s.slide;
  if(!flat){c.base.y=air?-.72:.109-p.hips.position.y;c.base.z=.035;}
  for(let i=0;i<c.rings.length;i++){
    const r=c.rings[i],u=i/10,v=1-u,age=Math.max(0,c.age-u*.048);
    const recoil=flat?0:(air?.17*Math.sin(age*21)*Math.exp(-age*2.7):-.215*Math.sin(age*28)*Math.exp(-age*6.5));
    const wave=s.dead?0:Math.sin(3.2*t-i*.65);
    r.position.copy(c.base).multiplyScalar(v*v).addScaledVector(c.mid,2*u*v).addScaledVector(c.top,u*u);
    r.position.x+=wave*(.011+walk*.038+Math.abs(recoil)*.14);
    r.position.y+=recoil*u+.006*wave;
    const stretch=1+recoil*.68+.016*wave;
    r.scale.set(1/Math.sqrt(stretch),stretch,1/Math.sqrt(stretch));
    r.rotation.z=wave*.054;
    if(i===10)r.quaternion.copy(p.torso.quaternion).multiply(p.neck.quaternion);
  }
}
