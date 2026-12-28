# Rencana: Niszaaa + audit seluruh aspek (140 masukan) + 240 fitur wajib

Sumber: review 140 butir (Desain, UI/UX, Full-Stack, Mobile, Aksesibilitas, Keamanan) dan 240 usulan fitur.
Status: rencana saja. Belum ada kode yang diubah oleh dokumen ini.

## 0. Urutan kerja yang disarankan

1. **Blokir rilis (P0)**: butir keamanan 130, 131, 132, 135, 136, 137, 139 dan aksesibilitas 116, 120, 121.
2. **Stabilkan live (P1)**: 4, 12, 14, 41, 61-69 (78, 79 sudah selesai).
3. **Rapikan mobile (P1)**: 91, 92, 95, 93, 94.
4. **Polesan (P2)**: sisanya, dikerjakan per area saat menyentuh file terkait.

## 1. Desain & Kreatif (1-30)

1. Skala bahu 8 PNG beda-beda walau kanvas 864x1279 → karakter "berdenyut" saat ganti ekspresi (`themes/niszaaa/assets/`). Tinggi.
2. Puncak rambut hasil `fix-head.py` lebih halus dari aslinya; simpan sumber mentah di `assets/raw/` (gitignored). Sedang.
3. Belum ada ekspresi tertawa, tepuk tangan, melambai, menunjuk (`src/core/ai-host.js` FALLBACK). Sedang.
4. `kelas.jpg` dari lanskap 1352x736 yang di-crop → jendela kiri hilang; butuh portrait asli. Tinggi.
5. Belum ada variasi latar pagi/sore/malam. Rendah.
6. Bayangan karakter `rgba(70,44,24,.28)` (`overlay.css:19`) terlalu cokelat. Sedang.
7. Tepi alpha berbulu dari JPEG; erode 1px setelah floodfill. Rendah.
8. Token warna hanya `--paper/--ink/--accent` (`overlay.css:1-9`); tambah `--board`, `--sun`. Sedang.
9. Font sudah `display=swap` (`index.html:17`) — benar, tidak diubah.
10. `.bubble` 32px, `.comment` 24px (`overlay.css:29,33`); di viewport 540 efektif ~16px. Sedang.
11. `--accent` belum berubah per mood; `[data-mood]` bisa menggerakkan aksen. Sedang.
12. Karakter hanya `breathe` (`overlay.css:22-23`); belum ada kedip mata. Tinggi.
13. Animasi hanya `pop` untuk `kaget` (`overlay.css:26`); `bangga`/`mikir` tanpa gerak khas. Sedang.
14. `.bubble` tanpa `max-height`; balasan 25 kata bisa menutup wajah. Tinggi.
15. `.bubble` (top 270) dan `.comment` (top 380) bisa bertumpuk. Sedang.
16. Label hanya Diam/Berbicara; belum ada "Mendengar". Rendah.
17. `.bars aria-hidden` benar; `aria-live` wadah bermasalah (lihat 116). Tinggi.
18. Belum ada `themes/niszaaa/DESIGN.md`. Sedang.
19. Kartu tema `/games` belum punya thumbnail khusus (`public/app.html:84`). Sedang.
20. Thumbnail sebaiknya potret 3:4, bukan logo. Sedang.
21. Balasan AI tidak konsisten tanda baca → intonasi TTS datar (`ai-host.js:157`). Sedang.
22. VoiceFX tanpa preset bernama. Rendah.
23. Belum ada musik latar; `theme.json` `sounds: {}`. Sedang.
24. `CREDITS.md` belum mencatat lisensi komersial gambar referensi. Tinggi.
25. Belum ada lembar kontak aset untuk review cepat. Rendah.
26. `--paper #f3e4cf` di atas latar krem → kontras rendah, border navy menyelamatkan. Sedang.
27. `.thinking white-space: nowrap` (`overlay.css:35`) bisa meluber dengan nama panjang. Sedang.
28. `showComment` memotong 120 karakter tanpa elipsis (`overlay.js:70`). Rendah.
29. `startBtn` 28px di kanvas 1080 → kecil saat ditonton di HP. Sedang.
30. Belum ada SFX khusus tema (`overlay.js:85`). Rendah.

## 2. UI/UX Designer (31-60)

31. Tab panel host `aria-pressed` tanpa `aria-controls` (`host.html:45-47`). Sedang.
32. Tab tanpa navigasi panah, fokus tidak pindah (`host.html:121-127`). Sedang.
33. Status AI hanya teks (`host.html:55`). Sedang.
34. `aiKeyInput` tanpa toggle tampil/sembunyi (`host.html:77`). Sedang.
35. Simpan setelan tanpa konfirmasi visual (`host.html:245`). Sedang.
36. `aiTest` mengirim walau input kosong (`host.html:248`). Rendah.
37. `aiCooldownInput` angka bebas, padahal setelan lain slider (`host.html:90`). Sedang.
38. Tab Aktivitas tanpa filter (`host.html:105-110`). Rendah.
39. Feed/log dibatasi 30 baris, hilang saat reload (`host.html:134,212`). Sedang.
40. Tombol "Buka overlay" ganda (`host.html:40,94`). Rendah.
41. `/live` tanpa tahap gagal eksplisit + coba lagi (`public/app.html:98`). Tinggi.
42. First-run tidak menyimpan progres (`app.html:69`, `app.js:88`). Sedang.
43. `/games` tidak menjelaskan kapan memilih tiap tema. Sedang.
44. `/panel` dan panel host tema tumpang tindih tanpa tautan silang. Sedang.
45. `/settings` slider tanpa angka + satuan. Sedang.
46. Form setelan tanpa ringkasan error. Sedang.
47. Belum ada indikator offline global. Sedang.
48. `?safe` hanya untuk developer. Rendah.
49. Embed panel postMessage tanpa fallback (`host.html:255-265`). Rendah.
50. Istilah campur "feed/log/AI" vs "umpan/aktivitas". Rendah.
51. Empty state feed tidak mengajari tindakan. Rendah.
52. Tidak ada konfirmasi sebelum mengganti API key tersimpan. Sedang.
53. Versi aplikasi/tema tidak tampil di panel host. Rendah.
54. Fokus tidak diarahkan ke tab Kontrol saat AI belum siap. Sedang.
55. `host.html:5` viewport tanpa `viewport-fit=cover`. Tinggi.
56. Statistik berubah tanpa pengumuman (`host.html:59-60`). Sedang.
57. Jeda 3 detik tanpa hitung mundur. Rendah.
58. Error AI ditampilkan mentah (`host.html:190`). Sedang.
59. Tidak ada cara membersihkan feed/aktivitas. Rendah.
60. Belum ada panduan "cara live dengan Niszaaa" di `/help`. Sedang.

## 3. Full-Stack Web Developer (61-90)

61. CSP `connect-src` tanpa `api.deepseek.com` (`src/server.js:384`). Sedang.
62. Belum ada `Referrer-Policy` + `nosniff` (`server.js:392-394`). Tinggi.
63. Tanpa batas ukuran body JSON. Tinggi.
64. `aiTest` tanpa rate limit (`server.js:730`). Tinggi.
65. `aiBaseUrl` tidak divalidasi sebelum `fetch` (`ai-host.js:142`). Tinggi.
66. `aiModel` tanpa pola aman (`ai-host.js:148`). Sedang.
67. `parseContent` tanpa tes JSON bersarang/rusak (`ai-host.js:57-72`). Sedang.
68. Antrean `push()` belum punya tes langsung. Tinggi.
69. Belum ada tes "key tidak pernah muncul di WS". Tinggi.
70. `history` AI tidak dibersihkan saat ganti tema (`server.js:438`). Sedang.
71. `lastError` tanpa timestamp. Rendah.
72. `/api/diagnostics` berat untuk polling HP. Sedang.
73. `/api/theme-files` perlu cek batas direktori (`server.js:535`). Tinggi.
74. `sw.js:5` mengecualikan `/themes/` tanpa komentar alasan. Rendah.
75. Versi cache SW manual (`v3`). Rendah.
76. Tanpa `unhandledRejection` handler di server. Sedang.
77. Skema pesan WS tidak terdokumentasi. Sedang.
78. ~~Aset karakter ~700KB x8 (~5.8MB).~~ Selesai: dikonversi ke WebP, 6.3 MB jadi 944 KB. Tinggi.
79. ~~Bisa turun drastis dengan WebP/AVIF.~~ Selesai dengan WebP quality 82; tepi alpha diverifikasi identik. Sedang.
80. `aiHost.clear()` tidak dipanggil saat live disconnect. Sedang.
81. Sisa `console.log` debug. Rendah.
82. `themeSettings` tanpa migrasi field baru (`src/themes.js`). Sedang.
83. `aiCooldownMs` dari WS tidak divalidasi di server. Sedang.
84. `/api/export.csv` tanpa batas rentang. Rendah.
85. AbortController global saat shutdown belum ada. Rendah.
86. `soak.test.js` tidak mencakup alur AI. Sedang.
87. Belum ada tes DOM nyata untuk overlay. Sedang.
88. Fallback lokal tidak memakai `moodHint` gift (`ai-host.js:171`). Rendah.
89. ~~Belum ada skrip optimasi aset.~~ Selesai: `tools/optimize-assets.sh` dan `pnpm assets:webp`. Sedang.
90. `package.json` tanpa script lint/`node --check`. Sedang.

## 4. Mobile App Developer (91-115)

91. `allowBackup="true"` (`AndroidManifest.xml:5`). Tinggi.
92. `usesCleartextTraffic="true"` global (manifest:6). Tinggi.
93. Notifikasi FGS tanpa aksi "Hentikan" (`OpenStreamService.java:38-46`). Sedang.
94. `START_STICKY` tanpa backoff (`OpenStreamService.java:50`). Sedang.
95. `POST_NOTIFICATIONS` belum diminta runtime (Android 13+). Tinggi.
96. FGS `dataSync` dibatasi Android 15; catat `specialUse`. Sedang.
97. Launcher belum menjelaskan lokal vs eksternal. Sedang.
98. Tanpa tombol salin alamat server. Rendah.
99. Fallback tanpa indikator. Sedang.
100. Pesan gagal start mentah (`mobile/runtime/index.cjs:47-53`). Sedang.
101. `process.exit(1)` tanpa flush log. Rendah.
102. Tanpa deep link. Rendah.
103. Update APK tanpa hash (`.github/workflows/mobile.yml`). Sedang.
104. Banner update tanpa ukuran unduhan. Rendah.
105. iOS tanpa jalur update/TestFlight. Sedang.
106. Versi build tak tampil di Setelan. Rendah.
107. Cache aset overlay WebView belum diatur. Sedang.
108. Wake lock layar mati lama belum diuji. Sedang.
109. `onTrimMemory` belum melepas cache mood. Rendah.
110. Tanpa jalur tutup port eksplisit. Sedang.
111. CI tidak memverifikasi isi APK. Sedang.
112. `ci.yml` tanpa `node --check`. Sedang.
113. Log crash tak bisa dibagikan tanpa token. Rendah.
114. Pesan non-loopback tak menjelaskan cara aktif. Sedang.
115. Panduan optimasi baterai per vendor belum ada. Sedang.

## 5. Aksesibilitas (116-128)

116. `.talk aria-live` diganti tiap frame (`index.html:36`, `overlay.js:113`). Tinggi (4.1.3).
117. Statistik tanpa pengumuman (`host.html:59-60`). Sedang.
118. Tab tanpa `aria-controls`/`tablist`. Sedang.
119. Fokus tidak pindah setelah ganti tab. Sedang.
120. `host.html:5` tanpa `viewport-fit=cover`. Tinggi.
121. `--ink-muted` di `#0F0F10` ~4.4:1 (`app.css:8`). Tinggi (1.4.3).
122. `saveAi`/`aiTest` tanpa `aria-describedby`. Sedang.
123. `#aiError` tanpa `role="alert"`. Sedang.
124. `.bars aria-hidden` benar. Tidak ada temuan.
125. Reduced-motion mematikan transisi mood. Sedang.
126. Zoom 200% panel host belum diuji. Sedang.
127. Password input tanpa `spellcheck`/`autocapitalize`. Rendah.
128. Tanpa "Skip to content". Rendah.

## 6. Keamanan & Privasi (129-140)

129. Key lewat WS (benar); tambahkan tes regresi. Tinggi.
130. `aiBaseUrl` → SSRF (`ai-host.js:142`). Tinggi.
131. `/api/theme-files` path check (`server.js:535`). Tinggi.
132. Rate limit `aiTest` (`server.js:730`). Tinggi.
133. Tunnel publik wajib token + peringatan (`src/remote.js`). Tinggi.
134. Log komentar tanpa retensi/tombol bersihkan. Sedang.
135. Komentar dikirim ke DeepSeek; catat di `/privacy`. Tinggi.
136. `Referrer-Policy`/`nosniff` belum ada. Tinggi.
137. Tanpa batas body JSON. Tinggi.
138. Token kontrol tak bisa dirotasi. Sedang.
139. `allowBackup` + key di perangkat. Tinggi.
140. Audit `app.js` agar key tidak di `localStorage`; jadikan tes. Sedang.

## 7. Status verifikasi

- Butir 121: kontras dihitung dari nilai token, bukan piksel ter-render.
- Butir 126, 103, 107, 108: belum diuji di perangkat nyata.
- Butir 61, 65, 73, 130: perlu dibaca ulang saat implementasi.
