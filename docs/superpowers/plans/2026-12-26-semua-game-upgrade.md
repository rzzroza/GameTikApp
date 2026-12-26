# Semua game upgrade: visual, efek, suara, host hidup

## Tujuan
Menaikkan game 1 (`meme-battle`) dan 2 (`serbu-komentar`) serta mengisi game 3 (`lari-kilat`) dan 4 (`arena-neon`) menjadi game autopilot LIVE yang terasa seperti game PC/indie: canvas 2D penuh, partikel, getaran layar, angka melayang, suara efek dan musik, host berkedip dan bergerak mulut mengikuti suara, serta suara TTS yang lebih lembut untuk laki-laki dan perempuan. Template tetap ada di disk tetapi tidak tampil sebagai kartu game.

## Keputusan
- Semua visual canvas 2D, tanpa pustaka baru. Latar statis di-cache sekali per ukuran.
- Bank SFX dan musik dibuat sendiri (bebas hak cipta) dan diletakkan di `themes/<id>/assets/{sfx,music}`; diputar lewat `public/sdk/audio.js` yang sudah ada.
- `public/sdk/voice-fx.js` baru: queue TTS dengan filter hangat (high-pass, low-pass, shelf, kompresor, delay pendek) dan preset terpisah laki-laki/perempuan; level suara diekspos untuk lip-sync.
- `public/sdk/host-life.js` baru: kanvas wajah (kedip, mulut mengikuti level suara, pandangan) dan gestur per state di kedua host.
- `src/core/tts.js`: kalimat panjang dipecah menjadi frasa pendek dengan jeda singkat dan kontur pitch/rate alami; cache tetap per kalimat penuh.
- Game 3 `lari-kilat`: endless runner 3 jalur autopilot 45 detik + hasil 6 detik; komentar menghasilkan koin bernama, gift memberi perisai/magnet/turbo.
- Game 4 `arena-neon`: arena lingkaran neon; komentar menjadi musuh neon, gift menjadi bos, inti punya 100 tenaga; gelombang 40 detik + istirahat 5 detik.
- Tema `template` dan `template-3d` diberi `"template": true`, disembunyikan dari `/api/themes` dan dashboard game.
- Pengaturan `voiceFx` (toggle) dan `voiceSoftness` (0-100) ditambahkan ke keempat tema dan panel host.

## Urutan kerja
1. Generator aset suara: SFX dan musik untuk empat tema; cek dengan `ffprobe`/decode.
2. `voice-fx.js`, `host-life.js`, penyesuaian `audio.js`, pemecahan frasa TTS + tes.
3. Mesin `lari-kilat` dan `arena-neon` + konten + tes unit; sambungkan `src/server.js`, sembunyikan template dari API, perluas tes server.
4. Tema baru `lari-kilat` dan `arena-neon`: overlay canvas, panel host, pengaturan Tempel Live, PWA.
5. Naikkan `meme-battle` dan `serbu-komentar`: SFX, efek, host hidup, voice-fx, tombol pengaturan baru di panel host.
6. Perbarui `DESIGN.md`, `README.md`, `AGENTS.md`; jalankan `node --test`; tangkapan Playwright portrait/landscape untuk keempat overlay dan panel host; cek tanpa error konsol dan tanpa emoji/em dash/teks Vietnam.
