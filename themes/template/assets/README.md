# Taruh aset tema di sini

Tidak ada gambar, musik, atau suara bawaan. Jika aset belum ada, mesin menggambar bentuk pengganti. Lihat bagian Aset di README dan DESIGN.md untuk panduan membuat aset.

| Lokasi | Dipakai untuk | Didaftarkan di |
|---|---|---|
| `background.jpg` (atau `.png`, `.webp`) | latar 1080×1920 | `scene.json` → `background` |
| `background.mp4` / `.webm` | video latar berulang (opsional) | `scene.json` → `backgroundVideo` |
| `chars/*.png` | sprite karakter beberapa pose, latar transparan | `theme.json` → `characters` |
| `chars/*.gif` / `*.webm` | karakter animasi siap pakai | `theme.json` → `characters[].idleAnim` |
| `fx/*.png` / `*.gif` / `*.webm` / `*.json` (Lottie) | aset efek | langkah `{ "fx": "sprite", "image": ... }` atau `image` partikel |
| `sfx/<nama>.mp3` | efek suara, dipanggil dengan nama | langkah `{ "sound": "<nama>" }`; `sfx/like.mp3` otomatis saat suka |
| `music/*.mp3` | musik latar, diputar berulang dari daftar | dimuat otomatis |
| `ui/panel.png` | bingkai panel antarmuka | `theme.json` → `hud.panelImage` |

Catat sumber dan lisensi setiap aset di `CREDITS.md` tema.
