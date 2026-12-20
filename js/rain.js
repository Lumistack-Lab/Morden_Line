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
export function wetMap(width){
 const n=1024,span=168,bytes=new Uint8Array(n*n*4);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const p=poolAt(((i+.5)/n-.5)*span,(.5-(j+.5)/n)*span),k=(j*n+i)*4;
  bytes[k]=Math.round(255*p);bytes[k+1]=Math.round(186-149*p);bytes[k+3]=255;
 }
 const t=new T.DataTexture(bytes,n,n);t.repeat.setScalar(5/span);t.offset.setScalar(.5-width/(2*span));
 t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;
}
export function rain(scene,world,tier){
 const [N,cap]=({lite:[1200,64],medium:[1800,112],high:[3000,180],cinema:[3900,256]})[tier];
 const rng=mulberry32(17311),pos=new Float32Array(6*N),geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));
 const obj=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xb6d3fc,transparent:true,opacity:.35,depthWrite:false}));
 function batch(g,opacity){
  const m=new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity,side:T.DoubleSide,blending:T.AdditiveBlending});
  const a=new T.InstancedMesh(g,m,cap);a.count=0;a.instanceMatrix.setUsage(T.DynamicDrawUsage);return a;
 }
 const rings=batch(new T.RingGeometry(.78,1,16).rotateX(-Math.PI/2),.54);
 const jets=batch(new T.ConeGeometry(1,1,6,1,true).rotateX(Math.PI),.7);
 const all=[obj,rings,jets];for(const a of all){a.frustumCulled=false;scene.add(a);}
 const hits=Array.from({length:cap},()=>({age:1,wet:0})),m=new T.Matrix4(),color=new T.Color();
 let cursor=0,lastX,lastZ,vx=0,vz=0;
 for(let i=0;i<N;i++){
  const r=i%3===0?10:27;
  pos[i*6]=(rng()*2-1)*r;pos[i*6+1]=rng()*25;pos[i*6+2]=(rng()*2-1)*r;
 }
 function step(dt,c){
  if(!(dt>0))return;
  let dx=c.x-(lastX??c.x),dz=c.z-(lastZ??c.z);lastX=c.x;lastZ=c.z;
  if(Math.hypot(dx,dz)>Math.max(2,dt*32)){dx=dz=vx=vz=0;for(const hit of hits)hit.age=1;}
  const s=1-Math.exp(-dt*16);vx+=s*(T.MathUtils.clamp(dx/dt,-16,16)-vx);vz+=s*(T.MathUtils.clamp(dz/dt,-16,16)-vz);
  obj.position.set(c.x,0,c.z);
  for(let i=0;i<N;i++){
   const j=i*6,r=i%3===0?10:27,exposure=.024+.009*(i%7)/6;
   let x=pos[j]+dt*.65-dx,z=pos[j+2]-dz,y=pos[j+1]-22*exposure-dt*22;
   if(Math.abs(x)>r)x-=Math.sign(x)*2*r;
   if(Math.abs(z)>r)z-=Math.sign(z)*2*r;
   if(y<=0){
    if(x*x+z*z<100){
     const X=c.x+x+(.65-vx)*exposure,Z=c.z+z-vz*exposure,h=world.groundHeight(X,Z,100,.025,0);
     if(h<.2){
      const hit=hits[cursor];cursor=(cursor+1)%cap;
      hit.x=X;hit.z=Z;hit.y=h+.016;hit.age=0;hit.wet=h<.01?poolAt(X,Z):0;
     }
    }
    y+=25;x=(rng()*2-1)*r;z=(rng()*2-1)*r;
   }
   pos[j]=x;pos[j+1]=y+22*exposure;pos[j+2]=z;
   pos[j+3]=x+(.65-vx)*exposure;pos[j+4]=y;pos[j+5]=z-vz*exposure;
  }
  geo.attributes.position.needsUpdate=true;
  rings.count=jets.count=0;
  for(const hit of hits){
   const t=hit.age/(.21+.21*hit.wet);if(t>=1)continue;
   const size=.018+(.105+.125*hit.wet)*Math.sqrt(t);
   m.makeScale(size,1,size).setPosition(hit.x,hit.y,hit.z);rings.setMatrixAt(rings.count,m);
   rings.setColorAt(rings.count++,color.setRGB(.42,.7,1).multiplyScalar((1-t)**2*(.52+hit.wet)));
   if(hit.age<.1){
    const h=.075*(1-hit.age*10);m.makeScale(.032,h,.032).setPosition(hit.x,hit.y+h/2,hit.z);
    jets.setMatrixAt(jets.count,m);jets.setColorAt(jets.count++,color.setRGB(.48,.75,1).multiplyScalar(1-hit.age*10));
   }
   hit.age+=dt;
  }
  for(const a of [rings,jets]){a.instanceMatrix.needsUpdate=true;if(a.instanceColor)a.instanceColor.needsUpdate=true;}
 }
 function dispose(){for(const a of all){scene.remove(a);a.geometry.dispose();a.material.dispose();a.dispose?.();}}
 return {kind:'rain',tier,step,dispose,obj,pos,N,rings,jets};
}
