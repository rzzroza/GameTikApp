# GitHub: saran perbaikan area repo

Dibaca dari `.github/workflows/`, `package.json`, dan struktur repo. Belum ada yang diubah.

## 1. CI dan rilis

1. `ci.yml` hanya menjalankan `pnpm test`. Tambah `node --check` untuk setiap file `src/`, `tools/`, `themes/*/overlay.js` sebelum tes.
2. Tambah job `lint-docs` ringan: cek `README.md` dan `CREDITS.md` tidak memuat emoji atau em dash (aturan repo).
3. Cache Playwright/browser bila nanti ada tes overlay di DOM.
4. Pisahkan job `test` (cepat, tiap PR) dan `soak` (malam, `test/soak.test.js`).
5. Tambah matriks Node 20 dan 22 agar `engines: >=20` benar-benar diuji.
6. `mobile.yml` jalan pada `push` ke `main` saja; tambahkan `workflow_dispatch` dengan input versi manual.
7. Tambah `concurrency` untuk `ci.yml` juga, agar push beruntun tidak menumpuk.
8. Tambah langkah `pnpm audit --prod` (informasi, tidak memblokir).
9. Simpan artifact log tes saat gagal (`actions/upload-artifact` dengan `if: failure()`).
10. Tambah job yang memverifikasi APK berisi `mobile/www/nodejs/src/server.js`.
11. Tambah verifikasi checksum APK di rilis (`.sha256` per aset).
12. Gunakan `softprops/action-gh-release` atau `gh release` dengan catatan rilis otomatis dari commit.

## 2. Keamanan repo

13. Aktifkan Dependabot untuk `npm` dan `github-actions`.
14. Aktifkan secret scanning + push protection.
15. Ganti semua `actions/*@v4` ke commit SHA untuk rantai pasok.
16. Batasi `permissions:` per job (`contents: read` untuk tes, `contents: write` hanya rilis).
17. Tambah `SECURITY.md` berisi cara melaporkan celah dan cakupan versi.
18. Tambah `CODEOWNERS` untuk `src/`, `themes/`, `mobile/`.
19. Rotasi token/keystore: pastikan `ANDROID_KEYSTORE_BASE64` hanya di Environment `release`.
20. Tambah environment protection (reviewer) untuk job rilis.

## 3. Alur kontribusi

21. `CONTRIBUTING.md` belum ada; isi: cara menjalankan, cara menambah tema, aturan aset, cara menulis tes.
22. Template issue: bug, usulan tema, usulan fitur.
23. Template PR dengan checklist (tes lulus, tanpa emoji, aset <2MB, kredit aset).
24. Label: `tema`, `mobile`, `ai`, `aset`, `keamanan`.
25. Milestone per versi (2.1, 2.2) agar rencana di `docs/` punya tempat.
26. Diskusi tema baru via Discussions, bukan issue, agar tidak menumpuk.
27. `README` bagian "Tes" sebaiknya menyebut perintah per area.

## 4. Repo hygiene

28. `.gitignore` perlu mencakup `docs/superpowers/` bila dokumen itu tidak untuk publik, atau pindahkan ke `docs/arsip/`.
29. `data/`, `assets/raw/`, `mobile/www/nodejs`, `.codegraph/` sudah diabaikan; tambahkan `*.keystore`, `*.jks`.
30. Tambah `.editorconfig` (LF, 2 spasi, final newline).
31. Tambah `LICENSE` untuk aset gambar tema (sekarang hanya lisensi kode MIT).
32. Tambah `CHANGELOG.md` dengan format Keep a Changelog.
33. Tag rilis memakai `v2.0.0-build.N`; dokumentasikan cara nomor build dipakai updater.
34. Sertakan contoh `config.json` tanpa nilai rahasia di `docs/`.
35. Arsipkan plan lama di `docs/superpowers/` ke `docs/arsip/` agar `docs/` bersih.
36. Pertimbangkan `pnpm.overrides` untuk mengunci versi transitif yang rentan.
37. Tambah badge status CI dan rilis di README.
38. Pastikan ukuran repo tidak membengkak karena PNG aset (~5.8MB untuk satu tema); gunakan Git LFS bila tema bertambah banyak.
