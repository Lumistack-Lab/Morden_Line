// Transient spectator LOD. Only a quantized, joint-local surface and RGB565
// colours cross the wire. No asset URLs, textures, scripts or loadout metadata.
import * as T from 'three';
const joints=p=>[p.hips,p.torso,p.neck,...[p.legL,p.legR].flatMap(l=>[l.leg,l.knee,l.foot]),...p.arms.flatMap(a=>[a.upper,a.lower,a.hand])];
const limit=45000;
export function visitorSurface(p,blade){
  const bones=joints(p),sources=[];
  p.root.updateMatrixWorld(true);
  function walk(o,b){
    if(!o.visible||o===p.gun||o===blade)return;
    if(bones.includes(o))b=bones.indexOf(o);
    if(o.isMesh&&o.geometry.attributes.position&&o.material.color){
      const c=o.material.color.getHex(),rgb=((c>>8)&0xf800)|((c>>5)&0x7e0)|((c>>3)&31);
      const m=bones[b].matrixWorld.clone().invert().multiply(o.matrixWorld);
      const {index,attributes:{position:a}}=o.geometry,v=new T.Vector3(),xyz=[];
      for(let i=0;i<a.count;i++)xyz.push(...v.fromBufferAttribute(a,i).applyMatrix4(m).toArray());
      sources.push({b,rgb,xyz,index:index?.array});
    }
    for(const child of o.children)walk(child,b);
  }
  // A one-piece outfit can be attached to the root instead of the neck/torso.
  // Walk its children even when the local first-person avatar is hidden.
  for(const child of p.root.children)walk(child,0);
  for(const mm of [5,9,14,20,28,40,60]){
    const words=[mm];
    for(let b=0;b<bones.length;b++){
      const unique=new Map(),verts=[],faces=[],seen=new Set();
      for(const s of sources)if(s.b===b){
        const ids=[];
        for(let j=0;j<s.xyz.length;j+=3){
          const xyz=s.xyz.slice(j,j+3).map(x=>Math.round(x*1000/mm));
          const key=xyz.join(',')+':'+s.rgb;
          if(!unique.has(key)){unique.set(key,unique.size);verts.push(...xyz,s.rgb);}
          ids.push(unique.get(key));
        }
        const f=s.index||ids;
        for(let j=0;j+2<f.length;j+=3){
          const a=s.index?ids[f[j]]:f[j],c=s.index?ids[f[j+1]]:f[j+1],d=s.index?ids[f[j+2]]:f[j+2];
          if(a===c||c===d||a===d)continue;
          const k=[a,c,d].sort((x,y)=>x-y).join(':');
          if(!seen.has(k)){seen.add(k);faces.push(a,c,d);}
        }
      }
      if(faces.length){words.push(b,unique.size,faces.length);for(const n of verts)words.push(n);for(const n of faces)words.push(n);}
    }
    if(words.length*2<=limit)return btoa(String.fromCharCode(...new Uint8Array(new Uint16Array(words).buffer)));
  }
  return null;
}
export function fitVisitor(p,message){
  if(typeof message!=='string'||!message.length||message.length>limit*4/3)return false;
  let raw;try{raw=atob(message);}catch{return false;}
  if(raw.length%2)return false;
  const words=new Uint16Array(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer),bones=joints(p),parts=new Map();
  const mm=words[0];if(!(mm>=5&&mm<=60))return false;
  let i=1;
  while(i<words.length){
    const b=words[i++],nv=words[i++],nf=words[i++];
    if(!bones[b]||parts.has(b)||!nv||!nf||nf%3||i+4*nv+nf>words.length)return false;
    const pos=[],colors=[];
    for(let j=0;j<nv;j++){
      for(let axis=0;axis<3;axis++){
        const x=(words[i++]<<16>>16)*mm*.001;
        if(Math.abs(x)>1.6)return false;
        pos.push(x);
      }
      const rgb=words[i++];colors.push((rgb>>11)/31,((rgb>>5)&63)/63,(rgb&31)/31);
    }
    const faces=words.slice(i,i+nf);i+=nf;if(faces.some(idx=>idx>=nv))return false;
    parts.set(b,{pos,colors,faces});
  }
  // Combined head/body shells need not expose a separate neck mesh. Check
  // the rendered silhouette in rig coordinates rather than requiring split joints.
  if(!parts.has(0)&&!parts.has(1)&&!parts.has(2))return false;
  p.root.updateMatrixWorld(true);
  const inverse=p.root.matrixWorld.clone().invert(),v=new T.Vector3(),bounds=new T.Box3();
  for(const [b,{pos,faces}] of parts){
    const m=inverse.clone().multiply(bones[b].matrixWorld);
    for(const index of faces)bounds.expandByPoint(v.fromArray(pos,index*3).applyMatrix4(m));
  }
  const size=bounds.getSize(v);
  if(size.y<.85||size.x<.18||size.z<.1||size.y>3||size.x>3||size.z>3)return false;
  function hide(o){if(o===p.gun)return;if(o.isMesh)o.visible=false;for(const child of o.children)hide(child);}
  hide(p.hips);
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.74});
  p.costume.owned.push(mat);
  for(const [b,{pos,colors,faces}] of parts){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors.map(T.ColorManagement.enabled?x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4:x=>x),3));
    geo.setIndex(new T.BufferAttribute(faces,1));geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,mat);mesh.castShadow=mesh.receiveShadow=true;bones[b].add(mesh);
  }
  return true;
}
