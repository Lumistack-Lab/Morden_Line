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
// WebAudio 程序化音效
export class Audio {
  constructor() {
    this.ctx = null; this.enabled = true; this.volume = 0.8;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.loops = {};
    this.voice = true; this.bank='field'; this.speechEpoch=0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.volume;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 6;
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
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  setListener(p, yaw) { this.listener.x = p.x; this.listener.y = p.y; this.listener.z = p.z; this.listener.yaw = yaw; }

  // 计算空间参数
  spatial(pos) {
    if (!pos) return { gain: 1, pan: 0, dist: 0 };
    const L = this.listener;
    const dx = pos.x - L.x, dz = pos.z - L.z, dy = pos.y - L.y;
    const dist = Math.hypot(dx, dy, dz);
    const gain = 1 / (1 + dist * 0.06 + dist * dist * 0.0006);
    // 右向量 = (cos yaw, 0, -sin yaw)
    const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
    const pan = dist > 0.1 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / dist)) * 0.85 : 0;
    return { gain, pan, dist };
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

  shot(type, pos, suppressed = false) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const sp = this.spatial(pos);
    if (sp.gain < 0.01) return;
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
    fc *= 1 - far * 0.7;
    const o = this.out(vol, sp.pan, 0.25 + far * 0.6);
    // 噪声爆裂
    const n = this.noiseSrc();
    const bp = c.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.setValueAtTime(fc * 3, t); bp.frequency.exponentialRampToValueAtTime(fc * 0.4, t + P.dec);
    bp.Q.value = P.q;
    const ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(1.0, t + 0.002); ng.gain.exponentialRampToValueAtTime(0.001, t + P.dec * (suppressed ? 0.5 : 1));
    n.connect(bp); bp.connect(ng); ng.connect(o);
    n.start(t); n.stop(t + P.dec + 0.05);
    // 低频冲击
    if (!suppressed || sp.dist < 5) {
      const os = c.createOscillator(); os.type = 'sine';
      os.frequency.setValueAtTime(P.thump * 2.2, t); os.frequency.exponentialRampToValueAtTime(P.thump * 0.5, t + 0.12);
      const og = c.createGain(); og.gain.setValueAtTime(P.tv * (1 - far * 0.5), t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      os.connect(og); og.connect(o); os.start(t); os.stop(t + 0.2);
    }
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
    this.click(head ? 5200 : 3800, 0.05, 0.5);
    if (head) this.tone(1800, 0.08, 0.15, 'triangle');
    if (kill) { this.tone(700, 0.12, 0.25, 'triangle'); setTimeout(() => this.tone(520, 0.14, 0.2, 'triangle'), 60); }
  }
  hurt() { this.click(400, 0.12, 0.5); this.tone(120, 0.2, 0.3, 'sine', null, 0.6); }
  step(pos, surface = 'dirt', vol = 0.18) {
    const f = { dirt: 900, sand: 700, snow: 500, metal: 2400, concrete: 1400, wet: 1800 }[surface] || 1000;
    this.click(f + Math.random() * 300, 0.07, vol, pos);
  }
  reload(stage) {
    if (stage === 'out') { this.click(1800, 0.05, 0.35); this.click(900, 0.08, 0.25); }
    else if (stage === 'in') { this.click(1200, 0.06, 0.45); setTimeout(() => this.click(2600, 0.03, 0.35), 40); }
    else if (stage === 'bolt') { this.click(2200, 0.05, 0.4); setTimeout(() => this.click(1500, 0.06, 0.4), 90); }
    else if (stage === 'shell') { this.click(1600, 0.05, 0.35); }
  }
  empty() { this.click(3200, 0.02, 0.35); }
  ring(dur = 3, vol = 0.12) { this.tone(3600, dur, vol, 'sine'); }
  bounce(pos) { this.click(3500, 0.04, 0.3, pos); }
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
    g.connect(this.master);
    const srcs = [];
    const mk = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; return s; };
    if (kind === 'rain') {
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
    this.loops[name] = { kind, g, n: srcs[0], srcs, vol };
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
  stopAll() { for (const k of Object.keys(this.loops)) this.stopLoop(k); this.stopVoice(); }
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
