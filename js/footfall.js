// Keep the simulation, network and Web Audio on the same cadence. The replicated
// token changes only at a foot strike (not every interpolated position update).
const surfaces=['dirt','concrete','sand','metal','wet','snow','wood','mud','water','leaf','brush','twig','grass'];
export const gait={dirt:1,leaf:1.25,twig:1.9,brush:2.1,water:1.78,mud:1.26,wood:1.08};
export function hearing(world,listener,p){
  const height=Math.max(0,Math.abs(listener.y-p.y)-2);
  const wall=world?.lineBlocked?.(listener,{x:p.x,y:p.y+.38,z:p.z});
  return (wall?.34:1)*(world?.land?.mask?.(listener)??1)/(1+.045*height*height);
}
function emit(game,actor,surface,r,volume,p){
  const self=actor===game.player;
  const land=game.world?.land;
  const depth=land?.waterAt(p)?.depth??0,density=land?.density(p.x,p.z)??0;
  if(depth>.01)land.ripple?.(p,volume);
  game.audio?.step?.(self?null:p,surface,volume,r,actor,Math.min(1,depth),density,volume>=.2);
  game.makeNoise?.(p,r,actor.team,true);
}
export function footfall(game,actor,speed,sprinting,impact=0){
  const pos=actor.pos,w=game.world,kind=w?.land?.surface(pos)||w?.def?.surface||'dirt';
  const quiet=actor.hasPerk?.('ninja'),slow=actor.crouchT>.5||speed<3.2;
  const base=quiet?2:slow?3:sprinting?16:9;
  const r=Math.round(impact?Math.min(38,impact*1.95):base*(gait[kind]??1));
  const volume=impact?.35:quiet?.04:slow?.07:sprinting?.22:.14;
  actor.footSeq=((actor.footSeq||0)+1)&255;
  actor.footToken=actor.footSeq*65536+Math.max(0,surfaces.indexOf(kind))*4096+r*64+Math.round(volume*100);
  emit(game,actor,kind,r,volume,pos);
}
export function receiveStep(game,actor,token,p){
  if(!Number.isInteger(token)||token<=0||token>=16777216||actor.footToken===token)return;
  actor.footToken=token;
  const surface=surfaces[token>>12&15],radius=token>>6&63,volume=token&63;
  if(!surface||!radius||radius>38||!volume||volume>35||![p.x,p.y,p.z].every(Number.isFinite))return;
  emit(game,actor,surface,radius,volume/100,p);
}
