// 地图预置设施：固定站位、过热与冷却，离台仍保留热量。
import * as THREE from 'three';
import { fireHitscan } from './combat.js';
import { mat } from './materials.js';

export const stationRange=kind=>kind==='turret'?360:240;

export class Stations {
  constructor(mode) {
    this.mode = mode;
    this.game = mode.game;
    const world = this.game.world;
    this.items = world.posts.map((p, id) => {
      const pos = new THREE.Vector3(p.x, p.y, p.z);
      const root = new THREE.Group(), head = new THREE.Group();
      root.position.copy(pos); head.position.y = 1; root.add(head);
      const box = (parent, size, p, material) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat(material));
        m.position.set(...p); parent.add(m);
      };
      box(root, [0.66, 0.16, 0.64], [0, 0.08, 0], 'steel');
      box(root, [0.19, 0.89, 0.19], [0, 0.51, 0], 'darkMetal');
      box(head, [0.31, 0.23, 0.48], [0, 0, -0.1], 'gunGreen');
      box(head, [0.09, 0.09, 0.67], [0, 0.03, -0.58], 'gunMetal');
      if (p.kind === 'turret') box(head, [0.75, 0.28, 0.1], [0, -0.19, -0.36], 'steel');
      world.root.add(root);
      return { id, pos, root, head, kind: p.kind, name: p.kind === 'turret' ? '重型炮台' : '固定机枪',
        heat: 0, cd: 0, lock: false, user: null };
    });
  }
  near(pos, distance = 1.75) {
    let best = null;
    for (const s of this.items) {
      const d = pos.distanceTo(s.pos);
      if (d < distance && Math.abs(pos.y - s.pos.y) < 1 &&
        !this.game.world.lineBlocked(pos.clone().add(Y), s.pos.clone().add(Y))) { best = s; distance = d; }
    }
    return best;
  }
  occupied(s) {
    return s.user || this.game.bots.find(e => e.cid != null && e.alive && e.hasState && e.stationId === s.id && e.tPos.distanceToSquared(s.pos) < 5);
  }
  mount(actor, s) {
    if (this.mode.over || !s || !actor.alive || this.occupied(s)) return false;
    s.user = actor; actor.mounted = s;
    actor.vel.set(0, 0, 0);
    return true;
  }
  leave(actor) {
    const s = actor.mounted;
    if (s?.user === actor) s.user = null;
    actor.mounted = null;
  }
  update(dt) {
    for (const s of this.items) {
      const user = s.user;
      if (user && (!user.alive || this.mode.over || user.pos.distanceToSquared(s.pos) > 5)) this.leave(user);
      const actor = this.occupied(s);
      if (actor) { s.head.rotation.order = 'YXZ'; s.head.rotation.y = actor.yaw; s.head.rotation.x = actor.pitch; }
      s.cd -= dt;
      s.heat = Math.max(0, s.heat - dt * (s.lock ? 0.65 : 0.21));
      if (s.lock && s.heat < 0.22) s.lock = false;
    }
  }
  fire(actor) {
    const s = actor.mounted;
    if (!s || s.user !== actor || s.cd > 0 || s.lock || this.mode.over) return;
    const game = this.game, heavy = s.kind === 'turret';
    const dir = new THREE.Vector3(-Math.sin(actor.yaw) * Math.cos(actor.pitch), Math.sin(actor.pitch), -Math.cos(actor.yaw) * Math.cos(actor.pitch));
    const breech = s.pos.clone().add(Y), origin = breech.clone().addScaledVector(dir, 0.65);
    const maxDist=stationRange(s.kind);
    if (actor===game.player && game.camera) {
      // The sight and hitscan share one axis. Do not skip close cover between the pivot and muzzle.
      const cam=game.camera;
      cam.getWorldDirection(dir);
      if(game.world.lineBlocked(breech,cam.position))return;
      origin.copy(cam.position).addScaledVector(dir,.65);
      if(game.world.lineBlocked(cam.position,origin))return;
    } else if (game.world.lineBlocked(breech, origin)) return;
    const st = heavy ? HEAVY : LIGHT;
    s.cd = heavy ? 0.24 : 0.095; s.heat = Math.min(1,s.heat+(heavy ? 0.088 : 0.036));
    if (s.heat >= 1) s.lock = true;
    const r = fireHitscan(game, actor, origin, dir, st, s.name, { maxDist });
    game.effects.tracer(origin, r.point, [1.4, 1, 0.45]);
    game.effects.flashLight(origin, 0xffb060, 3, 0.06, 8);
    game.audio.shot(st.sound, origin,false,null,65); game.makeNoise(origin, 65, actor.team,false,true);
    actor.revealT=1.5;
    this.mode.netStationShot?.(actor, s, origin, dir, r.t, st.sound);
  }
  dispose() {
    for (const s of this.items) {
      if (s.user) this.leave(s.user);
      s.root.removeFromParent(); s.root.traverse(o => o.geometry?.dispose());
    }
  }
}
const Y = new THREE.Vector3(0, 1, 0);
const LIGHT = { dmgNear: 24, dmgFar: 15, rangeNear: 50, rangeFar: 155, headMul: 1.3, type: 'lmg', sound: 'm4' };
const HEAVY = { dmgNear: 46, dmgFar: 32, rangeNear: 90, rangeFar: 240, headMul: 1.3, type: 'lmg', sound: 'rifle_heavy' };
