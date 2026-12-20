import {clamp, DEG} from './util.js';
export {hitActor} from './bodyPose.js';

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
