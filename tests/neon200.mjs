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
 const page=await browser.newPage({viewport:{width:+process.env.MF_WIDTH||1280,height:+process.env.MF_HEIGHT||720}});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,160))});
 await page.addInitScript(()=>localStorage.mf_settings=JSON.stringify({quality:'high',language:'zh',voice:false}));
 await page.goto('http://127.0.0.1:'+port+(process.env.MF_STREET?'/#street':''));await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:45000});
 await page.evaluate(()=>game.renderer.setAnimationLoop(null));
 await page.evaluate(()=>game.startGame('mp',{map:'neon',mode:'tdm',diff:1,allies:5,enemies:6}));
 await page.waitForFunction(()=>game.state==='play');
 const data=await page.evaluate(async()=>{
 const g=game,r=g.renderer,p=g.player,gl=r.getContext(),w=g.world;g.menu.hide();g.paused=false;g.godMode=true;
 const output={title:document.title,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),res:[gl.drawingBufferWidth,gl.drawingBufferHeight],quality:g.quality.id,build:[w.towers.length,w.boxes.length,w.links.length,w.posts.length],zones:[]};
 const points=[[0,0,0],[-101,0,8],[-74,6.6,-11]];
 if(w.districts)points.push([55,9.9,-21],[0,0,-91],[-16,49.8,-16]);
 for(const [x,y,z] of points){
 p.pos.set(x,y,z);p.vel.set(0,0,0);p.eyeSmooth=y+1.6;p.yaw=0;p.pitch=y>20?-.14:.12;
 const arr=[];let last=performance.now();
 for(let j=0;j<158;j++){
  await new Promise(requestAnimationFrame);const now=performance.now();p.yaw+=.041;g._pendingFrameDt=.033;g.frame();if(j>=8)arr.push(Math.round(now-last));last=now;
 }
 const pixels=new Uint8Array(64*64*4);gl.readPixels(580,300,64,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);arr.sort((a,b)=>a-b);
 output.zones.push({loc:[x,y,z],end:p.pos.toArray().map(n=>+n.toFixed(2)),frames:arr.length,avg:+(arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(2),p50:arr[75],p95:arr[142],max:arr.at(-1),slow:[33,60].map(t=>arr.filter(i=>i>t).length),colors:new Set(pixels).size,err:gl.getError(),programs:r.info.programs.length});
 }return output;});console.log(JSON.stringify(data));assert.deepEqual(errors,[]);assert.ok(data.zones.every(z=>z.err===0&&z.colors>4));
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
