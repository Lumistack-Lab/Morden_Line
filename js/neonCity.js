import * as T from 'three';
import {sign,orbitalSquare} from './districts.js';
import {buildHome} from './cityHomes.js';
import {planCity} from './cityRoutes.js';
const trim={collide:false};
const fh=3.3;

// Four sides, with only the hoist gate left clear.
function crown(w,t,side,axis){
  const {x0,x1,z0,z1,H}=t,y=H+.3,x=(x0+x1)/2;
  for(const edge of ['n','s','e','w']){
    const horizontal=edge==='n'||edge==='s';
    const fixed=({n:z0,s:z1,e:x1,w:x0})[edge],lo=horizontal?x0:z0,hi=horizontal?x1:z1;
    const openings=[];
    if(edge===side)openings.push(axis);
    const segment=(a,b)=>{
      if(b-a<.05)return;
      const bar=(v,h,d,m,opt)=>w.box(horizontal?(a+b)/2:fixed,y+v,horizontal?fixed:(a+b)/2,
        horizontal?b-a:d,h,horizontal?d:b-a,m,opt);
      bar(0,.35,.26,t.district==='old'?'concreteDark':'citySlate');bar(.35,.68,.068,'glass');bar(1.03,.11,.14,'steel');
      bar(1.14,.025,.08,'lampCold',trim);
      for(let i=a+.08;i<b;i+=2.4)w.box(horizontal?i:fixed,y+.35,horizontal?fixed:i,.074,.68,.074,'darkMetal',trim);
    };
    let start=lo;for(const c of openings.sort((a,b)=>a-b)){segment(start,c-.9);start=c+.9;}segment(start,hi);
  }
  // Offset service plant provides cover but stays off the north stair and centre line.
  w.box(x-2.4,y,z1-2.5,2.65,1.45,1.35,'darkMetal');
  for(let i=0;i<5;i++)w.box(x-2.4,y+.22+i*.23,z1-1.81,2.42,.085,.055,'steel',trim);
}
function oldDetails(w,t){
  const {x0,z1,x,H,floors}=t;
  if(t.x===-93&&Math.abs(t.z-2)===34)sign(w,x,2.91,z1+.23,5.2,.62,'老城巷  /  西里','#ffbf84');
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
}
function forum(w){
  // North Exchange: a recessed-feeling central lane with raised terraces and two covered gates.
  w.box(0,.002,-91,48,.038,21,'tiles',trim);
  for(const s of [-1,1]){
    const x=s*16;
    w.box(x,.04,-91,12,1.08,15,'citySlate');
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
    w.box(4.1*s,.04,-96.4,2.5,.67,1.35,'citySlate');
    w.box(4.1*s,.71,-96.4,2.5,.11,1.35,'steel');
    // Interlocking light sculpture, suspended above head height.
    const arc=w.mesh(new T.TorusGeometry(4.05,.095,8,52),s>0?'lampCold':'lamp',0,7.6,-91);
    arc.rotation.y=.69*s;arc.rotation.x=.28;arc.userData.keep=true;
    w.animated.push(t=>arc.rotation.y=.69*s+.15*Math.sin(t*.43));
  }
  w.pointLight(0,5,-91,0x67cfff,70,20);
  w.pointLight(-16,4,-91,0xff9d5b,26,13);w.pointLight(16,4,-91,0x69dafe,26,13);
}

// A former tram viaduct defines the old quarter. Its five lit passages and the
// rooftop cables are the only built connections out of the western lanes.
function oldLanes(w){
  const gates=[-94,-46,0,45,94];
  let last=-120;
  for(const z of [...gates,123]){
    const length=z-3-last;
    w.box(-84,0,last+length/2,.62,5.3,length,'brickDark');
    if(z<120){
      w.box(-84,3.8,z,.62,1.5,6,'concrete');
      for(const s of [-1,1]){
        w.box(-84,0,z+3*s,1.28,4.8,.52,'concreteDark');
        w.box(-84,3.64,z+3*s,1.46,.15,.58,'lamp',trim);
      }
      sign(w,-84.34,4.47,z,4.9,.92,'新幢  /  '+String(gates.indexOf(z)+1).padStart(2,'0'),'#ffc387',-Math.PI/2);
    }
    last=z+3;
  }
  w.box(-84,5.3,0,1.65,.26,240,'metalRoof');
  for(const z of [-86,-52,-17,18,52,86]){
    w.lampPost(-102.8,z,0xffc178,0,13);
    w.box(-92,0,z,4.6,1.06,1.24,'wood');
    for(const s of [-1,1])w.box(-92+s*2.2,0,z,.1,3,.1,'steel');
    w.awning(-92,z,5.08,2.67,3,z>0?'clothRed':'clothBlue');
  }
  for(const z of [-60,11,73])w.car(-101.5,z,0,0x3b4950);

}

function boulevard(w){
  for(const x of [0,36,78]){
    for(let z=-73;z<114;z+=6){
      if(Math.abs(z)<6||x===36&&z>8&&z<41)continue;
      w.box(x,.009,z,.12,.016,3.12,'yellowPaint',trim);
    }
  }
  for(let x=-57;x<118;x+=6)w.box(x,.009,0,3.12,.016,.12,'yellowPaint',trim);
  for(const s of [-1,1]){
    w.box(26,0,s*6.2,164,.135,2.16,'sidewalk');
    for(const x of [-33,7,37,78,110]){
      w.lampPost(x,s*6.89,0xb7e7ff,s>0?Math.PI:0,17);
      w.box(x-3,.135,s*6.16,3.35,.78,1.2,'citySlate');
      w.box(x-3,.915,s*6.16,3.24,.14,1.13,'grass',trim);
      w.box(x-3,.72,s*5.54,3.15,.06,.042,'cityJade',trim);
    }
    for(let j=-4;j<=4;j++)w.box(77+j*.93,.034,s*2.73,.5,.013,3.64,'whitePaint',trim);
  }
  for(const [x,z] of [[-33,-3],[27,3.4],[61,-3.2],[89,3.3],[-29,39],[58,79],[74,-76],[-41,-79],[-46,78],[85,40]])
    w.car(x,z,Math.PI/2+.06,0x384f70);
  for(const x of [-29,4,36,76,111])for(const z of [-79,-40,40,78]){
    if(x===36&&z===40)continue;
    w.jersey(x,z,0);w.box(x+2.86,0,z+.65,1.65,1.24,1.68,'citySlate');
    w.box(x+2.86,.87,z+1.5,1.35,.082,.035,'cityOrchid',trim);
  }
  for(const z of [-69,-26,24,67]){
    w.box(-60,0,z,1.36,.86,3.5,'citySlate');w.box(-60,.86,z,1.31,.12,3.42,'grass',trim);
    w.box(-60,.64,z+1.76,1.22,.065,.05,'lamp',trim);
  }
  // Fuel island and articulated bus keep the original street encounters.
  w.tank(4,44,3.2,7,'metal');w.tank(4,36,2.9,6,'metal');w.pipe(4,44,4,36,2.2,.22);
  w.barrel(9.5,44,'containerRed');w.barrel(10.2,43.4,'containerRed');
  w.box(9.6,0,40,2.2,1,1.2,'citySlate');
  w.box(3.5,0,-38,2.6,3,11,'containerOrange');w.box(3.5,1.4,-38,2.65,1,10.5,'windowLit',trim);
  w.car(-2.5,-24,.05,0xb8b020);w.car(3,22,Math.PI-.1,0x303030);
  w.jersey(-18,0,Math.PI/2);w.jersey(18,0,Math.PI/2);w.jersey(0,16);w.jersey(0,-16);
  w.barrier(-8.5,-3);w.barrier(8.5,3);
}

export function expandNeon(w){
  w.districtAt=x=>x< -84?'old':x< -60?'newtown':'core';
  w.districts=[{name:'老城巷',x:-102,z:12,color:'#ffbd8e'},{name:'新幢',x:-72,z:-23,color:'#ffdd78'},
    {name:'主城区',x:30,z:-5,color:'#8df4ff'}];
  forum(w);orbitalSquare(w);oldLanes(w);boulevard(w);
  const city=planCity();
  for(const b of city.blocks)buildHome(w,b,crown,oldDetails);
  city.connect(w);
  const titles=['回声唱片','东环车站','深夜食堂','南港剧场','光电商行','星河旅店'];
  for(const t of w.towers){
    if(t.district!=='core')continue;
    const color=[0x1ef6f7,0xffa83b,0xff367c,0xaa63ff][t.id%4];
    const dx=t.width*.5-1.55;
    if(t.id%2===0)w.neon(t.x+dx,7.4,t.z1+.33,1.25,6.35,color,0);
    if(t.id%5===1)sign(w,t.x,2.86,t.z0-.235,4.8,.62,titles[Math.floor(t.id/5)],'#f8b8ff',Math.PI);
    if(Math.abs(t.z)<30)w.pointLight(t.x,4.6,t.z-Math.sign(t.z)*(t.depth/2+1.4),color,32,13);
  }
}
