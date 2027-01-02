import {board,rideCar,occupied} from './skyLift.js';
// 运动以脚底为准。梯身判定与索道端点分离，角色朝向只影响是否入梯。
export function nearLink(world, pos, range = 1.65) {
  let chosen = null;
  for(const lift of world.elevators||[]){
    if(Math.abs(lift.car.position.x-pos.x)>range||Math.abs(lift.stops[0].z-pos.z)>range)continue;
    if(occupied(lift))continue;
    for(const [index,p] of lift.stops.entries()){
      const d=pos.distanceTo(p);if(d>=range||Math.abs(pos.y-p.y)>.65)continue;
      range=d;chosen={link:lift.link,index,reverse:index===lift.stops.length-1};
    }
  }
  for (const link of world.ziplines || world.links) {
    if (link.type !== 'zip') continue;
    for (const relay of link.relays || []) {
      const d=pos.distanceTo(relay.pad);
      if (d<range && Math.abs(pos.y-relay.pad.y)<.65) { range=d; chosen={link,relay,reverse:false}; }
    }
    for (const reverse of [false,true]) {
      const p = reverse ? link.b : link.a;
      const d = pos.distanceTo(p);
      if (Math.abs(pos.y-p.y)<0.85 && d<range) { range=d; chosen={link,reverse}; }
    }
  }
  return chosen;
}

export function catchLadder(world, actor, keys) {
  if (actor.ride || actor.mounted || keys.jumpPressed || actor.ladderLock>0) return null;
  const p=actor.pos, x=+!!keys.right - +!!keys.left, z=+!!keys.fwd - +!!keys.back;
  const sy=Math.sin(actor.yaw), cy=Math.cos(actor.yaw);
  const dx=x*cy-z*sy, dz=-x*sy-z*cy;
  let best=Infinity, hit=null;
  for (const link of world.ladders || world.links) {
    if (link.type!=='ladder') continue;
    const {a,b,nx,nz}=link;
    if (p.y<a.y-0.47 || p.y>b.y+0.48) continue;
    const offX=p.x-a.x, offZ=p.z-a.z;
    const side=Math.abs(offX*nz-offZ*nx);
    if (side>0.67) continue;
    const gap=offX*nx+offZ*nz+0.9, toward=dx*nx+dz*nz;
    // 从甲板走出边沿时翻身抓住第一格。经过梯口或站定不会被吸下去。
    const top=p.y>=b.y-0.20 && gap>=-0.56 && gap<0.66 && toward>0.32;
    const air=!actor.onGround && gap>=0.24 && gap<=0.97 && toward<=0.12 && actor.vel.y<=2;
    const front=gap>=0.18 && gap<=1.04 && p.y<=b.y+0.12 && toward< -0.32;
    if (!top && !front && !air) continue;
    const d=side+Math.abs(gap-0.55);
    if (d<best) { best=d; hit={link,reverse:top,manual:true}; }
  }
  return hit;
}

export function startRide(actor, {link, reverse, index, relay, manual=false}) {
  const {a,b,type}=link;
  if (actor.chute) actor.stowChute();
  actor.vel.set(0,0,0); actor.onGround=false;
  if(type==='elevator')return board(actor,link,reverse,index);
  if (type==='ladder' && manual) {
    const h=Math.max(a.y,Math.min(b.y-0.1,actor.pos.y));
    const foot=a.clone().setY(h);
    actor.ride={type,link,stage:'attach',start:actor.pos.clone(),t:0,
      end:reverse?a.clone().setY(b.y-0.28):foot,edge:reverse,gate:reverse};
    return;
  }
  // 无人角色使用相同路径，自动通过两端。
  const path=type!=='ladder' ? [...(link.path || [a,b])] : [a,a.clone().setY(b.y+0.25),b];
  if (relay) {
    if(reverse)path.splice(relay.index+1);else path.splice(0,relay.index);
  }
  if (reverse) path.reverse();
  if (relay) path.unshift(relay.pad);
  actor.ride={type,link,path,index:0,speed:link.speed || (type==='zip'?16:4.6)};
}

function release(actor, ground) {
  actor.ride=null; actor.onGround=ground; actor.ladderLock=ground?0.3:0.5;
}
export function advanceRide(actor, dt, keys) {
  const r=actor.ride, pos=actor.pos;
  if(r.type==='elevator')return rideCar(actor,r,dt,keys);
  if (keys?.jumpPressed) {
    const {nx,nz}=r.link;
    release(actor,false);
    if (r.type==='ladder') actor.vel.set(nx*4.2,3.4,nz*4.2);
    else if(r.link.cruise){
      const yaw=actor.yaw||0,c=Math.cos(yaw),s=Math.sin(yaw);
      const strafe=Number(!!keys.right)-Number(!!keys.left),forward=Number(!!keys.fwd)-Number(!!keys.back);
      const a=r.path[Math.max(0,r.index-1)],b=r.path[Math.min(r.index+1,r.path.length-1)];
      const v=forward||strafe?3:8,along=v/Math.max(.01,Math.hypot(b.x-a.x,b.z-a.z));
      const turn=9/Math.max(1,Math.hypot(strafe,forward));
      actor.vel.set((b.x-a.x)*along+(strafe*c-forward*s)*turn,1.3,(b.z-a.z)*along-(strafe*s+forward*c)*turn);
    }
    else actor.vel.set(-Math.sin(actor.yaw)*3,2.7,-Math.cos(actor.yaw)*3);
    return;
  }
  if (r.stage) {
    const {a,b}=r.link;
    if (r.stage==='climb') {
      const yaw=actor.yaw||0,c=Math.cos(yaw),s=Math.sin(yaw);
      const f=+!!keys.fwd-+!!keys.back,x=+!!keys.right-+!!keys.left;
      const inward=(f*s-x*c)*r.link.nx+(f*c+x*s)*r.link.nz;
      const dir=Math.abs(inward)>.32?Math.sign(inward):0;
      if (!dir) return;
      pos.y+=dir*dt*3.8;
      if (pos.y<=a.y) { pos.copy(a); release(actor,true); }
      else if (pos.y>=b.y) {
        r.start=pos.clone().setY(b.y); r.end=b; r.stage='crest'; r.edge=true; r.t=0;
      }
      return;
    }
    r.t=Math.min(1,r.t+dt/(r.edge?0.31:0.12));
    const t=r.t*r.t*(3-2*r.t);
    pos.copy(r.start).lerp(r.end,t);
    if (r.edge) pos.y+=Math.sin(Math.PI*t)*0.36;
    if (r.t===1) {
      if (r.stage==='crest') release(actor,true);
      else r.stage='climb';
    }
    return;
  }
  let d=dt*r.speed;
  while (r.index<r.path.length) {
    const p=r.path[r.index],len=pos.distanceTo(p);
    if (len>d) { pos.lerp(p,d/len); return; }
    d-=len; pos.copy(p); r.index++;
  }
  release(actor,true);
}
