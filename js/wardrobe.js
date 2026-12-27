import {operators,modelId,baseTint,tintOf} from './operators.js';

const swatches=['#465767','#597851','#b89059','#b54045','#b75a92','#7860bc','#357bc5','#309b94','#ece4d2','#292b35'];
export function openOutfit(menu){
  const {game:g,selClass:i}=menu,P=g.profile,c=P.classes[i],en=g.settings.language==='en';
  const T=(zh,english)=>en?english:zh;
  const available=operators;
  const current=()=>modelId(c.model);
  const tint=()=>tintOf(c.tint)||baseTint(current());
  menu.setCam('outfit');menu.setSoldier(c);menu.suitYaw=Math.PI-.44;menu.suitJump=0;
  const page=menu.render(`<div class="wardrobe" data-i18n-skip>
    <section class="oprail">
      <div class="opline">${T('作战配装','LOADOUT')} / ${String(i+1).padStart(2,'0')}<span>${T('更改自动保存','AUTO-SAVE')}</span></div>
      <h1>${T('人物外观','Operator')}</h1>
      <div class="oplist">${available.map(([id,zh,english,,a,b],index)=>`<button type="button" data-model="${id}"><span>0${index+1}</span><b>${T(zh,english)}<small>${T(a,b)}</small></b><i></i></button>`).join('')}</div>
      <div class="opline">${T('服装配色','SUIT COLOUR')}<button data-default>${T('恢复原色','Default')}</button></div>
      <div class="opcolors">${swatches.map(s=>`<button aria-label="${s}" data-tint="${s}" style="--swatch:${s}"></button>`).join('')}</div>
      <label class="opmix"><input type="color" aria-label="${T('自定义颜色','Custom colour')}" data-mix><span>${T('自定义颜色','Custom colour')}</span><output></output></label>
      <p>${T('仅改变外观，不影响护甲、移动速度或命中判定。','Cosmetic only. Armour, speed and hit boxes stay the same.')}</p>
      <button class="btn small" data-a="back">${T('返回配装','Back to loadout')}</button>
    </section>
    <section class="opview"><div class="opstamp">03 / ${T('外观预览','PREVIEW')}</div>
      <div class="opcontrols"><button data-turn="-1" aria-label="${T('左转','Turn left')}">↶</button><button data-jump>${T('试跳','Jump')}</button><button data-turn="1" aria-label="${T('右转','Turn right')}">↷</button></div>
      <small>${T('左右拖动旋转','Drag to rotate')}</small>
    </section>
  </div>`,'outfit','outfit');
  const q=s=>page.querySelector(s),picker=q('[data-mix]');
  function sync(){
    for(const b of page.querySelectorAll('[data-model]'))b.setAttribute('aria-pressed',String(b.dataset.model===current()));
    for(const b of page.querySelectorAll('[data-tint]'))b.setAttribute('aria-pressed',String(b.dataset.tint===tint()));
    picker.value=tint();q('output').textContent=tint().toUpperCase();
    q('.opstamp').textContent=available.find(row=>row[0]===current())[en?2:1]+'  /  '+T('外观预览','PREVIEW');
  }
  function update(){menu.setSoldier(c);sync();g.saveProfile();}
  menu.on(page,'[data-model]',b=>{c.model=b.dataset.model;update();});
  menu.on(page,'[data-tint]',b=>{c.tint=b.dataset.tint;update();});
  q('[data-default]').onclick=()=>{delete c.tint;update();};
  // Browsers may emit hundreds of input events per drag; recolour in place.
  picker.oninput=()=>{c.tint=picker.value;menu.setSoldier(c);sync();};
  picker.onchange=()=>{c.tint=picker.value;update();};
  menu.on(page,'[data-turn]',b=>{menu.suitYaw+=Number(b.dataset.turn)*Math.PI/4;});
  const stage=q('.opview');let x;
  stage.onpointerdown=e=>{if(!e.target.closest('button')){x=e.clientX;stage.setPointerCapture(e.pointerId);}};
  stage.onpointermove=e=>{if(stage.hasPointerCapture(e.pointerId)){menu.suitYaw+=(e.clientX-x)*.014;x=e.clientX;}};
  q('[data-jump]').onclick=()=>{if(!menu.suitJump)menu.suitJump=.69;};sync();
}
export function outfitFrame(menu,dt){
  const a=menu.soldierAnim,p=menu.soldier.root;
  if(menu.screen!=='outfit'){a.air=false;p.position.y=0;p.rotation.y=Math.PI-.95;return;}
  const aspect=menu.camera3d.aspect,d=Math.max(4.35,2/aspect);
  const center=.95-.4*d*aspect*Math.tan(19*Math.PI/180);
  menu.camTarget.pos.set(center,1.25,d+.2);menu.camTarget.look.set(center,1.19,.2);
  menu.suitJump=Math.max(0,menu.suitJump-dt);a.air=menu.suitJump>0;
  p.position.y=a.air?.54*Math.sin(Math.PI*menu.suitJump/.69):0;p.rotation.y=menu.suitYaw;
}
