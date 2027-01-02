// Multiple standing heights per square metre. Floors connect only over a small
// step; stair/ladder links are explicitly attached to *both* landing heights.
import * as T from 'three';
import {intersects} from './artCover.js';
import {rim,inTemple,axis,headLeft,headRight,stream,bridgeZ} from './mireLand.js';

const V=T.Vector3;
export function buildNav(w){
  const n=w.gn=w.def.size,h=w.half;w.cs=1;
  const grid=w.grid=new Uint8Array(n*n).fill(1),head=new Int32Array(n*n).fill(-1);
  const nodes=[],links=new Map(),extra=new Map(),boxes=w.boxes;
  const index=(x,z)=>Math.floor(z+h)*n+Math.floor(x+h);
  const local=[],floors=[];
  function column(x,z,r){
    local.length=floors.length=0;
    if(z>=rim||x>=headLeft&&x<=headRight)floors.push(w.land.sample(x,z));
    const nearby=w._gatherBoxes(x-r,z-r,x+r,z+r);
    for(let i=0;i<w._candCount;i++){
      const b=boxes[nearby[i]];
      if(b.x0>x+r||b.x1<x-r||b.z0>z+r||b.z1<z-r||!intersects(b.frame,x,z,r))continue;
      local.push(b);
      // Exclude railings, trunks and props; the graph will prune disconnected roofs.
      if(!b.frame&&b.mat&&b.x1-b.x0>=.97&&b.z1-b.z0>=.97&&x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1)floors.push(b.y1);
    }
    floors.sort((a,b)=>b-a);
    return floors;
  }
  function blocked(y){return local.some(b=>b.y1>y+.42&&b.y0<y+1.88);}
  for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
    const x=i+.5-h,z=j+.5-h,c=j*n+i;
    let last=Infinity;
    for(const y of column(x,z,.48)){
      if(last-y<1.87||blocked(y))continue;
      const height=w.groundHeight(x,z,y,.36);
      if(height-y>.42)continue;
      const id=nodes.length;nodes.push({x,y:height,z,c,id,below:head[c],ford:w.land.deep(x,height,z)});head[c]=id;last=height;
    }
  }
  const count=nodes.length,adj=new Int32Array(count*8).fill(-1);
  const offsets=[1,n,-1,-n,1+n,n-1,-1-n,1-n];
  const at=(c,y)=>{
    for(let i=head[c];i>=0;i=nodes[i].below)if(Math.abs(nodes[i].y-y)<=.425)return i;
    return -1;
  };
  for(const p of nodes){
    const j=p.id*8;
    for(let k=0;k<8;k++){
      if(k>=4&&(adj[j+k-4]<0||adj[j+((k-3)%4)]<0))continue;
      const a=at(p.c+offsets[k],p.y);if(a<0)continue;
      const b=nodes[a],x=(p.x+b.x)/2,z=(p.z+b.z)/2;
      // A thin wall on an integer grid line need not occupy either cell.
      if(w.solidAt(x,Math.max(p.y,b.y)+.62,z,.37)||w.solidAt(x,Math.max(p.y,b.y)+1.52,z,.37))continue;
      adj[j+k]=a;
    }
  }
  const visited=new Uint8Array(count);
  function nearest(p,range=5,reachable=true,dy=5){
    let best=-1,score=Infinity;
    for(let r=0;r<=range;r++){
      for(let t=-r;t<=r;t++)for(let u=-r;u<=r;u++){
        if(Math.max(Math.abs(u),Math.abs(t))!==r||Math.max(Math.abs(p.x+u),Math.abs(p.z+t))>=h)continue;
        for(let i=head[index(p.x+u,p.z+t)];i>=0;i=nodes[i].below){
          const q=nodes[i];if(reachable&&!visited[i]||Math.abs(q.y-p.y)>dy)continue;
          const d=(q.x-p.x)**2+(q.z-p.z)**2+3*(q.y-p.y)**2;
          if(d<score){score=d;best=i;}
        }
      }
      if(score<r*r)break;
    }
    return best;
  }
  for(const link of w.links){
    const a=nearest(link.a,2,false,.41),b=nearest(link.b,2,false,.41);
    if(a<0||b<0)continue;
    for(const [from,to,reverse] of [[a,b,false],[b,a,true]]){
      if(!extra.has(from))extra.set(from,[]);
      extra.get(from).push(to);links.set(from*count+to,{link,reverse,cost:link.a.distanceTo(link.b)});
    }
  }
  // Only the component containing the gate can be used for goals/spawns.
  const seed=nearest(new V(axis,6,20),2,false,.5),connected=[seed];
  if(seed<0)throw Error('Missing mountain gate landing');visited[seed]=1;
  function visit(id){if(id>=0&&!visited[id]){visited[id]=1;connected.push(id);}}
  for(let k=0;k<connected.length;k++){
    const id=connected[k];for(let d=0;d<8;d++)visit(adj[id*8+d]);extra.get(id)?.forEach(visit);
  }
  const point=p=>new V(p.x,p.y,p.z),pick=a=>a[Math.floor(Math.random()*a.length)];
  const outside=[],low=[],high=[],gates=[],rooms=w.indoorCells=[];
  for(const id of connected){
    const p=nodes[id];grid[p.c]=0;
    if(w.indoorRects.some(r=>p.x>r.x0&&p.x<r.x1&&p.z>r.z0&&p.z<r.z1)){
      if(!(p.c%3))rooms.push(point(p));
      if(inTemple(p.x,p.z)&&Math.abs(p.x-axis)<20&&p.z>-30&&p.z<6)gates.push(id);
    }else if(Math.max(Math.abs(p.x),Math.abs(p.z))<h-4&&w.ceilingHeight(p.x,p.z,p.y,.4)>p.y+3){
      if(p.ford)continue;
      outside.push(id);
      if(!inTemple(p.x,p.z)&&p.z>35&&p.z<112&&p.x>-42&&p.x<72&&p.y<12)low.push(id);
      if(p.z<rim-5&&p.z>-106&&Math.abs(p.x)<105&&p.y>=39)high.push(id);
    }
  }
  w.spawns.A=low.filter((_,i)=>i%41===0).map(i=>point(nodes[i]));
  w.spawns.B=high.filter((_,i)=>i%37===0).map(i=>point(nodes[i]));
  const parent=new Int32Array(count),g=new Float32Array(count),f=new Float32Array(count),heap=new Int32Array(count),slot=new Int32Array(count);
  // Reuse the search heap across bots; no per-vertex path allocations.
  function path(from,to){
    const start=nearest(from),goal=nearest(to,8,true,10);if(start<0||goal<0)return null;
    const end=nodes[goal];slot.fill(-1);let length=0;
    function offer(i,cost,prev){
      if(i<0||slot[i]===-2||slot[i]>=0&&cost>=g[i])return;
      parent[i]=prev;g[i]=cost;const q=nodes[i],x=Math.abs(end.x-q.x),z=Math.abs(end.z-q.z);
      // Crossing cliff contours requires the west gate; use the next court
      // for guidance rather than expanding an entire bank towards the falls.
      const via= q.z>82&&end.z<rim || q.z<rim&&end.z>82;
      const dist=via?Math.abs(axis-q.x)+z:Math.max(x,z)+.414*Math.min(x,z);
      f[i]=cost+1.16*dist+Math.abs(end.y-q.y)*.44;
      let k=slot[i]<0?length++:slot[i];
      while(k){const j=(k-1)>>1,u=heap[j];if(f[u]<=f[i])break;heap[k]=u;slot[u]=k;k=j;}
      heap[k]=i;slot[i]=k;
    }
    offer(start,0,-1);
    while(length){
      const id=heap[0];slot[id]=-2;if(id===goal)break;
      const last=heap[--length];let k=0;
      while(k*2+1<length){let j=k*2+1;if(j+1<length&&f[heap[j+1]]<f[heap[j]])j++;
        if(f[last]<=f[heap[j]])break;heap[k]=heap[j];slot[heap[k]]=k;k=j;}
      if(length){slot[last]=k;heap[k]=last;}
      for(let j=0;j<8;j++){
        const next=adj[id*8+j];
        if(next>=0)offer(next,g[id]+(j<4?1:1.414)*(nodes[next].ford?2.1:1),id);
      }
      const next=extra.get(id);if(next)for(const t of next)offer(t,g[id]+links.get(id*count+t).cost,id);
    }
    if(slot[goal]!==-2)return null;
    const out=[];let step=0;
    for(let i=goal;i!==start;i=parent[i]){
      const prev=parent[i],edge=links.get(prev*count+i),dir=nodes[i].c-nodes[prev].c;
      if(edge){
        const p=(edge.reverse?edge.link.b:edge.link.a).clone();p.transit=edge;out.push(p);step=0;
      }else if(dir!==step){out.push(point(nodes[i]));step=dir;}
    }
    if(!out.length)out.push(point(end));return out.reverse();
  }
  function random(x,z,r){
    if(r>n)return point(nodes[pick(outside)]);
    const a=Math.random()*6.28,u=Math.random()*r;
    const px=x+Math.cos(a)*u,pz=z+Math.sin(a)*u;
    const id=nearest({x:px,z:pz,y:surface(px,pz)},7,true,10);
    return point(nodes[id<0?seed:id]);
  }
  function surface(x,z){
    if(z<rim)return 39;
    if(inTemple(x,z))return 6;
    if(Math.abs(z-bridgeZ)<5.2&&Math.abs(x-stream(z))<18)return 6.16;
    return w.land.sample(x,z);
  }
  function deploy(x,z,inside){
    const top=surface(x,z);
    for(const y of column(x,z,.4)){
      if(w.land.deep(x,y,z)||blocked(y)||Math.abs(w.groundHeight(x,z,y,.36)-y)>.02)continue;
      const covered=w.ceilingHeight(x,z,y,.4)<y+17;
      if(inside!==covered||nearest({x,y,z},1,true,.25)<0||local.some(b=>b.y1>y+.02&&b.y0<y+1.86))continue;
      if(inside&&y>top+.51)continue;
      return y;
    }
    return null;
  }
  return {path,random,deploy,surface,count:connected.length,links,
    push:()=>point(nodes[pick(gates)]),
    spawn(team,ffa,actors){
      const pool=ffa||!['A','B'].includes(team)?outside:team==='A'?low:high;
      let best,score=-Infinity;
      for(let i=0;i<40;i++){
        const p=point(nodes[pick(pool)]);let cost=Math.random()*8;
        for(const e of actors)if(e.alive&&e.pos){const d=p.distanceToSquared(e.pos);if(d<4)cost-=500;else if(e.team!==team&&d<400)cost-=400-d;}
        if(cost>score){score=cost;best=p;}
      }
      return {pos:best,yaw:Math.atan2(best.x+45,best.z)};
    }};
}
