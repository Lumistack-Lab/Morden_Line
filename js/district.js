// Detached scenery: no physics, navigation, spawn or gameplay RNG changes.
import * as T from 'three';
import {mulberry32} from './util.js';
export function district(w){
  const {id,seed}=w.def,rand=mulberry32(seed+1753),root=new T.Group();
  const city=id==='neon',port=id==='yard',ice=id==='frost',air=id==='airfield';
  const batches=[[],[],[]],pivot=new T.Object3D();
  for(let side=0;side<4;side++){
    const angle=side*Math.PI/2,origin=w.half+(city?51:air?47:31);
    function part(x,y,z,a,b,c,color,kind=0,tilt=0){
      pivot.position.set(x,y,origin+z).applyAxisAngle(T.Object3D.DEFAULT_UP,angle);
      pivot.rotation.set(0,angle,tilt,'YXZ');pivot.scale.set(a,b,c);pivot.updateMatrix();
      batches[kind].push([pivot.matrix.clone(),color]);
    }
    for(let j=-4;j<=4;j++){
      const x=j*16+rand()*3,z=rand()*7;
      const glow=city?[0x80dcff,0xff9184,0x96aaff,0xe0afee][(j+side+4)%4]:0xffdd9f;
      const h=city?26+rand()*63:ice?14+rand()*20:air?9+rand()*6:9+rand()*10;
      const wall=city?0x263751:ice?0x8998a7:air?0x94928d:0xc19975;
      if(port){
        if(j%3)continue;
        const gold=0xd78b45;
        for(const dx of [-6,6])part(x+dx,13,z,1.15,28,2,gold,0,dx*.022);
        part(x,27,z,29,1.2,2.5,gold);part(x-5,31,z,1,8,1,gold);
        part(x+4,31,z,.22,20,.22,0x4d4d52,0,1.19);
        part(x-8,28.6,z,4,2.4,3,0x344558);
        for(const dx of [6,7])part(x+dx,21,z,.12,11,.13,0x343648);
        part(x+6.5,15.5,z,4,.65,2,gold);part(x-5,35,z,.4,.4,.4,0xff5347,1);
        continue;
      }
      part(x,h/2,z,13,h,11,wall);part(x,h,z,13.5,.7,11.6,ice?0xe8f4ff:0x616475);
      part(x+2,h+1.3,z,5,2,4,0x545762);
      for(let y=3;y<h-1;y+=3.35){
        part(x,y,z-5.56,12,.19,.36,0x43505c);
        for(let u=-5;u<=5;u+=2.5){
          const lit=rand()<(city ? .54 : .16);
          part(x+u,y+1.1,z-5.55,1.68,1.54,.09,lit?glow:0x314456,lit?1:0);
        }
      }
      if(city){
        for(const dx of [-6,6])part(x+dx,h*.5,z-5.8,.23,h,.24,glow,1);
        part(x,h+3,z,8,5,6,0x27334c);part(x,h+5.5,z,8.4,.29,6.3,glow,1);
      }else if(ice){
        part(x-3,h+7,z,2.7,16,2.7,0xadb1ba,2);
        for(let k=0;k<3;k++)part(x-3,h+14-k*3,z,2.78,1.45,2.78,0xb95143,2);
      }else if(air && j%3===0){
        part(x,h+8,z,5,17,5,0xaab2b8,2);part(x,h+17,z,11,3,11,0x334354,2);
        part(x,h+19,z,12,.6,12,0xe1cbb1,2);
      }else{
        part(x-3,h+2,z,3,3.6,3,0x68727b,2);
        for(const dy of [1,3])part(x-3,h+dy,z,3.12,.16,3.12,0x354456,2);
      }
      const y=h+(air?19:city?6:2);
      part(x+3,y+3,z,.15,6,.15,0x343648);part(x+3,y+6,z,.38,.38,.38,0xff5743,1);
    }
  }
  for(const [k,list] of batches.entries()){
    if(!list.length)continue;
    const mat=k===1?new T.MeshBasicMaterial({color:new T.Color(2.25,2.25,2.25)}):new T.MeshLambertMaterial();
    const mesh=new T.InstancedMesh(k===2?new T.CylinderGeometry(.5,.5,1,16):new T.BoxGeometry(),mat,list.length);
    list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))});
    mesh.userData.keep=true;root.add(mesh);w.ownedArt.push(mat,mesh);
  }
  return root;
}

// Visible fastening hardware, no extra collision or per-object draw calls.
export function hardware(w){
  const bolts=[],plates=[];
  for(const {x,y,z,along,lamp,doorOpen} of w.fixtureSites||[]){
    if(lamp){
      for(const a of [-.18,.18])for(const b of [-.18,.18])bolts.push([x+a,.123,z+b,.045,.046,.045]);
      for(let i=0;i<6;i++)plates.push([x,.875+i*.045,z+.109,.098,.014,.011]);
      for(const h of [.56,1.29,4.94])plates.push([x,h,z,.195,.04,.195]);
      continue;
    }
    const fit=(list,u,v,h,a,b,c)=>list.push([x+(along?v:u),y+h,z+(along?u:v),along?c:a,b,along?a:c]);
    for(const side of [-1,1]){
      for(const h of [.074,2.53])for(let i=-6;i<=6;i++)fit(bolts,i*.428,side*1.271,h,.034,.034,.022);
      if(!doorOpen)for(const k of [-1,1])for(const h of [.4,1.32,2.18]){
        fit(plates,side*3.061,k*.99,h,.065,.136,.24);
        fit(bolts,side*3.10,k*.934,h,.021,.045,.045);
      }
    }
  }
  const group=new T.Group();
  for(const list of [bolts,plates]){
    if(!list.length)continue;
    const mat=new T.MeshStandardMaterial({color:list===bolts?0xb2bcc1:0x41484c,roughness:.41,metalness:.74});
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),mat,list.length),m=new T.Matrix4();
    list.forEach(([x,y,z,a,b,c],i)=>mesh.setMatrixAt(i,m.makeScale(a,b,c).setPosition(x,y,z)));
    mesh.userData.keep=true;mesh.receiveShadow=true;group.add(mesh);w.ownedArt.push(mesh,mat);
  }
  return group;
}
