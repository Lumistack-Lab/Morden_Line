import * as THREE from 'three';
import { ladder, lift, zip, fixture, room } from './mapKit.js';
const trim={collide:false};
// 标识与泛光独立。自绘招牌有真正的字形和底板，装卸时由世界统一释放。
export function sign(w,x,y,z,width,height,text,ink,yaw=0) {
  const cv=document.createElement('canvas');cv.width=512;cv.height=128;
  const g=cv.getContext('2d');g.fillStyle='#111c29';g.fillRect(0,0,512,128);
  g.strokeStyle=ink;g.lineWidth=4;g.strokeRect(5,5,502,118);
  g.textAlign='center';g.textBaseline='middle';g.font='900 72px "Microsoft YaHei",sans-serif';
  g.shadowColor=ink;g.shadowBlur=13;g.fillStyle=ink;g.fillText(text,256,66,465);
  const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.MeshBasicMaterial({map:tex,color:new THREE.Color(1.7,1.7,1.7)});
  w.ownedArt.push(tex,m);
  const o=w.mesh(new THREE.PlaneGeometry(width,height),m,x,y,z,{cast:false});o.rotation.y=yaw;
  o.receiveShadow=false;o.userData.keep=true;
}
// 起止坐标为两侧屋面边缘，桥面不与屋顶相叠。
export function walkway(w,x,z,along,length,y,plant=false,opt={}) {
  const place=(u,v,h,l,d,r,m,solid=false)=>w.box(x+(along?v:u),y+h,z+(along?u:v),along?d:l,r,along?l:d,m,solid?{}:trim);
  if(opt.deck!==false)place(0,0,-.25,length,2.56,.25,plant?'metalRoof':'concreteDark',true);
  const n=Math.ceil(length/2.5);
  for(const s of [-1,1]) {
    if((s<0 && opt.railA===false)||(s>0 && opt.railB===false))continue;
    place(0,s*1.23,-.43,length,.15,.22,'darkMetal');
    place(0,s*1.2,0,length,.11,.25,plant?'yellowPaint':'darkMetal',true);
    place(0,s*1.2,.96,length,.11,.095,plant?'yellowPaint':'steel',true);
    place(0,s*1.2,.52,length,.048,.045,'steel');
    for(let i=0;i<=n;i++)place((length-.1)*(i/n-.5),s*1.2,.25,.07,.07,.71,'steel');
    place(0,s*1.28,-.16,length,.055,.075,plant?'lamp':'lampCold');
    if(!plant)place(0,s*1.2,.26,length-.15,.032,.685,'glass',true);
  }
  for(let i=1;i<n;i++)place(length*(i/n-.5),0,.005,.024,2.26,.012,'darkMetal');
}
// 北环双塔：楼层从 0 起算，墙心到外表面 0.175 米。跨街廊和露台与门槛齐平。
function northSkyline(w,highrise){
  const floor=f=>f*3.3, skin=.175, front=-56+skin;
  function balcony(x,f,wide,cold){
    const y=floor(f),width=wide?10:6,depth=wide?5:4.2,edge=front+depth;
    const trimMat=cold?'lampCold':'lamp';
    w.box(x,y-.26,front+depth/2,width,.26,depth,'concreteDark');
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
        w.box(mid,y,z+s*2.9,10,.88,.2,'concreteDark');
        w.box(mid,y+.88,z+s*2.9,10,.06,.21,f===13?'lampCold':'lamp',trim);
        w.box(mid+s*2.75,y,z+s*1.48,1.15,1.32,1.75,'darkMetal');
        for(const k of [-1,1])w.box(mid+k*4.91,y,z+s*2,.18,.96,1.6,'steel');
      }
    }
    w.links.push({type:'walk',a:new THREE.Vector3(a-1,y,z),b:new THREE.Vector3(b+1,y,z),speed:4.7});
  }
  for(const west of [true,false]){
    const inner=west?-37:36,outer=west?-62:62,side=west?'w':'e',other=west?'e':'w';
    const low=west?4:5;
    const doors={[low]:{s:0},11:{n:0},6:{[side]:1},8:{s:0},9:{[side]:1},13:{[other]:1,s:0},16:{s:0},19:{[other]:1,s:0}};
    highrise(inner,-63,west?16:18,14,22,west?'plasterBlue':'concreteDark',side,-59.5,doors);
    highrise(outer,-63,14,14,10,west?'brickDark':'plasterBlue',side,-59.5,{3:{s:0},6:{[other]:1},8:{s:0},9:{[other]:1}});
    for(const x of [inner,outer]){
      const top=floor(x===inner?22:10)+.3;
      lift(w,x+2,-70.2,'n',top);
      for(const s of [-1,1])w.box(x+s*6.65,0,front+.055,.13,top-.3,.11,west?'lampCold':'lamp',trim);
    }
    for(const f of [8,13,16,19])balcony(inner,f,f!==16,west);
    for(const f of [3,8])balcony(outer,f,f===8,west);
    for(const f of [6,9])span((west?-55:45)+skin,(west?-45:55)-skin,f);
    // Retain the two old-town connections. The old roof is a single step above the new landing.
    const len=-47.2-front;
    walkway(w,inner,front+len/2,true,len,floor(low));
    w.links.push({type:'walk',a:new THREE.Vector3(inner,floor(low),-57),b:new THREE.Vector3(inner,floor(low)+.3,-46.3),speed:4.7});
    zip(w,outer,-56.9,inner,-52.5,floor(10)+.3,{end:floor(13),bend:west?3:-3,bow:4.2,speed:19});
  }
  for(const f of [13,19])span(-29+skin,27-skin,f);
  zip(w,-34,-63,33,-63,floor(22)+.3,{bend:-2.3,bow:6.5,speed:22});
}
export function neonDistrict(w,highrise) {
  const steel='metalRoof';
  // 主干道向四个方向延伸，围绕老城增加环路及人行道，给新旧街区各留一条巷道。
  for(const s of [-1,1]) {
    for(const dir of [-1,1]) {
      w.box(s*65,0,dir*8,30,.15,3,'sidewalk');
      w.box(dir*8,0,s*65,3,.15,30,'sidewalk');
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
  highrise(-62,-18,14,16,4,'brickDark','w',-14);
  highrise(-62,37,14,16,4,'concreteDark','n',-59);
  highrise(62,-36,14,18,5,'plasterBlue','e',-40);
  highrise(62,23,14,18,5,'brickDark','s',65);
  northSkyline(w,highrise);
  walkway(w,-49.5,-16,false,10.6,13.5);
  walkway(w,-49.5,37,false,10.6,13.5);
  walkway(w,50,-34,false,9.6,16.8);
  zip(w,64,-32,64,18,16.8,{bend:3.5,bow:1.75,speed:21});
  lift(w,54.8,27,'w',16.8);lift(w,-62,-26.2,'n',13.5);
  // 唱片店、换乘厅、地下街入口、夜市雨棚。
  for(const [x,z,title,ink] of [[-60,15,'回声唱片','#ff789a'],[62,-15,'东环车站','#7ff7df'],[-36,63,'深夜食堂','#ffba66'],[38,63,'南港剧场','#bc95ff'],[-15,-63,'光电商行','#66dfff'],[16,-63,'星河旅店','#ff92d4']]) {
    w.building(x,z,12,10,5.6,{mat:'concreteDark',roofMat:steel,doors:{s:[0],n:[0],e:[0],w:[0]},windows:{s:[-4,4],n:[-4,4]},floor:'tiles'});
    for(const s of [-1,1]) {
      w.box(x,3,z+s*5.73,11.9,.16,1.38,steel,trim);
      w.box(x,2.89,z+s*6.37,11.6,.1,.06,'lampCold',trim);
      sign(w,x,4.25,z+s*5.23,7.3,1.55,title,ink,s>0?0:Math.PI);
      room(w,x,z+s*5,s>0?'n':'s',2.4,1.3);
      w.box(x+s*3.1,0,z+s*2.35,2.2,1.15,.82,'wood');
    }
    fixture(w,x,5.52,z,3.8);w.pointLight(x,3.3,z,0xffd5a5,13,9);
    ladder(w,x+6.2,z+3.45,'e',5.9);
  }
  for(const [x,z] of [[-61,62],[62,61]]) {
    // The market's two former solid shells now have apartments and usable balconies.
    highrise(x,z,13,12,4,x<0?'brickDark':'concrete',x<0?'w':'e',z+3.7);
    for(const s of [-1,1])w.box(x+s*6.7,.24,z,.095,12.7,.2,'lampCold',trim);
  }
  for(const [x,z] of [[-45,5],[46,-6],[6,-57],[-6,55],[-48,-53],[50,44],[51,-54],[-51,48]])w.lampPost(x,z,0xffd49a,0,18);
  for(const [x,z] of [[-54,3],[53,-3],[-3,62],[3,-65],[-51,-33],[51,34]])w.car(x,z,x===-54||x===53?Math.PI/2:0,0x354351);
  for(const x of [-21,18])for(const s of [-1,1]) {
    const z=62+s*4;
    for(const dx of [-3.1,3.1])w.box(x+dx,0,z,.14,3.1,.14,'steel');
    w.box(x,3.1,z,6.65,.18,3.15,s<0?'clothRed':'clothBlue');fixture(w,x,3.07,z,4.5,true);
    w.box(x,0,z,4.7,1.04,.98,'wood');w.box(x,1.04,z,4.9,.09,1.05,'metalRoof');
  }
  // 广场：浅水池、轨道光雕、三级台阶、绿岛与贯通的候车亭。
  w.box(25,.001,24,28,.04,24,'tiles',trim);
  w.mesh(new THREE.CylinderGeometry(3.2,3.2,.52,36),'concreteDark',22,.3,22);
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
    w.box(x,0,z,2.65,.552,2.65,'concreteDark');w.box(x,.56,z,2.4,.05,2.4,'grass',trim);
    w.tree(x,z,1,'broad');
    for(const s of [-1,1])w.box(x,.33,z+s*1.335,2.46,.06,.03,'lamp',trim);
  }
  for(let i=0;i<3;i++)w.box(27,.04,31+i*.6,5.3,.2*(i+1),.59,'concrete');
  w.box(27,.04,33.8,5.3,.6,2.6,steel);
  w.box(20,.04,32,4,.5,.6,'wood');w.box(32,.04,20,.6,.5,4,'wood');
  for(const x of [36,44])for(const z of [13,17])w.box(x,0,z,.16,3.6,.16,'steel');
  w.box(40,3.6,15,8.6,.25,4.6,steel);fixture(w,40,3.57,15,5.9);
  sign(w,40,3.05,17.14,6,1,'环城线 03','#8aefff');
  w.box(40,.04,14,4,.55,.72,'wood');
}

// 动态部件标记 keep，不会被静态合批焊死。所有通道标高都按脚底计算。
function compressor(w,x,z,phase) {
  w.box(x,0,z,4.35,.43,2.1,'concreteDark');
  w.box(x,.43,z,4.13,.22,1.9,'yellowPaint',trim);
  w.box(x,.43,z,3.98,1.94,1.82,'metal',{visible:false});
  const roller=(u,len,r,m)=>{
    const o=w.mesh(new THREE.CylinderGeometry(r,r,len,20),m,x+u,1.49,z);
    o.rotation.z=Math.PI/2;return o;
  };
  roller(-.35,3.1,.84,'containerBlue');roller(1.47,.58,.91,'steel');
  for(let i=0;i<9;i++)roller(-1.77+i*.32,.056,.893,'metalRoof');
  roller(1.81,.1,.76,'darkMetal');roller(1.96,.29,.19,'yellowPaint');
  const wheel=new THREE.Group();wheel.position.set(x+1.91,1.49,z);w.root.add(wheel);
  for(let i=0;i<3;i++) {
    const blade=w.mesh(new THREE.BoxGeometry(.061,.108,1.34),'steel',0,0,0,{parent:wheel});
    blade.rotation.x=i*Math.PI/3;blade.userData.keep=true;
  }
  w.animated.push(t=>{wheel.rotation.x=phase+t*2.7;});
  w.box(x-.98,2.34,z,.96,.46,.54,'darkMetal');
  for(let i=0;i<3;i++)w.box(x-1.25+i*.26,2.5,z+.285,.14,.12,.038,i===1?'yellowPaint':'lampCold',trim);
}
function vapor(w,x,y,z,offset) {
  let next=offset;
  w.animated.push(t=>{
    if(t<next || !w.game.effects)return;
    next=t+(w.game.settings.quality==='lite' ? .43 : .19);
    const drift=Math.sin(t+offset);
    w.game.effects.smoke.emit({x,y,z,vx:1.55+drift*.55,vy:2.55,vz:.46,vr:.3,life:5.7,drag:.04,s0:1.45,s1:7.6,
      c0:[.7,.78,.85],c1:[.54,.6,.7],fadeIn:.06,a0:.41});
  });
}
function hall(w,x,z,width,depth,roof,north,label) {
  const s=north?-1:1, span=width-1.12;
  // 起重行车、桁架和高窗；用成组支架代替贯穿门洞的填充墙。
  for(const side of [-1,1]) {
    const wallX=x+side*(width/2-.36);
    w.box(wallX,roof-2.27,z,.31,.52,depth-.5,'yellowPaint',trim);
    for(const f of [-.42,-.22,.25,.42])w.box(wallX,0,z+f*depth,.29,roof-.08,.27,'darkMetal');
    for(const dir of [-1,1]) {
      const face=z+dir*(depth/2+.19);
      w.box(x+side*width*.24,roof-1.8,face,width*.46,1.03,.055,'windowLit',trim);
      for(let j=0;j<7;j++)w.box(x+side*width*(.026+.071*j),roof-1.85,face+dir*.045,.082,1.14,.11,'darkMetal',trim);
    }
  }
  for(const off of [-.32,0,.32]) {
    const at=z+off*depth;
    for(const h of [roof-1.2,roof-.27]) w.box(x,h,at,span,.15,.21,'steel',trim);
    for(let i=0;i<12;i++) {
      const length=span/12;
      const slat=w.mesh(new THREE.BoxGeometry(Math.hypot(length,.87),.108,.118),'steel',x-span*.5+(i+.5)*length,roof-.66,at);
      slat.rotation.z=Math.atan2(.87,length)*(i%2?1:-1);
    }
  }
  w.box(x,roof-2.18,z+s*2.8,span,.43,.68,'yellowPaint');
  w.box(x+1.6,roof-2.7,z+s*2.8,1.3,.52,1.09,'containerRed');
  for(const off of [-.26,.26])w.box(x+1.6+off,roof-3.52,z+s*2.8,.042,.82,.042,'steel',trim);
  w.box(x+1.6,roof-3.74,z+s*2.8,.76,.25,.3,'yellowPaint',trim);
  sign(w,x,4.13,z-s*(depth/2+.24),7.4,1.34,label,'#ffc061',north?0:Math.PI);
  for(const dir of [-1,1]) {
    const zz=z+dir*(depth/2+.07);
    w.box(x,roof+.31,zz,width+.28,.097,.25,'snow',trim);
    w.box(x,roof-2.16,zz+dir*.15,width,.14,.19,'darkMetal',trim);
  }
  for(const side of [-1,1])w.box(x+side*2.9,.046,z,.115,.016,depth-.45,'yellowPaint',trim);
  w.pointLight(x-3,roof-2,z,0xffa245,48,14);w.pointLight(x+4,roof-2,z,0x94d8ff,40,13);
}
export function refinery(w) {
  hall(w,-28,-26,26,16,8,true,'01  压缩车间');
  hall(w,28,26,22,18,7,false,'02  动力工段');
  compressor(w,-34,-23,.1);compressor(w,-21,-29,1.3);
  compressor(w,23,29.8,.5);compressor(w,30,22,1.1);
  // 高架检修桥：西车间屋顶(南缘 z=-17.8) → 跨越两条干道 → 二号车间屋顶上的步梯。
  // 北端平接屋面，东端平接二号车间平台；拐角加平台，只用护栏围住无桥的方向。
  walkway(w,-18,-0.39,true,34.82,8.3,true);
  walkway(w,0.765,18.3,false,34.97,8.3,true);
  w.box(-18,8.05,18.3,2.56,.25,2.56,'metalRoof');
  walkway(w,-18,18.3,true,2.56,8.3,true,{deck:false,railB:false});
  for(const [hh,rr] of [[0,.25],[.96,.095],[.52,.045]])w.box(-17.96,8.3+hh,19.5,2.48,rr,.11,'yellowPaint',true);
  w.box(-17.96,8.3+.26,19.5,2.33,.685,.032,'glass',true);
  for(const xx of [-19.2,-18,-16.755])w.box(xx,8.3+.25,19.5,.07,.71,.07,'steel',trim);
  w.box(-17.96,8.3-.43,19.5,2.56,.22,.15,'darkMetal',trim);
  w.box(-18,8.3-.16,19.5,2.3,.1,.06,'lamp',trim);
  // 二号车间平台（悬在屋面上方 0.75 米），东端四级钢梯下到屋面。
  w.box(19.45,8.05,18.3,2.4,.25,2.56,'metalRoof');
  walkway(w,19.45,18.3,false,2.4,8.3,true,{deck:false});
  for(const x of [18.7,20.2])w.box(x,7.3,18.3,.16,.75,.16,'darkMetal',trim);
  w.stairs(21.45,18.3,2.19,1.6,1,'w','metalRoof',7.3);
  lift(w,-19.25,18.3,'w',8.3);
  const pier=(x,z,span)=>{w.box(x,0,z,.46,7.75,.46,'darkMetal');w.box(x,0,z,.74,.55,.74,'yellowPaint');
    w.box(x,7.72,z,span?2.48:.4,.33,span?.4:2.48,'yellowPaint',trim);};
  for(const z of [-6,6,15.5,18.95])pier(-18,z,true);
  for(const x of [-6.5,5.5,14.8])pier(x,18.3,false);
  for(const s of [-1,1]) {
    const m=s>0?'containerRed':'containerBlue';
    w.mesh(new THREE.CylinderGeometry(.28,.28,35.9,14),m,-18+s*.77,7.41,.2).rotation.x=Math.PI/2;
    w.mesh(new THREE.CylinderGeometry(.28,.28,34.7,14),m,-.4,7.41,18.3+s*.77).rotation.z=Math.PI/2;
  }
  // 分馏塔群：罐腰维护环、冷凝水管、红白航标和随风蒸汽。坐标避开干道和储油罐。
  for(const [x,z,r,h] of [[-9,-39,2.7,27],[9,-39,2.15,21],[-8,-51,2,17],[46,-8,2.3,24]]) {
    w.mesh(new THREE.CylinderGeometry(r,r,h,24),'metalRoof',x,h*.5,z);
    w.box(x,0,z,r*1.76,h,r*1.76,'metal',{visible:false});
    for(let i=1;i<=4;i++) {
      const y=i*h/5;
      w.mesh(new THREE.CylinderGeometry(r+.52,r+.52,.16,24),'darkMetal',x,y,z);
      w.mesh(new THREE.TorusGeometry(r+.49,.055,6,24),'yellowPaint',x,y+.82,z).rotation.x=Math.PI/2;
      for(let j=0;j<10;j++)w.box(x+(r+.49)*Math.sin(j*.62832),y+.08,z+(r+.49)*Math.cos(j*.62832),.053,.75,.053,'steel',trim);
    }
    for(let i=0;i<3;i++)w.mesh(new THREE.CylinderGeometry(.127,.127,h*.92,9),'containerBlue',x-r*.62,h*.46,z+(i-1)*.52);
    w.mesh(new THREE.CylinderGeometry(r+.04,r+.04,.93,24),'containerRed',x,h-1.14,z);
    w.mesh(new THREE.CylinderGeometry(r*.56,r+.04,.76,24),'snow',x,h+.38,z);
    w.mesh(new THREE.CylinderGeometry(.43,.58,1.1,14),'steel',x,h+1.2,z);
    w.box(x+r*.51,h+.75,z,.16,.44,.16,'lamp',trim);vapor(w,x,h+1.75,z,Math.abs(x)*.04);
  }
  vapor(w,-29,13.93,-23,.31);
  // 外侧高架管路：分别走在压缩车间东墙与储罐区西侧的空隙，避开塔体。
  for(const x of [-13.5,14]) {
    for(const z of [-48,-35,-25])w.box(x,0,z,.25,5.86,.31,'steel');
    w.mesh(new THREE.CylinderGeometry(.46,.46,26,14),'metal',x,6.2,-37).rotation.x=Math.PI/2;
    for(let i=0;i<7;i++)w.mesh(new THREE.CylinderGeometry(.51,.51,.17,14),'yellowPaint',x,6.2,-49+i*4).rotation.x=Math.PI/2;
  }
}
