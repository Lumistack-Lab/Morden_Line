// World-space footprints [left, near, right, far]. Share edges, not pixels.
export function subtract(rect,cut){
  const [x,z,X,Z]=rect, a=Math.max(x,cut[0]), b=Math.max(z,cut[1]);
  const c=Math.min(X,cut[2]), d=Math.min(Z,cut[3]);
  if(a>=c||b>=d)return [rect];
  return [[x,z,a,Z],[c,z,X,Z],[a,z,c,b],[a,d,c,Z]].filter(([l,t,r,f])=>r-l>1e-6&&f-t>1e-6);
}
export function pave(w,rect,y,h,material,cuts){
  let parts=[rect];
  for(const cut of cuts)parts=parts.flatMap(p=>subtract(p,cut));
  for(const [x,z,X,Z] of parts)w.box((x+X)/2,y,(z+Z)/2,X-x,h,Z-z,material,{collide:false,worldUV:true});
}
