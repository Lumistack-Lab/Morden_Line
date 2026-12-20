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
 const poses={"dune": [-9, 1.65, 0, 3, 2, 0], "airfield": [-80, 2, -110, -42, 2, -123], "frost": [0, 2, 2, -14, 4, -15], "yard": [0, 6, 9, -3, 4, -6], "neon": [0, 1.35, 5, 0, 0.1, 1], "range": [0, 10, 10, 0, 1, -14], "kaldash": [-65, 9, 5, -20, 2, 0]};
 for(const [map,pose] of Object.entries(poses)){
 if(process.env.MF_ONLY&&!process.env.MF_ONLY.split(',').includes(map))continue;
 await page.evaluate(async map=>{const g=game;await g.startGame(map==='range'?'training':map==='kaldash'?'campaign':'mp',{map,mode:'tdm',diff:-1,timeLimit:10});g.menu.hide();g.paused=false;g._pendingFrameDt=.04;g.frame();g.vmPass.enabled=false},map);
 const tier=['dune','airfield'].includes(map)?'medium':'high';
 for(const id of map==='neon'?['lite','medium','high','cinema','lite']:['lite',tier,...(['yard','frost'].includes(map)?['cinema']:[])]){
 const {img,side,...data}=await page.evaluate(([id,pose])=>{
 const g=game,c=g.camera,r=g.renderer,gl=r.getContext();const initial=g.effects.weather;
 if(g.world.def.id==='neon'){
   g.paused=true;g.menu.showSettings('main');document.querySelector(`.seg[data-q] [data-v="${id}"]`).click();g.menu.hide();g._pendingFrameDt=.04;g.frame();g.vmPass.enabled=false;
   if(g.quality.id!==id||g.effects.weather!==initial)throw Error('tier reset');
   const p=initial.pos;for(let i=0;i<initial.N*6;i+=6)if(Math.hypot(p[i]-p[i+3],p[i+1]-p[i+4],p[i+2]-p[i+5])>1.2)throw Error('torn rain');g.paused=false;
 }else{g.settings.quality=id;g.applyQuality();}
 if(id==='lite'&&!g.world.flatBatch?.geometry.attributes.tile)throw Error('missing details');
 function snap(dx){c.position.set(...pose.slice(0,3));c.position.x+=dx;c.lookAt(pose[3]+dx,pose[4],pose[5]);c.updateMatrixWorld();g.world.update(.016,3,c.position);g.lightField.prepare(g);g.renderScene(.016);return r.domElement.toDataURL()}
 const W=g.effects.weather;if(W?.step){c.position.set(...pose.slice(0,3));for(let i=0;i<20;i++)W.step(.016,c.position);}
 const img=snap(0),side=id==='high'||id==='cinema'?snap(.035):null;
 if(W?.step&&(!W.runoff.count||!W.drips.count))throw Error('no runoff');
 return {img,side,err:gl.getError(),width:gl.drawingBufferWidth,rt:g.composer.readBuffer.width};},[id,pose]);console.log(map,id,data);assert.equal(data.err,0);assert.equal(data.rt,data.width);
 if(process.env.MF_SHOTS)for(const [suffix,src] of [['',img],['-move',side]])if(src)writeFileSync(join(process.env.MF_SHOTS,map+'-'+id+suffix+'.png'),Buffer.from(src.split(',')[1],'base64'));
 }
 await page.evaluate(()=>game.exitToMenu());}
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
