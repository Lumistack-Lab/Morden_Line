// Batch distant infantry by joint rather than by full rigs. Keep the original
// rig for hit/weapon anchors, all motion, the name tag and muzzle flash.
import * as T from 'three';
const transform=new T.Matrix4(),tint=new T.Color();
function pool(w,capacity){
  const geo=new T.BoxGeometry(),m=new T.MeshBasicMaterial();
  const mesh=new T.InstancedMesh(geo,m,capacity*16);
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count=0;w.root.add(mesh);w.ownedArt.push(mesh,m);w.crowd=mesh;return mesh;
}
function part(mesh,node,x,y,z,w,h,d,color){
  transform.makeScale(w,h,d).setPosition(x,y,z).premultiply(node.matrixWorld);
  mesh.setMatrixAt(mesh.count,transform);mesh.setColorAt(mesh.count++,tint.set(color));
}
export function updateCrowd(game){
  const {bots,world:w}=game;
  let mesh=w.crowd;
  if(mesh){mesh.count=0;mesh.visible=false;}
  if(!bots.length)return;
  const tier=game.quality.id;
  const batch=tier==='lite'||tier==='medium'||bots.length>=80;
  const range=game.opticPass?.enabled?95:tier==='lite'?13:tier==='medium'?24:tier==='high'?52:76;
  for(const b of bots){
    const p=b.model;if(!p?.hips)continue;
    const low=tier==='lite'||tier==='medium';
    const far=batch&&b.role==='mp'&&(low||b.alive&&!p.flash.visible)&&game.camera.position.distanceToSquared(b.pos)>range*range;
    // A muzzle flash lasts only a few frames. Re-enabling a full skeleton and
    // all its draw calls for that interval makes bursts hitch in crowded fights.
    if(p._farFlash)p._farFlash.visible=false;
    if(p._simple!==far){
      p.hips.visible=!far;p._simple=far;
    }
    if(!far||!p.root.visible)continue;
    if(!mesh||mesh.instanceMatrix.count<bots.length*16){
      if(mesh){
        w.root.remove(mesh);mesh.geometry.dispose();mesh.dispose();mesh.material.dispose();
        for(const item of [mesh,mesh.material]){
          const i=w.ownedArt.indexOf(item);if(i>=0)w.ownedArt.splice(i,1);
        }
      }
      mesh=pool(w,Math.max(32,Math.ceil(bots.length*1.25)));
    }
    // Only update the joints used below, not hundreds of invisible meshes.
    const bones=p._joints??=[p.root,p.hips,p.torso,p.neck,...p.arms.flatMap(a=>[a.upper,a.lower]),
      ...[p.legL,p.legR].flatMap(a=>[a.leg,a.knee,a.foot])];
    for(const joint of bones)joint.updateWorldMatrix(false,false);
    p.gun.updateWorldMatrix(false,false);
    if(p.flash.visible){
      if(!p._farFlash){
        p._farFlash=new T.Sprite(p.flash.material);p.root.add(p._farFlash);
      }
      const sprite=p._farFlash;
      sprite.visible=true;sprite.scale.copy(p.flash.scale);
      p.root.worldToLocal(p.muzzle.getWorldPosition(sprite.position));
    }
    const c=b.team==='A'?0x597584:0x88705e,armor=b.team==='A'?0x354755:0x4d453f,boot=0x282c34;
    part(mesh,p.torso,0,.31,0,.415,.54,.26,c);
    part(mesh,p.torso,0,.32,0,.435,.33,.345,armor);
    part(mesh,p.neck,0,.11,0,.215,.27,.22,0xae8c75);
    part(mesh,p.neck,0,.21,0,.266,.14,.27,armor);
    part(mesh,p.neck,0,.105,-.115,.205,.075,.04,boot);
    for(const a of p.arms){
      part(mesh,a.upper,0,0,0,.136,1,.135,c);
      part(mesh,a.lower,0,0,0,.1,1,.115,armor);
    }
    for(const a of [p.legL,p.legR]){
      part(mesh,a.leg,0,-.215,0,.161,.445,.173,c);
      part(mesh,a.knee,0,-.212,0,.132,.415,.141,armor);
      part(mesh,a.foot,0,.038,-.035,.137,.129,.24,boot);
    }
    part(mesh,p.gun,0,.02,-.13,.085,.129,.67,boot);
  }
  if(!mesh)return;
  mesh.visible=mesh.count>0;
  if(mesh.visible)for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
    a.clearUpdateRanges();a.addUpdateRange(0,a.itemSize*mesh.count);a.needsUpdate=true;
  }
}
