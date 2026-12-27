# Aplikasi mobile dan rapikan repo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bungkus game LIVE yang ada sebagai aplikasi Android/iOS dengan build dan rilis otomatis di GitHub Actions, pembaruan APK dari dalam aplikasi, serta bersihkan file mati dan rapikan dokumentasi repo.

**Architecture:** Capacitor 7 membungkus layar pembuka lokal di `mobile/www` yang menyimpan alamat server pengguna lalu membuka dashboard server di WebView. Server Node tetap menjalankan game, TikTok LIVE, TTS, dan WebSocket. Android memakai jembatan native `LiveApp` untuk ganti server dan memasang APK rilis GitHub; halaman web memeriksa rilis lewat `public/pwa/app-update.js`. Workflow GitHub Actions menguji, membangun APK, membuat Release terbaru, dan membangun IPA unsigned.

**Tech Stack:** Node.js 22, Capacitor 7.6.11, Android Gradle/Java 21, Swift Package Manager iOS, GitHub Actions, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-26-mobile-app-dan-rapikan-repo-design.md`

## Global Constraints

- UI, suara, game, dan dokumen pengguna berbahasa Indonesia; tanpa emoji, tanpa em dash, tanpa teks Vietnam di game.
- Teks kanvas overlay minimal 20px, safe zone `Kit.safe`, `?safe`, pause tab tersembunyi, batas DPR `2.6e6`, data penonton lewat `textContent` atau escaping.
- Tidak menambah dependency runtime game. `pnpm test` harus tetap lulus.
- `data/`, kunci pribadi, token (`signApiKey`, `controlToken`, `KIT_CONTROL_TOKEN`), dan aset `assets/raw/` tidak pernah di-commit. Keystore sideload Android yang di-commit hanya untuk sideload dan bukan untuk Play Store.
- Tombol pembaruan dan pembuka server tidak boleh muncul di overlay.

## Review Focus

- Halaman dari server yang memanggil `LiveApp` saat dibuka di browser biasa atau iOS harus berjalan normal tanpa error.
- Navigasi ulang ke layar pembuka lokal dari halaman server di Android harus membuka layar pembuka, bukan halaman server lagi.
- Pemeriksaan rilis saat GitHub API gagal atau belum ada rilis harus diam otomatis dan tidak menghalangi game.
- APK baru harus bisa dipasang di atas APK lama dengan kunci sideload yang sama dan versionCode yang naik.
- Jalur `/control` dan `/panel` pada theme tanpa `host.html` harus tetap mengarah ke halaman yang ada.

## Tasks

### Task 1: Pembersihan aset dan rute mati
**Files:** `src/server.js`, `public/control/`, `themes/*/assets/sfx/`, `themes/*/theme.json`, `tools/make-audio.mjs`, `test/*.js`, `data/*` lokal.

- [ ] Hapus `public/control/`, arahkan `/control` dan `/control/*` ke `/panel`, `/panel` tanpa host ke `/games`.
- [ ] Hapus SFX yang tidak dipanggil dan entri `sounds` yang tidak dipakai; pangkas `tools/make-audio.mjs` agar hanya membuat SFX yang dipakai.
- [ ] Hapus dokumen dan rencana lama yang membahas game yang sudah dihapus serta file `data/` lokal game lama.
- [ ] Perbarui tes server yang terdampak dan jalankan `node --test`.

### Task 2: Jembatan halaman web untuk aplikasi
**Files:** `public/pwa/app-update.js`, `public/pwa/sw.js`, `public/games.html`, `themes/meme-battle/host.html`, `themes/mbg-sawit/host.html`, `test/app-update.test.js`.

- [ ] Implementasikan `public/pwa/app-update.js`: parser rilis, pilihan aset APK, pembanding build, UI cek pembaruan dan tombol ganti server, diam di browser/iOS, caching 6 jam.
- [ ] Pertahankan token host antar halaman `/games` dan `/panel`, tambahkan script modul ke halaman non-overlay.
- [ ] Tambah tes unit untuk fungsi murni dan jalankan tes.

### Task 3: Proyek Capacitor dan shell lokal
**Files:** `package.json`, `pnpm-lock.yaml`, `capacitor.config.json`, `mobile/www/index.html`, `mobile/www/config.js`, `tools/write-app-config.mjs`, `mobile/android/`, `mobile/ios/`.

- [ ] Tambah devDependencies Capacitor 7.6.11 dan script mobile.
- [ ] Buat layar pembuka lokal berbahasa Indonesia dengan validasi alamat server dan token opsional.
- [ ] Generate native Android/iOS lewat Capacitor CLI, sesuaikan `MainActivity`, `LiveAppBridge`, manifest, ikon, signing sideload, dan `BuildConfig`.
- [ ] Build APK release lokal dengan Gradle sebagai verifikasi.

### Task 4: Workflow GitHub Actions dan rilis
**Files:** `.github/workflows/ci.yml`, `.github/workflows/mobile.yml`.

- [ ] Workflow CI menjalankan `pnpm install --frozen-lockfile` dan `pnpm test`.
- [ ] Workflow mobile menguji, sinkronisasi Capacitor, build APK bertanda tangan dengan versionCode run, membuat GitHub Release `v2.0.0-build.N` dengan asset APK, dan job iOS macOS membangun IPA unsigned sebagai artifact.

### Task 5: Dokumentasi dan metadata repo
**Files:** `README.md`, `AGENTS.md`, `DESIGN.md`, `CHANGELOG.md`, `docs/MOBILE-APP.md`, `config.json`, `.gitignore`, doc lama.

- [ ] Tulis ulang README profesional dan lengkap dalam bahasa Indonesia dengan badge, fitur, arsitektur, cara menjalankan, aturan game, aplikasi mobile, dan tautan dokumen.
- [ ] Perbarui AGENTS, DESIGN, CHANGELOG, config default, `.gitignore`; hapus dokumen lama yang usang.
- [ ] Jalankan seluruh tes, periksa `git status`, commit, lalu push ke `main` memakai token yang diberikan pengguna agar workflow berjalan.
