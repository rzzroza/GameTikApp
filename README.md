# Open Stream

![Open Stream: autopilot live TikTok dengan dua host Live2D](public/pwa/banner.png)

[![CI](https://github.com/rzzroza/OpenStream/actions/workflows/ci.yml/badge.svg)](https://github.com/rzzroza/OpenStream/actions/workflows/ci.yml)
[![Mobile app](https://github.com/rzzroza/OpenStream/actions/workflows/mobile.yml/badge.svg)](https://github.com/rzzroza/OpenStream/actions/workflows/mobile.yml)
[![Rilis terbaru](https://img.shields.io/github/v/release/rzzroza/OpenStream?label=rilis)](https://github.com/rzzroza/OpenStream/releases/latest)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-3c873a)](https://nodejs.org)
[![Lisensi MIT](https://img.shields.io/badge/lisensi-MIT-blue)](LICENSE)

Open Stream menjalankan live TikTok otomatis. Server Node menerima komentar, like, dan gift, lalu overlay 1080 x 1920 bereaksi seketika: balasan AI dari host Live2D Arian dan tanggapan singkat Lucian lewat suara Indonesia, dengan AI atau balasan lokal bila API belum diisi.

<p>
<img src="docs/screens/live.png" width="30%" alt="Halaman Live: sambung TikTok LIVE dan buka overlay">
<img src="docs/screens/game.png" width="30%" alt="Halaman Game: BITES dua host sebagai game aktif">
<img src="docs/screens/setelan.png" width="30%" alt="Halaman Setelan: status AI, suara, dan tampilan">
</p>

Satu tema siap pakai, dua kerangka kosong untuk tema baru:

| Tema | Folder | Isi |
|---|---|---|
| **BITES · Dua Host** | `themes/bites` | Arian dan Lucian, dua host Live2D di satu overlay. Portrait dan landscape. AI DeepSeek opsional. |
| **Template 2D** | `themes/template` | Kerangka kosong tema 2D. Tersembunyi dari halaman Game. |
| **Template 3D** | `themes/template-3d` | Kerangka kosong tema 3D Three.js. Tersembunyi dari halaman Game. |

## Mulai cepat

```bash
pnpm install
pnpm start
```

Buka `http://localhost:3939/home`. Game langsung berjalan tanpa username TikTok. Untuk komentar dan gift sungguhan, buka halaman Live, isi username, klik **Sambung**.

```bash
pnpm preview   # autopilot lokal, folder data sementara
pnpm test      # seluruh tes
pnpm dev       # server dengan watch mode
```

Prasyarat: Node.js 20 atau lebih baru, dan pnpm atau npm. Build native butuh JDK 21 dan Android SDK. Utilitas aset butuh `uv` dan ffmpeg.

## Halaman

Semua halaman dilayani server yang sama. Perangkat lokal membukanya tanpa token; perangkat jarak jauh wajib token.

| Alamat | Isi |
|---|---|
| `/home` | Status server dan live, pemeriksaan perangkat, panduan awal |
| `/games` | Pilih tema aktif |
| `/panel` | Panel host tema aktif |
| `/live` | Sambung TikTok LIVE, buka overlay |
| `/server` | Port, token kontrol, kontrol LAN, tunnel, diagnostik |
| `/settings` | Suara host, tampilan, ukuran dan posisi host, aplikasi |
| `/overlay` | Layar tema aktif untuk OBS atau LIVE Studio |
| `/help`, `/privacy` | Bantuan dan kebijakan privasi |

`/` dialihkan ke `/home`, `/control` ke `/panel`.

## Cara kerjanya

```text
TikTok LIVE (gift, like, chat, join, follow, share)
        |
        v
Konektor langsung (tiktok-live-connector)
        |
        v
Server Node (src/server.js)
  - normalisasi event -> streaks -> rules -> engine -> session
  - AI host, TTS, progresi, telemetri
  - HTTP + WebSocket (/ws)
        |
        +--> halaman aplikasi (/home, /panel, /live, /settings, dan lainnya)
        +--> /overlay (tema aktif, 1080 x 1920)
        +--> aplikasi Android (WebView ke server tertanam)
```

Server adalah satu-satunya sumber state. Overlay bisa dimuat ulang kapan saja tanpa kehilangan skor, antrean, atau sesi.

## Struktur repo

Folder utama dan isinya:

| Path | Isi |
|---|---|
| `src/server.js` | HTTP dan WebSocket, pemuatan tema, suara, rute aplikasi, kontrol jarak jauh, ekspor `ready` |
| `src/remote.js` | Token kontrol persisten, alamat LAN, tunnel localtunnel |
| `src/core/` | Pipeline event, sesi, progresi, telemetri, TTS, AI host, voice |
| `src/providers/` | Sumber event: konektor langsung, TikFinity, demo, manager reconnect |
| `public/app.html`, `public/pwa/` | Shell aplikasi, CSS, manifest, service worker, pembaruan APK |
| `public/sdk/` | SDK overlay: `kit.js`, `live-sdk.js`, `scene.js`, `scene3d.js`, `stage3d.js`, `live2d.js`, `fx.js`, `audio.js`, `hud.js`, `assets.js`, `geometry.js` |
| `themes/bites/` | Tema Live2D dua host: `theme.json`, `theme.js`, `overlay.css`, model Cubism |
| `mobile/` | Proyek Capacitor Android, server Node tertanam |
| `tools/` | `preview.mjs`, `make-audio.mjs`, `write-app-config.mjs`, `prepare-mobile-node.mjs`, utilitas aset |
| `test/` | Tes `node --test` |
| `.github/workflows/` | `ci.yml` (tes, termasuk uji browser) dan `mobile.yml` (APK per ABI, Release) |

## Konfigurasi

Nilai bawaan ada di `config.json`. Perubahan dari aplikasi disimpan ke `data/settings.json` dan menimpa `config.json`. Folder `data/` tidak di-commit.

```json
{
  "host": "127.0.0.1",
  "port": 3939,
  "theme": "bites",
  "provider": "connector",
  "tiktokUsername": "",
  "autoConnect": true,
  "signApiKey": "",
  "allowLan": false
}
```

| Kunci atau env | Arti |
|---|---|
| `host`, `HOST` | Alamat listen. Bawaan `127.0.0.1`. Server tetap mendengarkan semua antarmuka agar kontrol LAN bisa dinyalakan tanpa restart, tetapi permintaan non-lokal ditolak sampai `allowLan` aktif. |
| `port`, `PORT` | Port HTTP dan WebSocket. Bawaan `3939`. Berlaku setelah restart. |
| `theme` | Tema aktif. Bawaan `bites`. Bisa diganti di halaman Game. |
| `provider` | Sumber live. UI memakai `connector`. `tikfinity` dan `auto` tetap didukung lewat konfigurasi server. |
| `tiktokUsername` | Username tanpa `@`. Kosong berarti autopilot tanpa event TikTok. |
| `autoConnect` | Menyambung otomatis saat server mulai bila username tersedia. |
| `signApiKey`, `EULER_API_KEY` | Opsional. Key gratis Euler Stream bila koneksi langsung kena batas laju. |
| `allowLan`, `KIT_ALLOW_LAN` | `true` atau `1` membuka server untuk perangkat LAN tepercaya. |
| `controlToken`, `KIT_CONTROL_TOKEN` | Token kontrol. Bila diisi, token terkunci dan tidak bisa dibuat ulang dari aplikasi. |
| `KIT_DATA_DIR` | Folder data: setting, sesi, cache TTS, token kontrol. Bawaan `data/`. |
| `KIT_THEMES_DIR` | Folder tema proyek lain, diprioritaskan di atas `themes/`. |
| `KIT_CONFIG` | File konfigurasi yang menimpa `config.json`. |
| `KIT_LOOPBACK_ONLY` | `1` membatasi server hanya ke alamat loopback. |
| `KIT_TUNNEL_HOSTS` | Daftar host tunnel yang diterima, dipisah koma. |

Token kontrol tersimpan di `data/remote-token` dengan izin `0600`. Perangkat lokal tidak butuh token, untuk kompatibilitas desktop dan tes. Perangkat LAN, tunnel, dan server eksternal wajib membawa token lewat `?token=`, header `x-control-token`, atau cookie `os_token`. Token di URL dipindahkan ke cookie HttpOnly lalu dibersihkan dari address bar.

## Kontrol jarak jauh

Dua cara mengendalikan live dari perangkat lain. Keduanya wajib token kontrol.

- **Satu jaringan**: nonaktif secara default. Saat dinyalakan di halaman Server, halaman menampilkan alamat `http://<ip-lan>:<port>` beserta token. Hanya perangkat di Wi-Fi yang sama yang bisa membukanya, dan tetap wajib token.
- **Tunnel**: dinyalakan dan dihentikan manual dari halaman Server. URL publik acak, tetap wajib token. Hentikan bila tidak dipakai.
- **Perangkat utama**: pengaturan jaringan, tunnel, token, dan port hanya bisa diubah dari perangkat yang menjalankan server. Perangkat jarak jauh hanya mengontrol game dan live.
- **Keamanan**: token tidak pernah dikirim ke perangkat jarak jauh. WebSocket menolak origin asing, dan permintaan pengubahan server dari host jarak jauh ditolak dengan `403`.

## Tema BITES

Dua host tetap: **Arian** di kiri, **Lucian** di kanan. Balasan AI selalu diucapkan Arian, lalu Lucian menanggapi singkat sesudahnya.

- Gift kecil memberi kilau. Gift 100 koin ke atas memberi confetti.
- Chat `halo`, `hai`, atau `hi` membuat host menyapa dengan kilau kecil.
- Judul penonton: `Penonton`, `Teman dekat` (50 koin), `Pendukung utama` (500 koin).
- Portrait 1080x1920 memakai `scene.json`, landscape 1920x1080 memakai `scene-landscape.json`. Orientasi dipilih otomatis dari ukuran layar, dan bisa dipaksa dengan `?orient=portrait` atau `?orient=landscape`.

### Menyetel tema

Isi `themes/bites/theme.json`:

| Bagian | Arti |
|---|---|
| `hosts`, `hosts-landscape` | Posisi dan ukuran host per orientasi |
| `ai.persona` | Watak kedua host untuk AI |
| `ai.fallback` | Balasan lokal bila API belum diisi |
| `voice` | Suara TTS Indonesia, prosodi, dan kalimat per jenis event |
| `settings` | Kontrol yang muncul di halaman Setelan |

`x` dan `y` adalah rasio 0 sampai 1 pada frame. `height` adalah tinggi host sebagai rasio tinggi frame. Contoh: `x: 0.28` berarti host di 28 persen lebar layar.

Ukuran dan posisi host juga bisa digeser dari halaman Setelan lewat `hostSize`, `hostX`, dan `hostY`. Nilainya pengali, bukan piksel, supaya tetap benar di dua orientasi.

### Menambah atau mengganti host

1. Taruh model Live2D Cubism 3 di `themes/bites/assets/live2d/<nama>/`.
2. Perbaiki `FileReferences.Textures` di `.model3.json` ke `texture/texture_00.png`.
3. Tambah entri di `hosts` pada `theme.json`.
4. Sesuaikan `x` supaya tidak bertumpuk dengan host lain.

Model harus punya `ParamEyeLOpen`, `ParamMouthOpenY`, dan `ParamAngleX` agar kedip, mulut, dan toleh kepala bekerja. Parameter lain opsional.

## Suara

Host bicara memakai suara AI, bukan rekaman.

**Suara AI (utama).** Isi **API key suara AI Gemini** di halaman Setelan. Mesinnya Gemini TTS, mendukung bahasa Indonesia, dan satu-satunya yang bisa mengatur gaya bicara: ceria, malu, kaget, dan seterusnya, mengikuti mood balasan host. Per mood punya gayanya sendiri, jadi host tidak terdengar datar. Suara tiap host dipilih di `voice.voices[nama].aiVoice` (`Leda` untuk Arian, `Puck` untuk Lucian, `Fenrir` untuk host kedua). Daftar lengkap nama suara ada di dokumentasi Gemini TTS.

Gaya bisa ditimpa per baris dengan menulis markah di awal teks: `[gaya: sangat pelan dan berbisik] Halo semua`. Markahnya tidak ikut dibacakan.

**Cadangan otomatis.** Kalau kunci belum diisi, kuota habis, kunci ditolak, atau jaringan putus, baris yang sama langsung diucapkan mesin bawaan tanpa memutus live:

| Urutan | Mesin | Butuh |
|---|---|---|
| 1 | Gemini TTS | API key, internet |
| 2 | Edge TTS (`id-ID-GadisNeural`, `id-ID-ArdiNeural`) | internet |
| 3 | TTS bawaan perangkat | tema mengisi `voice.fallback` |

Setiap mesin dicoba tiga kali sebelum turun ke mesin berikutnya, dengan anggaran 20 detik per baris. Panel menampilkan alasan turunnya, dan kuota habis dibedakan dari kunci ditolak supaya kamu tahu apa yang harus diperbaiki.

- Hanya voice Indonesia. `voice.voices` mengatur prosodi tiap profil. `voice.voices.second` dipakai host kedua.
- Kalimat panjang dipecah di server menjadi maksimal tiga frasa pendek.
- Volume, jeda baca, dan host mana yang bicara diatur di halaman Setelan.
- SFX dan musik ada di `themes/<id>/assets/sfx` dan `assets/music`, diputar `public/sdk/audio.js` dengan cooldown dan batas suara bersamaan. Buat dengan `node tools/make-audio.mjs`.

### Mulut host mengikuti suara

Mulut host tidak lagi ditebak dari panjang teks. `public/sdk/live2d.js` membaca amplitudo audio yang sedang diputar lewat `Kit.audio.level()` (Analyser di bus suara), lalu mendekatkan nilai `ParamMouthOpenY` perlahan tiap frame. Hasilnya mulut mulai saat suara benar-benar berbunyi, menutup saat suara selesai, dan bergerak halus tanpa lompatan.

Sebelumnya mulut dimulai saat teks tiba, dua sampai tiga detik sebelum MP3 siap, lalu diam ketika audionya justru berbunyi. Geraknya juga gelombang sinus tetap yang melompat dari 0 ke 0,63 dalam satu frame.

## AI host

Balasan disusun `src/core/ai-host.js` lewat API apa pun yang kompatibel OpenAI. Isi **API key DeepSeek**, **Alamat API**, dan **Model AI** di halaman Setelan. Bawaannya `https://api.deepseek.com` dengan model `deepseek-chat`.

Tanpa API key, host memakai balasan lokal dari `ai.fallback` di `theme.json`, jadi live tetap berjalan.

Batas yang sudah diuji:

- Balasan panjang dipotong di akhir kalimat, bukan dibuang.
- Koneksi yang menggantung dilepas setelah `ai.timeoutMs`, jadi host tidak diam selamanya.
- `aiCooldownMs` dihitung dari waktu balasan terakhir. Gift besar tetap menyalip.
- Komentar beruntun digabung. Enam puluh komentar menghasilkan dua panggilan API, bukan enam puluh.

## Overlay

Overlay adalah halaman yang ditangkap OBS atau LIVE Studio. Isinya 1080 x 1920, atau 1920 x 1080 di landscape.

- Di HP portrait, kanvas 1080x1920 diskalakan memenuhi layar. Landscape memakai 1920x1080.
- Semua ikon berupa bentuk, badge, dan tipografi tanpa emoji. Teks utama minimal 20px.
- `?safe` menandai area yang tertutup UI TikTok, jadi kamu bisa memastikan teks tidak tertutup.
- Tombol **Layar penuh dan suara** meminta fullscreen, membuka izin audio, dan menyalakan wake lock bila didukung.
- Overlay pause saat tab tersembunyi, dan resolusi dibatasi `2.6e6` piksel agar HP tidak kepanasan.
- Nama dan komentar penonton masuk DOM lewat `textContent`, tidak pernah `innerHTML`.
- Overlay tidak pernah menampilkan tombol pembaruan, ganti server, atau kontrol host, supaya tidak terekam live.

## PWA dan aplikasi mobile

**PWA**: buka lewat HTTPS atau `localhost`, lalu pakai tombol **Pasang aplikasi** atau menu **Tambah ke layar utama**. Service worker hanya menyimpan shell statis (`/home`, `/pwa/*`). Rute live (`/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`, `/panel`) tidak pernah di-cache.

**Aplikasi mobile** membawa server Node di dalamnya. Saat dibuka, aplikasi menyalakan server lokal di `127.0.0.1:3939` lalu membuka `/home`. Data pengaturan dan sesi disimpan di folder data aplikasi. Tanpa VPS, tanpa PC.

- **Android**: unduh APK dari [Releases](https://github.com/rzzroza/OpenStream/releases/latest). Pilih `arm64-v8a` untuk HP 64-bit atau `armeabi-v7a` untuk 32-bit. APK tanpa akhiran ABI adalah build universal. Aplikasi memeriksa pembaruan di Beranda dan Setelan.
- **Layanan latar depan**: notifikasi rendah menjaga server tetap hidup. Tombol **Izin baterai** di Setelan membuka pengaturan optimasi baterai.
- **Server lain**: pilih **Gunakan server lain** di layar pembuka untuk memakai server VPS atau LAN. Token disimpan terpisah per server.

### Build dan rilis

Workflow `.github/workflows/mobile.yml` berjalan saat push ke `main` yang menyentuh berkas mobile, atau lewat `workflow_dispatch`:

1. Menjalankan seluruh tes.
2. Membangun APK release, dipecah per ABI plus universal, dengan `versionName` `0.8.4-build.N`.
3. Menerbitkan GitHub Release `v0.8.4-build.N` berisi ketiga APK.

APK ditandatangani dengan keystore dari GitHub Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Keempatnya wajib. Kalau salah satu kosong, workflow berhenti dengan pesan jelas, karena APK tanpa tanda tangan tidak bisa dipasang di HP dan pesan dari Android tidak menjelaskan sebabnya. Keystore tidak pernah di-commit.

Setiap Release juga menyertakan `SHA256SUMS.txt`. Ukuran dan checksum APK yang benar ada di sana; kalau berkas yang kamu unduh berbeda, unduhannya terpotong dan Android akan menolaknya dengan pesan seperti "There was a problem parsing the package".

Untuk build lokal:

```bash
pnpm mobile:config   # tulis mobile/www/config.js dari APP_SERVER_URL
pnpm mobile:prepare  # siapkan server Node tertanam di mobile/www/nodejs
pnpm mobile:sync     # config, server tertanam, lalu npx cap sync
```

## Live

### Dengan OBS atau LIVE Studio

1. Buka halaman Live, klik **Buka overlay**. Pakai `/overlay?safe` untuk memastikan teks aman.
2. Tambahkan jendela browser overlay ke OBS atau LIVE Studio. Untuk OBS ke LIVE Studio, pakai OBS Virtual Camera.
3. Buka halaman Live di perangkat lain lewat kontrol LAN atau tunnel untuk mengatur koneksi dan suara. Server harus tetap berjalan selama live.

### Dari HP tanpa OBS

1. Buka aplikasi Open Stream, atau jalankan server di VPS atau Termux.
2. Buka halaman Live, isi username TikTok, klik **Sambung**.
3. Untuk overlay di perangkat kedua, nyalakan kontrol LAN atau tunnel di halaman Server, lalu buka alamat yang diberikan.
4. Di TikTok, pilih **LIVE > Mobile gaming / Bagikan layar**, mulai live, lalu kembali ke overlay dan tekan **Layar penuh dan suara**.

Opsi Mobile gaming tidak tersedia di semua akun dan region. Audio TTS diputar browser dan belum tentu ikut terekam saat bagikan layar. Di Termux, jalankan `pkg install nodejs`, lalu `pnpm install && pnpm start`.

### Server sendiri

Server bisa berjalan di VPS, PC, laptop, atau HP Android lewat Termux. Untuk akses publik, letakkan di belakang reverse proxy HTTPS, karena WebSocket aman hanya tersedia lewat HTTPS.

```text
domainmu.example.com {
    reverse_proxy 127.0.0.1:3939
}
```

## Pengembangan

Semua yang kamu perlukan untuk mengubah dan menguji kode.

### Script

| Perintah | Fungsi |
|---|---|
| `pnpm start` | Server di port 3939 |
| `pnpm dev` | Server dengan watch mode |
| `pnpm preview` | Autopilot lokal dengan folder data sementara |
| `pnpm test` | Seluruh tes `node --test` |
| `pnpm mobile:config` | Menulis `mobile/www/config.js` dari `APP_SERVER_URL` |
| `pnpm mobile:prepare` | Menyiapkan server Node tertanam |
| `pnpm mobile:copy` | Config, server tertanam, lalu `cap copy` |
| `pnpm mobile:sync` | Config, server tertanam, lalu `cap sync` |
| `pnpm assets:cut` | Memotong sprite sheet dengan `tools/cut-sheet.py` |
| `pnpm assets:alpha` | Menghapus latar hitam dengan `tools/black-to-alpha.py` |
| `pnpm assets:webp` | Mengoptimalkan aset dengan `tools/optimize-assets.sh` |
| `pnpm assets:icons` | Membuat ikon aplikasi dan banner dari `tools/make-icons.mjs` dan `tools/make-banner.mjs` |

### Tes

```bash
pnpm test
```

Penjaga utama:

- `test/bites-theme.test.js`: dua host Live2D, kelengkapan moc3 dan tekstur, urutan pemuatan engine, ukuran dan posisi host, API key rahasia.
- `test/ai-host.test.js` dan `test/ai-host-settings.test.js`: antrean AI, jeda, balasan kepanjangan, koneksi menggantung, fallback lokal, redaksi API key.
- `test/tts.test.js`: voice `id-ID`, prosodi, cache, dan cadangan TTS perangkat.
- `test/soak.test.js`: 20 menit lalu lintas komentar dan gift dengan jam semu, antrean tetap terbatas.
- `test/audit-fixes.test.js`: keamanan rute, token remote, dan CSP.
- `test/app-update.test.js` dan `test/mobile-url.test.js`: updater APK sadar ABI dan validasi URL.
- `test/pwa.test.js`: manifest, service worker, dan penjaga overlay.

### Konvensi tema

- Tema baru disalin dari `themes/template` (2D) atau `themes/template-3d` (3D), lalu didaftarkan di `config.json` atau dipilih di halaman Game.
- Jangan mengubah `src/` atau `public/sdk/` untuk kebutuhan satu tema. Taruh logika khusus di `theme.js`.
- Data penonton selalu masuk DOM lewat `textContent` atau escaping, bukan `innerHTML`.
- Jangan commit `data/`, `assets/raw/`, token, atau key.
- Kunci tema dijelaskan di `themes/template/theme.json`, `themes/template-3d/theme.json`, dan `DESIGN.md`.

## Masalah yang sering muncul

| Gejala | Periksa |
|---|---|
| Halaman Live bilang "Belum tersambung" atau "@username belum live" | Username tanpa `@`, klik **Sambung**, pastikan akun sedang live. |
| Tidak ada suara | Tekan **Layar penuh dan suara** sekali, naikkan volume media, pastikan server bisa mengakses internet. |
| Host diam padahal ada komentar | Cek **Host membalas komentar dan gift** di Setelan, dan apakah API key sudah diisi. Tanpa key, host memakai balasan lokal. |
| Suara berubah jadi lebih datar | Layanan Edge TTS sedang gagal. Cadangan TTS perangkat aktif. Cek koneksi internet. |
| `403 Forbidden host` | Buka lewat `localhost` atau `127.0.0.1`, nyalakan kontrol LAN di halaman Server, atau akses lewat domain HTTPS. |
| Perangkat lain diminta token | Masukkan token dari halaman Server, atau buka tautan yang sudah berisi `?token=`. |
| Tunnel gagal menyambung | Periksa internet, lalu klik **Mulai tunnel** lagi. |
| Layar terpotong di desktop | Overlay memakai rasio 9:16. Pakai layar portrait atau jendela sempit. |
| Aplikasi tidak membuka server lokal | Pastikan build memuat `mobile/www/nodejs`. Jalankan `pnpm mobile:prepare` sebelum build, lalu **Coba lagi**. |

## Lisensi

MIT, lihat [LICENSE](LICENSE). Aset tema tercatat di `themes/<id>/CREDITS.md`.
