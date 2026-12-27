# Arah desain GameTikApp

Dokumen ini merangkum arah visual, tipografi, gerak, dan perilaku antarmuka untuk dua game TikTok LIVE serta shell PWA/aplikasi mobile.

## Identitas visual

Halaman aplikasi (dashboard `/games`, panel host, layar pembuka aplikasi, dan ikon) memakai papan kontrol gelap yang tenang dan profesional. Bidang grafit netral, garis tipis, tipografi sans sistem yang rapat, dan satu aksen koral untuk momen penting. Dial: ENERGY 2 / RHYTHM 1 / MOTION 1. Overlay game tetap memakai gaya panggung dan warna temanya sendiri.

### Palet

| Token | Nilai | Alasan |
|---|---|---|
| Background | `#141312` | Grafit hampir hitam, nyaman di ruangan gelap tanpa glow. |
| Surface | `#1B1A18` | Kartu dan panel naik satu tingkat lewat garis tipis, bukan bayangan. |
| Surface 2 | `#23211E` | Kontrol, statistik, dan baris daftar. |
| Ink | `#F2EDE3` | Teks utama hangat dengan kontras tinggi. |
| Ink soft | `#B8B1A6` | Teks sekunder dan label. |
| Muted | `#938C81` | Catatan dan satuan. |
| Accent | `#FF5B45` | Tombol utama, status penting, dan penanda game aktif. |
| Ok | `#7FBF95` | Status tersambung. |
| Danger | `#E4695A` | Kesalahan koneksi atau server. |

Aksen dipakai hemat: satu tombol utama per area, garis kartu aktif, dan penanda fokus. Teks di atas aksen memakai `#141312`.

### Tipografi

- UI memakai font sans sistem (`ui-sans-serif`, `system-ui`, `-apple-system`, `Segoe UI`, `Roboto`) agar instan dimuat di HP, desktop, dan WebView tanpa ketergantungan jaringan.
- Judul 24-34px berbobot 600 dengan tracking rapat, isi 14-16px, label 12-13px.
- Angka statistik memakai `font-variant-numeric: tabular-nums`.
- Teks kanvas overlay tidak pernah di bawah 20px; overlay tema bisa memakai font tema masing-masing.

### Motif

- Garis tipis `rgba(242, 237, 227, .10)` dan sudut membulat 10-14px; tanpa bayangan offset, tanpa badge stiker, tanpa gradien dekoratif.
- Tombol utama koral, tombol sekunder permukaan, tombol tenang transparan.
- Fokus keyboard berupa outline koral 2px.
- Ikon UI berupa bentuk, badge, dan tipografi tanpa emoji.
- ISI overlay dijaga di safe zone `Kit.safe`: atas 240px, kiri-kanan 100px, separuh kiri mulai y 1250, bawah mulai y 1760. `?safe` menandai zona terlarang.

## Host dan suara

- Dua host karakter: Host Game memakai `assets/host.png` (dipotong di leher untuk napas dan gerak kepala) dan Host Komentar dan Gift memakai `assets/host-comment.png`.
- Host Game memimpin alur game dan pengumuman fase, hasil, peringkat, serta gift. Host Komentar menampilkan komentar yang lolos filter dan terima kasih gift.
- Voice Indonesia: `id-ID-GadisNeural` (perempuan) dan `id-ID-ArdiNeural` (laki-laki), prosody terpisah. Host Game default laki-laki, Host Komentar default perempuan.
- Anti-bentrok: server mengantrekan kalimat dan melewati komentar saat pengumuman game atau gift sedang berbunyi. Overlay memutar TTS satu per satu.
- Warm-up: autopilot berjalan sejak awal, tetapi suara game ditahan sampai koneksi LIVE tersambung, ada event/tes penonton, atau host menekan tombol game.

## Gerak

- Kartu Vote: masuk bertahap 420 ms saat dibagi atau diacak Rose; chip suara membesar 260 ms saat jumlah naik; kartu menang memakai aksen; baris peringkat masuk bertahap 340 ms.
- Timer: bar menyusut tiap tick dan berdenyut di 5 detik terakhir.
- Host: napas kontinu, kepala menoleh, gestur per momen (`wave`, `cheer`, `warn`, `thanks`, `ask`), kedip 2 sampai 6 detik, mulut mengikuti amplitudo suara.
- MBG vs SAWIT: panggung Three.js dengan kamera halus, tumpukan porsi dan sawit mengikuti state server, partikel terbatas, dan SFX saat peran bertukar atau gift.
- Semua gerak dilewati di bawah `prefers-reduced-motion: reduce`. Partikel dan suara selalu dibatasi.

## Layout

- Vote Kebiasaan: portrait 1080×1920; desktop dan HP landscape memakai kanvas 1920×1080 dengan papan di kiri, host di kanan, empat kartu berjajar.
- MBG vs SAWIT: panggung portrait 1080×1920 dengan adegan 3D dua warung, papan skor, daftar peran, dan ticker di belakangnya.
- Overlay tidak pernah menampilkan tombol pembaruan, ganti server, atau kontrol host agar tidak terekam live.

## Dashboard dan panel host

- `/` mengarah ke `/games`: kartu per tema berdasar `/pwa/app.css` dengan nama, deskripsi, badge aktif, tombol **Pakai untuk live**, dan tautan pratinjau. Satu kolom di HP, dua kolom mulai 720px, tombol minimal 44px.
- `/panel` menampilkan `host.html` game aktif. `/control` diarahkan ke `/panel`; tema tanpa `host.html` diarahkan ke `/games`.
- Panel host memakai `/pwa/app.css` yang sama: koneksi TikTok LIVE, status game, **Kontrol dan tes**, pengaturan suara, **Tempel Live** dan statistik live (Vote Kebiasaan), editor gift custom MBG vs SAWIT.

## Tempel Live

- Vote Kebiasaan sehari-hari memiliki markup `#liveBoard` di overlay, gaya di `overlay.css`, logika di `public/sdk/live-board.js`, dan bagian pengaturan di panel host. MBG vs SAWIT belum memakai Tempel Live.
- Data server: `state.boards` berisi 8 teratas per kategori (`like`, `gift`, `comment`, `follow`, `share`, `active`), `state.recent` berisi 12 event terakhir, ditambah `totals`, `viewers`, `goals`.
- Bawaan: aktif, Top Gift lalu Top Like, berputar 8 detik, 5 baris, kanan bawah, kartu kertas terang, ukuran sedang, kepekatan 100%.
- Mode: putar (satu kategori per halaman), duo (dua kategori berdampingan), tumpuk (grid 3 kolom, 3 baris per kategori). Target Live disembunyikan bila tema tidak punya `goals`.
- Nama penonton dan komentar masuk lewat `textContent`. Rotasi memakai `setInterval` yang direset saat pengaturan berubah.

## PWA dan aplikasi mobile

- PWA: `public/pwa/manifest.webmanifest` (`start_url: /games`, `display: standalone`, lang `id`, ikon 192/512/maskable), service worker `public/pwa/sw.js` hanya menyimpan shell `/games` dan `/pwa/*`; `/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`, dan `/panel` tidak pernah di-cache.
- `public/pwa/pwa.js` mendaftarkan service worker, menampilkan tombol **Pasang aplikasi** hanya saat browser menawarkannya, memberi petunjuk Tambah ke Layar Utama di iOS, dan tidak tampil di overlay (`#stage`).
- Aplikasi Android/iOS memakai Capacitor di `mobile/`. Layar pembuka lokal (`mobile/www/index.html`) menjalankan server Node tertanam otomatis lalu membuka `http://127.0.0.1:3939/games`; bila gagal atau dipilih, layar itu meminta alamat server dan token host opsional.
- `public/pwa/app-update.js` hanya aktif di `/games` dan panel host saat jembatan `LiveApp` Android tersedia. Ia memeriksa rilis GitHub (cache 6 jam), membandingkan nomor build dengan `versionCode`, dan menampilkan tombol **Perbarui aplikasi**. Di browser/iOS skrip diam.
- Tombol **Ganti server** dan **Perbarui aplikasi** tidak pernah muncul di overlay.

## Keamanan dan batas

- WebSocket menolak Origin asing dan host yang tidak didengarkan, kecuali `allowLan`.
- Perintah panel host butuh `controlToken` atau `KIT_CONTROL_TOKEN` bila diisi.
- Data penonton di-escape dan masuk DOM lewat `textContent`.
- Overlay menjaga teks minimal 20px, `?safe`, pause saat tab tersembunyi, dan batas DPR 2.6e6.
- `/api/theme-files?theme=<id>` memungkinkan overlay memuat aset tema aktif atau tema yang diminta.
