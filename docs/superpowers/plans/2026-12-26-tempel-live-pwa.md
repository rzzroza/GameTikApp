# Tempel Live per game + PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambah panel Tempel Live yang bisa diatur per game (meme-battle, serbu-komentar) dan menjadikan situs bisa dipasang sebagai PWA.

**Architecture:** Server memperluas data sesi (`topBy`, `recent`) dan mengirim `boards` + `recent` di state. Tiap theme memiliki komponen tempel live sendiri (markup, CSS, JS) yang membaca `Live.on('state'/'settings')`, dengan pengaturan di `theme.json` dan panel host masing-masing. PWA berupa manifest, service worker, ikon, dan registrasi kecil di halaman.

**Tech Stack:** Node.js 20 ESM, WebSocket `ws`, HTML/CSS/JS tanpa build, tes `node --test`, Playwright untuk cek tampilan.

**Spec:** `docs/superpowers/specs/2026-12-26-tempel-live-per-game-design.md`

## Global Constraints
- Semua teks Indonesia, tanpa emoji, em dash, atau teks Vietnam.
- Nama dan komentar penonton masuk DOM lewat `textContent`, tidak pernah `innerHTML`.
- Pengaturan memakai skema `theme.json` yang ada: `toggle`, `select`, `range`.
- Jangan ubah perilaku game, suara, atau rute lama.
- PWA tidak boleh men-cache `/api`, `/ws`, `/tts`, `/overlay`, atau halaman dinamis secara agresif.

## Review Focus
- Nama penonton berisi `<script>` atau karakter aneh tidak boleh menjadi HTML di panel tempel live maupun umpan.
- State lama tanpa `boards`/`recent` atau pemain lama tanpa `follows`/`shares` tidak boleh membuat overlay/panel error.
- Ikon PWA harus PNG valid dan manifest bisa diambil di `/manifest.webmanifest`.
- Pengaturan tempel live harus tetap bertahan setelah reload dan tersimpan per game.
- Tempel live harus muat di portrait 1080x1920 dan landscape 1920x1080 tanpa menutupi arena/host atau overflow.

---

### Task 1: Data sesi per kategori dan kejadian terbaru

**Files:**
- Modify: `src/core/session.js`, `src/core/engine.js`, `src/server.js`
- Test: `test/session.test.js` (baru)

**Interfaces:**
- `session.topBy(metric, n = 5)` dengan metric `like | gift | comment | active | follow | share`.
- `session.recent` array maks 12, `session.pushRecent(item)`.
- `stateMsg()` menambah `boards` dan `recent`.

- [ ] Tulis tes: pemain dengan suka/komentar/gift/follow/share menghasilkan urutan benar; pemain lama tanpa field baru tetap dihitung 0; recent dibatasi 12 dan menyimpan bentuk `{ kind, user, text, at }`; engine menambah `follows`/`shares` pemain.
- [ ] Jalankan tes, pastikan gagal.
- [ ] Implementasi di `session.js` (field default, `topBy`, `pushRecent`, `recent` di `blank` dan load), `engine.js` (increment follows/shares), `server.js` (`emitEvent` pushRecent untuk gift/chat/follow/share, `stateMsg` kirim boards dari `topBy` dan recent).
- [ ] Jalankan `node --test` lulus.

### Task 2: Pengaturan Tempel Live di kedua theme

**Files:**
- Modify: `themes/meme-battle/theme.json`, `themes/serbu-komentar/theme.json`
- Test: `test/live-board-settings.test.js`

**Interfaces:** setting id `liveBoardEnabled`, `liveBoardLike`, `liveBoardGift`, `liveBoardComment`, `liveBoardFollow`, `liveBoardShare`, `liveBoardActive`, `liveBoardTotals`, `liveBoardRecent`, `liveBoardGoal`, `liveBoardMode` (`rotate|duo|stack`), `liveBoardRows` (`3|5`), `liveBoardInterval` range 5-30 default 8, `liveBoardPosition` (`bottom-left|bottom-right|top-left|top-right`), `liveBoardTheme` (`light|dark`), `liveBoardSize` (`small|medium|large`), `liveBoardOpacity` range 20-100 default 100.

- [ ] Tes memuat kedua theme dengan `settingValues`, cek semua id ada, default valid, nilai tak sah kembali ke default.
- [ ] Tambahkan setting ke kedua `theme.json`. Jalankan tes.

### Task 3: Komponen Tempel Live di overlay meme-battle

**Files:**
- Modify: `themes/meme-battle/index.html`, `overlay.css`, `overlay.js`

- [ ] Tambah `<aside class="live-board" id="liveBoard">` di index.html dengan judul dan daftar (`ol`), kosong default.
- [ ] CSS kartu rapi (judul, baris peringkat, nilai, total, target bar), varian terang/gelap, ukuran, posisi, opasitas, layout portrait/landscape yang tidak menutupi arena/host default.
- [ ] JS di `overlay.js`: simpan state + settings, bangun daftar kategori aktif sesuai toggle, render mode rotate (timer `setInterval` sesuai jeda, reset saat settings berubah), duo (dua kategori), stack (semua), render total live, baru saja, target; semua lewat `textContent`; hormati reduced motion; dengarkan `Live.on('state')` dan `Live.on('settings')`.
- [ ] Tes Playwright manual via server setelah selesai.

### Task 4: Komponen Tempel Live di overlay serbu-komentar

**Files:**
- Modify: `themes/serbu-komentar/index.html`, `overlay.css`, `overlay.js`

- [ ] Sama seperti Task 3, dengan penyesuaian posisi agar tidak menutupi arena, host, papan peringkat, dan tombol layar penuh.

### Task 5: Panel host Tempel Live di kedua game

**Files:**
- Modify: `themes/meme-battle/host.html`, `themes/serbu-komentar/host.html`

- [ ] Tambah bagian "Tempel Live" berisi kontrol toggle, select, range dengan `data-live-set` sesuai id Task 2, output untuk range, dan catatan singkat.
- [ ] Perluas queue setting agar output `liveBoardInterval` dan `liveBoardOpacity` ikut berubah.
- [ ] Cek tidak ada id ganda dan tetap rapi di mobile.

### Task 6: PWA

**Files:**
- Create: `public/pwa/manifest.webmanifest`, `public/pwa/sw.js`, `public/pwa/pwa.js`, `public/pwa/icons/icon-192.png`, `icon-512.png`, `icon-maskable.png`
- Modify: `src/server.js`, `public/games.html`, `themes/meme-battle/host.html`, `themes/serbu-komentar/host.html`, `themes/meme-battle/index.html`, `themes/serbu-komentar/index.html`
- Test: `test/pwa.test.js`

- [ ] Tes server: `/manifest.webmanifest` 200 JSON valid, `/sw.js` 200 JS, ikon 200 PNG, manifest punya name/start_url/display/icons 192 dan 512.
- [ ] Buat ikon PNG valid (192, 512, maskable 512) bergaya kertas-tinta.
- [ ] Manifest: nama "Live TikTok Game", `start_url: "/games"`, `display: "standalone"`, `lang: "id"`, warna `#17131F`/`#F4E8D7`.
- [ ] Service worker: cache versi kecil untuk `/games`, `/pwa/*`, ikon; navigasi network-first dengan fallback cache `/games`; abaikan request non-GET, `/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`.
- [ ] `pwa.js` registrasi SW hanya bila didukung; sisipkan manifest, ikon, meta apple ke `games.html` dan panel host; sisipkan `pwa.js` ke halaman game dan overlay.
- [ ] Server menyajikan `/manifest.webmanifest`, `/sw.js` (`Service-Worker-Allowed: /`, `Cache-Control: no-cache`), `/pwa/*`, MIME `.webmanifest`.
- [ ] Jalankan tes.

### Task 7: Verifikasi akhir dan dokumen

- [ ] `node --test` semua lulus.
- [ ] Restart server lokal port 3939, Playwright cek `/games`, `/panel`, `/overlay` untuk kedua game di portrait dan landscape: tempel live tampil, posisi tidak menumpuk, ganti pengaturan langsung berubah dan bertahan setelah reload, service worker terdaftar, tanpa error halaman/overflow.
- [ ] Perbarui `DESIGN.md` dan `README.md` (Tempel Live + PWA), commit.
