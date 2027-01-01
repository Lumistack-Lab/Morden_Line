// 游戏数据：武器、配件、Perk、连杀奖励、投掷物、地图列表

import { WEAPONS } from './armory.js';
import { COMMON_PARTS, FAMILY_PARTS } from './parts.js';
import { EXCLUSIVE_PARTS } from './partsKits.js';
export { COMMON_PARTS, FAMILY_PARTS, EXCLUSIVE_PARTS };
export { WEAPONS, PRIMARY_ORDER, SECONDARY_ORDER } from './armory.js';

export const SLOT_NAMES = {
  muzzle: '枪口', barrel: '枪管', laser: '激光', optic: '瞄准镜', stock: '枪托', under: '下挂', mag: '弹匣', rear: '后握把',
  ammo: '弹种', kit: '专属套件',
};

// 配件效果：乘数 (>1 表示数值变大)
export const ATTACHMENTS = {
  muzzle: [
    { id: 'suppressor', name: '战术消音器', fx: { suppressed: true, noise: .5, range: 1.1, ads: 1.07 }, desc: '射击不会在敌方雷达上暴露', weight: 0.31 },
    { id: 'comp', name: '补偿器', fx: { recoilV: 0.85, recoilH: 1.05 }, weight: 0.12, desc: '降低上跳，横摆增加' },
    { id: 'brake', name: '枪口制退器', fx: { recoilH: 0.8, recoilV: 0.95, ads: 1.03 }, weight: 0.16, desc: '控制横摆，抬枪略慢' },
    { id: 'flash', name: '消焰器', fx: { flashHide: true, recoilV: 0.95 }, weight: 0.08, desc: '减少闪光，略增重量' },
  ],
  barrel: [
    { id: 'long', name: '加长重型枪管', fx: { range: 1.3, recoilV: 0.92, ads: 1.1, mobility: 0.96 }, weight: 0.42, desc: '延长射程，移速与举枪变慢' },
    { id: 'short', name: '短突击枪管', fx: { range: 0.8, ads: 0.88, mobility: 1.04, sprintFire: 0.85 }, weight: -0.28, desc: '轻便快瞄，远端衰减早' },
    { id: 'fluted', name: '凹槽轻量枪管', fx: { range: 1.1, ads: 0.95, recoilH: 1.08 }, weight: -0.12, desc: '轻量快瞄，横摆增加' },
  ],
  laser: [
    { id: 'echo', name: '回声芯片 · 命中自动标记', fx: { echo: true }, weight: 0.08, desc: '命中后标记，存在冷却' },
    { id: 'tac', name: '5mW 战术激光', fx: { hip: 0.65, ads: 0.97, laser: true }, weight: 0.1, desc: '腰射集中，暴露指向' },
    { id: 'mw1', name: '1mW 瞄准激光', fx: { ads: 0.9, sprintFire: 0.88, laser: true }, weight: 0.07, desc: '缩短跑射延迟，暴露指向' },
  ],
  optic: [
    { id: 'polar', name: '极地镜 · 开镜滤雪', fx: { zoom: 2, optic: 'holo', polar: true }, weight: 0.24, desc: '滤雪观察，额外负重' },
    { id: 'reddot', name: 'MRS 红点镜', fx: { zoom: 1.35, optic: 'reddot' }, weight: 0.09, desc: '清晰近瞄，放大有限' },
    { id: 'holo', name: '全息瞄准镜', fx: { zoom: 1.4, optic: 'holo', ads: 1.02 }, weight: 0.22, desc: '宽窗瞄准，举枪略慢' },
    { id: 'acog', name: '4倍 ACOG', fx: { zoom: 4, optic: 'acog', ads: 1.08 }, weight: 0.38, desc: '四倍中瞄，举枪慢' },
    { id: 'thermal', name: '热成像瞄具', fx: { zoom: 2.5, optic: 'thermal', ads: 1.12 }, weight: 0.61, desc: '热像观察，抬枪慢' },
    { id: 'sniper', name: '高倍狙击镜', fx: { zoom: 7, optic: 'sniper', ads: 1.15 }, only: ['sniper', 'marksman'], weight: 0.74, desc: '远距搜索，抬枪慢' },
  ],
  stock: [
    { id: 'none', name: '无枪托', fx: { mobility: 1.08, ads: 0.85, recoilV: 1.25, recoilH: 1.2 }, weight: -0.36, desc: '机动更快，后坐增大' },
    { id: 'tac', name: '战术枪托', fx: { recoilV: 0.9, recoilH: 0.9, ads: 1.04 }, weight: 0.18, desc: '降低后坐，抬枪稍慢' },
    { id: 'heavy', name: '重型固定枪托', fx: { recoilV: 0.82, recoilH: 0.85, mobility: 0.95, ads: 1.06 }, weight: 0.45, desc: '稳固重托，移动慢' },
  ],
  under: [
    { id: 'vgrip', name: '垂直握把', fx: { recoilV: 0.86, ads: 1.04 }, weight: 0.14, desc: '降低上跳，开镜慢' },
    { id: 'agrip', name: '斜角握把', fx: { ads: 0.9, recoilH: 0.92 }, weight: 0.1, desc: '快速推枪，增加负重' },
    { id: 'bipod', name: '战术脚架', fx: { bipod:true, recoilV: 0.8, recoilH: 0.8, mobility: 0.97, ads: 1.05 }, weight: 0.4, desc: '支撑稳定，移动较慢' },
  ],
  mag: [
    { id: 'ext', name: '扩容弹匣', fx: { mag: 1.5, reload: 1.12, ads: 1.03 }, weight: 0.26, desc: '扩大弹容，换弹变慢' },
    { id: 'drum', name: '大容量弹鼓', fx: { mag: 2, reload: 1.35, ads: 1.1, mobility: 0.95 }, not: ['shotgun', 'sniper', 'marksman', 'battle', 'pistol'], weight: 0.84, desc: '长时压制，负重较大' },
    { id: 'fast', name: '快拔双联弹匣', fx: { reload: 0.72 }, weight: 0.17, desc: '快速换弹，多带一匣' },
  ],
  rear: [
    { id: 'rubber', name: '橡胶握把胶带', fx: { recoilV: 0.95, recoilH: 0.95 }, weight: 0.05, desc: '降低偏移，略增重量' },
    { id: 'grain', name: '颗粒握把胶带', fx: { ads: 0.95, sprintFire: 0.95 }, weight: 0.03, desc: '快速起手，略增重量' },
    { id: 'stip', name: '防滑握把', fx: { hip: 0.9 }, weight: 0.04, desc: '腰射更稳，略增重量' },
  ],
  ammo: [], kit: [],
};

export const CAMOS = [
  { id: 'none', name: '标准' }, { id: 'desert', name: '沙漠' }, { id: 'woodland', name: '林地' },
  { id: 'digital', name: '都市数码' }, { id: 'tiger', name: '虎纹' }, { id: 'dragon', name: '赤鳞' }, { id: 'gold', name: '黄金' },
];


for (const [slot, list] of Object.entries(ATTACHMENTS)) {
  for (const a of list) Object.assign(a, {slot, kind:'legacy', shape:a.id});
}
for (const a of [...COMMON_PARTS, ...FAMILY_PARTS, ...EXCLUSIVE_PARTS]) ATTACHMENTS[a.slot].push(a);

const bySlot = new Map(Object.entries(ATTACHMENTS).map(([slot,list]) =>
  [slot,new Map(list.map(a => [a.id,a]))]));

export function findAttachment(slot, id) { return bySlot.get(slot)?.get(id); }

// 只从目录取效果；存档/网络数据不能注入 fx 或改变准入条件。
function fitReason(w, slot, a) {
  if (!w) return '未知武器';
  if (!a || a.slot !== slot) return '未知配件或槽位不符';
  if (!w.slots.includes(slot)) return `没有${SLOT_NAMES[slot]}槽`;
  if (a.kind === 'exclusive' && a.ref !== w.ref) return `仅限 ${a.ref} 专属型号`;
  if (w.id==='p90' && (slot==='mag' || slot==='stock') && a.kind!=='exclusive') return '需要 P90 专属接口';
  if (a.weapons && !a.weapons.includes(w.id)) return '枪族接口不符';
  if (a.socket && !w.sockets.includes(a.socket)) return slot === 'ammo' ? '弹种不符' : `${SLOT_NAMES[slot]}接口不符`;
  if ((a.only && !a.only.includes(w.type)) || a.not?.includes(w.type)) return '武器类别不支持';
  if (a.kind === 'legacy' && w.type === 'pistol' && slot === 'optic' && a.id !== 'reddot') return '需要手枪镜座';
  return '';
}

function conflict(a, b) {
  if (a.blocks?.includes(b.slot) || b.blocks?.includes(a.slot)) return true;
  // 单弹不叠加扇面收束/扩散；同槽点击表示替换。
  return (a.fx.ammo === 'slug' && b.socket === 'choke') || (b.fx.ammo === 'slug' && a.socket === 'choke');
}

const keyOf = value => typeof value === 'string' ? value : value?.id;
export function kitReason(weaponId, slot, attObject, selected = {}) {
  const w = WEAPONS[weaponId];
  if (attObject?.slot && attObject.slot !== slot) return '配件槽位不符';
  const a = findAttachment(slot,keyOf(attObject));
  const reason = fitReason(w,slot,a);
  if (reason || !selected) return reason;
  for (const other of w.slots) {
    if (other === slot || !Object.hasOwn(selected,other)) continue;
    const b = findAttachment(other,keyOf(selected[other]));
    if (b && !fitReason(w,other,b) && conflict(a,b)) return `与${SLOT_NAMES[other]}「${b.name}」冲突`;
  }
  return '';
}

export function attachmentAllowed(weaponId, slot, att, selected) {
  return kitReason(weaponId,slot,att,selected ?? null) === '';
}

// 固定优先级：整套转换 > 弹种 > 独立部件。只检查槽位及互斥规则。
const priority = ['kit','ammo',...Object.keys(SLOT_NAMES).filter(s => s !== 'kit' && s !== 'ammo')];
export function normalizeKit(weaponId, att) {
  const out = {};
  if (!WEAPONS[weaponId] || !att || typeof att !== 'object' || Array.isArray(att)) return out;
  for (const slot of priority) {
    if (!Object.hasOwn(att,slot)) continue;
    const a = findAttachment(slot,keyOf(att[slot]));
    if (a && !kitReason(weaponId,slot,att[slot],out)) out[slot] = a.id;
  }
  return out;
}

// 除明确的替换字段外，fx 数值都是倍率。前两项收益取全额，后续取四分之一，代价不折扣。
const replaceStats = new Set(['capacity','reloadSeconds','pellets','optic','zoom','altOptic','altZoom','ammo','fire','trajectory','armDistance']);
const lowerBetter = new Set(['ads','hip','recoilV','recoilH','reload','adsSpread','sprintFire','swap','noise','lockTime']);
function stacked(key, values) {
  const sign = lowerBetter.has(key) ? 1 : -1;
  values.sort((a,b) => sign*(a-b));
  return values.reduce((total,v,i) => total * (i >= 2 && sign*(v-1) < 0 ? 1+(v-1)*.25 : v), 1);
}

export function computeStats(weaponId, attachments = {}) {
  const b = WEAPONS[weaponId];
  const kit = normalizeKit(weaponId,attachments);
  const s = {
    id:weaponId, name:b.name, type:b.type, cls:b.cls, weight:b.weight,
    dmgNear:b.dmg[0], dmgFar:b.dmg[1], rangeNear:b.range[0], rangeFar:b.range[1],
    rpm:b.rpm, mag:b.mag, reserve:b.reserve, reload:b.reload, ads:b.ads,
    recoilV:b.recoil[0], recoilH:b.recoil[1], hip:b.spread, adsSpread:b.adsSpread || .15,
    mobility:b.mobility, fire:b.fire, headMul:b.headMul, pellets:b.pellets || 1,
    sprintFire:b.sprintFire, suppressed:!!b.suppressed, flashHide:false, laser:false,
    optic:b.defaultOptic || 'iron', zoom:b.defaultOptic ? b.defaultZoom : 1.2,
    projectile:b.projectile, sound:b.sound, shellReload:!!b.shellReload,
    swap:1, heatGain:1, noise:b.suppressed ? .5 : 1, penetration:1, breach:1, ammo:b.ammo,
    flashlight:false, irLaser:false, tracer:false, backupSight:false, bipod:false,
    target:b.target, trajectory:b.trajectory, lockTime:b.lockTime, blastRadius:b.blastRadius,
  };
  const factors = new Map();
  for (const [slot,id] of Object.entries(kit)) {
    const a = findAttachment(slot,id);
    s.weight += a.weight;
    for (const [key,v] of Object.entries(a.fx)) {
      if (key === 'capacity') s.mag = v;
      else if (key === 'reloadSeconds') s.reload = v;
      else if (typeof v === 'boolean' || replaceStats.has(key)) s[key] = v;
      else {
        if (!factors.has(key)) factors.set(key,[]);
        factors.get(key).push(v);
      }
    }
  }
  for (const [key,values] of factors) {
    const factor = stacked(key,values);
    if (key === 'range') { s.rangeNear *= factor; s.rangeFar *= factor; }
    else s[key] *= factor;
    if (key === 'mag') s.reserve *= Math.min(factor,1.5); // 保留旧扩容行为
  }
  s.mag = Math.round(s.mag);
  s.reserve = Math.round(s.reserve);
  s.weight = Math.round(s.weight*1000)/1000;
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
  { id: 'uav', name: '侦察无人机', kills: 6, desc: '在小地图上显示敌人位置 30秒', icon: '📡' },
  { id: 'cluster', name: '炮击集火', kills: 9, desc: '在战略地图选取一片区域发起连续打击', icon: '✈' },
  { id: 'sentry', name: '哨戒机枪', kills: 11, desc: '部署一挺自动攻击敌人的机枪塔', icon: '🔫' },
  { id: 'heli', name: '武装直升机', kills: 13, desc: '每人同时最多 3 架，盘旋攻击 45 秒，可被步枪或火箭击落', icon: '🚁' },
  { id: 'veil', name: '烟幕覆盖', kills: 6, desc: '战略地图选区 · 19 枚烟雾弹分两圈和中心落地后展开', icon: '◌' },
  { id: 'clear', name: '极光滤镜', kills: 4, desc: '寒霜炼厂 · 减轻暴雪与雾霭 35 秒', icon: '❄' },
  { id: 'comet', name: '制导导弹', kills: 50, desc: '打击半径按开放区域面积缩放，20 秒入场，30 秒冲击。全图震感与耳鸣，首发 5000 积分，之后每次加 1250。', icon: '☄' },
  { id: 'wp', name: '白磷弹', kills: 18, desc: '战术地图选定一片区域，持续 10 秒；离开范围就能避开后续伤害', icon: '🔥' },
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

// 配装套数可由玩家自定义；上限用于避免存档与侧栏无限膨胀。
export const MAX_CLASSES = 99;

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
  { id: 'neon', name: '霓虹都市', desc: '老城巷、新幢与主城区 · 异层连廊、屋顶索网和金融广场', style: '都市 · 雨夜', grad: 'linear-gradient(135deg,#ff3fa4,#1b1f5e)' },
  { id: 'yard', name: '集装箱', desc: '推荐 4–5 人 · 交错堆场、七处穿箱通路和三座高架栈桥', style: '港口 · 黄昏', grad: 'linear-gradient(135deg,#ff9a3c,#5a2a3a)' },
  { id: 'airfield', name: '边境机场', desc: '推荐 10 人以上 · 长跑道、哨塔、贯通机库与滑索', style: '戈壁 · 黎明', grad: 'linear-gradient(135deg,#f3c58d,#4a3a32)' },
  { id: 'midnight', name: '暗夜沼泽山庄', desc: '推荐 12 人以上 · 密林听声、六层庙堂与断崖滑翔', style: '山地 · 深夜', grad: 'linear-gradient(145deg,#345779,#081319)' },
];

export const MP_MODES = [
  { id: 'tdm', name: '团队死斗', desc: '两支队伍对抗，率先达到击杀目标的队伍获胜。' },
  { id: 'ffa', name: '自由混战', desc: '人人为敌，率先达到击杀目标者获胜。' },
  { id: 'dom', name: '占领', desc: '夺取并守住 A、B、C 三个据点以获取分数。' },
];

export const BOT_NAMES = ['猎鹰', '蝮蛇', '雷霆', '北极狐', '老炮', '独狼', '夜莺', '铁拳', '野马', '黑曼巴', '响尾蛇', '秃鹫', '猎户', '灰熊', '刺刀', '暴风', '渡鸦', '钢锯', '寒鸦', '猛犸', '火蜥', '毒刺', '沙暴', '白鲨',
  '流火','霜刃','海隼','雨燕','石鸮','岩羊','破浪','火山','月蚀','冬雷','炽风','冷锋',
  '雾灯','回声','暗潮','铁杉','云豹','金雕','红隼','雪豹','雪狼','北辰','天狼','苍鹰',
  '松针','灰烬','青铜','燧石','白桦','灰隼','信标','哨兵','路标','海礁','黑帆','银鲟',
  '溪石','晨星','飞廉','砾石','飞燕','迅鹿','铁犀','雨幕','雾鸦','繁星','银狐','远航',
  '断峰','守望','玄武','青鸾','墨羽','流萤','炭火','钴蓝','青岚','虹影','长弓','巡风',
  '苍松','沙隼','冷杉','冻原','霁雪','晚钟','铁羽','逐光','霜熊','浮标','白浪','雪松'];
