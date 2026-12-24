// Gross cadastral limits. The four 20 m utility shafts are sealed at all heights.
export const layout={
  bounds:{x0:-400,x1:400,z0:-200,z1:200},
  regions:{old:{x0:-380,x1:-220,z0:-80,z1:80},newtown:{x0:-220,x1:20,z0:-80,z1:80},
    core:{x0:20,x1:380,z0:-180,z1:180}}
};
const parcels=Object.entries(layout.regions);
export function districtAt(x,z){
  for(const [id,r] of parcels)if(x>=r.x0&&x<r.x1&&z>=r.z0&&z<r.z1)return id;
  return null;
}
// Combine the outside of the T-shaped city into strips, not a walkable empty field.
export function perimeter(w){
  const seal=(x0,z0,x1,z1)=>w.collider(x0,-1,z0,x1,170,z1);
  seal(-400,-200,-380,200);seal(380,-200,400,200);
  for(const s of [-1,1]){
    const strip=(a,b,d)=>seal(a,s>0?d:-200,b,s>0?200:-d);
    strip(-380,20,80);strip(20,40,160);strip(40,360,180);strip(360,380,160);
    for(const x of [30,370]){
      w.box(x,0,s*170,20,118,20,'cityBlack',{collide:false});
      for(let i=0;i<10;i++)w.box(x,7+11*i,s*170,20.2,.26,20.2,'cityJade',{collide:false});
    }
  }
  // A visible rim, with parallel light strips for airborne players.
  const edge=(x,z,length,along)=>{
    for(const [y,h,d,m] of [[0,2,.48,'darkMetal'],[2,.14,.52,'lampCold'],[2.14,7,.18,'glass']])
      w.box(x,y,z,along?d:length,h,along?length:d,m,{collide:false});
    for(let i=-length/2+2;i<length/2;i+=12){
      const a=along?x:x+i,b=along?z+i:z;
      w.box(a,0,b,.55,11,.55,'steel',{collide:false});
      w.box(a,11,b,.6,1,.6,'tailLamp',{collide:false});
    }
  };
  edge(-380,0,160,true);edge(380,0,320,true);
  for(const s of [-1,1]){edge(-180,80*s,400,false);edge(20,120*s,80,true);edge(200,180*s,320,false);}
}
export function playableAt(x,z){
  const id=districtAt(x,z);
  return !!id && !(id==='core' && (x<40||x>=360) && (z< -160||z>=160));
}
