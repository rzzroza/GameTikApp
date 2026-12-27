# Arah desain GameTikApp

Dokumen ini merangkum arah visual, tipografi, gerak, dan perilaku antarmuka untuk dua game TikTok LIVE serta shell PWA/aplikasi mobile.

## Identitas visual

Gaya yang dipakai adalah poster zine stiker risograph: bidang kertas matte, garis tinta tebal, bayangan offset keras tanpa blur, dan satu warna aksen untuk momen penting. Dial: ENERGY 3 / RHYTHM 2 / MOTION 2.

### Palet

| Token | Nilai | Alasan |
|---|---|---|
| Paper | `#F4E8D7` | Kertas hangat menonjol di atas UI TikTok LIVE yang gelap. |
| Paper light | `#FFF9EF` | Satu tingkat di atas kertas agar kartu dan panel maju tanpa blur atau glow. |
| Ink | `#17131F` | Semua teks, outline, dan bayangan offset. Kontras tinggi. |
| Accent | `#FF5B45` | Satu momen kunci dalam satu waktu: 5 detik terakhir, kartu menang, tombol aksi, badge game aktif. |

Teks memakai tinta di atas kertas (15:1) atau tinta di atas aksen (5.95:1). Aksen tidak dipakai sebagai teks di atas kertas (2.82:1).

### Tipografi

- Display: Bricolage Grotesque 700/800 untuk judul, skor, dan angka besar.
- Body dan UI: Plus Jakarta Sans 500/700/800, buatan Indonesia dan terbaca di panel host.
- Teks kanvas overlay tidak pernah di bawah 20px.

### Motif

- Bingkai tinta tebal, bayangan offset keras, sedikit kemiringan pada tag.
- Tanpa pola latar, glow, atau gradien dekoratif.
- ISI overlay dijaga di safe zone `Kit.safe`: atas 240px, kiri-kanan 100px, separuh kiri mulai y 1250, bawah mulai y 1760. `?safe` menandai zona terlarang.
- Ikon UI berupa bentuk, badge, dan tipografi tanpa emoji.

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

- `/` mengarah ke `/games`: kartu per tema dengan nama, deskripsi, badge aktif, tombol **Pakai untuk live**, dan tautan pratinjau. Satu kolom di HP, dua kolom mulai 720px, tombol minimal 46px.
- `/panel` menampilkan `host.html` game aktif. `/control` diarahkan ke `/panel`; tema tanpa `host.html` diarahkan ke `/games`.
- Panel host bergaya kertas-tinta yang sama: koneksi TikTok LIVE, status game, **Kontrol dan tes**, pengaturan suara, **Tempel Live** dan statistik live (Vote Kebiasaan), editor gift custom MBG vs SAWIT.

## Tempel Live

- Vote Kebiasaan sehari-hari memiliki markup `#liveBoard` di overlay, gaya di `overlay.css`, logika di `public/sdk/live-board.js`, dan bagian pengaturan di panel host. MBG vs SAWIT belum memakai Tempel Live.
- Data server: `state.boards` berisi 8 teratas per kategori (`like`, `gift`, `comment`, `follow`, `share`, `active`), `state.recent` berisi 12 event terakhir, ditambah `totals`, `viewers`, `goals`.
- Bawaan: aktif, Top Gift lalu Top Like, berputar 8 detik, 5 baris, kanan bawah, kartu kertas terang, ukuran sedang, kepekatan 100%.
- Mode: putar (satu kategori per halaman), duo (dua kategori berdampingan), tumpuk (grid 3 kolom, 3 baris per kategori). Target Live disembunyikan bila tema tidak punya `goals`.
- Nama penonton dan komentar masuk lewat `textContent`. Rotasi memakai `setInterval` yang direset saat pengaturan berubah.

## PWA dan aplikasi mobile

- PWA: `public/pwa/manifest.webmanifest` (`start_url: /games`, `display: standalone`, lang `id`, ikon 192/512/maskable), service worker `public/pwa/sw.js` hanya menyimpan shell `/games` dan `/pwa/*`; `/api/`, `/ws`, `/tts/`, `/overlay`, `/themes/`, `/sdk/`, dan `/panel` tidak pernah di-cache.
- `public/pwa/pwa.js` mendaftarkan service worker, menampilkan tombol **Pasang aplikasi** hanya saat browser menawarkannya, memberi petunjuk Tambah ke Layar Utama di iOS, dan tidak tampil di overlay (`#stage`).
- Aplikasi Android/iOS memakai Capacitor di `mobile/`. Layar pembuka lokal (`mobile/www/index.html`) meminta alamat server dan token host opsional, lalu membuka `<server>/games`.
- `public/pwa/app-update.js` hanya aktif di `/games` dan panel host saat jembatan `LiveApp` Android tersedia. Ia memeriksa rilis GitHub (cache 6 jam), membandingkan nomor build dengan `versionCode`, dan menampilkan tombol **Perbarui aplikasi**. Di browser/iOS skrip diam.
- Tombol **Ganti server** dan **Perbarui aplikasi** tidak pernah muncul di overlay.

## Keamanan dan batas

- WebSocket menolak Origin asing dan host yang tidak didengarkan, kecuali `allowLan`.
- Perintah panel host butuh `controlToken` atau `KIT_CONTROL_TOKEN` bila diisi.
- Data penonton di-escape dan masuk DOM lewat `textContent`.
- Overlay menjaga teks minimal 20px, `?safe`, pause saat tab tersembunyi, dan batas DPR 2.6e6.
- `/api/theme-files?theme=<id>` memungkinkan overlay memuat aset tema aktif atau tema yang diminta.
