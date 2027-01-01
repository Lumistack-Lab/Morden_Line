import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3, Scene} from 'three';
import {NetPlayer} from '../js/netplayer.js';
import {NetMatch} from '../js/netmatch.js';
import {Projectile} from '../js/combat.js';

const v = (...args) => new Vector3(...args);

test('stable aircraft identity survives a changed live roster',t=>{
  t.mock.method(Projectile.prototype,'buildMesh',()=>new Scene());
  const heli=(airId,x)=>({team:'B',airId,isAir:true,alive:true,pos:v(x,24,0)});
  const tx=match([heli('3:1',5),heli('3:2',20)]);
  tx.netNade('rocket',v(),v(40,0,0),10,'stinger',null,[20,24,0]);
  const target=heli('3:2',-30),rx=match([target,heli('3:3',19)]);
  rx.on_nade(tx.game.packet);
  assert.equal(rx.game.projectiles[0].follow,target);
  target.dying=true;rx.on_nade(tx.game.packet);
  assert.ok(!rx.game.projectiles[1].follow);
});
const shooter = {team:'A', pos:v()};
function match(entities=[]) {
  const game = {player:shooter, entities, projectiles:[], scene:new Scene(),
    world:{raycast:()=>null}, effects:{smoke:{emit(){}},add:{emit(){}}}};
  return Object.assign(Object.create(NetMatch.prototype), {game, active:entities, players:new Map(),
    myCid:2, hostCid:3, who:()=>shooter, teamOf:()=>shooter.team,
    net:{bc:m=>game.packet=JSON.parse(JSON.stringify({...m,s:1}))}});
}

test('remote hit sends h and preserves helmet input on both packet versions',()=>{
  const m=match();
  let packet, damage;
  const game={player:shooter,net:{dm:(_,msg)=>packet=msg}};
  NetPlayer.prototype.takeDamage.call({game,alive:true,hp:100,anim:{}},20,
    {attacker:shooter,head:true,penetration:1.3});
  assert.equal(packet.h,true);
  m.game.player={alive:true,pos:v(),takeDamage:(_,info)=>damage=info};
  for(const flags of [{h:true},{head:true},{h:false,head:true}]) {
    m.on_hit({s:1,from:packet.from,dmg:20,pen:packet.pen,...flags});
    assert.equal(damage.head,flags.h??flags.head);
    assert.equal(damage.penetration,1.3);
  }
});

test('host forwards legacy headshot to bot and kill feed',()=>{
  const m=match();
  let damage;
  m.game.hud={killfeed(){}};
  m.game.player.alive=true;m.type='ffa';m.ffa=true;m.firstBlood=true;m.respawns=[];
  const bot={netCid:4,name:'bot',team:'B',alive:true,pos:v(),takeDamage:(_,info)=>{damage=info;bot.alive=false;m.onKill(info.attacker,bot,info.weapon,info.head,info);}};
  m.aiBots=[{c:4,bot}];
  m.on_hit({s:1,bot:4,head:true,dmg:20,from:[1,2,3]});
  assert.equal(damage.head,true);
  assert.equal(m.game.packet.h,true);
  assert.equal(m.game.packet.k.c,1);
});

test('blast attribution distinguishes host AI, environment and player grenades',()=>{
  const m=match();m.botCfg=[{c:7}];m.roster=[{c:1},{c:3}];m.who=({c})=>({cid:c});
  let info;m.game.player={alive:true,pos:v(),takeDamage:(_,packet)=>info=packet};
  const hit={s:3,exp:true,from:[1,2,3],dmg:40,w:'破片手雷'};
  for(const [flags,c] of [[{attackerBot:7},7],[{source:'world'},null],[{source:'peer',attackerCid:1},1],[{},3]]){
    m.on_hit({...hit,...flags});assert.equal(info.attacker?.cid??null,c);
    assert.equal(info.weapon,'破片手雷');assert.equal(info.explosive,true);
  }
  m.on_hit({...hit,s:1,source:'world',attackerBot:7});assert.equal(info.attacker.cid,1);
});

test('remote visual follows the matching moving helicopter, not the launch point',t=>{
  t.mock.method(Projectile.prototype,'buildMesh',()=>new Scene());
  const heli=(team,x)=>({team,isAir:true,alive:true,pos:v(x,24,0),hitTest:()=>null});
  const tx=match([heli('B',5),heli('B',20)]);
  tx.netNade('rocket',v(0,2,0),v(40,0,0),10,'stinger',null,[20,24,0]);
  const target=heli('B',-30);
  const rx=match([heli('A',20),heli('B',19),target]);
  rx.on_nade(tx.game.packet);
  const p=rx.game.projectiles[0];
  assert.equal(p.netVis,true);
  target.pos.z=12;
  p.update(.016);
  assert.deepEqual(p.mark,target.pos);
  target.dying=true;
  target.pos.z=18;
  p.update(.016);
  assert.equal(p.mark.z,12);
  rx.on_nade({...tx.game.packet,mark:null});
  assert.ok(!rx.game.projectiles.at(-1).follow);
});
