// Loopback-only room lifecycle and sustained fanout test. Requires Node 22+.
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const tmp=mkdtempSync(join(tmpdir(),'mf-relay-'));
import {setTimeout as delay} from 'node:timers/promises';
const server=spawn(process.execPath,['server.mjs','0'],{cwd:process.env.MF_TEST_GAME||process.cwd(),env:{...process.env,MF_SAVE_DIR:tmp,MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0'}});
const clients=[];let port,received=0;
async function until(ok){for(let i=0;i<500;i++){if(ok())return;await delay(20)}throw Error('Timed out: '+ok)}
async function connect(){
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws');clients.push(ws);ws.frames=0;
 ws.onmessage=ev=>{const m=JSON.parse(ev.data);if(m.t==='bc'){ws.frames++;received++}else ws[m.t]=m};
 ws.tx=(t,body={})=>ws.send(JSON.stringify({t,protocol:2,...body}));await until(()=>ws.ok);return ws;
}
try{
 let log='';server.stdout.on('data',d=>{log+=d;port=log.match(/localhost:(\d+)/)?.[1]});await until(()=>port);
 const host=await connect();host.tx('create',{name:'QA',cfg:{mode:'ffa'}});await until(()=>host.lobby);
 const id=host.lobby.id;
 for(let i=1;i<16;i++){const c=await connect();c.tx('join',{id});await until(()=>c.lobby)}
 await until(()=>host.lobby.players.length===16);const extra=await connect();extra.tx('join',{id});await until(()=>extra.err);assert.match(extra.err.msg,/16/);
 const group=clients.slice(0,16);
 for(let round=1;round<=3;round++){
  host.tx('start',{cfg:{round,roster:host.lobby.players}});await until(()=>group.every(c=>c.start?.cfg.round===round));
  extra.err=null;extra.tx('join',{id});await until(()=>extra.err);assert.match(extra.err.msg,/开始/);
  for(let i=0;i<400;i++){
   for(const c of group)c.tx('bc',{m:{e:'p',d:[i,0,1,2,0,0,100,1,1,2,3,'m4',0,'',-1,null,false,100,'',0,0,false,false]}});
   await delay(50);
  }
  await until(()=>group.every(c=>c.frames===round*400*15));host.tx('playing',{v:false});await until(()=>group.every(c=>!c.lobby.playing));
  console.log({round,received});
 }
 host.close();await until(()=>group.slice(1).every(c=>c.roomClosed?.id===id&&!c.host));
 extra.err=null;extra.tx('join',{id});await until(()=>extra.err);assert.match(extra.err.msg,/解散/);
 assert.equal(received,288000);console.log('OK: 16 clients, full room, late join, rematches, room dissolved');
}finally{for(const c of clients)c.close();server.kill();rmSync(tmp,{recursive:true,force:true,maxRetries:3})}
