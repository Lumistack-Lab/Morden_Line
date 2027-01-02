# Morden Line · Modern Frontline 3.0.8

[English](README.en.md) | 简体中文

一款运行在 Windows 独立窗口或现代 Chromium 浏览器中的第一人称射击游戏，使用 Three.js 构建。贴图、枪械与士兵模型、地图、粒子效果在运行时程序化生成，音频结合采样与 Web Audio 合成。

仓库名为 **Morden Line**，游戏在中文界面显示“现代战线”，英文界面显示“Modern Frontline”。项目基于 **OPUS 5.5-COD 单机版快照**演进：保留七阶段战役与核心多人玩法，重做了武器库、装备、投掷物、AI、地图和渲染管线，并加入局域网联机、射击训练场、自定义键位与热更新。

> 更新日志写在各版本 Git Tag 的说明中；历史版本、对应源码与更新日志见 [Tags](https://github.com/Lumistack-Lab/Morden_Line/tags)。

## 特点

- **浏览器即玩**：无需桌面客户端，推荐最新 Chrome / Edge 并启用独立显卡。
- **中英文界面**：界面支持中文与 English，可在“设置 → 语言”中切换，首次启动跟随浏览器语言。
- **单人内容**：七阶段夜间渗透战役（潜行、检查点、三档难度、队友协同与最佳时间）、独立射击训练场。
- **多人内容**：团队死斗、占领、自由混战；AI 数量与对局时长可自由填写。
- **枪匠系统**：9 类 108 款武器、200 件配件（依槽位与互斥规则装配）、7 种迷彩、5 种刀型 × 6 种纹样；支持试装对照、重量与互斥约束。
- **战术系统**：头盔与防弹衣、15 个 Perk、8 种连杀奖励、致命与战术装备、双层部署、夜视与热成像、自定义键位。
- **地图与破坏**：边狱小镇、寒霜炼厂、霓虹都市、集装箱、边境机场、暗夜沼泽山庄六张多人地图；车辆、油桶与储油罐可逐步破坏并连锁引爆。
- **联机**：零依赖 Node.js 房间服务器，最多 16 名真人，支持文字、语音、邀请和版本提示。仅建房者能配置与开局。
- **画质档位**：性能（约 105 万基础像素上限、分区合批、近景阴影，关闭屏幕空间遮蔽和泛光）、均衡（漫反射、轻量遮蔽和泛光）、高（物理材质、接触阴影和光场）、极致（更远的植被细节、更高精度阴影和霓虹湿地屏幕空间反射）。全档保留抗锯齿，渲染比例独立调节。
- **暗夜沼泽山庄**：石桥是快速路线，也能绕开河石直接蹚水，越深越慢。黑暗森林增强林下补光，六层庙堂修正地面和门拱重叠。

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

### 联机与邀请

1. 每人先在自己电脑启动同一新版。进入联机大厅，房主点「一键建房」。房间内可改地图、队伍与 AI。对局使用房主模拟的 AI；房主退房或掉线被检测到后，所有成员返回大厅。
2. 同一台电脑的其他端口和局域网房间可在「附近」加入。若路由器隔离设备、防火墙或网络不支持 IPv4 组播（UDP 47828），请直接粘贴房主的局域网邀请，如 `192.168.1.8:8081#abcdef`。以房主**当前服务**的端口为准。
3. 跨网不会自动穿透 NAT。房主先通过可信 TCP 隧道转发实际游戏端口，或使用支持 `/ws` 升级、证书可信的加密反向代理。填入公网入口，点「复制邀请」。加入者粘贴 `游戏域名:映射端口#房间号` 或 `wss://游戏域名:端口#房间号`，回车加入；省略房间号可浏览该服务。不要分享 `localhost`。
4. 失败时用「复制详情」查看错误码和连接阶段。首次必须带主机名；端口为 1–65535。自动 HTTPS 入口与普通 TCP 不通用。浏览器的 WS 1006 不能单独区分 DNS、证书、防火墙或转发错误。转发日志给他人前请隐去不想公开的地址。

按 Enter 管理房间聊天和语音。退出本局仍留在房间，麦克风保持原状态；房主结束本局会让全员回房。退出房间或断线才关闭房间通话。由队内切换至仅支持全局的模式时会自动关闭麦克风。

麦克风需在本机回环或 HTTPS 页面使用；普通局域网 HTTP 页面不会申请权限。

## 默认操作

可在“设置 → 自定义键位”中重绑定或解绑。训练场、单机人机或战役存活时按 `/` 打开本地演练指令（创造、旁观、飞行、无敌、召唤、补给等），输入 `/help` 查看全部命令。

| 操作 | 按键 |
| --- | --- |
| 移动 / 冲刺 | WASD / 左 Shift |
| 跳跃、翻窗、离开梯子或滑索 | 空格 |
| 蹲伏 / 滑铲 | Caps Lock |
| 卧倒 / 起身 | Z |
| 开火 / 瞄准 | 鼠标左键 / 鼠标右键 |
| 换弹 / 主副武器 / 循环变倍 | R / 1、2 / 鼠标滚轮 |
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

**安装包**：安装 MSI，从开始菜单打开 Modern Frontline。**便携版**：将 ZIP 全部解压，双击 `ModernFrontline.exe`。两者内置 Node.js，独立窗口需 Windows x64、.NET Framework 4.7.2+、Microsoft Edge WebView2 Evergreen 和 WebGL 2。关闭窗口会先请求保存并停止它启动的本地服务。没有 WebView2 时可用 `launch.cmd` 在浏览器中运行，保留命令窗口。升级前关闭旧版，避免并发写入同一存档。

源码与 Pages 不提交运行时。制作 Windows 包时，在 `runtime/node/` 放入同一官方 Windows x64 发行版的 `node.exe` 与 `LICENSE`，按 `packaging/audio-sha256.json` 准备音频。需要 Python 3.11+、.NET Framework x64 编译器、WiX 4.0.6 CLI 与兼容 .NET 运行时，以及 Microsoft.Web.WebView2 1.0.3650.58 的官方 NuGet 包：

```bash
python packaging/windows.py --wix "<wix.dll 路径>" --webview2 "<WebView2 SDK.nupkg>" --scratch "<临时目录>" --out "<空输出目录>"
```

脚本验证 MSI 内置 CAB、便携版文件与源码逐项一致后才输出，且不覆盖同名版本。离线包应放在 GitHub Release 附件中，而不是提交进源码。`launch.cmd` 缺少运行环境时会下载 Node.js 官方 LTS Windows x64 并校验 SHA-256，内容保存在本机 `runtime/node/`。

## 验证与限制

- **本地验证**：Node 22+ 运行 `npm ci`、`npm test`；`npm run test:ui` 用隔离浏览器验证操作；`npm run test:rooms` 启动仅回环监听的双端联机检查；`npm run test:art` 检查日间阴影与雨夜反射。Windows 默认使用 Edge，其他系统需先安装 Playwright Chromium。
- 画面、输入锁定、声音、局域网多端同步和 16 人压力场景仍建议在目标浏览器与显卡上人工回归。
- 联机面向可信局域网：客户端对自己的位置和血量具有权威，服务器不校验游戏行为，也没有账号、反作弊、房间密码、TLS 或持久化战绩；不要把裸 `server.mjs` 直接作为公网竞技服务。
- 语音把 16 kHz PCM 原始帧经 WebSocket 转发，仅在 `wss://` 时具备链路加密。
- Windows 本机服务存档在 `%LOCALAPPDATA%\Modern-Frontline\Saves`。纯网页或文件存档不可用时依赖当前来源的浏览器存储，不同域名和浏览器配置不会自动共享。
- 光照使用 WebGL 深度缓冲与屏幕空间采样，不是硬件光线追踪。

## 许可与致谢

- 项目代码采用 MIT 许可证，全文见根目录 `LICENSE`；`package.json` 同步声明 `MIT`。
- 本地 Three.js r169 为第三方组件，许可文本见 `lib/Three-LICENSE.txt`；若随包发布 Node.js 二进制，还需附带对应的 Node.js 许可文本。
- 项目基于 OPUS 5.5-COD 原始快照演进，快照原有内容的权利归原作者所有；MIT 许可覆盖本项目新增与修改的部分。
- 致谢：Three.js、Node.js，以及提供基础战役、多人玩法、武器框架和程序化美术方向的 OPUS 5.5-COD 原始快照。
- 原始快照 README 记录的实机视频：[Bilibili BV1poaP6YEKy](https://www.bilibili.com/video/BV1poaP6YEKy)。
