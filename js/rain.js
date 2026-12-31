import * as T from 'three';
import {mulberry32} from './util.js';
function hash(x,z){
 let n=Math.imul(x,374761393)+Math.imul(z,668265263);
 n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
}
function noise(x,z){
 const i=Math.floor(x),j=Math.floor(z);let a=x-i,b=z-j;
 a*=a*(3-2*a);b*=b*(3-2*b);
 return (1-b)*((1-a)*hash(i,j)+a*hash(i+1,j))+b*((1-a)*hash(i,j+1)+a*hash(i+1,j+1));
}
export function poolAt(x,z){
 const u=.81*x-.59*z+3.8*noise(x*.19+3,z*.19),v=.59*x+.81*z+4*noise(z*.16,x*.16-11);
 const f=.52*noise(u*.29,v*.43)+.28*noise(v*.88,u*.65)+.14*noise(u*1.61,v*1.9)+.06*noise(v*4,u*4);
 return T.MathUtils.smoothstep(f,.49,.625);
}
// Top face UV is (x,-z)/5 + halfWidth/5. SSR uses the same linear mask.
export function wetMap(width,span=168){
 // Retain the original texel density over traversable ground, not the distant apron.
 const n=Math.min(4,Math.ceil(span/84))*512,bytes=new Uint8Array(n*n*4);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const p=poolAt(((i+.5)/n-.5)*span,(.5-(j+.5)/n)*span),k=(j*n+i)*4;
  bytes[k]=Math.round(255*p);bytes[k+1]=Math.round(186-149*p);bytes[k+3]=255;
 }
 const t=new T.DataTexture(bytes,n,n);t.repeat.setScalar(5/span);t.offset.setScalar(.5-width/(2*span));
 t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;
}
export function rain(scene,world,tier){
 const tiers={lite:[2400,160],medium:[2600,180],high:[3200,216],cinema:[3900,256]};
 let [N,cap]=tiers[tier];
 const rng=mulberry32(17311),pos=new Float32Array(6*3900),geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));
 const obj=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xb6d3fc,transparent:true,opacity:.32,depthWrite:false}));
 function batch(g,opacity,n){
  const m=new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity,side:T.DoubleSide,blending:T.AdditiveBlending});
  m.forceSinglePass=true;
  const a=new T.InstancedMesh(g,m,n);a.count=0;a.instanceMatrix.setUsage(T.DynamicDrawUsage);return a;
 }
 const rings=batch(new T.RingGeometry(.914,1,24).rotateX(-Math.PI/2),.48,600);
 const jets=batch(new T.OctahedronGeometry(1),.64,1600);
 const runoff=batch(new T.PlaneGeometry(1,1),.24,900),drips=batch(new T.OctahedronGeometry(1),.55,240);
 const all=[obj,rings,jets,runoff,drips];for(const a of all){a.frustumCulled=false;scene.add(a);}
 const hits=Array.from({length:288},()=>({age:2,wet:0})),m=new T.Matrix4(),color=new T.Color();
 const pipes=(world.drains||[]).map(d=>({...d,phase:rng(),period:.94+rng()*.91}));
 // Cache the exposed surface in half-metre cells, not one tower query per streak per frame.
 const span=Math.ceil((world.half||80)+30)*2,side=span*2;
 const roofs=new Float32Array(side*side).fill(-1),progress=new Float32Array(3900);
 function roof(x,z){
  if(!world.def)return world.groundHeight(x,z,150,.025,0);
  const u=Math.floor(x*2)+span,v=Math.floor(z*2)+span;
  if(u<0||v<0||u>=side||v>=side)return 0;
  const k=u+v*side;
  if(roofs[k]<0)roofs[k]=world.groundHeight((u-span+.5)*.5,(v-span+.5)*.5,150,.025,0);
  return roofs[k];
 }
 let cursor=0,action=0,clock=0,lastX,lastZ,vx=0,vz=0;
 function budget(id){tier=id;[N,cap]=tiers[id];geo.setDrawRange(0,N*2);}
 budget(tier);
 function contact(x,y,z,wet,type,angle=0){
  const h=hits[type>1?256+(action++%32):cursor++%cap];
  h.x=x;h.z=z;h.y=y+.012;h.age=0;h.wet=wet;h.type=type;h.angle=angle;h.seed=rng();
 }
 function splash(p,kind,yaw=0){
  if(Math.abs(p.y)>.025||world.groundHeight(p.x,p.z,150,.025,0)>.025)return false;
  const wet=poolAt(p.x,p.z);if(wet<.18)return false;
  contact(p.x,0,p.z,wet,kind==='bullet'?3:2,yaw);return true;
 }
 function streams(c,dt){
  clock+=dt;runoff.count=drips.count=0;
  for(const d of pipes){
   const {x,y,z,nx,nz,phase,period}=d,dist=(x-c.x)**2+(z-c.z)**2;
   if(dist>Math.min(1600,cap*9))continue;
   const t=clock/period+phase;
   for(let j=0;j<(cap>120?4:2);j++){
    const u=(t*.24+j*.37)%1,len=(.7+phase)*Math.min(1,(1-u)*y),off=.18*Math.sin(phase*8+j*4)+.011*Math.sin(u*19);
    m.makeRotationY(nx?Math.PI/2:0).scale(scale.set(.014+.024*phase,len,1)).setPosition(x+nz*off,y*(1-u)-len*.5,z+nx*off);
    runoff.setMatrixAt(runoff.count,m);runoff.setColorAt(runoff.count++,color.setRGB(.42,.64,.86).multiplyScalar(.52+.3*Math.sin(u*9+j)));
   }
   const fall=Math.sqrt(y/4.905),X=x+nx*.24,Z=z+nz*.24;
   for(let j=0;j<2;j++){
    const age=(t%1+j)*period;
    if(age>=fall){
     if(age-dt<fall){const h=world.groundHeight(X,Z,150,.025,0);if(h<.2)contact(X,h,Z,.68,1);}
     continue;
    }
    if(drips.count>=240)break;
    m.makeScale(.014,.028+.055*age,.014).setPosition(x+nx*.24*age/fall,y-4.905*age*age,z+nz*.24*age/fall);
    drips.setMatrixAt(drips.count++,m);
   }
  }
 }
 const scale=new T.Vector3(),dropR=new Float32Array(3900),dropE=new Float32Array(3900),splashMeshes=[];
 for(let i=0;i<3900;i++){
  const r=i%3===0?10:27;
  const j=i*6,exposure=.024+.009*(i%7)/6;
  dropR[i]=r;dropE[i]=exposure;
  pos[j]=(rng()*2-1)*r;pos[j+1]=progress[i]=rng()*25;pos[j+2]=(rng()*2-1)*r;
  // Paused frames may draw the expanded range before the first simulation tick.
  pos[j+3]=pos[j]+.65*exposure;pos[j+4]=pos[j+1]-22*exposure;pos[j+5]=pos[j+2];
 }
 for(const a of [rings,jets,runoff])a.setColorAt(0,color);
 splashMeshes.push(rings,jets,runoff,drips);
 function step(dt,c){
  if(!(dt>0))return;
  let dx=c.x-(lastX??c.x),dz=c.z-(lastZ??c.z);lastX=c.x;lastZ=c.z;
  if(Math.hypot(dx,dz)>Math.max(2,dt*32)){dx=dz=vx=vz=0;for(const hit of hits)hit.age=1;}
  const s=1-Math.exp(-dt*16);vx+=s*(T.MathUtils.clamp(dx/dt,-16,16)-vx);vz+=s*(T.MathUtils.clamp(dz/dt,-16,16)-vz);
  const base=Math.max(0,c.y-8);
  obj.position.set(c.x,base,c.z);streams(c,dt);
  for(let i=0;i<N;i++){
   const j=i*6,r=dropR[i],exposure=dropE[i];
   let x=pos[j]+dt*.65-dx,z=pos[j+2]-dz,y=progress[i]-22*exposure-dt*22;
   if(x>r)x-=2*r;else if(x<-r)x+=2*r;
   if(z>r)z-=2*r;else if(z<-r)z+=2*r;
   const X=c.x+x+(.65-vx)*exposure,Z=c.z+z-vz*exposure,h=roof(X,Z);
   if(y+base<=h && y+base+dt*22>h && Math.abs(h-c.y)<5 && x*x+z*z<100){
    contact(X,h,Z,h<.01?poolAt(X,Z):0,0);
   }
   if(y<=0){y+=25;x=(rng()*2-1)*r;z=(rng()*2-1)*r;}
   progress[i]=y+22*exposure;
   const covered=y+base<=(y>25-dt*22?roof(c.x+x,c.z+z):h);
   pos[j]=x;pos[j+1]=progress[i];pos[j+2]=z;
   pos[j+3]=covered?x:x+(.65-vx)*exposure;pos[j+4]=covered?progress[i]:y;pos[j+5]=covered?z:z-vz*exposure;
  }
  const pa=geo.attributes.position;pa.clearUpdateRanges();pa.addUpdateRange(0,N*6);pa.needsUpdate=true;
  rings.count=jets.count=0;
  for(const hit of hits){
   const {x,y,z,wet,age,type,angle,seed}=hit;
   if(age>=1)continue;
   const life=[.19+.23*wet,.36,.53,.61][type],t=age/life;
   if(t>=1){hit.age=2;continue;}
   const size=.012+(.056+.094*wet)*[1,1.28,2.4,2.9][type]*(.78+.44*seed)*(1-(1-t)**1.5);
   for(let j=0;j<1+Number(wet>.5&&t>.19);j++){
    const r=size*(j?.68:1);
    m.makeRotationY(angle).scale(scale.set(r,1,r*(type===2?1.32:.93+.14*seed))).setPosition(x,y,z);
    rings.setMatrixAt(rings.count,m);rings.setColorAt(rings.count++,color.setRGB(.51,.74,1).multiplyScalar((1-t)**1.65*(.34+wet)*(j?.47:1)));
   }
   // Each droplet makes one ballistic arc. No bounce or shared rising cone.
   const count=[seed>.68?3:1,4,9,16][type];
   for(let j=0;j<count&&jets.count<1600;j++){
    const f=(seed+j*.618)%1,up=[.49,.74,1.36,2.45][type]*(.46+.54*f),dy=age*(up-4.905*age);
    if(dy<=0)continue;
    const a=angle+(type===2?(f-.5)*2.6:seed*6.28+j*2.4),reach=(.005+age*[.32,.42,1.34,.93][type])*(1.3-.67*f);
    const radius=(type>1?.012:.007)*(1.2-.46*f);
    m.makeScale(radius,radius*(1+Math.abs(up-9.81*age)),radius).setPosition(x+Math.sin(a)*reach,y+dy,z+Math.cos(a)*reach);
    jets.setMatrixAt(jets.count,m);jets.setColorAt(jets.count++,color.setRGB(.65,.83,1).multiplyScalar((1-t)*(.66+wet*.45)));
   }
   hit.age+=dt;
  }
  // 只上传当前活跃实例区间；空实例集不触发整块缓冲重传。
  for(const a of splashMeshes){
   if(a.count>0){
    a.instanceMatrix.clearUpdateRanges();a.instanceMatrix.addUpdateRange(0,a.count*16);a.instanceMatrix.needsUpdate=true;
    if(a.instanceColor){a.instanceColor.clearUpdateRanges();a.instanceColor.addUpdateRange(0,a.count*3);a.instanceColor.needsUpdate=true;}
   }
  }
 }
 function dispose(){for(const a of all){scene.remove(a);a.geometry.dispose();a.material.dispose();a.dispose?.();}}
 return {kind:'rain',get tier(){return tier},get N(){return N},step,budget,splash,dispose,obj,pos,rings,jets,drips,runoff};
}
