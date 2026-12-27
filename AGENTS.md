# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Gemini CLI, Cursor...) working in this repo. `CLAUDE.md` and `GEMINI.md` point here. Reply to the user in their language. User-facing docs for the two games are in Indonesian.

## What this repo is

Open Stream: an autopilot TikTok LIVE app with two ready-made games. A Node server receives TikTok LIVE events (gifts, likes, chat, joins) and a 1080 x 1920 overlay reacts through a **theme**. Users usually ask an agent to tweak a game/theme or work on the mobile app; changing the core is rarely needed.

| Path | Contents |
|---|---|
| `src/server.js` | HTTP + WebSocket, theme loading, voice, automatic content, app pages, remote control, embedded `ready` export |
| `src/remote.js` | Persistent control token, LAN addresses, localtunnel proxy hub |
| `src/core/` | Event pipeline: normalize -> streaks (combos) -> rules -> engine -> session; `meme-battle.js`, `mbg-sawit.js`, `progression.js`, `telemetry.js`, `voice.js`, `tts.js`, `draws.js` |
| `src/providers/` | Sources: TikFinity, direct connection, demo, manager (reconnect) |
| `public/app.html`, `public/pwa/app.js` | App shell at `/home`, `/games`, `/panel`, `/live`, `/server`, `/settings`, `/help`, `/privacy`; `/` redirects to `/home` |
| `public/sdk/` | Overlay SDK: `kit.js` (runs JSON actions), `scene.js` (2D crowd, camera), `scene3d.js` (same API in Three.js, `"renderer": "3d"`), `stage3d.js` (3D moving lights, lasers, video screens, `fx3d` effects), `fx.js`, `audio.js`, `voice-fx.js` (TTS filter chain), `host-life.js` (blinking/lip-sync host face), `hud.js`, `assets.js`, `geometry.js`, `live-sdk.js` |
| `public/sdk/live-board.js`, `public/sdk/host-stats.js` | Tempel Live board in the overlay and host stats panel (Vote Kebiasaan) |
| `public/pwa/` | Manifest, service worker, `app.css`, install button, `app-update.js` (ABI-aware Android APK updater) |
| `themes/template/`, `themes/template-3d/` | Blank 2D / 3D templates to copy for a new theme (`"template": true`, hidden from the Game page) |
| `themes/meme-battle/` | Live game "Vote Kebiasaan sehari-hari": 2D overlay, host panel (`host.html`), content, SFX/music assets |
| `themes/mbg-sawit/` | Live 3D game "MBG vs SAWIT" (**active by default**): Three.js overlay, host panel (`host.html`) with custom gift editor, 24 menus, weights/gifts, SFX/music assets |
| `mobile/` | Capacitor 8 Android/iOS app shell: embedded Node server (`mobile/runtime/index.cjs`, generated `mobile/www/nodejs`), local launcher screen, Android native bridge `LiveApp`, foreground service |
| `.github/workflows/` | `ci.yml` (tests) and `mobile.yml` (test, per-ABI Android APK release, unsigned iOS IPA) |
| `tools/` | `make-audio.mjs` (procedural SFX/music, needs ffmpeg), `write-app-config.mjs` (`APP_SERVER_URL`), `prepare-mobile-node.mjs` (embedded Node server), asset processing |
| `mobile/runtime/` | Entry point of the embedded Node server (`index.cjs`) copied to `mobile/www/nodejs` at build time |
| `test/` | `node --test` |

## Commands

```bash
pnpm install          # first time (or run.bat on Windows)
pnpm start            # server at http://localhost:3939
pnpm dev              # restarts on src/ changes
pnpm preview          # local autopilot without connecting to TikTok (temp data dir)
pnpm test             # core, game, server, PWA, mobile tests
pnpm mobile:config    # write mobile/www/config.js from APP_SERVER_URL
pnpm mobile:prepare   # stage embedded Node server into mobile/www/nodejs
pnpm mobile:sync      # write config + stage Node server + cap sync (Android/iOS)
pnpm assets:cut <sheet.png> <out.png> --auto --scale 0.7 --preview <check.png>
pnpm assets:alpha <in.jpg> <out.png> --max 1024
```

`assets:*` need [uv](https://docs.astral.sh/uv/) (fetches pillow, numpy). Build APK/IPA in GitHub Actions, not on an unstable phone.

## Making a theme

The two games above are live; `themes/template` and `themes/template-3d` are blank skeletons. When the user asks for a new theme (or "help me start"):

0. **Interview first, code later.** Ask a few questions at a time: space and mood, who viewers become, what each gift level does, chat commands and draws, titles and goals, voice lines, assets they have, how they go live. Offer 2-3 concrete options when they're unsure. Then write a one-page plan and **wait for their OK** before creating files.
1. Copy `themes/template` (2D) or `themes/template-3d` (3D: GLB models, see `themes/template-3d/scene.json`) -> `themes/<theme-name>` (English, kebab-case). Set `"theme": "<theme-name>"` in `config.json` or pick it on the Game page.
2. **Assets**: if they have none, write clear image prompts and put the files in `themes/<name>/assets/`. Don't draw assets in code as a substitute for real images unless the user wants that.
3. Background -> `scene.json`: open `/overlay?scene`, tune `horizonY`, `person`, `floor`, `aisle`, `seats`, `points` until people stand on the floor.
4. `theme.json`: `actions`, `rules`, `voice`, `characters`, `hud`, `colors`, `sounds`; optional `draws`, `periodic`, `prompts`, `reactions`, `titles`, `goals`. See the template and game `theme.json` files for every key.
5. Only write `theme.js` when JSON can't do it.
6. Check: open `/panel` for status and controls, `/settings` for voice and display settings, and `/overlay?safe` to check text is inside the safe zone. Host panels no longer carry test controls.

A theme can live in its own repo: `KIT_THEMES_DIR`, `KIT_DATA_DIR`, `KIT_CONFIG` (see README).

## Going live

When the user wants to go live or set up streaming, **ask before giving steps**:

1. Which app puts the picture on air: LIVE Studio capturing the overlay window (A), OBS -> Virtual Camera -> LIVE Studio (B, smoothest), or OBS with a stream key (C)?
2. What the account allows: can it already use LIVE Studio, or does it have a stream key? If Studio says no access, they must sort that out on TikTok first.
3. Live data: the Live page connects directly (username, then **Sambung**); TikFinity and demo providers remain only in server config for older setups.

Then walk them through only that route (README has the OBS/LIVE Studio and phone-only steps). `run.bat` must run for the whole live on desktop; the Android/iOS app runs its own embedded Node server. See README for the mobile app.

## Rules

- **Themes don't modify the core.** Missing features go in `theme.js`; only change `src/` or `public/sdk/` when the user wants to upgrade the kit for every theme, and run `pnpm test` afterwards.
- **1080 x 1920 frame, watched on phones**: text 20px or more; keep text and panels inside the safe zone (`Kit.safe`: top 240px, 100px each side, left half from y 1250, bottom from y 1760). Don't cover the background's main subject.
- **Viewer data is untrusted**: names and comments go into the DOM via `textContent` or escaping, never raw `innerHTML`.
- **Busy lives**: no unbounded loops, particles or sounds; use the built-in limits (`maxTags`, `fps`, `sounds.cooldown`).
- **The page can reload at any time**: state worth keeping comes from the server (`Live.on('state')`), not only page variables.
- **Voice and UI are Indonesian only** (`id-ID` voices in the game themes, Indonesian UI text). No emoji, no em dash, no Vietnamese text in the games. The generic kit templates default to `id-ID` voices.
- **Don't commit** `data/` (live sessions, edited rules, voice cache, progression, local settings), `assets/raw/`, keys or tokens (`signApiKey`, `controlToken`, `KIT_CONTROL_TOKEN`), `mobile/www/nodejs`, or `.codegraph/`. Release signing comes from GitHub Secrets; never commit release keystores.
- **Mobile app**: Android/iOS run the embedded Node server (`@capawesome/capacitor-nodejs`) from `mobile/www/nodejs`, staged by `tools/prepare-mobile-node.mjs` (gitignored). The external server mode (VPS/LAN/Termux) remains available from the launcher, which tries the local server first and falls back to a saved server. Update buttons/server switch must not appear on the overlay. GitHub Actions is the build path. `src/server.js` exports `ready` and `src/core/tts.js` lazily imports `node:child_process` for the mobile runtime. Android uses `OpenStreamService` foreground service and Back handling via `window.openStreamBack`; keep the package `com.rzzroza.openstream` and app name Open Stream.
- **Remote control**: LAN listener is off by default (`allowLan: false`, random persistent token). Remote hosts (LAN, tunnel, external server) require the control token and cannot change server, tunnel, token, or port settings. Local tokenless access is kept for tests and desktop compatibility. Tunnel is localtunnel, started and stopped manually. Never expose the token to remote `/api/remote`.
- **Arc match**: Vote Kebiasaan sehari-hari ends a match in `ranking` and starts a fresh match; progression persists per theme in `data/`. MBG vs SAWIT has no rounds and no winner (continuous stalls, roles swap live); keep it running and restart the server for a fresh session. Keep game voice silent during warm-up until a live connection, a viewer event, or a host command.
- **Overlay limits**: keep canvas text >= 20px, `?safe`, hidden-tab pause, and the 2.6e6 DPR cap.
- Credit assets in `themes/<id>/CREDITS.md`.
