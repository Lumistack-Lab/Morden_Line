// Small, incremental floor search. World.findPath is a ground-only grid;
// never project an apartment or a landing onto that grid.
import {Vector3} from 'three';
import {startRide} from './traversal.js';

const step=.54, width=81, mid=40*width+40;
const offsets=[1,-1,width,-width];
const scratch=new Vector3();
function open(w,x,y,z){
  const low=w.solidAt(x,y+.63,z,.35);
  if(low&&!low.panel?.door)return false;
  const high=w.solidAt(x,y+1.35,z,.35);
  if(high&&!high.panel?.door)return false;
  return Math.abs(w.groundHeight(x,z,y,.33)-y)<.32;
}
function exits(b,entries){
  const w=b.game.world,p=b.pos,options=[];
  if(p.y<1.2){
    for(const {door,inside} of w.rooms||[]){
      if(!inside||Math.abs(door.y-p.y)>.6||p.distanceToSquared(door)>400)continue;
      const goal=door.clone().sub(inside).setY(0).setLength(1.35).add(door);
      options.push({goal,cost:p.distanceToSquared(goal)});
    }
  }else{
    for(const e of entries){
      const {pos,reverse,link}=e,to=reverse?link.a:link.b;
      if(Math.abs(pos.y-p.y)>.6||pos.distanceToSquared(p)>400)continue;
      if(to.y>p.y-.8&&link.type!=='walk')continue;
      options.push({goal:pos,entry:e,cost:pos.distanceToSquared(p)+(link.type==='walk'?300:0)});
    }
  }
  options.sort((a,b)=>a.cost-b.cost);
  return options[b.exitAttempt%options.length];
}
function search(from,goal){
  const seed={pos:from.clone(),index:mid,depth:0};
  return {queue:[seed],seen:new Set([mid]),goal};
}
// Best-first, with a depth penalty. Stop at an actual navigable cell near goal.
function advance(w,q,limit){
  const {queue,seen,goal}=q;
  while(limit-->0&&queue.length&&seen.size<2200){
    const node=queue.pop();
    if(node.pos.distanceToSquared(goal)<.34){
      const points=[];
      for(let n=node;n.parent;n=n.parent)points.push(n.pos);
      return points.reverse();
    }
    for(const d of offsets){
      const key=node.index+d;
      if(seen.has(key)||key<width||key>=width*(width-1)||key%width===0||key%width===width-1)continue;
      seen.add(key);
      const {x,y,z}=node.pos,px=x+(Math.abs(d)===1?d*step:0),pz=z+(Math.abs(d)===width?d*step/width:0);
      if(!open(w,px,y,pz))continue;
      const pos=new Vector3(px,y,pz),depth=node.depth+1,score=pos.distanceTo(goal)+depth*step*.66;
      let i=queue.length;
      while(i&&queue[i-1].score<score)i--;
      queue.splice(i,0,{index:key,pos,parent:node,score,depth});
    }
  }
  return !queue.length||seen.size>=2200?false:null;
}
function reset(b,now,retry){
  b.exitPlan=null;b.route=b.goal=b.path=b.pathGoal=null;b.routeAfter=now+4;
  b.exitAttempt=retry?(b.exitAttempt||0)+1:0;
  b.exitCheck=now+(retry?.28:.1);b.indoorSince=retry?now-6:null;
}
export function seekFloorExit(b,out,candidates){
  const {game:g,pos:p}=b,{time:now,world:w}=g;
  if(!w.insideBuilding||!b.onGround||b.mounted||b.static||b.sliding||b.command?.until>now)return false;
  let plan=b.exitPlan;
  if(!plan){
    if(now<(b.exitCheck||0))return false;
    b.exitCheck=now+.45;
    if(!b.exitStuck&&!w.insideBuilding(p)){
      b.indoorSince=null;b.exitAttempt=0;return false;
    }
    b.indoorSince??=now;
    if(!b.exitStuck&&now-b.indoorSince<4)return false;
    b.exitStuck=false;b.exitAttempt??=0;
    plan=exits(b,p.y<1.2?[]:candidates(w,p.y));
    if(!plan){b.indoorSince=null;return false;}
    b.route=b.path=b.pathGoal=b.goal=null;
    plan.search=search(p,plan.goal);plan.end=now+12;b.exitPlan=plan;
  }
  out.set(0,0,0);
  if(now>plan.end||Math.abs(p.y-plan.goal.y)>.75){reset(b,now,true);return false;}
  if(!plan.points){
    // Shared frame cap prevents simultaneous repaths spiking large matches.
    const frame=g.botFrame??now;
    if(w.exitFrame!==frame){w.exitFrame=frame;w.exitBudget=64;}
    const count=Math.min(16,w.exitBudget);
    if(!count)return true;
    w.exitBudget-=count;
    const path=advance(w,plan.search,count);
    if(path===null)return true;
    if(!path){reset(b,now,true);return false;}
    plan.search=null;plan.points=path;plan.i=0;
  }
  while(plan.i<plan.points.length&&p.distanceToSquared(plan.points[plan.i])<.0625)plan.i++;
  const next=plan.points[plan.i]||plan.goal;
  if(!plan.entry&&p.distanceToSquared(plan.goal)<.72&&!w.insideBuilding(p)){
    reset(b,now,false);b.lastSeenPos=b.searchGoal=null;return false;
  }
  if(p.distanceToSquared(plan.goal)<.46){
    if(plan.entry){
      const eye=b.eyePos(scratch),end=plan.goal.clone();end.y+=1.1;
      if(w.lineBlocked(eye,end)){reset(b,now,true);return false;}
      startRide(b,plan.entry);
    }
    reset(b,now,false);
    if(plan.entry)b.indoorSince=now-5;
    b.lastSeenPos=b.searchGoal=null;
    return true;
  }
  out.subVectors(next,p).setY(0).setLength(3.2*b.stats.mobility);
  return true;
}
