import {apartments,bays} from './cityFlats.js';
import {skyLift} from './skyLift.js';
import {lift,room} from './mapKit.js';
const trim={collide:false};
const walls=['cityPearl','citySlate','cityChampagne','citySlate','cityPearl'];
const plans=['双钥匙公寓','转角住宅','联合办公','公寓酒店','空中会所'];

// Keep a continuous lobby between all four doors. The stair core flips across the
// north half; the two southern bays and the opposite north bay take the rooms.
function furnish(w,t,f,kind){
  const {x,z,width,depth,east,accent}=t,y=t.fh*f;
  const side=east?-1:1,half=width/2-.18,back=depth/2-.18;
  const box=(u,v,h,a,b,c,m,solid=true)=>w.box(x+u,y+h,z+v,a,b,c,m,solid?{}:trim);
  const screen=(u,v,a,b,m='cityPearl')=>box(u,v,0,a,3.16,b,m==='glass'?m:'cityPlaster');
  const door=(s,v)=>{
    const a=x+s*1.52,b=x+s*half;
    w.wall(a,z+v,b,z+v,3.16,.15,'cityPlaster',[{c:s>0?1.42:half-2.94,w:1.55,y1:2.43}],y);
  };
  const couch=(u,v,s)=>{
    box(u,v-s*.71,.012,3.06,.015,2.28,'cityFrit',false);
    box(u,v,0,2.44,.46,.87,'citySlate');box(u,v+s*.36,.46,2.44,.51,.15,'cityFrit');
    box(u,v-s*1.19,0,1.42,.32,.56,'cityChampagne');
  };
  const consoleTable=(u,v,l)=>{
    box(u,v,0,l,.63,.61,'cityOak');box(u,v,.63,l+.04,.046,.65,'cityTile',false);
    for(const k of [-1,1])box(u+k*.59,v-.32,.42,.21,.035,.04,'steel',false);
  };
  const counter=(u,v,l)=>{
    box(u,v,0,l,.98,.78,'citySlate');box(u,v,.98,l+.18,.085,.88,'cityPearl');
    box(u,v-.4,.64,l-.16,.055,.03,accent,false);
  };
  const bed=(s)=>{
    const u=s*(half-1.85);
    box(u,back-1.57,0,2.05,.48,2.48,'cityChampagne');
    box(u,back-1.53,.48,1.97,.13,2.29,'cityPearl',false);
    box(u,back-.72,.61,1.6,.14,.49,'whitePaint',false);
  };
  // Ground lobbies and shared sky gardens are open, with a reception island and a banquette.
  if(!f || f%6===0){
    counter(side*(half-2.6),-3.65,3.55);
    consoleTable(-side*(half-2.35),back-1.44,3.45);
    couch(side*(half-2.1),back-1.42,1);
    if(f)consoleTable(-side*(half-2.6),3.35,3.7);
    else {
      for(let i=0;i<5;i++)screen(side*(half-1.2-.3*i),-back+1.18,.14,.58,'cityChampagne');
      box(0,0,.036,1.62,.012,depth-.45,'cityChampagne',false);
    }
    return;
  }
  switch(kind){
    case 0: // Two independent suites, a shared breakfast nook and a central hall.
      for(const s of [-1,1]){
        door(s,3.35);screen(s*1.52,(back+3.35)/2,.14,back-3.35);
        bed(s);
      }
      counter(side*(half-2.32),-3.48,3.02);break;
    case 1: // L-shaped kitchen, dining island, bedroom behind a return wall.
      door(-side,3.45);bed(-side);
      screen(-side*1.58,back-1.25,.16,2.5,'cityChampagne');
      counter(side*(half-2.18),-back+1.2,3.75);
      box(side*(half-.74),-back+2.84,0,.73,1.04,2.32,'citySlate');
      counter(side*(half-2.8),-3.23,2.36);couch(side*(half-2.46),back-1.46,1);break;
    case 2: // Glazed meeting room with an offset entry and two work benches.
      screen(side*(half+2.86)/2,3.45,half-2.86,.14,'glass');
      screen(side*2.8,back-1.08,.14,2.16,'citySlate');
      for(const s of [-1,1]){
        const u=s*(half-2.25);box(u,back-2.12,0,2.92,.79,1.04,'cityPearl');
        box(u,back-2.12,.79,1.42,.62,.09,'cityFrit');box(u,back-2.18,.9,1.15,.038,.025,accent,false);
      }
      consoleTable(side*(half-2.17),-3.16,3.18);break;
    case 3: // Hotel: end corridor wraps behind the service spine.
      for(const s of [-1,1]){
        screen(s*1.65,back-1.64,.16,3.28,'citySlate');
        screen(s*(half-1.12),3.36,2.24,.19);bed(s);
      }
      // Split the studio with an open shelf above a low storage cabinet.
      const u=side*(half-1.85);
      box(u,-3.15,0,3.35,1.04,.46,'cityChampagne');
      for(const h of [1.75,2.5])box(u,-3.15,h,3.35,.075,.46,'cityPearl');
      for(const du of [-1.62,0,1.62])box(u+du,-3.15,1.04,.1,2.12,.46,'citySlate');
      box(side*(half-2.3),-back+1.2,0,2.25,1.48,.55,'citySlate');break;
    default: // Lounge: freestanding feature wall, bar and two-sided seating.
      for(const s of [-1,1])couch(s*(half-2.26),back-1.52,1);
      screen(side*(half-2.27),-4.45,3.23,.24,'cityFrit');
      box(side*(half-2.27),-4.31,1.96,2.7,.07,.05,accent,false);
      counter(side*(half-2.27),-3.18,3.55);consoleTable(-side*(half-2.2),3.41,3.2);
  }
}

// Continuous U deck; no rail across either corner. The east wall is reserved for the lift.
function gallery(w,t,f){
  const {x0,x1,z0,z1,z,depth,width,accent}=t,y=f*t.fh;
  const deck=(x,z,a,b)=>w.box(x,y-.18,z,a,.18,b,'citySlate');
  const rail=(x,z,a,b)=>{
    w.box(x,y,z,a,1.01,b,'glass');w.box(x,y+1.01,z,a,.082,b,accent,trim);
  };
  deck(x0-1.125,z,1.9,depth+.35);rail(x0-2.02,z,.1,depth+.35);
  for(const s of [-1,1]){
    const edge=s>0?z1:z0;
    deck(x0+(width-2.075)/2,edge+s*1.125,width+2.075,1.9);
    rail(x0+(width-2.075)/2,edge+s*2.02,width+2.075,.1);
    rail(x1-.05,edge+s*1.125,.1,1.9);
  }
}

// Shared lounges open onto alternating terraces. Keep the next floor and
// neighbouring north-side lift clear, including the front rail and parapet.
function skyGarden(w,t,{level,span,reach,shift}){
  const x=t.x+shift,z=t.z1,y=level*t.fh,mid=z+(reach+.175)/2;
  w.box(x,y-.24,mid,span,.24,reach-.175,'citySlate');
  w.box(x,y-.18,z+reach+.012,span,.105,.045,t.accent,trim);
  w.box(x,y,z+reach-.05,span,1.06,.1,'glass');
  w.box(x,y+1.06,z+reach-.05,span,.075,.12,'steel',trim);
  for(const k of [-1,1]){
    const end=x+k*(span/2-.06),u=end-k*1.5;
    w.box(end,y,mid,.12,1.06,reach-.175,'cityFrit');
    w.box(u,y,z+reach-.56,2.76,.56,.74,'cityPearl');
    w.box(u,y+.56,z+reach-.56,2.68,.34,.67,'grass',trim);
    if(t.style===2||t.style===4)w.box(end,y+1.06,mid,.14,1.75,.17,'cityChampagne');
  }
  if(t.style===2||t.style===4){
    w.box(x,y+2.81,mid,span+.2,.15,reach-.175,'citySlate');
    w.box(x,y+2.75,mid,span-.56,.056,.1,'cityWarm',trim);
  }
}

function facade(w,t){
  const {x,x0,x1,z0,z1,width,depth,H,fh,floors,style,accent,district}=t;
  // Recessed spandrels, full-height blade fins, framed bays or projecting garden ledges.
  for(const s of [-1,1]){
    const z=s>0?z1:z0;
    for(const k of [-1,1]){
      const u=x+k*(width/2-.58),reach=[.46,.75,.3,.52,.86][style];
      w.box(u,0,z+s*(.18+reach/2),style===1?.85:.4,H,reach,'citySlate',trim);
      w.box(u,.4,z+s*(.19+reach),.085,H-.55,.038,(t.id+k)%3?'cityAzure':'cityRose',trim);
      for(let f=1+(t.id%3);f<floors;f+=4)
        w.box(u,fh*f+.35,z+s*(.22+reach),.09,1.82,.05,accent,trim);
      if(style===2||style===4)for(let i=1;i<4;i++)w.box(u-k*i*.27,0,z+s*.38,.11,H,.38,'cityChampagne',trim);
    }
    for(let f=1;f<floors;f++){
      if(t.galleryFloors.includes(f)||(s>0&&(district==='core'||t.terraces.some(d=>d.level===f))))continue;
      const fy=fh*f,shared=f%6===0;
      if(f%3===1)w.box(x,fy-.18,z+s*.68,width-.58,.066,.06,t.id%2?'cityAzure':'cityRose',trim);
      const reach=shared&&s>0?.98:style===0?.42:.16;
      w.box(x,fy-.24,z+s*(.18+reach/2),width-.3,.22,reach,shared?accent:'cityFrit',trim);
      if(shared&&s>0){
        for(const k of [-1,1]){
          w.box(x+k*width*.29,fy,z+s*.68,width*.29,.24,.84,'cityPearl');
          w.box(x+k*width*.29,fy+.24,z+s*.68,width*.27,.28,.72,'grass',trim);
        }
      }else if(style===1||style===3){
        const k=(f%2?1:-1)*(s>0?1:-1);
        w.box(x+k*width*.29,fy+.19,z+s*.23,width*.31,.57,.09,'cityFrit',trim);
      }
    }
  }
  if(district==='core'){
    // A stepped, louvred plant crown. Never place it over the stair exit.
    const k=t.east?-1:1, h=1.85+.84*style,u=x+k*(width/2-2.32),v=z0+depth*.32;
    w.box(u,H+.3,v,3.06,h,3.1,'citySlate');
    for(let i=0;i<4;i++)w.box(u,H+.48+i*.32,v+1.57,2.81,.1,.08,'steel',trim);
    w.box(u,H+.3+h,v,3.23,.1,3.3,accent,trim);
    if(style===1||style===4){
      w.box(u,H+.4+h,v,.16,5.2,.16,'steel');w.box(u,H+5.6+h,v,.21,.44,.21,'tailLamp',trim);
    }
  }
}

export function buildHome(w,b,crown){
  const {district,width,depth,x,z,floors,landings,id}=b;
  const belt=district==='newtown',style=id%5,east=!belt&&id%2===1;
  const wall=belt?walls[style]:'cityBlack';
  const levels=Array.from({length:floors+1},(_,i)=>i);
  b.liftXs=belt?[]:[x-width/2+3.59,x+width/2-3.59];
  b.shape=belt?'gallery':['L','U','step'][id%3];
  const accent=['cityJade','cityWarm','cityFrit','cityWarm','cityJade'][style];
  const galleryFloors=b.galleryFloors||[];
  for(const f of galleryFloors)landings[f]={...landings[f],s:0,...(belt?{n:0,w:1.25}:{})};
  const terraces=[];
  if(!belt)for(let baseLevel=5;baseLevel<floors;baseLevel+=6){
    const level=[baseLevel,baseLevel+1,baseLevel-1].find(i=>i<floors&&landings[i]?.s==null);
    if(level==null)continue;
    const span=width*.255;
    const shift=0;
    terraces.push({level,span,shift,reach:[2.28,3.34,2.8,2.6,3.56][style]});
    landings[level]={...landings[level],s:0};
  }
  const bands={};if(belt)for(let f=0;f<floors;f+=6)bands[f]='citySlate';
  const windowWidth=belt?1.85:[2.4,1.7,2.65,1.52,2.25][style];
  const face=[-width*.27,width*.27],ends=[-depth*.29,depth*.29];
  const windows=belt?{n:[-width*.28,-width*.125,width*.125,width*.28],s:[-width*.28,-width*.125,width*.125,width*.28],
    w:[depth*.26],e:[-depth*.17,depth*.27]}:{n:face,s:face,w:east?ends:[ends[1]],e:east?[ends[1]]:ends};
  w.tower(x,z,width,depth,floors,wall,{eastCore:east,landings,roofStairs:true,windows,windowWidth,
    windowTop:2.69,bands,roofMat:'citySlate',unitCore:!belt,liftOffsets:b.liftXs.map(v=>v-x),
    floorMat:'cityTile',lightColor:0xffdeb1,
    doors:belt?{n:[0],s:[0],e:[1.25],w:[1.25]}:{n:[0]}});
  const t=Object.assign(w.towers.at(-1),b,{style,accent,east,wall,galleryFloors,terraces,plan:belt?plans[style]:['中梯四户 · 书房','中梯四户 · 餐厨','中梯四户 · 双卧','中梯四户 · 起居'][id%4]});
  if(belt){
    room(w,x,t.z1,'n',2.12,1.08);
    w.box(x,0,z,width-.36,.034,depth-.36,'cityTile');
    w.furnishing=true;
    for(let f=0;f<floors;f++)furnish(w,t,f,(style+Math.floor(f/6))%5);
    w.furnishing=false;
  }else{
    room(w,x,t.z0,'s',1.45,1.08);
    for(const u of t.liftXs)skyLift(w,t,levels,u);
    apartments(w,t);bays(w,t);
  }
  {
    for(const f of galleryFloors)gallery(w,t,f);
    for(const terrace of terraces)skyGarden(w,t,terrace);
    facade(w,t);
    // Enamel returns, service ribs and stepped light channels at parapet level.
    // Keep the four corners clear of all door/bridge/zip anchors.
    const skin={collide:false,cinema:true};
    for(const s of [-1,1])for(const k of [-1,1]){
      const u=x+s*(width/2+.195),v=z+k*(depth/2-.67);
      w.box(u,.11,v,.12,t.H-.18,1.38,belt?'cityChampagne':'citySlate',trim);
      const ink=['cityRose','cityAzure','cityJade','cityWarm','cityAzure'][(t.id+(s>0?1:0))%5];
      for(const offset of [-.48,.48])w.box(u+s*.079,.26,v+offset,.05,t.H-.64,.09,'cityFrame',skin);
      for(let f=0;f<floors;f++){
        const y=f*t.fh;
        for(let n=0;n<3;n++)w.box(u+s*.09,y+.3+n*.14,v,.11,.053,.81,'cityAlloy',skin);
        if((f+t.id)%5!==1)w.box(u+s*.135,y+.87,v,.058,2.27,.097,ink,skin);
        if(f%4===0)w.box(u+s*.17,y+.8,v,.06,.137,1.19,ink,skin);
      }
    }
  }
  const side=belt?'e':'n',axis=belt?z-6.33:x+(east?-1:1)*(width/2-1.44);
  crown(w,t,side,axis);
  const base=0;
  lift(w,belt?t.x1+.2:axis,belt?axis:t.z0-.2,side,t.H+.3,base);

}
