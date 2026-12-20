import fs from 'node:fs';
const exact=JSON.parse(fs.readFileSync('.i18n-work/exact_norm_new.json','utf8'));
const patterns=JSON.parse(fs.readFileSync('.i18n-work/patterns_seq.json','utf8'));
const cache=JSON.parse(fs.readFileSync('.i18n-work/translations.json','utf8'));
const OVERRIDES={
  '现代战线':'Modern Frontline',
  '现代战线 · MODERN FRONTLINE 1.2.16':'Modern Frontline 1.2.16',
  '现代战线 v1.2.16 ·':'Modern Frontline v1.2.16 ·',
  '现代战线 · 局域网联机服务器已启动':'Modern Frontline · LAN server started',
  '语言':'Language','中文':'Chinese',
  '边狱小镇':'Dune Town','寒霜炼厂':'Frost Refinery','霓虹都市':'Neon City','集装箱':'Freight Yard','边境机场':'Border Airport',
  '射击训练场':'Shooting Range','卡尔达什村':'Kaldash Village',
  '团队死斗':'Team Deathmatch','占领':'Domination','自由混战':'Free-for-All',
  '战役':'Campaign','多人对战':'Multiplayer','局域网 / 跨局域网联机':'LAN / Cross-LAN Multiplayer','武器装备':'Loadout','设置':'Settings',
  '新兵':'Recruit','正规军':'Regular','老兵':'Veteran','指挥官':'Commander',
  'Off 关闭':'Off','Min 入门':'Min','Med 标准':'Med','High 进阶':'High','Max 精英':'Max','Ultra 极限':'Ultra',
  '主武器':'Primary','副武器':'Secondary','枪匠':'Gunsmith','武器库':'Armory','极夜':'Polar Night','AWP · 极夜':'AWP · Polar Night',
  '战术刀':'Tactical Knife','消音':'Suppressed',
  '全自动':'Full Auto','半自动':'Semi-Auto','栓动':'Bolt-Action','泵动':'Pump-Action','三发点射':'3-Round Burst','点射':'Burst',
  '伤害':'Damage','射程':'Range','精准度':'Accuracy','机动性':'Mobility','射速':'Fire Rate','操控性':'Handling',
  '重量':'Weight','举枪':'ADS','移动':'Move','容量':'Capacity','装填':'Reload','模式':'Mode',
  '开':'On','关':'Off','无':'None',
  '北':'N','东北':'NE','东':'E','东南':'SE','南':'S','西南':'SW','西':'W','西北':'NW',
  '被':'Killed by',
  '副武器 · 火力过载':'Secondary · Overkill',
  '房主：启动本机游戏服务器，进入本机大厅建房。跨网时把 FRP 的 TCP 隧道转到本机游戏端口。':'Host: Start the local game server, then create a room in the local lobby. Across networks, route your FRP TCP tunnel to the local game port.',
  '个 AI，超过 30 个可能导致卡顿。':'AI; more than 30 may cause lag.',
  '战术装备上限 +2，且每次击杀额外补充 1 个闪光/烟雾。':'+2 tactical equipment cap; each kill also restores 1 flash/smoke.',
  '优先使用自然普通话音色，可选声音取决于浏览器和系统语音包。':'Uses a natural voice when available; available voices depend on the browser and installed system voices.',
  '趴下 · Enter 聊天/麦克风':'Prone · Enter chat/voice',
  '固定靶 · 移动靶 · 没有敌人 · 熟悉枪械':'Static targets · Moving targets · No enemies · Learn the guns',
  '固定靶 · 移动靶 · 无敌人':'Static targets · Moving targets · No enemies',
  '团队死斗 · 自由混战 · 占领（对战AI）':'Team Deathmatch · Free-for-All · Domination (vs AI)',
  '撤离机还有十五秒！坚持住！':'Extraction helicopter in 15 seconds! Hold on!',
  '快速拉栓，远距依赖精准命中':'Quick bolt cycling; long-range shots rely on precision.',
  '弹鼓压制，上跳较低但换弹慢':'Drum-fed suppression; lower recoil climb but slower reloads.',
  '改枪码 · 导入 / 导出':'Gun code · Import / Export',
  '按住鼠标拔销 · 松开投掷':'Hold mouse to pull pin · Release to throw',
  '推荐 4–5 人 · 交错堆场、七处穿箱通路和三座高架栈桥':'Recommended for 4–5 players · Interlocked container yards, seven through-container routes and three elevated catwalks',
  '推荐 8 人 · 多层巷道、矮墙与室内短距交锋':'Recommended for 8 players · Multi-level alleys, low walls and short-range indoor fights',
  '推荐 10 人以上 · 长跑道、哨塔、贯通机库与滑索':'Recommended for 10+ players · Long runway, watchtowers, connected hangar and ziplines',
  '环城夜市、换乘广场、五座天桥与屋顶索网':'Ring-city night market, transfer plaza, five footbridges and a rooftop cable network',
  '寒霜炼厂 · 减轻暴雪与雾霭 35 秒':'Frost Refinery · Reduces blizzard and fog for 35 seconds',
  '寒霜炼厂持续降低飞雪与浓雾遮挡。':'Frost Refinery continuously reduces blowing snow and thick fog.',
  '院子里的人被惊动了，小心！':'The people in the yard are alerted — careful!',
  '撤离机抵达，正在降落，东门已为你们打开！':'Extraction helicopter is arriving and landing now — the east gate is open!',
};
const PATTERN_OVERRIDES={
  '现代战线 v1.2.16 · {0} 单机指令':'Modern Frontline v1.2.16 · {0} Sandbox Commands',
  '极夜  /  {0}×':'Polar Night / {0}×',
  '从正门突入，逐个房间清理。按 {0} 投掷闪光弹。':'Breach through the main entrance and clear room by room. Press {0} to throw a flashbang.',
  '目标：第 {0} 套 · {1}　｜　包含主副武器、配件、迷彩、刀、装备与技能':'Target: Loadout {0} · {1} | Includes primary/secondary weapons, attachments, camo, knife, gear and perks',
  '可用积分 {0} · 计分板 {1}':'Available points: {0} · Scoreboard: {1}',
  '已占领{0}点':'Captured point {0}',
  '{0}点已失守':'Point {0} lost',
  '{0} {1} 点':'{0} point {1}',
  '更换装备 [{0}]':'Change Loadout [{0}]',
  '仍要{0}':'{0} anyway',
  '{0}（使用中）':'{0} (in use)',
  '玩家（{0}/16）':'Players ({0}/16)',
  '{0} {1}({2}分)':'{0} {1} ({2} pts)',
  '{0}:{1} · {2} 个房间':'{0}:{1} · {2} rooms',
  '{0} · {1} + {2} · {3} 件配件':'{0} · {1} + {2} · {3} attachments',
  '{0} 阴影 · {1} 纹理 · {2}× 过滤 · {3} 盏局部灯 ·':'{0} shadow · {1} texture · {2}× filter · {3} local lights ·',
  '· 雨夜反射 {0} 步':'· rain-night reflections {0} steps',
  '阴影每 {0} 帧更新':'shadow updates every {0} frames',
  '当前　{0}':'Current: {0}',
  '行动代号：午夜清道夫 {0}':'Operation: Midnight Sweeper {0}',
  '素材拍摄模式 · {0}':'Filming Mode · {0}',
  '● 放大倍率 {0}x':'● Magnification {0}x',
  '头部减伤 {0}% · 机动 {1}%':'Head reduction {0}% · Mobility {1}%',
  '躯干减伤 {0}% · 机动 {1}%':'Torso reduction {0}% · Mobility {1}%',
  '近战刀　[{0}] · 35 伤害':'Melee Knife [{0}] · 35 damage',
  '等级 {0} · {1} XP':'Level {0} · {1} XP',
  '等级 {0} ·':'Level {0} ·',
  '使用 {0} 击杀':'with {0}',
  '使用 {0} {1}击杀':'with {0} {1}',
  '枪匠　/　{0}　·　{1}':'Gunsmith / {0} · {1}',
  '{0} {1} · {2}分':'{0} {1} · {2} pts',
  '共 {0} 个 AI':'Total {0} AI',
  '第 {0} 名 / {1} 人':'Rank {0} / {1} players',
  '确认替换第 {0} 套':'Confirm replacing loadout {0}',
  '{0} 分钟{1}':'{0} min{1}',
  '{0} 积分':'{0} points',
  '脚架 · {0}':'Bipod · {0}',
  '[{0}] 积分':'[{0}] Points',
};
const PATTERN_DROP=new Set([
  '{0} 人 {1}',
  '{0} 分钟{1}',
  '{0} {1} · {2}分',
  '技能 {0}',
  '{0}移动 {1}冲刺 {2}蹲/滑铲 {3}跳跃 {4}换弹 {5}近战 {6}持刀',
  '{0}致命装备 {1}战术装备 {2}互动 {3}标点 {4}战术地图 {5}夜视仪 {6}战略轮盘 {7}投掷物 {8}趴下 · Enter 聊天/麦克风 {9}记分板',
]);
const EXTRA_PATTERNS=[
  ['按 {0} 使用','Press {0} to use'],
  ['{0} 阴影 · {1} 纹理 · {2}× 过滤 · {3} 盏局部灯 · AO · 屏幕空间阴影 {4} 步与光束 · 雨夜反射 {5} 步','{0} shadow · {1} texture · {2}× filter · {3} local lights · AO · screen-space shadow {4} steps and light beams · rain-night reflections {5} steps'],
  ['{0} 阴影 · {1} 纹理 · {2}× 过滤 · {3} 盏局部灯 · AO · 屏幕空间阴影 {4} 步与光束','{0} shadow · {1} texture · {2}× filter · {3} local lights · AO · screen-space shadow {4} steps and light beams'],
  ['{0} 阴影 · {1} 纹理 · {2}× 过滤 · {3} 盏局部灯 · 阴影每 {4} 帧更新','{0} shadow · {1} texture · {2}× filter · {3} local lights · shadow updates every {4} frames'],
];
const EN={};
const missing=[];
for(const k of exact){
  let v=k in OVERRIDES?OVERRIDES[k]:cache.exact[k];
  if(typeof v==='string'&&v.trim())EN[k]=v.trim();
  else missing.push(['exact',k]);
}
for(const [k,v] of Object.entries(OVERRIDES)){
  if(!exact.includes(k))EN[k]=v;
}
const P=[];
for(const p of patterns){
  const key=p.trim();
  if(PATTERN_DROP.has(key))continue;
  let en=key in PATTERN_OVERRIDES?PATTERN_OVERRIDES[key]:cache.patterns[key];
  if(typeof en!=='string'||!en.trim()){missing.push(['pattern',key]);continue;}
  const parts=key.split(/\{\d+\}/);
  P.push({parts,en:en.trim()});
}
for(const [key,en] of EXTRA_PATTERNS){
  const parts=key.split(/\{\d+\}/);
  P.push({parts,en});
}
for(const [k,v] of Object.entries(PATTERN_OVERRIDES)){
  if(!patterns.map(x=>x.trim()).includes(k)){console.error('override pattern not in list',k);}
}
const out='// UI translation dictionary (Simplified Chinese source → English).\n'
  +'// Generated during localization; add new UI strings here or regenerate from the source.\n'
  +'export const EN = '+JSON.stringify(EN,null,1)+';\n\n'
  +'export const EN_PATTERNS = '+JSON.stringify(P,null,1)+';\n';
fs.writeFileSync('js/i18n-en.js',out);
console.log('wrote EN',Object.keys(EN).length,'patterns',P.length,'missing',missing.length);
if(missing.length)console.log(missing.map(([t,k])=>`${t}\t${k}`).join('\n'));
