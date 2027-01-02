// St Orra: six independent storeys around an open lantern well.
import * as T from 'three';
import {axis as X,centre as Z,levels,throat,bridgeZ} from './mireLand.js';
import {drum} from './artCover.js';
export const trim={collide:false};
export function rod(w,a,b,r,s,m,n=8){
  const v=new T.Vector3(...b).sub(new T.Vector3(...a)),l=v.length(),g=new T.CylinderGeometry(s,r,l,n);
  g.attributes.uv.array.forEach((u,i,A)=>{A[i]=u*(i%2?l:Math.PI*(r+s))/(w.surfaceMat(m).userData.texScale||2);});
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
  return w.mesh(g,m,...a.map((p,i)=>(p+b[i])/2));
}
// Cut overlapping wells before making the slabs. Floors and ray boxes share the cuts.
export function deck(w,x0,x1,z0,z1,y,holes=[],m='flagstone',h=.38){
  const xs=[...new Set([x0,x1,...holes.flatMap(q=>q.slice(0,2))])].sort((a,b)=>a-b);
  for(let i=1;i<xs.length;i++){
    const a=xs[i-1],b=xs[i];let edge=z0;
    const lay=end=>{if(end>edge)w.box((a+b)/2,y-h,(end+edge)/2,b-a,h,end-edge,m);};
    for(const [, ,n,s] of holes.filter(([l,r])=>l<=a&&b<=r).sort((p,q)=>p[2]-q[2])){lay(n);edge=Math.max(edge,s);}
    lay(z1);
  }
}
export function pier(w,x,y,z,h,r=.55,m='abbeyStone'){
  drum(w,x,z,y,y+h,r,'rock');rod(w,[x,y,z],[x,y+h,z],r,r*.81,m,12);
  for(const [u,d,k] of [[0,.32,2.42],[.32,.14,2.15],[h-.42,.21,2.12],[h-.21,.21,2.55]])w.box(x,y+u,z,r*k,d,r*k,'carving',trim);
  for(const u of [.51,h-.54])rod(w,[x,y+u,z],[x,y+u+.09,z],r*1.04,r*1.04,'brass',12);
}
// Individually tapered voussoirs: adjacent stones meet on radial seams, not
// overlapping rotated boxes with coplanar front faces.
export function arch(w,x,y,z,width,height,m='carving',depth=.96,post=true){
  const r=width/2,base=y+height-r,k=Math.min(.39,r*.23);
  // Project the jamb into the reveal, rather than drawing the exact wall
  // face twice. Recess the foot into the sill and match the arch spring.
  const lip=post?.035:0;
  if(post)for(const s of [-1,1])w.box(x+s*(r+k/2-lip),y-.018,z,k,height-r+.018,depth,m,trim);
  for(let i=0;i<15;i++){
    const g=new T.BoxGeometry(1,1,depth+(i===7?.11:0)),p=g.attributes.position;
    for(let j=0;j<p.count;j++){
      const a=(i+.5-p.getX(j))*Math.PI/15,b=r-lip+(p.getY(j)>0?k*(i===7?1.35:1):0);
      p.setXY(j,b*Math.cos(a),b*Math.sin(a));
    }
    g.computeVertexNormals();w.mesh(g,i===7?'abbeyStone':m,x,base,z);
  }
}
export function brazier(w,x,y,z,power=23){
  w.box(x,y,z,.59,1.05,.59,'foundation');rod(w,[x,y+1,z],[x,y+1.3,z],.22,.46,'iron');
  for(let i=0;i<6;i++){
    const dx=.2*Math.cos(4*i),dz=.2*Math.sin(4*i);
    rod(w,[x+dx,y+1.28,z+dz],[x+dx*.45,y+1.52+.32*w.rng(),z+dz*.45],.16,.01,i%2?'candle':'fire',5);
  }
  w.pointLight(x,y+1.78,z,0xff9b57,power,13,true);
}
export function effigy(w,x,y,z,k=1,broken=false){
  w.box(x,y,z,2.5*k,.31*k,2.5*k,'foundation');w.box(x,y+.31*k,z,1.92*k,1.19*k,1.92*k,'carving');
  const P=(a,b,c)=>[x+a*k,y+b*k,z+c*k];
  drum(w,x,z,y+1.5*k,y+(broken?4:4.9)*k,.64*k,'rock');
  rod(w,P(0,1.5,0),P(0,3.8,-.1),.98*k,.48*k,'abbeyStone',11);
  rod(w,P(-.77,3.56,0),P(.77,3.56,0),.35*k,.37*k,'abbeyStone');
  if(!broken){w.mesh(new T.DodecahedronGeometry(.52*k).scale(.8,1.27,.93),'carving',...P(0,4.3,.04));
    w.mesh(new T.TorusGeometry(.81*k,.057*k,6,24),'brass',...P(0,4.38,-.32));}
  for(const s of [-1,1]){
    if(broken&&s>0)continue;
    rod(w,P(s*.69,3.6,0),P(s*.72,2.92,.49),.29*k,.21*k,'abbeyStone');
    rod(w,P(s*.72,2.92,.49),P(s*.22,3.24,.7),.22*k,.14*k,'carving');
    for(let i=1;i<=3;i++)rod(w,P(s*i*.22,1.52,.65),P(s*i*.1,3,.33),.16*k,.07*k,'abbeyStone');
  }
}
export function breach(w,x,y,z,n=5,depth=1){
  for(let i=0;i<n;i++){
    const h=.63+w.rng()*1.29,u=x+(i-(n-1)/2)*1.06;
    w.box(u,y,z,1.06,h,depth,'foundation');w.box(u,y+h,z,1.03,.13,depth+.1,'carving',{...trim,rotY:w.rng()*.27});
  }
}
export const lane=f=>f%2?12.5:18.5;
export function abbey(w){
  const box=(x,y,z,a,b,c,m,o)=>w.box(X+x,y,Z+z,a,b,c,m,o);
  const span=46,H=6.6,clear=H-.38;
  w.indoorRects.push({x0:X-23,x1:X+23,z0:Z-24,z1:Z+24});
  for(let f=0;f<6;f++){
    const y=levels[f],holes=f?[[X-7,X+7,Z-7,Z+7]]:[];
    if(f)for(const s of [-1,1]){const a=X+s*lane(f-1);holes.push([a-2,a+2,Z-5.5,Z+5.5]);}
    deck(w,X-23,X+23,Z-24,Z+24,y,holes,f%2?'abbeyStone':'flagstone',f?.38:1.2);
    for(const s of [-1,1]){
      const front=s===1&&f===0,exit=s===-1&&f===5;
      const bays=front||exit?[-13,0,13]:[-18,-10,0,10,18];
      const ops=bays.map(u=>({c:23+u,w:front||exit?u?4:6:u?2.5:3.7,y0:front||exit?0:1.08,y1:u?4.4:5.3}));
      w.wall(X-23,Z+s*23.6,X+23,Z+s*23.6,clear,.8,'abbeyStone',ops,y);
      bays.forEach((u,i)=>arch(w,X+u,y+ops[i].y0,Z+s*23.6,ops[i].w,ops[i].y1-ops[i].y0));
      const ports=[-18,-10,10,18].map(v=>({c:23.2+v,w:2.6,y0:1.14,y1:4.76}));
      w.wall(X+s*22.6,Z-23.2,X+s*22.6,Z+23.2,clear,.8,'abbeyStone',ports,y);
      box(0,y+clear-.29,s*24.12,span+.8,.28,.34,'carving',trim);
      box(s*23.1,y+clear-.29,0,.34,.28,47.9,'carving',trim);
      for(const side of [-1,1]){
        pier(w,X+s*8.1,y,Z+side*8.1,clear,.74);
        box(s*21.7,y,side*21.7,1,clear,1,'foundation');
        box(s*8.1,y+clear-.44,side*15.6,1.06,.40,15.10,'ashlar',trim);
        box(s*22.96,y+.024,side*19.8,1.24,clear-.048,1.13,'foundation',trim);
      }
      box(s*7.6,y+clear-.47,0,1.06,.44,14,'ashlar',trim);
      box(0,y+clear-.44,s*8.1,15,.41,1.03,'ashlar',trim);
      if(f){
        box(s*7.22,y,0,.42,1.05,14,'foundation');box(s*7.22,y+1.05,0,.51,.13,14,'carving',trim);
        for(const u of [-4.6,4.6])box(u,y,s*7.2,4.8,.99,.4,'abbeyStone');
        box(0,y,s*7.2,4.4,.17,.35,'carving');
      }
      if(f<5){
        const u=s*lane(f);w.stairs(X+u,Z,4,11,H,'n','flagstone',y);
        for(const a of [-1,1]){
          const x=X+u+a*2.1;
          rod(w,[x,y+1,Z+5.5],[x,y+H+1,Z-5.5],.083,.083,'brass');
          for(let i=0;i<=5;i++)w.box(x,y+i*H/5,Z+5.5-i*2.2,.18,1.04,.18,'carving',trim);
        }
      }
      // The galleries alternate between paired chapels and a transverse screen.
      const side=s*(f%2?-1:1);
      const v=side*15,entry=f%3===0?13:16;
      w.wall(X-22.2,Z+v,X+22.2,Z+v,clear,.52,f%2?'ashlar':'abbeyStone',[-entry,0,entry].map(a=>({c:a+22.2,w:a?3.8:5.6,y1:a?3.56:4.8})),y);
      arch(w,X,y,Z+v,5.6,4.8,'carving',.74);
      if(f===1||f===4)for(const a of [-1,1])box(a*8,y,side*19.23,.57,clear,7.94,'ashlar');
      if(f===2||f===5)for(const a of [-1,1])pier(w,X+a*6,y,Z+side*19,clear,.59);
      brazier(w,X+s*5,y,Z+(f%2?10.3:-10.3),32);
      if(f===3)breach(w,X+s*11,y,Z+side*11,4);
      else box(s*(f===4?10:5.6),y,side*12.75,3.4,f===1?1.7:1.02,1.05,'foundation');
      if(f===0)effigy(w,X+s*8.5,y,Z+19.5,1.13,s<0);
      if(f===5)effigy(w,X+s*12,y,Z-19.6,.9);
    }
    if(!f){effigy(w,X,y,Z-2,2.65);box(0,y,2,6,.98,1.3,'carving');}
    if(f===2||f===5){
      box(0,y-.35,0,4.2,.35,14,'flagstone');
      for(const a of [-1,1])box(a*2,y,0,.2,.91,13.95,'abbeyStone');
    }
    for(let i=0;i<=f;i++)box((i-f/2)*.42,y+5.35,14.69,.15,.65,.13,'brass',trim);
  }
  deck(w,X-23.8,X+23.8,Z-24.7,Z+24.7,45.6,[[X-7,X+7,Z-7,Z+7]],'slate');
  for(const s of [-1,1])for(const a of [-1,1]){
    pier(w,X+7.5*s,45.6,Z+7.5*a,6,.48);
    const x=X+20*s,z=Z+20*a;
    w.box(x,45.6,z,4,4.6,4,'ashlar');w.mesh(new T.ConeGeometry(3.6,7.2,4).rotateY(Math.PI/4),'slate',x,53.8,z);
  }
  w.mesh(new T.ConeGeometry(12.3,7,4).rotateY(Math.PI/4),'slate',X,55.1,Z);
  box(0,51.6,0,16.5,.42,16.5,'carving');
}
export function viaduct(w){
  const X=throat,Z=bridgeZ;
  for(const u of [-15,-5,5,15]){
    const x=X+u;w.box(x,-.4,Z,2.28,5.76,10.5,'foundation');
    for(const s of [-1,1]){rod(w,[x,-.35,Z+s*5],[x,5.29,Z+s*5],1.47,1.1,'foundation',8);drum(w,x,Z+s*5,-.35,5.3,1.21,'rock');}
  }
  for(const u of [-10,0,10])for(const s of [-1,1])arch(w,X+u,1.14,Z+s*4.66,7.74,4.21,'ashlar',1.02,false);
  w.box(X,5.33,Z,36,.83,10.4,'flagstone');
  for(const s of [-1,1]){
    for(let i=-8;i<=8;i++){
      const h=(i===3*s||i===-5*s)?.42:1.07,x=X+i*2;
      w.box(x,6.16,Z+s*4.94,1.98,h,.5,'ashlar');w.box(x,6.16+h,Z+s*4.94,1.98,.11,.62,'carving',trim);
    }
    for(const t of [-1,1]){pier(w,X+16.65*s,6.16,Z+t*4.1,3.06,.49);brazier(w,X+17.57*s,6.16,Z+t*3.36,19);}
    w.box(X+s*6,6.16,Z+s*3,4,.33,3.3,'ashlar');breach(w,X+s*6,6.49,Z+s*3,3);
    breach(w,X+21*s,6,Z-s*3,4);breach(w,X+23*s,6,Z+s*5,3);
  }
}
