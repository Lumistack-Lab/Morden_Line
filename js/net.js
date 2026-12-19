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
    if (old && old.readyState < 2) { old.onclose = null; try { old.close(); } catch { } }
    this.state = 'off'; this.ws = null; this.room = null; this.cid = 0; this.pend = null;
    this.address = raw;
    if (raw) store.setItem('mf_netaddress', raw);
    else store.removeItem('mf_netaddress');
  }
  normalizeAddress(value) {
    let raw = String(value || '').trim();
    if (!raw) return '';
    if (/^\d+$/.test(raw)) {
      if (+raw < 1 || +raw > 65535) throw new Error('端口需要在 1–65535 之间');
      raw = location.hostname + ':' + raw;
    }
    if (!/^wss?:\/\//i.test(raw)) raw = (location.protocol === 'https:' ? 'wss://' : 'ws://') + raw;
    let u;
    try { u = new URL(raw); } catch { throw new Error('地址格式无效，请输入域名或 host:port'); }
    if (!['ws:', 'wss:'].includes(u.protocol) || !u.host || u.port === '0' || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw new Error('请输入 host:port、ws://host:port 或 wss://host:port');
    return /^wss?:\/\//i.test(String(value || '').trim()) ? (u.protocol === 'wss:' ? 'wss://' : 'ws://') + u.host : u.host;
  }
  connect() {
    if (this.state === 'on') return Promise.resolve();
    if (this.pend && this.pend.ws && this.pend.ws.readyState === 0) return this.pend.p;
    const host = this.address ? this.address.replace(/^wss?:\/\//i, '') : location.host;
    const scheme = this.address.startsWith('wss://') ? 'wss://' : this.address.startsWith('ws://') ? 'ws://' : location.protocol === 'https:' ? 'wss://' : 'ws://';
    const self = this;
    let ws;
    const p = new Promise((res, rej) => {
      const url = scheme + host + '/ws';
      try { ws = new WebSocket(url); } catch { rej(new Error('无法创建连接')); return; }
      let done = false;
      const fail = err => {
        if (done) return;
        done = true;
        if (self.pend?.ws === ws) { self.pend = null; self.state = 'off'; }
        try { ws.close(); } catch { }
        rej(new Error(err));
      };
      ws.onopen = () => {
        if (done) return;
        if (self.pend?.ws !== ws) return fail('连接已取消');
        done = true; self.pend = null; self.ws = ws; self.state = 'on'; self.error = null;
        self.send({ t: 'name', n: self.name });
        res();
      };
      ws.onerror = () => fail('无法连接房间服务器');
      ws.onclose = () => {
        if (!done) return fail('连接已关闭');
        if (self.ws !== ws) return;
        self.state = 'off'; self.ws = null; self.room = null; self.cid = 0;
        self.emit('closed', {});
      };
      ws.onmessage = e => {
        if (self.ws !== ws) return;
        let m; try { m = JSON.parse(e.data); } catch { return; }
        self.recv(m);
      };
      setTimeout(() => fail('连接超时，请检查地址和隧道'), 8000);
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
