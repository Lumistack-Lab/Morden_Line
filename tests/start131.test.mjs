import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
test('bundled runtime is started before optional PowerShell bootstrap',()=>{
 const cmd=readFileSync('launch.cmd','ascii');
 assert.match(cmd.split('set "PS_EXE')[0],/runtime\\node\\node\.exe" "server\.mjs"/);
});
test('invalid inherited PORT does not crash first launch',async()=>{
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'not-a-port',MF_BIND_LOCAL:'1',MF_OPEN_BROWSER:'0'}});
 try{
  let log='';const timer=setTimeout(()=>child.kill(),10000);
  try{for await(const chunk of child.stdout){log+=chunk;if(log.includes('http://localhost:'))break;}}
  finally{clearTimeout(timer)}
  assert.match(log,/localhost:\d+/);
 }finally{if(child.exitCode===null){const exit=once(child,'exit');child.kill();await exit;}}
});
