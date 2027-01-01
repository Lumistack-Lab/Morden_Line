import * as T from 'three';
const mat4=new T.Matrix4(),empty=new T.Matrix4().makeTranslation(0,-8192,0);
function draw(p){
  const {x,y,z,sx,sy,sz,mesh,index}=p;
  if(index<0)return;
  if(p.broken||p.slide>=1)mesh.setMatrixAt(index,empty);
  else {
    // Slide the leaf into the jamb; the resting edge stays inside the wall.
    const u=p.slide||0;
    mat4.makeScale(Math.max(.001,sx*(1-u)),sy,sz).setPosition(x-u*sx/2,y,z);
    mesh.setMatrixAt(index,mat4);
  }
  mesh.instanceMatrix.needsUpdate=true;
}
export function makePanels(w){
  w.panels=[];w.changedPanels=new Set();w.sliding=new Set();w.repairIn=120;w.epoch=0;
  if(w.def.id!=='neon')return;
  const sets=new Map();w.panelBatches=[];
  function panel(kind,x,y,z,sx,sy,sz,hp){
    const box=w.collider(x-sx/2,y-sy/2,z-sz/2,x+sx/2,y+sy/2,z+sz/2);
    const p={id:w.panels.length,kind,door:kind!=='窗玻璃',hp,maxHp:hp,x,y,z,sx,sy,sz,box};
    box.mat=kind.includes('玻璃')?'glass':kind==='铁门'?'steel':'wood';box.panel=p;
    w.panels.push(p);if(!sets.has(kind))sets.set(kind,[]);sets.get(kind).push(p);return p;
  }
  let i=0;
  for(const {x,y,z}of w.flatEntries||[]){
    const k=i++%3;panel(['木门','铁门','玻璃门'][k],x,y+1.19,z,1.58,2.36,.094,[78,155,28][k]);
  }
  i=0;
  for(const a of w.windows){
    if(a.legacy||!a.width)continue;
    const belt=w.districtAt?.(a.x,a.z)==='newtown';
    if(i++%(belt?2:4))continue;
    const len=a.width-.03;
    a.pane=panel('窗玻璃',a.x,(a.y0+a.y1)/2,a.z,a.nx?.032:len,a.y1-a.y0,a.nz?.032:len,12);
  }
  for(const [x,y,z,sx,sy,sz]of w.plazaGlass||[]){
    const length=Math.max(sx,sz),n=Math.ceil(length/2.2),step=length/n;
    for(let j=0;j<n;j++){
      const d=(j+.5)*step-length/2;
      panel('窗玻璃',x+(sx>sz?d:0),y,z+(sz>sx?d:0),sx>sz?step:sx,sy,sz>sx?step:sz,18);
    }
  }
  for(const [name,list]of sets){
    const glass=name.includes('玻璃');
    const m=w.surfaceMat(glass?'cityGlass':name==='木门'?'cityOak':'cityAlloy').clone();
    if(glass){m.side=T.FrontSide;m.opacity=name==='玻璃门'?.54:.29;m.transparent=true;m.depthWrite=false;m.color.setHex(0x51d0ef);}
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),m,list.length);
    mesh.userData.keep=true;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const groups=new Map();
    list.forEach((p,index)=>{
      Object.assign(p,{index,mesh});draw(p);
      const key=[Math.floor(p.x/20),Math.floor(p.y/12),Math.floor(p.z/20)].join(',');
      if(!groups.has(key))groups.set(key,{bounds:new T.Box3(),items:[],base:0});
      const group=groups.get(key);group.items.push(p);const x=p.sx*.5,y=p.sy*.5,z=p.sz*.5;
      group.bounds.expandByPoint({x:p.x-x,y:p.y-y,z:p.z-z}).expandByPoint({x:p.x+x,y:p.y+y,z:p.z+z});
    });
    w.panelBatches.push({mesh,groups:[...groups.values()],door:list[0].door});
    w.root.add(mesh);w.ownedArt.push(mesh,m);
  }
}
export function change(w,p,dmg,open=false,remote=false){
  if(!p||p.broken||p.open||open&&!p.door||!open&&!(dmg>0))return;
  const net=w.game.mode?.net;
  if(net&&!remote&&!w.game.mode.isHost){net.bc({e:'panel',id:p.id,dmg:Math.min(999,dmg),open,epoch:w.epoch});return;}
  w.changedPanels.add(p);
  if(!open&&((p.hp-=dmg)>0))return;
  p.broken=!open;p.open=open;p.box.disabled=true;
  if(open){p.slide=0;w.sliding.add(p);}else {
    draw(p);w.game.makeNoise?.(new T.Vector3(p.x,p.y,p.z),23,null,true);
  }
  if(!remote)net?.bc({e:'panel',id:p.id,dmg:999,open,epoch:w.epoch});
  if(w.game.camera.position.distanceToSquared(p)<225)w.game.audio?.click(open?260:1400,.08,.42,new T.Vector3(p.x,p.y,p.z));
}
export function tick(w,dt){
  for(const p of w.sliding){p.slide=Math.min(1,p.slide+dt*3.75);draw(p);if(p.slide===1)w.sliding.delete(p);}
  w.repairIn-=dt;if(w.repairIn>0||w.game.mode?.net&&!w.game.mode.isHost)return;
  reset(w);w.game.mode?.net?.bc({e:'repair',epoch:w.epoch});
}
export function reset(w){
  w.epoch++;w.repairIn=120;w.sliding.clear();
  for(const p of w.changedPanels){
    if(w.game.entities?.some(e=>e.alive&&e.pos&&Math.abs(e.pos.x-p.x)<p.sx/2+.4&&Math.abs(e.pos.z-p.z)<p.sz/2+.4&&Math.abs(e.pos.y+.88-p.y)<p.sy/2+.88))continue;
    p.hp=p.maxHp;p.broken=p.box.disabled=p.open=false;p.slide=0;draw(p);w.changedPanels.delete(p);
  }
  for(const p of [...w.props,...w.tanks]){
    p.hp=p.maxHp;p.smokeAcc=p.hitT=0;
    if(p.alive)continue;
    p.alive=true;p.group.visible=true;
    for(const [o,m]of p.savedMaterials||[])o.material=m;
    if(p.stump){w.root.remove(p.stump);p.stump.traverse(o=>o.geometry?.dispose());w.boxes=w.boxes.filter(b=>b!==p.stumpBox);p.stump=null;}
    if(p.kind==='barrel'||!p.kind)w.boxes.push(...p.cols);
  }
}

export function viewPanels(w,frustum,eye,interior,range){
  for(const {mesh,groups,door}of w.panelBatches||[]){
    let n=0;
    for(const group of groups){
      const show=group.bounds.distanceToPoint(eye)<(door?interior:range)&&frustum.intersectsBox(group.bounds);
      const base=show?n:-1;
      if(group.base!==base||group.first!==true){
        group.base=base;group.first=true;
        for(let j=0;j<group.items.length;j++){
          const p=group.items[j];p.index=show?n+j:-1;if(show)draw(p);
        }
      }
      if(show)n+=group.items.length;
    }
    mesh.visible=n>0;mesh.count=n;
  }
}
// Resolve partition conflicts after furnishing and before batching. A rejected
// opening gets a full-depth wall insert rather than an invisible jump veto.
export function sealWindows(w){
  if(w.def.id!=='neon'||!w.windows.length)return;
  w._boxIndexOn=true;w._buildBoxIndex();const blocked=[];
  w.windows=w.windows.filter(a=>{
    if(!a.width||a.legacy)return true;
    for(const d of [.52,1.25]){
      const x=a.x-d*a.nx,z=a.z-d*a.nz;
      if(w.solidAt(x,a.y0+.32,z,.34)||w.solidAt(x,a.y0-.37,z,.33)){blocked.push(a);return false;}
    }
    return true;
  });
  w._boxIndexOn=false;
  for(const a of blocked)w.box(a.x,a.y0,a.z,a.nx?.35:a.width,a.y1-a.y0,a.nz?.35:a.width,'cityPlaster',
    {facade:a.axis?{axis:a.axis,color:w.surfaceMat(a.coat).color}:null});
  w.sealedWindows=blocked.length;
}
