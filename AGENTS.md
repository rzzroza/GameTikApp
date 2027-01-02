# AGENTS.md

Petunjuk untuk agen koding AI (Claude Code, Codex, Gemini CLI, Cursor...) yang bekerja di repo ini. `CLAUDE.md` menunjuk ke sini. Balas pengguna dalam bahasanya. Dokumentasi yang dilihat pengguna untuk kedua game berbahasa Indonesia.

## Isi repo ini

Open Stream: aplikasi TikTok LIVE autopilot dengan dua game siap pakai. Server Node menerima event TikTok LIVE (gift, like, chat, join) dan overlay 1080 x 1920 bereaksi lewat sebuah **tema**. Pengguna biasanya meminta agen merapikan game/tema atau mengerjakan aplikasi mobile; mengubah inti jarang diperlukan.

| Path | Isi |
|---|---|
| `src/server.js` | HTTP + WebSocket, pemuatan tema, suara, konten otomatis, halaman aplikasi, kontrol jarak jauh, ekspor `ready` untuk server tertanam |
| `src/remote.js` | Token kontrol persisten, alamat LAN, hub proxy localtunnel |
| `src/core/` | Pipeline event: normalisasi -> streak (combo) -> aturan -> engine -> sesi; `ai-host.js`, `telemetry.js`, `voice.js`, `tts.js`, `draws.js` |
| `src/providers/` | Sumber: TikFinity, sambungan langsung, demo, manager (menyambung ulang) |
| `public/app.html`, `public/pwa/app.js` | Shell aplikasi di `/home`, `/games`, `/panel`, `/live`, `/server`, `/settings`, `/help`, `/privacy`; `/` dialihkan ke `/home` |
| `public/sdk/` | SDK overlay: `kit.js` (menjalankan aksi JSON), `scene.js` (kerumunan 2D, kamera), `scene3d.js` (antarmuka sama dengan Three.js, `"renderer": "3d"`), `stage3d.js` (lampu bergerak 3D, laser, layar video, efek `fx3d`), `fx.js`, `audio.js`, `hud.js`, `assets.js`, `geometry.js`, `live-sdk.js` |
| `public/sdk/live2d.js` | Renderer Live2D: dua host Cubism, kedip, mulut, ekspresi (`"renderer": "live2d"`) |
| `public/pwa/` | Manifest, service worker, `app.css`, tombol pasang, `app-update.js` (pembaru APK Android yang paham ABI) |
| `themes/template/`, `themes/template-3d/` | Kerangka kosong 2D / 3D untuk tema baru (`"template": true`, tersembunyi dari halaman Game) |
| `themes/bites/` | Tema Live2D dua host (Arian dan Lucian): overlay 1080x1920, model moc3, AI host |
| `mobile/` | Shell aplikasi Android Capacitor: server Node tertanam (`mobile/runtime/index.cjs`, hasil generate `mobile/www/nodejs`), layar peluncur lokal, jembatan native Android `LiveApp`, foreground service |
| `.github/workflows/` | `ci.yml` (tes, termasuk tes browser) dan `mobile.yml` (tes, rilis APK Android per ABI) |
| `tools/` | `make-audio.mjs` (SFX/musik prosedural, butuh ffmpeg), `write-app-config.mjs` (`APP_SERVER_URL`), `prepare-mobile-node.mjs` (server Node tertanam), pengolahan aset |
| `mobile/runtime/` | Titik masuk server Node tertanam (`index.cjs`), disalin ke `mobile/www/nodejs` saat build |
| `test/` | `node --test` |

## Perintah

```bash
pnpm install          # pertama kali (atau run.bat di Windows)
pnpm start            # server di http://localhost:3939
pnpm dev              # mulai ulang saat src/ berubah
pnpm preview          # autopilot lokal tanpa menyambung ke TikTok (folder data sementara)
pnpm test             # tes core, game, server, PWA, mobile
pnpm mobile:config    # tulis mobile/www/config.js dari APP_SERVER_URL
pnpm mobile:prepare   # siapkan server Node tertanam di mobile/www/nodejs
pnpm mobile:sync      # tulis config + siapkan server Node + cap sync (Android)
pnpm assets:cut <sheet.png> <out.png> --auto --scale 0.7 --preview <check.png>
pnpm assets:alpha <in.jpg> <out.png> --max 1024
pnpm assets:icons     # ikon aplikasi (PWA + Android) dan banner README
```

`assets:*` butuh [uv](https://docs.astral.sh/uv/) (mengambil pillow, numpy). Build APK di GitHub Actions, bukan di HP yang tidak stabil.

## Membuat tema

Kedua game di atas sudah live; `themes/template` dan `themes/template-3d` adalah kerangka kosong. Saat pengguna meminta tema baru (atau "bantu saya mulai"):

0. **Wawancara dulu, koding kemudian.** Tanya beberapa hal sekaligus: ruang dan suasana, penonton jadi siapa, tiap level gift memicu apa, perintah chat dan undian, gelar dan target, kalimat suara, aset yang mereka punya, cara mereka siaran. Tawarkan 2-3 pilihan konkret saat mereka ragu. Lalu tulis rencana satu halaman dan **tunggu persetujuan mereka** sebelum membuat berkas.
1. Salin `themes/template` (2D) atau `themes/template-3d` (3D: model GLB, lihat `themes/template-3d/scene.json`) -> `themes/<nama-tema>` (bahasa Inggris, kebab-case). Setel `"theme": "<nama-tema>"` di `config.json` atau pilih di halaman Game.
2. **Aset**: kalau mereka belum punya, tulis prompt gambar yang jelas dan taruh berkasnya di `themes/<nama>/assets/`. Jangan menggambar aset lewat kode sebagai pengganti gambar sungguhan, kecuali pengguna memang menginginkannya.
3. Latar -> `scene.json`: buka `/overlay?scene`, setel `horizonY`, `person`, `floor`, `aisle`, `seats`, `points` sampai orang berdiri tepat di lantai.
4. `theme.json`: `actions`, `rules`, `voice`, `characters`, `hud`, `colors`, `sounds`; opsional `draws`, `periodic`, `prompts`, `reactions`, `titles`, `goals`. Lihat `theme.json` milik template dan game untuk semua kuncinya.
5. Tulis `theme.js` hanya bila JSON tidak bisa.
6. Periksa: buka `/panel` untuk status dan kontrol, `/settings` untuk suara dan tampilan, dan `/overlay?safe` untuk memastikan teks ada di dalam area aman. Panel host sudah tidak punya kontrol uji.

Tema boleh tinggal di repo sendiri: `KIT_THEMES_DIR`, `KIT_DATA_DIR`, `KIT_CONFIG` (lihat README).

## Mulai siaran

Saat pengguna ingin siaran atau menyiapkan streaming, **tanya dulu sebelum memberi langkah**:

1. Aplikasi mana yang menayangkan gambar: LIVE Studio menangkap jendela overlay (A), OBS -> Virtual Camera -> LIVE Studio (B, paling halus), atau OBS dengan stream key (C)?
2. Akunnya mengizinkan apa: sudah bisa memakai LIVE Studio, atau punya stream key? Kalau Studio menolak akses, itu harus mereka urus di TikTok dulu.
3. Data live: halaman Live menyambung langsung (username, lalu **Sambung**); provider TikFinity dan demo hanya tersisa di config server untuk setup lama.

Lalu antar mereka melewati satu jalur itu saja (README memuat langkah OBS/LIVE Studio dan siaran dari HP). `run.bat` harus berjalan selama siaran di desktop; aplikasi Android menjalankan server Node tertanamnya sendiri. Lihat README untuk aplikasi mobile.

## Aturan

- **Tema tidak mengubah inti.** Fitur yang belum ada ditaruh di `theme.js`; ubah `src/` atau `public/sdk/` hanya saat pengguna ingin meningkatkan kit untuk semua tema, lalu jalankan `pnpm test`.
- **Bingkai 1080 x 1920, ditonton di HP**: teks 20px atau lebih; jaga teks dan panel di dalam area aman (`Kit.safe`: atas 240px, 100px tiap sisi, paruh kiri dari y 1250, bawah dari y 1760). Jangan menutupi subjek utama latar.
- **Data penonton tidak dipercaya**: nama dan komentar masuk ke DOM lewat `textContent` atau escaping, jangan pernah lewat `innerHTML` mentah.
- **Siaran ramai**: tanpa loop, partikel, atau suara tanpa batas; pakai batas bawaan (`maxTags`, `fps`, `sounds.cooldown`).
- **Halaman bisa dimuat ulang kapan saja**: status yang layak disimpan datang dari server (`Live.on('state')`), bukan hanya variabel halaman.
- **Bahasa Indonesia untuk semua yang dibaca manusia**: komentar kode, judul tes, pesan commit, teks UI, dokumentasi. Istilah teknis tanpa padanan wajar tetap apa adanya (`overlay`, `token`, `commit`, `fallback`). Nama variabel dan berkas berbahasa Inggris. Suara dan UI memakai voice `id-ID` saja. Tanpa emoji, tanpa em dash, tanpa teks Vietnam. Template kit memakai voice `id-ID` sebagai bawaan.
- **Jangan commit** `data/` (sesi live, aturan hasil sunting, cache suara, setelan lokal), `assets/raw/`, kunci atau token (`signApiKey`, `controlToken`, `KIT_CONTROL_TOKEN`), `mobile/www/nodejs`, atau `.codegraph/`. Tanda tangan rilis datang dari GitHub Secrets; jangan pernah commit keystore rilis.
- **Aplikasi mobile**: Android menjalankan server Node tertanam (`@capawesome/capacitor-nodejs`) dari `mobile/www/nodejs`, disiapkan oleh `tools/prepare-mobile-node.mjs` (di-gitignore). Mode server eksternal (VPS/LAN/Termux) tetap tersedia dari layar peluncur, yang mencoba server lokal dulu lalu jatuh ke server tersimpan. Tombol pembaruan dan ganti server tidak boleh muncul di overlay. GitHub Actions adalah jalur build. `src/server.js` mengekspor `ready` dan `src/core/tts.js` mengimpor `node:child_process` secara lazy untuk runtime mobile. Android memakai foreground service `OpenStreamService` dan penanganan tombol Back lewat `window.openStreamBack`; pertahankan paket `com.rzzroza.openstream` dan nama aplikasi Open Stream.
- **Kontrol jarak jauh**: listener LAN mati secara bawaan (`allowLan: false`, token persisten acak). Host jarak jauh (LAN, tunnel, server eksternal) wajib token kontrol dan tidak boleh mengubah setelan server, tunnel, token, atau port. Akses lokal tanpa token dipertahankan untuk tes dan desktop. Tunnel memakai localtunnel, dinyalakan dan dimatikan manual. Jangan pernah membocorkan token ke `/api/remote` jarak jauh.
- **Host BITES**: balasan AI selalu jatuh ke Arian, dan hanya tanggapan host kedua yang diucapkan Lucian (`slotForAbout` menurut `about`, bukan giliran). Mereka butuh WebGL, dan `unsafe-eval` harus tetap diizinkan di CSP (PixiJS mengompilasi shader dengan `new Function()`). Suara host tetap diam selama pemanasan sampai ada sambungan live, event penonton, atau perintah host.
- **Batas overlay**: jaga teks kanvas >= 20px, `?safe`, jeda saat tab tersembunyi (`kit.js` memeriksa `document.hidden`), dan batas DPR 2.6e6.
- **Batas efek klien**: partikel punya plafon total di `public/sdk/fx.js` (`CAP`), bukan hanya per panggilan. Glow memakai sprite yang di-cache, bukan `shadowBlur`. Menambah efek baru wajib menghormati `CAP`.
- **Node audio harus dilepas**: `public/sdk/audio.js` memutus `GainNode`/`BufferSource` di `onended` dan mengosongkan `el.src` setelah bicara. Tanpa itu ribuan node menumpuk per jam dan audio mulai telat dari gambar.
- **Data penonton tidak dipercaya juga sebagai kunci objek**: `session.players` memakai `Object.create(null)` karena id bisa berisi `__proto__` atau `toString`. Jangan ganti ke objek biasa.
- **Kegagalan tidak boleh mematikan jalur**: `ws.on('error')` wajib ada di setiap socket, antrean TTS memakai `try/finally`, dan penulisan berkas cache/sesi selalu dibungkus. Satu galat tidak boleh menghentikan siaran.
- **Mulut host mengikuti suara**: `public/sdk/live2d.js` membaca amplitudo lewat `Kit.audio.level()`, bukan menebak dari panjang teks. Jangan kembalikan `talk(who, ms)` berbasis jumlah karakter: itu penyebab mulut bergerak sebelum suara ada, dan gerak patah.
- **Kepadatan piksel host**: setelan `hostQuality` (100 = 1x, 112 = bawaan di anggaran aman 2,6 juta piksel, 200 = 4K). Nilai di atas 112 hanya kalau operator memintanya: GPU HP kelas menengah bisa kehilangan konteks WebGL.
- **Suara host**: Gemini TTS bila `aiVoiceKey` diisi, lalu Edge TTS, lalu TTS perangkat. Jangan buat jalur yang berhenti ketika satu mesin gagal.
- Catat kredit aset di `themes/<id>/CREDITS.md`.
