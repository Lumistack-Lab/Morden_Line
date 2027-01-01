// Map-space diffuse visibility, computed once from the static level. Unlike
// screen-space occlusion this can see a wall behind the camera and roofs offscreen.
// R = diffuse skylight, G = openness of the horizontal hemisphere, B = incident
// sunlight for objects not present in the world shadow map (the first person rig).
import * as T from 'three';
import {intersects} from './artCover.js';

export function bakeLightVolume(world){
  const width=world.def.size+4, n=Math.min(224,Math.ceil(width/.58)),pitch=width/n;
  // Cover the hillside and manor without stretching the existing street grid.
  const dy=world.land?1.25:.64, layers=world.land?56:26, plane=n*n,count=plane*layers;
  const solid=new Uint8Array(count),radiance=new Uint8Array(count*4);
  const grid=x=>Math.max(0,Math.min(n-1,Math.floor((x+width*.5)/pitch)));
  const mobile=new Set([...world.props||[],...world.tanks||[]].flatMap(p=>p.cols||[]));
  for(const list of [world.boxes,world.roofShades||[]])for(const b of list){
    if(!b.mat||b.panel||b.disabled||mobile.has(b)||b.mat==='glass'||b.y1<.27||b.y0>dy*layers)continue;
    const left=grid(b.x0),right=grid(b.x1),front=grid(b.z0),back=grid(b.z1);
    const y0=Math.max(0,Math.floor((b.y0+.05)/dy)),y1=Math.min(layers-1,Math.floor((b.y1-.05)/dy));
    for(let z=front;z<=back;z++)for(let x=left;x<=right;x++){
      if(b.frame&&!intersects(b.frame,(x+.5)*pitch-width*.5,(z+.5)*pitch-width*.5,pitch*.34))continue;
      for(let y=y0;y<=Math.max(y0,y1)&&y<layers;y++)solid[y*plane+z*n+x]=1;
    }
  }
  // Sweep downward with four oblique sky directions. The direct component uses
  // the actual sun vector, with a fractional offset instead of a snapped axis.
  const sun=world.sunDir, dx=sun.x*dy/(Math.max(.12,sun.y)*pitch),dz=sun.z*dy/(Math.max(.12,sun.y)*pitch);
  const sky=i=>solid[i]?0:radiance[i*4];
  for(let y=layers-1;y>=0;y--){
    const shiftX=Math.round((y+1)*dx)-Math.round(y*dx),shiftZ=Math.round((y+1)*dz)-Math.round(y*dz);
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const i=y*plane+z*n+x,k=i*4,above=i+plane;
      const fringe=y===layers-1||!x||!z||x===n-1||z===n-1;
      radiance[k]=fringe?255:Math.round(.32*sky(above)+.17*(sky(above-1)+sky(above+1)+sky(above-n)+sky(above+n)));
      const j=above+shiftX+shiftZ*n;
      radiance[k+2]=y===layers-1||x+shiftX<0||z+shiftZ<0||x+shiftX>=n||z+shiftZ>=n?255:solid[j]?0:radiance[j*4+2];
      radiance[k+3]=255;
    }
    // Four linear sweeps: smoothly decaying influence of the first obstruction.
    for(let axis=0;axis<2;axis++)for(let row=0;row<n;row++)for(let sign=-1;sign<=1;sign+=2){
      const step=axis?n:1,base=y*plane+row*(axis?1:n)+(sign<0?(n-1)*step:0);
      let distance=255;
      for(let t=0,j=base;t<n;t++,j+=step*sign){
        radiance[4*j+1]+=Math.min(63,Math.round(distance*17));
        distance=solid[j]?0:distance+pitch;
      }
    }
  }
  const texture=new T.Data3DTexture(radiance,n,n,layers);
  texture.format=T.RGBAFormat;texture.type=T.UnsignedByteType;texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return {texture,scale:new T.Vector3(1/width,1/(dy*layers),pitch),
    at(p){
      if(p.y>=dy*layers||Math.max(Math.abs(p.x),Math.abs(p.z))>=width*.5)return 1;
      return radiance[4*(grid(p.x)+grid(p.z)*n+Math.max(0,Math.floor(p.y/dy))*plane)+2]/255;
    }};
}

// The rig and VM camera both follow the player in world coordinates. Keep the
// sun and reflection probe in world space too. Only the soft fill follows the eye.
const eye=new T.Vector3(),ray=new T.Vector3();
export function lightHands(game,dt){
  const w=game.world,cam=game.camera;
  if(!w?.sun||!game.vmPass.enabled)return;
  game.vmSun.position.copy(w.sunDir);
  game.vmFill.position.set(-.5,.6,1).applyQuaternion(cam.quaternion);
  game.vmHemi.position.set(0,1,0);
  game.vmScene.environmentRotation.copy(game.scene.environmentRotation);
  const p=eye.set(0,-.18,-.28).applyQuaternion(cam.quaternion).add(cam.position);
  let vis=w.lightVolume?.at(p)??1;
  if(game.quality.surface==='pbr'){
    ray.copy(p).addScaledVector(w.sunDir,22);
    vis=w.lineBlocked(p,ray)?0:vis;
  }
  w.handLight=T.MathUtils.damp(w.handLight??vis,vis,16,Math.min(dt,.1));
  const sun=w.handLight,night=w.env.sky==='night';
  game.vmSun.color.copy(w.sun.color);game.vmSun.intensity=w.sun.intensity*(.12+.79*sun);
  game.vmHemi.color.copy(w.hemi.color);game.vmHemi.groundColor.copy(w.hemi.groundColor);
  game.vmHemi.intensity=Math.max(.56,w.hemi.intensity)*(.74+.26*sun);
  game.vmFill.intensity=w.land?0:(night?.51:.5)+.24*(1-sun);
  game.vmScene.environmentIntensity=(w.env.envIntensity??.6)*(.84+.40*sun);
}
