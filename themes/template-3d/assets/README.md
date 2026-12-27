# Taruh aset tema 3D di sini

Tidak ada model bawaan. Jika model belum ada, mesin menggambar karakter pengganti di lantai datar. Lihat README untuk skema scene 3D dan DESIGN.md untuk arah visual.

| Lokasi | Dipakai untuk | Didaftarkan di |
|---|---|---|
| `3d/*.glb` (atau `.gltf`) | karakter ber-rig dengan klip gerak (Idle, Walk, Wave…) | `theme.json` → `characters[].model`, `clips` |
| `3d/stage.glb` | ruang: panggung, kamar, kafe, taman… | `scene.json` → `world` |
| `bg.jpg` | latar datar di belakang scene 3D (opsional) | `scene.json` → `background` |
| `video/*.mp4` | diputar berulang di layar panggung, satu per satu (seperti layar DJ) | `scene.json` → `stage.screens[].folder` |
| `sfx/<nama>.mp3`, `music/*.mp3` | efek suara, musik latar | seperti versi 2D |

Sumber gratis CC0: Quaternius (karakter beranimasi), Kenney dan KayKit (properti, ruangan, karakter), Poly Pizza. Mixamo menyediakan gerakan gratis untuk karakter ber-rig milikmu. Jaga karakter tetap ringan (di bawah sekitar 5.000 segitiga).

Catat sumber dan lisensi setiap aset di `CREDITS.md` tema.
