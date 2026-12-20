// One persistent draw for spall, splinters, and the hot shards from a blast.
import * as THREE from 'three';
import { rand } from './util.js';

export class Debris {
  constructor(game) {
    this.game=game;
    this.count=0; this.pool=[]; this.limit=0;
    this.transform=new THREE.Object3D();
    this.tint=new THREE.Color();
  }
  budget(limit) {
    if (!limit || limit!==this.limit) {
      if (this.mesh) {
        this.mesh.removeFromParent(); this.mesh.dispose();
        this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh=null;
      }
      this.count=0; this.limit=limit;
    }
    if (!limit || this.mesh) return;
    const mesh=this.mesh=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
      new THREE.MeshStandardMaterial({roughness:.77,metalness:.18}),limit);
    mesh.setColorAt(0,this.tint); // Compile the actual per-instance colour variant before the first hit.
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0; mesh.frustumCulled=false; mesh.visible=false; mesh.receiveShadow=true;
    this.game.scene.add(mesh);
  }
  emit(point,n,kind,scale=1) {
    if (!this.limit) return;
    const burst=kind==='blast', wood=kind==='wood', hot=kind==='metal'||burst;
    const many=burst ? 16 : wood ? 6 : 4;
    const floor=this.game.world?.groundHeight(point.x,point.z,point.y,.02,.04)??0;
    for(let i=0;i<many && this.count<this.limit;i++) {
      const slot=this.count++, size=rand(.012,.038)*scale*(burst?2:1);
      const chip=this.pool[slot] ??= {p:new THREE.Vector3(),v:new THREE.Vector3(),extent:new THREE.Vector3(),color:new THREE.Color()};
      chip.p.copy(point).addScaledVector(n,.028);
      chip.v.set(rand(-1.8,1.8),rand(.35,2.3),rand(-1.8,1.8)).addScaledVector(n,rand(.9,3));
      if(burst) chip.v.multiplyScalar(rand(1.4,3.8));
      chip.extent.set(size*(wood?3:1.35),size*(hot ? .25 : .58),size*(wood ? .38 : .83));
      chip.color.set(wood?0xbd8853:hot?0x5b5149:0xb2aa98).multiplyScalar(rand(.58,1.16));
      chip.hot=hot; chip.floor=floor+size*.42; chip.age=0;
      chip.life=rand(.42,.9)*(burst?1.55:1); chip.spin=rand(9,29); chip.angle=rand(0,6.28);
    }
  }
  update(dt) {
    const mesh=this.mesh;
    if(!mesh || !this.count) return;
    const shape=this.transform;
    for(let i=0;i<this.count;) {
      const a=this.pool[i];
      a.age+=dt;
      if(a.age>=a.life) {
        this.pool[i]=this.pool[--this.count]; this.pool[this.count]=a; continue;
      }
      a.v.y-=12*dt;
      a.p.addScaledVector(a.v,dt);
      if (a.p.y<a.floor) {
        a.p.y=a.floor; a.v.multiplyScalar(.47); a.v.y=Math.abs(a.v.y); a.spin*=.61;
      }
      a.angle+=dt*a.spin;
      shape.position.copy(a.p); shape.rotation.set(a.angle,a.angle*.73,a.angle*.38);
      shape.scale.copy(a.extent).multiplyScalar(Math.min(1,(a.life-a.age)*8));
      shape.updateMatrix(); mesh.setMatrixAt(i,shape.matrix);
      this.tint.copy(a.color);
      if(a.hot) {
        const heat=Math.exp(-a.age*11);
        this.tint.r+=6*heat; this.tint.g+=1.7*heat; this.tint.b+=.2*heat;
      }
      mesh.setColorAt(i++,this.tint);
    }
    mesh.count=this.count; mesh.visible=this.count>0;
    if (this.count) {
      for (const attr of [mesh.instanceMatrix,mesh.instanceColor]) {
        attr.clearUpdateRanges(); attr.addUpdateRange(0,this.count*attr.itemSize); attr.needsUpdate=true;
      }
    }
  }
  clear() {
    this.count=0;
    if(this.mesh){this.mesh.count=0; this.mesh.visible=false;}
  }
}
