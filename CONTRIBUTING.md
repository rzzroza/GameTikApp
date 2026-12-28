# Berkontribusi

Terima kasih. Baca `AGENTS.md` dulu: dokumen itu memuat aturan tema, overlay, dan bahasa yang wajib dipatuhi.

## Menjalankan

```bash
pnpm install
pnpm start      # http://localhost:3939
pnpm preview    # autopilot tanpa TikTok
pnpm test       # semua tes
```

Satu tes saja:

```bash
node --test test/niszaaa-theme.test.js
```

## Sebelum membuka Pull Request

1. `pnpm test` lulus semua.
2. `node --check` pada file yang kamu ubah.
3. Tidak ada emoji dan tidak ada em dash (`—`) di teks tema atau UI.
4. Tidak ada `data/`, `assets/raw/`, kunci, atau token yang ikut ter-commit.
5. Aset baru tercatat di `themes/<id>/CREDITS.md`.
6. Ukuran aset wajar: satu gambar di bawah 2 MB, satu audio di bawah 5 MB.

## Menambah tema

Ikuti langkah di `AGENTS.md` bagian "Making a theme". Ringkasnya:

1. Salin `themes/template` (2D) atau `themes/template-3d` (3D).
2. Beri nama kebab-case bahasa Inggris.
3. Isi `theme.json`, `index.html`, `overlay.css`, `overlay.js`, `host.html`, `CREDITS.md`.
4. Tambahkan tes di `test/<id>-theme.test.js` yang memeriksa aset wajib dan aturan overlay.
5. Pastikan tema tidak mengubah `src/` atau `public/sdk/`.

## Menyentuh inti

Perubahan `src/` atau `public/sdk/` memengaruhi semua tema. Sertakan tes dan jelaskan dampaknya di deskripsi PR.

## Gaya kode

- ESM (`import`/`export`), tanpa titik koma di akhir baris yang tidak perlu tambahan.
- 2 spasi, LF, newline di akhir file.
- Komentar hanya untuk alasan yang tidak terbaca dari kode, satu baris.
- Nama variabel dan pesan pengguna dalam bahasa Indonesia untuk UI, bahasa Inggris untuk kode.

## Commit

Format pesan: `<area>: <ringkasan>` misalnya `themes/niszaaa: lengkapi bagian atas kepala`.

Area yang dipakai: `themes/<id>`, `src`, `public`, `mobile`, `tools`, `test`, `docs`, `ci`.
