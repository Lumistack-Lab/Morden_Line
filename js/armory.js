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
  ["AR-07","sg550","SIG SG 550",33,25,38,76,692,20,120,2.39,277,99,34,40,92,"auto","skeleton","straight","green",31,31,25,"中远点射稳，回正偏慢"],
  ["AR-11","ace22","IWI Galil ACE N22",32,22,29,60,721,30,120,2.26,251,114,50,33,94,"auto","fold","curved","tan",30,24,21,"近中距稳，换向稍重"],
  ["AR-12","bren2","CZ BREN 2",30,22,32,64,752,30,150,2.19,235,100,42,32,96,"auto","scar","straight","black",28,22,18,"灵活均衡，压制时间短"],
  ["AR-16","f2000","FN F2000 Tactical",28,21,33,70,826,30,120,2.72,229,74,35,32,98,"auto","bull","straight","green",28,21,14,"跟枪平稳，爆头收益低"],
  ["AR-17","arx160","Beretta ARX160",29,20,28,56,801,30,120,1.98,222,107,52,29,98,"auto","skeleton","straight","tan",29,23,16,"转点快，远端偏弱"],
  ["AR-18","type89","Type 89",35,24,35,72,867,30,120,2.48,274,80,32,39,93,"burst","fixed","straight","black",30,28,24,"点射精准，近战容错低"],
  ["AR-19","k2","Daewoo K2",30,21,32,63,763,30,150,2.23,248,91,45,33,95,"auto","fold","straight","green",27,27,23,"易于上手，单发偏轻"],
  ["AR-20","vhs2","HS Produkt VHS-2",29,20,27,58,838,30,120,2.59,213,94,56,28,99,"auto","carry","straight","tan",28,18,17,"紧凑敏捷，连射横摆大"],
  ["SMG-01","mp5","HK MP5A3",27,16,17,39,805,30,150,1.94,174,72,38,23,104,"auto","mp5","curved_small","black",23,15,11,"近距稳，远端威力弱"],
  ["SMG-02","mp7","HK MP7A2",23,15,16,36,960,40,160,2.05,152,74,48,21,106,"auto","mp7","pistol_long","black",21,12,10,"机动出色，单发较轻"],
  ["SMG-03","mp9","B&T MP9",22,12,14,31,1040,30,150,2.07,134,99,62,20,109,"auto","fold","pistol_long","tan",18,11,9,"举枪极快，远距难控"],
  ["SMG-04","p90","FN P90",24,15,17,38,885,50,150,2.93,191,70,38,24,103,"auto","p90","top","black",26,18,12,"顶置大弹匣，换弹时间长"],
  ["SMG-05","ump","HK UMP45",36,19,20,41,568,25,125,2.12,208,114,44,26,101,"auto","skeleton","straight","black",25,18,15,"单发重，射速慢"],
  ["SMG-06","vector","KRISS Vector",22,12,13,32,1140,25,125,2.26,177,66,64,24,103,"auto","fold","pistol_long","tan",24,12,10,"近战爆发，弹匣消耗快"],
  ["SMG-11","bison","PP-19 Bizon",23,14,17,39,740,64,192,3.14,235,85,46,28,99,"auto","ak","helical","black",26,15,13,"持续压制，前重举枪慢"],
  ["SMG-15","qcw05","QCW-05",24,14,18,38,870,50,150,2.84,191,89,42,25,102,"auto","bull","straight","black",26,18,20,"内置消音，远距偏弱"],
  ["SMG-07","uzi","IMI Uzi",29,16,15,36,687,32,128,2.19,206,86,47,18,102,"auto","fold","pistol_long","black",22,10,11,"腰射稳，举枪相对慢"],
  ["SMG-08","mac10","Ingram MAC-10",22,10,11,27,1190,30,120,2.28,133,120,75,25,108,"auto","mp5","pistol_long","steel",17,9,9,"贴脸爆发，远处难控"],
  ["SMG-09","pp2000","PP-2000",26,13,14,32,879,20,120,1.72,141,89,57,21,110,"auto","mp7","pistol_long","green",18,12,9,"跑射灵活，频繁换弹"],
  ["SMG-10","vityaz","PP-19-01 Vityaz-SN",28,17,19,42,746,30,150,2.08,186,82,39,26,102,"auto","ak","curved_small","black",25,16,14,"中近均衡，跑射稍慢"],
  ["SMG-12","scorpion","CZ Scorpion Evo 3 A1",24,14,16,37,987,30,150,2.03,158,88,47,22,106,"auto","skeleton","curved_small","tan",22,17,11,"近战灵活，弹耗偏快"],
  ["SMG-13","mpx","SIG MPX-K",26,17,18,41,837,30,150,1.99,172,79,41,24,104,"auto","m4","curved_small","black",24,14,12,"连射稳定，单发一般"],
  ["SMG-14","apc9","B&T APC9 Pro",25,16,19,40,815,25,125,1.82,168,64,35,23,105,"auto","scar","straight","green",23,13,13,"轻跳快换，容量偏低"],
  ["SMG-16","thompson","Thompson M1A1",37,20,20,44,594,20,100,2.67,234,119,52,27,98,"auto","fixed","straight","wood",28,19,16,"近战重击，转移慢"],
  ["BR-01","fal","FN FAL 50.00",54,38,39,81,385,20,80,2.54,309,182,58,45,91,"semi","fixed","straight","wood",32,26,33,"高单发，连点恢复慢"],
  ["BR-02","g3","HK G3A3",57,41,46,90,340,20,80,2.82,327,210,52,49,90,"semi","fixed","straight","green",34,27,30,"远端重击，抬枪较慢"],
  ["BR-03","m14","M14",52,40,45,92,410,20,80,2.76,324,185,72,50,90,"semi","fixed","box10","wood",32,25,36,"精确快点，水平摆动大"],
  ["BR-04","scar","FN SCAR-H Mk2",44,32,32,68,545,20,100,2.37,292,160,72,40,92,"auto","scar","straight","tan",32,25,25,"全自动重击，弹匣较小"],
  ["BR-05","ar10","Armalite AR-10",51,38,42,86,419,20,80,2.41,297,168,56,42,93,"semi","m4","straight","black",31,29,30,"灵活连点，单发略低"],
  ["BR-06","ace52","IWI Galil ACE 52",47,30,28,62,566,20,80,2.58,305,191,84,42,91,"auto","fold","curved","tan",30,23,23,"自动压制，远距横跳大"],
  ["BR-07","arx200","Beretta ARX 200",49,36,39,79,447,20,100,2.32,279,160,61,40,94,"semi","skeleton","straight","black",32,26,29,"换位轻快，近战火力低"],
  ["BR-08","ak308","AK-308",49,34,31,74,520,20,80,2.72,327,205,74,48,89,"auto","ak","curved","black",33,23,31,"自动重击，压枪要求高"],
  ["DMR-01","svd","SVD Dragunov",72,55,60,124,280,10,50,2.76,370,227,60,60,88,"semi","skeleton","box10","wood",32,24,45,"高单发，补射需要回稳"],
  ["DMR-02","m110","M110 SASS",65,53,66,135,315,20,60,3.06,397,179,41,61,86,"semi","fixed","straight","tan",32,31,39,"稳定补射，装填偏慢"],
  ["DMR-03","hk417","HK417A2",60,46,47,105,376,20,80,2.66,310,184,55,51,91,"semi","m4","straight","black",31,26,28,"近中距离灵活，远端稍弱"],
  ["DMR-04","qbu88","QBU-88",56,43,48,101,402,10,60,2.39,279,150,43,47,95,"semi","bull","box10","green",32,25,33,"轻便回正快，单发较低"],
  ["SG-01","m870","Remington 870 Tactical",17,5,7,17,76,6,36,0.53,244,372,122,51,99,"pump","fixed","tube","black",26,18,31,"泵动爆发，空仓恢复慢"],
  ["SG-02","m590","Mossberg 590A1",16,6,8,19,70,8,32,0.58,271,415,105,55,94,"pump","fixed","tube","tan",28,21,35,"防守续航，转向笨重"],
  ["SG-03","benelli","Benelli M4",15,4,7,16,206,8,32,0.57,248,334,113,56,96,"semi","skeleton","tube","black",26,21,28,"半自动追击，散布较宽"],
  ["SG-07","saiga","Saiga-12K",14,4,6,15,268,8,32,2.44,280,318,140,64,93,"semi","ak","curved","black",30,21,25,"弹匣快换，远距分散"],
  ["SG-09","ksg","Kel-Tec KSG",15,5,7,17,85,14,28,0.62,264,399,114,54,95,"pump","bull","twin","green",28,21,15,"双仓续航，逐发装填久"],
  ["SG-04","b1301","Beretta 1301 Tactical",14,4,6,14,251,7,35,0.49,225,321,128,57,99,"semi","fixed","tube","tan",26,20,27,"贴脸追击，衰减早"],
  ["SG-05","m3","Benelli M3 Super 90",16,5,7,17,182,7,35,0.56,263,346,107,52,96,"semi","skeleton","tube","green",27,22,30,"连发稳，节奏偏慢"],
  ["SG-06","spas12","Franchi SPAS-12",18,6,8,18,81,8,32,0.69,298,387,132,57,90,"pump","fold","tube","black",31,25,29,"高爆发，换弹笨重"],
  ["SG-08","vepr12","VEPR-12",15,5,7,16,228,8,32,2.68,304,272,118,58,91,"semi","skeleton","curved","black",31,23,26,"连发稳定，换位慢"],
  ["SG-10","dp12","Standard Manufacturing DP-12",15,4,6,16,112,14,28,0.68,320,424,137,58,89,"pump","bull","twin","tan",32,23,19,"双仓压制，转向慢"],
  ["SR-01","l115","Accuracy International L115A3",115,104,85,168,44,5,30,3.18,480,450,78,90,87,"bolt","sniper","box5","green",34,26,49,"远程强，拉栓较慢"],
  ["SR-02","m82","Barrett M82A1",126,109,96,210,104,10,20,4.86,730,710,142,118,74,"semi","heavy","box10","black",41,33,55,"半自动重型，瞄准迟缓"],
  ["SR-03","m200","CheyTac M200 Intervention",119,110,112,240,35,7,21,4.13,629,542,84,108,79,"bolt","skeleton","box10","tan",36,33,57,"超远距专精，射后间隔长"],
  ["SR-07","m24","US Army M24 SWS",101,87,69,151,59,5,35,2.92,394,339,55,76,91,"bolt","fixed","box5","green",31,24,43,"快速拉栓，远距依赖精准命中"],
  ["SR-10","psg1","HK PSG1",82,64,71,148,196,10,40,3.42,446,294,70,72,85,"semi","sniper","box10","black",32,27,42,"半自动追射，单发不及栓狙"],
  ["SR-04","tac50","McMillan TAC-50",139,119,102,230,29,5,15,4.65,697,695,113,117,74,"bolt","heavy","box5","tan",40,32,61,"单发极高，循环很慢"],
  ["SR-05","trg42","Sako TRG-42",111,98,82,158,48,5,30,3.12,466,424,67,86,88,"bolt","sniper","box5","green",33,28,47,"远距均衡，弹仓小"],
  ["SR-06","ssg08","Steyr SSG 08",99,83,65,139,62,10,30,3.33,404,321,59,72,92,"bolt","skeleton","box10","black",32,26,40,"换位快，远端依赖爆头"],
  ["SR-08","sv98","SV-98",105,91,71,154,53,10,30,3.58,452,395,67,82,88,"bolt","fixed","box10","green",35,26,48,"容量大，空仓恢复慢"],
  ["SR-09","ksvk","KSVK / ASVK",133,112,97,218,33,5,20,4.22,654,735,128,112,77,"bolt","bull","box5","wood",41,29,51,"紧凑重击，回稳缓慢"],
  ["MG-01","m249","M249 SAW",30,21,36,73,810,100,200,5.94,440,115,70,57,85,"auto","m4","belt","tan",34,23,27,"平滑长连射，装填时间长"],
  ["MG-02","m240","M240B",39,29,46,87,632,100,200,7.12,581,160,90,71,78,"auto","fixed","belt","black",39,29,36,"远程压制，移动缓慢"],
  ["MG-03","pkm","PKM",37,26,42,81,665,100,200,6.28,469,168,76,60,84,"auto","skeleton","box","wood",36,22,38,"机动重击，枪口上跳大"],
  ["MG-04","mg3","MG3",28,19,35,70,1080,75,225,6.45,514,124,88,68,80,"auto","fixed","belt","green",38,32,32,"火力密集，耗弹极快"],
  ["MG-05","qjy88","QJY-88",34,24,39,81,723,100,200,5.73,431,121,71,53,86,"auto","skeleton","box","green",36,25,35,"跟队火力，横摆明显"],
  ["MG-06","rpk16","RPK-16",32,23,35,72,698,45,180,3.21,335,101,52,43,90,"auto","ak","curved","black",32,24,29,"换弹快，基础续航短"],
  ["PI-01","g17","Glock 17",30,19,14,30,490,17,68,1.32,122,109,33,19,111,"semi","poly","pistol","black",20,0,0,"均衡补射，远处偏弱"],
  ["PI-02","g18","Glock 18",20,11,8,21,1060,18,72,1.63,132,115,72,23,108,"auto","poly","pistol","black",21,0,0,"近身全自动，续航很短"],
  ["PI-03","m1911","M1911A1",42,24,12,28,403,7,42,1.54,141,167,41,21,109,"semi","classic","pistol","steel",21,0,0,"单发有力，容量小"],
  ["PI-04","m9","Beretta M9",34,21,15,34,464,15,60,1.46,137,117,36,20,109,"semi","open","pistol","black",22,0,0,"容错高，连续爆发一般"],
  ["PI-10","eagle","Desert Eagle",68,41,19,39,205,7,35,2.18,224,356,88,30,98,"semi","heavy","pistol","steel",26,0,0,"单发重击，恢复很慢"],
  ["PI-17","revolver","Colt Python",62,42,18,38,213,6,36,2.52,175,315,51,24,105,"semi","wheel","pistol","steel",27,0,0,"首发精准，六发后需换弹"],
  ["PI-05","m93r","Beretta 93R",22,12,10,24,971,20,60,1.82,158,108,55,25,106,"burst","open","pistol","steel",24,0,0,"三连补射，换弹慢"],
  ["PI-06","usp45","HK USP45",40,25,16,33,382,12,48,1.59,157,159,42,22,107,"semi","poly","pistol","tan",23,0,0,"重击稳，连点慢"],
  ["PI-07","p226","SIG P226",33,22,16,35,441,15,60,1.49,140,102,31,18,109,"semi","classic","pistol","black",22,0,0,"精准补刀，爆发一般"],
  ["PI-08","m17","SIG M17（P320 家族）",31,19,14,32,472,17,68,1.38,128,114,35,20,111,"semi","poly","pistol","tan",19,0,0,"机动均衡，远距偏弱"],
  ["PI-09","fn57","FN Five-seveN",26,18,17,38,566,20,80,1.53,139,90,34,19,110,"semi","poly","pistol","green",22,0,0,"轻甲特化，近伤低"],
  ["PI-11","cz75","CZ 75 SP-01",32,21,15,32,458,18,72,1.58,154,96,29,19,106,"semi","classic","pistol","steel",23,0,0,"连点易控，切换较慢"],
  ["PI-12","ppk","Walther PPK",25,13,9,22,540,7,42,1.22,97,92,31,16,115,"semi","classic","pistol","steel",15,0,0,"出枪快，容量低"],
  ["PI-13","makarov","Makarov PM",31,16,11,25,426,8,48,1.24,113,120,39,20,113,"semi","classic","pistol","wood",17,0,0,"轻巧，空仓频繁"],
  ["PI-14","mp443","MP-443 Grach",32,20,14,31,474,17,68,1.47,138,111,41,20,110,"semi","open","pistol","black",21,0,0,"持续补射，横摆略大"],
  ["PI-15","tt33","TT-33",36,23,15,36,445,8,48,1.43,143,145,44,22,109,"semi","classic","pistol","black",20,0,0,"起手有力，容量小"],
  ["PI-16","rhino","Chiappa Rhino 60DS",55,36,17,36,244,6,30,0.49,167,239,46,23,106,"semi","wheel","pistol","black",25,0,0,"低跳重击，逐发装填"],
  ["PI-18","pmr30","Kel-Tec PMR-30",21,12,12,29,621,30,90,1.72,117,74,33,18,112,"semi","poly","pistol","green",21,0,0,"持续补刀，破甲弱"],
  ["PI-19","alien","Laugo Arms Alien",34,23,17,37,427,17,51,1.59,153,80,27,17,107,"semi","open","pistol","tan",23,0,0,"低跳精准，举枪略慢"],
  ["PI-20","model29","Smith & Wesson Model 29",77,46,21,45,163,6,24,2.87,232,401,86,32,98,"semi","wheel","pistol","steel",31,0,0,"单发极重，恢复慢"],
  ["HW-01","rpg","RPG-7V2",170,0,0,6,30,1,3,3.1,412,500,100,40,87,"semi","tube","rocket","green",95,0,0,"范围较大，装填慢"],
  ["HW-02","law","M72 LAW",145,0,0,5,30,1,0,3.0,283,398,82,37,96,"semi","short","rocket","green",68,0,0,"轻便单次使用，没有备用弹"],
  ["HW-03","javelin","FGM-148 Javelin",190,0,0,5,19,1,2,5.3,718,615,115,53,74,"semi","seeker","canister","green",103,0,0,"锁定载具，准备时间长"],
  ["HW-04","stinger","FIM-92 Stinger",163,0,0,4,24,1,2,4.6,605,522,93,49,80,"semi","sky","canister","tan",108,0,0,"专用防空，需目标识别"],
  ["HW-05","mk19","Mk 19 Mod 3",79,0,0,3,148,12,24,7.8,835,312,126,74,63,"auto","cradle","belt","black",79,0,0,"区域压制，转移极慢"],
  ["HW-06","mgl","Milkor MGL",96,0,0,4,91,6,12,0.91,493,383,111,52,83,"semi","carousel","rotor","tan",65,0,0,"六发窗口，逐发装填"],
  ["X-01","qbz03","QBZ-03",35,24,30,60,580,30,150,2.4,270,132,62,36,92,"auto","fixed","curved","black",30,24,30,"经典重击，射速稍慢"],
  ["X-02","qbb95","QBB-95-1",33,25,38,70,700,75,150,5.4,420,105,60,52,86,"auto","carry","drum","black",32,26,34,"弹鼓续航，装填较慢"],
  ["X-03","qsz92","QSZ-92",34,20,11,26,480,15,60,1.6,150,130,35,22,110,"semi","poly","pistol","black",20,0,0,"轻巧灵活，射程短"],
  ["X-04","sks","SKS",62,50,45,90,360,10,60,2.6,300,210,60,50,93,"semi","fixed","box10","wood",30,26,36,"十发精确，容错较低"],
  ["X-05","awp","AWP·极夜",130,108,80,150,38,7,28,3.2,530,450,80,90,88,"bolt","sniper","box5","black",34,26,50,"单发很高，拉栓慢"],
  ["X-06","carbine","C9卡宾枪",28,17,20,50,840,25,125,2.1,190,90,45,32,104,"auto","m4","straight","steel",24,16,17,"轻量卡宾，衰减明显"],
  ["X-07","rush","雨燕·连发霰弹枪",14,5,7,16,175,8,32,0.55,250,380,120,50,100,"semi","fixed","tube","green",26,18,32,"连发灵活，装填较久"],
  ["X-08","orbit","星环·左轮",54,34,14,30,240,6,36,2.4,130,340,60,24,108,"semi","wheel","pistol","black",24,0,0,"高机动左轮，装填慢"]
];
// 游戏负重（kg），含基础供弹与默认瞄具，不含背包。按报告编号索引，不依赖菜单排序。
const mass = {
  AR: [3.65,3.32,3.61,3.14,3.48,3.26,3.95,3.39,3.56,3.23,3.54,3.09,3.27,3.18,2.83,3.58,3.02,3.63,3.41,3.16],
  SMG: [2.62,1.98,1.64,2.94,2.49,2.81,3.04,2.24,1.53,2.92,3.34,2.43,2.6,2.52,2.73,3.96],
  BR: [4.37,4.62,4.58,3.95,4.12,4.2,3.89,4.52], DMR: [4.83,5.38,4.67,4.01],
  SG: [3.28,3.86,3.71,3.24,3.59,4.42,3.94,4.23,3.7,4.93],
  SR: [6.85,11.8,10.4,12.3,6.41,5.56,5.28,6.14,11.2,7.12],
  HW: [7.12,3.26,12.4,9.61,15.3,6.1], MG: [7.68,10.9,8.54,10.35,7.46,5.26],
  PI: [.82,.91,1.12,1.04,1.23,1.06,.97,.83,.81,1.94,1.22,.61,.73,.94,.93,1.18,1.31,.68,1.12,1.57],
  X: [3.58,5.68,.89,3.93,6.37,2.68,3.26,1.05],
};
const classic=['AR','MG','PI','DMR','SR','AR','SG','PI'];
const families={
  AR:['突击步枪','ar','rifle',1.45,.14], SMG:['冲锋枪','smg','smg',1.38,.21],
  BR:['战斗步枪','battle','rifle_heavy',1.65,.105], DMR:['精确射手步枪','marksman','rifle_heavy',1.9,.09],
  SG:['霰弹枪','shotgun','shotgun',1.18,4], SR:['狙击枪','sniper','sniper',2,.065],
  MG:['机枪','lmg','lmg',1.35,.17], PI:['手枪','pistol','pistol',1.55,.21], HW:['重武器','launcher','rocket',1,0]
};
const shot={b1301:[8,5.2],m3:[9,4.6],spas12:[10,4.35],vepr12:[9,4.9],dp12:[10,4.8],m870:[9,4.1],m590:[10,4.45],benelli:[8,4.9],saiga:[9,5.45],ksg:[10,4.25],rush:[7,4.2]};
const zoom={tac50:9,trg42:7,ssg08:5,sv98:6,ksvk:7,m24:5,psg1:5,l115:7,m82:7,m200:9,awp:6};
// 虚拟接口，不依赖展示名/现实规格。供弹转换另按精确型号或套件白名单校验。
function socketsFor(family, id, model, fire) {
  if (model.rpg) return [];
  const tags = ['dot'];
  const rifle = ['AR','BR','DMR','SR','MG'].includes(family);
  const heavy = ['l115','m82','m200','tac50','trg42','ksvk','awp'].includes(id);
  if (model.pistol) tags.push('sidearm','mini');
  else {
    tags.push('rail','sling');
    if (!['helical','top','twin'].includes(model.mag)) tags.push('grip');
    if (family === 'SMG') tags.push('mini');
    if (rifle) tags.push('medium','rifle','support');
    if (rifle && !heavy) tags.push('standardRifle');
    if (['BR','DMR','SR'].includes(family)) tags.push('precision','large');
    if (family === 'SR') tags.push('extreme');
  }
  if (family === 'SG') return [...tags,'choke','shell'];
  tags.push('ball');
  if (heavy) tags.push('heavy');
  else {
    tags.push('standard');
    if (fire === 'auto' || fire === 'burst') tags.push('auto');
  }
  if (['AR','SMG','PI'].includes(family)) tags.push('quiet','close');
  if (family === 'SMG' || family === 'PI') tags.push('light');
  if (['MG','AR','BR'].includes(family)) tags.push('tracer');
  return tags;
}

// 供弹与瞄具仍走原接口；目标、轨迹、锁定秒数、范围由投射物层消费。
const payloads = {
  rpg:      ['impact','any','direct',0,6],
  law:      ['impact','any','direct',0,5],
  javelin:  ['antiArmor','vehicle','direct',2.4,5],
  stinger:  ['intercept','air','direct',1.7,4],
  mk19:     ['blast','any','arc',0,3],
  mgl:      ['blast','any','arc',0,4],
};
const catalog=Object.create(null);
for (const row of ROSTER) {
  const [ref,id,name,near,far,start,end,rpm,mag,reserve,reload,ms,v,h,hip,speed,fire,stock,feed,color,recv,hand,barrel,role]=row;
  const legacy=ref.startsWith('X-'),family=legacy?classic[Number(ref.slice(2))-1]:ref.split('-')[0];
  const [series,serial]=ref.split('-');
  const weight=mass[series][Number(serial)-1];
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
  if (id==='p90') slots.push('mag','stock');
  if (!rpg) slots.push('ammo');
  if (!legacy) slots.push('kit');
  const sockets=socketsFor(family,id,model,fire);
  const [ammo,target,trajectory,lockTime,blastRadius]=payloads[id] || [family==='SG'?'buck':'ball'];
  const sound=id==='awp'?'awp':['ak','qbz03'].includes(id)?'rifle_heavy':pistol && near>=50?'pistol_heavy':voice;
  catalog[id]={id,ref,legacy,family,name,cls,type,slot,model,role,weight,slots,sockets,
    ammo,target,trajectory,lockTime,blastRadius,dmg:[near,far],range:[start,end],rpm,mag,reserve,reload,ads:ms/1000,
    recoil:[v/100,h/100],spread:hip/10,mobility:speed/100,fire,headMul:id==='f2000'?1.32:headMul,sound,sprintFire:ms*.00078,suppressed,
    shellReload:tubular || id==='rhino' || id==='mgl',pellets:shot[id]?.[0]??1,adsSpread:shot[id]?.[1]??spread,
    defaultOptic:zoom[id]?'sniper':family==='DMR' && !legacy?'acog':undefined,
    defaultZoom:zoom[id] || (id==='qbu88'?2.5:3.5),projectile:rpg?'rocket':undefined};
}
export const WEAPONS=Object.freeze(catalog);
const order=slot=>Object.keys(catalog).filter(id=>catalog[id].slot===slot);
export const PRIMARY_ORDER=order('primary');
export const SECONDARY_ORDER=order('secondary');