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
 await page.evaluate(()=>game.startGame('mp',{map:'airfield',mode:'tdm',diff:1,allies:2,enemies:3}));
 await page.waitForFunction(()=>game.state==='play');
 const shots=await page.evaluate(async()=>{
   const {traceBullet}=await import('/js/combat.js');
   const p=game.player,b=game.bots.find(b=>b.team!==p.team),old=b.pos.clone();
   const results=[];
   for(const [x,z,d] of [[30,66,1],[-77,72,-1]]){
     for(const u of [0,-4]){
       b.pos.set(x+u*d,0,z+4);b.model.root.position.copy(b.pos);
       const start=b.pos.clone().set(x+u*d,1.15,z-4),dir=start.clone().set(0,0,1);
       const r=traceBullet(game,p,start,dir,12);
       results.push(r.ent===b?'target':r.world?'cover':'miss');
     }
   }
   b.pos.copy(old);b.model.root.position.copy(old);return results;
 });console.log('underbody / gear',shots);assert.deepEqual(shots,['target','cover','target','cover']);
 const checks=await page.evaluate(()=>{
   const w=game.world,issues=[];
   for(const p of [...w.spawns.A,...w.spawns.B,...w.flagPos])if(w.solidAt(p.x,1,p.z,.3)||w.groundHeight(p.x,p.z,.3,.3)>.45)issues.push(['spawn',p.x,p.z]);
   for(let x=8;x<=72;x+=.5){
    if(Math.abs(w.groundHeight(x,-48,5,.3)-5)>.06||w.ceilingHeight(x,-48,5,.3)<6.8)issues.push(['gallery',x]);
   }
   for(let z=-60;z<=-36;z+=.5)if(w.solidAt(40,1,z,.35)||w.ceilingHeight(40,z,0,.3)<2)issues.push(['underpass',z]);
   for(const [x,z] of [[30,66],[32,58],[32,74],[13,-38]])if(!w.solidAt(x,3,z,.12))issues.push(['cover',x,z]);
   return {boxes:w.boxes.length,issues:issues.slice(0,6),actors:game.bots.length};
 });console.log(checks);assert.deepEqual(checks.issues,[]);assert.ok(checks.actors>0);
 for(const tier of ['lite','medium','high','cinema','lite']){
  const frame=await page.evaluate(tier=>{
   const g=game;g.settings.quality=tier;g.applyQuality();g.vmPass.enabled=false;
   g.camera.position.set(53,1.55,76);g.camera.lookAt(34,2.55,66);g.camera.updateMatrixWorld();g.world.update(.016,1,g.camera.position);g.lightField.prepare(g);g.renderScene(.016);
   return {err:g.renderer.getContext().getError(),src:g.renderer.domElement.toDataURL('image/jpeg',.94)};
  },tier);assert.equal(frame.err,0);
  if(process.env.MF_SHOTS)writeFileSync(join(process.env.MF_SHOTS,'stand-'+tier+'.jpg'),Buffer.from(frame.src.split(',')[1],'base64'));
 }
 await page.evaluate(()=>game.exitToMenu());assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
