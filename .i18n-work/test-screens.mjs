import { chromium } from '/home/jimmy-hahaha/Dev/third/Morden_Line_1/Morden_Lin_1e/node_modules/playwright/index.mjs';
const browser=await chromium.launch({headless:true,executablePath:'/home/jimmy-hahaha/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({locale:'en-US',viewport:{width:1280,height:800}});
const errs=[];page.on('pageerror',e=>errs.push('ERR '+e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200));});
await page.goto('http://127.0.0.1:8090/',{waitUntil:'load'});
await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:60000});
const collect=()=>page.evaluate(()=>{
  const skip='script,style,noscript,textarea,pre,code,[data-i18n-skip]';const CJK=/[\u3400-\u9fff\uf900-\ufaff]/;const out=new Set();
  const w=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);for(let n=w.nextNode();n;n=w.nextNode()){const el=n.parentElement;if(el&&el.closest(skip))continue;const s=n.nodeValue.trim();if(s&&CJK.test(s))out.add(s);}
  for(const name of ['placeholder','title','aria-label','alt','aria-description'])for(const el of document.querySelectorAll('['+name+']')){if(el.closest(skip))continue;const s=el.getAttribute(name);if(s&&CJK.test(s))out.add('@'+name+': '+s);}
  return [...out];
});
await page.evaluate(async()=>{const g=window.game;g.renderer.setAnimationLoop(null);await g.startGame('mp',{map:'neon',mode:'tdm',diff:-1,allies:0,enemies:0,timeLimit:721});g.paused=false;g.menu.hide();});
await page.waitForTimeout(500);
console.log('ingame', (await collect()).filter(s=>s!=='现代战线'));
const screens=[
 ['pause-hide', ()=>{window.game.menu.showPause();}],
 ['settings-pause', ()=>{window.game.menu.showSettings('pause');}],
 ['class-select', ()=>{window.game.menu.showClassSelect(true);}],
 ['results', ()=>{window.game.menu.showResults({win:'win',title:'胜利',sub:'团队死斗 · 霓虹都市',stats:[['得分',100],['击杀',5],['死亡',2],['经验值',300]],board:'<div>table</div>',again(){}});}],
]):
  try{await page.evaluate(fn);await page.waitForTimeout(350);}catch(e){console.log('screen error',name,e.message.slice(0,120));}
  console.log('==',name, (await collect()).filter(s=>s!=='现代战线'));
// orders via pause
await page.evaluate(()=>window.game.menu.showPause());
await page.locator('[data-a=commands]').click();await page.waitForTimeout(400);
console.log('== orders',(await collect()).filter(s=>s!=='现代战线'));
// AI confirm dialog
await page.evaluate(()=>window.game.menu.showMain());
const p=page.evaluate(()=>window.game.menu.confirmAi(31,'开始'));
await page.waitForTimeout(400);
console.log('== ai-dialog',(await collect()).filter(s=>s!=='现代战线'));
const cancel=page.locator('#aiLimit [data-cancel]');if(await cancel.count())await cancel.click();
await p.catch(()=>{});
// share kit picker
await page.evaluate(()=>window.game.menu.showLoadouts('main'));
await page.waitForTimeout(200);
await page.locator('[data-a=shareKit]').click();await page.waitForTimeout(300);
console.log('== share-kit',(await collect()).filter(s=>s!=='现代战线'));
console.log('errors',errs.slice(0,5));
await browser.close();
