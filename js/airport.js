// Airfield 09/27. X runs along the runway; Z grows toward the terminal.
import * as T from 'three';
import {ladder} from './mapKit.js';
import {mulberry32} from './util.js';
const trim={collide:false}, pi=Math.PI;

// Broken ridgelines beyond the wall, with low passes for the roads. Shared by
// regular play and the crane shot. No cylinder at a fixed distance from centre.
function valley(w){
 const land=new T.PlaneGeometry(2200,2000,110,100).rotateX(-pi/2);
 const {position:p,uv}=land.attributes,rand=mulberry32(108);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)+rand()*13-6,z=p.getZ(i)+rand()*13-6;
  const hill=(cx,cz,a,b)=>Math.exp(-(((x-cx)/a)**2+((z-cz)/b)**2));
  const r=124*hill(-320,-420,245,93)+89*hill(118,-515,215,119)+76*hill(520,-240,155,205)
   +112*hill(-595,125,138,280)+63*hill(395,430,310,110)+92*hill(-215,595,180,220);
  const rise=T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(z)),280,385);
  const height=rise*(r*(.71+.34*rand()+.13*Math.sin(z*.053+x*.074)) + 3*rand()+2);
  p.setXYZ(i,x,height-2,z);uv.setXY(i,x/16,z/16);
 }
 land.computeVertexNormals();w.mesh(land,'sand',0,0,0,{cast:false});
}

// Rings share a common seam. All aircraft use the same six paint/metal batches.
export function transporter(w,x,z,dir,parked=true){
 // Keep a small, unmerged CPU copy for round/tapered surfaces. Render batching
 // can transform/dispose the original; only rays that enter the box reach here.
 const ray=new T.Raycaster(),hits=[],surface=new T.MeshBasicMaterial({side:T.DoubleSide});
 function skin(box,geo,px,py,pz,rx=0,rz=0){
  if(!parked)return;
  const mesh=new T.Mesh(geo.clone(),surface);
  mesh.position.set(px,py,pz);mesh.rotation.set(rx,0,rz);mesh.updateMatrixWorld();
  box.mat='metal';box.skinNormal=new T.Vector3();
  box.skin=(ox,oy,oz,dx,dy,dz,limit)=>{
   ray.ray.origin.set(ox,oy,oz);ray.ray.direction.set(dx,dy,dz);ray.far=limit;hits.length=0;
   const hit=ray.intersectObject(mesh,false,hits)[0];if(!hit)return -1;
   const n=box.skinNormal.copy(hit.face.normal).transformDirection(mesh.matrixWorld);
   if(n.dot(ray.ray.direction)>0)n.negate();return hit.distance;
  };
 }
 const at=(dx,y,dz)=>[x+dir*dx,y,z+dir*dz];
 const part=(dx,y,dz,a,b,c,m,angle=0)=>w.box(...at(dx,y,dz),a,b,c,m,{collide:false,rotY:angle});
 const drum=(dx,y,dz,r1,r2,h,m)=>{
  const geo=new T.CylinderGeometry(r1,r2,h,16),[a,b,c]=at(dx,y,dz),r=Math.max(r1,r2);
  w.mesh(geo,m,a,b,c).rotation.z=-dir*pi/2;
  if(parked)skin(w.collider(a-h/2,b-r,c-r,a+h/2,b+r,c+r),geo,a,b,c,0,-dir*pi/2);
 };
 const rings=[[-16,4.7,.34],[-13,4.4,1],[-9,3.65,1.78],[-6,3.54,2.12],[9,3.54,2.12],[12,3.4,1.9],[14.5,3.05,1.22],[16,2.92,.57],[16.4,2.92,.13]];
 const v=[],ix=[],uv=[];
 for(const [k,[dx,y,r]] of rings.entries())for(let j=0;j<=20;j++){
  const a=pi*j/10;v.push(...at(dx,y+r*Math.cos(a),r*Math.sin(a)));uv.push(dx/5,j/8);
  if(k&&j){const i=k*21+j;ix.push(i-22,i-21,i,i-22,i,i-1);}
 }
 const body=new T.BufferGeometry();body.setAttribute('position',new T.Float32BufferAttribute(v,3));body.setAttribute('uv',new T.Float32BufferAttribute(uv,2));body.setIndex(ix);body.computeVertexNormals();
 w.mesh(body,'whitePaint',0,0,0);drum(16.4,2.92,0,.04,.14,.06,'darkMetal');drum(-16,4.7,0,.35,.3,.15,'metal');
 // Swept wing and tail profiles, with a solid leading edge and tapered tips.
 function foil(points,y,thick,m,fin=false){
  const shape=new T.Shape(points.map(([a,b])=>new T.Vector2(a,b)));
  const geo=new T.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:false});
  if(!fin)geo.rotateX(pi/2);geo.rotateY(dir===1?0:pi);w.mesh(geo,m,x,y,z);
  if(parked){
   geo.computeBoundingBox();const {min:a,max:b}=geo.boundingBox;
   skin(w.collider(x+a.x,y+a.y,z+a.z,x+b.x,y+b.y,z+b.z),geo,x,y,z);
  }
 }
 foil([[-15,4],[-9,4],[-14,10.4],[-16.7,10.4]],0,.38,'containerBlue',true);
 foil([[-16.5,10.41],[-14,10.41],[-14.7,11.1],[-16.95,11.1]],0,.4,'containerOrange',true);
 for(const s of [-1,1]){
  foil([[-3,0],[4,0],[-2,18*s],[-4,18*s]],5.06,.45,'steel');
  foil([[-4,18*s],[-2,18*s],[-2.3,19*s],[-4.1,19*s]],5.07,.47,'containerOrange');
  foil([[-16,0],[-12,0],[-15,6*s],[-16.7,6*s]],9.72,.23,'whitePaint');
  part(1,3.15,s*2.084,15,.42,.12,'containerBlue');part(1,3.61,s*2.12,15,.095,.06,'containerOrange');
  for(let j=-5;j<9;j+=1.5)part(j,4.04,s*2.05,.55,.42,.085,'windowDark');
  part(12.63,3.7,s*1.63,2.46,.56,.16,'windowDark',s*.27);
  part(14.36,3.68,s*.66,.22,.54,1.48,'windowDark',s*.38);
  for(const [u,d] of [[2,7.9],[-.24,13.4]]){
   part(u-.37,3.7,d*s,2.1,1.02,.45,'darkMetal');
   drum(u,3.03,d*s,1.12,.8,3.65,'containerBlue');drum(u+1.8,3.03,d*s,1.14,1.12,.32,'steel');
   drum(u+1.98,3.03,d*s,.97,.97,.08,'darkMetal');drum(u+2.09,3.03,d*s,.12,.28,.28,'metal');
   if(parked){const a=x+dir*(u-.37),b=z+dir*s*d;w.collider(a-1.05,3.7,b-.225,a+1.05,4.72,b+.225).mat='metal';}
  }
  for(const dx of [-4,-2.55,11.8]){
   const dz=s*(dx>0?.56:1.72);part(dx,.46,dz,.21,1.74,.23,'steel');
   const wheel=new T.CylinderGeometry(.59,.59,.48,12),[cx,cy,cz]=at(dx,.59,dz);
   w.mesh(wheel,'darkMetal',cx,cy,cz).rotation.x=pi/2;
   if(parked){
    skin(w.collider(cx-.59,0,cz-.24,cx+.59,1.18,cz+.24),wheel,cx,cy,cz,pi/2);
    w.collider(cx-.105,.46,cz-.115,cx+.105,2.2,cz+.115).mat='metal';
   }
  }
 }
 if(!parked)return;
 // The player can pass under each wing but not through the nacelles or landing gear.
 for(let i=1;i<rings.length;i++){
  const [a,h,r]=rings[i-1],[b,k,q]=rings[i],bound=Math.max(r,q);
  const lo=x+dir*a,hi=x+dir*b;
  const strip=new T.BufferGeometry();strip.setAttribute('position',body.attributes.position);
  strip.setIndex(ix.slice((i-1)*120,i*120));
  skin(w.collider(Math.min(lo,hi),Math.min(h-r,k-q),z-bound,Math.max(lo,hi),Math.max(h+r,k+q),z+bound),strip,0,0,0);
 }

}

function gallery(w){
 for(const x of [8,72]){
  w.building(x,-48,22,20,4.7,{mat:'concrete',roofMat:'metalRoof',doors:{n:[0],s:[0],w:[0],e:[0]},doorWidth:3.6,windows:{s:[-7,7],n:[-7,7]}});
  ladder(w,x+(x===8?-11.2:11.2),-48,x===8?'w':'e',5);
  for(const sign of [-1,1]){
   w.box(x,3.55,-48+sign*10.19,22,.68,.12,'containerBlue',trim);
   w.box(x+sign*6,0,-48+sign*4,4,1.32,1.4,'wood');
   w.box(x,5,-48+sign*9.85,22,.79,.4,'concreteDark');
   w.box(x+sign*5,5,-48+sign*5,4.5,1.45,2.5,'metal');
  }
 }
 w.box(40,4.57,-48,41.6,.43,5.4,'darkMetal');
 for(const side of [-1,1]){
  const z=-48+side*2.55;
  w.box(40,5,z,41.6,.84,.27,'containerBlue');w.box(40,5.84,z,41.6,.12,.29,'yellowPaint',trim);
  for(const x of [23,31.5,48.5,57])w.box(x,0,z,1.2,4.57,1.2,'concrete');
  for(let j=0;j<=8;j++)w.box(19.4+j*5.15,5,z,.17,3.5,.17,'steel',trim);
  for(const x of [25,44,55])w.box(x,5,z,3.2,2.62,.32,'metal');
 }
 w.box(40,8.44,-48,42,.22,6,'metalRoof');
 for(const x of [24,34,46,56])w.box(x,4.45,-48,.22,.12,3.6,'lampCold',trim);
}

// Service streets and parking stands. Avoid painting over the original runway stripes.
export function airport(w){
 valley(w);gallery(w);
 const road=(x,z,a,b,y=.014,m='asphalt')=>w.box(x,0,z,a,y,b,m,{collide:false,worldUV:true});
 const paint=(x,z,a,b,m='yellowPaint',y=.052)=>w.box(x,y,z,a,.007,b,m,trim);
 road(33,-44,129,59,.019,'concrete');road(-87,-21,86,22,.026);
 road(40,-96,12,136);road(28,-113,300,12,.016);
 road(5,-176,304,8,.017);road(163,-93,10,173,.018);
 road(-151,-105,9,150,.015);road(-74,73,55,51,.024,'concrete');
 road(-82,123,11,53);road(97,121,11,90,.015);road(118,158,140,12,.017);
 road(0,186,350,6);road(-125,152,9,72,.016);road(178,128,8,100,.018);
 road(43,94,11,30,.041);road(-2,48,7,6,.016);
 for(const z of [-1.9,21.9]){
  paint(-5,z,307,.24,'whitePaint');
  for(let x=-150;x<=140;x+=10)w.box(x,.085,z,.34,.09,.24,'lampCold',trim);
 }
 for(const x of [-139,126])for(const s of [-1,1])for(let i=0;i<3;i++)paint(x+4*i,10+6.5*s,2.2,3,'whitePaint',.067);
 for(const x of [-120,66])paint(x,31.4,.28,18.6,'yellowPaint',.059);
 paint(-15,41,270,.28);paint(40,-89,.32,134);paint(28,-113,300,.28,'yellowPaint',.061);
 for(const x of [-78,-14,30,76]){
  paint(x,56,.25,29,'yellowPaint',.063);paint(x,70,9,.26,'yellowPaint',.064);
  for(const s of [-1,1])paint(x+18*s,73,.18,35,'whitePaint',.066);
 }
 for(const x of [-119,-66,8,72])paint(x,-22,.26,32,'yellowPaint',.063);
 for(let i=-11;i<=11;i++)paint(14*i,186,7,.18,'whitePaint');
 for(let j=0;j<8;j++)paint(97,90+j*10,.25,5,'whitePaint',.069);
 // The apron is crossed on foot below the wings; boarding equipment provides low cover.
 transporter(w,30,66,1);transporter(w,-77,72,-1);
 for(const [x,z] of [[-64,50],[-18,76],[10,88],[63,59],[120,-36],[-119,-98],[127,134]]){
  w.truck(x,z,pi/2,0xb58436);w.truckCollider(x,z,pi/2);
  for(const dx of [-7,7])w.box(x+dx,0,z,2.6,1.28,2,'containerGray');
 }
 for(const x of [-15,52]){
  w.box(x,4.1,94,4.2,.38,23,'darkMetal');w.box(x,4.48,94,3.8,2.6,23,'windowDark');
  w.box(x,7.08,94,4.16,.27,23,'whitePaint');
  for(const side of [-1,1])for(let j=0;j<8;j++)w.box(x+side*1.94,4.44,84+j*3,.14,2.72,.14,'steel',trim);
  for(const z of [85,98])w.box(x,0,z,1.8,4.1,1.5,'concrete');
  w.box(x,4.4,82.48,4,2.72,.22,'containerOrange');
 }
 // North sorting yard, east workshops, and south-west dispatch depots.
 for(const [x,z,a,b,h] of [[-9,-144,25,17,7],[18,-143,17,20,5],[69,-149,31,23,8],[132,-79,27,27,7],[-158,148,29,31,7],[131,110,37,13,5],[149,177,28,10,4]]){
  road(x,z,a+4,b+12,.021,'concrete');
  w.building(x,z,a,b,h,{mat:'containerGray',roofMat:'metalRoof',doors:{s:[0],n:[0],e:[0]},windows:{w:[-2.5,2.5]},floor:false,doorWidth:5,doorHeight:3.6});
  for(const s of [-1,1]){
   w.box(x+s*a*.31,0,z+s*2,3,1.8,3,'wood');
   w.box(x,h-.66,z+s*(b/2+.19),a,.46,.14,'containerOrange',trim);
   w.box(x,h+.30,z+s*b*.24,a*.77,.17,1.6,'windowDark',trim);
  }
  w.box(x,3.64,z+b/2+.38,6,.15,.85,'darkMetal',trim);
 }
 for(const [x,z] of [[-15,-81],[7,-92],[63,-78],[131,-54],[122,-17],[-146,-12],[-88,113],[72,135],[-118,136]]){
  w.container(x,z,0,'containerBlue');w.container(x+5,z+6,0,'containerOrange');w.crateStack(x-5,z+5);
 }
 for(const [x,z] of [[-61,30],[34,29],[65,-14],[-66,-20],[0,-25],[20,58],[62,80],[-85,87]])w.jersey(x,z);
 for(const x of [9,69]){
  w.tank(x,-96,4.2,8,'metal');w.tank(x+12,-96,4.2,8,'metal');w.pipe(x,-96,x+12,-96,5.6,.22);
 }
 // Detached freight campus, arterial roads and runway overruns break the square silhouette.
 for(const side of [-1,1]){
  road(side*291,10,184,13,.012);road(0,side*266,752,13,.011);road(side*277,0,12,628,.013);
  for(let j=-9;j<=9;j++)paint(j*36,side*266,16,.3,'whitePaint',.031);
  for(let j=-6;j<=6;j++)paint(side*277,j*36,.3,14,'whitePaint',.032);
 }
 for(const [x,z,dir] of [[-183,-307,1],[-120,-307,1],[139,310,-1],[201,310,-1]]){
  road(x,z,60,67,.018,'concrete');transporter(w,x,z,dir,false);
 }
 const rand=mulberry32(180);
 for(let i=0;i<27;i++){
  const x=(i%2?1:-1)*(304+rand()*45),z=-254+Math.floor(i/2)*38;
  const a=22+rand()*19,b=17+rand()*13,h=5+rand()*12;
  w.box(x,0,z,a,h,b,'concreteDark',trim);w.box(x,h,z,a+1,.6,b+1,'metalRoof',trim);
  w.box(x,0,z+b/2+.1,a*.71,h*.75,.25,'containerGray',trim);
 }
}
