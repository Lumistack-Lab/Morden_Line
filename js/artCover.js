// Keep public AABBs for the broad phase, minimap and destructible-object ownership.
// Only yawed boxes / cylindrical cover pay for a local-space narrow phase.
import { clamp, rayAABB } from './util.js';

export function oriented(world, x, z, angle, u, v, y0, y1, w, d, material) {
  const c=Math.cos(angle), s=Math.sin(angle), cx=x+c*u+s*v, cz=z-s*u+c*v;
  const a=w/2, b=d/2, hx=Math.abs(c)*a+Math.abs(s)*b, hz=Math.abs(s)*a+Math.abs(c)*b;
  const box=world.collider(cx-hx,y0,cz-hz,cx+hx,y1,cz+hz);
  box.mat=material;
  if (Math.abs(s*c)>1e-7) box.frame={cx,cz,c,s,x0:-a,x1:a,z0:-b,z1:b,y0,y1};
  return box;
}

export function drum(world,x,z,y0,y1,r,material) {
  const b=world.collider(x-r,y0,z-r,x+r,y1,z+r);
  b.mat=material;
  b.frame={cx:x,cz:z,r};
  return b;
}

export function intersects(f,x,z,r) {
  if (!f) return true;
  x-=f.cx; z-=f.cz;
  if(f.shear){
    const u=f.along?z:x,v=(f.along?x:z)-f.shear*u;
    return Math.abs(u)<=f.x1+r && Math.abs(v)<=f.z1+r*f.norm;
  }
  if (f.r) return x*x+z*z <= (f.r+r)**2;
  const dx=Math.max(0,Math.abs(x*f.c-z*f.s)-f.x1);
  const dz=Math.max(0,Math.abs(x*f.s+z*f.c)-f.z1);
  return dx*dx+dz*dz <= r*r;
}

export function rayCover(ox,oy,oz,dx,dy,dz,b,limit) {
  const t=rayAABB(ox,oy,oz,dx,dy,dz,b,limit);
  if(t>=0 && b.skin)return b.skin(ox,oy,oz,dx,dy,dz,limit);
  if (t<0 || !b.frame) return t;
  const f=b.frame;
  ox-=f.cx; oz-=f.cz;
  if(f.shear){
    const u=f.along?oz:ox,du=f.along?dz:dx;
    return rayAABB(u,oy,(f.along?ox:oz)-u*f.shear,du,dy,(f.along?dx:dz)-du*f.shear,f,limit);
  }
  if (!f.r) return rayAABB(ox*f.c-oz*f.s,oy,ox*f.s+oz*f.c,
    dx*f.c-dz*f.s,dy,dx*f.s+dz*f.c,f,limit);
  // t is already clipped to the slab in Y. It may land on a cap or inside the body.
  if ((ox+t*dx)**2+(oz+t*dz)**2<=f.r*f.r) return t;
  const a=dx*dx+dz*dz, h=ox*dx+oz*dz, disc=h*h-a*(ox*ox+oz*oz-f.r*f.r);
  if (a<1e-15 || disc<0) return -1;
  const near=(-h-Math.sqrt(disc))/a, y=oy+near*dy;
  return near>=0 && near<=limit && y>=b.y0 && y<=b.y1 ? near : -1;
}

export function coverNormal(b,p,n) {
  if(b.skinNormal)return n.copy(b.skinNormal);
  const e=.0001, f=b.frame;
  if (Math.abs(p.y-b.y1)<e) return n.set(0,1,0);
  if (Math.abs(p.y-b.y0)<e) return n.set(0,-1,0);
  if (!f) {
    if (Math.abs(p.x-b.x0)<e) return n.set(-1,0,0);
    if (Math.abs(p.x-b.x1)<e) return n.set(1,0,0);
    return n.set(0,0,Math.abs(p.z-b.z0)<e ? -1 : 1);
  }
  const x=p.x-f.cx,z=p.z-f.cz;
  if(f.shear){
    const u=f.along?z:x,v=(f.along?x:z)-f.shear*u;
    if(Math.abs(Math.abs(u)-f.x1)<e)return n.set(+!f.along,0,+f.along).multiplyScalar(Math.sign(u));
    return n.set(f.along?1:-f.shear,0,f.along?-f.shear:1).normalize().multiplyScalar(Math.sign(v));
  }
  if (f.r) return n.set(x,0,z).normalize();
  const u=x*f.c-z*f.s,v=x*f.s+z*f.c;
  if (Math.abs(Math.abs(u)-f.x1)<e) return n.set(f.c,0,-f.s).multiplyScalar(Math.sign(u));
  return n.set(f.s,0,f.c).multiplyScalar(Math.sign(v));
}

export function resolveCover(f,p,velocity,r) {
  const x=p.x-f.cx,z=p.z-f.cz;
  let nx,nz,depth;
  if(f.shear){
    const u=f.along?z:x,v=(f.along?x:z)-f.shear*u;
    const a=f.x1+r-Math.abs(u),b=r+(f.z1-Math.abs(v))/f.norm;
    depth=Math.min(a,b);if(depth<=0)return;
    const du=a<b?Math.sign(u)||1:-f.shear*(Math.sign(v)||1)/f.norm;
    const dv=a<b?0:(Math.sign(v)||1)/f.norm;
    nx=f.along?dv:du;nz=f.along?du:dv;
  }else if (f.r) {
    const d=Math.sqrt(x*x+z*z);
    if (d>=r+f.r) return;
    nx=d ? x/d : 1; nz=d ? z/d : 0; depth=r+f.r-d;
  } else {
    const u=x*f.c-z*f.s,v=x*f.s+z*f.c;
    let a=u-clamp(u,f.x0,f.x1), b=v-clamp(v,f.z0,f.z1);
    const d=Math.sqrt(a*a+b*b);
    if (d>=r) return;
    if (d>1e-8) { a/=d; b/=d; depth=r-d; }
    else {
      const du=f.x1-Math.abs(u), dv=f.z1-Math.abs(v);
      a=du<dv ? Math.sign(u)||1 : 0; b=du<dv ? 0 : Math.sign(v)||1;
      depth=r+Math.min(du,dv);
    }
    nx=a*f.c+b*f.s; nz=b*f.c-a*f.s;
  }
  p.x+=nx*depth; p.z+=nz*depth;
  const vn=Math.min(0,velocity.x*nx+velocity.z*nz);
  velocity.x-=vn*nx; velocity.z-=vn*nz;
}
