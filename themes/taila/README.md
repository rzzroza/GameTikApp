# Taila · Host AI

Tema 3D: host AI berdiri di ruang kelas. Karakter **Taila**, latar **Classroom (Pino_156)**.
Balasan AI, suara, dan jeda memakai mesin yang sama dengan tema Niszaaa.

## Foto keadaan sekarang

Seluruh konfigurasi dan tes sudah selesai. Yang belum ada hanya **dua file model**,
karena unduhan Sketchfab butuh login akunmu. Tanpa file itu, tema masih bisa dibuka
tetapi karakternya tampil sebagai boneka pengganti dan latarnya lantai kosong.

## Langkah supaya tampil

1. Unduh dari Sketchfab (butuh akun):
   - Taila: https://sketchfab.com/3d-models/taila-original-work-8ae231b61fc34827be30e2a1edc5b811
   - Classroom: https://sketchfab.com/3d-models/classroom-d4553cc2008242849214e4cbf8ad8551
2. Ambil format **glTF/GLB**, lalu simpan sebagai:
   - `themes/taila/assets/3d/taila.glb`
   - `themes/taila/assets/3d/classroom.glb`
3. Pilih tema **Taila** di halaman Game, atau setel `"theme": "taila"` di `config.json`.
4. Buka `/overlay?scene` untuk menyetel kamera, lalu `/overlay?safe` untuk cek zona aman.

## Yang perlu disetel setelah GLB ada

- **Kamera.** `scene.json` sekarang memakai tebakan: kamera setinggi 1,7 m, 3,4 m di depan
  papan tulis, fov 40. Tinggi ruangan dan letak papan asli belum diketahui.
  Geser `camera.position` dan `points.stage` sampai Taila berdiri tepat di depan papan.
- **Skala ruangan.** `worldScale` 1 menganggap model Classroom dalam satuan meter.
  Kalau ruangannya terlihat raksasa atau kekecilan, ubah angka itu.
- **Nama klip Taila.** `characters[0].clips` sekarang menebak `Idle`, `Walk`, `Cheer`, `Wave`.
  Taila hanya punya 1 animasi, jadi kemungkinan besar hanya `idle` yang cocok.
  Tanpa klip `idle`, Taila berdiri diam tanpa gerak.
- **Bobot render.** Classroom punya 36 tekstur dan 23 material. Itu paling berat dari
  semua kandidat. Kalau overlay tersendat, kecilkan tekstur ke 1024 dan gabungkan material.

## Isi file

| File | Isi |
|---|---|
| `theme.json` | Persona AI Taila, gift, gelar penonton, suara, setelan panel |
| `scene.json` | Kamera, cahaya, lantai, titik `stage`/`focus`, model latar |
| `index.html` | Overlay 3D, urutan script sesuai mesin |
| `theme.js` | Efek bintang saat gift besar |
| `CREDITS.md` | Kredit wajib CC BY |

## Batasan yang saya ketahui

- Taila hanya 1 klip animasi. Tidak ada gerak mulut, tidak ada kedip mata.
- Latar Classroom membawa meja-kursi di dalam modelnya. Penonton 3D tidak duduk di sana;
  mereka berdiri di area `floor`. Kalau penonton mau duduk di meja, `seats` harus diukur
  manual dari posisi kursi di GLB.
- Belum diuji di HP. Belum ada browser di mesin ini, jadi halaman overlay belum pernah
  dibuka sungguhan. Yang sudah dicek hanya: tema termuat, semua aset 200, dan 152 tes lulus.
