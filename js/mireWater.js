// One continuous river strip, a moving veil of water and two small point clouds.
import * as T from 'three';
import {rim,peak,stream,width,pools,fallsDistance,undergrowth} from './mireLand.js';

const flow=`
  uniform float time; varying vec3 p; varying vec2 q;
  float hash(vec2 u){vec3 t=fract(u.xyx*.1031);t+=dot(t,t.yzx+33.33);return fract((t.x+t.y)*t.z);}
  float noise(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  void main(){
    float dist=length(cameraPosition-p);
    #ifdef CASCADE
      vec2 st=vec2(p.x*3.1,p.y*.23+time*3.8);
      float strands=noise(st+noise(st*.43)*.62)*.67+noise(st*vec2(4.,2.))*.33;
      float foam=pow(1.-q.y,4.)+.3*smoothstep(.89,.99,q.y);
      float rim=1.-smoothstep(.43,.51,abs(q.x-.5));
      vec3 col=mix(vec3(.012,.04,.076),vec3(.29,.53,.72),strands*strands+.25*foam);
      float alpha=rim*clamp(.39+strands*.84+foam*.3,0.,1.);
    #else
      vec2 st=p.xz*vec2(1.35,5.7)-vec2(.38,1.42)*time;
      float chop=noise(st)*.6+.4*noise(st*1.8+time);
      vec3 eye=normalize(cameraPosition-p);
      float sheen=pow(1.-abs(eye.y),3.);
      float glint=smoothstep(.67,.91,chop)*(.28+sheen);
      vec3 col=mix(vec3(.005,.017,.026),vec3(.044,.117,.17),sheen)+glint*vec3(.24,.39,.52);
      float alpha=.72+.16*sheen;
    #endif
    gl_FragColor=vec4(mix(col,vec3(.005,.013,.023),1.-exp(-.00022*dist*dist)),alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
function sheet(w,g,clock,falls=false){
  const m=new T.ShaderMaterial({uniforms:{time:clock},defines:falls?{CASCADE:1}:{},transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`varying vec3 p; varying vec2 q; uniform float time;
      void main(){p=position;q=uv;
        #ifdef CASCADE
          p.z+=(1.-q.y)*(.18*sin(3.*p.x+p.y+time*10.)+.36*sin(p.x*1.7));
        #endif
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:flow});
  w.ownedArt.push(m);const mesh=w.mesh(g,m,0,0,0,{cast:false});mesh.renderOrder=falls?2:1;
}
function mist(w,clock,spray){
  const rand=w.rng,g=new T.BufferGeometry(),count=spray?245:235,points=[];
  for(let i=0;i<count;i++){
    const x=spray?5+(rand()-.5)*26:rand()*272-136,z=spray?-31+rand()*5:101+rand()*35;
    points.push(x,w.land.sample(x,z)+.24+rand()*.42,z);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:clock},defines:spray?{SPRAY:1}:{},
    vertexShader:`uniform float time;varying float fade;
    void main(){vec3 p=position;float seed=fract(p.x*79.2+p.z*3.56);
      #ifdef SPRAY
        float life=fract(time*(.47+seed*.31)+seed*4.);
        p.y+=life*(3.+seed*3.);p.z+=life*3.;float size=1.+life*3.;fade=.32*sin(3.14159*life);
      #else
        p.x+=sin(seed*48.+time*.23)*2.;float size=6.+seed*6.;fade=.16;
      #endif
      vec4 pos=viewMatrix*vec4(p,1.);fade*=smoothstep(1.,6.,-pos.z)*(1.-smoothstep(38.,95.,-pos.z));
      gl_Position=projectionMatrix*pos;gl_PointSize=min(196.,size*490./max(1.,-pos.z));}`,
    fragmentShader:`varying float fade;void main(){vec2 v=gl_PointCoord-.5;
      #ifndef SPRAY
        v.y*=4.2;
      #endif
      gl_FragColor=vec4(.19,.31,.39,fade*(1.-smoothstep(.04,.5,length(v))));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  w.ownedArt.push(m);const cloud=new T.Points(g,m);cloud.renderOrder=3;w.root.add(cloud);
}
export function water(w){
  const clock={value:0},ground=w.land.sample;
  const channel=new T.PlaneGeometry(2,1,20,w.half-rim+4),p=channel.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=rim+Math.floor(i/21),x=stream(z)+p.getX(i)*width(z);
    p.setXYZ(i,x,ground(stream(z),z)+.155,z);
  }
  sheet(w,channel,clock);
  for(const [x,z,a,b] of pools){
    const g=new T.CircleGeometry(1,34,0,Math.PI*2);g.rotateX(-Math.PI/2);const pts=g.attributes.position;
    for(let i=0;i<pts.count;i++){
      const u=x+a*pts.getX(i),v=z+b*pts.getZ(i);pts.setXYZ(i,u,ground(u,v)+.042,v);
    }
    sheet(w,g,clock);
  }
  const wall=new T.PlaneGeometry(26,1,80,26),v=wall.attributes.position;
  for(let i=0;i<v.count;i++){
    const t=.5-v.getY(i),x=v.getX(i);
    v.setXYZ(i,x+5,peak+.2-t*t*29.2,rim+.11+t*4.5);
  }
  sheet(w,wall,clock,true);
  sheet(w,new T.PlaneGeometry(24,3.6).rotateX(-Math.PI/2).translate(5,peak+.12,rim-1.68),clock);
  mist(w,clock,true);mist(w,clock,false);
  for(const x of [-3,13])w.pointLight(x,14,-30,0x8ddaff,32,16);
  const game=w.game,env=w.def.env,audio=game.audio;
  // Near-field skylight scattered by the damp canopy. No shadows, no beam,
  // and zero contribution past the first few trunks, even on the flat tier.
  const scatter=new T.PointLight(0xa2caed,0,10,1.45);
  w.root.add(scatter);
  let next=0;
  w.animated.push((t,dt)=>{
    clock.value=t;const p=game.camera.position;
    const canopy=undergrowth(p.x,p.z)*(1-T.MathUtils.smoothstep(p.y-ground(p.x,p.z),7,16));
    const k=1-Math.exp(-5*dt);
    if(w.sun){
      scatter.position.copy(p);scatter.position.y+=1.9;
      const bounce=game.quality?.surface==='pbr'?35:19;
      scatter.intensity+=((3.6+bounce*canopy)-scatter.intensity)*k;
      w.scene.fog.density+=(env.fogDensity+.046*canopy-w.scene.fog.density)*k;
      w.scene.fog.color.set(env.fog).multiplyScalar(1-.53*canopy);
    }
    if(!audio?.ctx||t<next)return;next=t+.12;
    const d=fallsDistance(p),source={x:T.MathUtils.clamp(p.x,-6,16),y:T.MathUtils.clamp(p.y,12,39),z:-33};
    const strength=.36/(1+.0021*d*d)*(w.lineBlocked(p,source)?.35:1);
    audio.loop('falls','falls',strength);
    audio.loops.falls?.pan?.pan.setTargetAtTime(audio.spatial(source).pan,audio.ctx.currentTime,.12);
  });
}
