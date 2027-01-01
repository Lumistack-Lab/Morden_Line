// 世界空间深度只在第一人称武器覆盖前采样，避免把枪口当作地表或太阳遮挡物。
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
const shader={
  name:'WorldLightField',defines:{AO_SAMPLES:8,REFLECT_STEPS:0,CONTACT_STEPS:0},
  uniforms:{tDiffuse:{value:null},zMap:{value:null},invP:{value:new THREE.Matrix4()},proj:{value:new THREE.Matrix4()},
    eyeToWorld:{value:new THREE.Matrix4()},sun:{value:new THREE.Vector3()},lightTint:{value:new THREE.Color()},
    sunView:{value:new THREE.Vector3()},direct:{value:0},
    skyGrid:{value:null},gridScale:{value:new THREE.Vector3()},groundTint:{value:new THREE.Color()},
    skyTint:{value:new THREE.Color()},
    street:{value:null},streetUV:{value:new THREE.Vector2()},
    texel:{value:new THREE.Vector2()},wet:{value:0},clock:{value:0},strength:{value:1}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse,zMap;
    uniform mat4 invP,proj,eyeToWorld;
    uniform vec3 sun,lightTint,sunView;
    uniform float direct;
    #ifdef LIGHT_VOLUME
      uniform highp sampler3D skyGrid;
      uniform vec3 gridScale,groundTint,skyTint;
      vec2 openness(vec3 wp,vec3 N){
        vec3 pos=wp+N*(.64*gridScale.z);
        vec3 cell=pos.xzy*gridScale.xxy+vec3(.5,.5,0.);
        return mix(texture(skyGrid,cell).rg,vec2(1.),smoothstep(.78,.99,cell.z));
      }
    #endif
    #if REFLECT_STEPS > 0
      uniform sampler2D street;
      uniform vec2 streetUV;
    #endif
    uniform vec2 texel;
    uniform float wet,clock,strength;
    varying vec2 vUv;
    #if CONTACT_STEPS >= 12
      #define CONTACT_STEP 2
    #else
      #define CONTACT_STEP 1
    #endif
    #if REFLECT_STEPS >= 24
      #define REFINE_STEPS 7
    #else
      #define REFINE_STEPS 3
    #endif
    vec3 positionAt(vec2 uv) {
      vec4 v=invP*vec4(uv*2.-1.,texture2D(zMap,uv).r*2.-1.,1.);
      return v.xyz/max(v.w,.00001);
    }
    float vignette(vec2 uv){vec2 b=min(uv,1.-uv);return smoothstep(.01,.13,min(b.x,b.y));}
    // Short rays in metres, in camera space. Reject silhouette discontinuities,
    // points behind the near plane and off-screen samples (let shadow maps take over).
    bool projectRay(vec3 q, out vec2 uv) {
      vec4 clip=proj*vec4(q,1.);
      if(clip.w<=.08)return false;
      uv=clip.xy/clip.w*.5+.5;
      return all(greaterThan(uv,texel)) && all(lessThan(uv,1.-texel));
    }
    float depthGap(vec2 uv,vec3 q) {
      float z=texture2D(zMap,uv).r*2.-1.;
      return -proj[3][2]/(z+proj[2][2])-q.z;
    }
    #if CONTACT_STEPS > 0
    float contact(vec3 p, vec3 n) {
      float facing=dot(n,sunView);
      #if CONTACT_STEPS >= 20
        const float reach=2.15;
        const float limitZ=52.;
      #else
        const float reach=1.;
        const float limitZ=32.;
      #endif
      if(facing<.045 || direct<.001 || -p.z>limitZ)return 0.;
      float pixel=.5*(-p.z)*texel.y/proj[1][1];
      vec3 start=p+n*(.014+pixel*2.);
      float thickness=.09+min(.10,6.*pixel);
      for(int i=0;i<CONTACT_STEPS;i+=CONTACT_STEP) {
        float u=(float(i)+.68)/float(CONTACT_STEPS);
        vec3 q=start+sunView*(.026+u*(.32+.94*u*reach));
        vec2 uv; if(!projectRay(q,uv))break;
        float gap=depthGap(uv,q);
        if(gap>.008+pixel && gap<thickness) {
          return smoothstep(.04,.34,facing)*vignette(uv)*(1.-smoothstep(.44,1.,u))
            *(1.-smoothstep(.54*limitZ,limitZ,-p.z))*(1.-smoothstep(.62,1.,gap/thickness));
        }
      }
      return 0.;
    }
    #endif
    void main(){
      vec4 scene=texture2D(tDiffuse,vUv);
      vec3 color=scene.rgb;
      vec3 p=positionAt(vUv);
      vec3 norm=cross(dFdx(p),dFdy(p));norm/=max(.0000001,length(norm));
      vec3 worldN=mat3(eyeToWorld)*norm;
      float distanceZ=-p.z;
      if(distanceZ<86. && distanceZ>.24){
        vec3 wp=(eyeToWorld*vec4(p,1.)).xyz;
        #ifdef LIGHT_VOLUME
          vec2 light=openness(wp,worldN);
          float exposed=clamp(.7*light.r+.3*light.g,.0,1.);
          float aperture=(1.-exposed)*(1.-smoothstep(42.,84.,distanceZ));
          // Preserve bright fixtures. Shaded planes take ground bounce below and cool sky above.
          float energy=max(color.r,max(color.g,color.b));
          float matte=1.-smoothstep(.64,1.7,energy);
          vec3 bounce=mix(groundTint,skyTint,smoothstep(-.34,.93,worldN.y));
          color*=1.-aperture*matte*(vec3(.47)-bounce*.22);
          color+=bounce*matte*min(color,vec3(.35))*.145*(1.-max(0.,dot(norm,sunView)))*light.g;
        #endif
        float footprint=clamp(.65*proj[1][1]/distanceZ,.003,.055);
        vec2 spoke=vec2(.707,.707);
        float occ=0.;
        for(int i=0;i<AO_SAMPLES;i++){
          float f=(float(i)+.5)/float(AO_SAMPLES);
          vec2 off=spoke*vec2(texel.x/texel.y,1.)*footprint*(.13+.87*f*f);
          vec3 delta=positionAt(clamp(vUv+off,texel,1.-texel))-p;
          float r2=dot(delta,delta);
          float weight=max(0.,dot(norm,delta)-.014-.0005*distanceZ)*inversesqrt(max(.000001,r2));
          occ+=weight*(1.-smoothstep(.04,1.84,r2));
          spoke=mat2(-.73737,.67549,-.67549,-.73737)*spoke;
        }
        color*=1.-min(.47,occ*(2.15/float(AO_SAMPLES))*strength)*(1.-smoothstep(42.,86.,distanceZ));
        #if CONTACT_STEPS > 0
          color*=1.-direct*contact(p,norm)*(1.-smoothstep(8.,26.,distanceZ));
        #endif
        #if REFLECT_STEPS > 0
        // 仅在雨夜街面做屏幕空间追踪；出屏或遮挡不确定时退回原有预过滤环境反射。
        if(wet>.5 && worldN.y>.94 && wp.y<.195 && wp.y>-.11 && distanceZ<49.){
          // Reuse the street material's linear roughness mask at its exact top-face UV.
          vec2 st=vec2(wp.x,-wp.z)*streetUV.x+streetUV.y;
          float rough=texture2D(street,st).g;
          float pool=1.-smoothstep(.18,.78,rough);
          #if REFLECT_STEPS >= 24
            float ripple=(texture2D(street,st+vec2(.002,.001)).g-rough)*.004;
          #else
            float ripple=0.;
          #endif
          ripple+=sin(clock*2.+wp.z*18.+rough*9.)*.00045;
          vec3 ray=reflect(normalize(p),normalize(norm+vec3(ripple,0.,-ripple)));
          float fres=1.-clamp(dot(norm,-normalize(p)),0.,1.);
          vec3 start=p+norm*.055;
          float prev=0., lo=0.;
          for(int i=0;i<REFLECT_STEPS;i++){
            float f=(float(i)+1.)/float(REFLECT_STEPS);
            float hi=.075+56.*f*f;
            vec3 q=start+ray*hi;
            vec2 uv; if(!projectRay(q,uv))break;
            float diff=depthGap(uv,q);
            if(prev<0. && diff>=0.){
              // Refine the first crossing rather than smearing a whole coarse step.
              for(int j=0;j<REFINE_STEPS;j++){
                float mid=(lo+hi)*.5;
                vec3 probe=start+ray*mid;
                vec2 at; if(!projectRay(probe,at))break;
                float gap=depthGap(at,probe);
                if(gap<0.)lo=mid; else {hi=mid;uv=at;diff=gap;}
              }
              if(diff<.16+f*.37){
                #if REFLECT_STEPS >= 24
                  vec2 blur=texel*(.24+rough*rough*(1.7+f*2.));
                  vec3 bounce=(texture2D(tDiffuse,uv).rgb*2.+texture2D(tDiffuse,uv+blur).rgb+texture2D(tDiffuse,uv-blur).rgb)*.25;
                #else
                  vec3 bounce=texture2D(tDiffuse,uv).rgb;
                #endif
                float gain=(1.-smoothstep(.76,.92,rough))*(.19+.56*fres*fres)*(.3+.7*pool)*vignette(uv)*(1.-smoothstep(.54,1.,f))*(1.-smoothstep(26.,49.,distanceZ));
                color=mix(color,min(bounce,vec3(3.2)),gain);
              }
              break;
            }
            prev=diff;lo=hi;
          }
        }
        #endif
      }
      if(sun.z>0.){
        vec2 toSun=sun.xy-vUv;
        float falloff=1.-smoothstep(.0,.63,length(toSun*vec2(texel.y/texel.x,1.)));
        if(falloff>.001){
          float visible=0.;
          #if AO_SAMPLES <= 8
            for(int j=0;j<AO_SAMPLES;j+=2){
              float u=(float(j)+1.)/float(AO_SAMPLES);
              vec2 p2=vUv+toSun*u*.93;
              visible+=smoothstep(.99915,.9999,texture2D(zMap,clamp(p2,texel,1.-texel)).x)*(1.-.52*u);
            }
            color+=lightTint*falloff*sun.z*visible/float((AO_SAMPLES+1)/2);
          #else
            for(int j=0;j<AO_SAMPLES;j++){
              float u=(float(j)+.5)/float(AO_SAMPLES);
              vec2 p2=vUv+toSun*u*.93;
              visible+=smoothstep(.99915,.9999,texture2D(zMap,clamp(p2,texel,1.-texel)).x)*(1.-.52*u);
            }
            color+=lightTint*falloff*sun.z*visible/float(AO_SAMPLES);
          #endif
        }
      }
      // Depth belongs to the opaque object, not the cloud in front of it.
      gl_FragColor=vec4(mix(scene.rgb,color,clamp(scene.a,0.,1.)),1.);
    }`
};
export class LightField extends ShaderPass {
  constructor(composer) {
    super(shader);this.composer=composer;this.enabled=false;
    this.material.depthTest=false;this.material.depthWrite=false;
    this.sunUV=new THREE.Vector3();
  }
  configure(q,world) {
    this.ready=!!world && q.ao>0;
    const volume=q.surface==='pbr'&&world?.lightVolume;
    if(!!this.material.defines.LIGHT_VOLUME!==!!volume){
      if(volume)this.material.defines.LIGHT_VOLUME=1;else delete this.material.defines.LIGHT_VOLUME;
      this.material.needsUpdate=true;
    }
    this.uniforms.skyGrid.value=volume?.texture||null;
    if(volume){
      this.uniforms.gridScale.value.copy(volume.scale);
      this.uniforms.groundTint.value.copy(world.hemi.groundColor);
      this.uniforms.skyTint.value.copy(world.hemi.color);
    }
    const taps=world?.def.id==='neon'?q.reflections:0;
    const steps=q.contactSteps||0;
    if(!this.ready) this.enabled=false;
    this.uniforms.street.value=taps ? world.streetMap : null;
    if(taps) this.uniforms.streetUV.value.set(1/(world.streetScale||5),world.streetOffset||0);
    if(this.ready) {
      for(const rt of [this.composer.renderTarget1,this.composer.renderTarget2]) {
        if(!rt.depthTexture) {
          rt.dispose();rt.depthTexture=new THREE.DepthTexture(rt.width,rt.height,THREE.UnsignedIntType);
        }
      }
      if(this.material.defines.AO_SAMPLES!==q.ao || this.material.defines.REFLECT_STEPS!==taps || this.material.defines.CONTACT_STEPS!==steps) {
        this.material.defines.CONTACT_STEPS=steps;
        this.material.defines.AO_SAMPLES=q.ao;this.material.defines.REFLECT_STEPS=taps;this.material.needsUpdate=true;
      }
      this.uniforms.wet.value=taps>0?1:0;this.uniforms.strength.value=(q.ao>=12?1.12:.98)*(world?.def.id==='frost'?.52:world?.def.id==='yard'?.72:1);
    }
  }
  prepare(game) {
    this.enabled=!!(this.ready && game.world && (game.state==='play'||game.state==='director'));
    if(!this.enabled)return;
    const cam=game.camera,world=game.world,u=this.uniforms;
    cam.updateMatrixWorld();u.invP.value.copy(cam.projectionMatrixInverse);u.proj.value.copy(cam.projectionMatrix);
    u.eyeToWorld.value.copy(cam.matrixWorld);u.clock.value=game.time;
    const sun=u.sunView.value.copy(world.sunDir).transformDirection(cam.matrixWorldInverse);
    const front=-sun.z;
    u.direct.value=(world.env.sky==='night' ? .11 : world.def.id==='frost'?.105:world.def.id==='yard'?.16:.28)*Math.min(1,world.sun.intensity);
    if(front<=.22){u.sun.value.set(0,0,0);return;}
    this.sunUV.copy(sun).applyMatrix4(cam.projectionMatrix);
    const gain=world.env.sky==='night' ? .032 : world.def.id==='airfield' ? .082 : .15;
    const uv=this.sunUV;
    const vis=Math.max(0,1-Math.max(0,Math.abs(uv.x)-.92,Math.abs(uv.y)-.92)*3);
    u.sun.value.set(uv.x*.5+.5,uv.y*.5+.5,vis*gain);
    u.lightTint.value.copy(world.sun.color);
  }
  render(renderer,write,read,...args) {
    this.uniforms.zMap.value=read.depthTexture;
    this.uniforms.texel.value.set(1/read.width,1/read.height);
    super.render(renderer,write,read,...args);
  }
}