import {cycleView,filmingCamera,dangerGlow} from './filmView.js';
import {viewActors} from './cityBatch.js';
import {modelId,tintOf} from './operators.js';
import {beginTape,finishTape} from './replay.js';
import {armCapture,recordFrame} from './record.js';
import {store} from './storage.js';
import {filteredKit} from './workbench.js';
import { resetOrders,consolePanel,fly } from './orders.js';
import {frameInput,deploy,canNight,unrestricted} from './field.js';
import { LightField } from './lightField.js';
import { ZoneDial, drawContact } from './zoneDial.js';
import { Wheel, pingInfo, insertPing, sightDirection, pingDuration, visiblePings } from './wheel.js';
import { canTeamPing } from './radarTeams.js';
import { FireRadar, drawHotspots } from './radar.js';
// 入口：渲染器、后处理、主循环、状态管理
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { qualityOf, pixelRatio } from './quality.js';
import { initTextures, mat, tuneMaterials } from './materials.js';
import { setTextureSize, smokeNoiseTex } from './textures.js';
import { setFlashTexture } from './soldier.js';
import { World } from './world.js';
import { MAPS } from './maps.js';
import { Effects } from './effects.js';
import { Audio } from './audio.js';
import { HUD } from './hud.js';
import { Menu } from './menu.js';
import { MPMatch } from './mp.js';
import { NetMatch } from './netmatch.js';
import { Net } from './net.js';
import { startHotUpdate } from './hotupdate.js';
import { setLang, t } from './i18n.js';
import { ThrowArc } from './trajectory.js';
import { DEFAULT_BINDS, BIND_EXTRA, sanitizeBinds, bindLabel } from './keybinds.js';
import { Campaign } from './campaign.js';
import { TrainingRange } from './training.js';
import { buildGun } from './gunmodel.js';
import { DEFAULT_CLASSES, DEFAULT_STREAKS, WEAPONS, PERKS, LETHALS, TACTICALS, KILLSTREAKS, HELMETS, VESTS, CAMOS, findAttachment, attachmentAllowed } from './data.js';
import { damp } from './util.js';
import { explode } from './combat.js';

// 读取 localStorage 里的 JSON；内容损坏时回退到默认值，避免整个游戏无法启动
function readJSON(key, fallback) {
  try {
    const raw = store.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

// 校验并修复存档：旧版本/被改坏的配装里可能残留不存在的武器或配件 ID，
// 直接渲染会在 WEAPONS[id].name 处抛错，表现为配装、枪匠菜单打不开。
function sanitizeProfile(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
  const def = JSON.parse(JSON.stringify(DEFAULT_CLASSES));
  const perkIds = new Set(PERKS.flat().map(x => x.id));
  const camoIds = new Set(CAMOS.map(x => x.id));
  const streakIds = new Set(KILLSTREAKS.map(x => x.id));
  const has = (list, id) => list.some(x => x.id === id);
  const cleanAttachments=(id,list)=>filteredKit(id,list&&typeof list==='object'?list:{});

  const storedClasses = Array.isArray(p.classes) ? p.classes : [];
  p.classes = def.map((d, i) => {
    const raw = storedClasses[i] && typeof storedClasses[i] === 'object' ? storedClasses[i] : {};
    const c = Object.assign({}, d, raw);
    c.name = typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 12) : d.name;

    // 武器：必须存在且栏位匹配（火力过载时副武器栏可以放主武器）
    c.primary = WEAPONS[c.primary] && WEAPONS[c.primary].slot === 'primary' ? c.primary : d.primary;
    let perks = Array.isArray(c.perks) ? [...new Set(c.perks.filter(id => perkIds.has(id)))].slice(0, 3) : [];
    for (const id of d.perks) { if (perks.length >= 3) break; if (!perks.includes(id)) perks.push(id); }
    c.perks = perks;
    const overkill = perks.includes('overkill');
    const secondaryOk = WEAPONS[c.secondary] && (WEAPONS[c.secondary].slot === 'secondary' || (overkill && WEAPONS[c.secondary].slot === 'primary'));
    c.secondary = secondaryOk ? c.secondary : d.secondary;

    // 配件与迷彩：移除当前武器不再支持的条目
    c.patt = cleanAttachments(c.primary, c.patt);
    c.satt = cleanAttachments(c.secondary, c.satt);
    c.pcamo = camoIds.has(c.pcamo) ? c.pcamo : 'none';
    c.scamo = camoIds.has(c.scamo) ? c.scamo : 'none';

    // 装备、头盔、防弹衣
    c.lethal = has(LETHALS, c.lethal) ? c.lethal : d.lethal;
    c.tactical = has(TACTICALS, c.tactical) ? c.tactical : d.tactical;
    if(c.model!==undefined)c.model=modelId(c.model);
    if(!tintOf(c.tint))delete c.tint;
    c.helmet = has(HELMETS, c.helmet) ? c.helmet : 'standard';
    c.vest = has(VESTS, c.vest) ? c.vest : 'standard';
    return c;
  });

  // 连杀奖励：必须是 3 项有效且不重复的奖励
  let streaks = Array.isArray(p.streaks) ? [...new Set(p.streaks.filter(id => streakIds.has(id)))].slice(0, 3) : [];
  if (streaks.length !== 3) streaks = [...DEFAULT_STREAKS];
  p.streaks = streaks;

  p.selClass = Number.isInteger(+p.selClass) && +p.selClass >= 0 && +p.selClass < p.classes.length ? +p.selClass : 0;
  p.xp = Number.isFinite(+p.xp) && +p.xp > 0 ? +p.xp : 0;
  if (p.campaignBest != null && !(Number.isFinite(+p.campaignBest) && +p.campaignBest > 0)) p.campaignBest = null;
  return p;
}

const _lensV = new THREE.Vector3(), _deathTgt = new THREE.Vector3(), _deathUp = new THREE.Vector3(0, 1, 0),
  _deathMat = new THREE.Matrix4(), _deathQ = new THREE.Quaternion();

// 调色与输出合并为一个全屏通道：线性调色后直接做 ACES 色调映射与 sRGB 转换，
// 省去中间缓冲往返；普通视野在 lite 档仅执行输出转换（gradeOn=0）。
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, smokeTex: { value: null }, time: { value: 0 }, nvg: { value: 0 }, thermal: { value: 0 }, hurt: { value: 0 }, vig: { value: 0.35 }, shock: { value: 0 }, roll: { value: 0 }, wp: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, smokeCover:{value:0},outsideBlur:{value:0},gradeOn: { value: 1 }, lensMask: { value: new THREE.Vector4(0.5, 0.5, 0.25, 0.25) }, lensFeather: { value: 0.02 }, lensFade: { value: 0 }, weaponMask: { value: null }, weaponMaskOn: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse, weaponMask, smokeTex; uniform float smokeCover,outsideBlur,time, nvg, thermal, hurt, vig, shock, roll, wp, gradeOn, lensFeather, lensFade, weaponMaskOn; uniform vec2 res; uniform vec4 lensMask; varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    vec3 smokeVeil(vec2 uv){
      vec2 p=vec2(uv.x*res.x/max(res.y,1.0),uv.y);
      // 大雾质感：低频、缓慢、低对比的乳白雾幕，避免清晰翻卷或颗粒纹理。
      float n=texture2D(smokeTex,p*.55+vec2(time*.007,time*.004)).r*.65
             +texture2D(smokeTex,p*1.1+vec2(-time*.010,time*.006)).g*.35;
      float lum=clamp(.55+.24*(n-.5),0.,1.);
      vec3 col=mix(vec3(.64,.66,.68),vec3(.79,.805,.82),lum);
      // 轻微的四周压暗，让视野像被湿润的浓雾包裹。
      vec2 edge=(uv-.5)*vec2(1.0,res.y/max(res.x,1.0));
      col*=1.0-.12*smoothstep(.18,.72,length(edge));
      return col;
    }
    void main(){
      // 热成像只作用于瞄具镜口内：先求镜口遮罩，镜外的烟幕仍然照常遮挡。
      float lensMix = 0.0;
      if (thermal > 0.5 && lensFade > 0.001) {
        vec2 q = (vUv - lensMask.xy) / max(lensMask.zw, vec2(1e-5));
        lensMix = (1.0 - smoothstep(1.0 - lensFeather, 1.0, length(q))) * lensFade;
        if (weaponMaskOn > 0.5) lensMix *= 1.0 - texture2D(weaponMask, vUv).r;
      }
      if(smokeCover>.999 && lensMix<.001){gl_FragColor=vec4(smokeVeil(vUv),1.);return;}
      if (gradeOn < 0.5) {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        c = ACESFilmicToneMapping(c);
        gl_FragColor = sRGBTransferOETF(vec4(c, 1.0));
        return;
      }
      vec2 uv=vUv;
      if(abs(roll)>.00001){
        vec2 k=vec2(res.x/max(res.y,1.),1.);
        float ca=cos(roll),sa=sin(roll);
        uv=.5+mat2(ca,sa,-sa,ca)*((uv-.5)*k)/(k*(1.+abs(sa)*max(k.x,1./k.x)));
      }
      vec3 c = texture2D(tDiffuse, uv).rgb;
      if(outsideBlur>0.){
        float r=length((vUv-lensMask.xy)/lensMask.zw);
        if(r>1.){
          vec2 d=vec2(res.y/res.x,1.)*.008;
          vec3 soft=vec3(0.);
          for(int i=0;i<12;i++){
            float a=float(i)*2.39996;
            soft+=texture2D(tDiffuse,uv+d*sqrt((float(i)+.5)/12.)*vec2(cos(a),sin(a))).rgb;
          }
          c=mix(c,soft*.059,smoothstep(1.,1.045,r));
        }
      }
      if(shock>.005) {
        vec2 px=vec2(2.2+5.0*shock)/max(res,vec2(1.0));
        vec3 soft=texture2D(tDiffuse,uv+px).rgb+texture2D(tDiffuse,uv-px).rgb;
        soft+=texture2D(tDiffuse,uv+vec2(px.x,-px.y)).rgb+texture2D(tDiffuse,uv+vec2(-px.x,px.y)).rgb;
        c=mix(c,soft*.25,clamp(shock*1.9,.0,.83))+vec3(.075,.044,.021)*shock;
      }
      if (hurt > 0.01) { vec2 o = (uv - 0.5) * 0.008 * hurt; c.r = texture2D(tDiffuse, uv + o).r; c.b = texture2D(tDiffuse, uv - o).b; }
      // 普通视野不采样噪点哈希，也跳过零强度去饱和；夜视/热像/受伤时保持原计算。
      if (hurt > 0.0 || nvg > 0.5 || (thermal > 0.5 && lensMix > 0.001)) {
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, vec3(l), hurt * 0.55);
        if (nvg > 0.5 || (thermal > 0.5 && lensMix > 0.001)) {
          float n = hash(uv * res + fract(time) * 100.0);
          if (nvg > 0.5) {
            float a = l * 7.0 + 0.015;
            a = a / (1.0 + a * 0.35);
            vec3 night = vec3(0.32, 1.0, 0.42) * a * 1.4 + (n - 0.5) * 0.09;
            float scan = sin(uv.y * res.y * 1.5) * 0.02;
            c = night + scan;
          }
          if (thermal > 0.5 && lensMix > 0.001) {
            float t = clamp(l * 1.5, 0.0, 1.0);
            vec3 hot = vec3(t * 0.45);
            if (l > 2.0) hot = vec3(1.4);
            hot += (n - 0.5) * 0.04;
            c = mix(c, hot, lensMix);
          }
        }
      }
      if (wp > 0.01) { c = mix(c, c * vec3(1.6, 0.9, 0.5) + vec3(0.25, 0.08, 0.0), wp); }
      float d = length(uv - 0.5);
      c *= 1.0 - vig * smoothstep(0.35, 0.85, d);
      // 线性空间肩部压缩，保留彩色光源色相，暗部降低随机颗粒。
      float peak=max(max(c.r,c.g),c.b);
      if (peak>2.0) c*=(2.0+3.0*(1.0-exp(-(peak-2.0)/3.0)))/peak;
      // No film grain in normal vision. NVG and thermal retain sensor noise.
      c = ACESFilmicToneMapping(max(c, 0.0));
      // 热像镜口内穿透烟雾；镜口外保留烟幕遮挡。
      c=mix(c,smokeVeil(vUv),smokeCover*clamp(1.0-lensMix,0.0,1.0));
      gl_FragColor = sRGBTransferOETF(vec4(c, 1.0));
    }`,
};

// 光学瞄具：仅在镜片/镜筒开口内用放大相机重绘世界，镜外保留原始 FOV 与枪身导轨。
class OpticPass extends Pass {
  constructor() {
    super();
    this.needsSwap = true;
    this.enabled = false;
    this.thermal = false;
    this.game = null;
    this.scene = null;
    this.world = null;
    this.polar = false;
    this.zoomCamera = new THREE.PerspectiveCamera(40, 1, 0.12, 2100);
    this.target = null;
    this.mask = { cx: 0.5, cy: 0.5, hx: 0.25, hy: 0.25, feather: 0.02, fade: 1, shape: 0 };
    this.uniforms = {
      tBase: { value: null }, tZoom: { value: null },
      mask: { value: new THREE.Vector4(0.5, 0.5, 0.25, 0.25) },
      sampleScale:{value:1}, inverseLens:{value:new THREE.Matrix3()}, curvature:{value:.25},
      feather: { value: 0.02 }, fade: { value: 1 }, shape: { value: 0 },
      eyeShift: { value: new THREE.Vector2(0.055, 0.04) },
      parallax: { value: new THREE.Vector2(0, 0) },
      optics: { value: new THREE.Vector3(0, 0, 0) }, // x=筒壁纵深, y=视差强度, z=出瞳半径
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform mat3 inverseLens; uniform float sampleScale,curvature; uniform sampler2D tBase, tZoom; uniform vec4 mask; uniform float feather, fade, shape; uniform vec2 eyeShift, parallax; uniform vec3 optics; varying vec2 vUv;
        void main(){
          vec3 base = texture2D(tBase, vUv).rgb;
          vec2 d = (vUv - mask.xy) / max(mask.zw, vec2(1e-5));
          float r = length(d);
          float m;
          // 高倍镜用圆形镜口；红点/全息按实模镜片的投影矩形做圆角遮罩。
          if (shape > 0.5) {
            vec3 local = inverseLens * vec3(vUv * 2.0 - 1.0, 1.0);
            float rad = curvature;
            vec2 q = abs(local.xy / max(local.z, 1e-6)) - vec2(1.022 - rad);
            float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
            m = (1.0 - smoothstep(-feather, 0.0, dist)) * fade;
          } else {
            m = (1.0 - smoothstep(1.0 - feather, 1.0, r)) * fade;
          }
          if(shape>.5){
            // The reflex glass is a crop of the current frame, centred on the shot ray.
            vec2 uv=vec2(.5)+(vUv-.5)*sampleScale;
            gl_FragColor=vec4(mix(base,texture2D(tZoom,uv).rgb,m),1.);return;
          }
          vec3 zoom = base;
          if (m > 0.001) {
            float r2 = dot(d, d);
            // 轻微桶形畸变，模拟目镜曲面；中心保持零畸变。
            vec2 dc = d * (1.0 + 0.032 * r2);
            // 出瞳视差：镜内世界随头部/枪身微动相对镜口偏移，中心锚定保证十字与弹着点重合。
            vec2 par = parallax * optics.y * (1.0 - smoothstep(0.0, 0.85, r));
            vec2 guv = vec2(0.5) + (mask.xy - 0.5 + dc * mask.zw + par) * sampleScale;
            // 径向色散与边缘柔化：中心锐利，越靠镜圈越柔。
            float edge = smoothstep(0.44, 1.0, r);
            vec2 ca = dc * mask.zw * (0.0024 * edge + 0.0012 * r2);
            vec3 col;
            col.r = texture2D(tZoom, guv + ca).r;
            col.g = texture2D(tZoom, guv).g;
            col.b = texture2D(tZoom, guv - ca).b;
            if (edge > 0.01) {
              vec2 px = mask.zw * (mix(0.0055,0.023,optics.x) * edge);
              vec3 soft = col * 2.0;
              soft += texture2D(tZoom, guv + vec2(px.x, px.y)).rgb;
              soft += texture2D(tZoom, guv + vec2(-px.x, px.y)).rgb;
              soft += texture2D(tZoom, guv + vec2(px.x, -px.y)).rgb;
              soft += texture2D(tZoom, guv + vec2(-px.x, -px.y)).rgb;
              col = mix(col, soft / 6.0, edge * mix(0.72,1.0,optics.x));
            }
            // 目镜筒纵深：中心通透 → 镜筒内壁逐级压暗 → 筒口细反光环 → 偏心出瞳黑影。
            float wall = smoothstep(0.56, 0.98, r);
            float wallDeep = smoothstep(0.82, 1.0, r);
            float rim = smoothstep(0.86, 0.94, r) * (1.0 - smoothstep(0.94, 0.995, r));
            float eye = smoothstep(optics.z, optics.z + 0.46, length(d - eyeShift));
            float depth = optics.x;
            col *= (1.0 - 0.30 * depth * wall) * (1.0 - 0.34 * depth * wallDeep) * (1.0 - 0.20 * eye * wall);
            col += vec3(0.014, 0.020, 0.024) * depth * rim * (1.0 - 0.5 * eye);
            col = mix(col, col * vec3(0.93, 0.985, 1.03), wall * depth);
            zoom = col;
          }
          gl_FragColor = vec4(mix(base, zoom, m), 1.0);
        }`,
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }
  ensureTarget(readBuffer) {
    const w = readBuffer.width, h = readBuffer.height;
    if (!this.target || this.target.width !== w || this.target.height !== h) {
      this.target?.dispose();
      this.target = new THREE.WebGLRenderTarget(w, h, {
        type: readBuffer.texture.type, format: readBuffer.texture.format,
        minFilter: readBuffer.texture.minFilter, magFilter: readBuffer.texture.magFilter,
        generateMipmaps: false, depthBuffer: true, stencilBuffer: false,
      });
      this.target.texture.colorSpace = readBuffer.texture.colorSpace;
    }
    return this.target;
  }
  render(renderer, writeBuffer, readBuffer) {
    if (!this.enabled || !this.scene || !this.world) return;
    const prevTarget = renderer.getRenderTarget(),prevAuto=renderer.autoClear;
    const special=this.thermal||this.polar;
    let base=readBuffer.texture,zoom=base;
    if(special){
      // Only sensors that reveal a different scene need another world pass.
      const target=this.ensureTarget(readBuffer),m=this.mask;
      const shadow=renderer.shadowMap.autoUpdate;
      // 热像通道穿透烟雾：仅在镜内重绘时隐藏烟团与体积烟壳，镜外仍由主场景保留烟雾遮挡。
      let smokeHidden=null;
      if(this.thermal){
        const fx=this.game.effects;
        if(fx){
          smokeHidden={points:fx.smoke?.points?.visible,
            cores:fx.smokeClouds?.map(c=>[c.core,c.core.visible])};
          if(fx.smoke?.points)fx.smoke.points.visible=false;
          fx.smokeClouds?.forEach(c=>{c.core.visible=false;});
        }
      }
      try {
        renderer.shadowMap.autoUpdate=false;
        if(this.thermal)this.game.setThermal(true);
        if(this.polar)this.world.setClarity(true,true);
        target.scissor.set(Math.floor((m.cx-m.hx)*target.width)-2,Math.floor((m.cy-m.hy)*target.height)-2,
          Math.ceil(2*m.hx*target.width)+4,Math.ceil(2*m.hy*target.height)+4);
        target.scissorTest=true;
        renderer.setRenderTarget(target);renderer.autoClear=true;
        renderer.render(this.scene,this.zoomCamera);zoom=target.texture;
      } finally {
        if(smokeHidden){
          const fx=this.game.effects;
          if(fx?.smoke?.points&&smokeHidden.points!==undefined)fx.smoke.points.visible=smokeHidden.points;
          for(const [core,vis] of smokeHidden.cores||[])core.visible=vis;
        }
        if(this.polar)this.world.setClarity(false);
        if(this.thermal)this.game.setThermal(false);
        renderer.shadowMap.autoUpdate=shadow;renderer.autoClear=prevAuto;renderer.setRenderTarget(prevTarget);
      }
    }else if(!this.mask.shape){
      base=this.periphery.texture;
    }
    this.uniforms.tBase.value=base;this.uniforms.tZoom.value=zoom;
    const m = this.mask;
    this.uniforms.mask.value.set(m.cx, m.cy, m.hx, m.hy);
    this.uniforms.feather.value = m.feather;
    this.uniforms.fade.value = m.fade;
    this.uniforms.shape.value = m.shape || 0;
    renderer.setRenderTarget(writeBuffer);
    renderer.autoClear = false;
    this.fsQuad.render(renderer);
    renderer.autoClear = prevAuto;
    renderer.setRenderTarget(prevTarget);
  }
  dispose() {
    this.periphery?.dispose();this.target?.dispose(); this.material.dispose(); this.fsQuad.dispose();
  }
}

// 第一人称枪模独立通道：可叠加在镜内放大结果之上，绘制前只清深度，保证枪身/导轨压住镜内画面且不被旧深度遮挡。
class ViewModelPass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene; this.camera = camera;
    this.enabled = false; this.needsSwap = false;
    this.game = null;
    this.maskTarget = null;
    this.maskMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    // 高倍镜开镜时，镜口内应只看到放大世界，枪身/机匣/导轨被目镜筒遮挡。
    // 先备份叠加枪模前的画面，再用圆形镜口遮罩把镜口内的枪身剔除，镜口外保留枪身。
    this.scopeClip = false;
    this.snapTarget = null;
    this.copyMaterial = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tSrc, vUv); }`,
    });
    this.clipMaterial = new THREE.ShaderMaterial({
      uniforms: { tSnap: { value: null }, mask: { value: new THREE.Vector4(0.5, 0.5, 0.25, 0.25) }, feather: { value: 0.02 } },
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D tSnap; uniform vec4 mask; uniform float feather; varying vec2 vUv;
        void main(){
          vec2 d = (vUv - mask.xy) / max(mask.zw, vec2(1e-5));
          float r = length(d);
          float m = 1.0 - smoothstep(1.0 - feather, 1.0, r);
          gl_FragColor = vec4(texture2D(tSnap, vUv).rgb, m);
        }`,
    });
    // 目镜筒在镜口外下方投下的阴影：把受光的机匣顶压暗，与黑色镜圈连成一体。
    this.shadeMaterial = new THREE.ShaderMaterial({
      uniforms: { mask: { value: new THREE.Vector4(0.5, 0.5, 0.25, 0.25) } },
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform vec4 mask; varying vec2 vUv;
        void main(){
          vec2 d = (vUv - mask.xy) / max(mask.zw, vec2(1e-5));
          float r = length(d);
          float ring = 1.0 - smoothstep(1.0, 1.65, r);
          float below = smoothstep(0.0, 0.72, -d.y);
          float a = ring * (0.24 + 0.52 * below) * smoothstep(0.98, 1.03, r);
          gl_FragColor = vec4(0.0, 0.0, 0.0, a);
        }`,
    });
    this.copyQuad = new FullScreenQuad(this.copyMaterial);
    this.clipQuad = new FullScreenQuad(this.clipMaterial);
    this.shadeQuad = new FullScreenQuad(this.shadeMaterial);
  }
  ensureMask(readBuffer) {
    const w = readBuffer.width, h = readBuffer.height;
    if (!this.maskTarget || this.maskTarget.width !== w || this.maskTarget.height !== h) {
      this.maskTarget?.dispose();
      this.maskTarget = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, stencilBuffer: false, generateMipmaps: false });
      this.maskTarget.texture.minFilter = this.maskTarget.texture.magFilter = THREE.NearestFilter;
    }
    return this.maskTarget;
  }
  ensureSnap(readBuffer) {
    const w = readBuffer.width, h = readBuffer.height;
    if (!this.snapTarget || this.snapTarget.width !== w || this.snapTarget.height !== h) {
      this.snapTarget?.dispose();
      this.snapTarget = new THREE.WebGLRenderTarget(w, h, {
        type: readBuffer.texture.type, format: readBuffer.texture.format,
        minFilter: readBuffer.texture.minFilter, magFilter: readBuffer.texture.magFilter,
        generateMipmaps: false, depthBuffer: false, stencilBuffer: false,
      });
      this.snapTarget.texture.colorSpace = readBuffer.texture.colorSpace;
    }
    return this.snapTarget;
  }
  render(renderer, writeBuffer, readBuffer) {
    if (!this.enabled || !this.scene || !this.camera) return;
    const prevAuto = renderer.autoClear, prevTarget = renderer.getRenderTarget();
    const dest = this.renderToScreen ? null : readBuffer;
    const optic = this.game?.opticPass;
    const clip = this.scopeClip && optic?.enabled && optic.mask.shape === 0 && optic.mask.fade > 0.5;
    if (clip) {
      const snap = this.ensureSnap(readBuffer);
      this.copyMaterial.uniforms.tSrc.value = readBuffer.texture;
      renderer.setRenderTarget(snap);
      renderer.autoClear = false;
      this.copyQuad.render(renderer);
    }
    renderer.autoClear = false;
    renderer.setRenderTarget(dest);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    if (clip) {
      const m = optic.mask;
      this.clipMaterial.uniforms.tSnap.value = this.snapTarget.texture;
      this.clipMaterial.uniforms.mask.value.set(m.cx, m.cy, m.hx, m.hy);
      this.clipMaterial.uniforms.feather.value = Math.max(0.004, m.feather);
      this.shadeMaterial.uniforms.mask.value.set(m.cx, m.cy, m.hx, m.hy);
      renderer.setRenderTarget(dest);
      this.clipQuad.render(renderer);
      this.shadeQuad.render(renderer);
    }
    // 热像只在镜片内的世界画面生效：生成枪模剪影蒙版，供调色通道剔除导轨/枪身。
    const gu = this.game?.grade?.uniforms;
    const thermalLens = !!(this.game?.opticPass?.enabled && this.game.opticPass.thermal);
    // 镜口内枪身已被 clip 剔除，无需再叠加枪模剪影蒙版剔除热像调色，否则会留下色块。
    if (thermalLens && clip) {
      if (gu) gu.weaponMaskOn.value = 0;
    } else if (thermalLens) {
      const target = this.ensureMask(readBuffer);
      const prevOverride = this.scene.overrideMaterial;
      const prevColor = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 1);
      renderer.clear(true, true, false);
      this.scene.overrideMaterial = this.maskMaterial;
      renderer.render(this.scene, this.camera);
      this.scene.overrideMaterial = prevOverride;
      renderer.setClearColor(prevColor, prevAlpha);
      if (gu) { gu.weaponMask.value = target.texture; gu.weaponMaskOn.value = 1; }
    } else if (gu) gu.weaponMaskOn.value = 0;
    renderer.autoClear = prevAuto;
    renderer.setRenderTarget(prevTarget);
  }
  dispose() {
    this.maskTarget?.dispose();
    this.snapTarget?.dispose();
    this.maskMaterial.dispose();
    this.copyMaterial.dispose(); this.clipMaterial.dispose(); this.shadeMaterial.dispose();
    this.copyQuad.dispose(); this.clipQuad.dispose(); this.shadeQuad.dispose();
  }
}

// 极地镜：只在目镜投影出的屏幕区域内重绘一遍晴天场景，镜外保持寒霜天气。
class ClearLensPass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.enabled = false;
    this.rect = null;
    this.scene = null;
    this.camera = null;
    this.world = null;
  }
  render(renderer, writeBuffer, readBuffer) {
    if (!this.enabled || !this.rect || !this.scene || !this.camera || !this.world) return;
    const prevAutoClear = renderer.autoClear;
    const prevScissorTest = renderer.getScissorTest();
    const prevScissor = renderer.getScissor(new THREE.Vector4());
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(readBuffer);
    renderer.setScissorTest(true);
    renderer.setScissor(this.rect.x, this.rect.y, this.rect.w, this.rect.h);
    renderer.clearDepth();
    this.world.setClarity(true, true);
    renderer.render(this.scene, this.camera);
    this.world.setClarity(false);
    renderer.setScissor(prevScissor);
    renderer.setScissorTest(prevScissorTest);
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.autoClear = prevAutoClear;
  }
}

class Game {
  constructor() {
    const storedSettings = readJSON('mf_settings', null);
    const hasStoredSettings = !!storedSettings && typeof storedSettings === 'object';
    const browserLang = hasStoredSettings ? 'zh' : (/^zh\b/i.test(navigator.language || '') ? 'zh' : 'en');
    this.settings = Object.assign({ sens: 1.0, toggleAim: false, quiet:false, adsSens: 0.9, fov: 78, quality: 'medium', volume: 0.8, voice: true, invertY: false, showFps: true, damageNumbers: true, renderScale: 1, frameLimit: 0, buttonScale: 1, weaponNamesFull: false, crosshairDot:true, crosshairOutline:true, crosshairOpacity:1, crosshairDynamic:true, followKick:true, soundLibrary:'cs2', crosshairSize: 9, crosshairGap: 4, crosshairThickness: 2, crosshairColor: '#ffffff', language: browserLang, binds: { ...DEFAULT_BINDS } }, storedSettings && typeof storedSettings === 'object' ? storedSettings : {});
    setLang(this.settings.language === 'en' ? 'en' : 'zh');
    this.settings.renderScale = Math.max(0.5, Math.min(1, Number(this.settings.renderScale) || 1));
    this.settings.buttonScale = Math.max(0.75, Math.min(1.25, Number(this.settings.buttonScale) || 1));
    this.settings.frameLimit = [0, 30, 60, 90, 120, 144, 165, 240].includes(Number(this.settings.frameLimit)) ? Number(this.settings.frameLimit) : 0;
    document.documentElement.style.setProperty('--ui-scale', this.settings.buttonScale);
    this._lastRenderedAt = 0; this._pendingFrameDt = 0;
    // 键位单独校验：补齐新增动作、丢弃非法值（旧存档里没有 binds，或来自别的版本）
    this.settings.binds = sanitizeBinds(this.settings.binds);
    const storedProfile = readJSON('mf_profile', {});
    const storedSnapshot = JSON.stringify(storedProfile);
    // 旧存档迁移/校验：补齐缺失字段，并修复已失效的武器、配件、装备 ID
    this.profile = sanitizeProfile(JSON.parse(JSON.stringify(storedProfile)));
    // 修复后的存档立即写回，避免下次启动重复校验（同时清掉损坏的 JSON）
    if (JSON.stringify(this.profile) !== storedSnapshot) this.saveProfile();
    this.state = 'loading';
    this.paused = false;
    this.time = 0;
    this.entities = []; this.bots = []; this.projectiles = []; this.pickups = []; this.noises = [];
    this.pings = []; this.pingId = 1;
    this.fireRadar = new FireRadar();
    this.redeployAt = null;             // 战术地图里选定的部署点
    this.wheel = new Wheel(this);
    this.tacOpen = false; this.tacMode = 'mark';
    this.mat = mat;
    this.input = { keys: {}, pressed: {}, mdx: 0, mdy: 0, buttons: 0, wheel: 0 };
    this.net = new Net(this);   // 局域网联机
  }
  saveProfile() { store.setItem('mf_profile', JSON.stringify(this.profile)); }
  saveSettings() { store.setItem('mf_settings', JSON.stringify(this.settings)); }

  // ---------- 键位绑定 ----------
  bindOf(action) { return (this.settings.binds && this.settings.binds[action]) || ''; }
  // 固定副键也允许与其他动作共享。
  bindCodes(action) {
    const code=this.bindOf(action),extra=BIND_EXTRA[action]||[];
    return code && !extra.includes(code)?[code,...extra]:extra;
  }
  // 按住判定（持续型动作：移动、冲刺、开火、瞄准…）；直接展开主键与副键，避免每帧分配数组
  down(action) {
    if(this.paused && this.mode?.isNet)return false;
    const I = this.input, b = this.settings.binds, code = b && b[action];
    if (code) {
      if (code.startsWith('Mouse')) { if (I.buttons & (1 << Number(code.slice(5)))) return true; }
      else if (I.keys[code]) return true;
    }
    const extra = BIND_EXTRA[action];
    if (extra) for (let i = 0; i < extra.length; i++) {
      const c = extra[i]; if (c === code) continue;
      if (c.startsWith('Mouse')) { if (I.buttons & (1 << Number(c.slice(5)))) return true; }
      else if (I.keys[c]) return true;
    }
    return false;
  }
  // 本帧按下判定（一次性动作：跳跃、换弹、蹲伏切换…）；由 snapshotInput 每帧清空
  tapped(action) {
    const P = this.input.pressed, b = this.settings.binds, code = b && b[action];
    if (code && P[code]) return true;
    const extra = BIND_EXTRA[action];
    if (extra) for (let i = 0; i < extra.length; i++) {
      const c = extra[i]; if (c !== code && P[c]) return true;
    }
    return false;
  }
  setBind(action, code) {
    const b = this.settings.binds;
    if (!b || !(action in b)) return;
    b[action] = code || '';
    this.saveSettings();
    this.syncKeyHints();
  }
  resetBinds() { this.settings.binds = { ...DEFAULT_BINDS }; this.saveSettings(); this.syncKeyHints(); }
  bindLabel(action) { return bindLabel(action, this.settings.binds); }
  // 静态提示文案跟着键位走（死亡界面按钮、加载页小提示）
  syncKeyHints() {
    const btn = document.getElementById('btnChangeClass');
    if (btn) btn.textContent = `更换装备 [${this.bindLabel('changeClass')}]`;
    const tip = document.getElementById('loadTip');
    if (tip) tip.textContent = `提示：冲刺时按下 ${this.bindLabel('crouch')} 可以进行战术滑铲`;
  }

  // 浮动伤害数字：只显示本地玩家对他人/靶子造成的伤害，可在设置里关闭
  damageNumber(target, amount, info = {}, killed = false) {
    const pl = this.player;
    if (this.settings.damageNumbers === false || !pl || !info || info.attacker !== pl) return;
    if (!target || target === pl || !(amount > 0)) return;
    let p = info.point;
    if (!p) {
      if (target.chestPos) p = target.chestPos(new THREE.Vector3());
      else if (target.pos) p = new THREE.Vector3(target.pos.x, target.pos.y + 1.2, target.pos.z);
      else return;
    }
    this.hud.damageNumber(p, amount, {
      head: !!info.head, kill: killed, merge: !!info.burn,
      target,
    });
  }

  applyQuiet(){
    const quiet=!!this.settings.quiet;
    document.documentElement.classList.toggle('quiet',quiet);
    clearInterval(this.quietTimer);
    if(!/^https?:$/.test(location.protocol)||!['localhost','127.0.0.1'].includes(location.hostname))return;
    const lease=()=>{
      if(!document.hasFocus()||document.hidden)return;
      fetch('/local/quiet',{method:'POST',headers:{'X-MF-Quiet':'on'},mode:'same-origin',cache:'no-store'}).then(r=>{
        const el=document.querySelector('[data-osd]');if(!el||!this.settings.quiet)return;
        const state=r.headers.get('X-MF-OSD');
        el.textContent=({listening:'已监听小米键位浮窗',polling:'正在轮询小米键位浮窗',starting:'正在启动浮窗助手…'})[state]||'仅游戏内免打扰 · 未连接小米浮窗助手';
      }).catch(()=>{});
    };
    if(quiet){lease();this.quietTimer=setInterval(lease,2000);}
    else if(this.quietTimer){
      this.quietTimer=null;
      fetch('/local/quiet',{method:'POST',headers:{'X-MF-Quiet':'off'},mode:'same-origin'}).catch(()=>{});
    }
  }
  async init() {
    this.applyQuiet();
    document.addEventListener('fullscreenchange',()=>{
      if(!document.fullscreenElement)navigator.keyboard?.unlock?.();
      const button=document.querySelector('[data-a=fullscreen]');
      if(button)button.textContent=document.fullscreenElement?'退出全屏':'进入全屏';
      this.onResize();
    });
    const q = qualityOf(this.settings.quality);
    this.settings.quality=q.id;
    setTextureSize(q.texture);
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, desynchronized:false, powerPreference: 'high-performance' });
    r.setPixelRatio(pixelRatio(q,r));
    r.setSize(window.innerWidth, window.innerHeight, false);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1;
    r.outputColorSpace = THREE.SRGBColorSpace;
    document.getElementById('app').appendChild(r.domElement);
    this.canvas = r.domElement;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.12, 2100);
    this.scene.add(this.camera);
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.01, 10);
    this.vmHemi = new THREE.HemisphereLight(0xcfd8ff, 0x3a3020, 0.8);
    this.vmSun = new THREE.DirectionalLight(0xffffff, 1.5);
    this.vmFill = new THREE.DirectionalLight(0xdde6ff, 0.9); this.vmFill.position.set(-0.5, 0.6, 1);
    this.vmScene.add(this.vmHemi, this.vmSun, this.vmSun.target, this.vmFill);
    this.audio = new Audio();
    this.audio.library=this.settings.soundLibrary;this.audio.setVolume(this.settings.volume); this.audio.voice = this.settings.voice; this.audio.bank=this.settings.voiceBank==='tower'?'tower':'field';
    const fill = document.getElementById('loadFill'), txt = document.getElementById('loadText');
    await initTextures(p => { fill.style.width = (p * 80) + '%'; });
    txt.textContent = '正在初始化渲染管线…';
    await new Promise(r => setTimeout(r, 10));
    this.effects = new Effects(this);
    setFlashTexture(this.effects.texFlash);
    this.hud = new HUD(this);
    this.setupComposer();
    this.setupInput();
    fill.style.width = '90%';
    txt.textContent = '正在构建菜单场景…';
    await new Promise(r => setTimeout(r, 10));
    this.menu = new Menu(this);
    // 预编译着色器
    fill.style.width = '100%';
    window.addEventListener('resize', () => this.onResize());
    document.getElementById('loading').style.display = 'none';
    this.state = 'menu';
    this.throwArc = new ThrowArc(this);
    this.setupTacMap();
    window.__hotupdate = startHotUpdate(this);
    this.syncKeyHints();
    this.menu.showMain();
    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(t => this.frame(t));
  }

  setupComposer() {
    const r = this.renderer;
    const comp = this.composer = new EffectComposer(r);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.lightField=new LightField(comp);
    this.vmPass = new ViewModelPass(this.vmScene, this.vmCamera);
    this.vmPass.game = this;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.35, 0.5, 0.92);
    this.grade = new ShaderPass(GradeShader);
    this.grade.uniforms.smokeTex.value = smokeNoiseTex();
    this.grade.material.toneMapped = false; // 着色器内自行执行 ACES 与 sRGB 输出转换
    this.fxaa = new ShaderPass(FXAAShader);
    this.lensPass = new ClearLensPass();
    this.opticPass = new OpticPass();
    this.opticPass.game = this;
    // 先在镜口内盖入放大世界，再画第一人称枪身：导轨/枪体自然压在镜片内下缘，
    // 与镜外枪身连成一体；镜片镀膜与准星仍由上层 DOM 覆盖。
    comp.addPass(this.renderPass); comp.addPass(this.lensPass); comp.addPass(this.lightField); comp.addPass(this.opticPass); comp.addPass(this.vmPass); comp.addPass(this.bloom); comp.addPass(this.grade); comp.addPass(this.fxaa);
    this.applyQuality();
  }
  onResize() {
    const w = document.documentElement.clientWidth || window.innerWidth, h = document.documentElement.clientHeight || window.innerHeight;
    const ratio=pixelRatio(qualityOf(this.settings.quality),this.renderer) * this.settings.renderScale;
    if (Math.abs(this.renderer.getPixelRatio()-ratio)>.001) {
      this.renderer.setPixelRatio(ratio); this.composer?.setPixelRatio(ratio);
    }
    const logical=this.renderer.getSize(new THREE.Vector2());
    if(logical.x!==w||logical.y!==h){this.renderer.setSize(w,h,false);this.composer?.setSize(w,h);}
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h; this.vmCamera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    if (this.fxaa) this.fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
    if (this.grade) this.grade.uniforms.res.value.set(w, h);
    if (this.bloom) {
      const scale=!this.bloom.enabled ? .025 : this.quality.id==='medium' ? .42 : this.quality.id==='high' ? .68 : 1;
      this.bloom.setSize(Math.max(32,Math.round(w*pr*scale)),Math.max(32,Math.round(h*pr*scale)));
    }
    if (this.menu) this.menu.onResize();
  }
  applyQuality() {
    const q=qualityOf(this.settings.quality);
    tuneMaterials(q,this.renderer.capabilities.getMaxAnisotropy());
    this.quality=q;this.lightField.configure(q,this.world);
    this.renderer.shadowMap.enabled = q.id==='high'||q.id==='cinema';
    this.fxaa.enabled=true;
    this.effects.setBudget(q);
    this.bloom.enabled=q.bloom>0;
    this.bloom.threshold=this.world?.def.id==='airfield'?1.62:1.15;
    this.bloom.strength=q.bloom*(this.world?.def.id==='airfield' ? .55 : 1);
    this.bloom.radius=q.reflections ? .47 : .31;
    this.world?.applyLighting(q);
    this.vmScene?.traverse(o=>{if(o.userData.fineTrim)o.visible=q.id!=='lite';});
    this.onResize();
  }

  setupInput() {
    const I = this.input;
    const cv = this.canvas;
    const menuAction = (code, e) => {
      if (this.state !== 'play' || this.ending || (!this.tacOpen && (this.paused || this.menu.overlayOpen))) return false;
      if (this.bindCodes('map').includes(code)) {
        e.preventDefault();
        if (!e.repeat) this.toggleTacMap();
        return true;
      }
      if (this.tacOpen || !this.bindCodes('commands').includes(code)) return false;
      e.preventDefault();
      if (!e.repeat) {
        if (this.mode?.isNet) this.hud.popup('联机中禁用演练指令','#ffae75');
        else consolePanel(this.menu);
      }
      return true;
    };
    window.addEventListener('keydown', e => {
      if(this.state==='director'){
        if(['Escape','Space','KeyH','KeyR'].includes(e.code)){e.preventDefault();if(!e.repeat)this.director.key(e.code);}
        return;
      }
      if(e.target?.closest?.('input,select,textarea,[contenteditable]') || this.menu?.screen==='orders')return;
      if(e.code==='F5'){if(!e.repeat&&cycleView(this)||e.repeat&&this.mode?.cfg?.filming)e.preventDefault();return;}
      if(e.code==='Space' && this.dead && !this.ending && this.mode?.respawns?.some(r=>r.e===this.player) &&
          (this.tacOpen || (!this.paused && !this.menu.overlayOpen))){
        e.preventDefault();
        if(!e.repeat){
          if(this.tacOpen)this.closeTacMap(false);
          I.pressed.deploy=true;
        }
        return;
      }
      if (menuAction(e.code, e)) return;
      if(!e.repeat && e.code!=='Escape' && !this.dead && this.state==='play' && document.pointerLockElement!==cv)this.lock();
      if (e.code === 'Tab') e.preventDefault();
      if (e.code === 'Escape' && this.tacOpen) { e.preventDefault(); this.closeTacMap(); return; }
      if (this.tacOpen) return;
      // 大写锁定是系统切换键：部分键鼠/浏览器组合下 keyup 会丢失，若还按 keys 状态去重，
      // 蹲伏键会卡死再也按不出来。这里只认 e.repeat（按住时的自动重复）去重。
      if (e.code === 'CapsLock') { if (!e.repeat) I.pressed.CapsLock = true; }
      else if (!I.keys[e.code]) I.pressed[e.code] = true;
      I.keys[e.code] = true;
      if (this.state === 'play') {
        if (e.code === 'Escape' && !e.repeat && !this.paused && !this.menu.overlayOpen) { e.preventDefault(); this.pause(true); }
        if (this.dead && !this.paused && !this.ending && !this.menu.overlayOpen && !e.repeat && this.mode?.canChangeClass && this.bindCodes('changeClass').includes(e.code)) this.menu.showClassSelect();
      }
    });
    window.addEventListener('keyup', e => {
      I.keys[e.code] = false;
    });
    // 切窗口/失焦时把所有键松开，否则 keyup 丢失会让移动、冲刺等卡在按下状态
    window.addEventListener('blur', () => {
      for (const k of Object.keys(I.keys)) I.keys[k] = false;
      I.buttons = 0;
    });
    // 鼠标位移过滤：浏览器（尤其 Windows 版 Chrome/Edge）在指针锁定下偶尔会给出
    // 巨大的错误 movementX/Y（光标被拉回中心时的跳变、锁定刚生效时的第一帧等），
    // 表现为视角"闪现"。这里丢弃锁定后最初的事件，并剔除相对近期平均值异常巨大的单次跳变。
    const MF = this.mouseFilter = { since: 0, avg: 0, strikes: 0, lastT: 0 };
    window.addEventListener('mousemove', e => {
      if (document.pointerLockElement !== cv) {
        if(this.state!=='play'||this.paused||this.dead||this.ending||this.tacOpen||this.menu.overlayOpen||!this.player?.alive)return;
        if(performance.now()>(this.lookRetry||0)&&navigator.userActivation?.isActive){
          this.lookRetry=performance.now()+500;this.lock();
        }
      }
      const now = performance.now();
      if (now - MF.since < 120) return;                       // 锁定刚生效：丢弃
      const dx = e.movementX || 0, dy = e.movementY || 0;
      const mag = Math.hypot(dx, dy);
      if (now - MF.lastT > 250) MF.avg = Math.min(MF.avg, 30); // 静止一段后重新起算
      MF.lastT = now;
      const limit = Math.max(160, MF.avg * 7);
      if (mag > limit) {
        // 连续多次大位移说明是真实的快速甩枪，放行；孤立的跳变视为噪声丢弃
        if (++MF.strikes < 3) return;
      } else MF.strikes = 0;
      MF.avg = MF.avg * 0.8 + Math.min(mag, limit) * 0.2;
      I.mdx += dx; I.mdy += dy;
    });
    window.addEventListener('mousedown', e => {
      // 中键默认会触发「自动滚动」光标，在指针锁定下也要吞掉
      if (e.button === 1) e.preventDefault();
      // 地图会释放指针锁；保留左键给地图标点和按钮。
      if ((document.pointerLockElement === cv || (this.tacOpen && e.button !== 0)) && menuAction('Mouse' + e.button, e)) return;
      if (this.state === 'play' && !this.paused && document.pointerLockElement !== cv && !this.menu.overlayOpen && e.target === cv && !this.tacOpen) { this.lock(); return; }
      if (document.pointerLockElement === cv) { I.buttons |= (1 << e.button); I.pressed['Mouse' + e.button] = true; }
    });
    window.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); });
    window.addEventListener('mouseup', e => { I.buttons &= ~(1 << e.button); });
    window.addEventListener('wheel', e => { if (document.pointerLockElement === cv) I.wheel += Math.sign(e.deltaY); }, { passive: true });
    window.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === cv;
      if(locked&&(this.menu.overlayOpen||this.paused||this.tacOpen||this.dead)){document.exitPointerLock();return;}
      MF.since = performance.now(); MF.avg = 0; MF.strikes = 0; I.mdx = 0; I.mdy = 0;
      if (!locked && this.state === 'play' && !this.paused && !this.dead && !this.menu.overlayOpen && !this.ending) this.pause(true);
      if (!locked) { I.buttons = 0; }
    });
    document.getElementById('btnChangeClass').addEventListener('click', () => this.menu.showClassSelect());
  }
  lock() {
    if(this.tacOpen || this.ending || this.paused || this.menu?.overlayOpen) return;
    this.audio.init();
    if (document.pointerLockElement === this.canvas) return;
    // 优先请求原始输入（unadjustedMovement）：绕过系统鼠标加速，也能避开 Chrome 的位移跳变 bug；
    // 不支持时回退到普通指针锁定
    const cv = this.canvas;
    // ESC can impose a browser cooldown. Keep relative look live until the
    // next permitted user gesture grants pointer lock again.
    const retry=()=>{this.lookRetry=performance.now()+350;};
    const plain = () => { try { const q = cv.requestPointerLock(); if (q && q.catch) q.catch(retry); } catch (e) { retry(); } };
    try {
      const p = cv.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(err => { if(err?.name==='NotSupportedError')plain(); else retry(); });
      else if (!p) { /* 旧浏览器不返回 Promise：已按普通方式处理 */ }
    } catch (e) { plain(); }
  }
  pause(v) {
    if (this.state !== 'play') return;
    if (v) { this.wheel.cancel(); this.mode?.comms?.stop(); }
    this.paused = v;
    this.input.buttons=this.input.wheel=this.input.mdx=this.input.mdy=0;
    this.input.keys={};this.input.pressed={};
    if(v && this.mode?.isNet && this.player?.alive){
      const p=this.player;p.sprinting=p.sliding=false;p.vel.set(0,0,0);p.ws.burstLeft=0;
      p.ws.cancelThrow();p.ws.clearZoom?.();
    }
    if (v) { this.menu.showPause(); if (this.throwArc) this.throwArc.hide(); if (document.pointerLockElement) document.exitPointerLock(); }
    else { this.menu.hide(); this.lock(); }
  }

  // 帧输入快照（动作 → 键位映射全部走 settings.binds，可自定义）
  snapshotInput() {
    const I = this.input;
    const ws=this.player?.ws;
    const focus=ws?.adjustable && (ws.adsT>0 || ws.aimLatched || this.down('ads') || this.tapped('ads'));
    // Older profiles may have 3 bound to quick melee with no separate knife slot.
    const legacyBlade=!this.settings.binds?.blade && this.settings.binds?.melee==='Digit3' && !!I.pressed.Digit3;
    const blade=this.tapped('blade') || legacyBlade;
    const quick=!blade && this.tapped('melee');
    const s = {
      zoomStep:focus?(I.wheel?-I.wheel:quick||this.tapped('changeOptic')?0:null):null,
      fwd: this.down('fwd'), back: this.down('back'), left: this.down('left'), right: this.down('right'),
      shift: !!(I.keys.ShiftLeft||I.keys.ShiftRight), sprint: this.down('sprint'), deployPressed:!!I.pressed.deploy,jumpPressed: this.tapped('jump'), crouchPressed: this.tapped('crouch'),
      pronePressed: this.tapped('prone'), throwSlot: this.tapped('throwSlot'),
      fire: this.down('fire'), ads: this.down('ads'),
      reloadPressed: this.tapped('reload'), swapPressed: !focus && I.wheel !== 0 || this.tapped('swap'),
      slot1:this.tapped('slot1'),slot2:this.tapped('slot2'),blade,
      meleePressed: !focus && quick,
      lethalPressed: this.tapped('lethal'), lethal: this.down('lethal'),
      tacticalPressed: this.tapped('tactical'), tactical: this.down('tactical'),
      interact: this.down('interact'), interactPressed: this.tapped('interact'),
      nvgPressed: this.tapped('nvg'),changeOptic:this.tapped('changeOptic'),lightPressed:this.tapped('light'),devicePressed:this.tapped('device'),
      streak: this.tapped('streak1') ? 0 : this.tapped('streak2') ? 1 : this.tapped('streak3') ? 2 : -1,
      viewPressed: this.tapped('view'),
      firePressed: this.tapped('fire'),
      adsPressed: this.tapped('ads'),
      pingPressed: this.tapped('ping'), supportPressed: this.tapped('support'),
      mdx: I.mdx, mdy: I.mdy,
    };
    I.mdx = 0; I.mdy = 0; I.wheel = 0;
    for (const k in I.pressed) delete I.pressed[k];
    return s;
  }

  // ---------- 世界管理 ----------
  clearWorld() {
    finishTape(this);
    this.take?.stop();
    this.director?.dispose();this.director=null;
    resetOrders(this);this.filmView=0;this.freeCam=null;
    this.wheel.cancel();
    if (this.tacOpen) this.closeTacMap(false);
    for (const b of this.bots) b.dispose();
    for (const p of this.projectiles) if (p.mesh) this.scene.remove(p.mesh);
    for (const p of this.pickups) this.releasePickup(p);
    if (this.mode && this.mode.dispose) this.mode.dispose();
    if (this.player) { if (this.player.chute) this.player.stowChute(); this.player.dispose?.(); this.player.ws.dispose(); }
    if (this.world) this.world.dispose();
    this.effects.clear();
    this.audio.stopAll();
    this.bots = []; this.entities = []; this.projectiles = []; this.pickups = []; this.noises = [];
    this.clearPings();
    this.fireRadar = new FireRadar();
    this.redeployAt=null;this.pinDeploy=false;this.awpMark=0;
    this.world = null; this.player = null; this.mode = null;
    this.renderer.toneMappingExposure=1; this.vmScene.environment=null;
    this.shockLevel=this.waveTilt=this.grade.uniforms.shock.value=this.grade.uniforms.roll.value=0;
    if (this.throwArc) this.throwArc.hide();
    this.grade.uniforms.nvg.value = 0; this.grade.uniforms.thermal.value = 0; this.grade.uniforms.wp.value = 0;
    this.nvg = false;this._nvgHidden = true;(this._nvgEl || (this._nvgEl = document.getElementById('nvgFrame'))).classList.add('hidden');
  }
  loadMap(id,areas=7) {
    const def = id==='neon'?{...MAPS[id],areas:[1,2,3,4,6,7].includes(areas)?areas:7}:MAPS[id];
    const w = new World(this, def);
    this.world = w;
    w.setupEnvironment(def.env);
    def.build(w, this);
    w.finalize();
    this.applyQuality();
    this.effects.setWeather(def.env.weather);
    // 视图模型灯光
    this.vmSun.color.set(def.env.sunColor); this.vmSun.intensity = Math.max(1.1, def.env.sun * 0.6);
    this.vmSun.position.set(...def.env.sunDir).multiplyScalar(10);
    this.vmHemi.intensity = Math.max(0.9, def.env.hemi);
    this.vmScene.environment = this.scene.environment;
    this.vmScene.environmentIntensity = Math.max(0.4, def.env.envIntensity);
    if (def.env.ambient) this.audio.loop('amb', def.env.ambient, def.env.ambient === 'rain' ? 0.075 : 0.08);
    return w;
  }
  async startGame(kind, cfg) {
    this.menu.showLoadingOverlay('正在部署…');
    await new Promise(r => setTimeout(r, 30));
    this.audio.init();
    this.clearWorld();
    this.renderPass.scene = this.scene; this.renderPass.camera = this.camera;
    this.vmPass.enabled = true;
    if (kind === 'mp') {
      this.loadMap(cfg.map,cfg.areas);
      this.mode = new MPMatch(this, cfg);
    } else if (kind === 'net') {
      this.loadMap(cfg.map,cfg.areas);
      this.mode = new NetMatch(this, cfg);
    } else if (kind === 'training') {
      this.loadMap(cfg.map || 'range');
      this.mode = new TrainingRange(this, cfg);
    } else {
      this.loadMap('kaldash');
      this.mode = new Campaign(this, cfg);
    }
    this.mode.start();
    this.state = 'play'; this.paused = false; this.dead = false; this.ending = false;
    beginTape(this,kind);armCapture(this,kind);
    document.getElementById('deathScreen')?.classList.add('hidden');
    document.getElementById('respawnText').textContent = '';
    // 丢掉菜单里按下的键（大写锁定常被顺手按到），否则进场第一帧就会触发蹲下/跳跃
    this.input.buttons = 0; this.input.mdx = 0; this.input.mdy = 0; this.input.wheel = 0;
    for (const k of Object.keys(this.input.keys)) this.input.keys[k] = false;
    for (const k of Object.keys(this.input.pressed)) delete this.input.pressed[k];
    this._sbOn = false;
    this.time = 0;
    this.hud.show(true);
    // 预热编译
    // Match the composer's linear offscreen target, including the separate gun pass.
    const r = this.renderer, target = r.getRenderTarget();
    try {
      this.effects.prepareCombat();
      r.setRenderTarget(this.composer.readBuffer);
      r.compile(this.scene, this.camera);
      r.compile(this.vmScene, this.vmCamera);
    } finally { r.setRenderTarget(target); }
    this.menu.hide();
    this.lock();
  }
  exitToMenu() {
    this.clearWorld();
    if (this.throwArc) this.throwArc.hide();
    this.state = 'menu'; this.paused = false; this.dead = false;
    this.hud.show(false); this.hud.showScoreboard(false);
    document.getElementById('deathScreen').classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    // 联机对局退出后回到联机房间界面（房间仍在服务器上保留）
    if (this.net && this.net.room) this.menu.showNetRoom();
    else this.menu.showMain();
  }

  // ---------- 事件 ----------
  onKill(killer, victim, weapon, head, info) {
    if(killer===this.player && victim!==killer && weapon===WEAPONS.awp?.name)this.player?.ws?.confirmAWP(head);
    if (this.mode && this.mode.onKill) this.mode.onKill(killer, victim, weapon, head, info || {});
  }
  // 局域网联机广播钩子（由 WeaponSystem 调用）
  onNetShot(origin, dir, tr, st) {
    const m = this.mode;
    if (m && m.netShot) m.netShot(origin, dir, tr, st);
  }
  onNetNade(type, pos, vel, fuse, launcher,kit,mark) {
    const m = this.mode;
    if (m && m.netNade) m.netNade(type, pos, vel, fuse, launcher,kit,mark);
  }
  makeNoise(pos, r, team, footstep = false, radar = true) {
    if (radar) this.fireRadar.add(pos, this.time, r, footstep);
    this.noises.push({ pos: pos.clone(), r, team, t: this.time, footstep });
  }
  // ---------- 储油罐爆炸 ----------
  // 罐体本身由 world.breakTank 处理（移除碰撞、换残骸、连锁引爆），这里负责伤害、表现与广播
  onTankBreak(tk, info = {}) {
    // netVis：别的客户端已经结算过这次爆炸，本端只补特效与残骸，不再算伤害/不再广播
    const vis = !!info.netVis;
    const pos = new THREE.Vector3(tk.x, Math.min(tk.h * 0.55, 3.4), tk.z);
    const attacker = info.attacker && info.attacker.pos ? info.attacker : null;
    // ff: true —— 环境爆炸不讲敌我，队友站旁边一样会被炸到
    explode(this, pos, 15, 230, vis ? null : attacker, '储油罐爆炸', { scale: 2.2, netVis: vis, envRoute: !vis, ignoreBlock: !vis, ff: true });
    // 二次火球与大团黑烟，让"油罐炸了"跟手雷明显区分开
    for (let i = 0; i < 3; i++) {
      this.effects.explosion(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * tk.r, i * 0.9, (Math.random() - 0.5) * tk.r)), 1.5);
    }
    this.effects.flashLight(pos.clone().setY(pos.y + 2), 0xffa040, 120, 0.6, 46);
    this.effects.smoke.emit({
      x: pos.x, y: tk.h + 1, z: pos.z, vx: 0, vy: 3.2, vz: 0,
      drag: 0.4, life: 12, s0: tk.r * 0.8, s1: tk.r * 4.2, c0: [0.08, 0.07, 0.07], c1: [0.3, 0.3, 0.3], a0: 0.85, fadeIn: 0.2,
    });
    if (!vis && this.player && this.player.alive) {
      const d = this.player.pos.distanceTo(pos);
      // 连锁爆炸会连着炸好几个罐，同一条提示别刷屏
      if (d < 60 && (!this._tankPopAt || this.time - this._tankPopAt > 1.5)) {
        this._tankPopAt = this.time;
        this.hud.popup('储油罐爆炸', '#ff9a3c');
      }
    }
    if (!vis && this.mode && this.mode.netTank) this.mode.netTank(tk);
  }

  // ---------- 车辆 / 油桶爆炸 ----------
  onPropBreak(p, info = {}) {
    const vis = !!info.netVis;
    const def = { car: [7, 110, 1.3, '车辆爆炸'], truck: [9, 150, 1.6, '卡车爆炸'], barrel: [5, 95, 1.0, '油桶爆炸'] }[p.kind] || [6, 100, 1.2, '爆炸'];
    const pos = new THREE.Vector3(p.x, p.kind === 'barrel' ? 0.7 : 1.0, p.z);
    const attacker = info.attacker && info.attacker.pos ? info.attacker : null;
    explode(this, pos, def[0], def[1], vis ? null : attacker, def[3], { scale: def[2], netVis: vis, envRoute: !vis, ignoreBlock: !vis, ff: true });
    this.effects.smoke.emit({
      x: p.x, y: 1.6, z: p.z, vx: 0, vy: 2.2, vz: 0,
      drag: 0.5, life: 8, s0: 0.7, s1: 4.5, c0: [0.07, 0.07, 0.07], c1: [0.28, 0.28, 0.28], a0: 0.8, fadeIn: 0.2,
    });
    if (!vis && this.player && this.player.alive) {
      const d = this.player.pos.distanceTo(pos);
      if (d < 50 && (!this._propPopAt || this.time - this._propPopAt > 1.2)) { this._propPopAt = this.time; this.hud.popup(def[3], '#ff9a3c'); }
    }
    if (!vis && this.mode && this.mode.netTank) this.mode.netTank(p);
  }

  // ---------- 标点（中键 / 战术地图） ----------
  pingOwner() { return this.mode?.isNet ? 'c' + this.mode.myCid : 'me'; }
  addPing(pos, name = '', team = '', local = false, kind = 'mark', by = '') {
    if (this.ending || (kind === 'team' && (!canTeamPing(this.mode, team) ||
        team !== this.player?.team || this.playMode === 'spectator'))) return null;
    const owner = by || (local ? this.pingOwner() : '');
    const p = {id:this.pingId++, pos:pos.clone(), name, team, kind, by:owner, t:0, dur:pingDuration(kind)};
    this.pings=insertPing(this.pings,p);
    if(['attack','guard','pin'].includes(kind))for(const b of this.bots||[]){
      if(b.difficulty>=2&&b.team===team&&b.alive&&!this.mode?.ffa){
        b.command={point:p.pos.clone(),kind,until:this.time+(kind==='guard'?20:14)};
        b.route=null;b.path=null;
      }
    }
    if (local) {
      this.audio.click(kind === 'enemy' ? 2400 : kind === 'loot' ? 1900 : 2100, 0.06, 0.35);
      const d = this.player ? Math.round(this.player.pos.distanceTo(pos)) : 0;
      const label = kind === 'enemy' ? `已标记敌人 ${name}` : kind === 'loot' ? `已标记 ${name}` :
        kind === 'team' ? `仅本队可见 · ${d}m` : kind === 'pin' ? `常驻标记 · ${d}m` : `已标记 ${d}m`;
      this.hud.popup(label, pingInfo(kind)[3]);
    } else {
      this.audio.click(kind === 'enemy' ? 1900 : 1700, 0.05, 0.22);
    }
    return p;
  }
  // 找视线命中的实体或掉落武器（标点优先标人/装备，再退回地面）
  traceMark(exact=false) {
    const cam = this.camera, pl = this.player;
    const d=sightDirection(cam,pl?.ws,this.settings,new THREE.Vector3());
    // Keep fallback points on the same camera ray, even for sky/edge clicks.
    const half = this.world.half;
    let reach = Math.max(300, this.world.def.size * 1.5);
    for (const axis of ['x','z']) {
      if (Math.abs(d[axis]) < 1e-6) continue;
      const t = (Math.sign(d[axis]) * half - cam.position[axis]) / d[axis];
      if (t > 0) reach = Math.min(reach, t);
    }
    if (d.y < -.0001 && cam.position.y > 0) reach = Math.min(reach, -cam.position.y / d.y);
    let bestT = this.world.raycast(cam.position, d, reach)?.t ?? reach;
    const at = t => cam.position.clone().addScaledVector(d,t);
    let ent = null;
    for (const e of this.entities) {
      if (e === pl || !e.alive || !e.hitTest) continue;
      if (pl && e.team === pl.team && !(this.mode && this.mode.ffa)) continue;   // 队友不标红
      const h = e.hitTest(cam.position, d, bestT);
      if (h && h.t < bestT) { bestT = h.t; ent = e; }
    }
    if (exact) return {pos:at(bestT), kind:'mark', name:''};
    if (ent) {
      const p=at(bestT);
      return { pos: p, kind: 'enemy', name: ent.name || '敌人' };
    }
    // 掉落武器：取射线附近最近的一个
    let loot = null, lootT = 1e9;
    for (const pk of this.pickups) {
      const to = pk.pos.clone().sub(cam.position);
      const t = to.dot(d);
      if (t <= 0 || t > bestT) continue;
      const perp = to.addScaledVector(d, -t).length();
      if (perp < Math.min(.32,.025*t) && t < lootT) { loot = pk; lootT = t; }
    }
    if (loot) {
      const nm = (WEAPONS[loot.weaponId] && WEAPONS[loot.weaponId].name) || '掉落武器';
      return { pos: at(lootT), kind: 'loot', name: nm };
    }
    const pos=at(bestT);
    return { pos, kind: 'mark', name: '' };
  }
  pingAt(override) {
    const info = this.traceMark(!!override);
    const pl = this.player;
    if (override) {
      info.kind = override[0];
      info.name = ['pin','team'].includes(info.kind) ? (pl?.name || '我') : override[1];
    }
    if (!this.addPing(info.pos, info.name || pl?.name || '', pl?.team, true, info.kind)) return null;
    this.mode?.netPing?.(info.pos, info.kind, info.name);
    return info.pos;
  }
  updatePings(dt) {
    if (!this.pings.length) return;
    for (const p of this.pings) p.t += dt;
    this.pings = visiblePings(this).filter(p => p.kind === 'pin' || p.t < p.dur);
  }
  clearPings() {
    this.pings = [];
    if (this.hud) this.hud.clearPings();
  }

  // ---------- 战术地图（M） ----------
  setupTacMap() {
    const el = document.getElementById('tacMap');
    if (!el) return;
    this.tacEl = el;
    this.tacCv = document.getElementById('tacCanvas');
    this.tacCtx = this.tacCv.getContext('2d');
    this.zoneDial = new ZoneDial(this.tacCv, (x,z,request) => {
      if (!this.tacOpen || request!==this.pendingSupport || !this.player?.alive || this.ending) return;
      if(this.world.def.playableAt?.(x,z)===false){this.tacHint('超出战场边界');return;}
      const p=new THREE.Vector3(x,this.world.groundHeight(x,z,this.world.def.layout?140:100,.25)+.08,z);
      if (this.mode.useStreak(request.index,p)) this.closeTacMap();
      else this.tacHint('落点不可用或积分不足 · 请重新选点');
    });
    this.tacCv.addEventListener('click', e => {
      if (this.tacOpen && !this.pendingSupport) this.onTacClick(e);
    });
    const mc = document.getElementById('tacClose'); if (mc) mc.addEventListener('click', () => this.closeTacMap());
    this.deployLayer='roof';
    el.querySelector('#pinDrop').onclick=()=>{
      this.pinDeploy=!this.pinDeploy;this.setTacMode('redeploy');
      this.tacHint(this.pinDeploy?'本局重复使用选定点，失效时临时随机部署':'已取消固定，当前标记仅用一次');
    };
    el.querySelector('#clearDrop').onclick=()=>{
      this.pinDeploy=false;this.redeployAt=null;this.setTacMode('redeploy');this.tacHint('已恢复随机部署');
      if(!this.player?.alive)document.getElementById('respawnText').textContent='[空格] 随机部署';
    };
    el.querySelectorAll('[data-layer]').forEach(b=>b.onclick=()=>{
      this.deployLayer=b.dataset.layer;this.setTacMode('redeploy');
    });
    const mb = document.getElementById('tacModeBtn'); if (mb) mb.addEventListener('click', () => this.setTacMode(this.tacMode === 'mark' ? 'redeploy' : 'mark'));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  toggleTacMap() { if (this.tacOpen) this.closeTacMap(); else this.openTacMap(); }
  tacHint(msg) { const el = document.getElementById('tacHint'); if (el) el.textContent = msg; }
  openTacMap(support = null) {
    if (this.state !== 'play' || !this.world || this.tacOpen || this.ending || this.paused || (this.menu.overlayOpen && this.player?.alive)) return;
    this.wheel.cancel();
    this.tacOpen = true;
    this.player?.ws?.cancelThrow();
    this.tacPaused = this.paused;
    this.tacOverlayWas = this.menu.overlayOpen;
    this.paused = true;
    this.menu.overlayOpen = true;                 // 别让指针锁定退出触发暂停菜单
    if (this.throwArc) this.throwArc.hide();
    if (document.pointerLockElement) document.exitPointerLock();
    this.tacEl.classList.remove('hidden');
    this.pendingSupport = support;
    this.zoneDial.reset(support,this.world.def.size);
    this.tacEl.classList.toggle('targeting',!!support);
    this.tacNext=0;
    this.input.buttons=0; this.input.pressed={}; this.input.keys={};
    this.input.mdx=this.input.mdy=this.input.wheel=0;
    document.getElementById('tacModeBtn').hidden = !!support;
    this.setTacMode(support ? 'support' : this.player && !this.player.alive ? 'redeploy' : 'mark');
    this.drawTacMap();
    document.getElementById('tacSector').textContent=this.world.def.name;
  }
  updateTacMap() {
    if (this.ending || (this.pendingSupport && !this.player?.alive)) { this.closeTacMap(false);return; }
    const now=performance.now();
    this.zoneDial.tick(now);
    if(this.tacOpen && now>=this.tacNext) {
      this.drawTacMap(); this.tacNext=now+(this.pendingSupport?15:48);
    }
  }
  closeTacMap(relock=true) {
    if (!this.tacOpen) return;
    this.pendingSupport = null;
    this.tacOpen = false;
    this.zoneDial.reset(); this.input.pressed={}; this.input.buttons=0; this.input.keys={};
    if (this.tacEl) this.tacEl.classList.add('hidden');
    this.menu.overlayOpen = !!this.tacOverlayWas;
    this.paused = !!this.tacPaused;
    if (relock && !this.paused && !this.ending && this.player?.alive) this.lock();
  }
  setTacMode(m) {
    this.tacMode = m;
    const layers=document.getElementById('dropLevel');layers.hidden=m!=='redeploy';
    const pin=layers.querySelector('#pinDrop');pin.textContent='固定部署：'+(this.pinDeploy?'开':'关');pin.setAttribute('aria-pressed',String(!!this.pinDeploy));
    for(const b of layers.querySelectorAll('[data-layer]'))b.setAttribute('aria-pressed',String(b.dataset.layer===this.deployLayer));
    if (m === 'support') {
      document.getElementById('tacMode').textContent = this.pendingSupport.name;
      this.tacHint('按住左键 0.85 秒 · 提前松开取消 · Esc 退出'); return;
    }
    const el = document.getElementById('tacMode');
    const btn = document.getElementById('tacModeBtn');
    if (el) el.textContent = m === 'redeploy' ? '模式：部署点' : '模式：标记地点';
    if (btn) btn.textContent = m === 'redeploy' ? '切换：标记' : '切换：部署点';
    const dead = this.player && !this.player.alive;
    this.tacHint(m === 'redeploy'
      ? (dead ? (unrestricted(this)?'点击部署点 · 不限敌距 · 空格确认部署':'点击选择部署点（距敌人至少 12 米）· 空格确认部署') : '左键点击地图：预设下次阵亡的部署点')
      : canTeamPing(this.mode, this.player?.team) ? '左键：全局标记 · Shift + 左键：仅本队可见' : '左键点击地图：放置全局可见标记');
    this.drawTacMap();
  }
  onTacClick(e) {
    if (!this.world || !this.tacCv) return;
    const cv = this.tacCv, r = cv.getBoundingClientRect();
    const u = (e.clientX - r.left - cv.clientLeft) / cv.clientWidth;
    const v = (e.clientY - r.top - cv.clientTop) / cv.clientHeight;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    const w = this.world;
    const x = u * w.def.size - w.half, z = v * w.def.size - w.half;
    if (this.pendingSupport) return;
    if(w.def.playableAt?.(x,z)===false){this.tacHint('超出战场边界');return;}
    if (this.tacMode === 'redeploy') { this.pickRedeploy(x, z); return; }
    const y = w.groundHeight(x, z, 2, 0.3);   // 取地面层，不要标到屋顶上
    const pos = new THREE.Vector3(x, y + 0.6, z);
    const pl = this.player;
    const kind = e.shiftKey && canTeamPing(this.mode, pl?.team) ? 'team' : 'map';
    if (!this.addPing(pos, pl?.name, pl?.team, true, kind)) return;
    this.mode?.netPing?.(pos, kind, '');
    this.tacHint(kind === 'team' ? '本队标记已放置 · 仅本队可见' : '已在地图和世界中放置标记');
    this.drawTacMap();
  }
  validDeploy(rd,team) {
    const result=deploy(this,rd.x,rd.z,rd.layer,team);
    if(result.error || Math.abs(result.y-rd.y)>.1){this.hud.popup('部署点已失效，改用安全出生点','#ffb35a');return false;}
    return true;
  }
  pickRedeploy(x, z) {
    const pl=this.player, result=deploy(this,x,z,this.deployLayer);
    if(result.error){this.tacHint(result.error);return;}
    const {y}=result;this.redeployAt=result;
    this.tacHint(`${this.pinDeploy?'已固定 · ':''}${this.deployLayer==='inside'?'里层':'表层'} · 高度 ${y.toFixed(1)} m · ${pl?.alive?'下次部署时生效':'按空格关闭地图并部署'}`);
    const rt = document.getElementById('respawnText');
    if (rt && pl && !pl.alive) rt.textContent = `[空格] 在标记点部署`;
    this.drawTacMap();
  }
  drawTacMap() {
    const ctx = this.tacCtx, cv = this.tacCv, w = this.world;
    if (!ctx || !cv || !w) return;
    const S = cv.width, k = S / w.def.size, half = w.half;
    const px = x => (x + half) * k, pz = z => (z + half) * k;
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = '#0d110c'; ctx.fillRect(0, 0, S, S);
    if (w.topDown) ctx.drawImage(w.topDown, 0, 0, S, S);
    ctx.fillStyle='rgba(4,22,30,.28)';ctx.fillRect(0,0,S,S);
    ctx.save();ctx.lineWidth=1;ctx.font='10px Consolas,monospace';ctx.textAlign='center';
    for (let i=0;i<8;i++) {
      const u=Math.round(i*S/8)+.5;
      ctx.strokeStyle=i%2?'#70c9ca32':'#70c9ca50';ctx.beginPath();
      ctx.moveTo(u,0); ctx.lineTo(u,S); ctx.moveTo(0,u); ctx.lineTo(S,u); ctx.stroke();
      ctx.fillStyle='#c2e3e9'; ctx.fillText(String.fromCharCode(65+i),u+S/16,13);ctx.fillText(i+1,9,u+S/16);
    }
    if(w.districts)for(const l of w.links)if(l.type==='walk'||l.type==='skyStairs'){
      ctx.strokeStyle=l.type==='skyStairs'?'#ffcb67':'#90bce9';ctx.lineWidth=l.type==='skyStairs'?2.4:1.6;
      ctx.beginPath();ctx.moveTo(px(l.a.x),pz(l.a.z));ctx.lineTo(px(l.b.x),pz(l.b.z));ctx.stroke();
    }
    ctx.lineWidth=1;
    for(const l of w.ziplines || w.links) if(l.type==='zip') {
      ctx.strokeStyle='#8ce0d2ad';ctx.setLineDash([3,3]);ctx.beginPath();
      for(const v of l.path || [l.a,l.b])ctx.lineTo(px(v.x),pz(v.z));ctx.stroke();
      ctx.setLineDash([]);ctx.fillStyle='#a9f4e4';
      for(const v of [l.a,l.b])ctx.fillRect(px(v.x)-2,pz(v.z)-2,4,4);
    }
    ctx.restore();
    drawHotspots(ctx, this.fireRadar.sample(this.time), k, -half, -half);
    const pl = this.player;
    const label = (x, z, text, color) => {
      if (!text) return;
      text = t(text);
      ctx.font = 'bold 11px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.55)'; const tw = ctx.measureText(text).width;
      ctx.fillRect(px(x) - tw / 2 - 3, pz(z) - 22, tw + 6, 14);
      ctx.fillStyle = color; ctx.fillText(text, px(x), pz(z) - 11);
    };
    if(w.districts)for(const d of w.districts)label(d.x,d.z,d.name,d.color);
    if (this.mode && this.mode.flags) for (const f of this.mode.flags) {
      ctx.fillStyle = f.owner === (pl && pl.team) ? '#4fb4ff' : f.owner ? '#ff4a3d' : '#e8e8e8';
      ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
      ctx.beginPath(); ctx.arc(px(f.pos.x), pz(f.pos.z), 8, 0, 7); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillText(t(f.name), px(f.pos.x), pz(f.pos.z) + 4);
    }
    for (const p of visiblePings(this)) {
      const color = p.kind === 'spawn' ? '#7cff9a' : pingInfo(p.kind)[3];
      ctx.fillStyle = color; ctx.strokeStyle = color;
      const X = px(p.pos.x), Z = pz(p.pos.z);
      ctx.beginPath(); ctx.arc(X, Z, 5.5, 0, 7); ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X - 8, Z); ctx.lineTo(X + 8, Z); ctx.moveTo(X, Z - 8); ctx.lineTo(X, Z + 8); ctx.stroke();
      label(p.pos.x, p.pos.z, pingInfo(p.kind)[2] + ' ' + p.name, color);
    }
    if (this.redeployAt) {
      const { x, z } = this.redeployAt;
      ctx.save();ctx.translate(px(x),pz(z));ctx.fillStyle='#061d18';ctx.strokeStyle='#7dffc6';ctx.lineWidth=3;
      ctx.shadowColor='#000';ctx.shadowBlur=6;ctx.beginPath();ctx.arc(0,0,15,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.shadowBlur=0;ctx.fillStyle='#fff';ctx.fillRect(-3,-9,6,18);ctx.fillRect(-9,-3,18,6);
      ctx.restore();label(x,z-10/k,this.redeployAt.layer==='inside'?'室内部署':'表层部署','#9effd3');
    }
    const now=performance.now(), uav=pl && this.mode?.uavActive?.(pl.team);
    for(const e of this.bots) {
      if (!e.alive || !e.pos || e.hasState===false) continue;
      const ally=pl && e.team===pl.team && !this.mode?.ffa;
      const fire=e.revealT>0;
      if (!ally && !uav && !fire) continue;
      drawContact(ctx,px(e.pos.x),pz(e.pos.z),ally,fire,now);
    }
    if (pl?.alive) {
      const X = px(pl.pos.x), Z = pz(pl.pos.z);
      ctx.save(); ctx.translate(X, Z); ctx.rotate(-pl.yaw);
      ctx.fillStyle = '#d4f24a'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 6); ctx.lineTo(0, 2); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    this.zoneDial.draw(ctx,now);
  }
  alertGroup(g, pos) { if (this.mode && this.mode.alertGroup) this.mode.alertGroup(g, pos); }
  addBot(bot) { this.bots.push(bot); this.entities.push(bot); return bot; }
  removeBot(bot) {
    bot.dispose();
    this.bots = this.bots.filter(b => b !== bot);
    this.entities = this.entities.filter(b => b !== bot);
  }
  releasePickup(p) {
    if (!p.mesh.parent) return;
    this.scene.remove(p.mesh);
    // mergeStaticMeshes creates private geometry per drop; materials stay shared.
    p.mesh.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    if (this.nearPickup === p) this.nearPickup = null;
  }
  spawnPickup(weaponId, att, pos, mag, reserve) {
    const info = buildGun(weaponId, att || {}, 'none', { low: true, merge: true });
    const m = info.group;
    m.position.set(pos.x, (this.world ? this.world.groundHeight(pos.x, pos.z, pos.y + 1, 0.2) : 0) + 0.06, pos.z);
    m.rotation.set(0, Math.random() * 6, Math.PI / 2);
    this.scene.add(m);
    const p = { weaponId, att: att || {}, mesh: m, pos: m.position.clone(), baseY: m.position.y, mag, reserve, t: 0 };
    this.pickups.push(p);
    if (this.pickups.length > 14) this.releasePickup(this.pickups.shift());
    return p;
  }

  setThermal(on) {
    if (this.thermalOn === on) return;
    this.thermalOn = on;
    // 热像调色只在镜内由 updateOpticPass 控制；这里只切换敌人自发光，用于镜内重绘。
    if (!this._thermalMats) this._thermalMats = new Map();
    if (on) {
      // 士兵材质是跨模型共享的，必须按材质记录原始自发光；
      // 若按 mesh 记录，后面的 mesh 会把已改白的值当成原色，关闭热成像后永远恢复不了
      for (const b of this.bots) {
        b.model.root.traverse(o => {
          if (!o.isMesh || !o.material) return;
          for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
            if (m.emissive && !this._thermalMats.has(m)) this._thermalMats.set(m, [m.emissive.getHex(), m.emissiveIntensity]);
          }
        });
      }
      for (const m of this._thermalMats.keys()) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 3; }
    } else {
      for (const [m, em] of this._thermalMats) { m.emissive.setHex(em[0]); m.emissiveIntensity = em[1]; }
      this._thermalMats.clear();
    }
  }

  // ---------- 主循环 ----------
  updateOpticPass() {
    const pass = this.opticPass, pl = this.player;
    const gu = this.grade?.uniforms;
    if (gu) { gu.thermal.value = 0; gu.lensFade.value = 0; }
    if (!pass) return;
    pass.enabled = false;
    pass.thermal = false;
    pass.mask.shape = 0;
    if (this.vmPass) this.vmPass.scopeClip = false;
    if (!this.scene || this.state !== 'play' || this.editingKit || this.playMode === 'spectator') return;
    if (!pl?.alive || this.paused || this.menu?.overlayOpen || !this.vmPass?.enabled) return;
    const ws = pl.ws, w = ws?.w;
    if (!w || ws.adsT <= 0.85 || pl.thirdPerson || pl.mounted) return;
    const highLens = ws.usesOpticLens && !!this.scopeState;
    const reflexLens = ws.usesReflexLens && !this.scopeState;
    if (!highLens && !reflexLens) return;
    const W = window.innerWidth, H = window.innerHeight;
    let cx, cy, hx, hy;
    if (highLens) {
      // 高倍瞄具共用 DOM 镜圈：放大区域与镜口严格同圆心同半径。
      // 中心直接取本帧 scopeSwayX/Y（与 hud.update 写镜圈 transform 用的是同一帧值），
      // 避免读 getBoundingClientRect 拿到上一帧位置、快速摆动时遮罩落后镜圈一帧而错位。
      const hole = document.getElementById('scope')?.querySelector('.scope-hole');
      if (!hole) return;
      const scale=Number(getComputedStyle(document.getElementById('hud')).zoom)||1;
      const bw = hole.offsetWidth*scale, bh = hole.offsetHeight*scale;
      if (bw < 2 || bh < 2) return;
      cx = 0.5 + ws.scopeSwayX * scale / W; cy = 0.5 - ws.scopeSwayY * scale / H;
      hx = bw / 2 / W; hy = bh / 2 / H;
    } else {
      // 红点/全息：按枪模 3D 镜片投影到屏幕的范围做遮罩，找回镜片实体开口。
      const lens = w.info?.lens, geo = lens?.geometry?.parameters;
      if (!geo || !(geo.width > 0) || !(geo.height > 0)) return;
      lens.updateWorldMatrix(true, false);
      this.vmCamera.updateMatrixWorld(true);
      const lw = geo.width / 2, lh = geo.height / 2, v = _lensV;
      let minX = 1, maxX = -1, minY = 1, maxY = -1;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.set(sx * lw, sy * lh, 0).applyMatrix4(lens.matrixWorld).project(this.vmCamera);
        if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) return;
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
      }
      if ((maxX - minX) * W * 0.5 < 2 || (maxY - minY) * H * 0.5 < 2) return;
      cx = (minX + maxX) * 0.25 + 0.5; cy = (minY + maxY) * 0.25 + 0.5;
      hx = (maxX - minX) * 0.25; hy = (maxY - minY) * 0.25;
      // Inverse planar projection: resolve each fragment in the moving glass plane.
      const m=this._glassMatrix??=new THREE.Matrix4();
      m.multiplyMatrices(this.vmCamera.projectionMatrix,this.vmCamera.matrixWorldInverse).multiply(lens.matrixWorld);
      const e=m.elements,inv=pass.uniforms.inverseLens.value;
      inv.set(e[0]*lw,e[4]*lh,e[12],e[1]*lw,e[5]*lh,e[13],e[3]*lw,e[7]*lh,e[15]);
      if(e[15]<=0||Math.abs(inv.determinant())<1e-14)return;
      inv.invert();
      pass.uniforms.curvature.value=({prism:1.0,micro:.38,wide:.18,open:.04,closed:.04})[lens.userData.aperture]??.32;
      pass.mask.shape = 1;
    }
    const zc = pass.zoomCamera;
    zc.position.copy(this.camera.position);
    zc.quaternion.copy(this.camera.quaternion);
    zc.aspect = this.camera.aspect; zc.near = this.camera.near; zc.far = this.camera.far;
    zc.fov = pl.aimFov ?? this.camera.fov;
    zc.updateProjectionMatrix(); zc.updateMatrixWorld(true);
    pass.scene = this.scene; pass.world = this.world;
    pass.polar = !!(w.stats?.polar && this.world?.storm && !this.world.clearView);
    pass.thermal = this.scopeState === 'thermal';
    pass.mask.cx = cx; pass.mask.cy = cy;
    pass.mask.hx = hx; pass.mask.hy = hy; pass.mask.fade = 1;
    pass.mask.feather = Math.max(0.004, Math.min(0.12, 1.5 / Math.max(1, Math.min(hx * W, hy * H))));
    // 按瞄具类型差异化筒壁纵深、出瞳与视差；仅高倍镜圆形镜口（shape=0）启用，红点/全息不变。
    if (highLens && pass.mask.shape === 0) {
      const st = this.scopeState;
      const depth = st === 'sniper' ? 1.0 : st === 'thermal' ? 0.9 : 0.62;        // 狙击镜筒最深，ACOG 更通透
      const parAmt = st === 'sniper' ? 0.018 : st === 'thermal' ? 0.014 : 0.008;  // 克制的出瞳视差，避免快速摆动时镜内画面漂移
      const eyeR = st === 'sniper' ? 0.52 : st === 'thermal' ? 0.48 : 0.62;       // 出瞳黑影半径
      pass.uniforms.optics.value.set(depth, parAmt, eyeR);
      // 出瞳阴影与镜内视差只做极轻微的反向随动，保证快速摆动时镜内画面稳定、不产生摇晃感。
      const sx = ws.scopeSwayX / Math.max(1, W * 0.5), sy = ws.scopeSwayY / Math.max(1, H * 0.5);
      pass.uniforms.eyeShift.value.set(0.055 - sx * 0.06, 0.04 + sy * 0.06);
      pass.uniforms.parallax.value.set(-sx * 0.25, -sy * 0.25);
    }
    if (gu) {
      gu.lensMask.value.set(cx, cy, hx, hy);
      gu.lensFeather.value = pass.mask.feather;
      gu.lensFade.value = 1;
      gu.thermal.value = pass.thermal ? 1 : 0;
    }
    pass.uniforms.sampleScale.value=reflexLens&&!pass.polar ? Math.tan(zc.fov*Math.PI/360)/Math.tan(this.camera.fov*Math.PI/360) : 1;
    pass.enabled = true;
    // 高倍镜圆形镜口内由目镜筒遮挡枪身，只保留放大世界；红点/全息（shape=1）保持原样。
    if (this.vmPass) this.vmPass.scopeClip = highLens && pass.mask.shape === 0;
  }
  updateLensPass() {
    const pass = this.lensPass, pl = this.player;
    if (!pass) return;
    pass.enabled = false;
    if (this.opticPass?.enabled) return;
    if (!this.world?.storm || this.world.clearView) return;
    if (this.state !== 'play' || this.editingKit || this.playMode === 'spectator') return;
    if (!pl?.alive || this.paused || this.menu?.overlayOpen || !this.vmPass?.enabled) return;
    const w = pl.ws?.w;
    if (!w?.stats?.polar || pl.ws.adsT <= 0.45) return;
    const lens = w.info?.lens, geo = lens?.geometry?.parameters;
    if (!geo || !(geo.width > 0) || !(geo.height > 0)) return;
    lens.updateWorldMatrix(true, false);
    this.vmCamera.updateMatrixWorld(true);
    const hw = geo.width / 2, hh = geo.height / 2, v = _lensV;
    let minX = 1, maxX = -1, minY = 1, maxY = -1;
    for (const [sx, sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      v.set(sx * hw, sy * hh, 0).applyMatrix4(lens.matrixWorld).project(this.vmCamera);
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) return;
      minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    }
    if (maxX <= -1 || minX >= 1 || maxY <= -1 || minY >= 1) return;
    const cw = window.innerWidth, ch = window.innerHeight;
    const x = Math.max(0, (minX * 0.5 + 0.5) * cw), y = Math.max(0, (minY * 0.5 + 0.5) * ch);
    const x2 = Math.min(cw, (maxX * 0.5 + 0.5) * cw), y2 = Math.min(ch, (maxY * 0.5 + 0.5) * ch);
    if (x2 - x < 2 || y2 - y < 2) return;
    pass.rect = { x, y, w: x2 - x, h: y2 - y };
    pass.scene = this.scene;
    pass.camera = this.camera;
    pass.world = this.world;
    pass.enabled = true;
  }
  frame(now=performance.now()) {
    this._pendingFrameDt = Math.min(0.1, (this._pendingFrameDt || 0) + this.clock.getDelta());
    const limit = this.settings.frameLimit || 0;
    // Compare against a phase-locked presentation deadline. Late callbacks do not skip the next vsync.
    if(limit && this._lastRenderedAt && this._pacedLimit===limit){
      const period=1000/limit;
      if(now+1<this._nextFrame && !(this.state==='play'&&(this.tapped('fire')||this.tapped('ads'))))return;
      this._nextFrame=Math.abs(now-this._nextFrame)>period*.8?now+period:this._nextFrame+period;
    }else this._nextFrame=limit?now+1000/limit:0;
    this._pacedLimit=limit;
    this._lastRenderedAt = now;
    // Commit at the next rendered frame, not inside a menu click between presents.
    if(this.qualityPending){this.qualityPending=false;this.applyQuality();}
    const dt = Math.min(0.05, this._pendingFrameDt);
    this._pendingFrameDt = 0;
    if (this.state==='director') {
      this.director.update(dt);
    } else if (this.state === 'play' && !this.editingKit) {
      const inp = this.snapshotInput();
      // 记分板：按绑定键按住显示（走 down 判定，键盘或鼠标键都能绑）
      const wantSb = !this.paused && !this.menu.overlayOpen && this.down('scoreboard');
      if (wantSb !== this._sbOn) { this._sbOn = wantSb; this.hud.showScoreboard(wantSb); }
      if (!this.paused && this.playMode!=='spectator') this.wheel.step(dt, inp);
      // 开地图时对战继续推进，绝不把按住选点当作对战输入。
      if (this.tacOpen) {
        if (!this.tacPaused && this.mode?.useStreak) this.update(dt,{mdx:0,mdy:0,streak:-1});
        if (this.tacOpen) this.updateTacMap();
      } else {
        const live=frameInput(this,inp);
        if(live)this.update(dt,live);
      }
      this.renderPass.scene = this.scene; this.renderPass.camera = this.camera; this.vmPass.enabled = !!(this.player && this.player.alive && this.playMode!=='spectator' && !this.player.mounted && !this.player.thirdPerson && this.player.ride?.type!=='ladder');
    } else if (this.state === 'menu'||this.editingKit) {
      this.snapshotInput();
      this.menu.update(dt);
      this.renderPass.scene = this.menu.scene3d; this.renderPass.camera = this.menu.camera3d; this.vmPass.enabled = false;
      this.grade.uniforms.nvg.value = 0; this.grade.uniforms.hurt.value = 0; this.grade.uniforms.thermal.value = 0; this.grade.uniforms.wp.value = 0;
    }
    this.grade.uniforms.time.value = performance.now() * 0.001;
    if(this.editingKit)this.grade.uniforms.roll.value=0;
    this.lightField.prepare(this);if(this.editingKit)this.lightField.enabled=false;
    this.updateOpticPass();
    this.updateLensPass();
    if(this.ending&&this.tape)finishTape(this);
    recordFrame(this,'before',now);
    this.renderScene(dt);
    recordFrame(this,'after',now);
  }
  renderScene(dt) {
    viewActors(this);
    const fx=this.grade.uniforms;
    fx.outsideBlur.value=this.opticPass.enabled&&!this.opticPass.mask.shape?1:0;
    fx.smokeCover.value=this.state==='play'&&!this.editingKit?this.effects.coverAt(this.camera.position):0;
    fx.gradeOn.value=fx.outsideBlur.value||fx.smokeCover.value||this.quality.id!=='lite'||fx.nvg.value>0||fx.thermal.value>0||fx.hurt.value>0||
      fx.wp.value>0||fx.shock.value>0||Math.abs(fx.roll.value)>.00001 ? 1 : 0;
    const optic=this.opticPass,wide=this.renderPass.camera;
    const scoped=optic.enabled&&!optic.mask.shape&&!optic.thermal&&!optic.polar;
    if(scoped){
      // Full resolution goes to the zoomed world. The defocused periphery has a separate small budget.
      const r=this.renderer,w=320,h=Math.max(64,Math.round(w/wide.aspect));
      const rt=optic.periphery??=new THREE.WebGLRenderTarget(w,h,{type:this.composer.readBuffer.texture.type});
      const now=performance.now();
      if(!optic.live||rt.height!==h||now-optic.lastWide>95||wide.quaternion.angleTo(optic.wideQ)>.19||wide.position.distanceToSquared(optic.wideP)>2.25){
        rt.setSize(w,h);
        const before=r.getRenderTarget(),auto=r.autoClear,shadows=r.shadowMap.autoUpdate;
        try {
          r.shadowMap.autoUpdate=false;r.autoClear=true;r.setRenderTarget(rt);r.render(this.scene,wide);
        }finally{r.setRenderTarget(before);r.autoClear=auto;r.shadowMap.autoUpdate=shadows;}
        optic.lastWide=now;(optic.wideQ??=new THREE.Quaternion()).copy(wide.quaternion);
        (optic.wideP??=new THREE.Vector3()).copy(wide.position);
      }
      this.renderPass.camera=optic.zoomCamera;
    }
    optic.live=scoped;
    try {this.composer.render(dt);} finally {this.renderPass.camera=wide;}
  }
  update(dt, inp) {
    this.time += dt;
    this.audio.world=this.world;
    this.pathBudget = this.world && this.world.half > 150 ? 1 : 3;
    if (this.noises.length) this.noises = this.noises.filter(n => this.time - n.t < 0.6);
    const pl = this.player;
    if (pl) {
      if (pl.alive) {
        if(this.filmView===3){pl.update(dt,{mdx:0,mdy:0,streak:-1});}
        else if(this.flyMode)fly(this,dt,{...inp,jump:this.down('jump'),descend:this.down('crouch')||!!this.input.keys.ControlLeft||!!this.input.keys.ControlRight});
        else if(!inp.suspended)pl.update(dt, inp);
        else {pl.updateSupplies(dt);pl.updateCamera(dt);pl.ws.updateViewmodel(dt,inp);}
      } else {
        // 死亡视角
        const cam = this.camera;
        cam.position.y = damp(cam.position.y, pl.pos.y + 0.4, 3, dt);
        const k = this.deathKiller;
        if (k && k.pos) { _deathTgt.copy(k.pos); _deathTgt.y += 1.2; _deathMat.lookAt(cam.position, _deathTgt, _deathUp); _deathQ.setFromRotationMatrix(_deathMat); cam.quaternion.slerp(_deathQ, 1 - Math.exp(-2 * dt)); }
        pl.updateAvatar?.(dt);
        this.audio.setListener(cam.position, pl.yaw);
        // 死亡时强制退出倍镜状态：否则热成像滤镜/镜圈遮罩会一直停在死亡画面上
        this.scopeState = null;
      }
      // NVG
      if (pl.alive && inp.nvgPressed && canNight(this)) {
        this.nvg = !this.nvg;
        this.audio.tone(this.nvg ? 2400 : 1600, 0.15, 0.1, 'sine', null, this.nvg ? 1.5 : 0.6);
      }
      this.grade.uniforms.nvg.value = this.nvg && pl.alive ? 1 : 0;
      const nvgHide = !(this.nvg && pl.alive);
      if (this._nvgHidden !== nvgHide) {
        this._nvgHidden = nvgHide;
        (this._nvgEl || (this._nvgEl = document.getElementById('nvgFrame'))).classList.toggle('hidden', nvgHide);
      }
      this.renderer.toneMappingExposure = this.world.env.exposure ?? 1;
      this.grade.uniforms.hurt.value = pl.alive ? Math.max(0, 1 - pl.hp / pl.maxHp - 0.2) : 0.8;
    }
    this.botFrame=(this.botFrame||0)+1;
    for (const b of this.bots) b.advance?b.advance(dt):b.update(dt);
    for (const p of this.projectiles) p.update(dt);
    if (this.projectiles.some(p => !p.alive)) this.projectiles = this.projectiles.filter(p => p.alive);
    // 拾取
    if (!this.tacOpen && this.playMode!=='spectator' && !inp.suspended && !pl?.ride) this.updatePickups(dt, inp);
    this.updatePings(dt);
    if (this.mode)this.mode.update(dt,this.playMode==='spectator'?{mdx:0,mdy:0,streak:-1}:inp);
    if (pl?.alive && pl.travelHint) {
      const up=this.bindLabel('fwd'),down=this.bindLabel('back');
      const text=pl.ride?.type==='elevator' ? (pl.ride.phase==='call'?'电梯到站中':pl.ride.phase==='exit'?'电梯已到站':pl.ride.stop?'本层停靠':`电梯 · <b>${this.bindLabel('interact')}</b> 本层停靠`) : pl.ride ? (pl.ride.type==='ladder'?`<b>${up} / ${down}</b>上下 · `:'滑行中 · ')+`<b>${this.bindLabel('jump')}</b>跳离` : `<b>${this.bindLabel('interact')}</b>${pl.travelHint}`;
      const r=pl.ride;
      this.hud.prompt(r?.type==='elevator'?`<b>${r.floor===r.link.lift.stops.length-1?'RF':(r.floor+1)+'F'}</b> ${r.delta<0?'↓':'↑'} · ${text}`:text);
    }
    if (this.world.storm) {
      const clear = !!(pl?.alive && (this.time < this.mode?.clearUntil || pl.hasPerk('snowSight')));
      if (this.world.clearView !== clear) { this.world.clearView = clear; this.world.setClarity(clear); }
    }
    if(this.filmView>=2)filmingCamera(this,dt,inp);
    dangerGlow(this);
    this.world.update(dt, this.time, this.camera.position);
    this.effects.update(dt, this.camera.position);
    this.grade.uniforms.shock.value=this.shockLevel||0;
    const age=this.time-(this.waveStart??0);
    if(age>2.2)this.waveTilt=0;
    this.grade.uniforms.roll.value=(this.waveTilt||0)*(this.waveSide||1)*.178*Math.exp(-age*2.45)*Math.sin(age*10.6);
    this.shockLevel=Math.max(0,(this.shockLevel||0)-dt*.29);
    // 投掷抛物线（只有拔销待投时才画）
    if (this.throwArc && !this.tacOpen) this.throwArc.update();
    this.hud.update(dt);this.tape?.sample();
    if(this.playMode==='spectator'){const xh=this._xhairEl||(this._xhairEl=document.getElementById('crosshair'));if(xh&&xh.style.display!=='none')xh.style.display='none';this.hud.prompt(null);}
  }
  updatePickups(dt, inp) {
    const pl = this.player;
    let near = null, nd = 1.8;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.t += dt;
      if (p.t > 30) { this.releasePickup(p); this.pickups.splice(i, 1); continue; }
      // 掉落武器缓慢自转并轻微浮动，方便发现
      p.mesh.rotation.y += dt * 0.7;
      p.mesh.position.y = p.baseY + Math.sin(p.t * 2.2) * 0.035;
      if (!pl || !pl.alive || Math.abs(p.pos.y - pl.pos.y) > 1.65) continue;
      const dx = p.pos.x - pl.pos.x, dz = p.pos.z - pl.pos.z;
      if (dx * dx + dz * dz >= 1.8 * 1.8) continue;
      const d = Math.sqrt(dx * dx + dz * dz);
      // 相同武器自动拾取弹药
      const slot = pl.ws.slots.find(s => s.id === p.weaponId);
      if (slot && d < 1.3) {
        const add = Math.max(5, Math.floor((p.reserve ?? slot.stats.mag) * 0.5 + (p.mag || 0)));
        if (slot.reserve < slot.stats.reserve * 2) { slot.reserve = Math.min(slot.stats.reserve * 2, slot.reserve + add); this.hud.popup('+弹药 ' + add, '#ccc'); this.audio.click(2200, 0.05, 0.3); this.releasePickup(p); this.pickups.splice(i, 1); continue; }
      }
      if (!slot && d < nd) { near = p; nd = d; }
    }
    this.nearPickup = near;
    if (this.mode && this.mode.interactPrompt) return;
    if(pl?.alive&&!pl.mounted&&this.world.flatEntries){
      const cam=this.camera,dir=cam.getWorldDirection(new THREE.Vector3());
      const p=this.world.raycast(pl.eyePos(new THREE.Vector3()),dir,2.4)?.box.panel;
      if(p?.door){
        this.hud.prompt(`<b>F</b> 打开${p.kind}`);
        if(inp.interactPressed){this.world.alterPanel(p,0,true);inp.interactPressed=false;}
        return;
      }
    }
    if (near && pl && pl.alive) {
      const def = near.weaponId;
      this.hud.prompt(`<b>F</b>拾取 ${buildName(def)}`);
      if (inp.interactPressed) {
        const ws = pl.ws;
        const cur = ws.w;
        const isSecondary = WEAPONS[def]?.slot === 'secondary';
        let idx = ws.cur;
        if (ws.slots.length > 1) idx = isSecondary ? 1 : 0;
        if (ws.slots[idx] && ws.slots[idx].stats.type === 'pistol' && !isSecondary && ws.cur === 0) idx = 0;
        const old = ws.slots[idx];
        if (old) this.spawnPickup(old.id, old.att, pl.pos, old.mag, old.reserve);
        const st = { id: def, att: near.att, camo: 'none' };
        ws.replaceSlot(idx, st, near.mag ?? undefined, near.reserve ?? undefined);
        this.releasePickup(near); this.pickups = this.pickups.filter(p => p !== near);
        this.audio.ui('equip');
      }
    } else if (!this.mode || !this.mode.interactPrompt) this.hud.prompt(null);
  }
}

function buildName(id) { return WEAPONS[id] ? WEAPONS[id].name : id; }

await store.init();
const game = new Game();
window.game = game;
game.init().catch(e => {
  console.error(e);
  document.getElementById('loadText').textContent = /webgl|context/i.test(e.message)
    ? '需要 WebGL 2。请在 Edge / Chrome 开启硬件加速，更新显卡驱动后重启浏览器。 WebGL 2 required: enable hardware acceleration and update graphics drivers.'
    : '初始化失败 / Startup failed: ' + e.message;
});