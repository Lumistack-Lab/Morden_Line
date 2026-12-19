// 编号与筹备报告一一对应；socket 是游戏内接口标签，weight 是相对原装的净增量（kg）。
// 同槽沿用旧键；变倍/夹式镜按完整镜组计，避免旧界面选到没有主镜的模块。
const common = (id, slot, name, socket, weight, shape, fx, desc) =>
  ({ kind:'common', ref:id, id, slot, name, socket, weight, shape, fx, desc });
export const COMMON_PARTS = [
  common('OPT-01','optic','微型红点瞄具','dot',.07,'micro',{optic:'reddot',zoom:1.25,ads:.96},'轻快近瞄，远景倍率低'),
  common('OPT-02','optic','全息瞄具','rail',.26,'wide',{optic:'holo',zoom:1.3,hip:.97,ads:1.03},'宽窗便于跟踪，举枪稍慢'),
  common('OPT-03','optic','封闭式微型红点','mini',.09,'closed',{optic:'reddot',zoom:1.45,adsSpread:.95,ads:1.02},'紧凑稳瞄，视窗较窄'),
  common('OPT-04','optic','开放式反射瞄具','mini',.06,'open',{optic:'reddot',zoom:1.15,ads:.94,adsSpread:1.04},'转火快，精度略降'),
  common('OPT-05','optic','1 倍棱镜瞄具','rail',.22,'prism',{optic:'holo',zoom:1,adsSpread:.91,ads:1.04},'刻线稳瞄，不放大'),
  common('OPT-06','optic','翻倒倍增器 · 红点组','rail',.34,'flip',{optic:'acog',zoom:3,altOptic:'reddot',altZoom:1,ads:1.08},'红点与三倍组合，额外镜体拖慢举枪'),
  common('OPT-07','optic','1–4× 低倍变倍镜','rail',.4,'variable',{optic:'acog',zoom:4,altOptic:'acog',altZoom:1,ads:1.07},'覆盖中距，举枪较慢'),
  common('OPT-08','optic','1–6× 高性能变倍镜','medium',.55,'variable',{optic:'acog',zoom:6,altOptic:'acog',altZoom:1,ads:1.12,swap:1.08},'远近兼顾，切换较慢'),
  common('OPT-09','optic','2.5–10× 中型步枪镜','precision',.64,'variable',{optic:'sniper',zoom:10,altOptic:'sniper',altZoom:2.5,ads:1.14},'远距识别，近处视野窄'),
  common('OPT-10','optic','3–15× 精确射击镜','precision',.77,'variable',{optic:'sniper',zoom:15,altOptic:'sniper',altZoom:3,ads:1.16,hip:1.1},'远距精瞄，腰射不便'),
  common('OPT-11','optic','4–32× 远距离瞄准镜','extreme',.97,'variable',{optic:'sniper',zoom:32,altOptic:'sniper',altZoom:4,ads:1.23,hip:1.18},'高倍搜索，近战负担大'),
  common('OPT-12','optic','热成像瞄具','rail',.58,'sensor',{optic:'thermal',zoom:3.4,ads:1.14},'热像识别，启动较慢'),
  common('OPT-13','optic','夹式夜视热像 · 日镜组','medium',.73,'clip',{optic:'thermal',zoom:4,altOptic:'acog',altZoom:4,ads:1.18},'保留日镜，前置模组增加负担'),

  common('MZL-01','muzzle','鸟笼消焰器','standardRifle',.08,'cage',{flashHide:true,recoilV:.97,ads:1.01},'抑制闪光，轻微增加举枪时间'),
  common('MZL-02','muzzle','四叉消焰器','rifle',.11,'fork',{flashHide:true,recoilH:.94,hip:1.03},'压低闪光，腰射略散'),
  common('MZL-03','muzzle','双室补偿器','standard',.14,'comp',{recoilV:.8,noise:1.18,recoilH:1.06},'减少上跳，横摆与声响增加'),
  common('MZL-04','muzzle','枪口制退器','large',.21,'brake',{recoilH:.82,recoilV:.85,adsSpread:1.08,noise:1.2},'降低后坐，精度与隐蔽性降低'),
  common('MZL-05','muzzle','线性冲击导向器','standard',.19,'cone',{hip:.92,ads:1.04},'腰射更稳，前重'),
  common('MZL-06','muzzle','闭膛挡板式消音器','standard',.37,'quiet',{suppressed:true,flashHide:true,noise:.5,recoilV:.95,ads:1.1},'低暴露，抬枪慢'),
  common('MZL-07','muzzle','流道式消音器','auto',.28,'flow',{suppressed:true,flashHide:true,noise:.68,ads:1.06,range:.96},'较轻的静音方案，射程稍短'),
  common('MZL-08','muzzle','大口径重型消音器','heavy',.81,'heavyQuiet',{suppressed:true,flashHide:true,noise:.57,recoilV:.87,mobility:.94,ads:1.14},'远距隐蔽，转移笨重'),
  common('MZL-09','muzzle','破门喉缩','choke',.12,'breach',{breach:1.6,adsSpread:1.09,range:.94},'强化障碍破坏，远射分散'),
  common('MZL-10','muzzle','圆柱喉缩','choke',.05,'wideChoke',{hip:1.14,adsSpread:1.15,range:.88,sprintFire:.92},'跑射覆盖宽，中程密度低'),
  common('MZL-11','muzzle','加长全喉缩','choke',.17,'tight',{adsSpread:.72,hip:.83,range:1.17,ads:1.08},'弹群收束，举枪偏慢'),

  common('UB-01','under','标准垂直握把','grip',.13,'vertical',{recoilV:.83,ads:1.05},'长连射稳定，举枪慢'),
  common('UB-02','under','短垂直握把','grip',.08,'stub',{recoilV:.91,hip:.95,ads:1.02},'轻量压跳，稳定幅度有限'),
  common('UB-03','under','斜角前握把','grip',.1,'angled',{hip:.82,sprintFire:.94,recoilH:1.06},'改善跑射，横摆增加'),
  common('UB-04','under','微型手挡','grip',.04,'stop',{recoilH:.94,ads:1.01},'低负担控摆，抬枪略慢'),
  common('UB-05','under','标准双脚架','support',.38,'pod',{bipod:true,recoilV:.87,adsSpread:.89,ads:1.08,mobility:.96},'支撑稳瞄，携行不便'),
  common('UB-06','under','云台式双脚架','precision',.61,'gimbal',{bipod:true,adsSpread:.75,recoilH:.8,ads:1.11,mobility:.94},'精瞄稳定，移动迟缓'),
  common('UB-07','rear','快拆背带环','sling',.05,'ring',{swap:.82,sprintFire:.93,hip:1.02},'切换快，腰射稍散'),
  common('UB-08','rear','双点软垫战术背带','sling',.19,'sling',{swap:.94,adsSpread:.92,sprintFire:1.04},'持枪稳，跑射较慢'),
  common('UB-09','under','斜置机械瞄具','rail',.1,'offset',{backupSight:true,ads:.96,hip:1.05},'提供应急近瞄，侧向遮挡'),

  common('IL-01','laser','紧凑枪灯','mini',.1,'smallLight',{flashlight:true,hip:.94,ads:1.02},'近处照明，略增负重'),
  common('IL-02','laser','长枪战术灯','rail',.2,'light',{flashlight:true,hip:.92,ads:1.05},'远端照明，抬枪稍慢'),
  common('IL-03','laser','可见光激光','dot',.06,'beam',{laser:true,hip:.75,adsSpread:1.05},'腰射提示，暴露指向'),
  common('IL-04','laser','红外激光指示器','rail',.12,'ir',{irLaser:true,ads:1.02},'夜视指示，白天仅有负担'),
  common('IL-05','laser','激光与照明一体模块','rail',.29,'combo',{laser:true,irLaser:true,flashlight:true,hip:.71,ads:1.08},'复合照明，体积大'),
  common('IL-06','laser','手枪灯与激光模块','sidearm',.15,'combo',{laser:true,flashlight:true,hip:.77,swap:1.08,ads:1.05},'近战指示，切枪慢'),

  common('AMM-01','ammo','标准全金属被甲弹','ball',.03,'ball',{ammo:'ball',reserve:1.1,reload:1.02},'常规伤害，携弹更多，装填稍慢'),
  common('AMM-02','ammo','穿甲弹','ball',.09,'ap',{ammo:'ap',penetration:1.45,dmgNear:.92,reserve:.8},'对甲强化，近伤和备弹降低'),
  common('AMM-03','ammo','亚音速弹','quiet',-.03,'sub',{ammo:'sub',noise:.68,dmgFar:.82,range:.86,recoilV:.93},'低声响，远处伤害衰减快'),
  common('AMM-04','ammo','比赛级精确弹','rifle',.04,'match',{ammo:'match',adsSpread:.72,reserve:.75},'提高精度，备弹偏少'),
  common('AMM-05','ammo','易碎弹','close',-.04,'frag',{ammo:'frag',dmgNear:1.08,penetration:.52,dmgFar:.85},'近战增伤，远端穿透差'),
  common('AMM-06','ammo','曳光弹','tracer',.07,'trace',{ammo:'tracer',tracer:true,recoilH:.93,hip:1.03},'连续修正，容易暴露'),
  common('AMM-07','ammo','空尖扩张弹','light',.02,'hollow',{ammo:'hollow',dmgNear:1.13,penetration:.64,range:.83},'近处重击，穿透与射程下降'),
  common('AMM-08','ammo','12 号鹿弹','shell',.08,'buck',{ammo:'buck',dmgNear:1.12,range:.88,recoilV:1.08},'近战爆发，远射受限'),
  common('AMM-09','ammo','12 号独头弹','shell',.1,'slug',{ammo:'slug',pellets:1,dmgNear:5.3,dmgFar:7,adsSpread:.08,hip:.55,range:2.65,penetration:1.24,ads:1.07},'单弹远射，失去扇面覆盖'),
  common('AMM-10','ammo','12 号低后坐鸟弹','shell',-.09,'bird',{ammo:'bird',pellets:14,dmgNear:.47,dmgFar:.55,range:.7,recoilV:.72,rpm:1.1,penetration:.55},'密集低跳，单粒伤害低'),
  common('AMM-11','ammo','12 号破门弹','shell',.06,'door',{ammo:'breach',breach:2.3,dmgNear:.68,range:.55,recoilH:.91},'专攻障碍，常规伤害低'),
];

// 只共享指定部件，不通过大类或相似名称放行。适配器已随件计入重量与外形。
const family = (id, slot, name, weapons, weight, shape, fx, desc) =>
  ({kind:'family', ref:id, id, slot, name, weapons:weapons.split(' '), weight, shape, fx, desc});
export const FAMILY_PARTS = [
  family('FAM-01','rear','AR 族 · 轮廓握套','m4 hk416 m16 mpx',.06,'wrap',{sprintFire:.89,hip:.96,recoilH:1.04},'起手快，横摆略大'),
  family('FAM-02','stock','重型 AR 族 · 支撑托','ar10 m110 hk417',.31,'pad',{adsSpread:.86,recoilH:.92,ads:1.07},'减少偏移，举枪慢'),
  family('FAM-03','optic','AK 族 · 侧置镜组','ak ak74 vityaz ak308 rpk16',.36,'side',{optic:'acog',zoom:3.2,ads:1.07},'中距侧镜，增加负重'),
  family('FAM-04','optic','AK 霰弹族 · 侧轨反射镜','saiga vepr12',.23,'side',{optic:'reddot',zoom:1.6,adsSpread:.93,ads:1.05},'中近稳瞄，转向稍慢'),
  family('FAM-05','stock','SCAR 族 · 折叠托','scarl scar',-.17,'fold',{sprintFire:.85,ads:.94,recoilV:1.14},'转移灵活，连射偏跳'),
  family('FAM-06','muzzle','紧凑冲锋族 · 短消音','mp5 mp9 uzi pp2000 vityaz scorpion mpx apc9',.2,'shortQuiet',{suppressed:true,noise:.62,range:.9,ads:1.04},'降低暴露，远端较弱'),
  family('FAM-07','laser','无托族 · 侧置灯','aug famas tar21 qbz95 f2000 vhs2',.13,'sideLight',{flashlight:true,hip:.87,ads:1.03},'近战照明，负担略增'),
  family('FAM-08','under','战斗步枪族 · 支援架','fal g3 m14 scar ar10 ace52 arx200 ak308',.44,'rest',{bipod:true,recoilV:.81,mobility:.95},'重击更稳，推进慢'),
  family('FAM-09','optic','精确射手族 · 测距镜','svd m110 hk417 qbu88',.42,'rangefinder',{optic:'sniper',zoom:6,adsSpread:.91,ads:1.09},'远距补射，近处举枪慢'),
  family('FAM-10','laser','泵动族 · 夹具灯','m870 m590',.17,'clamp',{flashlight:true,hip:.9,sprintFire:1.05},'扩大照明，跑射慢'),
  family('FAM-11','rear','贝系霰弹族 · 软背带','benelli m3',.16,'strap',{swap:.88,recoilH:.91,ads:1.03},'换肩轻松，抬枪略慢'),
  family('FAM-12','mag','盒匣霰弹族 · 适配匣','saiga vepr12',.36,'adapter',{capacity:12,reload:1.17,mobility:.97},'含专用适配器，扩容但换弹慢'),
  family('FAM-13','mag','G 系 · 共用长匣','g17 g18',.12,'stick',{capacity:24,ads:1.05,reload:1.1},'持续射击，换弹稍慢'),
  family('FAM-14','mag','M9 族 · 轻快匣','m9 m93r',-.04,'quick',{capacity:15,reload:.81,recoilH:1.06},'换弹快，容量限十五发'),
  family('FAM-15','under','栓狙族 · 折叠脚架','l115 tac50 trg42 sv98 m24 ssg08',.39,'foldPod',{bipod:true,adsSpread:.79,recoilV:.88,mobility:.96},'架点精准，移动偏慢'),
];
