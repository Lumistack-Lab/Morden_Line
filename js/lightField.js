// 世界空间深度只在第一人称武器覆盖前采样，避免把枪口当作地表或太阳遮挡物。
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
const shader={
  name:'WorldLightField',defines:{AO_SAMPLES:8,REFLECT_STEPS:0},
  uniforms:{tDiffuse:{value:null},zMap:{value:null},invP:{value:new THREE.Matrix4()},proj:{value:new THREE.Matrix4()},
    eyeToWorld:{value:new THREE.Matrix4()},sun:{value:new THREE.Vector3()},lightTint:{value:new THREE.Color()},
    texel:{value:new THREE.Vector2()},wet:{value:0},clock:{value:0},strength:{value:1}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse,zMap;
    uniform mat4 invP,proj,eyeToWorld;
    uniform vec3 sun,lightTint;
    uniform vec2 texel;
    uniform float wet,clock,strength;
    varying vec2 vUv;
    vec3 positionAt(vec2 uv) {
      vec4 v=invP*vec4(uv*2.-1.,texture2D(zMap,uv).r*2.-1.,1.);
      return v.xyz/max(v.w,.00001);
    }
    float vignette(vec2 uv){vec2 b=min(uv,1.-uv);return smoothstep(.01,.13,min(b.x,b.y));}
    void main(){
      vec3 color=texture2D(tDiffuse,vUv).rgb;
      vec3 p=positionAt(vUv);
      vec3 norm=cross(dFdx(p),dFdy(p));norm/=max(.0000001,length(norm));
      vec3 worldN=mat3(eyeToWorld)*norm;
      float distanceZ=-p.z;
      if(distanceZ<86. && distanceZ>.24){
        float footprint=clamp(.65*proj[1][1]/distanceZ,.003,.055);
        vec2 spoke=vec2(.707,.707);
        float occ=0.;
        for(int i=0;i<AO_SAMPLES;i++){
          float f=(float(i)+.5)/float(AO_SAMPLES);
          vec2 off=spoke*vec2(texel.x/texel.y,1.)*footprint*(.13+.87*f*f);
          vec3 delta=positionAt(clamp(vUv+off,texel,1.-texel))-p;
          float r=length(delta);
          occ+=max(0.,dot(norm,delta)-.014-.0005*distanceZ)/max(.001,r)*(1.-smoothstep(.2,1.42,r));
          spoke=mat2(-.73737,.67549,-.67549,-.73737)*spoke;
        }
        color*=1.-min(.47,occ*(2.15/float(AO_SAMPLES))*strength)*(1.-smoothstep(42.,86.,distanceZ));
        #if REFLECT_STEPS > 0
        // 仅在雨夜街面做屏幕空间追踪；出屏或遮挡不确定时退回原有预过滤环境反射。
        vec3 wp=(eyeToWorld*vec4(p,1.)).xyz;
        if(wet>.5 && worldN.y>.94 && wp.y<.195 && wp.y>-.11 && distanceZ<49.){
          float ripple=sin(wp.x*3.1+wp.z*6.9+clock*.82)*.004+sin(wp.z*51.+clock*2.)*.002;
          vec3 ray=reflect(normalize(p),normalize(norm+vec3(ripple,0.,-ripple)));
          float fres=1.-clamp(dot(norm,-normalize(p)),0.,1.);
          float prev=0.;
          for(int i=0;i<REFLECT_STEPS;i++){
            float f=(float(i)+1.)/float(REFLECT_STEPS);
            vec3 q=p+norm*.075+ray*(.19+32.*f*f);
            vec4 clip=proj*vec4(q,1.);if(clip.w<.1)break;
            vec2 uv=clip.xy/clip.w*.5+.5;
            if(any(lessThan(uv,texel))||any(greaterThan(uv,1.-texel)))break;
            float diff=positionAt(uv).z-q.z;
            if(prev<0. && diff>=0. && diff<.55+f*3.4){
              vec2 blur=texel*(1.9+f*2.7);
              vec3 bounce=(texture2D(tDiffuse,uv).rgb*2.+texture2D(tDiffuse,uv+blur).rgb+texture2D(tDiffuse,uv-blur).rgb)*.25;
              color+=min(bounce,vec3(2.6))*(.08+.31*fres*fres)*vignette(uv)*(1.-f)*(1.-smoothstep(26.,49.,distanceZ));break;
            }
            prev=diff;
          }
        }
        #endif
      }
      if(sun.z>0.){
        vec2 toSun=sun.xy-vUv;
        float falloff=1.-smoothstep(.0,.63,length(toSun*vec2(texel.y/texel.x,1.)));
        if(falloff>.001){
          float visible=0.;
          for(int j=0;j<AO_SAMPLES;j++){
            float u=(float(j)+.5)/float(AO_SAMPLES);
            vec2 p2=vUv+toSun*u*.93;
            visible+=smoothstep(.99915,.9999,texture2D(zMap,clamp(p2,texel,1.-texel)).x)*(1.-.52*u);
          }
          color+=lightTint*falloff*sun.z*visible/float(AO_SAMPLES);
        }
      }
      gl_FragColor=vec4(color,1.);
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
    const taps=world?.def.id==='neon'?q.reflections:0;
    if(this.ready) {
      for(const rt of [this.composer.renderTarget1,this.composer.renderTarget2]) {
        if(!rt.depthTexture) {
          rt.dispose();rt.depthTexture=new THREE.DepthTexture(rt.width,rt.height,THREE.UnsignedIntType);
        }
      }
      if(this.material.defines.AO_SAMPLES!==q.ao || this.material.defines.REFLECT_STEPS!==taps) {
        this.material.defines.AO_SAMPLES=q.ao;this.material.defines.REFLECT_STEPS=taps;this.material.needsUpdate=true;
      }
      this.uniforms.wet.value=taps>0?1:0;this.uniforms.strength.value=q.ao>=12?1.12:.9;
    }
  }
  prepare(game) {
    this.enabled=!!(this.ready && game.world && game.state==='play');
    if(!this.enabled)return;
    const cam=game.camera,world=game.world,u=this.uniforms;
    cam.updateMatrixWorld();u.invP.value.copy(cam.projectionMatrixInverse);u.proj.value.copy(cam.projectionMatrix);
    u.eyeToWorld.value.copy(cam.matrixWorld);u.clock.value=game.time;
    const sun=this.sunUV.copy(world.sunDir).transformDirection(cam.matrixWorldInverse);
    const front=-sun.z;sun.applyMatrix4(cam.projectionMatrix);
    const gain=world.env.sky==='night' ? .032 : world.def.id==='airfield' ? .082 : .15;
    const vis=front>.22?Math.max(0,1-Math.max(0,Math.abs(sun.x)-.92,Math.abs(sun.y)-.92)*3):0;
    u.sun.value.set(vis?sun.x*.5+.5:0,vis?sun.y*.5+.5:0,vis*gain);
    u.lightTint.value.copy(world.sun.color);
  }
  render(renderer,write,read,...args) {
    this.uniforms.zMap.value=read.depthTexture;
    this.uniforms.texel.value.set(1/read.width,1/read.height);
    super.render(renderer,write,read,...args);
  }
}
