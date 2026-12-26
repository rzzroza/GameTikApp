# Vote Kebiasaan sehari-hari

Game voting autopilot untuk TikTok LIVE dengan 240 situasi kebiasaan sehari-hari (folder theme tetap `themes/meme-battle`). Penonton membaca satu situasi lucu, memilih satu dari 4 kartu lewat komentar `1`–`4` (atau `5` setelah kartu kelima masuk), lalu pemilih kartu terbanyak dapat poin. Tiga ronde menjadi satu match, lalu peringkat tampil dan match baru mulai sendiri.

Semua teks game, panel host, dan panduan ini berbahasa Indonesia. Dibangun di atas [TikTok Live Kit](https://github.com/duycuf/tiktok-live-kit).

## Isi repo

| Path | Isi |
|---|---|
| `themes/meme-battle/index.html`, `overlay.css`, `overlay.js` | Layar game `/overlay` (kanvas 1080×1920) |
| `themes/meme-battle/host.html` | Panel host `/` |
| `themes/meme-battle/content/situations.json` | 240 situasi lucu bertingkat level 1–3 (80 per level), masing-masing 8 pilihan |
| `themes/meme-battle/content/cards.json` | 20 kartu cadangan teks polos (tanpa emoji atau warna) |
| `themes/meme-battle/assets/host.png` | Host Game, karakter anime yang mengikuti alur ronde (440×740, latar transparan) |
| `themes/meme-battle/assets/host-comment.png` | Host Komentar dan Gift, karakter chibi yang membaca komentar dan mengucapkan terima kasih (440×468, latar transparan) |
| `themes/serbu-komentar/` | Game kedua: arena autopilot melawan komentar dan gift TikTok, punya panel host, dua host, suara, dan aset karakter sendiri |
| `themes/lari-kilat/` | Game ketiga: endless runner 3 jalur, komentar menjatuhkan koin, gift memberi perisai/magnet/turbo |
| `themes/arena-neon/` | Game keempat: arena lingkaran neon, komentar jadi musuh, gift jadi bos, inti 100 tenaga |
| `public/sdk/voice-fx.js`, `public/sdk/host-life.js` | Efek suara TTS (preset laki-laki/perempuan) dan wajah/gestur host hidup |
| `tools/make-audio.mjs` | Pembuat SFX dan musik bawaan untuk keempat tema |
| `public/games.html` | Dashboard pemilih game di `/games` |
| `themes/meme-battle/content/game.json` | Durasi fase, jumlah ronde, pemetaan gift |
| `themes/meme-battle/theme.json` | Setelan theme untuk kit (suara `id-ID-GadisNeural` + prosody, aturan gift) |
| `DESIGN.md` | Arah desain: palet kertas-tinta, tipografi, motif stiker, dan alasan tiap motion |
| `src/core/meme-battle.js` | Aturan game + autopilot (state di server) |
| `src/server.js` | HTTP/WebSocket, koneksi TikTok LIVE, rute `/` dan `/overlay` |
| `test/meme-battle.test.js`, `test/meme-battle-server.test.js` | Tes aturan game dan tes server |

## Aturan main

- Satu match = **3 ronde**. Tiap ronde: **persiapan 3 dtk → vote 20 dtk → hasil 5 dtk**. Setelah ronde ke-3 tampil **peringkat 12 dtk**, lalu **match baru** otomatis.
- Tiap ronde: 1 situasi + 4 kartu. Ronde 1 memakai situasi level 1, ronde 2 level 2, ronde 3 level 3. Ada 80 situasi per level (240 total); tas diacak ulang per level tanpa mengulang situasi terakhir.
- Vote: komentar angka saja (`1`–`4`, atau `5` bila kartu kelima sudah ada). **Satu suara per orang per ronde**, suara pertama yang dipakai. Vote di luar fase vote diabaikan.
- Kartu dengan suara terbanyak menang. Tiap pemilih kartu pemenang dapat **1 poin**. Bila seri, semua kartu dengan suara terbanyak menang dan pemilihnya tetap dapat 1 poin. Tanpa suara, tanpa poin.
- Peringkat: poin terbanyak. Poin sama = peringkat sama.
- **Gift** (hanya berlaku saat fase vote, maksimal 1 kali per ronde per jenis; pengirim tidak dapat poin):
  - **Rose** (id `5655`, nama `rose`/`mawar`): ganti seluruh kartu dengan 4 kartu baru, kosongkan vote, dan mulai vote 20 detik lagi.
  - **Finger Heart** (id `5487`, nama `finger heart`/`fingerheart`/`jari hati`): tambah kartu ke-5. Vote dan timer tidak direset, jadi penonton yang sudah vote tidak bisa vote lagi di ronde itu.
- Tidak ada taruhan atau mekanik judi.

## Menjalankan

Butuh Node.js 20 atau lebih baru.

```bash
pnpm install        # atau: npm install
pnpm start          # server di http://localhost:3939
pnpm preview        # pratinjau lokal tanpa menyambung ke room TikTok (data di folder temp)
pnpm test           # tes aturan game + tes server
```

Buka:

- `http://localhost:3939/` → dashboard pemilih game (`/games`)
- `http://localhost:3939/panel` → panel host
- `http://localhost:3939/overlay` → layar game aktif (bisa dibuka dari perangkat lain di jaringan yang sama bila `allowLan: true` di `config.json` atau `host` diisi alamat LAN)

Game langsung berjalan autopilot walau username TikTok belum diisi. Untuk menerima komentar dan gift sungguhan, isi username TikTok di panel host lalu klik **Sambung**.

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

- Semua state game (situasi, kartu, vote, poin, sisa waktu, gift terpakai) disimpan di server dan dikirim lewat WebSocket.
- Overlay yang reload atau dibuka terlambat langsung memuat state terkini dari `init`, jadi ronde tidak hilang dan beberapa layar menampilkan hal yang sama.
- Panel host tidak wajib dibuka. Isinya hanya koneksi TikTok, status ronde, tombol **Match baru**, **Lewati fase**, **Buka overlay**, dan alat tes.
- Alat tes di panel host: **Tes 5 vote**, **Tes Rose**, **Tes Finger Heart**. Tes masuk lewat pipeline yang sama dengan penonton sungguhan dan hanya aktif di fase vote.
- Bila server mati lalu dinyalakan lagi, match dimulai dari awal.

## Memilih game live

Buka `/games` atau `/`. Setiap theme di folder `themes/` muncul sebagai kartu; tombol **Pakai untuk live** menyimpan pilihan di `data/settings.json` dan overlay langsung dimuat ulang ke game itu. Game bawaan: **Vote Kebiasaan sehari-hari** (`meme-battle`), **Serbu Komentar** (`serbu-komentar`), **Lari Kilat** (`lari-kilat`), dan **Arena Neon** (`arena-neon`). `themes/template` dan `themes/template-3d` hanya kerangka untuk membuat tema baru dan tidak muncul di dashboard.

### Serbu Komentar

Arena autopilot di `themes/serbu-komentar/`. Komentar penonton turun sebagai gelembung, gift Rose, Finger Heart, dan hadiah besar menjadi bos dengan HP. Empat karakter (Kapten, Penembak, Perisai, Dokter) menembak otomatis; musuh yang lolos mengurangi perisai, perisai habis mengakhiri gelombang, gelombang selesai 40 detik memberi bonus. Satu match = 5 gelombang, lalu papan peringkat 10 detik dan match baru. State ada di server (`src/core/serbu-komentar.js`), overlay menggambar sambil menjalankan dua host, dan panel host di `/panel` menampilkan status gelombang, skor, perisai, peringkat, statistik live, serta pengaturan suara yang sama. Konfigurasi arena ada di `content/arena.json`.

### Lari Kilat

Endless runner 3 jalur di `themes/lari-kilat/`. Komentar penonton menjatuhkan koin bernama yang otomatis dikumpulkan pelari; Rose memberi perisai 14 detik, Finger Heart memberi magnet 14 detik, hadiah besar memberi turbo (skor dua kali lipat). Rintangan lompat dan geser dihindari autopilot; semua jalur tertutup tanpa perisai berarti tabrakan dan larian berakhir. Satu match = 3 larian 45 detik (masing-masing di biome Kota Senja, Jembatan Neon, Hujan Meteor, dengan tint langit dan hujan meteor di biome ketiga), kartu hasil 6 detik, lalu papan peringkat 10 detik dan match baru. State ada di server (`src/core/lari-kilat.js`), latar kota paralaks dan pelari digambar dengan canvas 2D, SFX dan musik dari `assets/sfx` dan `assets/music`. Konfigurasi di `content/lari.json`.

### Arena Neon

Arena lingkaran neon di `themes/arena-neon/`. Inti di tengah punya 100 tenaga dan dijaga empat penjaga yang mengorbit sambil menembak. Komentar menjadi musuh poligon neon dari tepi dengan varian: musuh `split` pecah menjadi dua mini saat tumbang, musuh `armor` hanya bisa ditembak saat penjaga sejajar sudutnya. Gift Rose/Finger Heart/hadiah besar menjadi bos dengan HP dan hadiah poin lebih besar; gift juga mempercepat orbit dan tembakan penjaga 12 detik (`guardBoostMs`). Satu match = 5 gelombang; gelombang final memanggil bos inti, lalu papan peringkat 10 detik dan match baru. State ada di server (`src/core/arena-neon.js`, mesin bersama `src/core/arena-engine.js`), efek slow motion, getaran, dan partikel ada di overlay. Konfigurasi di `content/neon.json`.

### Progresi lintas match, telemetri, dan keamanan panel

- **Progresi** (`src/core/progression.js`): total poin dan peringkat sepanjang masa tiap penonton disimpan di `data/progression-<theme>.json` (debounce 800 ms, ditulis ulang tiap ganti theme). Poin hanya dari kenaikan di papan peringkat, jadi gratis, aman, dan selamat saat server restart. Papan peringkat sepanjang masa tampil di panel host (`public/sdk/host-stats.js`).
- **Telemetri ringan** (`src/core/telemetry.js`): jumlah event, interaksi per menit, penonton aktif, match selesai, gelombang tertinggi, gift, dan komentar dikirim di `state.telemetry` dan ditampilkan di panel statistik host. Semua di memori, tanpa data pribadi di luar nama yang memang tampil di overlay.
- **Keamanan WebSocket**: handshake menolak Origin asing dan hanya `localhost`/alamat yang memang didengarkan (kecuali `allowLan`); perintah panel host (`role: control`) hanya diterima dari Origin yang sama dan, bila `controlToken` atau env `KIT_CONTROL_TOKEN` diisi, wajib membawa `token` yang cocok.
- **Warm-up**: autopilot sudah berjalan saat overlay dibuka, tetapi suara pengumuman game ditahan sampai koneksi LIVE tersambung, ada event/tes penonton, atau host menekan tombol game. Dengan begitu ruangan kosong tidak dibanjiri TTS berulang. Komentar angka hanya dianggap suara di game Vote; di game arena angka biasa tetap muncul.
- **Runtime overlay bersama** (`public/sdk/game-runtime.js`): penskalaan panggung dengan DPR berbatas, `?safe`, host, peringkat, partikel, dan SFX dipakai bersama Serbu, Lari, dan Arena; `public/sdk/game-overlay.css` menyatukan gayanya.

### Suara, SFX, dan host hidup

- TTS diputar lewat `public/sdk/voice-fx.js`: filter hangat dan kompresor Web Audio, preset laki-laki dan perempuan terpisah, mengecilkan musik saat host bicara. Kalimat panjang dipecah server menjadi maksimal 3 frasa pendek dengan jeda alami.
- SFX dan musik bawaan ada di `themes/<id>/assets/sfx` dan `assets/music` (dibuat dengan `node tools/make-audio.mjs`), diputar `public/sdk/audio.js` lewat Web Audio dengan cooldown dan batas suara bersamaan.
- Host tetap memakai gambar yang ada, ditambah lapisan wajah hidup (kedip, mulut mengikuti suara, pandangan) dan gestur per momen dari `public/sdk/host-life.js`.
- Panel host keempat game punya pengaturan `voiceFx` dan `voiceSoftness` (0-100) di bagian Pengaturan LIVE.

Setiap game bisa punya `host.html` sendiri. `/panel` menampilkan panel host game yang sedang aktif; dashboard `/games` tetap dipakai untuk berpindah game.

### Tempel Live per game

Tiap game punya panel **Tempel Live** sendiri di panel host dan kartu `#liveBoard` di overlay: Top Like, Top Gift / Top Give, Top Komentar, Top Follow, Top Share, Top Paling Aktif, Total Live, Baru Saja, dan Target Live. Atur di bagian **Tempel Live** pada `/panel`: nyalakan/matikan kategori, mode tampil (berganti otomatis, dua kategori, semua bertumpuk), jumlah baris 3 atau 5, jeda ganti 5-30 detik, posisi sudut layar, warna kartu terang/gelap, ukuran teks, dan kepekatan. Pengaturan tersimpan per game dan langsung berlaku tanpa reload overlay. Data mengikuti sesi live berjalan; reset lewat **Sesi baru** di panel kontrol. Target Live memakai `goals` theme dan tidak tampil bila theme belum punya target. Mode bertumpuk memang besar; pilih 3 baris bila layar sempit.

## Mengganti konten

Semua konten ada di `themes/meme-battle/content/` dan langsung dipakai saat server dijalankan ulang.

### Situasi (`situations.json`)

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

- `level` 1–3 menentukan situasi yang dipakai tiap ronde dalam satu match; tiap level punya 80 situasi (240 total).
- Setiap situasi punya 8 `options` dengan `id` unik. Empat kartu per ronde diambil dari pilihan situasi itu, tidak mengulang, dan Rose mengambil empat pilihan baru dari situasi yang sama (8 opsi cukup untuk Rose sekali per ronde).
- Setelah semua situasi satu level terpakai, tas diacak ulang tanpa mengulang situasi terakhir.

### Kartu cadangan (`cards.json`)

Array objek teks polos:

```json
{ "id": "c01", "text": "Tutup mata, pura-pura nggak lihat" }
```

- Dipakai hanya sebagai cadangan bila situasi kustom tidak punya cukup pilihan; konten bawaan memakai `options` dari `situations.json`.
- `id` unik, teks tanpa emoji, dan tanpa field warna. Overlay memakai palet tiga warna (kertas, tinta, aksen) dari `overlay.css`.
- Sediakan minimal empat kartu cadangan; disarankan lebih banyak agar tidak cepat berulang.

### Durasi dan gift (`game.json`)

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

### Suara dan teks

- Suara hanya memakai voice Indonesia: `id-ID-GadisNeural` (perempuan) dan `id-ID-ArdiNeural` (laki-laki), dengan prosody di `theme.json` bagian `voice.voices.female` dan `voice.voices.male`. Host Game default laki-laki (`id-ID-ArdiNeural`) dan Host Komentar dan Gift default perempuan (`id-ID-GadisNeural`), bisa ditukar terpisah di panel host.
- Panel host (`/panel`) punya bagian **Pengaturan LIVE** yang tersimpan di server: suara Host Game, suara Host Komentar dan Gift, jeda baca komentar, host membaca komentar, anti-bentrok suara, suara pengumuman game dan gift, serta volume suara. Tombol tes memutar contoh Host Game, Host Komentar, dan ucapan gift.
- Angka pada kalimat suara dibaca sebagai kata bahasa Indonesia (misalnya `20` menjadi `dua puluh`), dan tiap kalimat mendapat variasi nada serta kecepatan kecil yang tetap stabil untuk teks yang sama. Ucapan gift dan terima kasih dibacakan Host Komentar dan Gift; pengumuman efek Rose/Finger Heart dibacakan Host Game.
- Host membaca komentar yang lolos filter: bukan angka vote, bukan tautan, bukan hanya emoji/angka, dan tidak lebih dari 90 karakter. Komentar dibaca dengan jeda sesuai setelan, dan saat **anti-bentrok** aktif komentar dilewati bila pengumuman game, gift, atau baris lain sedang berbunyi atau menunggu.
- `voice.prosody` mengatur nada dan kecepatan TTS melalui `<prosody>` Microsoft Edge. Nilai prosody juga ikut menjadi bagian kunci cache audio.
- TTS memakai layanan baca Microsoft Edge (butuh internet). Di Windows, bila `voice.fallback` diisi `"local"`, sistem memakai suara Indonesia bawaan Windows saat layanan gagal. Jika tidak ada suara `id-ID` terpasang, TTS lokal tidak berbunyi.
- Kalimat pengumuman game berasal dari `src/core/meme-battle.js`: ronde, hasil, peringkat, dan gift. Ubah di sana bila perlu.

## Pasang sebagai aplikasi (PWA)

Buka situs lewat http(s), lalu pakai tombol **Pasang aplikasi** bila browser menawarkannya, atau menu browser **Tambah ke layar utama**. Di Android, tampilan berjalan layar penuh tanpa bilah alamat; di iPhone/iPad pakai Bagikan lalu **Tambah ke Layar Utama** (halaman `/games` menampilkan petunjuk singkat).

- `public/pwa/manifest.webmanifest` berisi nama, ikon 192/512 + maskable, `display: standalone`, dan `start_url: /games`.
- `public/pwa/sw.js` hanya menyimpan cache statis untuk `/games` dan berkas `/pwa/`; navigasi memakai jaringan dulu lalu jatuh ke `/games` saat offline. `/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`, `/control`, `/panel` tidak pernah di-cache sehingga data live dan overlay OBS/LIVE Studio tetap segar.
- PWA butuh HTTPS atau `localhost`/`127.0.0.1`. Lewat IP LAN biasa (`http://192.168...`), browser tidak mengaktifkan service worker dan tombol pasang tidak muncul.

## Tampilan dan fullscreen

- Di HP portrait, kanvas 1080×1920 diskalakan memenuhi layar. Di desktop dan HP landscape, overlay otomatis memakai kanvas 1920×1080: papan permainan di kiri, dua host di kanan, dan empat kartu berjajar. Tidak ada sisi gelap yang menyia-nyiakan layar.
- Dua host di sisi kanan area aman: Host Game (`assets/host.png`, dipisah di leher menjadi kepala dan badan yang bernapas dan menoleh) dan Host Komentar dan Gift (`assets/host-comment.png`, chibi dengan gelembung tinta). Gelembung Host Game mengikuti fase (persiapan, vote, 5 detik terakhir, menang, seri, tanpa vote, peringkat, Rose, Finger Heart); gelembung Host Komentar menampilkan komentar yang lolos filter dan ucapan terima kasih untuk setiap gift.
- Semua ikon UI berupa bentuk, badge, dan tipografi tanpa emoji. Teks dan panel utama dijaga di dalam area aman, ukuran teks minimal 20px, dan kartu/teks panjang mengecil otomatis agar tetap muat.
- **Layar penuh + suara** meminta fullscreen, membuka izin audio, dan mengaktifkan wake lock (layar tetap menyala selama didukung browser).
- Di browser desktop, audio biasanya tidak diblokir walau tombol belum ditekan.

## Konfigurasi

`config.json`:

```json
{
  "host": "127.0.0.1",
  "port": 3939,
  "theme": "meme-battle",
  "provider": "connector",
  "tiktokUsername": "akunliverinee",
  "autoConnect": true,
  "signApiKey": "",
  "allowLan": false
}
```

- `tiktokUsername` kosong = game tetap autopilot tetapi tidak menerima event TikTok. Diisi lewat panel host atau langsung di sini.
- `provider: "connector"` memakai konektor langsung. Konektor memakai pencarian room publik TikTok dan melewati rute Euler untuk room-id/status live karena rute itu kini butuh paket berbayar; katalog gift diperluas juga dimatikan, sedangkan nama gift umum dipetakan dari id. Setelah tersambung, room id terakhir diingat di memori sehingga sambung ulang tidak selalu memanggil pencarian room yang mudah kena batas laju. Bila koneksi putus, server mencoba lagi dengan jeda bertahap (2 sampai 30 detik) dan melewati percobaan yang menggantung setelah `connectTimeoutSeconds` (bawaan 45 detik). Bila koneksi langsung kena batas laju, isi `signApiKey` (key gratis Euler Stream) atau variabel lingkungan `EULER_API_KEY`; tanpa key pun tetap jalan.
- Saat akun belum live, status koneksi menampilkan pesan ramah `@username belum live` dan server mencoba menyambung ulang otomatis.
- `allowLan: true` hanya untuk jaringan lokal tepercaya.
- `controlToken` (atau env `KIT_CONTROL_TOKEN`) mengunci panel host di jaringan: panel di browser perlu mengirim token yang sama. Di `127.0.0.1` boleh kosong.

## Tes

```bash
pnpm test
```

- `test/meme-battle.test.js`: fase autopilot, vote (duplikat, nomor salah, di luar fase), pemenang/seri/tanpa suara, poin, peringkat, Rose (kartu baru, vote reset, timer baru, sekali per ronde, detik terakhir), Finger Heart (kartu ke-5, timer tidak reset), urutan Rose + Finger Heart, kustomisasi gift, isi file konten bertingkat, non-repetisi situasi dan pilihan, uji UI bebas emoji/Vietnam dan teks minimal 20px, serta keberadaan aset host.
- `test/meme-battle-server.test.js`: server autopilot dijalankan, panel host `/`, redirect `/control/` → `/`, `/overlay` → theme, event vote/Rose/Finger Heart lewat pipeline, dan overlay baru yang memuat state dari server.
- `test/tts.test.js`: hanya suara `id-ID-*` yang diizinkan, `voice.prosody` diteruskan ke sintesis dan masuk kunci cache.
- `test/core.test.js` dan `test/engine.test.js`: normalisasi, aturan, sesi/CSV berbahasa Indonesia, pemetaan nama gift konektor, dan filter chat.
- `test/arena-neon.test.js`, `test/serbu-komentar.test.js`, `test/lari-kilat.test.js`, `test/balance.test.js`: aturan tiap game arena, arc match (bos final, ranking, biome, varian musuh, boost penjaga), antrean gift, pause/resume, dan keseimbangan.
- `test/progression.test.js`: progresi lintas match/restart, simpan tertunda, dan telemetri jendela geser.
- `test/soak.test.js`: simulasi virtual 2 jam (jamak) untuk keempat game dengan RNG berseed, memeriksa umpan/peringkat/antrean tetap terbatas dan match terus berputar.
- `test/game-overlays.test.js`: keempat overlay memakai VoiceFX, HostLife, Kit.audio, pengaturan live, `?safe`, pause saat tab tersembunyi, DPR berbatas, dan runtime bersama.

## Troubleshooting

| Masalah | Periksa |
|---|---|
| Panel host bilang "Belum tersambung" atau "@username belum live" | Isi username TikTok (tanpa @), klik **Sambung**, lihat pesan di bagian Aktivitas. Pastikan akun sedang live; saat offline server menampilkan pesan ramah dan mencoba ulang. |
| Vote tidak masuk | Pastikan fase vote sedang berjalan (timer 20 dtk tampil), komentar hanya angka `1`–`5`, dan penonton belum vote di ronde itu. |
| Rose/Finger Heart tidak berefek | Hanya berlaku saat fase vote dan sekali per jenis per ronde. Nama/id gift harus cocok dengan `content/game.json`. |
| Suara tidak keluar di HP | Tekan **Layar penuh + suara** sekali; pastikan volume media HP naik dan server punya akses internet untuk TTS. |
| Layar terpotong di desktop | Game memang 9:16; gunakan layar portrait atau jendela sempit. |
| Kartu tampak kecil di layar pendek | Perpendek teks di `content/situations.json` (atau `cards.json` cadangan) agar muat dalam 2–3 baris. |
| `403 Forbidden host` | Buka lewat `localhost`/`127.0.0.1`, atau isi `allowLan: true` untuk LAN, atau akses lewat domain HTTPS di belakang reverse proxy. |

## Kredit

Dibangun di atas [TikTok Live Kit](https://github.com/duycuf/tiktok-live-kit) (MIT). Situasi dan kartu placeholder dapat diganti bebas.
