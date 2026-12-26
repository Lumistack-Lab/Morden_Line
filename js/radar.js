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

// Fixed-size, coarse firing areas. Do not follow the shooter after a shot.
export class FireRadar {
  cells = new Map();
  next = 0;
  spots = [];
  add(pos, now, noise, footstep = false) {
    if (footstep || !Number.isFinite(noise) || noise < 40 ||
        !Number.isFinite(pos?.x) || !Number.isFinite(pos.z)) return;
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

export function drawHotspots(ctx, spots, scale, originX, originZ) {
  if (!spots?.length) return;
  ctx.save();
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
