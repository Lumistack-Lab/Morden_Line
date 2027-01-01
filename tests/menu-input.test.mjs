import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {mapFrame} from '../js/field.js';
import {Menu} from '../js/menu.js';
import {consolePanel} from '../js/orders.js';
import {DEFAULT_BINDS,BIND_EXTRA} from '../js/keybinds.js';

// Load the actual Game methods without booting WebGL or reading a profile.
const src=readFileSync(new URL('../js/main.js',import.meta.url),'utf8');
const gameClass=src.slice(src.indexOf('class Game {'),src.indexOf('function buildName'));
function setup(t,binds={}) {
  const listeners={}, canvas={}, noop=()=>{};
  const window={addEventListener(type,fn){listeners[type]=fn;}};
  const element=()=>({addEventListener:noop,append:noop,focus:noop,setSelectionRange:noop,
    classList:{add:noop,remove:noop,toggle:noop}});
  const document={pointerLockElement:canvas,exitPointerLock(){this.pointerLockElement=null;},
    createElement:element,getElementById:element,addEventListener:noop};
  globalThis.document=document;
  t.after(()=>{delete globalThis.document;});
  const Game=runInNewContext(`(${gameClass})`,{window,document,BIND_EXTRA,consolePanel,mapFrame});
  const g=Object.assign(Object.create(Game.prototype),{canvas,state:'play',paused:false,
    settings:{binds:{...DEFAULT_BINDS,...binds}},input:{keys:{},pressed:{},buttons:0},
    player:{alive:true,ws:{w:{id:'m4'},cancelThrow:noop}},profile:{classes:[]},mode:{canChangeClass:true},
    wheel:{cancel:noop},hud:{popup:noop},lock:noop,world:{def:{}},zoneDial:{reset:noop},
    tacEl:element(),setTacMode:noop,drawTacMap:noop});
  const nodes={};
  g.menu=Object.assign(Object.create(Menu.prototype),{game:g,overlayOpen:false,on:noop,
    render(html,style,screen){this.screen=screen;return {querySelector:s=>nodes[s]??=element()};},
    hide(){this.screen=null;this.overlayOpen=false;},resume(){g.pause(false);}});
  g.setupInput();
  const key=code=>{
    if(code==='Escape' && g.menu.back())return;
    listeners.keydown({code,preventDefault:noop});listeners.keyup({code});
  };
  const mouse=(button,target=canvas)=>listeners.mousedown({button,target,preventDefault:noop});
  return {g,key,mouse,nodes};
}

test('dead: C cannot replace pause and strand the game after Escape',t=>{
  const {g,key}=setup(t);
  g.dead=true;g.player.alive=false;g.pause(true);g.menu.pauseAt=-1000;
  key('KeyC');key('Escape');
  assert.equal(g.paused,false);
  key('KeyC');assert.equal(g.menu.screen,'classSelect');
  key('Escape');assert.equal(g.menu.overlayOpen,false);
});

test('mouse orders consume the press and remain local only',t=>{
  const {g,mouse}=setup(t,{commands:'Mouse3'});
  g.mode.isNet=true;mouse(3);
  assert.equal(g.menu.overlayOpen,false);assert.equal(g.input.buttons,0);
  g.mode.isNet=false;mouse(3);
  assert.equal(g.menu.screen,'orders');assert.equal(g.input.buttons,0);
  assert.equal(g.input.pressed.Mouse3,undefined);
});

test('mouse map opens under lock and toggles back after unlock',t=>{
  const {g,mouse}=setup(t,{map:'Mouse4'});
  mouse(4);assert.equal(g.tacOpen,true);assert.equal(g.input.buttons,0);
  mouse(4,g.tacEl);assert.equal(g.tacOpen,false);assert.equal(g.paused,false);
});

for(const text of ['/','', 'help','/help','/help weapon']) {
  test(`submit ${JSON.stringify(text)} keeps help open; successful action resumes`,t=>{
    const {g,key,nodes}=setup(t);key('Slash');
    const submit=value=>{nodes.input.value=value;nodes.form.onsubmit({preventDefault(){}});};
    submit(text);
    assert.match(nodes.output.textContent,/\/gamemode/);
    assert.equal(g.menu.screen,'orders');assert.equal(g.paused,true);
    submit('/god on');assert.equal(g.manualGod,true);assert.equal(g.paused,false);
  });
}

test('space confirms death map deployment once, without jumping',t=>{
 const {g,key}=setup(t);g.dead=true;g.player.alive=false;g.mode.respawns=[{e:g.player}];g.openTacMap();key('Space');
 assert.equal(g.tacOpen,false);assert.equal(g.input.pressed.deploy,true);assert.ok(!g.input.pressed.Space);
});

test('shared key triggers all actions and unbinding removes only the chosen one',t=>{
 const {g}=setup(t);g.saveSettings=g.syncKeyHints=()=>{};
 g.setBind('jump','KeyR');g.setBind('light','KeyR');g.input.pressed.KeyR=true;
 assert.equal(g.bindOf('reload'),'KeyR');assert.ok(['jump','light','reload'].every(k=>g.tapped(k)));
 g.setBind('jump','');assert.ok(g.tapped('light')&&g.tapped('reload')&&!g.tapped('jump'));
 g.setBind('jump','ShiftRight');g.input.keys.ShiftRight=true;assert.ok(g.down('sprint')&&g.down('jump'));
});
