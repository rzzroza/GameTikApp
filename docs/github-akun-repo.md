# Saran akun GitHub dan repo OpenStream

Diperiksa langsung: `git remote`, riwayat commit lokal, `.github/workflows/`, dan API publik `api.github.com/repos/rzzroza/OpenStream` pada 2026-12-28.
Tidak ada perubahan pada repo. Semua butir di bawah adalah saran.

## 0. Kondisi repo saat ini (fakta)

| Hal | Nilai |
|---|---|
| Repo | `rzzroza/OpenStream`, publik, MIT |
| Default branch | `main` |
| Branch kerja | `meme-battle-foundation`, **10 commit di depan `main`, 0 di belakang** |
| Commit terakhir di `main` | `b613b3c ganti nama proyek ke GameTikApp` |
| Commit terakhir di branch kerja | `f949d66 themes/niszaaa: lengkapi bagian atas kepala` |
| Tag | `v1.0.0`, `v1.0.1`, `v2.0.0-build.4` |
| Disk | 3.786 KB |
| Bintang / fork / issue | 1 / 0 / 0 |
| Discussions / Wiki | mati / mati |
| Topics | 8 topik sudah terisi |
| Homepage | kosong |

## 1. Masalah paling mendasar: pekerjaan tidak ada di `main`

`main` masih di commit yang menamai proyek **GameTikApp**, sementara semua kerja (tema Niszaaa, AI host, perbaikan audit, aset) hanya ada di `meme-battle-foundation`.

Akibat nyata:
- Halaman repo publik menampilkan kode lama.
- Badge CI dan rilis menunjuk keadaan yang bukan versi terbaru.
- Siapa pun yang `git clone` mendapat versi tanpa Niszaaa.
- Rilis APK dibuat dari `main` (`mobile.yml` hanya jalan pada push ke `main`), jadi **APK terbaru tidak memuat tema Niszaaa**.

Urutan yang benar:
1. Pastikan tes lulus di branch kerja.
2. Buka Pull Request `meme-battle-foundation` → `main` (walau hanya kamu sendiri yang me-review, PR memberi riwayat dan kesempatan CI jalan).
3. Merge dengan merge commit, bukan squash, kalau ingin riwayat per tugas tetap terbaca.
4. Hapus branch setelah merge atau biarkan sebagai arsip.
5. Setelah merge, jalankan `mobile.yml` lewat `workflow_dispatch` untuk membuat APK yang benar.

Kalau tidak ingin merge sekarang: minimal ubah default branch ke `meme-battle-foundation` supaya clone dan rilis mengambil kode yang benar. Tapi ini menutupi masalah, bukan menyelesaikannya.

## 2. Nomor versi tidak konsisten

`package.json` = `2.0.0`, `CHANGELOG.md` = `2.0.0 (2026-12-27)`, tetapi tag terakhir `v2.0.0-build.4` dan workflow membuat `2.0.0-build.${run_number}`.

Saran:
1. Tetapkan satu aturan: `v<major>.<minor>.<patch>` untuk rilis, dan `build.N` hanya nomor urut build di dalam rilis itu.
2. Tag rilis sebaiknya dibuat oleh workflow (`gh release create`), bukan manual, supaya nomor build dan tag tidak pernah berbeda.
3. Tambahkan bagian `[Unreleased]` di `CHANGELOG.md` dan pindahkan isinya saat rilis.

## 3. Riwayat commit memuat email pihak lain

`git log --format='%ae'` menunjukkan dua alamat:
- `rzahhonly3@gmail.com` (milikmu)
- `work@duycuf.vn` (bukan milikmu)

Perlu dicek: apakah commit dengan email itu memang hasil kerjamu sendiri (mis. dari template atau mesin lain), atau commit orang lain yang ikut terbawa. Kalau bukan, itu masalah atribusi dan sebaiknya diperbaiki sekarang, sebelum repo makin ramai.

Kalau ternyata email itu tidak sengaja dipakai (mis. setelan git di komputer lain), perbaiki dengan `git config user.email` di mesin tersebut dan, kalau perlu, tulis ulang riwayat sebelum repo punya banyak fork.

## 4. Pengaturan repo yang belum ada

| Yang belum ada | Kenapa penting |
|---|---|
| Branch protection untuk `main` | Mencegah push langsung yang melewati CI |
| Required status check `CI / test` | PR tidak bisa di-merge saat tes merah |
| Dependabot (npm + GitHub Actions) | Ketergantungan usang terdeteksi otomatis |
| Secret scanning + push protection | Mencegah token/keystore ter-commit |
| `SECURITY.md` | Jalur lapor celah tanpa membuka issue publik |
| `CONTRIBUTING.md` | Cara menjalankan, menambah tema, aturan aset |
| Template issue (bug, usulan tema) | Laporan tidak kosong-kosong |
| Template PR dengan checklist | Tes, tanpa emoji, ukuran aset, kredit |
| `CODEOWNERS` | Menentukan pemilik `src/`, `themes/`, `mobile/` |
| Environment `release` + reviewer | Kunci keystore dan secret rilis |
| Discussions | Tempat ide tema baru tanpa menumpuk issue |
| Homepage repo | Arahkan ke README atau halaman demo |

## 5. Workflow

1. `ci.yml` berjalan pada **setiap** push ke semua branch. Tambahkan `branches: [main]` untuk push dan biarkan `pull_request` menangani branch lain. Ini menghemat menit CI.
2. `mobile.yml` hanya pada push ke `main` dan `workflow_dispatch`. Artinya branch kerja tidak pernah diuji build APK-nya sampai merge. Tambahkan `pull_request` dengan `paths` yang sama untuk build uji tanpa rilis.
3. Semua `actions/*@v4` masih tag, bukan commit SHA. Untuk repo publik yang membuat APK bertanda tangan, pin ke SHA.
4. Job rilis butuh `permissions: contents: write`; job tes cukup `contents: read`. Sekarang izin ditulis di level workflow.
5. Tambahkan `concurrency` di `ci.yml` (sekarang hanya di `mobile.yml`).
6. Tambahkan langkah `if: failure()` untuk mengunggah log tes.
7. Tambahkan verifikasi bahwa APK berisi `mobile/www/nodejs/src/server.js` sebelum rilis.
8. Tambahkan `.sha256` untuk setiap APK di rilis.

## 6. Keamanan akun (bukan repo)

Ini bagian yang paling mendesak.

1. **Cabut token GitHub yang pernah muncul di chat.** Buat yang baru hanya bila perlu.
2. Gunakan **fine-grained PAT** dengan cakupan terbatas (repo ini saja, izin `contents: read/write`), bukan classic token dengan semua cakupan.
3. Aktifkan **2FA** di akun `rzzroza`. Repo publik dengan workflow rilis adalah target yang wajar.
4. Aktifkan **secret scanning** dan **push protection** di repo.
5. Simpan keystore Android hanya di GitHub Secrets dan simpan salinannya di tempat aman di luar repo. Kalau hilang, update APK tidak mungkin lagi.
6. Jangan pernah menempelkan token di issue, PR, atau chat. Kalau sudah, anggap bocor dan cabut.
7. Periksa "Authorized OAuth Apps" dan "Sessions" di setelan akun, cabut yang tidak dikenal.
8. Pertimbangkan SSH key atau GitHub CLI untuk push, bukan PAT di URL remote (cek `git remote -v`: sekarang masih `https://`).

## 7. Kebersihan repo

1. `docs/superpowers/` tidak masuk `.gitignore` (yang diabaikan hanya `.superpowers/`), jadi sekarang muncul sebagai untracked. Putuskan: commit ke `docs/arsip/`, atau tambahkan `docs/superpowers/` ke `.gitignore`.
2. `docs/` sekarang berisi 3 dokumen rencana (140 masukan, 240 fitur, saran GitHub). Commit atau hapus, jangan dibiarkan untracked berbulan-bulan.
3. `CLAUDE.md` dan `GEMINI.md` hanya menunjuk ke `AGENTS.md`. Itu wajar, tapi pastikan isinya tidak menyimpang.
4. Tambahkan `CHANGELOG` bagian `2.1.0` yang mencantumkan tema Niszaaa, karena itu perubahan besar bagi pengguna.
5. Ukuran repo 3,7 MB masih sehat. Kalau tema bertambah banyak dan tiap tema membawa 5-8 MB aset, pertimbangkan Git LFS atau menyimpan aset di rilis.
6. Tambahkan `.editorconfig` (LF, 2 spasi, final newline) supaya kontribusi tidak menghasilkan diff besar.
7. Tambahkan `LICENSE` terpisah untuk aset gambar tema. MIT di root hanya mencakup kode.
8. Tulis di README bahwa aset gambar Niszaaa berasal dari referensi pengguna dan status lisensinya, supaya jelas bagi siapa pun yang memakai repo ini.

## 8. README dan halaman repo

1. Badge sudah bagus (CI, mobile, rilis, Node, lisensi).
2. Tambahkan satu tangkapan layar overlay di bagian atas. Repo game tanpa gambar sulit dinilai.
3. Tambahkan bagian "Status" singkat: versi, platform yang didukung, dan apa yang belum ada.
4. Isi kolom **Homepage** di repo (boleh menunjuk README bagian demo).
5. Tambahkan bagian "Keamanan dan privasi": komentar penonton dikirim ke DeepSeek saat AI aktif.
6. Tambahkan bagian "Lisensi aset" yang memisahkan kode (MIT) dan gambar (statusnya apa).

## 9. Urutan kerja yang disarankan

1. Cabut token GitHub yang bocor, aktifkan 2FA. (10 menit)
2. Commit atau hapus `docs/`. (5 menit)
3. Buka PR branch kerja → `main`, tunggu CI hijau, merge. (30 menit)
4. Jalankan `mobile.yml` manual untuk APK yang benar. (10 menit)
5. Aktifkan branch protection + required check + Dependabot + secret scanning. (15 menit)
6. Tambahkan `SECURITY.md`, `CONTRIBUTING.md`, template issue/PR. (1 jam)
7. Rapikan versi dan tag, tambahkan entri CHANGELOG 2.1.0. (30 menit)
8. Cek dan perbaiki atribusi email `work@duycuf.vn`. (tergantung temuan)

## 10. Yang belum bisa saya periksa

- Branch protection, secret scanning, dan 2FA tidak bisa dibaca lewat API publik tanpa token. Semua itu harus kamu cek di halaman Settings.
- Apakah token yang bocor sudah benar-benar dicabut.
- Apakah commit `work@duycuf.vn` memang milikmu.
