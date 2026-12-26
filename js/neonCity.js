import {publicSpace,outskirts} from './cityPublic.js';
import {oldLanes} from './oldLanes.js';
import {layout,perimeter,districtAt,regionsFor} from './neonLayout.js';
import {Vector3} from 'three';
import {buildHome} from './cityHomes.js';
import {planCity} from './cityRoutes.js';
const trim={collide:false};


// Four sides, with only the hoist gate left clear.
function crown(w,t,side,axis){
  const {x0,x1,z0,z1,H}=t,y=H+.3,x=(x0+x1)/2;
  for(const edge of ['n','s','e','w']){
    const horizontal=edge==='n'||edge==='s';
    const fixed=({n:z0,s:z1,e:x1,w:x0})[edge],lo=horizontal?x0:z0,hi=horizontal?x1:z1;
    const openings=[];
    if(edge===side)openings.push(axis);
    if(edge==='n')openings.push(...t.liftXs);
    const segment=(a,b)=>{
      if(b-a<.05)return;
      const bar=(v,h,d,m,opt)=>w.box(horizontal?(a+b)/2:fixed,y+v,horizontal?fixed:(a+b)/2,
        horizontal?b-a:d,h,horizontal?d:b-a,m,opt);
      bar(0,.35,.26,'citySlate');bar(.35,.68,.068,'glass');bar(1.03,.11,.14,'steel');
      bar(1.14,.025,.08,'lampCold',trim);
      for(let i=a+.08;i<b;i+=2.4)w.box(horizontal?i:fixed,y+.35,horizontal?fixed:i,.074,.68,.074,'darkMetal',trim);
    };
    let start=lo;for(const c of openings.sort((a,b)=>a-b)){segment(start,c-.9);start=c+.9;}segment(start,hi);
  }
  // Offset service plant provides cover but stays off the north stair and centre line.
  w.box(x-2.4,y,z1-2.5,2.65,1.45,1.35,'darkMetal');
  for(let i=0;i<5;i++)w.box(x-2.4,y+.22+i*.23,z1-1.81,2.42,.085,.055,'steel',trim);
}

export function expandNeon(w){
  const mask=w.def.areas??7,ids=w.regions=regionsFor(mask);
  w.districtAt=(x,z)=>districtAt(x,z,mask);
  w.def={...w.def,districtAt:w.districtAt,playableAt:(x,z)=>!!w.districtAt(x,z)};
  w.skySites=[];w.elevators=[];
  w.districts=[{name:'老城巷',x:-300,z:0,color:'#ffbd8e'},{name:'新幢',x:-100,z:0,color:'#ffdd78'},
    {name:'主城区',x:170,z:0,color:'#8df4ff'}].filter((_,i)=>mask&(1<<i));
  if(mask&1)oldLanes(w,-300);
  perimeter(w);publicSpace(w);
  const city=planCity(ids);
  w.landingCount=city.blocks.reduce((n,t)=>n+(t.district==='core'?2*(t.floors+1):0),0);
  for(const b of city.blocks)buildHome(w,b,crown);
  city.connect(w);outskirts(w);
  for(const t of w.towers)if(t.district==='core'&&t.id%3===0){
    const color=[0x81c1bd,0xc19862,0x7594b7,0x9aa4bd][t.id%4];
    w.neon(t.x+t.width*.5-1.55,8.1,t.z1+.36,1.24,6.35,color,0);
  }
  // Ground positions are fallback spawns only. Capture the upper concourse, not the road under it.
  const west=layout.regions[ids[0]],east=layout.regions[ids.at(-1)];
  const lane=x=>[-62,-42,-23,-9,4,22,39,58].map(z=>new Vector3(x,0,z));
  w.spawns.A=lane(west.x0+2);w.spawns.B=lane(east.x1-2);
  const towers=[...w.towers].sort((a,b)=>a.x-b.x||a.z-b.z);
  w.flagPos=[.18,.49,.81].map(f=>{
    const t=towers[Math.floor(towers.length*f)];
    return new Vector3(t.x,Math.max(1,Math.floor(t.floors*.73))*t.fh,t.z);
  });
}
