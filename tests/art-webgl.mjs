// Optional: node tests/art-webgl.mjs (or ART_BROWSER=msedge). No game server,
// network requests, saved browser state or output files. Use the installed Playwright.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,channel:process.env.ART_BROWSER||(process.platform==='win32'?'msedge':undefined),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:320,height:180}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|GLSL|WebGL: INVALID/.test(m.text()))errors.push(m.text());});
  await page.route('**/*', async route=>{
    const {origin,pathname}=new URL(route.request().url());
    if(origin!=='https://art.invalid') return route.abort();
    if(pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><script type="importmap">{"imports":{
      "three":"/node_modules/three/build/three.module.js", "three/addons/":"/node_modules/three/examples/jsm/"}}</script>`});
    if(!/^\/(js|node_modules\/three)\/[\w./-]+\.js$/.test(pathname))return route.abort();
    return route.fulfill({contentType:'application/javascript',body:await readFile(new URL('..'+pathname,import.meta.url))});
  });
  await page.goto('https://art.invalid/');
  const results=await page.evaluate(async()=>{
    const [T,{EffectComposer},{RenderPass},{OutputPass},{LightField},{World},{MAPS},{qualityOf},
      {initTextures,mat,tuneMaterials},{setTextureSize},{Effects},{createSoldierModel,animateSoldier},{PRIMARY_ORDER}]=await Promise.all([
        'three','three/addons/postprocessing/EffectComposer.js','three/addons/postprocessing/RenderPass.js',
        'three/addons/postprocessing/OutputPass.js','./js/lightField.js','./js/world.js','./js/maps.js','./js/quality.js',
        './js/materials.js','./js/textures.js','./js/effects.js','./js/soldier.js','./js/armory.js'
      ].map(path=>import(path)));
    const r=new T.WebGLRenderer({preserveDrawingBuffer:true});
    r.setSize(320,180);r.toneMapping=T.ACESFilmicToneMapping;
    r.shadowMap.enabled=true; r.shadowMap.type=T.PCFSoftShadowMap;
    const gl=r.getContext(), scene=new T.Scene(), camera=new T.PerspectiveCamera(67,320/180,.06,540);
    setTextureSize(128); await initTextures();
    const game={scene,camera,renderer:r,settings:{quality:'high'},mat,state:'play',time:2};
    const fx=game.effects=new Effects(game), comp=new EffectComposer(r), field=new LightField(comp);
    comp.addPass(new RenderPass(scene,camera));comp.addPass(field);comp.addPass(new OutputPass());
    const result=[];
    for(const [id,tier] of [['dune','high'],['neon','cinema']]) {
      const q=qualityOf(tier), def=MAPS[id];
      game.settings.quality=tier;fx.setBudget(q);tuneMaterials(q,r.capabilities.getMaxAnisotropy());
      const world=game.world=new World(game,def);
      world.setupEnvironment(def.env); world.ground(id==='neon'?'asphaltWet':'sand',52);
      world.building(0,-5,12,5,4,{mat:'brick',windows:{s:[-3,3]},doors:{s:[0]}});
      world.car(-2,1,.68); world.crate(2,.2);world.barrel(2.9,1.1);
      world.awning(1,-1.6,4,1.4,2.6,'clothRed');world.neon(0,3.25,-2.2,4,1.1,0x44fbff);
      world.box(0,0,1.2,.13,1.45,.14,'metal');
      const actor=createSoldierModel('ally',PRIMARY_ORDER[0]);
      actor.root.position.set(.95,0,.9);actor.root.rotation.y=2.85;
      animateSoldier(actor,{speed:1,phase:.6,crouch:0,pitch:0},.1);
      world.finalize();scene.add(actor.root);
      fx.impact(new T.Vector3(-1,.2,1),new T.Vector3(0,1,0),'metal');fx.update(.04,camera.position);
      camera.position.set(0,1.35,5.7);camera.lookAt(0,.97,0);
      // Keep the offline software-rendering fixture small; the post pass uses
      // the real preset and actual dual render-target depth attachments.
      world.applyLighting({...q,shadow:512});world.update(.016,game.time,camera.position);
      field.configure(q,world);field.prepare(game);
      function capture(){
        comp.render(.016);
        const out=new Uint8Array(320*180*4);
        gl.readPixels(0,0,320,180,gl.RGBA,gl.UNSIGNED_BYTE,out);return out;
      }
      const full=capture();
      if(!world.sun.shadow.map)throw new Error('no directional shadow target');
      field.uniforms.direct.value=0;
      const unshadowed=capture();field.uniforms.wet.value=0;
      const dry=capture();
      let lit=0,shadow=0,bounce=0;
      for(let i=0;i<full.length;i+=4){
        lit+=Number(full[i]+full[i+1]+full[i+2]>15);
        shadow+=Number(unshadowed[i]>full[i] || unshadowed[i+1]>full[i+1]);
        bounce+=Number(Math.abs(unshadowed[i]-dry[i])+Math.abs(unshadowed[i+1]-dry[i+1])>1);
      }
      result.push({id,tier,lit,shadow,bounce,error:gl.getError()});
      world.dispose();fx.clear();scene.remove(actor.root);
    }
    comp.dispose();field.dispose();r.dispose();
    return result;
  });
  console.table(results);
  assert.deepEqual(errors,[]);
  for(const item of results){
    assert.equal(item.error,0);assert.ok(item.lit>5000);assert.ok(item.shadow>0,'contact rays made no difference');
    if(item.id==='neon')assert.ok(item.bounce>0,'wet street has no reflection hits');else assert.equal(item.bounce,0);
  }
} finally { await browser.close(); }
