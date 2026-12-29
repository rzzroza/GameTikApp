# Lucille · Host AI

Tema 3D: host AI berdiri di ruang kelas. Karakter **Lucille (MooKorea)**, latar **Classroom (Pino_156)**.
Balasan AI, suara, dan jeda memakai mesin yang sama dengan tema Niszaaa.

## Foto keadaan sekarang

Seluruh konfigurasi dan tes sudah selesai. Yang belum ada hanya **dua file model**,
karena unduhan Sketchfab butuh login akunmu. Tanpa file itu, tema masih bisa dibuka
tetapi karakternya tampil sebagai boneka pengganti dan latarnya lantai kosong.

Diagram komposisi (bukan render GLB, tapi posisi, tinggi, dan zona amannya nyata;
dihitung dari kamera `scene.json` yang sebenarnya):

![Komposisi host](../../docs/img/taila-layout.png)

## Langkah supaya tampil

1. Unduh dari Sketchfab (butuh akun):
   - (opsional) Classroom: https://sketchfab.com/3d-models/classroom-d4553cc2008242849214e4cbf8ad8551
   - Classroom: https://sketchfab.com/3d-models/classroom-d4553cc2008242849214e4cbf8ad8551
2. Ambil format **glTF/GLB**, lalu simpan sebagai:
   - `themes/taila/assets/3d/taila.glb`
   - `themes/taila/assets/3d/classroom.glb`
3. Pilih tema **Lucille** di halaman Game, atau setel `"theme": "taila"` di `config.json`.
4. Buka `/overlay?scene` untuk menyetel kamera, lalu `/overlay?safe` untuk cek zona aman.

## Sudut kamera yang dipakai

Mengikuti foto acuan Classroom (Pino_156): Lucille berdiri di **celah antar meja** (titik yang
ditandai di foto), kamera dari **depan-kiri ruangan** melihat ke arahnya. Papan tulis
hijau ada di belakang Lucille, lantai kayu memanjang ke depan.

| Nilai | Isi | Alasan |
|---|---|---|
| `camera.position` | `[-3, 1.55, 3.4]` | Dari depan-kiri ruangan, setinggi mata |
| `camera.target` | `[-1.2, 1.15, -0.2]` | Ke arah celah antar meja tempat Lucille berdiri |
| `camera.fov` | `44` | Lucille mengisi 46 persen tinggi frame |
| `points.stage` | `[-0.6, -0.2]` | Di celah antar meja, di depan papan tulis |

Lucille berdiri di **celah antar meja** seperti yang ditandai di foto acuan, bukan di depan
papan. Kamera dari depan-kiri membuat badannya mendarat di x 826-902, di luar kotak
komentar TikTok (kotak itu menutupi x 0-720, y 1250-1760), dengan papan tulis hijau
sebagai latar belakang.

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
- **Nama klip Lucille.** Sudah diisi dari GLB asli (`Idle_g`, `Walk_g`), bukan tebakan.
  Lucille tidak punya klip bicara, jadi `clips.talk` diarahkan ke `Idle_g`.
- **Bobot render.** Classroom punya 36 tekstur dan 23 material. Itu paling berat dari
  semua kandidat. Kalau overlay tersendat, kecilkan tekstur ke 1024 dan gabungkan material.

## Isi file

| File | Isi |
|---|---|
| `theme.json` | Persona AI Lucille, gift, gelar penonton, suara, setelan panel |
| `scene.json` | Kamera, cahaya, lantai, titik `stage`/`focus`, model latar |
| `index.html` | Overlay 3D, urutan script sesuai mesin |
| `theme.js` | Efek bintang saat gift besar |
| `CREDITS.md` | Kredit wajib CC BY |

## Kalau memakai model dari Sketchfab (satu adegan penuh)

Beberapa model (mis. "Chibi Rem - Confession") tidak diunggah sebagai karakter saja,
tetapi satu adegan: karakter + lantai + panggung + properti. Mesin 3D sekarang menangani itu:

- **Lantai bawaan dibuang.** Semua mesh yang tingginya kurang dari setengah tinggi total
  dianggap dekorasi dan dihapus. Kalau karakter dan adegannya menyatu jadi satu mesh,
  pembuangan tidak bisa bekerja dan seluruh adegan ikut tampil.
- **Kaki diturunkan otomatis.** Model yang aslinya berdiri di `y 0.5` tidak akan melayang.
- **Latar kelas dikosongkan** kalau tidak mau dua lantai bertumpuk: setel `"world": ""`
  di `scene.json`.

### Menyetel nama animasi

Model dengan animasi bisa punya nama klip apa saja. Untuk melihatnya, buka overlay dengan
`?clips`:

```
/overlay?clips
```

Akan muncul daftar nama klip di layar dan di console, misalnya:

```
taila: Idle, Walk, Wave
```

Salin nama itu ke `theme.json`:

```json
"clips": { "idle": "Idle", "walk": "Walk", "cheer": "Wave" }
```

Kalau nama `idle` tidak cocok, model tetap bergerak memakai klip pertama yang ditemukan
(perilaku cadangan), jadi tidak akan berdiri kaku.

## Batasan yang saya ketahui

- Lucille punya 26 klip, tetapi semuanya untuk game pedang: tidak ada klip bicara dan
  tidak ada kedip mata. Mulut tidak bergerak saat balasan AI dibacakan.
- Latar Classroom membawa meja-kursi di dalam modelnya. Penonton 3D tidak duduk di sana;
  mereka berdiri di area `floor`. Kalau penonton mau duduk di meja, `seats` harus diukur
  manual dari posisi kursi di GLB.
- **Tampilan 3D belum pernah dilihat.** Mesin pengujian tidak punya GPU, jadi WebGL tidak
  bisa membuat konteks dan kanvas 3D tidak pernah tergambar. Yang sudah diuji: geometri
  kamera (lewat Three.js di Node), posisi gelembung di dalam zona aman, handler balasan AI,
  dan beban halaman tanpa error JavaScript.
- **Nama klip animasi belum diketahui.** Kalau `Idle` tidak cocok, Lucille berdiri diam.

## Yang sudah diverifikasi

| Pemeriksaan | Hasil |
|---|---|
| Tema termuat sebagai 3D | ya, `renderer: 3d` |
| Host NPC memakai karakter Lucille | ya, di titik `stage` |
| Kepala host di dalam frame dan di bawah zona aman atas | y 757, zona aman berakhir 240 |
| Badan host mengisi frame | 40 persen tinggi |
| Gelembung balasan di dalam batas kiri dan kanan | x 100 sampai 980 dari 1080 |
| Gelembung tidak menutupi wajah | berakhir di y 440, wajah di y 757 |
| Komentar tidak menimpa tombol suara kit | ya, tidak bersinggungan |
| Balasan AI tampil sebagai teks | ya, diuji di browser sungguhan |
| Teks pengguna tidak masuk `innerHTML` | ya, hanya `textContent` |
| API key tidak pernah dikirim ke overlay | ya |
| Tes otomatis | 157 lulus, 0 gagal |

