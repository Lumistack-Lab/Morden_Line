import * as T from 'three';
// Closed lofts. Each station is [z, bottom, top, half width]. The caps share
// the same rim as the walls. Duplicate vertices only for the shading seams.
const cache=new Map();
export function loft(stations,roundness,low){
  const key=JSON.stringify([stations,roundness,low]);
  if(cache.has(key))return cache.get(key);
  const verts=[],uv=[],indices=[];
  // Only fully round tubes and collars use a shared radial normal. Flat panels,
  // chamfers and end plates share edge positions but never shading normals.
  const tube=roundness===1,n=tube&&!low?16:8;
  function put([x,y,z]){verts.push(x,y,z);uv.push(z*4,(x+y)*4);}
  function ring([z,b,t,w]){
    if(tube)return Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n;return [w*Math.cos(a),(t+b+(t-b)*Math.sin(a))/2,z];
    });
    const d=Math.min(w*.16,(t-b)*.085,.00065+.0026*roundness);
    return [[w,b+d,z],[w,t-d,z],[w-d,t,z],[d-w,t,z],
      [-w,t-d,z],[-w,b+d,z],[d-w,b,z],[w-d,b,z]];
  }
  const rings=stations.map(ring),stride=tube?n:n*2;
  for(const row of rings){
    const start=verts.length/3;
    for(let i=0;i<n;i++){
      put(row[i]);
      if(!tube)put(row[(i+1)%n]);
      if(!start)continue;
      const a=start+(tube?i:2*i),b=tube?start+(i+1)%n:a+1;
      indices.push(a-stride,b-stride,a,a,b-stride,b);
    }
  }
  for(const end of [0,1]){
    const start=verts.length/3;
    for(const [x,y,z] of end?rings.at(-1):rings[0]){verts.push(x,y,z);uv.push(x*4,y*4);}
    for(let i=1;i<n-1;i++)indices.push(start,start+i+1-end,start+i+end);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  cache.set(key,g);return g;
}
export function receiver(id,m,h){
  const z=.07-m.recv,t=.03+h/2;
  const classic=['m870','m590','m24','sks','m14','b1301','thompson'].includes(id);
  const bottom=m.bullpup?-.028:classic?-.017:id==='vector'?-.074:-.033;
  const well=m.mag==='pistol_long'?.6:m.bullpup?.74:classic?.42:.54;
  return [[z-.004,.003,t-.006,.024],[z+.008,-.004,t,.026],
    [z+m.recv*.12,-.006,t,.026],[z+m.recv*.22,bottom+.003,t,.026],
    [z+m.recv*well,bottom,t,.026],[z+m.recv*(well+.07),-.015,t,.026],
    [.045,-.015,t,.026],[.068,-.01,t-.002,.025],[.074,.003,t-.008,.021]];
}
export function arcOutline(length,depth,angle,low){
  const points=[],n=low?6:16,r=length/angle;
  for(const side of [-1,1])for(let i=0;i<=n;i++){
    const a=angle*(side<0?i:n-i)/n,local=r+side*depth/2;
    points.push([local*Math.cos(a)-r,.012-local*Math.sin(a)]);
  }
  return points;
}

// Local visual profiles, ordered muzzle to breech. t is a fraction of the
// existing furniture span; the original rig still owns the sight and muzzle.
const contours={
  aug:[.56,[[0,14,50,18],[.045,9,55,21],[.44,9,55,21],[.75,-6,61,26],[1,-9,61,26]]],
  famas:[.41,[[0,5,51,19],[.12,-6,57,25],[.65,-9,59,27],[.83,-5,61,27],[1,-4,63,26]]],
  tar21:[.57,[[0,9,53,19],[.16,-5,59,26],[.56,-17,62,31],[.88,-22,63,32],[1,-15,63,29]]],
  g36c:[.39,[[0,4,50,20],[.09,-3,55,24],[.68,-9,60,29],[.92,-11,61,30],[1,-8,61,28]]],
  qbz191:[.36,[[0,9,56,21],[.06,2,63,25],[.72,-2,64,27],[.92,-8,64,29],[1,-7,63,28]]],
  ak74:[.73,[[0,9,42,18],[.12,-1,45,22],[.4,-7,47,26],[.73,-3,47,25],[.94,1,46,22],[1,0,45,21]]],
  m16:[.44,[[0,5,55,22],[.04,1,59,26],[.88,0,60,27],[.95,-3,63,30],[1,1,60,26]]],
  hk417:[.29,[[0,4,59,25],[.04,-3,64,29],[.76,-5,64,30],[.91,-8,64,32],[1,-6,63,30]]],
  g3:[.69,[[0,11,48,17],[.09,5,51,19],[.62,-2,54,24],[.91,-7,56,27],[1,-4,56,25]]],
  fal:[.54,[[0,9,45,16],[.06,5,49,19],[.58,0,53,23],[.88,-4,55,25],[1,-3,55,24]]],
  p90:[.68,[[0,11,53,18],[.12,0,59,25],[.29,-15,61,31],[.52,-21,63,33],[.75,-19,63,32],[1,-10,63,29]]],
  vector:[.32,[[0,9,55,21],[.14,0,60,25],[.46,-5,62,27],[.72,-12,62,28],[1,-33,62,31]]],
  mp7:[.39,[[0,4,50,17],[.09,-2,59,22],[.35,-7,61,24],[.86,-9,61,24],[1,-6,60,23]]],
  svd:[.76,[[0,14,53,17],[.08,8,58,21],[.28,3,61,24],[.86,0,63,25],[1,5,60,22]]],
  m82:[.27,[[0,7,56,24],[.05,-1,64,31],[.64,-1,64,31],[.81,-7,64,34],[1,-7,64,34]]],
  m200:[1,[[0,6,60,27],[.05,2,64,31],[.09,4,62,29],[.85,4,62,29],[.89,0,66,33],[1,0,66,33]]],
  m870:[.75,[[0,1,47,18],[.06,-13,48,25],[.18,-19,48,29],[.8,-18,48,29],[.9,-11,48,24],[1,0,47,19]]],
  benelli:[.52,[[0,1,53,20],[.09,-8,56,24],[.29,-14,52,27],[.78,-16,54,28],[.94,-10,57,26],[1,-6,56,24]]],
  m249:[.33,[[0,2,48,21],[.09,-15,52,30],[.22,-21,55,33],[.83,-21,55,33],[.96,-12,56,30],[1,-8,58,26]]],
  pkm:[.8,[[0,14,49,17],[.18,13,52,20],[.72,12,54,21],[.87,4,56,24],[1,-4,60,26]]],
  m4:[.89,[[0,8,53,21],[.07,7,54,22],[.13,5,56,24],[.88,-2,62,30],[.95,0,61,29],[1,5,57,24]]],
  ak:[.5,[[0,7,40,19],[.06,3,43,23],[.21,-6,43,26],[.76,-6,43,26],[.92,1,43,23],[1,1,43,23]]],
  qbz95:[.57,[[0,9,54,21],[.09,1,59,29],[.25,-3,62,32],[.8,-7,63,33],[.96,-16,63,31],[1,-14,60,28]]],
  hk416:[.28,[[0,4,59,24],[.035,-2,63,28],[.82,-2,63,28],[.91,-5,63,30],[1,-4,63,29]]],
  scarl:[.37,[[0,7,62,21],[.08,-1,67,26],[.18,-3,67,26],[.74,-3,67,26],[.9,-8,67,27],[1,-8,67,27]]],
  scar:[.32,[[0,4,61,23],[.05,-4,67,28],[.62,-4,67,28],[.81,-11,67,29],[1,-12,67,29]]],
  mp5:[.74,[[0,11,46,16],[.08,6,49,18],[.26,0,50,20],[.84,-13,53,27],[.96,-14,54,28],[1,-9,53,26]]],
  awp:[.42,[[0,2,36,23],[.05,-6,39,27],[.84,-12,42,28],[.93,-19,46,29],[1,-20,46,29]]]
};
export function sculptFore(id,front,rear,p){
  const spec=contours[id];if(!spec)return false;
  const {skin,metal,steel,body,furn,dark,low}=p;
  const z=t=>front-.003+(rear-front+.009)*t;
  const [exponent,stations]=spec;
  skin(stations.map(([t,b,h,w])=>[z(t),b/1000,h/1000,w/1000]),exponent,furn,'x1-fore');
  const name='x1-'+id;
  if(['aug','famas','tar21','g36c','qbz191','ak74','m16','hk417','g3','fal'].includes(id)){
    if(id==='ak74')skin([[z(.04),.038,.057,.015],[z(.16),.036,.066,.019],[z(.86),.035,.066,.02],[rear,.036,.059,.016]],.78,furn,'upper-guard');
    if(id==='g3'||id==='fal')skin([[front,.04,.055,.008],[z(.1),.039,.061,.011],[rear+.025,.04,.065,.012]],1,metal,'upper-tube');
    // 191 顶导轨改由 gunmodel.js 与机匣顶导轨统一生成（同材质、齿形、高度、齿距），避免两段样式不一。
    if(['m16','hk417'].includes(id)){
      skin([[front,.046,.06,.012],[z(.05),.046,.067,.017],[rear,.046,.067,.017]],.3,metal,'rail-bed');
      if(!low)for(let i=0;i<13;i++){
        const a=z(.09+i*.064);
        skin([[a,.059,.067,.014],[a+.003,.061,.07,.017],[a+.008,.059,.068,.015]],.3,dark,'rail-tooth');
      }
    }
    const slots={g36c:2,qbz191:5,fal:3,g3:4,famas:3,tar21:4,hk417:6}[id];
    if(slots&&!low)for(let i=0;i<slots;i++){
      const t=.2+.59*i/slots,a=z(t),b=z(t+.33/slots);
      const j=stations.findIndex(row=>row[0]>=t),lo=stations[j-1],hi=stations[j];
      const w=(lo[3]+(hi[3]-lo[3])*(t-lo[0])/(hi[0]-lo[0]))/1000;
      for(const side of [-1,1]){
        const slot=skin([[a,.028,.034,.001],[a+.004,.025,.038,.002],[b-.004,.025,.038,.002],[b,.028,.034,.001]],.62,dark,'vent');
        slot.position.x=side*(w-.0007);
      }
    }
  }else if(['p90','vector','mp7','svd','m82','m200'].includes(id)){
    if(id==='svd')skin([[front,.035,.057,.014],[z(.09),.035,.065,.018],[z(.94),.034,.066,.019],[rear,.034,.06,.017]],.78,metal,'upper-shroud');
    if(id==='m200')skin([[z(.07),.054,.063,.01],[z(.12),.054,.069,.012],[rear,.052,.069,.012]],.3,metal,'top-spine');
    if(!low&&['svd','m82','m200'].includes(id)){
      const count=id==='svd'?6:id==='m82'?5:8;
      for(let i=0;i<count;i++)for(const side of [-1,1]){
        const t=.17+i*.62/count,a=z(t),b=z(t+.39/count);
        const vent=skin([[a,.029,.037,.001],[a+.004,.025,.041,.002],[b-.004,.025,.041,.002],[b,.029,.037,.001]],.63,dark,'recess');
        vent.position.x=side*(id==='svd'?.022+t*.003:id==='m82'?.031:.029);
      }
    }
  }else if(['m870','benelli','m249','pkm'].includes(id)){
    if(id==='pkm')skin([[z(.03),-.009,.016,.012],[z(.79),-.012,.018,.015],[z(1),-.011,.028,.019]],1,metal,'gas-jacket');
    else if(!low){
      const pump=id==='m870',saw=id==='m249';
      for(let i=0;i<(pump?10:6);i++){
        const a=z(.24+i*(pump?.057:.1)),w=saw?.033:pump?.029:.028;
        const b=saw?-.021:pump?-.018:-.015,h=saw?.055:pump?.048:.053;
        skin([[a,b+.001,h-.001,w-.001],[a+.003,b-.002,h+.001,w+.002],[a+.007,b,h,w]],exponent,saw?dark:furn,'fore-rib');
      }
    }
  }else if(id==='m4'){
    skin([[z(.9),-.002,.062,.03],[z(.95),-.005,.065,.033],[z(1),.001,.059,.027]],1,metal,name);
    if(!low)for(let i=0;i<7;i++){
      const t=.16+i*.105,r=.024+t*.007;
      skin([[z(t),.03-r,.03+r,r],[z(t)+.004,.028-r,.032+r,r+.002],[z(t)+.009,.03-r,.03+r,r]],1,furn,'x1-rib');
    }
  }else if(id==='ak'){
    skin([[z(.03),.038,.052,.016],[z(.13),.037,.064,.021],[z(.81),.037,.064,.021],[z(.9),.037,.058,.017]],.54,furn,name);
    skin([[z(.82),.033,.061,.017],[z(.93),.034,.075,.019],[z(1),.034,.074,.02]],.45,metal,'rear-block');
    skin([[rear,.026,.068,.02],[rear+.018,.023,.073,.023],[.048,.023,.073,.023],[.07,.026,.059,.019]],.5,body,'dust-cover');
  }else if(id==='mp5'){
    skin([[front-.018,.043,.059,.008],[z(.14),.04,.064,.012],[rear+.03,.039,.065,.013]],1,metal,name);
    skin([[rear,.008,.065,.023],[rear+.03,.003,.068,.027],[.055,.004,.067,.027],[.074,.009,.059,.022]],.95,body,'roller-cover');
  }else if(id==='qbz95'){
    skin([[z(.71),-.004,.054,.029],[z(.92),-.024,.06,.032],[rear+.038,-.033,.06,.028],[rear+.08,-.017,.057,.027]],.62,furn,name);
    if(!low)for(let i=0;i<6;i++){
      const a=z(.24+i*.082);
      skin([[a,-.003,.06,.032],[a+.003,-.006,.062,.034],[a+.008,-.004,.06,.032]],.58,furn,'rib');
    }
  }else if(id==='awp'){
    // AWP：绿色护木上方压入低矮的深色枪管槽，两侧开长散热槽。
    skin([[front-.012,.031,.042,.012],[z(.09),.032,.045,.016],[rear+.024,.034,.048,.018]],1,metal,name);
    if(!low)for(const side of [-1,1]){
      const slot=skin([[z(.13),.015,.028,.001],[z(.16),.012,.031,.002],[z(.48),.008,.031,.002],[z(.53),.011,.027,.001]],.6,dark,'fore-slot');
      slot.position.x=side*.0265;
    }
    skin([[rear,-.009,.06,.024],[rear+.035,-.021,.064,.025],[.064,-.015,.064,.025],[.092,.008,.058,.02]],.55,body,'bolt-housing');
  }else{
    const hk=id==='hk416',wide=id==='scar';
    skin([[z(.02),.049,.065,.014],[z(.08),.048,.07,.018],[rear+.006,.046,.071,.018]],.26,metal,name);
    const width=hk?.029:wide?.03:.028;
    for(const side of [-1,1]){
      const pad=skin([[z(.06),.018,.032,.002],[z(.11),.012,.038,.004],[z(hk?.89:.52),.012,.038,.004],[z(hk?.94:.56),.018,.032,.002]],.35,metal,'side-channel');
      pad.position.x=side*(width-.002);
      if(!low)for(let i=0;i<(hk?11:6);i++){
        const a=z(.14+i*.067);
        const tooth=skin([[a,.014,.036,.002],[a+.004,.011,.039,.004],[a+.008,.014,.036,.002]],.33,dark,'side-ridge');
        tooth.position.x=side*(width+.003);
      }
    }
  }
  return true;
}

export const slides={
  g17:[.22,[[-180,39,60,12],[-170,35,66,15],[-148,34,66,15],[21,34,66,15],[32,37,63,14]]],
  m1911:[.63,[[-180,40,62,11],[-169,36,66,13],[-72,36,66,13],[-60,32,66,14],[23,32,66,14],[33,38,62,12]]],
  m9:[.42,[[-180,38,57,12],[-166,34,64,15],[-151,34,64,15],[-143,34,49,15],[-61,34,49,15],[-53,34,66,15],[22,34,66,15],[34,39,59,12]]],
  eagle:[.29,[[-181,30,60,14],[-169,24,66,18],[-83,24,66,18],[-65,30,66,19],[16,31,66,19],[34,38,61,15]]]
};
