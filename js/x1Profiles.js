import * as T from 'three';
// Closed lofts. Each station is [z, bottom, top, half width]. The caps share
// the same rim as the walls. Duplicate vertices only for the shading seams.
const cache=new Map();
export function loft(stations,roundness,low){
  const key=JSON.stringify([stations,roundness,low]);
  if(cache.has(key))return cache.get(key);
  const verts=[],uv=[],indices=[],n=low?8:16;
  const pow=x=>Math.sign(x)*Math.pow(Math.abs(x)<1e-9?0:Math.abs(x),roundness);
  for(const [z,b,t,w] of stations){
    const start=verts.length/3;
    for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n,x=w*pow(Math.cos(a)),y=(t+b+(t-b)*pow(Math.sin(a)))/2;
      verts.push(x,y,z);uv.push(z*4,(x+y)*4);
      if(start){const p=start+i,q=start+(i+1)%n;indices.push(p-n,q-n,p,p,q-n,q);}
    }
  }
  const last=verts.length/3-n;
  for(let i=1;i<n-1;i++)indices.push(0,i+1,i,last,last+i,last+i+1);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  cache.set(key,g);return g;
}
export function receiver(id,m,h){
  const z=.07-m.recv,t=.03+h/2;
  const classic=['m870','m590','m24','sks','m14','b1301','thompson'].includes(id);
  const bottom=m.bullpup?-.028:classic?-.017:id==='vector'?-.074:-.033;
  const well=m.mag==='pistol_long'?.6:m.bullpup?.74:classic?.42:.54;
  return [[z-.004,.003,t-.006,.024],[z+.008,-.004,t,.026],
    [z+m.recv*.12,-.006,t,.026],[z+m.recv*.22,bottom+.003,t,.026],
    [z+m.recv*well,bottom,t,.026],[z+m.recv*(well+.07),-.015,t,.026],
    [.045,-.015,t,.026],[.068,-.01,t-.002,.025],[.074,.003,t-.008,.021]];
}
export function arcOutline(length,depth,angle,low){
  const points=[],n=low?6:16,r=length/angle;
  for(const side of [-1,1])for(let i=0;i<=n;i++){
    const a=angle*(side<0?i:n-i)/n,local=r+side*depth/2;
    points.push([local*Math.cos(a)-r,.012-local*Math.sin(a)]);
  }
  return points;
}
