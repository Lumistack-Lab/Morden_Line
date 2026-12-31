// Batch distant infantry by joint rather than by full rigs. Keep the original
// rig for hit/weapon anchors, all motion, the name tag and muzzle flash.
import * as T from 'three';
const transform=new T.Matrix4(),tint=new T.Color();
function pool(w,capacity){
  const geo=new T.BoxGeometry(),m=new T.MeshLambertMaterial();
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
    'outgoingLight += diffuseColor.rgb * .16;\n#include <opaque_fragment>');};
  const mesh=new T.InstancedMesh(geo,m,capacity*16);
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count=0;w.root.add(mesh);w.ownedArt.push(mesh,m);w.crowd=mesh;return mesh;
}
function part(mesh,node,x,y,z,w,h,d,color){
  transform.makeScale(w,h,d).setPosition(x,y,z).premultiply(node.matrixWorld);
  mesh.setMatrixAt(mesh.count,transform);mesh.setColorAt(mesh.count++,tint.set(color));
}
// 远距离批次沿用各风格的真实配色，不能用固定队伍色把深色制服染成土黄。
const PALETTE={
  ally:{cloth:0x776c4f,armor:0x5e5440,helm:0x5a513d,face:0xae8c75},
  enemy:{cloth:0x3f4143,armor:0x262626,helm:0x1e1e1e,face:0x26262a},
  insurgent:{cloth:0x4e4b40,armor:0x4a4032,helm:0x8a7560,face:0x8a6248},
  snowA:{cloth:0xb7bcc2,armor:0xc9ced3,helm:0xd5d9de,face:0xae8c75},
  snowB:{cloth:0x3d3f38,armor:0x3a3a30,helm:0x2d2d26,face:0x26262a},
  urbanB:{cloth:0x4a3232,armor:0x2a1a1a,helm:0x201515,face:0x26262a},
  hvt:{cloth:0x3f4143,armor:0x3a2e22,helm:0x7a1e1e,face:0x8a6248},
};
const FALLBACK_A={cloth:0x597584,armor:0x354755,helm:0x354755,face:0xae8c75};
const FALLBACK_B={cloth:0x5e5750,armor:0x3c3832,helm:0x3c3832,face:0xae8c75};
export function updateCrowd(game){
  const {bots,world:w}=game;
  let mesh=w.crowd;
  if(mesh){mesh.count=0;mesh.visible=false;}
  if(!bots.length)return;
  const tier=game.quality.id;
  const batch=tier==='lite'||tier==='medium'||bots.length>=80;
  const range=game.opticPass?.enabled?95:tier==='lite'?46:tier==='medium'?48:tier==='high'?64:76;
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
    const pal=PALETTE[b.style]||(b.team==='A'?FALLBACK_A:FALLBACK_B);
    const c=pal.cloth,armor=pal.armor,boot=0x282c34;
    part(mesh,p.torso,0,.31,0,.415,.54,.26,c);
    part(mesh,p.torso,0,.32,0,.435,.33,.345,armor);
    part(mesh,p.neck,0,.11,0,.215,.27,.22,pal.face);
    part(mesh,p.neck,0,.21,0,.266,.14,.27,pal.helm);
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
