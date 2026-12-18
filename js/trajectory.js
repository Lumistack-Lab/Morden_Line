// 投掷抛物线预览：按住投掷键（拔销/蓄力）时，在世界里画出投掷物会走的完整路径与落点。
// 轨迹参数与 WeaponSystem.releaseGrenade 完全一致（初速 17 m/s + 上抛 4.6 + 自身速度的 50%，
// 重力 16，撞墙后按法线反弹并衰减），所以线画到哪儿，雷就真的落在哪儿。
import * as THREE from 'three';
import { throwVelocity, bounceGrenade } from './combat.js';

const G = 16;
const MAX_STEPS = 300;          // 最长模拟 5 秒
const STEP = 1 / 60;
const MAX_BOUNCE = 5;

const COLORS = { frag: 0xffa24a, semtex: 0xffc256, molotov: 0xff9a3c, flash: 0xfff6c0, smoke: 0xc6d2de };
const FUSE = { frag: 3.0, semtex: 2.0, molotov: 99, flash: 1.4, smoke: 1.3 };
const BLAST_COLOR = 0xff3b2a;

// 点阵用的小圆点贴图（canvas 生成，避免引入资源文件）
let DOT_TEX = null;
function dotTexture() {
  if (DOT_TEX) return DOT_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,.95)');
  grd.addColorStop(0.8, 'rgba(255,255,255,.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 64, 64);
  DOT_TEX = new THREE.CanvasTexture(c);
  DOT_TEX.colorSpace = THREE.SRGBColorSpace;
  return DOT_TEX;
}

const _fwd = new THREE.Vector3();
const _start = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _prev = new THREE.Vector3();
const _next = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();

export class ThrowArc {
  constructor(game) {
    this.game = game;
    this.shown = false;
    this.land = new THREE.Vector3();
    this.landNormal = new THREE.Vector3(0, 1, 0);
    this.blast = new THREE.Vector3();
    this.hasBlast = false;
    this.points = 0;
    this.dotCount = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MAX_STEPS + 1) * 3), 3));
    geo.setDrawRange(0, 0);
    this.line = new THREE.Line(geo, new THREE.LineDashedMaterial({
      color: COLORS.frag, dashSize: 0.34, gapSize: 0.22, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false, toneMapped: false,
    }));
    this.line.frustumCulled = false;
    this.line.renderOrder = 3;

    // WebGL 的 LineBasicMaterial 固定 1px，远看几乎看不见；再叠一串点阵让弧线读得出来
    const pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MAX_STEPS + 1) * 3), 3));
    pgeo.setDrawRange(0, 0);
    this.dotMat = new THREE.PointsMaterial({ color: COLORS.frag, size: 0.28, sizeAttenuation: true, map: dotTexture(), alphaTest: 0.08, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, toneMapped: false });
    this.dots = new THREE.Points(pgeo, this.dotMat);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 3;

    const ringGeo = new THREE.RingGeometry(0.52, 0.74, 40).rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: COLORS.frag, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false,
    }));
    this.ring.renderOrder = 4;
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      color: COLORS.frag, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false,
    }));
    this.dot.renderOrder = 4;

    // 落点刻度：四个贴地的小短划（以前是两根 1.6m 的长条，侧看像一根竖着的柱子，
    // 玩家会误以为落点标记立起来了）
    const tickGeo = new THREE.PlaneGeometry(0.26, 0.055);
    this.cross = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const m = new THREE.Mesh(tickGeo, this.dot.material);
      m.rotation.order = 'YXZ';
      m.rotation.set(-Math.PI / 2, a, 0);
      m.position.set(Math.sin(a) * 0.93, 0, Math.cos(a) * 0.93);
      this.cross.add(m);
    }
    this.cross.renderOrder = 4;

    // 引信提前引爆点（蓄力太久时会先炸，用红圈单独标出来）
    this.fuseRing = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.44, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      color: BLAST_COLOR, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false,
    }));
    this.fuseRing.renderOrder = 5;

    this.group = new THREE.Group();
    this.group.add(this.line, this.dots, this.ring, this.dot, this.cross, this.fuseRing);
    this.group.visible = false;
    game.scene.add(this.group);
  }

  hide() {
    if (!this.shown) return;
    this.shown = false;
    this.group.visible = false;
    this.points = 0;
    this.dotCount = 0;
    this.line.geometry.setDrawRange(0, 0);
    this.dots.geometry.setDrawRange(0, 0);
  }

  // 每帧调用：只在「拔销待投」时显示
  update() {
    const game = this.game, pl = game.player;
    const ws = pl && pl.ws;
    const g = ws && ws.grenade;
    const cooking = !!g && (ws.state === 'cook' || ws.state === 'throw') && pl.alive && game.state === 'play' && !game.paused;
    if (!cooking) { this.hide(); return; }

    const type = g.type;
    const col = COLORS[type] ?? COLORS.frag;
    this.line.material.color.setHex(col);
    this.dotMat.color.setHex(col);
    this.ring.material.color.setHex(col);
    this.dot.material.color.setHex(col);

    const cam = game.camera;
    cam.getWorldDirection(_fwd);
    _start.copy(cam.position).addScaledVector(_fwd, 0.45);
    _start.y -= 0.12;
    throwVelocity(ws.state === 'cook' ? ws.throwStyle : ws.pendingThrowStyle, _fwd, pl.vel, pl.onGround, _vel);

    const fuse = FUSE[type] ?? 3;
    const arr = this.line.geometry.attributes.position.array;
    const world = game.world;
    let n = 0, bounces = 0, resting = false, flightT = 0, blastAt = null, lastNormal = null;

    _prev.copy(_start);
    arr[0] = _start.x; arr[1] = _start.y; arr[2] = _start.z; n = 1;

    for (let i = 0; i < MAX_STEPS; i++) {
      flightT += STEP;
      _vel.y -= G * STEP;
      _next.copy(_prev).addScaledVector(_vel, STEP);

      // 扫掠检测：先看这一段有没有撞到东西，撞了就按法线反弹继续飞
      let hitPoint = null, normal = null;
      if (world) {
        const len = _next.distanceTo(_prev);
        if (len > 1e-4) {
          _dir.copy(_next).sub(_prev).divideScalar(len);
          const wh = world.raycast(_prev, _dir, len + 0.02);
          if (wh) { hitPoint = wh.point; normal = wh.normal; }
        }
        if (!hitPoint) {
          // 地面：收窄采样半径，避免擦过矮墙/栏杆时被误判成落地
          const gh = world.groundHeight(_next.x, _next.z, _next.y, 0.05, 0.12);
          if (_next.y <= gh + 0.04) { _next.y = gh + 0.04; hitPoint = _next.clone(); normal = _up; }
        }
      }

      if (hitPoint) {
        const vn = _vel.x * normal.x + _vel.y * normal.y + _vel.z * normal.z;
        _next.copy(hitPoint).addScaledVector(normal, 0.03);
        if (vn < 0) {
          if (vn > -0.75) {
            // 与 Projectile 一致：擦地滑行，带滚动摩擦
            _vel.addScaledVector(normal, -vn);
            _vel.multiplyScalar(1 - Math.min(0.4, 5.0 * STEP));
          } else {
            bounceGrenade(_vel, normal);
          }
        }
        bounces++;
        lastNormal = normal;
        const speed = _vel.length();
        if (bounces > MAX_BOUNCE || (Math.abs(vn) < 1.2 && speed < 1.2)) resting = true;
      }

      arr[n * 3] = _next.x; arr[n * 3 + 1] = _next.y; arr[n * 3 + 2] = _next.z;
      n++;
      _prev.copy(_next);

      // 引信先到：记录空中引爆点（不截断路径，只多标一个红圈）
      if (!blastAt && flightT >= fuse) blastAt = _prev.clone();
      if (resting || _next.y < -20) break;
    }

    this.land.copy(_prev);
    this.landNormal.copy(lastNormal || _up);

    const pos = this.line.geometry.attributes.position;
    pos.needsUpdate = true;
    pos.addUpdateRange?.(0, n * 3);
    this.line.geometry.setDrawRange(0, n);
    this.line.geometry.computeBoundingSphere();
    this.line.computeLineDistances();

    // 发光点：与线共用采样点，形成「点阵抛物线」
    const dp = this.dots.geometry.attributes.position;
    let di = 0;
    for (let i = 2; i < n; i++) {
      // 太贴近相机的点会变成一大块贴脸光斑，从 1m 外用起
      const dx = arr[i * 3] - cam.position.x, dy = arr[i * 3 + 1] - cam.position.y, dz = arr[i * 3 + 2] - cam.position.z;
      if (dx * dx + dy * dy + dz * dz < 1) continue;
      dp.array[di * 3] = arr[i * 3]; dp.array[di * 3 + 1] = arr[i * 3 + 1]; dp.array[di * 3 + 2] = arr[i * 3 + 2];
      di++;
    }
    dp.needsUpdate = true;
    this.dots.geometry.setDrawRange(0, di);
    this.dotCount = di;

    // 落点标记：贴着被击中的面，尺寸固定，不随蓄力时间变化
    const nrm = this.landNormal;
    _q.setFromUnitVectors(_up, nrm);
    this.ring.position.copy(this.land).addScaledVector(nrm, 0.02);
    this.dot.position.copy(this.land).addScaledVector(nrm, 0.03);
    this.cross.position.copy(this.land).addScaledVector(nrm, 0.03);
    this.ring.quaternion.copy(_q);
    this.dot.quaternion.copy(_q);
    this.cross.quaternion.copy(_q);
    this.ring.scale.setScalar(1);
    this.dot.scale.setScalar(1);
    this.cross.scale.setScalar(1);

    // 引信提前引爆点
    this.hasBlast = !!blastAt;
    this.contact = null;
    this.fuseRing.visible = this.hasBlast;
    if (this.hasBlast) {
      this.blast.copy(blastAt);
      this.fuseRing.position.copy(this.blast);
      this.fuseRing.quaternion.copy(_q);
      this.fuseRing.position.addScaledVector(nrm, 0.05);
      this.fuseRing.scale.setScalar(1 + Math.sin(game.time * 12) * 0.08);
    }

    this.points = n;
    this.bounces = bounces;
    this.restT = flightT;
    this.type = type;
    if (!this.shown) { this.shown = true; this.group.visible = true; }
  }
}
