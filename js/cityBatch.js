import * as T from 'three';

// A matrix per box, not 36 copies of its position, normal and UV. The grid is
// unbounded: numeric keys for the former four columns aliased distant streets.
const transform=new T.Matrix4();
export function cityBox(world,m,x,y,z,w,h,d,scale,worldUV,trim,angle=0,facade=null){
  const pages=world.cityPages??=new Map();
  const cell=Math.floor(x/72)+','+Math.floor(z/72),key=cell+':'+m.id;
  let page=pages.get(key);
  if(!page){page={cell,m,solid:[],detail:[]};pages.set(key,page);}
  if(facade)(page.faces??=[]).push(page.solid.length/8,facade.axis,facade.color);
  (trim?page.detail:page.solid).push(x,y,z,w,h,d,angle,worldUV?scale:-scale);
}

// Project onto the actual face plane. Window cuts share a world origin;
// rotated trim uses local metres and therefore never stretches with yaw.
function cityUV(shader){
  const uv=T.ShaderChunk.uv_vertex.replace(/\b(?:MAP|NORMALMAP|ROUGHNESSMAP|METALNESSMAP|EMISSIVEMAP|ALPHAMAP)_UV\b/g,'boxUV');
  shader.vertexShader='attribute float boxScale;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
    vec3 dim=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vec3 pos=boxScale>0.?(instanceMatrix*vec4(position,1.)).xyz:position*dim;
    vec2 boxUV=vec2(normal.x!=0.?-normal.x*pos.z:(normal.z!=0.?normal.z:1.)*pos.x,
                    normal.y!=0.?-normal.y*pos.z:pos.y)/abs(boxScale);
    ${uv}`);
}
function facadeFinish(shader){
  // Signed 1 = X and 2 = Z. Only the outward face carries façade colour;
  // inner walls, window reveals, stairs and ceilings keep their warm paint.
  shader.vertexShader='attribute vec4 facade; varying vec4 vFacade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float outward=abs(facade.w)>1.5?normal.z:normal.x;
    vFacade=vec4(facade.rgb,step(.5,outward*facade.w));`);
  shader.fragmentShader='varying vec4 vFacade;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    diffuseColor.rgb=mix(diffuseColor.rgb,vFacade.rgb,vFacade.a);
    totalEmissiveRadiance*=1.-vFacade.a;
    #include <map_fragment>`);
}
function material(w,source,tier){
  const key=source.id+':'+tier, bank=w.cityMaterials??=new Map();
  if(bank.has(key))return bank.get(key);
  const simple=source.isMeshStandardMaterial&&!source.transparent&&!source.emissive.getHex()&&!source.alphaTest;
  const m=simple&&tier==='flat'?new T.MeshBasicMaterial({map:source.map,color:source.color}):
    simple&&tier==='diffuse'?new T.MeshLambertMaterial({map:source.map,color:source.color}):source.clone();
  const walls=source.userData.paintInside;
  m.onBeforeCompile=(shader,r)=>{cityUV(shader);if(walls)facadeFinish(shader);if(tier==='pbr')source.onBeforeCompile(shader,r);};
  m.customProgramCacheKey=()=>`cityUV/${tier}/${walls?1:0}/${source.customProgramCacheKey()}`;
  w.ownedArt.push(m);bank.set(key,m);return m;
}
export function cityTier(world,tier){
  for(const page of world.cityMeshes||[]){
    page.mesh.material=material(world,page.m,tier);
    page.mesh.count=tier==='pbr'?page.count:page.solid;
  }
}
export function flushCity(world){
  if(!world.cityPages)return;
  world.cityMeshes=[];
  for(const {cell,m,solid,detail,faces} of world.cityPages.values()){
    const count=(solid.length+detail.length)/8,g=new T.BoxGeometry(),scales=new Float32Array(count);
    const mesh=new T.InstancedMesh(g,material(world,m,'pbr'),count);
    let j=0;
    for(const data of [solid,detail])for(let i=0;i<data.length;i+=8){
      const c=Math.cos(data[i+6]),s=Math.sin(data[i+6]),w=data[i+3],h=data[i+4],d=data[i+5];
      transform.set(c*w,0,s*d,data[i],0,h,0,data[i+1],-s*w,0,c*d,data[i+2],0,0,0,1);
      scales[j]=data[i+7];mesh.setMatrixAt(j++,transform);
    }
    g.setAttribute('boxScale',new T.InstancedBufferAttribute(scales,1));
    if(m.userData.paintInside){
      const attr=new T.InstancedBufferAttribute(new Float32Array(count*4),4);
      if(faces)for(let i=0;i<faces.length;i+=3){const c=faces[i+2];attr.setXYZW(faces[i],c.r,c.g,c.b,faces[i+1]);}
      g.setAttribute('facade',attr);
    }
    mesh.computeBoundingBox();mesh.computeBoundingSphere();mesh.castShadow=mesh.receiveShadow=true;
    mesh.userData.cityCell=cell;
    world.cityMeshes.push({mesh,m,count,solid:solid.length/8});world.root.add(mesh);
    world.ownedArt.push(mesh);
  }
  world.cityPages.clear();
}
