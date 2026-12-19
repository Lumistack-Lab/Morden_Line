import test from 'node:test';
import assert from 'node:assert/strict';
import {deploy} from '../js/field.js';
import {DEFAULT_CLASSES} from '../js/data.js';
test('12 vs 13, FFA, dead soldiers and equipment',()=>{
 const g={mode:{},player:{team:'A'},world:{half:32,boxes:[]},entities:[]};
 g.entities=[g.player,{team:'B',alive:true,pos:{x:2,z:0}},...Array.from({length:10},()=>({alive:false})),{isTurret:true},{isAir:true}];
 assert.match(deploy(g,0,0).error,/12/);g.mode.ffa=true;assert.ok(!deploy(g,0,0).error);
 g.mode.ffa=false;g.entities.push({});assert.ok(!deploy(g,0,0).error);assert.ok(deploy(g,36,0).error);
});
test('codes include weapons, attachments, gear, blade; invalid codes rejected',async()=>{
 const {encodeKit,decodeKit}=await import('../js/kitCode.js');
 for(const cls of DEFAULT_CLASSES){const c={...cls,blade:'k24'};assert.deepEqual(decodeKit(encodeKit(c)),c);}
 assert.throws(()=>decodeKit('MF1-broken'));assert.throws(()=>decodeKit(encodeKit({...DEFAULT_CLASSES[0],primary:'missing'})));
});
