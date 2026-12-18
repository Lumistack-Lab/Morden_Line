// 游戏数据：武器、配件、Perk、连杀奖励、投掷物、地图列表

import { WEAPONS } from './armory.js';
export { WEAPONS, PRIMARY_ORDER, SECONDARY_ORDER } from './armory.js';

export const SLOT_NAMES = {
  muzzle: '枪口', barrel: '枪管', laser: '激光', optic: '瞄准镜', stock: '枪托', under: '下挂', mag: '弹匣', rear: '后握把',
};

// 配件效果：乘数 (>1 表示数值变大)
export const ATTACHMENTS = {
  muzzle: [
    { id: 'suppressor', name: '战术消音器', fx: { suppressed: true, range: 1.1, ads: 1.07 }, desc: '射击不会在敌方雷达上暴露' },
    { id: 'comp', name: '补偿器', fx: { recoilV: 0.85, recoilH: 1.05 } },
    { id: 'brake', name: '枪口制退器', fx: { recoilH: 0.8, recoilV: 0.95, ads: 1.03 } },
    { id: 'flash', name: '消焰器', fx: { flashHide: true, recoilV: 0.95 } },
  ],
  barrel: [
    { id: 'long', name: '加长重型枪管', fx: { range: 1.3, recoilV: 0.92, ads: 1.1, mobility: 0.96 } },
    { id: 'short', name: '短突击枪管', fx: { range: 0.8, ads: 0.88, mobility: 1.04, sprintFire: 0.85 } },
    { id: 'fluted', name: '凹槽轻量枪管', fx: { range: 1.1, ads: 0.95, recoilH: 1.08 } },
  ],
  laser: [
    { id: 'echo', name: '回声芯片 · 命中自动标记', fx: { echo: true } },
    { id: 'tac', name: '5mW 战术激光', fx: { hip: 0.65, ads: 0.97, laser: true } },
    { id: 'mw1', name: '1mW 瞄准激光', fx: { ads: 0.9, sprintFire: 0.88, laser: true } },
  ],
  optic: [
    { id: 'polar', name: '极地镜 · 开镜滤雪', fx: { zoom: 2, optic: 'holo', polar: true } },
    { id: 'reddot', name: 'MRS 红点镜', fx: { zoom: 1.35, optic: 'reddot' } },
    { id: 'holo', name: '全息瞄准镜', fx: { zoom: 1.4, optic: 'holo', ads: 1.02 } },
    { id: 'acog', name: '4倍 ACOG', fx: { zoom: 4, optic: 'acog', ads: 1.08 } },
    { id: 'thermal', name: '热成像瞄具', fx: { zoom: 2.5, optic: 'thermal', ads: 1.12 } },
    { id: 'sniper', name: '高倍狙击镜', fx: { zoom: 7, optic: 'sniper', ads: 1.15 }, only: ['sniper', 'marksman'] },
  ],
  stock: [
    { id: 'none', name: '无枪托', fx: { mobility: 1.08, ads: 0.85, recoilV: 1.25, recoilH: 1.2 } },
    { id: 'tac', name: '战术枪托', fx: { recoilV: 0.9, recoilH: 0.9, ads: 1.04 } },
    { id: 'heavy', name: '重型固定枪托', fx: { recoilV: 0.82, recoilH: 0.85, mobility: 0.95, ads: 1.06 } },
  ],
  under: [
    { id: 'vgrip', name: '垂直握把', fx: { recoilV: 0.86, ads: 1.04 } },
    { id: 'agrip', name: '斜角握把', fx: { ads: 0.9, recoilH: 0.92 } },
    { id: 'bipod', name: '战术脚架', fx: { recoilV: 0.8, recoilH: 0.8, mobility: 0.97, ads: 1.05 } },
  ],
  mag: [
    { id: 'ext', name: '扩容弹匣', fx: { mag: 1.5, reload: 1.12, ads: 1.03 } },
    { id: 'drum', name: '大容量弹鼓', fx: { mag: 2, reload: 1.35, ads: 1.1, mobility: 0.95 }, not: ['shotgun', 'sniper', 'marksman', 'battle', 'pistol'] },
    { id: 'fast', name: '快拔双联弹匣', fx: { reload: 0.72 } },
  ],
  rear: [
    { id: 'rubber', name: '橡胶握把胶带', fx: { recoilV: 0.95, recoilH: 0.95 } },
    { id: 'grain', name: '颗粒握把胶带', fx: { ads: 0.95, sprintFire: 0.95 } },
    { id: 'stip', name: '防滑握把', fx: { hip: 0.9 } },
  ],
};

export const CAMOS = [
  { id: 'none', name: '标准' }, { id: 'desert', name: '沙漠' }, { id: 'woodland', name: '林地' },
  { id: 'digital', name: '都市数码' }, { id: 'tiger', name: '虎纹' }, { id: 'dragon', name: '赤鳞' }, { id: 'gold', name: '黄金' },
];

export function findAttachment(slot, id) { return (ATTACHMENTS[slot] || []).find(a => a.id === id); }

export function attachmentAllowed(weaponId, slot, att) {
  const w = WEAPONS[weaponId];
  if (!w.slots.includes(slot)) return false;
  if (att.only && !att.only.includes(w.type)) return false;
  if (att.not && att.not.includes(w.type)) return false;
  if (w.type === 'pistol' && slot === 'optic' && att.id !== 'reddot') return false;
  if (w.type === 'lmg' && slot === 'mag') return false;
  return true;
}

// 计算最终武器属性
export function computeStats(weaponId, attachments = {}) {
  const b = WEAPONS[weaponId];
  const s = {
    id: weaponId, name: b.name, type: b.type, cls: b.cls,
    dmgNear: b.dmg[0], dmgFar: b.dmg[1], rangeNear: b.range[0], rangeFar: b.range[1],
    rpm: b.rpm, mag: b.mag, reserve: b.reserve, reload: b.reload, ads: b.ads,
    recoilV: b.recoil[0], recoilH: b.recoil[1], hip: b.spread, adsSpread: b.adsSpread || 0.15,
    mobility: b.mobility, fire: b.fire, headMul: b.headMul, pellets: b.pellets || 1,
    sprintFire: b.sprintFire, suppressed: !!b.suppressed, zoom: 1.2, optic: 'iron', laser: false,
    projectile: b.projectile, sound: b.sound, shellReload: !!b.shellReload, flashHide: false,
  };
  if (b.defaultOptic && !attachments.optic) { s.optic = b.defaultOptic; s.zoom = b.defaultZoom || 7; }
  for (const slot in attachments) {
    const a = findAttachment(slot, attachments[slot]);
    if (!a || !attachmentAllowed(weaponId,slot,a)) continue;
    const fx = a.fx;
    if (fx.range) { s.rangeNear *= fx.range; s.rangeFar *= fx.range; }
    if (fx.ads) s.ads *= fx.ads;
    if (fx.mobility) s.mobility *= fx.mobility;
    if (fx.recoilV) s.recoilV *= fx.recoilV;
    if (fx.recoilH) s.recoilH *= fx.recoilH;
    if (fx.hip) s.hip *= fx.hip;
    if (fx.mag) { s.mag = Math.round(s.mag * fx.mag); s.reserve = Math.round(s.reserve * Math.min(fx.mag, 1.5)); }
    if (fx.reload) s.reload *= fx.reload;
    if (fx.sprintFire) s.sprintFire *= fx.sprintFire;
    if (fx.suppressed) s.suppressed = true;
    if (fx.flashHide) s.flashHide = true;
    if (fx.polar) s.polar = true;
    if (fx.echo) s.echo = true;
    if (fx.laser) s.laser = true;
    if (fx.zoom) { s.zoom = fx.zoom; s.optic = fx.optic; }
  }
  return s;
}

// 0-100 的属性条
export function statBars(s) {
  const c = v => Math.max(3, Math.min(100, v));
  const dps = s.dmgNear * s.pellets * s.rpm / 60;
  return {
    '精准度': c(100 - 38*s.adsSpread - 8*s.recoilH - 2*s.recoilV + (s.type==='shotgun'?s.adsSpread*24:0)),
    '伤害': c(s.dmgNear * s.pellets / 1.2),
    '射程': c(Math.sqrt(s.rangeFar/240)*100),
    '射速': c(s.rpm / 11),
    '机动性': c((s.mobility - 0.75) * 300),
    '操控性': c(100 - s.ads * 140 - s.reload * 6),
    '_dps': dps,
  };
}

export const PERKS = [
  [
    { id: 'doubletime', name: '双倍时间', desc: '战术冲刺时间翻倍，蹲伏移动速度提高30%。', icon: '⏩' },
    { id: 'scavenger', name: '拾荒者', desc: '击杀敌人后自动补充弹药与投掷物。', icon: '🎒' },
    { id: 'eod', name: '爆破专家', desc: '受到的爆炸与燃烧伤害降低50%，闪光效果减半。', icon: '🛡' },
    { id: 'coldblooded', name: '冷血', desc: '敌方AI锁定你的反应时间大幅延长，哨戒机枪与直升机优先级降低。', icon: '❄' },
    { id: 'quartermaster', name: '军需官', desc: '致命与战术装备上限各 +1，投掷物补给速度翻倍（每 20 秒补一个手雷）。', icon: '📦' },
  ],
  [
    { id: 'snowSight', name: '雪境视野', desc: '寒霜炼厂持续降低飞雪与浓雾遮挡。', icon: '❄' },
    { id: 'hardline', name: '强硬路线', desc: '每次使用战略支援少花 100 积分，最低 100。', icon: '⬇' },
    { id: 'overkill', name: '火力过载', desc: '可将第二把主武器作为副武器携带。', icon: '✚' },
    { id: 'ghost', name: '幽灵', desc: '不会被敌方UAV与雷达侦测到。', icon: '👻' },
    { id: 'quickfix', name: '速愈', desc: '击杀敌人立即恢复生命，生命恢复延迟缩短。', icon: '❤' },
  ],
  [
    { id: 'sleight', name: '快手', desc: '换弹速度提高35%。', icon: '✋' },
    { id: 'amped', name: '振奋', desc: '切枪与投掷速度提高，发射器换弹更快。', icon: '⚡' },
    { id: 'ninja', name: '静步', desc: '脚步声近乎无声，敌人无法通过声音察觉你。', icon: '👣' },
    { id: 'highalert', name: '高度警觉', desc: '当视野外的敌人瞄准你时，屏幕边缘会闪烁提示。', icon: '⚠' },
    { id: 'tactician', name: '战术投掷', desc: '战术装备上限 +2，且每次击杀额外补充 1 个闪光/烟雾。', icon: '🎯' },
  ],
];

export const LETHALS = [
  { id: 'frag', name: '破片手雷', desc: '可烹饪的延时破片手雷', count: 2 },
  { id: 'semtex', name: '粘性炸弹', desc: '粘附于任何表面，2秒后爆炸', count: 2 },
  { id: 'molotov', name: '燃烧瓶', desc: '撞击后爆燃，形成持续燃烧区域', count: 2 },
];
export const TACTICALS = [
  { id: 'flash', name: '闪光弹', desc: '使范围内的敌人致盲和失聪', count: 2 },
  { id: 'smoke', name: '烟雾弹', desc: '释放遮蔽视线的浓烟', count: 1 },
  { id: 'stim', name: '兴奋剂', desc: '立即恢复全部生命值', count: 1 },
];

export const KILLSTREAKS = [
  { id: 'uav', name: '侦察无人机', kills: 3, desc: '在小地图上显示敌人位置 30秒', icon: '📡' },
  { id: 'cluster', name: '炮击集火', kills: 5, desc: '在战略地图选取一片区域发起连续打击', icon: '✈' },
  { id: 'sentry', name: '哨戒机枪', kills: 6, desc: '部署一挺自动攻击敌人的机枪塔', icon: '🔫' },
  { id: 'heli', name: '武装直升机', kills: 7, desc: '直升机盘旋战场并攻击敌人 45秒，可被步枪或火箭击落', icon: '🚁' },
  { id: 'veil', name: '烟幕覆盖', kills: 3, desc: '战略地图选区 · 12 枚烟雾弹落地后展开', icon: '◌' },
  { id: 'clear', name: '极光滤镜', kills: 2, desc: '寒霜炼厂 · 减轻暴雪与雾霭 35 秒', icon: '❄' },
  { id: 'comet', name: '制导导弹', kills: 16, desc: '长按确认目标，20 秒后入场，30 秒时引发大范围冲击。全图均有震感与耳鸣。', icon: '☄' },
  { id: 'wp', name: '白磷弹', kills: 10, desc: '白磷覆盖整个战场，灼烧所有敌人', icon: '🔥' },
];

// 头盔与防弹衣：配装外观，可按每套配装单独选择；防弹衣可选「不穿」
// headArmor / bodyArmor：对应部位的伤害减免；mobility：移动速度倍率
export const HELMETS = [
  { id: 'none', name: '不戴头盔', desc: '只戴护目镜和头套，轻装上阵', icon: '🚫', headArmor: 0, mobility: 1.0, tags: ['无头部防护', '移动最快'] },
  { id: 'standard', name: '制式头盔', desc: '标准凯夫拉头盔，配耳罩与盔带', icon: '🪖', headArmor: 0.15, mobility: 0.97, tags: ['爆头伤害 -15%', '耳罩'] },
  { id: 'nvg', name: '夜视头盔', desc: '带夜视仪支架、配重包与通讯天线', icon: '🔭', headArmor: 0.18, mobility: 0.95, tags: ['爆头伤害 -18%', '夜视仪（战役）', '通讯天线'] },
  { id: 'heavy', name: '重型头盔', desc: '加厚盔体、护耳与可翻起面罩', icon: '🛡', headArmor: 0.3, mobility: 0.9, tags: ['爆头伤害 -30%', '可翻起面罩', '移动明显变慢'] },
];
export const VESTS = [
  { id: 'none', name: '不穿防弹衣', desc: '仅穿作战服，最轻便', icon: '🚫', bodyArmor: 0, mobility: 1.0, tags: ['无躯干防护', '移动最快'] },
  { id: 'light', name: '轻型防弹衣', desc: '只保护躯干要害，没有背包与护肩', icon: '🎽', bodyArmor: 0.08, mobility: 0.98, tags: ['躯干伤害 -8%', '无背包'] },
  { id: 'standard', name: '制式防弹衣', desc: '弹匣袋、护肩与背包齐全', icon: '🦺', bodyArmor: 0.15, mobility: 0.94, tags: ['躯干伤害 -15%', '弹匣袋', '护肩 + 背包'] },
  { id: 'heavy', name: '重型防弹衣', desc: '附加护颈、加厚肩甲与腹部护板', icon: '🛡', bodyArmor: 0.22, mobility: 0.88, tags: ['躯干伤害 -22%', '护颈', '腹部护板', '移动明显变慢'] },
];
export const gearOf = (id, kind) => (kind === 'helmet' ? HELMETS : VESTS).find(x => x.id === id) || null;

export const DEFAULT_CLASSES = [
  { name: '突击兵', primary: 'm4', patt: { optic: 'holo', under: 'vgrip', muzzle: 'comp' }, pcamo: 'none', secondary: 'm1911', satt: {}, scamo: 'none', lethal: 'frag', tactical: 'flash', perks: ['doubletime', 'ghost', 'sleight'], helmet: 'nvg', vest: 'standard' },
  { name: '近战突破', primary: 'mp5', patt: { optic: 'reddot', laser: 'tac', stock: 'none' }, pcamo: 'digital', secondary: 'm1911', satt: {}, scamo: 'none', lethal: 'semtex', tactical: 'flash', perks: ['doubletime', 'quickfix', 'ninja'], helmet: 'standard', vest: 'light' },
  { name: '狙击手', primary: 'l115', patt: { muzzle: 'suppressor', barrel: 'long' }, pcamo: 'woodland', secondary: 'm1911', satt: {}, scamo: 'none', lethal: 'frag', tactical: 'smoke', perks: ['coldblooded', 'ghost', 'highalert'], helmet: 'none', vest: 'light' },
  { name: '火力支援', primary: 'pkm', patt: { optic: 'reddot', under: 'bipod' }, pcamo: 'desert', secondary: 'rpg', satt: {}, scamo: 'none', lethal: 'molotov', tactical: 'stim', perks: ['eod', 'hardline', 'amped'], helmet: 'heavy', vest: 'heavy' },
  { name: '霰弹枪手', primary: 'm870', patt: { barrel: 'long', laser: 'tac' }, pcamo: 'tiger', secondary: 'revolver', satt: {}, scamo: 'none', lethal: 'semtex', tactical: 'stim', perks: ['scavenger', 'quickfix', 'ninja'], helmet: 'standard', vest: 'standard' },
];

export const DEFAULT_STREAKS = ['uav', 'cluster', 'heli'];

export const MP_MAPS = [
  { id: 'dune', name: '边狱小镇', desc: '推荐 8 人 · 多层巷道、矮墙与室内短距交锋', style: '沙漠 · 白昼', grad: 'linear-gradient(135deg,#d9a55b,#7a4f25)' },
  { id: 'frost', name: '寒霜炼厂', desc: '压缩机车间、蒸馏塔群与跨场检修桥', style: '雪地 · 阴天', grad: 'linear-gradient(135deg,#c9d6e3,#4f6275)' },
  { id: 'neon', name: '霓虹都市', desc: '环城夜市、换乘广场、五座天桥与屋顶索网', style: '都市 · 雨夜', grad: 'linear-gradient(135deg,#ff3fa4,#1b1f5e)' },
  { id: 'yard', name: '集装箱', desc: '推荐 4–5 人 · 交错堆场、七处穿箱通路和三座高架栈桥', style: '港口 · 黄昏', grad: 'linear-gradient(135deg,#ff9a3c,#5a2a3a)' },
  { id: 'airfield', name: '边境机场', desc: '推荐 10 人以上 · 长跑道、哨塔、贯通机库与滑索', style: '戈壁 · 黎明', grad: 'linear-gradient(135deg,#f3c58d,#4a3a32)' },
];

export const MP_MODES = [
  { id: 'tdm', name: '团队死斗', desc: '两支队伍对抗，率先达到击杀目标的队伍获胜。' },
  { id: 'dom', name: '占领', desc: '夺取并守住 A、B、C 三个据点以获取分数。' },
  { id: 'ffa', name: '自由混战', desc: '人人为敌，率先达到击杀目标者获胜。' },
];

export const BOT_NAMES = ['猎鹰', '蝮蛇', '雷霆', '北极狐', '老炮', '独狼', '夜莺', '铁拳', '野马', '黑曼巴', '响尾蛇', '秃鹫', '猎户', '灰熊', '刺刀', '暴风', '渡鸦', '钢锯', '寒鸦', '猛犸', '火蜥', '毒刺', '沙暴', '白鲨'];
