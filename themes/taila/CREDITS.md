# Aset: Lucille · Host AI

## Model yang dipakai

| File | Isi | Ukuran |
|---|---|---|
| `assets/3d/lucille.glb` | Karakter host Lucille | 20,4 MB |
| `assets/3d/classroom.glb` | Latar ruang kelas (belum dipasang) | - |

Kalau nama file berbeda, ubah `characters[0].model` di `theme.json`.

## Kredit (wajib, CC BY 4.0)

**Lucille | VGDC** oleh *MooKorea*
Konsep karakter oleh *maocha20*
https://sketchfab.com/3d-models/940ca0a626404fcd966a309c03ff2ad9

Lisensi CC BY 4.0: komersial diizinkan, kredit wajib disebutkan.

Catatan: deskripsi model menulis "Free for personal use", sedangkan label lisensinya
CC BY (komersial boleh). Dua kalimat itu bertentangan. Tanyakan ke MooKorea di halaman
model bila akan dipakai untuk live komersial.

Latar: **Classroom** oleh *Pino_156* (CC BY 4.0)
https://sketchfab.com/3d-models/classroom-d4553cc2008242849214e4cbf8ad8551

## Animasi yang tersedia (nama asli dari GLB)

26 klip, semuanya berakhiran `_g`:

```
Idle_g, Idle_Sword_g, Idle_Transition_g, Walk_g, Jog_g, Sprint_g, Dash_g,
Run_Stop_g, SwordLightAttackSequence_Still_g, SwordLight_1_g .. SwordLight_4_g,
SwordHeavyAttackSequence_g, SwordHeavyAttackSequence_Still_g,
SwordHeavy_1_g .. SwordHeavy_5_g, SwordHeavy_LoopTransition_g, SwordParry_g,
Stun_Normal_g, Stun_Super_g, Death_g, A_Pose_g
```

**Tidak ada klip bicara.** Model ini dibuat untuk game aksi pedang, bukan untuk host.
Akibatnya mulut Lucille tidak bergerak saat balasan AI dibacakan. Yang bergerak hanya
badan lewat `Idle_g`.

Pemetaan di `theme.json` sekarang:

```json
"clips": { "idle": "Idle_g", "walk": "Walk_g", "cheer": "Idle_Sword_g", "wave": "Idle_g", "talk": "Idle_g" }
```

`talk` sengaja diarahkan ke `Idle_g`: tidak ada klip bicara, jadi ini yang paling wajar.
Kalau nanti ada klip bicara dari Mixamo, ganti nilainya.

## Catatan teknis model ini

Model ini punya dua cacat bawaan yang sudah ditangani engine:

1. **Mesh mata punya posisi bind di `y -6.24`**, jauh di bawah badan. Tanpa penanganan,
   tinggi model salah dihitung (7,79 bukan 1,52) dan Lucille terangkat sekitar 1,3 meter.
   Engine sekarang memakai kotak badan terbesar sebagai acuan, bukan seluruh mesh.
2. **Material wajah ditandai transparan** dengan `alphaMode: BLEND`. Dibiarkan, quad mata
   menutupi kelopak dan wajah jadi pudar. Engine memaksa material wajah jadi opak.

Kedua hal itu tidak bisa diperbaiki dari `theme.json`; perbaikannya ada di
`public/sdk/scene3d.js` (`characterBox` dan blok material di `build`).

## Ukuran dan beban

- 26.483 segitiga, 15.046 vertex
- 10 material, 10 tekstur (total sekitar 2,4 MB dalam PNG)
- File 20,4 MB, sebagian besar tekstur

Untuk overlay 1080 x 1920 di HP, ini masih wajar. Kalau tersendat, kecilkan tekstur
ke 1024 px lalu ekspor ulang.
