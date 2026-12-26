# Tempel Live per game — desain singkat

## Tujuan
Satu panel "Tempel Live" rapi di tiap game (mulai `meme-battle` dan `serbu-komentar`) untuk menampilkan Top Like, Top Gift/Top Give, Top Komentar, Top Follow, Top Share, Top Paling Aktif, Total Live, Baru Saja, dan Target Live. Pengaturan ada di panel host game itu sendiri dan tersimpan per game, agar game baru cukup menyalin polanya tanpa mengubah game lain.

## Keputusan yang diambil
- **Pilihan B (per game):** markup, CSS, dan JS tempel live ada di folder theme masing-masing. Tidak ada satu panel global yang menyatukan game.
- **Server tetap sumber data:** `session` menambah hitungan follow/share per penonton dan daftar kejadian terbaru (hadiah, komentar, follow, share; maks 12, di memori). `stateMsg` menambah `boards` (peringkat per kategori) dan `recent`, tanpa menghapus field lama. Data lama tidak diubah.
- **Pengaturan memakai skema `settings` yang sudah ada** (tidak menambah tipe field baru): toggle per kategori, select untuk mode tampil (berganti otomatis / dua sekaligus / semua bertumpuk), jumlah baris (3–5), jeda ganti (5–30 detik), posisi (kanan atas, kanan bawah, kiri atas, kiri bawah), tema kartu (terang/gelap), ukuran teks (kecil/sedang/besar), dan opasitas. Nilai awal: aktif, Top Gift + Top Like bergantian tiap 8 detik, 5 baris, kanan bawah, terang.
- **Overlay:** satu komponen di masing-masing theme membaca `Live.on('state')` dan `Live.on('settings')`, menggambar kartu dengan batas baris, nama disensor aman lewat `textContent`, dan mode dengan `prefers-reduced-motion`. Posisi default dipilih yang tidak menutupi arena/host di portrait 1080×1920 dan landscape 1920×1080.
- **Target Live** memakai `goals` yang sudah ada; bila theme belum punya goal, bagian itu tidak ditampilkan.
- **Panel host:** bagian baru "Tempel Live" di atas/bawah pengaturan suara, kontrol langsung tersimpan ke server, plus tombol pratinjau cepat.

## Yang tidak termasuk
- Reset papan terpisah: papan mengikuti sesi live; reset lewat "Sesi baru" yang sudah ada.
- Data follow/share dari sumber yang tidak mengirim event tersebut tidak bisa dihitung.
- Tidak mengubah `/games`, `/panel` global, atau pengaturan suara yang sudah ada.

## Ukuran pekerjaan
Fitur sedang: perubahan server + tes, komponen tempel live di dua theme, pengaturan di dua panel host, tes Playwright portrait/landscape.
