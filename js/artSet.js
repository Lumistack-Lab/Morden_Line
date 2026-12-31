import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { qualityOf } from './quality.js';
import {reveal} from './facades.js';

// Shared per-world print sheet. Four stock stencils, two transport marks, two
// hazard labels and eight backlit storefronts. Leave a gutter for lower mips.
function atlas(world) {
  if(world.markings) return world.markings;
  const cv=document.createElement('canvas');
  const q=qualityOf(world.game.settings.quality);
  cv.width=Math.min(world.game.renderer.capabilities.maxTextureSize,q.texture>=512?1024:512);
  cv.height=cv.width/2;
  const ctx=cv.getContext('2d'), rng=mulberry32(78);
  ctx.scale(cv.width/1024,cv.width/1024);
  const print=['ML / 017','R-90  /  B','4G • 230','MX 32-6','TRANSIT','MLCU  5031','GAS  /  3','FLAMMABLE'];
  const neon=['夜  航   24H','SOUND  LAB','電  器   +','ARC   HOTEL','都市  CINEMA','绿洲   FOOD','METRO  07','咖 啡   OPEN'];
  for(let i=0;i<16;i++) {
    ctx.save();ctx.translate(i%4*256,Math.floor(i/4)*128);
    const warning=i>=6, night=i>=8;
    ctx.fillStyle=night ? '#05070c' : warning ? '#e4ac42' : i%2 ? '#d1d2bd' : '#2b3636';
    ctx.fillRect(0,0,256,128);
    ctx.fillStyle=night ? '#ffffff' : warning||i%2 ? '#192027' : '#e0cf9c';
    ctx.textAlign='center';ctx.textBaseline='middle';
    if(night) {
      ctx.font='900 41px "Microsoft YaHei", sans-serif';
      ctx.shadowColor='#93b9db';ctx.shadowBlur=6;
      ctx.fillText(neon[i-8],128,62,218);
      ctx.fillRect(24,21,73,3);ctx.fillRect(156,101,76,3);
      for(let x=22;x<68;x+=9) ctx.fillRect(x,97,4,8);
    } else {
      ctx.font='900 39px monospace';ctx.fillText(print[i],128,53,220);
      ctx.font='bold 13px monospace';ctx.fillText(warning?'UN 1203   //   CLASS 3':'GROSS  30 480 KG     22 G1',128,80,210);
      for(let x=24;x<232;x+=4+rng()*6) ctx.fillRect(x,94,1+rng()*4,13);
      if(warning) for(let x=16;x<241;x+=17) ctx.fillRect(x,15,11,6);
      ctx.fillStyle='rgba(124,102,75,.48)';
      for(let j=0;j<280;j++) ctx.fillRect(rng()*256,rng()*128,1+rng()*3,1+rng());
    }
    ctx.restore();
  }
  const map=new THREE.CanvasTexture(cv);
  map.name='field-markings'; map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=Math.min(q.aniso,world.game.renderer.capabilities.getMaxAnisotropy?.()||4);
  const material=new THREE.MeshStandardMaterial({map,roughness:.74,polygonOffset:true,polygonOffsetFactor:-1});
  world.ownedArt.push(map,material);
  return world.markings=material;
}

export function placard(world,id,width,height,emissive) {
  const geo=new THREE.PlaneGeometry(width,height),uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,(id%4+.03+uv.getX(i)*.94)/4,
    1-(Math.floor(id/4)+.055+(1-uv.getY(i))*.89)/4);
  const shared=atlas(world);
  let material=shared;
  if (emissive) {
    material=new THREE.MeshStandardMaterial({color:0x090c11,emissive,emissiveIntensity:3.4,emissiveMap:shared.map});
    world.ownedArt.push(material);
  }
  return new THREE.Mesh(geo,material);
}

// Trim straddles the wall, never the opening. Skip intersecting apertures rather
// than putting a decorative mullion through a vault route or doorway.
export function trimOpenings(world,ops,horiz,x,z,len,height,t,y,material) {
  const light=material.startsWith('plaster'), frame=light ? 'wood' : 'darkMetal';
  const bar=(u,v,w,h,d,m)=>world.box(horiz?x+u:x,y+v,horiz?z:z+u,
    horiz?w:d,h,horiz?d:w,m,{collide:false});
  for(const o of ops) {
    if(o.a<.075 || o.b>len-.075 || o.y1>height || o.b-o.a<.38 || o.y1-o.y0<.4 ||
       ops.some(other=>o!==other && o.a<other.b+.12 && o.b>other.a-.12)) continue;
    const mid=(o.a+o.b)/2, span=o.b-o.a;
    // Return the casing over the reveal. The wall keeps its original collision opening.
    const lip=.018, hasHead=o.y1+.1<=height, hasSill=o.y0>=.16;
    const bottom=hasSill?o.y0+lip:o.y0;
    const top=hasHead?o.y1-lip:Math.min(height,o.y1)+lip;
    const inset=(.06-lip)/2;
    const edges=[o.a-inset,o.b+inset];
    reveal(world,horiz,x,z,t,y,o.a,o.b,bottom,top,hasSill,hasHead,light);
    for(const edge of edges) bar(edge,bottom,.06+lip,top-bottom,t+.055,frame);
    if (hasHead) bar(mid,top,span+.19,.093+lip,t+.12,frame);
    if (hasSill) bar(mid,o.y0-.094,span+.23,.094+lip,t+.17,light ? 'plasterWhite' : 'concreteDark');
    else if(!light && o.y1+.17<=height) {
      bar(mid,o.y1+.015,.34,.058,t+.13,'lampCold');
      for(const edge of edges) bar(edge,.82,.088,.105,t+.069,'yellowPaint');
    }
  }
}

export function billow(world,mesh,x,z,width,depth) {
  mesh.userData.keep=true;
  const geo=mesh.geometry, pos=geo.attributes.position;
  pos.setUsage(THREE.DynamicDrawUsage);
  const updateRate=qualityOf(world.game.settings.quality).ao ? 1/24 : 1/12;
  let next=-1;
  const wave=t=>{
    if(t<next) return;
    next=t+updateRate;
    for(let i=0;i<pos.count;i++) {
      const u=pos.getX(i)/width+.5, v=.5-pos.getY(i)/depth;
      const arch=Math.sin(Math.PI*u), ripple=Math.sin(u*34+v*2.1+t*2.9+x)*.036;
      pos.setZ(i,arch*v*(-.205+ripple+.058*Math.sin(t*2.4+u*6+z)));
    }
    pos.needsUpdate=true; geo.computeVertexNormals();
  };
  wave(0); world.animated.push(wave);
}
