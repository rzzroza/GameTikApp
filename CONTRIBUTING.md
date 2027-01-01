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
node --test test/bites-theme.test.js
```

## Sebelum membuka Pull Request

1. `pnpm test` lulus semua. Tes `test/bahasa.test.js` memeriksa komentar kode, dokumen, emoji, dan em dash sekaligus, jadi butir itu tidak perlu diperiksa manual lagi.
2. `node --check` pada file yang kamu ubah.
3. Tidak ada `data/`, `assets/raw/`, kunci, atau token yang ikut ter-commit.
4. Aset baru tercatat di `themes/<id>/CREDITS.md`.
5. Ukuran aset wajar: satu gambar di bawah 2 MB, satu audio di bawah 5 MB.

## Menambah tema

Ikuti langkah di `AGENTS.md` bagian "Making a theme". Ringkasnya:

1. Salin `themes/template` (2D) atau `themes/template-3d` (3D).
2. Beri nama kebab-case bahasa Inggris.
3. Isi `theme.json`, `index.html`, `theme.js`, dan `CREDITS.md`.
4. Tambahkan tes di `test/<id>-theme.test.js` yang memeriksa aset wajib dan aturan overlay.
5. Pastikan tema tidak mengubah `src/` atau `public/sdk/`.

## Menyentuh inti

Perubahan `src/` atau `public/sdk/` memengaruhi semua tema. Sertakan tes dan jelaskan dampaknya di deskripsi PR.

## Gaya kode

- ESM (`import`/`export`), tanpa titik koma di akhir baris yang tidak perlu tambahan.
- 2 spasi, LF, newline di akhir file.
- Komentar hanya untuk alasan yang tidak terbaca dari kode, satu baris.
- Kode (nama variabel, fungsi, berkas) berbahasa Inggris.

## Bahasa

Satu bahasa untuk semua yang dibaca manusia: **Indonesia**. Ini berlaku untuk komentar kode, judul tes, pesan commit, pesan pengguna, dan dokumentasi.

Istilah teknis yang tidak punya padanan wajar tetap apa adanya: `overlay`, `token`, `commit`, `build`, `fallback`, `WebSocket`, `render`, `cache`. Menerjemahkannya memaksa pembaca memetakan dua istilah untuk satu hal.

```js
// Benar: alasannya, bukan ulangannya.
// Batas 180, bukan 90 milik komentar: persona meminta 25 kata.
const MAX_REPLY_CHARS = 180;

// Salah: bahasa Inggris di tengah berkas Indonesia.
// The cap is 180 because the persona asks for 25 words.
```

Kalimat yang menyebut API boleh memakai istilah Inggris di dalamnya (`voice.delay` menunda ucapan), asal kerangkanya Indonesia.

## Commit

Format pesan: `<area>: <ringkasan>` misalnya `themes/bites: rapikan posisi kaki host`.

Area yang dipakai: `themes/<id>`, `src`, `public`, `mobile`, `tools`, `test`, `docs`, `ci`.
