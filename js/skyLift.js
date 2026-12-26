import {Group,Vector3,BoxGeometry,InstancedMesh,Matrix4} from 'three';

import {mat} from './materials.js';

// Keep all landing panels in a single draw. The horizontal index remains
// valid when a panel retracts; only its height and instance matrix change.
const matrix=new Matrix4();
function panel(g,open){
  if(g.open===open)return;
  g.open=open;const h=open ? .01 : 1.18;
  g.box.y1=g.y+h;
  matrix.makeScale(2.02,h,.07).setPosition(g.x,g.y+h/2,g.z);
  g.mesh.setMatrixAt(g.id,matrix);g.mesh.instanceMatrix.needsUpdate=true;
}
export function openLanding(lift,index){
  if(lift.gate===index)return;
  if(lift.gate!=null)panel(lift.panels[lift.gate],false);
  lift.gate=index;
  if(index!=null)panel(lift.panels[index],true);
}

// North-side observation lift. Each lobby has a closed safety line; entry and
// exit animate through the open portal, never through a floor or window.
export function skyLift(w,t,levels,x){
  const z=t.z0-1.43,top=t.H+.3;
  const stops=levels.map(f=>new Vector3(x,f===t.floors?top:f*t.fh,t.z0+1.05));
  const car=new Group();car.position.set(x,0,z);w.root.add(car);
  const part=(u,y,v,a,h,b,m)=>{
    const fleet=w.liftFleet??=new Map();
    let mesh=fleet.get(m);
    if(!mesh){
      mesh=new InstancedMesh(new BoxGeometry(),w.surfaceMat(m),w.landingCount||1024);
      mesh.count=0;mesh.userData.keep=true;mesh.frustumCulled=false;mesh.receiveShadow=true;
      fleet.set(m,mesh);w.root.add(mesh);w.ownedArt.push(mesh);
    }
    const idx=mesh.count++,my=y+h/2;
    (car.userData.pieces??=[]).push({mesh,idx,a,h,b,u,my,v});
    mesh.setMatrixAt(idx,matrix.makeScale(a,h,b).setPosition(x+u,my,z+v));
  };
  part(0,-.145,0,2.38,.17,2.46,'steel');part(0,2.47,0,2.38,.16,2.36,'cityBlack');
  part(0,2.42,0,1.7,.05,.36,'lampCold');part(0,0,-1.12,2.35,2.47,.07,'glass');
  for(const s of [-1,1]){
    part(s*1.13,0,0,.08,2.47,2.25,'glass');part(s*1.07,.95,0,.08,.085,2.25,'steel');
    w.box(x+s*1.35,0,z,.23,top+3.1,2.62,'glass');
    w.box(x+s*1.35,0,z-1.3,.28,top+3.1,.21,'steel');
  }
  w.box(x,0,z-1.36,2.62,top+3.1,.1,'glass');
  if(!w.gateMesh){
    const mesh=w.gateMesh=new InstancedMesh(new BoxGeometry(),mat('cityFrit'),w.landingCount);
    mesh.count=0;mesh.userData.keep=true;mesh.frustumCulled=false;
    w.root.add(mesh);w.ownedArt.push(mesh);
  }
  const panels=[];
  for(const p of stops){
    w.box(x,p.y+2.373,t.z0+.255,2.19,.061,.052,'cityJade',{collide:false});
    for(const s of [-1,1])w.box(x+s*.947,p.y+.024,t.z0+.255,.039,2.349,.052,'cityJade',{collide:false});
    const z=t.z0-.273,box=w.collider(x-1.01,p.y,z-.035,x+1.01,p.y+1.18,z+.035);
    box.maxY=box.y1;
    const a={box,x,z,y:p.y,id:w.gateMesh.count++,mesh:w.gateMesh};panels.push(a);panel(a,false);
  }
  const lift={id:w.elevators.length,panels,stops,car,levels,link:{type:'elevator',a:stops[0],b:stops.at(-1),speed:10}};
  lift.link.lift=lift;w.elevators.push(lift);w.links.push(lift.link);
  let lastHeight=0;
  w.animated.push(()=>{
    if(lastHeight!==car.position.y){
      lastHeight=car.position.y;
      for(const {mesh,idx,a,h,b,u,my,v} of car.userData.pieces){
        mesh.setMatrixAt(idx,matrix.makeScale(a,h,b).setPosition(x+u,my+lastHeight,z+v));
        mesh.instanceMatrix.addUpdateRange(idx*16,16);mesh.instanceMatrix.needsUpdate=true;
      }
    }
    if(lift.rider&&!localRide(lift)){
      lift.rider=null;openLanding(lift,null);
    }
    if(lift.remoteUntil&&performance.now()>lift.remoteUntil){
      lift.remoteUntil=0;if(!localRide(lift))openLanding(lift,null);
    }
  });
}
const localRide=lift=>lift.rider?.ride?.link===lift.link&&lift.rider.alive!==false;
export const occupied=lift=>localRide(lift)||lift.remoteUntil>performance.now();

// Append the moving car to the existing player snapshot. Send its final stop
// once more on exit; observers can join mid-ride without simulating the call.
export function cabinState(actor){
  const active=actor.ride?.link?.lift;
  const lift=active||actor.lastCabin;if(!lift)return null;
  actor.lastCabin=active;
  return [lift.id,Math.round(lift.car.position.y*100)/100,lift.gate??-1,!!active];
}
export function observeCabin(w,d){
  if(!Array.isArray(d)||!Number.isInteger(d[0])||!Number.isFinite(d[1]))return;
  const lift=w?.elevators?.[d[0]];
  if(!lift||localRide(lift)||d[1]<0||d[1]>lift.stops.at(-1).y+.02)return;
  lift.remoteUntil=d[3]?performance.now()+1500:0;
  lift.car.position.y=d[1];
  const gate=Number.isInteger(d[2])&&lift.stops[d[2]];
  openLanding(lift,gate&&Math.abs(gate.y-d[1])<.03&&d[3]?d[2]:null);
}
export function board(actor,link,reverse,index){
  const {lift}=link,{car,stops}=lift;
  if(occupied(lift))return;
  openLanding(lift,null);
  const i=index??(reverse?stops.length-1:0);
  const start=stops[i],delta=reverse?-1:1;
  const call=Math.abs(car.position.y-start.y)/36;
  actor.landDip=0;actor.eyeSmooth=actor.pos.y+1.62;
  actor.ride={type:'elevator',link,delta,i,origin:i,floor:i,next:i+delta,phase:'call',elapsed:0,call,
    from:actor.pos.clone(),carY:car.position.y};
  lift.rider=actor;
}
const ease=t=>t*t*(3-2*t);
export function rideCar(actor,r,dt,keys){
  const {lift}=r.link,{car,stops}=lift,at=car.position,p=actor.pos;
  r.elapsed+=dt;
  if(r.phase==='call'){
    const t=Math.min(1,r.elapsed/Math.max(.01,r.call));
    at.y=r.carY+(stops[r.i].y-r.carY)*ease(t);p.lerpVectors(r.from,stops[r.i],ease(t));
    if(t===1){openLanding(lift,r.i);r.phase='enter';r.elapsed=0;}return;
  }
  if(r.phase==='enter'||r.phase==='exit'){
    const t=Math.min(1,r.elapsed/.42),exit=r.phase==='exit';
    p.lerpVectors(stops[r.i],at,exit?1-ease(t):ease(t));
    if(t===1){
      openLanding(lift,null);
      if(exit){lift.rider=null;actor.ride=null;actor.onGround=true;}
      else {r.phase='move';r.elapsed=0;}
    }return;
  }
  // Latch exactly what was on the indicator at key-down, before advancing.
  // The first departure has to clear the boarding floor, even on a quick tap.
  if(keys?.interactPressed||keys?.jumpPressed){
    r.i=r.floor===r.origin?r.origin+r.delta:r.floor;
    r.floor=r.i;r.stop=true;r.phase='level';
  }
  if(r.phase==='level'){
    const dy=stops[r.i].y-at.y;
    at.y+=Math.sign(dy)*Math.min(Math.abs(dy),dt*16);p.copy(at);
    if(Math.abs(dy)<=dt*16){openLanding(lift,r.i);r.phase='exit';r.elapsed=0;}
    return;
  }
  const goal=stops[r.next].y,step=Math.min(Math.abs(goal-at.y),r.link.speed*dt);
  at.y+=r.delta*step;p.copy(at);
  r.floor=Math.abs(goal-at.y)<=Math.abs(stops[r.i].y-at.y)?r.next:r.i;
  if(r.floor===r.origin)r.floor=r.next;
  if(Math.abs(at.y-goal)<.001){
    at.y=goal;r.i=r.next;r.next+=r.delta;
    if(!stops[r.next]){openLanding(lift,r.i);r.phase='exit';r.elapsed=0;}
  }
}
