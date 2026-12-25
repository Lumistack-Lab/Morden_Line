// 地图共用设施。所有通行点使用角色脚底坐标，边缘装饰不进碰撞网格。
import * as THREE from 'three';

const sides = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const trim = { collide: false };

// x/z 在平台最外缘。上行先沿 a 竖直升至 b.y，再跨入平台，反向同理。
export function ladder(w, x, z, side, top, base = 0, wood = false) {
  const [nx, nz] = sides[side];
  const a = new THREE.Vector3(x + nx * 0.9, base, z + nz * 0.9);
  const b = new THREE.Vector3(x - nx * 0.85, top, z - nz * 0.85);
  w.links.push({ a, b, nx, nz, type: 'ladder' });
  const beam = (u, v, y, width, height, depth, material) => {
    w.box(x + nz * u + nx * v, y, z - nx * u + nz * v,
      nx ? depth : width, height, nx ? width : depth, material, trim);
  };
  const rise = top - base;
  for (const u of [-0.51, 0.51]) {
    beam(u, 0.2, base, 0.115, rise + 0.92, 0.14, wood ? 'wood' : 'yellowPaint');
    for (const y of [base + 0.12, top - 0.2, top + 0.74]) beam(u, 0.2, y, 0.13, 0.14, 0.16, 'lamp');
    beam(u, -0.08, top + 0.81, 0.11, 0.11, 0.56, wood ? 'wood' : 'yellowPaint');
    for (let y = top - 0.3; y > base; y -= 2.2) beam(u, -0.13, y, 0.08, 0.09, 0.64, 'darkMetal');
  }
  const steps = Math.ceil(rise / 0.34);
  for (let i = 1; i <= steps; i++) {
    const y = base + i * rise / steps - 0.07;
    beam(0, 0.21, y, 0.98, 0.085, 0.12, wood ? 'wood' : 'steel');
    if (i % 3 === 1) beam(0, 0.28, y, 0.55, 0.08, 0.025, 'yellowPaint');
  }
  beam(0, -0.36, top, 1.22, 0.022, 0.26, 'yellowPaint');
  beam(0, 0.95, base + 0.05, 1.18, 0.02, 0.16, 'yellowPaint');
}

// Cable and rider share samples. The offset is the grip height above the feet.
function cable(w, path, rise, speed, vertical=false) {
  const a=path[0], b=path[path.length-1];
  w.links.push({type:'zip',a,b,path,speed,vertical});
  const overhead=rise.map(p=>p.clone().setY(p.y+2.52));
  const curve=new THREE.CatmullRomCurve3(overhead);
  const n=Math.max(8, overhead.length-1);
  w.mesh(new THREE.TubeGeometry(curve,n,0.055,6,false),'darkMetal',0,0,0);
  const dist=curve.getLength(), marks=Math.ceil(dist/10);
  for (let i=1;i<marks;i++) {
    const u=i/marks, p=curve.getPointAt(u);
    const bead=w.mesh(new THREE.CylinderGeometry(.085,.085,.38,6),'lampCold',p.x,p.y,p.z,{cast:false});
    bead.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),curve.getTangentAt(u));
  }
}
export function zip(w,x1,z1,x2,z2,y,{end=y,bend=0,bow=0,speed=18,cruise=false}={}) {
  const dx=x2-x1,dz=z2-z1, span=Math.hypot(dx,dz);
  const steps=Math.max(18,Math.ceil(span/1.9)), path=[];
  for(let i=0;i<=steps;i++) {
    const t=i/steps, arc=4*t*(1-t);
    // Keep a clear run-out above each roof before descending.
    const approach=cruise?Math.min(.38,12/span):.08;
    const u=THREE.MathUtils.smoothstep(t,approach,1-approach);
    const lift=cruise?THREE.MathUtils.smoothstep(Math.min(t,1-t)*span,0,5.2):arc;
    path.push(new THREE.Vector3(x1+dx*t-dz/span*bend*arc,y+(end-y)*u+bow*lift,z1+dz*t+dx/span*bend*arc));
  }
  cable(w,path,path,speed);
  if(cruise)w.links.at(-1).cruise=true;
  for (const [p,q] of [[path[0],path[1]],[path[steps],path[steps-1]]]) {
    const angle=-Math.atan2(q.z-p.z,q.x-p.x), opt={collide:false,rotY:angle};
    for(const s of [-1,1]) {
      const x=p.x+s*Math.sin(angle),z=p.z+s*Math.cos(angle);
      w.box(x,p.y,z,.43,.17,.44,'darkMetal',opt);
      w.box(x,p.y+.17,z,.16,2.49,.17,'yellowPaint',opt);
      w.box(x,p.y+1.84,z,.20,.61,.21,'lampCold',opt);
    }
    w.box(p.x,p.y+2.64,p.z,.34,.17,2.38,'darkMetal',opt);
    w.box(p.x,p.y+2.51,p.z,.23,.12,.55,'yellowPaint',opt);
    w.box(p.x,p.y+2.18,p.z,.10,.34,.11,'steel',opt);
    w.box(p.x,p.y+2.08,p.z,.13,.1,.74,'yellowPaint',opt);
    w.box(p.x,p.y+.015,p.z,.28,.024,1.62,'yellowPaint',opt);
  }
}

// Fast two-way lift outside a facade. Board from the deck, clear the lip, then descend.
export function lift(w,x,z,side,top,base=0) {
  const [nx,nz]=sides[side];
  const pt=(out,y)=>new THREE.Vector3(x+nx*out,y,z+nz*out);
  const foot=pt(.94,base), cap=pt(.94,top+.24), deck=pt(-1.03,top);
  const path=[foot,cap,pt(.46,top+.28),pt(-.44,top+.21),deck];
  cable(w,path,[foot,cap],12,true);
  const beam=(p,len,h,d,m)=>w.box(p.x,p.y,p.z,nx?len:d,h,nx?d:len,m,trim);
  for (const sign of [-1,1]) {
    const post=pt(-.45,top); post.x+=nz*sign*.72; post.z-=nx*sign*.72;
    beam(post,.18,2.84,.19,'darkMetal');
  }
  beam(pt(-.45,top+2.84),.2,.18,1.7,'darkMetal');
  beam(pt(.26,top+2.79),1.9,.17,.3,'yellowPaint');
  beam(pt(.94,top+2.68),.46,.14,.44,'lampCold');
  for (const p of [foot,deck]) {
    beam(p.clone().setY(p.y+.022),1.04,.055,1.04,'darkMetal');
    for(const sign of [-1,1]) {
      const c=p.clone(); c.x+=nz*sign*.43; c.z-=nx*sign*.43; c.y+=.08;
      beam(c,.8,.027,.06,'lampCold');
    }
  }
}

// 室内寻路只标地面层。inward 为由门向内的方向，turn 为靠墙的横向偏移。
export function room(w, x, z, inward, depth, turn, y = 0) {
  const [nx, nz] = sides[inward];
  const point = (d, u) => new THREE.Vector3(x + nx * d + nz * u, y, z + nz * d - nx * u);
  w.rooms.push({ door: point(0, 0), inside: point(Math.min(1.7, depth), 0), corner: point(depth, turn) });
}

export function fixture(w, x, y, z, length = 2.4, warm = false) {
  w.box(x, y - 0.12, z, length, 0.12, 0.4, 'darkMetal', trim);
  for (const dz of [-0.1, 0.1]) w.box(x, y - 0.17, z + dz, length - 0.18, 0.055, 0.09, warm ? 'lamp' : 'lampCold', trim);
}

// 布景最后放置。用树冠/岩石半径避让完整屋顶投影、设施和出生点。
export function clearScenery(w, x, z, radius) {
  const near = p => Math.hypot(x - p.x, z - p.z) < radius + 1.5;
  return !w.boxes.some(b => b.y1 > 0.2 && x >= b.x0 - radius && x <= b.x1 + radius &&
      z >= b.z0 - radius && z <= b.z1 + radius) &&
    !w.links.some(l => near(l.a) || near(l.b)) && !w.posts.some(near) &&
    !w.spawns.A.some(near) && !w.spawns.B.some(near) && !(w.flagPos || []).some(near);
}
