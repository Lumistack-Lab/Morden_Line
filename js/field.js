// Deployment checks work against collision slabs, not the decorative skyline or a single projected floor.
export const canNight=g=>!!(g.mode?.nvgAvailable || g.world?.def.id==='neon');
export const carryFactor=kg=>Number.isFinite(kg)?Math.min(1.085,Math.max(.76,1-(kg-3.2)*.033)):1;
const at=(b,x,z,r)=>x+r>=b.x0 && x-r<=b.x1 && z+r>=b.z0 && z-r<=b.z1;
export function unrestricted(game){
  const m=game.mode;
  if(m?.ffa || m?.type==='ffa')return true;
  const roster=m?.isNet ? (m._seen?.size ?? m.roster?.length ?? 0) : 0;
  return roster>12 || game.entities.filter(e=>!e.isAir&&!e.isTurret).length>12;
}
export function deploy(game,x,z,layer='roof',team=game.player?.team) {
  const w=game.world,r=.36;
  if (!w || !Number.isFinite(x+z) || Math.max(Math.abs(x),Math.abs(z))>w.half-2 || w.def?.playableAt?.(x,z)===false) return {error:'超出战场边界'};
  if(w.nav){
    const y=w.nav.deploy(x,z,layer==='inside');
    if(y==null)return {error:'此处没有可通行的部署面，请换一个落点或切换室内外'};
    if(!unrestricted(game)&&game.entities.some(e=>e!==game.player&&e.alive&&e.pos&&e.team!==team&&e.targetable!==false&&Math.hypot(e.pos.x-x,e.pos.y-y,e.pos.z-z)<12))return {error:'附近 12 米内有敌人，请重新选择'};
    return {x,y,z,layer};
  }
  const inside=layer==='inside', boxes=w.boxes.filter(b=>!b.disabled&&at(b,x,z,r));
  const floors=boxes.filter(b=>b.y1>=.025 && at(b,x,z,-.25) && !b.hitProp && !b.hitTank);
  // Never silently substitute a rooftop for a room, or spawn on a railing.
  const supported=inside?[0,...floors.map(b=>b.y1).filter(y=>y<=.46)]:[0,...floors.map(b=>b.y1)];
  const y=Math.max(...supported);
  const covered=boxes.some(b=>b.y0>=y+1.83 && at(b,x,z,-.26) && b.x1-b.x0>1.1 && b.z1-b.z0>1.1);
  if (inside && !(covered && (w.indoorRects.some(b=>at(b,x,z,-r)) || boxes.some(b=>b.y0>y+1.82 && b.x1-b.x0>=2 && b.z1-b.z0>=2)))) return {error:'这里没有可用的室内空间，请点选建筑内部'};
  if (boxes.some(b=>b.y1>y+.015 && b.y0<y+1.83)) return {error:'落点净空不足，避开墙体、机械和屋檐'};
  if(!inside && covered)return {error:'屋面过窄或不可站立，请换一处表层'};
  if(w.cityStarts&&(inside||w.insideBuilding?.({x,y,z})))return {error:'霓虹都市仅允许室外部署'};
  if(!unrestricted(game) && game.entities.some(e=>e!==game.player && e.alive && e.pos && e.team!==team && e.targetable!==false && Math.hypot(e.pos.x-x,e.pos.z-z)<12))return {error:'附近 12 米内有敌人，请重新选择'};
  return {x,y,z,layer};
}
// Keep one transform for drawing, clicks, area selection and support targeting.
export function mapFrame(w){
  const rects=w.regions?.map(id=>w.def.layout.regions[id]);
  if(!rects?.length)return {x:0,z:0,size:w.def.size};
  const min=k=>Math.min(...rects.map(r=>r[k])),max=k=>Math.max(...rects.map(r=>r[k]));
  const a=min('x0'),b=max('x1'),c=min('z0'),d=max('z1');
  return {x:(a+b)/2,z:(c+d)/2,size:Math.max(b-a,d-c)*1.04};
}
export function chooseDrop(game,strategy,area,team=game.player?.team){
  const w=game.world,spots=game.fireRadar.sample(game.time),hot=spots.at(-1);
  if(strategy==='hot'&&!hot)return null;
  const frame=mapFrame(w),pool=[];
  for(let i=0;i<96;i++){
    let x,z,score;
    if(strategy==='remote'){
      x=frame.x+(Math.random()-.5)*frame.size;z=frame.z+(Math.random()-.5)*frame.size;
      const d=spots.length?Math.min(...spots.map(s=>Math.hypot(x-s.x,z-s.z))):Math.hypot(x-frame.x,z-frame.z);
      score=-d;
    }else{
      const center=strategy==='hot'?hot:area;if(!center)return null;
      const a=i*2.39996,r=strategy==='hot'?14+i*.28:area.radius*Math.sqrt(i/96);
      x=center.x+r*Math.cos(a);z=center.z+r*Math.sin(a);score=strategy==='hot'?Math.abs(r-20):Math.random();
    }
    if(w.def.playableAt?.(x,z)!==false)pool.push({x,z,score});
  }
  for(const p of pool.sort((a,b)=>a.score-b.score).slice(0,32)){
    const rd=deploy(game,p.x,p.z,game.deployLayer,team);
    if(!rd.error&&!w.solidAt(rd.x,rd.y+.9,rd.z,.35))return rd;
  }
  return null;
}
export function frameInput(g,input) {
  if(!g.paused)return input;
  if(g.mode?.isNet)return {suspended:true,streak:-1,mdx:0,mdy:0};
  return null;
}
