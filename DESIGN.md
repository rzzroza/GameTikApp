# Arah desain Open Stream

Dokumen ini merangkum arah visual, tipografi, gerak, dan perilaku antarmuka tema BITES serta shell PWA/aplikasi mobile.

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
| Muted | `#9A9AA0` | Catatan dan satuan. Dinaikkan dari `#8E8E93` karena hanya 4.09:1 di `--surface-3`. |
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

- Kartu utama bersudut `--radius: 22px`; kontrol, input, dan baris memakai sudut 10-18px; tombol memakai sudut 12px (bukan pil) supaya tinggi 44px terbaca sebagai kontrol, bukan chip. Garis tipis memakai `--line` / `--line-strong`, tanpa gradien dekoratif dan tanpa badge stiker.
- Tombol utama terang (`--ink`) atau koral (`--accent` dengan teks `--accent-ink`), tombol sekunder `--surface-2`, tombol tenang transparan; tombol kecil dan semua target sentuh minimal 44px. Tidak ada tombol mati yang hanya mengulang badge ("Sudah aktif"); aksi yang tidak tersedia tidak dirender.
- Tata letak Beranda: kartu status di atas, lalu **Status sistem** terlipat dalam satu baris ringkasan (Server, data, token, jaringan, kontrol luar, versi ada di dalamnya). Diagnostik tidak pernah menjadi isi utama layar.
- Navigasi bawah memakai `grid-auto-flow: column` supaya jumlah butir 5 atau 6 tetap terbagi rata; tab aktif memakai ikon koral dan garis 14px di bawah label, bukan blok permukaan penuh.
- Gerak memakai satu kurva `cubic-bezier(.23, 1, .32, 1)` dengan durasi 120/160/220/320ms. Kartu masuk bertahap 40ms, titik status berdenyut hanya saat tersambung, garis nav tumbuh dari tengah, isi `<details>` memudar masuk, teks status berganti dengan memudar. Setiap animasi menjelaskan sesuatu; tidak ada animasi hiasan dan tidak ada `transition: all`.
- Fokus keyboard berupa outline koral 2px dengan offset 2px.
- Ikon UI berupa SVG garis atau bentuk, badge, dan tipografi tanpa emoji.
- Isi overlay dijaga di safe zone `Kit.safe`: atas 240px, kiri-kanan 100px, separuh kiri mulai y 1250, bawah mulai y 1760. `?safe` menandai zona terlarang.

## Host dan suara

- Satu tema aktif: `themes/bites` dengan dua host Live2D, Arian (kiri) dan Lucian (kanan). Model Cubism 3 dimuat lewat `public/sdk/live2d.js`.
- Balasan AI untuk komentar dan gift selalu diucapkan Arian, lalu Lucian menanggapi singkat sesudahnya. Balasan disusun `src/core/ai-host.js`; bila API belum diisi, dipakai balasan lokal dari `ai.fallback` di `theme.json`.
- Voice Indonesia: `id-ID-GadisNeural` (perempuan) dan `id-ID-ArdiNeural` (laki-laki), prosody terpisah di `voice.voices`. `voice.voices.second` memberi prosodi berbeda untuk host kedua.
- Anti-bentrok: server mengantrekan kalimat dan melewati komentar saat pengumuman lain sedang berbunyi. Overlay memutar TTS satu per satu.
- Warm-up: autopilot berjalan sejak awal, tetapi suara ditahan sampai koneksi LIVE tersambung, ada event penonton, atau host menekan tombol suara.

## Gerak

- Host: napas kontinu, kedip 2 sampai 6 detik, mulut mengikuti amplitudo suara, dan toleh kepala halus. Semua lewat parameter Cubism, bukan animasi CSS.
- Gift kecil memberi kilau; gift 100 koin ke atas memberi confetti. Jumlah partikel dibatasi.
- Pindah orientasi memuat ulang halaman dengan `scene.json` atau `scene-landscape.json`, sehingga posisi host dan lantai tetap benar.
- Semua gerak dilewati di bawah `prefers-reduced-motion: reduce`. Partikel dan suara selalu dibatasi.

## Layout

- Portrait 1080x1920 memakai `scene.json`; landscape 1920x1080 memakai `scene-landscape.json`. Orientasi dipilih otomatis dari perbandingan lebar dan tinggi layar, dan bisa dipaksa dengan `?orient=portrait` atau `?orient=landscape` untuk OBS.
- Kaki host menempel di lantai yang terlihat. Posisi dihitung dari `getDrawableVertices()` model, lalu digeser pengaturan `hostSize`, `hostX`, dan `hostY` di halaman Setelan (pengali, bukan piksel, supaya tetap sah di dua orientasi).
- Overlay tidak pernah menampilkan tombol pembaruan, ganti server, atau kontrol host agar tidak terekam live.

## Halaman aplikasi dan navigasi

- `/` mengarah ke `/home`. Halaman tersedia: `/home` (Beranda), `/games` (Game), `/panel` (Panel), `/live` (Live), `/server` (Server), `/settings` (Setelan), `/help` (Bantuan), dan `/privacy` (Privasi).
- Navigasi bawah tetap menampilkan Beranda, Game, Panel, Live, Server, dan Setelan. Bantuan dan Privasi dibuka dari header atau kartu terkait. Overlay berdiri sendiri tanpa navigasi aplikasi.
- Back Android kembali ke halaman sebelumnya atau Beranda, tidak langsung menutup aplikasi dari halaman panel, live, atau halaman lain.
- Beranda menampilkan status server dan live, aksi utama (buka Live, pilih game), **Status sistem** terlipat berisi pemeriksaan perangkat dan detail diagnostik, panduan awal 4 langkah, dan banner pembaruan bila ada rilis baru.
- Game menampilkan kartu per tema dengan nama, deskripsi, dan badge aktif; hanya kartu yang belum aktif yang punya tombol **Pakai untuk live**, dan hanya kartu aktif yang punya tautan **Lihat overlay**. Tiap kartu punya **pita aksen 4px** di tepi atas yang warnanya diambil dari `colors.accent` tema (dikirim `/api/themes` sebagai `accent`, hanya hex yang diterima). Satu warna tema juga mengendalikan garis tepi kartu aktif, jadi tidak ada dua identitas warna dalam satu kartu. Satu kolom di HP, dua kolom mulai 720px, tombol minimal 44px.
- Setelan mengelompokkan Otak AI, Suara host, dan Tampilan dan overlay sebagai `<details>` terlipat, masing-masing dengan ringkasan berisi nama grup, jumlah setelan, dan chevron. Grup pertama terbuka supaya halaman tidak terlihat kosong. Ini menggantikan satu halaman gulir tanpa jalan pintas.
- Server menaruh **Port server** sebagai lipatan tersendiri dengan ringkasan `port 3939`, karena port hampir tidak pernah diubah dan menggantinya memutus koneksi. Status kontrol jaringan dan tunnel memakai penanda titik (isi = aktif, cincin = nonaktif, cincin kuning = menyambung) plus teks, bukan warna saja.
- Panel menyematkan `host.html` tema aktif lewat `/panel?embed=1`. Tema tanpa `host.html` diarahkan ke `/games`. Tema `themes/bites` belum punya `host.html`, jadi panel tindakannya memakai halaman Setelan.
- Panel host memakai `/pwa/app.css` yang sama. Kontrol tes manual sudah dihapus; pengaturan suara dan tampilan ditautkan ke `/settings`.
- Live memuat status koneksi, form username TikTok (Sambung/Putus), serta tombol buka overlay dan cek area aman.
- Server memuat lipatan port, kontrol satu jaringan, tunnel luar jaringan, token kontrol, dan diagnostik. Pengaturan jaringan, tunnel, token, dan port disembunyikan untuk perangkat jarak jauh.
- `/api/themes` mengirim `accent` per tema (hex dari `colors.accent`, `null` bila tidak ada atau bukan hex). `colors` penuh tidak pernah dikirim ke shell aplikasi; isinya detail overlay.
- Setelan juga memuat kartu Aplikasi (periksa pembaruan, izin baterai, ganti server) dan Data lokal (hapus data lokal), di luar grup setelan tema.

## PWA dan aplikasi mobile

- PWA: `public/pwa/manifest.webmanifest` (`start_url: /home`, `display: standalone`, lang `id`, ikon 192/512/maskable), service worker `public/pwa/sw.js` hanya menyimpan shell `/home` dan `/pwa/*`; `/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`, dan `/panel` tidak pernah di-cache.
- `public/pwa/pwa.js` mendaftarkan service worker, menampilkan tombol **Pasang aplikasi** hanya saat browser menawarkannya, memberi petunjuk Tambah ke Layar Utama di iOS (aplikasi tetap bisa dipakai dari Safari), dan tidak tampil di overlay (`#stage`).
- Aplikasi Android memakai Capacitor di `mobile/`. Layar pembuka lokal (`mobile/www/index.html`) menjalankan server Node tertanam otomatis lalu membuka `http://127.0.0.1:3939/home` (atau port kustom); bila gagal, aplikasi mencoba server cadangan yang tersimpan sebelum meminta alamat server manual. Tombol **Kembali ke server lokal** selalu tersedia di layar pembuka pada aplikasi native.
- Aplikasi Android memakai layanan latar depan `OpenStreamService` dengan notifikasi rendah, meminta izin notifikasi, dan menyediakan tombol izin optimasi baterai di Setelan.
- `public/pwa/app-update.js` aktif di halaman aplikasi saat jembatan `LiveApp` Android tersedia. Ia memeriksa rilis GitHub (cache 6 jam), membandingkan build, memilih APK sesuai ABI (`arm64-v8a`/`armeabi-v7a`, fallback universal), menampilkan banner di Beranda dan kontrol di Setelan. Di browser biasa skrip diam.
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
