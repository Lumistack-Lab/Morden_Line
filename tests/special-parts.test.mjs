import test from 'node:test';
import {Projectile} from '../js/combat.js';
test('rocket uses the equipped virtual round threshold',()=>{
  for(const kit of ['KIT-HW-01','KIT-HW-01-AP','KIT-HW-01-TB']){
    const round=payload('rpg',kit);
    for(const travel of [round.armDistance-.01,round.armDistance]){
      const game={scene:{remove(){}},effects:{spark(){throw Error('spark')},explosion(){throw Error('burst')}},audio:{click(){}}};
      assert.throws(()=>Projectile.prototype.detonate.call({game,type:'rocket',age:1,travel,payload:round}),travel<round.armDistance?/spark/:/burst/);
    }
  }
});
import assert from 'node:assert/strict';
import {WEAPONS, computeStats, normalizeKit, attachmentAllowed} from '../js/data.js';
import {payload, warmth} from '../js/devices.js';

test('G18 专属长匣可配连射托，不覆盖旧共用匣',()=>{
  const mag='KIT-PI-02-33';
  const s=computeStats('g18',{kit:'KIT-PI-02',mag});
  assert.equal(s.mag,33);
  assert.ok(s.reload>computeStats('g18').reload && s.recoilV<computeStats('g18').recoilV);
  assert.equal(computeStats('g18',{mag:'FAM-13'}).mag,24);
  assert.deepEqual(normalizeKit('g17',{mag}),{});
});

test('M249 快换枪管作用于每发热量，与硬箱兼容',()=>{
  for(const muzzle of [undefined,'suppressor']){
    const base=computeStats('m249',{muzzle});
    const quick=computeStats('m249',{muzzle,barrel:'KIT-MG-01-QC',kit:'KIT-MG-01'});
    const short=computeStats('m249',{muzzle,barrel:'KIT-MG-01-SHORT'});
    assert.equal(quick.mag,200);
    assert.ok(warmth(quick)<warmth(short) && warmth(short)<warmth(base));
    assert.ok(short.rangeFar<base.rangeFar && short.ads<base.ads);
  }
});

test('RPG 三种弹在发射与回放共用同一套属性',()=>{
  const rounds=['KIT-HW-01','KIT-HW-01-AP','KIT-HW-01-TB'].map(kit=>{
    const s=payload('rpg',kit);
    assert.deepEqual(s,computeStats('rpg',{kit}));
    return s;
  });
  const [og,pg,tbg]=rounds;
  assert.deepEqual(rounds.map(s=>s.ammo),['blast','antiArmor','thermobaric']);
  assert.ok(og.blastRadius>tbg.blastRadius && tbg.blastRadius>pg.blastRadius);
  assert.ok(pg.penetration>tbg.penetration && tbg.penetration>og.penetration);
  assert.equal(tbg.trajectory,'arc');
  assert.equal(new Set(rounds.map(s=>s.armDistance)).size,3);
});

test('P90 顶匣、托底与消音前段独立，禁用普通弹鼓与枪托',()=>{
  const gear={kit:'KIT-SMG-04',mag:'KIT-SMG-04-TOP',stock:'KIT-SMG-04-PAD'};
  assert.deepEqual(normalizeKit('p90',gear),gear);
  const s=computeStats('p90',gear), base=computeStats('p90');
  assert.ok(s.suppressed && s.mag===50 && s.reload<base.reload && s.recoilV<base.recoilV);
  assert.deepEqual(normalizeKit('p90',{mag:'drum',stock:'heavy'}),{});
  assert.equal(Object.keys(normalizeKit('p90',{...gear,laser:'tac',optic:'holo',rear:'rubber'})).length,5);
});

test('鸟笼仅适配非重型步枪接口，保留重型消音器',()=>{
  for(const w of Object.values(WEAPONS)){
    const heavy=w.sockets.includes('heavy');
    assert.equal(attachmentAllowed(w.id,'muzzle','MZL-01'),w.sockets.includes('rifle') && !heavy,w.id);
    if(heavy) assert.ok(attachmentAllowed(w.id,'muzzle','MZL-08'),w.id);
  }
});
