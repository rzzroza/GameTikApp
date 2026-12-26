# Semua game upgrade design

## Game 1: Vote Kebiasaan sehari-hari
Tambah lapisan efek tanpa mengubah aturan server: lampu sorot bergerak di latar, kartu dengan animasi bagi/balik 3D, angka suara memantul, percikan konfeti saat kartu menang, cincin waktu pada timer, banner gift, dan suara efek (bagi kartu, centang waktu, pop suara, hasil, menang, seri, Rose, Finger Heart, peringkat). Host hidup: kedip, mulut mengikuti TTS, gestur saat gift dan hasil.

## Game 2: Serbu Komentar
Arena tetap seperti perombakan sebelumnya, ditambah suara efek tembakan/kena/ledakan/bos/perisai/gelombang, angka kombo beruntun dan hit-stop singkat saat bos tumbang, partikel ledakan lebih ramai, serta host hidup dan voice-fx.

## Game 3: Lari Kilat (baru)
Endless runner 3 jalur bergaya arcade: kota senja paralaks, jalan perspektif, rintangan lompat/geser/tabrak, koin, perisai, magnet, turbo. Server menjalankan autopilot: rintangan dihindari otomatis; gagal hanya saat semua jalur tertutup atau tabrakan tanpa perisai. Komentar penonton menjatuhkan koin bernama; Rose memberi perisai, Finger Heart memberi magnet, hadiah besar memberi turbo. Satu larian 45 detik lalu hasil 6 detik dan larian berikutnya. Latar di-cache, partikel dibatasi, teks kanvas minimal 20px.

## Game 4: Arena Neon (baru)
Arena lingkaran neon miring dengan inti bercahaya di tengah dan empat penjaga yang mengorbit. Komentar menjadi musuh poligon neon dari tepi, gift menjadi bos Rose/Finger Heart/Hadiah. Penjaga menembak otomatis; musuh yang mencapai inti mengurangi tenaga inti. Gelombang 40 detik, istirahat 5 detik. Efek: laser, ledakan, gelombang kejut, getaran, pembatas partikel, latar grid di-cache.

## Host dan suara
- Host tetap memakai gambar yang ada. `host-life.js` menambahkan kanvas tipis di atas wajah: kedip natural (2-6 detik, sesekali kedip ganda), mulut membuka mengikuti amplitudo suara asli (atau simulasi saat audio belum aktif), dan pandangan sedikit mengikuti arah kejadian. Gestur seluruh tubuh memakai Web Animations API sehingga tidak menimpa animasi CSS yang sudah ada. Prefers-reduced-motion dihormati.
- `voice-fx.js` memutar TTS lewat Web Audio: filter high-pass, low-pass, shelf hangat, kompresor, dan gema pendek; preset laki-laki lebih bulat dan hangat, perempuan lebih terang dan lembut. Tingkat kelembutan diatur 0-100 dan bisa dimatikan. Kalau Web Audio tidak tersedia, jatuh ke elemen Audio biasa.
- TTS server memecah kalimat menjadi maksimal 3 frasa, memberi jeda pendek antar frasa, dan menurunkan pitch/rate sedikit di frasa akhir supaya tidak datar.

## Pengaturan baru
`voiceFx` (toggle, default aktif) dan `voiceSoftness` (range 0-100, default 70) di keempat tema dan panel host. Semua pengaturan Tempel Live yang sudah ada dipertahankan.

## Verifikasi
Tes unit untuk mesin game 3/4, pemecahan frasa TTS, pengaturan tema, dan server WebSocket keempat game. Tangkapan Playwright portrait/landscape keempat overlay dan panel host, tanpa error konsol. `node --test` lulus.
