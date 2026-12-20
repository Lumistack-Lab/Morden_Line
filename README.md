# Morden Line · Modern Frontline 1.5.1

**1.5.1** · 霓虹都市：世界坐标噪声积水、随移动倾斜的雨线和落地水花。

**1.5.0** · 寒霜炼厂新增积雪、冰锥、管线和烟囱蒸汽；边狱小镇新增釉砖、染坊街饰、陶器和浴场铜肋。场景装饰随画质切换。修复边境机场路面、霓虹路口和战役草地的重叠面。战役与占领入口增加体验提示。

[English](README.en.md) | 简体中文

一款运行在现代 Chromium 浏览器中的第一人称射击游戏，使用 Three.js 构建。贴图、枪械与士兵模型、地图、粒子效果和 Web Audio 音效均在运行时程序化生成，不依赖外部美术或音频素材。

仓库名为 **Morden Line**，游戏在中文界面显示“现代战线”，英文界面显示“Modern Frontline”。项目基于 **OPUS 5.5-COD 单机版快照**演进：保留七阶段战役与核心多人玩法，重做了武器库、装备、投掷物、AI、地图和渲染管线，并加入局域网联机、射击训练场、自定义键位与热更新。

> 更新日志写在各版本 Git Tag 的说明中；历史版本、对应源码与更新日志见 [Tags](https://github.com/Lumistack-Lab/Morden_Line/tags)。

## 特点

- **浏览器即玩**：无需桌面客户端，推荐最新 Chrome / Edge 并启用独立显卡。
- **中英文界面**：界面支持中文与 English，可在“设置 → 语言”中切换，首次启动跟随浏览器语言。
- **单人内容**：七阶段夜间渗透战役（潜行、检查点、三档难度、队友协同与最佳时间）、独立射击训练场。
- **多人内容**：团队死斗、占领、自由混战；AI 数量与对局时长可自由填写。
- **枪匠系统**：9 类 108 款武器、200 件配件（依槽位与互斥规则装配）、7 种迷彩、5 种刀型 × 6 种纹样；支持试装对照、重量与互斥约束。
- **战术系统**：头盔与防弹衣、15 个 Perk、8 种连杀奖励、致命与战术装备、双层部署、夜视与热成像、自定义键位。
- **地图与破坏**：边狱小镇、寒霜炼厂、霓虹都市、集装箱、边境机场五张多人地图；车辆、油桶与储油罐可逐步破坏并连锁引爆。
- **局域网联机**：零依赖 Node.js 房间服务器，最多 16 名真人，支持聊天、语音、房主迁移与版本热更新提示。
- **画质档位**：四档：清晰（核显，平涂合批、精简小件、无动态阴影）、均衡（漫反射纹理和近景阴影）、高（物理材质、接触阴影和光束）、极致（额外实体街区、最高 8192 宽全景、微表面纹理和霓虹湿地屏幕空间射线反射，非硬件光追）。全档抗锯齿。优先保持渲染比例 100%，先换档再降分辨率。纹理生成尺寸在重新启动后生效。

## 快速开始

游戏模块必须由 HTTP 服务提供，不能直接双击 `index.html`。

Windows x64 玩家请优先使用完整便携 ZIP 或 MSI，内置运行时，不需要 npm。详见 [启动说明](START.txt)。以下为源码启动方式。

Windows 用户双击 `launch.cmd`：缺少 Node.js 18+ 时会提示并自动下载官方 LTS 运行时到 `runtime/node/`，随后启动服务器并打开浏览器。游玩期间保持命令窗口运行。

也可手动运行（`server.mjs` 只使用 Node.js 内置模块，无需先执行 `npm install`）：

```bash
node server.mjs        # 默认 http://localhost:8080
node server.mjs 8888   # 指定端口
npm start
```

界面语言首次启动时跟随浏览器语言，可在“设置 → 语言”中切换中文 / English。

### 局域网联机

1. 房主在仓库根目录运行 `node server.mjs`，终端会列出本机与局域网访问地址。
2. 其他玩家在同一局域网内打开 `http://<主机IP>:端口`，或在游戏内填写地址。
3. 进入“局域网 / 跨局域网联机”，一人创建房间，其他人加入，等待房主开始。

最多 16 名真人；多人 AI 只由房主在自由混战模式下模拟。麦克风在 `localhost` 或 HTTPS 页面可用，普通局域网 HTTP 页面不会申请权限。跨公网联机需自行通过 TCP 隧道或反向代理转发实际游戏端口，并建议使用 HTTPS 与 `wss://`。

## 默认操作

可在“设置 → 自定义键位”中重绑定或解绑。训练场、单机人机或战役存活时按 `/` 打开本地演练指令（创造、旁观、飞行、无敌、召唤、补给等），输入 `/help` 查看全部命令。

| 操作 | 按键 |
| --- | --- |
| 移动 / 冲刺 | WASD / 左 Shift |
| 跳跃、翻窗、离开梯子或滑索 | 空格 |
| 蹲伏 / 滑铲 | Caps Lock |
| 卧倒 / 起身 | Z |
| 开火 / 瞄准 | 鼠标左键 / 鼠标右键 |
| 换弹 / 切换武器 | R / 鼠标滚轮 |
| 瞄具档位 / 枪灯 / 专属套件 | B / L / T |
| 近战 / 装备刀具 / 切换投掷物 | V 或鼠标侧键 1 / 3 / 7 |
| 致命装备 / 战术装备 | E / Q |
| 战略轮盘 / 快捷支援 | G / 6、4、5 |
| 互动、拾取、补给、攀梯与滑索 | F |
| 标记地点 / 战术地图 / 记分板 | 鼠标中键 / M / Tab |
| 夜视仪（战役、霓虹都市） | N |
| 切换第一 / 第三人称视角 | P |
| 阵亡后更换配装 | C |
| 联机文字与语音管理 | Enter |

投掷物取出后，左键高抛、右键低抛、双键力投。

## 项目结构

```text
index.html / style.css         页面骨架、HUD 与界面样式
server.mjs                     静态资源、房间中继、心跳与版本探测
lib/                           本地 Three.js r169 与 addons
js/main.js                     渲染管线、主循环与全局状态
js/menu.js / hud.js            菜单、设置、战术地图与 HUD
js/armory.js / data.js         武器、配件、Perk、装备、奖励与模式数据
js/workbench.js / parts*.js    枪匠工作台、配件与专属套件
js/weapons.js / gunmodel.js    武器状态机、投掷、弹道与程序化枪模
js/player.js / soldier.js / ai.js
                               玩家/AI 运动、模型、感知、寻路与难度行为
js/combat.js / effects.js      伤害、爆炸、投掷物理、粒子与天气
js/world.js / maps.js / mapKit.js
                               场景、碰撞、导航网格、地图与通用设施
js/training.js                 射击训练场
js/net.js / netmatch.js / netplayer.js / comms.js
                               房间连接、同步、远端玩家、聊天与语音
js/quality.js / lightField.js / materials.js
                               画质档位、世界光场、材质与后处理
js/audio.js                    程序化 Web Audio 音效与环境循环
tests/                         规则、模型、浏览器 UI 与双客户端联机检查
```

Git 源码仓库不提交 Node.js 二进制、`runtime/` 或 `node_modules/`。

## Windows 成品与打包

**安装包**：安装 MSI 后从开始菜单打开 Modern Frontline。**便携版**：将 ZIP 全部解压，再双击 `launch.cmd`。两者自带运行环境，无需在线安装 Node.js 或执行 `npm install`。游戏在浏览器中打开，游玩时保持命令窗口运行。升级时使用原浏览器、原主机名和端口，关闭旧服务后再启动新版，避免切换到空白的站点存储。

源码与 Pages 不提交运行时。制作离线包时，在 `runtime/node/` 放入同一官方 Windows x64 发行版的 `node.exe` 与 `LICENSE`，使用 Python 3.11+、WiX 5 CLI 及兼容的 .NET 运行时，在项目根目录运行：

```bash
python packaging/windows.py --wix "<wix.dll 路径>" --scratch "<临时目录>" --out "<空输出目录>"
```

脚本验证 MSI 内置 CAB、便携版文件与源码逐项一致后才输出，且不覆盖同名版本。离线包应放在 GitHub Release 附件中，而不是提交进源码。`launch.cmd` 缺少运行环境时会下载 Node.js 官方 LTS Windows x64 并校验 SHA-256，内容保存在本机 `runtime/node/`。

## 验证与限制

- **本地验证**：Node 22+ 运行 `npm ci`、`npm test`；`npm run test:ui` 用隔离浏览器验证操作；`npm run test:rooms` 启动仅回环监听的双端联机检查；`npm run test:art` 检查日间阴影与雨夜反射。Windows 默认使用 Edge，其他系统需先安装 Playwright Chromium。
- 画面、输入锁定、声音、局域网多端同步和 16 人压力场景仍建议在目标浏览器与显卡上人工回归。
- 联机面向可信局域网：客户端对自己的位置和血量具有权威，服务器不校验游戏行为，也没有账号、反作弊、房间密码、TLS 或持久化战绩；不要把裸 `server.mjs` 直接作为公网竞技服务。
- 语音把 16 kHz PCM 原始帧经 WebSocket 转发，仅在 `wss://` 时具备链路加密。
- 设置、配装和成绩保存在当前站点来源的浏览器本地存储，清理站点数据或更换域名会丢失。
- 光照使用 WebGL 深度缓冲与屏幕空间采样，不是硬件光线追踪。

## 许可与致谢

- 项目代码采用 MIT 许可证，全文见根目录 `LICENSE`；`package.json` 同步声明 `MIT`。
- 本地 Three.js r169 为第三方组件，许可文本见 `lib/Three-LICENSE.txt`；若随包发布 Node.js 二进制，还需附带对应的 Node.js 许可文本。
- 项目基于 OPUS 5.5-COD 原始快照演进，快照原有内容的权利归原作者所有；MIT 许可覆盖本项目新增与修改的部分。
- 致谢：Three.js、Node.js，以及提供基础战役、多人玩法、武器框架和程序化美术方向的 OPUS 5.5-COD 原始快照。
- 原始快照 README 记录的实机视频：[Bilibili BV1poaP6YEKy](https://www.bilibili.com/video/BV1poaP6YEKy)。
