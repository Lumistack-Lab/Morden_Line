import test from 'node:test';
import assert from 'node:assert/strict';
import {Net,splitInvite} from '../js/net.js';
globalThis.location={protocol:'http:',host:'localhost:8911'};
test('paste FRP TCP address from panel including fullwidth colon; preserve WSS and reject foreign paths',()=>{
  const n=new Net({});
  for(const raw of ['tcp://game.example:38881','game.example：38881',' game.example : 38881 ','http://game.example:38881/index.html']){
    n.setAddress(raw);assert.equal(n.socketURL(),'ws://game.example:38881/ws');
  }
  n.setAddress('wss://game.example:9443/ws');assert.equal(n.socketURL(),'wss://game.example:9443/ws');
  for(const raw of ['user@host:9000','host:0','game.example:','host:22?text','host/anything','host:8600#tag','ftp://game.example:123'])assert.throws(()=>n.setAddress(raw));
});
test('invitation, IPv6 and port-only correction preserve scheme and diagnose input',()=>{
  const n=new Net({});
  assert.throws(()=>n.setAddress('２５８２２'),{code:'HOST_REQUIRED'});
  const {address,id}=splitInvite(' ｗｓｓ：／／[::1]：９４４３＃ＡＢ２３ＣＤ ');
  n.setAddress(address);assert.equal(id,'ab23cd');
  n.setAddress('２５８２２');assert.equal(n.socketURL(),'wss://[::1]:25822/ws');
  for(const [raw,code] of [['game.example:６５５３６','PORT_RANGE'],['game.example:２５x','PORT_FORMAT'],['game.example:42/foo','PATH']])
    assert.throws(()=>n.setAddress(raw),{code});
  assert.throws(()=>splitInvite('host:80#abc#def'),{code:'INVITE'});
});
test('a late roster and rejection cannot make a guest the owner of the wrong room',()=>{
  const n=new Net({});n.cid=3;n.send=()=>true;
  n.join('000001');n.leave();n.create('next',{});
  const roster={t:'lobby',id:'000001',players:[{c:1,h:true},{c:3,h:false}]};
  n.recv(roster);n.recv({t:'err',msg:'late'});assert.equal(n.room,null);
  n.recv({t:'left'});n.recv({...roster,id:'000002',players:[{c:3,h:true}]});
  assert.equal(n.room.id,'000002');assert.equal(n.isHost,true);
  n.recv(roster);n.recv({t:'roomClosed',id:'000001'});assert.equal(n.room.id,'000002');
});
