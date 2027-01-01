// House of the drowned hart. All elevations are absolute; the crypt is cut
// INTO the rock shelf, not painted on the courtyard or hidden under a solid floor.
import * as T from 'three';
import {peak as Y,rim} from './mireLand.js';
import {trim,rod,pier,arch,effigy,brazier,breach} from './abbey.js';
import {drum} from './artCover.js';
import {ladder} from './mapKit.js';

function slab(w,x0,x1,z0,z1,y,m='cityRoom',h=.32){
  return w.box((x0+x1)/2,y-h,(z0+z1)/2,x1-x0,h,z1-z0,m);
}
// Subtract rectangular wells before generating geometry AND collision.
function deck(w,x0,x1,z0,z1,y,holes,m,h){
  const xs=[x0,x1,...holes.flatMap(q=>q.slice(0,2))].sort((a,b)=>a-b);
  for(let i=1;i<xs.length;i++){
    const a=xs[i-1],b=xs[i];if(a===b)continue;
    let edge=z0;
    for(const [l,r,n,s] of holes.filter(([l,r])=>l<=a&&b<=r).sort((p,q)=>p[2]-q[2])){
      if(n>edge)slab(w,a,b,edge,n,y,m,h);edge=s;
    }
    if(edge<z1)slab(w,a,b,edge,z1,y,m,h);
  }
}
function banquetTable(w,x,z,l){
  w.box(x,Y,z,2,.97,l,'wood',{visible:false});
  w.box(x,Y+.81,z,2,.16,l,'gunWood',trim);
  for(const i of [-1,1])for(const j of [-1,1])w.box(x+i*.81,Y,z+j*(l*.5-.24),.23,.82,.23,'wood',trim);
  for(let u=-l/2+1;u<l/2;u+=1.65){
    for(const s of [-1,1]){
      rod(w,[x+s*.72,Y+.97,z+u],[x+s*.72,Y+1,z+u],.15,.19,'cityRoom',9);
      w.box(x+s*1.25,Y,z+u,.58,.52,.56,'wood');w.box(x+s*1.52,Y+.5,z+u,.09,.64,.5,'wood',trim);
    }
    rod(w,[x,Y+.97,z+u],[x,Y+1.3,z+u],.06,.04,'cityTile');
    w.box(x,Y+1.3,z+u,.055,.12,.055,'windowLit',trim);
  }
}
function glass(w,x,z){
  for(let j=0;j<2;j++){
    const y=Y+6*j+1;
    arch(w,x,y,z,3.2,4.2,'concreteDark');
    for(let i=-1;i<=1;i++){
      w.box(x+i*.95,y,z,.07,3.55,.15,'darkMetal',trim);
      for(let t=0;t<5;t++)if(w.rng()>.27){
        const g=new T.CircleGeometry(.45,4);g.scale(.93,1,1);
        w.mesh(g,['clothRed','cityJade','windowLit','clothBlue'][(j+t+i+1)%4],x+i*.95+.35,y+.42+t*.75,z);
      }
    }
  }
}
function chandelier(w,x,z){
  rod(w,[x,Y+7,z],[x,Y+12,z],.055,.07,'darkMetal');
  for(const [r,h] of [[2.5,7.2],[1.45,6.2],[.7,5.3]]){
    const hoop=new T.TorusGeometry(r,.09,6,32,5.65);hoop.rotateX(Math.PI*.5);w.mesh(hoop,'cityChampagne',x,Y+h,z);
    for(let i=0;i<15;i++){
      const a=i*.39,b=x+r*Math.cos(a),c=z+r*Math.sin(a);
      if(i%3===0)rod(w,[x,Y+9,z],[b,Y+h,c],.038,.042,'rust');
      if(i%4!==0)w.mesh(new T.OctahedronGeometry(.14).scale(1,2+w.rng()*3,1),i%3?'cityGlass':'lamp',b,Y+h-.38,c);
    }
  }
  w.pointLight(x,Y+5.7,z,0xffad67,51,19);
}
function portrait(w,x,y,z){
  w.box(x,y,z,3,3.8,.18,'cityChampagne',trim);w.box(x,y+.16,z+.1,2.66,3.48,.08,'gunWood',trim);
  w.mesh(new T.SphereGeometry(.49,10,8).scale(.83,1.27,.14),'skinDark',x,y+2.49,z+.15);
  w.mesh(new T.SphereGeometry(.93,10,8).scale(1.08,1,.08),'clothRed',x,y+1.18,z+.15);
  for(const s of [-1,1])rod(w,[x+s*.74,y+1.92,z+.21],[x,y+1.3,z+.23],.09,.03,'cityChampagne');
}
function library(w){
  const colors=['clothRed','gunWood','clothBlue','cityChampagne','clothGreen'];
  for(const x of [-63,-55,-47,-39])for(const z of [-120,-110]){
    const fallen=x===-47&&z===-110;
    w.box(x,Y,z,fallen?3:.67,fallen?.72:3.45,6,'wood');
    if(fallen){for(let i=0;i<24;i++)w.box(x+4*w.rng(),Y+.03,z+6*w.rng()-3,.3,.09,.43,colors[i%5],{...trim,rotY:w.rng()*3});continue;}
    for(let j=0;j<5;j++){
      w.box(x,Y+.64*j,z,.98,.1,6,'gunWood',trim);
      for(let i=0;i<21;i++)if(w.rng()>.13)w.box(x,Y+.1+.64*j,z-2.8+i*.275,.88,.3+w.rng()*.22,.24,colors[(w.rng()*5)|0],trim);
    }
  }
  for(const x of [-60,-42]){
    w.box(x,45,-118,4,.68,6,'wood');w.box(x,45.68,-118,4,.22,6,'cityLinen',trim);
    w.box(x,45.91,-118,4,.1,4,'clothRed',trim);w.box(x,45,-121,4.12,2,.25,'gunWood');
    for(const s of [-1,1])w.box(x+s*2,45,-121,.2,3.6,.2,'wood');
    portrait(w,x,46,-127.6);
  }
}
function crypt(w){
  // Entire high plateau, except the two vaulted cellar mouths.
  deck(w,-145,145,-145,rim,Y,[[-22,22,-121,-101]],'rock',40);
  slab(w,-22,22,-121,-101,34,'brickDark',35);
  deck(w,-22,22,-121,-101,Y,[[-16,-8,-116,-112],[8,16,-116,-112]],'cityRoom');
  for(const s of [-1,1]){
    w.stairs(s*12,-114,4,8,5,s>0?'e':'w','brickDark',34);
    for(const u of [-118,-107]){
      pier(w,s*5,34,u,4.68,.5);
      for(let i=0;i<5;i++){
        const x=s*(11+i*1.45);
        drum(w,x,u,34,35.6,.61,'wood');rod(w,[x,34,u],[x,35.6,u],.57,.61,'wood',10);
        for(const y of [34.22,35.34])rod(w,[x,y,u],[x,y+.09,u],.63,.63,'darkMetal',10);
      }
    }
    brazier(w,s*2,34,-111,11);
  }
}
export function manor(w){
  crypt(w);
  const doors=(arr,offset)=>arr.map(c=>({c:c-offset,w:3.8,y1:3.6}));
  const screens=(arr,offset)=>arr.flatMap(c=>[0,6].map(y=>({c:c-offset,w:3.2,y0:y+1,y1:y+5.2})));
  const front=[-22,-9,9,22];
  w.wall(-27,-80,27,-80,12,.74,'brickDark',[...doors([-15,15],-27),{c:27,w:7,y1:6},...screens(front,-27)],Y);
  for(const x of front)glass(w,x,-80);
  for(const x of [-15,0,15])arch(w,x,Y,-80,x?3.8:7,x?3.6:6);
  w.wall(-27,-126,27,-126,12,.68,'brickDark',screens([-21,-8,8,21],-27),Y);
  for(const x of [-21,-8,8,21])glass(w,x,-126);
  for(const x of [-15,0,15])portrait(w,x,46,-125.54);
  // A high reception gallery overlooks the banquet floor; no slab across the stairheads.
  deck(w,-27,27,-126,-80,45,[[-19,19,-106,-84]],'cityRoom');
  deck(w,-27,27,-126,-80,51,[[-10,4,-122,-113],[7,17,-96,-89]],'metalRoof');
  for(const x of [-22,-11,0,11,22]){
    rod(w,[x,51,-126],[x,55,-103],.26,.23,'wood');rod(w,[x,55,-103],[x,51,-80],.23,.26,'wood');
  }
  rod(w,[-27,55,-103],[27,55,-103],.28,.28,'wood');
  slab(w,-27,27,-126,-121,Y+.045);slab(w,-27,27,-101,-80,Y+.045);
  for(const s of [-1,1]){
    slab(w,22*s-5,22*s+5,-121,-101,Y+.045);
    w.stairs(15*s,-101,5,10,6,'n','cityTile',Y);
    w.box(s*19.2,45,-95,.35,.98,21,'cityTile');
    w.box(s*6,45,-106.22,11,.96,.36,'cityTile');
    for(const z of [-87,-94,-109,-120])pier(w,s*19.9,Y,z,12,.76);
    banquetTable(w,s*7,-93,12);
    brazier(w,s*5,Y,-82);brazier(w,s*24,45,-99);
    for(const z of [-87,-109])w.pointLight(s*11,Y+3.6,z,0xf8b576,30,16);
  }
  for(let i=0;i<14;i++){
    const z=-81.45-i*2.78;if(i===7||i===11)continue;
    w.box(.18*Math.sin(3*i),Y+.048,z,4.88,.026,2.73,'clothRed',trim);
    for(const s of [-1,1])w.box(2.16*s,Y+.076,z,.09,.015,2.7,'cityChampagne',trim);
  }
  chandelier(w,0,-93);chandelier(w,0,-108);
  for(const s of [-1,1]){
    const [a,b]=s<0?[-69,-27]:[27,69],cx=s*48;
    w.indoorRects.push({x0:a,x1:b,z0:-128,z1:-78});
    for(const y of [39,45]){
      w.wall(s*27,-128,s*27,-78,6,.58,'brickDark',doors([-118,-102,-88],-128),y);
      w.wall(s*69,-128,s*69,-78,6,.58,'brickDark',y===39?doors([-114,-87],-128):screens([-114,-87],-128).filter(o=>o.y0<6),y);
      w.wall(a,-103,b,-103,6,.42,'wood',doors([cx-15,cx+2,cx+14],a),y);
      w.wall(a,-128,b,-128,6,.65,'brickDark',y===39?doors([cx-9,cx+9],a):[],y);
      w.wall(cx-10,-99,cx-10,-82,6,.4,'brickDark',doors([-95,-86],-99),y);
      w.pointLight(cx,y+3,-114,0xffb06c,26,14);w.pointLight(cx,y+3,-91,0xaad9ff,15,14);
    }
    const bays=[cx-16,cx-6,cx+6,cx+16];
    w.wall(a,-78,b,-78,12,.64,'brickDark',[...doors([cx-11,cx+11],a),...screens(bays,a)],Y);
    for(const x of bays)glass(w,x,-78);
    const holes=[[cx+9,cx+13,-96,-86]];
    if(s===1)holes.push([38,51,-99,-83]);
    deck(w,a,b,-128,-78,45,holes,'wood');
    const roofX=s>0?53:cx-4;
    deck(w,a,b,-128,-78,51,[[roofX,roofX+4,-96,-86],...(s>0?[[38,51,-99,-83]]:[[-64,-58,-125,-120]])],'brickDark');
    w.stairs(cx+11,-91,4,10,6,'n','wood',Y);w.stairs(roofX+2,-91,4,10,6,'s','wood',45);
    for(const x of bays)if(x!==cx-6){
      const length=4+w.rng()*7;
      rod(w,[x+2,51,-77.6],[x+2.35,51-length,-77.58],.08,.024,'trunk');
      for(let j=0;j<length*2;j++)w.mesh(new T.IcosahedronGeometry(.3).scale(1.3,1,.55),'leaves',x+2+.5*Math.cos(j*3),51-j/2,-77.48);
    }
    breach(w,cx+9,51,-102,6);breach(w,cx-10,51,-79,5);
  }
  w.indoorRects.push({x0:-27,x1:27,z0:-126,z1:-80});
  library(w);
  for(const s of [-1,1]){
    w.box(-49+s*4,Y,-89,2,1,5,'clothRed');w.box(-49+s*4.8,Y+1,-89,.36,.61,5,'wood');
    w.box(47+s*6,Y,-109,6,1,2,'wood');w.box(47+s*6,Y+1,-109,6,.16,2,'metal');
    w.box(47+s*6,Y,-124,9,2.8,1.6,'brickDark');arch(w,47+s*6,Y,-123,3,2.55);
  }
  banquetTable(w,33,-115,10);banquetTable(w,61,-115,10);
  effigy(w,45,Y,-91,1.1,true);breach(w,50,Y,-85,5);
  // West garret with exposed rafters, east bell tower off the roof walk.
  for(const z of [-119,-110,-101,-92,-83])for(const s of [-1,1]){
    rod(w,[-48+s*20,51,z],[-48,59,z],.27,.27,'wood');
    w.box(-48+s*17,51,z,.46,3,.46,'wood');
  }
  for(const s of [-1,1])for(let i=0;i<10;i++)if(!(s<0&&i>=6&&i<9)){
    const g=new T.BoxGeometry(21.6,.22,4.91);g.rotateZ(-s*.38);w.mesh(g,'metalRoof',-48+s*10,55,-125.5+i*5);
  }
  for(const s of [-1,1])w.box(-48+18*s,51,-103,2,2.1,49,'brickDark');
  for(const x of [-58,-50,-40])w.box(x,51,-109,2.6,1.2,3,'crate');
  w.pointLight(-48,54,-100,0xffa35a,22,16);
  for(const x of [50,64])for(const z of [-124,-110])pier(w,x,51,z,15,.89,'brickDark');
  slab(w,49,65,-125,-109,60,'wood');ladder(w,57,-109,'s',60,51,true);
  for(const s of [-1,1])w.box(57+7.6*s,60,-117,.5,1,15,'brickDark');
  rod(w,[57,63,-117],[57,65,-117],1.45,.6,'cityChampagne',16);
  w.mesh(new T.ConeGeometry(12,8,4).rotateY(Math.PI/4),'metalRoof',57,70,-117);
}

export function garden(w){
  slab(w,-140,140,-52,-40,Y+.06,'asphaltWet');
  for(let x=-132;x<135;x+=9){
    if(Math.abs(x-6)>14&&w.rng()>.34)w.box(x,Y,-37,6,.85,.7,'brickDark');
    if(w.rng()>.25)w.box(x,Y+.062,-46,3,.012,.15,'cityTile',trim);
    w.box(x,Y+.063,-49,.15,.01,4,'concreteDark',{...trim,rotY:w.rng()*2});
  }
  for(const x of [-86,-35,45,95]){
    const first=w.boxes.length,wreck=w.car(x,-45,1.22,0x463b32,true);
    wreck.position.y=Y+.06;
    for(const b of w.boxes.slice(first)){
      b.y0+=Y+.06;b.y1+=Y+.06;
      if(b.frame){b.frame.y0=b.y0;b.frame.y1=b.y1;}
    }
  }
  slab(w,-76,76,-69,-63,Y+.05,'tiles');slab(w,-5,5,-80,-52,Y+.07,'tiles');
  drum(w,0,-66,Y,Y+1.12,5.7,'cityTile');
  for(const [r,y] of [[5.7,.8],[2.8,2.6],[1.5,4.3]]){
    rod(w,[0,Y+y-.38,-66],[0,Y+y,-66],r*.72,r,'cityTile',24);
    w.mesh(new T.TorusGeometry(r,.22,6,30).rotateX(Math.PI/2),'rock',0,Y+y,-66);
  }
  pier(w,0,Y,-66,5,1);effigy(w,0,Y+5,-66,.8,true);
  for(const s of [-1,1]){
    for(const d of [15,37,60]){
      const x=s*d;slab(w,x-2,x+2,-78,-52,Y+.06,'tiles');
      for(const z of [-73,-57]){
        w.box(x+s*8,Y,z,11,.84,4.8,'brickDark');w.box(x+s*8,Y+.84,z,10.5,.09,4.56,'grass',trim);
        for(let i=0;i<11;i++)w.mesh(new T.IcosahedronGeometry(.6+w.rng()*.47),'leaves',x+s*(3+i),Y+.95,z+w.rng());
        if(d===37)effigy(w,x-5*s,Y,z,.73,z===-57);
      }
    }
    for(const z of [-65,-91,-119]){
      const x=s*(z===-65?85:97);breach(w,x,Y,z,10);
      for(const a of [-1,1])for(const b of [-1,1])pier(w,x+a*6,Y,z+b*5,5,.42);
      w.mesh(new T.ConeGeometry(9,4,4).rotateY(Math.PI/4),'metalRoof',x,Y+7,z);
      slab(w,x-6.6,x+6.6,z-5.5,z+5.5,Y+5.1,'wood');
    }
  }
  w.box(13,Y,-65,2,1.45,4,'wood');w.box(13,Y+1.45,-66,2,1,1,'clothRed');
  for(const s of [-1,1])for(const t of [-1,1])w.mesh(new T.TorusGeometry(.69,.105,5,16).rotateY(Math.PI/2),'darkMetal',13+s*1.08,Y+.78,-65+t*1.36);
}
