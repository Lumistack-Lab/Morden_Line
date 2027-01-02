// One drainage basin. World metres; the northern plateau is cut for a cellar
// and a headwater channel, the lower valley is an indexed triangular heightfield.
import * as T from 'three';
const {clamp,smoothstep:smooth,lerp}=T.MathUtils;
export const rim=-36,peak=39,axis=-110,centre=-12,bridgeZ=32,throat=-65;
export const levels=Array.from({length:6},(_,i)=>6+i*6.6);
export const towers=[[-29,75],[-19,-6],[16,39],[61,60],[93,86]];
export const inTemple=(x,z)=>Math.abs(x-axis)<=23.5&&Math.abs(z-centre)<=24;
export const stream=z=>throat+Math.sin((z-46)*.073)*4.7*smooth(z,47,83)+Math.sin(.13*z)*1.1*smooth(z,9,-10);
export const width=z=>12+4.6*(1-smooth(z,-25,-6))+1.24*Math.sin(.123*z)*smooth(Math.abs(z-bridgeZ),9,32)+3*smooth(z,94,127);
export const bank=(x,z)=>Math.abs(x-stream(z))-width(z);
export const riverY=z=>4.96-2.85*smooth(z,48,134);
export const springX=z=>throat+3.4*Math.sin((z-rim)*.086)*smooth(rim-z,9,53);
export const springY=z=>38.86+.61*smooth(rim-z,0,75)+31*smooth(rim-z,76,120);
export const trail=(x,z)=>Math.min(Math.abs(x-23-13*Math.sin(.071*z)),Math.abs(z-78-6*Math.sin(x*.08)),Math.abs(z-bridgeZ-4*Math.sin((x+40)*.09)),Math.abs(x+29-5*Math.sin(z*.1)));
export const pools=[[-107,118,20,10],[-27,111,13,7],[13,118,22,10],[63,109,12,6],[100,124,25,9],[48,133,13,7]];
export const bogY=2.12;
export function marsh(x,z){
  if(z<97)return 2;
  let k=2;
  for(const [a,b,u,v] of pools)k=Math.min(k,Math.hypot((x-a)/u,(z-b)/v));
  return k+.062*Math.sin(x*.57+z*.8)+.083*Math.sin(.39*z-.2*x)+.047*Math.sin(x*.99-z*.3);
}
export function undergrowth(x,z){
  if(z<rim||x<stream(z))return 0;
  return smooth(z,-19,6)*(1-smooth(z,87,106))*(1-smooth(x,35,54)*(1-smooth(z,17,36)))*smooth(bank(x,z),1,10);
}
export function fallsDistance(p){return Math.hypot(Math.max(0,Math.abs(p.x-throat)-5),p.z-rim-2,p.y-clamp(p.y,5,39));}
function grade(x,z){
  const b=bank(x,z),v=riverY(z),m=marsh(x,z);
  const noise=Math.sin(.085*x+.09*z)*.72+.46*Math.sin(.16*z-.06*x)+.22*Math.sin(.21*z+.32*x);
  // The rendered bed is also the walkable floor. No invisible water lid.
  // Keep headroom below the bridge deck, with gradual entry from either end.
  const arch=(1-smooth(Math.abs(z-bridgeZ),5.3,10))*(1-smooth(b,-2,0));
  const bed=v-.96+.96*smooth(b,-5,0)+1.04*smooth(b,0,4)-.9*arch;
  let base=lerp(6,9.8,(1-smooth(z,-30,23))*smooth(x,-49,1));
  base+=noise*smooth(x,-83,-43)*(1-smooth(z,88,110));
  base=lerp(base,10.1,smooth(x,35,51)*(1-smooth(z,16,29)));
  base=lerp(base,6,(1-smooth(Math.abs(z-bridgeZ),7,15))*(1-smooth(Math.abs(x-throat),22,34)));
  base=lerp(base,bogY+.56+.1*noise,smooth(z,66,102));
  base=lerp(bogY-.72+.72*smooth(m,.16,1),base,smooth(m,1,1.42));
  // Cut a shallow foundation pocket below the flagstones. The former
  // flat terrain at exactly y=6 competed with the entire ground floor.
  const apron=Math.max(Math.abs(x-axis)-23,Math.abs(z-centre)-24);
  return lerp(5.84,lerp(bed,base,smooth(b,3.7,13)),smooth(apron,0,1));
}
// The upper bed is a separate patch, avoiding a sloping triangle up the cliff.
export const headBed=(x,z)=>springY(z)-.57+.57*smooth(Math.abs(x-springX(z)),2.5,5.2)+.85*smooth(Math.abs(x-springX(z)),5.2,8.7);
export const headLeft=-78,headRight=-52;
export function terrain(w){
  const h=w.half+8,n=h*2+1,rows=h-rim+1,H=new Float32Array(n*rows);
  function patch(x0,x1,z0,z1,height,mat){
    const g=new T.PlaneGeometry(x1-x0,z1-z0,x1-x0,z1-z0);g.rotateX(-Math.PI/2);g.translate((x1+x0)/2,0,(z1+z0)/2);
    const p=g.attributes.position,uv=g.attributes.uv,shade=new T.Color(),tint=[];
    for(let i=0;i<p.count;i++){
      const x=Math.round(p.getX(i)),z=Math.round(p.getZ(i)),b=bank(x,z),m=marsh(x,z);
      p.setY(i,height(x,z));uv.setXY(i,x/4,z/4);
      shade.set(b<1||m<1?0x898b78:z>100?0xc6b795:trail(x,z)<1.75?0xe7ceae:0xbdc4a8);
      shade.multiplyScalar((1-.04*undergrowth(x,z))*(.92+.08*Math.sin(2*x+z)));tint.push(...shade.toArray());
    }
    g.setAttribute('color',new T.Float32BufferAttribute(tint,3));g.computeVertexNormals();
    const m=w.surfaceMat(mat).clone();m.vertexColors=true;w.ownedArt.push(m);
    const o=w.mesh(g,m,0,0,0,{cast:false});o.userData.keep=true;return o;
  }
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++)H[i+j*n]=grade(i-h,j+rim);
  const lower=(x,z)=>H[x+h+(z-rim)*n];
  const ground=patch(-h,h,rim,h,lower,'mireSoil');
  patch(headLeft,headRight,-h,rim,headBed,'strata');
  function sample(x,z){
    const head=z<rim;if(head&&(x<headLeft||x>headRight))return 0;
    const u=clamp(x,head?headLeft:-h,(head?headRight:h)-.00001),v=clamp(z,head?-h:rim,(head?rim:h)-.00001);
    const a=Math.floor(u),b=Math.floor(v),f=u-a,k=v-b,get=head?headBed:lower;
    return f+k<=1?get(a,b)*(1-f-k)+get(a+1,b)*f+get(a,b+1)*k:get(a+1,b+1)*(f+k-1)+get(a+1,b)*(1-k)+get(a,b+1)*(1-f);
  }
  // Traverse cell faces and triangle diagonals. Split the intervals at the lip.
  function cast(o,d,max){
    if(Math.min(o.y,o.y+max*d.y)>73)return Infinity;
    const edge=(p,v)=>Math.abs(v)<1e-9?Infinity:((v>0?Math.floor(p+1e-6)+1:Math.ceil(p-1e-6)-1)-p)/v;
    let t=0;
    while(t<max){
      const x=o.x+t*d.x,z=o.z+t*d.z;
      const end=Math.min(max,t+Math.min(edge(x,d.x),edge(z,d.z),edge(x+z,d.x+d.z)));
      if(end<=t)break;
      const mid=(end+t)/2,upper=o.z+mid*d.z<rim;
      if(upper?Math.abs(o.x+mid*d.x-throat)<=13:Math.min(o.y+t*d.y,o.y+end*d.y)<12){
        const gap=s=>o.y+s*d.y-sample(o.x+s*d.x,upper?Math.min(rim-1e-6,o.z+s*d.z):Math.max(rim,o.z+s*d.z));
        const a=gap(t),b=gap(end);
        if(a<-.001)return t;
        if(b<=0&&a>=0&&b<a)return t+(end-t)*a/(a-b);
      }
      t=end;
    }
    return Infinity;
  }
  const land=w.land={ground,sample,cast,box:{mat:'dirt',ground:true},normal(x,z){return new T.Vector3(sample(x-.03,z)-sample(x+.03,z),.06,sample(x,z-.03)-sample(x,z+.03)).normalize();}};
  land.inForest=p=>undergrowth(p.x,p.z)>.47&&p.y<sample(p.x,p.z)+13;
  land.waterAt=({x,y,z})=>{
    const head=z<rim,river=!head&&bank(x,z)<.6;
    if(head?x<headLeft||x>headRight:!river&&z<97)return null;
    const top=head?springY(z):river?riverY(z):bogY,bottom=sample(x,z);
    if(top<=bottom+.009||y>top+.015||y<bottom-.36)return null;
    return {kind:head?'stream':river?'river':'bog',top,bottom,depth:Math.max(0,top-Math.max(y,bottom))};
  };
  land.deep=(x,y,z)=>z>=rim&&bank(x,z)<-1.8&&y<riverY(z)+.1;
  land.wetContact=a=>{
    const p=a.pos,wet=land.waterAt(p);
    if(!!wet!==!!a.inWater)land.ripple?.(p,.23);
    a.inWater=!!wet;a.waterDepth=wet?.depth??0;
  };
  land.resistance=(a,dt)=>{
    const p=a.pos,wet=land.waterAt(p),mud=p.z>=99&&p.y<=sample(p.x,p.z)+.1;
    const k=wet?.kind==='river'?lerp(.87,.46,smooth(wet.depth,.02,.96)):
      wet?lerp(.86,.655,smooth(wet.depth,.04,.72)):mud?.90:1;
    return a.traction=T.MathUtils.damp(a.traction??1,k,k<1?14:9,dt);
  };
  return sample;
}
