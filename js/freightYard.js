// 装卸区。箱体中心、朝向、层数、底层开口。固定布局保持房主与客户端一致。
import * as THREE from 'three';
import { ladder, room } from './mapKit.js';
const lots=[
  [-14,-13,0,3,0], [-2,-13,0,3,1], [12,10,1,2,1], [12,22,1,2,0],
  [-11,10,0,2,0], [1,10,0,2,0], [0,0,1,1,1], [-19,0,0,2,1],
  [19,0,0,2,1], [16,-18,1,3,0], [5,-21,0,1,1], [-20,19,1,2,1],
  [-5,21,0,3,0], [20.5,-21.0,1,2,0], [4.0,18.5,1,3,0], [20.5,-11.5,1,2,0],
  [11.5,-22.0,1,1,0], [9.0,-6.5,1,2,0], [-15.5,16.5,1,3,0], [18.5,16.0,1,3,0],
  [-7.5,1.0,1,2,0], [6.0,3.0,0,2,0], [4.5,-3.5,1,3,0], [-7.5,-21.0,1,2,0],
  [-11.0,-5.0,0,2,0], [-1.0,-21.0,1,1,0], [-19.5,-20.5,1,2,0], [16.0,7.0,1,2,0],
  [8.0,10.5,1,2,0], [-20.0,9.5,1,1,0], [-3.5,15.0,0,2,0], [-21.0,-12.0,1,2,0],
  [-14.0,-9.0,0,1,0], [21.5,6.0,1,1,0], [18.0,24.0,0,1,0], [14.0,-10.0,1,1,0],
  [-15.0,-19.0,1,2,0], [6.0,-15.0,1,3,0], [-11.5,18.0,1,3,0], [-20.0,-4.5,0,1,0],
  [-3.0,-6.5,0,3,0], [-12.0,3.5,1,1,0], [-13.0,24.0,0,2,0], [8.0,19.0,1,2,0]
];
const stairs=[
  [-17.03,-13.0,"w",7.8], [-2.0,-11.78,"s",7.8], [12.0,25.03,"s",5.2], [-11.0,11.22,"s",5.2],
  [1.0,11.22,"s",5.2], [-1.22,0.0,"w",2.6], [14.78,-18.0,"w",7.8], [-5.0,22.22,"s",7.8],
  [2.78,18.5,"w",7.8], [-16.72,16.5,"w",7.8], [-20.72,-20.5,"w",5.2], [6.78,10.5,"w",5.2],
  [-22.22,-12.0,"w",5.2], [4.78,-15.0,"w",7.8], [-3.0,-5.28,"s",7.8]
];
const trim={collide:false};
const colors=['containerBlue','containerRed','containerYellow','containerGreen','containerGray','containerOrange'];
const point=(x,z)=>new THREE.Vector3(x,0,z);

// 桥面止于两排箱体内缘，梁下留一条独立通道。
function bridge(w,x,z,along,h) {
  const deck=(u,v,y,len,depth,height,m,opts)=>w.box(x+(along?v:u),y,z+(along?u:v),along?depth:len,height,along?len:depth,m,opts);
  deck(0,0,h-.21,5.94,1.72,.21,'wood');
  for(const s of [-1,1]) {
    deck(0,s*.83,h-.33,5.92,.12,.125,'darkMetal',trim);
    deck(0,s*.81,h+.79,5.88,.08,.08,'yellowPaint',trim);
    for(const u of [-2.86,-.98,.98,2.86]) deck(u,s*.81,h,.07,.07,.79,'steel',trim);
  }
  for(let j=-5;j<=5;j++) deck(j*.5,0,h+.003,.019,1.5,.008,'darkMetal',trim);
}

export function freightYard(w) {
  w.ground('concrete'); w.bounds();
  for (let i=0;i<lots.length;i++) {
    const [x,z,along,count,pass]=lots[i];
    for (let j=0;j<count;j++) w.container(x,z,along?Math.PI/2:0,colors[(i+2*j+Math.floor(i/7))%colors.length],2.6*j,pass && j===0);
    if (!pass) continue;
    for (const s of [-1,1]) {
      room(w,x+(along?0:s*3.03),z+(along?s*3.03:0),along?(s>0?'n':'s'):(s>0?'w':'e'),2.8,s*.32);
    }
    w.indoorRects.push({x0:x-(along?1.06:3.03),x1:x+(along?1.06:3.03),z0:z-(along?3.03:1.06),z1:z+(along?3.03:1.06),roofY:2.6});
    w.pointLight(x,2.1,z,0xffda94,2.6,4.5);
  }
  for (const [x,z,side,h] of stairs) ladder(w,x,z,side,h,0,true);
  bridge(w,-8,-13,false,7.8); bridge(w,12,16,true,5.2); bridge(w,-5,10,false,5.2);
  for (const x of [-26,26]) {
    for(const z of [-24,24]) {
      w.box(x,0,z,.72,13.8,.72,'yellowPaint');
      w.box(x,.02,z,.91,.76,.91,'darkMetal',trim);
      w.box(x,13.8,z,1.06,.25,1.06,'darkMetal',trim);
    }
    w.box(x,14.05,0,1.01,.94,49,'yellowPaint',trim);
    for(let z=-20;z<=20;z+=8)w.box(x,13.91,z,.65,.12,1.15,'lampCold',trim);
    for(let z=-21;z<=21;z+=3)w.box(x*.92,.015,z,.12,.017,1.4,'yellowPaint',trim);
  }
  for(const z of [-24,24]) w.box(0,14.05,z,50.99,.94,.97,'yellowPaint',trim);
  w.posts.push({x:-14,y:7.8,z:-13,kind:'mg'},{x:12,y:5.2,z:22,kind:'mg'});
  w.spawns.A=[-18,-8,0,8,18].map(z=>point(-25,z));
  w.spawns.B=[-18,-8,0,8,18].map(z=>point(25,z));
  w.flagPos=[point(-16,4.2),point(0,4.8),point(17,-6)];
}
