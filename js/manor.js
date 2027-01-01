// Hart House. The two wings have their own stair cores; a sunken wine store
// connects the service doors behind the great stair. Absolute elevations in metres.
import * as T from 'three';
import {peak as Y,rim,headLeft,headRight} from './mireLand.js';
import {trim,rod,deck,pier,arch,effigy,brazier,breach} from './abbey.js';
import {drum} from './artCover.js';
const C=12;
function taper(w,x,y,z,h=.28){
  rod(w,[x,y,z],[x,y+h,z],.051,.044,'wax');
  w.mesh(new T.OctahedronGeometry(.052).scale(.82,2.2,.82),'candle',x,y+h+.08,z);
}
function chandelier(w,x,z,floor,ceiling,large=false){
  const r=large?1.83:1.03,n=large?14:8,beam=ceiling-.34;
  const hoop=floor+Math.max(3.25,(beam-floor)*.56),hub=hoop+(large?1.77:1.08);
  w.box(x-.01,beam,z,large?22:10,.34,.39,'oak',trim);
  rod(w,[x,beam,z],[x,beam-.17,z],.2,.12,'iron');
  const links=Math.ceil((beam-.17-hub)/.17),step=(beam-.17-hub)/links;
  for(let j=0;j<links;j++){
    const g=new T.TorusGeometry(.069,.022,5,10).scale(1,step/.116,1);
    if(j%2)g.rotateY(Math.PI/2);w.mesh(g,'iron',x,beam-.17-step*(j+.5),z);
  }
  rod(w,[x,hub+.09,z],[x,hoop-.25,z],.087,.04,'brass');
  for(const d of [-.085,.085])w.mesh(new T.TorusGeometry(r,.052,6,n*3).rotateX(Math.PI/2),'iron',x,hoop+d,z);
  for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n,u=x+r*Math.cos(a),v=z+r*Math.sin(a);
    if(!(i%2)){rod(w,[x,hub,z],[u,hoop,v],.032,.032,'iron');rod(w,[x,hoop-.2,z],[u,hoop,v],.034,.046,'brass');}
    rod(w,[u,hoop-.14,v],[u,hoop+.16,v],.062,.12,'brass');taper(w,u,hoop+.16,v,.22+.11*w.rng());
  }
  w.pointLight(x,hoop+.42,z,0xffc486,large?134:55,large?22:15,true);
  (w.land.hoops??=[]).push({x,z,floor,ceiling,beam,bottom:hoop-.25});
}
function shelf(w,x,y,z){
  // Single furniture collider, rather than hundreds of snagging book edges.
  w.box(x,y,z,.64,2.83,3.8,'oak',{visible:false});
  w.box(x-.28,y,z,.08,2.82,3.8,'oak',trim);
  w.box(x,y,z,.69,.18,3.88,'oak',trim);
  for(const s of [-1,1])w.box(x,y+.18,z+s*1.84,.62,2.56,.12,'oak',trim);
  for(let i=0;i<=6;i++){
    const h=y+.18+i*.42;
    w.box(x,h,z,.67,.073,3.76,'oak',trim);
    if(i===6)break;
    let v=z-1.76;
    while(v<z+1.56){
      if(w.rng()<.08){v+=.17;continue;}
      const thick=.055+w.rng()*.085,tall=.207+w.rng()*.134;
      const binding=['brocade','tapestry','boards','oak','iron'][Math.floor(w.rng()*5)];
      const u=x+.04+w.rng()*.045;
      if(w.rng()<.09&&v<z+1.34){
        for(let j=0;j<3;j++)w.box(u,h+.073+j*.078,v+.16,.394,.077,.31,'boards',trim);
        v+=.33;continue;
      }
      w.box(u,h+.073,v+thick/2,.405,tall,thick,binding,trim);
      if(w.rng()<.43)w.box(u+.205,h+.065+tall*.82,v+thick/2,.007,.016,thick*.89,'brass',trim);
      v+=thick+.009;
    }
  }
}
function table(w,x,y,z,l){
  w.box(x,y,z,1.63,.87,l,'oak',{visible:false});w.box(x,y+.75,z,1.65,.12,l,'boards',trim);
  for(const a of [-1,1]){
    w.box(x,y,z+a*(l/2-.32),1.47,.18,.3,'oak',trim);
    w.box(x,y+.18,z+a*(l/2-.32),.47,.57,.26,'oak',trim);
    w.box(x,y+.61,z+a*(l/2-.32),1.43,.14,.27,'oak',trim);
  }
  w.box(x,y+.19,z,.16,.18,l-.46,'oak',trim);
  for(let v=z-l/2+.67;v<z+l/2-.2;v+=1.42){
    for(const s of [-1,1]){
      const a=x+1.24*s;
      w.box(a,y,v,.54,1.08,.55,'oak',{visible:false});w.box(a,y+.42,v,.53,.087,.55,'oak',trim);
      w.box(a+s*.228,y+.5,v,.068,.6,.5,'oak',trim);
      for(const i of [-1,1])for(const j of [-1,1])w.box(a+i*.198,y,v+j*.21,.075,.42,.073,'oak',trim);
      rod(w,[x+s*.56,y+.87,v],[x+s*.56,y+.899,v],.132,.18,'iron',12);
      rod(w,[x+s*.54,y+.87,v+.31],[x+s*.54,y+1.04,v+.31],.054,.071,'brass');
    }
    taper(w,x,y+.87,v);
  }
}
function cupboard(w,x,y,z){
  w.box(x,y,z,2,2.12,.73,'oak');
  for(const a of [-1,1]){
    w.box(x+a*.473,y+.15,z+.4,.91,1.86,.084,'boards',trim);
    for(const u of [.43,1.7])w.box(x+a*.77,y+u,z+.46,.33,.08,.045,'iron',trim);
    w.box(x+.14*a,y+1,z+.478,.07,.17,.07,'brass',trim);
  }
  w.box(x,y+2.12,z,2.13,.14,.82,'oak',trim);
}
function hearth(w,x,y,z){
  w.box(x,y,z+.69,4.25,.25,1.69,'flagstone');
  for(const s of [-1,1])w.box(x+s*1.57,y+.25,z+.47,.82,1.76,1.16,'ashlar');
  w.box(x,y+2.01,z+.47,4.16,.24,1.38,'carving');w.box(x,y+2.25,z+.41,3.45,3.37,1.08,'ashlar');
  w.box(x,y+.25,z+.1,2.32,1.76,.16,'iron',trim);
  for(let i=0;i<6;i++){
    const a=x-.81+i*.32;
    rod(w,[a-.32,y+.36,z+.33],[a+.28,y+.38,z+1.1],.11,.14,'bark');
    rod(w,[a,y+.43,z+.62],[a+.13,y+.66+w.rng()*.57,z+.59],.16,.014,i%2?'candle':'fire',6);
  }
  w.pointLight(x,y+1.1,z+1.51,0xff8943,33,11,true);
}
function portrait(w,x,y,z){
  // A painted, crackled miniature in a double moulding. Entire image is on the linen.
  const tex=w.palette.oil;
  w.box(x,y,z,2.54,3.16,.16,'oak',trim);w.box(x,y+.11,z+.094,2.32,2.94,.053,'brass',trim);
  w.mesh(new T.PlaneGeometry(2.13,2.75),tex,x,y+1.58,z+.125);
}
function painting(w){
  const cv=document.createElement('canvas');cv.width=384;cv.height=512;const c=cv.getContext('2d');
  const dab=(x,y,a,b,color,tilt=0)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,tilt,0,Math.PI*2);c.fill();};
  c.fillStyle='#352d20';c.fillRect(0,0,384,512);dab(211,181,143,163,'#554123');
  dab(174,401,164,143,'#42221b');dab(218,429,113,157,'#241d16');dab(190,274,90,30,'#afa177');
  dab(195,168,73,94,'#281b15');dab(218,170,43,70,'#ab7c51');dab(208,161,21,36,'#86522e');
  dab(211,157,8,3,'#241912');dab(245,157,5,3,'#39211a');dab(231,175,5,17,'#c8925c',-.31);
  dab(223,213,38,28,'#432712');dab(223,195,22,6,'#663c1e');dab(196,108,95,24,'#221914',.09);
  dab(189,86,62,39,'#321f16');dab(237,85,7,21,'#b89150',.37);dab(213,344,13,16,'#af853f');
  for(let i=0;i<21000;i++){c.fillStyle=i%2?'#ebcc7521':'#0c090533';c.fillRect(w.rng()*384,w.rng()*512,1,w.rng()*5);}
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
  w.palette.oil=new T.MeshStandardMaterial({map,roughness:.82});w.ownedArt.push(w.palette.oil,map);
}
function vault(w){
  // Carve both the headwaters and the complete interior out of the shelf. No
  // duplicate ground under the hall, and no floor over the service stairs.
  deck(w,-145,headLeft,-145,rim,Y,[],'heath',41);
  deck(w,headRight,145,-145,rim,Y,[[-36,60,-120,-78]],'heath',41);
  deck(w,-36,60,-120,-78,Y-.38,[[-5,29,-116,-101]],'foundation',40);
  deck(w,-5,29,-116,-101,34,[],'flagstone',36);
  deck(w,-36,60,-120,-78,Y,[[0,8,-111,-107],[16,24,-111,-107]],'flagstone');
  for(const s of [-1,1]){
    w.stairs(C+s*8,-109,4,8,5,s>0?'e':'w','foundation',34);
    for(const z of [-114,-104]){
      pier(w,C+4*s,34,z,4.62,.45,'foundation');
      for(let j=0;j<5;j++){
        const a=C+s*(6.5+j*1.45);drum(w,a,z,34,35.36,.55,'wood');
        rod(w,[a,34,z],[a,35.36,z],.51,.55,'oak',12);
        for(const t of [.14,.97,1.18])rod(w,[a,34+t,z],[a,34+t+.07,z],.57,.57,'iron',12);
      }
    }
    brazier(w,C+s*2.78,34,-103,23);
  }
}
function roof(w,cx,z0,z1,half,rise){
  const len=z1-z0,run=half+1,span=Math.hypot(run,rise),a=Math.atan2(rise,run);
  for(const s of [-1,1]){
    const g=new T.BoxGeometry(span,.27,len+1.3),uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*span/3.4,uv.getY(i)*len/3.4);
    g.rotateZ(-s*a);w.mesh(g,'slate',cx+s*run/2,53.7+rise/2,(z0+z1)/2);
    w.box(cx+s*(half-.26),51,(z0+z1)/2,.52,3.08,len,'ashlar');
    for(let z=z0+.5;z<z1;z+=5.1){
      rod(w,[cx+s*half,53.75,z],[cx,53.44+rise,z],.19,.24,'oak');
      rod(w,[cx+s*half,52.3,z],[cx+s*.66*half,53.5+rise*.34,z],.15,.12,'oak');
    }
    // Collision strips match the rake; actors may use the garret, not fly through tiles.
    for(let j=0;j<run;j++){
      const y=53.7+rise*(1-(j+.5)/run);
      w.box(cx+s*(j+.5),y-.17,(z0+z1)/2,1,.34,len,'slate',{visible:false});
    }
  }
  rod(w,[cx,53.7+rise,z0-.79],[cx,53.7+rise,z1+.79],.27,.27,'iron');
  for(const z of [z0+.24,z1-.24]){
    w.wall(cx-half+.52,z,cx+half-.52,z,2.71,.48,'ashlar',[-.42,0,.42].map(t=>({c:half-.52+t*half,w:1.47,y0:.97,y1:2.54})),51);
    for(let i=0;i<16;i++)w.box(cx,53.71+i*rise/16,z,(2*half)*(1-(i+.18)/16),rise/16,.47,'limewash');
    for(const t of [-.75,-.45,0,.45,.75])w.box(cx+t*half,53.71,z+(z<-97?-.27:.27),.25,rise*(1-Math.abs(t)),.21,'oak',trim);
    for(const s of [-1,1])rod(w,[cx+s*half,53.73,z+(z<-97?-.35:.35)],[cx,53.73+rise,z+(z<-97?-.35:.35)],.24,.24,'oak');
  }
}
function facade(w,a,b,z,bays,doors){
  for(const y of [39,45]){
    const entries=y===39?doors:[],windows=y===39?bays:bays.concat(doors);
    const ops=windows.map(x=>({c:x-a,w:2.23,y0:1.12,y1:4.69}));
    for(const x of entries)ops.push({c:x-a,w:x===C?5.3:3.24,y1:x===C?5:3.76});
    w.wall(a,z,b,z,5.62,.72,'ashlar',ops,y);
    for(const o of ops){
      const x=a+o.c,h=o.y0||0;arch(w,x,y+h,z,o.w,o.y1-h,'carving',.85);
      if(h){
        w.box(x,y+1,z,2.67,.12,1.05,'carving',trim);
        w.box(x,y+1.12,z,.092,3.59,.12,'iron',trim);w.box(x,y+3.13,z,2.23,.084,.12,'iron',trim);
      }else for(const s of [-1,1]){
        const u=x+s*(o.w*.5+.75),v=z+(z<-97?-.486:.486);
        w.box(u,y+.07,v,1.27,2.77,.14,'boards',trim);
        for(const h of [.25,1.99,2.56])w.box(u,y+h,v+(z<-97?-.09:.09),1.3,.1,.048,'iron',trim);
      }
    }
    w.box((a+b)/2,y+5.34,z,b-a,.28,.97,'foundation',trim);
  }
}
export function manor(w){
  painting(w);vault(w);
  w.indoorRects.push({x0:-36,x1:60,z0:-120,z1:-78});
  deck(w,-36,60,-120,-78,45,[[0,24,-101,-83],[-31,-27,-95,-85],[51,55,-95,-85]],'boards');
  deck(w,-36,60,-120,-78,51,[[-20,-16,-114,-104],[40,44,-114,-104]],'boards');
  facade(w,-8,32,-78,[-5,6,18,29],[1,12,23]);
  facade(w,-8,32,-120,[-4,4,20,28],[12]);
  roof(w,C,-120,-78,20,7);
  for(const [i,s] of [-1,1].entries()){
    const x=C+s*34,u=C+s*20;
    for(const z of [-78,-120])facade(w,x-14,x+14,z,[x-11,x-4,x+4,x+11],[x]);
    for(const level of [39,45]){
      const doors=list=>list.map(z=>({c:z+119.64,w:3.43,y1:3.58}));
      w.wall(u,-119.64,u,-78.36,5.62,.56,'limewash',doors([-113,-104,-88]),level);
      w.wall(C+s*47.64,-119.64,C+s*47.64,-78.36,5.62,.72,'ashlar',level===39?doors([-111,-89]):[-111,-102,-88].map(v=>({c:v+119.64,w:2.22,y0:1.08,y1:4.35})),level);
      w.wall(x-13.55,-99,x+13.55,-99,5.62,.52,'limewash',[5,14,23].map(c=>({c,w:3,y1:3.27})),level);
      for(const v of [-118,-103,-95,-81]){
        w.box(u+s*.35,level,v,.17,1.41,3.04,'boards',trim);
        w.box(u+s*.35,level+1.41,v,.23,.12,3.17,'oak',trim);
      }
      for(const v of [-109,-89])chandelier(w,x,v,level,level+5.62);
      for(const v of [-114,-103,-95,-85])w.box(x-12.5,level,v,.44,5.62,.48,'oak');
      cupboard(w,x+s*6,level,-98.28);portrait(w,x-s*5,level+1.35,-98.64);
      w.box(x+s*7,level+.006,-89,5,.022,9,'tapestry',trim);
    }
    w.stairs(C+s*41,-90,4,10,6,'n','flagstone',Y);
    w.stairs(C+s*30,-109,4,10,6,'s','boards',45);
    for(const v of [-92,-104,-115])pier(w,C+s*13.3,39,v,5.62,.58,'ashlar');
    w.stairs(C+s*9,-96,4.5,10,6,'n','flagstone',39);
    for(const j of [-1,1]){
      const a=C+s*9+2.19*j;
      rod(w,[a,40.08,-91],[a,46.08,-101],.075,.075,'oak');
      for(let k=0;k<=10;k++)w.box(a,39+.6*k,-91-k,.12,1.1,.12,'oak',trim);
    }
    w.box(C+s*12.14,45,-92,.28,1,18,'oak');w.box(C+s*12.14,46,-92,.36,.09,18,'brass',trim);
    w.box(C+s*3.32,45,-101.15,6.61,1.04,.29,'oak');
    for(const v of [-86,-97]){
      const a=C+s*12.76;
      w.box(a,Y,v,.62,11.62,.62,'oak');
      rod(w,[a,47.7,v],[a-s*3.3,50.49,v],.24,.21,'oak');
      w.box(a,45.52,v+.35,2.05,3.87,.092,'brocade',trim);
    }
    for(const z of [-85,-97])w.box(C+s*15.9,39,z,2.1,1.13,3.6,'oak');
    table(w,C+s*4.4,Y,-91,7.3);brazier(w,C+s*4,Y,-80.16,31);
    portrait(w,C+s*12,46.24,-119.53);
    for(const v of [-115,-104,-95,-84]){
      for(const side of [-1,1]){
        const a=x+side*12.7;
        rod(w,[a,51,v],[a,53.92,v],.16,.16,'oak');
      }
    }
    roof(w,x,-120,-78,14,5.8);
    w.pointLight(x,53,-101,0xffbb79,22,13);taper(w,x,52.2,-101);
    w.box(x,51,-101,2.6,1.2,1.68,'boards');w.box(x+3.74,51,-89,2.1,1.73,2.54,'oak');
    for(const v of [-110,-85])w.box(C+s*19,51,v,1.8,12.44,2.07,'ashlar');
    // Castings on the buttresses, with real bases down to the stone terrace.
    for(const j of [0,8,19,27,42]){
      const a=C+s*(j||3.99);
      w.box(a,Y,-77.22,.81,10.8,1,'foundation');w.box(a,Y+10.8,-77.22,1.07,.5,1.24,'carving');
    }
    if(!i){
      for(const a of [-31,-26,-20,-14])for(const v of [-115,-105])shelf(w,a,Y,v);
      table(w,-17,Y,-89,5);hearth(w,-16,39,-119.42);
    }else{
      for(const a of [39,52])table(w,a,Y,-110,10);
      hearth(w,42,Y,-98.57);cupboard(w,53,Y,-118.92);
    }
    // Four-poster, high-backed bed and a secluded writing table in each wing.
    w.box(x+s*6,45,-113,2.52,.59,3.06,'oak');w.box(x+s*6,45.59,-113,2.45,.21,3,'brocade');
    w.box(x+s*6,45.8,-114,2.14,.15,.73,'tapestry',trim);
    for(const m of [-1,1])for(const n of [-1,1])w.box(x+s*6+m*1.29,45,-113+1.55*n,.13,2.69,.13,'oak');
    w.box(x+s*6,47.69,-113,2.73,.11,3.24,'tapestry',trim);
    table(w,x,45,-88,3.49);
  }
  w.wall(-7.72,-101.65,31.72,-101.65,5.62,.55,'limewash',[4.3,19.72,35.14].map(c=>({c,w:4.02,y1:3.75})),Y);
  for(const x of [-3.42,12,27.42])arch(w,x,Y,-101.65,4.02,3.75,'oak',.72);
  w.box(C,Y+.004,-90,3.73,.024,21,'brocade',trim);
  for(const z of [-85,-97])w.box(C,50.05,z,25.6,.57,.48,'oak',trim);
  chandelier(w,C,-91,Y,50.62,true);chandelier(w,12,-112,45,50.62);
  hearth(w,4,45,-119.5);hearth(w,20,Y,-119.5);
  for(const x of [2,22])shelf(w,x,45,-109);
}
export function garden(w){
  // The carriageway crosses the ravine on a vaulted culvert upstream of the lip.
  for(const [a,b,y] of [[-139,headLeft,39.09],[headRight,139,39.09],[headLeft,headRight,39.98]])
    deck(w,a,b,-54,-44,y,[],'flagstone',a===headLeft?.36:.14);
  for(const sign of [-1,1]){
    const x=sign<0?headLeft:headRight;
    for(let i=0;i<4;i++)w.box(x+sign*(i+.5),39,-49,1,.98-.2225*(i+1),10,'flagstone');
    for(const z of [-53.84,-44.16])w.box(-65+sign*6.5,39.98,z,13,.83,.32,'ashlar');
  }
  for(const x of [-74,-56])w.box(x,39.3,-49,1.4,.32,10,'foundation');
  for(const s of [-1,1]){
    for(const d of [8,23,41]){
      const a=C+s*d;
      deck(w,a-1.8,a+1.8,-77.84,-54,39.05,[],'flagstone',.09);
      for(const z of [-72,-59]){
        w.box(a+s*7,Y,z,8.3,.86,3.7,'foundation');
        w.box(a+s*7,Y+.86,z,7.94,.11,3.47,'heath',trim);
        for(let i=0;i<11;i++)w.mesh(new T.DodecahedronGeometry(.53+.42*w.rng()),'leaflet',a+s*(3.48+i*.68),Y+1.17,z+w.rng()-.5);
      }
      if(d===23)effigy(w,a,Y+.05,-68,.87,s<0);
    }
    breach(w,C+s*39,Y,-65,6);brazier(w,C+s*6,Y,-68,32);
    for(let i=0;i<6;i++){
      const x=C+s*(10+i*8.8);if(x>headRight&&w.rng()<.7)w.box(x,Y,-37.3,6,.84,.64,'foundation');
    }
  }
  const z=-64;drum(w,C,z,Y,Y+1.02,4.45,'rock');
  for(const [r,y] of [[4.45,.94],[2.51,2.45],[1.18,3.79]]){
    rod(w,[C,Y+y-.58,z],[C,Y+y,z],r*.66,r,'ashlar',24);
    w.mesh(new T.TorusGeometry(r,.14,6,30).rotateX(Math.PI/2),'carving',C,Y+y,z);
  }
  pier(w,C,Y,z,4.28,.82);effigy(w,C,Y+4.28,z,.68,true);
}
