// Feed-aware animation timeline. Axes are local to the held prop. Live bullets transfer on insert, only once.
import * as THREE from 'three';
const actions={
  straight:[.18,.64,.89, -.09,-.204,.055, .045], curved:[.21,.69,.88, -.075,-.166,-.092,-.44],
  pistol:[.14,.58,.82, -.062,-.139,.052,.19], wheel:[.19,.74,.91,-.069,-.018,.012,.03],
  drum:[.21,.71,.91,-.21,-.13,.045,.24],top:[.2,.74,.93,-.08,.12,.19,-.07],
  helical:[.25,.69,.87,-.048,-.07,-.27,.16],belt:[.27,.75,.92,-.21,-.105,.09,-.26],
  shell:[.1,.72,.94,-.081,-.046,.087,.23], bolt:[.23,.65,.91,-.10,-.147,.04,.15],
  tube:[.16,.7,.92,-.16,.044,.23,.1],bull:[.21,.71,.9,-.13,-.155,.105,.18]
};
export function reloadSpec(w){
  const f=w.info.feed;
  const kind=w.stats.shellReload?'shell':w.stats.type==='launcher'?'tube':['orbit','revolver','rhino','model29'].includes(w.id)?'wheel':w.stats.type==='pistol'?'pistol':
    f==='box'?'belt':f==='curved_small'?'curved':w.stats.fire==='bolt'?'bolt':w.bull?'bull':f in actions?f:'straight';
  const [out,insert,cycle,x,y,z,tilt]=actions[kind];
  return {kind,out,insert,cycle,x,y,z,tilt};
}
export function advanceReload(ws,input){
  const {w}=ws,st=w.stats,seq=ws.reloadSeq??=reloadSpec(w),audio=ws.game.audio;
  const t=ws.stateT/ws.stateDur;
  if(t>=seq.out && ws.reloadStage===0){ws.reloadStage=1;audio.reload(st.shellReload?'shell':'out',w.id);}
  if(t>=seq.insert && ws.reloadStage===1){
    const count=Math.min(w.reserve,st.shellReload?1:st.mag,Math.max(0,st.mag-w.mag));
    if(w.pairedFeed){
      const half=st.mag/2;
      if(w.mag-w.leftCount>=half || (!w.tube && w.leftCount<half))w.leftCount+=count;
    }
    w.firstFired=false;
    w.mag+=count;w.reserve-=count;ws.reloadStage=2;audio.reload(st.shellReload?'shell':'in',w.id);
  }
  const cycle=ws.dry||['belt','bolt','wheel','tube'].includes(seq.kind);
  if(t>=seq.cycle && ws.reloadStage===2){ws.reloadStage=3;if(cycle&&!st.shellReload)audio.reload('bolt',w.id);}
  if(t>=1){
    if(st.shellReload && !input.fire && w.mag<st.mag && w.reserve>0){ws.stateT=Math.min(ws.stateT-ws.stateDur,ws.stateDur*.5);ws.reloadStage=0;ws.shellIndex++;}
    else {ws.state='idle';if(st.shellReload)audio.reload('bolt',w.id);ws.reloadSeq=null;resetRig(w);}
  }
}
const axis=new THREE.Vector3(0,1,0),scratch=new THREE.Vector3(),handScratch=new THREE.Vector3();
function place(limb,a,b){
  if(!limb)return;
  const v=scratch.subVectors(b,a),len=v.length();
  limb.position.lerpVectors(a,b,.5);limb.scale.y=len/Math.max(.001,limb.geometry.parameters.height);
  limb.quaternion.setFromUnitVectors(axis,v.normalize());
}
const fore=new THREE.Vector3(),normal=new THREE.Vector3(),turn=new THREE.Quaternion(),rightTarget=new THREE.Vector3();
function armRig(parts,grip,elbow,shoulder,side){
  const upper=parts[2];
  if(upper&&!upper.userData.joint){
    const joint=new THREE.Mesh(new THREE.SphereGeometry(.051,16,10),upper.material);
    joint.position.y=-upper.geometry.parameters.height/2;
    upper.add(joint);upper.userData.joint=joint;
  }
  return {parts,grip,elbow,shoulder,side,home:elbow.clone(),rest:parts.map(p=>p.position.clone()),angles:parts.map(p=>p.quaternion.clone()),wrist:new THREE.Vector3(),cuff:new THREE.Vector3()};
}
function poseArm(rig,to){
  const {parts,grip,elbow,shoulder,wrist,cuff,home,side}=rig;
  // The elbow tracks the hand out and down, always behind the wrist.
  // Keep a minimum forearm projection even with a long fore-end and short mag well.
  const travel=to.distanceTo(grip),blend=THREE.MathUtils.smoothstep(travel,0,.105);
  elbow.copy(home);
  if(blend){
    normal.set(side*.125,-.115,.205).add(to);
    normal.x=side*Math.max(.145,Math.abs(normal.x));
    elbow.lerp(normal,blend);
    elbow.z=Math.max(elbow.z,to.z+.13);
  }
  place(parts[0],to,elbow);place(parts[1],wrist.lerpVectors(elbow,to,.3),elbow);
  place(parts[2],elbow,shoulder);place(parts[3],wrist.lerpVectors(to,elbow,.08),cuff.lerpVectors(to,elbow,.24));
  if(parts[2])parts[2].userData.joint.scale.y=1/Math.max(.01,parts[2].scale.y);
  normal.subVectors(grip,home).normalize();fore.subVectors(to,elbow).normalize();
  turn.setFromUnitVectors(normal,fore);
  for(let i=4;i<parts.length;i++){
    parts[i].position.copy(rig.rest[i]).sub(grip).applyQuaternion(turn).add(to);
    parts[i].quaternion.copy(turn).multiply(rig.angles[i]);
  }
}
export function rigGun(w,arms){
  const parts=arms.userData.leftParts||arms.children.slice(10);
  const grip=w.info.leftHand.clone().add(new THREE.Vector3(-.012,-.015,0));
  const mag=w.info.mag;
  const V=THREE.Vector3;
  w.rig={...armRig(parts,grip,new V(-.14,-.14,grip.z+.2),new V(-.22,-.3,grip.z+.55),-1),mag,
    right:armRig(arms.children.slice(0,10),new V(0,-.035,.05),new V(.1,-.16,.22),new V(.16,-.3,.5),1),
    magHome:mag?.position.clone(),magAngle:mag?.rotation.clone(),
    charging:w.info.charging||null,chargingHome:w.info.charging?.position.z||0,chargingTravel:w.info.chargingTravel||0,chargingX:w.info.chargingX||0,active:false};
  const rig=w.rig,kind=reloadSpec(w).kind;
  rig.guided=kind==='bolt'||!!w.info.caseGrip||['g17','m1911','m9','eagle','p90','mp7','vector'].includes(w.id);
  // Loose round, belt cover, exposed bolt handle and cylinder: separate moving components, not painted frames.
  const prop=(geometry,color,name,parent=w.info.group)=>{
    const m=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,metalness:.58,roughness:.33}));m.name=name;parent.add(m);return m;
  };
  if(kind==='shell'||kind==='tube'||kind==='wheel'){
    const r=kind==='tube' ? .031:.011;
    rig.round=prop(new THREE.CylinderGeometry(r,r,kind==='tube' ? .29:.065,12),kind==='shell'?0xa12a19:0x687142,'reload cartridge',w.group);
    prop(new THREE.CylinderGeometry(r*1.05,r*1.05,.013,12),0xc89c54,'brass',rig.round).position.y=kind==='tube'?-.145:-.033;
    rig.round.visible=false;rig.round.rotation.x=Math.PI/2;
  }
  if(kind==='belt'){
    rig.cover=prop(new THREE.BoxGeometry(.068,.012,.141),0x495049,'feed cover');rig.cover.position.set(0,.071,-.085);
    if(w.info.caseGrip){rig.cover.geometry.translate(0,0,-.0705);rig.cover.position.z=-.0145;}
  }
  if(!rig.charging && (kind==='bolt'||kind==='curved'||kind==='straight'||kind==='pistol'||kind==='bull')){
    rig.lever=prop(new THREE.BoxGeometry(.019,.009,.027),0x707477,'charging latch');
    rig.lever.position.set(kind==='pistol' ? .012:.032,.034,-.048);
  }
  if(kind==='wheel'){
    rig.drum=prop(new THREE.CylinderGeometry(.031,.031,.05,12),0x40484e,'swing out');rig.drum.rotation.x=Math.PI/2;rig.drum.position.set(0,.049,-.02);
  }
  return w;
}
export function resetRig(w){
  const r=w?.rig;if(!r?.active)return;
  if(r.mag){r.mag.position.copy(r.magHome);r.mag.rotation.copy(r.magAngle);r.mag.visible=true;}
  if(r.round)r.round.visible=false;if(r.cover)r.cover.rotation.x=0;if(r.drum)r.drum.position.x=0;
  if(r.lever)r.lever.position.z=-.048;
  if(r.charging){r.charging.position.z=r.chargingHome;if(w.id==='awp')r.charging.rotation.z=0;}
  poseArm(r.right,r.right.grip);poseArm(r,r.grip);r.active=false;
}
const ease=(x,a,b)=>THREE.MathUtils.smoothstep(x,a,b);
export function reloadPose(ws,t,pos){
  const w=ws.w,r=w.rig,q=ws.reloadSeq||reloadSpec(w);r.active=true;
  const {kind,out,insert}=q,round=!!r.round;
  const reach=ease(t,0,out),finish=1-ease(t,.84,1),lift=reach*finish;
  const pull=ease(t,out,.41)*(1-ease(t,.48,insert));
  const snap=ease(t,insert-.05,insert)*(1-ease(t,insert,insert+.065));
  const bolt=kind==='bolt';
  const cycle=ease(t,bolt?.795:.72,.84)*(1-ease(t,.85,bolt?.905:.94));
  // Present the magazine well above the lower edge, then seat and rack.
  pos.x-=lift*.065;pos.y+=lift*(kind==='top'?-.017:.074)+snap*.016;
  pos.z-=lift*.055+cycle*.019;
  const present=bolt?lift*(1-ease(t,.665,.79)):0;
  pos.z-=present*.095;pos.y+=present*.046;pos.x+=present*.027;
  if(r.mag && !round){
    r.mag.position.copy(r.magHome).addScaledVector(scratch.set(q.x,q.y,q.z),pull);
    r.mag.rotation.copy(r.magAngle);r.mag.rotation.x+=pull*q.tilt;r.mag.rotation.z-=pull*.11;
    if(r.guided){
      // Drop along the local grip first. Only swing once the feed is clear.
      const swing=ease(pull,.68,1),drop=w.id==='p90'?-.12:kind==='pistol'?.17:.144;
      const lean=['mp7','vector'].includes(w.id)||kind==='pistol'?Math.tan(r.magAngle.x)*drop:0;
      r.mag.position.copy(r.magHome).add(scratch.set(q.x*swing,-drop*pull,-lean*pull+q.z*swing));
      r.mag.rotation.copy(r.magAngle);r.mag.rotation.x+=swing*q.tilt;r.mag.rotation.z-=swing*.11;
    }
    if(bolt){
      const stow=ease(t,.34,.415)*(1-ease(t,.47,.555));
      r.mag.position.y-=.19*stow;r.mag.position.z+=.042*stow;
    }
    r.mag.visible=bolt?t<.414||t>.471:t<.395||t>.486;
  }
  const hand=handScratch.set(-.047,-.105,kind==='bull' ? .113:kind==='shell'?-.139:-.045);
  if(kind==='top')hand.set(-.052,.075,-.124);
  if(kind==='belt'||kind==='drum')hand.set(-.09,-.095,-.047);
  if(kind==='helical')hand.set(-.046,-.052,-.245);
  if(kind==='tube')hand.set(-.069,.038,.19);
  if(kind==='wheel')hand.set(-.09,.038,-.026);
  if(kind==='shell' && w.info.feed==='twin')hand.x=(ws.shellIndex%2?1:-1)*.024;
  if(kind==='pistol')hand.set(-.034,-.117,.037);
  if(kind==='shell'&&['m870','benelli'].includes(w.id))hand.set(-.023,-.047,-.127);
  if(round){
    const a=1-ease(t,.35,insert);hand.x-=a*.091;hand.y-=a*.14;hand.z+=a*.128;
    r.round.position.copy(hand);r.round.position.x+=.023;r.round.visible=t>.22&&t<insert;
  } else hand.addScaledVector(scratch.set(q.x,q.y,q.z),pull);
  if(r.guided&&!round){
    if(w.info.caseGrip)hand.copy(w.info.caseGrip);
    else if(bolt)hand.set(-.036,-.058,.003);
    else if(w.id==='p90')hand.set(-.031,.003,.074);
    else if(w.id==='mp7'||w.id==='vector')hand.set(-.024,-.135,0);
    else hand.set(-.028,-.055,0);
    hand.applyEuler(r.mag.rotation).add(r.mag.position).multiply(w.info.group.scale);
  }
  if(r.cover)r.cover.rotation.x=1.09*ease(t,.045,.25)*(1-ease(t,.76,.92));
  if(r.drum){r.drum.position.x=-.06*lift;r.drum.rotation.y=pull*2.06;}
  const rack=ws.dry||kind==='bolt';
  if(r.lever)r.lever.position.z=-.048+cycle*(rack ? .081:0);
  if(r.charging)r.charging.position.z=r.chargingHome+cycle*(rack ? r.chargingTravel:0);
  if(bolt&&r.charging){
    // Left hand seats the magazine and reacquires the fore-end. The bolt
    // handle is on the right: never send the support hand through the scope.
    const seated=ease(t,insert+.012,.775),hold=ease(t,.68,.76)*(1-ease(t,.932,1));
    const arc=Math.sin(Math.PI*seated)+Math.sin(Math.PI*reach);
    hand.lerp(r.grip,seated);hand.x-=.048*arc;hand.y-=.064*arc;
    const up=ease(t,.758,.797)*(1-ease(t,.905,.94));
    if(w.id==='awp')r.charging.rotation.z=.79*up;
    rightTarget.set(.068,-.03,-.027-r.chargingHome).applyQuaternion(r.charging.quaternion).add(r.charging.position).multiply(w.info.group.scale);
    rightTarget.x+=.018;rightTarget.lerp(r.right.grip,1-hold);
    rightTarget.x+=.048*Math.sin(hold*Math.PI);
    poseArm(r.right,rightTarget);
  }else if(!round && (rack||kind==='belt')){
    if(r.charging)hand.lerp(scratch.set(r.chargingX,.084,r.charging.position.z-.006),ease(t,.69,.81));
    else hand.lerp(scratch.set(-.034,.063,-.039+cycle*.086),ease(t,w.info.caseGrip?.76:.69,w.info.caseGrip?.86:.81));
  }
  poseArm(r,hand.lerp(r.grip,1-lift));
  return {pitch:lift*(kind==='shell'?.25:kind==='belt'?-.13:.15)-snap*.06,
    roll:lift*(kind==='top'?-.24:kind==='pistol'?.44:bolt?.21:.36)+pull*.08-present*.92,
    yaw:lift*(kind==='bull'?.32:.22)-cycle*.07};
}
