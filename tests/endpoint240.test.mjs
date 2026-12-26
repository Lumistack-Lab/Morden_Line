import test from 'node:test';
import assert from 'node:assert/strict';
import {Net} from '../js/net.js';
globalThis.location={protocol:'http:',host:'localhost:8911'};
test('paste FRP TCP address from panel including fullwidth colon; preserve WSS and reject foreign paths',()=>{
  const n=new Net({});
  for(const raw of ['tcp://game.example:38881','game.example：38881',' game.example : 38881 ','http://game.example:38881/index.html']){
    n.setAddress(raw);assert.equal(n.socketURL(),'ws://game.example:38881/ws');
  }
  n.setAddress('wss://game.example:9443/ws');assert.equal(n.socketURL(),'wss://game.example:9443/ws');
  for(const raw of ['user@host:9000','host:0','game.example:','host:22?text','host/anything','host:8600#tag','ftp://game.example:123'])assert.throws(()=>n.setAddress(raw));
});
