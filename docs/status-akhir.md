# Status akhir: apa yang selesai dan apa yang tidak

Dokumen ini menjawab satu pertanyaan: **kalau hari ini live, apa yang bekerja dan apa yang belum.** Ditulis 2026-12-29 setelah semua pekerjaan di `docs/rencana-niszaaa.md` dan `docs/arsip-240-butir.md`.

## Yang sudah terbukti bekerja

Semua di bawah ini diuji, bukan diasumsikan.

| Bagian | Bukti |
|---|---|
| Server jalan | Node 20, 22, dan 24 semuanya hijau di CI |
| Koneksi TikTok LIVE | tersambung ke `maa_2102`, roomId 7724605054673554177 |
| Event mengalir | 934 chat, 105 gift, 60 like, 48 member dalam 60 detik |
| AI host membalas | 6 balasan dengan mood berubah (cemberut, malu, netral) |
| Host kedua bereaksi | 1 reaksi dengan suara laki-laki, bubble krem sendiri |
| Live sepi tidak hening | 3 prompt + 1 periodic dalam 200 detik tanpa event |
| Gift besar disela | terverifikasi lewat tes urutan |
| API key tidak bocor | file disk menyimpan asli, overlay menerima `********` |
| WebP tidak merusak | 8 file valid, alpha identik, 6.3 MB turun ke 944 KB |
| Kepala utuh | 8/8 rasio 0.05-0.10, bukan potongan |
| Path traversal tertahan | 5 percobaan (`../`, `%2e%2e`, `/tts/`, `/sdk/`) → 404/403 |
| Header keamanan | CSP, nosniff, no-referrer, X-Frame-Options |
| CSRF ditolak | POST tanpa `application/json` → 403 |
| Batas body | 10 KB ke endpoint baca-body → 413 |
| Kerentanan dependensi | 26 → **0** |
| Memori stabil | 97 MB di 3 pengukuran berurutan |

## Yang selesai hari ini

| Perubahan | PR |
|---|---|
| engines Node kembali ke 20 + matriks CI 20/22/24 | #21 |
| Pita letterbox tidak lagi terlihat seperti bingkai | #22 |
| Isi `periodic` dan `prompts` untuk live sepi | #23 |
| Host kedua sebagai reaktor | #24 |
| Hapus label Diam, sembunyikan potongan badan, samakan setting | #25 |
| Updater: umpan balik unduh, deteksi versi lebih baru | #15 |
| Capacitor 9 serentak dengan Node 24 dan iOS 16 | #16 |
| axios 1.23.0 menutup 25 alert | #18 |
| three 0.188, tiktok-live-connector 2.6 | #19 |
| Bug gift besar hilang ditimpa komentar kecil | #12 |
| Label bicara menimpa karakter, tombol menimpa label | #11 |

## Yang belum selesai, dan mengapa

### 1. Badan karakter terpotong (tidak bisa diperbaiki dari kode)

Aset sumbernya berhenti di pinggang: badan utuh sampai y=1030, lalu terputus dengan celah 167px di y=1080. Yang tersisa hanya potongan celana dan lengan.

Yang sudah dicoba dan **gagal**: menambah rok/tubuh palsu (hasilnya garis seperti tiang), memotong lebih tinggi (masih terlihat potongan).

Yang dipakai: karakter diturunkan ke `bottom: 0` sehingga potongan keluar layar.

**Perbaikan sejati** hanya bisa dengan gambar baru yang menggambar tubuh sampai paha. Itu butuh generator gambar atau artis.

### 2. 154 usulan dan 34 risiko di arsip

Itu daftar fitur dan peningkatan, bukan cacat. Tidak ada yang "belum selesai" karena memang belum diminta. Yang paling berdampak sudah dikerjakan.

### 3. APK belum dipasang di HP

Build terakhir dari `main` perlu dijalankan lewat Actions untuk mendapat APK yang memuat semua perubahan hari ini.

### 4. Uji live dengan host kedua di akun sendiri

Host kedua memberi suara laki-laki dan bubble baru. Itu sudah terbukti di browser, belum di layar HP saat live.

### 5. Satu hal yang tidak bisa saya lakukan

Token GitHub dan 2FA hanya bisa diubah pemilik akun. Saya tidak bisa memverifikasi keduanya dari sini.

## Saran ke depan

### Untuk live pertamamu

1. Buka aplikasi, sambung username sendiri, biarkan 10 menit tanpa menyentuh apa pun. Perhatikan: apakah prompt muncul saat sepi, apakah host kedua menyahut.
2. Kalau penonton mulai ramai (di atas 20), matikan host kedua di panel. Dua suara saat ramai terasa berisik.
3. Kalau komentar mulai banyak, naikkan `hostCommentEvery` ke 30 detik. Lebih baik sedikit tapi terasa diperhatikan.

### Untuk tema Niszaaa

1. Aset gambar baru adalah satu-satunya perbaikan besar yang tersisa. Kalau kamu punya versi dengan badan penuh, ganti `themes/niszaaa/assets/niszaaa-*.webp` lalu jalankan `pnpm assets:webp`.
2. Empat ekspresi tambahan (tertawa, tepuk, lambai, menunjuk) akan membuat host kedua terasa lebih hidup, tapi bukan keharusan.

### Untuk kode

1. `pnpm test` sekarang 190 detik karena serial. Kalau terlalu lambat, jalankan `node --test test/<berkas>.test.js` saat mengerjakan satu area.
2. Merge PR Dependabot baru setelah minggu depan, satu per satu, dengan CI sebagai gerbang.

## Ringkasan satu baris

Aplikasi ini sekarang bisa dipakai live: koneksi TikTok terbukti, AI membalas, host kedua menyahut, live sepi tidak hening, dan tidak ada kerentanan dependensi tersisa. Yang tersisa adalah gambar karakter yang badannya terpotong, dan itu butuh aset baru, bukan kode.
