# Changelog

## 2.0.0 (2026-12-26)

### Game dan tema

- **MBG vs SAWIT** (`themes/mbg-sawit`): game 3D Three.js dua warung tanpa ronde dan tanpa pemenang. Komentar `mbg`/`sawit` memasukkan atau memindahkan penonton, 24 menu MBG, sawit/minyak 1 sampai 10 kg, peran penjual MBG, asisten, dan penjual SAWIT yang bertukar langsung, serta editor gift custom di panel host.
- **Vote Kebiasaan sehari-hari** (`themes/meme-battle`): 3 ronde per match, 240 situasi bertingkat, kartu 1 sampai 5, Rose dan Finger Heart, peringkat, progresi lintas match, dan telemetri.
- Tempel Live di overlay dan panel host Vote Kebiasaan sehari-hari.
- Panel host kedua game di `/panel` dengan pengaturan suara `voiceFx` dan `voiceSoftness` serta alat tes; Vote Kebiasaan juga punya statistik live, progresi lintas match, dan Tempel Live.
- Dashboard `/games` untuk memilih game aktif.
- TTS Indonesia dengan prosody, efek Web Audio, host hidup, SFX dan musik bawaan.

### Pembersihan

- Hapus panel legacy `public/control/`; `/control` diarahkan ke `/panel`, `/panel` tanpa `host.html` diarahkan ke `/games`.
- Hapus game lama (`serbu-komentar`, `lari-kilat`, `arena-neon`), engine, tes, aset, dan dokumen rencana lamanya.
- Pangkas SFX dan entri `sounds` yang tidak dipakai; `tools/make-audio.mjs` hanya membuat SFX yang dipanggil.
- Dokumentasi pengguna dirapikan dan diterjemahkan ke bahasa Indonesia; dokumen Vietnam usang dihapus.

### Aplikasi mobile dan rilis otomatis

- Proyek Capacitor 7.6.11 di `mobile/` untuk Android dan iOS, appId `com.duycuf.livegame`, nama **Live Game**, ikon dari `public/pwa/icons/`.
- Layar pembuka lokal berbahasa Indonesia untuk mengisi alamat server dan token host opsional, tersimpan di SharedPreferences.
- Jembatan native `LiveApp` Android untuk ganti server dan memasang APK pembaruan hanya dari rilis GitHub repo ini.
- `public/pwa/app-update.js` memeriksa rilis GitHub di `/games` dan panel host, menampilkan tombol **Perbarui aplikasi**, dan diam di browser/iOS.
- Workflow GitHub Actions: `ci.yml` menjalankan tes; `mobile.yml` membangun APK release bertanda tangan keystore sideload, membuat GitHub Release `v2.0.0-build.N`, dan membangun IPA unsigned iOS sebagai artifact.
- iOS memakai Swift Package Manager; ATS mengizinkan server HTTP lokal pengguna.
- Panduan lengkap di `docs/MOBILE-APP.md`.

### PWA

- `public/pwa/sw.js` versi 2 dengan shell `/games`, `/pwa/pwa.js`, dan `/pwa/app-update.js`; data live tidak pernah di-cache.
- Token host dipertahankan antara `/games` dan `/panel`.

### Metadata dan tes

- `package.json` menjadi `tiktok-live-kit` versi `2.0.0` dengan script mobile dan metadata repo.
- `config.json` bawaan memakai tema `mbg-sawit` dan username TikTok kosong; pengaturan lokal `data/settings.json` tetap menang.
- Tes baru untuk MBG vs SAWIT, updater aplikasi, dan validasi alamat server mobile.

## 1.0.1 (2026-11-02)

- Voice: sapaan dan pembacaan komentar tidak lagi hilang saat baris tetap dirender di latar.
- Dokumentasi awal.

## 1.0.0 (2026-11-01)

Rilis bersama pertama.

- **Sumber live**: TikFinity Desktop, konektor langsung (`tiktok-live-connector`), dan demo; pemilihan sumber otomatis, sambung ulang otomatis.
- **Core**: dedupe, combo gift, aturan gift (ID ke nama ke tier harga), perintah chat dengan cooldown, kata kunci join, papan peringkat, judul, target, simpan sesi, ekspor CSV.
- **Overlay SDK**: kerumunan perspektif, karakter dari lembar animasi, efek, suara dengan cooldown, kamera, HUD, safe zone `?safe`, batas FPS, reload otomatis saat macet.
- **Aksi JSON**: langkah per tier gift atau perintah chat tanpa kode; `theme.js` untuk bagian kustom.
- **Konten otomatis**: undian chat, pengumuman berkala, prompt saat chat sepi.
- **Tema di repo sendiri**: `KIT_THEMES_DIR`, `KIT_DATA_DIR`, `KIT_CONFIG`.
- **Alat aset**: `pnpm assets:cut` dan `pnpm assets:alpha`.
- **Dokumen**: `docs/THEME.md`, `docs/ASSETS-GUIDE.md`, `docs/GO-LIVE.md`, dan `AGENTS.md`.
