import * as T from 'three';

// One atlas and one cutout draw for the whole neighbourhood, not one light per glyph.
const names=['蓝 岸','深 潮','东 港','夜 线','光 井','新 幢','北 辰','云 庭','夜 航','星 台','潮 汐','老 巷'];
export function neonLetters(w){
  const cv=document.createElement('canvas');cv.width=1024;cv.height=1024;
  const c=cv.getContext('2d'),inks=['#3bffff','#ff5aa7','#9b9bff','#4cffca'];
  c.textAlign='center';c.textBaseline='middle';c.font='bold 59px "Microsoft YaHei",sans-serif';
  names.forEach((text,i)=>{
    const x=i%4*256,y=Math.floor(i/4)*256;
    c.fillStyle='#020817';c.fillRect(x,y,256,256);
    const a=inks[(i+Math.floor(i/4))%4];c.fillStyle=c.shadowColor=a;c.shadowBlur=15;
    c.fillText(text,x+128,y+122,232);c.fillRect(x+15,y+68,226,4);c.fillRect(x+15,y+177,226,4);c.shadowBlur=0;
  });
  const pos=[],uv=[],idx=[];
  function board(x,y,z,len,yaw,k){
    const n=pos.length/3,dx=Math.cos(yaw)*len*.5,dz=-Math.sin(yaw)*len*.5,h=len*.13;
    const u=k%4*.25,v=1-Math.floor(k/4)*.25;
    for(const [i,j]of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      pos.push(x+i*dx,y+j*h,z+i*dz);uv.push(u+.125+.123*i,v-.125+.065*j);
    }
    idx.push(n,n+1,n+2,n,n+2,n+3);
  }
  let i=0;
  for(const t of w.towers||[]){
    const k=i++,h=t.fh||3.4;
    for(const s of [-1,1]){
      const z=s>0?t.z1:t.z0;
      if(!Number.isFinite(z))continue;
      board(t.x,h-.16,z+s*.64,3.28,s>0?0:Math.PI,k%12);
      if(t.floors>8)board(t.x+s*t.width*.26,t.H+.48,z+s*.63,4.65,s>0?0:Math.PI,(k+5)%12);
    }
  }
  if(w.def.id!=='neon')for(let j=0;j<16;j++){
    const a=j*Math.PI/8,d=(w.def.size/2+1)/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)));
    board(d*Math.sin(a),4+(j%3)*1.6,d*Math.cos(a),5.6,a+Math.PI,j%12);
  }
  if(!pos.length)return;
  const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const m=new T.MeshBasicMaterial({map:tex,color:new T.Color(2.35,2.35,2.35)});
  const mesh=new T.Mesh(g,m);mesh.userData.keep=true;w.root.add(mesh);w.ownedArt.push(tex,m);w.signCount=idx.length/6;
  w.animated.push(t=>m.color.setScalar(w.game.settings.quality==='cinema'?3.5+.42*Math.sin(t*1.6):2.35));
}
