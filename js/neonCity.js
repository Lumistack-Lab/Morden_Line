import * as T from 'three';
import {lift,zip} from './mapKit.js';
import {sign,walkway} from './districts.js';
const trim={collide:false};
const at=(x,y,z)=>new T.Vector3(x,y,z),fh=3.3;

// Four sides, with just the service ladder and hoist gates left clear.
function crown(w,t,side,axis){
  const {x0,x1,z0,z1,H}=t,y=H+.3,x=(x0+x1)/2;
  for(const edge of ['n','s','e','w']){
    const horizontal=edge==='n'||edge==='s';
    const fixed=({n:z0,s:z1,e:x1,w:x0})[edge],lo=horizontal?x0:z0,hi=horizontal?x1:z1;
    const openings=[];
    if(edge===side)openings.push(axis);
    if(edge==='n')openings.push(x+2);
    const segment=(a,b)=>{
      if(b-a<.05)return;
      const bar=(v,h,d,m,opt)=>w.box(horizontal?(a+b)/2:fixed,y+v,horizontal?fixed:(a+b)/2,
        horizontal?b-a:d,h,horizontal?d:b-a,m,opt);
      bar(0,.35,.26,'concreteDark');bar(.35,.68,.068,'glass');bar(1.03,.11,.14,'steel');
      bar(1.14,.025,.08,'lampCold',trim);
      for(let i=a+.08;i<b;i+=2.4)w.box(horizontal?i:fixed,y+.35,horizontal?fixed:i,.074,.68,.074,'darkMetal',trim);
    };
    let start=lo;for(const c of openings.sort((a,b)=>a-b)){segment(start,c-.9);start=c+.9;}segment(start,hi);
  }
  // Offset service plant provides cover but stays off the north stair and centre line.
  w.box(x-2.4,y,z1-2.5,2.65,1.45,1.35,'darkMetal');
  for(let i=0;i<5;i++)w.box(x-2.4,y+.22+i*.23,z1-1.81,2.42,.085,.055,'steel',trim);
}
export function styleTower(w,t,side,axis){
  const {x0,x1,z0,z1,H,floors,district}=t,x=(x0+x1)/2,z=(z0+z1)/2;
  if(district==='old'){
    // Recessed doors, rusty rails, patched plaster, laundry and through-wall condensers.
    for(const f of [1,3]){
      const y=f*fh,edge=z1+.175;
      w.box(x,y-.2,edge+.91,4.7,.2,1.82,'concrete');
      w.box(x,y,edge+1.73,4.7,.52,.18,'brickDark');
      w.box(x,y+.91,edge+1.73,4.7,.085,.09,'metalRoof');
      for(let i=-5;i<=5;i++)w.box(x+i*.435,y+.52,edge+1.73,.04,.39,.05,'steel',trim);
      for(const s of [-1,1])w.box(x+s*2.28,y,edge+.82,.14,.93,1.64,'concreteDark');
      w.box(x-1.48,y+.53,edge+1.61,1,.6,.045,f===1?'clothRed':'clothBlue',trim);
      w.box(x+1.54,y+.02,edge+.55,1.04,.62,.6,'plaster');
      for(let i=0;i<4;i++)w.box(x+1.54,y+.13+i*.12,edge+.87,.85,.056,.035,'darkMetal',trim);
    }
    w.box(x0+.55,.18,z1+.23,.11,H-.24,.105,'metalRoof',trim);
    for(let f=0;f<floors;f++){
      w.box(x0+.55,f*fh+.82,z1+.23,.18,.11,.14,'darkMetal',trim);
      w.box(x0+1.02,f*fh+.53,z1+.182,.68,.4,.012,f%2?'concreteDark':'plaster',trim);
    }
    return;
  }
  const modern=district==='core';
  if(modern)crown(w,t,side,axis);
  for(const s of [-1,1]){
    const front=s>0?z1:z0;
    for(const k of [-1,1]){
      const column=x+k*((x1-x0)/2-.46);
      w.box(column,0,front+s*.225,.44,H,.1,modern?'steel':'metalRoof',trim);
      if(modern)w.box(column,.55,front+s*.29,.065,H-.66,.035,'lampCold',trim);
    }
    for(let f=1;f<floors;f++){
      const y=f*fh,accent=f%4===0;
      w.box(x,y-.17,front+s*.266,x1-x0-.6,.15,.18,accent?(modern?'lampCold':'yellowPaint'):'metalRoof',trim);
      if(modern){
        for(const k of [-1,1])w.box(x+k*(x1-x0)*.25,y+.26,front+s*.194,(x1-x0)*.35,.57,.038,'windowDark',trim);
      }
    }
  }
  if(modern){
    for(const s of [-1,1])for(const k of [-1,1]){
      w.box(s>0?x1+.21:x0-.21,.2,z+k*((z1-z0)/2-.68),.075,H-.3,.32,'steel',trim);
    }
    w.box(x,2.81,z1+1.32,6.7,.22,2.26,'darkMetal');
    w.box(x,2.84,z1+2.48,6.7,.095,.065,'lampCold',trim);
  }
}

// An elevated street with a level landing at each end. Offset flights use real
// treads, not a teleport, so either direction works for players and bots.
function passage(w,x,z,axis,gap,f,delta=0){
  const along=axis==='z',length=gap-.35,low=f*fh,high=(f+delta)*fh;
  const pt=(u,y)=>at(x+(along?0:u),y,z+(along?u:0));
  const a=pt(-length/2-1,low),b=pt(length/2+1,high);
  if(!delta){
    walkway(w,x,z,along,length,low);w.links.push({a,b,type:'walk',speed:4.5});return;
  }
  const run=5.4,land=(length-run)/2;
  for(const s of [-1,1]){
    const p=pt(s*(run+land)/2,s<0?low:high);
    walkway(w,p.x,p.z,along,land,p.y,true);
  }
  const slab=(u,v,y,l,d,h,m,opt)=>w.box(x+(along?v:u),y,z+(along?u:v),along?d:l,h,along?l:d,m,opt);
  for(let i=0;i<12;i++){
    const u=run*((i+.5)/12-.5),top=low+(high-low)*(i+1)/12;
    slab(u,0,top-.32,run/12,2.56,.32,'metalRoof');
    slab(u-run/24+.045,0,top+.001,.07,2.25,.012,'yellowPaint',trim);
    for(const s of [-1,1]){
      slab(u,s*1.2,top-.1,run/12,.12,1.06,'darkMetal');
      slab(u,s*1.2,top+.96,run/12,.13,.055,'lampCold',trim);
    }
  }
  w.links.push({a,b,type:'skyStairs',speed:3.9,path:[a,pt(-run/2,low),pt(run/2,high),b]});
}
function boulevard(w){
  for(const s of [-1,1]){
    for(let q=-114;q<115;q+=7){
      if(Math.abs(q)>73&&Math.abs(q)<82)continue;
      w.box(s*74,.012,q,.11,.015,3.25,'yellowPaint',trim);
      w.box(q,.012,s*78,3.25,.015,.11,'whitePaint',trim);
    }
    for(const z of [-99,-66,-32,0,32,64,98]){
      w.box(s*98,0,z,1.7,.15,15,'sidewalk');
      w.box(s*98,.15,z,1.2,.52,3.4,'concreteDark');
      w.box(s*98,.67,z,1.1,.08,3.3,'grass',trim);
      w.box(s*98,.43,z+s*1.72,1.12,.075,.04,'lampCold',trim);
    }
    for(const z of [-46,-15,16,48,81]){
      w.jersey(s*77,z,Math.PI/2);
      w.box(s*72,.02,z,1.65,.94,2.5,'metalRoof');
    }
    for(const x of [15,46,75,97]){
      w.box(s*x,.015,77,2.3,.93,1.01,'concreteDark');
      w.box(s*x,.945,77,2.33,.09,1.02,'steel',trim);
    }
    for(const z of [-78,78])for(let i=-3;i<=3;i++)w.box(s*74+i*.98,.024,z,.58,.012,3.6,'whitePaint',trim);
  }
}

// The transit belt wraps both ends of the old grid. Each pair has a low
// switchback crossing, a high flat alternative and a roof route to the next zone.
function transfer(w,highrise){
  for(const s of [-1,1]){
    const x=85*s;
    const row=[-61,-30,1,32,63];
    for(let j=0;j<row.length;j++){
      const z=row[j],n=[10,9,11,10,10][j],doors={};
      if(j>0)doors[4]={n:0};
      if(j<4)doors[3]={s:0};
      doors[7]={n:0,...(j<4?{s:0}:{})};
      const side=s>0?'e':'w';
      highrise(x,z,14,16,n,j%2?'plasterBlue':'concrete',side,z+4.8,doors);
      lift(w,x-s*7.2,z+3.5,s>0?'w':'e',n*fh+.3);
      if(j<4){
        passage(w,x,z+15.5,'z',15,3,1);passage(w,x,z+15.5,'z',15,7);
      }
      if(j===2)sign(w,x,4.15,z+8.42,5.8,1.38,'新幢  /  03','#ffc468');
    }
    // Lateral cable anchors sit over roof slabs, clear of lift and stair wells.
    zip(w,s*65,-61,x-s*3,-61,33.3,{bow:1.4,speed:18});
    zip(w,s*63, s>0?27:39,x-s*4,32,s>0?16.8:13.5,{end:33.3,bow:1.9,speed:19});
    zip(w,x,-67,x,-87,33.3,{end:59.7,bow:6,speed:18});
    passage(w,x,-76.5,'z',15,6,1);
    zip(w,x,69,x,89.5,33.3,{end:53.1,bow:5.5,speed:18});
  }
}
function downtown(w,highrise){
  for(const s of [-1,1]){
    // Northern financial blocks frame the terraced square. Existing North Loop towers
    // now have a walk-through 12F connection into the financial blocks.
    const cx=s<0?-37:36;
    for(const [x,n] of [[cx,22],[s*61,19],[s*85,18]]){
      const side=s>0?'e':'w',other=s>0?'w':'e';
      const doors={};
      if(x===cx)doors[11]={s:0};
      if(x===s*85)doors[6]={s:0};
      doors[12]={...(x!==s*85?{[side]:1}:{}),...(x!==cx?{[other]:1}:{})};
      highrise(x,-94,16,20,n,'plasterBlue',side,-99,doors);
      lift(w,x+2,-104.2,'n',n*fh+.3);
    }
    passage(w,cx,-77,'z',14,11);
    passage(w,(cx+s*61)/2,-93,'x',Math.abs(cx-s*61)-16,12);
    passage(w,s*73,-93,'x',8,12);
    // Rear court: staggered heights and rooftop routes, service lanes below.
    for(const [i,k] of [16,39,62,85].entries()){
      const x=s*k,n=[15,20,17,16][i],doors={};
      if(i!==0)doors[9]={[s>0?'w':'e']:1};
      if(i!==3)doors[9]={...doors[9],[s>0?'e':'w']:1};
      highrise(x,96,16,18,n,i%2?'concreteDark':'plasterWhite',s>0?'e':'w',91,doors);
      lift(w,x+2,86.8,'n',n*fh+.3);
      if(i<3)passage(w,x+s*11.5,97,'x',7,9);
    }
    // The two inner corners break up long lines of fire behind the square.
    highrise(s*14,-109,16,14,s>0?21:17,'concreteDark',s>0?'e':'w',-105);
    lift(w,s*14+2,-116.2,'n',(s>0?21:17)*fh+.3);
    // The east and west high streets join the two halves of Downtown.
    for(const [i,z] of [-59,-28,4,36,66].entries()){
      const x=s*108,n=[16,19,22,18,15][i];
      highrise(x,z,12,16,n,i%2?'concreteDark':'plasterBlue',s>0?'e':'w',z+4.6);
      lift(w,x+2,z-8.2,'n',n*fh+.3);
      w.box(x-s*6.85,3,z,1.55,.22,15.1,'steel');
      for(const dz of [-6,6])w.box(x-s*7.42,0,z+dz,.18,3,.18,'darkMetal');
      w.box(x-s*7.65,3.02,z,.06,.13,15.1,'lampCold',trim);
      w.crate(x-s*7.6,z+2,1.05);
    }
    for(const z of [-94,96]){
      w.box(s*105,0,z,9,.32,18,'concrete');
      for(const dz of [-6,6])w.box(s*105,.32,z+dz,6,1,1.15,'metalRoof');
      w.car(s*104,z,.1,0x354351);
    }
  }
}
function forum(w){
  // North Exchange: a recessed-feeling central lane with raised terraces and two covered gates.
  w.box(0,.002,-91,48,.038,21,'tiles',trim);
  for(const s of [-1,1]){
    const x=s*16;
    w.box(x,.04,-91,12,1.08,15,'concreteDark');
    w.box(x,1.12,-91,12,.09,15,'sidewalk');
    for(let j=0;j<5;j++){
      w.box(s*(7.3+.6*j),.04,-91,.6,.234*(j+1),5,'concrete');
      w.box(x,.04,-80.8-.6*j,5,.6*(j+1)*.39,.6,'concrete');
    }
    for(const k of [-1,1]){
      w.box(x,1.21,-91+k*4.75,8,.75,1.68,'metalRoof');
      w.box(x,1.96,-91+k*4.75,7.9,.13,1.62,'grass',trim);
      w.box(x,1.71,-91+k*3.88,7.5,.06,.06,'lampCold',trim);
      w.box(s*23.7,.04,-91+k*4.6,.43,5.4,.43,'steel');
      w.box(s*27,.04,-91+k*4.6,.43,5.4,.43,'steel');
    }
    w.box(s*25.4,5.44,-91,5.6,.32,13,'metalRoof');
    w.box(s*25.4,5.35,-91,4.6,.09,11.7,'lampCold',trim);
    sign(w,s*25.4,4.52,-84.45,5.2,1.2,'主城区  /  金融广场','#8bfbff');
    w.box(4.1*s,.04,-96.4,2.5,.67,1.35,'concreteDark');
    w.box(4.1*s,.71,-96.4,2.5,.11,1.35,'steel');
    // Interlocking light sculpture, suspended above head height.
    const arc=w.mesh(new T.TorusGeometry(4.05,.095,8,52),s>0?'lampCold':'lamp',0,7.6,-91);
    arc.rotation.y=.69*s;arc.rotation.x=.28;arc.userData.keep=true;
    w.animated.push(t=>arc.rotation.y=.69*s+.15*Math.sin(t*.43));
  }
  w.pointLight(0,5,-91,0x67cfff,70,20);
  w.pointLight(-16,4,-91,0xff9d5b,26,13);w.pointLight(16,4,-91,0x69dafe,26,13);
}
export function expandNeon(w,highrise){
  // Keep the plaza lights in the budget before filling the skyline.
  forum(w);boulevard(w);transfer(w,highrise);downtown(w,highrise);
  w.districtAt=(x,z)=>{
    const u=Math.abs(x);
    if(u>=96||z< -76||z>=76)return 'core';
    if(u>=72||(u>=50&&z< -50))return 'newtown';
    return z< -50?'core':'old';
  };
  w.districts=[{name:'老城巷',x:0,z:29,color:'#ffbd8e'},{name:'新幢',x:-85,z:18,color:'#ffdd78'},
    {name:'新幢',x:85,z:18,color:'#ffdd78'},{name:'主城区',x:0,z:-105,color:'#8df4ff'},
    {name:'主城区',x:0,z:99,color:'#8df4ff'}];
  sign(w,-15,3.56,-10.74,5.3,1.02,'老城巷  /  西里','#ffbc8b');
  sign(w,38,3.55,-9.78,5,1,'老城巷  /  东里','#ffbc8b');
}
