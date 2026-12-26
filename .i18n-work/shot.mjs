import { chromium } from '/home/jimmy-hahaha/Dev/third/Morden_Line_1/Morden_Lin_1e/node_modules/playwright/index.mjs';
const browser=await chromium.launch({headless:true,executablePath:'/home/jimmy-hahaha/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
for(const [name,locale,seed] of [['en','en-US',null],['zh','zh-CN',null]]){
 const page=await browser.newPage({locale,viewport:{width:1280,height:800}});
 await page.goto('http://127.0.0.1:8090/',{waitUntil:'load'});
 await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:60000});
 await page.waitForTimeout(1200);
 console.log(name,await page.evaluate(()=>({lang:document.documentElement.lang,title:document.title,menu:document.querySelector('.menu-title')?.textContent,menuSub:document.querySelector('.menu-sub')?.textContent,l1:document.querySelector('.logo .l1')?.textContent,body:document.body.innerText.slice(0,120)})));
 await page.screenshot({path:'.i18n-work/menu-'+name+'.png'});
 await page.close();
}
await browser.close();
