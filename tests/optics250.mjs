// One real compositor, deterministic inputs, no personal profile or network peers.
// Optional: set MF_ART_OUT to an empty directory to keep the three review images.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const save=mkdtempSync(join(tmpdir(),'mf-optics-'));
const child=spawn(process.execPath,['server.mjs','0'],{cwd:new URL('../',import.meta.url),
  env:{...process.env,MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0',MF_SAVE_DIR:save},stdio:['ignore','pipe','inherit']});
let browser;
try {
  let log='',port;
  for await(const buf of child.stdout.iterator({destroyOnReturn:false})){
    log+=buf;port=log.match(/http:\/\/localhost:(\d+)/)?.[1];if(port)break;
  }
  assert.ok(port);
  browser=await chromium.launch({headless:true,channel:process.platform==='win32'?'msedge':undefined,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];
  page.on('console',m=>{if(/GL_INVALID|GLSL|WebGL: INVALID/.test(m.text())||m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text());});
  page.on('pageerror',e=>errors.push(e.stack));
  await page.addInitScript(()=>localStorage.setItem('mf_settings',JSON.stringify({quality:'high',voice:false,volume:0,showFps:false,language:'zh'})));
  await page.goto('http://127.0.0.1:'+port);
  await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:80000});
  await page.evaluate(async()=>{
    const g=game;g.renderer.setAnimationLoop(null);g.lock=()=>{};
    Object.assign(g.profile.classes[g.profile.selClass||0],{primary:'awp',patt:{},pcamo:'none'});
    await g.startGame('training',{map:'range'});
    // Advance deployment without wasting GPU work on unobserved frames.
    for(let i=0;i<18;i++)g.update(.05,g.snapshotInput());
    g.hud.announce('', '',0);g.player.yaw=.025;
  });
  for(const phase of ['hip','zoom','ads','shot','lite']){
    const state=await page.evaluate(({phase,review})=>{
      const g=game,ws=g.player.ws,pass=g.opticPass,vm=g.vmPass,mag=ws.w.mag;
      if(phase==='zoom')g.input.pressed.KeyB=true;
      if(phase==='ads'){
        g.input.buttons=4;g.input.pressed.Mouse2=true;
        g.update(.05,g.snapshotInput());
      }
      if(phase==='shot'){g.input.pressed.Mouse0=true;g.input.buttons=5;g.input.mdx=9;}
      if(phase==='lite'){g.settings.quality='lite';g.applyQuality();g.input.buttons=4;}
      const draws=[],render=g.renderer.render;
      g.renderer.render=function(s,c){
        if(s===g.scene){const rt=this.getRenderTarget();draws.push([c===g.camera?'wide':'zoom',Math.floor(rt.width),Math.floor(rt.height),ws.w.mag]);}
        return render.call(this,s,c);
      };
      g._pendingFrameDt=.05;g.frame();g.renderer.render=render;
      const u=vm.glass.material.uniforms;
      return {draws,size:[g.canvas.width,g.canvas.height],power:ws.zoomPower,glass:u.image.value&&u.power.value,
        scope:pass.enabled,mag,batch:!!g.world.flatBatch?.visible,gl:g.renderer.getContext().getError(),
        view:pass.enabled?pass.zoomCamera.quaternion.angleTo(g.camera.quaternion):0,
        frame:review?g.canvas.toDataURL():null};
    },{phase,review:!!process.env.MF_ART_OUT&&['hip','ads','lite'].includes(phase)});
    const {frame,...stats}=state;console.log(phase,stats);
    if(frame)writeFileSync(join(process.env.MF_ART_OUT,phase+'.png'),Buffer.from(frame.split(',')[1],'base64'),{flag:'wx'});
    assert.deepEqual(errors,[]);assert.equal(state.gl,0);
    const scoped=!['hip','zoom'].includes(phase);
    assert.equal(state.power,phase==='hip'?3.2:8);assert.equal(state.scope,scoped);
    assert.equal(state.draws.length,scoped?2:1);
    assert.deepEqual(state.draws[0],['wide',...state.size,state.mag-(phase==='shot'?1:0)]);
    if(!scoped)assert.equal(state.glass,state.power);
    else{
      const [type,w,h,mag]=state.draws[1];assert.equal(type,'zoom');assert.equal(mag,state.draws[0][3]);
      assert.ok(state.view<1e-6&&w<state.size[0]&&h<state.size[1]&&Math.abs(w-h)<=8);
    }
    assert.equal(state.batch,phase==='lite');
  }
  assert.deepEqual(errors,[]);
}finally{await browser?.close();child.kill();rmSync(save,{recursive:true,force:true});}
