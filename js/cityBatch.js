import {viewPanels} from './panels.js';
import {updateCrowd} from './crowd.js';
import * as T from 'three';

// A matrix per box, not 36 copies of its position, normal and UV. The grid is
// unbounded: numeric keys for the former four columns aliased distant streets.
const transform=new T.Matrix4();
export function cityBox(world,m,x,y,z,w,h,d,scale,worldUV,trim,angle=0,facade=null,inside=false){
  const pages=world.cityPages??=new Map();
  const cell=(inside?'i':'')+Math.floor(x/16)+','+Math.floor(y/9)+','+Math.floor(z/16),key=cell+':'+m.id;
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
    diffuseColor.rgb=mix(diffuseColor.rgb,vFacade.rgb*vec3(.12,.19,.32),vFacade.a);
    #ifdef STANDARD
      totalEmissiveRadiance*=1.-vFacade.a;
    #endif
    #include <map_fragment>`);
}
function material(w,source,tier){
  const key=source.id+':'+tier, bank=w.cityMaterials??=new Map();
  if(bank.has(key))return bank.get(key);
  const simple=source.isMeshStandardMaterial&&!source.transparent&&!source.emissive.getHex()&&!source.alphaTest;
  const flat=tier==='flat'&&source.isMeshStandardMaterial&&!source.transparent&&!source.alphaTest&&(simple||source.emissiveMap===source.map&&source.map);
  const m=flat?new T.MeshBasicMaterial({map:source.map,color:source.color}):
    simple&&tier==='diffuse'?new T.MeshLambertMaterial({map:source.map,color:source.color}):source.clone();
  if(flat)m.color.multiply(new T.Color(.45,.53,.68));
  const walls=source.userData.paintInside;
  m.onBeforeCompile=(shader,r)=>{cityUV(shader);if(walls)facadeFinish(shader);if(tier==='pbr')source.onBeforeCompile(shader,r);};
  m.customProgramCacheKey=()=>`cityUV/${tier}/${walls?1:0}/${source.customProgramCacheKey()}`;
  w.ownedArt.push(m);bank.set(key,m);return m;
}
// Keep one immutable source per spatial cell. Only upload changed runs;
// moving the camera no longer submits every floor in a 72 m square.
const frustum=new T.Frustum(),clip=new T.Matrix4(),sphere=new T.Sphere();
export function cityTier(world,tier){
  world.citySurfaceTier=tier;world.resident=null;
  for(const page of world.cityMeshes||[]){
    page.mesh.material=material(world,page.m,tier);
    page.last=null;
  }
}
function stream(page,all){
  const {mesh,parts}=page;
  let n=0,first=-1;
  for(const part of parts){
    const len=part.cell.show?(all?part.n:part.solid):0;
    if(!len)continue;
    if(part.at!==n||part.sent!==len||!page.last){
      if(first<0)first=n;
      part.at=n;part.sent=len;
      for(const a of page.buffers){
        const start=part.base*a.size;
        a.target.array.set(a.src.subarray(start,start+len*a.size),n*a.size);
      }
    }
    n+=len;
  }
  // A disappearing run invalidates its old slot even if it later comes back there.
  for(const p of parts)if(!p.cell.show||(!all&&!p.solid))p.at=-1;
  if(first>=0)for(const {target,size} of page.buffers){
    target.clearUpdateRanges();target.addUpdateRange(first*size,(n-first)*size);target.needsUpdate=true;
  }
  page.last=true;mesh.count=n;mesh.visible=n>0;
}
export function viewCity(world,camera,q){
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  if(!world?.cityCells)return;
  const eye=camera.position,shadow=q.id==='lite'?0:q.span+6;
  const range=2.4/(world.scene.fog?.density||.0084);
  const record=world.resident??={eye:new T.Vector3(),rotation:new T.Quaternion()};
  if(record.q===q&&record.fov===camera.fov&&record.aspect===camera.aspect&&
     record.eye.distanceToSquared(eye)<1.5&&record.rotation.angleTo(camera.quaternion)<.044)return;
  record.q=q;record.fov=camera.fov;record.aspect=camera.aspect;
  record.eye.copy(eye);record.rotation.copy(camera.quaternion);
  // Pad the side planes for camera motion inside one residency interval.
  const expanded=record.expanded??=new T.Frustum();
  const projection=clip.copy(camera.projectionMatrix);
  for(const i of [0,5]){
    const f=projection.elements[i];projection.elements[i]=1/Math.tan(Math.atan(1/f)+.048);
  }
  expanded.setFromProjectionMatrix(projection.multiply(camera.matrixWorldInverse));
  for(const plane of expanded.planes)plane.constant+=1.35;
  // Scope zoom increases the draw distance. Do not alter physical cover.
  const interior=(q.id==='lite'?55:q.id==='medium'?92:q.id==='high'?153:range)*Math.max(1,camera.projectionMatrix.elements[5]*.73);
  viewPanels(world,expanded,eye,interior,range);
  let changed=false;
  for(const cell of world.cityCells){
    const d=cell.box.distanceToPoint(eye);
    const limit=cell.inside?Math.min(range,interior):range;
    const show=d<shadow||(d<limit&&expanded.intersectsBox(cell.box));
    if(show!==cell.show){cell.show=show;changed=true;}
  }
  for(const page of world.cityMeshes)if(changed||!page.last)stream(page,world.citySurfaceTier==='pbr');
}
export function viewActors(game){
  const {camera,world,bots,quality:q}=game;
  if(!world||!camera||!bots)return;
  viewCity(world,camera,q);
  const shadows=q.id==='lite'?0:q.span+6;
  for(const b of bots){
    const root=b.model?.root;if(!root)continue;
    const d=camera.position.distanceTo(b.pos);
    sphere.center.copy(b.pos);sphere.center.y+=.95;sphere.radius=2.5;
    const draw=d<shadows||frustum.intersectsSphere(sphere);
    b._offScreen=!draw;
    if(draw&&root.userData.culled){b.poseTime=.13;root.visible=true;delete root.userData.culled;}
    if(!draw&&root.visible){root.visible=false;root.userData.culled=true;}
  }
  updateCrowd(game);
}
export function flushCity(world){
  if(!world.cityPages)return;
  const cells=new Map(),packs=new Map();
  const corner=new T.Vector3();
  for(const p of world.cityPages.values()){
    let cell=cells.get(p.cell);
    if(!cell)cells.set(p.cell,cell={box:new T.Box3(),show:true,inside:p.cell[0]==='i'});
    const key=p.m.id;
    let group=packs.get(key);
    if(!group)packs.set(key,group={m:p.m,count:0,solid:0,parts:[]});
    const solid=p.solid.length/8,n=solid+p.detail.length/8;
    group.parts.push({p,cell,solid,n,base:group.count,at:-1});group.count+=n;group.solid+=solid;
  }
  world.cityCells=Array.from(cells.values());world.cityMeshes=[];
  for(const pack of packs.values()){
    const {count,m,parts}=pack,g=new T.BoxGeometry();
    const mesh=pack.mesh=new T.InstancedMesh(g,material(world,m,'pbr'),count);
    const buffers=pack.buffers=[];
    function buffer(target,size){
      const src=new Float32Array(count*size);target.setUsage(T.DynamicDrawUsage);
      buffers.push({src,size,target});return src;
    }
    const matrices=buffer(mesh.instanceMatrix,16);
    const attribute=(key,size)=>{
      const attr=new T.InstancedBufferAttribute(new Float32Array(count*size),size);
      g.setAttribute(key,attr);return buffer(attr,size);
    };
    const scales=attribute('boxScale',1),colors=m.userData.paintInside?attribute('facade',4):null;
    for(const part of parts){
      const {solid,detail,faces}=part.p;delete part.p;
      let j=part.base;
      if(faces&&colors)for(let i=0;i<faces.length;i+=3){
        const a=(j+faces[i])*4;faces[i+2].toArray(colors,a);colors[a+3]=faces[i+1];
      }
      for(const data of [solid,detail])for(let i=0;i<data.length;i+=8){
        const x=data[i],y=data[i+1],z=data[i+2],w=data[i+3],h=data[i+4],d=data[i+5],c=Math.cos(data[i+6]),s=Math.sin(data[i+6]);
        transform.set(c*w,0,s*d,x,0,h,0,y,-s*w,0,c*d,z,0,0,0,1).toArray(matrices,j*16);
        const ex=(Math.abs(c*w)+Math.abs(s*d))*.5,ez=(Math.abs(s*w)+Math.abs(c*d))*.5;
        part.cell.box.expandByPoint(corner.set(x-ex,y-h*.5,z-ez)).expandByPoint(corner.set(x+ex,y+h*.5,z+ez));
        scales[j++]=data[i+7];
      }
    }
    mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;
    mesh.matrixWorldAutoUpdate=false;mesh.userData.cityCell=true;
    world.cityMeshes.push(pack);world.root.add(mesh);world.ownedArt.push(mesh);stream(pack,true);
  }
  world.cityPages.clear();
}
