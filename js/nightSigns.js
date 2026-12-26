import * as T from 'three';

// One atlas and one cutout draw for the whole neighbourhood, not one light per glyph.
const names=['蓝 岸','深 潮','东 港','夜 线','光 井','新 幢','北 辰','云 庭','夜 航','星 台','潮 汐','老 巷'];
export function neonLetters(w){
  if(w.def.id!=='neon')return;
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
  const mounts=w.signMounts=[];
  for(const t of w.towers||[]){
    if(t.district==='old')continue;
    for(const s of [-1,1]){
      const edge=s>0?t.z1:t.z0,side=s>0?'s':'n';
      // Use the solid central spandrel, never a lift bay or free air above the roof.
      for(const start of [0,Math.floor(t.floors*.72)]){
        let floor=start;
        while(floor<t.floors-1 && (t.landings[floor]?.[side]!=null||t.landings[floor+1]?.[side]!=null||
              t.galleryFloors.includes(floor+1)||t.terraces.some(p=>p.level===floor+1)))floor++;
        if(floor>=t.floors-1||mounts.at(-1)?.t===t&&mounts.at(-1).side===side&&mounts.at(-1).floor===floor)continue;
        const len=t.district==='newtown'?2.64:3.05,h=len*.26,x=t.x,y=(floor+1)*t.fh-.035,z=edge+s*.53;
        w.box(x,y-h*.5-.035,edge+s*.34,len+.1,h+.07,.35,'cityBlack',{collide:false});
        board(x,y,z,len,s>0?0:Math.PI,(t.id+(s>0?3:0)+(start?5:0))%12);
        mounts.push({t,side,floor,x,y,z,len,h});
      }
    }
  }
  if(!pos.length)return;
  const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const m=new T.MeshBasicMaterial({map:tex,color:new T.Color(2.35,2.35,2.35)});
  const mesh=new T.Mesh(g,m);mesh.userData.keep=true;w.root.add(mesh);w.ownedArt.push(tex,m);w.signCount=idx.length/6;
  w.animated.push(t=>m.color.setScalar(w.game.settings.quality==='cinema'?3.5+.42*Math.sin(t*1.6):2.35));
}
