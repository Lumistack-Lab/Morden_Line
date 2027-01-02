// Shared joint transforms: rendered actors own the nodes; first-person players
// only need a transform hierarchy, never a second set of meshes or materials.
import {Group,Vector3 as V,Matrix4,Quaternion,Euler} from 'three';
import {rayAABB,clamp} from './util.js';
const UP=new V(0,1,0),dir=new V(),pole=new V(),goal=new V(),inv=new Matrix4(),ro=new V(),rd=new V();
// Third-person knife poses: [time, hand xyz, blade dir xyz, torso twist, bend, lunge, dip, ease].
// Lunge is a whole-body hip drive (feet stay planted below); dip drops the center of mass.
// The cut stays at shoulder height and sweeps past the silhouette on both sides so it
// reads clearly from the over-shoulder camera instead of disappearing behind the torso.
const BLADE_REST=[.105,.4,-.36,.218,0,-.976,0,0,0,0];
const CUT_FORE=[
  [0,...BLADE_REST,0],
  [.125,.36,.74,-.08,.72,.66,.14,-.86,-.14,-.015,.045,1],
  [.295,-.10,.68,-.46,-.70,.14,-.70,.50,.20,.12,.08,2],
  [.43,-.2,.64,-.32,-.88,.05,-.40,.86,.30,.165,.10,3],
  [.55,-.14,.62,-.34,-.70,.08,-.70,.62,.22,.10,.07,0],
  [1,...BLADE_REST,0]
];
const CUT_BACK=[
  [0,...BLADE_REST,0],
  [.125,-.16,.74,-.10,-.72,.66,.14,.86,-.12,-.015,.045,1],
  [.295,.12,.68,-.46,.70,.14,-.70,-.50,.20,.12,.08,2],
  [.43,.30,.64,-.32,.88,.05,-.40,-.86,.28,.15,.10,3],
  [.55,.24,.62,-.34,.70,.08,-.70,-.62,.20,.10,.07,0],
  [1,...BLADE_REST,0]
];
const STAB=[
  [0,...BLADE_REST,0],
  [.14,.34,.84,-.02,.36,.88,.30,-.62,-.14,-.02,.05,1],
  [.22,.30,.92,.02,.20,.94,.27,-.82,-.20,-.035,.08,0],
  [.368,.04,.78,-.48,-.42,-.28,-.86,.32,.34,.15,.14,2],
  [.49,-.18,.68,-.34,-.82,-.22,-.52,.80,.40,.16,.15,3],
  [.60,-.12,.66,-.34,-.62,-.10,-.78,.58,.28,.10,.11,0],
  [1,...BLADE_REST,0]
];
// Ease per segment into the key: 0 smooth, 1 snap out of anticipation, 2 accelerate into hit, 3 hard follow-through.
const EASES=[t=>t*t*(3-2*t),t=>1-(1-t)*(1-t),t=>t*t,t=>1-Math.pow(1-t,3)];
const _mp=new Array(11), _bx=new V(), _by=new V(), _bz=new V(), _bm=new Matrix4();
const TRACK_FORE=CUT_FORE.map(k=>k.slice()),TRACK_BACK=CUT_BACK.map(k=>k.slice()),TRACK_STAB=STAB.map(k=>k.slice());
function sampleMelee(track,u,out){
  let i=1;while(i<track.length-1&&u>track[i][0])i++;
  const a=track[i-1],b=track[i],h=(b[0]-a[0])||1;
  const t=EASES[b[11]||0](unit((u-a[0])/h));
  for(let j=1;j<11;j++)out[j]=a[j]+(b[j]-a[j])*t;
  return out;
}
function setBladeQuat(dx,dy,dz,q){
  _bx.set(dx,dy,dz).normalize();
  _by.set(0,1,0).addScaledVector(_bx,-_bx.y);
  if(_by.lengthSq()<1e-5)_by.set(1,0,0).addScaledVector(_bx,-_bx.x);
  _by.normalize();_bz.crossVectors(_bx,_by).normalize();
  _bm.makeBasis(_bx,_by,_bz);q.setFromRotationMatrix(_bm);
}
const unit=x=>clamp(x,0,1);
const mix=(a,b,t)=>a+(b-a)*t;
const soften=(a,b,t)=>{const u=unit((t-a)/(b-a));return u*u*(3-2*u);};
function node(parent,x=0,y=0,z=0){const n=new Group();n.position.set(x,y,z);parent.add(n);return n;}
export function bindArms(p,gun){
  p.support=gun?.leftHand?.clone()||new V(0,-.005,-.35);
  p.sightTilt=p.gun.rotation.x;p.feedZ=gun?.mag?.position.z;
  if(gun?.group?.userData?.gunRear!=null)p.gunRear=gun.group.userData.gunRear;
  else if(p.gunRear==null)p.gunRear=.42;
  if(p.arms)return;
  p.arms=[-1,1].map(side=>({side,shoulder:new V(side*.23,.49,0),elbow:new V(),
    upper:node(p.torso),lower:node(p.torso),hand:node(p.torso)}));
}
function proxy(){
  const root=new Group(),hips=node(root),torso=node(hips),neck=node(torso,0,.6);
  function legPair(x){const leg=node(hips,x),knee=node(leg,0,-.44);return {leg,knee,foot:node(knee,0,-.44)};}
  const p={root,hips,torso,neck,legL:legPair(-.11),legR:legPair(.11),gun:node(torso)};
  bindArms(p);return p;
}
export function moveAxes(s,v,yaw){
  const n=Math.hypot(v.x,v.z),a=Math.sin(yaw),b=Math.cos(yaw);
  s.side=n>.05?(b*v.x-a*v.z)/n:0;s.forward=n>.05?(-a*v.x-b*v.z)/n:1;
}
function segment(mesh,a,b){
  dir.subVectors(b,a);mesh.scale.y=Math.max(.001,dir.length());
  mesh.position.copy(a).lerp(b,.5);mesh.quaternion.setFromUnitVectors(UP,dir.normalize());
}
function reach(arm,target,flare){
  const {shoulder,elbow,upper,lower,hand,side}=arm;
  dir.subVectors(target,shoulder);const dist=dir.length();dir.normalize();
  pole.set(side*(.36+flare),-1,.38);pole.addScaledVector(dir,-pole.dot(dir)).normalize();
  elbow.copy(shoulder).lerp(target,.49).addScaledVector(pole,Math.sqrt(Math.max(.003,.335**2-dist*dist*.25)));
  segment(upper,shoulder,elbow);segment(lower,elbow,target);
  hand.position.copy(target);hand.quaternion.copy(lower.quaternion);
}
// Legs use separate support and swing phases; positive X rotation brings the knee forward.
export function poseBody(p,s,dt){
  const phase=s.phase||0,sw=Math.sin(phase),beat=Math.cos(phase),speed=s.speed||0;
  const follow=p.posed?1-Math.exp(-dt*17):1;
  p.posed=dt>0;
  function blend(key,value){return p[key]=mix(p[key]??value,value,follow);}
  const zip=s.ride==='zip',ladder=s.ride==='ladder',vault=s.ride==='vault';
  const prone=unit(s.prone||0),slide=blend('_slide',s.slide?1:0)*(1-prone);
  const c=unit(s.crouch||0)*(1-prone)*(1-slide),air=blend('_air',s.air&&!s.ride?1:0);
  const stride=unit(speed/4.7)*(1-slide)*(1-prone)*(1-air)*(ladder||zip||vault?0:1);
  const side=blend('_side',s.side||0),forward=blend('_forward',s.forward??1);
  const aim=blend('_aim',Number(s.aim)||0),run=blend('_run',s.sprint||speed>5.7?1:0)*stride*(1-aim)*(1-c);
  const kick=unit(s.recoil||0),pitch=clamp(s.pitch||0,-1.45,1.45),t=p._t||0;
  const cycle=unit(s.progress||0),action=s.action;
  const reload=action==='reload'?soften(0,.18,cycle)*(1-soften(.78,1,cycle)):0;
  const toss=action==='throw'||action==='cook';
  let melee=action==='melee'?Math.sin(cycle*Math.PI):0,meleeTwist=0,meleeBend=0,meleeLunge=0,meleeDip=0;
  let mx=BLADE_REST[0],my=BLADE_REST[1],mz=BLADE_REST[2],bdx=BLADE_REST[3],bdy=BLADE_REST[4],bdz=BLADE_REST[5];
  if(action==='melee'&&cycle>0){
    if(s.blade){
      const p0=sampleMelee(s.heavy?TRACK_STAB:s.backhand?TRACK_BACK:TRACK_FORE,cycle,_mp);
      mx=p0[1];my=p0[2];mz=p0[3];bdx=p0[4];bdy=p0[5];bdz=p0[6];
      meleeTwist=p0[7];meleeBend=p0[8];meleeLunge=p0[9];meleeDip=p0[10];melee=0;
    }else{meleeTwist=-.38*melee;}
  }
  const coil=action==='melee'&&s.blade?(s.backhand?meleeTwist:-meleeTwist):0;
  const breath=Math.sin(t*1.72)*(1-stride)*.006,lean=side*stride;
  p.root.rotation.x=p.root.rotation.z=0;
  p.hips.position.set(.03*sw*stride,.95-.55*c-.705*prone-.687*slide+breath-stride*(.063-.027*Math.cos(2*phase))-meleeDip,.62*prone+.1*slide+.058*c-meleeLunge);
  const actor=s.actor;
  const space=prone>.04&&actor?.game?.world?.solidAt;
  if(space||p.legL.room<1.65||p.legR.room<1.65)for(const leg of [p.legL,p.legR]){
    const side=leg===p.legL?-1:1;
    const room=space?legRoom(actor,side):1.65;
    // Take up slack before contact, release it over several frames.
    leg.room=!space?1.65:Math.min(room,mix(leg.room??room,room,1-Math.exp(-dt*10)));
  }
  const nearest=space?Math.min(p.legL.room,p.legR.room):1.65;
  const drawIn=Math.max(0,.78-nearest)*prone;
  p.hips.position.z-=drawIn;
  p.hips.position.y+=.045*drawIn;
  p.hips.rotation.set(-1.41*prone+.16*slide,-sw*.13*stride-.29*lean+meleeTwist*.24,.024*sw*stride-.07*lean+meleeTwist*.06);
  // 上身前压/侧移完成发力，骨盆前冲由双腿支撑，脚底保持落点而不滑步。
  p.torso.position.set(-meleeTwist*.07,-drawIn*Math.sin(1.41*prone),drawIn*Math.cos(1.41*prone)-meleeLunge*.12);
  for(const leg of [p.legL,p.legR]){
    const sign=leg===p.legL?1:-1,w=sign*sw,swing=Math.max(0,sign*beat);
    const lift=swing*stride,step=w*stride*(1-.5*c);
    let thigh=-.125*prone+1.37*c+.13*stride+step*forward*(.47+.16*run)+lift*.39;
    let knee=-2.68*c-.16*stride-lift*(.85+.52*run)-.125*prone*(1+w*unit(speed));
    let spread=-sign*(.045+.14*c+.16*prone)+step*side*.54;
    thigh=mix(thigh,sign>0?1.31:1.89,slide);knee=mix(knee,sign>0?-.12:-1.27,slide);
    thigh=mix(thigh,sign>0?1.15:.24,air);knee=mix(knee,-1.05,air);
    if(ladder){thigh=.85+.54*w;knee=-1.24-.63*w;}
    if(zip){thigh=.53+.3*sign+.12*w;knee=-.87-.14*sign;}
    if(vault){thigh=sign>0?1.58:.63;knee=sign>0?-1.42:-.9;spread=-sign*.31;}
    // A planted leg is solved from hip height, not a second sine wave.
    // During swing the knee is allowed to fold and the toe lifts clear.
    if(!zip&&!vault&&!ladder&&slide<.02&&prone<.02&&air<.02){
      const bend=thigh;
      const rise=Math.max(0,lift)*(.105+.105*run);
      const depth=Math.cos(spread),length=.445;
      const h=clamp((p.hips.position.y-.065-rise)/depth,.2,.878);
      const z=clamp((bend+knee*.5)*.81-meleeLunge*1.12,-.46,.46);
      const angle=Math.atan2(z,h),fold=Math.acos(Math.min(1,Math.hypot(z,h)/(2*length)));
      thigh=angle+fold;knee=-2*fold;
    }
    leg.leg.rotation.set(thigh,0,spread,'ZXY');
    leg.knee.rotation.set(knee,0,0);
    if(leg.foot)leg.foot.rotation.set(-(thigh+knee)*(1-prone)*(1-slide)*(1-air)*(ladder||zip||vault?0:1),0,0);
    if(prone>.04&&leg.room<1.62)foldLeg(p,leg,actor,-sign,prone,w*unit(speed));
  }
  const tilt=-.14*c-.19*run-.075*stride+.08*kick+.12*pitch+(vault?-.44:zip?.27:0);
  p.torso.rotation.set(tilt-meleeBend,.18*sw*stride+.25*lean+reload*.21+meleeTwist*.95,-.42*(s.peek||0)-.105*lean-.055*sw*stride-.12*slide+.01*Math.sin(t)+meleeTwist*.14);
  p.neck.rotation.set(pitch*.56+prone*1.14-tilt*.62-.23*reload+meleeBend*.55,-sw*.07*stride+.05*Math.sin(t*.66)-meleeTwist*.78,.09*lean-meleeTwist*.08);
  const g=p.gun, rear=p.gunRear??.42;
  // 以枪托后端留出胸前间隙来定位枪根，避免不同枪型后托长短不一导致嵌入躯干；
  // 卧倒时改用贴近地面的原持枪深度，避免多出的前移量随躯干俯仰插进地面。
  g.position.set(.08-.047*aim+.036*run+.025*reload,.405+.093*aim-.078*run-.055*reload+.012*sw*stride+breath,-(.24+rear)*(1-prone)-.105*prone+.022*kick+.025*run+.022*reload);
  g.rotation.set(p.sightTilt+pitch*.85-tilt+1.41*prone-.12*slide+.077*kick-.57*run+.18*reload,.54*run+.28*reload-.055*sw*stride,-.32*run-.69*reload+.065*kick);
  if(ladder||vault||toss){g.position.set(.17,.33,.2);g.rotation.set(-1.07,0,.36);}
  if(action==='switch'||action==='use'){const dip=Math.sin(cycle*Math.PI);g.position.y-=.14*dip;g.rotation.x-=.62*dip;}
  if(zip){g.rotation.x-=.62;g.position.z=-.21;}
  for(const arm of p.arms){
    const left=arm.side<0;
    if(left)goal.copy(p.support);else goal.set(0,-.032,.034);
    goal.multiply(g.scale).applyQuaternion(g.quaternion).add(g.position);
    if(left&&prone&&speed>.1)goal.z+=prone*.075*(1-sw);
    if(left&&reload){
      const dip=soften(.22,.44,cycle)*(1-soften(.49,.72,cycle));
      goal.lerp(dir.set(-.022-.18*dip,-.115-.186*dip,p.feedZ??-.04).applyQuaternion(g.quaternion).add(g.position),reload);
    }

    if(ladder)goal.set(arm.side*.2,.56-arm.side*sw*.29,-.315);
    if(zip&&left)goal.set(-.095,1.04,-.155);
    if(vault)goal.set(arm.side*.25,left?.06:.22,left?-.48:-.37);
    if(toss){const release=action==='cook'?0:soften(.18,.84,cycle);goal.set(arm.side*.29,left?.39:.67+.21*Math.sin(release*Math.PI),left?-.37:.24-.76*release);}
    if(!left&&melee)goal.z-=.36*melee;
    if(s.blade){
      if(!left&&!ladder&&!vault&&!toss)goal.set(mx,my,mz);
      else if(left&&!ladder&&!vault&&!toss&&!zip)
        goal.set(-.2-Math.abs(meleeTwist)*.06,.4+coil*.1,-.33-coil*.22);
    }
    reach(arm,goal,.18*run+.22*reload);
  }
  if(s.blade){
    const bp=p.bladePose||(p.bladePose={pos:new V(),quat:new Quaternion()});
    bp.pos.copy(p.arms[1].hand.position);
    setBladeQuat(bdx,bdy,bdz,bp.quat);
  }
}
export function poseHeldBlade(model,blade){
  const bp=model?.bladePose;
  if(!bp)return false;
  blade.position.copy(bp.pos);blade.quaternion.copy(bp.quat);return true;
}

// Cast in each joint's local frame. Do not normalize the transformed vector:
// the arm bones have variable scale and t must stay in world units for walls.
const broad={x0:0,x1:0,y0:0,y1:0,z0:0,z1:0};
function volumes(p){
  const list=[];
  function box(bone,part,x,y,z,w,h,d){list.push({bone,part,x0:x-w,x1:x+w,y0:y-h,y1:y+h,z0:z-d,z1:z+d});}
  box(p.neck,'head',0,.122,-.008,.124,.143,.132);
  box(p.torso,'body',0,.36,0,.209,.204,.155);
  box(p.torso,'body',0,.092,0,.183,.126,.136);
  box(p.torso,'body',0,.555,0,.086,.055,.083);
  for(const a of p.arms){
    box(a.upper,'body',0,0,0,.074,.57,.074);
    box(a.lower,'body',0,0,0,.055,.56,.054);
    box(a.hand,'body',0,0,0,.043,.057,.044);
  }
  for(const a of [p.legL,p.legR]){
    box(a.leg,'legs',0,-.214,0,.093,.233,.094);
    box(a.knee,'legs',0,-.194,-.006,.074,.25,.085);
    box(a.foot,'legs',0,-.011,-.052,.065,.062,.133);
  }
  return list;
}
function localPose(a){
  const p=a._hitRig??=proxy(),ws=a.ws;
  const v=a.vel||dir.set(0,0,0),yaw=a.yaw||0;
  const s={actor:a,speed:Math.hypot(v.x,v.z),phase:ws?.bobPhase||0,crouch:a.crouchT||0,prone:a.proneT||0,
    peek:a.lean||0,slide:a.sliding,ride:a.ride?.type||(a.vault?'vault':''),sprint:a.sprinting,air:a.onGround===false,
    pitch:a.pitch,aim:ws?.adsT,action:ws?.state,progress:ws?.stateDur?ws.stateT/ws.stateDur:0,blade:ws?.bladeEquipped,
    backhand:!!ws?.backhand,heavy:!!ws?.heavyMelee};
  p.root.position.copy(a.pos);p.root.rotation.y=yaw;p._t=a.game?.time||0;
  const info=ws?.w?.info;if(info?.leftHand){p.support.copy(info.leftHand);p.gun.scale.copy(info.group.scale);p.feedZ=info.mag?.position.z;}
  if(a.model?.gunRear!=null)p.gunRear=a.model.gunRear;
  moveAxes(s,v,yaw);poseBody(p,s,1);return p;
}
function obstructed(a,x,z,r){
  const c=Math.cos(a.yaw||0),s=Math.sin(a.yaw||0),o=a.pos;
  return a.game.world.solidAt(o.x+x*c+z*s,o.y+.24,o.z+z*c-x*s,r);
}
function legRoom(a,side){
  for(let z=.2;z<=1.8;z+=.12){
    if(obstructed(a,side*(.115+.07*z),z,.14)){
      // Refine the first contact so a slow crawl does not step by 12 cm.
      let lo=z-.12,hi=z;
      for(let j=0;j<4;j++){
        const mid=(lo+hi)*.5;
        if(obstructed(a,side*(.115+.07*mid),mid,.14))hi=mid;else lo=mid;
      }
      return Math.max(.18,lo-.035);
    }
  }
  return 1.65;
}
const down=new V(0,-1,0),ankle=new V(),joint=new V(),axis=new V(),parentQ=new Quaternion(),localQ=new Quaternion();
function foldLeg(p,l,a,side,prone,step){
  // Solve two equal rigid links in the actor's frame. The knee opens to the
  // outside, or forward under the hip when the adjacent wall denies that arc.
  const z=p.hips.position.z,reach=clamp(l.room-z-.04,.09,.858);
  const weight=soften(.04,.54,prone)*(1-soften(1.43,1.62,l.room));
  const crowded=obstructed(a,side*.46,z+reach*.5,.14);
  const bend=l.inward=crowded?1:(l.inward||0)*.8;
  const lift=clamp((.53-reach)*.64,0,.26)+.03*Math.max(0,step);
  ankle.set(side*(crowded?.015:.09),.123+lift-p.hips.position.y,reach);
  const length=ankle.length();axis.copy(ankle).normalize();
  joint.set(side,-.16,-.18);
  // Against a side wall keep the knee inside, lifting it rather than
  // projecting a lateral bend through the wall or the floor.
  if(bend)joint.set(side*(1-.89*bend),-.16+.81*bend,-.18-.72*bend);
  joint.addScaledVector(axis,-joint.dot(axis)).normalize().multiplyScalar(Math.sqrt(Math.max(0,.44**2-length**2/4))).addScaledVector(ankle,.5);
  parentQ.copy(p.hips.quaternion).invert();
  ankle.sub(joint);joint.applyQuaternion(parentQ).normalize();
  localQ.setFromUnitVectors(down,joint);l.leg.quaternion.slerp(localQ,weight);
  ankle.applyQuaternion(parentQ).applyQuaternion(localQ.invert()).normalize();
  localQ.setFromUnitVectors(down,ankle);l.knee.quaternion.slerp(localQ,weight);
  if(l.foot){
    parentQ.copy(p.hips.quaternion).multiply(l.leg.quaternion).multiply(l.knee.quaternion).invert();
    localQ.setFromEuler(new Euler(-1.25,side*.24,side*.22));
    l.foot.quaternion.slerp(parentQ.multiply(localQ),weight);
  }
}
// Sweep the prone footprint from the chest to the boots. Overlapping probes
// include the splayed feet, so a thin wall cannot sit between the joints.
export function proneFits(world,pos,yaw){
  if(!world?.solidAt)return true;
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  for(let i=1;i<=8;i++){
    const x=pos.x+dx*i*.2,z=pos.z+dz*i*.2;
    if(world.solidAt(x,pos.y+.21,z,i<4?.29:.39)||world.solidAt(x,pos.y+.43,z,.28))return false;
  }
  return true;
}
const core=new V(),contact=new V();
export function hitActor(actor,o,d,maxT){
  const pos=actor.pos;
  broad.x0=pos.x-1.95;broad.x1=pos.x+1.95;broad.y0=pos.y-.65;broad.y1=pos.y+2.35;
  broad.z0=pos.z-1.95;broad.z1=pos.z+1.95;
  if(rayAABB(o.x,o.y,o.z,d.x,d.y,d.z,broad,maxT)<0)return null;
  const p=actor.model?.arms?actor.model:localPose(actor);
  const zones=p.zones??=volumes(p);
  // Only update the skeleton, never traverse gear, gun meshes or tag sprites.
  p.root.updateWorldMatrix(true,false);p.hips.updateWorldMatrix(false,false);p.torso.updateWorldMatrix(false,false);
  let nearest=maxT,part=null;
  for(const box of zones){
    box.bone.updateWorldMatrix(false,false);
    inv.copy(box.bone.matrixWorld).invert();ro.copy(o).applyMatrix4(inv);
    const m=inv.elements;
    rd.set(m[0]*d.x+m[4]*d.y+m[8]*d.z,m[1]*d.x+m[5]*d.y+m[9]*d.z,m[2]*d.x+m[6]*d.y+m[10]*d.z);
    const t=rayAABB(ro.x,ro.y,ro.z,rd.x,rd.y,rd.z,box,nearest);
    if(t>=0&&t<nearest){
      // A joint outside cover is not a valid target through a wall separating
      // it from its owner, even if the shooter sees that joint before the wall.
      const world=actor.game?.world;
      if(world?.lineBlocked){
        contact.copy(o).addScaledVector(d,t);
        core.set(pos.x,clamp(contact.y,pos.y+.18,pos.y+1.65),pos.z);
        if(world.lineBlocked(core,contact))continue;
      }
      nearest=t;part=box.part;
    }
  }
  return part?{t:nearest,part}:null;
}

// A single world-space impulse is sent with the kill, not a stream of bone data.
export function fallPacket(actor,info){
  const d=info?.dir,v=actor.vel;
  return [d?.x||0,d?.z||0,v?.x||0,v?.z||0].map(x=>Math.round(x*100)/100);
}

const fallRotation=new Quaternion();
function prepareFall(p,s){
  const a=s.fall||[],yaw=p.root.rotation.y,sn=Math.sin(yaw),cs=Math.cos(yaw);
  const get=i=>Number.isFinite(a[i])?clamp(a[i],-14,14):0;
  const vx=cs*get(2)-sn*get(3),vz=sn*get(2)+cs*get(3);
  const prone=unit(s.prone||0),slide=s.slide?1:0,c=unit(s.crouch||0);
  let x=cs*get(0)-sn*get(1)+vx*.066,z=sn*get(0)+cs*get(1)+vz*.066;
  if(Math.hypot(x,z)<.06)z=s.fallDir||1;
  const n=Math.hypot(x,z);x/=n;z/=n;
  // Already horizontal: roll into the impact rather than standing up to fall.
  if(prone>.5){x*=.25;z=-1;}else if(slide){x*=.6;z=.85;}
  const len=Math.hypot(x,z);x/=len;z/=len;
  const sign=x<0?-1:1,face=z<0?-1:1;
  const end=new Quaternion().setFromEuler(new Euler(face*Math.PI/2,Math.atan2(x*face,z*face),0,'YXZ'));
  const start=p.hips.position.clone(),travel=slide?.046:.032;
  const dest=new V(x*.23+vx*travel,.18,z*.23+vz*travel);
  if(prone>.5)dest.set(start.x+x*.24,.166,start.z+vz*.015);
  const joints=[];
  function bend(bone,rx,ry,rz,at,until){
    joints.push({bone,from:bone.quaternion.clone(),to:new Quaternion().setFromEuler(new Euler(rx,ry,rz)),at,until});
  }
  bend(p.torso,-face*.045,sign*.15,sign*.09,.14,.83);
  bend(p.neck,face*.08,-sign*.57,-sign*.12,.34,.98);
  for(const leg of [p.legL,p.legR]){
    const side=leg===p.legL?-1:1,lead=side===sign;
    bend(leg.leg,face*(lead?.11:.32),side*.17,side*(lead?.17:.38),lead?.05:.18,.85);
    bend(leg.knee,face*(lead?-.19:-.56),0,0,.07,lead?.73:.97);
    bend(leg.foot,face*.45,side*.18,side*.29,.16,.9);
  }
  bend(p.gun,0,sign*1.57,-sign*.92,.04,.62);
  return {start,dest,end,sign,face,prone,joints,hip:p.hips.quaternion.clone(),gun:p.gun.position.clone(),
    hands:p.arms.map(a=>a.hand.position.clone()),duration:prone>.5?.41:slide?.5:.79-.16*c,
    buckle:(1-prone)*(1-.7*slide)*(1-.55*c)};
}
export function fallBody(p,s){
  const f=p.falling??=prepareFall(p,s),u=unit(s.deadT/f.duration);
  if(f.done)return;
  const drop=soften(0,.74,u),impact=Math.sin(Math.PI*unit((u-.69)/.31));
  const fold=Math.sin(Math.PI*unit(u/.72))*f.buckle;
  p.hips.position.copy(f.start).lerp(f.dest,drop);
  p.hips.position.y+=.028*impact-.088*fold;
  p.hips.quaternion.copy(f.hip).slerp(f.end,soften(.06,.77,u));
  for(const j of f.joints)j.bone.quaternion.copy(j.from).slerp(j.to,soften(j.at,j.until,u));
  p.legL.leg.rotation.x+=.52*fold;p.legR.leg.rotation.x+=.34*fold;
  p.legL.knee.rotation.x-=.86*fold;p.legR.knee.rotation.x-=.57*fold;
  p.torso.rotation.x-=.19*fold;p.neck.rotation.x+=.13*impact;
  p.gun.position.copy(f.gun).lerp(goal.set(.24*f.sign,.25,-.055*f.face),soften(.17,.91,u));
  for(let i=0;i<2;i++){
    const arm=p.arms[i],near=arm.side===f.sign;
    const t=soften(near?.08:.18,near?.77:.95,u);
    if(t===0)continue;
    goal.set(arm.side*(near?.56:.4),near?.17:-.02,-.055*f.face).lerp(f.hands[i],1-t);
    reach(arm,goal,.26*t);
  }
  // Keep the visual rig above the local ground plane without moving the actor.
  if(u>0){
    const floor=p.root.getWorldPosition(dir).y;
    const low=Math.min(p.legL.foot.getWorldPosition(goal).y,p.legR.foot.getWorldPosition(goal).y);
    p.hips.position.y+=Math.max(0,floor+.066-low);
    const lift=floor+.046-p.muzzle.getWorldPosition(goal).y;
    if(lift>0){
      p.torso.getWorldQuaternion(fallRotation).invert();
      p.gun.position.addScaledVector(goal.copy(UP).applyQuaternion(fallRotation),lift);
    }
  }
  f.done=u>=1;
}
