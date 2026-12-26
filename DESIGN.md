# Vote Kebiasaan sehari-hari design direction

Reading this as: live TikTok voting game overlay and host panel for Indonesian viewers and a solo streamer, in a risograph sticker-zine poster style. Dial: ENERGY 3 / RHYTHM 2 / MOTION 2.

## Palette (2 core + 1 accent)

| Token | Value | Why |
|---|---|---|
| Paper | `#F4E8D7` | Warm paper stands out against TikTok's dark live UI; the overlay reads like a pasted poster on the video. |
| Paper light | `#FFF9EF` | One step above paper so cards and panels sit forward without blur or glow. |
| Ink | `#17131F` | All text, outlines and hard offset shadows. Gives the printed zine identity and high contrast everywhere. |
| Accent | `#FF5B45` | Reserved for one key moment at a time: the last 5 seconds, the winning card, and the active result. |

Text is ink on paper (15:1) or ink on accent (5.95:1). Accent is never used as text on paper (2.82:1).

## Typography

- Display: Bricolage Grotesque 700/800. Expressive, slightly irregular, and readable at 32px+ on the 1080-wide stage; fits the pasted-sticker look.
- Body and UI: Plus Jakarta Sans 500/700/800. Made in Indonesia, clean at small sizes on the host panel.

## Identity motif

- Sticker zine: thick ink border, hard offset shadow (no blur), slight tilt on tags and the gift note. Every surface is flat matte.
- No background pattern: the paper color and ink frame already carry the identity, so no dot grid or gradient.
- Overlay content stays in the safe zone: x 100 to 980, y 250 to 1250 (above TikTok's comment feed). The bottom fullscreen button is a temporary streamer control that hides after first use.
- Cards are the focal point. The number badge carries identity; all cards share one paper surface so the winner's accent fill means something. Content `color` is ignored on purpose to keep the palette at three colors.
- Host characters: two hosts. Host Game uses the anime illustration (`assets/host.png`, 440×740, transparent cutout on the paper surface) split at the neck into head and body layers so the body breathes, the head tilts on its own idle loop, and each game moment adds a short reaction. Host Komentar dan Gift uses the chibi illustration (`assets/host-comment.png`, 440×468) with its own gentle sway, gift hop, Rose twirl, and Finger Heart lift. Both stay emoji-free; badges and typography carry the UI.
- Host roles: Host Game owns the round. Its bubble announces the current phase, the 5-second warning, the result, and gift effects. Host Komentar dan Gift owns viewers: its dark bubble shows a filtered comment (skips votes, links, numbers, and long lines) and every gift or thank-you reaction. Announcements for prep, vote, results, and gift effects are spoken by the server TTS, and comments and gift thanks are spoken by the comment host voice.
- Host voices: two Indonesian neural voices, `id-ID-GadisNeural` (female) and `id-ID-ArdiNeural` (male), with separate prosody. Host Game defaults to the male voice and Host Komentar dan Gift defaults to the female voice; both are selectable separately in the host panel. Lines read numbers as Indonesian words and add a small deterministic pitch and rate change per sentence (same text keeps the same TTS cache key), so the hosts sound less robotic. Volume is controlled by the shared `voiceVolume` setting.
- Anti-collision: the server serialises lines and drops comment read-outs while a game or gift line is queued or speaking, and the overlay plays TTS files one at a time. A comment never cuts off an announcement, and two lines never talk over each other.
- No OBS, PC, or stream-key flow: the overlay is opened directly on the phone in portrait and shared through TikTok Mobile gaming or screen share. Portrait uses the 1080×1920 stage with hosts inside the safe zone. Desktop and phone landscape switch to a 1920×1080 stage: the board takes the left 74%, the host column stays on the right, and the four cards sit in one row. The `?safe` overlay only marks the portrait safe zones.

## Motion

- Card deal: 420 ms staggered entrance when cards are dealt or shuffled (including Rose). Confirms new cards arrived.
- Vote bump: 260 ms scale on the vote chip only when that card's count rises. Confirms the vote landed.
- Winner: winner card switches to accent and its vote chip reads "N suara · MENANG"; losers step back with a smaller shadow, still fully readable.
- Ranking rows: 340 ms staggered slide-in when the final ranking appears. Signals the match is over.
- Timer: progress bar drains every tick; the timer chip pulses only in the last 5 seconds.
- Host: continuous breathing, independent head tilt, and a short reaction per moment (comment lean, prep sway, vote bounce, urgent shake, win hop, tie head shake, sad slump, ranking bounce, Rose twirl, Finger Heart lift). The loop slows or quickens with the mood so it reads as character animation, not UI jitter.
- Host Komentar dan Gift motion: continuous sway, talk lean when a comment is shown, gift hop, Rose twirl, Finger Heart lift. The comment bubble turns ink with paper text so it reads as a separate voice from Host Game.
- All motion is skipped under `prefers-reduced-motion: reduce`. Motion uses CSS and the Web Animations API only: 0 KB of extra libraries.

## Game dashboard
- `/` redirects to `/games`: a sticker-zine card per theme with name, description, active badge, "Pakai untuk live" action, and a preview link. Same paper, ink, accent palette and hard offset shadows as the host panel. Cards reflow from one column on phones to two columns from 720px.
- The active game badge uses the accent fill so it reads first; buttons keep 46px minimum height for phone taps.

## Serbu Komentar companion game
- Second theme (`themes/serbu-komentar`) uses the same paper-and-ink type system, drawn as a 2D illustrated shooter arena. A cached backdrop shows a night city skyline with neon trims, moon, and a perspective grid floor; the shield wall is a row of teal energy panels with pillars, a moving rail, cracks that grow as the shield drops, and a bar below it. Labels `PERISAI n` and `TEMBAK OTOMATIS` sit above the wall.
- Four autopilot allies (Kapten with coral beret and star badge, Penembak with teal visor and long blaster, Perisai with gold armour and shield, Dokter with medical bag) stand behind the wall, aim at the nearest enemy, recoil, and flash their muzzle; each has a ground shadow and a name tag. Rose, Finger Heart, and large gifts arrive as distinct bosses (layered rose with crown, winged teal heart, gold gift chest) with orbit rings, aura, HP bars, and name plates. A leak drains the shield, a breach shakes/flashes the panel and ends the wave, and clearing all 45 seconds gives a bonus.
- Comment enemies are paper sticker bubbles with ink outline, hard shadow, tail, sender avatar and name, hit flash, and a small HP pip when damaged. Effects include glowing tracers, sparks, shock rings, damage and score floaters, confetti on boss kills, and a red vignette when the shield is under 30.
- The arena wraps in an ink cabinet frame with gold corner pins, a wave progress bar under the HUD, and a `LIVE` ticker strip for the feed. All canvas text stays at 20px or more on the 1080 stage and emoji-free.
- The arena state lives on the server (`src/core/serbu-komentar.js`) with tests, so the overlay survives a reload and the panel host stays in sync. The overlay only draws and runs the hosts; positions extrapolate from the 10 Hz server tick for smooth motion and clamp just above the wall so enemies never cover the HUD or allies.
- Two hosts share the same character assets: Host Game announces wave start, the 5-second warning, wave result, and breaches; Host Komentar dan Gift shows filtered viewer comments and thanks every gift. Gift thanks are spoken by the comment host voice, wave announcements by the Host Game voice; the same natural prosody and anti-collision rules as game 1 apply.
- Portrait 1080x1920: arena on the left, Host Game, Host Komentar, and ranking stacked on the right. Desktop and phone landscape use 1920x1080: arena on the left, host column in the middle, ranking card and start button on the far right. The start button moves out of the arena in landscape.
- The host panel (`themes/serbu-komentar/host.html`) shows wave status, score, wave count, enemy count, shield gauge, ranking, arena feed, the same persistent LIVE voice settings, and test buttons for five comments, Rose boss, Finger Heart boss, and a large gift boss.

## Tempel Live (per game)
- Each game owns its own Tempel Live panel: markup and `#liveBoard` in `themes/<id>/index.html`, styles in `overlay.css`, logic in `live-board.js`, and a "Tempel Live" section in that game's host panel. No shared global panel, so a new theme copies the pattern without touching the others.
- Server data: `state.boards` holds top 8 per category (`like`, `gift`, `comment`, `follow`, `share`, `active`), `state.recent` keeps the last 12 gift/chat/follow/share events, plus existing `totals`, `viewers`, `goals`. Missing `follows`/`shares` on old saved players count as zero.
- Default: enabled, Top Gift first then Top Like and so on, rotating every 8 seconds, 5 rows, bottom-right, light paper card, medium size, 100% opacity. Categories can be toggled (Top Like, Top Gift/Top Give, Top Komentar, Top Follow, Top Share, Top Paling Aktif, Total Live, Baru Saja, Target Live); Target Live hides itself when the theme has no goals.
- Card follows the sticker-zine system: ink border, hard offset shadow, display font for titles and numbers. Dark variant is ink surface with paper text. Small/medium/large only change the card width and type scale, never below 20px on the 1080 stage.
- Modes: rotate (one category per page, dots below), duo (two categories side by side), stack (all active categories in a 3-column grid with 3 rows each). In landscape the default bottom-right card leaves room for the host column and the start button; stack is intentionally large and listed as such in the host panel note.
- Viewer names and comments are inserted with `textContent` only. Rotating uses `setInterval` reset when settings change; reduced motion only drops dot transitions.

## PWA
- Same web codebase serves as an installable PWA: `public/pwa/manifest.webmanifest` (name "Live TikTok Game", `start_url: /games`, `display: standalone`, lang `id`, colors `#17131F` / `#F4E8D7`, icons 192, 512, maskable 512), generated paper-ink PNG icons, and `public/pwa/sw.js` with `Service-Worker-Allowed: /` and `no-cache` headers.
- Service worker only caches the static shell (`/games`, `/pwa/*`); navigation is network-first with `/games` as offline fallback; non-GET, `/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`, `/control`, `/panel` are never intercepted, so live data and the OBS/LIVE Studio capture stay fresh.
- `public/pwa/pwa.js` registers the worker on http(s), shows a "Pasang aplikasi" button only when the browser fires `beforeinstallprompt`, adds a short Add-to-Home-Screen hint for iOS on `/games`, and never adds the button on the overlay (`#stage`) so it is not captured on stream.
- Host panels link back to `/games` ("Pilih game") so dashboard and panel form one installable shell.


## Empat game live (upgrade visual, suara, host hidup)
- Daftar game aktif: **Vote Kebiasaan sehari-hari** (`meme-battle`), **Serbu Komentar** (`serbu-komentar`), **Lari Kilat** (`lari-kilat`), dan **Arena Neon** (`arena-neon`). `themes/template` dan `themes/template-3d` bertanda `"template": true` dan tidak tampil di `/games` atau `/api/themes`.
- Semua latar dan karakter digambar dengan canvas 2D (tanpa pustaka baru), latar statis di-cache sekali per ukuran, partikel dan suara diberi batas. Teks kanvas 20px atau lebih, tanpa emoji.
- **Vote Kebiasaan sehari-hari**: panggung kuis TV dengan lampu sorot bergerak (`.fx-layer` z-index 1 di atas latar, di bawah papan), kartu masuk dengan animasi bagi 3D, cincin waktu conic-gradient pada timer vote, percikan konfeti canvas saat kartu menang, seri, Rose, Finger Heart, dan peringkat. SFX `deal` `tick` `vote` `win` `lose` `tie` `rank` `finish` `rose` `heart` plus musik tema.
- **Serbu Komentar**: selain arena yang sudah ada, ditambah kombo beruntun (`COMBO xN` di kanvas, reset saat perisai bocor atau gelombang selesai), hit-stop slow motion 650 ms plus garis kecepatan dan kilatan saat bos tumbang, ledakan lebih ramai (konfeti bos), SFX `wave` `shot` `hit` `combo` `boom` `boss` `shield` `lose` `win` `finish`, dan musik tema. Bentuk state server tidak berubah.
- **Lari Kilat**: endless runner 3 jalur; kota senja paralaks dua lapis, jalan perspektif, rintangan `LOMPAT`/`GESER`, koin berlabel nama pengirim, pelari geometri dengan topi dan headphone. Komentar menjatuhkan koin, Rose memberi perisai 14 dtk, Finger Heart memberi magnet 14 dtk, hadiah besar memberi turbo. Larian 45 dtk lalu kartu hasil 6 dtk. Panel kiri di atas panggung, HUD `SKOR`, `KOIN`, timer, lencana `PERISAI/MAGNET/TURBO`.
- **Arena Neon**: arena lingkaran neon miring dengan grid dan cincin putus-putus, inti bercahaya berisi energi (100 tenaga), empat penjaga mengorbit dan menembak otomatis, musuh obrolan poligon neon dari tepi, bos Rose/Finger Heart/Hadiah berbentuk hexagon dengan HP bar. Gelombang 40 dtk istirahat 5 dtk. Efek tracer, gelombang kejut, ledakan, getaran, slow motion saat bos tumbang, latar grid di-cache. HUD `SKOR`, `GELOMBANG`, `INTI`, timer.
- **Host hidup** (`public/sdk/host-life.js`): kanvas `.face-life` di atas wajah pada gambar host yang ada, kedip acak 2-6 dtk (kadang kedip ganda), mulut membuka mengikuti amplitudo suara asli, pandangan bergeser halus, dan gestur seluruh tubuh `wave/cheer/warn/thanks/ask` via Web Animations API. Durasi napas `.host-breathe`/`.comment-breathe` diacak 3.1-4.4 dtk agar tidak seragam. Semua menghormati `prefers-reduced-motion`.
- **Suara TTS** (`public/sdk/voice-fx.js`): antrean TTS lewat Web Audio dengan high-pass, low-pass, shelving, peaking, kompresor, dan gema pendek; preset laki-laki lebih bulat, perempuan lebih terang; tingkat kelembutan 0-100 dan tombol matikan di panel host. Musik mengecil saat host bicara (`duckMusic`). Tanpa Web Audio jatuh ke elemen `Audio` biasa. Server TTS memecah kalimat panjang menjadi maksimal 3 frasa dengan jeda pendek dan kontur nada frasa akhir.
- **SFX dan musik**: bank buatan sendiri di `themes/<id>/assets/sfx` (23 nama) dan `assets/music` (1 lagu per tema), dibuat `tools/make-audio.mjs` dengan ffmpeg MP3. `public/sdk/audio.js` memutar lewat Web Audio dengan batas 4 suara bersamaan (6 untuk prioritas), cooldown per nama, variasi pitch, dan musik loop.
- **Panel host**: keempat game punya panel host sendiri di `/panel`; `/control/` diarahkan ke `/panel`. Semua punya pengaturan suara baru `voiceFx` dan `voiceSoftness` selain pengaturan yang sudah ada, serta Tempel Live per game.
- **Layout**: portrait 1080x1920 dan landscape 1920x1080 untuk keempat game. Game 1 memakai papan kartu; game 2-4 memakai panggung `.arena-panel` kiri dengan host di kanan.


## Arc match, progresi, telemetri, dan runtime bersama
- **Arc match**: Serbu Komentar berjalan 5 gelombang lalu masuk fase `ranking` 10 detik dan match baru (papan pemain direset, `matchNo` naik). Arena Neon sama, ditambah bos inti di gelombang 5 (`finalBoss`, HP 30 + 4 per match), musuh `split` yang pecah menjadi dua mini, musuh `armor` yang hanya bisa ditembus saat sudutnya sejajar penjaga, dan boost penjaga 12 detik dari gift. Lari Kilat: 3 larian per match di tiga biome (Kota Senja, Jembatan Neon, Hujan Meteor dengan tint langit dan hujan meteor di kanvas), kartu hasil 6 detik, lalu ranking 10 detik. Vote Kebiasaan sehari-hari tetap 3 ronde lalu ranking 12 detik.
- **Progresi** (`src/core/progression.js`): total poin sepanjang masa per penonton dan jumlah match disimpan ke `data/progression-<theme>.json` dengan simpan tertunda (800 ms) dan `flush()` saat ganti theme/mati. Hanya kenaikan poin yang dihitung; papan baru (semua poin turun) mereset pembaca tanpa menghapus total. Papan peringkat sepanjang masa tampil di panel host lewat `public/sdk/host-stats.js`.
- **Telemetri** (`src/core/telemetry.js`): jendela bergulir 60 detik untuk interaksi per menit dan penonton aktif, plus hitungan match selesai, gelombang tertinggi, gift, komentar, dan alasan akhir. Dikirim di `state.telemetry` dan ditampilkan di panel statistik host.
- **Runtime overlay bersama** (`public/sdk/game-runtime.js`): `createStage` (skala panggung, DPR berbatas 2 dan anggaran piksel 2.6e6, `?safe`), `createHosts` (gelembung, gestur, HostLife, pin), `createRanking`, `createEffects` (percikan, cincin, angka melayang dengan batas), filter komentar dan `sfx`. Serbu, Lari, dan Arena memuatnya sebelum `overlay.js`, sehingga perbaikan cukup di satu tempat.
- **Warm-up**: suara pengumuman game ditahan sampai koneksi LIVE tersambung, ada event/tes penonton, atau host menekan tombol game. Autopilot dan visual tetap berjalan. Komentar angka (`1`, `pilih 2`) hanya dianggap suara di game Vote; di arena angka biasa tetap menjadi musuh/koin.
- **Keamanan dan aset**: WebSocket menolak Origin asing; perintah `control` butuh `controlToken` bila diisi. `/api/theme-files?theme=<id>` memungkinkan overlay yang dibuka langsung dari path tema memuat musik/SFX temanya sendiri, bukan aset theme aktif.
