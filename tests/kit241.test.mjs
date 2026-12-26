import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CLASSES} from '../js/data.js';
import * as codes from '../js/kitCode.js';

test('single gun code only replaces the specified slot and stays separate from MF1', () => {
  const [source,target]=structuredClone(DEFAULT_CLASSES);
  source.scamo='gold'; source.satt={muzzle:'suppressor'};
  const before=structuredClone(target);
  const code=codes.encodeGun(source,'secondary');
  assert.deepEqual(codes.withGunCode(target,'secondary',code),
    {...before,secondary:source.secondary,satt:source.satt,scamo:'gold'});
  assert.deepEqual(target,before);
  assert.throws(()=>codes.withGunCode(target,'primary',code));
  assert.throws(()=>codes.decodeKit(code));
  const full=codes.encodeKit(source);
  assert.deepEqual(codes.decodeKit(full),source);
  assert.throws(()=>codes.decodeGun(full));
  const primary=codes.encodeGun(source,'primary');
  assert.throws(()=>codes.withGunCode(target,'secondary',primary));
  target.perks[0]='overkill';
  assert.deepEqual(codes.withGunCode(target,'secondary',primary).satt,source.patt);
  assert.throws(()=>codes.withGunCode({...source,perks:target.perks},'secondary',primary));
  for(const gun of [['m4',{fake:'x'},'none'],['m4',{},'fake'],['constructor',{},'none']]){
    assert.throws(()=>codes.decodeGun('MFG1-'+Buffer.from(JSON.stringify(gun)).toString('base64url')));
  }
});

import {Menu} from '../js/menu.js';

test('training uses an unequipped class and unsaved secondary, without changing profile', async () => {
  const profile={selClass:0,classes:structuredClone(DEFAULT_CLASSES)},before=structuredClone(profile);
  const draft={ci:1,which:'secondary',id:profile.classes[1].secondary,att:{muzzle:'suppressor'},camo:'gold'};
  const game={profile,async startGame(kind,cfg){
    assert.equal(kind,'training');assert.equal(cfg.map,'range');
    this.mode={kind,cfg,loadout:c=>c};
    this.player={equip(c){this.kit=c;},ws:{switchTo(i){this.cur=i;}}};
  }};
  await Menu.prototype.tryGunAtRange.call({game},draft);
  assert.deepEqual(game.player.kit,{...before.classes[1],satt:draft.att,scamo:'gold'});
  assert.equal(game.player.ws.cur,1);
  assert.deepEqual(profile,before);
});

test('cross, T and circle share uncapped geometry and respect movement and one-sided outlines', async () => {
  const {drawReticle}=await import('../js/reticle.js');
  const ink=(settings,spread=0)=>{
    const boxes=[],arcs=[];
    const ctx={save(){},restore(){},beginPath(){},fill(){},globalAlpha:1,
      fillRect(...v){boxes.push([this.fillStyle,...v]);},arc(...v){arcs.push([this.fillStyle,...v]);}};
    drawReticle(ctx,0,0,settings,spread);
    return {boxes,arcs};
  };
  const plain={crosshairDot:false,crosshairOutline:false};
  assert.equal(ink(plain).boxes.length,4);
  const t={...plain,crosshairShape:'t',crosshairSize:75,crosshairThickness:12,crosshairGap:24};
  const {boxes}=ink(t,8);
  assert.equal(boxes.length,3);
  assert.ok(boxes.some(([,x,y,w,h])=>x===32&&y===-6&&w===75&&h===12));
  assert.ok(boxes.every(([,x,y])=>y>=-6));
  assert.deepEqual(ink({...t,crosshairDynamic:false},8),ink(t,0));
  const side=ink({...t,crosshairOutline:true,crosshairOutlineColor:'#123abc',crosshairOutlineThickness:3,crosshairOutlineSide:'top'});
  assert.equal(side.boxes.filter(([color,x,y,w,h])=>color==='#123abc'&&h===3).length,3);
  const ring={...t,crosshairShape:'circle'};
  assert.equal(ink(ring).boxes.length,0);
  assert.equal(ink(ring,8).arcs[0][3]-ink(ring).arcs[0][3],8);
});

test('settings offer distinct categories, number inputs without a maximum and a motion preview', t => {
  const previous=globalThis.document;
  globalThis.document={fullscreenElement:null};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
  let html;
  const rendered=new Error('markup captured');
  const menu={game:{settings:{sens:1,adsSens:1}},setCam(){},render(markup){html=markup;throw rendered;}};
  assert.throws(()=>Menu.prototype.showSettings.call(menu,'main'),e=>e===rendered);
  for(const group of ['display','controls','audio','reticle'])assert.ok(html.includes(`data-category="${group}"`));
  for(const k of ['crosshairSize','crosshairGap','crosshairThickness','crosshairOutlineThickness']){
    const field=html.match(new RegExp(`<input[^>]*data-k="${k}"[^>]*>`))?.[0];
    assert.match(field,/type="number"/);
    assert.doesNotMatch(field,/\bmax=/);
  }
  assert.match(html,/data-motion/);
});
