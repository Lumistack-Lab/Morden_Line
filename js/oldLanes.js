// v1.9.0 street plan in its original local coordinates. Translate at the
// builder boundary so destructible props, light targets and stair links stay in world space.
import * as THREE from 'three';
import * as kit from './mapKit.js';
import {sign,walkway} from './districts.js';
import {pave} from './pavement.js';
const trim={collide:false};
function streets(world,dx){
  const w={animated:world.animated,ownedArt:world.ownedArt};
  for(const name of ['box','block','lampPost','car','tank','tree','crate','crateStack','barrel','building',
    'tower','neon','pointLight','jersey','barrier'])w[name]=(x,...args)=>world[name](x+dx,...args);
  w.mesh=(g,m,x,...args)=>world.mesh(g,m,x+dx,...args);
  for(const name of ['wall','pipe'])w[name]=(a,z,b,...args)=>world[name](a+dx,z,b+dx,...args);
  w.collider=(a,y,z,b,...args)=>world.collider(a+dx,y,z,b+dx,...args);
  w.walk=(a,b)=>{a.x+=dx;b.x+=dx;world.links.push({a,b,type:'walk',speed:4.7});};
  w.zip=(a,z,b,...args)=>kit.zip(world,a+dx,z,b+dx,...args);
  for(const name of ['lift','room','ladder'])w[name]=(x,...args)=>kit[name](world,x+dx,...args);
  return w;
}

export function oldLanes(world,dx){
  const w=streets(world,dx);
  // 人行道
  const sw = (x, z, sx, sz) => w.box(x, 0, z, sx, 0.15, sz, 'cityPaving');
  sw(-28, -8, 44, 3); sw(28, -8, 44, 3); sw(-28, 8, 44, 3); sw(28, 8, 44, 3);
  for(const x of [-8,8])for(const s of [-1,1]){
    w.box(x,0,s*28,3,.15,38,'cityPaving',{visible:false});
    w.box(x,0,s*28.25,3,.15,37.5,'cityPaving',{collide:false});
  }
  // 车道线
  for (let i = -48; i < 48; i += 6) { w.box(i, 0.005, 0, 3, 0.01, 0.15, 'yellowPaint', { collide: false }); pave(w,[-.075,i-1.5,.075,i+1.5],.005,.01,'yellowPaint',[[-1.5,-.075,1.5,.075]]); }
  for (let i = -4; i <= 4; i += 1.2) { w.box(i, 0.005, -11.5, 0.6, 0.01, 3, 'whitePaint', { collide: false }); }
  const highrise = (x, z, width, depth, floors, wall, side, axis, landings) => {
    const h = floors * 3.3, y = h + 0.3, left = x - width / 2, right = x + width / 2;
    const north = z - depth / 2, south = z + depth / 2;
    w.tower(x, z, width, depth, floors, wall, { doors: { n: [0], s: [0], e: [0], w: [0] }, landings, roofStairs: true, floorMat:'cityTile', roofMat:'citySlate' });
    w.box(x,0,z,width-.36,.034,depth-.36,'cityTile');
    if (side === 'e' || side === 'w') w.ladder(side === 'e' ? right + 0.2 : left - 0.2, axis, side, y);
    else w.ladder(axis, side === 's' ? south + 0.2 : north - 0.2, side, y);
    w.room(x, south, 'n', 2.6, 1.35);
    for (let f = 0; f < floors; ++f) {
      const fy = f * 3.3;
      w.wall(x + 1, z + 1.8, right - 0.18, z + 1.8, 3.3, 0.2, 'cityPlaster', [{ c: 1.45, w: 1.85, y1: 2.45 }], fy);
      w.box(right - 1.3, fy, z - 2, 1.15, 1.25, 1.85, 'darkMetal');
      w.box(right - 0.72, fy + 1.6, z - 2, 0.065, 0.72, 1.4, f % 2 ? 'lamp' : 'lampCold', { collide: false });
    }
    w.box(right - 2.4, y, south - 2.9, 1.65, 1.05, 1.45, 'metalRoof');
  };
  // 西北
  w.building(-15, -15, 10, 8, 4.5, { mat: 'cityPlaster', doors: { s: [0], e: [0] }, windows: { s: [-3.2, 3.2], n: [0] }, floor: 'cityTile', light: 0xffc890 });
  highrise(-15, -34, 12, 19, 5, 'cityChampagne', 'e', -28);
  highrise(-36, -18, 16, 16, 4, 'cityPlaster', 'w', -20);
  highrise(-37, -38, 16, 18, 4, 'cityPearl', 'e', -38);
  w.box(-27, 0, -20, 1.5, 1.4, 3, 'containerGreen'); w.crate(-26, -28, 1); w.box(-27.5, 0, -34, 2, 1.2, 1.2, 'darkMetal');
  // 东北
  highrise(18, -18, 16, 18, 4, 'cityPlaster', 'n', 22);
  w.building(38, -15, 12, 10, 4.2, { mat: 'cityPlaster', doors: { s: [0], w: [0] }, windows: { s: [-3.5, 3.5] }, floor: 'cityTile', light: 0x9ad0ff });
  highrise(36, -36, 18, 22, 5, 'cityChampagne', 'e', -36);
  highrise(16, -41, 12, 12, 3, 'cityPlaster', 'w', -41);
  w.box(27, 0, -30, 2, 1.4, 1.5, 'containerBlue'); w.crateStack(26, -25);
  // 西南
  highrise(-18, 18, 16, 20, 4, 'cityPearl', 's', -17);
  w.building(-38, 15, 12, 10, 4.2, { mat: 'cityPlaster', doors: { n: [0], e: [0] }, windows: { n: [-3.5, 3.5] }, floor: 'cityTile', light: 0xff9ad0 });
  highrise(-36, 37, 16, 14, 4, 'cityPlaster', 'e', 39);
  w.car(-20, 36, 0.05, 0x1a1a1a); w.car(-14, 40, 0.1, 0x6a1010); w.car(-18, 44, Math.PI / 2, 0xd0d0d0);
  neonDistrict(w,highrise);
  w.building(40, 40, 10, 10, 4, { mat: 'cityPlaster', doors: { n: [0], w: [0] }, windows: { n: [3] }, floor: 'cityTile', light: 0xa0ffd0 });
  w.box(30, 0, 44, 6, 1.1, 0.5, 'cityPlaster'); w.box(44, 0, 28, 0.5, 1.1, 6, 'cityPlaster');
  // 街道车辆与掩体
  w.car(-30, -4, Math.PI / 2 + 0.1, 0x202a40); w.car(-2.5, -24, 0.05, 0xb8b020); w.car(3, 22, Math.PI - 0.1, 0x303030);
  w.car(26, 4, -Math.PI / 2, 0x8a1010); w.car(-44, 4, Math.PI / 2, 0x506070);
  // 东南角的加油站：两座可炸毁储油罐 + 油桶，打爆后能连带引燃旁边的车
  w.tank(4, 44, 3.2, 7, 'metal'); w.tank(4, 36, 2.9, 6, 'metal');
  w.pipe(4, 44, 4, 36, 2.2, 0.22);
  w.barrel(9.5, 44, 'containerRed'); w.barrel(10.2, 43.4, 'containerRed');
  w.box(9.6, 0, 40, 2.2, 1.0, 1.2, 'cityPlaster');
  // 公交车
  w.box(3.5, 0, -38, 2.6, 3, 11, 'containerOrange'); w.box(3.5, 1.4, -38, 2.65, 1, 10.5, 'windowLit', { collide: false });
  w.jersey(-18, 0, Math.PI / 2); w.jersey(18, 0, Math.PI / 2); w.jersey(0, 16); w.jersey(0, -16);
  w.barrier(-8.5, -3); w.barrier(8.5, 3);
  // 霓虹
  w.neon(-10.4, 5.5, -15, 4, 1.4, 0xff2aa0, Math.PI / 2);
  w.neon(-15, 5.6, -10.9, 5, 1.2, 0x20e0ff, 0);
  w.neon(32.7, 5, -15, 4, 1.2, 0xffe020, -Math.PI / 2);
  w.neon(-38, 5.5, 9.9, 5, 1.3, 0xa040ff, Math.PI);
  w.neon(-9.9, 8, 18, 5, 2, 0xff3040, Math.PI / 2);
  w.neon(9.9, 9, -18, 5, 2, 0x30ff90, -Math.PI / 2);
  w.neon(40, 4.8, 34.9, 4, 1, 0x20e0ff, Math.PI);
  // 两栋临街高楼同高，机房与楼梯出口不在滑索的直线路径上。
  w.zip(-30,-15,16,-15,13.5,{bend:2.8,bow:1.4});
  w.zip(-13,-25.55,15,-23,16.8,{end:13.5,bend:2.25,bow:1.4});
  w.lift(-9.8,13,'e',13.5,.15);
  w.lift(26.2,-13,'e',13.5);
  for (const [x, z, h, dx, side] of [[-15, -15, 4.5, -3.1, 's'], [38, -15, 4.2, 3.2, 's'], [-38, 15, 4.2, -3.6, 's'], [40, 40, 4, 3.2, 's']]) {
    w.ladder(x + dx, z + (side === 'n' ? -5.2 : x === -15 ? 4.2 : 5.2), side, h + 0.3);
    kit.fixture(w, x, h, z - 1.7, 2.8, x < 0);
    kit.fixture(w, x, h, z + 1.7, 2.8, x > 0);
  }
  w.room(-15, -11, 'n', 2.8, 1.6);
  w.room(38, -10, 'n', 2.8, -1.6);
  w.room(-38, 10, 's', 2.8, 1.6);
  w.room(40, 35, 's', 2.8, -1.6);
  // 灯光
  w.lampPost(-10.5, -30, 0xffd0a0, Math.PI / 2, 16); w.lampPost(10.5, 30, 0xffd0a0, -Math.PI / 2, 16);
  w.lampPost(-30, 10.5, 0xffd0a0, Math.PI, 16); w.lampPost(30, -10.5, 0xffd0a0, 0, 16);
  w.pointLight(-10.5, 5, -14, 0xff2aa0, 8, 14); w.pointLight(10.5, 8, -18, 0x30ff90, 8, 14);
  w.pointLight(-10.5, 7, 18, 0xff3040, 8, 14); w.pointLight(-38, 5, 9, 0xa040ff, 8, 12);
  for(const [id,t] of world.towers.entries())Object.assign(t,{id,district:'old',
    x:(t.x0+t.x1)/2,z:(t.z0+t.z1)/2,width:t.x1-t.x0,depth:t.z1-t.z0});
}

// 北环双塔：楼层从 0 起算，墙心到外表面 0.175 米。跨街廊和露台与门槛齐平。
function northSkyline(w,highrise){
  const floor=f=>f*3.3, skin=.175, front=-56+skin;
  function balcony(x,f,wide,cold){
    const y=floor(f),width=wide?10:6,depth=wide?5:4.2,edge=front+depth;
    const trimMat=cold?'lampCold':'lamp';
    w.box(x,y-.26,front+depth/2,width,.26,depth,'cityPlaster');
    w.box(x,y-.18,edge+.03,width,.09,.06,trimMat,trim);
    w.box(x,y,edge-.09,width,.87,.18,'darkMetal');
    w.box(x,y+.87,edge-.09,width,.055,.2,trimMat,trim);
    for(const s of [-1,1]){
      const end=x+s*(width/2-.1);
      w.box(end,y,front+depth/2-.09,.2,.92,depth-.18,'steel');
      w.box(end,y-1.12,front+.48,.29,.86,.96,'darkMetal');
      if(wide){
        w.box(x+s*3.6,y,front+1.1,1.75,.74,1.04,'metalRoof');
        w.box(x+s*3.6,y+.74,front+1.1,1.6,.1,.92,'grass',trim);
      }
    }
    if(wide)sign(w,x+2.15,y+1.95,front+.03,1.9,.63,`${f+1}F`,cold?'#6af6ff':'#ff9284');
  }
  function span(a,b,f){
    const y=floor(f),z=-62,mid=(a+b)/2;
    if(b-a<20)walkway(w,mid,z,false,b-a,y);
    else{
      // Break up the long sightline with a widened, staggered cover island.
      const length=(b-a-10)/2;
      walkway(w,a+length/2,z,false,length,y);
      walkway(w,b-length/2,z,false,length,y);
      w.box(mid,y-.3,z,10,.3,6,'metalRoof');
      for(const s of [-1,1]){
        w.box(mid,y,z+s*2.9,10,.88,.2,'cityPlaster');
        w.box(mid,y+.88,z+s*2.9,10,.06,.21,f===13?'lampCold':'lamp',trim);
        w.box(mid+s*2.75,y,z+s*1.48,1.15,1.32,1.75,'darkMetal');
        for(const k of [-1,1])w.box(mid+k*4.91,y,z+s*2,.18,.96,1.6,'steel');
      }
    }
    w.walk(new THREE.Vector3(a-1,y,z),new THREE.Vector3(b+1,y,z));
  }
  for(const west of [true,false]){
    const inner=west?-37:36,outer=west?-62:62,side=west?'w':'e',other=west?'e':'w';
    const low=west?4:5;
    // Keep fixed roof connections; pair the side doors with staggered bridges.
    const [first,last]=west?[5,9]:[4,7];
    const doors={[low]:{s:0},[first]:{[side]:1},8:{s:0},[last]:{[side]:1},13:{[other]:1,s:0},16:{s:0},19:{[other]:1,s:0}};
    highrise(inner,-63,west?16:18,14,22,west?'cityPlaster':'cityChampagne',side,-59.5,doors);
    highrise(outer,-63,14,14,10,west?'cityChampagne':'cityPearl',side,-59.5,{3:{s:0},[first]:{[other]:1},8:{s:0},[last]:{[other]:1}});
    for(const x of [inner,outer]){
      const top=floor(x===inner?22:10)+.3;
      w.lift(x+2,-70.2,'n',top);
      for(const s of [-1,1])w.box(x+s*6.65,0,front+.055,.13,top-.3,.11,west?'lampCold':'lamp',trim);
    }
    for(const f of [8,13,16,19])balcony(inner,f,f!==16,west);
    for(const f of [3,8])balcony(outer,f,f===8,west);
    for(const f of [first,last])span((west?-55:45)+skin,(west?-45:55)-skin,f);
    // Retain the two old-town connections. The old roof is a single step above the new landing.
    const len=-47.2-front;
    walkway(w,inner,front+len/2,true,len,floor(low));
    w.walk(new THREE.Vector3(inner,floor(low),-57),new THREE.Vector3(inner,floor(low)+.3,-46.3));
    w.zip(outer,-56.9,inner,-52.5,floor(10)+.3,{end:floor(13),bend:west?2.5:-2.5,bow:1.5,cruise:true,speed:21});
  }
  for(const f of [13,19])span(-29+skin,27-skin,f);
  w.zip(-32,-63,31,-63,floor(22)+.3,{bend:-2.3,bow:2.4,speed:22});
}
function neonDistrict(w,highrise) {
  const steel='metalRoof';
  // 主干道向四个方向延伸，围绕老城增加环路及人行道，给新旧街区各留一条巷道。
  for(const s of [-1,1]) {
    for(const dir of [-1,1]) {
      w.box(s*65,0,dir*8,30,.15,3,'cityPaving');
      w.box(dir*8,0,s*65,3,.15,30,'cityPaving');
      for(let i=0;i<5;i++) {
        w.box(dir*(1+i),.012,s*51,.54,.016,2.7,'whitePaint',trim);
        w.box(s*51,.012,dir*(1+i),2.7,.016,.54,'whitePaint',trim);
      }
    }
    for(let i=0;i<5;i++) {
      const p=s*(51+i*6);
      w.box(0,.01,p,.13,.013,2.6,'yellowPaint',trim);w.box(p,.01,0,2.6,.013,.13,'yellowPaint',trim);
    }
    for(let u=-72;u<=72;u+=6)if(Math.abs(u)>10 && Math.abs(Math.abs(u)-50)>3){
      w.box(u,.012,s*50,2.9,.012,.1,'whitePaint',trim);
      w.box(s*50,.012,u,.1,.012,2.9,'whitePaint',trim);
    }
  }
  // 西、东、北区屋面连接；各端避开梯井。
  highrise(-62,-18,14,16,4,'cityChampagne','w',-14);
  highrise(-62,37,14,16,4,'cityPlaster','n',-59);
  highrise(62,-36,14,18,5,'cityPearl','e',-40);
  highrise(62,23,14,18,5,'cityChampagne','s',65);
  northSkyline(w,highrise);
  walkway(w,-49.5,-16,false,10.6,13.5);
  walkway(w,-49.5,37,false,10.6,13.5);
  walkway(w,50,-34,false,9.6,16.8);
  w.zip(64,-32,64,18,16.8,{bend:3.5,bow:1.75,speed:21});
  w.lift(54.8,27,'w',16.8);w.lift(-62,-26.2,'n',13.5);
  // 唱片店、换乘厅、地下街入口、夜市雨棚。
  for(const [x,z,title,ink] of [[-60,15,'回声唱片','#ff789a'],[62,-15,'东环车站','#7ff7df'],[-36,63,'深夜食堂','#ffba66'],[38,63,'南港剧场','#bc95ff'],[-15,-63,'光电商行','#66dfff'],[16,-63,'星河旅店','#ff92d4']]) {
    w.building(x,z,12,10,5.6,{mat:'cityPlaster',roofMat:steel,doors:{s:[0],n:[0],e:[0],w:[0]},windows:{s:[-4,4],n:[-4,4]},floor:'cityTile'});
    for(const s of [-1,1]) {
      w.box(x,3,z+s*5.73,11.9,.16,1.38,steel,trim);
      w.box(x,2.89,z+s*6.37,11.6,.1,.06,'lampCold',trim);
      sign(w,x,4.25,z+s*5.23,7.3,1.55,title,ink,s>0?0:Math.PI);
      w.room(x,z+s*5,s>0?'n':'s',2.4,1.3);
      w.box(x+s*3.1,0,z+s*2.35,2.2,1.15,.82,'cityOak');
    }
    kit.fixture(w,x,5.52,z,3.8);w.pointLight(x,3.3,z,0xffd5a5,13,9);
    w.ladder(x+6.2,z+3.45,'e',5.9);
  }
  for(const [x,z] of [[-61,62],[62,61]]) {
    w.block(x,z,13,12,11,'cityPlaster',{windows:true,windowMat:'windowLit',roofEdge:steel});
    for(const s of [-1,1])w.box(x+s*6.56,.24,z,.095,11.7,.2,'lampCold',trim);
  }
  for(const [x,z] of [[-45,5],[46,-6],[6,-57],[-6,55],[-48,-53],[50,44],[51,-54],[-51,48]])w.lampPost(x,z,0xffd49a,0,18);
  for(const [x,z] of [[-54,3],[53,-3],[-3,62],[3,-65],[-51,-33],[51,34]])w.car(x,z,x===-54||x===53?Math.PI/2:0,0x354351);
  for(const x of [-21,18])for(const s of [-1,1]) {
    const z=62+s*4;
    for(const dx of [-3.1,3.1])w.box(x+dx,0,z,.14,3.1,.14,'steel');
    w.box(x,3.1,z,6.65,.18,3.15,s<0?'clothRed':'clothBlue');kit.fixture(w,x,3.07,z,4.5,true);
    w.box(x,0,z,4.7,1.04,.98,'cityOak');w.box(x,1.04,z,4.9,.09,1.05,'metalRoof');
  }
  // 广场：浅水池、轨道光雕、三级台阶、绿岛与贯通的候车亭。
  w.box(25,.001,24,28,.04,24,'cityTile',trim);
  w.mesh(new THREE.CylinderGeometry(3.2,3.2,.52,36),'cityPlaster',22,.3,22);
  w.collider(19.2,0,19.2,24.8,.56,24.8);
  w.mesh(new THREE.CylinderGeometry(2.94,2.94,.035,36),'windowDark',22,.58,22);
  w.mesh(new THREE.TorusGeometry(3.04,.065,7,48),'lampCold',22,.608,22).rotation.x=Math.PI/2;
  w.box(22,.6,22,.55,2.3,.55,'steel');
  for(const s of [-1,1]) {
    const tor=w.mesh(new THREE.TorusGeometry(s>0?1.95:1.62,.075,8,56),s>0?'lampCold':'lamp',22,3.75,22);
    tor.userData.keep=true;tor.rotation.x=.45*s;w.animated.push(t=>tor.rotation.y=t*.27*s);
  }
  w.pointLight(22,3.3,22,0x62d9ff,43,13);
  for(const [x,z] of [[14,16],[30,16],[14,32],[36,26],[26,38]]) {
    w.box(x,0,z,2.65,.552,2.65,'cityPlaster');w.box(x,.56,z,2.4,.05,2.4,'grass',trim);
    w.tree(x,z,1,'broad');
    for(const s of [-1,1])w.box(x,.33,z+s*1.335,2.46,.06,.03,'lamp',trim);
  }
  for(let i=0;i<3;i++)w.box(27,.04,31+i*.6,5.3,.2*(i+1),.59,'cityPlaster');
  w.box(27,.04,33.8,5.3,.6,2.6,steel);
  w.box(20,.04,32,4,.5,.6,'cityOak');w.box(32,.04,20,.6,.5,4,'cityOak');
  for(const x of [36,44])for(const z of [13,17])w.box(x,0,z,.16,3.6,.16,'steel');
  w.box(40,3.6,15,8.6,.25,4.6,steel);kit.fixture(w,40,3.57,15,5.9);
  sign(w,40,3.05,17.14,6,1,'环城线 03','#8aefff');
  w.box(40,.04,14,4,.55,.72,'cityOak');
}
