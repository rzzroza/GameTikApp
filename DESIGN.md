# Arah desain Open Stream

Dokumen ini merangkum arah visual, tipografi, gerak, dan perilaku antarmuka untuk dua game TikTok LIVE serta shell PWA/aplikasi mobile.

## Identitas visual

Halaman aplikasi (Beranda, Game, Panel, Live, Server, Setelan, layar pembuka aplikasi, dan ikon) memakai papan kontrol gelap yang tenang dan profesional. Bidang grafit netral, kartu membulat besar, tipografi sans sistem ala iOS yang rapat, dan satu aksen koral untuk momen penting. Dial: ENERGY 2 / RHYTHM 1 / MOTION 1. Overlay game tetap memakai gaya panggung dan warna temanya sendiri.

### Palet

| Token | Nilai | Alasan |
|---|---|---|
| Background | `#0F0F10` | Grafit hampir hitam, nyaman di ruangan gelap tanpa glow. |
| Surface | `#1C1C1E` | Kartu dan panel naik satu tingkat lewat permukaan, bukan bayangan. |
| Surface 2 | `#242426` | Kontrol, tombol sekunder, dan baris daftar. |
| Surface 3 | `#2F2F32` | Hover kontrol, track switch, dan penanda aktif. |
| Ink | `#F5F5F7` | Teks utama dengan kontras tinggi. |
| Ink soft | `#B0B0B5` | Teks sekunder dan label. |
| Muted | `#8E8E93` | Catatan dan satuan. |
| Accent | `#FF6B5A` | Tombol utama, status penting, dan penanda game aktif. |
| Accent ink | `#161616` | Teks di atas aksen koral. |
| Ok | `#32D74B` | Status tersambung dan switch aktif. |
| Warn | `#FFD60A` | Status menunggu atau token belum ada. |
| Danger | `#FF453A` | Kesalahan koneksi atau server. |
| Line | `rgba(255, 255, 255, .08)` | Garis pemisah tipis. |
| Line strong | `rgba(255, 255, 255, .16)` | Garis kontrol dan chip. |

Token didefinisikan di `:root` pada `public/pwa/app.css` (`--bg`, `--surface`, `--surface-2`, `--surface-3`, `--ink`, `--ink-soft`, `--ink-muted`, `--accent`, `--accent-ink`, `--ok`, `--warn`, `--danger`, `--line`, `--line-strong`, `--control`, `--radius`, `--font`). Aksen dipakai hemat: satu tombol utama per area, garis kartu aktif, dan penanda fokus. Teks di atas aksen memakai `#161616`.

### Tipografi

- UI memakai font sans sistem (`-apple-system`, `BlinkMacSystemFont`, `'SF Pro Text'`, `'Segoe UI'`, `Roboto`, `Helvetica`, `Arial`, `ui-sans-serif`, `system-ui`, `sans-serif`) agar instan dimuat di HP, desktop, dan WebView tanpa ketergantungan jaringan.
- Judul 22-34px berbobot 600 dengan tracking rapat, isi 14-16px (bobot 400-600), label 12-13px (bobot 500-600).
- Angka statistik memakai `font-variant-numeric: tabular-nums`.
- Teks kanvas overlay tidak pernah di bawah 20px; overlay tema bisa memakai font tema masing-masing.

### Motif

- Kartu utama bersudut `--radius: 22px`; kontrol, input, dan baris memakai sudut 10-18px; tombol dan chip memakai bentuk pil 999px. Garis tipis memakai `--line` / `--line-strong`, tanpa gradien dekoratif dan tanpa badge stiker.
- Tombol utama terang (`--ink`) atau koral (`--accent` dengan teks `--accent-ink`), tombol sekunder `--surface-2`, tombol tenang transparan; tombol kecil dan semua target sentuh minimal 44px.
- Fokus keyboard berupa outline koral 2px dengan offset 2px.
- Ikon UI berupa SVG garis atau bentuk, badge, dan tipografi tanpa emoji.
- Isi overlay dijaga di safe zone `Kit.safe`: atas 240px, kiri-kanan 100px, separuh kiri mulai y 1250, bawah mulai y 1760. `?safe` menandai zona terlarang.

## Host dan suara

- Dua host karakter: Host Game memakai `assets/host.png` (dipotong di leher untuk napas dan gerak kepala) dan Host Komentar dan Gift memakai `assets/host-comment.png`.
- Host Game memimpin alur game dan pengumuman fase, hasil, peringkat, serta gift. Host Komentar menampilkan komentar yang lolos filter dan terima kasih gift.
- Voice Indonesia: `id-ID-GadisNeural` (perempuan) dan `id-ID-ArdiNeural` (laki-laki), prosody terpisah. Host Game default laki-laki, Host Komentar default perempuan.
- Anti-bentrok: server mengantrekan kalimat dan melewati komentar saat pengumuman game atau gift sedang berbunyi. Overlay memutar TTS satu per satu.
- Warm-up: autopilot berjalan sejak awal, tetapi suara game ditahan sampai koneksi LIVE tersambung, ada event penonton, atau host menekan tombol game.

## Gerak

- Kartu Vote: masuk bertahap 420 ms saat dibagi atau diacak Rose; chip suara membesar 260 ms saat jumlah naik; kartu menang memakai aksen; baris peringkat masuk bertahap 340 ms.
- Timer: bar menyusut tiap tick dan berdenyut di 5 detik terakhir.
- Host: napas kontinu, kepala menoleh, gestur per momen (`wave`, `cheer`, `warn`, `thanks`, `ask`), kedip 2 sampai 6 detik, mulut mengikuti amplitudo suara.
- MBG vs SAWIT: panggung Three.js dengan kamera halus, tumpukan porsi dan sawit mengikuti state server, partikel terbatas, dan SFX saat peran bertukar atau gift.
- Semua gerak dilewati di bawah `prefers-reduced-motion: reduce`. Partikel dan suara selalu dibatasi.

## Layout

- Vote Kebiasaan: portrait 1080x1920; desktop dan HP landscape memakai kanvas 1920x1080 dengan papan di kiri, dua host di kanan, dan kartu berjajar.
- MBG vs SAWIT: panggung 3D dua warung dengan kanvas portrait 1080x1920 atau landscape 1920x1080 otomatis saat layar lebih lebar daripada tinggi (`stage.dataset.layout`), renderer dan kamera menyesuaikan ukuran, papan skor dan host berpindah ke kiri/kanan, tumpukan porsi dan sawit dibatasi 12 item per warung dan sisa hitungannya ditampilkan sebagai penanda `+N lagi`.
- Overlay tidak pernah menampilkan tombol pembaruan, ganti server, atau kontrol host agar tidak terekam live.

## Halaman aplikasi dan navigasi

- `/` mengarah ke `/home`. Halaman tersedia: `/home` (Beranda), `/games` (Game), `/panel` (Panel), `/live` (Live), `/server` (Server), `/settings` (Setelan), `/help` (Bantuan), dan `/privacy` (Privasi).
- Navigasi bawah tetap menampilkan Beranda, Game, Panel, Live, Server, dan Setelan. Bantuan dan Privasi dibuka dari header atau kartu terkait. Overlay berdiri sendiri tanpa navigasi aplikasi.
- Back Android kembali ke halaman sebelumnya atau Beranda, tidak langsung menutup aplikasi dari halaman panel, live, atau halaman lain.
- Beranda menampilkan status server dan live, pemeriksaan perangkat, panduan awal 4 langkah, dan banner pembaruan bila ada rilis baru.
- Game menampilkan kartu per tema dengan nama, deskripsi, badge aktif, dan tombol **Pakai untuk live**; hanya kartu game aktif yang punya tautan **Lihat overlay**. Satu kolom di HP, dua kolom mulai 720px, tombol minimal 44px.
- Panel menyematkan `host.html` game aktif lewat `/panel?embed=1`. `/control` diarahkan ke `/panel`; tema tanpa `host.html` diarahkan ke `/games`.
- Panel host memakai `/pwa/app.css` yang sama dan dibagi menjadi tab: Ringkasan, Kontrol, Gift custom (MBG vs SAWIT) atau Statistik (Vote Kebiasaan), dan Aktivitas. Kontrol tes manual dihapus; pengaturan suara dan tampilan ditautkan ke `/settings`.
- Live memuat status koneksi, form username TikTok (Sambung/Putus), serta tombol buka overlay dan cek area aman.
- Server memuat port lokal, kontrol satu jaringan, tunnel luar jaringan, token kontrol, dan diagnostik. Pengaturan jaringan, tunnel, token, dan port disembunyikan untuk perangkat jarak jauh.
- Setelan mengelompokkan Suara host, Tempel Live, Tampilan dan overlay, info aplikasi (pembaruan, izin baterai, ganti server), serta hapus data lokal.

## Tempel Live

- Vote Kebiasaan sehari-hari memiliki markup `#liveBoard` di overlay, gaya di `overlay.css`, logika di `public/sdk/live-board.js`, dan pengaturan di halaman Setelan. MBG vs SAWIT belum memakai Tempel Live.
- Data server: `state.boards` berisi 8 teratas per kategori (`like`, `gift`, `comment`, `follow`, `share`, `active`), `state.recent` berisi 12 event terakhir, ditambah `totals`, `viewers`, `goals`.
- Bawaan: aktif, Top Gift lalu Top Like, berputar 8 detik, 5 baris, kanan bawah, kartu kertas terang, ukuran sedang, kepekatan 100%.
- Mode: putar (satu kategori per halaman), duo (dua kategori berdampingan), tumpuk (grid 3 kolom, 3 baris per kategori). Target Live disembunyikan bila tema tidak punya `goals`.
- Nama penonton dan komentar masuk lewat `textContent`. Rotasi memakai `setInterval` yang direset saat pengaturan berubah.

## PWA dan aplikasi mobile

- PWA: `public/pwa/manifest.webmanifest` (`start_url: /home`, `display: standalone`, lang `id`, ikon 192/512/maskable), service worker `public/pwa/sw.js` hanya menyimpan shell `/home` dan `/pwa/*`; `/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`, dan `/panel` tidak pernah di-cache.
- `public/pwa/pwa.js` mendaftarkan service worker, menampilkan tombol **Pasang aplikasi** hanya saat browser menawarkannya, memberi petunjuk Tambah ke Layar Utama di iOS, dan tidak tampil di overlay (`#stage`).
- Aplikasi Android/iOS memakai Capacitor di `mobile/`. Layar pembuka lokal (`mobile/www/index.html`) menjalankan server Node tertanam otomatis lalu membuka `http://127.0.0.1:3939/home` (atau port kustom); bila gagal, aplikasi mencoba server cadangan yang tersimpan sebelum meminta alamat server manual. Tombol **Kembali ke server lokal** selalu tersedia di layar pembuka pada aplikasi native.
- Aplikasi Android memakai layanan latar depan `OpenStreamService` dengan notifikasi rendah, meminta izin notifikasi, dan menyediakan tombol izin optimasi baterai di Setelan.
- `public/pwa/app-update.js` aktif di halaman aplikasi saat jembatan `LiveApp` Android tersedia. Ia memeriksa rilis GitHub (cache 6 jam), membandingkan build, memilih APK sesuai ABI (`arm64-v8a`/`armeabi-v7a`, fallback universal), menampilkan banner di Beranda dan kontrol di Setelan. Di browser/iOS skrip diam.
- Tombol **Ganti server** dan **Perbarui aplikasi** tidak pernah muncul di overlay.

## Keamanan dan batas

- WebSocket menolak Origin asing dan host yang tidak didengarkan, kecuali `allowLan`. Host tunnel selalu dianggap jarak jauh.
- Server mendengarkan semua antarmuka agar kontrol LAN bisa diaktifkan tanpa restart, tetapi permintaan non-lokal ditolak sampai `allowLan` aktif. `KIT_LOOPBACK_ONLY=1` membatasi ke loopback.
- Perangkat lokal memakai akses tanpa token untuk kompatibilitas tes dan desktop. Host LAN, tunnel, dan server eksternal wajib membawa token kontrol; host jarak jauh tidak dapat mengubah pengaturan server, tunnel, token, atau port.
- Token dikirim lewat query, header `x-control-token`, atau cookie `os_token`. Token pada query dipindahkan ke cookie HttpOnly lalu URL dibersihkan. Token tidak pernah dikirim ke perangkat jarak jauh lewat `/api/remote`.
- Data penonton di-escape dan masuk DOM lewat `textContent`.
- Semua respons membawa header CSP: hanya `'self'` (dan `data:`/`blob:` untuk media/gambar), skrip gaya inline diizinkan agar overlay dan tema tetap berjalan, `object-src 'none'`, `frame-ancestors 'self'`.
- Permintaan `/api/*` yang mengubah state hanya menerima `Content-Type: application/json` dan Origin yang cocok (bila dikirim); URL dengan persen tidak valid dan body berlebih ditolak dengan 400/413.
- `/tts/`, `/vendor/`, `/sdk/`, dan `/themes/` tetap melalui gerbang token untuk host jarak jauh; akses lokal tetap tanpa token.
- Overlay menjaga teks minimal 20px, `?safe`, pause saat tab tersembunyi, dan batas DPR 2.6e6.
- `/api/theme-files?theme=<id>` memungkinkan overlay memuat aset tema aktif atau tema yang diminta.
