import { canTeamPing } from './radarTeams.js';
// Pointer lock 仍归画布；鼠标偏移选择扇区，不转动镜头。
export const PINGS = [
  ['pin','常驻','⚑','#51ffdc'],
  ['mark','一般','◎','#8fe3ff'], ['enemy','敌人','✕','#ff5341'], ['loot','物品','▣','#ffcf40'],
  ['attack','进攻','▲','#ff8635'], ['guard','退守','◆','#ab9cff'],
  ['team','团队','◈','#73f794']
];
export const pingInfo = id => PINGS.find(p => p[0] === id) || PINGS[1];
const publicPings = PINGS.filter(([kind]) => kind !== 'team');
export const pingOptions = game => canTeamPing(game.mode, game.player?.team) ? PINGS : publicPings;
export const pingDuration = kind => kind === 'pin' ? Infinity : 60;
export function visiblePings(game) {
  const list = game.pings || [];
  if (!list.some(p => p.kind === 'team')) return list;
  const team = game.player?.team;
  const enabled = canTeamPing(game.mode, team) && game.playMode !== 'spectator';
  return list.filter(p => p.kind !== 'team' || (enabled && p.team === team));
}
export class Wheel {
  constructor(game) {
    this.game = game;
    this.el = document.createElement('div'); this.el.id = 'radial';
    document.body.append(this.el); this.cancel();
  }
  cancel() { this.el.hidden = true; this.action = ''; this.hold = null; this.selected = -1; }
  open(action, options, title) {
    this.action = action; this.x = this.y = 0; this.options = options; this.selected = -1;
    this.el.replaceChildren(); this.el.hidden = false;
    const h = document.createElement('strong'); h.textContent = title; this.el.append(h);
    const center = document.createElement('div'); center.className = 'radial-center';
    center.innerHTML = '<b>✕</b><span>松开按键退出</span>'; this.el.append(center);
    this.pointer = document.createElement('i'); this.pointer.className = 'radial-pointer'; this.el.append(this.pointer);
    this.nodes = options.map(([id,label,icon,color],i)=>{
      const a = i * 2 * Math.PI / options.length;
      const item = document.createElement('div'); item.className = 'radial-option'; item.textContent = icon+' '+label; item.setAttribute('aria-label',label);
      item.style.left = (50 + 41*Math.sin(a))+'%'; item.style.top = (50 - 41*Math.cos(a))+'%';
      item.style.color = color; this.el.append(item); return item;
    });
  }
  step(dt, inp) {
    const g = this.game, mode = g.mode;
    if (!g.player?.alive || g.ending || g.menu.overlayOpen || !document.pointerLockElement) { this.cancel(); return; }
    if (!this.action) {
      if (inp.supportPressed && mode?.supportOptions) this.open('support', mode.supportOptions(), `战略支援\n${mode.balance()} 积分`);
      else {
        if (inp.pingPressed) this.hold = 0;
        if (this.hold === null) return;
        if (!g.down('ping')) { this.hold = null; g.pingAt(); return; }
        this.hold += dt;
        if (this.hold < 0.24) return;
        this.open('ping', pingOptions(g), '选择标记');
      }
    }
    this.x += inp.mdx; this.y += inp.mdy;
    const r = Math.hypot(this.x, this.y), n = this.options.length;
    if (r > 82) { this.x *= 82/r; this.y *= 82/r; }
    const i = r < 12 ? -1 : (Math.round(Math.atan2(this.x,-this.y)*n/(2*Math.PI))+n)%n;
    if (i !== this.selected) {
      this.nodes.forEach((el,j)=>el.classList.toggle('chosen',i===j)); this.selected=i;
    }
    if (this.pointer) this.pointer.style.transform = 'translate(calc(-50% + ' + this.x + 'px), calc(-50% + ' + this.y + 'px))';
    inp.mdx=inp.mdy=0; inp.fire=inp.firePressed=inp.ads=inp.adsPressed=inp.swapPressed=false; inp.streak=-1;
    if (g.down(this.action)) return;
    const action = this.action; this.cancel();
    if (i < 0) return;
    if (action === 'ping') g.pingAt(this.options[i]); else mode.useStreak(i);
  }
}
// Permanent markers are keyed independently of transient caps.
export function limitEchoes(list,count){
  let excess=list.reduce((n,p)=>n+Number(!!p.echo),0)-Math.max(1,Math.floor(count*.3));
  return excess>0?list.filter(p=>!p.echo||excess--<=0):list;
}
export function insertPing(list,p){
  if(p.echo)return [...list,p];
  if(p.kind==='pin')return [...list.filter(a=>a.kind!=='pin'||a.by!==p.by),p];
  // A private ping must not displace a public one only on allied clients.
  const timed=list.filter(a=>!a.echo&&a.kind!=='pin' && (a.kind==='team')===(p.kind==='team'));
  const mine=timed.filter(a=>a.by===p.by);
  if(p.by&&mine.length>=3)list=list.filter(a=>a!==mine[0]);
  else if(timed.length>=8)list=list.filter(a=>a!==timed[0]);
  return [...list,p];
}
// Split only the recoverable component from the camera. No recoil applied twice.
export function sightKick(ws,s){
  return !ws?.cameraOwnsRecoil&&s?.followKick&&!ws?.usesOpticLens&&!ws?.w?.alt?Math.min(.17,Math.max(0,ws?.viewRise??ws?.rp??0))*(1-Math.min(1,(ws.adsT||0)*2)):0;
}
export function sightDirection(camera,ws,s,out){
  camera.updateWorldMatrix(true,false);
  const k=sightKick(ws,s);
  return out.set(0,Math.sin(k),-Math.cos(k)).transformDirection(camera.matrixWorld);
}
export function sightOffset(camera,ws,s,height){return -.5*height*camera.projectionMatrix.elements[5]*Math.tan(sightKick(ws,s));}