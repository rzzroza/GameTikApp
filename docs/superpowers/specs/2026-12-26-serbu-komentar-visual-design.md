# Serbu Komentar visual overhaul design

## Tujuan
Mengganti gambar arena Serbu Komentar yang sekarang (sekutu berbentuk bulatan telur, komentar kotak putih, bos kotak persegi) menjadi arena 2D ilustratif yang terasa seperti game penembak: latar kota malam neon dengan lantai perspektif, empat sekutu chibi berhelm dan bersenjata, gelembung komentar bergaya stiker, bos Rose/Finger Heart/peti hadiah yang detail, dinding energi perisai, serta efek tembakan dan ledakan yang jelas. Aturan game, state server, suara, host, dan panel host tidak berubah.

## Keputusan
- **Pilihan 1 (dipilih pengguna):** semua gambar digambar di canvas tanpa dependensi baru dan tanpa aset gambar tambahan. Latar statis (langit, bulan, siluet kota, lantai) dirender sekali ke canvas offscreen saat ukuran berubah, lalu ditempel tiap frame; sisanya digambar dinamis.
- Palet tetap mengikuti tema: tinta `#17131F`, kertas `#F4E8D7`, coral `#FF5B45`, teal `#2BB3A3`, emas `#FFD166`; gaya risograph dengan garis tinta tebal dan bayangan offset keras, bukan gradien blur berat.
- Portrait 1080x1920 dan landscape 1920x1080 memakai penggambaran yang sama dengan skala `ui` terbatas (0.9 sampai 1.15) supaya musuh dan sekutu tidak kebesaran di layar lebar.
- Empat sekutu punya peran yang terbaca dari siluet: Kapten (baret coral, lencana bintang, pistol), Penembak (visor teal, blaster panjang, sabuk peluru), Perisai (baju zirah emas, perisai punggung), Dokter (jas kertas, tas medis teal dengan palang). Semua berhelm, punya bayangan di lantai, membidik musuh terdekat, mundur saat menembak, dan memiliki kilat moncong.
- Musuh komentar: gelembung stiker kertas dengan garis tinta, bayangan offset, ekor, lingkaran inisial pengirim berwarna, nama pengirim, goyangan pelan, kedip putih saat kena, dan bar HP kecil bila sudah terluka.
- Bos: tiga ilustrasi berbeda. Bos Rose berupa mawar berlapis kelopak dengan mahkota emas dan visor mata; Bos Finger Heart berupa hati teal dengan kilau, sayap kecil, dan mahkota; Bos Hadiah berupa peti emas dengan pita, busur, dan visor. Bos besar mendapat aura dan bar HP lebih panjang. Semua bos punya pelat nama dan nama pengirim.
- Dinding energi perisai: deretan panel energi di garis pertahanan yang menyala sesuai persentase perisai, rel atas beranimasi, dan pilar di kiri-kanan. Saat kena tembus, dinding berkedip merah, bergetar, dan retak; saat perisai 0 dinding padam. Label `PERISAI n` dan `TEMBAK OTOMATIS` tetap ada.
- Efek: peluru tracer bercahaya, percikan, gelombang kejut saat musuh tumbang, angka damage `-n` pada bos, angka skor `+n`, konfeti saat bos tumbang, guncangan layar kecil saat perisai jebol, dan pinggiran merah berdenyut saat perisai di bawah 30.
- HUD dan bingkai arena dipertegas: bingkai kabinet dengan paku sudut, bilah kemajuan gelombang di bawah HUD, banner gelombang bergaya stiker, dan garis umpan bergaya ticker. Semua teks tetap Indonesia, tanpa emoji.
- Performa: latar di-cache, jumlah partikel dan peluru dibatasi seperti sebelumnya, tidak ada loop tanpa batas.

## Yang tidak termasuk
- Tidak mengubah aturan gelombang, damage, skor, bos, perisai, atau tes server.
- Tidak menambah model 3D, sprite PNG, atau pustaka baru.
- Tidak mengubah host, panel host, atau Tempel Live.

## Verifikasi
- `node --test` tetap lulus.
- Playwright lokal mengambil tangkapan portrait dan landscape pada fase idle, gelombang dengan komentar, bos Rose/Finger Heart/hadiriah, dan istirahat, tanpa error halaman, tanpa overflow, dan memastikan canvas menggambar (pixel tidak kosong) serta HUD tetap terbaca.
