// Lobby drafts carry array indices; actors use stable, absolute team IDs.
export const teamKey=i=>i===0?'A':i===1?'B':'T'+(i+1);
export const squadName=i=>'第 '+(i+1)+' 队';
export function chosen(picks,cid,count,index){
  const v=picks?.[cid];return Number.isInteger(v)&&v>=0&&v<count?v:index%count;
}
export function mountTeams(root,room,net,host){
  const panel=root.querySelector('[data-squads]');if(!panel)return;
  const cfg=room.cfg||{};
  if(cfg.mode!=='tdm')return;
  const squads=structuredClone(cfg.squads?.length?cfg.squads:[{bots:[]},{bots:[]}]);
  const picks={...cfg.picks};
  const sync=()=>net.setCfg({...cfg,squads,picks});
  const node=(tag,parent,text='')=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
  const btn=(row,text,fn)=>{const b=node('button',row,text);b.type='button';b.onclick=fn;return b;};
  const select=(row,items,value,fn)=>{const e=node('select',row);items.forEach((n,i)=>e.add(new Option(n,String(i))));e.value=String(value);e.onchange=()=>fn(+e.value);return e;};
  const header=node('div',panel,'团队死斗 · 队伍');
  if(host)btn(header,'＋ 创建队伍',()=>{squads.push({bots:[]});sync();});
  room.players.forEach((p,i)=>{
    const row=node('div',panel,p.n+(p.c===net.cid?' · 我':''));
    const current=chosen(picks,p.c,squads.length,i);
    if(host||p.c===net.cid)select(row,squads.map((_,j)=>squadName(j)),current,v=>{
      net.send({t:'chooseTeam',c:p.c,index:v});
    });else node('span',row,squadName(current));
  });
  squads.forEach((s,i)=>{
    const row=node('div',panel,squadName(i)+' · '+s.bots.length+' AI');
    if(host)btn(row,'＋ AI',()=>{s.bots.push({n:'队员 '+(i+1)+'-'+(s.bots.length+1),d:Math.max(0,cfg.diff??1)});sync();});
    s.bots.forEach((b,j)=>{
      const line=node('div',panel);const levels=['入门','普通','困难','专家','精英'];
      if(!host){node('span',line,b.n+' · '+levels[b.d]);return;}
      const input=node('input',line);input.value=b.n;input.maxLength=18;input.setAttribute('aria-label','AI 署名');
      input.onchange=()=>{b.n=input.value.trim()||'队员';sync();};
      select(line,levels,b.d,v=>{b.d=v;sync();});btn(line,'移除',()=>{s.bots.splice(j,1);sync();});
    });
  });
}
