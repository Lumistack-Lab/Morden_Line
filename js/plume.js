// View-aligned slices: hardware depth tests every layer against opaque geometry,
// including when the camera is inside. One draw per plume, no frame history.
import * as THREE from 'three';
import {intersects} from './artCover.js';
const N=21,H=11,plane=N*H,mid=N>>1;
const clamp=THREE.MathUtils.clamp;
export function fillPlume(world,p,radius){
  // Narrow smoke barrages still have to cover a standing player's eyes.
  const cell=radius/10,dy=clamp(cell,.34,.55),data=new Uint8Array(N*plane*4);
  const distance=new Int16Array(N*plane).fill(-1),q=new Int16Array(N*plane);
  const x0=p.x-mid*cell,z0=p.z-mid*cell,y0=p.y-.04;
  // Rasterize nearby slabs once. Player collision ignores thin floors, but a
  // solid ceiling must separate smoke even if it falls between voxel centres.
  if(world?.boxes){
    const ids=world._gatherBoxes?.(x0,z0,p.x+radius,p.z+radius,y0,y0+H*dy);
    const count=ids?world._candCount:world.boxes.length;
    for(let k=0;k<count;k++){
      const b=world.boxes[ids?ids[k]:k];
      if(b.disabled||b.y1<=y0+.01||b.y0>=y0+(H-1)*dy)continue;
      const xa=Math.max(1,Math.round((b.x0-x0)/cell)),xb=Math.min(N-2,Math.round((b.x1-x0)/cell));
      const za=Math.max(1,Math.round((b.z0-z0)/cell)),zb=Math.min(N-2,Math.round((b.z1-z0)/cell));
      const ya=Math.max(0,Math.floor((b.y0-y0)/dy)),yb=Math.min(H-2,Math.floor((b.y1-y0)/dy));
      for(let z=za;z<=zb;z++)for(let x=xa;x<=xb;x++){
        if(b.frame&&!intersects(b.frame,x0+x*cell,z0+z*cell,cell*.5))continue;
        for(let y=ya;y<=yb;y++)distance[x+y*N+z*plane]=-2;
      }
    }
  }else if(world?.solidAt){
    for(let z=1;z<N-1;z++)for(let x=1;x<N-1;x++)for(let y=0;y<H-1;y++){
      if(world.solidAt(x0+x*cell,y0+(y+.5)*dy,z0+z*cell,cell*.5))distance[x+y*N+z*plane]=-2;
    }
  }
  let start=mid+mid*plane,tail=0;
  if(distance[start]===-2){
    const free=[start+N,start+1,start-1,start+plane,start-plane].find(i=>distance[i]===-1);
    if(free!=null)start=free;
  }
  distance[start]=0;q[tail++]=start;
  const seed=p.x*1.73+p.z*.59;
  for(let head=0;head<tail;head++){
    const i=q[head],x=i%N,z=Math.floor(i/plane),y=Math.floor(i/N)%H,d=distance[i];
    if(!x||x===N-1||!z||z===N-1||y===H-1||d>18)continue;
    const a=x-mid,b=z-mid;
    const billow=Math.sin(a*.95+seed+y*.45)*.85+Math.cos(b*.89-seed-y*.39)*.85+Math.sin((a+b)*.64+y*.65)*.59;
    const rim=Math.max(Math.hypot(a,b,Math.max(0,y-2)*1.28),d*.57);
    const density=clamp((9.2+billow-rim)*.48,0,1);
    data[4*i]=255*density;data[4*i+1]=Math.min(255,13*d);data[4*i+3]=255;
    for(const j of [i-1,i+1,i+plane,i-plane,i+N,y?i-N:-1]){
      if(distance[j]!==-1)continue;
      distance[j]=d+1;q[tail++]=j;
    }
  }
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
    let shade=0;
    for(let y=H-1;y>=0;y--){
      const i=(x+y*N+z*plane)*4;
      data[i+2]=255*Math.exp(-shade*.28);shade+=data[i]/255;
    }
  }
  return {data,cell,dy,y0};
}
export function plumeDepth(c,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz);
  if(!l)return 0;
  const x=c.pos.x-a.x,y=c.pos.y+2-a.y,z=c.pos.z-a.z;
  const t=clamp((x*dx+y*dy+z*dz)/l,0,l),r=c.maxR+2;
  if((x-t*dx/l)**2+(y-t*dy/l)**2+(z-t*dz/l)**2>r*r)return 0;
  const f=c.field,step=Math.min(f.cell,f.dy)*.85;
  let depth=0;
  for(let s=Math.max(0,t-r)+step*.5;s<Math.min(l,t+r);s+=step){
    const ix=mid+Math.round((dx*s/l-x)/f.cell),iz=mid+Math.round((dz*s/l-z)/f.cell),iy=Math.floor((a.y+dy*s/l-f.y0)/f.dy);
    if(ix<0||ix>=N||iy<0||iy>=H||iz<0||iz>=N)continue;
    const i=(ix+iy*N+iz*plane)*4;
    depth+=step*f.data[i]/255*clamp((c.t-f.data[i+1]/255)*3,0,1)*clamp((c.dur-c.t)/1.8,0,1);
    if(depth>1.45)break;
  }
  return depth;
}
export function ignite(fx,pos,dur,maxR){
  const world=fx.game.world,field=fillPlume(world,pos,maxR);
  const map=new THREE.Data3DTexture(field.data,N,H,N);
  map.minFilter=map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
  const low=['lite','medium'].includes(fx.game.settings?.quality),layers=low?14:24;
  const span=new THREE.Vector3(N*field.cell,H*field.dy,N*field.cell);
  // Keep RGB source-over, but multiply destination alpha by transmittance.
  // The world lighting pass can then attenuate AO behind smoke without a second draw.
  const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
    blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    uniforms:{field:{value:map},turbulence:{value:fx.texSmokeNoise},span:{value:span},age:{value:0},life:{value:dur},
      layers:{value:layers},haze:{value:fx.scene.fog?.color||new THREE.Color(0x889099)},fogK:{value:fx.scene.fog?.density||0},
      ambient:{value:(world?.env?.sky==='night'?.48:1)*(.6+.4*(world?.lightVolume?.at(pos)??1))}},
    vertexShader:`uniform vec3 span; uniform float layers;
      varying vec3 uvw; varying float travel,stepSize;
      void main(){
        vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
        mat3 axes=transpose(mat3(viewMatrix));
        vec3 halfSize=vec3(dot(abs(axes[0]),span),dot(abs(axes[1]),span),dot(abs(axes[2]),span))*.5;
        stepSize=halfSize.z*2./layers;
        vec3 v=vec3(position.xy*halfSize.xy,(float(gl_InstanceID)+.5)*stepSize-halfSize.z);
        uvw=.5+(axes*v)/span;
        vec4 mv=center+vec4(v,0.);travel=length(mv.xyz);gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`uniform highp sampler3D field; uniform sampler2D turbulence;
      uniform float age,life,ambient,fogK;uniform vec3 haze,span;
      varying vec3 uvw;varying float travel,stepSize;
      void main(){
        if(any(lessThan(uvw,vec3(0.)))||any(greaterThan(uvw,vec3(1.))))discard;
        vec4 f=texture(field,uvw);if(f.r<.01)discard;
        vec3 p=uvw*span; p.y-=age*.34;
        vec3 n=texture2D(turbulence,(p.xy+p.z*vec2(.6,-.41))*.148+vec2(age*.024,0.)).rgb;
        float swirl=texture2D(turbulence,(p.zy-p.x*.43)*.22+n.rg*.08-vec2(age*.035,0.)).g;
        float billow=clamp(.5+(n.r*.52+swirl*.35+n.b*.13-.5)*1.85,0.,1.);
        float density=smoothstep(.1,.96,f.r+(billow-.5)*.94)*smoothstep(f.g,f.g+.33,age)*smoothstep(0.,1.8,life-age);
        float alpha=1.-exp(-density*stepSize*1.82);
        vec3 color=mix(vec3(.055,.063,.074),vec3(.54,.565,.58),f.b*.74+billow*.48)*ambient;
        float fog=travel*fogK;
        gl_FragColor=vec4(mix(color,haze,1.-exp(-fog*fog)),alpha);
      }`});
  const geo=new THREE.InstancedBufferGeometry(),quad=new THREE.PlaneGeometry(2,2);
  geo.index=quad.index;geo.attributes=quad.attributes;geo.instanceCount=layers;
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(),span.length()*.5);
  const core=new THREE.Mesh(geo,mat);core.position.set(pos.x,field.y0+span.y*.5,pos.z);fx.scene.add(core);
  return {pos:pos.clone(),field,core,dur,maxR,t:0,dispose(){core.removeFromParent();mat.dispose();map.dispose();geo.dispose();}};
}
