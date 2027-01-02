import {viewPanels} from './panels.js';
import {updateCrowd} from './crowd.js';
import * as T from 'three';

// A matrix per box, not 36 copies of its position, normal and UV. The grid is
// unbounded: numeric keys for the former four columns aliased distant streets.
const transform=new T.Matrix4();
export function cityBox(world,m,x,y,z,w,h,d,scale,worldUV,trim,angle=0,facade=null,inside=false,cinema=false,finish=false){
  const pages=world.cityPages??=new Map();
  const cell=(cinema?'c':finish?'f':inside?'i':'')+Math.floor(x/16)+','+Math.floor(y/9)+','+Math.floor(z/16),key=cell+':'+m.id;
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
  // Return the outside finish around every cut edge; never tint the interior face.
  shader.vertexShader='attribute vec4 facade; varying vec4 vFacade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float outward=abs(facade.w)>1.5?normal.z:normal.x;
    vFacade=vec4(facade.rgb,step(.5,abs(facade.w))*step(-.01,outward*facade.w));`);
  shader.fragmentShader='varying vec4 vFacade;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    diffuseColor.rgb=mix(diffuseColor.rgb,vFacade.rgb*vec3(.33,.49,.73),vFacade.a);
    #ifdef STANDARD
      totalEmissiveRadiance*=1.-vFacade.a;
    #endif
    #include <map_fragment>`);
}
// Glazed spandrels: a ceramic rib with an inset run of LED tubes. Floor
// phase is in world metres so adjacent wall/window cuts never restart it.
function enamel(shader){
  const varying='varying vec4 vCityBand;\n';
  shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
    vec3 street=(instanceMatrix*vec4(position,1.)).xyz;
    vec2 span=abs(facade.w)>1.5?street.xz:street.zx;
    vCityBand=vec4(span.x,street.y,span.y,step(.5,outward*facade.w));
    #include <project_vertex>`);
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    float row=mod(vCityBand.y,3.3);
    float edge=max(.008,fwidth(vCityBand.y));
    float bay=fract(vCityBand.x*.625);
    float phase=fract(floor(vCityBand.z*2.)*.173+floor(vCityBand.y/9.9)*.23);
    float tint=smoothstep(.39,.61,phase);
    vec3 ink=mix(vec3(.035,.86,2.3),vec3(2.05,.039,.46),tint);
    float cut=smoothstep(.018,.08,min(bay,1.-bay));
    float tubes=1.-smoothstep(.042,.042+edge,abs(row-.47));
    float rib=1.-smoothstep(.15,.15+edge,abs(row-.47));
    float lit=vCityBand.w*(1.-smoothstep(.19,.7,edge));
    diffuseColor.rgb*=1.-.43*rib*lit;
    totalEmissiveRadiance+=ink*lit*(cut*tubes*(.54+phase)+.18*exp(-abs(row-.47)*5.));`);
}
function material(w,source,tier,band=false){
  const key=source.id+':'+tier+':'+band, bank=w.cityMaterials??=new Map();
  if(bank.has(key))return bank.get(key);
  const simple=source.isMeshStandardMaterial&&!source.transparent&&!source.alphaTest;
  const liteTier=(tier==='flat'||tier==='diffuse')&&simple;
  const m=liteTier
    ?new T.MeshLambertMaterial({map:source.map,color:source.color,emissive:source.emissive,emissiveMap:source.emissiveMap,emissiveIntensity:source.emissiveIntensity,side:source.side})
    :source.clone();
  const walls=source.userData.paintInside;
  m.userData.cityBand=band;
  m.onBeforeCompile=(shader,r)=>{
    cityUV(shader);if(walls)facadeFinish(shader);
    if(band)enamel(shader);
    if(tier==='flat'||tier==='diffuse')shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * .09;\n#include <opaque_fragment>');
    if(tier==='pbr')source.onBeforeCompile(shader,r);
  };
  m.customProgramCacheKey=()=>`cityUV/${tier}/${walls?1:0}/${band?1:0}/${source.customProgramCacheKey()}`;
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
    if(!len){part.at=-1;continue;}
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
  if(first>=0)for(const {target,size} of page.buffers){
    target.clearUpdateRanges();target.addUpdateRange(first*size,(n-first)*size);target.needsUpdate=true;
  }
  page.last=true;mesh.count=n;mesh.visible=n>0;
}
export function viewCity(world,camera,q){
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  if(!world?.cityCells)return;
  const eye=camera.position,shadow=q.span+6;
  // Shells remain visible through the fog. Fine fixtures use smaller
  // budgets than the silhouette; zoom restores the longer sight line.
  const density=world.scene.fog?.density||.0084;
  const optic=world.game?.opticPass;
  const zoom=Math.max(1,camera.projectionMatrix.elements[5]*.73,
    optic?.enabled ? .73/Math.tan(optic.zoomCamera.fov*Math.PI/360) : 1);
  const range=2.4/density;
  const record=world.resident??={eye:new T.Vector3(),rotation:new T.Quaternion()};
  if(record.q===q&&record.range===range&&record.zoom===zoom&&record.fov===camera.fov&&record.aspect===camera.aspect&&
     record.eye.distanceToSquared(eye)<1.5&&record.rotation.angleTo(camera.quaternion)<.044)return;
  record.range=range;record.zoom=zoom;record.q=q;record.fov=camera.fov;record.aspect=camera.aspect;
  record.eye.copy(eye);record.rotation.copy(camera.quaternion);
  // Pad the side planes for camera motion inside one residency interval.
  const expanded=record.expanded??=new T.Frustum();
  const projection=clip.copy(camera.projectionMatrix);
  for(const i of [0,5]){
    const f=projection.elements[i];projection.elements[i]=1/Math.tan(Math.atan(1/f)+.048);
  }
  expanded.setFromProjectionMatrix(projection.multiply(camera.matrixWorldInverse));
  for(const plane of expanded.planes)plane.constant+=1.35;
  // Only repaint the modern exterior. Both upper tiers retain the PBR pass.
  for(const page of world.cityMeshes)if(page.m.userData.paintInside){
    const band=q.id==='cinema';
    if(page.mesh.material.userData.cityBand!==band)
      page.mesh.material=material(world,page.m,world.citySurfaceTier||q.surface,band);
  }
  // Scope zoom increases the draw distance. Do not alter physical cover.
  const interior=(q.id==='lite'?48:q.id==='medium'?76:q.id==='high'?105:137)*zoom;
  const trimRange=(q.id==='lite'?42:q.id==='medium'?70:q.id==='high'?105:155)*zoom;
  viewPanels(world,expanded,eye,interior,range);
  let changed=false;
  for(const cell of world.cityCells){
    const d=cell.box.distanceToPoint(eye);
    const limit=cell.inside?Math.min(range,interior):cell.finish?Math.min(range,trimRange):range;
    const show=(!cell.cinema||q.id==='cinema')&&(d<shadow||(d<limit&&expanded.intersectsBox(cell.box)));
    if(show!==cell.show){cell.show=show;changed=true;}
  }
  for(const page of world.cityMeshes)if(changed||!page.last)stream(page,world.citySurfaceTier==='pbr');
}
// Keep the original destructible groups for damage, repair and higher tiers.
// Intact cars share a body; paint stays per instance. Barrel decals use two
// different UV cuts, so never reuse a shell across different label variants.
function buildTraffic(w){
  const groups=new Map();
  for(const p of w.props){
    if(!p.alive||!p.group?.children.length||!['car','truck','barrel'].includes(p.kind))continue;
    const parts=p.group.children;
    if(parts.some(o=>!o.isMesh||!o.material?.color||o.children.length))continue;
    p.group.updateMatrix();p.batched=true;
    const variant=p.kind==='barrel'?Math.abs(Math.floor(p.x+p.z))%2:0;
    parts.forEach((o,i)=>{
      const m=o.material,g=o.geometry;
      const key=[p.kind,variant,i,g.attributes.position.count,g.index?.count,m.map?.id,m.emissive?.getHex(),m.type,m.transparent].join('/');
      let slot=groups.get(key);
      if(!slot){slot={geometry:g,material:m,items:[]};groups.set(key,slot);}
      o.updateMatrix();slot.items.push({p,color:m.color,matrix:new T.Matrix4().multiplyMatrices(p.group.matrix,o.matrix)});
    });
  }
  const batches=[];
  for(const {geometry,material:m,items} of groups.values()){
    const material=m.isMeshStandardMaterial&&!m.transparent&&!m.emissive.getHex()?
      new T.MeshLambertMaterial({map:m.map,side:m.side,alphaTest:m.alphaTest}):m.clone();
    material.color.setHex(0xffffff);
    const mesh=new T.InstancedMesh(geometry,material,items.length);
    mesh.frustumCulled=false;mesh.userData.keep=true;mesh.matrixAutoUpdate=false;
    w.root.add(mesh);w.ownedArt.push(mesh,material);batches.push({mesh,items});
  }
  return batches;
}
function trafficView(w,eye,far,lite){
  if(lite&&w.props?.length&&!w.traffic)w.traffic=buildTraffic(w);
  for(const p of w.props||[]){
    if(!p.group)continue;
    const limit=far+p.r;
    let draw=far===Infinity||(eye.x-p.x)**2+(eye.z-p.z)**2<limit*limit;
    if(draw&&lite&&p.batched){
      sphere.center.set(p.x,1,p.z);sphere.radius=p.r+1.4;
      draw=frustum.intersectsSphere(sphere);
    }
    p.drawBatch=draw&&lite&&p.batched&&p.alive;
    p.group.visible=!!(draw&&!p.drawBatch&&(p.alive||p.kind!=='barrel'));
  }
  for(const {mesh,items} of w.traffic||[]){
    if(!lite){mesh.visible=false;continue;}
    let n=0,changed=false;
    for(const item of items){
      const i=item.p.drawBatch?n++:-1;
      if(i!==item.index&&i>=0){mesh.setMatrixAt(i,item.matrix);mesh.setColorAt(i,item.color);changed=true;}
      item.index=i;
    }
    if(changed){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
    mesh.count=n;mesh.visible=n>0;
  }
}
export function viewActors(game){
  const {camera,world,bots,quality:q}=game;
  if(!world||!camera||!bots)return;
  viewCity(world,camera,q);
  const shadows=q.span+6;
  // Deep fog has less than 1% transmission. Cut complete prop subtrees, not
  // individual parts: collision, fire, repair and scorched car wrecks stay live.
  const density=world.scene?.fog?.density;
  const eye=camera.position,far=density?2.4/density:Infinity;
  trafficView(world,eye,far,q.id==='lite');
  for(const b of bots){
    const root=b.model?.root;if(!root)continue;
    const d=camera.position.distanceTo(b.pos);
    sphere.center.copy(b.pos);sphere.center.y+=.95;sphere.radius=2.5;
    const draw=d<shadows||(d<far+3&&frustum.intersectsSphere(sphere));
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
    if(!cell)cells.set(p.cell,cell={box:new T.Box3(),show:true,inside:p.cell[0]==='i',cinema:p.cell[0]==='c',finish:p.cell[0]==='f'});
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
