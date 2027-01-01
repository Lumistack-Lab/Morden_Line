import * as T from 'three';

// Render only the source rectangle sampled by the lens. Camera offsets use a top-left
// origin, texture coordinates use a bottom-left origin. Keep the principal ray fixed.
export function frameLens(camera,mask,buffer,crop){
  const {width:W,height:H}=buffer;
  // A moving reflex sight uses a stable target so swaying never reallocates it.
  const width=mask.shape?Math.floor(W):Math.ceil(((mask.fullX??mask.hx)*W*2.09+4)/8)*8;
  const height=mask.shape?Math.floor(H):Math.ceil(((mask.fullY??mask.hy)*H*2.09+4)/8)*8;
  const x=(mask.shape?.5:mask.cx)*W-width*.5;
  const y=(mask.shape?.5:mask.cy)*H-height*.5;
  camera.setViewOffset(W,H,x,H-y-height,width,height);
  crop.set(x/W,y/H,W/width,H/height);
  return {width,height};
}

// The weapon pass writes to the world buffer. Copy just the projected source patch
// before clearing depth: no read/write feedback, CPU readback or previous-frame cache.
export class Eyepiece {
  constructor(){
    this.pos=new T.Vector3();this.axis=new T.Vector3();this.offset=new T.Vector2();
    this.material=new T.ShaderMaterial({
      uniforms:{image:{value:null},center:{value:new T.Vector2()},source:{value:new T.Vector2()},
        power:{value:1},size:{value:1}},
      vertexShader:`varying vec2 glass;
        void main(){glass=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 glass; uniform sampler2D image;uniform vec2 center,source;uniform float power,size;
        void main(){
          float r=dot(glass,glass);
          vec2 uv=(source+(gl_FragCoord.xy-center)*(1.+.026*r)/power)/size;
          vec3 col=texture2D(image,clamp(uv,vec2(.5/size),vec2(1.-.5/size))).rgb;
          float coating=pow(max(0.,1.-length(glass-vec2(-.38,.48))*.8),3.);
          col=col*vec3(.948,.994,1.01)+vec3(.024,.058,.071)*coating;
          col*=1.-.78*smoothstep(.57,1.,r);
          gl_FragColor=vec4(col,1.);
        }`
    });
  }
  prepare(renderer,buffer,camera,ws,worldCamera){
    const glass=ws?.w?.info?.eyepiece;
    if(!glass?.visible || !ws.holder.visible || !ws.usesOpticLens)return null;
    glass.updateWorldMatrix(true,false);camera.updateMatrixWorld();
    const p=this.pos.setFromMatrixPosition(glass.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    if(p.z>=-camera.near)return null;
    p.applyMatrix4(camera.projectionMatrix);
    if(Math.abs(p.x)>1.5 || Math.abs(p.y)>1.5)return null;
    const W=Math.floor(buffer.width),H=Math.floor(buffer.height);
    const side=Math.min(256,W,H,Math.max(96,Math.ceil(H/160)*16));
    // Look down the *tube*, not at the paving behind the lower-right corner of
    // the viewmodel. Project its distant ray into the current full-FOV image.
    const axis=this.axis.set(0,0,-1).transformDirection(glass.matrixWorld)
      .transformDirection(worldCamera.matrixWorldInverse);
    if(axis.z>-.05)return null;
    axis.applyMatrix4(worldCamera.projectionMatrix);
    const sx=T.MathUtils.clamp((1+axis.x)*W*.5,side*.5,W-side*.5);
    const sy=T.MathUtils.clamp((1+axis.y)*H*.5,side*.5,H-side*.5);
    if(!this.patch||this.patch.image.width!==side||this.patch.type!==buffer.texture.type){
      this.patch?.dispose();this.patch=new T.FramebufferTexture(side,side);
      this.patch.type=buffer.texture.type;this.patch.colorSpace=buffer.texture.colorSpace;
      this.patch.minFilter=this.patch.magFilter=T.LinearFilter;
    }
    const u=this.material.uniforms,x=(p.x+1)*W*.5,y=(p.y+1)*H*.5;
    this.offset.set(Math.floor(sx-side*.5),Math.floor(sy-side*.5));
    renderer.copyFramebufferToTexture(this.patch,this.offset);
    u.image.value=this.patch;u.size.value=side;u.center.value.set(x,y);u.source.value.set(sx,sy).sub(this.offset);
    u.power.value=Math.max(1,ws.zoomPower);
    return glass;
  }
  dispose(){this.patch?.dispose();this.material.dispose();}
}
