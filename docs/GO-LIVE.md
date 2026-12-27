# Going live


The technical part of putting a game on a TikTok LIVE. Account requirements and TikTok's content rules: see TikTok / LIVE Studio.

```
TikTok LIVE ──(gifts, likes, chat)──> direct connector (tiktok-live-connector) ──┐
                                                                                  ▼
                                                            Kit (run.bat, port 3939)
                                                                                  │
                        LIVE Studio / OBS <── overlay http://localhost:3939/overlay
```

## 0. Pick a setup

Answer two questions first: **which app will put the picture on air**, and **what does the account allow** (LIVE Studio access, or a stream key from TikTok)?

| Setup | Needs | Each live | Notes |
|---|---|---|---|
| **A. LIVE Studio, window capture** | LIVE Studio access | `run.bat` + `overlay.bat` | Simplest; Studio captures the overlay's Chrome window |
| **B. OBS → Virtual Camera → LIVE Studio** | LIVE Studio access, OBS | `run.bat` + OBS | **Smoothest**: OBS renders the overlay itself, the source is saved in the scene, no `overlay.bat` |
| **C. OBS with a stream key** | A stream key for the account, OBS | `run.bat` + OBS | Streams straight from OBS, no Studio |

If LIVE Studio says the account has no access, the account isn't eligible to stream from a computer yet: sort that out on TikTok first. Whatever the setup, `run.bat` must run during the whole live: it serves the overlay, the voice and the live data.

## 1. Requirements

| Software | Notes |
|---|---|
| Node.js 20+ | https://nodejs.org (`run.bat` tells you if it's missing) |
| Chrome | Setup A: opens the overlay window for LIVE Studio to capture (Studio lists Chrome windows) |
| TikTok LIVE Studio or OBS | Streaming app |
| A live TikTok account | The direct connector reads gifts, likes, chat, follows and shares from the live room without any extra desktop app or key |

## 2. Run the kit

1. Run `run.bat` (installs dependencies the first time). The black window is the server: **keep it open for the whole live**.
2. Open http://localhost:3939/games to pick the active game. The host panel at http://localhost:3939/panel shows the connection status, voice settings, game controls and test buttons.

## 3. Put the overlay into the streaming app

**A. TikTok LIVE Studio (window capture)**
1. Run `overlay.bat`: opens the overlay as its own vertical Chrome window that **plays sound on its own** and **doesn't freeze when covered by other windows**.
2. Studio: vertical layout → **Add source → Window capture → chrome.exe** (the title is the theme name).
3. Select the source → set it to **fill** (not stretch) to cover the frame. The live frame is taller than 9:16, so about 100px is cropped on each side: keep text and panels inside the safe zone (`/overlay?safe`).
4. Don't minimize the overlay window; having it behind other windows is fine.
5. Sound: enable desktop audio capture in Studio's audio settings.

**B and C. OBS** (set up once, OBS remembers it)
1. Settings → Video: base and output resolution 1080 × 1920, 30 FPS.
2. Sources → **Browser**: URL `http://localhost:3939/overlay`, width 1080, height 1920, tick *Control audio via OBS*. Right-click → Interact, click the overlay once to enable sound.
3. **B, into LIVE Studio**: OBS → *Start Virtual Camera*. The virtual camera carries picture only, so set the browser source's sound to play out loud: Edit → Advanced Audio Properties → Audio Monitoring → **Monitor and Output**. In Studio: vertical layout → **Add source → Camera → OBS Virtual Camera**, fill the frame, and enable desktop audio capture.
4. **C, with a stream key**: Settings → Stream → Custom, paste the server URL and stream key from TikTok → *Start Streaming*. Sound goes through OBS directly.

Next time: run `run.bat`, open OBS (start the virtual camera for B). If the overlay is blank, right-click the source → Refresh.

To put the characters over your own camera or video: open the overlay with `?chroma` (pure green background), then add a **Chroma Key** filter to the Browser source.

Stream at 30 FPS: the overlay already caps its frame rate (`scene.json` `"fps": 30`), leaving the CPU to the streaming app's encoder.

## 4. Connect live data (gifts, likes, chat)

The host panel UI is in Indonesian.

1. In the host panel open **Koneksi TikTok LIVE**.
2. Type the channel's TikTok username (without `@`) and click **Sambung**, after the channel is live.
3. A filled status dot **Tersambung** and events appearing in the activity/feed mean data is flowing. If the server loses the connection it retries automatically.
4. Click **Putus** to stop reading the live room.

The direct connector uses TikTok's public room lookup and the unofficial `tiktok-live-connector` library. The username is saved on the server (and picked up automatically on restart when `autoConnect` is on); no key or TikFinity Desktop is required.

## 5. Before going on air

- In the host panel **Kontrol dan tes** section, try the test buttons and voice test buttons to check the machine copes:
  - MBG vs SAWIT: **Tes komentar**, **Tes MBG**, **Tes SAWIT**, **Tes Rose**.
  - Vote Kebiasaan sehari-hari: **Tes 5 vote**, **Tes Rose**, **Tes Finger Heart** (active during the vote phase).
- Voice tests: **Tes Host Game**, **Tes Host Komentar**, **Tes ucapan gift**.
- Open `/overlay?safe` to check text and panels are inside the safe zone.
- Fixed lines (draws, periodic chants, prompts) are pre-rendered a few minutes after the server starts: start the kit well before the live.

## Common problems

| Symptom | What to do |
|---|---|
| Studio's window capture is black, "video signal lost" | Open the overlay with `overlay.bat` (Chrome), pick the right chrome.exe; reload the source in Studio |
| The overlay window isn't in Studio's list | Studio doesn't list Edge app windows: use Chrome (`overlay.bat` prefers Chrome) |
| Overlay is silent | The `overlay.bat` window plays sound on its own; in a normal browser tab click once. Enable desktop audio in Studio |
| Overlay is empty, no scene | Usually opened while the server was restarting; the page reloads itself after 12 seconds, or press F5 |
| Host panel says "Belum tersambung" or "@username belum live" | Check the username (without `@`), make sure the account is live, then click **Sambung** again and read the message in **Aktivitas** |
| Direct connection can't find the room | The channel isn't live yet, or the username is wrong; wait a moment and retry — the server also retries automatically with backoff |
| Voice is slow or patchy | Microsoft's TTS service is flaky: fixed lines are pre-rendered; set `"voice": { "fallback": "local" }` in the theme to use Windows' built-in Indonesian voice when it fails outright |
| Text and panels cropped on phones | Keep them in the safe zone (`?safe`), at least 100px from the edges |
| Closed the black window by mistake | Run `run.bat` again, click **Sambung** again, re-select the source in Studio if the picture is gone (OBS: refresh the browser source) |
| B: Studio shows the picture but no sound | The virtual camera has no sound: set the OBS browser source to *Monitor and Output* and enable desktop audio in Studio |
| B: "OBS Virtual Camera" isn't in Studio's camera list | Start the virtual camera in OBS before opening Studio, or restart Studio |
| Game comments don't register | MBG vs SAWIT needs `mbg` or `sawit` in the comment; Vote Kebiasaan reads phase-specific votes and gifts |
