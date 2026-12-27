# Changelog

## 2.0.0 (2026-12-27)

### Identitas Open Stream

- Aplikasi dan proyek menjadi **Open Stream** dengan appId Android/iOS `com.rzzroza.openstream`, paket `openstream` versi `2.0.0`, dan repo `rzzroza/OpenStream`.
- Branding di layar pembuka, PWA, ikon, notifikasi, dan antarmuka disatukan; nama dan aset lama dihapus.
- Deskripsi dan metadata proyek dirapikan untuk rilis publik.

### Aplikasi dan navigasi

- Shell aplikasi satu layar dengan navigasi bawah tetap: Beranda, Game, Panel, Live, Server, dan Setelan. Bantuan dan Privasi dibuka dari Beranda atau Setelan.
- Back Android kembali ke halaman sebelumnya atau Beranda, tidak langsung menutup aplikasi.
- Beranda memuat ringkasan status, pemeriksaan perangkat, panduan awal 4 langkah, dan banner pembaruan.
- Halaman Game, Live, Server, Setelan, Bantuan, dan Privasi dibangun ulang dalam bahasa Indonesia yang konsisten.
- Panel host dipecah menjadi tab Ringkasan, Kontrol, Gift custom atau Statistik, dan Aktivitas. Kontrol tes manual dan panel duplikat dihapus; pengaturan suara dan tampilan dipusatkan di Setelan.
- Halaman `/` mengarah ke `/home`; `/overlay` mengarah ke overlay tema aktif.

### Kontrol jarak jauh dan server

- Kontrol satu jaringan lokal nonaktif secara default, dengan token acak persisten dan tampilan alamat siap salin.
- Kontrol luar jaringan memakai tunnel localtunnel yang dinyalakan dan dihentikan manual dari halaman Server.
- Token kontrol dikirim lewat query, header, atau cookie `os_token`; token query dipindahkan ke cookie HttpOnly dan dibersihkan dari URL.
- Perangkat jarak jauh wajib token dan tidak dapat mengubah pengaturan server, tunnel, token, atau port. Token tidak dikirim ke `/api/remote` perangkat jarak jauh.
- Port server lokal dapat diubah dari halaman Server dan berlaku setelah restart.
- Server tetap mendengarkan semua antarmuka agar kontrol LAN dapat dinyalakan tanpa restart; permintaan non-lokal tetap ditolak sampai `allowLan` aktif. `KIT_LOOPBACK_ONLY=1` tersedia untuk mode loopback murni.
- `/api/health` mengembalikan `Cache-Control: no-store`; diagnostik dan onboarding disimpan di server.

### Android dan iOS

- Proyek Capacitor 8.7.2 Android/iOS dengan package `com.rzzroza.openstream` dan nama **Open Stream**.
- Server Node tertanam lewat `@capawesome/capacitor-nodejs`; `tools/prepare-mobile-node.mjs` menyiapkan `mobile/www/nodejs` termasuk `localtunnel`.
- Layar pembuka lokal mencoba server tertanam lebih dulu, fallback ke server cadangan yang tersimpan, dan menyediakan mode server manual.
- Jembatan native `LiveApp` Android menyediakan info versi/ABI, ganti server, layanan latar depan, izin baterai, dan pemasang pembaruan APK.
- Layanan latar depan `OpenStreamService` menjaga server live tetap berjalan dengan notifikasi rendah.
- Workflow GitHub Actions membangun APK per ABI (`arm64-v8a`, `armeabi-v7a`) plus universal, menerbitkan GitHub Release `v2.0.0-build.N`, dan membangun IPA unsigned iOS di runner `macos-15-intel`.
- APK release ditandatangani dari GitHub Secrets; tanpa secret build tetap berupa APK unsigned untuk pengujian. Keystore tidak di-commit.

### Game dan tema

- **MBG vs SAWIT** (`themes/mbg-sawit`): game 3D Three.js dua warung tanpa ronde dan tanpa pemenang. Komentar `mbg`/`sawit` memasukkan atau memindahkan penonton, 24 menu MBG, sawit/minyak 1 sampai 10 kg, peran penjual MBG, asisten, dan penjual SAWIT yang bertukar langsung, serta editor gift custom di panel host.
- **Vote Kebiasaan sehari-hari** (`themes/meme-battle`): 3 ronde per match, 240 situasi bertingkat, kartu 1 sampai 5, Rose dan Finger Heart, peringkat, progresi lintas match, dan telemetri.
- Tempel Live di overlay dan pengaturan Vote Kebiasaan sehari-hari.
- TTS Indonesia dengan prosody, efek Web Audio, host hidup, SFX dan musik bawaan.

### Pembersihan dan keamanan

- Hapus dashboard lama; halaman Game kini bagian dari shell aplikasi.
- Tautan **Lihat overlay** hanya tampil untuk game aktif; `/themes/<id>/index.html` milik game nonaktif dialihkan ke `/overlay` agar overlay tidak merender state game lain.
- Hapus panel tes manual dan duplikasi pengaturan; kontrol tes server tetap dipertahankan untuk kebutuhan tes otomatis.
- Hapus keystore lama yang sebelumnya di-commit; `.gitignore` menambah `.codegraph/` dan keystore release.
- Service worker versi 2 hanya menyimpan shell `/home` dan `/pwa/*`; data live tidak pernah di-cache.
- Overlay menjaga teks minimal 20px, `?safe`, pause saat tab tersembunyi, batas DPR `2.6e6`, dan data penonton lewat `textContent`.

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
- **Dokumen**: `README.md`, `DESIGN.md`, dan `AGENTS.md`.
