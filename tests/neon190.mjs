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
 const chained=await page.evaluate(()=>{
  const g=game,p=g.player;g.menu.hide();g.paused=false;g.godMode=true;
  const rows=[];
  for(const hz of [30,60,120])for(const tap of [.7,.86,null]){
   Object.assign(p,{yaw:0,pitch:0,sliding:false,sprinting:true,crouching:false,slideBuffer:0,slideCooldown:0,sprintLock:0,onGround:true,crouchT:0});
   p.pos.set(0,0,0);p.vel.set(0,0,-6);
   const starts=[];
   for(let j=0;j<hz*1.2;j++){
    const was=p.sliding;
    p.update(1/hz,{...g.snapshotInput(),fwd:true,sprint:true,crouchPressed:j===0||tap!==null&&j===Math.round(hz*tap)});
    if(!was&&p.sliding)starts.push(j/hz);
   }
   rows.push({hz,tap,starts});
  }
  Object.assign(p,{sliding:false,crouching:false,sprinting:false,slideT:0,crouchT:0,slideCooldown:0,eyeSmooth:1.6});p.vel.set(0,0,0);return rows;
 });
 console.log('slide starts',chained);
 for(const {tap,starts} of chained){assert.equal(starts.length,tap===null?1:2);if(tap!==null)assert.ok(starts[1]>=.82&&starts[1]<.92)}
 await page.evaluate(()=>{
  const g=game,p=g.player;g.menu.hide();g.paused=false;g.settings.toggleAim=true;
  p.pos.set(0,0,0);p.yaw=p.pitch=0;p.ws.state='idle';window.hits=[];
  g.entities=[{alive:true,team:'opponent',chestPos:v=>v.set(0,1.42,-1.2),takeDamage:n=>{hits.push(n);return false}}];
  window.step=(n=1)=>{for(let i=0;i<n;i++)p.updateEquipment(1/60,g.snapshotInput());const w=p.ws;return [!!w.bladeEquipped,w.state,w.adsT,w.w.mag,hits.slice()]};
  if(!document.pointerLockElement)Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>g.canvas});
 });
 const tick=n=>page.evaluate(n=>window.step(n),n);
 const mag=(await tick(1))[3];await page.keyboard.press('3');const drawn=await tick(23);console.log('draw',drawn);
 assert.deepEqual(drawn,[true,'idle',0,mag,[]]);
 await page.mouse.click(400,350,{button:'left'});assert.deepEqual(await tick(30),[true,'idle',0,mag,[35]]);
 await page.mouse.click(400,350,{button:'right'});const wind=await tick(10);console.log('wind',wind);assert.deepEqual(wind,[true,'melee',0,mag,[35]]);
 assert.deepEqual(await tick(40),[true,'idle',0,mag,[35,75]]);
 await page.keyboard.press('1');await tick(45);await page.keyboard.press('v');assert.deepEqual(await tick(40),[false,'idle',0,mag,[35,75,35]]);
 await page.evaluate(()=>{game.settings.binds.melee='Digit3';game.settings.binds.blade=''});
 await page.keyboard.press('3');assert.deepEqual(await tick(30),[true,'idle',0,mag,[35,75,35]]);
 const run=await page.evaluate(()=>{
  const g=game,p=g.player,w=g.world,out=[];
  const travel=(x,y,z,yaw,endX,endZ,endY)=>{
   Object.assign(p,{yaw,pitch:0,onGround:true,sprintLock:0,ride:null,sliding:false,crouching:false});
   p.pos.set(x,y,z);p.vel.set(0,0,0);
   for(let j=0;j<1200;j++){
    p.update(1/60,{...g.snapshotInput(),fwd:true,sprint:true});
    if(Math.hypot(p.pos.x-endX,p.pos.z-endZ)<.21)break;
   }
   out.push([x,z,y,...p.pos.toArray(),Math.hypot(p.pos.x-endX,p.pos.z-endZ)<.21&&Math.abs(p.pos.y-endY)<.36]);
  };
  for(const l of w.links.filter(l=>l.type==='walk'||l.type==='skyStairs'))for(const rev of [false,true]){
   const a=rev?l.b:l.a,b=rev?l.a:l.b;
   travel(a.x,a.y,a.z,Math.atan2(a.x-b.x,a.z-b.z),b.x,b.z,b.y);
  }
  return out;
 });console.log('walked',run.length,'blocked',run.filter(x=>!x.at(-1)));assert.ok(run.length>=60&&run.every(x=>x.at(-1)));
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
