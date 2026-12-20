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
 const notice=page.locator('.modeNotice:visible');
 await page.evaluate(()=>game.menu.showCampaign());
 assert.equal(await notice.textContent({timeout:2500}),'该模式并不是目前主推内容，体验效果可能不佳');
 await page.evaluate(()=>game.menu.showLobby());
 for(const id of ['dom','ffa','dom','tdm']){await page.locator(`[data-m=${id}]`).click();assert.equal(await notice.count(),+(id==='dom'));}
 await page.evaluate(()=>game.menu.showMain());
 await page.evaluate(async()=>{
  game.renderer.setAnimationLoop(null);
  const {World}=await import('./js/world.js'),original=World.prototype.box;
  World.prototype.box=function(x,y,z,b,h,l,m,o={}){
   if(o.visible!==false&&!o.rotY&&y>=-.01&&y+h<=.16&&b>0&&l>0)(this.footprints??=[]).push([x-b/2,z-l/2,x+b/2,z+l/2,y+h,m]);
   return original.apply(this,arguments);
  };
 });
 const views={"airfield": [[-95, 1.6, -107, -95, 0.2, -122], [-94.52, 1.6, -107, -94.52, 0.2, -122], [-81, 1.6, -122, -95, 0, -122], [-142, 2, 10, -160, 0, 10], [65, 5, 30, 141, 0, 12], [-54, 1.6, 169, -42, 0, 165], [-53.7, 1.6, 169, -41.7, 0, 165]], "frost": [[-9, 1.7, -6, -28, 5, -21], [-5, 2, 4, -20, 6, 15], [7, 2, 6, 29, 5, 21], [2, 12, 12, -23, 6, -21]], "dune": [[-9, 1.65, 0, 3, 2, 0], [0, 1.65, 0, -8, 2, -7], [-11, 3, -25, 0, 5, -40], [-17, 7, 2, 5, 3, 0]], "neon": [[0, 1.55, 5.7, 0, 1, -16], [4, 14, 8, 0, 2, -10]], "yard": [[1, 16, 18, 0, 1, 0], [0, 2, 0, 14, 1, 8]], "kaldash": [[-65, 9, 5, -20, 2, 0], [20, 16, 6, 60, 2, 0]], "range": [[0, 10, 10, 0, 1, -14], [0, 1.6, 2, 0, 1, -14]]};
 for(const [map,poses] of Object.entries(views)){
 const row=await page.evaluate(async map=>{
  const g=game;g.settings.quality='cinema';g.applyQuality();await g.startGame(map==='range'?'training':map==='kaldash'?'campaign':'mp',{map,mode:'tdm',diff:-1,timeLimit:10,speed:1});g.menu.hide();g.paused=false;g._pendingFrameDt=.04;g.frame();g.vmPass.enabled=false;
  const w=g.world,tiles=w.footprints||[],overlaps=[],bad=[],tex=new Set();let meshes=0;
  for(const [i,a] of tiles.entries())for(const b of tiles.slice(i+1)){
   const dx=Math.min(a[2],b[2])-Math.max(a[0],b[0]),dz=Math.min(a[3],b[3])-Math.max(a[1],b[1]);
   if(dx>.0001&&dz>.0001&&Math.abs(a[4]-b[4])<.00001)overlaps.push([+(dx*dz).toFixed(4),a,b]);
  }
  w.root.traverse(o=>{if(!o.isMesh)return;meshes++;
   const {position,uv}=o.geometry.attributes;
   if(!position.array.every(Number.isFinite)||uv&&(!uv.array.every(Number.isFinite)||uv.count!==position.count))bad.push('attributes');
   for(const m of [o.material].flat())for(const k of ['map','normalMap','roughnessMap','aoMap','metalnessMap'])if(m[k]){tex.add(m[k]);if(!m[k].image?.width||!m[k].image.height||!uv)bad.push(k)}
  });const levels=[];
  if(map==='frost'||map==='dune')for(const id of ['lite','medium','high','cinema']){
    g.settings.quality=id;g.applyQuality();let n=0;
    w.localArt?.traverseVisible(o=>{if(o.isMesh)n+=o.count||1});levels.push(n);
    g.renderScene(.016);
  }
  return {id:w.def.id,levels,meshes,textures:tex.size,bad:bad.slice(0,6),count:overlaps.length,conflicts:overlaps.sort((a,b)=>b[0]-a[0]).slice(0,6),boxes:w.boxes.length};
 },map);assert.equal(row.id,map);console.log(JSON.stringify(row));
 assert.equal(row.count,0);assert.deepEqual(row.bad,[]);
 if(row.levels.length){const [a,b,c,d]=row.levels;assert.ok(a===0&&b>0&&c>b&&d>c,JSON.stringify(row.levels));}
 for(const [i,p] of poses.entries()){
 const {image,err}=await page.evaluate(p=>{const g=game,r=g.renderer;g.camera.position.set(...p.slice(0,3));g.camera.lookAt(...p.slice(3));g.camera.updateMatrixWorld();g.world.update(.016,3,g.camera.position);g.lightField.prepare(g);g.renderScene(.016);return {image:r.domElement.toDataURL('image/png'),err:r.getContext().getError()}},p);
 assert.equal(err,0);if(process.env.MF_SHOTS)writeFileSync(join(process.env.MF_SHOTS,map+i+'.png'),Buffer.from(image.split(',')[1],'base64'));
 }
 await page.evaluate(()=>game.exitToMenu());
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
