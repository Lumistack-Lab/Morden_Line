import { chromium } from '/home/jimmy-hahaha/Dev/third/Morden_Line_1/Morden_Lin_1e/node_modules/playwright/index.mjs';
const browser=await chromium.launch({headless:true,executablePath:'/home/jimmy-hahaha/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
for(const [label,locale,seed] of [['fresh-en','en-US',false],['legacy-en-browser','en-US',true],['fresh-zh','zh-CN',false]]){
  const page=await browser.newPage({locale,viewport:{width:1000,height:700}});
  if(seed)await page.addInitScript(()=>localStorage.setItem('mf_settings',JSON.stringify({quality:'lite',voice:false})));
  await page.goto('http://127.0.0.1:8090/',{waitUntil:'load'});
  await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:60000});
  console.log(label,await page.evaluate(()=>[game.settings.language,document.documentElement.lang,game.menu.screen]));
  await page.close();
}
await browser.close();
