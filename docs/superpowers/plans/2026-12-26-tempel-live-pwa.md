# Tempel Live per game + PWA — rencana implementasi

**Tujuan:** menambah tempel live yang bisa diatur per game dan membuat situs bisa dipasang sebagai PWA.

**Arsitektur:** sesi server menyimpan hitungan per kategori dan 12 kejadian terbaru, dikirim di `state` sebagai `boards` dan `recent`. Tiap theme punya komponen tempel live sendiri (markup, CSS, JS) dan pengaturan di `theme.json` masing-masing, diatur dari panel host game itu. PWA berupa manifest, ikon, service worker kecil, dan registrasi di halaman.

**Spec:** `docs/superpowers/specs/2026-12-26-tempel-live-per-game-design.md`

## Batasan
- Bahasa Indonesia, tanpa emoji/em dash/teks Vietnam.
- Nama penonton lewat `textContent`, bukan `innerHTML`.
- Tidak mengubah aturan game, suara, rute lama, atau data live lama.
- Semua teks baru di pengaturan memakai tipe yang sudah ada (`toggle`, `select`, `range`).

## Task 1: Data sesi
- Tes: `test/session.test.js` untuk `topBy` (like/comment/gift/follow/share/active), `recent` maks 12, `csv` tetap jalan untuk pemain lama.
- `session.js`: field `follows`, `shares`, metode `topBy`, `recent`, `pushRecent`; muat data lama dengan nilai 0.
- `engine.js`: tambah `p.follows`/`p.shares` saat event follow/share.
- `server.js`: `emitEvent` mencatat kejadian gift/chat/follow/share lewat `session.pushRecent`; `stateMsg` mengirim `boards` dan `recent`.

## Task 2: Pengaturan theme
- Setting baru di kedua `theme.json`: `liveBoardEnabled`, toggle kategori (`liveBoardLike`, `liveBoardGift`, `liveBoardComment`, `liveBoardFollow`, `liveBoardShare`, `liveBoardActive`, `liveBoardTotals`, `liveBoardRecent`, `liveBoardGoal`), `liveBoardMode` (rotate/duo/stack), `liveBoardRows` (3/5), `liveBoardInterval` (5-30, default 8), `liveBoardPosition` (bottom-left/bottom-right/top-left/top-right), `liveBoardTheme` (light/dark), `liveBoardSize` (small/medium/large), `liveBoardOpacity` (20-100).
- Tes: kedua theme memuat semua id, nilai tidak sah kembali ke default.

## Task 3: Overlay game 1
- Tambah `<aside id="liveBoard">` di `themes/meme-battle/index.html`, gaya di `overlay.css`, logika di `overlay.js` atau `live-board.js`: render top list, total, baru saja, target; mode rotate/duo/stack; posisi/tema/ukuran/opasitas; ikut `Live.on('state')` dan `Live.on('settings')`; hormati reduced motion.

## Task 4: Overlay game 2
- Sama seperti Task 3 di `themes/serbu-komentar/`, posisi disesuaikan agar tidak menutupi arena, host, peringkat, dan tombol mulai.

## Task 5: Panel host dua game
- Bagian "Tempel Live" di `host.html` masing-masing dengan kontrol `data-live-set` sesuai Task 2, output range ikut berubah, tersimpan otomatis ke server.

## Task 6: PWA
- `public/pwa/manifest.webmanifest`, `public/pwa/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `public/pwa/sw.js`, `public/pwa/pwa.js`.
- Server melayani `/manifest.webmanifest`, `/sw.js`, `/pwa/*` dengan MIME benar; `sw.js` di-cache tanpa cache.
- Service worker: cache shell `/games`, ikon, dan `/pwa/`; navigasi network-first dengan fallback `/games`; abaikan non-GET, `/api`, `/ws`, `/tts`, `/overlay`, `/themes`.
- Halaman (`games.html`, dua `host.html`, dua `index.html`) memuat manifest, ikon, dan registrasi service worker.
- Tes: manifest valid, ikon PNG, rute 200, service worker mendaftar.

## Task 7: Verifikasi
- `node --test` seluruhnya lulus.
- Restart server 3939, Playwright cek tempel live di dua game portrait/landscape, pengaturan berubah dan tersimpan setelah reload, PWA terpasang, tanpa error/overflow.
- Perbarui `DESIGN.md` dan `README.md`.
