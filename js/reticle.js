// Shared canvas renderer. Units are logical pixels, not angles or device pixels.
export const reticleDefaults=Object.freeze({
  crosshairShape:'cross',crosshairSize:9,crosshairGap:4,crosshairThickness:2,
  crosshairColor:'#ffffff',crosshairOpacity:1,crosshairDot:true,crosshairDynamic:true,
  crosshairOutline:true,crosshairOutlineColor:'#061523',crosshairOutlineSide:'full',
  crosshairOutlineThickness:1,followKick:true,
});
const D=reticleDefaults;
const px=(v,fallback)=>Number.isFinite(v)&&v>=0?v:fallback;
const color=(v,fallback)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
const halfStart={right:-Math.PI/2,bottom:0,left:Math.PI/2,top:Math.PI};

// Outline the outside only, so a translucent face doesn't show the outline behind it.
function bar(ctx,x,y,w,h,b,side){
  if(!b){ctx.fillRect(x,y,w,h);return;}
  const pad=side==='full'?b:0;
  if(pad||side==='top')ctx.fillRect(x-pad,y-b,w+2*pad,b);
  if(pad||side==='bottom')ctx.fillRect(x-pad,y+h,w+2*pad,b);
  if(pad||side==='left')ctx.fillRect(x-b,y,b,h);
  if(pad||side==='right')ctx.fillRect(x+w,y,b,h);
}
function ring(ctx,x,y,inner,outer,side){
  const start=halfStart[side]??0,end=start+(side==='full'?2:1)*Math.PI;
  ctx.beginPath();
  ctx.arc(x,y,outer,start,end);
  if(inner>0)ctx.arc(x,y,inner,end,start,true);
  ctx.fill();
}

// The caller clears its own canvas and supplies the already projected spread.
// followKick shifts the aim point in the caller, independently of dynamic size.
export function drawReticle(ctx,x,y,settings={},spread=0){
  const s=settings,shape=s.crosshairShape??D.crosshairShape;
  const size=px(s.crosshairSize,D.crosshairSize),thick=px(s.crosshairThickness,D.crosshairThickness);
  const gap=px(s.crosshairGap,D.crosshairGap)+((s.crosshairDynamic??D.crosshairDynamic)?px(spread,0):0);
  const outline=(s.crosshairOutline??D.crosshairOutline)?px(s.crosshairOutlineThickness,D.crosshairOutlineThickness):0;
  const edge=Object.hasOwn(halfStart,s.crosshairOutlineSide)?s.crosshairOutlineSide:'full';
  ctx.save();
  ctx.globalAlpha*=Math.min(1,px(s.crosshairOpacity,D.crosshairOpacity));
  for(let b=outline;;b=0){
    const side=b?edge:'full';
    ctx.fillStyle=b?color(s.crosshairOutlineColor,D.crosshairOutlineColor):color(s.crosshairColor,D.crosshairColor);
    if(shape==='circle'&&thick){
      const radius=gap+size,inner=Math.max(0,radius-thick/2),outer=radius+thick/2;
      if(b){
        ring(ctx,x,y,outer,outer+b,side);
        if(inner>0)ring(ctx,x,y,Math.max(0,inner-b),inner,side);
      }else ring(ctx,x,y,inner,outer,side);
    }else if(size&&thick){
      bar(ctx,x+gap,y-thick/2,size,thick,b,side);
      bar(ctx,x-gap-size,y-thick/2,size,thick,b,side);
      bar(ctx,x-thick/2,y+gap,thick,size,b,side);
      if(shape!=='t')bar(ctx,x-thick/2,y-gap-size,thick,size,b,side);
    }
    if(s.crosshairDot??D.crosshairDot)ring(ctx,x,y,b?1.5:0,1.5+b,side);
    if(!b)break;
  }
  ctx.restore();
}
