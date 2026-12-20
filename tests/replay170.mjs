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
 assert.equal(await ui.locator('option[value=replay]').count(),1,'replay option');
 await ui.selectOption('replay');await page.locator('[data-map=yard]').click();
 await page.locator('[data-k=allies]').fill('1');await page.locator('[data-k=enemies]').fill('2');await page.locator('[data-a=go]').click();await page.waitForFunction(()=>game.state==='play');
 await page.evaluate(()=>{if(game.paused)game.pause(false)});await page.keyboard.down('w');await page.mouse.down();await page.waitForTimeout(3000);await page.mouse.up();await page.keyboard.up('w');
 console.log(await page.evaluate(()=>[game.tape.frames.length,game.tape.events.length,!!game.take]));assert.ok(await page.evaluate(()=>!game.take&&game.tape.frames.length>5&&game.tape.events.length));
 await page.evaluate(()=>{const b=game.bots.find(b=>b.alive);if(b)b.die({attacker:game.player,weapon:'ak',dir:{x:1,z:0}})});await page.waitForTimeout(550);
 assert.ok(await page.evaluate(()=>game.tape.frames.some(f=>f[1].some(a=>a[14]>=0))),'fall missing');
 const down=page.waitForEvent('download');await page.evaluate(()=>game.exitToMenu());const dl=await down;const file=join(process.env.MF_SHOTS||tmp,'test.mfr');await dl.saveAs(file);
 await page.reload();await page.waitForFunction(()=>window.game?.state==='menu');await page.locator('[data-replays]').click();await page.locator('[data-import-tape]').setInputFiles(file);await page.waitForFunction(()=>game.director?.tape);await page.keyboard.press('Space');
 await page.locator('[data-angle]').selectOption('yard');await page.locator('[data-speed]').selectOption('0.5');await page.locator('[data-seek]').evaluate(el=>{el.value=.6;el.dispatchEvent(new Event('input'))});
 assert.ok(await page.evaluate(()=>!game.effects.tracers.length&&game.director.paused&&Math.abs(game.director.t-.6)<.02&&!game.mode&&!game.entities.length));await page.locator('[data-angle]').selectOption('follow');
 await save('replay',()=>page.locator('[data-export-tape]').click());console.log(await page.evaluate(()=>[game.director.cast.size,game.renderer.getContext().getError()]));await page.keyboard.press('Escape');assert.ok(await page.evaluate(()=>!game.world&&!game.take&&!game.director));assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
