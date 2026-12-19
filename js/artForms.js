// Horizontal sections: [height, half-width, front Z, rear Z, corner setback].
// Hard normals at folds, continuous distance UVs along each band. Indexed to merge
// with the ordinary boxes/cylinders in a rigid part without changing draw calls.
import * as THREE from 'three';

export function shellGeometry(sections, scale=1) {
  const pos=[], uv=[], index=[];
  const rings=sections.map(([y,w,n,s,c])=>[
    [-w+c,y,n],[w-c,y,n],[w,y,n+c],[w,y,s-c],
    [w-c,y,s],[-w+c,y,s],[-w,y,s-c],[-w,y,n+c]
  ]);
  for(let j=1;j<rings.length;j++) {
    const lower=rings[j-1], upper=rings[j];
    let u=0;
    for(let i=0;i<8;i++) {
      const k=(i+1)%8, a=lower[i], b=lower[k], start=pos.length/3;
      const next=u+Math.hypot(a[0]-b[0],a[2]-b[2])/scale;
      pos.push(...a,...upper[i],...b,...upper[k]);
      uv.push(u,a[1]/scale,u,upper[i][1]/scale,next,b[1]/scale,next,upper[k][1]/scale);
      index.push(start,start+1,start+2,start+2,start+1,start+3);
      u=next;
    }
  }
  for(const lid of [false,true]) {
    const ring=lid ? rings.at(-1) : rings[0], start=pos.length/3;
    for(const v of ring){pos.push(...v);uv.push(v[0]/scale,-v[2]/scale);}
    for(let i=1;i<7;i++) index.push(start,start+i+(lid?1:0),start+i+(lid?0:1));
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index); geo.computeVertexNormals();
  return geo;
}

export function addShell(group,m,sections) {
  const mesh=new THREE.Mesh(shellGeometry(sections),m);
  group.add(mesh);
  return mesh;
}

export function rimDetail(group,x,z,r,depth,dark,metal) {
  const sign=Math.sign(x), outer=x+sign*depth;
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(r*.48,r*.48,.018,12),dark);
  disc.rotation.z=Math.PI/2; disc.position.set(outer,r,z); group.add(disc);
  const band=new THREE.Mesh(new THREE.TorusGeometry(r*.73,.014,4,16),dark);
  band.rotation.y=Math.PI/2; band.position.set(x+sign*(depth-.012),r,z); group.add(band);
  for(let i=0;i<5;i++) {
    const a=i*Math.PI*.4;
    const spoke=new THREE.Mesh(new THREE.BoxGeometry(.018,r*.46,.043),metal);
    spoke.rotation.x=a; spoke.position.set(outer+sign*.011,r+r*.23*Math.cos(a),z+r*.23*Math.sin(a));
    group.add(spoke);
  }
}
