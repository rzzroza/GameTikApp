# Meme Battle — desain pondasi

## Tujuan
Theme `themes/meme-battle` untuk TikTok Live Kit: game voting meme autopilot di server, satu bahasa Indonesia, bisa dipakai live dari HP lewat layar berbagi TikTok tanpa OBS, PC, atau stream key.

## Alur live
1. Server Node jalan (VPS kecil + HTTPS) memakai `tiktok-live-connector` bawaan kit.
2. HP: TikTok → LIVE → Mobile gaming / Bagikan layar → buka `/overlay` di browser → tombol layar penuh + suara.
3. Komentar `1`–`4` (atau `5` sesudah kartu ke-5 ada) masuk lewat konektor langsung.
4. Game berputar sendiri; host tidak wajib menyentuh apa pun.

## Aturan
- 3 ronde = 1 match. Fase autopilot: persiapan, vote 20 dtk, hasil, ranking setelah ronde ke-3, lalu match baru otomatis.
- Tiap ronde: 1 situasi + 4 kartu. Kartu ke-5 ditambah Finger Heart.
- Vote: komentar angka saja; satu suara per orang per ronde (suara pertama). Rose mengulang vote.
- Kartu terbanyak menang; pemilih kartu pemenang +1 poin. Seri: semua kartu terbanyak menang dan pemilihnya +1. Tanpa suara: tanpa poin.
- Gift hanya saat fase vote, maks 1× per jenis per ronde, pengirim tidak dapat poin. Rose (default nama `rose`/id `5655`): ganti seluruh kartu dengan 4 kartu baru, kosongkan vote, vote 20 dtk lagi. Finger Heart (default `finger heart`/id `5487`): tambah kartu ke-5, vote dan timer tidak direset. Nama/id/efek diatur di `themes/meme-battle/content/game.json`. Tidak ada taruhan/judi.
- Ranking: poin terbanyak; poin sama = peringkat sama.

## Teknis
- `src/core/meme-battle.js`: state machine murni + pemuat konten; timer/random/clock diinjeksi.
- `src/server.js`: membuat game saat theme punya `game.json`, meneruskan chat/gift dari pipeline, broadcast state game, kontrol host & simulasi tes, `init` menyertakan state game, `/` menyajikan panel host theme, `/control/` dialihkan ke `/`.
- `src/core/tts.js`: hanya suara `id-ID-GadisNeural` / `id-ID-ArdiNeural`; fallback lokal Windows mencari culture `id-ID`.
- `themes/meme-battle/`: `host.html` (panel host Indonesia responsif), `index.html` + `overlay.css` + `overlay.js` (kanvas 1080×1920 diskalakan penuh; tombol layar penuh + suara), `theme.json`, `content/{situations,cards,game}.json`.
- `README.md` Indonesia: jalan lokal/VPS HTTPS, alur HP tanpa OBS/PC/key, aturan, autopilot, ganti konten & custom gift, suara, tes, troubleshooting.

## Batas
- Browser tidak bisa menyiarkan video langsung ke TikTok; siaran tetap lewat fitur bagikan layar aplikasi TikTok.
- Layout landscape terpisah tidak dibuat; desktop menampilkan 9:16 di tengah.
- Opsi Mobile gaming, konektor langsung tidak resmi, dan audio TTS internet belum teruji di perangkat asli.
