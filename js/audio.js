// Prefer a real Mandarin neural voice where the system offers one; never send text to a game service.
import { t, getLang } from './i18n.js';
export function selectSpeaker(voices,bank='field',lang=getLang()) {
  if(lang==='en'){
    const en=voices.filter(v=>/^(en)(-|_|$)/i.test(v.lang));
    const names=bank==='tower'?/aria|jenny|zira|female|samantha|karen|moira|tessa/i:/guy|christopher|eric|david|mark|daniel|alex|male/i;
    const score=v=>12*names.test(v.name)+6*/natural|neural|premium|enhanced/i.test(v.name)+3*/us|en-US/i.test(v.lang)+Number(!!v.localService);
    return en.sort((a,b)=>score(b)-score(a))[0];
  }
  const zh=voices.filter(v=>/^(zh|cmn)(-|_|$)/i.test(v.lang));
  const names=bank==='tower'?/xiaoxiao|xiaoyi|xiaohan|yaoyao|huihui|tingting|晓晓|晓伊/i:/yunxi|yunjian|yunyang|yunfeng|kangkang|yunze|云希|云健|康康/i;
  const score=v=>12*names.test(v.name)+6*/natural|neural|premium|自然|enhanced/i.test(v.name)+3*/cn|hans/i.test(v.lang)+Number(!!v.localService);
  return zh.sort((a,b)=>score(b)-score(a))[0];
}
// CS2 音效采样包：由 CS2（Counter-Strike 2）游戏 pak01 中原始的武器开火、换弹、刀与手雷音效资源
// 导出并转为 OGG Vorbis，放在 sfx/cs2/。SHOT_BANK 的键名与 shot() 的 type 对应：
//   loud = 常规开火采样，quiet = 消音开火采样，gain = 相对音量。
// 采样尚未载入或载入失败（离线、不支持 OGG 解码的浏览器）时，shot() 自动退回下面的程序化合成枪声。
const SHOT_BANK = {
  rifle:        { loud: ['m4a1_01', 'm4a1_02', 'm4a1_03', 'm4a1_04'], quiet: ['m4a1_silencer_01'], gain: 0.9 },   // M4A4 / M4A1-S
  rifle_heavy:  { loud: ['ak47_01', 'ak47_02', 'ak47_03', 'ak47_04'], gain: 0.95 },                              // AK-47
  smg:          { loud: ['mp9_01', 'mp9_02', 'mp9_03', 'mp9_04'], gain: 0.75 },                                  // MP9
  lmg:          { loud: ['negev_01', 'negev_02', 'm249_01', 'm249_02'], gain: 0.95 },                            // Negev / M249
  awp:          { loud: ['awp_01', 'awp_02'], gain: 1.0 },                                                       // AWP
  sniper:       { loud: ['ssg08_01', 'g3sg1_01'], gain: 1.0 },                                                   // SSG 08 / G3SG1
  shotgun:      { loud: ['xm1014_01', 'nova_01'], gain: 1.0 },                                                   // XM1014 / Nova
  pistol:       { loud:['glock_01','glock_02'],gain:.8 }, // Glock-18 / P2000 / P250，消音为 USP-S
  pistol_heavy: { loud: ['deagle_01', 'deagle_02'], gain: 0.95 },                                                // Desert Eagle
  turret:       { loud: ['m249_01', 'm249_02'], gain: 0.85 },                                                    // 哨戒机枪 / 武装直升机
  // —— 以下键与武器 id 同名：游戏里与 CS2 同款（或同族）的枪改用这把枪自己的 CS2 开火采样 ——
  // 其余没在 CS2 里出现的枪（AK-74M、M16A4、G36C、HK416 等）继续用上面的通用枪型采样。
  aug:          { loud: ['aug_01', 'aug_02', 'aug_03', 'aug_04'], gain: 0.9 },          // Steyr AUG A3 ↔ CS2 AUG
  famas:        { loud: ['famas_01', 'famas_02', 'famas_03'], gain: 0.9 },              // FAMAS F1 ↔ CS2 FAMAS
  sg550:        { loud: ['sg556_01', 'sg556_02', 'sg556_03', 'sg556_04'], gain: 0.9 },  // SIG SG 550 ↔ CS2 SG 553
  ace22:        { loud: ['galil_01', 'galil_02', 'galil_03', 'galil_04'], gain: 0.9 },  // IWI Galil ACE N22 ↔ CS2 Galil AR
  mp5:          { loud: ['mp5_01'], gain: 0.95 },                                       // HK MP5A3 ↔ CS2 MP5-SD
  mp7:          { loud: ['mp7_01', 'mp7_02', 'mp7_03', 'mp7_04'], gain: 0.85 },         // HK MP7A2 ↔ CS2 MP7
  p90:          { loud: ['p90_01', 'p90_02'], gain: 0.85 },                             // FN P90 ↔ CS2 P90
  ump:          { loud: ['ump45_02'], gain: 0.9 },                                      // HK UMP45 ↔ CS2 UMP-45
  bison:        { loud: ['bizon_01', 'bizon_02'], gain: 0.85 },                         // PP-19 Bizon ↔ CS2 PP-Bizon
  mac10:        { loud: ['mac10_01', 'mac10_02'], gain: 0.85 },                         // Ingram MAC-10 ↔ CS2 MAC-10
  fn57:         { loud: ['fiveseven_01'], gain: 0.85 },                                 // FN Five-seveN ↔ CS2 Five-SeveN
  cz75:         { loud: ['cz75_01', 'cz75_02', 'cz75_03'], gain: 0.85 },                // CZ 75 SP-01 ↔ CS2 CZ75-Auto
  benelli:      { loud: ['xm1014_01'], gain: 0.95 },                                    // Benelli M4 ↔ CS2 XM1014（美军编号 M1014）
  ssg08:        { loud: ['ssg08_01'], gain: 1.0 },                                      // Steyr SSG 08 ↔ CS2 SSG 08（不再混入 G3SG1）
  m249:         { loud: ['m249_01', 'm249_02', 'm249_03'], gain: 0.95 },                // M249 SAW ↔ CS2 M249（不再混入 Negev）
};
SHOT_BANK.m4 = SHOT_BANK.rifle; // 联机同步的默认枪声类型
// One fixed family per pistol; a proxy for models without an exact recording.
for(const [ids,loud] of [
  ['g17 g18 m93r',['glock_01','glock_02']],['m9 m1911 mp443 qsz92',['hkp2000_01']],
  ['usp45',['usp_01','usp_02','usp_03']],['p226 m17 makarov ppk tt33',['p250_01']],
  ['pmr30 alien',['fiveseven_01']],['revolver eagle rhino model29 orbit',['deagle_01','deagle_02']]
])for(const id of ids.split(' '))SHOT_BANK[id]={loud,gain:id==='eagle'?.95:.84};
SHOT_BANK.pistol=SHOT_BANK.g17;
function bankKey(type,id){return typeof id==='string'&&Object.hasOwn(SHOT_BANK,id)?id:type;}
export function fireBank(type,id){return SHOT_BANK[bankKey(type,id)];}
const SHOT_DIR = 'sfx/cs2/';

// 各枪的 CS2 换弹/拉栓采样，键为游戏内武器 id（与 SHOT_BANK 的武器键一致）。
// 阶段对应游戏里的 audio.reload(stage, id)：out=退弹匣/开仓，in=装填，bolt=拉栓上膛，shell=霰弹逐发装填（每次随机一条）。
// 同一阶段的数组按顺序连播；某阶段缺采样或未载入时，该阶段自动回落原来的合成提示音。
// 只有 16 把与 CS2 同款或同族的枪（含大狙 AWP）配了换弹包；Glock 18、M4A1、AKM、MP9、沙鹰等上一轮已经对上 CS2 枪声的
// 武器保持原样没有再加，与 CS2 不同源的枪（AK-74M、M16A4、G36C、HK416 等）则不加，继续用原来的合成换弹音。
const RELOAD_BANK = {
  awp:     { out: ['awp_clipout'], in: ['awp_clipin', 'awp_cliphit'], bolt: ['awp_boltback', 'awp_boltforward'], gain: 0.9 },
  ssg08:   { out: ['ssg08_clipout'], in: ['ssg08_clipin', 'ssg08_cliphit'], bolt: ['ssg08_boltback', 'ssg08_boltforward'], gain: 0.85 },
  aug:     { out: ['aug_clipout'], in: ['aug_clipin', 'aug_cliphit'], bolt: ['aug_boltpull', 'aug_boltrelease'], gain: 0.85 },
  famas:   { out: ['famas_clipout'], in: ['famas_clipin', 'famas_cliphit'], bolt: ['famas_boltback', 'famas_boltforward'], gain: 0.85 },
  sg550:   { out: ['sg556_clipout'], in: ['sg556_clipin', 'sg556_cliphit'], bolt: ['sg556_boltback', 'sg556_boltforward'], gain: 0.85 },
  ace22:   { out: ['galil_clipout'], in: ['galil_clipin'], bolt: ['galil_boltback', 'galil_boltforward'], gain: 0.85 },
  mp5:     { out: ['mp5_clipout'], in: ['mp5_clipin'], bolt: ['mp5_slideback', 'mp5_slideforward'], gain: 0.8 },
  mp7:     { out: ['mp7_clipout'], in: ['mp7_clipin'], bolt: ['mp7_slideback', 'mp7_slideforward'], gain: 0.8 },
  p90:     { out: ['p90_clipout', 'p90_cliprelease'], in: ['p90_clipin', 'p90_cliphit'], bolt: ['p90_boltback', 'p90_boltforward'], gain: 0.8 },
  ump:     { out: ['ump45_clipout'], in: ['ump45_clipin'], bolt: ['ump45_boltback', 'ump45_boltforward'], gain: 0.8 },
  bison:   { out: ['bizon_clipout'], in: ['bizon_clipin'], bolt: ['bizon_boltback', 'bizon_boltforward'], gain: 0.8 },
  mac10:   { out: ['mac10_clipout'], in: ['mac10_clipin'], bolt: ['mac10_boltback', 'mac10_boltforward'], gain: 0.8 },
  fn57:    { out: ['fiveseven_clipout'], in: ['fiveseven_clipin', 'fiveseven_clipin_02'], bolt: ['fiveseven_slideback', 'fiveseven_sliderelease'], gain: 0.8 },
  cz75:    { in: ['cz75_clipin_01'], bolt: ['cz75_addammo_01'], gain: 0.8 },  // CS2 的 CZ75-Auto 只带了装填/补弹采样，退匣阶段回落合成音
  benelli: { shell: ['xm1014_insertshell_01', 'xm1014_insertshell_02', 'xm1014_insertshell_03'], bolt: ['xm1014_catch_03'], gain: 0.85 },
  m249:    { out: ['m249_boxout'], in: ['m249_boxin', 'm249_chain'], bolt: ['m249_coverup', 'm249_coverdown', 'm249_pump'], gain: 0.85 },
};

// 刀与手雷的 CS2 采样（键 → 随机抽取的文件名列表；未载入时各方法回落原来的合成音）
const FX_BANK = {
  knifeLightSwing: ['knife_swish_light_01', 'knife_swish_light_02', 'knife_swish_light_03', 'knife_swish_light_04', 'knife_swish_light_05', 'knife_slash1', 'knife_slash2'],
  knifeHeavySwing: ['knife_swish_heavy_01', 'knife_swish_heavy_02', 'knife_swish_heavy_03', 'knife_swish_heavy_04'],
  knifeLightFlesh: ['knife_stab','knife_hit_light_flesh_01', 'knife_hit_light_flesh_02', 'knife_hit_light_flesh_03', 'knife_hit_light_flesh_04'],
  knifeHeavyFlesh: ['heavy_hit_flesh_01', 'heavy_hit_flesh_04', 'heavy_hit_flesh_06'],
  knifeLightWall:  ['knife_hit_light_01','knife_hit_light_02','knife_hit_light_03','knife_hit_light_thud_01', 'knife_hit_light_thud_02', 'knife_hit_light_thud_03', 'knife_hit_light_thud_04'],
  knifeHeavyWall:  ['knife_hit_heavy_01', 'knife_hit_heavy_03', 'knife_hit_heavy_04'],
  knifeDeploy:     ['knife_deploy1','knife_draw_med_clean_01'],
  grenadePinStart: ['pinpull_start'],
  grenadePinPop:   ['pinpull','hegrenade_pinpull_08'],
  grenadeThrow:    ['grenade_throw', 'flashbang_throw_03', 'molotov_throw_01'],
  grenadeBounce:   ['he_bounce_1', 'grenade_hit1'],
  heDetonate:      ['hegrenade_detonate_02', 'hegrenade_detonate_03'],
  flashDetonate:   ['flashbang_explode1', 'flashbang_explode2'],
  smokeFar: ['sg_explode_distant'],
  smokePop:        ['can_01', 'can_02'],
  smokeHiss:       ['smoke_emit'],                 // 14 秒烟幕嘶声，与烟雾弹持续时间（14~16 秒）一致
  molotovSmash:    ['molotov_smash_01'],
  molotovIgnite:   ['fire_ignite_1','fire_ignite_2','molotov_detonate_1', 'molotov_detonate_2'],
};
// 投掷出手声按手雷种类选（同族对应 CS2 的投掷音）
const THROW_FX = {
  frag: ['grenade_throw'], semtex: ['grenade_throw'], smoke: ['grenade_throw'],
  flash: ['flashbang_throw_03'], molotov: ['molotov_throw_01'],
};


export class Audio {
  constructor() {
    this.ctx = null; this.enabled = true; this.volume = 0.8;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.loops = {};
    this.samples = Object.create(null); this._shotPick = {}; this.activeSamples = new Set();
    this.voice = true; this.bank='field'; this.speechEpoch=0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    const c = this.ctx = new AC({latencyHint:'interactive'});
    this.master = c.createGain(); this.master.gain.value = this.volume;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -10; this.comp.ratio.value = 4; this.comp.knee.value = 12; this.comp.attack.value = 0.0015; this.comp.release.value = 0.12;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    // 混响
    this.reverb = c.createConvolver();
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    this.reverb.buffer = ir;
    this.revGain = c.createGain(); this.revGain.gain.value = 0.35;
    this.reverb.connect(this.revGain); this.revGain.connect(this.master);
    // 噪声
    const nl = c.sampleRate * 2; this.noise = c.createBuffer(1, nl, c.sampleRate);
    const nd = this.noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    // 棕噪声
    this.brown = c.createBuffer(1, nl, c.sampleRate);
    const bd = this.brown.getChannelData(0); let last = 0;
    for (let i = 0; i < nl; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; bd[i] = last * 3.5; }
    this.fieldReady=this.loadField();
    if (['localhost','127.0.0.1'].includes(location.hostname)) this._samplesLoading=this.loadSamples();
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  setListener(p, yaw) { this.listener.x = p.x; this.listener.y = p.y; this.listener.z = p.z; this.listener.yaw = yaw; }

  // 计算空间参数
  spatial(pos) {
    if (!pos) return { gain: 1, pan: 0, dist: 0 };
    const L = this.listener;
    const dx = pos.x - L.x, dz = pos.z - L.z, dy = pos.y - L.y;
    const dist = Math.hypot(dx, dy, dz);
    const height=Math.max(0,Math.abs(dy)-2);
    const blocked=dist>1.5&&dist<90&&this.world?.lineBlocked?.(L,{x:pos.x,y:pos.y+.35,z:pos.z});
    const gain=(blocked?.26:1)/((1+dist*.06+dist*dist*.0006)*(1+.033*height*height));
    // 右向量 = (cos yaw, 0, -sin yaw)
    const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
    const pan = dist > 0.1 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / dist)) * 0.85 : 0;
    return { gain, pan, dist, blocked };
  }
  out(gain, pan, revSend = 0.3) {
    const c = this.ctx;
    const g = c.createGain(); g.gain.value = gain;
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    if (p) { p.pan.value = pan; g.connect(p); p.connect(this.master); } else g.connect(this.master);
    if (revSend > 0) { const r = c.createGain(); r.gain.value = revSend; g.connect(r); r.connect(this.reverb); }
    return g;
  }
  noiseSrc(buf) { const s = this.ctx.createBufferSource(); s.buffer = buf || this.noise; s.loop = true; s.loopStart = Math.random(); return s; }

  async loadField(){
    const files=['falls'];
    for(const k of ['brush','leaf','water','mud'])for(let i=0;i<(k==='water'?5:6);i++)files.push(k+i);
    const queue=files.values();
    this.field={};this.strikes=new WeakMap();
    const load=async()=>{
      for(const key of queue){
        try{
          const r=await fetch(new URL('./foley/'+key+'.ogg',import.meta.url));
          if(!r.ok)continue;
          const clip=await this.ctx.decodeAudioData(await r.arrayBuffer());
          const data=clip.getChannelData(0);let power=0,peak=0;
          for(const v of data){power+=v*v;peak=Math.max(peak,Math.abs(v));}
          const trim=Math.min(9,.104/Math.max(.001,Math.sqrt(power/data.length)),1.6/Math.max(.01,peak));
          const group=key.replace(/\d+$/,'');
          (this.field[group]??=[]).push({clip,trim,key});
        }catch{ /* The non-sample mixer remains available if decoding fails. */ }
      }
    };
    await Promise.all([load(),load(),load()]);
    return Object.values(this.field).reduce((n,list)=>n+list.length,0);
  }
  fieldStep(actor,group,gain,s,depth,density,fast){
    const bank=this.field?.[group];if(!bank?.length)return false;
    const c=this.ctx,t=c.currentTime,old=this.strikes.get(actor);
    if(old&&t-old.t<.065)return true;
    let i=Math.floor(Math.random()*bank.length);
    if(bank[i].key===old?.key)i=(i+1)%bank.length;
    const {clip,trim,key}=bank[i];
    if(old&&t<old.end){old.amp.gain.cancelScheduledValues(t);old.amp.gain.setTargetAtTime(0,t,.012);old.src.stop(t+.055);}
    const src=c.createBufferSource(),filter=c.createBiquadFilter(),amp=c.createGain();src.buffer=clip;
    const wet=group==='water',leaf=group==='brush';
    src.playbackRate.value=(fast?1.07:1)*(wet?1-depth*.38:1)*(.955+.09*Math.random());
    filter.type='lowpass';filter.Q.value=.45;filter.frequency.value=s.blocked?1100:wet?16000-11000*depth:15700;
    const power=gain*trim*(wet?1+.65*depth:leaf?.92+.42*density:.95)*(.91+.16*Math.random());
    const end=t+Math.min(clip.duration/src.playbackRate.value,fast?.35:.54);
    amp.gain.value=power;amp.gain.setValueAtTime(power,end-.048);amp.gain.linearRampToValueAtTime(0,end);
    src.connect(filter);filter.connect(amp);amp.connect(this.out(1,s.pan,.08));
    this.strikes.set(actor,{src,amp,t,end,key});this.startClip(src,t);src.stop(end+.003);return true;
  }
  async loadSamples() {
    try {
      const res=await fetch('/local/samples');
      if(!res.ok)return;
      const files=await res.json();
      if(!Array.isArray(files))return;
      const names = new Set();
      for (const bank of new Set(Object.values(SHOT_BANK)))
        for (const n of [...(bank.loud || []), ...(bank.quiet || [])]) names.add(n);
      for (const bank of Object.values(RELOAD_BANK))
        for (const k of ['out', 'in', 'bolt', 'shell']) for (const n of (bank[k] || [])) names.add(n);
      for (const list of Object.values(FX_BANK)) for (const n of list) names.add(n);
      const ctx = this.ctx;
      const queue=files.filter(n=>names.has(n)).values();
      const worker=async()=>{
        for(const name of queue){
          try {
            const response=await fetch(SHOT_DIR+name+'.ogg');
            if(response.ok)this.samples[name]=await ctx.decodeAudioData(await response.arrayBuffer());
          } catch { /* Missing or undecodable clip: use synthesis. */ }
        }
      };
      await Promise.all([worker(),worker(),worker()]);
    } catch { /* Optional local pack. */ }
  }
  startClip(src,t) {
    this.activeSamples.add(src);
    src.onended=()=>this.activeSamples.delete(src);
    src.start(t);
  }
  playSample(type, sp, suppressed) {
    const bank = SHOT_BANK[type];
    if (!bank) return false;
    const quiet = (bank.quiet || []).filter(n => this.samples[n]);
    const loud = (bank.loud || []).filter(n => this.samples[n]);
    const useQuiet = !!(suppressed && quiet.length);
    const list = useQuiet ? quiet : loud;
    if (!list.length) return false;
    const c = this.ctx, t = c.currentTime;
    const far = Math.min(1, sp.dist / 80);
    // 随机挑一条，且不连续两次用同一条（多采样轮换，听感不机械）
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === this._shotPick[type]) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    this._shotPick[type] = i;
    const src = c.createBufferSource(); src.buffer = this.samples[list[i]];
    src.playbackRate.value = 0.985 + Math.random() * 0.03;   // 轻微音高浮动，削弱重复感
    // 距离越远高频越少（空气吸收）；消音射击若没有专用采样，再压暗一档
    let cutoff = sp.blocked?1250:18000 - far * 17200;
    let vol = (bank.gain ?? 0.9) * sp.gain;
    if (suppressed) {
      if (useQuiet) vol *= 0.95;
      else { cutoff = Math.min(cutoff, 1500); vol *= 0.5; }
    }
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.value = Math.max(500, cutoff);
    const o = this.out(vol, sp.pan, 0.18 + far * 0.6);
    src.connect(lp); lp.connect(o);
    this.startClip(src,t);
    return true;
  }
  // 播放一条已载入的 CS2 采样（换弹/刀/手雷用）。未载入或未启用时返回 false，由调用方回落合成音。
  sample(name, vol = 1, pos = null, { rev = 0.1, rate = 1, delay = 0 } = {}) {
    if (!this.ctx || !this.enabled || this.library==='original') return false;
    const buf = this.samples[name];
    if (!buf) return false;
    const sp = this.spatial(pos);
    if (sp.gain < 0.01) return true;
    const c = this.ctx, t = c.currentTime + Math.max(0, delay);
    const src = c.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    const o = this.out(vol * sp.gain, sp.pan, rev);
    src.connect(o); this.startClip(src,t);
    return true;
  }
  // 从候选列表里随机抽一条播放（同一条不连续重复）；列表为空或都没载入时返回 false
  pickFx(list, vol, pos = null, opts = {}) {
    if (!this.ctx || !this.enabled || this.library==='original') return false;
    const have = (list || []).filter(n => this.samples[n]);
    if (!have.length) return false;
    const key = opts.key || list[0];
    let i = Math.floor(Math.random() * have.length);
    if (have.length > 1 && i === this._fxPick?.[key]) i = (i + 1 + Math.floor(Math.random() * (have.length - 1))) % have.length;
    (this._fxPick ||= {})[key] = i;
    const r = opts.rateVar ? 1 + (Math.random() * 2 - 1) * opts.rateVar : (opts.rate ?? 1);
    return this.sample(have[i], vol, pos, { ...opts, rate: r });
  }
  // 顺序连播多条采样（例如 退匣→上匣，拉栓→推栓）；返回是否至少播出了一条
  seqFx(names, vol, pos = null, { rev = 0.08, rate = 1, gap = 0.02 } = {}) {
    if (!this.ctx || !this.enabled || this.library==='original') return false;
    const have = (names || []).filter(n => this.samples[n]);
    if (!have.length) return false;
    let t = 0;
    for (const n of have) {
      this.sample(n, vol, pos, { rev, rate, delay: t });
      t += Math.max(0.03, this.samples[n].duration - gap);
    }
    return true;
  }

  // 第一人称开火时的近场冲击：只加重贴近镜头的低频、胸腔中频与瞬态，不改变传播/远处听感。
  localShotPunch(type, amount = 1) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const heavy = /awp|sniper|shotgun|rifle_heavy|lmg/.test(type || '');
    // 低频顶肩：更低的落点与稍长的衰减，让枪声有“身体”而不只是响。
    const os = c.createOscillator(), og = c.createGain();
    os.type = 'sine';
    os.frequency.setValueAtTime((heavy ? 64 : 86) * 2.3, t);
    os.frequency.exponentialRampToValueAtTime(heavy ? 44 : 56, t + 0.095);
    const vol = (heavy ? 0.92 : 0.7) * amount;
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(vol, t + 0.002); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    os.connect(og); og.connect(this.master); os.start(t); os.stop(t + 0.2);
    // 胸腔中频：短促带通噪声，补齐低频与高频之间的空洞。
    const ms = this.noiseSrc(), mf = c.createBiquadFilter(), mg = c.createGain();
    mf.type = 'bandpass'; mf.frequency.setValueAtTime(heavy ? 330 : 480, t); mf.frequency.exponentialRampToValueAtTime(heavy ? 150 : 230, t + 0.07); mf.Q.value = 0.7;
    mg.gain.setValueAtTime(0.0001, t); mg.gain.exponentialRampToValueAtTime((heavy ? 0.44 : 0.33) * amount, t + 0.003); mg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    ms.connect(mf); mf.connect(mg); mg.connect(this.master); ms.start(t); ms.stop(t + 0.1);
    // 高频裂口：非常短的瞬态，负责“脆”。
    const n = this.noiseSrc(), hp = c.createBiquadFilter(), ng = c.createGain();
    hp.type = 'highpass'; hp.frequency.value = 2900;
    ng.gain.setValueAtTime(0.3 * amount, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
    n.connect(hp); hp.connect(ng); ng.connect(this.master); n.start(t); n.stop(t + 0.05);
  }
  shot(type, pos, suppressed = false, id, reach = Infinity) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const sp = this.spatial(pos);
    if (sp.gain < 0.01) return;
    if(sp.dist>=reach)return;
    sp.gain*=Math.min(1,(1-sp.dist/reach)*3);
    if(this.library!=='original'&&this.playSample(bankKey(type,id),sp,suppressed)){
      if(!pos&&!suppressed) this.localShotPunch(type, 1);
      return;
    }
    const P = {
      rifle: { f: 1800, q: 0.8, dec: 0.16, thump: 90, tv: 0.9, vol: 0.7 },
      rifle_heavy: { f: 1300, q: 0.7, dec: 0.22, thump: 70, tv: 1.0, vol: 0.8 },
      smg: { f: 2400, q: 0.9, dec: 0.11, thump: 110, tv: 0.6, vol: 0.55 },
      lmg: { f: 1200, q: 0.7, dec: 0.2, thump: 65, tv: 1.0, vol: 0.8 },
      awp: { f: 1280, q: .74, dec: .39, thump: 63, tv: 1.22, vol: .94 },
      sniper: { f: 900, q: 0.6, dec: 0.5, thump: 50, tv: 1.3, vol: 1.0 },
      shotgun: { f: 800, q: 0.5, dec: 0.35, thump: 55, tv: 1.3, vol: 1.0 },
      pistol: { f: 2200, q: 0.9, dec: 0.12, thump: 120, tv: 0.6, vol: 0.55 },
      pistol_heavy: { f: 1500, q: 0.7, dec: 0.25, thump: 70, tv: 1.0, vol: 0.85 },
      rocket: { f: 500, q: 0.4, dec: 0.8, thump: 40, tv: 0.8, vol: 0.9 },
      turret: { f: 1600, q: 0.8, dec: 0.12, thump: 80, tv: 0.7, vol: 0.6 },
    }[type] || { f: 1800, q: 0.8, dec: 0.16, thump: 90, tv: 0.9, vol: 0.7 };
    let vol = P.vol * sp.gain;
    let fc = P.f;
    const far = Math.min(1, sp.dist / 80);
    if (suppressed) { vol *= 0.28; fc *= 1.6; }
    fc *= sp.blocked?.21:1 - far * 0.7;
    const o = this.out(vol, sp.pan, 0.25 + far * 0.6);
    // 噪声爆裂
    const n = this.noiseSrc();
    const bp = c.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.setValueAtTime(fc * 3, t); bp.frequency.exponentialRampToValueAtTime(fc * 0.4, t + P.dec);
    bp.Q.value = P.q;
    const ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(1.0, t + 0.002); ng.gain.exponentialRampToValueAtTime(0.001, t + P.dec * (suppressed ? 0.5 : 1));
    n.connect(bp); bp.connect(ng); ng.connect(o);
    n.start(t); n.stop(t + P.dec + 0.05);
    // 高频裂口：合成枪声单独听时也需要一个立得住的瞬态。
    {
      const cr = this.noiseSrc(), ch = c.createBiquadFilter(), cg = c.createGain();
      ch.type = 'highpass'; ch.frequency.value = 3200;
      cg.gain.setValueAtTime(0.34 * (1 - far * 0.7), t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
      cr.connect(ch); ch.connect(cg); cg.connect(o); cr.start(t); cr.stop(t + 0.035);
    }
    // 低频冲击
    if (!suppressed || sp.dist < 5) {
      const os = c.createOscillator(); os.type = 'sine';
      os.frequency.setValueAtTime(P.thump * 2.5, t); os.frequency.exponentialRampToValueAtTime(P.thump * 0.48, t + 0.12);
      const og = c.createGain(); og.gain.setValueAtTime(P.tv * 1.35 * (1 - far * 0.5), t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      os.connect(og); og.connect(o); os.start(t); os.stop(t + 0.24);
    }
    if (!pos && !suppressed) this.localShotPunch(type, 1);
    if(type==='awp' && !suppressed){
      // Short high crack, hollow body and progressively darker reflections.
      for(const [delay,hz,decay,level] of [[0,3540,.041,.82],[.012,370,.27,.78],[.082,1560,.17,.25],[.172,840,.35,.18],[.31,485,.68,.13]]){
        const start=t+delay,src=this.noiseSrc(),band=c.createBiquadFilter(),env=c.createGain();
        band.type='bandpass';band.frequency.value=hz*(1-.54*far);band.Q.value=.86;
        env.gain.setValueAtTime(.0001,start);env.gain.exponentialRampToValueAtTime(level,start+.002);
        env.gain.exponentialRampToValueAtTime(.0001,start+decay);
        src.connect(band).connect(env).connect(o);src.start(start);src.stop(start+decay);
      }
    }
    // 机械声
    if (!pos) {
      const cl = this.noiseSrc();
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4000;
      const cg = c.createGain(); cg.gain.setValueAtTime(0.25, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      cl.connect(hp); hp.connect(cg); cg.connect(o); cl.start(t); cl.stop(t + 0.05);
    }
  }
  flashPop(pos) {
    if (!this.ctx || !this.enabled) return;
    if (this.pickFx(FX_BANK.flashDetonate, 0.92, pos, { key: 'flashDetonate', rateVar: 0.02, rev: 0.4 })) return;
    this.explosion(pos,.46);
    const {gain,pan,dist}=this.spatial(pos);
    if (dist>100) return;
    const c=this.ctx, t=c.currentTime, src=this.noiseSrc(), bp=c.createBiquadFilter();
    bp.type='bandpass'; bp.frequency.setValueAtTime(2550,t);
    bp.frequency.exponentialRampToValueAtTime(720,t+.22); bp.Q.value=.66;
    const env=c.createGain();
    env.gain.setValueAtTime(.0001,t); env.gain.exponentialRampToValueAtTime(.76,t+.003);
    env.gain.exponentialRampToValueAtTime(.001,t+.23);
    src.connect(bp); bp.connect(env); env.connect(this.out(.8*Math.sqrt(gain),pan,.29));
    src.start(t); src.stop(t+.25);
    this.tone(960,.21,.065*Math.sqrt(gain),'sine',null,.69);
  }
  explosion(pos, big = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const sp = this.spatial(pos);
    const o = this.out(Math.min(1.4, 1.6 * big * Math.sqrt(sp.gain)), sp.pan, 0.6);
    const n = this.noiseSrc(this.brown);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1800, t); lp.frequency.exponentialRampToValueAtTime(120, t + 1.4);
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(1.5, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    n.connect(lp); lp.connect(g); g.connect(o); n.start(t); n.stop(t + 2);
    const os = c.createOscillator(); os.frequency.setValueAtTime(90, t); os.frequency.exponentialRampToValueAtTime(25, t + 0.5);
    const og = c.createGain(); og.gain.setValueAtTime(1.4, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    os.connect(og); og.connect(o); os.start(t); os.stop(t + 0.8);
    const n2 = this.noiseSrc();
    const g2 = c.createGain(); g2.gain.setValueAtTime(0.6, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    n2.connect(g2); g2.connect(o); n2.start(t); n2.stop(t + 0.3);
  }
  tone(freq, dur, vol = 0.2, type = 'sine', pos = null, slide = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const sp = this.spatial(pos);
    const o = this.out(vol * sp.gain, sp.pan, 0.05);
    const os = c.createOscillator(); os.type = type; os.frequency.setValueAtTime(freq, t);
    if (slide) os.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    os.connect(g); g.connect(o); os.start(t); os.stop(t + dur + 0.02);
  }
  click(freq = 3000, dur = 0.03, vol = 0.3, pos = null) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const sp = this.spatial(pos);
    const o = this.out(vol * sp.gain, sp.pan, 0.05);
    const n = this.noiseSrc();
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 3;
    const g = c.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(bp); bp.connect(g); g.connect(o); n.start(t); n.stop(t + dur + 0.02);
  }
  hit(kill = false, head = false) {
    this.click(head ? 5200 : 3800, 0.055, 0.68);
    this.tone(260, 0.05, 0.12, 'triangle');
    if (head) this.tone(1850, 0.09, 0.2, 'triangle');
    if (kill) { this.tone(700, 0.13, 0.3, 'triangle'); setTimeout(() => this.tone(520, 0.15, 0.24, 'triangle'), 55); }
  }
  hurt() { this.click(400, 0.12, 0.5); this.tone(120, 0.2, 0.3, 'sine', null, 0.6); }
  step(pos, surface = 'dirt', vol = 0.18, radius=11, actor=this, depth=0, density=0, fast=false) {
    if(!this.ctx||!this.enabled)return;
    const c=this.ctx,L=this.listener;
    if(pos&&Math.hypot(pos.x-L.x,pos.y-L.y,pos.z-L.z)>=radius)return;
    const s=this.spatial(pos);
    const gain=vol*s.gain*(1-(s.dist/radius)**2)**2*(this.world?.land?.mask?.(L)??1);
    if(gain<.002)return;
    const group=surface==='grass'?'leaf':surface;
    if(this.fieldStep(actor,group,gain,s,depth,density,fast))return;
    const o=this.out(gain,s.pan,.09),t=c.currentTime,shift=.92+.16*Math.random();
    // One spatial calculation for the sole strike and all its secondary sounds.
    const burst=(delay,hz,end,seconds,power,q=.8)=>{
      const src=this.noiseSrc(),band=c.createBiquadFilter(),env=c.createGain(),at=t+delay;
      band.type='bandpass';band.Q.value=q;
      const cap=s.blocked?1100:16000;
      band.frequency.setValueAtTime(Math.min(cap,hz*shift),at);
      band.frequency.exponentialRampToValueAtTime(Math.min(cap,end*shift),at+seconds);
      env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(power,at+.005);
      env.gain.exponentialRampToValueAtTime(.0001,at+seconds);
      src.connect(band);band.connect(env);env.connect(o);src.start(at,Math.random());src.stop(at+seconds+.01);
    };
    const f={dirt:900,sand:700,snow:500,metal:2400,concrete:1400,wet:1800,wood:480,mud:320,water:650}[surface]||880;
    burst(0,f,f*.4,.105,1.25,2);
    if(surface==='water'){
      burst(.012,670,5600,.28,1.3);burst(.078,3250,650,.23,.78);
      for(let i=0;i<3;i++)burst(.1+Math.random()*.11,1300+Math.random()*1900,4600,.06,.5,4);
    }else if(surface==='mud'){
      burst(.03,160,360,.22,1.56);burst(.116,430,1190,.14,1.21,3.3);
    }else if(surface==='twig'){
      burst(0,5100,2100,.039,2.35);burst(.036,2600,900,.058,1.6);
    }else if(surface==='brush'||surface==='leaf'){
      const brush=surface==='brush';
      for(let i=0;i<(brush?5:3);i++)burst(i*(brush?.057:.026),1800+Math.random()*3400,brush?780:2600,brush?.22:.115,brush?.91:.61);
    }else if(surface==='wood')burst(.016,295,151,.22,1.9,4);
  }
  reload(stage, id, pos = null) {
    if(pos && this.spatial(pos).dist>18)return;
    const scale=pos ? .38 : 1;
    const bank = id && RELOAD_BANK[id];
    if (bank) {
      const list = bank[stage];
      if (list && list.length) {
        const vol = (bank.gain ?? 0.8)*scale;
        const ok = stage === 'shell'
          ? this.pickFx(list, vol, pos, { key: id + ':shell', rateVar: 0.03, rev: 0.08 })
          : this.seqFx(list, vol, pos, { rev: 0.08 });
        if (ok) return;
      }
    }
    if(pos){this.click(1250,.045,.25*scale,pos);return;}
    if (stage === 'out') { this.click(1800, 0.05, 0.35); this.click(900, 0.08, 0.25); }
    else if (stage === 'in') { this.click(1200, 0.06, 0.45); setTimeout(() => this.click(2600, 0.03, 0.35), 40); }
    else if (stage === 'bolt') { this.click(2200, 0.05, 0.4); setTimeout(() => this.click(1500, 0.06, 0.4), 90); }
    else if (stage === 'shell') { this.click(1600, 0.05, 0.35); }
  }
  // —— 刀（返回 true 表示已播放 CS2 采样；false 时调用方用原来的合成音兜底）——
  bladeDeploy() { return this.pickFx(FX_BANK.knifeDeploy, 0.6, null, { key: 'knifeDeploy', rev: 0.1 }); }
  bladeSwing(heavy = false) {
    const key = heavy ? 'knifeHeavySwing' : 'knifeLightSwing';
    return this.pickFx(FX_BANK[key], heavy ? 0.8 : 0.62, null, { key, rateVar: 0.035, rev: 0.12 });
  }
  bladeHit(flesh, heavy = false) {
    const key = flesh ? (heavy ? 'knifeHeavyFlesh' : 'knifeLightFlesh') : (heavy ? 'knifeHeavyWall' : 'knifeLightWall');
    return this.pickFx(FX_BANK[key], flesh ? (heavy ? 0.92 : 0.72) : (heavy ? 0.8 : 0.6), null, { key, rateVar: 0.03, rev: 0.15 });
  }
  // —— 手雷 ——
  grenadePinStart() { return this.pickFx(FX_BANK.grenadePinStart, 0.55, null, { key: 'grenadePinStart', rev: 0.06 }); }
  grenadePinPop() { return this.pickFx(FX_BANK.grenadePinPop, 0.6, null, { key: 'grenadePinPop', rateVar: 0.03, rev: 0.08 }); }
  grenadeThrow(pos, type) {
    return this.pickFx(THROW_FX[type] || FX_BANK.grenadeThrow, 0.78, pos || null, { key: 'throw:' + type, rateVar: 0.03, rev: 0.2 });
  }
  heDetonate(pos) { return this.pickFx(FX_BANK.heDetonate, 0.9, pos, { key: 'heDetonate', rateVar: 0.03, rev: 0.36 }); }
  // 燃烧瓶摔碎：玻璃碎裂 + 爆燃（两条同时起播，爆燃稍晚 0.1 秒）；都未载入时返回 false
  molotovBurst(pos) {
    const smash = this.pickFx(FX_BANK.molotovSmash, 0.6, pos, { key: 'molotovSmash', rev: 0.2 });
    const fire = this.pickFx(FX_BANK.molotovIgnite, 0.66, pos, { key: 'molotovIgnite', rev: 0.24, delay: smash ? 0.1 : 0 });
    return smash || fire;
  }
  // 烟雾弹落地喷烟：先「噗」一声，再铺开 14 秒的嘶嘶喷烟声
  smokePop(pos) {
    if(this.spatial(pos).dist>32 && this.pickFx(FX_BANK.smokeFar,.68,pos)) return true;
    const pop = this.pickFx(FX_BANK.smokePop, 0.6, pos, { key: 'smokePop', rateVar: 0.04, rev: 0.18 });
    if (pop) this.pickFx(FX_BANK.smokeHiss, 0.5, pos, { key: 'smokeHiss', rev: 0.22, delay: 0.05 });
    return pop;
  }
  empty() { this.click(3200, 0.02, 0.35); }
  ring(dur = 3, vol = 0.12) { this.tone(3600, dur, vol, 'sine'); }
  bounce(pos) {
    // 手雷落地/撞墙弹跳：CS2 的弹跳采样（随距离衰减），未载入时用原来的短促撞击音
    if (this.pickFx(FX_BANK.grenadeBounce, 0.46, pos, { key: 'grenadeBounce', rateVar: 0.1, rev: 0.16 })) return;
    this.click(3500, 0.04, 0.3, pos);
  }

  ui(kind = 'hover') {
    if (!this.ctx) return;
    if (kind === 'hover') this.tone(1200, 0.04, 0.05, 'sine');
    else if (kind === 'click') { this.tone(700, 0.06, 0.12, 'triangle'); }
    else if (kind === 'equip') { this.click(1500, 0.06, 0.3); this.tone(300, 0.1, 0.1, 'triangle'); }
  }
  beep(n = 2) { for (let i = 0; i < n; i++) setTimeout(() => this.tone(1450, 0.08, 0.1, 'square'), i * 120); }
  swipe() {
    if(!this.ctx)return;
    const c=this.ctx,t=c.currentTime,n=this.noiseSrc(),bp=c.createBiquadFilter(),gain=c.createGain();
    bp.type='bandpass';bp.Q.value=1.6;bp.frequency.setValueAtTime(410,t);bp.frequency.exponentialRampToValueAtTime(1550,t+.085);
    gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.36,t+.055);gain.gain.exponentialRampToValueAtTime(.001,t+.19);
    n.connect(bp);bp.connect(gain);gain.connect(this.master);n.start(t);n.stop(t+.2);
  }
  whoosh(pos) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, sp = this.spatial(pos);
    const o = this.out(0.5 * Math.sqrt(sp.gain), sp.pan, 0.3);
    const n = this.noiseSrc(); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1;
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(2000, t + 1.2); bp.frequency.exponentialRampToValueAtTime(200, t + 2.5);
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(1, t + 1.2); g.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
    n.connect(bp); bp.connect(g); g.connect(o); n.start(t); n.stop(t + 2.7);
  }
  // 无缝循环噪声：尾巴与开头做等功率交叉淡化，循环点不会「啪」一下，也不会有周期性断裂感
  loopBuffer(brown) {
    if (!this._loopBufs) this._loopBufs = {};
    const key = brown ? 'brown' : 'white';
    if (this._loopBufs[key]) return this._loopBufs[key];
    const c = this.ctx, sr = c.sampleRate;
    const n = Math.floor(sr * 4), f = Math.floor(sr * 0.5);
    const buf = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch), tail = new Float32Array(f);
      let last = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        d[i] = brown ? (last = (last + 0.02 * w) / 1.02, last * 3.5) : w;
      }
      for (let i = 0; i < f; i++) {
        const w = Math.random() * 2 - 1;
        tail[i] = brown ? (last = (last + 0.02 * w) / 1.02, last * 3.5) : w;
      }
      // 头部逐渐被「接在尾部后面的那段」替换，于是 d[n-1] → d[0] 是连续的
      for (let i = 0; i < f; i++) {
        const k = i / f;
        d[i] = d[i] * k + tail[i] * (1 - k);
      }
    }
    this._loopBufs[key] = buf;
    return buf;
  }
  // 持续环境声：同一路环境声重复调用只调音量，不重建（重建会在接缝处爆音）
  loop(name, kind, vol) {
    if (!this.ctx) return;
    const cur = this.loops[name];
    if (cur && cur.kind === kind) { this.setLoopVol(name, vol); return; }
    this.stopLoop(name, true);
    const c = this.ctx;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), c.currentTime + 0.35);
    const pan=kind==='falls'&&c.createStereoPanner?c.createStereoPanner():null;
    if(pan){g.connect(pan);pan.connect(this.master);}else g.connect(this.master);
    const srcs = [];
    const mk = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; return s; };
    if(kind==='falls'&&this.field?.falls?.length){
      const src=mk(this.field.falls[0].clip);src.connect(g);src.start();srcs.push(src);
    }else if(kind==='falls'){
      for(const [brown,hz,power] of [[true,650,1.25],[false,2200,.115]]){
        const src=mk(this.loopBuffer(brown)),f=c.createBiquadFilter(),amp=c.createGain();
        f.type=brown?'lowpass':'bandpass';f.frequency.value=hz;f.Q.value=.48;amp.gain.value=power;
        src.connect(f);f.connect(amp);amp.connect(g);src.start();srcs.push(src);
      }
    }else if (kind === 'rain') {
      // 雨声不能是“电视雪花”：高频连续白噪听起来就是失信号。
      // 主层用棕噪声 + 低通，做成远处雨幕的低沉沙沙声。
      const s = mk(this.loopBuffer(true));
      s.playbackRate.value = 0.85;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 950; lp.Q.value = 0.4;
      const g1 = c.createGain(); g1.gain.value = 0.9;
      s.connect(lp); lp.connect(g1); g1.connect(g); s.start();
      srcs.push(s);
      // 第二层只保留一点中频（屋顶/雨棚上的雨），不要刺耳的高频嘶声
      const s2 = mk(this.loopBuffer(false));
      s2.playbackRate.value = 0.62;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 760; bp.Q.value = 0.55;
      const g2 = c.createGain(); g2.gain.value = 0.14;
      s2.connect(bp); bp.connect(g2); g2.connect(g); s2.start();
      srcs.push(s2);
      // 稀疏雨滴：随机间隔的短促水声，让雨听起来是一滴一滴落下来，而不是一条死噪声
      const drops = { on: true, timer: 0 };
      const drop = () => {
        if (!drops.on || !this.ctx) return;
        const t0 = c.currentTime;
        const n = c.createBufferSource(); n.buffer = this.loopBuffer(false);
        const f = 900 + Math.random() * 2400;
        const bq = c.createBiquadFilter(); bq.type = 'bandpass'; bq.frequency.value = f; bq.Q.value = 7 + Math.random() * 9;
        const dg = c.createGain();
        const v = 0.012 + Math.random() * 0.04;
        const dur = 0.035 + Math.random() * 0.07;
        dg.gain.setValueAtTime(0.0001, t0);
        dg.gain.exponentialRampToValueAtTime(v, t0 + 0.004);
        dg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        n.connect(bq); bq.connect(dg); dg.connect(g);
        n.start(t0, Math.random() * 3.5); n.stop(t0 + dur + 0.02);
        drops.timer = setTimeout(drop, 90 + Math.random() * 230);
      };
      drops.timer = setTimeout(drop, 80);
      srcs.push({ stop() { drops.on = false; clearTimeout(drops.timer); } });
    } else {
      const s = mk(this.loopBuffer(kind === 'wind'));
      const f = c.createBiquadFilter();
      if (kind === 'wind') { f.type = 'lowpass'; f.frequency.value = 500; }
      else if (kind === 'fire') { f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 0.5; }
      else if (kind === 'rotor') { f.type = 'lowpass'; f.frequency.value = 300; }
      s.connect(f); f.connect(g); s.start();
      srcs.push(s);
      if (kind === 'rotor') {
        const lfo = c.createOscillator(); lfo.frequency.value = 13;
        const lg = c.createGain(); lg.gain.value = vol * 0.9;
        lfo.connect(lg); lg.connect(g.gain); lfo.start(); srcs.push(lfo);
      }
    }
    // 缓慢的音量起伏：雨/风听起来不是一条死板的白噪
    if (kind === 'rain' || kind === 'wind') {
      const lfo = c.createOscillator(); lfo.frequency.value = kind === 'rain' ? 0.09 : 0.06;
      const lg = c.createGain(); lg.gain.value = vol * (kind === 'rain' ? 0.18 : 0.35);
      lfo.connect(lg); lg.connect(g.gain); lfo.start(); srcs.push(lfo);
    }
    this.loops[name] = { kind, g, n: srcs[0], srcs, vol, pan };
  }
  setLoopVol(name, v) {
    const l = this.loops[name]; if (!l || !l.g) return;
    l.vol = v;
    const t = this.ctx.currentTime;
    l.g.gain.cancelScheduledValues(t);
    l.g.gain.setTargetAtTime(Math.max(0.0002, v), t, 0.12);
  }
  stopLoop(name, quick = false) {
    const l = this.loops[name]; if (!l) return;
    delete this.loops[name];
    const c = this.ctx, t = c.currentTime, d = quick ? 0.06 : 0.3;
    try {
      l.g.gain.cancelScheduledValues(t);
      l.g.gain.setValueAtTime(Math.max(0.0002, l.g.gain.value), t);
      l.g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    } catch (e) { }
    setTimeout(() => { for (const s of l.srcs) { try { s.stop(); } catch (e) { } } }, d * 1000 + 40);
  }
  // Keep the first callout and a single replaceable peak, not a native speech
  // queue entry per victim. A gap of four game seconds starts a new chain.
  sayMultiKill(rank,text,now){
    const synth=window.speechSynthesis;
    if(!this.voice||!synth)return;
    let chain=this.killChain;
    if(!chain||now<chain.last||now-chain.last>=4){
      clearTimeout(chain?.timer);
      this.killChain={last:now,rank,closed:false};
      if(!synth.pending)this.say(text);
      return;
    }
    chain.last=now;
    if(chain.closed||rank<=chain.rank)return;
    chain.rank=rank;chain.text=text;
    clearTimeout(chain.timer);
    chain.timer=setTimeout(()=>{
      if(this.killChain!==chain)return;
      chain.closed=true;
      if(this.voice&&!synth.pending)this.say(chain.text);
    },350);
  }
  stopVoice(){
    clearTimeout(this.killChain?.timer);this.killChain=null;
    this.speechEpoch++;window.speechSynthesis?.cancel();
  }
  stopAll() { for(const src of this.activeSamples) src.stop(); this.activeSamples.clear(); for (const k of Object.keys(this.loops)) this.stopLoop(k); this.stopVoice(); }
  say(text,rate=1,pitch=1,preview=false) {
    const synth=window.speechSynthesis;
    if((!preview && !this.voice)||!synth || !text)return false;
    const epoch=this.speechEpoch, bank=this.bank;
    const lang=getLang(), spoken=t(text);
    const speak=()=>{
      if(epoch!==this.speechEpoch || (!preview&&!this.voice))return;
      const u=new SpeechSynthesisUtterance(lang==='en'?spoken:spoken.replace(/([ABC])点/g,'$1，点'));
      const v=selectSpeaker(synth.getVoices(),bank,lang);
      u.lang=v?.lang||(lang==='en'?'en-US':'zh-CN');if(v)u.voice=v;
      u.volume=this.volume;
      u.rate=Math.min(1.2,Math.max(.88,1+(rate-1)*.36+(spoken.length<8 ? .045:-.02)));
      u.pitch=(bank==='tower'?1.065:.95)+(pitch-1)*.19;
      // A cold voice service may initially enumerate zero voices. A failed network voice gets one local retry.
      u.onerror=e=>{if(!['network','voice-unavailable','synthesis-failed'].includes(e.error)||epoch!==this.speechEpoch)return;
        const alt=selectSpeaker(synth.getVoices().filter(x=>x.localService && x!==v),bank,lang);
        if(alt){const copy=new SpeechSynthesisUtterance(lang==='en'?spoken:spoken.replace(/([ABC])点/g,'$1，点'));copy.voice=alt;copy.lang=alt.lang;copy.pitch=u.pitch;copy.rate=u.rate;copy.volume=u.volume;synth.speak(copy);}
      };
      if(this.ctx && !synth.speaking)this.click(1340,.032,.032);
      synth.speak(u);
    };
    if(synth.getVoices().length)speak();else setTimeout(speak,180);
    return true;
  }
}
