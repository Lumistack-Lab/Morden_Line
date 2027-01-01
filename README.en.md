# Morden Line · Modern Frontline 2.6.1

**2.6.1 · Midnight Swamp Manor**

- Map six supports Team Deathmatch, Free-for-All and Domination. Cross the stone bridge west of the forest. The six storeys of the Grand Temple are the only ascent to the summit road. Jump off the cliff by the waterfall and press Jump again once clear of the ground to deploy your parachute.
- Distinguish mud, splashes, dry leaves, snapping twigs and dense brush by ear. Crouch or move slowly to reduce noise. The falls mask nearby footsteps. Climb the lookout ladders to survey forest trails.
- Visit the west library and bedrooms, east dining room and garrets, the twin galleries and the cellar under the rear hall. Capture the clearing, altar hall and fountain court in Domination.
- Only shots in Blackwood generate rings for listeners in the forest, from green through yellow-green, yellow, orange and red to violet. Movement is audio only. [Recording credits](js/foley/CREDITS.txt). Presets change material clarity only; render scale is independent. Update every peer together.

**2.5.1 · Optics, smoke and tactical deployment**

- The eyepiece, magnified view and reticle transition together. In combat the wheel cycles variable zoom in either direction, even from the hip. Use **1 / 2** to switch weapons.
- Smoke expands through connected space. Lighting, path length and age affect visibility instead of a white screen overlay. Thermal scopes still see through smoke.
- Multiplayer synchronizes outfits and colours. Peers can render a simplified in-match mesh without installing custom scripts. Update all clients together.
- Missile, cluster, phosphorus and smoke barrage radii scale with active play area. Open **M** and use the deployment sidebar to select a hotspot, remote location, area or precise point. Pin a strategy to reuse it. Invalid choices fall back to a safe spawn.
- Landing above 11 m/s can cause fall damage regardless of armour. Deploy your parachute early.

**2.5.0 · Desktop, rooms and optics**

- A standalone Windows window and a browser fallback share the same game, renderer and local file saves.
- Update and restart the server on every machine. Discover other instances, join a live room or paste an invitation. The creator stays in charge; leaving disbands the room.
- High-power optics keep a sharp, current-frame peripheral view and render only the magnified crop. The idle eyepiece samples the current sight line. Press **B** to switch the stock AWP between 3.2× and 8× without firing; the wheel also works while aiming.
- New sky and sun occlusion, environment reflections, relief materials, bevels, knurling, recessed windows, range shelter and stitched sandbags. High and Extreme add finer surface and lighting detail.

**2.4.2** · Revised optics, directional cues, spatial sound and operators. Non-explosive kills beyond 30 m earn distance bonuses.

**2.4.1 · Old Lanes and sky courts**

- Map-specific weather returns. Old Lanes uses the 1.8.2 streets, Newtown has four blocks across and three 52 m sky courts connect the modern districts to elevated routes. Regular city spawns are on rooftops or streets.
- One-minute pings, persistent pins, private team pings and combat hotspots on a north-up minimap and the compass.
- Try the current build at the range from Gunsmith or share one weapon code. Categorised settings include animated spread previews, T and circle reticles and custom outlines.

**2.4.0 · Neon districts and multiplayer**

Choose a connected set of districts. Press F to open apartment doors; break glazed panes before vaulting. Hold middle mouse and select the top sector to replace your persistent marker. Use `/redeploy` or `/kill` in a match. F5 cycles four camera views in filming mode only. For TCP forwarding, open the game locally on both machines and enter the host's public domain and mapped port in the guest lobby. Team Deathmatch supports custom squads, player picks and named bots with individual difficulty.

**2.3.1 · Neon City finishes and operator wardrobe**

- Old Lanes, New Blocks and Downtown have their own scenery materials. Cream walls and stairs, distinct exterior panels and 1.2 × 0.6 m limestone tiles replace the old finishes.
- In Loadouts → Operator · Colour, pick Rifleman and choose a custom colour, tinted with camouflage. Rotate or preview a jump. Each kit saves its own look. Updated peers see it in multiplayer; armour and hit boxes are unchanged.

**2.3.0 · Neon City: courtyard homes** — 16 original Old Lanes buildings, 33 New Blocks buildings with two playgrounds, and 90 Downtown towers. The main avenues meet at the central plaza; two smaller squares and a non-playable 3D city beyond the fence complete the streetscape. No fixed guns.

- The [Archgo four-unit plan](https://archgo.cn/show/archgo.cn_dwg_house_plan_20150530-102351) informs the mirrored units and central stair. Rooms are resized for play, with observation lifts at both ends and staggered skyways.
- At cyan doors use **F** to ascend or **Shift + F** to descend. Tap **F** while moving to stop at the displayed floor. Board yellow rooftop relay pads with **F** or reverse with **Shift + F**. Riders pass through without stopping. Use **Space + movement** to release and steer.
- Press **Space** more than 4.5 m above a landing to deploy, again to stow. Facing a valid window sill prioritizes vaulting. Mode switches keep your current position. Move the mouse after closing pause or the tactical map to look around.

### Version history (older controls below are superseded)

**2.2.0 · Neon City rebuilt** — The original 160×160 m Old Lanes (16 towers) join a rectangular 240×160 m New Blocks district (35 towers) and a 360×360 m Downtown (96 towers, 25–33 floors). Four sealed 20×20 m utility lots in Downtown leave 25,600 / 38,400 / 128,000 m² of district footprint, a 1:1.5:5 ratio before streets and buildings. No mounted guns.

Most standard spawns are now high indoors. Manual deployments still take priority. Downtown adds black walls, furnished rooms, observation elevators, high capture points and gardens. The 19 skyway types include slanted enclosed corridors, stair bridges, markets and grandstands. At a cyan lift entrance press **F** to go up, **Back + F** to descend and **F** underway to exit at the next stop. Roof express cables run at 42 m/s. Press **Space** with a movement key to release and steer.

**2.1.0 · From Old Lanes to the skyline** — Neon City runs west to east through Old Lanes (15%), New Blocks (10%) and Downtown (75%). No fixed guns. Five gates and selected roof cables lead out of 14 old apartment buildings into New Blocks, not straight downtown. The 10 mid-rises have walkable U-shaped balconies, staggered stairs and glazed bridges. The 28 Downtown towers mix apartments, offices and shared garden terraces, linked by corridors, plates and pipe bridges.

Gliding is slower both horizontally and vertically. Face an open window under canopy and press **Space (Jump)** close to the sill to vault inside. Blocked windows and unsafe landings are ignored. Walk across bridges; press **F** for vertical lifts or rooftop cables. Update all peers together. Use the original build for older replays.

**2.0.1** · Windows portable and MSI builds include 188 clips. Supply matching files in `sfx/cs2/` before packaging. SHA-256 is enforced; public source excludes the clips.

**2.0.0 · Neon City** — One continuous 240 × 240 m map, no fixed guns. Old Lanes retains the night market and 14 four- to five-storey apartment blocks with weathered balconies. New Blocks connects 12 nine- to eleven-storey buildings with split-level crossings. Downtown has 28 towers of 15–22 storeys, fenced rooftops and the terraced Exchange Square.

On the tactical map gold lines mark split-level crossings, light blue lines mark level bridges and dashed teal lines mark ziplines. Walk across bridges or press **F** at either end of a cable. Update all peers together. Open older Neon replays with their original version.

**1.9.0** · 3 equips the knife; left slash (35), right thrust (75), V quick melee. Tap slide late in a sprint slide to chain it. Neon: twin 10- and 22-storey towers with bridges on floors 7, 10, 14 and 20. Press F at the north lifts. Update all peers; use the original version for older Neon replays.

**1.8.2** · Three active attack helicopters per player. Each successful call adds 25% of that support’s initial price for that player this match. Deduplicated shoot-down alerts and corrected aircraft/vehicle clearance. Update all peers.

**1.8.1** · Neon combat shader warmup, sprint-slide input and optional local sound banks (sfx/cs2). Samples not included.

**1.8.0** · Airfield rebuild: maintenance gallery, freight stands, valley approaches and ground-to-air reveal. Update all peers; play older airport replays with the original release.

**1.7.1** · Match-wide limits including bots: 3 UAVs, 2 guided missiles, 3 phosphorus zones. No charge when full. Update all clients.

**1.7.0** · Offline replay: select Replay under Local REC. Finish or return to menu to download .mfr. Import in Replay on the same version, change cameras and export WebM.

**1.6.1** · Local WebM recording: select player or side-by-side capture before joining, or record a director track. Pause to save or exit to menu. Game canvas and game mix only; no DOM HUD, microphone or chat. Network play is POV only. Save before closing the tab.

**1.6.0** · Main menu → Director. Offline camera tracks on seven maps with staged crossfire and runners. Space pauses, R replays, H hides controls, Esc returns.

**1.5.2** · Soft desert and snow fill, subtle Lite textures, filtered freight panels, interactive rain and live tier changes.

**1.5.1** · Neon City: world-space puddle noise, motion-relative rain and street splashes.

**1.5.0** · Tiered refinery pipes, ice and steam, bazaar tilework, textiles and bathhouse ribs. Fixed coplanar surfaces on the airfield, neon streets and campaign grass. Campaign and Domination now display a notice.

English | [简体中文](README.md)

A first-person shooter for modern Chromium browsers, built with Three.js. Textures, weapon and soldier models, maps and particle effects are procedural. Audio combines samples and Web Audio synthesis.

The repository is named **Morden Line**; the game is titled 现代战线 (Modern Frontline) in Chinese and Modern Frontline in English. The project builds on the **OPUS 5.5-COD single-player snapshot**: it keeps the seven-stage campaign and core multiplayer modes, reworks the armory, equipment, throwables, AI, maps and rendering pipeline, and adds LAN multiplayer, a shooting range, rebindable keys and hot updates.

> Release notes live in the Git tag message of each version. See [Tags](https://github.com/Lumistack-Lab/Morden_Line/tags) for historical versions, source and changelogs.

## Features

- **Runs in the browser**: no desktop client required. A recent Chrome or Edge with a dedicated GPU is recommended.
- **Chinese / English UI**: switch between 中文 and English in **Settings → Language**; the first launch follows the browser language.
- **Single-player**: seven-stage night-infiltration campaign (stealth, checkpoints, three difficulties, squad support and best-time records) and a standalone shooting range.
- **Multiplayer**: Team Deathmatch, Domination and Free-for-All; player count and match duration can be set freely.
- **Gunsmith**: 9 weapon classes, 108 weapons, 200 attachments (subject to slot and compatibility rules), 7 camos and 5 knife styles × 6 finishes, with trial fitting, weight and slot rules.
- **Tactical systems**: helmets and body armor, 15 perks, 8 killstreaks, lethal and tactical equipment, two-layer deployment, night vision, thermal optics and custom keybinds.
- **Maps and destruction**: six multiplayer maps — Dune Town, Frost Refinery, Neon City, Freight Yard, Border Airport and Midnight Swamp Manor; vehicles, oil drums and fuel tanks take progressive damage and chain-detonate.
- **Multiplayer**: a zero-dependency Node.js room server for up to 16 humans, with chat, voice, invitations and version notices. Only the creator configures and starts matches.
- **Graphics presets**: Clear (integrated GPUs, batching with real lighting, low-sample AO and contact shadows, low-res bloom, dynamic shadows and skyline), Balanced (diffuse textures, dynamic shadows and light AO), High (PBR, contact shadows and shafts), Extreme (up to 8192-wide panorama, microdetail and screen-space wet street reflections, not hardware RT). Keep render scale at 100% first. Restart for texture generation size.

## Quick Start

Game modules must be served over HTTP; opening `index.html` directly will not work.

For the offline Windows x64 ZIP or MSI, see [START.txt](START.txt). The source archive does not include Node.js.

On Windows, double-click `launch.cmd`. If Node.js 18+ is missing, the launcher prompts and downloads the official LTS runtime into `runtime/node/`, then starts the server and opens the browser. Keep the command window open while playing.

You can also start it manually (`server.mjs` uses only Node.js built-ins, so `npm install` is not required first):

```bash
node server.mjs        # http://localhost:8080 by default
node server.mjs 8888   # use a specific port
npm start
```

The UI language follows the browser language on first launch; change it in **Settings → Language**.

### Multiplayer and invitations

1. Launch the same version locally on each PC. Open Multiplayer and create a room. Configure teams, map and AI inside the room. The host simulates AI. If the host leaves or a disconnection is detected, everyone returns to the lobby.
2. Nearby lists local instances on other ports and LAN rooms. If IPv4 multicast (UDP 47828) is unavailable or blocked, paste a LAN invitation such as `192.168.1.8:8081#abcdef`. Use the port displayed by the **host**, not your own.
3. There is no automatic NAT traversal. Forward the actual game port through a trusted TCP tunnel or a TLS reverse proxy that supports `/ws` upgrades and has a trusted certificate. Enter the public endpoint and copy the invitation. Guests paste `host:public-port#room-id` or `wss://host:port#room-id` and press Enter. Omit the ID to browse. Do not share `localhost`.
4. Use Copy details for the failure code and stage. The first connection needs a host, not just a port. Valid ports are 1–65535. Plain TCP and automatic HTTPS endpoints differ. WS 1006 alone does not identify DNS, TLS, firewall or proxy failures. Redact private addresses before sharing diagnostics.

Microphone access requires a loopback or HTTPS page; ordinary HTTP LAN pages do not request it.

## Default Controls

Rebind or unbind keys in **Settings → Custom Keybinds**. In the shooting range, single-player bot matches or a live campaign, press `/` to open local sandbox commands (creative, spectator, flight, god mode, summoning, resupply and more); type `/help` for the full list.

| Action | Key |
| --- | --- |
| Move / Sprint | WASD / Left Shift |
| Jump, vault, leave ladder or zipline | Space |
| Crouch / Slide | Caps Lock |
| Prone / Stand up | Z |
| Fire / Aim | Left mouse / Right mouse |
| Reload / Primary and secondary / Cycle zoom | R / 1, 2 / Mouse wheel |
| Optic mode / Weapon light / Exclusive kit | B / L / T |
| Melee / Equip knife / Cycle throwable | V or Side button 1 / 3 / 7 |
| Lethal / Tactical equipment | E / Q |
| Support wheel / Quick support | G / 6, 4, 5 |
| Interact, pick up, resupply, ladders and ziplines | F |
| Place ping / Tactical map / Scoreboard | Middle mouse / M / Tab |
| Night vision (campaign, Neon City) | N |
| Toggle first / third person view | P |
| Change loadout while dead | C |
| Multiplayer chat and voice | Enter |

After taking out a throwable, left mouse throws high, right mouse throws low, and pressing both throws hard.

## Project Structure

```text
index.html / style.css         page shell, HUD and UI styles
server.mjs                     static files, room relay, heartbeat and version probe
lib/                           local Three.js r169 and addons
js/main.js                     render pipeline, main loop and global state
js/menu.js / hud.js            menus, settings, tactical map and HUD
js/armory.js / data.js         weapons, attachments, perks, equipment, rewards and modes
js/workbench.js / parts*.js    gunsmith workbench, attachments and exclusive kits
js/weapons.js / gunmodel.js    weapon state machine, throwables, ballistics and procedural gun models
js/player.js / soldier.js / ai.js
                               player/AI motion, models, perception, pathfinding and difficulty
js/combat.js / effects.js      damage, explosions, throw physics, particles and weather
js/world.js / maps.js / mapKit.js
                               scenes, collision, navigation mesh, maps and shared facilities
js/training.js                 shooting range
js/net.js / netmatch.js / netplayer.js / comms.js
                               room connection, sync, remote players, chat and voice
js/quality.js / lightField.js / materials.js
                               graphics presets, world light field, materials and post-processing
js/audio.js                    procedural Web Audio sound and ambient loops
tests/                         rules, models, browser UI and two-client multiplayer checks
```

The Git source repo does not commit Node.js binaries, `runtime/` or `node_modules/`.

## Windows Builds and Packaging

**Installer**: install the MSI and launch Modern Frontline from the Start menu. **Portable**: extract the entire ZIP and run `ModernFrontline.exe`. Both include Node.js. The desktop window requires Windows x64, .NET Framework 4.7.2+, Microsoft Edge WebView2 Evergreen and WebGL 2. Closing the window requests a save and stops its own server. If WebView2 is unavailable, run `launch.cmd` and leave the console open for browser play. Close older versions before upgrading to avoid concurrent writes to the same save.

Source and Pages builds do not include the runtime. Place `node.exe` and `LICENSE` from one official Windows x64 distribution in `runtime/node/` and supply audio matching `packaging/audio-sha256.json`. Use Python 3.11+, the .NET Framework x64 compiler, WiX 4.0.6 CLI, a compatible .NET runtime and the official Microsoft.Web.WebView2 1.0.3650.58 NuGet package:

```bash
python packaging/windows.py --wix "<wix.dll path>" --webview2 "<WebView2 SDK.nupkg>" --scratch "<temp dir>" --out "<empty output dir>"
```

The script verifies that the MSI's embedded CAB and the portable files match the source file by file before writing output, and it never overwrites an existing version. Offline packages belong in GitHub Release assets, not in source commits. When the runtime is missing, `launch.cmd` downloads the official Node.js LTS Windows x64 build and verifies its SHA-256; the download is kept locally in `runtime/node/`.

## Verification and Limitations

- **Local checks**: with Node 22+, run `npm ci` and `npm test`; `npm run test:ui` drives the UI in an isolated browser; `npm run test:rooms` starts a loopback-only two-client multiplayer check; `npm run test:art` checks daytime shadows and rainy-night reflections. Windows uses Edge by default; other systems need Playwright Chromium first.
- Rendering, pointer lock, sound, LAN multi-client sync and 16-player stress should still be manually checked on the target browser and GPU.
- Multiplayer targets a trusted LAN: clients are authoritative for their own position and health, the server does not validate gameplay, and there are no accounts, anti-cheat, room passwords, TLS or persistent stats. Do not expose bare `server.mjs` as a public competitive service.
- Voice forwards raw 16 kHz PCM frames over WebSocket; the link is encrypted only when using `wss://`.
- The local Windows service saves to `%LOCALAPPDATA%\Modern-Frontline\Saves`. Web-only and fallback storage is per browser profile and origin; changing the domain or clearing site data can make it unavailable.
- Lighting uses a WebGL depth buffer and screen-space sampling, not hardware ray tracing.

## License and Credits

- Project code is MIT licensed; see the root `LICENSE`. `package.json` also declares `MIT`.
- Local Three.js r169 is a third-party component; its license text is in `lib/Three-LICENSE.txt`. If you ship a Node.js binary, include the corresponding Node.js license text as well.
- The project builds on the OPUS 5.5-COD original snapshot; rights to the snapshot's original content remain with its authors. The MIT license covers additions and modifications made by this project.
- Credits: Three.js, Node.js, and the OPUS 5.5-COD original snapshot for the base campaign, multiplayer modes, weapon framework and procedural art direction.
- Gameplay video referenced by the original snapshot README: [Bilibili BV1poaP6YEKy](https://www.bilibili.com/video/BV1poaP6YEKy).