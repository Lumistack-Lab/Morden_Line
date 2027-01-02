# Morden Line · Modern Frontline 3.0.8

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
- **Graphics presets**: Performance (1.05 MP base cap, spatial batching, near shadows, no SSAO or bloom), Balanced (diffuse shading, light AO and bloom), High (PBR, contact shadows and light volumes), Extreme (longer vegetation detail range, finer shadows and multi-sample wet street reflections). All retain anti-aliasing. Render scale is independent.
- **Midnight Swamp Manor**: take the bridge for speed or wade between rocks. Deeper water slows movement. The forest has more fill light and the temple floor and arches no longer share overlapping faces.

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
   Press Enter for room chat and voice. Returning from a match keeps your mic active until you turn it off, leave or disconnect. Ending a match as host returns everyone to the room. Switching from team chat to a global-only mode mutes the mic.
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
