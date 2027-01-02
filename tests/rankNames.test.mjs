import test from 'node:test';
import assert from 'node:assert/strict';
import {rankSquads,setTeamLevel} from '../js/squads.js';
import {buildNetCfg} from '../js/netmatch.js';
test('ranked squads remain stable, respect aliases, skip Off and restore names',()=>{
 const bots=[4,3,2,1,0,-1].map((d,i)=>({n:'unit'+i,d})),s=[{bots}];
 bots[0].manual=true;rankSquads([],s,true);
 const names=bots.map(b=>b.n);
 assert.equal(names[0],'S-unit0');assert.equal(names[5],'unit5');
 assert.deepEqual(names.slice(0,5).map(n=>n.slice(0,2)),['S-','A-','B-','C-','D-']);
 rankSquads([],s,true);assert.deepEqual(bots.map(b=>b.n),names);
 setTeamLevel(s[0],3);rankSquads([],s,true);assert.ok(bots.every(b=>b.n.startsWith('A-')));
 rankSquads([],s,false);assert.ok(bots.every((b,i)=>b.n==='unit'+i));
});
test('FFA issues unique, shared callsigns beyond one pool',()=>{
 const cfg=buildNetCfg({players:[{c:1,h:true,n:'host'}],cfg:{rankNames:true}},{mode:'ffa',map:'yard',diff:4,ai:25});
 assert.equal(new Set(cfg.bots.map(b=>b.n)).size,25);assert.ok(cfg.bots.every(b=>b.n.startsWith('S-')));
});
