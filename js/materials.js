// 材质库
import * as THREE from 'three';
import { genTexture, genCamo } from './textures.js';
import {interiorGlass} from './facades.js';

const TEX = {};
const MATS = {};
const CAMO = {};

const TEX_KINDS = ['concrete', 'plaster', 'brick', 'sand', 'snow', 'asphalt', 'metal', 'wood', 'crate', 'dirt', 'grass', 'rock', 'sandbag', 'tiles', 'limewash', 'veneer', 'limestone', 'marble', 'skyWindows', 'cityDeck', 'canopy', 'plainWeave', 'enamel', 'porcelain', 'brushed', 'polymer', 'canvas', 'bark', 'foliage'];

export async function initTextures(progress) {
  let i = 0;
  const kinds = [...TEX_KINDS, 'anodized', 'walnut', 'fab_ally', 'fab_enemy', 'fab_snowA', 'fab_snowB', 'fab_urbanB'];
  for (const k of kinds) {
    if (k === 'fab_ally') TEX[k] = genTexture('fabric', { size: 256, normal: 1, cfg: { colors: [[150, 130, 95], [110, 100, 70], [85, 90, 60], [175, 155, 115]] } });
    else if (k === 'fab_enemy') TEX[k] = genTexture('fabric', { size: 256, normal: 1, cfg: { colors: [[48, 50, 52], [32, 33, 35], [70, 68, 62], [58, 60, 64]] } });
    else if (k === 'fab_snowA') TEX[k] = genTexture('fabric', { size: 256, normal: 1, cfg: { colors: [[215, 220, 225], [150, 158, 165], [110, 118, 125], [235, 238, 240]] } });
    else if (k === 'fab_snowB') TEX[k] = genTexture('fabric', { size: 256, normal: 1, cfg: { colors: [[60, 64, 58], [40, 42, 38], [85, 80, 70], [52, 55, 50]] } });
    else if (k === 'fab_urbanB') TEX[k] = genTexture('fabric', { size: 256, normal: 1, cfg: { colors: [[70, 30, 30], [40, 22, 22], [90, 88, 85], [55, 28, 26]] } });
    else if (k === 'asphalt') {
      TEX.asphalt = genTexture('asphalt', {normal:2.2});
      TEX.asphaltWet = genTexture('asphaltWet', {normal:2.2});
    } else if (k==='anodized'||k==='walnut') {
      TEX[k]=genTexture(k,{size:512,detail:.46,normal:1.5});
    } else if (['brushed','polymer','canvas','foliage','bark','canopy','plainWeave','enamel'].includes(k)) {
      TEX[k] = genTexture(k, {size:256, normal:1.9});
    } else TEX[k] = genTexture(k, {normal:k === 'metal' ? 2.8 : 2.15});
    i++;
    progress && progress(i / kinds.length);
    await new Promise(r => setTimeout(r, 0));
  }
  for (const c of ['desert', 'woodland', 'digital', 'tiger', 'gold', 'dragon']) CAMO[c] = genCamo(c);
  buildMaterials();
}

function std(texKey, scale, params = {}) {
  const t = TEX[texKey];
  const m = new THREE.MeshStandardMaterial({
    map:t.map, normalMap:t.normalMap, roughnessMap:t.roughnessMap, aoMap:t.aoMap, aoMapIntensity:.82,
    metalnessMap:params.metalness ? t.metalnessMap : null,
    roughness: params.roughness ?? 1, metalness: params.metalness ?? 0, color: params.color ?? 0xffffff,
  });
  // 斜视时保持纹理清晰（地面、墙面尤其明显）
  for (const tex of [t.map, t.normalMap, t.roughnessMap]) if (tex) tex.anisotropy = 4;
  const amp=params.normalScale ?? (texKey==='metal' ? .52 : .72);
  m.normalScale.setScalar(amp);
  m.userData.texScale = scale;
  return m;
}

function buildMaterials() {
  MATS.concrete = std('concrete', 3);
  MATS.concreteDark = std('concrete', 3, { color: 0x8a8a90 });
  MATS.plaster = std('plaster', 4);
  MATS.plasterWhite = std('plaster', 4, { color: 0xf2eee6 });
  MATS.plasterBlue = std('plaster', 4, { color: 0xa8c0d0 });
  MATS.plasterRed = std('plaster', 4, { color: 0xd7a38a });
  MATS.brick = std('brick', 3);
  MATS.brickDark = std('brick', 3, { color: 0x8c7a78 });
  MATS.sand = std('sand', 6);
  MATS.snow = std('snow', 6, { color: 0xd4dae2 });
  MATS.asphalt = std('asphalt', 6, { roughness: .91 });
  MATS.asphaltWet = std('asphaltWet', 5, { roughness:.96, normalScale:.47, color:0xbfc3d1 });
  MATS.sidewalk = std('tiles', 3, { color: 0xa9a8a4 });
  const panel=(color,metalness,roughness)=>std('porcelain',3.3,{color,metalness,roughness,normalScale:.29});
  MATS.cityBlack=panel(0x364455,.17,.76);
  MATS.cityPearl=panel(0xe2eaf0,.12,.85);
  MATS.citySlate=panel(0x455f78,.38,.74);
  MATS.cityChampagne=panel(0xcda786,.27,.78);
  const enamel=(color,metalness=.26,roughness=.78)=>std('enamel',1.5,{color,metalness,roughness,normalScale:.26});
  MATS.cityAlloy=enamel(0xa0b2bd,.62,.54);
  MATS.cityFrame=enamel(0x535d66,.47,.69);
  MATS.cityTire=enamel(0x212730,0,.94);
  MATS.cityChar=enamel(0x302c31,.12,.94);
  MATS.cityMark=enamel(0xffca42,.05);
  MATS.cityLamp=new THREE.MeshStandardMaterial({color:0xd3cdbf,emissive:0xffe4b8,emissiveIntensity:1.24});
  for(const [id,color] of Object.entries({Red:0xad4942,Blue:0x396694,Green:0x3b7867,Orange:0xd07934,Gray:0x828f9a,Yellow:0xcca142})){
    MATS['cityCargo'+id]=enamel(color,.15);
  }
  for(const [id,color] of Object.entries({Red:0xad4a44,Blue:0x39728f,Yellow:0xe6ad40,Green:0x4c8463})){
    const fabric=std('plainWeave',1.6,{color});fabric.side=THREE.DoubleSide;MATS['cityFabric'+id]=fabric;
  }
  MATS.cityRoad=std('asphaltWet',5,{color:0x89939e,normalScale:.3});
  MATS.cityGlass=new THREE.MeshStandardMaterial({color:0x7397a2,roughness:.21,metalness:.23,depthWrite:false,transparent:true,opacity:.44});
  MATS.cityFrit=new THREE.MeshStandardMaterial({color:0x123653,metalness:.58,roughness:.22,emissive:0x102538});
  MATS.cityJade=new THREE.MeshStandardMaterial({color:0x04515a,emissive:0x46babb,emissiveIntensity:.72});
  MATS.cityPlaster=std('limewash',2.4,{color:0xffe6bf,normalScale:.18});
  MATS.cityPlaster.userData.paintInside=true;
  MATS.cityTile=std('limestone',2.4,{color:0xffdda3,normalScale:.17,roughness:.36});
  MATS.cityRoom=std('marble',3.2,{color:0xf2f6fc,normalScale:.13,roughness:.91});
  MATS.cityRoom.emissiveMap=MATS.cityRoom.map;MATS.cityRoom.emissive.setHex(0xeaf4ff);MATS.cityRoom.emissiveIntensity=.13;
  MATS.citySky=new THREE.MeshBasicMaterial({map:TEX.skyWindows.map});MATS.citySky.userData.texScale=16;
  MATS.cityAzure=new THREE.MeshBasicMaterial({color:new THREE.Color(.035,1.46,3.3)});
  MATS.cityRose=new THREE.MeshBasicMaterial({color:new THREE.Color(3.2,.09,.74)});
  MATS.cityLinen=std('plainWeave',1.6,{color:0xb4b8ae});
  MATS.cityOak=std('veneer',2.2,{color:0xbb946f,normalScale:.19});
  MATS.cityWarm=new THREE.MeshStandardMaterial({color:0xdfcba9,emissive:0xfadaaf,emissiveIntensity:.65});
  MATS.cityLeaf=std('canopy',1.8,{color:0x80ac6b});
  MATS.cityBark=std('veneer',1.8,{color:0x785747});
  // Diffuse bounce from the recessed lamps. Modulate by the original texture
  // so the wood grain and grout remain visible, without a light per apartment.
  for(const [m,tint,gain] of [[MATS.cityTile,0xffebcf,.15],[MATS.cityPlaster,0xffdfaf,.14],
    [MATS.cityLinen,0xcbd5d0,.13],[MATS.cityOak,0xcaa377,.14]]){
    m.emissiveMap=m.map;m.emissive.setHex(tint);m.emissiveIntensity=gain;
  }
  MATS.cityPaving=std('cityDeck',3.6,{color:0xa9b5ba,normalScale:.35});
  MATS.cityPaving.emissiveMap=MATS.cityPaving.map;
  MATS.cityPaving.emissive.setHex(0xa9c5cf);MATS.cityPaving.emissiveIntensity=.13;
  MATS.tiles = std('tiles', 2, { color: 0xd8cfc0 });
  const mk = (c) => std('metal', 2.5, { color: c, metalness: 0.39, roughness: 0.9 });
  MATS.metal = mk(0xb8bcc0);
  // Paint, not bare corrugated steel. The folded mesh supplies the large normal changes.
  const paint=c=>std('metal',3.9,{color:c,normalScale:.075,metalness:.115,roughness:.89});
  MATS.containerRed = paint(0xa8382c);
  MATS.containerBlue = paint(0x2f5f93);
  MATS.containerGreen = paint(0x3f6b3f);
  MATS.containerOrange = paint(0xc9772b);
  MATS.containerGray = paint(0x7a7f85);
  MATS.containerYellow = paint(0xc9a52b);
  MATS.metalRoof = std('metal', 3, { color: 0x8a8f94, metalness: 0.6, roughness: 0.76 });
  MATS.wood = std('wood', 2, { roughness: 0.88 });
  MATS.crate = std('crate', 1, { roughness: 0.95 });
  MATS.dirt = std('dirt', 5);
  MATS.grass = std('grass', 6);
  MATS.rock = std('rock', 5);
  MATS.rockSnow = std('rock', 5, { color: 0xc8ccd4 });
  MATS.sandbag = std('sandbag', 1, { roughness: 0.98 });
  for (const [kind,color] of Object.entries({tarp:0x606e48,clothRed:0xae3227,clothBlue:0x315e90,clothYellow:0xdaa935,clothGreen:0x467946})) {
    MATS[kind] = std('canvas',1.5,{color,normalScale:.42});
    MATS[kind].side = THREE.DoubleSide;
  }
  const alloy = (color,roughness,metalness) => std('brushed',1.45,{color,roughness,metalness,normalScale:.36});
  const grip = (color,roughness=.92) => std('polymer',.75,{color,roughness,normalScale:.57});
  MATS.darkMetal = alloy(0x3b4045,.7,.72);
  MATS.steel = alloy(0xa6afb7,.46,.91);
  MATS.rust = std('metal',2,{color:0x895239,roughness:1,metalness:.19,normalScale:.35});
  MATS.rubber = grip(0x202225);
  MATS.glass = new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.24, metalness: 0.52, depthWrite:false, transparent: true, opacity: 0.55 });
  MATS.windowLit = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffc27a, emissiveIntensity: 1.2 });
  MATS.windowDark = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.1, metalness: 0.8 });
  MATS.lamp = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffe0b0, emissiveIntensity: 3.3 });
  MATS.tailLamp = new THREE.MeshStandardMaterial({color:0x300000,emissive:0xff1010,emissiveIntensity:2});
  MATS.lampCold = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xcfe6ff, emissiveIntensity: 2.9 });
  MATS.fire = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff7a20, emissiveIntensity: 8 });
  MATS.leaves = std('foliage',1,{color:0x537638,normalScale:.47});
  MATS.palm = std('foliage',1,{color:0x688a32,normalScale:.41});
  MATS.leaves.side=MATS.palm.side=THREE.DoubleSide;
  MATS.pine = std('foliage',1,{color:0x2d523d,normalScale:.54});
  MATS.pineSnow = std('snow',1,{color:0xe8f1ff,normalScale:.39});
  MATS.trunk = std('bark',1,{color:0x694937,normalScale:.62});
  MATS.invisible = new THREE.MeshBasicMaterial({ visible: false });
  MATS.burnt = new THREE.MeshStandardMaterial({ color: 0x1d1a18, roughness: 0.9, metalness: 0.3 });
  MATS.yellowPaint = new THREE.MeshStandardMaterial({ color: 0xd8b21c, roughness: 0.6 });
  MATS.whitePaint = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.7 });
  MATS.redPaint = new THREE.MeshStandardMaterial({ color: 0xa02020, roughness: 0.6 });
  // 人物
  MATS.skin = new THREE.MeshStandardMaterial({ color: 0xc08a6a, roughness: 0.68 });
  MATS.skinDark = new THREE.MeshStandardMaterial({ color: 0x7a5238, roughness: 0.68 });
  MATS.glove = grip(0x35322d);
  MATS.boot = grip(0x473627);
  for (const k of ['fab_ally','fab_enemy','fab_snowA','fab_snowB','fab_urbanB']) MATS[k] = std(k,1,{normalScale:.53});
  // 武器近景保留细拉丝、握把颗粒及细划痕；不复用集装箱的压型板。
  MATS.gunMetal = std('anodized',.16,{color:0x444b52,roughness:.54,metalness:.84,normalScale:.39});
  MATS.gunPoly = grip(0x353733,.94);
  MATS.gunTan = grip(0xb59d75,.84);
  MATS.gunGreen = grip(0x57603f,.84);
  MATS.gunWood = std('walnut',.28,{roughness:.72,normalScale:.38});
  MATS.gunSteel = alloy(0xa2adb4,.43,.94);
  // 镜片镀膜：只留一层很淡的反光，避免镜片把背后的画面压暗
  MATS.lens = new THREE.MeshBasicMaterial({ color: 0x8fb8c8, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide });
  MATS.lensDark = new THREE.MeshStandardMaterial({ color: 0x0a1418, roughness: 0.05, metalness: 1 });
  // depthTest 保持开启：准星必须被镜框遮挡，否则侧看/抬枪时会“透出”黑色边框
  MATS.reticle = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  MATS.reticle.color.multiplyScalar(1.8);
  MATS.laserDot = new THREE.MeshBasicMaterial({ color: 0xff3030 });
  MATS.laserDot.color.multiplyScalar(6);
  MATS.brass = new THREE.MeshStandardMaterial({ color: 0xc9a040, roughness: 0.3, metalness: 1 });
}

export function mat(name) { const m = MATS[name]; if (!m) { (window.__matMiss = window.__matMiss || new Set()).add(name); return MATS.concrete; } return m; }
export function tex(name) { return TEX[name]; }

const camoCache = {};
export function camoMaterial(camo, base) {
  if (!camo || camo === 'none') return base;
  const key = camo;
  if (camoCache[key]) return camoCache[key];
  let m;
  if (camo === 'gold') m = new THREE.MeshStandardMaterial({ map: CAMO.gold.map, color: 0xffffff, roughness: 0.22, metalness: 1 });
  else m = new THREE.MeshStandardMaterial({ map: CAMO[camo].map, roughness: 0.6, metalness: 0.15 });
  m.normalMap = CAMO[camo].normalMap;
  m.normalScale.setScalar(.45);
  m.roughnessMap = m.aoMap = CAMO[camo].roughnessMap;
  camoCache[key] = m;
  return m;
}

export function camoSwatch(c) {
  if (!CAMO[c]) return null;
  try { return CAMO[c].map.image.toDataURL(); } catch (e) { return null; }
}
// One low-frequency fetch, shared between wall faces and the ground. Texture
// coordinates are world-anchored, not tied to which objects have been batched.
function macroVariation(shader) {
  shader.uniforms.terrainDetail={value:TEX.foliage.roughnessMap};
  shader.vertexShader='varying vec3 vArtWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`
    #include <worldpos_vertex>
    vArtWorld=(modelMatrix*vec4(transformed,1.)).xyz;`);
  shader.fragmentShader='varying vec3 vArtWorld; uniform sampler2D terrainDetail;\n'+
    shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 coord=vArtWorld.xz+vArtWorld.y*vec2(.72,-.51);
      vec2 detail=texture2D(terrainDetail,mat2(.85,.53,-.53,.85)*coord/119.).rg;
      float patina=clamp((detail.g-.76)*2.1,-.17,.18);
      float base=1.-smoothstep(0.,.72,abs(vArtWorld.y));
      diffuseColor.rgb*=1.+patina*vec3(1.,.87,.64)-(1.-detail.r)*base*.26;
    `);
}
// Re-sample material-specific albedo, grain normals and roughness at a second
// physical scale. Mip filtering and distance fade avoid sparkling in motion.
function fineSurface(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    float nearby=1.-smoothstep(3.,24.,length(vViewPosition));
    vec2 fineUV=vec2(0.);
    #if defined(USE_MAP) && defined(USE_ROUGHNESSMAP)
      if(nearby>0.001){
        fineUV=mat2(6.56,2.7,-2.7,6.56)*vMapUv;
        float grain=texture2D(roughnessMap,fineUV).g-texture2D(roughnessMap,vRoughnessMapUv).g;
        roughnessFactor=clamp(roughnessFactor+grain*.42*nearby,.085,1.);
        vec3 pat=texture2D(map,fineUV).rgb;
        diffuseColor.rgb*=1.+nearby*clamp((pat-texture2D(map,vMapUv).rgb)*.36,-.19,.19);
      }
    #endif`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    #if defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_MAP) && defined(USE_ROUGHNESSMAP)
      if(nearby>0.001){
        vec2 pores=texture2D(normalMap,fineUV).xy*2.-1.;
        normal=normalize(normal+tbn*vec3(pores*.26*nearby,0.));
      }
    #endif`);
}
function wetStreet(shader){
  macroVariation(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    float water=texture2D(roughnessMap,vRoughnessMapUv).r;
    diffuseColor.rgb*=1.-.35*water;
  `).replace('#include <normal_fragment_maps>',`
    vec3 roadNormal=normal;
    #include <normal_fragment_maps>
    normal=normalize(mix(normal,roadNormal,.95*water));
  `);
}
// Short parallax search on the nearest opaque building surfaces only. The height
// channel lives in ORM alpha. Shift every map together, including the contact mask.
function relief(shader){
  macroVariation(shader);
  const chunks=['map_fragment','roughnessmap_fragment','metalnessmap_fragment','normal_fragment_maps','aomap_fragment'];
  for(const name of chunks){
    const source=THREE.ShaderChunk[name].replace(/\bv(?:Map|NormalMap|RoughnessMap|MetalnessMap|AoMap)Uv\b/g,'surfaceUV');
    shader.fragmentShader=shader.fragmentShader.replace('#include <'+name+'>',name==='map_fragment'?`
      vec2 surfaceUV=vMapUv;
      vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
      vec3 N=normalize(vNormal),V=normalize(vViewPosition);
      vec3 s=-dFdx(vViewPosition),t=-dFdy(vViewPosition);
      float uvSign=sign(dx.x*dy.y-dx.y*dy.x);
      vec3 tangent=normalize(s*dy.y-t*dx.y)*uvSign,bitangent=normalize(t*dx.x-s*dy.x)*uvSign;
      float front=dot(N,V);
      float weight=(1.-smoothstep(4.,17.,length(vViewPosition)))*smoothstep(.13,.42,front);
      if(weight>.001){
        vec2 stepUV=.0065*weight*vec2(dot(tangent,V),dot(bitangent,V))/max(.36,front);
        float level=.78;
        for(int j=0;j<5;j++){
          vec2 hit=vMapUv+stepUV*(level-.5);
          float reliefH=textureGrad(roughnessMap,hit,dx,dy).a;
          level-=clamp(level-reliefH,0.,.138);
        }
        surfaceUV+=stepUV*(level-.5);
      }
      ${source}`:source);
  }
}
// Scuffed oxide and turned metal. Compute curvature from the smooth bevel normals,
// not from texture noise. Fade wear as parts approach subpixel size.
function wornEdge(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
    vec3 dn=abs(dFdx(normal))+abs(dFdy(normal));
    float curvature=length(dn)/max(.0001,length(dFdx(vViewPosition))+length(dFdy(vViewPosition)));
    vec2 wearUV=mat2(1.8,.31,-.31,1.8)*vMapUv;
    float wear=smoothstep(115.,560.,curvature)*smoothstep(.62,.88,texture2D(roughnessMap,wearUV).g);
    wear*=1.-smoothstep(.65,2.,length(vViewPosition));
    diffuseColor.rgb+=vec3(.13,.131,.136)*wear;
    roughnessFactor=clamp(roughnessFactor-.13*wear,.185,1.);
    metalnessFactor=mix(metalnessFactor,.94,wear*.84);
    #include <normal_fragment_maps>`);
}
function fineTerrain(shader){macroVariation(shader);fineSurface(shader);}
const plain=THREE.Material.prototype.onBeforeCompile;
// Preserve texture identity: shared materials, cached meshes and cloned uniforms
// must all see a live preset switch, including a return to full resolution.
const masters=new WeakMap();
function sampleMap(map,scale,aniso){
  if(!map?.image?.width)return;
  if(!masters.has(map))masters.set(map,map.image);
  const src=masters.get(map),n=Math.round(src.width*scale);
  if(n===map.image.width&&map.anisotropy===aniso)return;
  if(n===src.width)map.image=src;
  else if(src.getContext){
    const cv=document.createElement('canvas');cv.width=cv.height=n;
    const ctx=cv.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(src,0,0,n,n);map.image=cv;
  }else if(src.data){
    const data=new Uint8Array(n*n*4),w=src.width;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x0=Math.floor(i*w/n),x1=Math.floor((i+1)*w/n),y0=Math.floor(j*w/n),y1=Math.floor((j+1)*w/n);
      for(let c=0;c<4;c++){
        let sum=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)sum+=src.data[4*(y*w+x)+c];
        data[4*(j*n+i)+c]=Math.round(sum/((x1-x0)*(y1-y0)));
      }
    }
    map.image={data,width:n,height:n};
  }
  map.anisotropy=aniso;map.needsUpdate=true;
}
export function tuneMaterials(q,limit,palette={}) {
  const pbr=q.surface==='pbr',vary=pbr?fineTerrain:q.id==='medium'?macroVariation:plain;
  for(const m of [MATS.windowLit,MATS.windowDark]){
    const fn=q.surface==='pbr'?interiorGlass:plain;
    if(m.onBeforeCompile!==fn){m.onBeforeCompile=fn;m.needsUpdate=true;}
  }
  for(const [key,m] of Object.entries(MATS)){
    if(!m.normalMap||!m.roughnessMap||!m.map||/^(sand|snow|dirt|grass|rock|rockSnow|asphalt|asphaltWet|brick|brickDark|concrete|concreteDark|plaster|plasterWhite|plasterBlue|plasterRed)$/.test(key))continue;
    const fn=q.surface==='pbr'&&['gunMetal','gunSteel','darkMetal'].includes(key)?wornEdge:
      pbr&&!key.startsWith('container')?fineSurface:plain;
    if(m.onBeforeCompile!==fn){m.onBeforeCompile=fn;m.needsUpdate=true;}
  }
  for(const key of ['sand','snow','dirt','grass','rock','rockSnow','asphalt','asphaltWet',
    'brick','brickDark','concrete','concreteDark','plaster','plasterWhite','plasterBlue','plasterRed']) {
    const m=MATS[key];
    const surface=key==='asphaltWet'&&q.surface==='pbr'?wetStreet:
      q.id==='cinema'&&/^(brick|concrete|plaster)/.test(key)?relief:vary;
    if(m.onBeforeCompile!==surface) { m.onBeforeCompile=surface; m.needsUpdate=true; }
  }
  const aniso=Math.max(1,Math.min(q.aniso,limit));
  for(const bank of [TEX,CAMO,palette])for(const t of Object.values(bank))
    for(const map of [t.map,t.normalMap,t.roughnessMap])sampleMap(map,q.texture/512,aniso);
  for (const m of [MATS.yellowPaint,MATS.redPaint,MATS.whitePaint]) {
    m.polygonOffset=true; m.polygonOffsetFactor=-1; m.polygonOffsetUnits=-1;
  }
}

// The first map and Neon can coexist in memory. Remap the render surfaces only;
// collision/penetration tags, weather and other maps keep their own identities.
const finishes={rubber:'cityTire',burnt:'cityChar',yellowPaint:'cityMark',lamp:'cityLamp',
  containerRed:'cityCargoRed',containerBlue:'cityCargoBlue',containerGreen:'cityCargoGreen',
  containerOrange:'cityCargoOrange',containerGray:'cityCargoGray',containerYellow:'cityCargoYellow',
  clothRed:'cityFabricRed',clothBlue:'cityFabricBlue',clothGreen:'cityFabricGreen',clothYellow:'cityFabricYellow',
  tarp:'cityLinen',palm:'cityLeaf',pine:'cityLeaf',brick:'cityPlaster',brickDark:'cityPlaster',plaster:'cityPlaster',
  plasterBlue:'cityPlaster',plasterWhite:'cityPlaster',plasterRed:'cityPlaster',
  concrete:'cityPlaster',concreteDark:'cityChampagne',tiles:'cityTile',sidewalk:'cityPaving',
  wood:'cityOak',crate:'citySlate',metalRoof:'citySlate',metal:'cityAlloy',
  darkMetal:'cityFrame',steel:'cityAlloy',grass:'cityLeaf',leaves:'cityLeaf',trunk:'cityBark',
  glass:'cityGlass',windowDark:'cityFrit',rust:'cityFrame',sandbag:'cityLinen',asphalt:'cityRoad'};
export function citySurface(name){return finishes[name]||name;}
