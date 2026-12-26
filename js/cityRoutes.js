import {Vector3,BoxGeometry} from 'three';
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
  // Cross the wall normally: extending a steep tangent cuts the inner jamb.
  const start=p.clone(),end=q.clone();
  start[axis]-=.86;end[axis]+=.86;
  const cross=along?'x':'z',drift=Math.max(-.56,Math.min(.56,dir[cross]*.86/dir[axis]));
  start[cross]-=drift;end[cross]+=drift;
  return w=>{
    const enclosed=kind==='tube',plate=kind==='plate',pipe=kind==='pipe';
    const wide=!['plate','pipe','stairs','tube','open'].includes(kind);
    const width=wide?7.4:plate?1.92:pipe?2.25:3.15;
    const main=along?dir.z:dir.x, skew=(along?dir.x:dir.z)/main;
    // Shear the entire cross-section to the two wall planes, rather than yawing
    // a rectangle and either leaving triangular holes or doubling up the floor.
    const deck=(lo,hi,y,h,m)=>{
      const at=pt((lo+hi)/2,y),run=(hi-lo)*main,span=width/main;
      if(!skew){slab((lo+hi)/2,0,y,hi-lo,width,h,m);return;}
      const g=new BoxGeometry(along?span:run,h,along?run:span),{position:p,uv}=g.attributes;
      for(let i=0;i<p.count;i++){
        const a=along?p.getZ(i):p.getX(i),b=along?p.getX(i):p.getZ(i);
        if(along)p.setX(i,b+a*skew);else p.setZ(i,b+a*skew);
        const face=i>>2,cap=along?face>=4:face<2;
        if(face===2||face===3)uv.setXY(i,(a/main+b*skew*main)/3.3,b*main/3.3);
        else uv.setXY(i,uv.getX(i)*(cap?span:run/main)/3.3,uv.getY(i)*h/3.3);
      }
      g.computeVertexNormals();w.mesh(g,m,at.x,y+h/2,at.z);
      const across=span+Math.abs(skew)*run,dx=(along?across:run)/2,dz=(along?run:across)/2;
      const box=w.collider(at.x-dx,y,at.z-dz,at.x+dx,y+h,at.z+dz);
      box.mat=m;box.frame={cx:at.x,cz:at.z,shear:skew,along,norm:1/main,x0:-run/2,x1:run/2,z0:-span/2,z1:span/2,y0:y,y1:y+h};
    };
    const slab=(u,v,y,l,d,h,m,solid=true)=>{
      const at=pt(u,y).addScaledVector(normal,v);
      w.box(at.x,y,at.z,along?d:l,h,along?l:d,m,{rotY,collide:solid});
    };
    const edge=.175/main;
    const bay=(lo,hi,y)=>{
      const span=hi-lo,mid=(lo+hi)/2;
      deck(lo,hi,y-.2,.2,plate?'steel':'citySlate');
      if(enclosed)deck(lo,hi,y+2.63,.16,'cityPearl');
      for(const s of [-1,1]){
        const v=s*(width/2-.07);
        if(pipe)slab(mid,v*.75,y-.64,span,.54,.45,'containerBlue');
        if(plate){slab(mid,v,y+.004,span,.11,.014,'yellowPaint',false);continue;}
        // Trim back the sides of oblique spans, so neither rail protrudes through a jamb.
        const cut=Math.min(span*.4,Math.abs(skew)*width*.51+.025);
        const n=span-2*cut;
        slab(mid,v,y,n,.095,enclosed?2.63:1.04,pipe?'steel':'glass');
        slab(mid,v,y+1.04,n,.13,.082,enclosed?'steel':'cityJade',false);
        slab(mid,v,y-.32,n,.15,.16,enclosed?'cityFrit':'darkMetal',false);
        if(enclosed){
          slab(mid,v*.8,y+2.53,n,.075,.07,'cityJade',false);
          const count=Math.ceil(n/4);
          for(let i=0;i<=count;i++)slab(mid+(n-.12)*(i/count-.5),v,y,.13,.16,2.63,'citySlate',false);
        }
      }
    };
    let path=[start,p,q,end];
    if(rise){
      const run=Math.min(5.4,length-2.25),lo=(length-run)/2,hi=length-lo;
      bay(edge,lo,p.y);bay(hi,length-edge,q.y);
      for(let i=0;i<12;i++){
        const u=lo+run*(i+.5)/12,top=p.y+fh*(i+1)/12;
        deck(u-run/24,u+run/24,top-.32,.32,'metalRoof');
        slab(u-run/24+.04,0,top+.003,.065,2.23,.012,'yellowPaint',false);
        for(const s of [-1,1]){
          slab(u,s*1.2,top-.11,run/12,.12,1.08,'darkMetal');
          slab(u,s*1.2,top+.97,run/12,.12,.065,'cityJade',false);
        }
      }
      path=[start,pt(lo,p.y),pt(hi,q.y),end];
    }else bay(edge,length-edge,p.y);
    if(wide)fitPlatform(kind,length,p.y,slab);
    const center=pt(rise ? .6 : length/2,p.y);
    w.skySites.push({kind,x:center.x,y:center.y,z:center.z});
    w.links.push({a:start,b:end,type:rise?'skyStairs':'walk',speed:rise?3.9:4.5,path,enclosed,kind});
    label(w,a,b);
  };
}


// The central sprint lane stays clear. The flanks change height, cover,
// visibility and the ways a player can peel off the bridge.
const platforms=['orchard','checkpoint','arcade','pergola','cargo','station','bleachers',
  'sniper','fins','gallery','split','market','turbines','beacon'];
function fitPlatform(kind,L,y,slab){
  const m=L/2,r=Math.min(3,m-1.25);
  const put=(x,z,h,a,b,c,mat)=>slab(m+x,z,y+h,a,b,c,mat);
  for(const s of [-1,1]){
    const z=2.54*s;
    switch(kind){
      case 'orchard':
        for(const x of [-r*.65,r*.65]){put(x,z,0,1.38,1.6,.7,'cityPearl');put(x,z,.7,1.29,1.5,.43,'grass');}break;
      case 'checkpoint':
        put(s*r*.6,z,0,1,2,1.35,'citySlate');put(s*r*.6,z,1.35,.16,1.88,.76,'glass');break;
      case 'arcade':
        for(const x of [-r,0,r]){put(x,z,0,.36,.42,3.04,'steel');put(x,z/2,3.04,.36,2.8,.21,'cityFrit');}break;
      case 'pergola':
        for(const x of [-r,r])put(x,z,0,.18,.18,2.8,'steel');
        for(let j=-4;j<=4;j++)put(j*r/4,z*.64,2.8,.27,3.22,.13,'steel');break;
      case 'cargo':
        put(s*r*.48,z,0,2.65,1.72,1.15,'containerBlue');put(s*r*.64,z,1.15,1.49,1.44,.97,'containerOrange');break;
      case 'station':
        put(0,z,0,r*1.6,.72,.48,'cityChampagne');put(0,z+s*.48,0,2*r,.13,2.7,'glass');
        put(0,z,2.7,2*r,2.12,.17,'steel');break;
      case 'bleachers':
        for(let j=0;j<4;j++)put(0,s*(1.64+j*.54),0,r*1.8,.54,.27*(j+1),'citySlate');break;
      case 'sniper':
        put(0,z,0,.32,2,1.14,'cityBlack');put(0,z,1.68,.32,2,1.12,'cityBlack');
        for(const k of [-1,1])put(0,z+k*.87,1.14,.32,.26,.54,'steel');break;
      case 'fins':
        for(let j=-2;j<=2;j++)put(j*r*.5,z+j*.32*s,0,.105,.73,2.67,'glass');break;
      case 'gallery':
        put(0,z,0,2*r,.19,2.77,'glass');put(0,z/2,2.77,2*r,2.58,.15,'citySlate');
        put(0,z*.9,2.64,1.9*r,.12,.13,'cityJade');break;
      case 'split':
        put(0,z,0,2*r,2,.42,'steel');put(0,z-.86*s,.42,r,.2,1.33,'cityFrit');break;
      case 'market':
        for(const x of [-r,r])put(x,z,0,.14,.14,2.45,'steel');
        put(0,z,0,r*1.43,.74,.94,'steel');put(0,z,2.45,r*2.1,2,.17,s>0?'clothRed':'clothBlue');break;
      case 'turbines':
        put(0,z,0,3.3,1.8,1.65,'darkMetal');for(let j=-3;j<=3;j++)put(j*.42,z,1.65,.18,1.8,.21,'steel');break;
      case 'beacon':
        put(0,z,0,1.8,1.8,.91,'steel');put(0,z,.91,1.65,.18,1.37,'cityFrit');
        for(const k of [-1,1])put(k*.84,z,.91,.09,.27,1.46,'steel');
        put(0,z,2.28,1.74,.23,.062,'cityJade');break;
    }
  }
}

export function planCity(ids=['old','newtown','core']){
  const blocks=[],build=[];
  function grid(district,n,m,point){
    let id=0;
    return Array.from({length:n},(_,r)=>Array.from({length:m},(_,c)=>{
      if(!ids.includes(district))return null;
      const parcel=point(r,c);if(!parcel)return null;
      const [x,z,width,depth,floors]=parcel;
      const t={district,id:id++,x,z,width,depth,floors,landings:{}};
      blocks.push(t);return t;
    }));
  }
  // Seeded variations: all peers cut the same portals before the shells are built.
  let seed=312311;
  const roll=n=>{seed=(Math.imul(1664525,seed)+1_013_904_223)>>>0;return Math.floor(seed/4294967296*n);};
  // A four-block transition. The gaps in the middle span the main avenue.
  const belt=grid('newtown',4,4,(r,c)=>{
    if((r===1||r===2)&&(c===1||c===2))return null;
    return [[-119,-80,-36,0][c],[-59,-21,21,59][r]+(r===0||r===3?(r+c)%3-1:0),
      18+(r+c)%4,17+(r+2*c)%3,[12,11,14,12][r]];
  });
  const rows=grid('core',8,8,(r,c)=>{
    if((r===0||r===7)&&(c===0||c===7))return null;
    if((r===3||r===4)&&(c===3||c===4)||r===1&&c===1||r===6&&c===6)return null;
    const x=[37,72,108,147,193,232,268,303][c];
    const z=[-131,-96,-61,-23,23,61,96,131][r];
    const outer=c===0||c===7,express=[1,2,5,6].includes(r);
    const h=express&&outer||[2,5].includes(c)&&[0,7].includes(r)?33:25+roll(8);
    return [x+(outer?0:roll(3)-1),z+(r===0||r===7?0:roll(5)-2),
      outer?25:25+roll(4),20+roll(4),h];
  });
  // Reserve a low and a high gallery per block, never two district-wide floors.
  for(const t of belt.flat())if(t){
    const key=Math.imul(t.id+17,0x45d9f3b)>>>0;
    t.galleryFloors=[1+(key>>>13)%4, t.floors-2-(key>>>6)%4];
  }
  // Reserve portals before ordinary galleries, terraces and bridges compete for them.
  function court(grid,c0,c1,r0,x,f,district){
    const towers=[grid[r0][c0],grid[r0+1][c0],grid[r0][c1],grid[r0+1][c1]];
    if(!towers[0])return;
    const y=f*fh,half=26;
    for(const [i,t] of towers.entries())(t.landings[f]??={})[i<2?'e':'w']=0;
    build.push(w=>{
      const paths=[];
      (w.skyCourts??=[]).push({district,x,y,z:0,size:half*2,paths});
      w.box(x,y-.42,0,half*2,.42,half*2,'citySlate');
      for(const s of [-1,1]){
        w.box(x,y,s*(half-.18),half*2,1,.23,'cityBlack');
        w.box(x,y+1,s*(half-.18),half*2,.065,.19,'cityAzure',{collide:false});
        w.box(x+s*(half-.18),y,0,.23,.47,32,'cityBlack');
        (w.plazaGlass??=[]).push([x+s*(half-.18),y+1.08,0,.075,1.22,32]);
        for(const k of [-1,1]){
          w.box(x+s*14,y,k*11,6.8,1.24,1.65,'cityPearl');
          w.box(x+s*14,y+1.24,k*11,6.4,.32,1.43,'grass',{collide:false});
          w.box(x+s*5,y,k*4,1.3,2.24,5.5,'cityBlack');
          w.box(x+s*5.68,y+.16,k*4,.07,1.86,5.2,'cityFrit',{collide:false});
          w.box(x+s*6,y+.008,k*17,37,.013,.095,'cityJade',{collide:false});
        }
      }
      for(const [i,t] of towers.entries()){
        const s=i<2?-1:1,wall=t.x-s*t.width/2,edge=x+s*half,end=wall-s*.175;
        const mid=(end+edge)/2,length=Math.abs(end-edge),z=t.z;
        w.box(mid,y-.24,z,length,.24,3.5,'citySlate');
        for(const k of [-1,1]){
          w.box(mid,y,z+k*1.68,length,.92,.12,'steel');
          w.box(mid,y+.92,z+k*1.68,length,.06,.12,'cityJade',{collide:false});
        }
        const a=new Vector3(wall+s*.84,y,z),b=new Vector3(edge-s*1.35,y,z);
        const link={type:'walk',kind:'court',speed:4.5,a,b,path:[a,b],fromDistrict:district,toDistrict:district};
        paths.push(link);w.links.push(link);
      }
    });
  }
  court(belt,0,3,1,-58,5,'newtown');
  for(const floor of [8,19])court(rows,2,5,3,170,floor,'core');
  let serial=0;
  const platform=()=>platforms[serial++%platforms.length];
  function knit(a,b,axis,count,stair=false){
    if(!a||!b)return;
    const belt=a.district==='newtown',horizontal=axis==='x';
    const used=new Set(),end=Math.min(a.floors,b.floors);
    const free=(t,i,key)=>t.landings[i]?.[key]==null && !t.galleryFloors?.includes(i);
    for(let n=0;n<count;n++){
      const rise=stair&&n===0?1:0;
      const choices=[];
      for(let f=1;f<end-rise;f++){
        if(!free(a,f,horizontal?'e':'s')||!free(b,f+rise,horizontal?'w':'n'))continue;
        if([...used].some(u=>Math.abs(u-f)<(belt?2:3)))continue;
        choices.push(f);
      }
      if(!choices.length)break;
      // Prefer the largest uncovered interval, with seeded jitter between neighbours.
      const score=f=>Math.min(f,end-f,...[...used].map(i=>Math.abs(f-i)));
      const best=Math.max(...choices.map(score)),pool=choices.filter(f=>score(f)>=best-2);
      const f=pool[roll(pool.length)];used.add(f);
      const gap=horizontal?b.x-a.x-(a.width+b.width)/2:b.z-a.z-(a.depth+b.depth)/2;
      const kind=rise?'stairs':n%2&&gap>6?platform():['tube','open','pipe','plate'][roll(4)];
      const u=(roll(7)-3)*.105;
      build.push(street(a,b,axis,f,kind,u,-u));
    }
  }
  // The cable is continuous. Piers are optional entry points, not path ends.
  function express(row,bend){
    const a=row[0],b=row.at(-1);if(!a||!b)return;
    build.push(w=>{
      const y=a.floors*fh+.3;
      zip(w,a.x,a.z+1,b.x,b.z+1,y,{end:b.floors*fh+.3,bend,bow:1.72,speed:42,cruise:true});
      const link=Object.assign(label(w,a,b),{express:true,relays:[]});
      for(const t of row.slice(1,-1))if(t){
        const index=link.path.reduce((i,p,k)=>Math.abs(p.x-t.x)<Math.abs(link.path[i].x-t.x)?k:i,0);
        const p=link.path[index],pad=p.clone().setY(t.floors*fh+.3);
        if(Math.abs(p.z-t.z)>t.depth/2-1.5)continue;
        link.relays.push({pad,index});
        const h=p.y-pad.y+2.45;
        for(const s of [-1,1]){
          w.box(p.x,pad.y,p.z+s*1.12,.16,h,.16,'steel',{collide:false});
          w.box(p.x,pad.y+1,p.z+s*1.12,.19,.4,.19,'cityJade',{collide:false});
          w.box(p.x,pad.y+.008,p.z+s*.86,2,.023,.12,'yellowPaint',{collide:false});
        }
        w.box(p.x,p.y+2.45,p.z,.22,.12,2.42,'darkMetal',{collide:false});
        w.box(p.x,pad.y+2.21,p.z,.09,.12,1.5,'yellowPaint',{collide:false});
      }
    });
  }
  for(const [r,row] of belt.entries()){
    express(row,r%2?3.5:4.1);
    for(const [c,t] of row.entries())if(t){
      knit(row[c-1],t,'x',4);
      const prev=belt[r-1]?.[c];
      knit(prev,t,'z',3,true);
      if(prev&&c%2===1)build.push(w=>{
        zip(w,prev.x+3.8,prev.z+3.7,t.x+3.8,t.z-3.7,prev.floors*fh+.3,
          {end:t.floors*fh+.3,bend:2.35,bow:1.7,speed:26,cruise:true});label(w,prev,t);
      });
    }
    knit(row.at(-1),rows[[2,3,4,5][r]][0],'x',4);
  }
  for(const [r,row] of rows.entries()){
    if([1,2,5,6].includes(r))express(row,3.8);
    for(const [c,t] of row.entries())if(t){
      knit(row[c-1],t,'x',8);
      knit(rows[r-1]?.[c],t,'z',8,(r+c)%3===0);
    }
  }
  // Give tall end blocks a similarly tall neighbour; don't let a high zone
  // become a dead end because a shorter building happens to be next to it.
  for(const [r,row] of rows.entries())for(const [c,t] of row.entries())if(t){
    const levels=[0,...Object.keys(t.landings).map(Number),t.floors].sort((a,b)=>a-b);
    for(let i=1;i<levels.length;i++)if(levels[i]-levels[i-1]>5){
      const low=levels[i-1],high=levels[i];
      const edges=[[t,row[c+1],'x'],[row[c-1],t,'x'],[t,rows[r+1]?.[c],'z'],[rows[r-1]?.[c],t,'z']];
      for(const [a,b,axis] of edges){
        if(!a||!b)continue;
        const f=Math.min(high-3,a.floors-1,b.floors-1,low+3+roll(2));
        if(f<=low||a.landings[f]?.[axis==='x'?'e':'s']!=null||b.landings[f]?.[axis==='x'?'w':'n']!=null)continue;
        build.push(street(a,b,axis,f,'open'));levels.splice(i,0,f);break;
      }
    }
  }
  // Perpendicular through-lines clear rooftop rails and the east-west relays.
  if(ids.includes('core'))for(const [i,j,bend] of [[2,2,4],[5,5,-5],[2,5,-14],[5,2,14]]){
    const a=rows[0][i],b=rows.at(-1)[j];
    build.push(w=>{
      const off=i===j?3.6:-4.2;
      zip(w,a.x+off,a.z,b.x+off,b.z,a.floors*fh+.3,
        {end:b.floors*fh+.3,bend,bow:i===j?5.8:8.5,speed:42,cruise:true});
      label(w,a,b).transverse=true;
    });
  }
  if(ids.includes('old')&&ids.includes('newtown'))
  for(const [i,x,z] of [[1,-158,-36],[2,-158,23]]){
    const b=belt[i][0];build.push(w=>{
      zip(w,x,z,b.x-3.7,b.z-1.7,16.8,{end:b.floors*fh+.3,bend:i===1?-2:2,bow:2.2,cruise:true,speed:28});
      label(w,{district:'old'},b);
    });
  }
  return {blocks,connect:w=>build.forEach(fn=>fn(w))};
}
