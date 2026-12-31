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
  const pos=new Float32Array(count*3),norm=new Float32Array(count*3),rgb=new Uint8Array(count*3);
  // Same draw call, one mipmapped, low-contrast detail atlas. Keep UV repeats inside a padded tile.
  const detail=typeof document!=='undefined'&&w.surfaces.some(e=>e.original.map?.image?.getContext);
  const uv=detail?new Float32Array(count*2):null,cell=detail?new Float32Array(count*2):null;
  const slots=new Map(),atlas=detail?document.createElement('canvas'):null;
  if(atlas)atlas.width=atlas.height=2048;
  function tile(tex){
    if(!tex?.image?.getContext)return 0;
    if(slots.has(tex))return slots.get(tex);
    if(slots.size>=63)return 0;
    const id=slots.size+1,ctx=atlas.getContext('2d'),x=id%8*256,y=(id>>3)*256;
    slots.set(tex,id);ctx.drawImage(tex.image,x+8,y+8,240,240);
    const a=ctx.getImageData(x+8,y+8,240,240),p=a.data;let avg=0;
    for(let i=0;i<p.length;i+=4)avg+=(p[i]+2*p[i+1]+p[i+2])*.25/57600;
    for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=128+Math.max(-76,Math.min(76,((p[i]+2*p[i+1]+p[i+2])*.25-avg)*1.6));
    ctx.putImageData(a,x+8,y+8);
    for(const d of [-240,240]){ctx.save();ctx.beginPath();ctx.rect(x,y,256,256);ctx.clip();ctx.putImageData(a,x+8+d,y+8,d<0?232:0,0,8,240);ctx.putImageData(a,x+8,y+8+d,0,d<0?232:0,240,8);ctx.restore();}
    return id;
  }
  if(atlas){const ctx=atlas.getContext('2d');ctx.fillStyle='#808080';ctx.fillRect(0,0,2048,2048);}
  let k=0;
  for(const {mesh,original} of w.surfaces) {
    const {position,normal}=mesh.geometry.attributes,base=albedo(original);
    const tileId=detail?tile(original.map):0,coords=mesh.geometry.attributes.uv;
    for(let i=0;i<position.count;i++) {
      pos[3*k]=position.getX(i);pos[3*k+1]=position.getY(i);pos[3*k+2]=position.getZ(i);
      norm[3*k]=normal.getX(i);norm[3*k+1]=normal.getY(i);norm[3*k+2]=normal.getZ(i);
      if(detail&&coords){uv[2*k]=coords.getX(i);uv[2*k+1]=coords.getY(i);cell[2*k]=tileId%8;cell[2*k+1]=tileId>>3;}
      rgb[k*3]=Math.min(255,Math.round(255*base.r));
      rgb[k*3+1]=Math.min(255,Math.round(255*base.g));
      rgb[k*3+2]=Math.min(255,Math.round(255*base.b));
      k++;
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(pos,3));
  geometry.setAttribute('normal',new T.BufferAttribute(norm,3));
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3,true));
  geometry.setDrawRange(0,k);
  // Real hemisphere/sun/nearby-light shading on one merged draw call, instead of
  // a baked MeshBasic colour that broke as soon as lights, shadows or flashes moved.
  // Cheap Phong sheen + detail atlas approximates the PBR tier without extra maps.
  const material=new T.MeshPhongMaterial({vertexColors:true,specular:new T.Color(0x191c22),shininess:24});w.ownedArt.push(material);
  const tex=detail?new T.CanvasTexture(atlas):null;
  if(tex){tex.flipY=false;tex.anisotropy=4;w.ownedArt.push(tex);
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));geometry.setAttribute('tile',new T.BufferAttribute(cell,2));
  }
  material.onBeforeCompile=s=>{
    if(tex){
      s.uniforms.grain={value:tex};
      s.vertexShader='attribute vec2 tile; varying vec4 vLite; varying vec3 vLiteWorld;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vLite=vec4(uv,tile); vLiteWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader='uniform sampler2D grain; varying vec4 vLite; varying vec3 vLiteWorld;\n'+s.fragmentShader
        .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 st=vLite.xy;
        vec2 addr=(vLite.zw*256.+8.+fract(st)*240.)/2048.;
        float tone=textureGrad(grain,addr,dFdx(st)*.1171875,dFdy(st)*.1171875).r;
        diffuseColor.rgb*=1.+(tone-.502)*.91;
        float litePatina=sin(vLiteWorld.x*.19+sin(vLiteWorld.z*.11)*2.1)*sin(vLiteWorld.z*.15+vLiteWorld.y*.09);
        diffuseColor.rgb*=1.+litePatina*.07;`)
        .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        {
          float far=1.-smoothstep(8.,36.,length(vViewPosition));
          vec3 sx=dFdx(vViewPosition), sy=dFdy(vViewPosition);
          vec3 r1=cross(sy,normal), r2=cross(normal,sx);
          float det=dot(sx,r1)+dot(sy,r2);
          vec3 grad=sign(det)*(dFdx(tone)*r1+dFdy(tone)*r2);
          if(far>.001 && abs(det)>1e-12) normal=normalize(abs(det)*normal-.006*far*grad);
        }`);
    }
    // Restore the old baked ambient floor so shadowed undersides and tree
    // canopies stay readable at night on integrated GPUs.
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * .14;\n#include <opaque_fragment>');
  };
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
        s.vertexShader='varying vec3 vDiffuseWorld;\n'+s.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n vDiffuseWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
        s.fragmentShader='varying vec3 vDiffuseWorld;\n'+s.fragmentShader
          .replace('#include <color_fragment>',`
          #include <color_fragment>
          float diffusePatina=sin(vDiffuseWorld.x*.19+sin(vDiffuseWorld.z*.11)*2.1)*sin(vDiffuseWorld.z*.15+vDiffuseWorld.y*.09);
          diffuseColor.rgb*=1.+diffusePatina*.07;`)
          .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * .09;\n#include <opaque_fragment>');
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
