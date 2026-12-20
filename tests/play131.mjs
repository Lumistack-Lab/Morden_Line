// Smoke-test the extracted release via its real HTTP listener, not a route mock.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const url=process.env.MF_TEST_URL;
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/);
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const errors=[];
 for(const [locale,width,height,plans] of [
   ['en-US',1280,720,[['training','range'],['mp','yard','ffa'],['mp','frost','dom']]],
   ['zh-CN',800,600,[['campaign','kaldash'],['mp','dune','tdm'],['mp','neon','ffa'],['mp','airfield','tdm']]]
 ]){
  const page=await browser.newPage({locale,viewport:{width,height}});
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{if(m.type()==='error'&&/Shader Error|WebGL: INVALID|Uncaught/.test(m.text()))errors.push(m.text().slice(0,150))});
  await page.route('**/*',r=>{if(r.request().url().startsWith(url))return r.continue();errors.push('external request');return r.abort()});
  if(locale==='zh-CN')await page.addInitScript(()=>localStorage.mf_settings=JSON.stringify({quality:'lite',language:'zh',voice:false}));
  await page.goto(url);await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:60000});
  console.log(locale,width,height,await page.evaluate(()=>[document.title,game.settings.quality,game.settings.language]));
  assert.equal(await page.evaluate(()=>game.settings.language),locale.substring(0,2));
  await page.evaluate(()=>game.renderer.setAnimationLoop(null));
  for(const plan of plans){
   const result=await page.evaluate(async([kind,map,mode])=>{
    const g=game;await g.startGame(kind,{map,mode,diff:1,timeLimit:5,allies:1,enemies:2,speed:1});
    g.paused=false;g.menu.hide();
    for(let i=0;i<20;i++)g.update(1/60,{mdx:0,mdy:0,streak:-1});
    g._pendingFrameDt=.05;g.frame();
    const info=[g.state,g.world.def.id,g.time,g.entities.length,g.renderer.getContext().getError()];
    g.exitToMenu();return [...info,g.state];
   },plan);console.log(plan,result);assert.equal(result[0],'play');assert.equal(result[1],plan[1]);assert.ok(result[2]>0&&result[3]>0);assert.equal(result[4],0);assert.equal(result[5],'menu');
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);console.log('OK: startup, maps and menu return');
}finally{await browser.close()}
