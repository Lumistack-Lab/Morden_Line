import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const tmp=mkdtempSync(join(tmpdir(),'tier-'));
const server=spawn(process.execPath,['server.mjs','0'],{cwd:process.env.MF_TEST_GAME||process.cwd(),env:{...process.env,MF_SAVE_DIR:tmp,MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0'}});
let browser;
try{
 let port,log='';for await(const data of server.stdout.iterator({destroyOnReturn:false})){log+=data;port=log.match(/localhost:(\d+)/)?.[1];if(port)break}
 browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,args:['--enable-gpu','--use-angle=d3d11','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:+process.env.MF_WIDTH||1280,height:+process.env.MF_HEIGHT||720}});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,160))});
 await page.addInitScript(()=>localStorage.mf_settings=JSON.stringify({quality:'high',language:'zh',voice:false}));
 await page.goto('http://127.0.0.1:'+port+(process.env.MF_STREET?'/#street':''));await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:45000});
 const report=await page.evaluate(async()=>{
  const a=game.audio;a.init();await a._samplesLoading;
  const played=[],start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){const sample=Object.keys(a.samples||{}).find(k=>a.samples[k]===this.buffer);played.push(sample||'synth');return start.apply(this,args)};
  a.shot('rifle',null,false,'aug');a.reload('out','aug');a.bladeSwing();a.heDetonate(null);a.stopAll();
  return {loaded:Object.keys(a.samples||{}).length,played};
 });console.log(report);assert.deepEqual(errors,[]);
 if(process.env.MF_SAMPLES!=='0'){assert.equal(report.loaded,188);assert.ok(report.played[0].startsWith('aug_'));assert.ok(report.played.length>=4&&!report.played.includes('synth'))}
 else {assert.equal(report.loaded,0);assert.ok(report.played.includes('synth'))}
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:4})}
