// Three consecutive parcels, west to east. Never construct a disconnected match.
export const layout={
  bounds:{x0:-400,x1:400,z0:-200,z1:200},
  regions:{old:{x0:-300,x1:-140,z0:-80,z1:80},newtown:{x0:-140,x1:20,z0:-80,z1:80},
    core:{x0:20,x1:320,z0:-150,z1:150}}
};
export const areas=[[7,'全城'],[1,'老城巷'],[2,'新幢'],[4,'主城区 · 300 × 300 m'],[3,'老城巷 + 新幢'],[6,'新幢 + 主城区']];
export function regionsFor(mask=7){
  if(!areas.some(a=>a[0]===mask))throw new RangeError('请选择相连的区域');
  return Object.keys(layout.regions).filter((_,i)=>mask&(1<<i));
}
export function districtAt(x,z,mask=7){
  if(z>=-80&&z<80){
    if(x>=-300&&x< -140&&(mask&1))return 'old';
    if(x>=-140&&x<20&&(mask&2))return 'newtown';
  }
  return (mask&4)&&x>=20&&x<320&&z>=-150&&z<150?'core':null;
}
export const playableAt=(x,z)=>!!districtAt(x,z);
export function perimeter(w){
  const seal=(a,b,c,d)=>w.collider(a,-1,b,c,190,d);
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
  const ids=w.regions,rects=ids.map(k=>layout.regions[k]),first=rects[0],last=rects.at(-1);
  seal(-401,-401,first.x0,401);seal(last.x1,-401,401,401);
  edge(first.x0,0,2*first.z1,true);edge(last.x1,0,2*last.z1,true);
  for(const {x0,x1,z1} of rects){
    seal(x0,-401,x1,-z1);seal(x0,z1,x1,401);
    for(const s of [-1,1])edge((x0+x1)/2,z1*s,x1-x0,false);
  }
  if(ids.includes('newtown')&&ids.includes('core'))for(const s of [-1,1])edge(20,s*115,70,true);
}
