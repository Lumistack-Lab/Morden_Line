import * as T from 'three';
import {terrain,axis,levels,towers,bridgeZ,trail,bank,marsh,undergrowth,stream,rim} from './mireLand.js';
import {mireMaterials} from './mireMaterials.js';
import {abbey,viaduct} from './abbey.js';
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
    const color=b<0?'#36789a':marsh(x,z)<1?'#293e34':z>103?'#425b58':trail(x,z)<1.9?'#77816f':undergrowth(x,z)>.45?'#203e3b':'#395758';
    rect(x,z,1,1,color);if(t%1.5<.08&&b>0)rect(x,z,1,1,'#b7cac328');
  }
  for(const [x,z,r] of w.land.trunks)dot(x,z,1.7*r,'#132f31a8');
  rect(stream(bridgeZ)-18,bridgeZ-5,36,10,'#dbb16c');
  rect(-h,-52,h*2,12,'#243844');rect(-h,rim-1,h*2,1,'#d2eafb');rect(-70,-136,10,101,'#36789a');
  rect(-36,-120,96,42,'#617482');rect(54,-28,74,42,'#668083');
  rect(axis-23,rim,46,48,'#77634a');
  for(const b of w.boxes){
    if(!b.mat||b.mat==='trunk'||b.y1-b.y0<.6||b.y1-b.y0>16||b.y0<.1||b.y0>44||b.x1-b.x0>140)continue;
    if(b.y1>w.nav.surface((b.x0+b.x1)/2,(b.z0+b.z1)/2)+.57)rect(b.x0,b.z0,Math.max(.65,b.x1-b.x0),Math.max(.65,b.z1-b.z0),'#b6c9cbe0');
  }
  for(const [x,z] of towers){dot(x,z,3.45,'#183037');rect(x-2,z-2,4,4,'#ebc775');}
  const en=w.game.settings?.language==='en';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=.96;ctx.strokeStyle='#0c1a24';ctx.fillStyle='#ffe8bd';
  function label(x,z,text,size=5){ctx.font=`bold ${size}px sans-serif`;ctx.strokeText(text,x,z);ctx.fillText(text,x,z);}
  for(const [x,z,cn,us] of [[0,-103,'沼泽山庄','MANOR'],[0,-58,'庭院','GARDEN'],[-65,-28,'瀑布 ↓','FALLS ↓'],[92,-8,'旧广场','PLAZA'],[35,65,'黑暗森林','BLACKWOOD'],[-8,117,'泥沼','MARSH'],[axis,20,'山门 ↑','ASCENT ↑']])label(x,z,en?us:cn);
  label(axis,-12,en?'PRIORY ×6':'六层庙堂');label(-65,32,en?'SPAN':'石桥');
  w.topDown=cv;w.topK=k;
}
export const midnight={
  id:'midnight',name:'暗夜沼泽山庄',size:272,seed:60261,surface:'dirt',styles:['ally','enemy'],night:true,ownHorizon:true,boundHeight:110,flightHeight:78,
  env:{sky:'night',sunDir:[.4,.78,.48],sunColor:0x99caff,sun:1.67,hemi:1.38,sky2:0xc2d4e6,ground:0x9e9c94,
    skyTop:0x030818,skyHorizon:0x20344c,fog:0x1b2c40,fogDensity:.014,exposure:1.19,envIntensity:.29,ambient:'wind'},
  build(w){
    mireMaterials(w);const height=terrain(w);w.bounds();abbey(w);viaduct(w);manor(w);garden(w);blackwood(w);water(w);
    w.land.chart=chart;w.land.buildNav=buildNav;
    w.flagPos=[new T.Vector3(23,height(23,47),47),new T.Vector3(axis,levels[2],-12),new T.Vector3(-15,39.06,-62)];
  }
};
