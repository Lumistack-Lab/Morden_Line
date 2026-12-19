// 武器库：预览不写入配装。右侧使用现有枪匠三维场景。
import { WEAPONS, PRIMARY_ORDER, SECONDARY_ORDER, computeStats, statBars, findAttachment, attachmentAllowed } from './data.js';
const modes={auto:'全自动',burst:'三发点射',bolt:'栓动',pump:'泵动',semi:'半自动'};
const aliases={m4:'M4',ak:'AK',mp5:'MP5',bison:'野牛',g3:'G3',awp:'AWP · 极夜',m16:'M16',m1911:'1911',g18:'Glock 18'};
const shownName=(id,full)=>full?WEAPONS[id].name:(aliases[id]||WEAPONS[id].name);
const metrics=['精准度','伤害','射程','射速','机动性','操控性'];
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function openLocker(menu,ci,slot) {
  const c=menu.game.profile.classes[ci], primary=slot==='primary', old=c[slot];
  const over=c.perks.includes('overkill');
  const options=primary ? PRIMARY_ORDER : over ? [...SECONDARY_ORDER,...PRIMARY_ORDER.filter(id=>id!==c.primary)] : SECONDARY_ORDER;
  const key=primary?'patt':'satt', skin=primary?'pcamo':'scamo';
  const compat=id=>Object.fromEntries(Object.entries(c[key]||{}).filter(([s,v])=>{
    const a=findAttachment(s,v);return a && attachmentAllowed(id,s,a);
  }));
  const current=computeStats(old,c[key]), base=statBars(current);
  menu.setCam('gunsmith');menu.gunSpin=false;menu.gunRotY=-Math.PI*.48;menu.gunRotX=.09;
  menu.camTarget.pos.z=1.84;
  const root=menu.render(`<section class="locker">
    <header><button class="btn ghost small" data-action="back">‹ 配装</button><b>武器库</b><span>${primary?'主武器':over?'副武器 · 火力过载':'副武器'}</span><small>当前　${escapeText(shownName(old,menu.game.settings.weaponNamesFull))}</small></header>
    <aside><div class="lk-filters"><input type="search" placeholder="查找型号、编号、俗名或定位" aria-label="检索武器"><select aria-label="武器排序"><option value="default">默认顺序</option><option value="rpm">射速优先</option><option value="ads">举枪优先</option><option value="mag">容量优先</option><option value="range">射程优先</option></select><label class="lk-name-mode"><input type="checkbox" data-full-names ${menu.game.settings.weaponNamesFull?'checked':''}>完整型号</label></div>
    <nav></nav><div class="lk-list"></div></aside>
    <div class="lk-model" aria-label="拖动旋转三维模型"><div class="lk-title"></div><small>按住拖动旋转　·　滚轮缩放</small></div>
    <article><div class="lk-readout"></div><div class="lk-bars"></div><footer><span></span><button class="btn ghost small" data-action="smith">装备并改装</button><button class="btn small" data-action="equip">装备</button></footer></article>
  </section>`, '', 'locker');
  const $=s=>root.querySelector(s), list=$('.lk-list'), search=$('input'),sort=$('select'),nav=$('nav');
  let selected=options.includes(old)?old:options[0], filter='全部';
  const category=id=>WEAPONS[id].legacy?'经典':WEAPONS[id].cls;
  function inspect(id) {
    selected=id;const w=WEAPONS[id], at=compat(id), s=computeStats(id,at), stats=statBars(s);
    menu.showGun(id,at,c[skin]);
    for (const b of list.children) b.setAttribute('aria-pressed',String(b.dataset.id===id));
    $('.lk-title').innerHTML=`<small>${w.ref}　/　${w.cls}　/　${modes[w.fire]}</small><h2>${escapeText(shownName(id,menu.game.settings.weaponNamesFull))}</h2><p>${w.role}</p>`;
    const cells=[['近 / 远伤害',`${s.dmgNear} / ${s.dmgFar}${s.pellets>1?' ×'+s.pellets:''}`],['举枪',Math.round(s.ads*1000)+' ms'],['容量 / 备弹',s.mag+' / '+s.reserve],['射速',s.rpm+' RPM'],[s.shellReload?'单发装填':'换弹',w.id==='law'?'单次使用':s.reload.toFixed(2)+' s'],[w.type==='launcher'?'影响半径':'衰减区间',(w.type==='launcher'?'':Math.round(s.rangeNear)+'–')+Math.round(s.rangeFar)+' m']];
    $('.lk-readout').innerHTML=cells.map(([k,v])=>`<div>${k}<b>${v}</b></div>`).join('');
    $('.lk-bars').innerHTML=metrics.map(k=>{
      const n=Math.round(stats[k]),delta=n-Math.round(base[k]);
      return `<div>${k}<i><span style="width:${n}%"></span><em style="left:${base[k]}%"></em></i><b class="${delta<0?'minus':''}">${delta>0?'+':''}${delta||'—'}</b></div>`;
    }).join('');
    $('footer span').textContent=`竖线：当前配装　·　保留 ${Object.keys(at).length} 项配件`;
    $('[data-action=equip]').textContent=id===old?'已装备':'装备';
  }
  function refresh() {
    const q=search.value.trim().toLowerCase();
    const ids=options.filter(id=>{const w=WEAPONS[id];return (filter==='全部'||filter===category(id)) && [w.name,shownName(id,false),w.role,w.ref,id,w.cls].join(' ').toLowerCase().includes(q);});
    const order=sort.value,rank=w=>order==='range'?w.range[1]:order==='ads'?-w.ads:w[order];
    if(order!=='default')ids.sort((a,b)=>rank(WEAPONS[b])-rank(WEAPONS[a]));
    list.innerHTML=ids.map(id=>{const w=WEAPONS[id];return `<button data-id="${id}"><small>${w.ref}</small><span>${escapeText(shownName(id,menu.game.settings.weaponNamesFull))}${id===old?'　✓':''}</span><small>${w.mag} 发</small></button>`;}).join('') || '<p>没有匹配的型号</p>';
    root.querySelectorAll('footer button').forEach(b=>b.disabled=!ids.length);
    if(ids.length)inspect(ids.includes(selected)?selected:ids[0]);
    list.scrollTop=0;list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }
  for(const name of ['全部',...new Set(options.map(category))]) {
    const b=document.createElement('button');b.textContent=name+' '+options.filter(id=>name==='全部'||category(id)===name).length;
    b.setAttribute('aria-pressed',String(filter===name));nav.append(b);
    b.onclick=()=>{filter=name;for(const btn of nav.children)btn.setAttribute('aria-pressed',String(btn===b));refresh();};
  }
  search.oninput=sort.onchange=refresh;
  $('[data-full-names]').onchange=e=>{menu.game.settings.weaponNamesFull=e.target.checked;menu.game.saveSettings();refresh();};
  list.onclick=e=>{const b=e.target.closest('button[data-id]');if(b)inspect(b.dataset.id);};
  const preview=$('.lk-model');
  preview.onpointerdown=e=>{preview.setPointerCapture(e.pointerId);};
  preview.onpointermove=e=>{if(preview.hasPointerCapture(e.pointerId)){menu.gunRotY+=e.movementX*.012;menu.gunRotX=Math.max(-.64,Math.min(.64,menu.gunRotX+e.movementY*.01));}};
  preview.onwheel=e=>{menu.camTarget.pos.z=Math.max(1.05,Math.min(3.2,menu.camTarget.pos.z+Math.sign(e.deltaY)*.12));};
  $('[data-action=back]').onclick=()=>menu.showLoadouts();
  for(const button of root.querySelectorAll('footer button'))button.onclick=()=>{
    c[key]=compat(selected);c[slot]=selected;
    if(primary && c.secondary===selected){c.secondary='m1911';c.satt={};}
    menu.game.saveProfile();menu.gsSlot=null;
    if(button.dataset.action==='smith')menu.showGunsmith(ci,slot);else menu.showLoadouts();
  };
  refresh();
}
