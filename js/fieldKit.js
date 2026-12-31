import * as T from 'three';

// A compressed sack lofted around its long axis. Bring the two cloth faces
// together at the hems; vary the fill, corners and tension across the stack.
function sack(detail,phase){
  const positions=[],uv=[],indices=[];
  const rings=detail?[-1,-.97,-.89,-.77,-.58,-.29,0,.28,.56,.77,.9,.97,1]:[-1,-.81,0,.81,1];
  const segments=detail?20:8;
  const round=x=>Math.sign(x)*Math.pow(Math.abs(x),.62);
  for(const [i,t] of rings.entries()){
    const edge=Math.abs(t), pinched=1-.79*edge**10;
    for(let j=0;j<=segments;j++){
      const a=j/segments*Math.PI*2,sy=round(Math.cos(a)),sz=round(Math.sin(a));
      const fold=Math.sin(a*5-phase+t*2)*.008*(.25+edge**3)+.0035*Math.sin(16*t+sz*2+phase);
      const seam=(j===segments/4||j===segments*3/4)?.011:0;
      const x=.291*t+.008*Math.sin(phase+sz*2)*edge;
      const y=sy*(.134+fold)*pinched+.009*Math.sin(phase+t*4)-.011*edge**2;
      const z=sz*(.211-.035*edge**6+fold+seam)-.014*sy;
      positions.push(x,y,z);uv.push(t*.5+.5,j/segments);
      if(i&&j){const b=i*(segments+1)+j,c=b-segments-1;indices.push(c-1,b,b-1,c-1,c,b);}
    }
  }
  for(const end of [0,rings.length-1]){
    const base=end*(segments+1);
    for(let i=1;i<segments-1;i++)indices.push(base,base+i+(end?0:1),base+i+(end?1:0));
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const n=g.attributes.normal,v=new T.Vector3(),u=new T.Vector3();
  for(let i=0;i<rings.length;i++){
    const j=i*(segments+1);v.fromBufferAttribute(n,j).add(u.fromBufferAttribute(n,j+segments)).normalize();
    n.setXYZ(j,v.x,v.y,v.z);n.setXYZ(j+segments,v.x,v.y,v.z);
  }
  return g;
}

// Changing quality exchanges only the shared geometry. Do not reseed map RNG,
// rebuild gameplay cover or duplicate each instance into the static vertex buffer.
export function fieldTier(w,q){
  if(!w.sackGroups&&!w.sackPlaces?.length)return;
  const fine=q.surface==='pbr';
  if(!w.sackGroups){
    w.sackGroups=[];
    const groups=new Map(),matrix=new T.Matrix4(),color=new T.Color();
    for(const bag of w.sackPlaces){
      const [x,,z,,,mat]=bag,key=mat.uuid+'/'+Math.floor(x/40)+'/'+Math.floor(z/40);
      if(!groups.has(key))groups.set(key,[]);groups.get(key).push(bag);
    }
    for(const bags of groups.values()){
      const phase=w.sackGroups.length*1.64;
      const mesh=new T.InstancedMesh(sack(fine,phase),bags[0][5],bags.length);
      mesh.userData.keep=true;mesh.castShadow=mesh.receiveShadow=true;
      for(const [i,[x,y,z,angle,tilt]] of bags.entries()){
        matrix.makeRotationFromEuler(new T.Euler(.054*Math.sin(i*5),angle,tilt,'YXZ')).setPosition(x,y,z);
        mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.setScalar(.79+.18*Math.sin(i*14.16+angle)));
      }
      mesh.computeBoundingSphere();w.root.add(mesh);w.ownedArt.push(mesh);
      w.sackGroups.push({mesh,phase,fine});
    }
    w.sackPlaces.length=0;
  }else for(const group of w.sackGroups){
    if(group.fine===fine)continue;
    group.mesh.geometry.dispose();group.mesh.geometry=sack(fine,group.phase);group.fine=fine;
    group.mesh.computeBoundingSphere();
  }
}

// Range: repeated steel joists, conduit, individual acoustic baffles, safety
// paint, braced backstop and distance boards. All below are visual-only.
export function dressRange(w){
  const piece=(x,y,z,s,h,d,m)=>w.box(x,y,z,s,h,d,m,{collide:false,worldUV:true});
  for(const z of [10.4,14.8,19.2,23.6]){
    piece(0,3.12,z,34,.28,.088,'darkMetal');
    for(const y of [3.1,3.35])piece(0,y,z,34,.043,.24,'steel');
    for(let x=-16;x<=16;x+=2)piece(x,3.14,z,.037,.21,.19,'metal');
  }
  for(let x=-16;x<=16;x+=2){
    piece(x,3.34,17,.14,.058,14,'metal');
    for(const z of [12.6,17,21.4])piece(x,3.23,z,.08,.11,4.2,'darkMetal');
  }
  for(const x of [-13,-6.5,0,6.5,13]){
    for(const z of [12.6,17,21.4]){
      piece(x,3.12,z,2.1,.1,.28,'darkMetal');
      piece(x,3.085,z,1.96,.046,.192,'lampCold');
      for(const side of [-1,1])piece(x+side*.82,3.08,z,.043,.08,.258,'steel');
    }
    for(const side of [-1,1])for(let i=0;i<10;i++)piece(x+side*2.95,.063,11+i*1.35,.048,.004,.72,'whitePaint');
  }
  for(const x of [-16,16])for(const z of [11,23]){
    piece(x,.06,z,.5,.08,.5,'steel');piece(x,.14,z,.33,.5,.33,'yellowPaint');
    for(const y of [.28,.52,.76])piece(x,y,z,.34,.084,.34,'darkMetal');
  }
  for(let i=-12;i<12;i++){
    const x=i*3;
    piece(x,0,-20.75,.18,4.32,.24,'darkMetal');piece(x,4.18,-21,3,.18,.65,'metal');
    for(const y of [.2,1.91,3.65])piece(x,y,-20.6,.29,.24,.075,'steel');
    for(let j=0;j<8;j++)piece(x+1.5,.12+j*.498,-20.76,2.82,.47,.15,j%3?'wood':'concreteDark');
    if(i%2===0){piece(x+1.5,3.85,-20.64,.67,.26,.08,'yellowPaint');piece(x+1.5,3.925,-20.59,.34,.11,.04,'darkMetal');}
  }
  piece(36,0,-20.75,.18,4.32,.24,'darkMetal');
  for(const z of [5,-5,-15])for(const sign of [-1,1]){
    const x=sign*19;
    piece(x,0,z,.088,1.76,.1,'darkMetal');piece(x,1.44,z,1.84,.86,.15,'darkMetal');
    piece(x,1.52,z+.08,1.68,.7,.015,'yellowPaint');
    const digits=String(20-z),bits=[63,6,91,79,102,109,125,7,127,111];
    for(let i=0;i<2;i++){
      const cx=x+(i-.5)*.44;
      for(const [j,[a,b]] of [[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]].entries()){
        if(bits[digits[i]]&(1<<j))piece(cx+a*.135,1.87+b*.25-(a?.113:.026),z+.093,a?.055:.26,a?.226:.052,.012,'darkMetal');
      }
    }
  }
  w.roofShades=[{x0:-17,x1:17,y0:3.4,y1:3.65,z0:10,z1:24,mat:'metalRoof'}];
}
