// Architectural details are render-only. No second set of collision, climb or
// bullet surfaces; in particular a broken window never leaves an invisible pane.
import * as T from 'three';

export function reveal(w,horiz,x,z,t,y,left,right,base,head,sill,lintel,wood){
  const mid=(left+right)*.5, span=right-left;
  // Store descriptors, not thousands of scene graph nodes. Instantiate only on PBR tiers.
  (w.reveals??=[]).push({horiz,x,z,t,y,left,right,base,head,sill,lintel,wood,mid,span});
}
export function facadeTier(w,q){
  if(!w.reveals?.length)return;
  if(!w.facadeBatches&&q.surface==='pbr'){
    w.facadeBatches=[];
    const pages=new Map();
    for(const a of w.reveals){
      const {x,z,y,horiz,mid,span,t,left,right,base,head,sill,lintel,wood}=a;
      const station=(x+(horiz?mid:0))/32, cross=(z+(horiz?0:mid))/32;
      const key=Math.floor(station)+'/'+Math.floor(cross);
      const page=pages.get(key)||[[],[]];pages.set(key,page);
      const frame=wood?0x765039:0x54606c, gasket=0x191f25,aluminium=wood?0xae9161:0xa2afb5;
      const put=(u,v,d,s,h,b,color,micro=false)=>page[+micro].push([
        x+(horiz?u:d),y+v+h*.5,z+(horiz?d:u),horiz?s:b,h,horiz?b:s,color]);
      for(const side of [-1,1]){
        const wall=side*t*.5;
        for(const end of [-1,1]){
          const edge=end<0?left:right;
          // Shadow gap, stepped stile, proud cap and two small mounting heads.
          put(edge+end*.048,base,wall+side*.031,.077,head-base,.012,gasket);
          put(edge+end*.05,base,wall+side*.046,.048,head-base,.024,frame);
          put(edge+end*.072,base,wall+side*.06,.006,head-base,.004,aluminium,true);
          for(const v of [base+.12,head-.14])put(edge+end*.05,v,wall+side*.061,.013,.013,.007,aluminium,true);
          if(!sill)for(const v of [.28,head-.41]){
            put(edge+end*.035,v,wall+side*.068,.054,.088,.017,frame,true);
            put(edge+end*.016,v-.01,wall+side*.083,.019,.108,.022,aluminium,true);
          }
        }
        if(lintel){
          put(mid,head+.064,wall+side*.073,span+.21,.037,.061,frame);
          put(mid,head+.049,wall+side*.1,span+.21,.015,.008,gasket,true);
        }
        if(sill){
          put(mid,base-.062,wall+side*.087,span+.25,.052,.045,frame);
          put(mid,base-.079,wall+side*.106,span+.23,.017,.013,gasket,true);
          for(const end of [-1,1])put(mid+end*(span*.5-.106),base-.052,wall+side*.11,.064,.011,.004,gasket,true);
        }
      }
      if(sill)for(const side of [-1,1]){
        put(mid,base-.002,side*.056,span,.022,.019,aluminium);
        put(mid,base-.002,side*.031,span,.025,.008,gasket,true);
      }
    }
    const material=new T.MeshStandardMaterial({metalness:.36,roughness:.47});w.ownedArt.push(material);
    const box=new T.BoxGeometry(),matrix=new T.Matrix4(),tint=new T.Color();
    for(const [main,fine] of pages.values()){
      const batch=new T.InstancedMesh(box,material,main.length+fine.length);
      batch.userData.keep=true;batch.castShadow=false;batch.receiveShadow=true;
      let i=0;
      for(const list of [main,fine])for(const [x,y,z,s,h,d,c] of list){
        batch.setMatrixAt(i,matrix.makeScale(s,h,d).setPosition(x,y,z));batch.setColorAt(i++,tint.setHex(c));
      }
      batch.computeBoundingSphere();w.root.add(batch);w.ownedArt.push(batch);
      w.facadeBatches.push({batch,coarse:main.length,all:i});
    }
  }
  for(const {batch,coarse,all} of w.facadeBatches||[]){
    batch.visible=q.surface==='pbr';batch.count=q.id==='cinema'?all:coarse;
  }
}

// Analytic room behind a solid building's decorative glazing. View-dependent
// interior parallax without more rooms, transparent depth sorting or offscreen passes.
export function interiorGlass(shader){
  shader.vertexShader='varying vec3 vBuilding;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`
    #include <worldpos_vertex>
    vBuilding=(modelMatrix*vec4(transformed,1.)).xyz;`);
  shader.fragmentShader='varying vec3 vBuilding;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    vec3 ray=normalize(vBuilding-cameraPosition);
    float angle=abs(dot(ray,N));
    vec2 xy=vec2(vBuilding.x*N.z-vBuilding.z*N.x,vBuilding.y);
    vec2 st=fract(xy/vec2(1.4,1.6));
    vec2 slope=vec2(ray.x*N.z-ray.z*N.x,ray.y)/max(.19,angle);
    vec2 back=st+slope*.47;
    float blind=smoothstep(.45,.7,fract(back.y*12.));
    float side=smoothstep(.47,.51,max(abs(back.x-.5),abs(back.y-.5)));
    vec2 edge=min(st,1.-st);
    float rim=1.-smoothstep(.011,.024,min(edge.x,edge.y));
    diffuseColor.rgb=mix(vec3(.04,.068,.083)*(.93-.34*blind-.46*side),vec3(.014,.018,.023),rim);
    roughnessFactor=.11+.34*rim+.075*blind;
    metalnessFactor=.32+.32*(1.-angle);
    totalEmissiveRadiance*=.44+.48*blind-.21*side-.18*rim;`);
}
