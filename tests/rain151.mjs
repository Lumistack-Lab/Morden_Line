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
 for(const tier of ['lite','medium','high','cinema']){
 const {img,...stats}=await page.evaluate(id=>{
 const g=game;g.settings.quality=id;g.applyQuality();g.vmPass.enabled=false;
 const c=g.camera,r=g.renderer,W=g.effects.weather,gl=r.getContext();c.position.set(0,1.5,5);c.lookAt(0,.15,0);c.updateMatrixWorld();
 const drive=v=>{for(let i=0;i<20;i++){c.position.x+=v*.016;g.effects.update(.016,c.position)}return W.pos[3]-W.pos[0]};
 const right=drive(7),left=drive(-7),stop=drive(0);g.world.update(.016,3,c.position);g.lightField.prepare(g);
 const snap=()=>{g.renderScene(.016);const a=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,a);return a};
 W.rings.visible=W.jets.visible=false;const a=snap();W.rings.visible=W.jets.visible=true;const b=snap();let diff=0;for(let i=2;i<a.length/2;i+=4)if(Math.abs(b[i]-a[i])>4)diff++;
 return {id,right,left,stop,count:W.rings.count,jets:W.jets.count,diff,err:gl.getError(),img:r.domElement.toDataURL()};},tier);
 console.log(JSON.stringify(stats));assert.ok(stats.right<-.1&&stats.left>.1&&Math.abs(stats.stop)<.05&&stats.diff>0&&stats.count&&stats.jets&&!stats.err);
 if(process.env.MF_SHOTS)writeFileSync(join(process.env.MF_SHOTS,tier+'.png'),Buffer.from(img.split(',')[1],'base64'));
 }
 await page.evaluate(()=>game.exitToMenu());
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
