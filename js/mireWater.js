// Water is lit by the same sky, shadow map and local lights as its banks.
import * as T from 'three';
import {rim,stream,width,pools,fallsDistance,undergrowth,riverY,springX,springY,bogY,throat} from './mireLand.js';
import {drum} from './artCover.js';
export function water(w){
  const {land,game}=w,clock={value:0},rings=Array.from({length:8},()=>new T.Vector4(0,0,-10,0));let cursor=0;
  land.ripple=(p,power)=>rings[cursor++%rings.length].set(p.x,p.z,clock.value,power);
  function sheet(g,kind){
    const bog=kind==='bog',fall=kind==='falls';
    const m=new T.MeshStandardMaterial({color:bog?0x373c25:fall?0x8e9896:0x334447,roughness:bog?.84:fall?.63:.34,envMapIntensity:bog?.14:.53,transparent:true,opacity:bog?.97:.86,side:T.DoubleSide,forceSinglePass:true,depthWrite:false});
    m.customProgramCacheKey=()=>kind;
    m.onBeforeCompile=s=>{
      s.uniforms.clock=clock;s.uniforms.rings={value:rings};
      s.vertexShader='varying vec3 riverPos;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n riverPos=position;`);
      s.fragmentShader='uniform float clock;uniform vec4 rings[8];varying vec3 riverPos;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 p=riverPos;
        float phase=clock*${bog?'.27':fall?'14.':'2.3'};
        vec2 uvFlow=${fall?'vec2(p.x*17.,p.y*1.7+phase)':'vec2(p.x*3.5,p.z*6.-phase*(1.+smoothstep(39.,62.,p.y)))'};
        float wave=sin(uvFlow.x+cos(uvFlow.y))*.6+.4*sin(uvFlow.y*2.3+sin(uvFlow.x*2.));
        float foam=${fall?'smoothstep(.07,1.,wave)+.38':'0.'};
        ${fall?'':`for(int i=0;i<8;i++){
          float a=clock-rings[i].z;
          if(a>=0.&&a<1.3){float d=length(p.xz-rings[i].xy)-a*1.6;
            wave+=exp(-abs(d)*6.)*cos(d*30.)*(1.3-a)*rings[i].w*8.;}
        }
        foam+=max(0.,1.-length((p.xz-vec2(-65.,-33.))*vec2(.12,.24)))*(.76+.31*wave);`}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.61,.56),clamp(foam,0.,1.));
        normal=normalize(normal+mat3(viewMatrix)*vec3(wave,0.,cos(uvFlow.y+wave))*${bog?'.043':'.12'});
      `);
    };
    g.computeVertexNormals();const mesh=w.mesh(g,m,0,0,0,{cast:false});mesh.renderOrder=fall?2:1;mesh.userData.keep=true;w.ownedArt.push(m);
  }
  for(const head of [true,false]){
    const z0=head?-144:rim,n=head?rim-z0:144-rim,g=new T.PlaneGeometry(2,1,16,n).rotateX(-Math.PI/2),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const z=z0+Math.floor(i/17),x=(head?springX:stream)(z)+p.getX(i)*(head?5.7:width(z)+.6);
      p.setXYZ(i,x,(head?springY:riverY)(z),z);
    }
    sheet(g,'river');
  }
  const wall=new T.PlaneGeometry(10.4,1,60,40),v=wall.attributes.position;
  for(let i=0;i<v.count;i++){
    const t=.5-v.getY(i),x=v.getX(i);
    v.setXYZ(i,throat+x*(1+.21*t),springY(rim)-34.5*t*t,rim+t*(2.77+.28*Math.sin(x*5)));
  }
  sheet(wall,'falls');
  for(const [x,z,r] of [[-66,-37,1.05],[-61,-39,1.45],[-70,-33,1.39],[-62,-31,1.05]]){
    const y=z<rim?springY(z):riverY(z);w.mesh(new T.DodecahedronGeometry(r),'strata',x,y,z);drum(w,x,z,y-r,y+r*.8,r*.88,'rock');
  }
  // Stagger exposed boulders, with individual cylinders matching their
  // visible footprint. Keep the bridge approaches and open fords clear.
  land.riverRocks=[];
  for(const [z,offset,r] of [[-21,-6,1.28],[-15,4,.91],[-3,-2,1.16],[9,7,1.24],[16,-6,.94],
    [47,5,1.13],[51,-7,.89],[68,1,1.29],[79,-6,1.08],[86,5,1.3],[105,-4,1.18],[118,7,1.12],[128,-8,1.36]]){
    const x=stream(z)+offset,y=land.sample(x,z);
    w.mesh(new T.DodecahedronGeometry(1,1).scale(r,1.52*r,r),'strata',x,y+.23,z);
    drum(w,x,z,y-.12,y+.23+1.43*r,.89*r,'rock');land.riverRocks.push({x,y,z,r});
  }
  const litter=[],fog=[];
  for(const [x,z,a,b] of pools){
    sheet(new T.PlaneGeometry(a*2.52,b*2.52).rotateX(-Math.PI/2).translate(x,bogY,z),'bog');
    for(let i=0;i<54;i++){
      const u=x+(2*w.rng()-1)*a,v=z+(2*w.rng()-1)*b;
      if(!land.waterAt({x:u,y:land.sample(u,v),z:v}))continue;
      if(i%3===0)fog.push(u,bogY+.31,v);
      for(let j=0;j<11;j++)litter.push([u+w.rng()*.72,bogY+.012+j*.001,v+w.rng()*.72]);
    }
  }
  const leaf=new T.InstancedMesh(new T.CircleGeometry(.073,6).rotateX(-Math.PI/2),w.palette.leaflet,litter.length);
  litter.forEach((a,i)=>leaf.setMatrixAt(i,new T.Matrix4().makeRotationY(i*2.4).scale(new T.Vector3(1,1,.58)).setPosition(...a)));
  leaf.userData.keep=true;w.root.add(leaf);w.ownedArt.push(leaf);
  for(let i=0;i<130;i++)fog.push(throat+12*w.rng()-6,5+w.rng()*1.7,-34+w.rng()*4);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(fog,3));
  const mist=new T.ShaderMaterial({uniforms:{clock},transparent:true,depthWrite:false,vertexShader:`uniform float clock;varying float fade;
    void main(){vec3 p=position;float seed=fract(p.x*72.31);bool spray=p.z<0.;float t=fract(seed+clock*.59);
    p.x+=sin(seed*7.+clock*.29);if(spray){p.y+=t*2.;p.z+=t*2.;}
    vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp((spray?1450.:3900.)/max(1.,-v.z),1.,196.);
    fade=(spray?.23*sin(t*3.14159):.094)*smoothstep(1.,6.,-v.z)*(1.-smoothstep(38.,94.,-v.z));}`,
    fragmentShader:`varying float fade;void main(){vec2 uv=gl_PointCoord-.5;uv.y*=2.;gl_FragColor=vec4(.12,.15,.15,fade*(1.-smoothstep(.03,.5,length(uv))));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`});
  const cloud=new T.Points(g,mist);cloud.renderOrder=3;w.root.add(cloud);w.ownedArt.push(mist);
  const env=w.def.env,audio=game.audio;let next=0;
  const ground=new T.Color(env.ground),bounce=new T.Color(0xd4deeb);
  w.animated.push((t,dt)=>{
    clock.value=t;const p=game.camera.position,k=1-Math.exp(-5*dt);
    const canopy=undergrowth(p.x,p.z)*(1-T.MathUtils.smoothstep(p.y-land.sample(p.x,p.z),7,16));
    if(w.sun){
      // Lift vertical bark and the shaded side of nearby foliage with cool
      // diffuse bounce. Keep the moon, sky and exposed stone terrace unchanged.
      w.hemi.groundColor.copy(ground).lerp(bounce,canopy);
      w.hemi.intensity+=(env.hemi*(1+1.14*canopy)-w.hemi.intensity)*k;
      w.scene.fog.density+=(env.fogDensity+.015*canopy-w.scene.fog.density)*k;
      w.scene.fog.color.set(env.fog).multiplyScalar(1+.34*canopy);
    }
    if(!audio?.ctx||!audio.field?.falls?.length||t<next)return;next=t+.12;
    const source={x:T.MathUtils.clamp(p.x,-70,-60),y:T.MathUtils.clamp(p.y,5,39),z:-33};
    audio.loop('falls','falls',.42/(1+.0021*fallsDistance(p)**2)*(w.lineBlocked(p,source)?.35:1));
    audio.loops.falls?.pan?.pan.setTargetAtTime(audio.spatial(source).pan,audio.ctx.currentTime,.12);
  });
}
