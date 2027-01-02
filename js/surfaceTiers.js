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
  const pos=new Float32Array(count*3),norm=new Int8Array(count*3),rgb=new Uint8Array(count*3);
  // Same draw call, one mipmapped, low-contrast detail atlas. Keep UV repeats inside a padded tile.
  const detail=typeof document!=='undefined'&&w.surfaces.some(e=>e.original.map?.image?.getContext);
  const uv=detail?new Float32Array(count*2):null,cell=detail?new Uint8Array(count*2):null;
  // One channel is sampled, so store one channel. Reuse one small readback canvas
  // and wrap the gutter in both axes to avoid grey corners in distant mips.
  const slots=new Map(),atlas=detail?new Uint8Array(2048*2048).fill(128):null;
  const tileCanvas=detail?document.createElement('canvas'):null;
  if(tileCanvas)tileCanvas.width=tileCanvas.height=240;
  const ctx=tileCanvas?.getContext('2d',{willReadFrequently:true});
  function tile(tex){
    if(!tex?.image?.getContext)return 0;
    if(slots.has(tex))return slots.get(tex);
    if(slots.size>=63)return 0;
    const id=slots.size+1,x=id%8*256,y=(id>>3)*256;
    slots.set(tex,id);ctx.drawImage(tex.image,0,0,240,240);
    const p=ctx.getImageData(0,0,240,240).data;let avg=0;
    for(let i=0;i<p.length;i+=4)avg+=p[i]+2*p[i+1]+p[i+2];
    avg/=57600;
    for(let v=0;v<256;v++)for(let u=0;u<256;u++){
      const i=((v+232)%240*240+(u+232)%240)*4;
      atlas[(y+v)*2048+x+u]=128+Math.max(-76,Math.min(76,(p[i]+2*p[i+1]+p[i+2]-avg)*.4));
    }
    return id;
  }
  let k=0;
  for(const {mesh,original} of w.surfaces) {
    const {position,normal}=mesh.geometry.attributes,base=albedo(original);
    const tileId=detail?tile(original.map):0,coords=mesh.geometry.attributes.uv;
    for(let i=0;i<position.count;i++) {
      pos[3*k]=position.getX(i);pos[3*k+1]=position.getY(i);pos[3*k+2]=position.getZ(i);
      norm[3*k]=Math.round(normal.getX(i)*127);norm[3*k+1]=Math.round(normal.getY(i)*127);norm[3*k+2]=Math.round(normal.getZ(i)*127);
      if(detail&&coords){uv[2*k]=coords.getX(i);uv[2*k+1]=coords.getY(i);cell[2*k]=tileId%8;cell[2*k+1]=tileId>>3;}
      const px=pos[3*k],py=pos[3*k+1],pz=pos[3*k+2];
      const patina=1+.07*Math.sin(px*.19+Math.sin(pz*.11)*2.1)*Math.sin(pz*.15+py*.09);
      rgb[k*3]=Math.min(255,Math.round(255*base.r*patina));
      rgb[k*3+1]=Math.min(255,Math.round(255*base.g*patina));
      rgb[k*3+2]=Math.min(255,Math.round(255*base.b*patina));
      k++;
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(pos,3));
  geometry.setAttribute('normal',new T.BufferAttribute(norm,3,true));
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3,true));
  geometry.setDrawRange(0,k);
  // Real hemisphere/sun/nearby-light shading on one merged draw call, instead of
  // a baked MeshBasic colour that broke as soon as lights, shadows or flashes moved.
  const material=new T.MeshLambertMaterial({vertexColors:true});w.ownedArt.push(material);
  const tex=detail?new T.DataTexture(atlas,2048,2048,T.RedFormat):null;
  if(tex){
    tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
    tex.needsUpdate=true;tex.anisotropy=4;w.ownedArt.push(tex);
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));geometry.setAttribute('tile',new T.BufferAttribute(cell,2));
  }
  material.onBeforeCompile=s=>{
    if(tex){
      s.uniforms.grain={value:tex};
      s.vertexShader='attribute vec2 tile; varying vec4 vLite;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vLite=vec4(uv,tile);');
      s.fragmentShader='uniform sampler2D grain; varying vec4 vLite;\n'+s.fragmentShader
        .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 st=vLite.xy;
        vec2 addr=(vLite.zw*256.+8.+fract(st)*240.)/2048.;
        float tone=textureGrad(grain,addr,dFdx(st)*(240./2048.),dFdy(st)*(240./2048.)).r;
        diffuseColor.rgb*=1.+(tone-.502)*1.02;`);
    }
    // Restore the old baked ambient floor so shadowed undersides and tree
    // canopies stay readable at night on integrated GPUs.
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * .14;\n#include <opaque_fragment>');
  };
  if(w.land && k>90000){
    // One atlas, shared vertex buffers. Separate index lists and tight bounds let
    // both the view and the shadow camera reject entire outlying buildings.
    const group=new T.Group(),pages=new Map(),v=new T.Vector3();
    for(let i=0;i<k;i+=3){
      const x=(pos[3*i]+pos[3*i+3]+pos[3*i+6])/3,z=(pos[3*i+2]+pos[3*i+5]+pos[3*i+8])/3;
      const key=Math.floor(x/48)+','+Math.floor(z/48);
      let page=pages.get(key);
      if(!page)pages.set(key,page={indices:[],box:new T.Box3()});
      page.indices.push(i,i+1,i+2);
      for(let j=i;j<i+3;j++)page.box.expandByPoint(v.fromArray(pos,j*3));
    }
    for(const {indices,box} of pages.values()){
      const part=new T.BufferGeometry();
      for(const [name,attr] of Object.entries(geometry.attributes))part.setAttribute(name,attr);
      part.setIndex(indices);part.boundingBox=box;part.boundingSphere=box.getBoundingSphere(new T.Sphere());
      const mesh=new T.Mesh(part,material);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
    }
    w.root.add(group);return group;
  }
  const batch=new T.Mesh(geometry,material);batch.castShadow=true;batch.receiveShadow=true;w.root.add(batch);return batch;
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
      entry.diffuse=new T.MeshLambertMaterial({color:m.color,map:m.map,emissive:m.emissive,emissiveMap:m.emissiveMap,emissiveIntensity:m.emissiveIntensity,side:m.side});w.ownedArt.push(entry.diffuse);
      entry.diffuse.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
          'outgoingLight += diffuseColor.rgb * .09;\n#include <opaque_fragment>');
      };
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
