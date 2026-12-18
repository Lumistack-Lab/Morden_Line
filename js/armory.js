// 报告编号 → 存档键、游戏平衡与美术骨架。数值是游戏参数，模型比例是视图空间，不是实物规格。
// ref,id,name,近伤,远伤,衰减起止,rpm,容量,备弹,换弹,举枪ms,纵/横后坐,腰射,移动,模式,托,供弹,涂层,机匣,护木,前段,定位
export const ROSTER = [
  ["AR-04","m4","M4A1",28,20,29,57,800,30,150,2.1,240,90,45,32,96,"auto","m4","straight","black",28,25,23,"均衡易控，远距伤害一般"],
  ["AR-01","ak","AKM",36,25,30,63,600,30,120,2.45,278,142,79,38,93,"auto","ak","curved","wood",30,21,27,"单发重，连续射击上跳大"],
  ["AR-02","ak74","AK-74M",31,22,33,64,655,30,150,2.31,252,96,53,34,95,"auto","ak","curved","black",30,21,26,"纵向稳定，爆发略慢"],
  ["AR-03","m16","M16A4",34,25,38,78,910,30,120,2.28,290,76,31,41,92,"burst","fixed","straight","black",29,32,24,"三发点射集中，点射间需停顿"],
  ["AR-05","hk416","HK416A5",29,21,32,63,770,30,150,2.38,262,82,39,34,93,"auto","m4","straight","green",29,26,19,"压枪轻松，换弹稍慢"],
  ["AR-06","scarl","FN SCAR-L Mk2",32,23,32,65,680,30,150,2.21,250,111,42,35,94,"auto","scar","straight","tan",31,22,20,"中程稳定，近身射速偏低"],
  ["AR-08","aug","Steyr AUG A3",30,24,36,70,714,30,120,2.66,245,90,34,32,97,"auto","bull","straight","green",27,17,20,"紧凑精准，换弹慢"],
  ["AR-09","famas","FAMAS F1",32,19,24,53,1030,25,125,2.74,211,81,59,32,99,"burst","carry","straight","black",27,16,19,"三连发迅猛，远处损失大"],
  ["AR-10","tar21","IWI Tavor TAR-21",29,20,27,52,860,30,120,2.56,226,119,55,31,98,"auto","bull","straight","tan",26,19,18,"转火快，连射易偏移"],
  ["AR-13","qbz95","QBZ-95-1",30,22,34,65,735,30,150,2.49,250,82,47,33,97,"auto","carry","straight","black",30,21,22,"腰射灵活，装填较慢"],
  ["AR-14","qbz191","QBZ-191",29,23,34,67,758,30,150,2.18,239,95,38,35,95,"auto","skeleton","straight","black",28,24,21,"中程跟枪，腰射一般"],
  ["AR-15","g36c","HK G36C",31,17,21,48,785,30,120,2.06,205,100,58,28,101,"auto","skeleton","straight","green",26,18,14,"室内机动，伤害较早衰减"],
  ["SMG-01","mp5","HK MP5A3",27,16,17,39,805,30,150,1.94,174,72,38,23,104,"auto","mp5","curved_small","black",23,15,11,"近距稳，远端威力弱"],
  ["SMG-02","mp7","HK MP7A2",23,15,16,36,960,40,160,2.05,152,74,48,21,106,"auto","mp7","pistol_long","black",21,12,10,"机动出色，单发较轻"],
  ["SMG-03","mp9","B&T MP9",22,12,14,31,1040,30,150,2.07,134,99,62,20,109,"auto","fold","pistol_long","tan",18,11,9,"举枪极快，远距难控"],
  ["SMG-04","p90","FN P90",24,15,17,38,885,50,150,2.93,191,70,38,24,103,"auto","p90","top","black",26,18,12,"顶置大弹匣，换弹时间长"],
  ["SMG-05","ump","HK UMP45",36,19,20,41,568,25,125,2.12,208,114,44,26,101,"auto","skeleton","straight","black",25,18,15,"单发重，射速慢"],
  ["SMG-06","vector","KRISS Vector",22,12,13,32,1140,25,125,2.26,177,66,64,24,103,"auto","fold","pistol_long","tan",24,12,10,"近战爆发，弹匣消耗快"],
  ["SMG-11","bison","PP-19 Bizon",23,14,17,39,740,64,192,3.14,235,85,46,28,99,"auto","ak","helical","black",26,15,13,"持续压制，前重举枪慢"],
  ["SMG-15","qcw05","QCW-05",24,14,18,38,870,50,150,2.84,191,89,42,25,102,"auto","bull","straight","black",26,18,20,"内置消音，远距偏弱"],
  ["BR-01","fal","FN FAL 50.00",54,38,39,81,385,20,80,2.54,309,182,58,45,91,"semi","fixed","straight","wood",32,26,33,"高单发，连点恢复慢"],
  ["BR-02","g3","HK G3A3",57,41,46,90,340,20,80,2.82,327,210,52,49,90,"semi","fixed","straight","green",34,27,30,"远端重击，抬枪较慢"],
  ["BR-03","m14","M14",52,40,45,92,410,20,80,2.76,324,185,72,50,90,"semi","fixed","box10","wood",32,25,36,"精确快点，水平摆动大"],
  ["BR-04","scar","FN SCAR-H Mk2",44,32,32,68,545,20,100,2.37,292,160,72,40,92,"auto","scar","straight","tan",32,25,25,"全自动重击，弹匣较小"],
  ["DMR-01","svd","SVD Dragunov",72,55,60,124,280,10,50,2.76,370,227,60,60,88,"semi","skeleton","box10","wood",32,24,45,"高单发，补射需要回稳"],
  ["DMR-02","m110","M110 SASS",65,53,66,135,315,20,60,3.06,397,179,41,61,86,"semi","fixed","straight","tan",32,31,39,"稳定补射，装填偏慢"],
  ["DMR-03","hk417","HK417A2",60,46,47,105,376,20,80,2.66,310,184,55,51,91,"semi","m4","straight","black",31,26,28,"近中距离灵活，远端稍弱"],
  ["DMR-04","qbu88","QBU-88",56,43,48,101,402,10,60,2.39,279,150,43,47,95,"semi","bull","box10","green",32,25,33,"轻便回正快，单发较低"],
  ["SG-01","m870","Remington 870 Tactical",17,5,7,17,76,6,36,0.53,244,372,122,51,99,"pump","fixed","tube","black",26,18,31,"泵动爆发，空仓恢复慢"],
  ["SG-02","m590","Mossberg 590A1",16,6,8,19,70,8,32,0.58,271,415,105,55,94,"pump","fixed","tube","tan",28,21,35,"防守续航，转向笨重"],
  ["SG-03","benelli","Benelli M4",15,4,7,16,206,8,32,0.57,248,334,113,56,96,"semi","skeleton","tube","black",26,21,28,"半自动追击，散布较宽"],
  ["SG-07","saiga","Saiga-12K",14,4,6,15,268,8,32,2.44,280,318,140,64,93,"semi","ak","curved","black",30,21,25,"弹匣快换，远距分散"],
  ["SG-09","ksg","Kel-Tec KSG",15,5,7,17,85,14,28,0.62,264,399,114,54,95,"pump","bull","twin","green",28,21,15,"双仓续航，逐发装填久"],
  ["SR-01","l115","Accuracy International L115A3",115,104,85,168,44,5,30,3.18,480,450,78,90,87,"bolt","sniper","box5","green",34,26,49,"远程强，拉栓较慢"],
  ["SR-02","m82","Barrett M82A1",126,109,96,210,104,10,20,4.86,730,710,142,118,74,"semi","heavy","box10","black",41,33,55,"半自动重型，瞄准迟缓"],
  ["SR-03","m200","CheyTac M200 Intervention",119,110,112,240,35,7,21,4.13,629,542,84,108,79,"bolt","skeleton","box10","tan",36,33,57,"超远距专精，射后间隔长"],
  ["SR-07","m24","US Army M24 SWS",101,87,69,151,59,5,35,2.92,394,339,55,76,91,"bolt","fixed","box5","green",31,24,43,"快速拉栓，远距依赖精准命中"],
  ["SR-10","psg1","HK PSG1",82,64,71,148,196,10,40,3.42,446,294,70,72,85,"semi","sniper","box10","black",32,27,42,"半自动追射，单发不及栓狙"],
  ["MG-01","m249","M249 SAW",30,21,36,73,810,100,200,5.94,440,115,70,57,85,"auto","m4","belt","tan",34,23,27,"平滑长连射，装填时间长"],
  ["MG-02","m240","M240B",39,29,46,87,632,100,200,7.12,581,160,90,71,78,"auto","fixed","belt","black",39,29,36,"远程压制，移动缓慢"],
  ["MG-03","pkm","PKM",37,26,42,81,665,100,200,6.28,469,168,76,60,84,"auto","skeleton","box","wood",36,22,38,"机动重击，枪口上跳大"],
  ["MG-04","mg3","MG3",28,19,35,70,1080,75,225,6.45,514,124,88,68,80,"auto","fixed","belt","green",38,32,32,"火力密集，耗弹极快"],
  ["PI-01","g17","Glock 17",30,19,14,30,490,17,68,1.32,122,109,33,19,111,"semi","poly","pistol","black",20,0,0,"均衡补射，远处偏弱"],
  ["PI-02","g18","Glock 18",20,11,8,21,1060,18,72,1.63,132,115,72,23,108,"auto","poly","pistol","black",21,0,0,"近身全自动，续航很短"],
  ["PI-03","m1911","M1911A1",42,24,12,28,403,7,42,1.54,141,167,41,21,109,"semi","classic","pistol","steel",21,0,0,"单发有力，容量小"],
  ["PI-04","m9","Beretta M9",34,21,15,34,464,15,60,1.46,137,117,36,20,109,"semi","open","pistol","black",22,0,0,"容错高，连续爆发一般"],
  ["PI-10","eagle","Desert Eagle",68,41,19,39,205,7,35,2.18,224,356,88,30,98,"semi","heavy","pistol","steel",26,0,0,"单发重击，恢复很慢"],
  ["PI-17","revolver","Colt Python",62,42,18,38,213,6,36,2.52,175,315,51,24,105,"semi","wheel","pistol","steel",27,0,0,"首发精准，六发后需换弹"],
  ["HW-01","rpg","RPG-7V2",170,0,0,6,30,1,3,3.1,412,500,100,40,87,"semi","tube","rocket","green",95,0,0,"范围较大，装填慢"],
  ["HW-02","law","M72 LAW",145,0,0,5,30,1,0,3.0,283,398,82,37,96,"semi","short","rocket","green",68,0,0,"轻便单次使用，没有备用弹"],
  ["X-01","qbz03","QBZ-03",35,24,30,60,580,30,150,2.4,270,132,62,36,92,"auto","fixed","curved","black",30,24,30,"经典重击，射速稍慢"],
  ["X-02","qbb95","QBB-95-1",33,25,38,70,700,75,150,5.4,420,105,60,52,86,"auto","carry","drum","black",32,26,34,"弹鼓续航，装填较慢"],
  ["X-03","qsz92","QSZ-92",34,20,11,26,480,15,60,1.6,150,130,35,22,110,"semi","poly","pistol","black",20,0,0,"轻巧灵活，射程短"],
  ["X-04","sks","SKS",62,50,45,90,360,10,60,2.6,300,210,60,50,93,"semi","fixed","box10","wood",30,26,36,"十发精确，容错较低"],
  ["X-05","awp","AWP·极夜",130,108,80,150,38,7,28,3.2,530,450,80,90,88,"bolt","sniper","box5","black",34,26,50,"单发很高，拉栓慢"],
  ["X-06","carbine","C9卡宾枪",28,17,20,50,840,25,125,2.1,190,90,45,32,104,"auto","m4","straight","steel",24,16,17,"轻量卡宾，衰减明显"],
  ["X-07","rush","雨燕·连发霰弹枪",14,5,7,16,175,8,32,0.55,250,380,120,50,100,"semi","fixed","tube","green",26,18,32,"连发灵活，装填较久"],
  ["X-08","orbit","星环·左轮",54,34,14,30,240,6,36,2.4,130,340,60,24,108,"semi","wheel","pistol","black",24,0,0,"高机动左轮，装填慢"]
];
const classic=['AR','MG','PI','DMR','SR','AR','SG','PI'];
const families={
  AR:['突击步枪','ar','rifle',1.45,.14], SMG:['冲锋枪','smg','smg',1.38,.21],
  BR:['战斗步枪','battle','rifle_heavy',1.65,.105], DMR:['精确射手步枪','marksman','rifle_heavy',1.9,.09],
  SG:['霰弹枪','shotgun','shotgun',1.18,4], SR:['狙击枪','sniper','sniper',2,.065],
  MG:['机枪','lmg','lmg',1.35,.17], PI:['手枪','pistol','pistol',1.55,.21], HW:['重武器','launcher','rocket',1,0]
};
const shot={m870:[9,4.1],m590:[10,4.45],benelli:[8,4.9],saiga:[9,5.45],ksg:[10,4.25],rush:[7,4.2]};
const zoom={m24:5,psg1:5,l115:7,m82:7,m200:9,awp:6};
const catalog=Object.create(null);
for (const row of ROSTER) {
  const [ref,id,name,near,far,start,end,rpm,mag,reserve,reload,ms,v,h,hip,speed,fire,stock,feed,color,recv,hand,barrel,role]=row;
  const legacy=ref.startsWith('X-'),family=legacy?classic[Number(ref.slice(2))-1]:ref.split('-')[0];
  const [cls,type,voice,headMul,spread]=families[family];
  const pistol=type==='pistol',rpg=type==='launcher',bullpup=['bull','carry'].includes(stock),tubular=['tube','twin'].includes(feed);
  const suppressed=id==='qcw05', slot=pistol||rpg?'secondary':'primary';
  const model={pistol,rpg,bullpup,stock,color,mag:feed,recv:recv/100,hand:hand/100,barrel:barrel/100,
    carry:stock==='carry',poly:stock==='poly',revolver:stock==='wheel',integralSupp:suppressed,
    grip:id==='p90'?'p90':type==='sniper'?'sniper':stock==='ak'?'ak':'ar'};
  const slots=rpg?[]:pistol?(model.revolver?['laser','optic']:['muzzle','laser','optic','mag']):
    ['muzzle','barrel','laser','optic','stock','under','mag','rear'].filter(s=>{
      if(s==='stock' && (bullpup || id==='p90'))return false;
      if(s==='mag' && (tubular || type==='lmg' || feed==='helical' || feed==='top'))return false;
      if(s==='muzzle' && suppressed)return false;
      return true;
    });
  const sound=['ak','qbz03'].includes(id)?'rifle_heavy':pistol && near>=50?'pistol_heavy':voice;
  catalog[id]={id,ref,legacy,family,name,cls,type,slot,model,role,slots,dmg:[near,far],range:[start,end],rpm,mag,reserve,reload,ads:ms/1000,
    recoil:[v/100,h/100],spread:hip/10,mobility:speed/100,fire,headMul,sound,sprintFire:ms*.00078,suppressed,
    shellReload:tubular,pellets:shot[id]?.[0]??1,adsSpread:shot[id]?.[1]??spread,
    defaultOptic:zoom[id]?'sniper':family==='DMR' && !legacy?'acog':undefined,
    defaultZoom:zoom[id] || (id==='qbu88'?2.5:3.5),projectile:rpg?'rocket':undefined};
}
export const WEAPONS=Object.freeze(catalog);
const order=slot=>Object.keys(catalog).filter(id=>catalog[id].slot===slot);
export const PRIMARY_ORDER=order('primary');
export const SECONDARY_ORDER=order('secondary');
