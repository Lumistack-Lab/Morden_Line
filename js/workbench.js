// A working copy lives only for this visit. Real equipment is committed by the explicit save button.
import * as db from './data.js';
import {camoSwatch} from './materials.js';
import {carryFactor} from './field.js';
import { t } from './i18n.js';
const statNames=['伤害','射程','精准度','机动性','射速','操控性'];
const text=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function filteredKit(id,a={}){
 const filtered=Object.fromEntries(Object.entries(a).filter(([slot,key])=>{
  if(!db.WEAPONS[id].slots.includes(slot))return false;
  const item=db.findAttachment(slot,key);return item&&db.attachmentAllowed(id,slot,item);
 }));
 return db.normalizeKit?.(id,filtered)??filtered;
}
function reason(id,slot,item,plan){
 if(!db.attachmentAllowed(id,slot,item))return '接口不匹配';
 const other={...plan};delete other[slot];
 return db.kitReason?.(id,slot,item,other)||'';
}
const label=key=>key==='camo'?'涂装':db.SLOT_NAMES[key]||key;
const mode={semi:'半自动',auto:'全自动',bolt:'栓动',pump:'泵动',burst:'点射'};
export function workbench(menu,ci,which,fxList,draft){
 const c=menu.game.profile.classes[ci],id=c[which],weapon=db.WEAPONS[id];
 const primary=which==='primary',ak=primary?'patt':'satt',ck=primary?'pcamo':'scamo';
 const base=filteredKit(id,c[ak]);
 const resume=draft?.id===id&&draft.ci===ci&&draft.which===which;
 let kit=resume?filteredKit(id,draft.att):{...base},skin=resume?draft.camo:c[ck]||'none';
 const undo=resume?draft.undo:[];
 const original=db.statBars(db.computeStats(id,base)),keys=[...weapon.slots,'camo'];
 const entries=k=>(db.ATTACHMENTS[k]||[]).filter(a=>db.attachmentAllowed(id,k,a));
 let bay=resume&&keys.includes(draft.bay)?draft.bay:keys.find(s=>s==='camo'||entries(s).length)||'camo';
 menu.setCam('gunsmith');menu.gunRotY=-Math.PI*.47;menu.gunRotX=.09;menu.gunSpin=false;menu.camTarget.pos.z=2;
 const page=menu.render(`<div class="bench" data-workbench>
 <header><button type="button" class="btn small ghost" data-a="back">‹ 返回</button><div><small>枪匠　/　${text(weapon.cls)}　·　${text(weapon.ref)}</small><h2>${text(weapon.name)}</h2></div><output data-count></output></header>
 <nav aria-label="安装位置"></nav>
 <section class="bench-stage"><div class="bench-index"><span>01　/　外观预览</span><b></b></div>
 <div class="bench-controls"><button data-spin>旋转</button><button data-center>复位</button><button data-base>按住看原装</button></div></section>
 <aside><div class="bench-filter"><strong></strong><input type="search" placeholder="搜索名称 / 编号" aria-label="检索配件"></div>
 <div class="bench-parts"></div><div class="bench-help" role="status"></div></aside>
 <article><div class="bench-info"></div><div class="bench-bars"></div></article>
 <footer><div><button type="button" data-undo>撤销</button><button type="button" data-clear-kit>清空配件</button></div>
 <small>试枪不写入配装，返回放弃草稿</small>
 <div><button type="button" class="btn small ghost" data-range ${menu.game.editingKit||menu.game.mode?.isNet||menu.game.net?.starting?'disabled title="请先退出对局"':''}>靶场试枪</button><button type="button" class="btn small" data-save-kit>保存改装</button></div></footer></div>`,'','gunsmith');
 const $=sel=>page.querySelector(sel),search=$('input'),list=$('.bench-parts'),help=$('.bench-help');
 const stats=(att,paint=skin,name='')=>{
  const s=db.computeStats(id,att),bars=db.statBars(s),kg=s.weight??3.2;
  menu.showGun(id,att,paint);
  $('.bench-index b').textContent=name||'已选配置';
  $('.bench-info').innerHTML=[['重量',kg.toFixed(2)+' kg'],['举枪',Math.round(s.ads*1000)+' ms'],['移动',(4.7*s.mobility*carryFactor(kg)).toFixed(2)+' m/s'],['容量',s.mag+' 发'],['装填',s.reload.toFixed(2)+'s'+(s.shellReload?'/发':'')],['模式',mode[s.fire]||s.fire]].map(([k,v])=>`<div>${k}<b>${text(v)}</b></div>`).join('');
  $('.bench-bars').innerHTML=statNames.map(k=>{const delta=Math.round(bars[k]-original[k]);return `<div>${k}<i><span style="width:${bars[k]}%"></span><em style="left:${original[k]}%"></em></i><b class="${delta<0?'loss':''}">${delta>0?'+':''}${delta||'—'}</b></div>`;}).join('');
 };
 function slots(){
  $('nav').innerHTML=keys.map((k,i)=>{
   const current=k==='camo'?db.CAMOS.find(a=>a.id===skin):db.findAttachment(k,kit[k]);
   return `<button type="button" data-bay="${text(k)}" aria-pressed="${k===bay}" ${k!=='camo'&&!entries(k).length?'disabled':''}><small>${String(i+1).padStart(2,'0')}　${text(label(k))}</small><b>${text(current?.name||'原装')}</b></button>`;
  }).join('');
  $('[data-count]').textContent=`${Object.keys(kit).length} 件已装配`;
  $('[data-undo]').disabled=undo.length===0;
 }
 function remember(){if(undo.length>=32)undo.shift();undo.push([{...kit},skin]);}
 function draw(){
  const isPaint=bay==='camo',q=search.value.trim().toLowerCase();
  const items=isPaint?db.CAMOS:entries(bay);
  const shown=items.filter(it=>[it.name,t(it.name),it.id,it.ref,it.desc,t(it.desc)].join(' ').toLowerCase().includes(q));
  $('.bench-filter strong').textContent=`${label(bay)} · ${shown.length}`;
  list.innerHTML=(isPaint?'':`<button class="stockPart" data-stock ${kit[bay]?'':'disabled'}>恢复原装　/　卸下此槽</button>`)+shown.map((it,i)=>{
   const active=it.id===(isPaint?skin:kit[bay]),why=isPaint||active?'':reason(id,bay,it,kit), sw=isPaint&&it.id!=='none'?camoSwatch(it.id):'';
   return `<button type="button" data-part="${text(it.id)}" aria-pressed="${active}" ${why?'disabled':''}><small>${text(it.ref||it.id)}　${active?'● 已选择':''}</small><b>${text(it.name)}</b>${sw?`<i style="background-image:url(${sw})"></i>`:''}<span>${text(it.desc)}</span>${why?`<strong>${text(why)}</strong>`:`<span class="bench-fx">${fxList(it.fx||{})}</span>`}</button>`;
  }).join('')+(shown.length?'':'<p>没有匹配的兼容部件</p>');
  const apply=(item,save)=>{
    const next={...kit};let paint=skin;
    if(isPaint)paint=item.id;else if(!item)delete next[bay];else next[bay]=item.id;
    if(!save){stats(next,paint,item?.name||'原装');return;}
    const fresh=filteredKit(id,next);
    if(Object.keys(next).some(s=>next[s]!==fresh[s])){help.textContent='当前组合存在冲突，请先卸下互斥部件。';return;}
    remember();kit=fresh;skin=paint;const top=list.scrollTop;redraw();list.scrollTop=top;
  };
  list.querySelectorAll('button:not(:disabled)').forEach(b=>{
    const it=items.find(x=>x.id===b.dataset.part);
    b.onpointerenter=()=>apply(it,false);b.onfocus=()=>apply(it,false);b.onclick=()=>apply(it,true);
  });
  list.onpointerleave=()=>stats(kit);
  help.textContent='指向预览，点击装入。竖线表示进入枪匠时的数值。';
 }
 function redraw(){slots();draw();stats(kit);}
 $('nav').onclick=e=>{const el=e.target.closest('[data-bay]');if(!el||el.disabled)return;bay=el.dataset.bay;search.value='';redraw();list.scrollTop=0;};
 search.oninput=draw;
 $('[data-clear-kit]').onclick=()=>{remember();kit={};redraw();};
 $('[data-undo]').onclick=()=>{if(undo.length){[kit,skin]=undo.pop();redraw();}};
 $('[data-spin]').onclick=()=>{menu.gunSpin=!menu.gunSpin;$('[data-spin]').textContent=menu.gunSpin?'停止':'旋转';};
 $('[data-center]').onclick=()=>{menu.gunRotY=-Math.PI*.47;menu.gunRotX=.09;menu.camTarget.pos.z=menu.gsZoom=2;menu.gunSpin=false;$('[data-spin]').textContent='旋转';};
 const baseButton=$('[data-base]');baseButton.onpointerdown=e=>{baseButton.setPointerCapture(e.pointerId);stats(base,c[ck],'进入时的配置');};baseButton.onlostpointercapture=()=>stats(kit);
 $('[data-range]').onclick=()=>menu.tryGunAtRange({ci,which,id,att:filteredKit(id,kit),camo:skin,bay,undo,from:menu.loadoutFrom});
 $('[data-save-kit]').onclick=()=>{
  const clean=filteredKit(id,kit);
  c[ak]=clean;c[ck]=skin;menu.game.saveProfile();menu.showLoadouts();
 };
 redraw();
}
