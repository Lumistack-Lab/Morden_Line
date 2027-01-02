// Real compositor, movement controller, 3D sound and map switching. No profile or public port.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const save=mkdtempSync(join(tmpdir(),'mf-midnight-')),out=process.env.MF_ART_OUT;
const child=spawn(process.execPath,['server.mjs','0'],{cwd:new URL('../',import.meta.url),env:{...process.env,MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0',MF_SAVE_DIR:save},stdio:['ignore','pipe','inherit']});
let browser;
try {
  let log='',port;
  for await(const buf of child.stdout.iterator({destroyOnReturn:false})){
    log+=buf;port=log.match(/http:\/\/localhost:(\d+)/)?.[1];if(port)break;
  }
  assert.ok(port);
  browser=await chromium.launch({headless:true,channel:process.platform==='win32'?'msedge':undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];
  page.on('console',m=>{if(/GL_INVALID|GLSL|WebGL: INVALID/.test(m.text())||m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text());});
  page.on('pageerror',e=>errors.push(e.stack));
  await page.addInitScript(()=>localStorage.setItem('mf_settings',JSON.stringify({quality:'high',voice:false,volume:0,showFps:false,language:'zh'})));
  await page.goto('http://127.0.0.1:'+port);
  await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:80000});
  const start=await page.evaluate(async()=>{
    const g=game;g.renderer.setAnimationLoop(null);g.lock=()=>{};
    await g.startGame('mp',{mode:'dom',map:'midnight',allies:2,enemies:3,diff:2});
    const decoded=await g.audio.fieldReady;
    if(decoded!==24)throw Error('field samples decoded '+decoded);
    for(let i=0;i<45;i++)g.update(.04,g.snapshotInput());
    g.hud.announce('', '',0);
    return [g.bots.length,g.mode.flags.length,g.world.nav.count,g.world.land.trunks.length,g.world.land.brush.length,!!g.audio.loops.falls];
  });
  console.log('bots flags reachable trees shrubs sound',start);assert.equal(start[0],5);assert.equal(start[1],3);assert.ok(start[5]);
  const result=await page.evaluate(()=>{
    const g=game,p=g.player,w=g.world,dt=1/60;
    const walk=input=>p.update(dt,{mdx:0,mdy:0,streak:-1,...input});
    const failures=[];
    for(const l of w.links.filter(l=>l.type==='stairs')){
      const {a,b}=l;p.pos.copy(a);p.yaw=Math.atan2(a.x-b.x,a.z-b.z);p.vel.set(0,0,0);p.onGround=true;
      for(let i=0;i<310&&Math.hypot(b.x-p.pos.x,b.z-p.pos.z)>.16;i++)walk({fwd:true});
      if(p.pos.distanceTo(b)>.28)failures.push([a.toArray(),b.toArray(),p.pos.toArray()]);
    }
    for(const [x,z,yaw,n,label] of [[-45,32,Math.PI/2,680,'bridge'],[-47,58,Math.PI/2,860,'deep'],[13,102,Math.PI,400,'bog'],[12,-75,0,250,'hall'],[-46,-26,Math.PI/2,211,'falls']]){
      p.pos.set(x,w.groundHeight(x,z,45,.3),z);p.yaw=yaw;p.vel.set(0,0,0);p.onGround=true;let wet=0;
      for(let i=0;i<n;i++){walk({fwd:true,sprint:true});wet=Math.max(wet,p.waterDepth||0);}
      if(label==='bridge'&&p.pos.x>-83||label==='deep'&&(p.pos.x>-80||wet<.9||wet>1.05)||label==='bog'&&wet<.43||label==='hall'&&p.pos.z>-83||label==='falls'&&p.pos.x>-48)failures.push([label,p.pos.toArray(),wet]);
    }
    p.pos.set(5,39,-38);p.yaw=Math.PI;p.onGround=true;p.vel.set(0,0,0);p.hp=100;
    let opened=false;
    for(let i=0;i<820;i++){
      walk({fwd:true,jumpPressed:i===0||!opened&&!p.onGround&&p.pos.z>-35});
      if(p.chute)opened=true;
      if(opened&&p.onGround)break;
    }
    return {failures,opened,landed:p.onGround,hp:p.hp,at:p.pos.toArray()};
  });
  console.log('walk',JSON.stringify(result));
  const shots=[['falls',-46,-16,.75,.52],['gate',-110,55,0,.38],['temple',-110,-2,0,.43,19.2],['garden',0,-51,-.3,.21,39.09],['hall',12,-82,0,.2,39],['bridge',-42,32,1.57,.08],['library',-23,-101,.34,0,39],['gallery',12,-103,3.14,-.23,45],['stairs',-91.5,-4,0,.42,6],['floor',-110,7,0,-.38,6],['forest',20,48,0,0],['marsh',13,126,0,-.06],['plaza',78,6,-.55,.04],['cinema',20,48,0,0],['medium',20,48,0,0],['lite',20,48,0,0],['high',20,48,0,0]];
  const frames={};
  for(const shot of shots){
    const state=await page.evaluate(({shot,review})=>{
      const [id,x,z,yaw,pitch,alt]=shot,g=game,p=g.player,w=g.world;
      if(['lite','medium','high','cinema'].includes(id)){g.settings.quality=id;g.applyQuality();}
      p.pos.set(x,alt??w.land.sample(x,z),z);p.vel.set(0,0,0);p.onGround=true;p.eyeSmooth=p.pos.y+1.62;p.lastEyeBase=p.pos.y;p.pitch=pitch;p.yaw=yaw;
      p.updateCamera(.05);w.update(2,g.time,g.camera.position);
      const info=g.renderer.info;info.autoReset=false;info.reset();
      w.sun.shadow.needsUpdate=true;g._pendingFrameDt=.035;g.frame();info.autoReset=true;
      return {calls:info.render.calls,tri:info.render.triangles,ao:g.lightField.enabled,bloom:g.bloom.enabled,gl:g.renderer.getContext().getError(),fog:w.scene.fog.density,frame:review?g.canvas.toDataURL():null};
    },{shot,review:!!out});
    const {frame,...stats}=state;frames[shot[0]]=stats;console.log(shot[0],stats);
    if(frame)writeFileSync(join(out,shot[0]+'.png'),Buffer.from(frame.split(',')[1],'base64'),{flag:'wx'});
    assert.deepEqual(errors,[]);assert.equal(stats.gl,0);
  }
  await page.evaluate(()=>{
    const g=game;g.fireRadar.add({x:-9,z:45},g.time-.42,33,true);g.fireRadar.add({x:48,z:-15},g.time-.53,70);g.openTacMap();g.drawTacMap();
  });
  if(out)await page.screenshot({path:join(out,'tactical.png')});
  const clean=await page.evaluate(async()=>{
    const g=game;g.closeTacMap(false);g.exitToMenu();
    await g.startGame('mp',{mode:'tdm',map:'dune',diff:-1});g._pendingFrameDt=.035;g.frame();return [g.world.def.id,!!g.audio.loops.falls,g.renderer.getContext().getError()];
  });
  assert.deepEqual(clean,['dune',false,0]);assert.deepEqual(errors,[]);
  assert.ok(!frames.lite.ao&&!frames.lite.bloom&&frames.high.ao&&frames.high.bloom);
  assert.ok(frames.lite.tri<frames.high.tri&&frames.lite.calls<frames.high.calls);
  assert.deepEqual(result.failures,[]);assert.ok(result.opened&&result.landed&&result.hp===100&&result.at[1]<13);
}finally{await browser?.close();child.kill();rmSync(save,{recursive:true,force:true});}
