# Kebijakan keamanan

## Melaporkan celah

Jangan buka issue publik untuk masalah keamanan. Laporkan lewat salah satu jalur ini:

1. Tab **Security** di repo, lalu **Report a vulnerability** (GitHub private advisory).
2. Email ke pemilik repo yang tercantum di `package.json` (`repository.url`), dengan subjek `[SECURITY] Open Stream`.

Sertakan: versi (`/api/health`), langkah reproduksi, dampak yang mungkin, dan apakah data penonton terlibat.

Kami berusaha membalas dalam 7 hari dan memberi tahu kapan perbaikan dirilis. Tidak ada program hadiah (bug bounty).

## Yang dianggap celah

- API key AI atau token kontrol terbaca dari klien, log, atau pesan WebSocket.
- Akses ke `/api/*` tanpa token saat jarak jauh.
- Path traversal lewat `/themes/`, `/sdk/`, `/tts/`, `/vendor/`.
- Injeksi HTML/JS lewat nama atau komentar penonton.
- Permintaan server ke alamat internal (SSRF) lewat alamat API yang bisa diubah.
- APK/IPA rilis yang tidak berasal dari rilis repo ini.

## Versi yang didukung

Hanya rilis terbaru di branch `main`. Versi lebih lama tidak menerima perbaikan.

## Praktik yang sudah dipakai

- API key disimpan di `data/theme-settings-<id>.json` di server dan dikirim ke klien sebagai `********`.
- Komentar penonton di-escape (`textContent`), tidak pernah `innerHTML`.
- CSP, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` dipasang pada semua respons.
- Permintaan bukan loopback ditolak sampai `allowLan` aktif dan token kontrol diberikan.
- Body JSON dibatasi ukuran; aset tema dibatasi ke ekstensi gambar/audio/video.
