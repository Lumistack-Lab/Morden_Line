import { qualityOf } from './quality.js';
// 寒霜专用天气。用相机附近的周期空间循环雪粒，移动时雪花保持世界坐标。
import * as THREE from 'three';
import { mulberry32 } from './util.js';

export function blizzard(w) {
  const fog = w.scene.fog;
  const density = w.def.env.fogDensity;
  const quality = w.game.settings.quality;
  const count = qualityOf(quality).snow;
  const rng = mulberry32(w.def.seed + 407);
  const geometry = new THREE.BufferGeometry();
  const seed = new Float32Array(count * 3);
  for (let i = 0; i < seed.length; ++i) seed[i] = rng();
  geometry.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  const roofs = w.indoorRects.filter(r => r.roofY);
  const wind = new THREE.Vector3();
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    defines: { ROOFS: roofs.length },
    uniforms: {
      wind: { value: wind }, time: { value: 0 }, strength: { value: 1 },
      roofs: { value: roofs.map(r => new THREE.Vector4(r.x0 - 0.35, r.z0 - 0.35, r.x1 + 0.35, r.z1 + 0.35)) },
      heights: { value: roofs.map(r => r.roofY) },
    },
    vertexShader: `
      uniform vec3 wind;
      uniform float time, strength;
      #if ROOFS > 0
        uniform vec4 roofs[ROOFS];
        uniform float heights[ROOFS];
      #endif
      varying float alpha;
      void main() {
        float speed = 0.66 + 0.65 * position.y;
        vec3 span = vec3(48., 26., 48.);
        vec3 p = position * span + wind * speed;
        p.xz += vec2(sin(time*1.6 + 36.*position.z), cos(time*1.2 + 50.*position.x)) * 0.46;
        vec3 delta = mod(p - cameraPosition + span*0.5, span) - span*0.5;
        p = delta + cameraPosition;
        float d = length(delta);
        alpha = strength * (0.45 + 0.48 * position.x) * smoothstep(0.35, 1.4, d)
            * (1. - smoothstep(17., 24., d)) * (1. - smoothstep(11., 13., abs(delta.y)));
        #if ROOFS > 0
          // 已淡出到完全透明的雪粒无需再逐个检查屋顶遮挡；命中后提前结束。
          if (alpha > 0.0) for (int i = 0; i < ROOFS; ++i) {
            if (p.y < heights[i] && all(greaterThanEqual(p.xz, roofs[i].xy)) &&
                all(lessThanEqual(p.xz, roofs[i].zw))) { alpha = 0.; break; }
          }
        #endif
        vec4 mv = viewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((19. + 35.*position.z) / max(0.4, -mv.z), 1.2, 19.);
      }`,
    fragmentShader: `
      varying float alpha;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float flake = 1. - smoothstep(0.07, 0.5, length(uv));
        gl_FragColor = vec4(0.87, 0.94, 1., alpha * flake);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  w.root.add(cloud);
  let clear = false;
  function setClarity(enabled, full = false) {
    clear = !!enabled;
    const strong = clear && !!full;
    geometry.setDrawRange(0, strong ? 0 : clear ? Math.floor(count * 0.18) : count);
    material.uniforms.strength.value = strong ? 0 : clear ? 0.36 : 1;
    if (fog) fog.density = strong ? 0.004 : clear ? 0.012 : density;
  }
  w.animated.push((time, dt) => {
    const gust = Math.sin(time * 0.69) + 0.46 * Math.sin(time * 1.83);
    wind.x += (6 + gust * 2.3) * dt;
    wind.y -= 3.9 * dt;
    wind.z += (1.6 + Math.sin(time * 0.51) * 2) * dt;
    material.uniforms.time.value = time;
    if (!clear && fog) fog.density = density * (1 + gust * 0.09);
  });
  return { setClarity, dispose: () => material.dispose() };
}
