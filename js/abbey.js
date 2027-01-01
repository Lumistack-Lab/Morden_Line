// St. Orra: cut stone, voussoirs, damaged effigies and the six hillside courts.
import * as T from 'three';
import {axis as X,courts,levels,rim} from './mireLand.js';
import {drum} from './artCover.js';
export const trim={collide:false};
export function rod(w,a,b,r,s,mat,n=7){
  const v=new T.Vector3(...b).sub(new T.Vector3(...a)),g=new T.CylinderGeometry(s,r,v.length(),n);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
  w.mesh(g,mat,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
}
export function pier(w,x,y,z,h,r=.55,mat='cityTile'){
  drum(w,x,z,y,y+h,r,mat);
  rod(w,[x,y,z],[x,y+h,z],r,r*.78,mat,10);
  for(const [u,d,k] of [[0,.34,2.4],[.35,.14,2.13],[h-.38,.22,2.2],[h-.16,.16,2.6]])
    w.box(x,y+u,z,r*k,d,r*k,'concreteDark',trim);
}
export function arch(w,x,y,z,width,height,mat='cityTile'){
  const r=width/2,base=y+height-r;
  for(const s of [-1,1])w.box(x+s*(r+.2),y,z,.42,height-r,.92,mat,trim);
  for(let i=0;i<13;i++){
    const a=(i+.5)*Math.PI/13,k=i===6?.64:.42;
    const g=new T.BoxGeometry(k,(r+.19)*.23,i===6?1.12:.92);g.rotateZ(a);
    w.mesh(g,i===6?'concreteDark':mat,x+(r+k*.5)*Math.cos(a),base+(r+k*.5)*Math.sin(a),z);
  }
}
export function brazier(w,x,y,z,power=17){
  w.box(x,y,z,.55,1.05,.55,'brickDark');
  rod(w,[x,y+1,z],[x,y+1.3,z],.22,.46,'rust');
  for(let i=0;i<5;i++){
    const dx=.2*Math.cos(4*i),dz=.2*Math.sin(4*i);
    rod(w,[x+dx,y+1.28,z+dz],[x+dx*.45,y+1.51+.32*w.rng(),z+dz*.45],.16,.01,i%2?'windowLit':'fire',5);
  }
  w.pointLight(x,y+1.78,z,0xff9347,power,11,true);
}
export function effigy(w,x,y,z,k=1,broken=false){
  w.box(x,y,z,2.5*k,.31*k,2.5*k,'concreteDark');w.box(x,y+.3*k,z,1.92*k,1.2*k,1.92*k,'cityTile');
  const P=(a,b,c)=>[x+a*k,y+b*k,z+c*k];
  drum(w,x,z,y+1.5*k,y+(broken?4:4.9)*k,.64*k,'rock');
  rod(w,P(0,1.5,0),P(0,3.8,-.1),.98*k,.48*k,'rock',11);
  rod(w,P(-.77,3.56,0),P(.77,3.56,0),.35*k,.37*k,'rock');
  if(!broken)w.mesh(new T.DodecahedronGeometry(.52*k).scale(.8,1.28,.95),'rock',...P(0,4.3,.04));
  for(const s of [-1,1]){
    if(broken&&s>0)continue;
    rod(w,P(s*.69,3.6,0),P(s*.72,2.92,.49),.29*k,.21*k,'rock');
    rod(w,P(s*.72,2.92,.49),P(s*.22,3.24,.7),.22*k,.14*k,'cityTile');
    for(let i=1;i<=3;i++)rod(w,P(s*i*.22,1.52,.65),P(s*i*.1,3,.33),.16*k,.07*k,'rock');
  }
}
export function breach(w,x,y,z,n=5,depth=1){
  for(let i=0;i<n;i++){
    const h=.64+w.rng()*1.46,u=x+(i-(n-1)/2)*1.06;
    w.box(u,y,z,1.06,h,depth,'brickDark');
    w.box(u,y+h,z,1.09,.13,depth+.1,'rock',{...trim,rotY:w.rng()*.32});
  }
}
// All stair mouths open onto a clear landing; the areas between runs are
// retaining walls, not a secret ramp concealed under the building.
export const runs=[[[-15,5],[6,8]], [[-8,4],[15,4]], [[-12,5],[10,6]], [[-16,4],[3,5],[17,3]], [[-10,6],[14,5]]];
export function abbey(w){
  const box=(x,y,z,a,b,c,m,o)=>w.box(X+x,y,z,a,b,c,m,o);
  for(let f=0;f<6;f++){
    const z=courts[f],y=levels[f],cap=[8,6,14,6,5.5,12][f],north=z-6.5;
    const mat=['brickDark','rock','cityTile','brickDark','grass','tiles'][f];
    box(0,-1,z,52,y+.7,13,'rock');box(0,y-.3,z,52,.3,13,mat);
    if(f<5){
      let x0=-26;
      for(const [u,d] of [...runs[f],[26,0]]){
        const x1=u-d/2;
        box((x0+x1)/2,-1,north-4,x1-x0,y+7.6,8,'rock');
        if(!d)break;
        box(u,-1,north-4,d,y+1,8,'rock');
        w.stairs(X+u,north-4,d,8,6.6,'n',f===2?'cityTile':'concrete',y);
        for(const s of [-1,1]){
          box(u+s*(d/2+.15),y+6.6,north-7,.36,1.2,1.4,'cityTile');
          box(u+s*(d/2+.15),y+7.8,north-7,.29,.25,.4,'windowLit',trim);
        }
        x0=u+d/2;
      }
    }
    for(const s of [-1,1]){
      const wallH=f===3||f===4?1.06:cap;
      box(s*25.65,y,z,.7,wallH,13,'brickDark');
      if(f<5)box(s*25.65,y+6.6,north-4,.7,1.35,8,'brickDark');
      if(f!==2&&f!==5)for(const t of [-1,1])pier(w,X+21*s,y,z+t*4.35,cap);
      if(f!==2)brazier(w,X+s*(f===4?8:18),y,z+1.4);
      if(f!==3)box(s*20,y+cap,z,12,.45,13.4,'rock');
    }
    w.indoorRects.push({x0:X-25,x1:X+25,z0:north,z1:z+6.5});
    // Recessed numeral high on the north wall, visible from either approach.
    if(f<5)for(let j=0;j<=f;j++)box(-2+(j-f/2)*.48,y+3.7,north+.05,.18,1.42,.15,'windowLit',trim);
    if(f===0){
      w.wall(X-26,z+6.35,X+26,z+6.35,8,.72,'brickDark',[-15,0,15].map(u=>({c:u+26,w:u?5:8,y1:u?4.8:6})),y);
      for(const u of [-15,0,15])arch(w,X+u,y,z+6.35,u?5:8,u?4.8:6);
      for(const s of [-1,1]){
        effigy(w,X+s*8,y,z+8.8,1.22,s<0);pier(w,X+s*10,y,z+2,8,.89);
        breach(w,X+s*7,y,z-2.8,3);
      }
      box(0,y+8,z+3,28,.6,7,'rock');
    }else if(f===1){
      box(0,y+6,z,28,.38,13,'wood');
      for(const s of [-1,1]){
        w.wall(X-19,z+s*2.1,X+19,z+s*2.1,6,.46,'brickDark',[-13,-3,9].map(a=>({c:19+a+(s===1?3:0),w:3.2,y1:3})),y);
        box(s>0?1:-4,y,z+s*4.6,.48,4,3.7,'brickDark');
      }
      breach(w,X+1,y,z,3);box(-16,y,z-4,4,1.25,1,'wood');
    }else if(f===2){
      // U gallery and south return joined to both wings of floor IV.
      for(const s of [-1,1]){
        box(s*20,y+6.24,z-4,4,.36,21,'cityTile');
        box(s*18,y+6.6,z-2,.26,.94,16,'brickDark');
        for(const u of [7,16])for(const v of [-3.8,3.8])pier(w,X+s*u,y,z+v,14,.72);
        brazier(w,X+5*s,y,z-2.6,30);
      }
      for(const t of [-1,1]){
        const v=t>0?z+5.25:z-5.2;
        box(0,y+6.24,v,36,.36,2.5,'cityTile');
        for(const s of [-1,1])box(s*11,y+6.6,v-t*1.15,12,.97,.28,'brickDark');
      }
      box(0,y+14,z,28,.52,13,'rock');
      effigy(w,X,y,z-4,1.87);box(0,y,z-1.7,6,1.05,1.45,'cityTile');
      for(const u of [-12,0,12])arch(w,X+u,y+7.6,z+3.8,11,6);
    }else if(f===3){
      breach(w,X-6,y,z+1,8);breach(w,X+9,y,z-2,5);breach(w,X+20,y,z+4,3);
      box(-15,y+5,z+1,11,.48,8,'rock');box(-20,y+5,z-4,5,.52,2,'wood');
      for(const u of [-18,-11])pier(w,X+u,y,z+2,5);
      for(let i=0;i<19;i++)w.mesh(new T.DodecahedronGeometry(.14+.3*w.rng()),'rock',X-7+w.rng()*7,y+.09,z+2+w.rng());
      for(const s of [-1,1])box(s*22,y+.12,z+1,5,.24,6,'tiles');
    }else if(f===4){
      for(const s of [-1,1]){
        box(s*13,y,z,1,2.8,5,'brickDark');box(s*18,y,z,7,.4,5,'cityTile');
        breach(w,X+s*18,y+.4,z,4);
      }
      for(let i=0;i<3;i++)box(0,y+i*.28,z+1,8-i*1.2,.28,5-i*.9,'rock');
      effigy(w,X,y+.84,z+1,.8,true);
    }else{
      w.wall(X-26,rim,X+26,rim,12,.7,'brickDark',[-17,-5,12].map(u=>({c:26+u,w:5.4,y1:5})),y);
      for(const u of [-17,-5,12])arch(w,X+u,y,rim,5.4,5);
      for(const s of [-1,1])for(const u of [7,21])for(const t of [-1,1])pier(w,X+s*u,y,z+t*4.3,12,.82);
      box(0,y+12,z,28,.5,14,'rock');effigy(w,X+2,y,z-3,2,true);
      box(2,y,z,6,1.15,1.9,'cityTile');breach(w,X-13,y,z,4);
      for(const s of [-1,1])brazier(w,X+5*s,y,z+1,32);
    }
  }
}
