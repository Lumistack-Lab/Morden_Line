// North-up radar. Coordinates are world metres (+x east, -z north).
import { pingInfo } from './wheel.js';
export function relativeBearing(dx,dz,heading){
  return (Math.atan2(dx,-dz)*180/Math.PI-heading+540)%360-180;
}
export function mapPing(dx,dz,radius,half){
  const distance=Math.max(Math.abs(dx),Math.abs(dz));
  const k=Math.min(half/radius,(half-11)/(distance||1));
  return {x:dx*k,y:dz*k,edge:distance>radius};
}
// The acoustic radius is shared with the mixer. Colours never interpolate.
export const reports=['#44e682','#b0e34e','#ffdd45','#ff882f','#ff413b','#bf75ff'];
export const reportBand=r=>r<16?0:r<29?1:r<48?2:r<70?3:r<88?4:5;
const cell=24,decay=t=>Math.exp(-t/3);
export class FireRadar {
  constructor(game){this.game=game;this.cells=new Map();this.pulses=[];}
  inWoods(p){const w=this.game?.world;return !!(p&&w?.def.id==='midnight'&&w.land.inForest(p));}
  add(p,now,r,footstep=false){
    if(footstep||!Number.isFinite(now)||!Number.isFinite(r)||r<=0||!Number.isFinite(p?.x)||!Number.isFinite(p.z))return;
    // Never retain a sound heard outside for use when crossing the forest edge.
    const listener=this.game?.player?.pos;
    if(this.inWoods(p)&&this.inWoods(listener)&&Math.hypot(listener.x-p.x,listener.z-p.z,listener.y-p.y)<=r){
      const list=this.pulses,band=reportBand(r);
      if(!list.some(a=>a.band===band&&now-a.time<.19&&(a.x-p.x)**2+(a.z-p.z)**2<9)){
        if(list.length>=12)list.shift();list.push({x:p.x,z:p.z,time:now,reach:r,band});
      }
    }
    // Historical heat also supplies the coarse firefight rings outside the forest.
    if(r<40)return;
    const x=Math.round(p.x/cell)*cell,z=Math.round(p.z/cell)*cell,key=x+':'+z,prev=this.cells.get(key);
    const stored=prev&&now-prev.time<8?prev.value*decay(now-prev.time):0;
    if(!prev&&this.cells.size>=64)this.cells.delete(this.cells.keys().next().value);
    this.cells.delete(key);this.cells.set(key,{x,z,time:now,value:Math.min(10,stored+(r>=80?2:1))});
  }
  sample(now){
    const spots=[];
    for(const [key,c] of this.cells){
      const age=now-c.time;
      if(age>=8||age<0){this.cells.delete(key);continue;}
      const level=Math.min(1,c.value*decay(age)/8)*Math.min(1,(8-age)/2);
      if(level>.025)spots.push({x:c.x,z:c.z,level});
    }
    return spots.sort((a,b)=>a.level-b.level);
  }
  waves(now){
    if(!this.inWoods(this.game?.player?.pos)){
      this.pulses.length=0;
      return [];
    }
    const out=[];
    this.pulses=this.pulses.filter(p=>{
      const t=(now-p.time)/(.63+p.reach*.006);
      if(t<0||t>=1)return false;
      out.push({x:p.x,z:p.z,color:reports[p.band],radius:p.reach*Math.min(1,t/.84),alpha:.84*(1-t*t)});
      return true;
    });
    return out;
  }
}
const colors = ['#ffd264', '#ff932f', '#ff4926', '#ff203b'];
const colorOf = level => colors[Math.min(3, Math.floor(level * 4))];
const halos = new Map();
function halo(color) {
  if (halos.has(color)) return halos.get(color);
  const cv = document.createElement('canvas'); cv.width = cv.height = 80;
  const ctx = cv.getContext('2d'), g = ctx.createRadialGradient(40,40,0,40,40,40);
  g.addColorStop(0, color); g.addColorStop(.55, color+'88'); g.addColorStop(1, color+'00');
  ctx.fillStyle = g; ctx.fillRect(0,0,80,80);
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(40,40,25,0,Math.PI*2); ctx.stroke();
  halos.set(color,cv); return cv;
}
export function drawHotspots(ctx,waves,scale,originX,originZ,spots=[]){
  if(!waves?.length&&!spots.length)return;
  ctx.save();ctx.lineWidth=1.45;
  for(const p of waves){
    ctx.strokeStyle=p.color;ctx.globalAlpha=p.alpha;
    ctx.beginPath();ctx.arc((p.x-originX)*scale,(p.z-originZ)*scale,p.radius*scale,0,Math.PI*2);ctx.stroke();
  }
  for (const {x,z,level} of spots) {
    const r = Math.max(12, (16 + 10 * level) * scale);
    ctx.globalAlpha = Math.min(.94, Math.sqrt(level));
    ctx.drawImage(halo(colorOf(level)), (x-originX)*scale-r, (z-originZ)*scale-r, 2*r, 2*r);
  }
  ctx.restore();
}
export function drawMapPings(ctx,pings,pos,radius,half){
  ctx.save();ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.strokeStyle='#10151c';ctx.lineWidth=3;
  for(const p of pings){
    const dx=p.pos.x-pos.x,dz=p.pos.z-pos.z,{x,y,edge}=mapPing(dx,dz,radius,half);
    const [,,icon,color]=pingInfo(p.kind);ctx.fillStyle=color;
    if(edge){
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dz,dx));ctx.beginPath();
      ctx.moveTo(10,0);ctx.lineTo(0,-6);ctx.lineTo(0,6);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
    }
    const inset=edge?1-8/Math.hypot(x,y):1;
    ctx.strokeText(icon,x*inset,y*inset);ctx.fillText(icon,x*inset,y*inset);
  }
  ctx.restore();
}
export function drawCompass(ctx,pos,heading,pings){
  const w=ctx.canvas.width;ctx.clearRect(0,0,w,ctx.canvas.height);ctx.globalAlpha=1;
  ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#10151c';ctx.lineWidth=3;
  for(const p of pings){
    const [,,icon,color]=pingInfo(p.kind),x=w/2+relativeBearing(p.pos.x-pos.x,p.pos.z-pos.z,heading)*4;
    if(x<0||x>w)continue;
    ctx.fillStyle=color;ctx.strokeText(icon,x,19);ctx.fillText(icon,x,19);ctx.fillRect(x-1,8,2,4);
  }
}
