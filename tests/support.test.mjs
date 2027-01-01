// node --test tests/support.test.mjs — real match/Three objects; no renderer or audio device.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MPMatch } from '../js/mp.js';
import { NetMatch } from '../js/netmatch.js';
import { MAPS } from '../js/maps.js';
import { World } from '../js/world.js';
import { KILLSTREAKS, WEAPONS } from '../js/data.js';

const v = (x=0, z=0, y=0) => new THREE.Vector3(x,y,z);
const element = () => ({ setAttribute(){}, append(){}, addEventListener(){}, remove(){}, replaceChildren(){} });
globalThis.window = { matchMedia:()=>({matches:false}), addEventListener(){} };
globalThis.document = { createElement:element, createTextNode:String, body:element(), addEventListener(){} };

function match({size=120, cid, hardline=false}={}) {
  const packets = [];
  const pl = { isPlayer:true, alive:true, team:cid===2?'B':'A', pos:v(), stats:{score:10000},
    hasPerk:key=>hardline && key==='hardline' };
  const game = {
    profile:{streaks:['comet','wp','veil']}, player:pl, entities:[pl], time:0,
    world:{half:size/2, def:{size}, posts:[], groundHeight:()=>0},
    net:{cid, bc:m=>packets.push(m)}, hud:{streaks(){},popup(){},progress(){}},
    openTacMap(request){this.request=request;}, scene:new THREE.Scene(), projectiles:[],
    grade:{uniforms:{wp:{value:0}}}, settings:{quality:'low'}, camera:new THREE.PerspectiveCamera(),
  };
  const cfg = {mode:'tdm',roster:[{c:1,t:'A'},{c:2,t:'B'}]};
  const mode = game.mode = cid ? new NetMatch(game,cfg) : new MPMatch(game,cfg);
  mode.setupSupport();
  return {game,mode,pl,packets,index:id=>mode.streakDefs.findIndex(d=>d.id===id)};
}

test('hardline never discounts comet; the wheel, HUD and spend use table prices without reducing score', () => {
  const {mode,game,pl,index}=match({hardline:true});
  const options=mode.supportOptions();
  for(const d of KILLSTREAKS) {
    const cost=Math.max(100,d.kills*100-(d.id==='comet'?0:100));
    assert.equal(mode.streakState[index(d.id)].cost,cost,d.id);
    if(d.id!=='clear') assert.ok(options[index(d.id)][1].endsWith(String(cost)),d.id);
  }
  const i=index('comet'), price=mode.streakDefs[i].kills*100;
  pl.stats.score=price-1;
  assert.equal(mode.useStreak(i),false);
  assert.equal(game.request,undefined);
  pl.stats.score=price;
  assert.equal(mode.useStreak(i),false);
  assert.equal(game.request.id,'comet');
  assert.equal(mode.spent,0);
  assert.equal(mode.useStreak(i,v()),true);
  assert.equal(mode.balance(),0);
  assert.equal(pl.stats.score,price);
  assert.equal(mode.useStreak(i,v()),false);
});

test('AI pays the same base prices, respects its own bank and broadcasts once', t => {
  const {mode,game,packets}=match({cid:1,hardline:true});
  t.mock.method(Math,'random',()=>0);
  let strikes=0;
  mode.clusterStrike=()=>strikes++;
  const uav=KILLSTREAKS.find(d=>d.id==='uav'), cluster=KILLSTREAKS.find(d=>d.id==='cluster');
  // Reprice the table in this process only, so a stale threshold can never pass by coincidence.
  const old=[uav.kills,cluster.kills];
  t.after(()=>{ [uav.kills,cluster.kills]=old; });
  uav.kills=7; cluster.kills=13;
  const bot={team:'B',netCid:'ai:0',difficulty:4,score:699};
  mode.botStreak(bot);
  assert.equal(packets.length,0);
  bot.score=700; mode.botStreak(bot);
  assert.equal(bot.supportSpent,700);
  assert.equal(mode.uav.B,25);
  game.time=31; bot.score+=1300; mode.botStreak(bot);
  assert.equal(strikes,1);
  assert.equal(bot.supportSpent,bot.score);
  assert.equal(mode.spent,0);
  assert.deepEqual(packets.filter(m=>m.e==='notice').map(m=>[m.id,m.botCid]),[['uav','ai:0'],['cluster','ai:0']]);
});

function target(game,pos,team='B') {
  const e={pos,team,alive:true,hits:[],chestPos:p=>p.copy(pos).add(v(0,0,1)),
    takeDamage(dmg,info){this.hits.push({dmg,info});}};
  game.entities.push(e);
  return e;
}
function observe(game) {
  const fx={fires:[],bursts:[],announcements:[]};
  game.effects={explosion:p=>fx.bursts.push(p.clone()),addFireSource:(p,r,dur)=>{
    const f={pos:p.clone(),r,dur}; fx.fires.push(f); return f;
  }};
  game.audio={say(){},explosion(){}};
  game.hud.announce=text=>fx.announcements.push(text);
  return fx;
}

test('WP requires selecting a zone; bursts, tint, initial damage and ticks stay local to it', () => {
  const {mode,game,pl,index}=match({size:160});
  const fx=observe(game), i=index('wp'), p=v(30,15);
  const enemy=target(game,p.clone()),ally=target(game,p.clone(),'A');
  assert.equal(mode.useStreak(i),false);
  assert.equal(game.request.id,'wp');
  assert.equal(mode.spent,0);
  assert.equal(enemy.hits.length,0);
  const r=game.request.radius;
  assert.equal(r,9);
  const other=target(game,v(p.x+r+1,p.z));
  assert.ok(mode.useStreak(i,p));
  assert.equal(enemy.hits.length,1);
  assert.equal(enemy.hits[0].info.attacker,pl);
  mode.updateSupport(.5);
  assert.ok(enemy.hits.at(-1).info.burn);
  assert.equal(other.hits.length,0);
  assert.equal(game.grade.uniforms.wp.value,0);
  pl.pos.copy(p); enemy.pos.copy(other.pos); other.pos.copy(p);
  const before=enemy.hits.length;
  mode.updateSupport(3);
  assert.equal(enemy.hits.length,before);
  assert.ok(other.hits.length>0 && other.hits.every(h=>h.info.burn));
  assert.ok(game.grade.uniforms.wp.value>0);
  assert.equal(ally.hits.length,0);
  assert.equal(fx.fires.length,12);
  assert.ok(fx.fires.every(f=>f.pos.distanceTo(p)<=r));
  assert.ok(fx.bursts.every(b=>b.distanceTo(p)<=r));
  mode.updateSupport(6.5);
  assert.equal(mode.active.length,0);
  assert.equal(game.grade.uniforms.wp.value,0);
  assert.equal(fx.announcements.length,1);
});

test('LAN WP replays the same points with overlapping zones but never duplicates damage or charges', () => {
  const a=match({cid:1}), b=match({cid:2});
  const fa=observe(a.game),fb=observe(b.game),p=v(58,-56);
  const enemy=target(a.game,p.clone()), replica=target(b.game,p.clone());
  b.pl.pos.copy(p);
  for(const point of [p,v(-34,28)]) {
    assert.ok(a.mode.useStreak(a.index('wp'),point));
    const area=a.packets.at(-2);
    assert.deepEqual(area,{e:'area',kind:'wp',p:point.toArray()});
    b.mode.handle('area',{...area,s:1});
  }
  assert.equal(b.mode.active.length,2);
  a.mode.updateSupport(3); b.mode.updateSupport(3);
  assert.deepEqual(fa.bursts,fb.bursts);
  assert.ok(fb.bursts.every(q=>Math.max(Math.abs(q.x),Math.abs(q.z))<60));
  assert.equal(enemy.hits.length,7);
  assert.equal(replica.hits.length,0);
  assert.ok(b.game.grade.uniforms.wp.value>0);
  assert.equal(b.mode.spent,0);
  assert.equal(b.packets.length,0);
  b.mode.dispose();
  assert.ok(fb.fires.every(f=>f.dur===0));
  assert.equal(b.game.grade.uniforms.wp.value,0);
});

test('redeploy checks eligibility again, consumes once, falls back if the location is unsafe', () => {
  const {mode,game}=match({cid:1});
  const rd=v(8,10), fallback={pos:v(-7,6),yaw:0};
  game.world.solidAt=()=>false;
  mode.spawnPoint=()=>fallback;
  game.validDeploy=(point,team)=>{assert.equal(point,rd);assert.equal(team,'A');return false;};
  game.redeployAt=rd;
  assert.equal(mode.respawnPoint('A'),fallback);
  assert.equal(game.redeployAt,null);
  game.validDeploy=()=>true;
  game.redeployAt=rd;
  assert.deepEqual(mode.respawnPoint('A').pos,rd);
  game.redeployAt=rd; game.world.solidAt=()=>true;
  assert.equal(mode.respawnPoint('A'),fallback);
});

test('LAN confirms an AWP hit only for a local, non-suicide kill', t => {
  const {mode,pl,game}=match({cid:1});
  if (!WEAPONS.awp) { WEAPONS.awp={name:'AWP'}; t.after(()=>delete WEAPONS.awp); }
  const hits=[];
  pl.ws={ confirmAWP:head=>hits.push(head) };
  game.hud.killfeed=()=>{}; mode.playerKill=()=>{};
  const kill=(k,v,h,w=WEAPONS.awp.name)=>mode.handle('kill',{k:{c:k},v:{c:v},w,h});
  kill(1,2,1); kill(1,2,0); kill(1,1,1); kill(2,1,1); kill(1,2,1,'other');
  assert.deepEqual(hits,[true,false]);
});

test('LAN player state appends blade skin in slot 15, with explicit null when stowed', () => {
  const {mode,pl,packets}=match({cid:1});
  Object.assign(pl,{yaw:0,pitch:0,crouchT:0,proneT:0,hp:100,mounted:{id:3},ws:{w:{id:'m4'},bladeEquipped:true,skinId:'edge'}});
  mode.sendState(); pl.ws.bladeEquipped=false; mode.sendState();
  assert.deepEqual(packets.map(m=>[m.d[11],m.d[14],m.d[15]]),[['m4',3,'edge'],['m4',3,null]]);
});

function observeComet(game) {
  const fx=observe(game);
  Object.assign(fx,{trail:[],flybys:[],flashes:[],rings:[],shakes:[],broken:[]});
  game.effects.texSmoke=new THREE.Texture(); game.effects.texSoft=new THREE.Texture();
  game.effects.smoke={emit:q=>fx.trail.push(q)};
  game.hud.flash=t=>fx.flashes.push(t);
  game.player.shake=a=>fx.shakes.push(a);
  Object.assign(game.audio,{enabled:true,whoosh:p=>fx.flybys.push(p.clone()),tone(){},ring:(...args)=>fx.rings.push(args)});
  game.makeNoise=()=>{};
  game.world.lineBlocked=()=>true;
  game.world.damageProp=game.world.damageTank=(obj,dmg,info)=>fx.broken.push({obj,dmg,info});
  return fx;
}

test('comet preview scales with playable area and resolves once at 30s through cover, including the rim', () => {
  for (const {size,id} of Object.values(MAPS)) {
    const {mode,game,pl,index}=match({size}),fx=observeComet(game),i=index('comet');
    mode.useStreak(i);
    const r=game.request.radius;
    assert.equal(r,Math.round(.13*size),id);
    const near=target(game,v(2)),rim=target(game,v(r-.01,0,9)),outside=target(game,v(r+.01)),ally=target(game,v(0,1),'A');
    const prop={x:r-.1,z:0,alive:true,r:1},tank={x:1,z:0,h:5,r:2,alive:true};
    Object.assign(game.world,{props:[prop],tanks:[tank]});
    assert.ok(mode.useStreak(i,v()));
    mode.updateSupport(29.5);
    assert.equal(near.hits.length,0);
    mode.updateSupport(.5); mode.updateSupport(.5);
    assert.equal(near.hits.length,1);
    assert.equal(rim.hits.length,1);
    assert.ok(near.hits[0].dmg>rim.hits[0].dmg && rim.hits[0].dmg>=150);
    assert.equal(rim.hits[0].info.attacker,pl);
    assert.equal(ally.hits.length+outside.hits.length,0);
    assert.equal(fx.broken.length,2);
    assert.ok(fx.broken.every(b=>b.info.attacker===pl && b.dmg>=500));
    mode.dispose();
  }
});

test('comet enters at T-10 as a distant dark silhouette; the sound and shadow follow its descent', () => {
  const {mode,game,index}=match({size:400}),fx=observeComet(game),p=v(100,50);
  mode.useStreak(index('comet'),p);
  const c=mode.active[0];
  mode.updateSupport(19.5); mode.updateSupport(0);
  assert.ok(!c.body && !fx.flybys.length);
  mode.updateSupport(.5);
  assert.match(mode.countdown.textContent,/10 s/);
  assert.ok(c.body.position.y>100 && Math.hypot(c.body.position.x,c.body.position.z)>game.world.half);
  assert.ok(c.body.children[0].material.color.getHex()<0x202020);
  assert.equal(fx.flybys.length,1);
  assert.ok(fx.flybys[0].distanceTo(p)>1);
  for(let i=0;i<18;i++) mode.updateSupport(.5);
  assert.ok(fx.flybys.length>=4 && fx.trail.length>5);
  assert.ok(c.shadow.visible && c.shadow.position.y<1);
  assert.deepEqual(c.trace(1,v()),p);
  mode.updateSupport(1);
  assert.ok(mode.countdown.hidden && !c.body.visible && !c.shadow.visible);
  mode.updateSupport(15);
  assert.equal(game.scene.children.length,0);
});

test('LAN comet has one damage authority but both near and far viewers experience the impact', t => {
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const a=match({cid:1,size:400}),b=match({cid:2,size:400}),p=v(197,196);
  const near=observeComet(a.game),far=observeComet(b.game);
  a.game.camera.position.copy(p); b.game.camera.position.set(-198,2,-198);
  const enemy=target(a.game,p.clone()), replica=target(b.game,p.clone());
  b.game.world.props=[{x:197,z:196,r:1,alive:true}];
  a.mode.useStreak(a.index('comet'),p);
  b.mode.handle('area',{...a.packets[0],s:1});
  const step=ms=>{ now=ms; a.mode.updateSupport(.01); b.mode.updateSupport(.01); };
  step(20000);
  assert.equal(near.flybys.length,1); assert.equal(far.flybys.length,1);
  step(29999); assert.equal(enemy.hits.length,0);
  step(30000); step(30020);
  assert.equal(near.bursts.length,1);
  assert.equal(far.bursts.length,1);
  assert.equal(enemy.hits.length,1);
  assert.equal(replica.hits.length+far.broken.length+b.packets.length,0);
  assert.ok(a.game.shockLevel>b.game.shockLevel && b.game.shockLevel>0);
  assert.ok(near.flashes[0]>far.flashes[0] && far.flashes[0]>0);
  assert.ok(near.shakes[0]>far.shakes[0] && far.shakes[0]>0);
  assert.ok(a.game.waveTilt>b.game.waveTilt && b.game.waveTilt>0);
  assert.ok(near.rings[0].every((x,i)=>x>far.rings[0][i] && far.rings[0][i]>0));
  assert.equal(far.flashes.length,1);
  step(45000);
  assert.equal(a.game.scene.children.length+b.game.scene.children.length,0);
});

test('wave reaches even the far corner while visible; mushroom cap expands to the selected radius', () => {
  for (const [size,quality] of [[56,'lite'],[120,'high'],[400,'cinema']]) {
    const {mode,game,index}=match({size}),h=size/2,p=v(h-1,h-1);
    game.settings.quality=quality; observeComet(game);
    mode.useStreak(index('comet'),p);
    const c=mode.active[0];
    mode.updateSupport(30); mode.updateSupport(2);
    assert.ok(c.wave.scale.x>=Math.hypot(h+p.x,h+p.z) && c.wave.material.opacity>.12);
    assert.ok(c.shell.scale.x>=c.wave.scale.x && c.shell.material.opacity>.02);
    mode.updateSupport(2);
    c.root.updateMatrixWorld(true);
    const origin=c.cloud.getWorldPosition(v());
    const reach=blob=>{
      const {x,z}=blob.getWorldPosition(v()).sub(origin);
      return Math.hypot(x,z)+blob.getWorldScale(v()).x*.25;
    };
    const extent=Math.max(...c.cloud.children.map(reach));
    assert.ok(extent>=c.radius*.94 && extent<c.radius*1.35,`${size}: ${extent}`);
    assert.ok(c.cloud.children.every(blob=>blob.material.fog===false));
    mode.dispose();
    assert.equal(game.scene.children.length,0);
  }
});

test('veil scales grenade placement and plume radius on both peers, with smoke only after the actual grenades land', () => {
  const a=match({cid:1}), b=match({cid:2});
  const project=({game})=>{
    game.world=new World(game,{size:120});
    const clouds=[];
    game.effects={smokeGrenade:p=>clouds.push(p.clone())};
    game.audio={bounce(){},click(){}};
    return clouds;
  };
  const ca=project(a),cb=project(b);
  const i=a.index('veil');
  a.mode.useStreak(i);
  const radius=a.game.request.radius;
  assert.equal(radius,9);
  a.mode.useStreak(i,v());
  b.mode.handle('area',{...a.packets[0],s:1});
  const grenades=a.game.projectiles, visuals=b.game.projectiles;
  assert.equal(grenades.length,19);
  assert.deepEqual(grenades.map(g=>g.pos),visuals.map(g=>g.pos));
  assert.ok(visuals.every(g=>g.netVis && g.type==='smoke'));
  assert.equal(ca.length+cb.length,0);
  for(let n=0;n<200;n++) for(const g of [...grenades,...visuals]) g.update(.016);
  assert.equal(ca.length,grenades.length);
  assert.deepEqual(ca,cb);
  const spread=ca.map(p=>Math.hypot(p.x,p.z));
  assert.ok(Math.abs(Math.max(...spread)-radius*.73)<.05);
  assert.ok([...grenades,...visuals].every(g=>g.zoneSize===radius*.29));
  assert.ok(spread.includes(0));
  for(let i=0;i<36;i++) {
    const a=i*Math.PI/18,p=v(radius*.8*Math.cos(a),radius*.8*Math.sin(a));
    assert.ok(ca.some(c=>c.distanceTo(p)<grenades[0].zoneSize));
  }
});
test('all eight support prices rise from 1.1.4 and the first comet costs exactly 5000 points',()=>{
  const old={uav:3,cluster:5,sentry:6,heli:7,veil:3,clear:2,comet:16,wp:10};
  assert.equal(KILLSTREAKS.length,8);
  for (const x of KILLSTREAKS)assert.ok(x.kills>old[x.id],x.id);
  const {mode,index}=match({hardline:true});mode.updateStreakHUD();
  assert.equal(mode.streakState[index('comet')].cost,5000);
});

for (const [id,cap] of [['uav',3],['wp',3],['comet',2]]) test(`global ${id} limit, no charge and slot recovery`,()=>{
  const {mode,game,index,pl}=match();observe(game);pl.stats.score=50000;
  const call=()=>mode.useStreak(index(id),v());
  for(let k=0;k<cap;k++){pl.team=k%2?'B':'A';assert.equal(call(),true);}
  const spent=mode.spent;assert.equal(call(),false);assert.equal(mode.spent,spent);
  if(id==='comet')mode.active[0].dispose();else mode.updateSupport(31);
  assert.equal(call(),true);
});
test('AI and human share UAV slots without shortening recon or spending on refusal',t=>{
  const {mode,game,index}=match();t.mock.method(Math,'random',()=>0);
  const bot={team:'A',difficulty:4,score:600};
  mode.useStreak(index('uav'));mode.botStreak(bot);assert.equal(mode.uav.A,30);
  mode.useStreak(index('uav'));const other={team:'B',difficulty:4,score:600};
  mode.botStreak(other);assert.equal(other.supportSpent,undefined);
  mode.updateSupport(25);mode.botStreak(other);assert.equal(other.supportSpent,600);
});

function airFixture(cid){
 const m=match({cid});m.fx=observe(m.game);m.pl.stats.score=50000;
 Object.assign(m.game.audio,{loop(){},stopLoop(){}});m.mode.bulletins=null;
 return m;
}
test('individual costs rise on success, never cancellation or full slots',()=>{
 const {mode,index}=airFixture();const i=index('comet');
 mode.useStreak(i);assert.equal(mode.streakState[i].cost,5000);
 mode.useStreak(i,v());assert.equal(mode.streakState[i].cost,6250);
 mode.useStreak(i,v());assert.equal(mode.spent,11250);assert.equal(mode.useStreak(i,v()),false);
 assert.equal(mode.streakState[i].cost,7500);assert.equal(mode.streakState[index('wp')].cost,1800);
});
test('three armed aircraft per owner; loss frees one slot, not the entire team',()=>{
 const {mode,index,game,fx}=airFixture();const call=()=>mode.useStreak(index('heli'));
 for(let i=0;i<3;i++)assert.equal(call(),true);
 const paid=mode.spent;assert.equal(call(),false);assert.equal(mode.spent,paid);
 let spoken=0;game.audio.say=()=>spoken++;
 mode.active[0].shootDown(null,true);mode.active[1].shootDown(null,true);
 assert.equal(spoken,1);assert.equal(fx.announcements.length,1);assert.equal(call(),true);
});
test('host accepts distinct owners, duplicate traffic cannot spawn or drop multiple aircraft',()=>{
 const host=airFixture(1),client=airFixture(2);host.mode.isHost=true;
 for(const a of [host,client])a.mode.hostCid=1;
 client.mode.net.dm=(_,m)=>host.mode.on_supportAsk({...m,s:2});
 for(let n=0;n<3;n++){
  assert.ok(client.mode.useStreak(client.index('heli')));
  const reply={...host.packets.at(-1),s:1};assert.equal(reply.e,'supportReply');
  for(const a of [client,host])a.mode.on_supportReply(reply);
 }
 assert.equal(host.mode.active.length,3);assert.equal(client.mode.active.length,3);
 assert.equal(client.mode.spent,4875);assert.equal(host.mode.spent,0);
 let denied;host.mode.net.dm=(cid,m)=>{assert.equal(cid,2);denied=m};
 host.mode.on_supportAsk({s:2,seq:4,id:'heli'});
 assert.equal(denied.ok,false);assert.equal(host.mode.active.length,3);
 assert.equal(client.mode.useStreak(client.index('heli')),false);assert.equal(client.mode.spent,4875);
 assert.equal(client.mode.streakState[client.index('heli')].cost,2275);
 assert.ok(host.mode.useStreak(host.index('heli')));assert.equal(host.mode.active.length,4);
 const first=host.mode.active[0];host.mode.on_helidown({t:first.team});assert.ok(!first.dying);
 host.mode.on_helidown({airId:first.airId,t:first.team});assert.equal(host.mode.active.filter(a=>a.dying).length,1);
});

test('helicopter hit test follows the fuselage rather than air below the skids',()=>{
 const {mode,index}=airFixture();mode.useStreak(index('heli'));const h=mode.active[0];
 const shot=y=>h.hitTest(h.pos.clone().add(new THREE.Vector3(-5,y,0)),new THREE.Vector3(1,0,0),10);
 assert.equal(shot(-1.9),null);assert.ok(shot(0));assert.equal(shot(1.5)?.part,'head');
});
