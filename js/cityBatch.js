import * as T from 'three';

// Bake axis-aligned city boxes straight into non-indexed material pages. No per-box
// BufferGeometry, matrix clone or second merge. Cells still use normal frustum and shadow tests.
const unit=new T.BoxGeometry().toNonIndexed().attributes;
const P=unit.position.array,N=unit.normal.array,U=unit.uv.array;
const PAGE=192;
function emit(stream,x,y,z,w,h,d,scale,worldUV){
  const slot=stream.count++%PAGE;
  if(!slot)stream.pages.push({p:new Float32Array(PAGE*108),uv:new Float32Array(PAGE*72)});
  const {p,uv}=stream.pages.at(-1);
  for(let k=0,j=0;k<108;k+=3,j+=2){
    const a=slot*108+k,b=slot*72+j;
    const X=x+P[k]*w,Y=y+P[k+1]*h,Z=z+P[k+2]*d;
    p[a]=X;p[a+1]=Y;p[a+2]=Z;
    uv[b]=(worldUV?(N[k]?-N[k]*Z:(N[k+2]||1)*X):U[j]*(N[k]?d:w))/scale;
    uv[b+1]=(worldUV?(N[k+1]?-N[k+1]*Z:Y):U[j+1]*(N[k+1]?d:h))/scale;
  }
}
export function cityBox(world,m,x,y,z,w,h,d,scale,worldUV,trim){
  const groups=world.cityPages??=new Map();
  const cell=Math.floor((x+120)/60)+4*Math.floor((z+120)/60);
  const key=cell+':'+m.id;
  let pair=groups.get(key);
  if(!pair){pair={m,cell,solid:{pages:[],count:0},detail:{pages:[],count:0}};groups.set(key,pair);}
  emit(trim?pair.detail:pair.solid,x,y,z,w,h,d,scale,worldUV);
}
export function flushCity(world){
  if(!world.cityPages)return;
  for(const {m,cell,solid,detail} of world.cityPages.values()){
    const boxes=solid.count+detail.count;
    const p=new Float32Array(boxes*108),uv=new Float32Array(boxes*72),normal=new Float32Array(p.length);
    let i=0;
    for(const stream of [solid,detail]){
      let left=stream.count;
      for(const page of stream.pages){
        const n=Math.min(PAGE,left);p.set(page.p.subarray(0,n*108),i*108);uv.set(page.uv.subarray(0,n*72),i*72);left-=n;i+=n;
      }
      stream.pages.length=0;
    }
    for(let j=0;j<boxes;j++)normal.set(N,j*108);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(normal,3));
    g.setAttribute('uv',new T.BufferAttribute(uv,2));g.computeBoundingSphere();
    const mesh=new T.Mesh(g,m);mesh.castShadow=mesh.receiveShadow=true;
    mesh.userData.cityCell=cell;
    if(detail.count)mesh.userData.trim=[0,boxes*36,detail.count*36];
    world.root.add(mesh);
  }
  world.cityPages.clear();
}
