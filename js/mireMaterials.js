// Finishes for the manor, priory and watershed. Heights drive normals, cavities
// and wet roughness together; none of these maps borrow the city material bank.
import * as T from 'three';
import {build} from './textures.js';
import {TileNoise} from './util.js';
const n=new TileNoise(1462,128),f=new TileNoise(1766,128),sat=T.MathUtils.clamp;
const unit=x=>sat(x,0,1),fract=x=>x-Math.floor(x),smooth=T.MathUtils.smoothstep;
const rgb=(o,c,k,green=0)=>{o.r=c[0]+k-green*14;o.g=c[1]+k+green*6;o.b=c[2]+k-green*21;};
function stone(c,nx,ny,jag=.05,moss=.2,slate=false){
  return (u,v,o)=>{
    const grain=n.get(u,v,83),patch=f.fbm(u,v,4,4),grain2=f.get(u,v,36);
    const v0=v*ny+(patch-.5)*jag,row=Math.floor(v0),yy=fract(v0);
    const shift=row%2?.5:0,x0=u*nx+shift+(grain2-.5)*jag,xx=fract(x0);
    const seam=Math.min(xx,1-xx,yy,1-yy),bevel=smooth(seam,.012,slate?.075:.12);
    const face=n.get((Math.floor(x0)-shift+.5)/nx,(row+.5)/ny,16);
    const pitting=unit((grain+grain2-1.26)*2),run=f.get(u,v*.5,18)*f.get(u,v,5);
    const life=moss*unit((patch+.47*run+.13*(1-bevel)-.51)*4.1);
    const wear=bevel*(13*(patch-.5)+19*(grain-.5)+39*(face-.5)-8*pitting);
    rgb(o,c,wear-(1-bevel)*44-run*22-life*17,life);
    o.h=.25+.36*bevel+.09*grain+.13*patch-.13*pitting+(slate?.07*yy:0);
    o.rough=.85-.24*run+.07*life-.08*bevel;o.metal=0;
  };
}
function oxide(c,amount){return (u,v,o)=>{
  const p=n.fbm(u,v,3,4),etch=n.get(u,v,71),rust=unit((f.get(u,v,12)+p-.87)*1.5)*amount;
  rgb(o,c,19*(etch-.5)+36*(p-.5));o.r+=rust*45;o.g+=rust*17;o.b-=rust*21;
  o.h=.49+.06*etch+.14*rust;o.rough=.44+.38*rust+.18*p;o.metal=1-rust*.83;
};}
function lime(u,v,o){
  const stain=f.get(u,v*.6,9)*n.fbm(u,v,4,4),chip=f.fbm(u,v,5,4),grain=n.get(u,v,88);
  const flakes=smooth(chip+.06*grain,.61,.67),lip=smooth(chip,.58,.62)*(1-flakes);
  rgb(o,[157,146,124],(grain-.5)*20-56*stain-flakes*45+lip*16,stain*.29);
  o.h=.57+grain*.052-.22*flakes-.03*stain;o.rough=.8+.13*grain-.17*stain;o.metal=0;
}
function oak(c,planks=0,bark=false){return (u,v,o)=>{
  const bend=n.fbm(u,v,3,3),pit=f.get(u,v,64),streak=n.get(u,v*.12,98);
  const fiber=Math.sin((u+(bend-.5)*(bark?.052:.023))*Math.PI*2*(bark?16:31));
  const crack=smooth(streak+.14*fiber,.76,1.04),pores=unit((pit-.62)*2.2);
  const x=planks?fract(u*planks):.5,y=planks?fract(v*2+.31*Math.floor(u*planks)):.5;
  const edge=smooth(Math.min(x,y,1-x,1-y),.004,.043),wet=f.get(u,v,9)*bend;
  rgb(o,c,(bend-.5)*39+fiber*12-54*crack-15*pores-26*(1-edge)-17*wet,bark?wet*.9:wet*.14);
  o.h=.38+edge*.17+.082*fiber-.2*crack-.052*pores;o.rough=.77+.085*pit-.19*wet;o.metal=0;
};}
function linen(c,accent){return (u,v,o)=>{
  const y=fract(v*2),x=fract(u*2),fiber=.5+.25*Math.sin(u*2*Math.PI*104)+.25*Math.cos(v*2*Math.PI*96);
  const edge=Math.min(x,y,1-x,1-y),dye=f.fbm(u,v,6,3),wear=smooth(dye,.49,.75);
  const sprig=Math.sin(8*Math.PI*u+1.2*Math.sin(12*Math.PI*v))*Math.sin(16*Math.PI*v);
  const thread=.51*(edge<.03||edge>.055&&edge<.067)+.28*smooth(sprig,.65,1);
  o.r=c[0]+thread*accent[0]+21*wear+8*fiber;o.g=c[1]+thread*accent[1]+15*wear+8*fiber;o.b=c[2]+thread*accent[2]+10*wear+8*fiber;
  o.h=.45+.08*fiber;o.rough=.94-.095*wear;o.metal=0;
};}
function soil(c,wet=false,rock=false){return (u,v,o)=>{
  const a=n.fbm(u,v,5,5),b=f.get(u,v,27),g=f.get(u,v,95),streak=n.get(u,v*.25,23);
  const puddle=wet?smooth(a+.13*b,.48,.73):0;
  const ledge=rock?Math.abs(Math.sin((v+.07*a+.025*b)*Math.PI*18)):g*.22;
  const debris=smooth(b+.21*g,.75,.98);
  rgb(o,c,(a-.5)*48+24*(b-.5)+18*ledge+15*debris-30*puddle,wet?.23*a:.37*smooth(streak,.57,.88));
  o.h=.34+a*.25+.13*ledge+.08*g+.1*debris;o.rough=.94-.56*puddle-.1*ledge;o.metal=0;
};}
export function mireMaterials(w){
  const m=w.palette={},tags=w.paletteTags={};
  function finish(name,g,repeat,tag,metal=0,detail=2.5){
    const tex=build(g,{size:512,rough:true,normal:detail});
    const mat=m[name]=new T.MeshStandardMaterial({...tex,roughness:1,metalness:metal,aoMapIntensity:.66});
    mat.userData.texScale=repeat;tags[name]=tag;
    w.ownedArt.push(mat,...new Set(Object.values(tex)));return mat;
  }
  finish('ashlar',stone([112,106,94],4,6,.24,.22),3.6,'rock');
  finish('foundation',stone([104,102,83],4,4,.51,.85),4.6,'rock');
  finish('flagstone',stone([115,111,99],4,4,.19,.18),3.25,'rock');
  finish('abbeyStone',stone([139,135,119],3,6,.22,.22),4,'rock');
  finish('carving',stone([153,146,120],3,6,.1,.12),4,'rock');
  finish('slate',stone([73,77,78],6,10,.28,.12,true),3.4,'rock',0,1.9);
  finish('limewash',lime,3.9,'concrete',0,1.7);
  finish('oak',oak([106,77,50]),2.2,'wood');
  finish('boards',oak([114,85,58],7),2.2,'wood');
  finish('iron',oxide([78,76,70],.68),1.65,'metal',.83);
  finish('brass',oxide([138,111,69],.59),1.2,'metal',.62);
  finish('brocade',linen([70,38,32],[52,30,9]),2.6,'wood',0,1.25);
  finish('tapestry',linen([45,53,39],[72,47,17]),2.6,'wood',0,1.25);
  finish('mireSoil',soil([107,100,82],true),4.5,'dirt');
  finish('heath',soil([109,113,85]),5,'dirt');
  finish('strata',soil([104,106,104],false,true),5.5,'rock',0,3.2);
  finish('bark',oak([91,82,60],0,true),2.5,'trunk',0,3.4);
  finish('leaflet',soil([105,125,71]),1.1,'leaves',0,1.1);
  m.candle=new T.MeshStandardMaterial({color:0xffebc4,emissive:0xffbd71,emissiveIntensity:1.24,roughness:.48});
  m.wax=new T.MeshStandardMaterial({color:0xc4ac78,roughness:.66});
  w.ownedArt.push(m.candle,m.wax);
  // Retained generic tools (e.g. ladder) render with the map's own wood and iron.
  m.wood=m.oak;m.darkMetal=m.iron;m.metal=m.iron;m.rock=m.strata;
  return m;
}
