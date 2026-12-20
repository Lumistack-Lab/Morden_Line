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
 await page.addInitScript(()=>localStorage.mf_settings=JSON.stringify({quality:'lite',language:'zh',voice:false}));
 await page.goto('http://127.0.0.1:'+port+(process.env.MF_STREET?'/#street':''));await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:45000});
 const save=async(label,trigger)=>{
  const got=page.waitForEvent('download',{timeout:35000});await trigger();const dl=await got;
  console.log(label,dl.suggestedFilename());assert.match(dl.suggestedFilename(),/\.webm$/);
  if(process.env.MF_SHOTS)await dl.saveAs(join(process.env.MF_SHOTS,label+'.webm'));
 };
 const ui=page.locator('[data-capture]');
 await page.locator('[data-a=mp]').click();assert.equal(await ui.count(),1,'capture selector');assert.equal(await ui.inputValue(),'off');
 await ui.selectOption('dual');await page.locator('[data-map=yard]').click();
 await page.locator('[data-k=allies]').fill('1');await page.locator('[data-k=enemies]').fill('2');
 await page.locator('[data-a=go]').click();await page.waitForFunction(()=>game.state==='play');
 await page.evaluate(()=>{if(game.paused)game.pause(false)});
 await page.waitForFunction(()=>game.take?.frames>=3,null,{timeout:25000});
 await page.keyboard.down('w');await page.mouse.down();await page.waitForTimeout(1900);await page.mouse.up();await page.keyboard.up('w');
 console.log('live',await page.evaluate(()=>[game.take.frames,game.take.stream.getTracks().map(t=>t.kind),game.player.thirdPerson,game.player.avatar?.root.visible,game.renderer.getContext().getError()]));
 assert.ok(await page.evaluate(()=>!game.player.thirdPerson&&!game.player.avatar?.root.visible&&!game.renderer.getContext().getError()));
 await page.evaluate(()=>game.pause(true));await page.waitForTimeout(250);
 assert.equal(await page.evaluate(()=>game.take.rec.state),'paused');
 await save('dual',()=>page.locator('[data-stop-take]').click());
 await page.evaluate(()=>game.exitToMenu());
 await page.locator('[data-a=mp]').click();await ui.selectOption('track');await page.locator('[data-map=neon]').click();await page.locator('[data-a=go]').click();
 await page.waitForFunction(()=>game.state==='play');await page.evaluate(()=>{if(game.paused)game.pause(false)});
 await page.waitForFunction(()=>game.take?.frames>=24);await save('track',()=>page.evaluate(()=>game.exitToMenu()));
 await page.locator('[data-a=director]').click();
 assert.equal(await ui.inputValue(),'off');await ui.selectOption('pov');
 await save('director',()=>page.locator('[data-track=yard]').click());
 await page.keyboard.press('Escape');assert.ok(await page.evaluate(()=>!game.take&&!game.world));
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
