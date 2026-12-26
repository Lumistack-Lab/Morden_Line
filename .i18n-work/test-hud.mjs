import { chromium } from '/home/jimmy-hahaha/Dev/third/Morden_Line_1/Morden_Lin_1e/node_modules/playwright/index.mjs';
const browser=await chromium.launch({headless:true,executablePath:'/home/jimmy-hahaha/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({locale:'en-US',viewport:{width:1000,height:700}});
const errs=[];page.on('pageerror',e=>errs.push('ERR '+e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200));});
await page.goto('http://127.0.0.1:8090/',{waitUntil:'load'});
await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:60000});
const result=await page.evaluate(async()=>{
  const g=window.game;g.renderer.setAnimationLoop(null);
  await g.startGame('mp',{map:'neon',mode:'tdm',diff:-1,allies:0,enemies:0,timeLimit:721});
  g.paused=false;g.menu.hide();
  const step=(i={})=>g.update(1/60,{mdx:0,mdy:0,streak:-1,...i});
  for(let j=0;j<40;j++)step();
  await new Promise(r=>setTimeout(r,100));
  const CJK=/[\u3400-\u9fff\uf900-\ufaff]/;const skip='script,style,noscript,textarea,pre,code,[data-i18n-skip]';
  const bad=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let n=w.nextNode();n;n=w.nextNode()){const el=n.parentElement;if(el&&el.closest(skip))continue;const s=n.nodeValue.trim();if(s&&CJK.test(s))bad.push(s);}
  for(const name of ['placeholder','title','aria-label','alt','aria-description'])for(const el of document.querySelectorAll('['+name+']')){if(el.closest(skip))continue;const s=el.getAttribute(name);if(s&&CJK.test(s))bad.push('@'+name+': '+s);}
  return {bad:[...new Set(bad)].slice(0,40),hud:document.getElementById('hud').innerText.slice(0,1500),prompt:document.getElementById('prompt').innerText,weapon:document.getElementById('weaponName').innerText,equip:document.getElementById('equipRow').innerText};
});
console.log('bad',result.bad.length,result.bad);console.log('hud',JSON.stringify(result.hud.slice(0,900)));console.log('weapon',result.weapon,'equip',result.equip);console.log('errors',errs.slice(0,5));
await browser.close();
