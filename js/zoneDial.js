// Canvas-space targeting control. Only the completion callback can commit a selection.
import { t } from './i18n.js';
const TAU = Math.PI * 2;
export const HOLD_MS = 850;
export class ZoneDial {
  constructor(canvas, confirm) {
    this.cv = canvas;
    this.confirm = confirm;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reset();
    canvas.addEventListener('pointermove', e => this.track(e));
    canvas.addEventListener('pointerdown', e => {
      if (!this.zone || e.button !== 0 || !e.isPrimary || this.hold) return;
      e.preventDefault();
      this.track(e);
      if (!this.pointer || !this.valid()) return;
      this.hold = {id:e.pointerId, since:performance.now(), x:this.pointer.x, y:this.pointer.y};
      canvas.setPointerCapture(e.pointerId);
    });
    const cancel = e => {
      if (this.hold && e.pointerId === this.hold.id) this.cancel();
    };
    canvas.addEventListener('pointerup', cancel);
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('lostpointercapture', cancel);
    canvas.addEventListener('pointerleave', () => { if (!this.hold) this.pointer = null; });
    window.addEventListener('blur', () => this.cancel());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancel(); });
  }
  reset(zone=null, size=1,center={x:0,z:0}) {
    this.center=center;
    this.cancel(); this.zone=zone; this.size=size; this.pointer=null; this.progress=0;
  }
  cancel() {
    const id=this.hold?.id;
    this.hold=null; this.progress=0;
    if (id != null && this.cv.hasPointerCapture(id)) this.cv.releasePointerCapture(id);
  }
  valid() {
    const p=this.pointer;
    return p && Math.max(Math.abs(p.x-.5),Math.abs(p.y-.5))*this.size <= this.size/2-1;
  }
  track(e) {
    if (!this.zone || !e.isPrimary || (this.hold && this.hold.id!==e.pointerId)) return;
    const r=this.cv.getBoundingClientRect();
    const x=(e.clientX-r.left-this.cv.clientLeft)/this.cv.clientWidth;
    const y=(e.clientY-r.top-this.cv.clientTop)/this.cv.clientHeight;
    if (!(x>=0 && x<=1 && y>=0 && y<=1)) { this.cancel(); this.pointer=null; return; }
    this.pointer={x,y};
    if (!this.hold) return;
    if (!(e.buttons&1) || !this.valid()) { this.cancel(); return; }
    const h=this.hold;
    if (Math.hypot(x-h.x,y-h.y)*this.cv.clientWidth>6) {
      // Dragging to another location starts a fresh hold, never a last-frame retarget.
      h.x=x; h.y=y; h.since=performance.now(); this.progress=0;
    }
  }
  tick(now) {
    if (!this.hold || !this.zone || !this.valid()) return;
    this.progress=Math.min(1,Math.max(0,(now-this.hold.since)/HOLD_MS));
    if (this.progress<1) return;
    const {x,y}=this.pointer;
    this.cancel();
    this.confirm(this.center.x+(x-.5)*this.size,this.center.z+(y-.5)*this.size,this.zone);
  }
  draw(ctx,now,S=this.cv.width) {
    if (!this.zone) return;
    const p=this.pointer || {x:.5,y:.5};
    const x=p.x*S,y=p.y*S, R=this.zone.radius*S/this.size;
    const valid=!this.pointer || this.valid();
    const hue=valid ? (this.hold?'#d4f24a':'#81f4ed') : '#ff765f';
    const dial=Math.max(21,Math.min(R+6,Math.min(x,S-x,y,S-y)-7,86));
    ctx.save(); ctx.translate(x,y);
    const arc=(r,start,end,color,width=1)=>{
      ctx.strokeStyle=color; ctx.lineWidth=width; ctx.beginPath(); ctx.arc(0,0,r,start,end); ctx.stroke();
    };
    const line=(a,b,c,d)=>{ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();};
    // The true radius is never clamped. A separate inner dial fits even on the smallest map.
    ctx.fillStyle=hue+'18'; ctx.beginPath();ctx.arc(0,0,R,0,TAU);ctx.fill();
    ctx.setLineDash([5,4]);arc(R,0,TAU,hue,1.5);ctx.setLineDash([]);
    arc(dial,0,TAU,'#071019dc',5);arc(dial,0,TAU,hue+'7f',1);
    ctx.lineWidth=1.2;
    for(let i=0;i<48;i++) {
      const a=i*TAU/48,u=Math.cos(a),v=Math.sin(a),n=dial+(i%6===0?8:4);
      ctx.strokeStyle=i%6===0?hue:hue+'80';line(u*(dial+1),v*(dial+1),u*n,v*n);
    }
    if(!this.reduced && !this.hold){const a=now*.001;arc(dial,a,a+.85,hue,2);arc(dial,a+Math.PI,a+Math.PI+.85,hue,2);}
    const end=-Math.PI*.5+TAU*this.progress;
    if(this.hold) {
      ctx.shadowColor=hue;ctx.shadowBlur=9;
      arc(dial,-Math.PI*.5,end,hue,3.8);
      arc(dial,Math.max(-Math.PI*.5,end-.21),end,'#ffffff',4.2);
      ctx.shadowBlur=0;
    }
    ctx.strokeStyle='#f0fffa';ctx.lineWidth=1.5;
    for(const s of [-1,1]) {line(s*4,0,s*13,0);line(0,s*4,0,s*13);}
    ctx.fillStyle=hue;ctx.fillRect(-1.5,-1.5,3,3);
    ctx.translate(-x,-y);
    const caption=valid?`R ${this.zone.radius} m   ${this.hold?Math.floor(this.progress*100)+'%':'HOLD'}`:'超出边界';
    ctx.font='bold 12px Consolas, monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    const tw=ctx.measureText(caption).width+18;
    const tx=Math.max(tw/2+4,Math.min(S-tw/2-4,x));
    const ty=y+dial+36<S ? y+dial+23 : Math.max(14,y-dial-23);
    ctx.fillStyle='#061119ee';ctx.fillRect(tx-tw/2,ty-10,tw,21);ctx.fillStyle=hue;ctx.fillText(t(caption),tx,ty);
    ctx.restore();
  }
}

export function drawContact(ctx,x,y,ally,fire,now) {
  const c=ally?'#4fb4ff':'#ff564c';
  ctx.save();ctx.translate(x,y);
  ctx.strokeStyle='#061118';ctx.lineWidth=2;ctx.fillStyle=c;
  ctx.beginPath();
  if(ally)ctx.arc(0,0,4.3,0,TAU);
  else {ctx.moveTo(0,-5.9);ctx.lineTo(5.9,0);ctx.lineTo(0,5.9);ctx.lineTo(-5.9,0);ctx.closePath();}
  ctx.stroke();ctx.fill();
  if(fire) {
    const phase=(now%760)/760;
    ctx.strokeStyle=c;ctx.globalAlpha=.95-.54*phase;ctx.lineWidth=1.7;
    ctx.beginPath();ctx.arc(0,0,7+phase*6,0,TAU);ctx.stroke();
  }
  ctx.restore();
}
