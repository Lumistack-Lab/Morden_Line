// Isolated Playwright profile. The HTTP origin is local only: no live rooms or real profiles.
import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{}),args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:944,height:640}});
const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error' && !m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,550))});
await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  const local=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(url.host!=='127.0.0.1:18339'||!(/^(js|lib)\/[A-Za-z0-9_.\/-]+$|^(index.html|style.css|package.json)$/.test(local)))return route.abort();
  try {const file=new URL(local,root);if(!file.href.startsWith(root.href))return route.abort();await route.fulfill({path:fileURLToPath(file)});} catch {await route.abort();}
});
// Upgrade a 1.1.4-shaped fixture once; no browser profile or live save is opened.
await page.addInitScript(()=>{
 if(localStorage.getItem('mf_settings'))return;
 localStorage.setItem('mf_settings',JSON.stringify({quality:'lite',renderScale:.5,voice:false,binds:{reload:'KeyP',support:'KeyG',throwSlot:'Digit3',ping:'KeyT'}}));
 localStorage.setItem('mf_profile',JSON.stringify({classes:[{name:'夜勤一组',primary:'m4',secondary:'m1911',pcamo:'gold',patt:{optic:'holo',under:'vgrip',muzzle:'comp',laser:'tac',barrel:'long'}}],xp:13457,campaignBest:272,selClass:0,streaks:['uav','cluster','heli']}));
});
try{
 page.on('console',m=>{if(m.text().startsWith('equipment '))console.log(m.text())});
 await page.goto('http://127.0.0.1:18339/');
 await page.waitForFunction(()=>window.game?.state==='menu'||document.getElementById('loadText').textContent.includes('初始化失败'),null,{timeout:48000});
 console.log(await page.evaluate(()=>[document.title,game.state,document.getElementById('loadText').textContent]));
 const legacy=await page.evaluate(()=>({profile:game.profile,binds:game.settings.binds}));
 assert.equal(legacy.profile.classes[0].name,'夜勤一组');assert.equal(legacy.profile.classes[0].pcamo,'gold');
 assert.equal(legacy.profile.xp,13457);assert.equal(legacy.profile.campaignBest,272);
 assert.deepEqual(legacy.profile.classes[0].patt,{optic:'holo',under:'vgrip',muzzle:'comp',laser:'tac',barrel:'long'});
 assert.equal(legacy.binds.reload,'KeyP');assert.equal(legacy.binds.ping,'KeyT');assert.equal(legacy.binds.device,'');
 assert.equal(legacy.binds.blade,'Digit3');assert.equal(legacy.binds.throwSlot,'Digit7');
 await page.evaluate(()=>{game.menu.lobby.enemies=31;game.menu.showLobby();window.confirm=()=>{window.nativePrompt=true;return false;};});
 await page.locator('[data-a=go]').click();
 assert.equal(await page.evaluate(()=>!!window.nativePrompt),false);
 const warning=page.locator('#aiLimit');assert.match(await warning.innerText({timeout:2500}),/36/);
 await page.keyboard.press('Escape');assert.equal(await warning.count(),0);
 assert.equal(await page.evaluate(()=>game.menu.screen),'lobby');
 await page.locator('[data-a=go]').click();await warning.locator('[data-cancel]').click();
 assert.equal(await page.evaluate(()=>game.menu.lobby.enemies),31);
 await page.evaluate(()=>{delete window.confirm;game.menu.lobby.enemies=6;});
 const before=await page.evaluate(()=>{game.menu.showLobby();const box=document.querySelector('input[data-k=time]');box.value='';box.dispatchEvent(new Event('input'));const blank=box.value;box.value='721';box.dispatchEvent(new Event('change'));const mins=game.menu.lobby.time;game.menu.showLoadouts('lobby'); const r=document.querySelector('[data-a=back]').getBoundingClientRect();return {blank,mins,back:[r.x,r.y,r.bottom],screen:game.menu.screen};});
 console.log(before);assert.equal(before.blank,'');assert.equal(before.mins,721);
 await page.locator('[data-a=back]').click({timeout:3500});assert.equal(await page.evaluate(()=>game.menu.screen),'lobby');await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>game.menu.screen),'main');
 await page.evaluate(()=>game.menu.showLoadouts('main'));
 await page.locator('[data-knife]').click({timeout:5000});assert.equal(await page.locator('[data-finish]').count(),30);
 await page.locator('[data-finish=k45]').click();await page.locator('.bladeApply').click();
 assert.equal(await page.evaluate(()=>game.profile.classes[game.menu.selClass].blade),'k45');
 await page.locator('[data-g=primary]').click();assert.equal(await page.locator('[data-workbench]').count(),1);
 const stage=page.locator('.bench-stage');await stage.hover();await page.mouse.wheel(14,95);
 await page.waitForFunction(()=>game.menu.camTarget.pos.z>2);
 assert.equal(await page.locator('#menu>.screen').evaluate(el=>el.scrollTop+el.scrollLeft),0);
 const original=await page.evaluate(()=>JSON.stringify(game.profile.classes[game.menu.selClass].patt));
 if(process.env.MF_CAPTURE){
   await page.setViewportSize({width:1350,height:810});await page.waitForTimeout(1500);
   await page.screenshot({path:process.env.MF_CAPTURE+'/smith.png'});
 }
 await page.locator('[data-clear-kit]').click();await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(()=>JSON.stringify(game.profile.classes[game.menu.selClass].patt)),original);
 await page.locator('[data-g=primary]').click();await page.locator('[data-clear-kit]').click();
 await page.locator('[data-bay=optic]').click();await page.locator('[data-part]:not([disabled])').first().click();
 await page.locator('[data-save-kit]').click();assert.ok(await page.evaluate(()=>game.profile.classes[game.menu.selClass].patt.optic));
 await page.evaluate(()=>game.menu.showSettings('main'));
 await page.locator('[data-a=fullscreen]').click({timeout:4000});await page.waitForFunction(()=>!!document.fullscreenElement,null,{timeout:3500});
 await page.locator('[data-a=fullscreen]').click();await page.waitForFunction(()=>!document.fullscreenElement);
 await page.locator('[data-t=quiet] [data-v="1"]').click({timeout:3000});
 assert.ok(await page.evaluate(()=>getComputedStyle(document.getElementById('popups')).display==='none'));
 await page.locator('[data-t=toggleAim] [data-v="1"]').click();
 await page.evaluate(()=>speechSynthesis.getVoices());await page.waitForTimeout(350);
 const voices=await page.evaluate(()=>speechSynthesis.getVoices().filter(v=>v.lang.startsWith('zh')).map(v=>v.name));
 await page.locator('[data-bank]').selectOption('tower');await page.locator('[data-a=back]').click();
 assert.equal(await page.evaluate(()=>game.settings.voiceBank),'tower');console.log('Mandarin system voices',voices);
 await page.evaluate(()=>game.menu.showKeybinds('main'));
 await page.click('[data-bind=light]');await page.keyboard.press('KeyP');
 const conflict=page.locator('#kbConflicts');assert.ok(await conflict.isVisible());
 assert.match(await conflict.innerText(),/换弹.*切换枪灯/);
 assert.deepEqual(await page.evaluate(()=>[game.bindOf('reload'),game.bindOf('light')]),['KeyP','KeyP']);
 const checkpoint=await page.evaluate(()=>({profile:game.profile,binds:game.settings.binds,voice:game.settings.voiceBank}));
 await page.reload();await page.waitForFunction(()=>window.game?.state==='menu',null,{timeout:48000});
 const restored=await page.evaluate(()=>({profile:game.profile,binds:game.settings.binds,voice:game.settings.voiceBank}));
 assert.ok(await page.evaluate(()=>game.settings.toggleAim));await page.evaluate(()=>{game.settings.toggleAim=false;});
 assert.deepEqual(restored,checkpoint);console.log('legacy → save → reload: profile, blade, loadout, custom shortcuts and voice match');
 await page.evaluate(()=>game.menu.showKeybinds('main'));assert.ok(await conflict.isVisible());
 await page.click('[data-bind=light]',{button:'right'});assert.ok(await conflict.isHidden());
 assert.equal(await page.evaluate(()=>game.bindOf('reload')),'KeyP');
 await page.evaluate(()=>{game.setBind('light','KeyL');game.menu.showMain()});
 for(const size of [{width:800,height:510},{width:1280,height:720}]){
   await page.setViewportSize(size);
   for(const type of ['Campaign','Training','Lobby','Settings']){
    await page.evaluate(t=>game.menu['show'+t]('main'),type);
    const back=page.locator('.navReturn');await back.click({timeout:4500});assert.equal(await page.evaluate(()=>game.menu.screen),'main');
   }
 }
 await page.setViewportSize({width:800,height:510});
 const gameplay=await page.evaluate(async()=>{
   const g=window.game;
   g.renderer.setAnimationLoop(null);
   await g.startGame('mp',{map:'neon',mode:'tdm',diff:-1,allies:0,enemies:0,timeLimit:721});
   const {order}=await import('./js/orders.js'),{deploy}=await import('./js/field.js');
   g.paused=false;g.menu.hide();const p=g.player,w=p.ws;
   const step=(i={})=>g.update(1/60,{mdx:0,mdy:0,streak:-1,...i});
   for(let j=0;j<36;j++)step();step({nvgPressed:true});
   const night=g.nvg&&g.grade.uniforms.nvg.value===1;
   const roof=deploy(g,-36,-18,'roof'),inside=deploy(g,-36,-18,'inside');
   const {WEAPONS,ATTACHMENTS,attachmentAllowed}=await import('./js/data.js');
   const {carryFactor}=await import('./js/field.js');
   const equip=(id,att={})=>{w.replaceSlot(0,{id,att});for(let k=0;k<32;k++)step();};
   const origin=p.pos.clone(),yaw=p.yaw,pitch=p.pitch;
   const reset=()=>{p.pos.copy(origin);p.vel.setScalar(0);p.yaw=yaw;p.pitch=pitch;p.onGround=true;p.prone=p.crouching=p.sliding=p.sprinting=false;p.crouchT=0;};
   const speeds=[];
   for(const [id,att] of [['m4',{}],['m4',{optic:'OPT-08'}],['m249',{kit:'KIT-MG-01'}],['m1911',{}]]){
     reset();equip(id,att);const s=w.w.stats, measured=[];
     for(const stance of ['walk','sprint','crouch','prone']){
       reset();p.prone=stance==='prone';p.crouching=stance==='crouch';p.crouchT=+p.crouching;p.sprintLock=0;
       const input={fwd:true,sprint:stance==='sprint'};
       for(let k=0;k<45;k++){p.pos.copy(origin);step(input);}
       const v=Math.hypot(p.vel.x,p.vel.z),base={walk:4.7*s.mobility,sprint:7.1*s.mobility*(p.hasPerk('doubletime')?1.08:1),crouch:2.4*(p.hasPerk('doubletime')?1.3:1),prone:1.1}[stance];
       const target=base*carryFactor(s.weight)*p.gearSpeed;
       if(Math.abs(v-target)>.012 || !Number.isFinite(v))throw Error(`${id} ${stance}: ${v} vs ${target}`);
       measured.push(+v.toFixed(3));
     }
     speeds.push([id,s.weight,...measured]);
   }
   reset();
   const gl=g.renderer.getContext();let optics=0,alternates=0;
   for(const item of ATTACHMENTS.optic){
     const holder=Object.keys(WEAPONS).find(id=>attachmentAllowed(id,'optic',item));
     equip(holder,{optic:item.id});
     for(let k=0;k<56;k++)step({ads:true});
     const checkGlass=()=>{
       const expected=w.viewOptic,high=['sniper','acog','thermal'].includes(expected);
       const masked=high||(!!w.w.alt&&expected!=='iron');
       const scope=!masked?null:(w.w.alt&&expected==='reddot'?'reflex':expected);
       const legacy=masked&&!w.usesOpticLens&&expected!=='iron';
       if(g.scopeState!==scope || w.holder.visible===legacy || w.adsT<.99 || !Number.isFinite(g.camera.fov))throw Error('遮挡或 FOV '+item.id);
       if(w.w.info.ironParts?.some(part=>part.visible))throw Error('机瞄泄漏 '+item.id);
       if(w.usesOpticLens&&w.w.info.opticParts?.some(part=>part.visible))throw Error('镜体未收起 '+item.id);
       g.renderPass.scene=g.scene;g.renderPass.camera=g.camera;g.vmPass.enabled=true;
       g.updateOpticPass();g.updateLensPass();
       if((expected==='thermal')!==(g.grade.uniforms.thermal.value===1))throw Error('热像 '+item.id);
       g.composer.render(1/60);
       if(gl.getError()!==gl.NO_ERROR)throw Error('GL '+item.id);
     };
     checkGlass();optics++;
     if(w.w.stats.altOptic){const prev=w.zoomPower;step(w.adjustable?{ads:true,zoomStep:0}:{ads:true,changeOptic:true});step({ads:true});checkGlass();if(w.adjustable&&prev===w.zoomPower)throw Error('变倍无效');alternates++;}
   }
   equip('m4',{under:'UB-05',laser:'IL-05',optic:'OPT-06'});step({lightPressed:true,crouchPressed:true});for(let i=0;i<26;i++)step();
   const lamp=w.w.lamp,devices=lamp.visible && w.w.braced && w.w.fold>.91;
   const hints=document.getElementById('equipRow').textContent;
   step({blade:true});for(let k=0;k<19;k++)step();const stowed=!lamp.visible&&!w.w.laserDot.visible;
   reset();equip('m4',{barrel:'short'});step({fwd:true,sprint:true});const shots=p.stats.shots;
   step({fire:true});const windup=p.stats.shots===shots;
   for(let i=0;i<14;i++)step({fire:true});const sprintFire=windup && p.stats.shots>shots;
   reset();equip('ksg',{kit:'KIT-SG-09'});const initial=w.w.mag;step({devicePressed:true});for(let i=0;i<28;i++)step();
   const split=w.w.stats.pellets===1 && w.w.mag===initial;step({fire:true});for(let i=0;i<53;i++)step();
   step({devicePressed:true});for(let i=0;i<28;i++)step();const twin=split && w.w.mag===initial-1 && w.w.stats.pellets>1;
   const advance=n=>{for(let i=0;i<n;i++)step();};
   const swapBack=()=>{step({slot2:true});advance(55);if(w.cur!==1)throw Error('副武器未切出');step({slot1:true});advance(55);};
   const feed=w.w;feed.mag=feed.leftCount;const remaining=feed.mag,spare=feed.reserve;
   step({devicePressed:true});advance(28);step({fire:true});step();
   if(feed.mag!==remaining || !feed.tube)throw Error('空仓跨仓扣弹');
   step({reloadPressed:true});if(w.state!=='reload')throw Error('双仓未开始装填');swapBack();
   if(feed.mag!==remaining || feed.reserve!==spare || feed.leftCount!==remaining)throw Error('中断装填改变余弹');
   step({devicePressed:true});advance(28);step({fire:true});
   if(feed.mag!==remaining-1 || feed.leftCount!==remaining-1)throw Error('切回有弹仓未正常扣弹');
   reset();equip('dp12',{kit:'KIT-SG-10'});step({fire:true});const firstCycle=w.cycleT;swapBack();step({fire:true});const pair=firstCycle<=0 && w.cycleT>0 && w.w.mag===w.w.stats.mag-2;
   reset();equip('m16',{kit:'KIT-AR-03'});step({devicePressed:true});const aux=w.w.aux===0 && g.projectiles.some(o=>o.type==='rocket');
   advance(42);const activeShots=new Set(g.projectiles);step({devicePressed:true});
   if(w.w.aux!==0 || g.projectiles.some(o=>o.type==='rocket'&&!activeShots.has(o)))throw Error('空下挂重复发射');
   console.log('equipment',JSON.stringify({speeds,optics,alternates,devices,hints,stowed,sprintFire,twin,pair,aux}));
   reset();p.hp=p.maxHp;equip('m4');
   step({blade:true});for(let j=0;j<17;j++)step();step({fire:true});const knife=w.knifeRig.visible&&!w.holder.visible&&w.state==='melee';
   for(let j=0;j<40;j++)step();step({slot1:true});for(let j=0;j<36;j++)step();
   g.settings.toggleAim=true;const result=order(g,'/weapon awp');for(let j=0;j<32;j++)step();step({adsPressed:true});advance(60);const scope=[g.scopeState,w.zoomPower];
   g.input.wheel=-1;const focus=g.snapshotInput();if(focus.swapPressed||focus.zoomStep!==1)throw Error('wheel conflict');
   step(focus);g.input.wheel=1;step(g.snapshotInput());g.input.pressed.KeyV=true;const keyZoom=g.snapshotInput();if(keyZoom.meleePressed||keyZoom.zoomStep!==0)throw Error('V conflict');step(keyZoom);step();scope.push(w.zoomPower);step({fire:true,firePressed:true});const cycle=w.cycleT;advance(8);if(g.scopeState!=='sniper'||w.adsT<.99)throw Error('开火退镜');g.settings.toggleAim=false;
   for(let j=0;j<112;j++)step();step({reloadPressed:true});for(let j=0;j<50;j++)step();const hand=w.w.rig.active;for(let j=0;j<260;j++)step();const reloaded=w.w.mag===w.w.stats.mag;
   p.lethal={id:'frag',name:'破片',count:2,max:2};step({lethalPressed:true});step({fire:true,firePressed:true});for(let j=0;j<40;j++)step({fire:true});
   const pin=document.querySelector('#pinTimer b').textContent,arc=g.throwArc.points;step();const fuse=g.projectiles.at(-1)?.fuse;
   const start=p.pos.clone();order(g,'/gamemode spectator');for(let j=0;j<25;j++)step({fwd:true});const flew=p.pos.distanceTo(start)>1;order(g,'/gamemode survival');const returned=p.pos.distanceTo(start)<.001;
   const mode=g.mode;g.mode={...mode,isNet:true,update(){this.calls=(this.calls||0)+1;}};g.paused=true;g._pendingFrameDt=.04;g.input.keys.KeyW=true;const old=p.pos.clone();g.frame();
   const suspended=g.mode.calls===1&&p.pos.distanceTo(old)===0;g.mode=mode;g.paused=false;
   p.takeDamage(99999,{attacker:p,weapon:'test'});advance(550);if(p.alive)throw Error('timed respawn');
   g.openTacMap();g.deployLayer='roof';g.pickRedeploy(roof.x,roof.z);if(!g.redeployAt)throw Error('missing marker');
   window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));g.update(.016,g.snapshotInput());
   if(g.tacOpen||!p.alive||g.redeployAt||Math.abs(p.pos.y-roof.y)>.2)throw Error('map deployment');
   if(!order(g,'/summon enemy 2').ok||g.bots.length<2||!order(g,'/points 5000').ok||!order(g,'/score 50').ok||g.mode.balance()!==5000)throw Error('commands');
   advance(240);if(g.bots.some(b=>!Number.isFinite(b.pos.x+b.yaw+b.pitch+b.hp)))throw Error('AI movement');
   return {speeds,optics,alternates,devices,hints,stowed,sprintFire,twin,pair,aux,night,roof,inside,knife,order:result.ok,scope,cycle,hand,reloaded,pin,arc,fuse,flew,returned,suspended};
 });
 console.log('scene checks',gameplay);
 assert.equal(gameplay.optics,22);assert.ok(gameplay.alternates>=7);
 assert.ok(gameplay.speeds[0][2]>gameplay.speeds[1][2] && gameplay.speeds[1][2]>gameplay.speeds[2][2]);
 for(const name of ['devices','stowed','sprintFire','twin','pair','aux','night','knife','order','hand','reloaded','flew','returned','suspended'])assert.ok(gameplay[name],name);
 assert.ok(gameplay.roof.y>gameplay.inside.y);assert.deepEqual(gameplay.scope,['sniper',3.2,8]);assert.ok(gameplay.cycle>0 &&gameplay.arc>1 && gameplay.fuse<3 && gameplay.pin.length>2);
 await page.keyboard.press('Slash');assert.equal(await page.evaluate(()=>game.menu.screen),'orders');await page.locator('.ops input').fill('/kit');await page.locator('.ops input').press('Enter');assert.equal(await page.evaluate(()=>game.menu.screen),'loadout');await page.waitForFunction(()=>!document.pointerLockElement,null,{timeout:2500});await page.locator('[data-a=applyKit]').click({timeout:5000});assert.equal(await page.evaluate(()=>game.editingKit),false);
 assert.match(gameplay.hints,/枪灯/);assert.match(gameplay.hints,/脚架/);
 assert.deepEqual(errors,[]);
}finally {console.log('browser errors:',errors.slice(0,4));await browser.close()}