import {CylinderGeometry, RingGeometry, BoxGeometry, SphereGeometry} from 'three';
import {mulberry32} from './util.js';
import {sign} from './districts.js';
const trim={collide:false};

// The old quarter's circular inlays and garden islands, built for these plazas.
function square(w,{x,z,r,name},main){
  const R=main?9.7:4.6;
  w.box(x,0,z,2*r,.125,2*r,'cityPaving');
  const ring=(a,b,y,m)=>w.mesh(new RingGeometry(a,b,72).rotateX(-Math.PI/2),m,x,y,z,trim);
  ring(R-.75,R+.78,.132,'citySlate');ring(R-.14,R+.14,.146,'cityJade');
  ring(R*.58,R*.63,.14,'cityChampagne');
  w.mesh(new CylinderGeometry(R*.42,R*.45,.22,48),'cityFrit',x,.235,z);
  w.collider(x-R*.34,.12,z-R*.34,x+R*.34,.345,z+R*.34);
  ring(R*.33,R*.37,.352,'cityWarm');
  // Staggered borders keep the crossing axes and entrances unobstructed.
  for(const s of [-1,1])for(const k of [-1,1]){
    const u=x+s*r*.56,v=z+k*r*.54,a=main?7.8:3.2;
    w.box(u,.125,v,a,.49,2,'cityPlaster');w.box(u,.615,v,a-.23,.16,1.78,'grass',trim);
    w.box(u,.47,v-k*1.015,a-.32,.056,.055,'cityJade',trim);
    w.tree(u,v,main?1.31:.87);
    w.pointLight(u-s*1.7,2.12,v-k*1.8,0xffdfab,10,8);
    for(const j of [-1,1]){
      const t=u+j*a*.34;
      w.mesh(new SphereGeometry(main?.84:.42,9,6).scale(1,.74,.9),'cityLeaf',t,.86,v,trim);
      if(main){
        w.box(t,.125,v-k*2.54,2.26,.42,.66,'cityOak');
        w.box(t,.54,v-k*2.28,2.25,.39,.096,'cityOak');
      }
    }
    if(!main)continue;
    // Perforated bronze screens and a low covered neighbourhood pavilion.
    const screen=x+s*22.8;
    for(let j=-5;j<=5;j++)w.box(screen,.125,v+j*.49,.32,2.21+.18*Math.cos(j),.14,'cityChampagne');
    w.box(screen,.4,v,.14,.08,5.4,'steel',trim);
    w.box(screen,2.14,v,.14,.08,5.4,'steel',trim);
    if(k<0)continue;
    for(const i of [-1,1])for(const j of [-1,1])w.box(u+i*4,.125,z+22+j*1.82,.24,3.28,.24,'steel');
    w.box(u,3.405,z+22,9.62,.26,5.41,'citySlate');
    w.box(u,3.34,z+20.2,8.12,.057,.14,'cityWarm',trim);
    (w.plazaGlass??=[]).push([u,1.605,z+23.88,7.88,2.96,.09]);
    w.box(u,.125,z+22.84,5.6,.48,.78,'cityChampagne');
    for(const s of [-1,1])w.box(u+s*1.6,2.58,z+24.07,.085,.84,.085,'cityFrame',trim);
    sign(w,u,2.54,z+24.11,4,.6,name,'#bce6db',0);
  }
}
function playground(w,{x,z},mirror){
  w.box(x,0,z,19,.096,15,'citySlate');
  w.box(x-4,.096,z,9.6,.024,12,'containerBlue',trim);
  w.box(x+4.96,.096,z,7.8,.024,12,'containerOrange',trim);
  // A two-seat swing with braces, chains and a low impact mat.
  for(const s of [-1,1]){
    for(const k of [-1,1]){
      const bar=new BoxGeometry(.14,3.25,.14).rotateX(k*.32);
      w.mesh(bar,'steel',x-4+3*s,1.63,z+k*.51);
    }
    const c=x-4+1.34*s;
    for(const k of [-1,1])w.box(c+k*.44,.68,z,.042,2.49,.042,'steel',trim);
    w.box(c,.56,z,1.06,.12,.51,'rubber');
  }
  w.box(x-4,3.13,z,6.58,.18,.22,'yellowPaint');
  const u=x+4.6;
  for(let i=0;i<7;i++)w.box(u,.12,z-mirror*(3.6-i*.39),1.57,.25*(i+1),.39,i%2?'cityWarm':'citySlate');
  w.box(u,.12,z,1.72,1.75,2.13,'cityJade');
  for(const s of [-1,1]){
    w.box(u+s*.84,1.87,z,.09,.84,2.12,'steel');
    w.mesh(new BoxGeometry(.105,.32,3.97).rotateX(mirror*.45),'yellowPaint',u+s*.65,1.15,z+mirror*2.83);
  }
  w.mesh(new BoxGeometry(1.3,.1,3.97).rotateX(mirror*.45),'steel',u,.96,z+mirror*2.83);
  for(let i=0;i<12;i++)w.collider(u-.66,0,z+mirror*(1.04+i*.297)-.15,u+.66,1.85-.148*i,z+mirror*(1.04+i*.297)+.15);
  for(const k of [-1,1])w.tree(x+8*k,z-5.47,.87);
}
function boulevard(w,vertical,fixed,start,end,breaks){
  const at=(u,v)=>vertical?[fixed+v,u]:[u,fixed+v];
  const strip=(u,v,y,l,d,h,m,opt=trim)=>{
    const [x,z]=at(u,v);w.box(x,y,z,vertical?d:l,h,vertical?l:d,m,opt);
  };
  for(const s of [-1,1]){
    strip((start+end)/2,4.22*s,.013,end-start,.12,.012,'whitePaint');
    let last=start;
    for(const next of [...breaks,end+5]){
      const length=next-5-last;
      if(length>0){
        strip(last+length/2,s*5.94,0,length,2.94,.146,'cityPaving',{});
        strip(last+length/2,s*4.51,.145,length,.18,.036,'cityPlaster');
        strip(last+length/2,s*6.7,.147,length,.28,.012,'cityChampagne');
      }
      last=next+5;
    }
  }
  for(let u=start+3;u<end-1;u+=5)strip(u,0,.016,2.47,.18,.016,'yellowPaint');
  for(const p of breaks)for(let j=-4;j<=4;j++)strip(p+5.84,j*.91,.026,1.55,.42,.014,'whitePaint');
  for(let u=start+8,i=0;u<end-3;u+=11,i++){
    if(breaks.some(p=>Math.abs(p-u)<7))continue;
    const v=(i%2?1:-1)*5.2,[x,z]=at(u,v);
    strip(u,v,.146,2.8,1.11,.35,'citySlate',{});strip(u,v,.496,2.7,1,.12,'grass');
    if(i%3===1)w.lampPost(x,z,0xffdfa8,vertical?0:Math.PI/2,8);
    else w.tree(x,z,.78+.13*(i%4));
  }
}
export function publicSpace(w){
  const core=w.regions.includes('core'),belt=w.regions.includes('newtown');
  w.plazas=core?[{name:'星环广场',x:170,z:0,r:28},{name:'栖霞庭',x:72,z:-96,r:12},{name:'南园',x:268,z:96,r:12}]:[];
  w.plazas.forEach((p,i)=>square(w,p,i===0));
  w.playgrounds=belt?[{x:-79,z:-24},{x:-36,z:24}]:[];
  w.playgrounds.forEach((p,i)=>playground(w,p,i?1:-1));
  if(core){
    boulevard(w,true,170,-146,-28,[-115,-78,-44]);
    boulevard(w,true,170,28,146,[44,78,115]);
    boulevard(w,false,0,22,142,[54,90,126]);
    boulevard(w,false,0,198,317,[214,250,286]);
  }
  if(belt){
    boulevard(w,false,0,-140,20,[-99,-56,-19]);
    for(const z of [-39,40])for(let x=-137;x<16;x+=6)w.box(x,.012,z,2.7,.012,.11,'whitePaint',trim);
    for(const x of [-99,-56,-19])for(const s of [-1,1]){
      for(let j=10;j<78;j+=5)w.box(x,.006,s*j,.12,.013,2.44,'yellowPaint',trim);
      for(const j of [36,67]){
        w.box(x+3,0,s*j,1.08,.5,2.7,'citySlate');w.box(x+3,.5,s*j,1,.27,2.63,'grass',trim);
        w.tree(x+3,s*j,.81);
      }
    }
  }
  for(const [x,z] of [[-101,16],[-55,-38],[-16,45],[78,2.62],[262,-2.9],[167.5,125]])if(w.districtAt(x,z))w.car(x,z,x>164&&x<175?0:Math.PI/2,0x465a71);
}

// Extend each arm of the actual T boundary, not the old square horizon.
// No physics/nav entries; repeated façade parts go into the city instance pages.
export function outskirts(w){
  const rand=mulberry32(23041);
  w.outerBlocks=0;
  function band(x0,x1,z0,z1){
    w.box((x0+x1)/2,.005,(z0+z1)/2,x1-x0,.044,z1-z0,'asphalt',trim);
    // A single window atlas per skyline block replaces the separate window bars.
    for(let x=x0+11;x<x1-9;x+=23)for(let z=z0+11;z<z1-9;z+=23){
      if(Math.hypot(x,z)>594)continue;
      const a=15+rand()*5,d=14+rand()*6,h=42+Math.floor(rand()*37)*3.4;
      const u=x+rand()*2-1,v=z+rand()*2-1;
      w.outerBlocks++;w.highestBackdrop=Math.max(w.highestBackdrop||0,h);
      w.box(u,.05,v,a,h,d,'citySky',trim);
      w.box(u,h+.05,v,a+.19,.52,d+.19,'cityBlack',trim);
      if(rand()<.44)w.box(u,h-.45,v,a+.04,.23,d+.04,rand()<.5?'cityAzure':'cityRose',trim);
    }
  }
  const rects=w.regions.map(id=>w.def.layout.regions[id]);
  for(const r of rects){if(r===w.def.layout.regions.old)continue;band(r.x0,r.x1,-620,r.z0);band(r.x0,r.x1,r.z1,620);}
  if(!w.regions.includes('old'))band(-620,rects[0].x0,-620,620);
  if(w.regions.at(-1)!=='old')band(rects.at(-1).x1,620,-620,620);
  // Mark dry parcels in the shared wetness image. Value 255 is outside the
  // procedural road's [37,186] range and explicitly skipped by the SSR pass.
  const tex=w.streetMap;if(!tex)return;
  const {data,width:n}=tex.image,scale=n/w.streetScale;
  for(const r of w.indoorRects){
    const lo=Math.max(0,Math.floor(n/2+scale*r.x0)-1),hi=Math.min(n,Math.ceil(n/2+scale*r.x1)+1);
    const start=Math.max(0,Math.floor(n/2-scale*r.z1)-1),end=Math.min(n,Math.ceil(n/2-scale*r.z0)+1);
    for(let j=start;j<end;j++)for(let i=lo;i<hi;i++)data[4*(j*n+i)+1]=255;
  }
  tex.needsUpdate=true;
}
