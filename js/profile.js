import { DEFAULT_CLASSES, DEFAULT_STREAKS, MAX_CLASSES, WEAPONS, PERKS, LETHALS, TACTICALS, KILLSTREAKS, HELMETS, VESTS, CAMOS } from './data.js';
import { filteredKit } from './workbench.js';
import { modelId, tintOf } from './operators.js';

// 校验并修复存档：旧版本/被改坏的配装里可能残留不存在的武器或配件 ID，
// 直接渲染会在 WEAPONS[id].name 处抛错，表现为配装、枪匠菜单打不开。
export function sanitizeProfile(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
  const def = JSON.parse(JSON.stringify(DEFAULT_CLASSES));
  const perkIds = new Set(PERKS.flat().map(x => x.id));
  const camoIds = new Set(CAMOS.map(x => x.id));
  const streakIds = new Set(KILLSTREAKS.map(x => x.id));
  const has = (list, id) => list.some(x => x.id === id);
  const cleanAttachments = (id, list) => filteredKit(id, list && typeof list === 'object' ? list : {});

  const storedClasses = Array.isArray(p.classes) ? p.classes : [];
  // classCount marks an intentional custom count (including shrinking below the 5 defaults).
  // Legacy saves without the marker still receive the original five default presets.
  const requested = Number(p.classCount);
  const count = Number.isInteger(requested) && requested >= 1
    ? Math.min(requested, MAX_CLASSES)
    : Math.min(MAX_CLASSES, Math.max(def.length, storedClasses.length));
  p.classes = Array.from({ length: count }, (_, i) => {
    const d = def[i % def.length];
    const raw = storedClasses[i] && typeof storedClasses[i] === 'object' ? storedClasses[i] : {};
    const c = Object.assign({}, d, raw);
    c.name = typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 12) : d.name;

    // 武器：必须存在且栏位匹配（火力过载时副武器栏可以放主武器）
    c.primary = WEAPONS[c.primary] && WEAPONS[c.primary].slot === 'primary' ? c.primary : d.primary;
    let perks = Array.isArray(c.perks) ? [...new Set(c.perks.filter(id => perkIds.has(id)))].slice(0, 3) : [];
    for (const id of d.perks) { if (perks.length >= 3) break; if (!perks.includes(id)) perks.push(id); }
    c.perks = perks;
    const overkill = perks.includes('overkill');
    const secondaryOk = WEAPONS[c.secondary] && (WEAPONS[c.secondary].slot === 'secondary' || (overkill && WEAPONS[c.secondary].slot === 'primary'));
    c.secondary = secondaryOk ? c.secondary : d.secondary;

    // 配件与迷彩：移除当前武器不再支持的条目
    c.patt = cleanAttachments(c.primary, c.patt);
    c.satt = cleanAttachments(c.secondary, c.satt);
    c.pcamo = camoIds.has(c.pcamo) ? c.pcamo : 'none';
    c.scamo = camoIds.has(c.scamo) ? c.scamo : 'none';

    // 装备、头盔、防弹衣
    c.lethal = has(LETHALS, c.lethal) ? c.lethal : d.lethal;
    c.tactical = has(TACTICALS, c.tactical) ? c.tactical : d.tactical;
    if (c.model !== undefined) c.model = modelId(c.model);
    if (!tintOf(c.tint)) delete c.tint;
    c.helmet = has(HELMETS, c.helmet) ? c.helmet : 'standard';
    c.vest = has(VESTS, c.vest) ? c.vest : 'standard';
    return c;
  });
  p.classCount = p.classes.length;

  // 连杀奖励：必须是 3 项有效且不重复的奖励
  let streaks = Array.isArray(p.streaks) ? [...new Set(p.streaks.filter(id => streakIds.has(id)))].slice(0, 3) : [];
  if (streaks.length !== 3) streaks = [...DEFAULT_STREAKS];
  p.streaks = streaks;

  p.selClass = Number.isInteger(+p.selClass) && +p.selClass >= 0 && +p.selClass < p.classes.length ? +p.selClass : 0;
  p.xp = Number.isFinite(+p.xp) && +p.xp > 0 ? +p.xp : 0;
  if (p.campaignBest != null && !(Number.isFinite(+p.campaignBest) && +p.campaignBest > 0)) p.campaignBest = null;
  return p;
}
