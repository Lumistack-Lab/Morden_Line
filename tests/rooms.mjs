// Exercise two independent browser profiles and the bundled room relay, limited to loopback.
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer,createConnection} from 'node:net';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const dir=process.env.MF_TEST_GAME||fileURLToPath(new URL('../',import.meta.url));
const tmp=mkdtempSync(join(tmpdir(),'mf-rooms-')),children=[];
async function launch(id){
 const s=spawn(process.execPath,['server.mjs','0'],{cwd:dir,env:{...process.env,MF_SAVE_DIR:join(tmp,id),MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0'},stdio:['ignore','pipe','inherit']});
 children.push(s);let log='';for await(const chunk of s.stdout.iterator({destroyOnReturn:false})){
  log+=chunk;const hit=log.match(/http:\/\/localhost:(\d+)/);if(hit)return Number(hit[1]);
 }throw Error('no local server');
}
let browser,relay;try {
 const [port,local]=await Promise.all([launch('host'),launch('guest')]);
 relay=createServer(client=>{const peer=createConnection(port,'127.0.0.1');peer.on('error',()=>client.destroy());client.on('error',()=>peer.destroy());client.pipe(peer).pipe(client);});
 relay.listen(0,'127.0.0.1');await once(relay,'listening');const endpoint='127.0.0.1:'+relay.address().port;
 browser=await chromium.launch({headless:true,...process.platform==='win32'?{channel:'msedge'}:{},args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const errors=[];
 async function make(name){
  const page=await browser.newPage({viewport:{width:640,height:440}});
  page.on('pageerror',e=>errors.push(name+':'+e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,240));});
  await page.addInitScript(()=>localStorage.setItem('mf_settings',JSON.stringify({quality:'lite',voice:false,renderScale:.5})));
  await page.goto('http://127.0.0.1:'+(name==='Bravo'?local:port)+'/');await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:50000});
  await page.evaluate(async n=>{game.renderer.setAnimationLoop(null);game.net.setName(n);if(n==='Alpha')await game.net.connect();},name);
  if(name==='Bravo'){
   await page.evaluate(()=>game.menu.showNetLobby());
   await page.locator(`#lanList [data-port="${port}"]`).click({timeout:8500});
   await page.waitForFunction(p=>game.net.ws?.url===`ws://127.0.0.1:${p}/ws`&&game.net.cid>0,port,{timeout:7000});
   await page.fill('#netRoomAddress','127.0.0.1:６５５３６');await page.click('#netRoomConnect');
   assert.match(await page.locator('#netRoomAddrMsg').textContent(),/PORT_RANGE/);
   await page.fill('#netRoomAddress','http://'+endpoint+'/');await page.click('#netRoomConnect');
   await page.waitForFunction(addr=>game.net.ws?.url==='ws://'+addr+'/ws',endpoint);
   assert.equal(new URL(page.url()).port,String(local));
   await page.fill('#netRoomAddress','');await page.click('#netRoomConnect');
   await page.waitForFunction(()=>game.net.cid>0&&!game.net.address);
   await page.fill('#netRoomAddress','tcp://'+endpoint.replace(':','：'));await page.press('#netRoomAddress','Enter');
   await page.waitForFunction(addr=>game.net.cid>0&&game.net.ws?.url==='ws://'+addr+'/ws',endpoint);
   await page.waitForFunction(addr=>document.querySelector('.lobby .hdr')?.textContent.includes(addr),endpoint,{timeout:5000});
  }
  await page.waitForFunction(()=>game.net.cid>0);return page;
 }
 const host=await make('Alpha'),guest=await make('Bravo');
 const create=()=>host.evaluate(async map=>{const room=new Promise(resolve=>{const off=game.net.on('lobby',r=>{off();resolve(r.id);});});game.net.create('Private check',{mode:'ffa',map,timeLimit:789,ai:1,diff:1});return room;},process.env.MF_ROOM_MAP||'yard');
 const first=await create();
 await guest.locator(`.netroom[data-id="${first}"] button`).click({timeout:10000});await host.waitForFunction(()=>game.net.room?.players.length===2);
 // Wait for the guest to actually enter; its initial lobby must not satisfy the exit check.
 await guest.waitForFunction(id=>game.net.room?.id===id&&!game.net.isHost&&game.menu.screen==='netRoom',first,{timeout:6000});
 await host.evaluate(()=>game.net.leave());
 await guest.waitForFunction(()=>!game.net.room&&!game.net.isHost&&game.menu.screen==='netLobby');
 const id=await create();
 await guest.fill('#netRoomAddress',endpoint+'#'+id);await guest.press('#netRoomAddress','Enter');
 try{
   await guest.waitForFunction(id=>game.net.room?.id===id&&!game.net.isHost,id,{timeout:6000});
   await host.waitForFunction(id=>game.net.room?.id===id&&game.net.room.players.length===2&&game.net.isHost,id,{timeout:6000});
 }catch(e){
   for(const peer of [host,guest])console.error('room state',await peer.evaluate(()=>({
     screen:game.menu.screen,room:game.net.room?.id,host:game.net.isHost,leaving:game.net.leaving,
     joining:game.net.entering?.id,state:game.net.state,info:document.querySelector('#netRoomAddrMsg')?.textContent,
   })));
   console.error(errors);throw e;
 }
 for(const peer of [host,guest])assert.equal(await peer.evaluate(async()=>{
   const {menu,net,profile}=game,room=net.room.id,ci=profile.selClass||0,c=profile.classes[ci];
   menu.loadoutFrom='netRoom';menu.showGunsmith(ci,'primary');
   const button=document.querySelector('[data-range]');if(!button||button.disabled)return false;
   await menu.tryGunAtRange({ci,which:'primary',id:c.primary,att:c.patt,camo:c.pcamo,from:'netRoom'});
   if(game.mode?.kind!=='training'||net.room?.id!==room)return false;
   if(net.isHost)game.exitToMenu();
   return net.room?.id===room;
 }),true);
 await host.evaluate(async()=>{const {buildNetCfg}=await import('./js/netmatch.js');game.net.start(buildNetCfg(game.net.room,game.net.room.cfg));});
 await host.waitForFunction(()=>game.state==='play');
 await guest.waitForFunction(()=>game.state==='play'&&game.mode?.isNet);
 const duo=[host,guest];
 await host.evaluate(()=>{for(const x of [3,7])game.mode.netPing(game.player.pos.clone().setX(x),'enemy','回声',true);});
 for(const peer of duo)await peer.waitForFunction(()=>{const echoes=game.pings.filter(p=>p.echo);return echoes.length===1&&echoes[0].pos.x===7;},null,{timeout:8000});
 if(process.env.MF_ROOM_MAP==='neon')for(const peer of duo){
   const state=await peer.evaluate(()=>[game.world.def.id,game.world.towers.length,game.mode.stations.items.length]);
   assert.deepEqual(state,['neon',103,0]);console.log('room layout',state);
 }
 for(const page of duo)await page.evaluate(()=>{const g=game;g.paused=false;g.menu.hide();g.ticks=0;g.signals=0;g.net.on('p',()=>g.signals++);
  if(g.net.isHost){const b=g.mode.aiBots[0].bot,run=b.update.bind(b);b.update=dt=>{g.ticks++;run(dt);};}
 });
 if(process.env.MF_ROOM_MAP==='neon'){
   const result=await host.evaluate(async()=>{
     const g=game,p=g.player,lift=g.world.elevators[0];
     const {startRide,advanceRide,nearLink}=await import('./js/traversal.js');
     const pos=p.pos.clone();p.pos.copy(lift.stops[0]);startRide(p,nearLink(g.world,p.pos));
     for(let i=0;i<150;i++)advanceRide(p,1/60,{});
     g.mode.sendState();return {y:lift.car.position.y,pos:pos.toArray()};
   });
   assert.ok(result.y>20);
   await guest.waitForFunction(y=>Math.abs(game.world.elevators[0].car.position.y-y)<.1,result.y,{timeout:4500});
   const floor=await host.evaluate(async xyz=>{
     const g=game,p=g.player,{advanceRide}=await import('./js/traversal.js');
     for(let i=0;i<300&&p.ride;i++)advanceRide(p,1/60,{interactPressed:true});
     const y=p.pos.y;p.pos.set(...xyz);g.mode.sendState();return y;
   },result.pos);
   await guest.waitForFunction(y=>Math.abs(game.world.elevators[0].car.position.y-y)<.1,floor,{timeout:4500});
   console.log('shared lift',result.y,floor);
 }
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
 if(process.env.MF_ROOM_MAP==='midnight'){
   const layout=await Promise.all(duo.map(p=>p.evaluate(()=>[game.world.def.id,game.world.nav.count,game.world.land.brush.length,game.world.links.length])));
   assert.deepEqual(layout[0],layout[1]);assert.equal(layout[0][0],'midnight');
   const strike=await host.evaluate(async()=>{
     const {footfall}=await import('./js/footfall.js');
     const p=game.player,before=p.pos.toArray();p.pos.set(13,game.world.land.sample(13,118),118);
     p.crouchT=0;footfall(game,p,7,true);game.mode.sendState();game.mode.sendState();p.pos.fromArray(before);
     return [game.net.cid,p.footToken];
   });
   await guest.waitForFunction(([cid,token])=>game.mode.players.get(cid)?.footToken===token,strike,{timeout:6000});
   assert.equal(await guest.evaluate(()=>game.fireRadar.waves(game.time).filter(p=>Math.abs(p.x-13)<5&&Math.abs(p.z-118)<5).length),0);
   console.log('shared terrain and audio-only wading',layout[0]);
 }
 const serial=await host.evaluate(()=>{game.player.ws.setBlade('k45');game.player.ws.drawBlade();game.mode.sendState();return game.net.cid;});
 await guest.waitForFunction(id=>game.mode.players.get(id)?.bladeId==='k45',serial,{timeout:6000});
 await host.evaluate(()=>{game.player.ws.switchTo(0);game.mode.sendState()});
 await guest.waitForFunction(id=>game.mode.players.get(id)?.model.gun.visible && !game.mode.players.get(id)?.bladeId,serial,{timeout:6000});
 console.log('remote draw and stow matched');
 // A synthetic host-only outfit. No local asset or player profile is required.
 const bytes=await host.evaluate(async()=>{
   const {operators}=await import('./js/operators.js');operators.push(['fixture','Demo','', '#40e070']);
   globalThis.localOutfits={flags:{fixture:{}},dress(p,c){p.costume=c;},settleSuit(){}};
   const p=game.player;p.loadout.gear={model:'fixture',tint:'#40e070'};game.mode.sendState();
   return game.mode.look?.surface?.length;
 });
 assert.ok(bytes>100&&bytes<=60000,`visitor length ${bytes}`);
 await guest.waitForFunction(id=>{
   const p=game.mode.players.get(id);return p?.lookReady&&p.model.neck.children.some(o=>o.material?.vertexColors&&o.geometry.attributes.color);
 },serial,{timeout:8000});
 await host.evaluate(()=>{game.player.loadout.gear={model:'guard',tint:'#467755'};game.mode.sendState();});
 await guest.waitForFunction(id=>{const p=game.mode.players.get(id);return !p.lookRev&&p.model.costume?.id==='guard';},serial,{timeout:6000});
 console.log('visitor surface and public outfit restored',bytes);
 // Compete for the final slot over the real relay. Neither side can double-spend.
 for(const page of duo)await page.evaluate(()=>{
   game.player.stats.score=50000;
   game.callLimit=id=>game.mode.useStreak(game.mode.streakDefs.findIndex(d=>d.id===id),game.player.pos.clone().set(20,0,20));
 });
 for(const [kind,limit,price] of [['uav',3,600],['comet',2,5000],['wp',3,1800]]){
   const wallet=()=>Promise.all(duo.map(p=>p.evaluate(id=>({
     spent:game.mode.spent,uses:game.mode.supportUses[id]||0
   }),kind)));
   const before=await wallet();
   assert.deepEqual(before.map(s=>s.uses),[0,0]);
   assert.equal(await guest.evaluate(k=>game.callLimit(k),kind),true);
   await guest.waitForFunction(()=>!game.mode.supportRequest,null,{timeout:5000});
   assert.deepEqual(await wallet(),[before[0],{uses:1,spent:before[1].spent+price}]);
   for(let i=1;i<limit-1;i++)assert.ok(await host.evaluate(k=>game.callLimit(k),kind));
   await Promise.all(duo.map(p=>p.evaluate(k=>game.callLimit(k),kind)));
   for(const p of duo)await p.waitForFunction(k=>!game.mode.supportRequest&&game.mode.supportFull(k),kind,{timeout:5000});
   const after=await wallet();
   assert.equal(after[0].uses+after[1].uses,limit);
   // Since 1.8.2 the cap is shared but each pilot pays their own +25% ladder.
   // Either peer may win the race, so check each debit against its own successes.
   for(const [i,{spent,uses}] of after.entries()){
     let cost=0;
     for(let use=0;use<uses;use++)cost+=price*(1+use*.25);
     assert.equal(spent-before[i].spent,cost,kind+' peer '+i);
   }
   for(const p of duo)assert.equal(await p.evaluate(k=>game.callLimit(k),kind),false);
   assert.deepEqual(await wallet(),after,'rejected support was charged');
   console.log(kind,'shared cap',limit,'wallets',after);
 }
 await guest.evaluate(async()=>{const c=game.net.comms;await c.enable();window.testMic=c.stream.getAudioTracks()[0];game.net.send({t:'returnRoom'});});
 await guest.waitForFunction(()=>game.state==='menu'&&game.menu.screen==='netRoom');
 await host.waitForFunction(()=>game.mode?.players.size===0&&game.net.room.players.some(p=>p.waiting));
 await guest.keyboard.press('Enter');await guest.fill('#comms input','round exit');await guest.keyboard.press('Enter');
 await host.waitForFunction(()=>game.net.comms.log.textContent.includes('round exit'));
 await host.evaluate(()=>game.net.send({t:'returnRoom'}));
 for(const p of duo)await p.waitForFunction(()=>game.state==='menu'&&!game.net.room.playing);
 assert.ok(await guest.evaluate(()=>testMic.readyState==='live'&&game.net.comms.stream.getAudioTracks()[0]===testMic));
 await host.evaluate(async()=>{const {buildNetCfg}=await import('./js/netmatch.js');game.net.start(buildNetCfg(game.net.room,game.net.room.cfg));});
 for(const p of duo)await p.waitForFunction(()=>game.state==='play'&&document.querySelectorAll('#comms').length===1);
 console.log('Room chat and microphone survived return and restart');
 // Closing the host browser during a round must not promote the surviving mirror.
 await guest.waitForFunction(()=>game.mode.players.has(game.mode.botCfg[0].c));
 await host.close();
 await guest.waitForFunction(()=>game.state==='menu'&&game.menu.screen==='netLobby'&&!game.net.room);
 assert.deepEqual(await guest.evaluate(()=>[game.net.isHost,game.mode,game.bots.length,game.net.state]),[false,null,0,'on']);
 assert.ok(await guest.evaluate(()=>testMic.readyState==='ended'&&!document.querySelector('#comms')));
 console.log('Host left: lobby and live match dissolved');
 assert.deepEqual(errors,[]);
} finally {await browser?.close();relay?.close();for(const s of children)s.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:3});}
