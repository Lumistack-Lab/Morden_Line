import {Vector3} from 'three';
import {zip} from './mapKit.js';

const fh=3.3;
const label=(w,a,b)=>Object.assign(w.links.at(-1),{fromDistrict:a.district,toDistrict:b.district});

// Plan the doorway and the deck together, before cutting the wall. A link starts
// inside each building. Its line intersects both wall centres exactly at the doors.
function street(a,b,axis,f,kind,offsetA=0,offsetB=offsetA){
  const along=axis==='z', sideA=along?'s':'e',sideB=along?'n':'w';
  const rise=kind==='stairs'?1:0;
  const door=(t,i,side,offset)=>{
    const level=t.landings[i]??={};
    if(level[side]!=null||i>=t.floors)throw Error('Invalid sky street '+[t.x,t.z,i,side]);
    level[side]=offset;
  };
  door(a,f,sideA,offsetA);door(b,f+rise,sideB,offsetB);
  const p=new Vector3(along?a.x+offsetA:a.x+a.width/2,f*fh,along?a.z+a.depth/2:a.z+offsetA);
  const q=new Vector3(along?b.x+offsetB:b.x-b.width/2,(f+rise)*fh,along?b.z-b.depth/2:b.z+offsetB);
  const dir=q.clone().sub(p).setY(0),length=dir.length();dir.normalize();
  const normal=new Vector3(-dir.z,0,dir.x),rotY=along?Math.atan2(dir.x,dir.z):-Math.atan2(dir.z,dir.x);
  const pt=(u,y)=>p.clone().addScaledVector(dir,u).setY(y);
  const start=pt(-1.04,p.y),end=pt(length+1.04,q.y);
  return w=>{
    const enclosed=kind==='tube',plate=kind==='plate',pipe=kind==='pipe';
    const width=plate?1.64:pipe?1.9:2.56;
    const slab=(u,v,y,l,d,h,m,solid=true)=>{
      const at=pt(u,y).addScaledVector(normal,v);
      w.box(at.x,y,at.z,along?d:l,h,along?l:d,m,{rotY,collide:solid});
    };
    const edge=.175/Math.max(Math.abs(dir.x),Math.abs(dir.z));
    const bay=(lo,hi,y)=>{
      const span=hi-lo,mid=(lo+hi)/2;
      slab(mid,0,y-.2,span,width,.2,plate?'steel':'citySlate');
      if(enclosed)slab(mid,0,y+2.63,span,width,.16,'cityPearl');
      for(const s of [-1,1]){
        const v=s*(width/2-.07);
        if(pipe)slab(mid,v*.75,y-.64,span,.54,.45,'containerBlue');
        if(plate){slab(mid,v,y+.004,span,.11,.014,'yellowPaint',false);continue;}
        // Trim back the sides of oblique spans, so neither rail protrudes through a jamb.
        const cut=Math.min(span*.36,Math.abs(along?dir.x:dir.z)*1.4+.02);
        const n=span-2*cut;
        slab(mid,v,y,n,.095,enclosed?2.63:1.04,pipe?'steel':'glass');
        slab(mid,v,y+1.04,n,.13,.082,enclosed?'steel':'cityJade',false);
        slab(mid,v,y-.32,n,.15,.16,enclosed?'cityOrchid':'darkMetal',false);
        if(enclosed){
          slab(mid,v*.8,y+2.53,n,.075,.07,'lampCold',false);
          const count=Math.ceil(n/4);
          for(let i=0;i<=count;i++)slab(mid+(n-.12)*(i/count-.5),v,y,.13,.16,2.63,'citySlate',false);
        }
      }
    };
    let path;
    if(rise){
      const run=Math.min(5.4,length-2.25),lo=(length-run)/2,hi=length-lo;
      bay(edge,lo,p.y);bay(hi,length-edge,q.y);
      for(let i=0;i<12;i++){
        const u=lo+run*(i+.5)/12,top=p.y+fh*(i+1)/12;
        slab(u,0,top-.32,run/12,width,.32,'metalRoof');
        slab(u-run/24+.04,0,top+.003,.065,2.23,.012,'yellowPaint',false);
        for(const s of [-1,1]){
          slab(u,s*1.2,top-.11,run/12,.12,1.08,'darkMetal');
          slab(u,s*1.2,top+.97,run/12,.12,.065,'lamp',false);
        }
      }
      path=[start,pt(lo,p.y),pt(hi,q.y),end];
    }else bay(edge,length-edge,p.y);
    w.links.push({a:start,b:end,type:rise?'skyStairs':'walk',speed:rise?3.9:4.5,path,enclosed,kind});
    label(w,a,b);
  };
}

function roofLine(w,a,b){
  const delta=Math.abs(a.floors-b.floors);
  zip(w,a.x+1.64,a.z+1.6,b.x-1.64,b.z+1.6,a.floors*fh+.3,
    {end:b.floors*fh+.3,bow:3.65+delta*(a.district==='old'?1.02:.57),speed:19});
  label(w,a,b);
}

export function planCity(){
  const blocks=[],build=[];
  const block=(district,id,[x,z,width,depth,floors])=>{
    const t={district,id,x,z,width,depth,floors,landings:{}};blocks.push(t);return t;
  };
  const old=[-102,-68,-34,0,34,68,102].map((z,i)=>[-110,-93].map((x,j)=>
    block('old',2*i+j,[x,z+(j?2:-2),12+(i%2),17+2*((i+j)%3),4+(i+j)%2])));
  const belt=[[-75,-106,13,14,9],[-69,-82,14,16,11],[-74,-57,14,17,10],[-69,-35,12,14,9],
    [-74,-11,15,16,11],[-69,11,12,14,10],[-74,34,14,15,9],[-70,56,16,14,11],[-75,82,13,18,10],
    [-69,106,14,15,9]].map((r,i)=>block('newtown',i,r));
  // The two breaks in the street wall preserve the Exchange and the orbital fountain.
  const parcels=[
    [[-44,-100,20,24,21],[42,-100,20,24,20],[72,-101,21,22,18],[103,-99,19,26,17]],
    [[-44,-58,21,26,19],[-16,-59,17,22,22],[19,-60,22,24,21],[55,-59,23,28,19],[98,-57,26,28,20]],
    [[-44,-21,18,23,17],[-16,-22,17,24,15],[20,-21,20,23,17],[55,-21,26,24,19],[98,-21,22,23,18]],
    [[-44,21,20,24,20],[-16,21,18,23,20],[57,21,20,24,22],[97,21,26,26,21]],
    [[-44,57,22,24,16],[-15,58,17,26,18],[19,58,23,22,18],[57,59,25,27,16],[98,58,21,24,15]],
    [[-44,99,18,27,19],[-16,99,19,23,21],[18,99,20,28,20],[57,100,24,26,22],[98,99,25,26,21]]
  ];
  let id=0;
  const rows=parcels.map(row=>row.map(r=>block('core',id++,r)));
  const connect=(...args)=>build.push(street(...args));
  for(let i=0;i<belt.length-1;i++){
    const a=belt[i],b=belt[i+1],s=a.x<b.x?1:-1;
    connect(a,b,'z',3,'stairs',s*.8,-s*.8);
    connect(a,b,'z',7,i%3===1?'open':'tube',-s*.32,s*.32);
  }
  for(const [i,pair] of old.entries()){
    const a=pair[1],b=belt[[0,2,3,4,6,7,9][i]];
    build.push(w=>roofLine(w,a,b));
    if(i%2===0)build.push(w=>roofLine(w,pair[0],a));
  }
  const kinds=['open','tube','pipe','plate'];
  for(const [r,row] of rows.entries()){
    const a=belt[[0,2,4,5,7,9][r]],b=row[0];
    for(const f of [4,8])connect(a,b,'x',f,f===4?'tube':'open',1.45,1.55);
    for(let i=1;i<row.length;i++){
      const left=row[i-1],right=row[i];
      // Bridges through (not over) both façades, at most five storeys between choices.
      const limit=Math.min(left.floors,right.floors),levels=[];
      for(let f=4;f<limit;f+=4)levels.push(f);
      if(Math.max(left.floors,right.floors)-levels.at(-1)>5)levels.push(limit-1);
      for(const [j,f] of levels.entries())connect(left,right,'x',f,kinds[(r+i+j)%4],1.65,1.65);
      if((r+i)%2===0)build.push(w=>roofLine(w,left,right));
    }
    if(r){
      for(const t of row){
        const prev=rows[r-1].find(p=>Math.abs(p.x-t.x)<6);
        if(!prev)continue;
        connect(prev,t,'z',5,r%2?'open':'tube');
        connect(prev,t,'z',11,t.id%2?'plate':'tube');
      }
    }
  }
  return {blocks,connect:w=>build.forEach(fn=>fn(w))};
}
