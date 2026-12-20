import {clamp, DEG, raySphere, rayAABB} from './util.js';

export function hitSoldier(pos,eye,o,d,maxT){
    const hy = pos.y + eye + 0.02;
    let t = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, pos.x, hy, pos.z, 0.16);
    if (t >= 0 && t < maxT) return { t, part: 'head' };
    const b = { x0: pos.x - 0.28, x1: pos.x + 0.28, y0: pos.y, y1: pos.y + eye - 0.12, z0: pos.z - 0.28, z1: pos.z + 0.28 };
    t = rayAABB(o.x, o.y, o.z, d.x, d.y, d.z, b, maxT);
    if (t >= 0) { const hy2 = o.y + d.y * t; return { t, part: hy2 < pos.y + eye * 0.5 ? 'legs' : 'body' }; }
    return null;
}

export function turnSlide(actor,dt){
    // 只跟随起铲以后的水平转头，斜向起铲不会被强制拉回正前方。
    const target = clamp((actor.yaw - actor.slideYaw) * .45, -18 * DEG, 18 * DEG);
    const limit = 85 * DEG * dt;
    const turn = actor.onGround ? clamp((target - actor.slideTurn) * (1 - Math.exp(-14 * dt)), -limit, limit) : 0;
    actor.slideTurn += turn;
    const x = actor.vel.x, z = actor.vel.z, c = Math.cos(turn), s = Math.sin(turn);
    const decay = Math.exp(-.92 * dt);
    actor.vel.x = (x*c + z*s) * decay;
    actor.vel.z = (z*c - x*s) * decay;
}
