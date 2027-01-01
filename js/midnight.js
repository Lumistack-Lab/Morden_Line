import * as T from 'three';
import {terrain,axis,courts,levels,towers,bridges,trail,bank,pool,undergrowth,stream,rim} from './mireLand.js';
import {abbey,runs} from './abbey.js';
import {manor,garden} from './manor.js';
import {blackwood} from './blackwood.js';
import {water} from './mireWater.js';
import {buildNav} from './strata.js';

// Draw the playable floors rather than allowing the roofs to obscure the stairs.
function chart(w){
  const cv=document.createElement('canvas'),ctx=cv.getContext('2d'),k=6,h=w.half;
  cv.width=cv.height=w.def.size*k;ctx.scale(k,k);ctx.translate(h,h);
  const rect=(x,z,a,b,ink)=>{ctx.fillStyle=ink;ctx.fillRect(x,z,a,b);};
  const dot=(x,z,r,ink)=>{ctx.fillStyle=ink;ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fill();};
  rect(-h,-h,h*2,h*2,'#485761');
  for(let z=rim;z<h;z++)for(let x=-h;x<h;x++){
    const t=w.land.sample(x,z),b=bank(x,z);
    const color=b<0||pool(x,z)?'#36789a':z>103?'#425b58':trail(x,z)<1.9?'#77816f':undergrowth(x,z)>.45?'#203e3b':'#395758';
    rect(x,z,1,1,color);if(t%1.5<.08&&b>0)rect(x,z,1,1,'#b7cac328');
  }
  for(const [x,z,r] of w.land.trunks)dot(x,z,1.7*r,'#132f31a8');
  for(const z of bridges)rect(stream(z)-9,z-1.8,18,3.6,'#dbb16c');
  rect(-h,-52,h*2,12,'#243844');rect(-h,rim-1,h*2,1,'#d2eafb');rect(-8,rim-4,26,6,'#79dafa');
  rect(-69,-128,138,50,'#617482');rect(54,-28,74,42,'#668083');
  for(let i=0;i<6;i++){
    const z=courts[i];rect(axis-26,z-7,52,13.5,`hsl(32 23% ${34+i*5}%)`);
    if(i===5)break;
    rect(axis-26,z-14.5,52,8,'#2a3033');
    for(const [u,d] of runs[i])for(let j=0;j<6;j++)rect(axis+u-d/2,z-14.5+j*1.33,d,.93,'#ffd585');
  }
  for(const b of w.boxes){
    if(!b.mat||b.mat==='trunk'||b.y1-b.y0<.6||b.y1-b.y0>16||b.y0<.1||b.y0>44||b.x1-b.x0>140)continue;
    if(b.y1>w.nav.surface((b.x0+b.x1)/2,(b.z0+b.z1)/2)+.57)rect(b.x0,b.z0,Math.max(.65,b.x1-b.x0),Math.max(.65,b.z1-b.z0),'#b6c9cbe0');
  }
  for(const [x,z] of towers){dot(x,z,3.45,'#183037');rect(x-2,z-2,4,4,'#ebc775');}
  const en=w.game.settings?.language==='en';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=.96;ctx.strokeStyle='#0c1a24';ctx.fillStyle='#ffe8bd';
  function label(x,z,text,size=5){ctx.font=`bold ${size}px sans-serif`;ctx.strokeText(text,x,z);ctx.fillText(text,x,z);}
  for(const [x,z,cn,us] of [[0,-103,'沼泽山庄','MANOR'],[0,-58,'庭院','GARDEN'],[5,-28,'瀑布 ↓','FALLS ↓'],[92,-8,'旧广场','PLAZA'],[35,65,'黑暗森林','BLACKWOOD'],[-8,117,'泥沼','MARSH'],[axis,90,'山门 ↑','ASCENT ↑']])label(x,z,en?us:cn);
  for(let i=0;i<6;i++)label(axis,courts[i],['I','II','III','IV','V','VI'][i],4.3);
  w.topDown=cv;w.topK=k;
}
export const midnight={
  id:'midnight',name:'暗夜沼泽山庄',size:272,seed:60261,surface:'dirt',styles:['ally','enemy'],night:true,ownHorizon:true,boundHeight:110,flightHeight:78,
  env:{sky:'night',sunDir:[.4,.78,.48],sunColor:0x99caff,sun:1.25,hemi:.72,sky2:0xa2c1df,ground:0x768698,
    skyTop:0x030818,skyHorizon:0x20344c,fog:0x1b2c40,fogDensity:.014,exposure:1.02,envIntensity:.29,ambient:'wind'},
  build(w){
    const height=terrain(w);w.bounds();abbey(w);manor(w);garden(w);blackwood(w);water(w);
    w.land.chart=chart;w.land.buildNav=buildNav;
    w.flagPos=[new T.Vector3(23,height(23,47),47),new T.Vector3(axis,levels[2],36),new T.Vector3(-15,39.06,-62)];
  }
};
