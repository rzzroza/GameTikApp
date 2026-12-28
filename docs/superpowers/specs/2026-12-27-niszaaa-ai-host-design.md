# Tema Niszaaa: host anime 2D dengan otak AI DeepSeek

## Tujuan

Tema baru `themes/niszaaa` untuk Open Stream: karakter anime 2D separuh badan bernama Niszaaa di ruang kelas sore, membalas komentar dan gift penonton memakai AI online (DeepSeek), dibacakan dengan suara perempuan lembut.

## Visual

- Frame 1080 x 1920, 2D, tanpa neon dan tanpa 3D.
- Latar: ruang kelas sore, jendela bercahaya lembut, meja dan papan tulis.
- Karakter: Niszaaa, seragam sekolah ala sailor navy-putih dengan pita biru (desain orisinal meniru referensi pakaian, bukan menyalin gambar ber-watermark), separuh badan, PNG transparan.
- 8 ekspresi: netral, senyum, malu, kaget, cemberut, sedih, bangga, mikir. Ekspresi berganti mengikuti `mood` balasan AI.
- Saat bicara: indikator "Berbicara", waveform, dan gerakan kecil. Balasan tampil sebagai gelembung teks di layar.
- Aset dibuat dengan generator gambar: satu gambar netral lalu tiap ekspresi diedit dari gambar itu agar wajah konsisten. Nama file `assets/niszaaa-<mood>.png`.

## Otak AI

- Modul server baru `src/core/ai-host.js`, tanpa dependency baru (pakai `fetch` bawaan Node).
- Provider DeepSeek lewat endpoint OpenAI-compatible: default `baseUrl` `https://api.deepseek.com`, `model` `deepseek-chat`.
- Konfigurasi di `theme.json` bagian `ai`: enable, persona Niszaaa (bahasa Indonesia, ramah, sedikit tsundere, balasan pendek untuk live), batas 1-2 kalimat.
- Setelan tema: `aiApiKey` (rahasia), `aiBaseUrl`, `aiModel`, `aiCooldownMs` (default 3000). API key disimpan di server (`data/theme-settings-niszaaa.json`) dan tidak pernah dikirim ke overlay.
- Alur: komentar/gift masuk -> AI dipanggil dengan persona + beberapa konteks komentar terakhir -> hasil JSON `{ teks, mood }` -> server broadcast event `host` (teks + mood) ke overlay, dan suara dibacakan lewat `speak(teks, { about: 'chat' })`.
- Jeda 3 detik setelah selesai membaca komentar sebelum balasan berikutnya diproses. Komentar yang datang saat sibuk diambil yang terbaru; estimasi durasi baca dari panjang teks (`~80 ms/karakter`) ditambah 3 detik.
- Kalau API gagal, key kosong, atau waktu habis (8 detik): pakai bank balasan lokal sesuai mood agar live tetap jalan. Status AI dan error terakhir ditampilkan di panel host.
- Komentar kotor/link disaring dengan filter yang sudah ada (`readableChat`).

## Suara

- Memakai TTS yang sudah ada: `id-ID-GadisNeural`, pitch lebih tinggi (+25%) dan rate sedikit pelan (0,92), ditambah efek suara lembut `profile: 'female'` di overlay.
- Sampel suara yang dikirim pengguna dijadikan acuan nada, bukan di-clone karena layanan TTS yang ada tidak mendukung kloning suara. Nama file/format sampel tidak disimpan di repo.

## Perubahan core (kecil, berlaku sebagai upgrade kit)

- `src/themes.js`: setting bertanda `secret: true` tetap divalidasi dan disimpan, tetapi tidak dikirim ke overlay.
- `src/server.js`: `publicTheme` / `init` / broadcast `settings` menyaring nilai rahasia (overlay dan panel hanya tahu "sudah diisi"); simpan key kosong tidak menimpa key lama; hook event chat/gift ke AI host.
- `public/pwa/app.js`: dukungan input teks dan password pada form Setelan (saat ini tipe teks tidak dirender), password tidak pernah ditampilkan ulang.
- `themes/niszaaa/`: `theme.json`, `index.html`, `overlay.js`, `overlay.css`, `host.html`, `assets/`, `CREDITS.md`.

## Saran yang disetujui dan sudah dikerjakan

- Jeda 3 detik setelah selesai membaca balasan, ditambah estimasi durasi suara (`~85 ms/karakter` + 1,2 detik, maksimal 12 detik). Kalau ada komentar baru saat sibuk, yang terbaru menunggu giliran.
- Prompt AI maksimal 25 kata, wajib menyebut nama penonton, bahasa Indonesia, output JSON ketat `{teks, mood}`, tanpa emoji/link/kata kasar. Hasil AI disaring ulang dengan `readableChat` dan `containsBlocked`; balasan yang tidak pantas diganti fallback lokal.
- Transisi ekspresi fade + skala 150-300 ms (`.char-layer` 280 ms), mood `mikir` tampil saat menunggu jawaban AI, indikator "Berbicara" menyala mengikuti suara.
- Tombol "Tes AI" di panel host mengirim perintah `aiTest`, memakai jalur AI yang sama, dan mengirim balasan uji ke overlay.
- Fallback lokal punya beberapa variasi template per mood untuk komentar, gift, dan gift besar, selalu menyebut nama penonton.
- Gift besar (di atas `bigGiftCoins`, default 100) langsung memotong jeda dan memakai mood `bangga`/`kaget`.
- Kalau hasil AI tidak memakai mood yang valid, mood jatuh ke `netral`; 8 ekspresi tetap dipakai konsisten dari satu desain karakter.
- Error/timeout API (8 detik) tidak menghentikan live: server memakai fallback lokal dan panel host menampilkan error terakhir.

## Panel host

- Status AI (siap/key belum diisi/error terakhir) dan tombol tes balasan.
- Isian API key, base URL, model, dan jeda; tersimpan ke server.
- Umpan komentar dan balasan terakhir.

## Tes

- Unit test `src/core/ai-host.js` dengan `fetch` tiruan: respons normal, respons bukan JSON, error/timeout, fallback lokal, jeda 3 detik.
- Tes server: setting rahasia tidak bocor ke pesan overlay, simpan string kosong tidak menimpa key.
- Pastikan `node --test` lulus, cek overlay di `?safe` dan panel host tidak menampilkan key.

## Yang tidak dikerjakan

- Kloning suara dari sampel.
- Layanan TTS tambahan berbayar.
- Skor/ronde game (tema ini host percakapan terus-menerus).
