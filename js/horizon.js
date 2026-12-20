// 三层景别：边缘封锁、外圈实体建筑、环形远景贴图。所有地图都离线生成。
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { district, hardware } from './district.js';
import { qualityOf } from './quality.js';
const trim={collide:false};

function paintSkyline(id,seed,width,q) {
  const cv=document.createElement('canvas');cv.width=width;cv.height=width/4;
  const g=cv.getContext('2d'),rng=mulberry32(seed+850);
  const night=id==='neon'||id==='kaldash', snow=id==='frost',city=id==='neon',port=id==='yard',air=id==='airfield';
  g.scale(width/4096,width/4096);
  const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  const line=(x,y,u,v,c,r=2)=>{g.beginPath();g.strokeStyle=c;g.lineWidth=r;g.moveTo(x,y);g.lineTo(u,v);g.stroke();};
  // 远侧山脊用周期波形，收尾高度一致；各图的地貌、能见度和城市密度独立。
  for(let layer=0;layer<3;layer++) {
    const palette=night?['#30334e','#24283d','#1b2234']:snow?['#c3cdd5','#a0afbd','#81909b']:port?['#da9881','#bb8073','#815f5e']:['#d7b795','#c1a17f','#ac8966'];
    g.beginPath();g.moveTo(0,1024);
    for(let i=0;i<=1024;i++) {
      const a=i/1024*2*Math.PI;
      const shape=1+.39*Math.sin(5*a+layer)+.21*Math.sin(17*a+2*layer)+.104*Math.cos(45*a)+.049*Math.sin(87*a)+.016*Math.cos(351*a);
      g.lineTo(i*4,825-shape*((snow?175:air?96:125)-layer*33));
    }
    g.lineTo(4096,1024);g.closePath();g.fillStyle=palette[layer];g.fill();
    if(snow){g.strokeStyle='#d9e2e8';g.lineWidth=7-layer*2;g.stroke();}
  }
  const lamps=['#69e7f2','#f8b5a2','#f97daa','#91affc','#efdbb9'];
  const rows={lite:0,medium:1,high:2,cinema:3}[q.id];
  for(let layer=0;layer<rows;layer++) {
    let x=-16;
    while(x<4096) {
      const size=city?22+rng()*73:20+rng()*57;
      const ht=city?(118+rng()*332)*(1-layer*.22):snow?28+rng()*74:port?20+rng()*38:air?8+rng()*22:19+rng()*46;
      const y=846-ht-layer*7;
      const paint=night?['#30334c','#1e263e','#131c2d'][layer]:snow?['#8795a1','#6b7b88','#586874'][layer]:port?['#95675e','#664848','#443b40'][layer]:['#b59a79','#9d8468','#87745f'][layer];
      box(x,y,size,ht+42,paint);box(x,y,size*.18,ht,'#0000001f');box(x+size*.22,y-6,size*.42,7,paint);
      if(city || id==='kaldash') {
        const hue=lamps[Math.floor(rng()*lamps.length)];
        for(let j=8;j<ht-4;j+=city?9:12) {
          const bright=rng();
          for(let u=4;u<size-4;u+=6)if(rng()>.57)box(x+u,y+j,3.8,city?3:5,bright>.67?hue+'bb':'#afcdf547');
        }
        if(city && rng()<.58){box(x+2,y+2,2,ht*.78,hue);box(x+1,y+1,size*.64,2,hue);}
        if(city && rng()<.32){box(x+size*.6,y-38,2,38,paint);box(x+size*.6,y-39,2,3,'#ff6167');}
      } else {
        for(let u=5;u<size-5;u+=8)box(x+u,y+ht*.34,5,ht*.24,snow?'#edd3a6':'#403a3a77');
        if(snow || air)box(x,y-2,size,3,snow?'#cedbe5':'#e4bc88');
      }
      if(snow && rng()<.58) {
        const top=y-28-rng()*120;box(x+6,top,10,y-top,paint);
        for(let j=0;j<3;j++)box(x+6,top+6+j*15,10,7,'#a66b62');
        const mist=g.createRadialGradient(x+17,top-22,0,x+17,top-22,34);mist.addColorStop(0,'#e1e9f1ab');mist.addColorStop(1,'#e1e9f100');box(x-19,top-57,72,72,mist);
      }
      if(port && rng()<.3) {
        const top=y-105;box(x,top,7,115,paint);box(x-32,top+15,131,6,paint);
        line(x+3,top,x+96,top+16,paint);line(x+77,top+16,x+77,top+63,paint);line(x-26,y,x+2,top+38,paint,4);
      }
      if(air && rng()<.14){box(x,y-63,8,63,paint);box(x-8,y-69,24,12,paint);box(x-6,y-66,20,4,'#e6d09b');line(x+3,y-69,x+3,y-90,paint);}
      x+=size+(city?-1:rng()*28);
    }
  }
  box(0,840,4096,184,night?'#19202e':snow?'#8b99a5':port?'#5e4545':'#a48b70');
  const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=THREE.RepeatWrapping;
  tex.anisotropy=Math.min(8,q.aniso);
  return tex;
}

export function setHorizon(w) {
  const id=w.def.id, half=w.half, q=qualityOf(w.game.settings.quality),rng=mulberry32(w.def.seed+402);
  const radius=half*Math.SQRT2+75, height=radius*Math.PI/2;
  const map=paintSkyline(id,w.def.seed,Math.min(w.game.renderer.capabilities.maxTextureSize,q.skyWidth),q);
  const backdrop=new THREE.MeshBasicMaterial({map,side:THREE.BackSide,alphaTest:.32,fog:id==='frost',depthWrite:true,color:id==='neon'?0xc1cae0:0xf0f0f0});
  const ring=w.mesh(new THREE.CylinderGeometry(radius,radius,height,128,1,true),backdrop,0,height*.31,0,{cast:false});
  ring.receiveShadow=false;ring.userData.keep=true;ring.renderOrder=1;
  w.skyRing=ring;w.skyTier=q.id;
  w.ownedArt.push(backdrop,{dispose:()=>backdrop.map.dispose()});
  updateSkyline(w,q);
  // 对齐世界边界的四个局部坐标系；外围道具不进入战场、AI 导航与射线碰撞列表。
  for(let i=0;i<4;i++) {
    const along=i%2, sign=i<2?1:-1;
    function block(t,d,y,length,thick,rise,m,solid=false) {
      const n=(half+d)*sign;
      w.box(along?n:t,y,along?t:n,along?thick:length,rise,along?length:thick,m,solid?{}:trim);
    }
    if(id==='neon') {
      // 街口不放一堵墙：路面穿过路障，向远处消失。两侧街巷由建筑立面收口。
      for(const s of [-1,1]) {
        for(let u=8;u<half;u+=12) {
          const len=Math.min(12,half-u),mid=s*(u+len/2),h=17+Math.floor(rng()*8)*3;
          block(mid,5.97,0,len-.035,12,h,rng()<.5?'concreteDark':'brickDark');
          block(mid,-.12,0,len,.16,3.45,'windowDark');
          block(mid,-.25,3.49,len,.46,.21,'metalRoof');
          for(let j=0;j<4;j++) {
            const tx=mid+(j-1.5)*len/4;
            block(tx,-.22,.04,.16,.12,3.4,'darkMetal');
            for(let yy=5;yy<h-1.65;yy+=3)block(tx,-.09,yy,len*.185,.085,1.48,rng()<.28?'windowLit':'windowDark');
          }
          block(mid,-.36,3.76,len*.84,.15,.13,rng()<.5?'lampCold':'lamp');
        }
      }
      for(let j=-3;j<=3;j++) {
        block(j*2.28,-.45,0,2.22,.7,.88,'concrete',true);
        block(j*2.28,-.45,.88,2.14,.36,.25,'yellowPaint');
        for(let k=-1;k<=1;k++)block(j*2.28+.61*k,-.642,.9,.29,.04,.21,'darkMetal');
        if(j%2===0)block(j*2.28,-.45,1.14,.17,.13,.16,'lamp');
      }
      for(let j=0;j<10;j++)block(0,j*6+2,.006,.14,3,.018,'yellowPaint');
      for(let j=-4;j<=4;j++) {
        const h=21+rng()*58, t=j*21+(rng()-.5)*8;
        const depth=28+rng()*10;block(t,depth,0,16,15,h,'concreteDark');
        for(let y=4;y<h-2;y+=3.8) block(t,depth-7.59,y,13,.12,.19,'windowLit');
      }
      continue;
    }
    if(id==='airfield') {
      for(let t=-half+8;t<half-2;t+=16) {
        block(t,-2,2.4,.15,.15,1.05,'steel');
        if(t+16<half)block(t+8,-2,3.28,16,.07,.07,'metal');
        if(Math.abs(t)%32<12)block(t,-2,3.47,.2,.2,.13,'lamp');
      }
      for(let j=-3;j<=3;j++) {
        if((i===0&&j===0)||(i===2&&j===-2)||(i%2&&Math.abs(j)<2))continue;
        const t=49*j+11, depth=18+rng()*12;
        if(j===0) {block(t,depth,0,5,5,16,'concrete');block(t,depth,16,10,9,3,'windowDark');block(t,depth,19,11,10,.5,'metalRoof');}
        else {block(t,depth,0,31,20,7,'containerGray');block(t,depth,7,32,21,.56,'metalRoof');block(t,depth-10.08,0,19,.14,5.2,'darkMetal');}
      }
      continue;
    }
    const village=id==='dune'||id==='kaldash', dock=id==='yard', cold=id==='frost';
    const fenceY=village?1.38:.64;
    block(0,-.04,0,2*half,.28,fenceY,village?'plaster':'concreteDark');
    const bays=Math.ceil(half/3), span=2*half/bays;
    for(let b=0;b<bays;b++) {
      const t=-half+(b+.5)*span;
      block(t-span*.5,-.05,0,.24,.34,fenceY+1.54,village?'wood':'steel');
      for (const y of [.48,1.34])block(t,-.052,fenceY+y,span,.12,.11,village?'wood':'darkMetal');
      if(cold)block(t,-.052,fenceY+1.45,span,.16,.069,'snow');
      if(!village && b%2===0)block(t,-.15,fenceY+.65,1.25,.1,.51,'yellowPaint');
      if(village && b%2===0) {
        const ht=3+rng()*6;
        block(t,8,0,span*1.75,8,ht,b%4?'plaster':'plasterRed');block(t,8,ht,span*1.81,8.4,.28,'plasterWhite');
        for(let j=-1;j<2;j++)block(t+j*2.35,3.92,ht-1.95,1,.12,1.16,id==='kaldash' && j===0?'windowLit':'windowDark');
      } else if(cold && b%3===0) {
        const hh=8+rng()*20;
        block(t,14,0,13,16,hh,'metalRoof');block(t,14,hh,13.4,16.4,.44,'snow');
        block(t,5.9,hh-3,11,.16,1.4,'windowLit');block(t+3,12,hh,1.9,1.9,9,'containerRed');
      } else if(dock && b%3!==0) {
        for(let j=0;j<1+(b+i)%4;j++)block(t,7,2.6*j,span-.34,2.4,2.53,['containerRed','containerBlue','containerGray'][(i+j+b)%3]);
      } else if(id==='range')block(t,9,0,span,14,2+rng()*4,'dirt');
    }
    if(dock){for(const x of [-10,10]) block(x,20,0,1.2,1.2,24,'yellowPaint');block(0,20,24,42,1.5,1.3,'yellowPaint');block(15,20,16,.12,.12,8,'darkMetal');}
  }
}

export function updateSkyline(w,q){
  if(!w.skyRing)return;
  const m=w.skyRing.material;
  if(w.skyTier!==q.id){
    const width=Math.min(w.game.renderer.capabilities.maxTextureSize,q.skyWidth);
    const next=paintSkyline(w.def.id,w.def.seed,width,q);
    m.map.dispose();m.map=next;w.skyTier=q.id;
  }
  if(q.id==='cinema'&&!w.district){w.district=district(w);w.root.add(w.district);}
  if(q.id==='cinema'&&!w.fasteners){w.fasteners=hardware(w);w.root.add(w.fasteners);}
  if(w.fasteners)w.fasteners.visible=q.id==='cinema';
  if(w.district)w.district.visible=q.id==='cinema';
}
