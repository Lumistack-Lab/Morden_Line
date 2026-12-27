import { rain } from './rain.js';
import { qualityOf } from './quality.js';
import { Debris } from './artDebris.js';
// 视觉特效：粒子、曳光弹、弹孔、爆炸、天气
import * as THREE from 'three';
import { particleTex, smokeNoiseTex } from './textures.js';
import { rand } from './util.js';

class Particles {
  constructor(scene, max, tex, additive) {
    this.max = max; this.list = [];
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max); this.rot = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('acolor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('asize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('arot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g; g.setDrawRange(0,0);
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, scale: { value: 600 }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
      vertexShader: `attribute vec4 acolor; attribute float asize; attribute float arot; varying vec4 vC; varying float vR; varying float vFog; uniform float scale; uniform float fogDensity;
        void main(){ vC = acolor; vR = arot; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = asize * scale / max(0.1, -mv.z); float d = length(mv.xyz); vFog = 1.0 - exp(-fogDensity*fogDensity*d*d); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; varying vec4 vC; varying float vR; varying float vFog;
        void main(){ vec2 uv = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); uv = vec2(c*uv.x - s*uv.y, s*uv.x + c*uv.y) + 0.5; vec4 t = texture2D(map, uv); vec3 col = vC.rgb * t.rgb; ${additive ? 'col *= (1.0 - vFog);' : 'col = mix(col, fogColor, vFog);'} gl_FragColor = vec4(col, t.a * vC.a); if (gl_FragColor.a < 0.003) discard; }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mat = m;
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
  }
  emit(p) {
    if (this.list.length >= this.max) this.list.shift();
    p.age = 0; p.rot = p.rot ?? Math.random() * 6.28; p.vr = p.vr ?? 0;
    this.list.push(p);
  }
  update(dt, scene) {
    const L = this.list;
    if (!L.length) { if (this.geo.drawRange.count !== 0) this.geo.setDrawRange(0, 0); return; }
    if (scene.fog) { this.mat.uniforms.fogColor.value.copy(scene.fog.color); this.mat.uniforms.fogDensity.value = scene.fog.density; }
    let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= (p.g || 0) * dt;
      const dr = Math.exp(-(p.drag || 0) * dt);
      p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      p.rot += p.vr * dt;
      L[w++] = p;
    }
    L.length = w;
    const n = Math.min(w, this.max);
    for (let i = 0; i < n; i++) {
      const p = L[i], k = p.age / p.life;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      const a = p.a0 * (p.fadeIn ? Math.min(1, k / p.fadeIn) : 1) * (1 - Math.pow(k, p.fadePow || 1));
      const ck = p.c1 ? k : 0;
      this.col[i * 4] = p.c1 ? p.c0[0] + (p.c1[0] - p.c0[0]) * ck : p.c0[0];
      this.col[i * 4 + 1] = p.c1 ? p.c0[1] + (p.c1[1] - p.c0[1]) * ck : p.c0[1];
      this.col[i * 4 + 2] = p.c1 ? p.c0[2] + (p.c1[2] - p.c0[2]) * ck : p.c0[2];
      this.col[i * 4 + 3] = a;
      this.size[i] = p.s0 + (p.s1 - p.s0) * k;
      this.rot[i] = p.rot;
    }
    this.geo.setDrawRange(0, n);
    if (n) for (const k of ['position','acolor','asize','arot']) {
      const a=this.geo.attributes[k];
      a.clearUpdateRanges(); a.addUpdateRange(0,n*a.itemSize); a.needsUpdate=true;
    }
  }
  clear() { this.list.length = 0; this.geo.setDrawRange(0,0); }
}

export class Effects {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.texSoft = particleTex('soft');
    this.texSmoke = particleTex('smoke');
    this.texSmokeNoise = smokeNoiseTex();
    this.texFlash = particleTex('flash');
    this.texDecal = particleTex('decal');
    this.texScorch = particleTex('scorch');
    this.add = new Particles(this.scene, 2500, this.texSoft, true);
    this.smoke = new Particles(this.scene, 1800, this.texSmoke, false);
    this.fires = [];
    this.smokeClouds = [];
    // 曳光弹
    const MAXT = 128;
    this.tracers = [];
    const tg = new THREE.BufferGeometry();
    this.tpos = new Float32Array(MAXT * 6); this.tcol = new Float32Array(MAXT * 6);
    tg.setAttribute('position', new THREE.BufferAttribute(this.tpos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('color', new THREE.BufferAttribute(this.tcol, 3).setUsage(THREE.DynamicDrawUsage));
    this.tgeo = tg; this.MAXT = MAXT; tg.setDrawRange(0,0);
    this.debris=new Debris(game);
    const tl = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    tl.frustumCulled = false; this.scene.add(tl); this.tline = tl;
    // 弹孔：按材质合批为 InstancedMesh，避免最多 160 次独立绘制调用
    this.decals = [];
    this.decalGeo = new THREE.PlaneGeometry(1, 1);
    this.decalMat = new THREE.MeshBasicMaterial({ map: this.texDecal, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.scorchMat = new THREE.MeshBasicMaterial({ map: this.texScorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.bloodMat = new THREE.MeshBasicMaterial({ map: this.texDecal, color: 0x7a0000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this._decalPools = new Map();
    this._decalDummy = new THREE.Object3D();
    this._decalTmp = new THREE.Matrix4();
    this._fxGroup = null;
    // 动态光源池
    this.lights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffa050, 0, 12, 2);
      this.scene.add(l); this.lights.push({ l, t: 0, max: 0, dur: 0.1 });
    }
    // 弹壳：实例化合批（最多 25 个）
    this.shells = [];
    this.shellGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.025, 6);
    this._shellMesh = null;
    this._shellDummy = new THREE.Object3D();
    this.weather = null;
  }
  _fxRoot() {
    if (!this._fxGroup) { this._fxGroup = new THREE.Group(); this._fxGroup.name = 'fxInstances'; this.scene.add(this._fxGroup); }
    return this._fxGroup;
  }
  _decalPool(material) {
    let pool = this._decalPools.get(material);
    if (!pool) {
      const mesh = new THREE.InstancedMesh(this.decalGeo, material, 160);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.userData.keep = true;
      this._fxRoot().add(mesh);
      pool = { mesh, count: 0, items: [] };
      this._decalPools.set(material, pool);
    }
    return pool;
  }

  setBudget(q) {
    this.weather?.budget?.(q.id);
    this.debris.budget(q.chips||0);
    this.flashPool=this.lights.slice(0,q.flashes);
    this.lights.forEach((s,i)=>{s.l.visible=i<q.flashes;});
  }
  flashLight(pos, color, intensity, dur, dist = 12) {
    const pool=this.flashPool||this.lights;
    if (!pool.length) return;
    const slot=pool.find(x=>x.t<=0)||pool.reduce((a,b)=>a.t/a.dur<b.t/b.dur?a:b);
    slot.l.position.copy(pos); slot.l.color.set(color); slot.l.distance = dist;
    slot.max = intensity; slot.t = dur; slot.dur = dur;
  }

  muzzle(pos, dir, big = 1, light = true) {
    this.game.tape?.event(0,pos,dir);
    for (let i = 0; i < 3; i++) {
      const s = rand(2, 5) * 0.4;
      this.add.emit({ x: pos.x + dir.x * i * 0.05, y: pos.y + dir.y * i * 0.05, z: pos.z + dir.z * i * 0.05, vx: dir.x * s, vy: dir.y * s, vz: dir.z * s, life: 0.05, s0: 0.25 * big, s1: 0.4 * big, c0: [4, 2.6, 1.2], a0: 1 });
    }
    this.smoke.emit({ x: pos.x, y: pos.y, z: pos.z, vx: dir.x * 1.5 + rand(-0.2, 0.2), vy: 0.4, vz: dir.z * 1.5, life: 0.8, s0: 0.1, s1: 0.6, c0: [0.7, 0.7, 0.7], a0: 0.12 * big, drag: 2 });
    if (light) this.flashLight(pos, 0xffb060, 3 * big, 0.05, 8);
  }

  tracer(from, to, color = [1.6, 1.2, 0.6]) {
    this.game.tape?.event(1,from,to);
    const len = from.distanceTo(to);
    if (len < 2) return;
    if (this.tracers.length >= this.MAXT) this.tracers.shift();
    this.tracers.push({ a: from.clone(), d: to.clone().sub(from).normalize(), len, t: 0, speed: 350, c: color });
  }

  impact(point, normal, matName = 'concrete', permanentSurface=true) {
    if(normal.y>.9&&this.weather?.splash?.(point,'bullet'))return;
    const soft = /sand|dirt|grass|snow|plaster|sandbag/.test(matName);
    const metal = /metal|container|Metal|steel/.test(matName);
    const wood = /wood|crate/.test(matName);
    if (!soft) this.debris.emit(point,normal,metal ? 'metal' : wood ? 'wood' : 'stone');
    const n = normal;
    if (metal) {
      for (let i = 0; i < 8; i++) this.add.emit({ x: point.x, y: point.y, z: point.z, vx: n.x * rand(1, 4) + rand(-2, 2), vy: n.y * rand(1, 4) + rand(0, 3), vz: n.z * rand(1, 4) + rand(-2, 2), g: 9.8, life: rand(0.15, 0.4), s0: 0.03, s1: 0.01, c0: [4, 2.8, 1.2], a0: 1 });
    }
    const col = matName.includes('snow') ? [0.95, 0.97, 1] : matName.includes('sand') || matName.includes('plaster') ? [0.75, 0.62, 0.45] : wood ? [0.5, 0.36, 0.22] : [0.55, 0.53, 0.5];
    const cnt = soft ? 6 : 4;
    for (let i = 0; i < cnt; i++) this.smoke.emit({ x: point.x + n.x * 0.05, y: point.y + n.y * 0.05, z: point.z + n.z * 0.05, vx: n.x * rand(0.5, 2.5) + rand(-0.4, 0.4), vy: n.y * rand(0.5, 2) + rand(0, 0.8), vz: n.z * rand(0.5, 2.5) + rand(-0.4, 0.4), g: 1.5, drag: 3, life: rand(0.5, 1.1), s0: 0.08, s1: soft ? 0.7 : 0.45, c0: col, a0: soft ? 0.55 : 0.4 });
    for (let i = 0; i < 4; i++) this.smoke.emit({ x: point.x, y: point.y, z: point.z, vx: n.x * rand(2, 5) + rand(-2, 2), vy: rand(1, 4), vz: n.z * rand(2, 5) + rand(-2, 2), g: 12, life: 0.5, s0: 0.035, s1: 0.03, c0: col.map(c => c * 0.6), a0: 1, floor: 0 });
    if(permanentSurface)this.decal(point, n, 0.09 + Math.random() * 0.04, this.decalMat);
  }
  // 金属靶面火花（不带弹孔贴花，避免靶子移动/倒下后残留悬空弹孔）
  spark(point, normal) {
    const n = normal || { x: 0, y: 1, z: 0 };
    for (let i = 0; i < 9; i++) this.add.emit({
      x: point.x, y: point.y, z: point.z,
      vx: n.x * rand(1, 4) + rand(-2.2, 2.2), vy: n.y * rand(1, 4) + rand(0, 2.5), vz: n.z * rand(1, 4) + rand(-2.2, 2.2),
      g: 9.8, life: rand(0.12, 0.35), s0: 0.05, s1: 0.01, c0: [4, 2.8, 1.2], a0: 1,
    });
    this.smoke.emit({ x: point.x, y: point.y, z: point.z, vx: n.x * 0.8, vy: 0.3, vz: n.z * 0.8, life: 0.3, s0: 0.1, s1: 0.35, c0: [0.5, 0.5, 0.5], a0: 0.25, drag: 3 });
  }

  blood(point, dir, head = false) {
    for (let i = 0; i < (head ? 14 : 8); i++) this.smoke.emit({ x: point.x, y: point.y, z: point.z, vx: dir.x * rand(0.5, 3) + rand(-1, 1), vy: rand(-0.5, 1.5), vz: dir.z * rand(0.5, 3) + rand(-1, 1), g: 6, drag: 2, life: rand(0.25, 0.6), s0: 0.06, s1: head ? 0.35 : 0.25, c0: [0.45, 0.02, 0.02], a0: 0.85 });
  }
  decal(point, normal, size, material) {
    let rec;
    if (this.decals.length >= 160) {
      rec = this.decals.shift();
      const old = rec.pool;
      old.count--;
      const last = old.items[old.count];
      if (rec.slot < old.count) {
        old.items[rec.slot] = last; last.slot = rec.slot;
        old.mesh.getMatrixAt(old.count, this._decalTmp);
        old.mesh.setMatrixAt(rec.slot, this._decalTmp);
      }
      old.items.length = old.count;
      old.mesh.count = old.count; old.mesh.visible = old.count > 0;
      old.mesh.instanceMatrix.needsUpdate = true;
    } else rec = {};
    const pool = this._decalPool(material);
    const d = this._decalDummy;
    d.scale.setScalar(size);
    d.position.copy(point).addScaledVector(normal, 0.012);
    d.lookAt(point.x + normal.x, point.y + normal.y, point.z + normal.z);
    d.rotateZ(Math.random() * 6);
    d.updateMatrix();
    rec.pool = pool; rec.material = material; rec.slot = pool.count++;
    pool.items[rec.slot] = rec;
    pool.mesh.setMatrixAt(rec.slot, d.matrix);
    pool.mesh.count = pool.count; pool.mesh.visible = true;
    pool.mesh.instanceMatrix.needsUpdate = true;
    this.decals.push(rec);
  }
  explosion(pos, scale = 1) {
    this.game.tape?.event(2,pos,pos);
    const s = scale;
    this.debris.emit(pos,{x:0,y:1,z:0},'blast',s);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.28, e = Math.random() * 1.4, v = rand(2, 9) * s;
      this.add.emit({ x: pos.x, y: pos.y + 0.3, z: pos.z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + 1, vz: Math.sin(a) * Math.cos(e) * v, drag: 4, life: rand(0.25, 0.6), s0: rand(0.8, 1.5) * s, s1: rand(2, 3.5) * s, c0: [6, 3, 1], c1: [2, 0.4, 0.1], a0: 1, fadePow: 2 });
    }
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * 6.28, v = rand(3, 16) * s;
      this.add.emit({ x: pos.x, y: pos.y + 0.2, z: pos.z, vx: Math.cos(a) * v, vy: rand(3, 12), vz: Math.sin(a) * v, g: 14, life: rand(0.5, 1.2), s0: 0.06, s1: 0.03, c0: [5, 3, 1], a0: 1, floor: 0 });
    }
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * 6.28, v = rand(0.5, 3.5) * s;
      this.smoke.emit({ x: pos.x + rand(-0.5, 0.5), y: pos.y + rand(0, 1), z: pos.z + rand(-0.5, 0.5), vx: Math.cos(a) * v, vy: rand(1, 3.5), vz: Math.sin(a) * v, drag: 0.8, life: rand(2.5, 5), s0: 1.2 * s, s1: rand(4, 7) * s, c0: [0.18, 0.16, 0.15], c1: [0.4, 0.39, 0.38], a0: 0.7, fadeIn: 0.05 });
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.28, v = rand(2, 8);
      this.smoke.emit({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * v, vy: rand(4, 9), vz: Math.sin(a) * v, g: 14, life: rand(0.8, 1.5), s0: 0.12, s1: 0.1, c0: [0.1, 0.09, 0.08], a0: 1, floor: 0 });
    }
    this.flashLight(pos.clone().setY(pos.y + 1), 0xff9040, 60 * s, 0.35, 22 * s);
    this.decal(new THREE.Vector3(pos.x, 0.01, pos.z), new THREE.Vector3(0, 1, 0), 3.5 * s, this.scorchMat);
  }
  flashbang(pos) {
    this.add.emit({ x: pos.x, y: pos.y + 0.2, z: pos.z, vx: 0, vy: 0, vz: 0, life: 0.25, s0: 3, s1: 6, c0: [10, 10, 10], a0: 1 });
    this.flashLight(pos, 0xffffff, 80, 0.25, 20);
    for (let i = 0; i < 6; i++) this.smoke.emit({ x: pos.x, y: pos.y + 0.2, z: pos.z, vx: rand(-1, 1), vy: rand(0.2, 1), vz: rand(-1, 1), drag: 1, life: 2, s0: 0.3, s1: 1.8, c0: [0.8, 0.8, 0.8], a0: 0.35 });
  }
  smokeGrenade(pos, dur = 14) {
    // 体积烟雾壳：单层球壳 + 可平铺噪声，片元内两次采样，软边衰减，避免逐像素实时噪声高开销。
    this.cloudGeo??=new THREE.SphereGeometry(1,24,16);
    this.cloudMat??=new THREE.ShaderMaterial({
      uniforms:{
        map:{value:this.texSmokeNoise}, uTime:{value:0},
        color:{value:new THREE.Color(0x9ba1a7)},
        fogColor:{value:new THREE.Color()}, fogDensity:{value:0},
      },
      vertexShader:`varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vFog;
        uniform float fogDensity;
        void main(){
          vUv=uv;
          vec4 mv=modelViewMatrix*vec4(position,1.0);
          vN=normalize(normalMatrix*normal);
          vV=normalize(-mv.xyz);
          float d=length(mv.xyz);
          vFog=1.0-exp(-fogDensity*fogDensity*d*d);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`uniform sampler2D map; uniform float uTime,fogDensity; uniform vec3 color,fogColor;
        varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vFog;
        void main(){
          vec3 a=texture2D(map,vUv*vec2(2.0,1.2)+vec2(uTime*.012,uTime*.007)).rgb;
          vec3 b=texture2D(map,vUv*vec2(4.0,2.2)+vec2(-uTime*.019,uTime*.011)).rgb;
          float n=a.r*.65+b.g*.35;
          float density=smoothstep(.16,.78,n*.78+a.b*.22);
          float facing=abs(dot(normalize(vN),normalize(vV)));
          float edge=smoothstep(0.0,.36,facing);
          float alpha=clamp(density*edge*.88,0.0,.88);
          if(alpha<.012) discard;
          vec3 col=color*(.72+.5*n)+vec3(.05)*a.b;
          col=mix(col,fogColor,vFog);
          gl_FragColor=vec4(col,alpha);
        }`,
      transparent:true, depthWrite:false, side:THREE.FrontSide,
    });
    const core=new THREE.Mesh(this.cloudGeo,this.cloudMat);
    core.position.copy(pos);core.position.y+=1;core.visible=false;this.scene.add(core);
    this.smokeClouds.push({ core, pos: pos.clone(), r: 0, maxR: 5.5, t: 0, dur, emitAcc: 0 });
  }
  addFireSource(pos, r = 0.5, dur = Infinity, dmg = null) {
    const f = { pos: pos.clone(), r, t: 0, dur, dmg, acc: 0 };
    this.fires.push(f); return f;
  }
  prepareCombat() {
    this._decalPool(this.decalMat);
    this.prepareShell();
  }
  prepareShell() {
    if (!this._shellMesh) {
      const mesh = new THREE.InstancedMesh(this.shellGeo, this.game.mat('brass'), 25);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false;
      this._fxRoot().add(mesh);
      this._shellMesh = mesh;
    }
  }
  shell(pos, dir) {
    this.prepareShell();
    if (this.shells.length > 24) this.shells.shift();
    this.shells.push({
      p: pos.clone(),
      v: dir.clone().multiplyScalar(rand(1.5, 2.5)).add(new THREE.Vector3(0, rand(1.5, 2.5), 0)),
      t: 0, bounced: false, rx: 0, rz: 0,
    });
  }
  setWeather(kind) {
    if(this.weather?.dispose){this.weather.dispose();this.weather=null;}
    if (this.weather) { this.scene.remove(this.weather.obj); this.weather.obj.geometry.dispose(); this.weather.obj.material.dispose(); this.weather = null; }
    if (!kind) return;
    const q=qualityOf(this.game.settings.quality);
    if(kind==='rain'){this.weather=rain(this.scene,this.game.world,q.id);return;}
    const N=Math.ceil(Math.sqrt(q.snow/12400)*(kind==='snow'?4000:800)), R=30;
    {
      // 雪/尘在顶点着色器内循环，保留原 PointsMaterial 的采样、尺寸、色调与雾效
      const pos = new Float32Array(N * 3), phase = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = rand(-R, R); pos[i * 3 + 1] = rand(0, 20); pos[i * 3 + 2] = rand(-R, R);
        phase[i] = i;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
      const snow = kind === 'snow';
      const speed = snow ? 1.6 : 0.3, wind = snow ? 1.2 : 0.8;
      const uTime = { value: 0 };
      const m = new THREE.PointsMaterial({ map: this.texSoft, size: snow ? 0.09 : 0.05, color: snow ? 0xffffff : 0xd8c09a, transparent: true, opacity: snow ? 0.9 : 0.4, depthWrite: false, sizeAttenuation: true });
      m.onBeforeCompile = shader => {
        shader.uniforms.uTime = uTime;
        shader.uniforms.uWind = { value: wind };
        shader.uniforms.uRange = { value: R };
        shader.vertexShader = 'attribute float phase;\nuniform float uTime,uWind,uRange;\n' + shader.vertexShader.replace('#include <begin_vertex>',
          `#include <begin_vertex>
          transformed.y = mod(transformed.y - uTime * ${speed.toFixed(2)} * (0.6 + mod(phase, 5.0) * 0.15) + 20.0, 20.0);
          transformed.x = mod(transformed.x + uTime * uWind + 0.5 * (cos(phase) - cos(uTime + phase)) + uRange, 2.0 * uRange) - uRange;`);
      };
      const obj = new THREE.Points(g, m); obj.frustumCulled = false;
      this.scene.add(obj);
      this.weather = { kind, obj, pos, N, R, speed, mat: m, t: 0, uTime };
    }
  }
  update(dt, camPos) {
    // 光源
    for (const s of this.lights) {
      if (s.t > 0) { s.t -= dt; s.l.intensity = s.max * Math.max(0, s.t / s.dur); } else s.l.intensity = 0;
    }
    // 曳光
    let w = 0;
    const tp = this.tpos, tc = this.tcol;
    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      t.t += dt * t.speed;
      if (t.t - 3 > t.len) continue;
      this.tracers[w++] = t;
    }
    this.tracers.length = w;
    this.tgeo.setDrawRange(0,w*2);
    for (let i=0;i<w;i++) {
        const t = this.tracers[i];
        const a = Math.max(0, Math.min(t.len, t.t - 3)), b = Math.min(t.len, t.t);
        tp[i * 6] = t.a.x + t.d.x * a; tp[i * 6 + 1] = t.a.y + t.d.y * a; tp[i * 6 + 2] = t.a.z + t.d.z * a;
        tp[i * 6 + 3] = t.a.x + t.d.x * b; tp[i * 6 + 4] = t.a.y + t.d.y * b; tp[i * 6 + 5] = t.a.z + t.d.z * b;
        tc[i * 6] = t.c[0] * 0.3; tc[i * 6 + 1] = t.c[1] * 0.3; tc[i * 6 + 2] = t.c[2] * 0.3;
        tc[i * 6 + 3] = t.c[0]; tc[i * 6 + 4] = t.c[1]; tc[i * 6 + 5] = t.c[2];
    }
    if (w) for (const a of [this.tgeo.attributes.position,this.tgeo.attributes.color]) {
      a.clearUpdateRanges(); a.addUpdateRange(0,w*6); a.needsUpdate=true;
    }
    this.debris.update(dt);
    // 火
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.t += dt; f.acc += dt;
      if (f.t > f.dur) { this.fires.splice(i, 1); continue; }
      const rate = f.r > 1 ? 0.015 : 0.05;
      while (f.acc > rate) {
        f.acc -= rate;
        const a = Math.random() * 6.28, r = Math.random() * f.r;
        this.add.emit({ x: f.pos.x + Math.cos(a) * r, y: f.pos.y, z: f.pos.z + Math.sin(a) * r, vx: rand(-0.2, 0.2), vy: rand(1, 2.2), vz: rand(-0.2, 0.2), life: rand(0.4, 0.8), s0: 0.5, s1: 0.1, c0: [5, 2, 0.5], c1: [2, 0.3, 0.05], a0: 0.9 });
        if (Math.random() < 0.3) this.smoke.emit({ x: f.pos.x + Math.cos(a) * r, y: f.pos.y + 0.8, z: f.pos.z + Math.sin(a) * r, vx: rand(-0.2, 0.2), vy: rand(1, 1.8), vz: rand(-0.2, 0.2), life: rand(1.5, 3), s0: 0.4, s1: 1.8, c0: [0.1, 0.1, 0.1], a0: 0.35, fadeIn: 0.1 });
      }
      if (f.dmg) f.dmg(dt, f);
    }
    // 烟雾弹
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const c = this.smokeClouds[i];
      c.t += dt;
      c.r = Math.min(c.maxR, c.t * 9) * (c.t > c.dur - 2 ? Math.max(0, (c.dur - c.t) / 2) : 1);
      if (c.t > c.dur) { c.core.removeFromParent();this.smokeClouds.splice(i, 1); continue; }
      c.core.visible=c.r>.01;c.core.scale.set(c.r,c.r*.68,c.r);
      c.core.rotation.y+=dt*.05;
      // 体积壳已提供稳定遮挡；稀疏烟团只补轮廓与翻卷，降低半透明过绘制。
      c.emitAcc += dt * (c.t < 0.65 ? 1.5 : .65);
      while (c.emitAcc > 0.09 && c.t < c.dur - 2) {
        c.emitAcc -= 0.09;
        const a = Math.random() * 6.28, r = Math.random() * c.r * 0.8;
        this.smoke.emit({ x: c.pos.x + Math.cos(a) * r, y: c.pos.y + rand(0.2, 2.5), z: c.pos.z + Math.sin(a) * r, vx: rand(-0.3, 0.3), vy: rand(0, 0.3), vz: rand(-0.3, 0.3), drag: 0.5, life: 3.2, s0: 2.8, s1: 5.2, c0: [0.73, 0.76, 0.79], a0: 0.55, fadeIn: 0.08 });
      }
    }
    if (this.smokeClouds.length && this.cloudMat) {
      const u = this.cloudMat.uniforms;
      u.uTime.value += dt;
      if (this.scene.fog) { u.fogColor.value.copy(this.scene.fog.color); u.fogDensity.value = this.scene.fog.density; }
    }
    // 弹壳
    const sm = this._shellMesh;
    if (sm) {
      const n = this.shells.length;
      if (n) {
        const world = this.game.world;
        for (let i = 0; i < n; i++) {
          const s = this.shells[i];
          if (s.t <= 3) {
            s.t += dt;
            if (s.t <= 3) {
              s.v.y -= 9.8 * dt;
              s.p.addScaledVector(s.v, dt);
              s.rx += dt * 20; s.rz += dt * 15;
              const floor = world ? world.groundHeight(s.p.x, s.p.z, s.p.y, 0.01) : 0;
              if (s.p.y < floor + 0.005) { s.p.y = floor + 0.005; s.v.multiplyScalar(0.3); s.v.y = Math.abs(s.v.y); if (!s.bounced) s.bounced = true; }
            }
          }
          const d = this._shellDummy;
          d.position.copy(s.p); d.rotation.set(s.rx, 0, s.rz); d.updateMatrix();
          sm.setMatrixAt(i, d.matrix);
        }
        sm.count = n; sm.visible = true; sm.instanceMatrix.needsUpdate = true;
      } else if (sm.visible) { sm.count = 0; sm.visible = false; }
    }
    this.add.update(dt, this.scene);
    this.smoke.update(dt, this.scene);
    // 天气
    const W = this.weather;
    if (W && camPos) {
      if(W.step){W.step(dt,camPos);return;}
      W.obj.position.set(camPos.x, 0, camPos.z);
      if (W.uTime) { W.t += dt; W.uTime.value = W.t; return; }
      const p = W.pos, R = W.R;
      {
        const tt = performance.now() * 0.001;
        for (let i = 0; i < W.N; i++) {
          const o = i * 3; p[o + 1] -= W.speed * dt * (0.6 + (i % 5) * 0.15);
          p[o] += Math.sin(tt + i) * dt * 0.5 + (W.kind === 'snow' ? dt * 1.2 : dt * 0.8);
          if (p[o] > R) p[o] -= 2 * R;
          if (p[o + 1] < 0) p[o + 1] = 20;
        }
      }
      W.obj.geometry.attributes.position.needsUpdate = true;
    }
  }
  // 烟雾遮挡
  coverAt(p){
    let opacity=0;
    for(const c of this.smokeClouds){
      const d=Math.hypot(p.x-c.pos.x,(p.y-c.pos.y-1)/.68,p.z-c.pos.z);
      opacity=Math.max(opacity,Math.min(1,c.r/.55,1+(c.r-d)/.42));
    }
    return opacity;
  }
  smokeBlocks(a, b) {
    for (const c of this.smokeClouds) {
      if (c.r < 1) continue;
      // 线段到点距离
      const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
      const apx = c.pos.x - a.x, apy = c.pos.y + 1 - a.y, apz = c.pos.z - a.z;
      const L2 = abx * abx + aby * aby + abz * abz;
      const t = Math.max(0,Math.min(1,(apx*abx+apy*aby/(.68*.68)+apz*abz)/Math.max(.000001,L2+aby*aby*(1/(.68*.68)-1))));
      const dx = a.x + abx * t - c.pos.x, dy = a.y + aby * t - c.pos.y - 1, dz = a.z + abz * t - c.pos.z;
      if (dx * dx + dy * dy / (.68*.68) + dz * dz < c.r * c.r) return true;
    }
    return false;
  }
  clear() {
    this.add.clear(); this.smoke.clear(); this.tracers.length = 0;
    this.tgeo.setDrawRange(0,0); this.debris.clear();
    for(const light of this.lights) { light.t=0; light.l.intensity=0; }
    for (const pool of this._decalPools.values()) { pool.count = 0; pool.items.length = 0; pool.mesh.count = 0; pool.mesh.visible = false; }
    this.decals.length = 0;
    this.shells.length = 0;
    if (this._shellMesh) { this._shellMesh.count = 0; this._shellMesh.visible = false; }
    for(const c of this.smokeClouds)c.core.removeFromParent();
    this.fires.length = 0; this.smokeClouds.length = 0;
    this.setWeather(null);
  }
}