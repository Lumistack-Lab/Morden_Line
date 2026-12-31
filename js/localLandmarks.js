// Local, non-colliding detail layers. Created after the static merge so instance transforms survive.
import * as T from 'three';
import { mulberry32 } from './util.js';
const pi=Math.PI, tau=2*pi;
const gold=0xdf9e44, blue=0x126786, ivory=0xffe8b5, iron=0x394d59, orange=0xe66c29, snow=0xe0f4ff;
const dyes=[0xbd4137,0x167d92,0xd18a25,0x41796b,0x953c53];

// One draw per profile, not per rivet. The world owns materials and instance buffers.
function kit(w,group,level){
  const batches=new Map(),pose=new T.Object3D(),rand=mulberry32(w.def.seed*901+level);
  function part(type,color,x,y,z,a,b,c,rx=0,ry=0,rz=0){
    pose.position.set(x,y,z);pose.rotation.set(rx,ry,rz,'YXZ');pose.scale.set(a,b,c);pose.updateMatrix();
    if(!batches.has(type))batches.set(type,[]);
    batches.get(type).push([pose.matrix.clone(),color]);
  }
  const box=(...p)=>part('box',...p),pipe=(col,x,y,z,r,h,rx=0,rz=0)=>part('pipe',col,x,y,z,r,h,r,rx,0,rz);
  function beam(col,a,b,r){
    const p=new T.Vector3(...a),q=new T.Vector3(...b),v=q.clone().sub(p);
    pose.position.lerpVectors(p,q,.5);pose.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,v.clone().normalize());
    pose.scale.set(r,v.length(),r);pose.updateMatrix();
    if(!batches.has('pipe'))batches.set('pipe',[]);
    batches.get('pipe').push([pose.matrix.clone(),col]);
  }
  function finish(){
    for(const [key,rows] of batches){
      const geo=({box:()=>new T.BoxGeometry(),pipe:()=>new T.CylinderGeometry(1,1,1,12),
        drop:()=>new T.ConeGeometry(1,1,7),pot:()=>new T.LatheGeometry([[0,0],[.58,0],[.91,.22],[1,.46],[.88,.69],[.46,.88],[.5,.99],[.38,1],[.31,.86],[0,.77]].map(([x,y])=>new T.Vector2(x,y)),16),
        bulb:()=>new T.SphereGeometry(1,10,7),halo:()=>new T.TorusGeometry(1,.047,6,32),
        flag:()=>new T.ConeGeometry(1,1,3,1,false,pi/2)})[key]();
      const metal=key==='pipe'||key==='halo';
      const m=key==='bulb'?new T.MeshBasicMaterial({toneMapped:false}):new T.MeshStandardMaterial({roughness:metal?.4:.77,metalness:metal?.56:.025});
      const mesh=new T.InstancedMesh(geo,m,rows.length);
      rows.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color));});
      mesh.castShadow=level===2&&key!=='bulb';mesh.receiveShadow=true;mesh.userData.keep=true;
      group.add(mesh);w.ownedArt.push(mesh,m);
    }
  }
  return {part,box,pipe,beam,rand,finish};
}

// Glazed frieze or enamel warning strip, painted once and repeated at physical scale.
function band(w,group,ice,list){
  const cv=document.createElement('canvas');cv.width=512;cv.height=128;
  const c=cv.getContext('2d');c.fillStyle=ice?'#1f343e':'#144365';c.fillRect(0,0,512,128);
  for(let i=0;i<4;i++){
    c.save();c.translate(64+i*128,64);
    if(ice){
      c.transform(1,0,-.55,1,0,0);c.fillStyle='#ffb32c';c.fillRect(-32,-54,64,108);
    }else{
      for(let j=0;j<8;j++){
        c.rotate(pi/4);c.beginPath();c.moveTo(0,-58);c.lineTo(16,-23);c.lineTo(0,-5);c.lineTo(-16,-23);c.closePath();
        c.fillStyle=j%2?'#20b7ac':'#ac422d';c.strokeStyle='#ffecb0';c.lineWidth=3;c.fill();c.stroke();
      }
      c.fillStyle='#fbc86c';c.fillRect(-9,-9,18,18);
    }
    c.restore();
  }
  c.fillStyle=ice?'#b0d2d8':'#f0b766';for(const y of [2,121])c.fillRect(0,y,512,5);
  const rng=mulberry32(231);for(let i=0;i<2200;i++){c.fillStyle=i%2?'#0003':'#fff3';c.fillRect(rng()*512,rng()*128,1+rng()*4,1+rng()*2);}
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.anisotropy=4;
  const mat=new T.MeshStandardMaterial({map,roughness:ice?.58:.34,metalness:ice?.34:.04,side:T.DoubleSide});
  const pos=[],uv=[];
  for(const [x,y,z,width,h] of list){
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      pos.push(x+(a-.5)*width,y+(b-.5)*h,z);uv.push(a*width/(4*h),b);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=true;group.add(mesh);w.ownedArt.push(map,mat);
}

function bazaar(w,group,l,k){
  const {part,box,pipe,beam,rand}=k,tiles=[];
  for(const {x,h,width,entry,face,side,i} of w.dyers){
    const z=face-side*.21,color=dyes[i%dyes.length],win=x-entry;
    if(l===1){
      box(color,x,h+.62,z,width-.52,.55,.11);
      box(0xd5aa73,x,h+.98,z,width-.28,.16,.43);
      box(blue,win,2.31,face-side*1.145,2.24,.32,.059);
    }else if(l===2){
      tiles.push([x,h+.62,z-side*.062,width-.55,.46],[win,2.31,face-side*1.183,2.21,.31]);
      for(const s of [-1,1]){
        box(color,win+s*.94,1.53,z,.43,1.25,.105);
        box(0x75442b,x+entry+s*1.12,1.28,z,.15,2.55,.16);
        for(const yy of [2.39,.21])box(gold,x+entry+s*1.12,yy,z,.23,.17,.23);
      }
      // Two pendant lanterns mounted clear of the door opening.
      for(const a of [-1,1]){
        const xx=x+entry+a*1.33,zz=face-side*.52;
        beam(iron,[xx,2.83,z],[xx,2.83,zz],.035);pipe(iron,xx,2.7,zz,.018,.26);
        part('bulb',0xffbf61,xx,2.38,zz,.115,.207,.115);
        for(const y of [2.2,2.56])pipe(gold,xx,y,zz,.128,.062);
      }
    }else{
      for(const s of [-1,1])for(let j=0;j<9;j++)box(0x704337,win+s*.94,1+j*.13,z-side*.07,.38,.045,.06,.22);
      for(let j=-4;j<=4;j++)box(ivory,x+j*(width-.8)/9,h+.16,z,.14,.23,.41);
      for(let j=-6;j<=6;j++)pipe(color,win+.16*j,2.095,face-side*1.145,.018,.12+rand()*.09);
    }
  }
  if(l===2)band(w,group,false,tiles);
  const street=w.dyers.filter(site=>Math.abs(site.face)<12);
  // Arc of a suspended festival line; anchors land on the street parapets.
  for(let i=0;i<6;i++){
    const a=street[i],b=street[i+6];if(!a||!b)continue;
    const at=t=>[T.MathUtils.lerp(a.x,b.x,t),T.MathUtils.lerp(a.h+.89,b.h+.89,t)-.92*Math.sin(t*pi),T.MathUtils.lerp(a.face,b.face,t)];
    if(l===2)for(let j=0;j<24;j++){
      beam(0x50392a,at(j/24),at((j+1)/24),.018);
      const [x,y,z]=at((j+.5)/24);
      part('flag',dyes[(i+j)%5],x,y-.195,z,.29,.394,.029,0,pi/2,pi);
    }
    if(l===3)for(let j=1;j<12;j++){
      const [x,y,z]=at(j/12);part('bulb',0xffd691,x,y-.048,z,.044,.066,.044);
    }
  }
  for(const side of [-1,1])for(const x of [-5,0,5]){
    const z=3.2*side;
    if(l===2)for(let j=-2;j<=2;j++){
      const r=.155+rand()*.075;part('pot',j%2?0xbd6238:dyes[(j+4)%5],x+j*.52,1.072,z,r,.29+rand()*.26,r);
    }
    if(l===3)for(let j=-5;j<=5;j++){
      pipe(dyes[(j+5)%5],x+j*.236,1.156,z-side*.433,.083,.31,pi/2);
      pipe(ivory,x+j*.236,1.156,z-side*.59,.039,.022,pi/2);
    }
  }
  // Bathhouse: segmented copper ribs and glazed base ring follow the existing dome.
  if(l===1){part('halo',gold,0,5.99,-40,4.01,4.01,2.6,pi/2);part('bulb',gold,0,10.38,-40,.28,.35,.28);}
  if(l===2)for(let j=0;j<16;j++){
    const a=tau*j/16,at=t=>[4.031*Math.cos(a)*Math.cos(t),5.8+4.031*Math.sin(t),-40+4.031*Math.sin(a)*Math.cos(t)];
    for(let i=0;i<12;i++)beam(gold,at(pi*i/24),at(pi*(i+1)/24),.038);
  }
}

function winter(w,group,l,k){
  const {box,pipe,beam,part,rand}=k,warning=[];
  // Outward normal s faces the central crossroads. Keep ladders on the rear walls clear.
  for(const [x,z,width,h,s] of [[-28,-18,26,8,1],[28,17,22,7,-1]]){
    const front=z+s*.38, half=width/2;
    if(l===1){
      box(0x224c62,x,h-.32,z+s*.20,width+.12,.69,.21);
      box(orange,x,h+.05,z+s*.29,width+.28,.16,.28);
      box(snow,x,h+.36,z+s*.31,width+.38,.16,.43);
      for(const side of [-1,1]){
        const xx=x+side*(half-.63);
        box(0x20566f,xx,h*.46,z+s*.2,1.04,h*.92,.23);
        box(orange,xx,.88,front,.94,1.72,.15);
        box(snow,xx,1.78,front,1,.16,.22);
      }
    }
    if(l===2){
      for(const side of [-1,1]){
        const xx=x+side*(half-1.63),yy=h-2.57,zz=z+s*.48;
        pipe(orange,xx,yy/2,zz,.17,yy);
        pipe(iron,xx-side*.45,yy/2,zz,.105,yy);
        pipe(orange,xx-side*2.2,yy,zz,.17,4.55,0,pi/2);
        pipe(iron,xx-side*4.42,yy,z+s*.25,.19,.58,pi/2);
        for(const y of [.38,1.61,yy-.32]){
          pipe(iron,xx,y,zz,.216,.145);box(iron,xx-side*.23,y,z+s*.28,.87,.115,.33);
        }
        const door=x+side*(s>0?6:5);
        box(iron,door,2.94,front,3.58,.17,1.1);
        box(snow,door,3.063,front,3.62,.10,1.13);
        box(iron,door,2.79,z+s*.93,3.56,.21,.065);
        warning.push([door,2.79,z+s*.97,3.54,.19]);
        for(const sign of [-1,1]){
          beam(iron,[door+sign*1.47,2.92,z+s*.81],[door+sign*1.47,3.56,z+s*.15],.038);
          part('bulb',0xffb84c,door+sign*1.21,2.80,z+s*.63,.13,.082,.11);
        }
        for(let i=0;i<6;i++)box(iron,x+side*(.94+i*1.75),h-.33,z+s*.326,.085,.61,.11);
      }
    }
    if(l===3){
      for(let j=0;j<125;j++){
        const len=.09+rand()**3*.56,r=.026+rand()*.043;
        part('drop',0xb1dbee,x+(rand()-.5)*width,h+.31-len/2,z+s*.48,r,len,r,0,0,pi);
      }
      for(const side of [-1,1]){
        const xx=x+side*(half-1.63);
        pipe(iron,xx,1.61,z+s*.75,.054,.45,pi/2);
        part('halo',0xcf3520,xx,1.61,z+s*.96,.29,.29,.57);
        for(let j=0;j<6;j++){
          const a=j*pi/3;beam(0xd13b23,[xx,1.61,z+s*.96],[xx+.29*Math.cos(a),1.61+.29*Math.sin(a),z+s*.96],.015);
        }
        for(let j=0;j<15;j++){
          const dx=rand()*3.24-1.62,len=.09+rand()*.24;
          part('drop',snow,x+side*(s>0?6:5)+dx,3.05-len/2,z+s*.91,.034,len,.034,0,0,pi);
        }
      }
    }
  }
  if(l===2){
    band(w,group,true,warning);
    // Insulated pipe sleeves on both legs of the existing elevated line.
    for(let i=0;i<17;i++)for(const side of [-1,1]){
      const p=-15.8+2*i;
      pipe(i%4?iron:gold,-18+side*.77,7.41,p,.322,.14,pi/2);
      pipe(i%4?iron:gold,p,7.41,18.3+side*.77,.322,.14,0,pi/2);
    }
    for(let j=0;j<4;j++){
      const a=j*pi/2;part('bulb',0xff4726,-29+1.17*Math.cos(a),14.01,-23+1.17*Math.sin(a),.105,.143,.105);
    }
    pipe(iron,-29,13.9,-23,1.31,.10);
  }
  if(l===3){
    for(let i=0;i<34;i++)for(const s of [-1,1]){
      const p=-16.55+i;
      box(snow,-18+s*1.21,7.97,p,.14,.09,.98);
      box(snow,p,7.97,18.3+s*1.21,.98,.09,.14);
    }
    steam(w,group,rand);
  }
}

function steam(w,group,rand){
  const cv=document.createElement('canvas');cv.width=cv.height=128;
  const ctx=cv.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'#f2fcffff');grad.addColorStop(.45,'#deedffa0');grad.addColorStop(1,'#dce8ff00');
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
  const n=32,geo=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(n*3),3);
  geo.setAttribute('position',p);
  const mat=new T.PointsMaterial({size:3.6,map,transparent:true,opacity:.19,depthWrite:false,fog:true});
  const plume=new T.Points(geo,mat);plume.frustumCulled=false;group.add(plume);w.ownedArt.push(map,mat);
  const phase=Array.from({length:n},()=>rand()*tau);
  const drift=t=>{
    if(!group.visible)return;
    for(let i=0;i<n;i++){
      const f=(i/n+t*.157)%1,a=phase[i]+f*2;
      p.setXYZ(i,-29+f*f*8+Math.cos(a)*(.55+f),14.48+f*10+f*Math.sin(a),-23+Math.sin(a)*(.65+1.44*f));
    }
    p.needsUpdate=true;
  };
  drift(0);w.animated.push(drift);
}

export function localLandmarks(w,q){
  const id=w.def.id;
  if(id!=='dune'&&id!=='frost')return;
  if(id==='dune'&&!w.dyers?.length)return; // partial scenes without the bazaar block
  const depth={lite:2,medium:2,high:3,cinema:3}[q.id];
  if(!w.localArt){if(!depth)return;w.localArt=new T.Group();w.root.add(w.localArt);}
  for(let l=1;l<=3;l++){
    let g=w.localArt.children[l-1];
    if(!g&&l<=depth){
      g=new T.Group();g.name=id+'-detail-'+l;w.localArt.add(g);
      const k=kit(w,g,l);(id==='dune'?bazaar:winter)(w,g,l,k);k.finish();
    }
    if(g)g.visible=l<=depth;
  }
}
