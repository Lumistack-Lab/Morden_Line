// Tactical map, local simulation and network playback all use the same map units.
import * as THREE from 'three';

const footprint = {comet:.13, cluster:.082, wp:.055, veil:.076};
export function zoneRadius(id,world) {
  if(id==='sentry')return 45;
  if(!Object.hasOwn(footprint,id))return;
  const rects=world.regions?.map(key=>world.def.layout.regions[key]);
  const area=rects?.reduce((sum,r)=>sum+(r.x1-r.x0)*(r.z1-r.z0),0) || (2*world.half)**2;
  return Math.max(5,Math.round(Math.sqrt(area)*footprint[id]));
}

// A deterministic fan around the selected centre, projected onto the first roof or floor.
export function dropPoint(world,pos,angle,radius) {
  const limit=world.half-.6;
  const x=THREE.MathUtils.clamp(pos.x+Math.cos(angle)*radius,-limit,limit);
  const z=THREE.MathUtils.clamp(pos.z+Math.sin(angle)*radius,-limit,limit);
  return new THREE.Vector3(x,world.groundHeight(x,z,100,.1)+.1,z);
}

const duration=10, drops=12;
export class Phosphorus {
  constructor(mode,pos,owner,remote) {
    this.mode=mode; this.pos=pos.clone(); this.owner=owner; this.remote=remote;
    this.radius=zoneRadius('wp',mode.game.world);
    this.age=0; this.alive=true; this.nextTick=.5; this.dropped=0; this.fires=[];
    mode.game.hud.announce('白磷弹投放','注意避开燃烧区',3);
    mode.game.audio.say('白磷弹来袭');
    if (!remote) this.hit(55,false);
  }
  distance(p) { return Math.hypot(p.x-this.pos.x,p.z-this.pos.z); }
  hit(dmg,burn) {
    for (const e of this.mode.enemiesOf(this.owner.team)) {
      if (this.distance(e.pos)>this.radius || e.hasState===false) continue;
      e.takeDamage(dmg,{attacker:this.owner,weapon:'白磷弹',explosive:true,burn,dir:new THREE.Vector3(0,-1,0)});
    }
  }
  update(dt) {
    if (!this.alive) return;
    const g=this.mode.game;
    if (this.mode.over || g.mode!==this.mode) return this.dispose();
    this.age+=dt;
    // Re-evaluate the occupants, not just the people present at activation.
    while (!this.remote && this.nextTick<=Math.min(this.age,duration)) {
      this.hit(6,true); this.nextTick+=.5;
    }
    if (this.age>=duration) return this.dispose();
    while (this.dropped<drops && this.age>=this.dropped*.25) {
      const i=this.dropped++;
      const p=dropPoint(g.world,this.pos,i*2.39996,(this.radius-1.5)*Math.sqrt(i/(drops-1)));
      g.effects.explosion(p,.8); g.audio.explosion(p,.5);
      this.fires.push(g.effects.addFireSource(p,1.5,duration-this.age));
    }
    const tint=g.grade.uniforms.wp;
    const fade=1-THREE.MathUtils.smoothstep(this.distance(g.player.pos),this.radius*.75,this.radius);
    tint.value=Math.max(tint.value,.6*fade*Math.min(1,(duration-this.age)/3));
  }
  dispose() {
    this.alive=false;
    for (const f of this.fires) f.dur=0;
    this.fires.length=0;
  }
}
