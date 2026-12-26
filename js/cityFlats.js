// Four dwellings on a mirrored stair landing. Reference: Archgo 20150530-102351
// (50–106 m²). Two end lifts supplement the central stair; keep public paths
// independent of private rooms, even on storeys without a bridge.
const trim={collide:false};
export function apartments(w,t){
  const {x,z,width,depth,floors,fh,z0,z1}=t,half=width/2-.19;
  const end=half-3.4;
  t.flats=[];
  // Dry tile over the city's shared wet ground; upper floors use the same slab.
  w.box(x,0,z,width-.36,.034,depth-.36,'cityTile');
  for(let f=0;f<floors;f++){
    const y=f*fh;
    const box=(u,v,h,a,b,c,m,solid=false)=>w.box(x+u,y+h,z+v,a,b,c,m,{collide:solid,inside:true});
    const wall=(u,v,a,b)=>box(u,v,0,a,3.16,b,'cityPlaster',true);
    // Entry hall, a transverse corridor at the stair and a narrow light cove.
    for(const s of [-1,1]){
      box(s*half*.56,-depth/2+1.5,2.98,half*.82,.17,1.72,'cityPlaster');
      box(s*half*.56,-depth/2+1.5,2.94,half*.72,.038,.085,'cityWarm');
      box(s*half*.56,0,3.06,half*.81,.09,1.95,'cityPlaster');
      box(s*half*.56,0,3.015,half*.76,.044,.12,'cityWarm');
      if(!f){
        box(s*2.75,-depth/2+.69,.03,.34,2.58,.52,'cityOak',true);
        box(s*2.75,-depth/2+.96,.31,.065,2.04,.042,'cityWarm');
        box(s*5.85,-depth/2+.41,.05,2.78,.43,.54,'cityOak',true);
      }
      for(const north of [true,false]){
        const lo=north?3.12:1.55,front=north?-depth/2+3.06:1.47;
        const back=north?-1.49:depth/2-.19,d=back-front;
        const door=north?end:lo+2.15;
        (w.flatEntries??=[]).push({x:x+s*door,y,z:z+front});
        if(!f)t.flats.push({x:x+s*door,z:z+front});
        box(s*(lo+half)/2,(front+back)/2,f?.002:.035,half-lo-.12,.011,d-.14,'cityRoom');
        // Split front wall around a real 1.6 m doorway, not a painted decal.
        wall(s*(lo+(door-.8-lo)/2),front,door-.8-lo,.16);
        wall(s*(half+door+.8)/2,front,half-door-.8,.16);
        box(s*door,front,2.38,1.6,.78,.16,'cityPlaster',true);
        // Single three-sided reveal; do not overlap the wall/header underside.
        box(s*door,front,2.368,1.76,.135,.226,'cityOak');
        for(const jamb of [-1,1])box(s*door+jamb*.832,front,0,.076,2.368,.208,'cityFrame');
        wall(s*lo,(back+front)/2,.14,d);
        if(north)wall(s*(lo+half)/2,back,half-lo,.16);
        const left=north?half:lo,sign=north?-1:1;
        const unit=(u,v,h,a,b,c,m,solid=false)=>box(s*(left+sign*u),front+v,h,a,b,c,m,solid);
        const span=half-lo,split=span*[.55,.52,.49,.59][t.id%4],bed=span-1.61;
        unit(split,d*.69,0,.15,3.16,d*.62,'cityPlaster',true);
        unit(split+.81,d*.39,0,1.64,2.44,.12,'cityOak',true);
        unit(split+.81,d*.39,2.44,1.64,.63,.12,'glass');
        // Compact wet core: frosted return, vanity and tiled splashback.
        unit(span-1.27,1.96,0,2.48,2.32,.12,'cityTile',true);
        unit(span-.34,1.05,0,.57,.84,1.52,'cityOak',true);
        unit(span-.34,1.05,.84,.6,.12,1.54,'cityPearl');
        unit(span-.12,1.04,1.1,.065,.88,1.24,'cityFrit');
        unit(bed,d-1.45,0,2.12,.4,2.36,'cityOak',true);
        unit(bed,d-1.45,.4,2.08,.2,2.3,'cityLinen');
        unit(bed,d-.71,.6,1.64,.14,.53,'cityPearl');
        unit(bed,d-.21,.38,2.24,.67,.12,'cityOak');
        const lounge=(t.id+f+(s>0?1:0))%3;
        if(t.id%4===0 && north){
          unit(.82,d-1.52,0,1.11,.79,2.19,'cityOak',true);
          unit(1.93,d-1.52,0,.66,.47,.59,'cityLinen',true);
          unit(.59,d-1.52,.8,.1,.74,1.24,'cityFrit');
        }else if(t.id%4===2 && !north){
          unit(1.27,d-1.69,0,1.72,.48,2.35,'cityLinen',true);
          unit(1.27,d-.86,.48,1.42,.14,.47,'cityPearl');
        }else if(lounge===1){
          unit(1.65,d-1.72,0,1.34,.77,1.98,'cityOak',true);
          for(const k of [-1,1])unit(1.65+k*1.06,d-1.74,0,.54,.51,.73,'cityLinen',true);
        }else{
          unit(.72,d-1.75,0,.93,.45,2.54,'cityLinen',true);
          unit(.36,d-1.75,.45,.2,.48,2.54,'cityLinen');
          unit(2.24,d-1.81,0,.82,.41,1.59,'cityOak',true);
          unit(split-.105,d-1.68,.93,.065,1.02,1.96,'cityFrit');
        }
        unit(.49,1.32,0,.73,.91,2.05,'cityOak',true);
        unit(.49,1.32,.91,.8,.08,2.1,'cityTile');
        unit(.38,1.32,1.65,.48,.81,2.05,'cityPlaster');
        unit(split*.51,d*.56,2.98,split-.34,.17,d*.74,'cityPlaster');
        unit(split*.51,d*.56,2.925,2.03,.05,.38,'cityWarm');
        unit(bed,d-.85,3.05,1.75,.08,.24,'cityWarm');
      }
    }
  }
  w.pointLight(x,2.55,z0+1.55,0xffdfaa,5,7);
}

// Projection widths vary independently of the rectangular load-bearing slab.
// Full-height bay wings change the footprint; the lightwell stays open to sky.
export function bays(w,t){
  const {x,z1,fh,floors,width,shape}=t;
  for(const s of [-1,1]){
    if(shape==='L'&&s<0)continue;
    const a=width*(shape==='step'&&s<0?.19:.285),u=x+s*width*.292;
    const d=shape==='step'&&s>0?2.02:shape==='L'?1.82:1.15;
    for(const k of [-1,1])w.box(u+k*(a/2-.09),0,z1+.18+d/2,.18,t.H,d,'citySlate');
    for(let f=0;f<floors;f++){
      const y=f*fh;
      w.box(u,y-.13,z1+.18+d/2,a,.13,d,'citySlate');
      w.box(u,y,z1+.18+d,a,1.05,.1,'cityFrit');
      w.box(u,y+1.05,z1+.18+d,a,.07,.14,'steel',trim);
      w.box(u,y+2.88,z1+.18+d,a,.28,.14,'citySlate',trim);
    }
    w.box(u,t.H,z1+.18+d/2,a,.21,d,'citySlate');
  }
}
