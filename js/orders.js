// Local sandbox commands: fixed verbs only. No console, remote messages, scripting or arbitrary property access.
import * as THREE from 'three';
import * as db from './data.js';
const success=message=>({ok:true,message}),fail=message=>({ok:false,message});
const names={survival:'常规',creative:'创造',spectator:'旁观'};
const modes={'0':'survival','1':'creative','3':'spectator','生存':'survival','常规':'survival','创造':'creative','旁观':'spectator'};
const help='/kill 或 /redeploy 重新部署　 /gamemode creative | spectator | survival　 /god on|off　 /health infinite|normal　 /fly on|off　 /weapon 型号 [1|2]　 /attach 槽位 配件ID|off　 /perk 技能ID　 /kit　 /ammo　 /summon enemy|ally|heli [数量]　 /points 或 /score 数值（+增加、-减少、无符号设定）';
export function resetOrders(g){
  g.godMode=g.manualGod=g.infiniteHealth=g.flyMode=g.editingKit=false;
  g.playMode='survival';
  if(g.player)g.player.targetable=true;
  if(typeof document!=='undefined')document.getElementById('orderStatus')?.replaceChildren();
}
function setMode(g,mode) {
  if(!Object.hasOwn(names,mode))return fail('可选：survival、creative 或 spectator');
  const p=g.player;
  if(p.mounted)g.mode.stations?.leave(p);
  p.stowChute?.();p.ws.cancelThrow();p.ws.clearZoom();p.ride=null;p.vault=null;
  p.eyeSmooth=p.pos.y+1.62;
  p.sprinting=p.sliding=p.crouching=p.prone=false;p.vel.setScalar(0);
  g.playMode=mode;g.flyMode=mode!=='survival';g.godMode=g.manualGod||g.flyMode;
  p.targetable=mode!=='spectator';
  return success(names[mode]+(g.flyMode?' · 空格升高 / Ctrl 下降 / Shift 加速':''));
}
function find(list,id){return list.find(w=>[w.id,w.ref,w.name].some(n=>n && n.toLowerCase()===id.toLowerCase()));}
export function order(g,raw) {
  if(/^\/?(?:kill|redeploy)$/i.test(String(raw).trim())){
    if(!g.player?.alive||!Array.isArray(g.mode?.respawns)||g.state!=='play'||g.ending||g.mode.over)return fail('请在已部署的对战中使用');
    const p=g.player;
    const ok=p.takeDamage(1e6,{attacker:null,weapon:'重新部署',redeploy:true});
    return ok?success('已撤回 · 选配装或地图部署点，按空格重返战场'):fail('当前无法重新部署');
  }
  if(!g.mode || g.mode.isNet || g.state!=='play' || g.ending)return fail('仅限本地对局');
  const p=g.player;
  const [op,...args]=String(raw).slice(0,150).trim().replace(/^\//,'').split(/\s+/);
  const [a='',b='']=args;
  if(op==='help'||!op)return {ok:true,message:help,keepOpen:true};
  if(!p?.alive)return fail('请先部署');
  if(op==='gamemode'||op==='mode')return setMode(g,Object.hasOwn(modes,a)?modes[a]:a);
  if(op==='god' || op==='fly'){
    if(!['on','off'].includes(a))return fail('开关参数：on / off');
    const on=a==='on';
    if(op==='fly'){
      if(g.playMode==='spectator')return fail('请先退出旁观');
      if(on&&g.playMode!=='creative')return setMode(g,'creative');
      g.flyMode=on;p.vel.setScalar(0);return success(on?'飞行已开':'已恢复重力');
    }
    g.manualGod=on;g.godMode=on||g.playMode==='creative'||g.playMode==='spectator';
    return success(g.godMode?(on?'无敌已开':'当前模式自带保护'):'无敌已关');
  }
  if(op==='health'){
    if(!['infinite','normal'].includes(a))return fail('请选择 infinite 或 normal');
    g.infiniteHealth=a==='infinite';if(g.infiniteHealth)p.hp=p.maxHp;
    return success(g.infiniteHealth?'已锁定生命值':'恢复正常生命值');
  }
  if(g.playMode==='spectator')return fail('旁观中不能改装武器');
  if(op==='summon'||op==='spawn'){
    const mode=g.mode;
    if(!mode.addBot)return fail('召唤仅支持本地自定义对战');
    const kind=a==='bot'?'enemy':a;
    if(!['enemy','ally','heli'].includes(kind)||args.length>2)return fail('/summon enemy|ally|heli [数量]');
    const n=args.length===1?1:/^\d+$/.test(b)?Number(b):0;
    if(n<1||n>(kind==='heli'?3:16))return fail('每次可召唤 1–16 名 AI 或 1–3 架直升机');
    if(mode.ffa&&kind==='ally')return fail('自由混战没有友军');
    for(let i=0;i<n;i++){
      const serial=mode.summoned=(mode.summoned||0)+1;
      if(kind==='heli')mode.spawnHeli(p.team,p,'local:'+serial);
      else {
        const team=kind==='ally'?p.team:mode.ffa?'reinforce'+serial:p.team==='A'?'B':'A';
        mode.addBot(team,(kind==='ally'?'友军':'敌军')+' · '+serial);
      }
    }
    return success('已召唤'+({enemy:'敌军',ally:'友军',heli:'直升机'})[kind]+' × '+n);
  }
  if(op==='points'||op==='score'){
    const mode=g.mode;
    if(!mode.balance||!mode.updateStreakHUD)return fail('此模式没有支援积分');
    const action=args.length===1?(/^[+-]/.test(a)?'add':'set'):a;
    const rawValue=args.length===1?a:b;
    if(args.length>2||!['add','set'].includes(action)||!(/^[+-]?\d+$/.test(rawValue)))return fail('/'+op+' set 数值 或 /'+op+' add 增减量');
    const points=mode.balance(),score=p.stats.score;
    const value=Number(rawValue)+(action==='add'?(op==='points'?points:score):0);
    if(!Number.isSafeInteger(value)||value<0||value>2147483647)return fail('结果须为 0 至 2147483647 的整数');
    if(op==='score'){mode.manualScore=(mode.manualScore||0)+value-score;p.stats.score=value;}
    mode.pointAdjustment=(op==='points'?value:points)-p.stats.score+mode.spent;
    mode.updateStreakHUD();return success(`可用积分 ${mode.balance()} · 计分板 ${p.stats.score}`);
  }
  if(op==='ammo'){p.ws.fullAmmo();for(const k of ['lethal','tactical'])if(p[k])p[k].count=p[k].max;return success('弹药已补满');}
  if(op==='kit'){g.menu.openFieldKit();return success('已打开局内配装');}
  if(op==='weapon'){
    const index=['1','2'].includes(args.at(-1))?Number(args.pop())-1:0;
    const w=find(Object.values(db.WEAPONS),args.join(' '));
    if(!w)return fail('未找到型号，可用 /kit 浏览列表');
    p.ws.replaceSlot(index,{id:w.id,camo:'none',att:{}});return success('已装备 '+w.name);
  }
  if(op==='attach'){
    const ws=p.ws,w=ws.w;if(!w||!db.WEAPONS[w.id].slots.includes(a))return fail('当前型号无此栏位');
    const plan={...w.att};delete plan[a];
    if(b!=='off'){
      const att=find(db.ATTACHMENTS[a]||[],b);
      if(!att||!db.attachmentAllowed(w.id,a,att))return fail('配件不兼容');
      const reason=db.kitReason?.(w.id,a,att,plan);if(reason)return fail(reason);
      plan[a]=att.id;
    }
    ws.replaceSlot(ws.cur,{id:w.id,camo:w.camo,att:plan});return success('当前武器配件已更新');
  }
  if(op==='perk'){
    const perk=find(db.PERKS.flat(),a);if(!perk)return fail('未找到技能');
    const group=db.PERKS.find(row=>row.includes(perk));for(const k of group)p.perks.delete(k.id);
    if(b!=='off')p.perks.add(perk.id);
    if(p.loadout){p.loadout.perks=Array.from(p.perks);}
    return success(`${perk.name} · ${b==='off'?'移除':'启用'}`);
  }
  return fail('未知指令，输入 /help 查看');
}
const delta=new THREE.Vector3();
export function fly(g,dt,i){
  const p=g.player,s=g.settings.sens*.0022;
  p.yaw-=i.mdx*s;p.pitch=THREE.MathUtils.clamp(p.pitch-i.mdy*s*(g.settings.invertY?-1:1),-1.54,1.54);
  const z=+!!i.fwd- +!!i.back,x=+!!i.right- +!!i.left,c=Math.cos(p.yaw),n=Math.sin(p.yaw);
  delta.set(x*c-z*n*Math.cos(p.pitch),+!!i.jump- +!!i.descend+z*Math.sin(p.pitch),-x*n-z*c*Math.cos(p.pitch));
  p.vel.copy(delta.normalize().multiplyScalar(i.sprint?25:8.5));p.onGround=false;
  if(g.playMode==='spectator')p.pos.addScaledVector(p.vel,dt);
  else {
    const w=g.world,r=p.radius||.35,h=1.8,steps=Math.ceil(p.vel.length()*dt/.22)||1;
    for(let k=0;k<steps;k++){
      const d=dt/steps;p.pos.x+=p.vel.x*d;p.pos.z+=p.vel.z*d;
      p.pos.x=THREE.MathUtils.clamp(p.pos.x,-w.half+r,w.half-r);p.pos.z=THREE.MathUtils.clamp(p.pos.z,-w.half+r,w.half-r);
      w.collide(p.pos,p.vel,r,h,.025);
      const floor=w.groundHeight(p.pos.x,p.pos.z,p.pos.y,r,.025),roof=w.ceilingHeight?.(p.pos.x,p.pos.z,p.pos.y,r)??Infinity;
      p.pos.y=THREE.MathUtils.clamp(p.pos.y+p.vel.y*d,floor,Math.min(roof-h,160));
    }
  }
  p.eyeSmooth=p.pos.y+1.62;
  if(g.playMode==='spectator')p.updateCamera?.(dt);else p.updateEquipment?.(dt,i);
}
export function status(g){
  const el=document.getElementById('orderStatus');if(!el)return;
  const line=[g.playMode!=='survival' && names[g.playMode],g.flyMode&&'飞行 · 空格 / Ctrl',g.godMode&&'无敌',g.infiniteHealth&&'锁血'].filter(Boolean).join('   /   ');
  if(el.textContent!==line)el.textContent=line;
}
export function consolePanel(menu,fromPause=false){
  const g=menu.game;if(g.mode?.isNet||!g.player?.alive||g.ending)return;
  if(!g.paused)g.pause(true);menu.overlayOpen=true;menu.consoleFromPause=fromPause;
  const r=menu.render(`<section class="ops"><header><b>演练指令</b><small>本地对局　/　指令不广播</small><button class="btn small ghost" data-a="back">返回</button></header>
   <p>创造模式可飞行和战斗；旁观可穿过建筑、飞出界外，回到常规时返回起点。</p>
   <div class="ops-buttons"></div><p>${help}</p>
   <form><input aria-label="指令" list="orderList" maxlength="150" spellcheck="false" autocomplete="off" value="/"><button class="btn small">执行</button></form>
   <datalist id="orderList"></datalist><output aria-live="polite"></output></section>`,'solid','orders');
  const box=r.querySelector('input'),out=r.querySelector('output'),run=text=>{
    const result=order(g,text);out.textContent=result.message;out.classList.toggle('error',!result.ok);status(g);
    if(result.ok && menu.screen==='orders' && !result.keepOpen){menu.closeOrders(true);g.hud.popup(result.message,'#ceef97');}
  };
  for(const [label,cmd] of [['重新部署','redeploy'],['常规','gamemode survival'],['创造','gamemode creative'],['旁观','gamemode spectator'],['飞行','fly '+(g.flyMode?'off':'on')],['无敌','god '+(g.manualGod?'off':'on')],['无限生命','health '+(g.infiniteHealth?'normal':'infinite')],['配装与枪匠','kit'],['补给','ammo'],['召唤敌军','summon enemy'],['召唤友军','summon ally'],['召唤直升机','summon heli'],['积分 +1000','points +1000'],['得分 +100','score +100']]){
    const b=document.createElement('button');b.textContent=label;b.title='/'+cmd;b.onclick=()=>run('/'+cmd);r.querySelector('.ops-buttons').append(b);
  }
  const entries=[...Object.values(db.WEAPONS).map(x=>['weapon '+x.id,x.name]),...db.PERKS.flat().map(x=>['perk '+x.id,x.name])];
  const cur=g.player.ws.w;for(const k of db.WEAPONS[cur.id].slots)for(const item of db.ATTACHMENTS[k]||[])if(db.attachmentAllowed(cur.id,k,item))entries.push(['attach '+k+' '+item.id,item.name]);
  for(const [value,name] of entries){const o=document.createElement('option');o.value='/'+value;o.label=name;r.querySelector('datalist').append(o);}
  box.focus();box.setSelectionRange(1,1);r.querySelector('form').onsubmit=e=>{e.preventDefault();run(box.value.trim());};
}
