import {BOT_NAMES} from './data.js';
export function randomCallsign(players,squads){
  const used=new Set(players.map(p=>p.n));
  for(const s of squads)for(const b of s.bots)used.add(b.n);
  const free=BOT_NAMES.filter(n=>!used.has(n));
  const pool=free.length?free:BOT_NAMES;
  const base=pool[Math.floor(Math.random()*pool.length)];
  let name=base;
  for(let i=2;used.has(name);i++)name=base+'-'+i;
  return name;
}
export function setTeamLevel(s,d){s.diff=d;for(const b of s.bots)b.d=d;}
// Lobby drafts carry array indices; actors use stable, absolute team IDs.
export const teamKey=i=>i===0?'A':i===1?'B':'T'+(i+1);
export const squadName=i=>'第 '+(i+1)+' 队';
export function chosen(picks,cid,count,index){
  const v=picks?.[cid];return Number.isInteger(v)&&v>=0&&v<count?v:index%count;
}
export function mountTeams(root,room,net,host,levels){
  const panel=root.querySelector('[data-squads]');if(!panel)return;
  const cfg=room.cfg||{};
  if(cfg.mode!=='tdm')return;
  const squads=structuredClone(cfg.squads?.length?cfg.squads:[{bots:[]},{bots:[]}]);
  const picks={...cfg.picks};
  const sync=()=>{net.squadScroll={id:room.id,y:panel.scrollTop};net.setCfg({...cfg,squads,picks});};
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
  const levelName=d=>levels.find(x=>x[0]===d)?.[1]??levels[2][1];
  const fresh=()=>randomCallsign(room.players,squads);
  squads.forEach((s,i)=>{
    const d=Number(s.diff??cfg.diff??1);
    const row=node('div',panel,squadName(i)+' · '+s.bots.filter(b=>b.d!==-1).length+' AI');
    if(host){
      btn(row,'＋ AI',()=>{s.bots.push({n:fresh(),d});sync();});
      const bar=node('div',panel,'整队');bar.className='team-level';
      for(const [v,label] of levels){
        const button=btn(bar,label.split(' ')[0],()=>{setTeamLevel(s,v);sync();});
        button.title=label+' · 同时用于新增 AI';
        button.setAttribute('aria-pressed',String(d===v&&s.bots.every(b=>b.d===v)));
      }
    }
    s.bots.forEach((b,j)=>{
      const line=node('div',panel);
      if(!host){node('span',line,b.n+' · '+levelName(b.d));return;}
      const input=node('input',line);input.value=b.n;input.maxLength=18;input.setAttribute('aria-label','AI 署名');
      input.placeholder='留空随机';input.title='清空后自动随机取名';
      input.onchange=()=>{b.n=input.value.trim()||fresh();input.value=b.n;sync();};
      select(line,levels.map(x=>x[1]),b.d+1,v=>{b.d=v-1;sync();});
      btn(line,'移除',()=>{s.bots.splice(j,1);sync();});
    });
  });
  if(net.squadScroll?.id===room.id)panel.scrollTop=net.squadScroll.y;
}
