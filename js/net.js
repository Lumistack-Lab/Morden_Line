import {store} from './storage.js';
// 局域网联机：连接、房间、消息总线
// 协议（与 server.mjs 对应）：
//   C→S {t:'name'|'rooms'|'create'|'join'|'leave'|'cfg'|'playing'|'start'|'bc'|'dm'}
//   S→C {t:'ok'|'rooms'|'err'|'lobby'|'host'|'start'|'bc'}   bc: 广播/定向中继的消息体在 m 里
export class Net {
  constructor(game) {
    this.game = game;
    this.state = 'off';        // off / connecting / on
    this.cid = 0;
    this.name = store.getItem('mf_netname') || '';
    this.address = store.getItem('mf_netaddress') || ''; // 空值表示当前页面所在服务器
    this.room = null;          // {id, name, players:[{c,n,h}], playing, cfg}
    this.error = null;
    this.handlers = new Map(); // kind -> Set<fn>
  }

  on(kind, fn) {
    if (!this.handlers.has(kind)) this.handlers.set(kind, new Set());
    this.handlers.get(kind).add(fn);
    return () => this.handlers.get(kind)?.delete(fn);
  }
  emit(kind, msg) {
    const set = this.handlers.get(kind);
    if (set) for (const fn of [...set]) { try { fn(msg); } catch (e) { console.error(e); } }
  }

  // 远程输入域名或 host:port 后，客户端改连该主机的 WebSocket。
  setAddress(value) {
    const raw = this.normalizeAddress(value);
    const old = this.ws || this.pend?.ws;
    this.isHost=false;this.build=null;
    if (old && old.readyState < 2) { if (old===this.ws) old.onclose = null; try { old.close(); } catch { } }
    this.state = 'off'; this.ws = null; this.room = null; this.cid = 0; this.pend = null;
    this.address = raw;
    if(!raw)store.removeItem('mf_netaddress');
  }
  normalizeAddress(value) {
    let raw=String(value??'').trim().replace(/：/g,':').replace(/\s*:\s*(?=\d+\/?$)/,':');
    if(/^(?:tcp|ws):\/\//i.test(raw)&&location.protocol==='https:')throw new Error('普通 TCP 请从本地启动版加入，HTTPS 页面需要 wss://');
    if(/:(?:\/(?!\/)|$)/.test(raw)||/[?#@\\]/.test(raw))throw new Error('请检查主机地址及端口，不要包含参数或账号');
    if (!raw) return '';
    if (/^\d+$/.test(raw)) {
      if (+raw<1 || +raw>65535) throw new Error('端口需要在 1–65535 之间');
      if (!this.address) throw new Error('首次连接请填完整的域名或 IP 和端口，不能只填公网端口');
      const base=new URL(this.socketURL());
      raw=base.protocol+'//'+base.hostname+':'+raw;
    }
    // Pasted web links describe an address, not the FRP transport. Only wss:// opts into TLS on HTTP.
    raw=raw.replace(/^(?:https?|tcp):\/\//i,'');
    const explicit=/^(?:wss?):\/\//i.test(raw);
    if (!explicit) raw=(location.protocol==='https:'?'wss://':'ws://')+raw;
    let u;
    try { u=new URL(raw); } catch { throw new Error('请输入域名或 IP 和有效端口'); }
    if (!['http:','https:','ws:','wss:'].includes(u.protocol) || !u.host || u.port==='0' || u.username || u.password || !['/','/ws','/index.html'].includes(u.pathname) || u.search || u.hash)
      throw new Error('请填写房主地址，例如 host:端口 或 http://host:端口，不要附带参数');
    const scheme=['https:','wss:'].includes(u.protocol)?'wss://':'ws://';
    if (location.protocol==='https:' && scheme==='ws://') throw new Error('HTTPS 页面需要 WSS；普通 FRP TCP 请从本机启动版连接');
    return explicit?scheme+u.host:u.host;
  }
  socketURL() {
    const endpoint=this.address||location.host;
    return (/^wss?:\/\//i.test(endpoint)?endpoint:(location.protocol==='https:'?'wss://':'ws://')+endpoint)+'/ws';
  }
  connect() {
    if (this.state === 'on') return Promise.resolve();
    if (this.pend && this.pend.ws && this.pend.ws.readyState < 2) return this.pend.p;
    const url=this.socketURL();
    const self = this;this.state='connecting';
    let ws;
    const p = new Promise((res, rej) => {
      let timer;
      try { ws = new WebSocket(url); } catch { self.state='off';rej(new Error('浏览器拒绝了此端口或协议，请检查地址及 HTTPS 限制'));return; }
      let done = false,opened=false;
      ws.onopen=()=>{opened=true;};
      const fail = err => {
        if (done) return;
        done = true; clearTimeout(timer);
        if (self.pend?.ws === ws) { self.pend = null; self.state = 'off'; }
        try { ws.close(); } catch { }
        rej(new Error(err));
      };
      // TCP/WS open alone is not a game lobby. Wait for the relay's welcome packet.
      ws.onerror = () => fail((url.startsWith('wss:')?'加密连接失败，请确认目标有有效 TLS 证书和 /ws 转发':'TCP 连接失败，请确认填写的是公网游戏端口而非 FRP 控制端口')+' · '+url);
      ws.onclose = () => {
        if (!done) return fail(opened?'已连通但未收到游戏握手，检查两端版本与转发目标':'未建立连接，请检查主机游戏端口和隧道');
        if (self.ws !== ws) return;
        self.state = 'off'; self.ws = null; self.room = null; self.cid = 0;
        self.emit('closed', {});
      };
      ws.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (!done) {
          if (self.pend?.ws!==ws) return fail('连接已取消');
          if (m?.t!=='ok'||!Number.isInteger(m.c)) return fail('目标不是兼容的游戏服务器');
          done=true;clearTimeout(timer);self.pend=null;self.ws=ws;self.state='on';self.error=null;
          if(self.address)store.setItem('mf_netaddress',self.address);
          self.send({t:'name',n:self.name});res();
        }
        if (self.ws!==ws) return;
        self.recv(m);
      };
      timer=setTimeout(() => fail('未收到游戏服务器响应，请检查 FRP 转发端口与协议'), 12000);
    });
    if (ws) this.pend = { ws, p };
    return p;
  }
  send(obj) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }
  setName(n) {
    this.name = String(n).slice(0, 10);
    store.setItem('mf_netname', this.name);
    this.send({ t: 'name', n: this.name });
    if (this.room) this.room.players.forEach(p => { if (p.c === this.cid) p.n = this.name; });
  }
  refresh() { this.send({ t: 'rooms' }); }
  create(name, cfg) { this.send({ t: 'create', name, cfg }); }
  join(id) { this.send({ t: 'join', id }); }
  leave() { this.room = null; this.send({ t: 'leave' }); }
  setCfg(cfg) { this.send({ t: 'cfg', cfg }); }
  start(cfg) { this.send({ t: 'start', cfg }); }
  setPlaying(v) { this.send({ t: 'playing', v }); }
  // 游戏内广播 / 定向
  bc(m) { this.send({ t: 'bc', m }); }
  dm(cid, m) { this.send({ t: 'dm', cid, m }); }

  recv(m) {
    switch (m.t) {
      case 'ok': this.cid = m.c; if (m.b) this.emit('build', m.b); this.build = m.b || null; break;
      case 'build': this.build = m.b; this.emit('build', m.b); break;
      case 'rooms': this.emit('rooms', m.list); break;
      case 'err': this.emit('err', m.msg); break;
      case 'lobby': {
        this.room = { id: m.id, name: m.name, players: m.players, playing: m.playing, cfg: m.cfg };
        this.isHost = !!m.players.find(p => p.c === this.cid)?.h;
        this.emit('lobby', this.room);
        break;
      }
      case 'host': this.isHost = true; if (this.room) this.emit('lobby', this.room); break;
      case 'start': this.emit('start', m.cfg); break;
      case 'bc': this.emit(m.m?.e, { ...m.m, s: m.c }); break;
      case 'closed': break;
    }
  }

  dispose() {
    try { this.ws && this.ws.close(); } catch { }
    this.state = 'off'; this.ws = null; this.room = null;
  }
}
