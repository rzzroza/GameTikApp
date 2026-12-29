# Aset: Taila · Host AI

## Wajib diunduh manual

Model 3D tidak disertakan di repo (unduhan Sketchfab butuh login akun pemilik).
Taruh dua file berikut, nama harus sama persis:

| File | Isi | Ukuran |
|---|---|---|
| `assets/3d/taila.glb` | Karakter host | 24.286 segitiga |
| `assets/3d/classroom.glb` | Latar ruang kelas | 72.930 segitiga |

Kalau namanya beda, ubah `characters[0].model` dan `world` di tema ini.

## Kredit (wajib, CC BY 4.0)

Taila: **Taila | Original work** oleh *Partaevil*
https://sketchfab.com/3d-models/taila-original-work-8ae231b61fc34827be30e2a1edc5b811

Latar: **Classroom** oleh *Pino_156*
https://sketchfab.com/3d-models/classroom-d4553cc2008242849214e4cbf8ad8551

Lisensi CC BY 4.0: komersial diizinkan, kredit wajib disebutkan.
Tulis juga nama kedua pembuat di deskripsi live.

## Setelah GLB ada

1. Buka `/overlay?scene` untuk melihat lantai, titik `stage`, dan `focus`.
2. Sesuaikan `scene.json`: `camera.position`, `camera.target`, `worldScale`,
   dan `points.stage` sampai Taila berdiri tepat di depan papan tulis.
3. Buka `/overlay?safe` untuk memastikan gelembung balasan tidak menutupi wajah.
4. Periksa nama klip animasi di GLB Taila. `characters[0].clips` harus cocok;
   kalau klipnya bernama lain, ubah di sana. Tanpa klip `idle`, Taila berdiri kaku.
