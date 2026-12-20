import * as T from 'three';

// Only opaque static batches (already in world coordinates). Keep signs, lights,
// glass, animated props and destructibles on their original rendering paths.
const averages=new WeakMap();
function albedo(m) {
  const base=m.color.clone(), tex=m.map;
  if(!tex?.image?.getContext)return base;
  if(!averages.has(tex)) {
    const cv=document.createElement('canvas');cv.width=cv.height=1;
    const ctx=cv.getContext('2d');ctx.drawImage(tex.image,0,0,1,1);
    const [r,g,b]=ctx.getImageData(0,0,1,1).data;
    averages.set(tex,new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace));
  }
  return base.multiply(averages.get(tex));
}
function flatBatch(w) {
  let count=0;
  for(const {mesh} of w.surfaces) count+=mesh.geometry.attributes.position.count;
  const pos=new Float32Array(count*3),rgb=new Uint8Array(count*3);
  // Same draw call, one mipmapped, low-contrast detail atlas. Keep UV repeats inside a padded tile.
  const detail=typeof document!=='undefined'&&w.surfaces.some(e=>e.original.map?.image?.getContext);
  const uv=detail?new Float32Array(count*2):null,cell=detail?new Float32Array(count*2):null;
  const slots=new Map(),atlas=detail?document.createElement('canvas'):null;
  if(atlas)atlas.width=atlas.height=1024;
  function tile(tex){
    if(!tex?.image?.getContext)return 0;
    if(slots.has(tex))return slots.get(tex);
    if(slots.size>=63)return 0;
    const id=slots.size+1,ctx=atlas.getContext('2d'),x=id%8*128,y=(id>>3)*128;
    slots.set(tex,id);ctx.drawImage(tex.image,x+4,y+4,120,120);
    const a=ctx.getImageData(x+4,y+4,120,120),p=a.data;let avg=0;
    for(let i=0;i<p.length;i+=4)avg+=(p[i]+2*p[i+1]+p[i+2])*.25/14400;
    for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=128+Math.max(-76,Math.min(76,((p[i]+2*p[i+1]+p[i+2])*.25-avg)*1.6));
    ctx.putImageData(a,x+4,y+4);
    for(const d of [-120,120]){ctx.save();ctx.beginPath();ctx.rect(x,y,128,128);ctx.clip();ctx.putImageData(a,x+4+d,y+4,d<0?116:0,0,4,120);ctx.putImageData(a,x+4,y+4+d,0,d<0?116:0,120,4);ctx.restore();}
    return id;
  }
  if(atlas){const ctx=atlas.getContext('2d');ctx.fillStyle='#808080';ctx.fillRect(0,0,1024,1024);}
  const light=new T.Color(), h=w.hemi, sun=w.sun, n=new T.Vector3();let k=0;
  for(const {mesh,original} of w.surfaces) {
    const {position,normal}=mesh.geometry.attributes,base=albedo(original);
    const tileId=detail?tile(original.map):0,coords=mesh.geometry.attributes.uv;
    const [offset,size,trim]=mesh.userData.trim||[0,0,0];
    const stop=offset+size;
    for(let i=0;i<position.count;i++) {
      if(i>=stop-trim && i<stop)continue;
      pos[3*k]=position.getX(i);pos[3*k+1]=position.getY(i);pos[3*k+2]=position.getZ(i);
      if(detail&&coords){uv[2*k]=coords.getX(i);uv[2*k+1]=coords.getY(i);cell[2*k]=tileId%8;cell[2*k+1]=tileId>>3;}
      n.fromBufferAttribute(normal,i);
      light.copy(h.groundColor).lerp(h.color,n.y*.5+.5).multiplyScalar(h.intensity*.42);
      const direct=Math.max(0,n.dot(w.sunDir))*sun.intensity*.31;
      light.r+=sun.color.r*direct;light.g+=sun.color.g*direct;light.b+=sun.color.b*direct;
      light.addScalar(w.ambient?.isAmbientLight ? .19 : .105).multiply(base);
      rgb[k*3]=Math.min(255,Math.round(255*light.r));
      rgb[k*3+1]=Math.min(255,Math.round(255*light.g));
      rgb[k*3+2]=Math.min(255,Math.round(255*light.b));
      k++;
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(pos,3));
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3,true));
  geometry.setDrawRange(0,k);
  const material=new T.MeshBasicMaterial({vertexColors:true});w.ownedArt.push(material);
  if(detail){
    const tex=new T.CanvasTexture(atlas);tex.flipY=false;w.ownedArt.push(tex);
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));geometry.setAttribute('tile',new T.BufferAttribute(cell,2));
    material.onBeforeCompile=s=>{
      s.uniforms.grain={value:tex};
      s.vertexShader='attribute vec2 tile; varying vec4 vLite;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vLite=vec4(uv,tile);');
      s.fragmentShader='uniform sampler2D grain; varying vec4 vLite;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 st=vLite.xy;
        vec2 addr=(vLite.zw*128.+4.+fract(st)*120.)/1024.;
        float tone=textureGrad(grain,addr,dFdx(st)*.1171875,dFdy(st)*.1171875).r;
        diffuseColor.rgb*=1.+(tone-.502)*.91;`);
    };
  }
  const batch=new T.Mesh(geometry,material);w.root.add(batch);return batch;
}
export function surfaceTier(w,tier) {
  if(!w.surfaces) w.surfaces=w.root.children.filter(o=>{
    const m=o.material;
    return o.isMesh && o.visible && !o.userData.keep && !o.geometry.index && o.geometry.attributes.normal &&
      m?.isMeshStandardMaterial && !m.transparent && !m.alphaTest && !m.emissive.getHex() &&
      !m.polygonOffset && !m.vertexColors && m.side===T.FrontSide && (!m.map||m.userData.texScale);
  }).map(mesh=>({mesh,original:mesh.material}));
  if(tier==='flat' && !w.flatBatch && w.surfaces.length)w.flatBatch=flatBatch(w);
  if(w.flatBatch)w.flatBatch.visible=tier==='flat';
  for(const entry of w.surfaces) {
    const {mesh,original:m}=entry;
    if(tier==='diffuse'&&!entry.diffuse) {
      entry.diffuse=new T.MeshLambertMaterial({color:m.color,map:m.map});w.ownedArt.push(entry.diffuse);
    }
    // One non-colliding trim range per material; retain the other props after it.
    const trim=mesh.userData.trim;
    if(trim && tier==='diffuse'&&!entry.reduced){
      const [start,size,count]=trim,stop=start+size;
      const g=mesh.geometry,idx=[];
      for(let i=0;i<g.attributes.position.count;i++)if(i<stop-count||i>=stop)idx.push(i);
      entry.reduced=g.clone();entry.reduced.setIndex(idx);entry.full=g;
      w.ownedArt.push(g,entry.reduced);
    }
    if(entry.reduced)mesh.geometry=tier==='diffuse'?entry.reduced:entry.full;
    mesh.visible=tier!=='flat';mesh.material=tier==='diffuse'?entry.diffuse:m;
  }
}
