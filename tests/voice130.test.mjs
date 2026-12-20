import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Audio} from '../js/audio.js';
import {MPMatch} from '../js/mp.js';
import {NetMatch} from '../js/netmatch.js';
const spoken=[];
globalThis.window={speechSynthesis:{getVoices:()=>[{lang:'zh-CN',name:'test'}],speak:u=>spoken.push(u.text),cancel(){}}};
globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
function match(Type){
 spoken.length=0;const audio=new Audio(),stats={kills:0,streak:0,score:0},pos=new Vector3(),popups=[];
 const game={time:1,audio,hud:{popup:s=>popups.push(s)},player:{stats,pos,hasPerk:()=>false}};
 const mode=Object.assign(Object.create(Type.prototype),{game,lastKillTimes:[],chargeStreak(){}});
 return {game,audio,stats,popups,kill:()=>mode.playerKill({pos},'制导导弹',false,{explosive:true})};
}
for(const Type of [MPMatch,NetMatch])test(Type.name+' missile burst keeps score and popups but coalesces speech',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {game,stats,popups,kill}=match(Type);
 for(let i=0;i<20;i++)kill();
 t.mock.timers.tick(1000);assert.deepEqual(spoken,['双杀','无人可挡']);
 assert.equal(stats.kills,20);assert.equal(stats.score,2000+50*(20*21/2-1));
 assert.equal(popups.filter(s=>s.startsWith('无人可挡')).length,15);
 game.time+=5;kill();kill();kill();t.mock.timers.tick(1000);
 assert.deepEqual(spoken.slice(2),['双杀','三杀']);
});
test('voice off cancels pending peak and does not replay stale kills',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {kill,audio}=match(MPMatch);
 kill();kill();kill();kill();audio.stopVoice();t.mock.timers.tick(2000);assert.deepEqual(spoken,['双杀']);
});
