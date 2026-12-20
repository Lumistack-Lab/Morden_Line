import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const tmp=mkdtempSync(join(tmpdir(),'tier-'));
const server=spawn(process.execPath,['server.mjs','0'],{cwd:process.env.MF_TEST_GAME||process.cwd(),env:{...process.env,MF_SAVE_DIR:tmp,MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0'}});
let browser;
try{
 let port,log='';for await(const data of server.stdout.iterator({destroyOnReturn:false})){log+=data;port=log.match(/localhost:(\d+)/)?.[1];if(port)break}
 browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,args:['--enable-gpu','--use-angle=d3d11','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1280,height:720}});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,160))});
 await page.addInitScript(()=>localStorage.mf_settings=JSON.stringify({quality:'low',language:'zh',voice:false}));
 await page.goto('http://127.0.0.1:'+port+(process.env.MF_STREET?'/#street':''));await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:45000});
 console.log(await page.evaluate(()=>{const g=game,gl=g.renderer.getContext();g.renderer.setAnimationLoop(null);g.menu.showSettings('main');return [gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),g.settings.quality,document.querySelector('[data-q]').innerText]}));
 const old=!!process.env.MF_OLD;
 if(!old)assert.equal(await page.locator('[data-q] div').count(),4);
 await page.evaluate(async map=>{const g=game;g.settings.quality='lite';g.applyQuality();await g.startGame('mp',{map,mode:'tdm',diff:-1,timeLimit:10});g.menu.hide();g.paused=false;g._pendingFrameDt=.04;g.frame();g.renderer.info.autoReset=false;},process.env.MF_MAP||'neon');
 for(const tier of old?['lite','lite']:['lite','medium','high','cinema']){
  const {image,...result}=await page.evaluate(id=>{
   const g=game,r=g.renderer,w=g.world,gl=r.getContext();g.settings.quality=id;g.applyQuality();
   const street=location.hash==='#street';g.camera.position.set(0,street?1.45:9,5.7);g.camera.lookAt(0,street?1:12,-16);g.camera.updateMatrixWorld();
   w.update(.016,g.time,g.camera.position);g.lightField.prepare(g);
   const draw=()=>{r.info.reset();g.renderScene?g.renderScene(.016):g.composer.render(.016)};
   draw();draw();const px=new Uint8Array(4);const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);sync();
   const samples=[];
   for(let j=0;j<1;j++){
    const start=performance.now();for(let i=0;i<2;i++)draw();sync();samples.push((performance.now()-start)/2);
   }
   return {id,sky:w.skyRing?.material.map.image.width,fixtures:w.fasteners?.visible?w.fasteners.children.reduce((n,m)=>n+m.count,0):0,models:w.district?.visible?w.district.children.reduce((n,m)=>n+m.count,0):0,ms:samples[0],calls:r.info.render.calls,tris:r.info.render.triangles,width:gl.drawingBufferWidth,flat:!!w.flatBatch?.visible,aa:g.fxaa.enabled,shadow:r.shadowMap.enabled,err:gl.getError(),image:r.domElement.toDataURL()};
  },tier);console.log(JSON.stringify(result));assert.equal(result.err,0);
  if(!old){assert.equal(result.sky,Math.min(({lite:1536,medium:3072,high:5120,cinema:8192})[tier],await page.evaluate(()=>game.renderer.capabilities.maxTextureSize)));assert.equal(result.models>0,tier==='cinema');assert.equal(result.flat,tier==='lite');assert.ok(result.aa);assert.equal(result.shadow,tier!=='lite');}
  if(process.env.MF_SHOTS)writeFileSync(join(process.env.MF_SHOTS,(old?'old':tier)+'.png'),Buffer.from(image.split(',')[1],'base64'));
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
