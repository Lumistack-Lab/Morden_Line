// 边狱小镇：双排染坊围合曲折的集市，外围由错位院门连到深巷。
import * as THREE from 'three';
import { ladder, room, fixture } from './mapKit.js';

const trim = { collide: false };
const walls = ['plaster', 'plasterRed', 'plasterWhite', 'plasterBlue'];
const cloths = ['clothRed', 'clothBlue', 'clothYellow', 'clothGreen'];

function house(w, x, z, width, depth, h, i) {
  const side = Math.sign(z), front = side > 0 ? 'n' : 's', back = side > 0 ? 's' : 'n';
  const entry = i % 2 ? 1.8 : -1.8;
  const face = z - side * depth / 2, rear = z + side * depth / 2;
  const mat = walls[i % walls.length];
  (w.dyers??=[]).push({x,h,width,entry,face,side,i});
  w.building(x, z, width, depth, h, {
    mat, doors: { [front]: [entry], [back]: [-entry], [i % 2 ? 'e' : 'w']: [0] },
    doorWidth: 1.9, windows: { [front]: [-entry], [back]: [entry] },
    floor: i % 3 ? 'tiles' : 'dirt', roofMat: 'concreteDark',
  });
  // 入口和背门错开，靠墙的吧台和短隔墙留出两条绕行路线。
  room(w, x + entry, face, back, 1.9, -side * entry);
  w.box(x - entry, 0, z - side * 0.9, 2.7, 1.08, 0.7, 'wood');
  w.box(x + entry * 0.8, 0, z + side * 0.65, 2.9, 2.52, 0.25, mat);
  fixture(w, x, h, z - side * 1.8, 1.2, true);
  w.box(x + entry, 2.493, face - side * 0.18, 2.36, 0.22, 0.36, 'wood', trim);
  w.box(x - entry, 2.22, face - side * 0.52, 2.2, 0.12, 1.2, cloths[i % 4], trim);
  for (const dx of [-0.9, 0.9]) w.box(x - entry + dx, 2.06, face - side * 0.45, 0.09, 0.16, 0.88, 'wood', trim);
  for (const s of [-1, 1]) {
    w.box(x + s * (width / 2 - 0.1), h + 0.3, z, 0.25, 0.75, depth, mat);
    w.box(x + s * (width / 2 - 0.6), h - 0.32, face - side * 0.12, 0.17, 0.18, 0.64, 'wood', trim);
  }
  w.box(x, h + 0.3, face, width - 0.4, 0.76, 0.29, mat);
  ladder(w, x, rear + side * 0.2, back, h + 0.3, 0, true);
}

export function duneTown(w) {
  w.ground('sand');
  w.bounds();
  const limit = w.half - 1;
  for (const s of [-1, 1]) {
    w.box(0, 0, s * limit, 2 * limit, 3.25, 0.7, 'plaster');
    w.box(s * limit, 0, 0, 0.7, 3.25, 2 * limit, 'plaster');
    for (let k = -48; k <= 48; k += 12) {
      w.box(k, 0, s * limit, 1.1, 3.8, 1.2, 'plasterRed');
      w.box(s * limit, 0, k, 1.2, 3.8, 1.1, 'plasterRed');
    }
  }
  // 宅间短巷开向长院。院墙有高门楣、低矮残墙和进深不同的回折段。
  for (const s of [-1, 1]) {
    const row = s < 0 ? [-37, -23, -9, 7, 21, 36] : [-36, -21, -7, 9, 23, 37];
    row.forEach((x, i) => {
      const n = s < 0 ? i : 5 - i;
      house(w, x, s * [12, 14, 11, 13, 14, 11][n], 10 + n % 2, 10, 3.5 + (n % 3) * 0.7, i + (s > 0 ? 1 : 0));
      if (n === 1 || n === 4) w.pointLight(x, 2.9, s * 14, 0xffbd72, 13, 8);
    });
    for (const sign of [-1, 1]) {
      const cx = sign * 28, mat = s * sign > 0 ? 'plaster' : 'plasterWhite';
      w.wall(cx - 16, 25 * s, cx + 16, 25 * s, 3.2, 0.42, mat,
        [{ c: 6 + s, w: 2.6, y1: 2.5 }, { c: 24 - s, w: 3.2, y1: 3.2 }]);
      w.wall(cx - 15, 32 * s, cx + 15, 32 * s, 2.45, 0.45, mat, [{ c: 15 + s * 3, w: 3, y1: 2.45 }]);
      w.box(cx + sign * 14.8, 0, 29 * s, 0.42, 2.45, 6, mat);
      w.box(cx - sign * 15.8, 0, 28 * s, 0.44, 1.18, 6, 'plasterRed');
      w.box(cx - sign * 6, 0, 22.5 * s, 0.5, 2.4, 5, mat);
      house(w, sign * 29, s * 41, 13, 10, 4.2, 3 + s + sign);
      w.box(17 * sign, 0, s * 43, 0.55, 2.55, 12, 'plasterRed');
      w.tree(40 * sign, s * 43, 0.9, 'palm');
      w.crateStack(sign * 39, s * 36);
      w.box(sign * 45, 0, s * 11, 0.42, 2.6, 8, mat);
      w.box(sign * 43, 0, s * 7, 4, 1.3, 0.42, mat);
      w.box(sign * 4, 0, s * 26, 7, 2.6, 0.42, mat);
    }
  }
  // 蓝顶浴场和南驿站。屋顶中央的圆顶有实体基座，梯口在后侧。
  house(w, 0, -40, 18, 14, 5.5, 2);
  w.mesh(new THREE.SphereGeometry(4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 'plasterBlue', 0, 5.8, -40);
  w.collider(-3.4, 5.8, -43.4, 3.4, 9.1, -36.6);
  w.box(0, 9.7, -40, 0.14, 1.5, 0.14, 'yellowPaint', trim);
  house(w, 0, 40, 16, 12, 4.5, 1);
  w.car(12, 40, 0, 0x80664d, true);
  w.tank(-45, 45, 2.5, 5.8, 'metal');
  w.tank(46, -44, 2.5, 5.8, 'metal');
  // 市集的视线被交错的摊棚、折墙和门楼截断。
  w.box(0, 0, 0, 98, 0.017, 8, 'dirt', trim);
  for (const s of [-1, 1]) {
    w.wall(30 * s, -6, 30 * s, 6, 3.7, 0.65, 'plasterRed', [{ c: 6 + s * 1.8, w: 3.4, y1: 2.9 }]);
    w.box(30 * s, 3.7, 0, 1.05, 0.25, 12.4, 'wood', trim);
    w.box(s * 12, 0, -s * 1.8, 0.5, 2.55, 7.2, 'plaster');
    w.box(s * 14, 0, -s * 5.2, 4, 2.55, 0.5, 'plaster');
    w.car(21 * s, 2.3 * s, Math.PI / 2, 0x6e4c48, true);
    w.barrel(s * 14, -s * 2, 'containerBlue');
    w.crateStack(39 * s, -3 * s);
    for (const [i, x] of [-5, 0, 5].entries()) {
      w.box(x, 0, s * 3.2, 3.3, 1, 1.2, 'wood');
      w.awning(x, s * 3.2, 3.6, 2.4, 2.7, cloths[i + (s > 0 ? 1 : 0)]);
      w.box(x, 1, s * 3.2, 2.9, 0.07, 1.3, cloths[i], trim);
    }
    w.posts.push({ x: s * 29, y: 4.5, z: s * 38, kind: 'mg' });
  }
}
