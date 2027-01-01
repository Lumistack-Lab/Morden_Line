// 程序化PBR纹理生成（颜色/法线/粗糙度）
import * as THREE from 'three';
import { TileNoise, mulberry32, clamp } from './util.js';

let SIZE = 512;
export function setTextureSize(s) { SIZE = s; }

export function build(gen, opts = {}) {
  const N = opts.size || SIZE;
  const H = new Float32Array(N * N);
  const C = new Uint8ClampedArray(N * N * 4);
  // R: micro-cavity occlusion, G: roughness, B: exposed metal. Same UV / mip chain.
  const R = opts.rough ? new Uint8ClampedArray(N * N * 4) : null;
  const detail = opts.detail ?? 1;
  const out = { h: 0, r: 0, g: 0, b: 0, rough: 0.8 };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      out.h = 0.5; out.rough = 0.8; out.metal = 1;
      gen(x / N, y / N, out, x, y, N);
      // Per-texel grain survives the 128-cell limit of TileNoise. Modulate height,
      // colour and gloss together; pooling water damps it instead of adding noise.
      const seed = Math.imul(i ^ (i >>> 7), 0x45d9f3b);
      const grit = (((seed ^ (seed >>> 16)) & 255) / 255 - .5) * detail * out.rough;
      const j = i * 4;
      H[i] = out.h + grit * .054;
      C[j] = out.r + grit * 20; C[j+1] = out.g + grit * 19; C[j+2] = out.b + grit * 17; C[j+3] = 255;
      if (R) {
        R[j+1] = (out.rough + grit * .16) * 255;
        R[j+2] = out.metal * 255;
        R[j+3] = Math.round(clamp(H[i],0,1)*255); // A: relief in the same material space
      }
    }
  }
  const res = {};
  res.map = toTex(C, N, true);
  // 法线
  const strength = (opts.normal ?? 3) * Math.min(1, Math.sqrt(512 / N));
  const Nm = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const xl = H[y * N + ((x - 1 + N) % N)], xr = H[y * N + ((x + 1) % N)];
      const yu = H[((y - 1 + N) % N) * N + x], yd = H[((y + 1) % N) * N + x];
      let nx = (xl - xr) * strength * N / 256, ny = (yd - yu) * strength * N / 256, nz = 1;
      if (R) {
        const k = y*N+x;
        const cavity = Math.max(0, (xl+xr+yu+yd)*.25 - H[k]);
        R[k*4] = 255 - Math.min(146, cavity*720 + Math.max(0,.45-H[k])*68);
      }
      const l = Math.sqrt(nx*nx + ny*ny + 1); nx /= l; ny /= l; nz /= l;
      const i = (y * N + x) * 4;
      Nm[i] = (nx * 0.5 + 0.5) * 255; Nm[i + 1] = (ny * 0.5 + 0.5) * 255; Nm[i + 2] = (nz * 0.5 + 0.5) * 255; Nm[i + 3] = 255;
    }
  }
  res.normalMap = toTex(Nm, N, false);
  if (R) res.aoMap = res.metalnessMap = res.roughnessMap = toTex(R, N, false);
  return res;
}

function toTex(data, N, srgb) {
  let t;
  if (srgb) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    cv.getContext('2d').putImageData(new ImageData(data,N,N),0,0);
    t = new THREE.CanvasTexture(cv);
  } else {
    // No 2D colour conversion, and no duplicate canvas backing store for data maps.
    t = new THREE.DataTexture(new Uint8Array(data.buffer),N,N);
    t.flipY = true; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  }
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const n1 = new TileNoise(11, 128), n2 = new TileNoise(23, 128), n3 = new TileNoise(37, 128);

function setC(o, r, g, b) { o.r = r; o.g = g; o.b = b; }

const GEN = {
  concrete(x, y, o) {
    const f = n1.fbm(x,y,8,5), aggregate = n3.get(x,y,128);
    const streak = n2.get(x*7,y,9), water = n2.fbm(x,y,2,3);
    const pit = Math.max(0,aggregate-.81)*2;
    // Formwork seams, countersunk tie holes with a raised lip and mineral runoff.
    const u = (x*2)%1, v = (y*2)%1;
    const dx = Math.abs(u-.5)-.366, dy = Math.abs(v-.5)-.36;
    const d2 = dx*dx + dy*dy;
    const hole = d2<.00031 ? 1 : 0, lip = d2<.00068 && !hole ? 1 : 0;
    const seam = Math.min(u,v,1-u,1-v)<.005 ? 1 : 0;
    // Rain tracks originate at the form ties; exposed aggregate follows the chip mask.
    const runoff=Math.max(0,1-Math.abs(dx+(f-.5)*.024)*19)*Math.max(0,1-((v+.86)%1)*3.9)*streak;
    const dirt = Math.max(0,water+streak*.23-.65)+runoff*.48;
    const spall=clamp((.09-Math.min(u,v,1-u,1-v)+.12*(aggregate+f-1.5))*15,0,1);
    const sand=clamp((aggregate-.5)*2.5,0,1)*spall;
    const bloom=clamp((n2.get(x,y,24)+water-1.38)*5,0,1);
    const c = 151+(f-.5)*58+(aggregate-.5)*17-90*pit-78*dirt-48*hole+14*lip-35*seam-39*spall+38*sand+14*bloom;
    setC(o,c,c*.989-dirt*8,c*.96-dirt*21);
    o.h = .39+f*.19+aggregate*.08-.2*pit-.24*hole+.06*lip-.11*seam-.125*spall+.085*sand;
    o.rough = .72+.19*aggregate-.3*dirt+.1*spall;
  },
  plaster(x, y, o) {
    const f = n1.fbm(x, y, 8, 6);
    const big = n2.fbm(x, y, 2, 4);
    const chip = n3.fbm(x, y, 4, 5);
    let r = 196, g = 172, b = 136;
    const t = (big - 0.5) * 50;
    r += t; g += t * 0.9; b += t * 0.8;
    o.h = 0.6 + f * 0.25;
    if (chip > 0.62) { // 剥落露出砖
      const bx = (x * 16 + (Math.floor(y * 32) % 2) * 0.5) % 1, by = (y * 32) % 1;
      const mortar = bx < 0.06 || by < 0.12;
      r = mortar ? 150 : 150 + f * 50; g = mortar ? 140 : 95 + f * 30; b = mortar ? 125 : 70;
      o.h = mortar ? 0.1 : 0.35;
    }
    const crust=clamp(1-Math.abs(chip-.612)*65,0,1);
    const rind=crust*(.35+.65*n1.get(x,y,118));
    const dirt = Math.max(0, n3.get(x*5,y,9)+big-.99)*44;
    const wash=(f-.5)*31-dirt+rind*19;
    setC(o,r+wash,g+wash,b+wash*.94);
    o.h+=rind*.051;o.rough=.78+.15*f+.13*rind;
  },
  brick(x, y, o) {
    const rows = 24, cols = 9;
    const ry = y * rows, row = Math.floor(ry);
    const rx = x * cols + (row % 2) * 0.5, col = Math.floor(rx);
    const fx = rx - col, fy = ry - row;
    const joint = Math.min(fx,1-fx,fy*.42,(1-fy)*.42) + (n3.get(x,y,128)-.5)*.038;
    const mortar = joint < .021;
    const f = n1.fbm(x, y, 16, 4);
    const rr = mulberry32(row * 131 + (col % cols) * 7)();
    if (mortar) { setC(o, 150 + f * 30, 145 + f * 30, 135 + f * 25); o.h = 0.1 + f * 0.1; }
    else {
      const k = 0.75 + rr * 0.4;
      setC(o, (140 + f * 50) * k, (70 + f * 30) * k, (50 + f * 20) * k);
      o.h = .36+Math.min(.17,joint*2.6)+f*.12+rr*.055;
    }
    o.rough = mortar ? .97 : .69+f*.24;
  },
  sand(x, y, o) {
    const f = n1.fbm(x, y, 8, 6);
    const w = n2.fbm(x, y, 2, 3);
    const phase=(y*28+x*4+w*6)*Math.PI*2;
    const rip=(.5+.5*Math.sin(phase+.57*Math.sin(phase)))*clamp(1.5-w*1.65,0,1);
    const grain=n3.get(x,y,128),gravel=clamp((grain+f*.27-1.02)*12,0,1);
    const v=(f-.5)*44+(grain-.5)*21-61*gravel+7*rip;
    setC(o,201+v,170+v*.92,126+v*.75);
    o.h=.28+rip*.126+f*.26+grain*.046+gravel*.14;
    o.rough=.88+.09*grain-.23*gravel;
  },
  snow(x, y, o) {
    const f = n1.fbm(x, y, 4, 6);
    const d = n2.fbm(x, y, 8, 4);
    const v = 225 + (f - 0.5) * 40;
    setC(o, v - 8, v - 2, v + 6);
    if (d > 0.68) { const k = (d - 0.68) * 200; o.r -= k; o.g -= k; o.b -= k * 0.8; }
    const crust=n3.get(x,y,128),ice=clamp((d-.58)*5,0,1);
    o.h=.32+f*.38+.035*crust-ice*.08;
    o.rough=.82-.33*ice-.12*crust;
  },
  asphalt(x, y, o) {
    const g = n3.get(x,y,128), f = n1.fbm(x,y,8,4);
    const fissure = Math.abs(n2.get(x+f*.084,y+g*.013,5)-.51);
    const crack = Math.max(0,1-fissure*130)*Math.max(0,f*3-1);
    const chip=clamp((g-.7)*5,0,1),tar=clamp(1-fissure*22,0,1);
    const c=66+(g-.5)*28+(f-.5)*29-crack*33+chip*29-tar*11;
    setC(o,c+chip*4,c*1.01,c*1.045-chip*5);
    o.h=.27+g*.13+f*.16-crack*.17+chip*.065;
    o.rough=.8+g*.16-.2*tar-.18*chip;
  },
  asphaltWet(x, y, o) {
    GEN.asphalt(x,y,o);
    // Water coverage comes from the map-wide wet mask, not the repeating grit.
    o.r*=.91;o.g*=.91;o.b*=.91;
  },
  metal(x, y, o) {
    const u = (x*8)%1;
    const ridge = clamp((Math.abs(u-.5)-.20)*8,0,1);
    const f = n1.fbm(x,y,8,4), streak = n3.get(x*9,y,11);
    const rust = clamp((n2.fbm(x,y,4,4)+.18*streak+.07*ridge-.758)*8,0,1);
    const flake = Math.max(0,streak+f-1.47)*1.86;
    const c = 214+(f-.5)*32+17*ridge-26*streak+30*flake;
    setC(o,c+(152-c)*rust,c+(87-c)*rust,c+(48-c)*rust);
    o.h = .45+ridge*.17+f*.06+rust*.042-flake*.12;
    o.rough = .49+f*.22+rust*.28-flake*.27;
    o.metal = 1-rust*.91;
  },
  anodized(x,y,o){
    // Machining grooves, bead blast, handling marks and broken scuffs share a height field.
    const mill=n1.get(x,y*16,12),bead=n3.get(x,y,128),oil=n2.fbm(x,y,4,3);
    const slide=Math.abs(n2.get(x+2*y,y*12,12)-.5);
    const scuff=clamp(1-slide*48,0,1)*clamp((bead+oil-1.04)*4.5,0,1);
    const spots=clamp((oil-.59)*5,0,1),v=214+24*mill+14*bead+52*scuff-14*spots;
    setC(o,v,v+1,v+3);o.h=.51+.025*mill+.015*bead-scuff*.092;
    o.rough=.75+mill*.22-.23*spots-.4*scuff;o.metal=.76+.19*bead+.26*scuff;
  },
  walnut(x,y,o){
    const figure=n2.fbm(x,y,3,4),bend=n3.get(x,y*3,7),stain=n1.get(x,y*6,11);
    const flute=Math.sin(6.283185*(y*46+figure*3.4+bend*.67));
    const pores=Math.max(0,flute-.78)*stain*3;
    const v=28*flute+31*(stain-.5)+52*(figure-.5)-29*pores;
    setC(o,148+v,84+v*.71,43+v*.45);o.h=.5+flute*.026-pores*.064;o.rough=.68+.23*pores-.12*figure;
  },
  brushed(x, y, o) {
    const brush = n1.get(x,y*12,11), wear = n3.get(x,y,112);
    const scratch = Math.abs(n2.get(x+y*.7,y*8,12)-.52)<.019 && wear>.54 ? 1 : 0;
    const c = 212+27*brush+12*wear+scratch*30;
    setC(o,c,c+1,c+3);
    o.h = .44+.035*brush+.02*wear-scratch*.052;
    o.rough = .69+brush*.25-scratch*.24;
    o.metal = .85+.15*wear;
  },
  foliage(x,y,o) {
    const canopy=n1.fbm(x,y,5,4),leaf=n3.get(x,y*2,38), vein=n2.get(x,y,98);
    const c=139+canopy*97+leaf*45+(vein-.5)*26;
    setC(o,c,c+4,c-7);
    o.h=canopy*.26+leaf*.24+vein*.12;
    o.rough=.87-.21*leaf;
  },
  bark(x,y,o) {
    const rings=n2.get(x*8,y,7),split=n1.get(x*9,y,13),moss=n3.get(x,y,8);
    const c=132+rings*60+split*48;
    setC(o,c,c+moss*16,c-4);
    o.h=.3+rings*.15+split*.19;
    o.rough=.75+.2*split;
  },
  polymer(x, y, o) {
    const pebble = n1.get(x,y,100), dust = n3.fbm(x,y,6,3);
    const dot=clamp((pebble-.42)*4.8,0,1),handled=clamp((dust-.53)*5,0,1);
    const c=204+dot*18+dust*27-handled*9;
    setC(o,c,c,c-2);
    o.h=.45+.055*dot+.04*dust;
    o.rough=.84+pebble*.12-handled*.22;
  },
  canvas(x, y, o, px, py, N) {
    const rate = Math.min(96, Math.floor(N/4));
    const twill = Math.sin(Math.PI*2*x*rate)*Math.sin(Math.PI*2*y*rate);
    const warp = n2.get(x,y,16);
    const c = 224+13*twill+14*warp;
    setC(o,c,c,c);
    o.h = .48+.065*twill+.03*warp;
    o.rough = .86+.09*warp+.04*twill;
  },
  wood(x, y, o) {
    const planks = 6;
    const py = y * planks, p = Math.floor(py), fy = py - p;
    const off = mulberry32(p * 17)();
    const grain = n1.fbm((x + off) % 1, y, 4, 5);
    const ring = Math.sin((grain * 20 + y * 40) * 2) * 0.5 + 0.5;
    const k = 0.8 + off * 0.35;
    let r = (120 + ring * 30) * k, g = (85 + ring * 20) * k, b = (55 + ring * 10) * k;
    o.h = 0.5 + ring * 0.2;
    if (fy < 0.05 || fy > 0.97) { r *= 0.4; g *= 0.4; b *= 0.4; o.h = 0; }
    setC(o, r, g, b); o.rough = 0.8;
  },
  crate(x, y, o) {
    GEN.wood(x, y, o);
    const e = Math.min(x, y, 1 - x, 1 - y);
    const diag = Math.abs(x - y) < 0.05;
    if (e < 0.08 || diag) { o.r *= 0.8; o.g *= 0.75; o.b *= 0.7; o.h = 0.9; }
    if (e > 0.075 && e < 0.09) { o.h = 0.1; o.r *= 0.5; o.g *= 0.5; o.b *= 0.5; }
  },
  dirt(x, y, o) {
    const f = n1.fbm(x, y, 8, 6), s = n2.fbm(x, y, 3, 4), p = n3.get(x, y, 128);
    let r = 98 + (f - 0.5) * 50, g = 80 + (f - 0.5) * 40, b = 60 + (f - 0.5) * 30;
    if (s > 0.6) { r -= 20; g -= 16; b -= 12; }
    o.h = f * 0.6;
    if (p > 0.9) { r += 40; g += 38; b += 36; o.h += 0.3; }
    setC(o, r, g, b); o.rough = 0.95;
  },
  grass(x, y, o) {
    const f = n1.fbm(x, y, 8, 6), s = n2.fbm(x, y, 2, 4), bl = n3.get(x, y * 0.3, 128);
    const dry = s;
    let r = 70 + dry * 70 + bl * 30, g = 80 + dry * 40 + bl * 30, b = 40 + bl * 10;
    r += (f - 0.5) * 30; g += (f - 0.5) * 30;
    setC(o, r, g, b); o.h = bl * 0.6 + f * 0.3; o.rough = 0.95;
  },
  rock(x, y, o) {
    const f = n1.fbm(x, y, 4, 7), c = n2.fbm(x, y, 8, 3);
    const crack = Math.abs(c - 0.5) < 0.02 ? -0.4 : 0;
    const v = 110 + (f - 0.5) * 80 + crack * 100;
    setC(o, v, v * 0.95, v * 0.88); o.h = f + crack; o.rough = 0.9;
  },
  sandbag(x, y, o, px, py, N) {
    const rate = Math.min(96, Math.floor(N/4));
    const wx = Math.sin(x * Math.PI * 2*rate), wy = Math.sin(y * Math.PI * 2*rate);
    const f=n1.fbm(x,y,8,4),v=.5+.5*wx*wy;
    const seam=Math.abs(Math.abs(y-.5)-.25),hem=Math.min(x,1-x);
    const welt=clamp(1-seam*65,0,1),stitch=clamp(1-Math.abs(seam-.012)*380,0,1)*clamp(1.2+Math.sin(x*289),0,1);
    const tension=Math.cos(100*y+f*9)*clamp(1-hem*5.3,0,1);
    const dirt=clamp(.48-f+.38*Math.cos(4*Math.PI*y),0,1);
    const variation=33*f+12*v+18*tension-33*welt+38*stitch-59*dirt;
    setC(o,151+variation,137+variation*.94,102+variation*.83);
    o.h=.32+v*.061+f*.14+.24*welt+.24*stitch+.053*tension;o.rough=.82+v*.12;
  },
  fabric(x, y, o, px, py, N, cfg) {
    const c = cfg.colors;
    const f = n1.fbm(x, y, 4, 4);
    const f2 = n2.fbm(x, y, 8, 3);
    let col = c[0];
    if (f > 0.55) col = c[1];
    if (f2 > 0.6) col = c[2];
    if (f < 0.38) col = c[3] || c[0];
    const weave = Math.sin(x * Math.PI * 128) * Math.sin(y * Math.PI * 128) * 7;
    const seam = Math.min((x*8)%1,(y*8)%1)<.035 ? 1 : 0;
    setC(o, col[0] + weave, col[1] + weave, col[2] + weave);
    o.h = .5 + weave * .014 - seam*.05; o.rough = .89 + weave*.01;
  },
  // 3.3 m module: smooth ceramic rain screen, rebated joints, no weathered plaster.
  porcelain(x, y, o) {
    const u = (x*2)%1, v = (y*3)%1;
    const edge = Math.min(u,1-u,v*.67,(1-v)*.67);
    const joint = edge < .008, bevel = edge < .019;
    const c = joint ? 98 : (bevel ? 200 : 227) + 9*(n1.fbm(x,y,8,2)-.5);
    setC(o,c,c+2,c+4);o.h=joint?.22:bevel?.44:.5;o.rough=joint?.88:.53;
  },
  // Neon residences: smooth lime paint, rift-cut veneer and honed limestone.
  // No cracked masonry, exposed substrate or timber planks from the desert map.
  limewash(x,y,o){
    const joint=Math.min(x%0.5,y%0.25)<.005;
    const c=joint?177:233+24*(n2.fbm(x,y,5,3)-.5),dust=n1.fbm(x,y,47,2)-.5;
    setC(o,c+dust*6,c-3+dust*6,c-7+dust*6);o.h=.5+dust*.017;o.rough=.84+dust*.08;
  },
  veneer(x,y,o){
    const wave=n2.fbm(x,y,4,3),grain=Math.sin(6.283185*(x*43+wave*2.2));
    const c=213+18*(n1.fbm(x*8,y,8,3)-.5)+grain*6;
    setC(o,c,c-14,c-27);o.h=.5+grain*.012;o.rough=.69;
  },
  // One 2.4 m repeat contains two columns and four rows, with narrow warm joints.
  marble(x,y,o){
    const edge=Math.min(x*2%1,y*2%1)<.007;
    const grain=n1.fbm(x,y,4,4),wave=.5+.5*Math.sin(25*x+12*y+10*grain);
    const c=edge?149:233+(grain-.5)*16-28*Math.pow(wave,12);
    setC(o,c-3,c,c+3);o.h=edge?.44:.5;o.rough=edge?.94:.79;
  },
  skyWindows(x,y,o){
    const a=x*9,b=y*5,light=Math.sin(Math.floor(a)*93.3+Math.floor(b)*62.4);
    if(a%1>.71||b%1>.57||light<-.32)setC(o,7,17,34);
    else if(light>.93)setC(o,230,117,142);else setC(o,27,68+light*78,119+light*90);
    o.h=.5;o.rough=.8;
  },
  limestone(x,y,o){
    const u=x*2,v=y*4,joint=Math.min(u%1,(v%1)*.5)<.006;
    const cloud=n1.fbm(x,y,5,3),vein=n2.fbm(x,y,11,2);
    const line=Math.max(0,1-Math.abs(cloud+vein*.19-.62)*56);
    const c=joint?157:224+22*(cloud-.5)-line*28+4*Math.sin(Math.floor(u)*4+Math.floor(v)*2);
    setC(o,c,c-9,c-21);o.h=joint?.42:.5+.013*(vein-.5);o.rough=joint?.94:.76+cloud*.09;
  },
  // City-only landscaping, matte woven seats and powder-coated street furniture.
  canopy(x,y,o){
    const fleck=n1.fbm(x,y,16,3),shadow=n2.fbm(x,y,5,3),c=154+fleck*65+shadow*32;
    setC(o,c-19,c,c-28);o.h=.43+.12*fleck;o.rough=.81;
  },
  plainWeave(x,y,o){
    const thread=Math.cos(x*2*Math.PI*48)*Math.cos(y*2*Math.PI*48);
    const c=223+thread*9+10*(n2.fbm(x,y,13,3)-.5);
    setC(o,c,c-1,c-3);o.h=.5+thread*.043;o.rough=.89;
  },
  enamel(x,y,o){
    const flake=n2.fbm(x,y,46,2),c=235+13*(flake-.5);
    setC(o,c-2,c,c+1);o.h=.5+.026*(flake-.5);o.rough=.65+.13*flake;
  },
  cityDeck(x,y,o){
    const v=y*6,u=x*3+Math.floor(v)%2*.5,joint=Math.min(u%1,v%1*.5)<.011;
    const c=joint?98:179+23*(n2.fbm(x,y,14,3)-.5);
    setC(o,c-3,c,c+3);o.h=joint?.34:.5;o.rough=.9;
  },
  tiles(x, y, o) {
    const fx = (x * 8) % 1, fy = (y * 8) % 1;
    const f = n1.fbm(x, y, 16, 3);
    const g = fx < 0.04 || fy < 0.04;
    const v = g ? 90 : 170 + (f - 0.5) * 30;
    setC(o, v, v * 0.97, v * 0.92); o.h = g ? 0 : 0.5; o.rough = g ? 0.9 : 0.4;
  },
};

export function genTexture(kind, opts = {}) {
  let g = GEN[kind];
  if (opts.cfg) { const base = g; g = (x, y, o, px, py, N) => base(x, y, o, px, py, N, opts.cfg); }
  return build(g, { rough:true, ...opts });
}

// 枪械涂装
export function genCamo(kind) {
  const N = 256;
  const r = mulberry32(kind.length * 99);
  const gen = {
    desert: (x, y, o) => { const f = n1.fbm(x, y, 4, 4); const c = f > 0.6 ? [120, 95, 60] : f > 0.45 ? [175, 150, 105] : [205, 185, 140]; setC(o, ...c); },
    woodland: (x, y, o) => { const f = n1.fbm(x, y, 4, 4), g = n2.fbm(x, y, 6, 3); let c = [70, 85, 45]; if (f > 0.55) c = [45, 40, 30]; if (g > 0.6) c = [110, 100, 60]; if (f < 0.38) c = [30, 35, 25]; setC(o, ...c); },
    digital: (x, y, o) => { const qx = Math.floor(x * 32) / 32, qy = Math.floor(y * 32) / 32; const f = n1.fbm(qx, qy, 4, 3); const c = f > 0.6 ? [40, 44, 50] : f > 0.47 ? [110, 115, 120] : [175, 180, 185]; setC(o, ...c); },
    tiger: (x, y, o) => { const f = n1.fbm(x, y, 2, 3); const s = Math.sin((x * 10 + f * 4) * Math.PI) > 0.55; setC(o, ...(s ? [25, 20, 15] : [200, 120, 30])); },
    gold: (x, y, o) => { const f = n1.fbm(x, y, 8, 4); setC(o, 230 + f * 20, 180 + f * 30, 70 + f * 20); },
    dragon: (x, y, o) => { const sx = (x * 16) % 1, sy = (y * 16 + (Math.floor(x * 16) % 2) * 0.5) % 1; const d = Math.hypot(sx - 0.5, sy - 0.2); const f = n1.fbm(x, y, 4, 3); const e = d < 0.55 ? 1 - d : 0.3; setC(o, 150 * e + 60 * f, 20 * e, 20 * e); },
  }[kind];
  return build(gen, { size:N, normal:1, rough:true, detail:.68 });
}

// 可平铺烟雾噪声（R 大团、G 细节、B 丝缕），供烟雾弹体积壳与屏幕烟幕共用，避免逐像素实时噪声。
let _smokeNoise = null;
export function smokeNoiseTex() {
  if (_smokeNoise) return _smokeNoise;
  const N = 128, a = new TileNoise(71, 64), b = new TileNoise(97, 128);
  const data = new Uint8Array(N * N * 4);
  const expand = (v, k) => Math.max(0, Math.min(1, (v - .5) * k + .5));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    data[i] = Math.round(expand(a.fbm(u, v, 4, 4), 2.3) * 255);
    data[i + 1] = Math.round(expand(b.fbm(u, v, 8, 3), 2.0) * 255);
    data[i + 2] = Math.round(expand(b.fbm(u, v * 2, 3, 3, .55), 2.6) * 255);
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return (_smokeNoise = t);
}

// 软粒子贴图
export function particleTex(type = 'soft') {
  const N = 64, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  if (type === 'soft') {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, N, N);
  } else if (type === 'smoke') {
    const r = mulberry32(5);
    for (let i = 0; i < 18; i++) {
      const x = 16 + r() * 32, y = 16 + r() * 32, rad = 8 + r() * 16;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, N, N);
    }
  } else if (type === 'flash') {
    ctx.translate(32, 32);
    for (let i = 0; i < 5; i++) {
      ctx.rotate(Math.PI * 2 / 5 + 0.3);
      const g = ctx.createLinearGradient(0, 0, 30, 0);
      g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(1, 'rgba(255,160,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(30, 0); ctx.lineTo(0, 4); ctx.fill();
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 14);
    g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill();
  } else if (type === 'decal') {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, 'rgba(10,10,10,1)'); g.addColorStop(0.25, 'rgba(20,18,15,0.9)'); g.addColorStop(0.5, 'rgba(40,35,30,0.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, N, N);
    const rng=mulberry32(243);
    ctx.translate(32,32);
    for(let i=0;i<13;i++) {
      ctx.rotate(.32+rng()*.35);
      const len=11+rng()*18;
      ctx.fillStyle=i%3 ? 'rgba(14,12,11,.74)' : 'rgba(172,161,141,.6)';
      ctx.beginPath();ctx.moveTo(2,-1);ctx.lineTo(8,-2-rng()*2);
      ctx.lineTo(len,1+rng()*3);ctx.lineTo(11,2);ctx.closePath();ctx.fill();
    }
    ctx.fillStyle='#090806';ctx.beginPath();ctx.arc(0,0,6,0,Math.PI*2);ctx.fill();
  } else if (type === 'scorch') {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.6, 'rgba(10,8,5,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, N, N);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function textTexture(text, opts = {}) {
  const cv = document.createElement('canvas');
  const w = opts.w || 512, h = opts.h || 128;
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  if (opts.bg) { ctx.fillStyle = opts.bg; ctx.fillRect(0, 0, w, h); }
  ctx.font = `bold ${opts.size || 72}px "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = opts.color || '#fff';
  ctx.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
