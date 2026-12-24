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
  const start=pt(-1.04,p.y),end=pt(length+1.04,q.y);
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
        deck(u-run/24,u+run/24,top-.32,.32,'metalRoof');
        slab(u-run/24+.04,0,top+.003,.065,2.23,.012,'yellowPaint',false);
        for(const s of [-1,1]){
          slab(u,s*1.2,top-.11,run/12,.12,1.08,'darkMetal');
          slab(u,s*1.2,top+.97,run/12,.12,.065,'lamp',false);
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
        for(const x of [-r,0,r]){put(x,z,0,.36,.42,3.04,'steel');put(x,z/2,3.04,.36,2.8,.21,'cityOrchid');}break;
      case 'pergola':
        for(const x of [-r,r])put(x,z,0,.18,.18,2.8,'wood');
        for(let j=-4;j<=4;j++)put(j*r/4,z*.64,2.8,.27,3.22,.13,'wood');break;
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
        for(let j=-2;j<=2;j++)put(j*r*.5,z+j*.32*s,0,.24,.73,2.67,'cityJade');break;
      case 'gallery':
        put(0,z,0,2*r,.19,2.77,'glass');put(0,z/2,2.77,2*r,2.58,.15,'citySlate');
        put(0,z*.9,2.64,1.9*r,.12,.13,'lampCold');break;
      case 'split':
        put(0,z,0,2*r,2,.42,'steel');put(0,z-.86*s,.42,r,.2,1.33,'cityFrit');break;
      case 'market':
        for(const x of [-r,r])put(x,z,0,.14,.14,2.45,'steel');
        put(0,z,0,r*1.43,.74,.94,'wood');put(0,z,2.45,r*2.1,2,.17,s>0?'clothRed':'clothBlue');break;
      case 'turbines':
        put(0,z,0,3.3,1.8,1.65,'darkMetal');for(let j=-3;j<=3;j++)put(j*.42,z,1.65,.18,1.8,.21,'steel');break;
      case 'beacon':
        put(0,z,0,1.8,1.8,.91,'steel');put(0,z,.91,.72,.72,3.56,'cityOrchid');
        for(const h of [1.2,2.45,3.7])put(0,z,h,1.35,1.35,.16,'lampCold');break;
    }
  }
}

export function planCity(){
  const blocks=[],build=[];
  function grid(district,n,m,point){
    let id=0;
    return Array.from({length:n},(_,r)=>Array.from({length:m},(_,c)=>{
      const parcel=point(r,c);if(!parcel)return null;
      const [x,z,width,depth,floors]=parcel;
      const t={district,id:id++,x,z,width,depth,floors,landings:{}};
      blocks.push(t);return t;
    }));
  }
  const belt=grid('newtown',5,7,(r,c)=>[-202+c*34+((r+c)%3-1)*1.3,
    (r-2)*30+((2*c+r)%3-1)*1.3,18+(r+c)%4,17+(r+2*c)%3,[12,11,14,12,13][r]]);
  const rows=grid('core',10,10,(r,c)=>{
    if((r===0||r===9)&&(c===0||c===9))return null;
    const k=(r*3+c*7)%5;
    return [38+c*36+((r+c)%3-1)*1.1,-162+r*36+((r+2*c)%3-1)*1.3,
      22+k,22+(r+3*c)%4,[27,30,32,29,31,28,33,30,26,29][r]-(r%3===0?c%3:0)];
  });
  let serial=0;
  const span=(a,b,axis,f,kind,u,v)=>build.push(street(a,b,axis,f,kind,u,v));
  const platform=()=>platforms[serial++%platforms.length];
  const express=(a,b,bend)=>build.push(w=>{
    const y=a.floors*fh+.3;
    zip(w,a.x,a.z+1,b.x,b.z+1,y,{end:b.floors*fh+.3,bend,bow:1.72,speed:42,cruise:true});
    Object.assign(label(w,a,b),{express:true});
  });
  for(const [r,row] of belt.entries()){
    express(row[0],row.at(-1),r%2?4.1:4.6);
    for(const [c,t] of row.entries()){
      if(c){
        const prev=row[c-1];
        for(const f of [1,5,8,10])span(prev,t,'x',f,f===1?'tube':f===5?'open':platform(),1.65,.85);
      }
      if(r){
        const prev=belt[r-1][c];
        span(prev,t,'z',3,'stairs');span(prev,t,'z',7,c%2?'tube':'open',-.6,.6);
        span(prev,t,'z',9,platform(),.65,-.65);
        if(c%2===1)build.push(w=>{
          zip(w,prev.x+1.8,prev.z+2,t.x+1.8,t.z-2,prev.floors*fh+.3,
            {end:t.floors*fh+.3,bend:2.35,bow:1.7,speed:26,cruise:true});label(w,prev,t);
        });
      }
    }
    const target=rows[[3,4,4,5,6][r]][0];
    for(const f of (r===2?[1,5,8]:[3,7,9]))span(row.at(-1),target,'x',f,f===7?'tube':f===9?'open':'plate',r===2?1.1:1.4,1.4);
  }
  for(const [r,row] of rows.entries()){
    if(r%3!==0)express(row[0],row.at(-1),4.45);
    for(const [c,t] of row.entries())if(t){
      const west=row[c-1],north=rows[r-1]?.[c];
      if(west){
        const end=Math.min(west.floors,t.floors);
        for(let f=4;f<end;f+=4)span(west,t,'x',f,f>=16?platform():['tube','pipe','plate','open'][(r+c+f/4)%4],1.3,1.6);
      }
      if(north)for(const f of [5,11,17,21,23,25,29]){
        if(f>=Math.min(t.floors,north.floors))continue;
        span(north,t,'z',f,f<17?'tube':f===21?'open':platform(),-.4,.4);
      }
    }
  }
  // Connect to the original East Station roofs; retain the west side as a separate loop.
  for(const [i,x,z,y] of [[0,-236,-63,33.3],[1,-235,-36,16.8],[2,-235,-33,16.8],[3,-235,22,16.8],[4,-237,25,16.8]]){
    const b=belt[i][0];build.push(w=>{
      zip(w,x,z,b.x-2,b.z-1,y,{end:b.floors*fh+.3,bend:i%2?3:-3,bow:1.63,cruise:true,speed:28});
      label(w,{district:'old'},b);
    });
  }
  return {blocks,connect:w=>build.forEach(fn=>fn(w))};
}
