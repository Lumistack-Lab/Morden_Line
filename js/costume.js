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
  if(!gear.model&&!tint)return null;
  const cloth=mat('tarp').clone();
  if(id==='standard'&&tint)cloth.map=suitCamo();
  const plate=cloth.clone();
  cloth.side=plate.side=T.FrontSide;
  const c={id,...globalThis.localOutfits?.flags?.[id],cloth,plate,owned:[cloth,plate],paint(hex){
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
// Tailored sections: radius, depth and fore/aft centre vary with height.
function panel(parent,material,rows,arc=Math.PI,phase=0,fold=0){
  const pos=[],uv=[],idx=[],n=24;
  rows.forEach(([y,w,d,z=0,shift=0],j)=>{
    for(let i=0;i<=n;i++){
      const a=(2*i/n-1)*arc+phase,k=j*(n+1)+i;
      const r=1+fold*Math.sin(8*a+j*.38);
      pos.push(w*Math.sin(a)*r+shift,y,d*Math.cos(a)*r+z);uv.push(i/n,j/(rows.length-1));
      if(i&&j)idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
    }
  });
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const o=new T.Mesh(g,material);parent.add(o);return o;
}
export function dress(p,c){
  if(!c)return;p.costume=c;
  if(globalThis.localOutfits?.flags?.[c.id])return globalThis.localOutfits.dress(p,c);
  const kit=new T.Group();kit.name=c.id;p.torso.add(kit);
  const heavy=c.id==='guard',scout=c.id==='scout';
  const trim=new T.MeshStandardMaterial({color:0x202830,roughness:.57,side:T.DoubleSide});
  const visor=new T.MeshStandardMaterial({color:heavy?0xc4833e:scout?0x458e80:0x456075,roughness:.16,metalness:.36,side:T.DoubleSide});
  c.owned.push(trim,visor);c.cloth.side=c.plate.side=T.DoubleSide;
  panel(p.neck,trim,[[.009,.059,.062,-.024],[.044,.098,.106,-.017],[.086,.114,.132,-.012],[.103,.1,.122,-.013]],1.85,Math.PI,.025);
  panel(p.neck,trim,[[.083,.112,.13,-.012],[.111,.128,.14,-.008],[.15,.122,.13,-.007]],1.54,Math.PI);
  for(const s of [-1,1])panel(p.neck,visor,[[.096,.124,.145,-.009],[.112,.132,.148,-.009],[.139,.13,.142,-.008]],.57,Math.PI+s*.624);
  if(scout){
    panel(p.neck,c.cloth,[[-.074,.204,.164,.036],[.036,.189,.177,.025],[.167,.18,.198,.012],[.246,.153,.172,.012],[.288,.083,.112,.02],[.298,.001,.001,.02]],2.44,0,.042);
    panel(kit,c.cloth,[[.238,.048,.039,-.173,-.12],[.435,.23,.192,0,-.032],[.529,.262,.196],[.614,.15,.158]],1.56,Math.PI,.054);
    for(let j=0;j<3;j++)panel(kit,j===1?c.plate:c.cloth,[[.519,.193,.183],[.55,.206,.195],[.577,.179,.173]],Math.PI,0,.032).rotation.z=(j-1)*.23;
  }else if(heavy){
    panel(kit,c.plate,[[.43,.228,.16],[.48,.219,.185],[.62,.179,.164],[.635,.154,.143]],2.53);
    for(const s of [-1,1])for(let i=0;i<3;i++){
      const y=.365+i*.067,x=s*(.284-i*.021);
      panel(kit,i===1?c.cloth:c.plate,[[y,.097,.147,0,x],[y+.014,.101,.155,0,x],[y+.063,.085,.139,0,x],[y+.096,.043,.09,0,x-s*.031],[y+.1,.001,.001,0,x-s*.031]]);
      panel(kit,trim,[[y,.099,.149,0,x],[y+.009,.105,.156,0,x]]);
    }
  }else{
    panel(kit,c.plate,[[.473,.182,.133],[.515,.168,.16],[.58,.116,.113]],Math.PI,0,.025);
    for(const s of [-1,1]){
      const strap=panel(kit,trim,[[.339,.025,.012,-.157,s*.137],[.46,.029,.016,-.141,s*.139],[.534,.03,.04,-.089,s*.142],[.548,.026,.056,-.009,s*.14]]);
      strap.name='harness';
      panel(p.neck,c.plate,[[.027,.026,.039,0,s*.119],[.043,.038,.054,0,s*.119],[.125,.038,.054,0,s*.119],[.145,.021,.033,0,s*.119]]);
    }
  }
}
export function settleSuit(p,s,dt){if(p.costume&&globalThis.localOutfits?.flags?.[p.costume.id])globalThis.localOutfits.settleSuit(p,s,dt);}
