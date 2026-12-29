# Taila · Host AI

Tema 3D: host AI berdiri di ruang kelas. Karakter **Taila**, latar **Classroom (Pino_156)**.
Balasan AI, suara, dan jeda memakai mesin yang sama dengan tema Niszaaa.

## Foto keadaan sekarang

Seluruh konfigurasi dan tes sudah selesai. Yang belum ada hanya **dua file model**,
karena unduhan Sketchfab butuh login akunmu. Tanpa file itu, tema masih bisa dibuka
tetapi karakternya tampil sebagai boneka pengganti dan latarnya lantai kosong.

Diagram komposisi (bukan render GLB, tapi posisi, tinggi, dan zona amannya nyata;
dihitung dari kamera `scene.json` yang sebenarnya):

![Komposisi Taila](../../docs/img/taila-layout.png)

## Langkah supaya tampil

1. Unduh dari Sketchfab (butuh akun):
   - Taila: https://sketchfab.com/3d-models/taila-original-work-8ae231b61fc34827be30e2a1edc5b811
   - Classroom: https://sketchfab.com/3d-models/classroom-d4553cc2008242849214e4cbf8ad8551
2. Ambil format **glTF/GLB**, lalu simpan sebagai:
   - `themes/taila/assets/3d/taila.glb`
   - `themes/taila/assets/3d/classroom.glb`
3. Pilih tema **Taila** di halaman Game, atau setel `"theme": "taila"` di `config.json`.
4. Buka `/overlay?scene` untuk menyetel kamera, lalu `/overlay?safe` untuk cek zona aman.

## Sudut kamera yang dipakai

Mengikuti foto acuan Classroom (Pino_156): kamera dari **celah antar meja**, melihat ke
**papan tulis di kanan-depan**. Jendela masuk dari tepi kiri, lantai kayu memanjang
ke depan, papan tulis di belakang host sebelah kanan.

| Nilai | Isi | Alasan |
|---|---|---|
| `camera.position` | `[-0.8, 1.5, 0.6]` | Di celah antar meja, setinggi mata orang duduk, seperti sisi kiri foto acuan |
| `camera.target` | `[1, 1.2, -2.2]` | Ke arah papan tulis di kanan-depan |
| `camera.fov` | `48` | Taila mengisi sekitar 48 persen tinggi frame |
| `points.stage` | `[1.7, -2.2]` | Di depan papan tulis, tempat guru berdiri |

Sudut ini **dari dalam kelas**, bukan dari belakang ruangan. Kameranya berdiri di lorong
antar meja, jadi meja terlihat memanjang ke depan dan jendela di kiri masuk frame.
Taila berdiri di kanan, di depan papan tulis, dan seluruh badannya ada di luar kotak
komentar TikTok (kotak itu menutupi x 0-720, y 1250-1760).

Karena overlay 1080 x 1920 itu **potret** sedangkan foto acuan **lanskap**, sudutnya
tidak bisa sama persis. Yang dipertahankan: arah diagonalnya (jendela kiri, papan kanan)
dan cahaya matahari miring dari jendela. Yang terpotong: meja-meja di sisi kiri dan kanan.

Kalau ingin komposisi lain, ubah `camera.position` dan `points.stage` bersamaan:

- **Lebih dekat, host besar.** `position [-1.2, 1.6, 0.6]`, `fov 40`. Papan tulis hampir hilang.
- **Lebih lebar, kelas terlihat.** `position [-2.6, 1.7, 2.4]`, `fov 55`. Host jadi lebih kecil.

## Yang perlu disetel setelah GLB ada

- **Arah model.** Saya belum tahu orientasi bawaan `classroom.glb`: papan tulisnya
  menghadap sumbu mana. Kalau setelah dibuka papan tulis ada di belakang kamera,
  putar `camera.position` dan `points.stage` mengelilingi titik tengah, atau ekspor ulang
  GLB dengan rotasi 90 derajat.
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
- **Tampilan 3D belum pernah dilihat.** Mesin pengujian tidak punya GPU, jadi WebGL tidak
  bisa membuat konteks dan kanvas 3D tidak pernah tergambar. Yang sudah diuji: geometri
  kamera (lewat Three.js di Node), posisi gelembung di dalam zona aman, handler balasan AI,
  dan beban halaman tanpa error JavaScript.
- **Nama klip animasi belum diketahui.** Kalau `Idle` tidak cocok, Taila berdiri diam.

## Yang sudah diverifikasi

| Pemeriksaan | Hasil |
|---|---|
| Tema termuat sebagai 3D | ya, `renderer: 3d` |
| Host NPC memakai karakter Taila | ya, di titik `stage` |
| Kepala host di dalam frame dan di bawah zona aman atas | y 757, zona aman berakhir 240 |
| Badan host mengisi frame | 40 persen tinggi |
| Gelembung balasan di dalam batas kiri dan kanan | x 100 sampai 980 dari 1080 |
| Gelembung tidak menutupi wajah | berakhir di y 440, wajah di y 757 |
| Komentar tidak menimpa tombol suara kit | ya, tidak bersinggungan |
| Balasan AI tampil sebagai teks | ya, diuji di browser sungguhan |
| Teks pengguna tidak masuk `innerHTML` | ya, hanya `textContent` |
| API key tidak pernah dikirim ke overlay | ya |
| Tes otomatis | 157 lulus, 0 gagal |

