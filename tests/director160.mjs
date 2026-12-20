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
 const ids=(process.env.MF_ONLY||'neon,cross,window,yard,airfield,liftoff,dune,frost,range,kaldash').split(',');
 const folder=process.env.MF_SHOTS, fps=Number(process.env.MF_FPS||0);
 for(const id of ids){
  await page.locator('[data-a=director]').click({timeout:3500});
  await page.locator(`[data-track="${id}"]`).click();
  await page.waitForFunction(()=>game.state==='director',null,{timeout:30000});
  await page.keyboard.press('h');await page.keyboard.press('Space');
  const s=await page.evaluate(()=>{
   const g=game,d=g.director,w=g.world;let meshes=0,maps=0,bad=0;
   w.root.traverseVisible(o=>{if(!o.isMesh)return;meshes++;const geo=o.geometry;
    if(!geo.attributes.position||!geo.attributes.position.array.every(Number.isFinite))bad++;
    for(const m of [o.material].flat())if(m.map){maps++;if(!m.map.image?.width||!m.map.image.height||!geo.attributes.uv?.array?.every(Number.isFinite))bad++;}
   });
   return {id:d.id,secs:d.track.seconds,paused:d.paused,hidden:d.panel.hidden,meshes,maps,bad,missing:[...(window.__matMiss||[])],cast:d.cast.length};
  });console.log(s);assert.equal(s.id,id);assert.ok(s.paused&&s.hidden&&s.meshes&&s.maps&&!s.bad&&!s.missing.length);
  await page.keyboard.press('r');
  if(id==='frost')assert.ok(await page.evaluate(()=>game.scene.fog.density<.019));
  const count=fps?s.secs*fps:13, issues=[],stats=[];
  for(let i=0;i<count;i++){
   const time=fps?i/fps:i*s.secs/(count-1);
   const a=await page.evaluate(({time,save})=>{
    const g=game,d=g.director,w=g.world;
    while(d.t<time-1e-6)d.update(Math.min(1/30,time-d.t));
    g.lightField.prepare(g);g.grade.uniforms.time.value=time;g.renderScene(1/30);
    const c=g.camera.position,gl=g.renderer.getContext(),blocked=w.solidAt(c.x,c.y,c.z,.06),aim=w.sun.target.position;
    const cast=d.cast.filter(a=>a.m.root.visible).map(a=>{const p=a.m.root.position;return [a.zone,!!w.solidAt(p.x,p.y+.85,p.z,.16),p.clone().setY(p.y+1).project(g.camera).toArray()]});
    const img=save?g.renderer.domElement.toDataURL('image/jpeg',.97):'';
    return {blocked,cast,alt:c.y,err:gl.getError(),aim:aim.toArray(),flash:d.fired,src:img};
   },{time,save:!!folder&&(!!fps||i%3===0)});
   if(a.err||a.blocked||a.cast.some(x=>x[1]))issues.push([i,a.err,a.blocked,a.cast.map((x,j)=>x[1]?j:null).filter(j=>j!==null)]);
   if(a.src)writeFileSync(join(folder,id+'-'+String(i).padStart(3,'0')+'.jpg'),Buffer.from(a.src.split(',')[1],'base64'));
   if(i===count-1)console.log(id,'shots',a.flash,'shadow target',a.aim,'issues',JSON.stringify(issues.slice(0,6)));
   stats.push([time,a.cast,a.flash,a.alt]);
  }
  if(folder)writeFileSync(join(folder,id+'.json'),JSON.stringify(stats));
  await page.keyboard.press('Escape');assert.ok(await page.evaluate(()=>game.state==='menu'&&!game.world&&!game.director&&!document.querySelector('[data-director-panel]')));
  assert.deepEqual(issues,[]);
  if(s.cast===16)assert.ok(stats.at(-1)[2]>0);
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
