# GameTikApp

[![CI](https://github.com/rzzroza/GameTikApp/actions/workflows/ci.yml/badge.svg)](https://github.com/rzzroza/GameTikApp/actions/workflows/ci.yml)
[![Mobile app](https://github.com/rzzroza/GameTikApp/actions/workflows/mobile.yml/badge.svg)](https://github.com/rzzroza/GameTikApp/actions/workflows/mobile.yml)
[![Rilis terbaru](https://img.shields.io/github/v/release/rzzroza/GameTikApp?label=rilis)](https://github.com/rzzroza/GameTikApp/releases/latest)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-3c873a)](https://nodejs.org)
[![Lisensi MIT](https://img.shields.io/badge/lisensi-MIT-blue)](LICENSE)

Game LIVE interaktif untuk TikTok LIVE. Server Node menerima komentar, like, dan gift, lalu overlay 1080x1920 bereaksi secara real time melalui theme game. Proyek ini menyertakan dua game siap pakai, panel host, PWA, aplikasi Android, dan proyek iOS.

| Game | Theme | Ringkasan |
|---|---|---|
| **MBG vs SAWIT** | `themes/mbg-sawit` | Game 3D dua warung tanpa ronde dan tanpa pemenang. Komentar `mbg`/`sawit` memasukkan penonton, role penjual dan asisten bertukar otomatis. |
| **Vote Kebiasaan sehari-hari** | `themes/meme-battle` | Kuis 3 ronde per match. Penonton memilih kartu lewat komentar angka, lalu peringkat tampil dan match baru dimulai. |

Semua teks game, suara, dan panel host berbahasa Indonesia. Overlay 3D MBG vs SAWIT memakai Three.js yang sudah terpasang (`three`), tanpa dependency tambahan saat game berjalan.

## Fitur

- Autopilot penuh di server: state ronde, skor, role, gift, dan pemilih suara tetap sinkron walau overlay dimuat ulang.
- Panel host di `/panel` untuk koneksi TikTok LIVE, pengaturan suara, statistik, progresi, Tempel Live (Vote Kebiasaan), alat tes, dan editor gift custom (MBG vs SAWIT).
- Dashboard pemilih game di `/games`.
- Overlay aman untuk OBS dan LIVE Studio: `?safe`, teks minimal 20px, pause saat tab tersembunyi, batas DPR `2.6e6`, data penonton lewat `textContent`.
- TTS Indonesia (`id-ID-GadisNeural` dan `id-ID-ArdiNeural`), efek Web Audio, host hidup, SFX, dan musik.
- PWA installable, aplikasi Android dengan pembaruan APK dari GitHub Releases, dan IPA unsigned iOS yang dibangun lewat GitHub Actions.
- CI menjalankan seluruh tes di setiap push dan pull request. Workflow mobile membangun APK bertanda tangan dan IPA unsigned.

## Arsitektur

```text
TikTok LIVE (gift, like, chat, join/follow/share)
        |
        v
Konektor langsung (tiktok-live-connector)
        |
        v
Server Node (src/server.js)
  - normalisasi event -> rules -> engine -> session
  - game state MBG vs SAWIT / Vote Kebiasaan
  - TTS, progresi, telemetri
  - HTTP + WebSocket (/ws)
        |
        +--> /overlay (theme aktif, 1080x1920)
        +--> /panel   (host panel theme aktif)
        +--> /games   (dashboard theme)
        +--> aplikasi Android / PWA iOS (WebView ke server)
```

Server adalah satu-satunya sumber state dan halaman web. Di Android dan iOS, server Node yang sama dijalankan otomatis di dalam aplikasi (lewat `@capawesome/capacitor-nodejs`) memakai folder data aplikasi, sehingga aplikasi bisa langsung dipakai tanpa VPS, PC, atau Termux. Mode server eksternal (VPS/LAN) tetap tersedia lewat **Gunakan server lain**.

## Struktur repo

| Path | Isi |
|---|---|
| `src/server.js` | HTTP/WebSocket, koneksi TikTok LIVE, rute `/games`, `/panel`, `/overlay`, ekspor `ready` untuk server tertanam |
| `src/core/` | Pipeline event, sesi, progresi, telemetri, TTS, aturan umum, `mbg-sawit.js`, `meme-battle.js` |
| `src/providers/` | Sumber event: konektor langsung, TikFinity, demo, manager reconnect |
| `themes/mbg-sawit/` | Overlay 3D, host panel, konten menu dan bobot sawit, theme, aset |
| `themes/meme-battle/` | Overlay 2D, host panel, 240 situasi, kartu cadangan, theme, aset |
| `themes/template/`, `themes/template-3d/` | Kerangka kosong untuk theme baru (tidak tampil di `/games`) |
| `public/games.html` | Dashboard pemilih game |
| `public/sdk/` | SDK overlay: `kit.js`, `scene.js`, `scene3d.js`, `stage3d.js`, `fx.js`, `audio.js`, `voice-fx.js`, `host-life.js`, `hud.js`, `live-board.js`, `host-stats.js` |
| `public/pwa/` | Manifest, service worker, tombol pasang PWA, pemeriksa pembaruan aplikasi |
| `mobile/` | Proyek Capacitor Android dan iOS, server Node tertanam (`mobile/runtime`, `mobile/www/nodejs`), layar pembuka lokal, keystore sideload |
| `tools/` | `make-audio.mjs`, `write-app-config.mjs`, `prepare-mobile-node.mjs`, `preview.mjs`, utilitas aset |
| `.github/workflows/` | `ci.yml` (tes) dan `mobile.yml` (APK, Release, IPA unsigned) |
| `test/` | Tes aturan game, server, PWA, aplikasi mobile, dan soak |

## Prasyarat

- Node.js 20 atau lebih baru
- pnpm (disarankan) atau npm
- Untuk build native: JDK 21 dan Android SDK (Android), macOS dengan Xcode (iOS)
- Untuk utilitas aset: `uv` dan ffmpeg

## Mulai cepat

```bash
pnpm install        # atau: npm install
pnpm start          # server di http://localhost:3939
pnpm preview        # autopilot lokal tanpa menyambung ke room TikTok
pnpm test           # seluruh tes
```

Buka:

- `http://localhost:3939/` atau `/games` - dashboard pemilih game
- `http://localhost:3939/panel` - panel host game aktif
- `http://localhost:3939/overlay` - layar game aktif
- `http://localhost:3939/control` - redirect ke `/panel`

Game langsung berjalan autopilot walau username TikTok belum diisi. Untuk menerima komentar dan gift sungguhan, buka panel host, isi username TikTok, lalu klik **Sambung**.

## Konfigurasi

Nilai bawaan ada di `config.json`. Perubahan dari panel host disimpan ke `data/settings.json` dan menimpa `config.json`. Folder `data/` tidak di-commit.

```json
{
  "host": "127.0.0.1",
  "port": 3939,
  "theme": "mbg-sawit",
  "provider": "connector",
  "tiktokUsername": "",
  "autoConnect": true,
  "signApiKey": "",
  "allowLan": false
}
```

| Kunci / env | Keterangan |
|---|---|
| `host`, `HOST` | Alamat listen. Bisa satu alamat atau daftar dipisah koma. Bawaan `127.0.0.1`. |
| `port`, `PORT` | Port HTTP/WebSocket. Bawaan `3939`. |
| `theme` | Theme aktif: `mbg-sawit` atau `meme-battle`. Bisa diganti lewat `/games`. |
| `provider` | Sumber live. UI host memakai `connector` (konektor langsung). `tikfinity` dan `auto` tetap didukung di konfigurasi server. |
| `tiktokUsername` | Username TikTok tanpa `@`. Kosong berarti autopilot tanpa event TikTok. |
| `autoConnect` | Menyambung otomatis saat server start bila username dan provider tersedia. |
| `signApiKey`, `EULER_API_KEY` | Opsional. Key gratis Euler Stream bila koneksi langsung kena batas laju. |
| `allowLan`, `KIT_ALLOW_LAN` | `true`/`1` membuka server untuk perangkat di LAN tepercaya. |
| `controlToken`, `KIT_CONTROL_TOKEN` | Token host. Bila diisi, panel host dan API kontrol wajib membawa token yang sama. |
| `KIT_THEMES_DIR` | Folder theme proyek lain, diprioritaskan di atas `themes/`. |
| `KIT_DATA_DIR` | Folder data (setting, sesi, cache TTS). Bawaan `data/`. |
| `KIT_CONFIG` | File konfigurasi proyek yang menimpa `config.json`. |

Catatan koneksi langsung: konektor memakai pencarian room publik TikTok dan melewati rute Euler untuk room-id/status live karena rute itu membutuhkan paket berbayar. Setelah tersambung, room id terakhir diingat di memori. Bila koneksi putus, server mencoba ulang dengan jeda bertahap 2 sampai 30 detik dan melewati percobaan menggantung setelah `connectTimeoutSeconds` (bawaan 45 detik). Saat akun belum live, status menampilkan `@username belum live` dan server mencoba ulang otomatis.

## Aturan game

### MBG vs SAWIT

- Dua warung: **Warung MBG** di kiri dan **Warung SAWIT** di kanan. Tidak ada ronde dan tidak ada pemenang; skor berjalan terus.
- Penonton masuk warung lewat kata `mbg` atau `sawit` di komentar (kata berdiri sendiri, huruf besar kecil bebas). Penonton bisa pindah warung kapan saja. Komentar setelah masuk memberi isi ke warung saat itu.
- Komentar di Warung MBG memberi satu menu acak dari 24 menu Indonesia (`themes/mbg-sawit/content/menu.json`).
- Komentar di Warung SAWIT memberi sawit atau minyak acak dengan bobot 1, 2, 3, 4, 5, atau 10 kg (`themes/mbg-sawit/content/game.json`). Total kg tampil di layar.
- **Role**: Penjual MBG adalah host. **Asisten** adalah penonton dengan total koin gift terbanyak. **Penjual SAWIT** adalah penonton dengan komentar terbanyak dari warung mana pun. Kedua role bisa bertukar saat ada penonton lain yang menyalip.
- **Gift custom** diatur di panel host: nama, ID gift, aksi, dan nilai. Aksi yang tersedia:
  - `portion`: menambah porsi menu MBG (atau item SAWIT bila pengirim di warung SAWIT).
  - `double`: menambah dua kali nilai.
  - `special`: menambah paket spesial (minyak spesial untuk SAWIT).
  - `sabotage`: mengurangi item warung lawan sebanyak nilai.
- Gift yang dikirim sebelum memilih warung otomatis masuk Warung MBG. Gift yang tidak ada di daftar custom tetap dihitung untuk role Asisten.
- Bawaan: Rose (`5655`, `portion`, nilai 3) dan Finger Heart (`5487`, `sabotage`, nilai 2). Perubahan gift disimpan ke `data/game-gifts-mbg-sawit.json` dan berlaku tanpa restart.

### Vote Kebiasaan sehari-hari

- Satu match = 3 ronde. Tiap ronde: persiapan 3 detik, vote 20 detik, hasil 5 detik. Setelah ronde ke-3 tampil peringkat 12 detik, lalu match baru dimulai otomatis.
- Tiap ronde: 1 situasi + 4 kartu. Ronde 1 memakai situasi level 1, ronde 2 level 2, ronde 3 level 3. Ada 80 situasi per level (240 total); tas diacak ulang per level tanpa mengulang situasi terakhir.
- Vote memakai komentar angka saja (`1` sampai `4`, atau `5` bila kartu kelima sudah ada). Satu suara per orang per ronde; suara pertama yang dipakai. Vote di luar fase vote diabaikan.
- Kartu dengan suara terbanyak menang. Tiap pemilih kartu pemenang mendapat 1 poin. Bila seri, semua kartu dengan suara terbanyak menang dan pemilihnya tetap mendapat 1 poin. Tanpa suara berarti tanpa poin.
- Peringkat memakai total poin; poin sama berarti peringkat sama.
- **Gift** (hanya saat fase vote, maksimal sekali per ronde per jenis; pengirim tidak mendapat poin):
  - **Rose** (id `5655`, nama `rose`/`mawar`): ganti seluruh kartu dengan 4 kartu baru, kosongkan vote, mulai vote 20 detik lagi.
  - **Finger Heart** (id `5487`, nama `finger heart`/`fingerheart`/`jari hati`): tambah kartu ke-5. Vote dan timer tidak direset.
- Tidak ada taruhan atau mekanik judi.

## Mengganti konten

File konten dibaca saat theme diaktifkan atau server dijalankan ulang. Gift custom MBG vs SAWIT dapat diubah langsung dari panel host tanpa restart.

### Vote Kebiasaan sehari-hari (`themes/meme-battle/content/`)

`situations.json` berisi array situasi bertingkat:

```json
{
  "id": "s01",
  "level": 1,
  "text": "Bangun tidur, HP menunjukkan pukul 07.15 padahal kelas mulai...",
  "options": [
    { "id": "s01a", "text": "Langsung lompat dari kasur" },
    { "id": "s01b", "text": "Cek dulu, mungkin masih mimpi" }
  ]
}
```

- `level` 1 sampai 3 menentukan situasi tiap ronde. Setiap level berisi 80 situasi.
- Setiap situasi punya 8 `options` dengan `id` unik. Empat kartu per ronde diambil dari pilihan situasi itu tanpa mengulang; Rose mengambil empat pilihan baru dari situasi yang sama.
- `cards.json` adalah kartu cadangan teks polos (`id`, `text`, tanpa emoji atau field warna) untuk situasi kustom yang opsiNya kurang.
- `game.json` mengatur durasi fase, jumlah ronde, jumlah kartu, dan pemetaan gift:

```json
{
  "prepMs": 3000,
  "voteMs": 20000,
  "resultMs": 5000,
  "rankingMs": 12000,
  "rounds": 3,
  "cardsPerRound": 4,
  "extraCards": 1,
  "gifts": {
    "shuffle": { "names": ["rose", "mawar"], "ids": ["5655"], "label": "Rose" },
    "extraCard": { "names": ["finger heart", "fingerheart", "jari hati"], "ids": ["5487"], "label": "Finger Heart" }
  }
}
```

Gift dikenali dari `id` atau `names` (huruf kecil, spasi dirapikan). Kunci efek hanya `shuffle` dan `extraCard`. Aturan visual kit ada di `theme.json`, sedangkan aturan game cukup di `game.json`.

### MBG vs SAWIT (`themes/mbg-sawit/content/`)

- `menu.json`: array 24 nama menu Indonesia. Minimal satu menu wajib ada.
- `game.json`:

```json
{
  "weights": [1, 2, 3, 4, 5, 10],
  "gifts": [
    { "id": "5655", "name": "Rose", "action": "portion", "amount": 3, "label": "Rose: 3 porsi" },
    { "id": "5487", "name": "Finger Heart", "action": "sabotage", "amount": 2, "label": "Finger Heart: sabotase 2 item" }
  ]
}
```

`weights` adalah bobot sawit/minyak dalam kg. `action` berisi `portion`, `double`, `special`, atau `sabotage`; `amount` dibatasi 1 sampai 100. Gift dari panel host disimpan ke `data/game-gifts-mbg-sawit.json` dan menimpa daftar bawaan saat server menyala. Teks suara ada di `themes/mbg-sawit/theme.json`.

## Suara, SFX, dan host hidup

- Hanya memakai voice Indonesia: `id-ID-GadisNeural` (perempuan) dan `id-ID-ArdiNeural` (laki-laki). Prosody diatur di `theme.json` bagian `voice.voices.female` dan `voice.voices.male`.
- Host Game default laki-laki dan Host Komentar dan Gift default perempuan; keduanya bisa ditukar terpisah di panel host.
- TTS diputar lewat `public/sdk/voice-fx.js` dengan filter hangat, kompresor Web Audio, preset laki-laki/perempuan, dan pengecilan musik saat host bicara. Kalimat panjang dipecah di server menjadi maksimal 3 frasa pendek.
- Panel host menyimpan pengaturan suara di server: pilihan voice, jeda baca komentar, host membaca komentar, anti-bentrok, suara pengumuman game dan gift, volume, `voiceFx`, dan `voiceSoftness` (0 sampai 100).
- Angka pada kalimat suara dibaca sebagai kata bahasa Indonesia. Ucapan gift dan terima kasih dibacakan Host Komentar dan Gift; pengumuman Rose/Finger Heart dibacakan Host Game.
- Host membaca komentar yang lolos filter: bukan angka vote, bukan tautan, bukan hanya emoji/angka, maksimal 90 karakter. Saat anti-bentrok aktif, komentar dilewati bila pengumuman lain sedang berbunyi atau menunggu.
- TTS memakai layanan Microsoft Edge (butuh internet). Bila `voice.fallback` diisi `"local"` di Windows, sistem memakai suara Indonesia bawaan Windows saat layanan gagal.
- SFX dan musik ada di `themes/<id>/assets/sfx` dan `assets/music`, dibuat dengan `node tools/make-audio.mjs`, diputar `public/sdk/audio.js` dengan cooldown dan batas suara bersamaan.
- Host memakai `public/sdk/host-life.js` untuk lapisan wajah hidup dan gestur per momen.

## Overlay, PWA, dan tampilan

- Di HP portrait, kanvas 1080x1920 diskalakan memenuhi layar. Overlay Vote Kebiasaan di desktop dan HP landscape otomatis memakai kanvas 1920x1080. Overlay 3D MBG vs SAWIT memakai panggung portrait 1080x1920.
- Semua ikon UI berupa bentuk, badge, dan tipografi tanpa emoji. Teks utama minimal 20px dan dijaga di area aman (`?safe`).
- Tombol **Layar penuh + suara** meminta fullscreen, membuka izin audio, dan mengaktifkan wake lock bila didukung browser.
- **PWA**: buka lewat HTTPS atau `localhost`, lalu gunakan tombol **Pasang aplikasi** atau menu **Tambah ke layar utama**. `public/pwa/sw.js` hanya meng-cache shell statis `/games` dan `/pwa/`; rute live (`/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`, `/panel`) tidak pernah di-cache.
- **Tempel Live** (khusus Vote Kebiasaan): atur panel Tempel Live di `/panel` untuk menampilkan Top Like, Top Gift, Top Komentar, Top Follow, Top Share, Paling Aktif, Total Live, Baru Saja, dan Target Live di overlay. Pengaturan tersimpan per game dan berlaku tanpa reload overlay.

## Aplikasi Android dan iOS

Aplikasi mobile membawa server Node dan halaman game di dalamnya. Saat dibuka, aplikasi menyalakan server lokal (`127.0.0.1:3939`) lalu membuka `/games`; data pengaturan dan sesi disimpan di folder data aplikasi.

- **Android**: unduh APK terbaru dari halaman [Releases](https://github.com/rzzroza/GameTikApp/releases/latest), pasang, lalu buka **GameTikApp**. Tombol **Perbarui aplikasi** muncul bila ada build lebih baru. Tombol **Ganti server** membuka ulang layar pembuka tanpa menghapus pengaturan server.
- **iOS**: IPA unsigned tersedia sebagai artifact workflow **Mobile app** di GitHub Actions untuk dipasang dengan AltStore atau Sideloadly. PWA lewat Safari tetap bisa dipakai untuk server eksternal.
- **Server lain**: pilih **Gunakan server lain** di layar pembuka untuk memakai server VPS/LAN seperti sebelumnya, lalu **Kembali ke server lokal** untuk memakai server tertanam lagi. Token host disimpan terpisah per server.
- **Keamanan**: pembaruan hanya menerima aset APK rilis dari repo ini. Tombol pembaruan dan ganti server tidak tampil di overlay.

Untuk pengembangan native: JDK 21 dan Android SDK untuk Android, macOS dengan Xcode 15 atau lebih baru untuk iOS. Runtime Node iOS diunduh oleh `node node_modules/@capawesome/capacitor-nodejs/scripts/postinstall.js` di macOS. Keystore sideload ada di `mobile/android/keystore/sideload.keystore` (hanya untuk sideload, bukan Play Store).

### Build dan rilis

Workflow `.github/workflows/mobile.yml` berjalan otomatis saat push ke `main` yang menyentuh folder/berkas terkait mobile, atau lewat `workflow_dispatch`:

1. Menjalankan seluruh tes.
2. Membangun APK release dengan `versionCode` dari nomor run GitHub dan `versionName` `2.0.0-build.N`.
3. Menerbitkan GitHub Release `v2.0.0-build.N` dengan aset `gametikapp-2.0.0-build.N.apk`.
4. Membangun IPA unsigned di job macOS sebagai artifact workflow.

APK ditandatangani dengan keystore sideload yang sudah di-commit di `mobile/android/keystore/sideload.keystore`. Kunci ini hanya untuk sideload dan pembaruan antar-build repo ini, bukan untuk Google Play Store.

Untuk pengembangan lokal:

```bash
pnpm mobile:config  # tulis mobile/www/config.js dari APP_SERVER_URL
pnpm mobile:prepare # siapkan server Node tertanam di mobile/www/nodejs
pnpm mobile:sync    # tulis config, siapkan server Node, lalu npx cap sync
```

## Deploy dan live dari HP

Server bisa berjalan di VPS, PC, laptop, atau HP Android lewat Termux. Untuk LAN, aktifkan `allowLan: true` atau isi `host` dengan alamat LAN. Untuk akses publik, letakkan server di belakang reverse proxy HTTPS; WebSocket aman hanya tersedia lewat HTTPS.

Contoh Caddy di VPS:

```text
domainmu.example.com {
    reverse_proxy 127.0.0.1:3939
}
```

Live tanpa OBS dan PC memakai fitur **Mobile gaming / Bagikan layar** di aplikasi TikTok:

1. Jalankan server di tempat yang bisa diakses HP (VPS HTTPS atau Termux).
2. Buka `/games?token=...` di HP untuk mengisi username TikTok dan memilih game, lalu buka `/overlay`.
3. Tekan **Layar penuh + suara** agar audio diizinkan dan layar tetap menyala.
4. Buka TikTok, pilih **LIVE > Mobile gaming / Bagikan layar**, mulai live, lalu kembali ke game.
5. Tekan **Putus** di panel host setelah selesai bila perlu.

Catatan: opsi Mobile gaming tidak tersedia di semua akun/region. Audio TTS diputar browser dan belum tentu ikut terekam saat bagikan layar. Di Termux, jalankan `pkg install nodejs`, lalu `pnpm install && pnpm start`.

### Live dengan OBS atau LIVE Studio

1. Buka `/overlay?safe` untuk memastikan teks aman, atau `/overlay` untuk layar penuh.
2. Tambahkan jendela browser overlay ke OBS atau LIVE Studio. Untuk OBS ke LIVE Studio, pakai OBS Virtual Camera.
3. Buka `/panel` di perangkat lain untuk mengatur koneksi TikTok LIVE, suara, dan tes. Server harus tetap berjalan selama live.

### Live dari HP dengan server tertanam

1. Buka aplikasi **GameTikApp**; server lokal menyala otomatis dan halaman `/games` terbuka.
2. Buka `/panel`, isi username TikTok, lalu klik **Sambung**.
3. Buka `/overlay` di perangkat kedua di jaringan yang sama (isi `host: "0.0.0.0"` dan `allowLan: true` di pengaturan server lokal) atau tampilkan overlay di perangkat yang sama.
4. Untuk live tanpa OBS, pakai **LIVE > Mobile gaming / Bagikan layar** di aplikasi TikTok, lalu kembali ke `/overlay` dan tekan **Layar penuh + suara**.

Di iOS, server tertanam ada di IPA unsigned; PWA hanya membuka server eksternal.

## Pengembangan

### Script

| Perintah | Fungsi |
|---|---|
| `pnpm start` | Menjalankan server produksi di port 3939 |
| `pnpm dev` | Server dengan watch mode |
| `pnpm preview` | Autopilot lokal dengan folder data sementara |
| `pnpm test` | Menjalankan seluruh tes `node --test` |
| `pnpm mobile:config` | Menulis `mobile/www/config.js` dari `APP_SERVER_URL` |
| `pnpm mobile:prepare` | Menyiapkan server Node tertanam di `mobile/www/nodejs` |
| `pnpm mobile:copy` | Tulis config, siapkan server, lalu `cap copy` |
| `pnpm mobile:sync` | Tulis config, siapkan server, lalu `cap sync` |
| `pnpm assets:cut` | Memotong sprite sheet dengan `tools/cut-sheet.py` |
| `pnpm assets:alpha` | Menghapus latar belakang gambar dengan `tools/black-to-alpha.py` |

### Tes

```bash
pnpm test
```

Cakupan utama:

- `test/meme-battle.test.js` dan `test/meme-battle-server.test.js`: fase vote, pemenang/seri, Rose, Finger Heart, konten bertingkat, panel host, dan state server.
- `test/mbg-sawit.test.js` dan `test/mbg-sawit-server.test.js`: menu, bobot sawit, role, gift custom, panel host, overlay Three.js, dan reset/jeda.
- `test/app-update.test.js` dan `test/mobile-url.test.js`: updater APK, validasi URL, dan layar pembuka mobile.
- `test/pwa.test.js`: manifest, service worker, dan penjaga overlay.
- `test/tts.test.js`: voice `id-ID`, prosody, cache, dan kelengkapan voice kedua game.
- `test/core.test.js`, `test/engine.test.js`, `test/progression.test.js`, `test/soak.test.js`, `test/game-overlays.test.js`: pipeline event, progresi, telemetri, soak 2 jam, dan kepatuhan overlay.

### Konvensi theme

- Theme baru disalin dari `themes/template` (2D) atau `themes/template-3d` (3D), lalu didaftarkan di `config.json` atau dipilih di `/games`.
- Jangan mengubah `src/` atau `public/sdk/` untuk kebutuhan satu theme; taruh logika khusus di `theme.js`.
- Data penonton selalu masuk DOM lewat `textContent` atau escaping, bukan `innerHTML`.
- Jangan commit `data/`, `assets/raw/`, token, atau key.
- Semua kunci theme dijelaskan di `themes/template/theme.json`, `themes/template-3d/theme.json`, dan `DESIGN.md`.

## Troubleshooting

| Masalah | Periksa |
|---|---|
| Panel host bilang "Belum tersambung" atau "@username belum live" | Isi username TikTok tanpa `@`, klik **Sambung**, cek bagian Aktivitas. Pastikan akun sedang live. |
| Vote tidak masuk | Pastikan fase vote berjalan, komentar hanya angka `1` sampai `5`, dan penonton belum vote di ronde itu. |
| Rose/Finger Heart tidak berefek | Hanya berlaku saat fase vote dan sekali per jenis per ronde. Cocokkan nama/id gift di `content/game.json`. |
| Komentar MBG vs SAWIT tidak menambah warung | Pastikan komentar berisi kata `mbg` atau `sawit`. Gift mengikuti daftar di panel host atau `content/game.json`. |
| Peran asisten/penjual SAWIT tidak bertukar | Asisten mengikuti total koin gift terbanyak; penjual SAWIT mengikuti jumlah komentar terbanyak. |
| Suara tidak keluar di HP | Tekan **Layar penuh + suara** sekali; naikkan volume media; pastikan server bisa mengakses internet untuk TTS. |
| Layar terpotong di desktop | Game memakai rasio 9:16; gunakan layar portrait atau jendela sempit. |
| `403 Forbidden host` | Buka lewat `localhost`/`127.0.0.1`, isi `allowLan: true` untuk LAN, atau akses lewat domain HTTPS di belakang reverse proxy. |
| Aplikasi Android/iOS tidak membuka server lokal | Pastikan build memuat `mobile/www/nodejs` (jalankan `pnpm mobile:prepare` sebelum build). Tekan **Coba lagi** atau **Gunakan server lain**. |

## Kredit dan lisensi

Dibangun di atas [TikTok Live Kit](https://github.com/duycuf/tiktok-live-kit) (MIT). Situasi, kartu, menu, dan aset gambar dapat diganti bebas. Lisensi proyek ini: MIT, lihat [LICENSE](LICENSE).
