// World-space preview. The player sees the last physical position, not an extrapolated ground hit after the fuse expires.
import * as THREE from 'three';
import {launchState,throwStep,THROW_TICK,FUSES} from './combat.js';
const colors={frag:0xffbd56,semtex:0xe8f97f,molotov:0xff7546,flash:0xfff9dd,smoke:0x67ede8};
const MAX=1140, up=new THREE.Vector3(0,1,0);
export function predictThrow(world,type,origin,velocity,fuse=FUSES[type]){
  const sim={type,pos:origin.clone(),vel:velocity.clone(),fuse,age:0,bounces:0};
  const points=[sim.pos.clone()],contacts=[];let event='';
  for(let i=0;i<MAX-1;i++){
    const step=throwStep(sim,world);
    if(sim.impact>1.5 || step==='stick')contacts.push(sim.pos.clone());
    if(!sim.pos.equals(points[points.length-1]))points.push(sim.pos.clone());
    if(step && step!=='stick'){event=step;break;}
    if((sim.resting && type!=='smoke')||sim.stuck){event='burst';break;}
  }
  const air=!sim.stuck&&!sim.resting && type!=='molotov' && sim.pos.y>world.groundHeight(sim.pos.x,sim.pos.z,sim.pos.y,.035,.015)+.14;
  return {points,contacts,end:sim.pos,normal:sim.stuck||type==='molotov'?sim.contact||up:up,air,event,time:sim.age};
}
function dial(){
  const cv=document.createElement('canvas');cv.width=cv.height=256;const c=cv.getContext('2d');
  c.translate(128,128);c.fillStyle='#ffffff';c.strokeStyle='#fff';
  for(const r of [90,99]){c.globalAlpha=r===90 ? .9:.5;c.lineWidth=r===90?4:1.5;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();}
  for(let i=0;i<32;i++) {c.rotate(Math.PI/16);c.globalAlpha=i%4 ? .55:1;c.fillRect(-1.5,-119,3,i%4?8:23);}
  for(let i=0;i<4;i++){c.rotate(Math.PI/2);c.beginPath();c.moveTo(-12,-76);c.lineTo(0,-57);c.lineTo(12,-76);c.fill();}
  c.beginPath();c.arc(0,0,6,0,Math.PI*2);c.fill();
  const tex=new THREE.CanvasTexture(cv);tex.anisotropy=4;return tex;
}
export class ThrowArc {
  constructor(game){
    this.game=game;this.group=new THREE.Group();this.group.visible=false;game.scene.add(this.group);
    this.land=new THREE.Vector3();this.blast=new THREE.Vector3();this.last=-1;
    const geo=new THREE.BufferGeometry();this.xyz=new THREE.BufferAttribute(new Float32Array(MAX*3),3).setUsage(THREE.DynamicDrawUsage);
    this.dist=new THREE.BufferAttribute(new Float32Array(MAX),1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position',this.xyz);geo.setAttribute('along',this.dist);
    this.mat=new THREE.ShaderMaterial({uniforms:{t:{value:0},ink:{value:new THREE.Color()}},transparent:true,depthWrite:false,toneMapped:false,
      vertexShader:`attribute float along;varying float d;void main(){d=along;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying float d;uniform vec3 ink;uniform float t;void main(){float glow=1.-smoothstep(.0,.45,abs(fract(d*.36-t*1.56)-.5));gl_FragColor=vec4(ink+glow*.65,.55+.42*glow);}`});
    this.line=new THREE.Line(geo,this.mat);this.line.frustumCulled=false;this.group.add(this.line);
    this.beacons=[];
    const circle=dial();
    for(let i=0;i<8;i++){
      const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:circle,transparent:true,opacity:.96,toneMapped:false,depthWrite:false,side:THREE.DoubleSide}));
      m.renderOrder=6;this.beacons.push(m);this.group.add(m);
    }
    this.cursor=new THREE.Mesh(new THREE.SphereGeometry(.045,10,6),new THREE.MeshBasicMaterial({color:0xfffce0,depthWrite:false}));this.group.add(this.cursor);
  }
  hide(){this.group.visible=this.shown=false;this.last=-1;this.points=0;this.path=null;}
  update(){
    const g=this.game,p=g.player,s=p?.ws,held=s?.grenade;
    if(!held||held.type==='stim'||!p.alive||g.paused||s.state!=='cook')return this.hide();
    const {p:origin,vel}=launchState(g,s.throwStyle),fuse=held.fuse??FUSES[held.type],now=g.time;
    // Buffer geometry is persistent. Never leave a stale arc after a change of throw mode, fuse or viewpoint.
    const ink=this.mat.uniforms.ink.value.setHex(colors[held.type]);this.mat.uniforms.t.value=now;
    if(this.last<0 || this.type!==held.type || Math.abs(fuse-this.fuse)>=THROW_TICK || this.origin.distanceToSquared(origin)>.000001 || this.vel.distanceToSquared(vel)>.00001){
      this.last=now;this.origin=origin;this.vel=vel;this.fuse=fuse;this.type=held.type;
      const path=this.path=predictThrow(g.world,held.type,origin,vel,fuse);
      const a=path.points;this.points=a.length;this.bounces=path.contacts.length;this.land.copy(path.end);this.hasBlast=path.air;this.blast.copy(path.end);
      let distance=0;for(let i=0;i<a.length;i++){
        if(i)distance+=a[i].distanceTo(a[i-1]);this.xyz.setXYZ(i,a[i].x,a[i].y,a[i].z);this.dist.setX(i,distance);
      }
      this.length=distance;this.dist.needsUpdate=this.xyz.needsUpdate=true;this.line.geometry.setDrawRange(0,a.length);
    }
    const path=this.path;
    this.beacons.forEach((m,i)=>{
      const point=i?path.contacts[i-1]:path.end;m.visible=!!point;if(!point)return;
      m.material.color.copy(ink);m.position.copy(point);
      if(i||path.air){m.quaternion.copy(g.camera.quaternion);if(!i)m.material.color.setHex(0xff614a);}
      else{m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),path.normal);m.position.addScaledVector(path.normal,.019);}
      const dist=point.distanceTo(g.camera.position);m.scale.setScalar(i ? .18+dist*.004:(.84+dist*.019)*(1+.04*Math.sin(now*9)));
    });
    const target=(now*6)%Math.max(.01,this.length),a=path.points;let i=1;while(i<a.length-1&&this.dist.getX(i)<target)i++;
    if(a.length>1)this.cursor.position.lerpVectors(a[i-1],a[i],(target-this.dist.getX(i-1))/Math.max(1e-6,this.dist.getX(i)-this.dist.getX(i-1)));
    this.cursor.visible=a.length>1;this.group.visible=this.shown=true;
  }
}
