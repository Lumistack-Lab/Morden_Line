import { chromium } from '/home/jimmy-hahaha/Dev/third/Morden_Line_1/Morden_Lin_1e/node_modules/playwright/index.mjs';
const browser=await chromium.launch({headless:true,executablePath:'/home/jimmy-hahaha/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({locale:'en-US',viewport:{width:1280,height:800}});
const errs=[];page.on('pageerror',e=>errs.push('ERR '+e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200));});
await page.goto('http://127.0.0.1:8090/',{waitUntil:'load'});
await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:60000});
await page.waitForTimeout(800);
const collect=()=>page.evaluate(()=>{
  const skip='script,style,noscript,textarea,pre,code,[data-i18n-skip]';
  const CJK=/[\u3400-\u9fff\uf900-\ufaff]/;
  const out=new Set();
  const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);
  for(let n=walker.nextNode();n;n=walker.nextNode()){
    const el=n.parentElement;if(el&&el.closest(skip))continue;
    const s=n.nodeValue.trim();if(s&&CJK.test(s))out.add(s);
  }
  for(const name of ['placeholder','title','aria-label','alt','aria-description']){
    for(const el of document.querySelectorAll('['+name+']')){
      if(el.closest(skip))continue;const s=el.getAttribute(name);if(s&&CJK.test(s))out.add('@'+name+': '+s);
    }
  }
  return [...out];
});
const screens=[
 ['main', ()=>window.game.menu.showMain()],
 ['campaign', ()=>window.game.menu.showCampaign()],
 ['training', ()=>window.game.menu.showTraining()],
 ['lobby', ()=>window.game.menu.showLobby()],
 ['netLobby', ()=>window.game.menu.showNetLobby()],
 ['loadouts', ()=>window.game.menu.showLoadouts('main')],
 ['settings', ()=>window.game.menu.showSettings('main')],
 ['keybinds', ()=>window.game.menu.showKeybinds('main')],
 ['gunsmith', ()=>window.game.menu.showGunsmith(0,'primary')],
 ['locker', ()=>window.game.menu.pickWeapon(0,'primary')],
 ['picker-l', ()=>window.game.menu.pickSimple(0,'lethal')],
 ['picker-t', ()=>window.game.menu.pickSimple(0,'tactical')],
 ['gear', ()=>window.game.menu.pickGear(0,'helmet')],
 ['perks', ()=>window.game.menu.pickPerks(0)],
 ['streaks', ()=>window.game.menu.pickStreaks()],
 ['class-select', ()=>window.game.menu.showClassSelect(false)],
];
for(const [name,fn] of screens){
  try{await page.evaluate(fn);await page.waitForTimeout(250);}catch(e){console.log('screen error',name,e.message.slice(0,150));}
  const left=await collect();
  const allow=s=>/^(现代战线|中文|小米.*|[$]|—+|·+)$/.test(s);
  const bad=left.filter(s=>!allow(s));
  console.log('==',name,'CJK',bad.length);
  if(bad.length)console.log(bad.slice(0,25).map(s=>JSON.stringify(s.slice(0,100))).join('\n'));
}
console.log('PAGE ERRORS',errs.slice(0,5));
await browser.close();
