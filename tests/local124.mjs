import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=fs.mkdtempSync(path.join(process.env.MF_TEST_ROOT||os.tmpdir(),'mf-save-'));
const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{}),args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
let server;
async function open(seed){
 server=spawn(process.execPath,['server.mjs','0'],{cwd:process.env.MF_TEST_GAME||process.cwd(),env:{...process.env,MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0',MF_SAVE_DIR:dir}});
 let log='';for await(const chunk of server.stdout.iterator({destroyOnReturn:false})){log+=chunk;if(/localhost:(\d+)/.test(log))break;}
 const url='http://127.0.0.1:'+log.match(/localhost:(\d+)/)[1];
 const p=await browser.newPage({viewport:{width:1080,height:720}});p.setDefaultTimeout(6000);
 p.on('pageerror',e=>console.error(e.message));
 if(seed)await p.addInitScript(()=>{
  localStorage.mf_profile=JSON.stringify({xp:17325,classes:[{name:'测试配装',primary:'awp',patt:{},blade:'k23'}]});
  localStorage.mf_settings=JSON.stringify({quality:'lite',sens:1.27,voice:false});
 });
 await p.goto(url);await p.waitForFunction(()=>window.game?.state==='menu',null,{timeout:46000});return p;
}
try{
 const p=await open(true);await p.evaluate(()=>game.menu.showSettings('main'));
 await p.click('[data-a=fullscreen]');await p.waitForFunction(()=>!!document.fullscreenElement);
 await p.waitForTimeout(300);console.log(await p.textContent('[data-full-note]'));
 await p.keyboard.press('Escape');assert.deepEqual(await p.evaluate(()=>[game.menu.screen,!!document.fullscreenElement]),['main',true]);
 await p.evaluate(()=>game.menu.showSettings('main'));await p.click('[data-a=fullscreen]');
 await p.evaluate(()=>game.menu.showLoadouts('main'));await p.click('[data-a=shareKit]');await p.click('[data-export]');
 const code=await p.inputValue('.picker textarea');assert.ok(code.startsWith('MF1-'));
 await p.keyboard.press('Escape');await p.click('.cls[data-i="1"]');await p.click('[data-a=shareKit]');await p.fill('.picker textarea',code);await p.click('[data-import]');
 await p.evaluate(async()=>{game.settings.sens=1.38;game.saveSettings();await (await import('/js/storage.js')).store.flush()});
 const file=path.join(dir,'player.json');assert.equal(JSON.parse(JSON.parse(fs.readFileSync(file)).data.mf_profile).classes[1].primary,'awp');
 assert.ok(fs.existsSync(file+'.bak'));await p.close();server.kill();
 const next=await open(false);assert.deepEqual(await next.evaluate(()=>[game.profile.xp,game.profile.classes[1].blade,game.profile.classes[1].primary,game.settings.sens]),[17325,'k23','awp',1.38]);
 console.log('OK: Esc, import/export, migration, disk backup, restart on another port and browser context');
}finally{server?.kill();await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
