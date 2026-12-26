import * as T from 'three';
const names=['主视角','背视角','正视角','自由视角 · WASD / 空格 / Ctrl'];
export function cycleView(g){
  if(!g.mode?.cfg?.filming||g.state!=='play'||!g.player?.alive||g.paused||g.ending)return false;
  const i=g.filmView=((g.filmView||0)+1)%4;
  g.player.setThirdPerson(i!==0);g.freeCam=i===3?{p:g.camera.position.clone(),a:g.camera.rotation.clone().reorder('YXZ')}:null;
  g.hud?.popup('F5 · '+names[i],'#64eeff');return true;
}
const delta=new T.Vector3(),aim=new T.Vector3();
function travel(world,p,d){
  const length=d.length();if(length<1e-6)return;
  d.divideScalar(length);const hit=world.raycast(p,d,length+.2);
  p.addScaledVector(d,hit?Math.max(0,hit.t-.2):length);p.y=Math.max(.18,p.y);
}
export function filmingCamera(g,dt,i){
  const cam=g.camera,a=g.freeCam,pl=g.player;
  if(!pl?.alive||!g.mode?.cfg?.filming||g.filmView<2)return;
  if(g.filmView===2){
    pl.eyePos(aim);cam.position.copy(aim);
    pl.forward(delta).multiplyScalar(3.25);travel(g.world,cam.position,delta);
    if(cam.position.distanceToSquared(aim)>.0001)cam.lookAt(aim);
  }else if(a){
    if(!i.suspended&&i.right!=null){
      a.a.y-=i.mdx*.002;a.a.x=T.MathUtils.clamp(a.a.x-i.mdy*.002,-1.55,1.55);
      delta.set(+i.right-i.left,0,+i.back-i.fwd).applyEuler(a.a);
      delta.y+=Number(g.down('jump'))-Number(g.down('crouch')||!!g.input.keys.ControlLeft);
      delta.normalize().multiplyScalar(dt*(i.shift?18:6));travel(g.world,a.p,delta);
    }
    cam.position.copy(a.p);cam.rotation.copy(a.a);
  }
  cam.updateMatrixWorld();
}
const look=new T.Vector3();
export function dangerGlow(g){
  const pl=g.player,c=g.camera;
  const el=g._danger??=Object.assign(document.createElement('div'),{className:'fuseAlert'});
  if(!el.isConnected)document.getElementById('hud')?.append(el);
  let pick,rank=Infinity;
  if(pl?.alive)for(const p of g.projectiles){
    if(!p.alive||!['semtex','frag','bomb','rocket'].includes(p.type))continue;
    const radius=p.payload?.blastRadius||(p.type==='bomb'?8:7),d=p.pos.distanceTo(pl.pos);
    if(d<=radius+1.6&&p.fuse+d/radius<rank){rank=p.fuse+d/radius;pick=p;}
  }
  el.hidden=!pick;if(!pick)return;
  look.copy(pick.pos).applyMatrix4(c.matrixWorldInverse);
  const a=Math.atan2(look.x,-look.z),x=Math.sin(a),y=-Math.cos(a),f=.46/Math.max(Math.abs(x),Math.abs(y));
  el.style.left=(50+x*f*100)+'%';el.style.top=(50+y*f*100)+'%';
  el.style.opacity=String(.72+.26*Math.sin(g.time*(pick.fuse<1?24:10)));
  el.style.background=pick.fuse<1?'#ff3d20':'#ffba50';
}
