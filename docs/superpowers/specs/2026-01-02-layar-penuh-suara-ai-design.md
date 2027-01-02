# Rencana: layar penuh, suara konsisten, mulut sinkron, status AI, gateway lokal

Tanggal: 2026-01-02
Tema: `themes/bites`, plus sedikit perubahan di inti (`public/sdk`, `src/core`, Android shell).

## Masalah yang dilaporkan

1. Bar atas (status bar) dan bar bawah (navigasi + sisa ruang) mengganggu gambar.
2. Suara AI tidak konsisten: satu kalimat terdengar berbeda dari kalimat lain.
3. Mulut host tidak mengikuti suara yang sedang berbunyi.
4. Perlu penanda apakah AI benar-benar terhubung.
5. Ingin memakai provider AI dari gateway lokal.
6. Suara host perlu cewek, bukan laki-laki.

## Akar masalah (dari pembacaan kode)

| Keluhan | Sebab |
|---|---|
| Bar atas-bawah | Aplikasi tidak masuk mode layar penuh; kanvas 9:16 di layar 9:20 menyisakan ruang yang dibagi rata atas-bawah |
| Suara tidak konsisten | Tiga mesin bergantian per baris: Gemini, lalu Edge, lalu TTS bawaan HP saat Edge gagal sesaat |
| Mulut tidak sinkron | `themes/bites/theme.js` menggeser antrean pembicara tiap event `speak`, sedangkan `src/core/tts.js` membuang sebagian baris (jeda, prioritas rendah), jadi penanda pembicara bergeser dari audio sebenarnya |
| Status AI tidak ada | Server sudah mengirim `aiStatus` tapi tidak ada satu pun klien yang membacanya |
| Gateway lokal | `ready()` mewajibkan API key, dan `safeBaseUrl` menerima localhost/LAN tetapi kotak isiannya tidak memberi contoh |
| Suara laki-laki | `voices.second` memakai `id-ID-ArdiNeural`; kedua host memakai profil yang bisa berbeda mesin |

## Keputusan yang sudah disetujui

- **Layar penuh**: bar atas dan bawah disembunyikan, sisa ruang diwarnai gelap senada latar, lalu kanvas diisi mendekati penuh dengan pemotongan tepi maksimal 8 persen supaya tidak ada pita hitam.
- **Suara**: dua cewek beda nada, satu mesin saja (Edge `id-ID-GadisNeural`), tanpa pindah ke TTS perangkat di tengah percakapan.

## Perubahan

### 1. Layar penuh

- `themes/bites/index.html`: viewport `viewport-fit=cover` sudah ada, tetap.
- `themes/bites/overlay.css`: ganti latar kanvas jadi `#0d0910` (sama di kiri-kanan dan atas-bawah), sehingga sisa ruang tidak terlihat sebagai pita.
- `mobile/android/.../MainActivity.java`: saat halaman aktif adalah overlay, sembunyikan status bar dan navigasi (`WindowInsetsControllerCompat`, `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`). Kembalikan normal untuk halaman aplikasi lain supaya navigasi tetap bisa dipakai.
- Penanda halaman overlay: `location.pathname` di `themes/*/` atau ada `<div id="stage">`.
- `public/sdk/live-sdk.js` `Live.stage`: saat mode layar penuh dan rasio layar berbeda jauh, pakai skala `Math.max` dibatasi 1.08, bukan hanya `Math.min`, supaya kanvas mengisi layar. Hook ini dipakai semua tema, jadi satu tempat saja.

### 2. Suara cewek yang konsisten

- `themes/bites/theme.json`: `voices.second.voice` jadi `id-ID-GadisNeural`, pitch `-4%`, rate `0.98`. `voices.male` dibiarkan untuk tema lain, tapi BITES tidak lagi memakainya untuk host.
- Penyebab tidak konsisten: `onFallback` di `src/server.js` mengirim TTS perangkat. Untuk tema ini diubah supaya baris yang gagal TIDAK dikirim sebagai `speak` perangkat, melainkan diulang sekali dengan Edge. Jika tetap gagal, baris itu dilewati (diam) daripada berganti timbre.
- Saklar `voice.repeatOnFail` (bawaan `true`) supaya tema lain tetap boleh memakai TTS perangkat.

### 3. Mulut mengikuti suara

- `themes/bites/theme.js`: hapus antrean `speakQueue`. Event `tts`/`speak` dari kit membawa `for` (nama host) dan `about`. Petakan langsung: `about === 'secondHost'` berarti Lucian, selain itu Arian.
- `public/sdk/kit.js`: teruskan `ev.for` dan `ev.about` apa adanya ke `Kit.events.emit('speak', ev)`. Saat ini objeknya sudah diteruskan, jadi tidak ada perubahan di sini.
- Hasil: hanya host yang suaranya berbunyi yang membuka mulut, dan baris yang dibuang server tidak meninggalkan penanda.

### 4. Status AI di halaman Setelan

- `public/pwa/app.js` `initSettings`: baca `msg.type === 'aiStatus'` yang sudah dikirim server. Tampilkan satu baris di grup "Otak AI": `Terhubung`, `Siap, belum ada balasan`, `API key belum diisi`, atau `Galat: <pesan>`.
- Tambah tombol **Tes AI** yang mengirim `{ type: 'aiTest' }` (sudah ada di server, `src/server.js:766`), lalu tampilkan balasan uji dan pesan galat kalau ada.
- Tanpa HTTP endpoint baru, tanpa polling; status datang lewat WebSocket kontrol yang sudah terbuka.

### 5. Gateway AI lokal

- `src/core/ai-host.js`: `ready()` mewajibkan kunci hanya bila alamat API bukan loopback/LAN. Alamat publik tetap wajib kunci.
- `themes/bites/theme.json`: label dan placeholder kolom alamat diberi contoh `http://192.168.1.10:11434/v1` (Ollama) dan `http://127.0.0.1:1234/v1` (LM Studio).
- Catatan untuk pengguna di halaman Setelan: di aplikasi Android server berjalan di dalam HP, jadi `localhost` menunjuk HP itu sendiri. Untuk gateway di komputer, pakai IP LAN komputer.

### 6. Tes

- `test/ai-host.test.js`: urutan `ready()` untuk alamat lokal tanpa kunci, dan pastikan tes lama "key hilang tidak memanggil fetch" tetap hijau untuk alamat publik.
- `test/tts.test.js`: baris gagal diulang sekali lalu dilewati, tidak jatuh ke `speak` perangkat saat `repeatOnFail`.
- `test/bites-theme.test.js`: kedua profil host memakai suara Indonesia dan tidak ada profil host BITES yang memakai suara laki-laki.
- Tes browser overlay: mulut host yang bergerak sesuai `about` yang benar.

## Isi pesan commit

`fix: layar penuh, suara host konsisten, mulut ikut suara, dan status AI`

## Yang tidak dikerjakan

- Piper/TTS offline (bobot 64 MB per suara) tidak dimasukkan; Edge sudah gratis. Bisa ditambah nanti sebagai cadangan offline kalau diminta.
- Tema lain selain BITES tidak berubah perilakunya, kecuali hook `Live.stage` yang dipakai bersama.