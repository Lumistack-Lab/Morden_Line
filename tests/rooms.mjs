// Exercise two independent browser profiles and the bundled room relay, limited to loopback.
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('../',import.meta.url));
const free=createServer();free.listen(0,'127.0.0.1');await once(free,'listening');const port=free.address().port;free.close();await once(free,'close');
const server=spawn(process.execPath,['server.mjs',String(port)],{cwd:dir,env:{...process.env,MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0'},stdio:['ignore','pipe','inherit']});
let browser;try {
 await once(server.stdout,'data');
 browser=await chromium.launch({headless:true,...process.platform==='win32'?{channel:'msedge'}:{},args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const errors=[];
 async function make(name){
  const page=await browser.newPage({viewport:{width:640,height:440}});
  page.on('pageerror',e=>errors.push(name+':'+e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,240));});
  await page.addInitScript(()=>localStorage.setItem('mf_settings',JSON.stringify({quality:'lite',voice:false,renderScale:.5})));
  await page.goto('http://127.0.0.1:'+port+'/');await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:50000});
  await page.evaluate(async n=>{game.renderer.setAnimationLoop(null);game.net.setName(n);await game.net.connect();},name);
  await page.waitForFunction(()=>game.net.cid>0);return page;
 }
 const host=await make('Alpha'),guest=await make('Bravo');
 const id=await host.evaluate(async()=>{const room=new Promise(resolve=>game.net.on('lobby',r=>resolve(r.id)));game.net.create('Private check',{mode:'ffa',map:'yard',timeLimit:789,ai:1,diff:1});return room;});
 await guest.evaluate(id=>game.net.join(id),id);await host.waitForFunction(()=>game.net.room?.players.length===2);
 await host.evaluate(async()=>{const {buildNetCfg}=await import('./js/netmatch.js');const cfg=buildNetCfg(game.net.room,game.net.room.cfg);game.net.start(cfg);await game.startGame('net',cfg);});
 await guest.waitForFunction(()=>game.state==='play');
 const duo=[host,guest];
 for(const page of duo)await page.evaluate(()=>{const g=game;g.paused=false;g.menu.hide();g.ticks=0;g.signals=0;g.net.on('p',()=>g.signals++);
  if(g.net.isHost){const b=g.mode.aiBots[0].bot,run=b.update.bind(b);b.update=dt=>{g.ticks++;run(dt);};}
 });
 for(const pausedPage of duo){
  const result=await Promise.all(duo.map(page=>page.evaluate(paused=>{
    const g=game;g.paused=false;g.menu.hide();if(paused)g.pause(true);
    g.input.keys.KeyW=true;const start=g.player.pos.clone(),ticks=g.ticks,time=g.mode.timeLeft;
    for(let i=0;i<6;i++){g._pendingFrameDt=.05;g.frame();}
    return {host:g.net.isHost,paused:g.paused,dt:time-g.mode.timeLeft,walk:g.player.pos.distanceTo(start),ticks:g.ticks-ticks,mins:time/60};
  },page===pausedPage)));
  console.log('pause',result);
  assert.ok(result.every(r=>r.dt>.2 && r.mins>780));assert.ok(result[0].ticks>=6);assert.equal(result[pausedPage===host?0:1].walk,0);assert.ok(result[pausedPage===host?1:0].dt>0);
 }
 for(const page of duo){await page.waitForFunction(()=>game.signals>0);console.log('state packets',await page.evaluate(()=>game.signals));}
 const serial=await host.evaluate(()=>{game.player.ws.setBlade('k45');game.player.ws.drawBlade();game.mode.sendState();return game.net.cid;});
 await guest.waitForFunction(id=>game.mode.players.get(id)?.bladeId==='k45',serial,{timeout:6000});
 await host.evaluate(()=>{game.player.ws.switchTo(0);game.mode.sendState()});
 await guest.waitForFunction(id=>game.mode.players.get(id)?.model.gun.visible && !game.mode.players.get(id)?.bladeId,serial,{timeout:6000});
 console.log('remote draw and stow matched');
 assert.deepEqual(errors,[]);
} finally {await browser?.close();server.kill();}
