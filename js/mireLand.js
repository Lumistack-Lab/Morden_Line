// World metres, north is -Z. Only the rolling *lower* surface is a height field.
// The summit, cellar and stepped temple are solid masonry with real edges.
import * as T from 'three';
const {clamp,smoothstep:smooth}=T.MathUtils;
export const rim=-36, peak=39, axis=-109;
export const courts=[76,55,34,13,-8,-29];
export const levels=courts.map((_,i)=>6+6.6*i);
export const towers=[[-70,70],[-28,-10],[-12,39],[61,60],[-50,93]];
export const bridges=[15,79];
export const stream=z=>5-47*smooth(z,-31,21)+11*Math.sin((z-18)*.047)*smooth(z,-16,20);
export const width=z=>3.6+10*(1-smooth(z,-34,-7))+Math.sin(.15*z)*.55+6*smooth(z,98,128);
export const bank=(x,z)=>Math.abs(x-stream(z))-width(z);
export const inTemple=(x,z)=>x<-82&&z>=rim&&z<=83;
export const trail=(x,z)=>Math.min(Math.abs(x-23-13*Math.sin(.071*z)),Math.abs(z-78-6*Math.sin(x*.08)),Math.abs(z-13-4*Math.cos(x*.11)),Math.abs(x+69-5*Math.sin(z*.1)));
export const pools=[[-108,119,16,7],[-74,110,9,6],[13,118,22,9],[64,108,6,5],[102,123,20,8],[48,132,10,6]];
export function pool(x,z){
  if(z<97)return false;
  return pools.some(([a,b,u,v])=>((x-a)/u)**2+((z-b)/v)**2<=1);
}
export function undergrowth(x,z){
  if(z<rim||inTemple(x,z))return 0;
  const fringe=smooth(z,-18,8)*(1-smooth(z,90,109));
  return fringe*(1-smooth(x,36,57)*(1-smooth(z,19,35)))*smooth(bank(x,z),-2,6);
}
export function fallsDistance(p){return Math.hypot(Math.max(0,Math.abs(p.x-5)-11),p.z+34,p.y-clamp(p.y,11,39));}
function grade(x,z){
  const s=clamp((136-z)/172,0,1);
  const ripple=(Math.sin(x*.085+z*.09)*.7+.5*Math.sin(.16*z-.06*x)+.21*Math.sin(z*.21+x*.32));
  const base=.52+10.4*s+1.5*Math.sin(Math.PI*s);
  let y=base+ripple*smooth(z,-30,12)*(1-smooth(z,88,108))*smooth(bank(x,z),0,6);
  y-=.23*(1-smooth(bank(x,z),-.6,1.3));
  y=T.MathUtils.lerp(y,10.1,smooth(x,36,52)*(1-smooth(z,16,28)));
  y=T.MathUtils.lerp(y,6,(1-smooth(x,-81,-70))*(1-smooth(z,85,96)));
  return y;
}
// Sample the exact two triangles used for each metre, not a second approximation.
export function terrain(w){
  const h=w.half+8,n=h*2+1,rows=h-rim+1,H=new Float32Array(n*rows);
  const g=new T.PlaneGeometry(2*h,rows-1,n-1,rows-1);g.rotateX(-Math.PI/2);g.translate(0,0,(h+rim)/2);
  const p=g.attributes.position,uv=g.attributes.uv,shade=new T.Color(),tint=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),b=bank(x,z);p.setY(i,H[i]=grade(x,z));uv.setXY(i,x/4,z/4);
    shade.set(b<0||pool(x,z)?0x545861:z>100?0x908580:trail(x,z)<2?0xe7caa2:0x98ab8a);
    shade.multiplyScalar((1-.46*undergrowth(x,z))*(.92+.08*Math.sin(2*x+z)));tint.push(...shade.toArray());
  }
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3));g.computeVertexNormals();
  const m=w.surfaceMat('dirt').clone();m.vertexColors=true;m.roughness=.79;w.ownedArt.push(m);
  const ground=w.mesh(g,m,0,0,0,{cast:false});ground.userData.keep=true;
  function sample(x,z){
    if(z<rim)return 0;
    const u=clamp(x+h,0,n-1.001),v=clamp(z-rim,0,rows-1.001);
    const a=u|0,b=v|0,i=a+b*n,f=u-a,k=v-b;
    return f+k<=1?H[i]*(1-f-k)+H[i+1]*f+H[i+n]*k:H[i+n+1]*(f+k-1)+H[i+1]*(1-k)+H[i+n]*(1-f);
  }
  // Traverse cell faces and triangle diagonals. At each interval the signed
  // distance is linear, including grazing shots running along a ridge.
  function cast(o,d,max){
    if(Math.min(o.y,o.y+max*d.y)>12||Math.max(o.z,o.z+max*d.z)<rim)return Infinity;
    let t=0,end=max;
    if(o.z<rim)t=(rim-o.z)/d.z;
    if(d.z<0)end=Math.min(end,(rim-o.z)/d.z);
    const gap=t=>o.y+t*d.y-sample(o.x+t*d.x,Math.max(rim,o.z+t*d.z));
    const edge=(p,v)=>Math.abs(v)<1e-9?Infinity:((v>0?Math.floor(p+1e-6)+1:Math.ceil(p-1e-6)-1)-p)/v;
    let prev=gap(t);
    if(prev<-.001)return t;
    while(t<end){
      const x=o.x+t*d.x,z=o.z+t*d.z;
      const next=Math.min(end,t+Math.min(edge(x,d.x),edge(z,d.z),edge(x+z,d.x+d.z)));
      const y=gap(next);
      if(y<=0&&prev>=0&&y<prev)return t+(next-t)*prev/(prev-y);
      if(next<=t)break;
      t=next;prev=y;
    }
    return Infinity;
  }
  w.land={sample,cast,box:{mat:'dirt',ground:true},normal(x,z){return new T.Vector3(sample(x-.03,z)-sample(x+.03,z),.06,sample(x,z-.03)-sample(x,z+.03)).normalize();}};
  return sample;
}
