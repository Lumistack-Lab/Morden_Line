import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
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
 const glide=await page.evaluate(()=>{
   const g=game,p=g.player,w=g.world;g.menu.hide();g.paused=false;g.godMode=true;
   const step=(input={})=>p.update(1/60,{...g.snapshotInput(),...input});
   const reset=(x,y,z)=>{
     Object.assign(p,{onGround:false,yaw:0,pitch:0,vault:null,ride:null,eyeSmooth:y+1.6});
     p.pos.set(x,y,z);p.vel.set(0,-5.5,0);p.deployChute();
   };
   reset(0,96,0);for(let i=0;i<120;i++)step({fwd:true});
   const speed=p.vel.toArray();p.stowChute();
   const win=w.windows.find(v=>v.nz===1&&v.y0>40&&v.x>0);
   const checks=[];
   for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]]){
     const candidates=w.windows.filter(v=>v.y0>40&&v.nx===nx&&v.nz===nz);
     const valid=candidates.filter(v=>w.findVaultWindow(p.pos.set(v.x+nx*.72,v.y0-.65,v.z+nz*.72),Math.atan2(nx,nz),true));
     checks.push([valid.length,candidates.length]);
   }
   const {x,y0,z}=win;reset(x,y0-.65,z+.72);
   return {speed,window:[x,y0,z],checks,stations:g.mode.stations.items.length};
 });
 console.log('canopy',glide);assert.equal(glide.stations,0);
 await page.keyboard.press('Space');
 const entry=await page.evaluate(([x,y,z])=>{
   const g=game,p=g.player,w=g.world,tick=()=>p.update(1/60,g.snapshotInput());
   tick();const started=!!p.vault&&!p.chute;
   for(let i=0;i<32;i++)tick();
   const landed=!p.vault&&!p.chute&&p.onGround&&p.pos.z<z-.5&&Math.abs(p.pos.y-y+1)<.06;
   const at=(dx,dz,yaw=0)=>!!w.findVaultWindow(p.pos.clone().set(x+dx,y-.65,z+dz),yaw,true);
   const invalid=[at(0,2.1),at(0,-.7,Math.PI),at(0,.7,Math.PI),at(1.65,.7)];
   // Close the aperture, then clear it but obstruct the landing at head height.
   w.box(x,y,z,3,1.65,.26,'citySlate');w._buildBoxIndex();invalid.push(at(0,.72));
   w.boxes.pop();w.box(x,y+.44,z-1.25,2,.32,1,'citySlate');w._buildBoxIndex();invalid.push(at(0,.72));
   return {started,landed,invalid};
 },glide.window);
 console.log('entry',entry);assert.deepEqual(entry,{started:true,landed:true,invalid:[false,false,false,false,false,false]});
 assert.ok(glide.checks.every(([open,n])=>open>n*.45));
 assert.ok(Math.abs(glide.speed[2])<4.8&&Math.abs(glide.speed[1])<3.5);
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
