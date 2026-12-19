import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as audio from '../js/audio.js';
import {Menu} from '../js/menu.js';
test('voice banks pick different Mandarin performers even when the default voice comes first',()=>{
 assert.equal(typeof audio.selectSpeaker,'function');
 const voices=['Huihui','Xiaoxiao Natural','Yunxi Natural'].map(name=>({name,lang:'zh-CN'}));
 assert.equal(audio.selectSpeaker(voices,'field'),voices[2]);assert.equal(audio.selectSpeaker(voices,'tower'),voices[1]);
 assert.equal(audio.selectSpeaker([voices[0]],'field'),voices[0]);
});
test('visible back and Esc share a single route, including nested modals',()=>{
 assert.equal(typeof Menu.prototype.bindBack,'function');
 let count=0;const m=Object.create(Menu.prototype);m.screen='settings';m.settingsFrom='pause';m.showPause=()=>count++;
 assert.ok(m.back());assert.equal(count,1);m._pickerClose=()=>count+=10;m.back();assert.equal(count,11);
});

import * as session from '../js/keybinds.js';
test('legacy default 3 transfers to blade without overwriting unrelated custom keys',()=>{
 assert.equal(session.DEFAULT_BINDS.blade,'Digit3');assert.equal(session.sanitizeBinds({throwSlot:'Digit3',support:'KeyG'}).throwSlot,'Digit7');
 assert.equal(session.sanitizeBinds({throwSlot:'KeyP',reload:'Digit3',support:'KeyG'}).blade,'');
});
