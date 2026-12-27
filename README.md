# Live Game: MBG vs SAWIT dan Vote Kebiasaan sehari-hari

[![CI](https://github.com/duycuf/tiktok-live-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/duycuf/tiktok-live-kit/actions/workflows/ci.yml)
[![Mobile app](https://github.com/duycuf/tiktok-live-kit/actions/workflows/mobile.yml/badge.svg)](https://github.com/duycuf/tiktok-live-kit/actions/workflows/mobile.yml)
[![Rilis terbaru](https://img.shields.io/github/v/release/duycuf/tiktok-live-kit?label=rilis)](https://github.com/duycuf/tiktok-live-kit/releases/latest)

Dua game autopilot untuk TikTok LIVE, dibangun di atas TikTok Live Kit. Server Node menerima komentar, like, dan gift dari TikTok LIVE, lalu overlay 1080×1920 bereaksi lewat tema game. Tersedia juga PWA dan aplikasi Android serta iOS.

- **MBG vs SAWIT** (`themes/mbg-sawit`): game 3D dua warung tanpa ronde dan tanpa pemenang. Warung MBG di kiri, Warung SAWIT di kanan. Komentar `mbg` atau `sawit` memasukkan penonton ke warung dan bisa pindah kapan saja. Komentar di Warung MBG memberi satu menu acak dari 24 menu Indonesia. Komentar di Warung SAWIT memberi sawit atau minyak 1, 2, 3, 4, 5, atau 10 kg. Penjual MBG adalah kamu, penjual SAWIT adalah penonton dengan komentar terbanyak, dan asisten di sampingmu adalah penonton dengan gift terbanyak. Kedua peran bisa bertukar terus.
- **Vote Kebiasaan sehari-hari** (`themes/meme-battle`): penonton membaca satu situasi lucu, memilih satu dari 4 kartu lewat komentar `1` sampai `4` (atau `5` setelah kartu kelima masuk), lalu pemilih kartu terbanyak dapat poin. Tiga ronde menjadi satu match, lalu peringkat tampil dan match baru mulai sendiri.

Semua teks game dan panel host berbahasa Indonesia. Layar 3D MBG vs SAWIT memakai Three.js yang sudah terpasang di proyek (`three`), tanpa library tambahan saat game berjalan.

## Daftar isi

- [Fitur](#fitur)
- [Isi repo](#isi-repo)
- [Menjalankan](#menjalankan)
- [Aturan MBG vs SAWIT](#aturan-mbg-vs-sawit)
- [Aturan Vote Kebiasaan sehari-hari](#aturan-vote-kebiasaan-sehari-hari)
- [Aplikasi Android dan iOS](#aplikasi-android-dan-ios)
- [Live dari HP tanpa OBS, PC, atau stream key](#live-dari-hp-tanpa-obs-pc-atau-stream-key)
- [Autopilot dan state di server](#autopilot-dan-state-di-server)
- [Mengganti konten](#mengganti-konten)
- [Suara, SFX, dan host hidup](#suara-sfx-dan-host-hidup)
- [Tampilan dan fullscreen](#tampilan-dan-fullscreen)
- [Konfigurasi](#konfigurasi)
- [Tes](#tes)
- [Troubleshooting](#troubleshooting)
- [Kredit](#kredit)

## Fitur

- Dua game siap pakai: MBG vs SAWIT 3D (aktif secara bawaan) dan Vote Kebiasaan sehari-hari 2D.
- Autopilot penuh di server: state ronde, skor, peran, dan gift tetap sinkron walau overlay dimuat ulang.
- Panel host di `/panel`: koneksi TikTok LIVE, pengaturan suara, statistik live dan progresi lintas match (Vote Kebiasaan), Tempel Live (Vote Kebiasaan), alat tes, dan editor gift custom MBG vs SAWIT.
- Dashboard pemilih game di `/games`.
- Overlay aman untuk OBS/LIVE Studio: `?safe`, teks minimal 20px, pause saat tab tersembunyi, batas DPR, data penonton lewat `textContent`.
- Suara TTS Indonesia (`id-ID-GadisNeural` dan `id-ID-ArdiNeural`), efek Web Audio, host hidup, SFX, dan musik.
- PWA installable, aplikasi Android dengan pembaruan APK dari GitHub Release, dan IPA unsigned iOS yang dibangun lewat GitHub Actions.

## Isi repo

| Path | Isi |
|---|---|
| `themes/mbg-sawit/index.html`, `overlay.css`, `overlay.js` | Layar game 3D `/overlay` (Three.js, kanvas 1080×1920) |
| `themes/mbg-sawit/host.html` | Panel host MBG vs SAWIT, termasuk editor gift custom |
| `themes/mbg-sawit/content/menu.json` | 24 menu MBG berbahasa Indonesia |
| `themes/mbg-sawit/content/game.json` | Bobot sawit (1, 2, 3, 4, 5, 10 kg) dan gift custom bawaan |
| `themes/mbg-sawit/theme.json` | Setelan theme, aturan gift, dan suara MBG vs SAWIT |
| `themes/meme-battle/index.html`, `overlay.css`, `overlay.js` | Layar game `/overlay` (kanvas 1080×1920) |
| `themes/meme-battle/host.html` | Panel host Vote Kebiasaan sehari-hari |
| `themes/meme-battle/content/situations.json` | 240 situasi lucu bertingkat level 1 sampai 3 (80 per level), masing-masing 8 pilihan |
| `themes/meme-battle/content/cards.json` | 20 kartu cadangan teks polos (tanpa emoji atau warna) |
| `themes/meme-battle/assets/host.png` | Host Game, karakter anime yang mengikuti alur ronde (440×740, latar transparan) |
| `themes/meme-battle/assets/host-comment.png` | Host Komentar dan Gift, karakter chibi yang membaca komentar dan mengucapkan terima kasih (440×468, latar transparan) |
| `themes/meme-battle/content/game.json` | Durasi fase, jumlah ronde, pemetaan gift |
| `themes/meme-battle/theme.json` | Setelan theme untuk kit (suara `id-ID-GadisNeural` + prosody, aturan gift) |
| `themes/template/`, `themes/template-3d/` | Kerangka kosong untuk membuat tema baru (tersembunyi dari `/games`) |
| `src/core/mbg-sawit.js` | Aturan game MBG vs SAWIT (state di server, tanpa ronde) |
| `src/core/meme-battle.js` | Aturan game dan autopilot Vote Kebiasaan (state di server) |
| `src/core/` | Pipeline event, sesi, progresi, telemetri, TTS, dan aturan umum |
| `src/server.js` | HTTP/WebSocket, koneksi TikTok LIVE, rute `/games`, `/panel`, `/overlay` |
| `public/games.html` | Dashboard pemilih game di `/games` |
| `public/sdk/` | Overlay SDK: `kit.js`, `scene.js`, `scene3d.js`, `stage3d.js`, `fx.js`, `audio.js`, `voice-fx.js`, `host-life.js`, `hud.js`, `assets.js`, `geometry.js`, `live-sdk.js` |
| `public/sdk/voice-fx.js`, `public/sdk/host-life.js` | Efek suara TTS (preset laki-laki/perempuan) dan wajah/gestur host hidup |
| `public/sdk/live-board.js`, `public/sdk/host-stats.js` | Panel Tempel Live di overlay dan statistik/progresi di panel host (Vote Kebiasaan) |
| `public/pwa/` | Manifest, service worker, tombol pasang PWA, dan pemeriksa pembaruan aplikasi |
| `mobile/` | Proyek Capacitor Android dan iOS, layar pembuka lokal, serta keystore sideload |
| `.github/workflows/` | Workflow CI dan workflow build/rilis aplikasi mobile |
| `tools/make-audio.mjs` | Pembuat SFX dan musik bawaan game |
| `tools/write-app-config.mjs` | Penulis isian awal alamat server untuk build aplikasi |
| `docs/` | Panduan tema, aset, live, ide tema, dan aplikasi mobile (`docs/MOBILE-APP.md`) |
| `DESIGN.md` | Arah desain: palet kertas-tinta, tipografi, motif stiker, dan alasan tiap motion |
| `test/` | Tes aturan game, server, PWA, aplikasi mobile, dan soak |

## Menjalankan

Butuh Node.js 20 atau lebih baru.

```bash
pnpm install        # atau: npm install
pnpm start          # server di http://localhost:3939
pnpm preview        # pratinjau lokal tanpa menyambung ke room TikTok (data di folder temp)
pnpm test           # tes aturan game, server, PWA, dan aplikasi mobile
```

Buka:

- `http://localhost:3939/` atau `/games` → dashboard pemilih game
- `http://localhost:3939/panel` → panel host game aktif (tema tanpa `host.html` diarahkan ke `/games`)
- `http://localhost:3939/control` → diarahkan ke `/panel`
- `http://localhost:3939/overlay` → layar game aktif (bisa dibuka dari perangkat lain di jaringan yang sama bila `allowLan: true` di `config.json` atau `host` diisi alamat LAN)

Game langsung berjalan autopilot walau username TikTok belum diisi. Untuk menerima komentar dan gift sungguhan, isi username TikTok di panel host lalu klik **Sambung**.

## Aturan MBG vs SAWIT

- Dua warung: **Warung MBG** di kiri dan **Warung SAWIT** di kanan. Tidak ada ronde dan tidak ada pemenang; skor jalan terus.
- Penonton masuk warung lewat kata `mbg` atau `sawit` di komentar (huruf besar kecil bebas, kata harus berdiri sendiri). Bisa pindah warung kapan saja. Komentar setelah masuk apa saja dihitung dan memberi isi ke warung saat itu.
- Komentar di Warung MBG memberi **satu menu acak dari 24 menu Indonesia** (`content/menu.json`).
- Komentar di Warung SAWIT memberi **sawit atau minyak acak** dengan bobot **1, 2, 3, 4, 5, atau 10 kg**; total kg tampil di layar.
- **Peran**: Penjual MBG adalah kamu. **Asisten** di sampingmu adalah penonton dengan koin gift terbanyak. **Penjual SAWIT** adalah penonton dengan komentar terbanyak, dari warung mana pun. Kedua peran bisa berganti terus saat ada penonton lain yang menyalip.
- **Gift custom** diatur di panel host MBG vs SAWIT: tambah, ubah, atau hapus nama, ID gift, aksi, dan nilai. Aksi yang tersedia:
  - `portion`: menambah porsi menu MBG (atau item SAWIT bila pengirim di warung SAWIT).
  - `double`: menambah dua kali nilai.
  - `special`: menambah paket spesial (minyak spesial untuk SAWIT).
  - `sabotage`: mengurangi item warung lawan sebanyak nilai.
- Gift yang dikirim sebelum memilih warung otomatis masuk Warung MBG. Gift yang tidak ada di daftar custom tetap dihitung untuk peran Asisten.
- Bawaan: Rose (`5655`, aksi `portion`, nilai 3) dan Finger Heart (`5487`, aksi `sabotage`, nilai 2). Perubahan gift disimpan ke `data/game-gifts-mbg-sawit.json` dan langsung berlaku tanpa restart.
- Pengaturan suara MBG vs SAWIT ada di panel host: suara Host Game, suara Host Komentar dan Gift, jeda baca komentar, anti-bentrok, volume, `voiceFx`, dan `voiceSoftness`. Tombol tes memutar contoh suara dan tes komentar MBG, SAWIT, dan Rose.

## Aturan Vote Kebiasaan sehari-hari

- Satu match = **3 ronde**. Tiap ronde: **persiapan 3 dtk, vote 20 dtk, hasil 5 dtk**. Setelah ronde ke-3 tampil **peringkat 12 dtk**, lalu **match baru** otomatis.
- Tiap ronde: 1 situasi + 4 kartu. Ronde 1 memakai situasi level 1, ronde 2 level 2, ronde 3 level 3. Ada 80 situasi per level (240 total); tas diacak ulang per level tanpa mengulang situasi terakhir.
- Vote: komentar angka saja (`1` sampai `4`, atau `5` bila kartu kelima sudah ada). **Satu suara per orang per ronde**, suara pertama yang dipakai. Vote di luar fase vote diabaikan.
- Kartu dengan suara terbanyak menang. Tiap pemilih kartu pemenang dapat **1 poin**. Bila seri, semua kartu dengan suara terbanyak menang dan pemilihnya tetap dapat 1 poin. Tanpa suara, tanpa poin.
- Peringkat: poin terbanyak. Poin sama = peringkat sama.
- **Gift** (hanya berlaku saat fase vote, maksimal 1 kali per ronde per jenis; pengirim tidak dapat poin):
  - **Rose** (id `5655`, nama `rose`/`mawar`): ganti seluruh kartu dengan 4 kartu baru, kosongkan vote, dan mulai vote 20 detik lagi.
  - **Finger Heart** (id `5487`, nama `finger heart`/`fingerheart`/`jari hati`): tambah kartu ke-5. Vote dan timer tidak direset, jadi penonton yang sudah vote tidak bisa vote lagi di ronde itu.
- Tidak ada taruhan atau mekanik judi.

## Aplikasi Android dan iOS

Aplikasi mobile adalah jendela WebView yang terhubung ke server game. Server Node tetap berjalan di VPS, komputer, atau Termux, tidak dibundel ke dalam APK. APK dibangun dan dirilis otomatis oleh GitHub Actions setiap push ke `main`, lalu bisa diperbarui dari halaman `/games` atau panel host.

- **Android**: unduh APK terbaru dari halaman [Rilis](https://github.com/duycuf/tiktok-live-kit/releases/latest), pasang, lalu isi alamat server di layar pembuka **Live Game**. Tombol **Perbarui aplikasi** muncul bila ada build baru. Tombol **Ganti server** membuka ulang layar pembuka tanpa menghapus pengaturan server.
- **iOS**: pakai PWA lewat Safari (**Bagikan > Tambah ke Layar Utama**). IPA unsigned juga tersedia sebagai artifact workflow **Mobile app** di GitHub Actions untuk dipasang dengan AltStore atau Sideloadly.
- **Keamanan dan batas**: aplikasi tidak memuat server Node. Pembaruan hanya menerima aset APK rilis dari repo ini. Tombol pembaruan tidak tampil di overlay.

Panduan lengkap server LAN, Termux, HTTPS VPS, pembaruan, IPA unsigned, dan keystore sideload ada di [docs/MOBILE-APP.md](docs/MOBILE-APP.md).

## Live dari HP tanpa OBS, PC, atau stream key

Halaman web tidak bisa menyiarkan video ke TikTok. Yang dipakai adalah fitur **bagikan layar / Mobile gaming** di aplikasi TikTok, jadi HP menjadi kamera sekaligus sumber gambar game.

```text
VPS kecil + HTTPS  ──  server game (Node) + konektor langsung TikTok
        │
        ▼
HP: buka /overlay di browser, tekan "Layar penuh + suara"
HP: buka TikTok → LIVE → Mobile gaming / Bagikan layar → mulai live
        │
        ▼
TikTok menyiarkan layar HP → penonton melihat game dan ikut vote
```

Langkah singkat:

1. Jalankan server di tempat yang bisa diakses HP. Untuk tanpa PC, pakai VPS kecil dengan domain HTTPS (contoh di bawah). Tanpa HTTPS, browser HP tetap bisa membuka lewat IP, tetapi WebSocket aman hanya tersedia di HTTPS.
2. Di HP, buka `https://domainmu/` untuk mengisi username TikTok (cukup sekali, tersimpan di `data/settings.json`), lalu buka `https://domainmu/overlay`.
3. Tekan tombol **Layar penuh + suara**. Browser HP butuh satu sentuhan ini untuk mengizinkan audio; layar juga dijaga tetap menyala.
4. Buka aplikasi TikTok → **LIVE** → pilih **Mobile gaming** atau **Bagikan layar** (portrait) → mulai live → kembali ke browser game. Siaran menampilkan layar game.
5. Selesai live, tekan **Putus** di panel host bila perlu.

Hal yang perlu diketahui:

- Opsi **Mobile gaming / Bagikan layar** tidak tersedia di semua akun atau region; cek dulu di aplikasi TikTok.
- Di Android, izinkan perekaman layar dan jendela melayang. Di iPhone, pilih TikTok di panel siaran layar.
- Konektor langsung (`tiktok-live-connector`) tidak resmi dan bisa berubah atau kena batas laju. Username cukup diisi sekali; server menyambung ulang otomatis.
- Audio TTS diputar dari browser. Belum tentu ikut terekam saat bagikan layar; bila tidak terdengar, host bisa bicara langsung atau pakai speaker luar.
- Jika tidak punya VPS, server juga bisa dijalankan di HP Android lewat Termux (`pkg install nodejs`, lalu `pnpm install && pnpm start`), tetapi lebih rapuh dan tidak jalan di iPhone.

### Contoh HTTPS di VPS

Pakai Caddy sebagai reverse proxy (WebSocket otomatis didukung):

```text
domainmu.example.com {
    reverse_proxy 127.0.0.1:3939
}
```

Jalankan server dengan forever/PM2/systemd, lalu arahkan domain ke IP VPS. Server mendengar di `127.0.0.1:3939` secara default; biarkan di belakang Caddy. Bila Caddy di mesin yang sama, tidak perlu `allowLan`.

## Autopilot dan state di server

- Semua state game (situasi, kartu, vote, poin, sisa waktu, gift terpakai, atau porsi dan sawit MBG vs SAWIT) disimpan di server dan dikirim lewat WebSocket.
- Overlay yang reload atau dibuka terlambat langsung memuat state terkini dari `init`, jadi ronde atau skor tidak hilang dan beberapa layar menampilkan hal yang sama.
- Panel host tidak wajib dibuka. Isinya koneksi TikTok, status game, tombol kontrol sesuai game (Vote Kebiasaan: **Match baru**, **Lewati fase**, **Jeda**; MBG vs SAWIT: **Jeda**), **Buka overlay**, dan alat tes.
- Alat tes di panel host masuk lewat pipeline yang sama dengan penonton sungguhan dan hanya aktif sesuai aturan game.
- Bila server mati lalu dinyalakan lagi, match Vote Kebiasaan dimulai dari awal; progresi lintas match dan data game yang tersimpan tetap ada.

### Memilih game live

Buka `/games` atau `/`. Setiap theme di folder `themes/` muncul sebagai kartu; tombol **Pakai untuk live** menyimpan pilihan di `data/settings.json` dan overlay langsung dimuat ulang ke game itu. Game bawaan: **MBG vs SAWIT** (`mbg-sawit`) dan **Vote Kebiasaan sehari-hari** (`meme-battle`). `themes/template` dan `themes/template-3d` hanya kerangka untuk membuat tema baru dan tidak muncul di dashboard.

### Progresi lintas match, telemetri, dan keamanan panel

- **Progresi** (`src/core/progression.js`): total poin dan peringkat sepanjang masa tiap penonton disimpan di `data/progression-<theme>.json` (debounce 800 ms, ditulis ulang tiap ganti theme). Poin hanya dari kenaikan di papan peringkat, jadi gratis, aman, dan selamat saat server restart. Papan peringkat sepanjang masa tampil di panel host (`public/sdk/host-stats.js`).
- **Telemetri ringan** (`src/core/telemetry.js`): jumlah event, interaksi per menit, penonton aktif, match selesai, gelombang tertinggi, gift, dan komentar dikirim di `state.telemetry` dan ditampilkan di bagian **Statistik live** panel host Vote Kebiasaan. Semua di memori, tanpa data pribadi di luar nama yang memang tampil di overlay.
- **Keamanan WebSocket**: handshake menolak Origin asing dan hanya `localhost`/alamat yang memang didengarkan (kecuali `allowLan`); perintah panel host (`role: control`) hanya diterima dari Origin yang sama dan, bila `controlToken` atau env `KIT_CONTROL_TOKEN` diisi, wajib membawa `token` yang cocok.
- **Warm-up**: autopilot sudah berjalan saat overlay dibuka, tetapi suara pengumuman game ditahan sampai koneksi LIVE tersambung, ada event/tes penonton, atau host menekan tombol game. Dengan begitu ruangan kosong tidak dibanjiri TTS berulang. Komentar angka hanya dianggap suara di game Vote.

### Tempel Live

Game Vote Kebiasaan sehari-hari punya panel **Tempel Live** di panel host dan kartu `#liveBoard` di overlay: Top Like, Top Gift / Top Give, Top Komentar, Top Follow, Top Share, Top Paling Aktif, Total Live, Baru Saja, dan Target Live. Atur di bagian **Tempel Live** pada `/panel`: nyalakan/matikan kategori, mode tampil (berganti otomatis, dua kategori, semua bertumpuk), jumlah baris 3 atau 5, jeda ganti 5 sampai 30 detik, posisi sudut layar, warna kartu terang/gelap, ukuran teks, dan kepekatan. Pengaturan tersimpan per game dan langsung berlaku tanpa reload overlay. Data mengikuti sesi live berjalan. Target Live memakai `goals` theme dan tidak tampil bila theme belum punya target. Mode bertumpuk memang besar; pilih 3 baris bila layar sempit. MBG vs SAWIT belum memakai Tempel Live.

## Mengganti konten

Konten Vote Kebiasaan ada di `themes/meme-battle/content/`, konten MBG vs SAWIT ada di `themes/mbg-sawit/content/`. File konten dibaca saat theme diaktifkan atau server dijalankan ulang. Gift custom MBG vs SAWIT bisa diubah langsung dari panel host tanpa restart.

### Vote Kebiasaan sehari-hari (`themes/meme-battle/content/`)

#### Situasi (`situations.json`)

Array objek bertingkat:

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

- `level` 1 sampai 3 menentukan situasi yang dipakai tiap ronde dalam satu match; tiap level punya 80 situasi (240 total).
- Setiap situasi punya 8 `options` dengan `id` unik. Empat kartu per ronde diambil dari pilihan situasi itu, tidak mengulang, dan Rose mengambil empat pilihan baru dari situasi yang sama (8 opsi cukup untuk Rose sekali per ronde).
- Setelah semua situasi satu level terpakai, tas diacak ulang tanpa mengulang situasi terakhir.

#### Kartu cadangan (`cards.json`)

Array objek teks polos:

```json
{ "id": "c01", "text": "Tutup mata, pura-pura nggak lihat" }
```

- Dipakai hanya sebagai cadangan bila situasi kustom tidak punya cukup pilihan; konten bawaan memakai `options` dari `situations.json`.
- `id` unik, teks tanpa emoji, dan tanpa field warna. Overlay memakai palet tiga warna (kertas, tinta, aksen) dari `overlay.css`.
- Sediakan minimal empat kartu cadangan; disarankan lebih banyak agar tidak cepat berulang.

#### Durasi dan gift (`game.json`)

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

- Gift dikenali dari **id** atau **nama** (huruf kecil, spasi dirapikan). Untuk gift lain di TikTok Live, ganti `ids`/`names` sesuai gift yang diinginkan; `label` dipakai di banner dan suara.
- Kunci effect hanya `shuffle` (ganti kartu + ulang vote) dan `extraCard` (tambah kartu). Jumlah kartu tambahan diatur `extraCards`.
- `theme.json` juga mencantumkan aturan gift untuk kit (efek visual kecil); mengubah `game.json` sudah cukup untuk aturan game.

### MBG vs SAWIT (`themes/mbg-sawit/content/`)

- `menu.json`: array 24 nama menu Indonesia. Komentar di Warung MBG memilih satu menu acak dari daftar ini. Ganti isi array untuk mengubah menu; minimal satu menu wajib ada.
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

- `weights`: bobot sawit atau minyak dalam kg yang dipilih acak untuk komentar SAWIT.
- `gifts`: daftar gift custom bawaan. `action` berisi `portion`, `double`, `special`, atau `sabotage`; `amount` dibatasi 1 sampai 100. Gift dari panel host disimpan di `data/game-gifts-mbg-sawit.json` dan menimpa daftar ini saat server menyala.
- Teks suara MBG vs SAWIT ada di `themes/mbg-sawit/theme.json` (`voice.chat`, `voice.gift`, `voice.bigGift`) dan kalimat peran/gift dari `src/core/mbg-sawit.js`.

## Suara, SFX, dan host hidup

- Suara hanya memakai voice Indonesia: `id-ID-GadisNeural` (perempuan) dan `id-ID-ArdiNeural` (laki-laki), dengan prosody di `theme.json` bagian `voice.voices.female` dan `voice.voices.male`. Host Game default laki-laki (`id-ID-ArdiNeural`) dan Host Komentar dan Gift default perempuan (`id-ID-GadisNeural`), bisa ditukar terpisah di panel host.
- TTS diputar lewat `public/sdk/voice-fx.js`: filter hangat dan kompresor Web Audio, preset laki-laki dan perempuan terpisah, mengecilkan musik saat host bicara. Kalimat panjang dipecah server menjadi maksimal 3 frasa pendek dengan jeda alami.
- Panel host (`/panel`) punya bagian pengaturan suara yang tersimpan di server (Vote Kebiasaan: **Pengaturan LIVE**, MBG vs SAWIT: **Suara host**): suara Host Game, suara Host Komentar dan Gift, jeda baca komentar, host membaca komentar, anti-bentrok suara, suara pengumuman game dan gift, volume suara, `voiceFx`, dan `voiceSoftness` (0 sampai 100). Tombol tes memutar contoh Host Game, Host Komentar, dan ucapan gift.
- Angka pada kalimat suara dibaca sebagai kata bahasa Indonesia (misalnya `20` menjadi `dua puluh`), dan tiap kalimat mendapat variasi nada serta kecepatan kecil yang tetap stabil untuk teks yang sama. Ucapan gift dan terima kasih dibacakan Host Komentar dan Gift; pengumuman efek Rose/Finger Heart dibacakan Host Game.
- Host membaca komentar yang lolos filter: bukan angka vote, bukan tautan, bukan hanya emoji/angka, dan tidak lebih dari 90 karakter. Komentar dibaca dengan jeda sesuai setelan, dan saat **anti-bentrok** aktif komentar dilewati bila pengumuman game, gift, atau baris lain sedang berbunyi atau menunggu.
- `voice.prosody` mengatur nada dan kecepatan TTS melalui `<prosody>` Microsoft Edge. Nilai prosody juga ikut menjadi bagian kunci cache audio.
- TTS memakai layanan baca Microsoft Edge (butuh internet). Di Windows, bila `voice.fallback` diisi `"local"`, sistem memakai suara Indonesia bawaan Windows saat layanan gagal. Jika tidak ada suara `id-ID` terpasang, TTS lokal tidak berbunyi.
- SFX dan musik bawaan ada di `themes/<id>/assets/sfx` dan `assets/music` (dibuat dengan `node tools/make-audio.mjs`), diputar `public/sdk/audio.js` lewat Web Audio dengan cooldown dan batas suara bersamaan.
- Host tetap memakai gambar yang ada, ditambah lapisan wajah hidup (kedip, mulut mengikuti suara, pandangan) dan gestur per momen dari `public/sdk/host-life.js`.

## Tampilan dan fullscreen

- Di HP portrait, kanvas 1080×1920 diskalakan memenuhi layar. Overlay Vote Kebiasaan di desktop dan HP landscape otomatis memakai kanvas 1920×1080: papan permainan di kiri, dua host di kanan, dan empat kartu berjajar. Overlay 3D MBG vs SAWIT memakai panggung portrait 1080×1920 dengan adegan 3D dua warung, papan skor, peran, dan ticker di atasnya.
- Di Vote Kebiasaan, dua host di sisi kanan area aman: Host Game (`assets/host.png`, dipisah di leher menjadi kepala dan badan yang bernapas dan menoleh) dan Host Komentar dan Gift (`assets/host-comment.png`, chibi dengan gelembung tinta). Gelembung Host Game mengikuti fase (persiapan, vote, 5 detik terakhir, menang, seri, tanpa vote, peringkat, Rose, Finger Heart); gelembung Host Komentar menampilkan komentar yang lolos filter dan ucapan terima kasih untuk setiap gift.
- Di MBG vs SAWIT, adegan 3D Three.js menampilkan Warung MBG dan Warung SAWIT, tumpukan porsi dan sawit yang mengikuti jumlah di server, penjual MBG (kamu), asisten (gift terbanyak), dan penjual SAWIT (komentar terbanyak). Host Game dan Host Komentar memakai aset yang sama dengan Vote Kebiasaan, dengan gelembung peran, komentar, dan gift.
- Semua ikon UI berupa bentuk, badge, dan tipografi tanpa emoji. Teks dan panel utama dijaga di dalam area aman, ukuran teks minimal 20px, dan kartu/teks panjang mengecil otomatis agar tetap muat.
- **Layar penuh + suara** meminta fullscreen, membuka izin audio, dan mengaktifkan wake lock (layar tetap menyala selama didukung browser).
- Di browser desktop, audio biasanya tidak diblokir walau tombol belum ditekan.

### Pasang sebagai aplikasi (PWA)

Buka situs lewat http(s), lalu pakai tombol **Pasang aplikasi** bila browser menawarkannya, atau menu browser **Tambah ke layar utama**. Di Android, tampilan berjalan layar penuh tanpa bilah alamat; di iPhone/iPad pakai Bagikan lalu **Tambah ke Layar Utama** (halaman `/games` menampilkan petunjuk singkat).

- `public/pwa/manifest.webmanifest` berisi nama, ikon 192/512 + maskable, `display: standalone`, dan `start_url: /games`.
- `public/pwa/sw.js` hanya menyimpan cache statis untuk `/games` dan berkas `/pwa/`; navigasi memakai jaringan dulu lalu jatuh ke `/games` saat offline. `/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`, dan `/panel` tidak pernah di-cache sehingga data live dan overlay OBS/LIVE Studio tetap segar.
- `public/pwa/app-update.js` berjalan di `/games` dan panel host saja. Di aplikasi Android skrip memeriksa rilis GitHub, menampilkan tombol **Perbarui aplikasi**, dan memanggil jembatan native `LiveApp`; di browser/iOS skrip diam.
- PWA butuh HTTPS atau `localhost`/`127.0.0.1`. Lewat IP LAN biasa (`http://192.168...`), browser tidak mengaktifkan service worker dan tombol pasang tidak muncul.

## Konfigurasi

`config.json`:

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

- `tiktokUsername` kosong = game tetap autopilot tetapi tidak menerima event TikTok. Diisi lewat panel host atau langsung di sini. Pengaturan yang diubah lewat panel host disimpan di `data/settings.json` dan menimpa nilai `config.json`.
- `provider: "connector"` memakai konektor langsung. Konektor memakai pencarian room publik TikTok dan melewati rute Euler untuk room-id/status live karena rute itu kini butuh paket berbayar; katalog gift diperluas juga dimatikan, sedangkan nama gift umum dipetakan dari id. Setelah tersambung, room id terakhir diingat di memori sehingga sambung ulang tidak selalu memanggil pencarian room yang mudah kena batas laju. Bila koneksi putus, server mencoba lagi dengan jeda bertahap (2 sampai 30 detik) dan melewati percobaan yang menggantung setelah `connectTimeoutSeconds` (bawaan 45 detik). Bila koneksi langsung kena batas laju, isi `signApiKey` (key gratis Euler Stream) atau variabel lingkungan `EULER_API_KEY`; tanpa key pun tetap jalan.
- Saat akun belum live, status koneksi menampilkan pesan ramah `@username belum live` dan server mencoba menyambung ulang otomatis.
- `allowLan: true` (atau env `KIT_ALLOW_LAN=1`) hanya untuk jaringan lokal tepercaya.
- `controlToken` (atau env `KIT_CONTROL_TOKEN`) mengunci panel host di jaringan: panel di browser perlu mengirim token yang sama. Di `127.0.0.1` boleh kosong.
- Variabel lingkungan lain: `PORT`, `HOST`, `KIT_THEMES_DIR`, `KIT_DATA_DIR`, `KIT_CONFIG`.

## Tes

```bash
pnpm test
```

- `test/meme-battle.test.js`: fase autopilot, vote (duplikat, nomor salah, di luar fase), pemenang/seri/tanpa suara, poin, peringkat, Rose (kartu baru, vote reset, timer baru, sekali per ronde, detik terakhir), Finger Heart (kartu ke-5, timer tidak reset), urutan Rose + Finger Heart, kustomisasi gift, isi file konten bertingkat, non-repetisi situasi dan pilihan, uji UI bebas emoji/Vietnam dan teks minimal 20px, serta keberadaan aset host.
- `test/meme-battle-server.test.js`: server autopilot dijalankan, dashboard `/games`, panel host `/panel`, redirect `/control/` ke `/panel`, `/overlay` ke theme, event vote/Rose/Finger Heart lewat pipeline, dan overlay baru yang memuat state dari server.
- `test/mbg-sawit.test.js`: konten menu dan bobot, pencocokan kata kunci, pindah warung, peran asisten dan penjual SAWIT yang bertukar, aksi gift custom, jeda/lanjut/reset, batas state, dan uji UI bebas emoji/Vietnam, Three.js lokal, serta teks minimal 20px.
- `test/mbg-sawit-server.test.js`: server MBG vs SAWIT, status awal, tes komentar/gift, simpan gift custom ke `data/game-gifts-mbg-sawit.json`, jeda/reset, panel host, overlay Three.js, `/vendor/three`, aset musik, dan daftar theme.
- `test/app-update.test.js`: parser tag rilis, pemilihan aset APK, pembanding build, dan validasi URL pembaruan GitHub.
- `test/mobile-url.test.js`: validasi alamat server dan pembentukan tautan `/games` dengan token.
- `test/pwa.test.js`: manifest, service worker, tombol pasang PWA, dan penjaga agar tombol pembaruan/jembatan tidak muncul di overlay.
- `test/tts.test.js`: hanya suara `id-ID-*` yang diizinkan, `voice.prosody` diteruskan ke sintesis dan masuk kunci cache, serta kelengkapan voice kedua game.
- `test/core.test.js` dan `test/engine.test.js`: normalisasi, aturan, sesi/CSV berbahasa Indonesia, pemetaan nama gift konektor, dan filter chat.
- `test/progression.test.js`: progresi lintas match/restart, simpan tertunda, dan telemetri jendela geser.
- `test/soak.test.js`: simulasi virtual 2 jam (jamak) untuk game Vote dengan RNG berseed, memeriksa umpan/peringkat/antrean tetap terbatas dan match terus berputar.
- `test/game-overlays.test.js`: overlay kedua game memakai VoiceFX, HostLife, Kit.audio, pengaturan live, `?safe`, pause saat tab tersembunyi, dan DPR berbatas.

## Troubleshooting

| Masalah | Periksa |
|---|---|
| Panel host bilang "Belum tersambung" atau "@username belum live" | Isi username TikTok (tanpa @), klik **Sambung**, lihat pesan di bagian Aktivitas. Pastikan akun sedang live; saat offline server menampilkan pesan ramah dan mencoba ulang. |
| Vote tidak masuk | Pastikan fase vote sedang berjalan (timer 20 dtk tampil), komentar hanya angka `1` sampai `5`, dan penonton belum vote di ronde itu. |
| Rose/Finger Heart tidak berefek | Hanya berlaku saat fase vote dan sekali per jenis per ronde. Nama/id gift harus cocok dengan `content/game.json`. |
| Komentar MBG vs SAWIT tidak menambah warung | Pastikan komentar berisi kata `mbg` atau `sawit`; setelah masuk, komentar apa saja dihitung. Gift mengikuti daftar di panel host atau `content/game.json` tema `mbg-sawit`. |
| Peran asisten/penjual SAWIT tidak bertukar | Asisten mengikuti total koin gift terbanyak; penjual SAWIT mengikuti jumlah komentar terbanyak dari warung mana pun. Server menghitung ulang tiap event. |
| Suara tidak keluar di HP | Tekan **Layar penuh + suara** sekali; pastikan volume media HP naik dan server punya akses internet untuk TTS. |
| Layar terpotong di desktop | Game memang 9:16; gunakan layar portrait atau jendela sempit. |
| Kartu tampak kecil di layar pendek | Perpendek teks di `content/situations.json` (atau `cards.json` cadangan) agar muat dalam 2 sampai 3 baris. |
| `403 Forbidden host` | Buka lewat `localhost`/`127.0.0.1`, atau isi `allowLan: true` untuk LAN, atau akses lewat domain HTTPS di belakang reverse proxy. |
| Aplikasi Android tidak membuka server | Lihat [docs/MOBILE-APP.md](docs/MOBILE-APP.md), terutama bagian server LAN dan token host. |

## Kredit

Dibangun di atas [TikTok Live Kit](https://github.com/duycuf/tiktok-live-kit) (MIT). Situasi, kartu, menu, dan aset gambar dapat diganti bebas. Lisensi proyek: MIT.
