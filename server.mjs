#!/usr/bin/env node
// 现代战线 · 局域网联机服务器
// 用法：node server.mjs [端口]   （默认 8080）
// 零依赖：静态资源服务 + 房间制 WebSocket 中继（自实现协议帧）
// 局域网玩家用浏览器打开 http://<本机局域网IP>:<端口> 即可加入房间。

import http from 'node:http';
import dgram from 'node:dgram';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { pingTeams, allowPing } from './js/radarTeams.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const requestedPort = Number(process.argv[2] || process.env.PORT || 8080);
const PORT = Number.isInteger(requestedPort) && requestedPort >= 0 && requestedPort <= 65535 ? requestedPort : 8080;
const MAX_MSG = 256 * 1024;

const MIME = {
  '.ogg': 'audio/ogg',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2',
};

// ---------------- WebSocket 帧编解码 ----------------
// RFC 6455 §1.3 的魔法字符串（校验用样例 key dGhlIHNhbXBsZSBub25jZQ== → s3pPLMBiTxaQ9kYGzzhZRbK+xOo=）
const WSGUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const encFrame = str => {
  const p = Buffer.from(str), n = p.length;
  let h;
  if (n < 126) { h = Buffer.alloc(2); h[1] = n; }
  else if (n < 65536) { h = Buffer.alloc(4); h[1] = 126; h.writeUInt16BE(n, 2); }
  else { h = Buffer.alloc(10); h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  h[0] = 0x81;
  return Buffer.concat([h, p]);
};

function wsHandshake(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return false; }
  const acc = crypto.createHash('sha1').update(key + WSGUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acc}\r\n\r\n`);
  return true;
}

// 解析 TCP 缓冲区中的帧，逐条回调文本消息；返回剩余未处理字节
function wsParse(buf, onText, onClose) {
  let off = 0;
  while (off + 2 <= buf.length) {
    const b0 = buf[off], b1 = buf[off + 1];
    const opcode = b0 & 0x0f, masked = b1 & 0x80;
    let len = b1 & 0x7f, need = 2;
    if (len === 126) { if (off + 4 > buf.length) break; len = buf.readUInt16BE(off + 2); need = 4; }
    else if (len === 127) { if (off + 10 > buf.length) break; len = Number(buf.readBigUInt64BE(off + 2)); need = 10; }
    if (len > MAX_MSG) { onClose && onClose(); return -1; }
    const maskOff = off + need;
    const total = need + (masked ? 4 : 0) + len;
    if (off + total > buf.length) break;
    let payload = buf.subarray(maskOff + (masked ? 4 : 0), off + total);
    if (masked) {
      const mask = buf.subarray(maskOff, maskOff + 4);
      const out = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) out[i] = payload[i] ^ mask[i & 3];
      payload = out;
    }
    off += total;
    if (opcode === 1) { const s = payload.length ? payload.toString('utf8') : ''; try { onText(s); } catch (e) { console.error(e); } }
    else if (opcode === 8) { onClose && onClose(); return -1; }
    // 0=continued 2=binary 9=ping 10=pong：小负载下浏览器总是单帧文本，忽略其余
  }
  return off;
}

// ---------------- 版本指纹（局域网热更新） ----------------
// 客户端每隔几秒问一次 /version；文件一变，服务器就把新 build 广播给所有连接，
// 旧页面收到后整页重载，于是所有人在同一时间跑同一份代码。
const BUILD_FILES = ['index.html', 'style.css'];
let buildId = null, buildAt = 0;

function computeBuild() {
  const files = [];
  try {
    for (const f of fs.readdirSync(path.join(ROOT, 'js'))) if (f.endsWith('.js')) files.push(path.join(ROOT, 'js', f));
  } catch { }
  for (const f of BUILD_FILES) files.push(path.join(ROOT, f));
  files.sort();
  const h = crypto.createHash('sha1');
  for (const f of files) {
    try { h.update(path.relative(ROOT,f)); h.update(fs.readFileSync(f)); } catch { }
  }
  return h.digest('hex').slice(0, 12);
}
function getBuild() {
  const now = Date.now();
  // 每秒最多扫一次目录：静态请求很频繁，但版本变化不可能比这更快
  if (!buildId || now - buildAt > 900) {
    buildAt = now;
    const b = computeBuild();
    if (buildId && b !== buildId) {
      buildId = b;
      for (const s of sess.keys()) send(s, { t: 'build', b });
      console.log(`[版本] 检测到文件更新，已通知 ${sess.size} 个在线客户端重载`);
    } else buildId = b;
  }
  return buildId;
}

// ---------------- 房间与会话 ----------------
let nextCid = 1;
const rooms = new Map();      // id -> {id, name, ss:[socket...], cfg, playing}
const sess = new Map();       // socket -> {cid, name, room, host}
const uid = () => crypto.randomBytes(3).toString('hex');

function send(socket, obj) {
  if (!socket || socket.destroyed || !socket.writable) return;
  try { socket.write(encFrame(JSON.stringify(obj))); } catch { }
}
function roomOf(socket) { return sess.get(socket)?.room; }

function broadcastLobby(room) {
  if (!room) return;
  const players = room.ss.map(s => { const x = sess.get(s) || {}; return { c: x.cid, n: x.name, h: !!x.host }; });
  const msg = { t: 'lobby', id: room.id, name: room.name, players, playing: room.playing, cfg: room.cfg };
  for (const s of room.ss) send(s, msg);
}
function removeSocket(socket) {
  const x = sess.get(socket);
  if (!x) return;
  const room = x.room;
  sess.delete(socket);
  if (room) {
    const i = room.ss.indexOf(socket);
    if (i >= 0) room.ss.splice(i, 1);
    if (x.host && room.ss.length) {
      const n = room.ss[0];
      const ns = sess.get(n);
      if (ns) { ns.host = true; send(n, { t: 'host' }); }
    }
    if (!room.ss.length) rooms.delete(room.id);
    else broadcastLobby(room);
  }
}
function listRooms() {
  const list = [];
  for (const r of rooms.values()) list.push({ id: r.id, name: r.name, n: r.ss.length, playing: r.playing, cfg: r.cfg });
  return list;
}

// ---------------- 消息处理 ----------------
function onMsg(socket, text) {
  let m;
  try { m = JSON.parse(text); } catch { return; }
  const x = sess.get(socket);
  if (!x) return;
  switch (m.t) {
    case 'name': x.name = String(m.n || '').slice(0, 10) || '指挥官'; if (x.room) broadcastLobby(x.room); break;
    case 'rooms': send(socket, { t: 'rooms', list: listRooms() }); break;
    case 'create': {
      if (x.room) break;
      const id = uid(), r = { id, name: String(m.name || '无名房间').slice(0, 16), ss: [socket], cfg: m.cfg || null, playing: false };
      rooms.set(id, r);
      x.room = r; x.host = true;
      broadcastLobby(r);
      break;
    }
    case 'join': {
      if (x.room) break;
      const r = rooms.get(m.id);
      if (!r) { send(socket, { t: 'err', msg: '房间不存在或已解散' }); break; }
      if (r.playing) { send(socket, { t: 'err', msg: '该房间对局已开始，请等这一局结束' }); break; }
      if (r.ss.length >= 16) { send(socket, { t: 'err', msg: '房间已满（最多 16 人）' }); break; }
      r.ss.push(socket); x.room = r; x.host = false;
      broadcastLobby(r);
      break;
    }
    case 'leave': {
      const r = x.room; if (!r) break;
      const i = r.ss.indexOf(socket); if (i >= 0) r.ss.splice(i, 1);
      x.room = null;
      if (x.host && r.ss.length) { const ns = sess.get(r.ss[0]); if (ns) { ns.host = true; send(r.ss[0], { t: 'host' }); } }
      if (!r.ss.length) rooms.delete(r.id); else broadcastLobby(r);
      break;
    }
    case 'chooseTeam': {
      const r=roomOf(socket),i=m.index;
      if(!r||r.playing||r.cfg?.mode!=='tdm'||!Number.isInteger(i)||i<0||i>=(r.cfg.squads?.length||2))break;
      const c=x.host?m.c:x.cid;
      if(!r.ss.some(s=>sess.get(s)?.cid===c))break;
      r.cfg.picks={...r.cfg.picks,[c]:i};broadcastLobby(r);break;
    }
    case 'cfg': {
      const r = roomOf(socket); if (!r || !x.host) break;
      r.cfg = m.cfg || null;
      broadcastLobby(r);
      break;
    }
    case 'playing': {
      const r = roomOf(socket); if (!r || !x.host) break;
      r.playing = !!m.v;
      if (!r.playing) r.pingTeams = null;
      broadcastLobby(r);
      break;
    }
    case 'start': {
      const r = roomOf(socket); if (!r || !x.host) break;
      r.playing = true;
      r.pingTeams = pingTeams(m.cfg);
      for (const s of r.ss) if (s !== socket) send(s, { t: 'start', cfg: m.cfg });
      broadcastLobby(r);
      break;
    }
    case 'bc':
    case 'dm': {
      const r = roomOf(socket); if (!r) break;
      const out = { t: 'bc', c: x.cid, m: m.m };
      for (const s of r.ss) {
        if (m.t === 'bc' && s === socket) continue;
        if (m.t === 'dm' && sess.get(s)?.cid !== m.cid) continue;
        if (m.m?.e === 'ping' && !allowPing(r.pingTeams, x.cid, sess.get(s)?.cid, m.m)) continue;
        send(s, out);
      }
      break;
    }
  }
}

// ---------------- 服务器 ----------------
// Only the foreground launcher page can renew the short-lived OEM overlay filter.
let quietWorker=null,quietTimer,quietStatus='off';
function quietLease(enabled){
  clearTimeout(quietTimer);
  if(!enabled){quietWorker?.stdin.end();quietWorker=null;return;}
  if(!quietWorker){
    const exe=path.join(process.env.SystemRoot||'C:/Windows','System32/WindowsPowerShell/v1.0/powershell.exe');
    const child=spawn(exe,['-NoProfile','-NonInteractive','-ExecutionPolicy','RemoteSigned','-File',path.join(ROOT,'quiet.ps1')],
      {windowsHide:true,stdio:['pipe','pipe','ignore']});
    quietWorker=child;quietStatus='starting';
    child.stdout.on('data',buf=>{if(child===quietWorker)quietStatus=String(buf).includes('listening')?'listening':'polling';});
    const clear=()=>{if(child===quietWorker){quietWorker=null;quietStatus='unavailable';}};
    child.on('error',clear);child.on('close',clear);child.stdin.on('error',clear);
  }
  quietTimer=setTimeout(()=>quietLease(false),5200);quietTimer.unref();
}
// Private player data is never served by the static or LAN paths.
const saveKeys=['mf_profile','mf_settings','mf_netname','mf_netaddress','mf_range_best'];
const saveDir=process.env.MF_SAVE_DIR || path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.local','share'),'Modern-Frontline','Saves');
const saveFile=path.join(saveDir,'player.json');
function checkedSave(data){
  if(!data||Array.isArray(data)||typeof data!=='object')throw Error('bad save');
  for(const [k,v] of Object.entries(data)){
    if(!saveKeys.includes(k)||typeof v!=='string')throw Error('bad key');
    if(k==='mf_settings'||k==='mf_profile'){
      const obj=JSON.parse(v);
      if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('bad data');
    }
  }
  return data;
}
async function localSave(req,res){
  const host=req.headers.host,port=server.address().port;
  res.setHeader('Cache-Control','no-store');
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||
     ![`localhost:${port}`,`127.0.0.1:${port}`].includes(host)||req.headers.origin!==`http://${host}`||
     req.method!=='POST'||req.headers['x-mf-save']!=='1'){res.writeHead(403).end();return;}
  if(!process.env.MF_SAVE_DIR&&process.env.MF_OPEN_BROWSER!=='1'){res.writeHead(204).end();return;}
  try{
    let body='';req.setEncoding('utf8');
    for await(const piece of req){body+=piece;if(body.length>524288)throw Error('too large');}
    const request=JSON.parse(body);
    const exists=fs.existsSync(saveFile);
    const prior=exists?JSON.parse(fs.readFileSync(saveFile,'utf8')):{version:1,revision:0,data:{}};
    if(prior.version!==1||!Number.isSafeInteger(prior.revision))throw Error('bad revision');
    checkedSave(prior.data);
    let next=prior;
    if(request.action==='write'){
      if(request.revision!==prior.revision){res.writeHead(409).end();return;}
      next={version:1,revision:prior.revision+1,data:checkedSave(request.data)};
      fs.mkdirSync(saveDir,{recursive:true});
      const tmp=saveFile+'.'+process.pid+'.tmp';
      fs.writeFileSync(tmp,JSON.stringify(next,null,2),'utf8');
      if(exists)fs.copyFileSync(saveFile,saveFile+'.bak');
      fs.renameSync(tmp,saveFile);
    }else if(request.action!=='read')throw Error('bad request');
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(next));
  }catch{res.writeHead(500).end();}
}
const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0].split('#')[0];
  if(url==='/local/lan'){
    const host=req.headers.host,port=server.address().port;
    if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||
       ![`localhost:${port}`,`127.0.0.1:${port}`].includes(host)||req.headers.origin!==`http://${host}`||req.method!=='POST'||req.headers['x-mf-lan']!=='1')return res.writeHead(403).end();
    const list=[{host:'127.0.0.1',port,rooms:rooms.size},...[...nearby.values()].filter(x=>Date.now()-x.seen<5200)];
    return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(list));
  }
  const localAudio=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  if(url==='/local/appearance.js'){
    const host=req.headers.host;
    if(!localAudio||![`localhost:${server.address().port}`,`127.0.0.1:${server.address().port}`].includes(host)||req.headers.origin!==`http://${host}`||req.headers['sec-fetch-site']!=='same-origin')return res.writeHead(403).end();
    res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'});
    return fs.readFile(path.join(ROOT,'personal.mjs'),(err,data)=>res.end(err?'export const rows=[];':data));
  }
  if(url==='/local/samples' && localAudio){
    const dir=path.join(ROOT,'sfx','cs2');
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    fs.readdir(dir,(_,names)=>res.end(JSON.stringify((names||[]).filter(n=>/^[a-z0-9_]+\.ogg$/.test(n)).map(n=>n.slice(0,-4)))));
    return;
  }
  if(url==='/local/save')return localSave(req,res);
  if(url==='/local/quiet'){
    const port=server.address().port,host=req.headers.host,flag=req.headers['x-mf-quiet'];
    if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||
       ![`localhost:${port}`,`127.0.0.1:${port}`].includes(host)||req.headers.origin!==`http://${host}`||
       req.method!=='POST'||!['on','off'].includes(flag)){res.writeHead(403).end();return;}
    if(process.platform==='win32'&&process.env.MF_OPEN_BROWSER==='1'){
      quietLease(flag==='on');res.setHeader('X-MF-OSD',flag==='on'?quietStatus:'off');
    }
    res.writeHead(204).end();return;
  }
  if (url === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  if (url === '/version') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ b: getBuild(), version: JSON.parse(fs.readFileSync(path.join(ROOT,'package.json'),'utf8')).version, t: Date.now() }));
    return;
  }
  let p;
  try { p = url === '/' ? 'index.html' : decodeURIComponent(url.slice(1)); }
  catch { res.writeHead(400).end(); return; }
  const clip=localAudio && /^sfx\/cs2\/[a-z0-9_]+\.ogg$/.test(p);
  if (!clip && !/^(?:index\.html|style\.css|(?:js|lib)\/[a-z0-9_./-]+\.js)$/i.test(p) || p.split('/').some(s=>!s || s==='.' || s==='..')) {
    res.writeHead(404).end(); return;
  }
  const file = path.join(ROOT, p);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404 Not Found'); return; }
    // 游戏代码必须每次重新取：局域网热更新依赖这一点（浏览器缓存住了旧 JS 就永远更新不了）
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
});

server.on('upgrade', (req, socket) => {
  socket.on('error', () => { });
  if (req.url !== '/ws' || !wsHandshake(req, socket)) { socket.destroy(); return; }
  const x = { cid: nextCid++, name: '指挥官' + nextCid, room: null, host: false, buf: null, seen: Date.now() };
  sess.set(socket, x);
  send(socket, { t: 'ok', c: x.cid, b: getBuild() });
  socket.on('data', chunk => {
    x.seen = Date.now();
    try {
      let data = x.buf && x.buf.length ? Buffer.concat([x.buf, chunk]) : chunk;
      while (true) {
        const left = wsParse(data, s => onMsg(socket, s), () => socket.destroy());
        // -1：收到关闭帧或超长消息。必须先走 removeSocket 把玩家从房间里摘掉，
        // 否则房间会永久保留一个已经断开的 socket（幽灵房间）
        if (left === -1) { removeSocket(socket); try { socket.destroy(); } catch { } return; }
        if (left >= data.length) { x.buf = null; break; }
        if (left > 0) { data = data.slice(left); continue; }
        // left === 0：缓冲区里只有不完整的帧，整段留到下一个 chunk 再解析
        x.buf = data; break;
      }
    } catch (e) { console.error(e); }
  });
  socket.on('close', () => removeSocket(socket));
  socket.on('error', () => removeSocket(socket));
});

// 心跳：每 25 秒发一次 ping；超过 75 秒没有任何上行数据（对端掉线/休眠，
// TCP 半开时不会有 close 事件）就主动回收，避免幽灵玩家一直占着房间
setInterval(() => {
  const now = Date.now();
  for (const [socket, x] of sess) {
    if (now - (x.seen || 0) > 75000) { removeSocket(socket); try { socket.destroy(); } catch { } continue; }
    try { socket.write(Buffer.from([0x89, 0x00])); } catch { }
  }
}, 25000).unref();

// 即使没人刷新页面也持续盯着文件变化，改完就推
setInterval(() => getBuild(), 3000).unref();

const ips = [];
for (const [_, ifs] of Object.entries(os.networkInterfaces()))
  for (const i of ifs || []) if (i.family === 'IPv4' && !i.internal) ips.push(i.address);

// Passive, link-local game announcements. Never dial discovered endpoints from the server.
const nearby=new Map(),instance=crypto.randomUUID();
function advertise(port) {
  const localOnly=process.env.MF_BIND_LOCAL==='1';
  const interfaces=['127.0.0.1',...(localOnly?[]:ips)];
  const group='239.255.77.18', channel=localOnly?47829:47828;
  const udp=dgram.createSocket({type:'udp4',reuseAddr:true});
  let tick;
  udp.on('error',()=>{clearInterval(tick);try{udp.close();}catch{} });
  udp.on('message',(bytes,source)=>{
    if(bytes.length>192 || source.port!==channel || (localOnly && source.address!=='127.0.0.1'))return;
    const msg=bytes.toString().match(/^MF-LAN1 ([a-f0-9-]{36}) (\d{1,5}) (\d{1,4})$/);
    if(!msg || msg[1]===instance || +msg[2]<1 || +msg[2]>65535)return;
    const host=interfaces.includes(source.address)?'127.0.0.1':source.address;
    const key=host+':'+msg[2];
    if(nearby.size<128 || nearby.has(key))nearby.set(key,{host,port:+msg[2],rooms:+msg[3],seen:Date.now()});
  });
  udp.bind(channel,'0.0.0.0',()=>{
    udp.setMulticastTTL(1);udp.setMulticastLoopback(true);
    const active=interfaces.filter(ip=>{try{udp.addMembership(group,ip);return true;}catch{return false;}});
    const beat=()=>{
      for(const [id,item] of nearby)if(Date.now()-item.seen>5200)nearby.delete(id);
      const packet=Buffer.from(`MF-LAN1 ${instance} ${port} ${rooms.size}`);
      for(const ip of active)try{udp.setMulticastInterface(ip);udp.send(packet,channel,group,()=>{});}catch{}
    };
    beat();tick=setInterval(beat,1400);tick.unref();
  });
  udp.unref();server.once('close',()=>{clearInterval(tick);try{udp.close();}catch{}});
}
function printStartup(port, fallback = false) {
console.log('==========================================');
console.log('  现代战线 · 局域网联机服务器已启动');
  if (fallback) console.log('  Port ' + PORT + ' was busy; switched to ' + port + '.');
console.log(`  本机访问：  http://localhost:${port}`);
if(process.env.MF_BIND_LOCAL!=='1')for (const ip of ips) console.log(`  局域网访问： http://${ip}:${port}`);
console.log('  其他玩家可在本机游戏的联机页选择自动发现的服务器或手动填写地址。');
console.log('  停止请在终端按 Ctrl+C。');
console.log('==========================================');
  if (process.env.MF_OPEN_BROWSER === '1' && process.platform === 'win32') {
    const url = `http://localhost:${port}`;
    try {
      const browser = spawn('cmd.exe', ['/d', '/c', 'start', '', url], {
        detached: true, stdio: 'ignore', windowsHide: true,
      });
      browser.on('error', () => console.warn('无法自动打开浏览器，请手动访问 ' + url));
      browser.unref();
    } catch (error) {
      console.error('无法自动打开浏览器，请手动访问 ' + url + '：' + error.message);
    }
  }
}

function listenOnAvailablePort(port) {
  const onListening = () => {
    server.removeListener('error', onError);
    advertise(server.address().port);
    printStartup(server.address().port, port !== PORT);
  };
  const onError = err => {
    server.removeListener('listening', onListening);
    if (['EADDRINUSE','EACCES'].includes(err.code) && port < Math.min(65535,PORT + 20)) {
      listenOnAvailablePort(port + 1);
      return;
    }
    console.error(`Unable to start server on port ${port}: ${err.message}`);
    process.exitCode = 1;
  };
  server.once('listening', onListening);
  server.once('error', onError);
  server.listen(port,process.env.MF_BIND_LOCAL==='1'?'127.0.0.1':'0.0.0.0');
}

listenOnAvailablePort(PORT);
