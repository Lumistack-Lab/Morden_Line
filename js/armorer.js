// Close-up geometry. Preserve moving parts and independent sight visibility when batching.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const cache=new WeakMap();
// Rounded stock, milled rails and sight housings: keep the original bounds and
// UV islands. A flat inner grid and a thin shoulder give the edge a moving highlight.
export function milled(geometry){
  if(!geometry.isBoxGeometry && geometry.type!=='BoxGeometry')return geometry;
  if(cache.has(geometry))return cache.get(geometry);
  const {width:w,height:h,depth:d}=geometry.parameters;
  if(Math.min(w,h,d)<.0028||Math.max(w,h,d)<.009)return geometry;
  const r=Math.min(.00155,Math.min(w,h,d)*.19),half=[w*.5,h*.5,d*.5];
  const g=new T.BoxGeometry(w,h,d,3,3,3),{position:p,normal:n,uv}=g.attributes;
  const a=new T.Vector3(),b=new T.Vector3(),v=new T.Vector3();
  for(let i=0;i<p.count;i++){
    a.fromBufferAttribute(p,i);
    for(let j=0;j<3;j++){
      const x=a.getComponent(j),m=half[j],s=Math.sign(x);
      b.setComponent(j,s*(m-r));
      a.setComponent(j,s*(Math.abs(x)>.8*m?m:m-r));
    }
    v.subVectors(a,b).normalize();a.copy(b).addScaledVector(v,r);
    p.setXYZ(i,a.x,a.y,a.z);n.setXYZ(i,v.x,v.y,v.z);
    const face=Math.floor(i/16),u=face<2?-a.z:face===5?-a.x:a.x;
    const t=face===2?-a.z:face===3?a.z:a.y;
    uv.setXY(i,(face===1?-u:u)*6.2+.5,t*6.2+.5);
  }
  cache.set(geometry,g);return g;
}

// Turned grip with actual flutes, not a stack of full discs. Separate end
// lands preserve a sharp lip under grazing light. Axis is the sight axis (+Z).
export function knurl(radius,length,teeth){
  const count=teeth*4,xyz=[],uv=[],idx=[];
  const sections=[[-.5,-.0008,0],[-.43,0,0],[-.36,0,1],[.36,0,1],[.43,0,0],[.5,-.0008,0]];
  for(const [f,delta,groove] of sections){
    const row=xyz.length/3;
    for(let i=0;i<=count;i++){
      const angle=2*Math.PI*i/count,r=radius+delta-groove*[0,.00014,.00078,.00014][i%4];
      xyz.push(Math.cos(angle)*r,Math.sin(angle)*r,f*length);uv.push(i/count,f+.5);
      if(row&&i){const j=row+i,k=j-count-1;idx.push(k-1,k,j,j,j-1,k-1);}
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}

export function finishView(info){
  const root=info.group,keys=['opticParts','offsetParts','ironParts','railParts'];
  const keep=new Set([info.mag,info.lens,info.eyepiece,info.charging,info.rest,info.heel]);
  const groups=new Map();
  for(const mesh of root.children){
    if(!mesh.isMesh||mesh.children.length||keep.has(mesh)||!mesh.visible||mesh.material.transparent)continue;
    const layers=keys.filter(k=>info[k]?.includes(mesh));
    const key=mesh.material.uuid+':'+layers.join(',');
    if(!groups.has(key))groups.set(key,{layers,meshes:[]});
    groups.get(key).meshes.push(mesh);
  }
  const owned=[];
  for(const {layers,meshes} of groups.values()){
    if(meshes.length<2)continue;
    const parts=meshes.map(m=>{
      m.updateMatrix();const source=m.geometry;
      const g=source.index?source.toNonIndexed():source.clone();
      return g.applyMatrix4(m.matrix);
    });
    const geometry=mergeGeometries(parts,false);
    if(!geometry)continue;
    const batch=new T.Mesh(geometry,meshes[0].material);
    batch.name='view '+(layers.join('+')||'body');
    for(const k of layers)info[k]=info[k].filter(o=>!meshes.includes(o)).concat(batch);
    root.remove(...meshes);root.add(batch);owned.push(geometry);
  }
  info.disposeView=()=>{for(const g of owned)g.dispose();};
}
