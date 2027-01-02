import {chosen,teamKey} from './squads.js';
import {order} from './orders.js';
// 房间文字与语音走同一个连接，队内使用逐个定向消息。默认不申请音频权限。
// 10 ms RMS windows at 16 kHz. Soft expansion, fast attack and a short
// hold preserve word endings; never discard a packet or alter its duration.
export function cleanVoice(samples,state){
  for(let i=0;i<samples.length;i+=160){
    const end=Math.min(i+160,samples.length);
    let sum=0;
    for(let j=i;j<end;j++)sum+=samples[j]*samples[j];
    const rms=Math.sqrt(sum/(end-i));
    const floor=state.floor??.002;
    const ratio=rms/Math.max(.0015,floor);
    if(ratio>2.8)state.hold=1600;
    else state.hold=Math.max(0,(state.hold||0)-(end-i));
    if(!state.hold)state.floor=Math.min(.008,floor+(rms-floor)*(rms<floor?.08:.008));
    const target=state.hold?1:.11+.89*Math.min(1,Math.max(0,(ratio-1.1)/1.7))**2;
    let gain=state.gain??target;
    for(let j=i;j<end;j++){
      gain+=(target-gain)*(target>gain?.045:.0015);
      samples[j]*=gain;
    }
    state.gain=gain;
  }
  return samples;
}
export class Comms {
  constructor(game) {
    this.g=game;this.net=game.net;
    this.team=this.net.room.cfg?.mode!=='ffa'; this.epoch = 0; this.next = new Map(); this.rates = new Map();
    const root = this.root = document.createElement('section');
    root.id = 'comms';
    root.innerHTML = `<div class="chatLog" aria-live="polite"></div><div class="chatState"></div>
      <div class="chatBox" hidden><button type="button"></button><input maxlength="160" placeholder="输入消息 · 回车发送 · Esc 取消" autocomplete="off"><button type="button">开启麦克风</button></div>`;
    document.body.append(root);
    this.log = root.children[0]; this.status = root.children[1]; this.box = root.children[2];
    [this.channel, this.field, this.mic] = this.box.children;
    this.status.onclick=()=>this.open();
    this.channel.onclick = () => { this.team = !this.team; this.refresh(); this.field.focus(); };
    this.mic.onclick = () => { if (this.stream || this.waiting) this.stop(); else this.enable(); this.field.focus(); };
    this.key = e => this.onKey(e);
    window.addEventListener('keydown',this.key,true);
    this.unsub = [this.net.on('chat',m => this.receive(m,false)),this.net.on('voice',m => this.receive(m,true)),this.net.on('closed',()=>this.dispose())];
    this.updateRoom();
  }
  bindMatch(mode){
    this.close(false);this.active=mode;
    this.session={ffa:mode.ffa,roster:mode.roster};this.updateRoom();
  }
  detach(mode){
    if(this.done||this.active!==mode)return;
    this.close(false);this.active=null;this.updateRoom();
  }
  updateRoom(){
    const room=this.net.room;if(!room)return;
    const cfg=room.cfg||{};
    if(!room.playing)this.session=null;
    this.mode=this.session||{ffa:cfg.mode==='ffa',roster:room.players.map((p,i)=>({...p,t:teamKey(chosen(cfg.picks,p.c,cfg.squads?.length||2,i))}))};
    this.channel.disabled=!!this.mode.ffa;
    if(this.team&&this.mode.ffa){this.stop();this.team=false;this.line('已切换为全局频道，麦克风已关闭。');}
    this.side=this.mode.roster.find(p=>p.c===this.net.cid)?.t;
    this.root.classList.toggle('room-chat',!this.active);this.refresh();
  }
  open(){
    const g=this.g;if(!this.box.hidden||this.done)return;
    this.playInput=g.state==='play'&&!g.paused&&!g.ending&&!g.menu.overlayOpen;
    if(this.playInput){this.resetInput();g.menu.overlayOpen=true;if(document.pointerLockElement)document.exitPointerLock();}
    this.box.hidden=false;this.field.focus();
    this.audio().resume().catch(()=>{});
  }
  refresh() {
    const name = this.team ? '队内' : '全局';
    this.channel.textContent = name + (this.mode.ffa ? '' : ' ⇄');
    this.mic.textContent = this.stream ? '关闭麦克风' : this.waiting ? '取消授权' : '开启麦克风';
    this.status.textContent = this.stream ? `● 正在发言 · ${name}  [Enter] 管理` : `[Enter] 聊天 · ${name} · 麦克风关闭`;
    this.status.style.color = this.stream ? '#beff86' : '#cbd1d8';
  }
  line(text) {
    const item = document.createElement('div'); item.textContent = text;
    this.log.append(item); if (this.log.children.length > 7) this.log.firstChild.remove();
  }
  resetInput() {
    const i = this.g.input; i.keys = {}; i.pressed = {}; i.buttons = i.mdx = i.mdy = i.wheel = 0;
    this.g.wheel?.cancel();
  }
  onKey(e) {
    const g = this.g;
    if (this.box.hidden) {
      if(e.key!=='Enter'||e.repeat||e.target?.closest?.('input,textarea,select,button,[contenteditable=true]'))return;
      if(!['netRoom','results'].includes(g.menu.screen)&&(g.state!=='play'||g.paused||g.menu.overlayOpen||g.ending||g.tacOpen))return;
      e.preventDefault();e.stopImmediatePropagation();this.open();return;
    }
    e.stopImmediatePropagation();
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Tab') { e.preventDefault(); this.channel.click(); return; }
    if (e.key !== 'Escape' && e.key !== 'Enter') return;
    e.preventDefault();
    const text = this.field.value.trim();
    if(this.active&&this.playInput&&e.key==='Enter'&&!e.repeat&&/^\/(kill|redeploy)$/i.test(text))this.line(order(this.g,text).message);
    else if (e.key === 'Enter' && text && !e.repeat) { this.send({e:'chat',text}); this.line(`[${this.team?'队内':'全局'}] 我：${text}`); }
    this.close(true);
  }
  close(lock) {
    if (this.box.hidden) return;
    this.field.value = ''; this.field.blur(); this.box.hidden = true;
    if(!this.playInput)return;
    this.playInput=false;this.g.menu.overlayOpen=false;this.resetInput();
    if (lock && !this.g.paused && !this.g.ending && this.g.player?.alive) this.g.lock();
  }
  send(packet) {
    packet.team = this.team;
    if (!this.team) return this.net.bc(packet);
    for (const r of this.mode.roster) if (r.c !== this.net.cid && r.t === this.side) this.net.dm(r.c,packet);
  }
  receive(m,voice) {
    const r = this.mode.roster.find(p => p.c === m.s);
    if (!r || this.done || (m.team && (this.mode.ffa || r.t !== this.side))) return;
    const k = m.s + ':' + voice, now = performance.now();
    if (now < (this.rates.get(k)||0)) return;
    this.rates.set(k,now+(voice?30:250));
    if (!voice) { if (typeof m.text === 'string') this.line(`[${m.team?'队内':'全局'}] ${r.n}：${m.text.slice(0,160)}`); return; }
    if (typeof m.pcm !== 'string' || m.pcm.length > 8192) return;
    const ctx = this.audio(); if (ctx.state !== 'running') return;
    let data; try { data = atob(m.pcm); } catch { return; }
    if (data.length !== 4096) return;
    const start = Math.max(ctx.currentTime + 0.025,this.next.get(m.s)||0);
    if (start > ctx.currentTime + 0.45) return;
    const buf = ctx.createBuffer(1,2048,16000), out = buf.getChannelData(0);
    for (let i=0;i<2048;i++) out[i] = ((data.charCodeAt(i*2) | data.charCodeAt(i*2+1)<<8)<<16>>16)/32768;
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.start(start);
    this.next.set(m.s,start+buf.duration);
  }
  audio() { return this.ctx ||= new AudioContext({sampleRate:16000}); }
  async enable() {
    if (!navigator.mediaDevices?.getUserMedia || !isSecureContext) return this.line('请从本机 localhost 或 HTTPS 打开游戏后再开启麦克风。');
    this.waiting = true; this.refresh(); const epoch = ++this.epoch;
    try {
      const ctx = this.audio(); await ctx.resume();
      if (epoch !== this.epoch) return;
      const stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:false},video:false});
      if (this.done || epoch !== this.epoch) { stream.getTracks().forEach(t=>t.stop()); return; }
      this.stream = stream; this.waiting = false;
      stream.getAudioTracks()[0].onended = () => this.stop();
      this.source = ctx.createMediaStreamSource(stream);
      const node = this.node = ctx.createScriptProcessor(2048,1,1);
      const filter=this.filter=ctx.createBiquadFilter(),gate={};
      filter.type='highpass';filter.frequency.value=95;filter.Q.value=.707;
      node.onaudioprocess = ev => {
        if (!this.stream || !this.net.ws || this.net.ws.bufferedAmount > 64000) return;
        const x = cleanVoice(ev.inputBuffer.getChannelData(0),gate); let raw = '';
        for (let i=0;i<x.length;i++) { const q = Math.max(-1,Math.min(1,x[i]))*32767|0; raw += String.fromCharCode(q&255,(q>>8)&255); }
        this.send({e:'voice',pcm:btoa(raw)});
      };
      this.source.connect(filter);filter.connect(node); node.connect(ctx.destination); this.refresh();
    } catch { if (epoch === this.epoch) { this.stop(); this.line('麦克风未开启，请检查浏览器权限或输入设备。'); } }
  }
  stop() {
    this.epoch++; this.waiting = false;
    this.stream?.getTracks().forEach(t=>t.stop()); this.stream = null;
    if (this.node) { this.node.onaudioprocess = null; this.node.disconnect(); this.node = null; }
    this.filter?.disconnect();this.filter=null;
    this.source?.disconnect(); this.source = null; this.refresh();
  }
  dispose() {
    if (this.done) return; this.done = true; this.stop(); this.close(false);
    for (const u of this.unsub) u(); window.removeEventListener('keydown',this.key,true);
    this.ctx?.close().catch(()=>{}); this.root.remove();
  }
}
