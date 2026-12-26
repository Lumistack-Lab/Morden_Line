import test from 'node:test';
import assert from 'node:assert/strict';
import {NetMatch} from '../js/netmatch.js';
import {allowPing, pingTeams} from '../js/radarTeams.js';
import {visiblePings, pingOptions, pingDuration, insertPing} from '../js/wheel.js';
import {PerspectiveCamera, Vector3} from 'three';
import {HUD} from '../js/hud.js';
import * as radar from '../js/radar.js';

const roster = [{c:1,t:'A'}, {c:2,t:'T3'}, {c:3,t:'T3'}];
const msg = {e:'ping', s:2, k:'team', t:'A', p:[2,3,4]};

test('a remote shot contributes once, including on the host, without guest AI noise', () => {
  for (const isHost of [false,true]) {
    const shooter = {pos:new Vector3(15,2,10), team:'A'};
    let heard = 0;
    const game = {time:1, player:{team:'B'}, fireRadar:new radar.FireRadar(),
      audio:{shot(){}}, effects:{flashLight(){}},
      makeNoise(pos, r, team, footstep, track=true) {
        heard++; if (track) this.fireRadar.add(pos, this.time, r, footstep);
      }};
    const match = {game, myCid:2, hostCid:3, net:{isHost}, players:new Map([[1,shooter]])};
    NetMatch.prototype.on_shot.call(match,{s:1,d:[0,0,-1],noise:70});
    assert.equal(game.fireRadar.sample(1)[0]?.level, 1/8);
    assert.equal(heard, isHost ? 1 : 0);
  }
});

test('HUD aligns a centered marker independently of zoom and stacks side hits', () => {
  const camera = new PerspectiveCamera(70,1.6,.02,500);
  const pos = new Vector3(0,0,-8);
  const game = {camera, player:{pos:new Vector3()}, pings:[{id:1,kind:'mark',pos}]};
  const hud = Object.assign(Object.create(HUD.prototype), {game, dmgNums:[]});
  const box = {appendChild(){}};
  const old = {document:globalThis.document, window:globalThis.window, setTimeout:globalThis.setTimeout};
  try {
    globalThis.window = {innerWidth:1600,innerHeight:1000};
    globalThis.document = {getElementById:()=>box, createElement:()=>({style:{}, remove(){}})};
    globalThis.setTimeout = ()=>0;
    hud.updateMarkers();
    assert.match(hud.markerEls.ping1.style.left, /50%/);
    assert.match(hud.markerEls.ping1.style.top, /50%/);
    for (let i=0;i<15;i++) hud.spawnDamageNum(pos,10,{head:true});
    assert.ok(hud.dmgNums.length > 1 && hud.dmgNums.length <= 8);
    assert.equal(new Set(hud.dmgNums.map(d=>d.el.style.top)).size, hud.dmgNums.length);
    assert.ok(hud.dmgNums.every(d=>parseFloat(d.el.style.left) >= 80 && d.el.style.left.endsWith('%')));
  } finally {
    for (const [key,value] of Object.entries(old)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key]=value;
    }
  }
});

test('north-up coordinates and signed compass wrap keep diagonal edge bearings', () => {
  const p = radar.mapPing(240, -120, 120, 110);
  assert.ok(p.edge && p.x > 95 && p.x < 110);
  assert.equal(p.y, -p.x / 2);
  assert.equal(radar.mapPing(0, -48, 120, 110).edge, false);
  assert.equal(radar.relativeBearing(0, -1, 359), 1);
  assert.equal(radar.relativeBearing(1, 0, 90), 0);
  assert.equal(radar.relativeBearing(-1, 0, 0), -90);
});

test('hotspots ignore footsteps and quiet shots, intensify in bursts and expire', () => {
  const heat = new radar.FireRadar(), p = {x:40, z:-20};
  heat.add(p, 0, 70, true); heat.add(p, 0, 26);
  assert.equal(heat.sample(0).length, 0);
  heat.add(p, 0, 70);
  const first = heat.sample(0)[0].level;
  for (let i=1;i<=8;i++) heat.add(p, i/10, 70);
  p.x = 500;
  const burst = heat.sample(1);
  assert.equal(burst.length, 1);
  assert.ok(burst[0].level > first && burst[0].x < 60);
  assert.ok(heat.sample(5)[0].level < burst[0].level);
  assert.equal(heat.sample(10).length, 0);
});

test('relay limits team packets to roster peers and fails closed without a match', () => {
  const teams = pingTeams({mode:'tdm', roster});
  const ids = roster.filter(r => allowPing(teams, 2, r.c, msg)).map(r=>r.c);
  assert.deepEqual(ids, [3]);
  assert.equal(allowPing(teams, 9, 3, msg), false);
  assert.equal(allowPing(teams, 2, 3, {...msg,botCid:'ai:0'}), false);
  assert.equal(allowPing(pingTeams({mode:'ffa', roster}), 2, 3, msg), false);
  assert.equal(allowPing(null, 2, 3, msg), false);
  assert.equal(allowPing(teams, 2, 1, {...msg,k:'mark'}), true);
});

test('team wheel and visible markers are restricted; pin survives timed traffic', () => {
  const game = {mode:{type:'dom'}, player:{team:'B'}, pings:[{kind:'team',team:'A'}]};
  const hasTeam = () => pingOptions(game).some(([k]) => k === 'team');
  assert.ok(hasTeam());
  assert.equal(visiblePings(game).length, 0);
  game.player.team = 'A';
  assert.equal(visiblePings(game).length, 1);
  game.mode.type = 'ffa';
  assert.ok(!hasTeam());
  assert.equal(visiblePings(game).length, 0);
  assert.equal(pingDuration('mark'), 60);
  assert.equal(pingDuration('pin'), Infinity);
  const pin = {kind:'pin',by:'me'};
  let list = [pin];
  for (let i=0;i<12;i++) list=insertPing(list,{kind:'mark',by:'me'});
  assert.ok(list.includes(pin));
});

test('team ping uses the match roster, not the claimed team; FFA cannot receive', () => {
  const received = [];
  const match = Object.assign(Object.create(NetMatch.prototype), {
    roster, type:'tdm', hostCid:1, botCfg:[], myCid:1,
    game:{player:{team:'A'}, addPing:(...args)=>received.push(args)}
  });
  match.on_ping(msg);
  assert.equal(received.length, 0);
  match.myCid = 3;
  match.game.player.team = 'T3';
  match.on_ping(msg);
  assert.equal(received.length, 1);
  assert.equal(received[0][2], 'T3');
  match.type = 'ffa'; match.ffa = true;
  match.on_ping(msg);
  assert.equal(received.length, 1);
});
