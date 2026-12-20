# Translation glossary for Morden Line / Modern Frontline

Translate Simplified Chinese game UI strings into concise, natural **English (US)** for a modern browser FPS. Keep the tone short and readable in menus/HUD. Use the terms below consistently.

## Names and modes
- 现代战线 / Modern Frontline: keep the Chinese brand where it is a logo; otherwise "Modern Frontline"
- 边狱小镇 = Dune Town
- 寒霜炼厂 = Frost Refinery
- 霓虹都市 = Neon City
- 集装箱 = Freight Yard
- 边境机场 = Border Airport
- 卡尔达什村 = Kaldash Village; 卡尔达什边境 = Kaldash Border
- 团队死斗 = Team Deathmatch
- 占领 = Domination
- 自由混战 = Free-for-All
- 战役 = Campaign
- 多人对战 = Multiplayer
- 局域网 / 跨局域网联机 = LAN / Cross-LAN Multiplayer
- 武器装备 = Loadout
- 设置 = Settings
- 射击训练场 = Shooting Range
- 枪匠 = Gunsmith
- 武器库 = Armory
- 配装 = loadout; 配件 = attachment; 部件 = part; 枪模 = gun model

## UI / stats
- 伤害 = Damage; 射程 = Range; 精准度 = Accuracy; 机动性 = Mobility; 射速 = Fire Rate; 操控性 = Handling
- 重量 = Weight; 举枪 = ADS; 移动 = Move; 容量 = Capacity; 装填 = Reload; 模式 = Mode
- 全自动 = Full Auto; 半自动 = Semi-Auto; 栓动 = Bolt-Action; 泵动 = Pump-Action; 三发点射 = 3-Round Burst; 点射 = Burst
- 开 = On; 关 = Off; 无 = None
- 北 = N; 东北 = NE; 东 = E; 东南 = SE; 南 = S; 西南 = SW; 西 = W; 西北 = NW
- 新兵 = Recruit; 正规军 = Regular; 老兵 = Veteran
- 指挥官 = Commander; 房主 = host (NOT homeowner); 撤离机 = extraction helicopter
- 免打扰 = Do Not Disturb; 夜视仪 = night vision; 热成像 = thermal; 积分 = points; 连杀 = killstreak
- 极夜 = Polar Night; AWP · 极夜 = AWP · Polar Night; 战术刀 = Tactical Knife; 消音 = Suppressed
- 自动发现 = auto-discovery; 侦察 = recon; 战略支援 = strategic support; 连杀奖励 = killstreak

## Rules
- Keep numbers, `%`, `×`, `ms`, `m`, `s`, `kg`, `FPS`, `AI`, key names (WASD, Esc, Tab, M, N, B, L, T, F, G, E, Q, R, V, Z), command names (`/gamemode`, `/fly`, `/setup`, etc.) and weapon/model codes exactly as-is.
- Use "·" to separate short menu items where the Chinese uses "·".
- Use "—" for a dash; avoid curly quotes in output.
- Preserve the meaning and do not add information. Do not translate placeholder tokens like `{0}` (only in other files).
- Output must be one line per input line, prefixed by the exact numeric id and a TAB. No markdown, no extra lines, no commentary in the output file.
