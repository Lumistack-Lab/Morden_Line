// Five original bevelled silhouettes. All thirty finishes are generated locally, including bare-metal edge wear.
import * as THREE from 'three';
const profiles=[
 ['远帆',[[0,-.014],[.073,-.017],[.15,-.01],[.223,.017],[.135,.013],[.092,.021],[0,.016]]],
 ['弦月',[[0,-.014],[.087,-.011],[.13,-.024],[.184,-.063],[.161,-.015],[.11,.018],[.05,.025],[0,.015]]],
 ['冰凿',[[0,-.017],[.14,-.018],[.194,.006],[.196,.024],[.107,.02],[.052,.026],[0,.019]]],
 ['雨燕',[[0,-.014],[.106,-.021],[.239,0],[.106,.021],[0,.014]]],
 ['断崖',[[0,-.014],[.066,-.02],[.141,-.03],[.179,-.025],[.206,.019],[.11,.023],[.095,.012],[0,.017]]]
];
const palettes=[['熔金',0x432522,0xff8b32,0xffe9b1],['极光',0x0b2445,0x28dabf,0xd4fbff],['电紫',0x271645,0xa052f3,0xff8b9e],['雪隼',0x343b47,0x94a9bd,0xf5faff],['赤潮',0x290f20,0xb31c32,0xffc596],['萤火',0x0f2222,0x548149,0xc8f12a]];
export const FINISHES=profiles.flatMap(([title],profile)=>palettes.map(([name,a,b,c],pat)=>({id:`k${profile}${pat}`,profile,pat,name:`${title} · ${name}`,a,b,c})));
export const finish=id=>FINISHES.find(f=>f.id===id)||FINISHES[0];
const rgb=n=>'#'+n.toString(16).padStart(6,'0');
function texture(f){
  const width=384,height=96,data=new Uint8Array(width*height*4);
  let seed=179+f.profile*17+f.pat;
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const u=i/width,v=j/height,x=u*(4+f.profile*.8),y=v*2,at=4*(j*width+i);
    const n=Math.sin(x*3.7+y*5+Math.sin(y*6+x*4));
    let t;
    switch(f.pat){
      case 0:t=Math.sin(9*y+Math.sin(3*x)+Math.cos(4*y+x)*2);break;
      case 1:t=Math.cos(x+3*y+.7*n);break;
      case 2:t=Math.sin(6*Math.abs(x-y)+Math.floor(y*4)*1.5);break;
      case 3:t=Math.sin(Math.floor(x*4)*36+Math.floor(y*5)*11+Math.floor((x+y)*3)*10);break;
      case 4:t=Math.cos(16*Math.hypot(x-2,y-1)+n*2);break;
      default:t=Math.sin(13*x-y*6)>0 ? .84:Math.cos(y*4+x)*.45;
    }
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const scuff=(seed>>>25)/12-5+Math.sin(j*1.93)*5;
    const v1=t>.76?f.c:t>-.18?f.b:f.a,v2=t>.76?f.b:f.a;
    for(let k=0;k<3;k++){const shift=16-8*k;data[at+k]=THREE.MathUtils.clamp(((v1>>shift)&255)*.8+((v2>>shift)&255)*.2+scuff,0,255);}
    data[at+3]=255;
  }
  const map=new THREE.DataTexture(data,width,height);map.colorSpace=THREE.SRGBColorSpace;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.generateMipmaps=true;map.needsUpdate=true;return map;
}
export function buildBlade(id,detailed=true){
  const f=finish(id),root=new THREE.Group(),[profile,outline]=profiles[f.profile];
  root.userData.profile=profile;
  const map=detailed?texture(f):null;
  const face=new THREE.MeshStandardMaterial({map,color:detailed?0xffffff:f.b,roughness:.29,metalness:.52});
  const edge=new THREE.MeshStandardMaterial({color:0xc6d3de,roughness:.18,metalness:.83});
  const wrap=new THREE.MeshStandardMaterial({color:0x20272b,roughness:.69});
  const accent=new THREE.MeshStandardMaterial({color:f.c,metalness:.36,roughness:.29});
  const part=(g,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,m);root.add(o);o.position.set(x,y,z);return o;};
  const shape=new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(x,y)));
  const geo=new THREE.ExtrudeGeometry(shape,{depth:.0034,bevelEnabled:true,bevelThickness:.0016,bevelSize:.0022,bevelSegments:2});
  const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*4.12,(uv.getY(i)+.064)*10.9);
  const steel=part(geo,[face,edge],0,0,-.0017);steel.name='edge';
  part(new THREE.BoxGeometry(.014,.072,.028),edge,-.008);
  part(new THREE.BoxGeometry(.134,.031,.027),wrap,-.082);
  part(new THREE.BoxGeometry(.016,.037,.032),face,-.15);
  for(const x of [-.025,-.14])part(new THREE.BoxGeometry(.005,.034,.03),accent,x);
  if(detailed){
    for(let j=0;j<9;j++)part(new THREE.BoxGeometry(.004,.032,.029),wrap,-.035-j*.011).rotation.z=-.32;
    for(const x of [-.127,-.053])part(new THREE.CylinderGeometry(.004,.004,.031,10),edge,x).rotation.x=Math.PI/2;
    part(new THREE.TorusGeometry(.012,.0025,8,24),edge,-.163,-.008);
  }
  root.userData.dispose=()=>{root.removeFromParent();root.traverse(o=>o.geometry?.dispose());map?.dispose();for(const m of [face,edge,accent,wrap])m.dispose();};
  return root;
}
// The fist and blade share a grip axis (+X). The sleeve pivots separately at the wrist.
export function buildGrip(hand,glove,sleeve){
  const arm=new THREE.Group();arm.visible=false;
  const pad=(x,y,z,rx,ry,rz,roll=0)=>{
    const o=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),glove);
    o.position.set(x,y,z);o.scale.set(rx,ry,rz);o.rotation.z=roll;hand.add(o);
  };
  pad(-.006,-.008,-.024,.061,.044,.034);
  for(let i=0;i<4;i++){
    const x=.042-i*.028;
    pad(x,-.028,.002,.016,.024,.032);
    pad(x,-.006,.022,.015,.032-i*.002,.016);
  }
  pad(.018,.025,.025,.045,.019,.018,.24);
  pad(-.026,-.026,-.016,.044,.04,.039);
  for(const [r,R,len,y,material] of [[.039,.062,1,-.5,sleeve],[.047,.048,.13,-.064,glove]]){
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,R,len,14),material);
    mesh.position.y=y;arm.add(mesh);
  }
  arm.userData.up=new THREE.Vector3(0,1,0);arm.userData.dir=new THREE.Vector3();return arm;
}
// Cock, cut through the aim line at the hit frame, follow through, settle.
const thrust=[[.29,-.115,-.24,1.11,.38,-.56],[.018,-.06,-.64,1.68,.09,-.23],[.07,-.132,-.51,1.92,.24,-.46]];
const cuts=[
 [[.28,-.106,-.31,.94,.78,-.36],[.041,-.058,-.508,2.02,.18,-.6],[-.174,-.152,-.42,2.69,-.26,-.81]],
 [[-.115,-.194,-.35,2.61,-.13,.68],[.014,-.105,-.525,1.58,.31,.66],[.265,-.065,-.36,.78,.57,.24]]
];
const ease=x=>x*x*(3-2*x);
export function poseBlade(ws,dt){
  const hand=ws.knifeRig,arm=ws.knifeArm,slash=ws.state==='melee';
  if(!hand)return;
  hand.visible=slash||ws.bladeEquipped&&!['cook','throw','use'].includes(ws.state);
  if(arm)arm.visible=hand.visible;
  if(!hand.visible)return;
  const phase=ws.bobPhase||0,run=ws.sprintT||0;
  const rest=[.178+.006*Math.sin(phase),-.174+.006*Math.cos(phase)-.026*run,-.365,2.04+.09*run,.79-.21*run,-.2];
  const pull=ws.state==='switch'?ease(1-Math.min(1,ws.stateT/ws.stateDur)):0;
  let from=rest,to=rest,f=0;
  if(slash){
    const [wind,hit,end]=ws.heavyMelee?thrust:cuts[ws.backhand?1:0],t=ws.stateT;
    const cock=ws.heavyMelee?.18:.058,impact=ws.heavyMelee?.265:.115,follow=ws.heavyMelee?.38:.192;
    if(t<cock){to=wind;f=ease(t/cock);}
    else if(t<impact){from=wind;to=hit;f=((t-cock)/(impact-cock))**1.6;}
    else if(t<follow){from=hit;to=end;f=1-((follow-t)/(follow-impact))**2;}
    else {from=end;f=ease(Math.min(1,(t-follow)/(ws.stateDur-follow)));}
  }
  const at=i=>from[i]+(to[i]-from[i])*f;
  hand.position.set(at(0)+pull*.06,at(1)-pull*.23,at(2)+pull*.08);
  hand.rotation.set(at(5)-pull*.35,at(3),at(4)-pull*.66,'YZX');
  if(arm){
    arm.position.set(-.027,-.028,-.018).applyQuaternion(hand.quaternion).add(hand.position);
    const {dir,up}=arm.userData;dir.set(.32,-.43,.035).sub(arm.position);
    arm.scale.y=dir.length();arm.quaternion.setFromUnitVectors(up,dir.normalize().negate());
  }
}
export function bladeDrawer(menu,ci){
  const c=menu.game.profile.classes[ci];let current=finish(c.blade);
  const r=menu.picker('近战刀','左键轻击 35 · 右键重击 75 · 武器键可在设置中调整',
  `<div class="knifeGrid">${FINISHES.map(f=>`<button type="button" data-finish="${f.id}" style="--a:${rgb(f.a)};--b:${rgb(f.b)};--c:${rgb(f.c)}"><svg viewBox="-81 -35 330 104" aria-hidden="true"><path d="M-72 -12h66v24h-66z M-7 -27h7v54h-7z" fill="#87949b"/><path d="M${profiles[f.profile][1].map(([x,y])=>x*1000+' '+(-y*1000)).join(' L')}Z" fill="${rgb(f.b)}" stroke="${rgb(f.c)}" stroke-width="3"/></svg>${f.name}</button>`).join('')}</div><button type="button" class="btn small bladeApply">装备</button>`);
  function select(f){current=f;for(const b of r.querySelectorAll('[data-finish]'))b.setAttribute('aria-pressed',String(b.dataset.finish===f.id));r.querySelector('.bladeApply').textContent='装备　'+f.name;}
  menu.on(r,'[data-finish]',b=>select(finish(b.dataset.finish)));select(current);
  menu.on(r,'.bladeApply',()=>{c.blade=current.id;menu.game.saveProfile();menu.showLoadouts();});
}