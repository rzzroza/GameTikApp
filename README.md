# Meme Battle

Game voting meme autopilot untuk TikTok LIVE. Penonton membaca satu situasi lucu, memilih satu dari 4 kartu lewat komentar `1`–`4` (atau `5` setelah kartu kelima masuk), lalu pemilih kartu terbanyak dapat poin. Tiga ronde menjadi satu match, lalu peringkat tampil dan match baru mulai sendiri.

Semua teks game, panel host, dan panduan ini berbahasa Indonesia. Dibangun di atas [TikTok Live Kit](https://github.com/duycuf/tiktok-live-kit).

## Isi repo

| Path | Isi |
|---|---|
| `themes/meme-battle/index.html`, `overlay.css`, `overlay.js` | Layar game `/overlay` (kanvas 1080×1920) |
| `themes/meme-battle/host.html` | Panel host `/` |
| `themes/meme-battle/content/situations.json` | 20 situasi lucu |
| `themes/meme-battle/content/cards.json` | 20 kartu placeholder (emoji, teks, warna) |
| `themes/meme-battle/content/game.json` | Durasi fase, jumlah ronde, pemetaan gift |
| `themes/meme-battle/theme.json` | Setelan theme untuk kit (suara `id-ID-GadisNeural`, aturan gift) |
| `DESIGN.md` | Arah desain: palet kertas-tinta, tipografi, motif stiker, dan alasan tiap motion |
| `src/core/meme-battle.js` | Aturan game + autopilot (state di server) |
| `src/server.js` | HTTP/WebSocket, koneksi TikTok LIVE, rute `/` dan `/overlay` |
| `test/meme-battle.test.js`, `test/meme-battle-server.test.js` | Tes aturan game dan tes server |

## Aturan main

- Satu match = **3 ronde**. Tiap ronde: **persiapan 3 dtk → vote 20 dtk → hasil 5 dtk**. Setelah ronde ke-3 tampil **peringkat 12 dtk**, lalu **match baru** otomatis.
- Tiap ronde: 1 situasi + 4 kartu.
- Vote: komentar angka saja (`1`–`4`, atau `5` bila kartu kelima sudah ada). **Satu suara per orang per ronde**, suara pertama yang dipakai. Vote di luar fase vote diabaikan.
- Kartu dengan suara terbanyak menang. Tiap pemilih kartu pemenang dapat **1 poin**. Bila seri, semua kartu dengan suara terbanyak menang dan pemilihnya tetap dapat 1 poin. Tanpa suara, tanpa poin.
- Peringkat: poin terbanyak. Poin sama = peringkat sama.
- **Gift** (hanya berlaku saat fase vote, maksimal 1 kali per ronde per jenis; pengirim tidak dapat poin):
  - 🌹 **Rose** (id `5655`, nama `rose`/`mawar`): ganti seluruh kartu dengan 4 kartu baru, kosongkan vote, dan mulai vote 20 detik lagi.
  - 🫰 **Finger Heart** (id `5487`, nama `finger heart`/`fingerheart`/`jari hati`): tambah kartu ke-5. Vote dan timer tidak direset, jadi penonton yang sudah vote tidak bisa vote lagi di ronde itu.
- Tidak ada taruhan atau mekanik judi.

## Menjalankan

Butuh Node.js 20 atau lebih baru.

```bash
pnpm install        # atau: npm install
pnpm start          # server di http://localhost:3939
pnpm test           # tes aturan game + tes server
```

Buka:

- `http://localhost:3939/` → panel host
- `http://localhost:3939/overlay` → layar game (bisa dibuka dari perangkat lain di jaringan yang sama bila `allowLan: true` di `config.json` atau `host` diisi alamat LAN)

Game langsung berjalan autopilot walau username TikTok belum diisi. Untuk menerima komentar dan gift sungguhan, isi username TikTok di panel host lalu klik **Sambung**.

## Live dari HP tanpa OBS, PC, atau stream key

Halaman web tidak bisa menyiarkan video ke TikTok. Yang dipakai adalah fitur **bagikan layar / Mobile gaming** di aplikasi TikTok, jadi HP menjadi kamera sekaligus sumber gambar game.

```text
VPS kecil + HTTPS  ──  server game (Node) + konektor langsung TikTok
        │
        ▼
HP: buka /overlay di browser, tekan "Layar penuh + suara"
HP: buka TikTok → LIVE → Mobile gaming / Bagikan layar → mulai live
        │
        ▼
TikTok menyiarkan layar HP → penonton melihat game dan ikut vote
```

Langkah singkat:

1. Jalankan server di tempat yang bisa diakses HP. Untuk tanpa PC, pakai VPS kecil dengan domain HTTPS (contoh di bawah). Tanpa HTTPS, browser HP tetap bisa membuka lewat IP, tetapi WebSocket aman hanya tersedia di HTTPS.
2. Di HP, buka `https://domainmu/` untuk mengisi username TikTok (cukup sekali, tersimpan di `data/settings.json`), lalu buka `https://domainmu/overlay`.
3. Tekan tombol **Layar penuh + suara**. Browser HP butuh satu sentuhan ini untuk mengizinkan audio; layar juga dijaga tetap menyala.
4. Buka aplikasi TikTok → **LIVE** → pilih **Mobile gaming** atau **Bagikan layar** (portrait) → mulai live → kembali ke browser game. Siaran menampilkan layar game.
5. Selesai live, tekan **Putus** di panel host bila perlu.

Hal yang perlu diketahui:

- Opsi **Mobile gaming / Bagikan layar** tidak tersedia di semua akun atau region; cek dulu di aplikasi TikTok.
- Di Android, izinkan perekaman layar dan jendela melayang. Di iPhone, pilih TikTok di panel siaran layar.
- Konektor langsung (`tiktok-live-connector`) tidak resmi dan bisa berubah atau kena batas laju. Username cukup diisi sekali; server menyambung ulang otomatis.
- Audio TTS diputar dari browser. Belum tentu ikut terekam saat bagikan layar; bila tidak terdengar, host bisa bicara langsung atau pakai speaker luar.
- Jika tidak punya VPS, server juga bisa dijalankan di HP Android lewat Termux (`pkg install nodejs`, lalu `pnpm install && pnpm start`), tetapi lebih rapuh dan tidak jalan di iPhone.

### Contoh HTTPS di VPS

Pakai Caddy sebagai reverse proxy (WebSocket otomatis didukung):

```text
domainmu.example.com {
    reverse_proxy 127.0.0.1:3939
}
```

Jalankan server dengan forever/PM2/systemd, lalu arahkan domain ke IP VPS. Server mendengar di `127.0.0.1:3939` secara default; biarkan di belakang Caddy. Bila Caddy di mesin yang sama, tidak perlu `allowLan`.

## Autopilot dan state di server

- Semua state game (situasi, kartu, vote, poin, sisa waktu, gift terpakai) disimpan di server dan dikirim lewat WebSocket.
- Overlay yang reload atau dibuka terlambat langsung memuat state terkini dari `init`, jadi ronde tidak hilang dan beberapa layar menampilkan hal yang sama.
- Panel host tidak wajib dibuka. Isinya hanya koneksi TikTok, status ronde, tombol **Match baru**, **Lewati fase**, **Buka overlay**, dan alat tes.
- Alat tes di panel host: **Tes 5 vote**, **Tes Rose**, **Tes Finger Heart**. Tes masuk lewat pipeline yang sama dengan penonton sungguhan dan hanya aktif di fase vote.
- Bila server mati lalu dinyalakan lagi, match dimulai dari awal.

## Mengganti konten

Semua konten ada di `themes/meme-battle/content/` dan langsung dipakai saat server dijalankan ulang.

### Situasi (`situations.json`)

Array objek `{ "id": "...", "text": "..." }`. Isi 20 atau lebih; situasi dipilih acak dan tidak mengulang situasi ronde sebelumnya.

### Kartu (`cards.json`)

Array objek:

```json
{ "id": "c01", "emoji": "🙈", "text": "Tutup mata, pura-pura nggak lihat", "color": "#f97316" }
```

- `id` unik dan tidak dipakai ulang untuk kartu berbeda.
- `emoji` bisa diganti gambar? Saat ini overlay menampilkan kartu sebagai teks emoji + teks di kartu kertas. Field `color` tetap ada di data untuk kompatibilitas, tetapi tidak dipakai overlay agar palet tetap tiga warna (kertas, tinta, aksen). Untuk mengganti emoji dengan gambar, ubah `overlay.js` di bagian `renderCards`.
- Sediakan minimal 4 kartu; disarankan jauh lebih banyak agar kombinasi tidak cepat berulang. Kartu diacak tiap ronde dan tidak mengulang kartu yang sedang tampil saat Rose mengganti kartu.

### Durasi dan gift (`game.json`)

```json
{
  "prepMs": 3000,
  "voteMs": 20000,
  "resultMs": 5000,
  "rankingMs": 12000,
  "rounds": 3,
  "cardsPerRound": 4,
  "extraCards": 1,
  "gifts": {
    "shuffle": { "names": ["rose", "mawar"], "ids": ["5655"], "label": "Rose" },
    "extraCard": { "names": ["finger heart", "fingerheart", "jari hati"], "ids": ["5487"], "label": "Finger Heart" }
  }
}
```

- Gift dikenali dari **id** atau **nama** (huruf kecil, spasi dirapikan). Untuk gift lain di TikTok Live, ganti `ids`/`names` sesuai gift yang diinginkan; `label` dipakai di banner dan suara.
- Kunci effect hanya `shuffle` (ganti kartu + ulang vote) dan `extraCard` (tambah kartu). Jumlah kartu tambahan diatur `extraCards`.
- `theme.json` juga mencantumkan aturan gift untuk kit (efek visual kecil); mengubah `game.json` sudah cukup untuk aturan game.

### Suara dan teks

- Suara hanya memakai voice Indonesia: `id-ID-GadisNeural` (default) dan `id-ID-ArdiNeural`, diatur di `theme.json` bagian `voice.voice`.
- TTS memakai layanan baca Microsoft Edge (butuh internet). Di Windows, bila `voice.fallback` diisi `"local"`, sistem memakai suara Indonesia bawaan Windows saat layanan gagal. Jika tidak ada suara `id-ID` terpasang, TTS lokal tidak berbunyi.
- Kalimat yang diucapkan game berasal dari `src/core/meme-battle.js`: pengumuman ronde, hasil, peringkat, dan gift. Ubah di sana bila perlu.

## Tampilan dan fullscreen

- Kanvas game 1080×1920 diskalakan memenuhi layar. Di HP portrait, layar terisi penuh; di desktop atau landscape, game tampil 9:16 di tengah dengan sisi gelap.
- Teks dan panel utama dijaga di dalam area aman dan tidak menutupi situasi/kartu.
- **Layar penuh + suara** meminta fullscreen, membuka izin audio, dan mengaktifkan wake lock (layar tetap menyala selama didukung browser).
- Di OBS atau browser desktop, audio biasanya tidak diblokir walau tombol belum ditekan.

## Konfigurasi

`config.json`:

```json
{
  "host": "127.0.0.1",
  "port": 3939,
  "theme": "meme-battle",
  "provider": "connector",
  "tiktokUsername": "",
  "autoConnect": true,
  "signApiKey": "",
  "allowLan": false
}
```

- `tiktokUsername` kosong = game tetap autopilot tetapi tidak menerima event TikTok. Diisi lewat panel host atau langsung di sini.
- `provider: "connector"` memakai konektor langsung. Bila koneksi langsung kena batas laju, isi `signApiKey` (key gratis Euler Stream) atau variabel lingkungan `EULER_API_KEY`; tanpa key pun tetap jalan.
- `allowLan: true` hanya untuk jaringan lokal tepercaya.

## Tes

```bash
pnpm test
```

- `test/meme-battle.test.js`: fase autopilot, vote (duplikat, nomor salah, di luar fase), pemenang/seri/tanpa suara, poin, peringkat, Rose (kartu baru, vote reset, timer baru, sekali per ronde, detik terakhir), Finger Heart (kartu ke-5, timer tidak reset), urutan Rose + Finger Heart, kustomisasi gift, dan isi file konten.
- `test/meme-battle-server.test.js`: server autopilot dijalankan, panel host `/`, redirect `/control/` → `/`, `/overlay` → theme, event vote/Rose/Finger Heart lewat pipeline, dan overlay baru yang memuat state dari server.
- `test/tts.test.js`: hanya suara `id-ID-*` yang diizinkan.

## Troubleshooting

| Masalah | Periksa |
|---|---|
| Panel host bilang "Belum tersambung" | Isi username TikTok (tanpa @), klik **Sambung**, lihat pesan di bagian Aktivitas. Pastikan akun sedang live. |
| Vote tidak masuk | Pastikan fase vote sedang berjalan (timer 20 dtk tampil), komentar hanya angka `1`–`5`, dan penonton belum vote di ronde itu. |
| Rose/Finger Heart tidak berefek | Hanya berlaku saat fase vote dan sekali per jenis per ronde. Nama/id gift harus cocok dengan `content/game.json`. |
| Suara tidak keluar di HP | Tekan **Layar penuh + suara** sekali; pastikan volume media HP naik dan server punya akses internet untuk TTS. |
| Layar terpotong di desktop | Game memang 9:16; gunakan layar portrait atau jendela sempit. |
| Kartu tampak kecil di layar pendek | Perkecil teks kartu di `content/cards.json` agar muat dalam 2–3 baris. |
| `403 Forbidden host` | Buka lewat `localhost`/`127.0.0.1`, atau isi `allowLan: true` untuk LAN, atau akses lewat domain HTTPS di belakang reverse proxy. |

## Kredit

Dibangun di atas [TikTok Live Kit](https://github.com/duycuf/tiktok-live-kit) (MIT). Situasi dan kartu placeholder dapat diganti bebas.
