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
 page.on('console',m=>{if(m.text().startsWith('late'))console.log(m.text())});
 const result=await page.evaluate(async()=>{
 const g=game,p=g.player,r=g.renderer,gl=r.getContext(),rows=[];g.menu.hide();g.paused=false;g.godMode=true;
 const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
 const mesh=g.effects.debris.mesh, keys=()=>[...r.properties.get(mesh.material).programs.keys()].map(k=>k.split(',')); const initial=keys()[0];
 let last=performance.now(),count=r.info.programs.length;
 while(rows.length<450 && (rows.length<30||performance.now()-rows[0][0]<22000)){
 await new Promise(requestAnimationFrame);let now=performance.now();p.yaw+=.037;g._pendingFrameDt=.033;g.frame();let end=performance.now(),n=r.info.programs.length;
 if(n>count&&rows.length>3)console.log('late',rows.length,JSON.stringify(r.info.programs.slice(count).map(p=>[p.name,p.cacheKey.slice(0,160)])));rows.push([now,Math.round(now-last),Math.round(end-now),n-count,Math.round(g.time*10)]);count=n;last=now;
 }
 const gaps=rows.slice(4).map(r=>r[1]).sort((a,b)=>a-b);
 g.renderScene(.016);const px=new Uint8Array(64*64*4);gl.readPixels(gl.drawingBufferWidth>>1,gl.drawingBufferHeight>>2,64,64,gl.RGBA,gl.UNSIGNED_BYTE,px);
 return {diff:keys().map(k=>k.flatMap((v,i)=>initial[i]===v?[]:[[i,initial[i],v]])),version:document.title,size:[gl.drawingBufferWidth,gl.drawingBufferHeight],colors:new Set(px).size,avg:gaps.reduce((a,b)=>a+b)/gaps.length,p50:gaps[gaps.length>>1],over:[33,60].map(t=>gaps.filter(x=>x>t).length),gpu,frames:rows.length,gl:gl.getError(),programs:count,p95:gaps[Math.floor(.95*gaps.length)],worst:rows.slice(4).sort((a,b)=>b[1]-a[1]).slice(0,4),late:rows.slice(4).filter(r=>r[3]).slice(0,6)};
 });console.log(JSON.stringify(result));assert.equal(result.gl,0);assert.ok(result.colors>4);
 await page.keyboard.down('ShiftLeft');await page.keyboard.down('w');await page.keyboard.press('CapsLock');
 const state=await page.evaluate(()=>{const p=game.player;p.pos.set(0,0,0);p.vel.set(0,0,-3.2);p.sprinting=true;p.onGround=true;p.slideCooldown=0;p.sprintLock=0;const i=game.snapshotInput();p.update(.016,i);return [i.fwd,i.sprint,i.crouchPressed,p.sliding,p.sprinting,p.crouching]});console.log(state);assert.deepEqual(state,[true,true,true,true,false,true]);assert.deepEqual(errors,[]);
 const checks=await page.evaluate(()=>{
  const p=game.player,w=game.world,ceiling=w.ceilingHeight,issues=[];
  for(const hz of [30,60,120])for(const mode of ['start','cooldown','roof','walk','repeat']){
   Object.assign(p,{sliding:false,sprinting:false,crouching:mode==='roof',crouchT:mode==='roof'?1:0,slideCooldown:mode==='cooldown'?.6:mode==='repeat'?.12:0,sprintLock:0,slideBuffer:0,gearSpeed:.7});
   p.pos.set(0,0,0);p.vel.set(0,0,0);w.ceilingHeight=mode==='roof'?()=>1.4:ceiling;
   for(let j=0;j<hz*.21;j++){
    p.onGround=true;p.update(1/hz,{...game.snapshotInput(),fwd:true,sprint:mode!=='walk',crouchPressed:j===0});
    if(p.sprinting&&p.crouching)issues.push([hz,mode,'sprint crouch']);
   }
   if(p.sliding!==['repeat','start'].includes(mode)||(['roof','walk'].includes(mode)&&!p.crouching))issues.push([hz,mode]);
  }
  w.ceilingHeight=ceiling;return issues;
 });assert.deepEqual(checks,[]);assert.deepEqual(result.diff,[[]]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
