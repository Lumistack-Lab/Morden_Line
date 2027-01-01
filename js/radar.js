// North-up radar. Coordinates are world metres (+x east, -z north).
import { pingInfo } from './wheel.js';

export function relativeBearing(dx, dz, heading) {
  const bearing = Math.atan2(dx, -dz) * 180 / Math.PI;
  return (bearing - heading + 540) % 360 - 180;
}

// Clip along the ray, not each axis independently: diagonals keep their bearing.
export function mapPing(dx, dz, radius, half) {
  const distance = Math.max(Math.abs(dx), Math.abs(dz));
  const scale = Math.min(half / radius, (half - 11) / (distance || 1));
  return {x:dx * scale, y:dz * scale, edge:distance > radius};
}

const cell = 24;
const decay = dt => Math.exp(-dt / 3);
const colors = ['#ffd264', '#ff932f', '#ff4926', '#ff203b'];
const colorOf = level => colors[Math.min(3, Math.floor(level * 4))];

// Positions are snapshots of noisy cells, never references to an actor. Values in metres/seconds.
export const waveTuning={
  ambient:{threshold:13,strength:1,full:34,cell:9,minRadius:8,radius:26,ttl:1.85,merge:.42,limit:32,colors:['#53ff94','#3aaaff','#bf70ff']},
  fire:{threshold:40,strength:1,full:85,cell,minRadius:12,radius:23,ttl:1.55,merge:.24,limit:16,colors:['#ff3036','#ff782b','#ffe068']}
};
const sameFireCell=(a,b)=>Math.round(a.x/cell)*cell===b.x&&Math.round(a.z/cell)*cell===b.z;
const overlaps=(a,b)=>sameFireCell(a,b)||(a.x-b.x)**2+(a.z-b.z)**2<18**2;
// Keep *only* gunfire on the compass and in the tactical deployment heat map.
// The two short-lived pulse queues are drawn over the map separately.
export class FireRadar {
  constructor(tuning={}){
    this.tuning={ambient:{...waveTuning.ambient,...tuning.ambient},fire:{...waveTuning.fire,...tuning.fire}};
    this.pulses={ambient:[],fire:[]};
  }
  pulse(pos,now,noise,kind){
    const cfg=this.tuning[kind],list=this.pulses[kind];
    if(noise<cfg.threshold)return;
    const x=Math.round(pos.x/cfg.cell)*cfg.cell,z=Math.round(pos.z/cfg.cell)*cfg.cell;
    const power=Math.max(0,Math.min(1,(noise-cfg.threshold)/(cfg.full-cfg.threshold)));
    for(let i=list.length-1;i>=0;i--){
      const p=list[i];if(now-p.time>=cfg.merge)break;
      if((p.x-x)**2+(p.z-z)**2<=cfg.cell**2){p.power=Math.max(p.power,power);return;}
    }
    if(list.length>=cfg.limit)list.shift();
    list.push({x,z,time:now,power});
  }
  waves(now){
    const hot=this.sample(now),out=[];
    for(const kind of ['ambient','fire']){
      const cfg=this.tuning[kind],list=this.pulses[kind];
      while(list.length&&(now-list[0].time>=cfg.ttl||list[0].time>now))list.shift();
      for(const p of list){
        const t=(now-p.time)/cfg.ttl;
        if(t<0||t>=1||kind==='ambient'&&hot.some(b=>overlaps(p,b)))continue;
        const r=cfg.minRadius+(cfg.radius-cfg.minRadius)*p.power;
        out.push({x:p.x,z:p.z,kind,colors:cfg.colors,radius:r*(.12+.88*t*(2-t)),
          alpha:Math.min(1,cfg.strength*(.53+.47*p.power)*(1-t*t)),phase:t});
      }
    }
    return out;
  }
  cells = new Map();
  next = 0;
  spots = [];
  add(pos, now, noise, footstep = false) {
    if(!Number.isFinite(now)||!Number.isFinite(noise)||!Number.isFinite(pos?.x)||!Number.isFinite(pos.z))return;
    if(footstep){this.pulse(pos,now,noise,'ambient');return;}
    if(noise<this.tuning.fire.threshold)return;
    this.pulse(pos,now,noise,'fire');
    const x = Math.round(pos.x / cell) * cell, z = Math.round(pos.z / cell) * cell;
    const key = x + ':' + z, prev = this.cells.get(key);
    const stored = prev && now - prev.time < 8 ? prev.value * decay(now - prev.time) : 0;
    if (!prev && this.cells.size >= 64) this.cells.delete(this.cells.keys().next().value);
    this.cells.delete(key);
    this.cells.set(key, {x, z, time:now, value:Math.min(10, stored + (noise >= 80 ? 2 : 1))});
    this.next = 0;
  }
  sample(now) {
    if (now < this.next) return this.spots;
    this.next = now + .08;
    const spots = [];
    for (const [key, c] of this.cells) {
      const age = now - c.time;
      if (age >= 8 || age < 0) { this.cells.delete(key); continue; }
      const level = Math.min(1, c.value * decay(age) / 8) * Math.min(1, (8 - age) / 2);
      if (level > .025) spots.push({x:c.x, z:c.z, level});
    }
    return this.spots = spots.sort((a,b) => a.level - b.level);
  }
}

// Cache one sprite per intensity band for both maps.
const halos = new Map();
function halo(color) {
  if (halos.has(color)) return halos.get(color);
  const cv = document.createElement('canvas'); cv.width = cv.height = 80;
  const ctx = cv.getContext('2d'), g = ctx.createRadialGradient(40,40,0,40,40,40);
  g.addColorStop(0, color); g.addColorStop(.55, color+'88'); g.addColorStop(1, color+'00');
  ctx.fillStyle = g; ctx.fillRect(0,0,80,80);
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(40,40,25,0,Math.PI*2); ctx.stroke();
  halos.set(color,cv);
  return cv;
}

export function drawHotspots(ctx, spots, scale, originX, originZ, waves=[]) {
  if (!spots?.length&&!waves.length) return;
  ctx.save();
  for(const p of waves){
    const x=(p.x-originX)*scale,y=(p.z-originZ)*scale,r=Math.max(2,p.radius*scale);
    const g=ctx.createLinearGradient(x-r,y-r*.32,x+r,y+r*.32);
    p.colors.forEach((c,i)=>g.addColorStop(i/(p.colors.length-1),c));
    ctx.strokeStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    ctx.lineWidth=5;ctx.globalAlpha=.22*p.alpha;ctx.stroke();
    ctx.lineWidth=1.95-p.phase*.7;ctx.globalAlpha=p.alpha;ctx.stroke();
  }
  for (const {x,z,level} of spots) {
    const r = Math.max(12, (16 + 10 * level) * scale);
    ctx.globalAlpha = Math.min(.94, Math.sqrt(level));
    ctx.drawImage(halo(colorOf(level)), (x-originX)*scale-r, (z-originZ)*scale-r, 2*r, 2*r);
  }
  ctx.restore();
}

export function drawMapPings(ctx, pings, pos, radius, half) {
  ctx.save();
  ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#10151c'; ctx.lineWidth = 3;
  for (const p of pings) {
    const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z;
    const {x,y,edge} = mapPing(dx,dz,radius,half);
    const [,,icon,color] = pingInfo(p.kind);
    ctx.fillStyle = color;
    if (edge) {
      ctx.save(); ctx.translate(x,y); ctx.rotate(Math.atan2(dz,dx));
      ctx.beginPath(); ctx.moveTo(10,0); ctx.lineTo(0,-6); ctx.lineTo(0,6); ctx.closePath();
      ctx.stroke(); ctx.fill(); ctx.restore();
    }
    const inset = edge ? 1 - 8 / Math.hypot(x,y) : 1;
    ctx.strokeText(icon, x*inset, y*inset); ctx.fillText(icon, x*inset, y*inset);
  }
  ctx.restore();
}

// Same 4 px/degree and 460 px window as the underlying compass strip.
export function drawCompass(ctx, pos, heading, pings, spots) {
  const w = ctx.canvas.width, mid = w/2;
  ctx.clearRect(0,0,w,ctx.canvas.height);
  const offset = p => relativeBearing(p.x-pos.x,p.z-pos.z,heading) * 4;
  for (const s of spots) {
    if (s.x === pos.x && s.z === pos.z) continue;
    const x = mid + offset(s); if(x<0||x>w)continue;
    const width = 16 + s.level * 34;
    ctx.fillStyle = colorOf(s.level); ctx.globalAlpha = .35 + .65 * s.level;
    ctx.save();ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=7;
    ctx.fillRect(x-width/2, 4, width, 3);ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#10151c'; ctx.lineWidth = 3;
  for (const p of pings) {
    const [,,icon,color] = pingInfo(p.kind);
    const x=mid+offset(p.pos);if(x<0||x>w)continue;
    const label=icon;
    ctx.fillStyle = color;
    ctx.strokeText(label,x,19); ctx.fillText(label,x,19);
    ctx.fillRect(x-1,8,2,4);
  }
}
