# BITES · Dua Host

Tema Live2D untuk Open Stream: **dua host sekaligus**, Arian dan Lucian, di satu overlay
1080 x 1920. Keduanya membalas komentar dan gift lewat AI, mulut bergerak saat balasan
dibacakan, mata berkedip, rambut dan sayap bergoyang.

Bukan 3D. Live2D adalah lukisan 2D yang dipotong menjadi banyak bagian lalu digerakkan,
jadi tidak ada mesh 3D dan tidak ada kamera 3D.

## Cara pakai

1. Buka halaman Game, pilih **BITES · Dua Host**.
2. Isi API key DeepSeek di Setelan.
3. Buka `/overlay`, tekan **Layar penuh + suara**.

Tidak ada tombol lain. Balasan AI selalu diucapkan Arian, lalu Lucian menanggapi
singkat sesudahnya. Dengan begitu keduanya ikut bicara tanpa saling menimpa.

## Isi file

| File | Isi |
|---|---|
| `theme.json` | Dua host, persona AI, gift, gelar, suara, setelan |
| `scene.json` | `renderer: "live2d"` |
| `index.html` | Kanvas, dua gelembung, pemuatan engine Live2D |
| `theme.js` | Balasan AI, giliran host, gerak mulut |
| `overlay.css` | Gelembung di dalam zona aman TikTok |
| `assets/live2d/arian/` | Model Arian: moc3, model3, physics3, cdi3, motion, tekstur |
| `assets/live2d/lucian/` | Model Lucian, susunan sama |

## Parameter Live2D yang dipakai

| Parameter | Efek |
|---|---|
| `ParamEyeLOpen`, `ParamEyeROpen` | Kedip, sekali tiap 3-6 detik |
| `ParamMouthOpenY` | Mulut buka-tutup selama balasan AI |
| `ParamAngleX`, `ParamAngleY` | Kepala menoleh pelan |
| `ParamBodyAngleZ` | Badan bergoyang |
| `ParamBreath` | Napas |
| `BatWingIdle` | Sayap kelelawar bergerak |
| `ParamMouthForm`, `ParamBrowLY`, `ParamBrowRY`, `ParamEyeLSmile`, `ParamEyeRSmile` | Ekspresi per mood |

Mood AI (`senyum`, `kaget`, `sedih`, `mikir`, `netral`) dipetakan ke kombinasi parameter
di atas. Kalau nilai terasa terlalu kuat, ubah tabel `MOODS` di `public/sdk/live2d.js`.

## Zona aman

| Elemen | Posisi | Batas TikTok |
|---|---|---|
| Gelembung Arian | kiri 100, atas 300 | kiri 100, atas 240 |
| Gelembung Lucian | kanan 100, atas 760 | kanan 100 |
| Komentar penonton | kiri 100, bawah 700 | di atas kotak komentar (y 1250) |
| Status berpikir | tengah, y 1180 | di atas kotak komentar |

## Yang perlu diketahui

- **Butuh WebGL.** Live2D Cubism menggambar lewat WebGL, bukan Canvas2D. Perangkat atau
  browser tanpa WebGL tidak bisa menampilkan host. Overlay memberi pesan di console.
- **CSP mengizinkan `unsafe-eval`.** PixiJS menyusun shader dengan `new Function()`, jadi
  tanpa `unsafe-eval` model tidak akan tampil. Ini sudah diatur di `src/server.js`.
- **Ukuran aset.** Dua model sekitar 7,6 MB total (moc3 3,4 MB tiap model, tekstur 2048 px).
- **Suara** memakai TTS Indonesia yang sama dengan tema lain. Butuh satu ketukan pada
  tombol layar penuh sebelum browser mengizinkan audio.
