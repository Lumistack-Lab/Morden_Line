// World coordinates: [camera xyz, aim xyz, vertical FOV]. Clock runs in seconds.
const track=(map,zh,en,seconds,start,end)=>({map,zh,en,seconds,start,end});
export const tracks={
 neon:track('neon','霓虹都市 · 越过屋顶','Neon / Rooftops',6,[-16,74,8, 3,51,-19,56],[4,60,1, 13,57,-19,50]),
 cross:track('neon','霓虹都市 · 街口交火','Neon / Crossfire',4,[-3,1.22,8, 2,1,-7,54],[.6,1.58,4, 3,1.2,-11,48]),
 window:track('neon','霓虹都市 · 窗边','Neon / Windows',4,[1.2,5.1,-11, 10.6,4.9,-14.33,39],[5.3,7.7,-13.5, 10.58,8.1,-14.33,42]),
 yard:track('yard','集装箱 · 箱角贴地','Yard / Ground level',3,[1.44,.19,3.16, 1.1,.42,4.64,55],[1.14,.21,3.29, .64,.44,4.64,52]),
 liftoff:track('airfield','边境机场 · 机坪升空','Airfield / Apron lift',8,[53,1.08,76, 34,2.55,66,57],[105,207,236, -12,0,-6,54]),
 airfield:track('airfield','边境机场 · 全场俯冲','Airfield / Descent',8,[0,427,56, 0,0,0,58],[72,94,134, -16,0,-38,55]),
 dune:track('dune','边狱小镇 · 掠过街区','Dune / Old town',5,[-21,27,17, 0,2,0,51],[1,17,12, 12,3,-4,52]),
 frost:track('frost','寒霜炼厂 · 风雪','Frost / Overpass',5,[16,26,10, -5,4,-4,48],[-4,19,14, -13,5,-15,51]),
 range:track('range','射击训练场 · 巡场','Range / Survey',5,[-18,23,26, 0,1,-6,57],[8,17,17, 0,2,-20,51]),
 kaldash:track('kaldash','卡尔达什村 · 夜巡','Kaldash / Dusk',6,[-48,48,38, -7,4,-20,57],[12,33,35, 18,2,-7,54]),
};
export function poseAt(id,time){
 const {seconds,start,end}=tracks[id],u=Math.max(0,Math.min(1,time/seconds));
 const ease=u*(.55+.45*u*(3-2*u)),v=start.map((a,i)=>a+(end[i]-a)*ease);
 if(id==='liftoff'){
  const rise=u*u*(2.5-1.5*u), drift=u*u*(2-u),pan=u*u*(3-2*u);
  for(let i=0;i<7;i++)v[i]=start[i]+(end[i]-start[i])*(i===1?rise:i<3?drift:pan);
  v[0]+=17*Math.sin(Math.PI*u)*u;
 }
 if(id==='airfield')v[0]+=70*Math.sin(u*Math.PI);
 return {eye:v.slice(0,3),target:v.slice(3,6),fov:v[6]};
}
