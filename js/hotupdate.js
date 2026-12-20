// 局域网热更新：客户端定期问服务器「现在是哪一版」，变了就在右上角询问是否更新。
// 这样只要服务器上有一份新代码（一个人更新了游戏），房间里所有还开着旧页面的
// 玩家点「立即更新」才会重载到新代码。
//
// 关闭方式：地址后加 ?noupdate=1（调试/自动化测试用）。自动重载可用 ?autoupdate=1 开启（测试用）。

const POLL_MS = 4000;

export function startHotUpdate(game) {
  if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return null;
  if (/[?&]noupdate=1/.test(location.search) || window.__MF_NO_HOTUPDATE__) return null;

  let base = null;          // 本页面加载时服务器给的 build
  let reloading = false;
  let toastShown = false;
  let lastAsk = 0;
  let timer = 0;

  // 右上角提示条：有新版本时询问是否更新，玩家点了才重载
  const toast = b => {
    let el = document.getElementById('hotUpdate');
    if (!el) {
      el = document.createElement('div');
      el.id = 'hotUpdate';
      el.style.cssText = 'position:fixed;top:18px;right:18px;z-index:99999;display:flex;align-items:center;gap:12px;' +
        'background:rgba(14,18,22,.95);border:1px solid #d4f24a;border-radius:8px;padding:12px 14px;color:#fff;' +
        'font:500 14px/1.5 system-ui,"Microsoft YaHei",sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5)';
      const txt = document.createElement('div');
      const ok = document.createElement('button');
      const no = document.createElement('button');
      txt.style.cssText = 'max-width:260px';
      ok.textContent = '立即更新'; no.textContent = '稍后';
      for (const btn of [ok, no]) btn.style.cssText = 'border:1px solid #d4f24a;background:transparent;color:#fff;border-radius:5px;padding:6px 12px;cursor:pointer;font:600 13px system-ui,sans-serif';
      ok.style.background = '#d4f24a'; ok.style.color = '#111';
      txt.textContent = '服务器上有新版本，是否立即更新？';
      ok.addEventListener('click', () => { base = b; toastShown = false; el.remove(); location.reload(); });
      no.addEventListener('click', () => { toastShown = false; el.remove(); });
      el.append(txt, ok, no);
      document.body.appendChild(el);
    }
  };

  const see = b => {
    if (!b || reloading) return;
    if (!base) { base = b; return; }
    if (b === base) return;
    // 同一个新版本只问一次；选了「稍后」后 15 秒内不再反复弹
    if (/[?&]autoupdate=1/.test(location.search) || window.__MF_AUTO_UPDATE__) { base = b; location.reload(); return; }
    if (toastShown || Date.now() - lastAsk < 15000) return;
    toastShown = true; lastAsk = Date.now();
    toast(b);
  };

  const check = async () => {
    if (reloading) return;
    try {
      const r = await fetch('/version?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      see(j && j.b);
    } catch { /* 服务器没启动/不是 node server.mjs：不打扰玩家 */ }
  };

  // 联机时还能顺带收到服务器主动广播的版本变化，反应更快
  if (game.net) game.net.on('build', b => { if (!game.net.address) see(b); });

  check();
  timer = setInterval(check, POLL_MS);
  const stop = () => { clearInterval(timer); timer = 0; };
  window.addEventListener('beforeunload', stop);

  return { check, stop, get base() { return base; }, get reloading() { return reloading; } };
}
