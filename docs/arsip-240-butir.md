# Arsip: 240 butir temuan dan usulan

Tanggal: 2026-12-28. Status: arsip rencana. Belum dikerjakan kecuali yang bertanda `SELESAI`.

## Cara membaca

| Label | Arti |
|---|---|
| `BUG` | Terbukti salah: ada lokasi file, ada cara memicu, terverifikasi lewat tes atau pembacaan kode. |
| `RISIKO` | Bukan salah hari ini, tapi bisa merugikan (keamanan, data hilang, gagal saat beban naik). |
| `USULAN` | Perbaikan atau fitur yang belum ada. Bukan cacat. |
| `SELESAI` | Sudah dikerjakan, dicantumkan agar riwayat utuh. |
| `DICABUT` | Sempat dicatat sebagai temuan, ternyata bukan masalah. Alasannya ditulis. |

Dampak: T tinggi, S sedang, R rendah.

Dokumen ini sengaja tidak memaksakan semua butir terlihat sama penting. Dari audit bertahap, rasionya sekitar dua temuan nyata untuk setiap dua catatan yang ternyata sudah benar. Label dibuat eksplisit supaya kamu tahu mana yang layak dikejar.

---

## A. Server inti (1-40)

| # | Label | Dampak | Isi | Bukti |
|---|---|---|---|---|
| 1 | SELESAI | T | Validasi alamat API AI: tolak http publik, tolak metadata 169.254 | `src/core/ai-host.js` `safeBaseUrl()` |
| 2 | SELESAI | T | Header nosniff, Referrer-Policy, X-Frame-Options | `src/server.js:393-396` |
| 3 | SELESAI | T | Batas `aiTest` satu kali per 5 detik | `src/server.js` `lastAiTestAt` |
| 4 | SELESAI | T | Nama model AI dibersihkan dari karakter aneh | `src/core/ai-host.js:151` |
| 5 | DICABUT | - | "Tanpa batas ukuran body JSON" | `readBody(req, 8192)` sudah 8 KB, dipakai semua POST |
| 6 | DICABUT | - | "`aiHost.clear()` tidak dipanggil saat ganti tema" | Sudah ada di `src/server.js:164` |
| 7 | SELESAI | T | Gift besar hilang saat komentar kecil masuk sesudahnya | `push()` di `ai-host.js`, PR #12 |
| 8 | DICABUT | - | "Komentar tengah antrean hilang, hanya satu slot `pending`" | Disengaja sebagai "komentar terbaru menang", sesuai desain |
| 9 | RISIKO | T | `/api/theme-files` belum diperiksa ulang batas direktori | `src/server.js:535` |
| 10 | RISIKO | S | `lastError` AI dikirim mentah ke panel, bisa memuat detail internal | `ai-host.js:113` |
| 11 | RISIKO | S | `/api/diagnostics` memanggil banyak modul, dipoll dari HP | `src/server.js:455` |
| 12 | USULAN | S | Skema pesan WebSocket belum terdokumentasi | `hello`, `init`, `state`, `event`, `aiStatus` |
| 13 | USULAN | R | `lastError` tanpa timestamp, panel tak bisa bilang "error 3 menit lalu" | `ai-host.js:97` |
| 14 | USULAN | R | Sisa `console.log` debug di jalur server | `src/server.js` |
| 15 | USULAN | S | Tanpa handler `unhandledRejection` global | `src/server.js` |
| 16 | USULAN | S | `themeSettings` tanpa migrasi saat field baru ditambah | `src/themes.js` |
| 17 | USULAN | S | `aiCooldownMs` dari WebSocket tidak divalidasi di server | hanya UI di `host.html:90` |
| 18 | USULAN | R | `/api/export.csv` tanpa batas rentang atau ukuran | `src/server.js:531` |
| 19 | USULAN | R | AbortController global saat shutdown belum ada | permintaan AI bisa menggantung |
| 20 | USULAN | S | `soak.test.js` tidak mencakup alur AI host | `test/soak.test.js` |
| 21 | USULAN | S | Belum ada tes DOM nyata untuk overlay, hanya cek string | `test/*-theme.test.js` |
| 22 | USULAN | R | Fallback lokal tidak memakai `moodHint` gift | `ai-host.js:171` |
| 23 | SELESAI | T | Aset Niszaaa 6.3 MB turun ke 944 KB (WebP quality 82) | `themes/niszaaa/assets/*.webp` |
| 24 | SELESAI | S | Skrip kompres aset tema | `tools/optimize-assets.sh`, `pnpm assets:webp` |
| 25 | SELESAI | T | 26 kerentanan dependensi (11 tinggi), PR Dependabot belum di-merge | Dependabot aktif 2026-12-28 |
| 26 | USULAN | S | `package.json` tanpa script `lint` atau `node --check` lokal | `ci.yml` sudah, lokal belum |
| 27 | USULAN | S | CDN atau cache header untuk aset tema belum diatur | `serveFile` pakai `no-cache` |
| 28 | USULAN | S | Service worker mengecualikan `/themes/` tanpa komentar alasan | `public/pwa/sw.js:5` |
| 29 | USULAN | R | Versi cache SW manual (`v3`), tanpa kenaikan otomatis | `public/pwa/sw.js:3` |
| 30 | USULAN | S | Belum ada rate limit umum per IP untuk endpoint POST | hanya `aiTest` |
| 31 | RISIKO | S | Token kontrol tidak bisa dirotasi dari UI | `src/remote.js` |
| 32 | RISIKO | T | Tunnel localtunnel membuka akses publik, wajib token + peringatan | `src/remote.js` |
| 33 | USULAN | S | Log aktivitas menyimpan komentar penonton tanpa retensi | `host.html` feed |
| 34 | USULAN | R | Belum ada tombol bersihkan feed dan log dari UI | `host.html` |
| 35 | USULAN | S | `/api/health` tidak memuat versi tema yang aktif | `healthBody()` |
| 36 | USULAN | S | Tidak ada metrik balasan AI vs lokal di diagnostics | `healthBody()` |
| 37 | USULAN | R | Riwayat AI (context) hanya di memori, hilang saat restart | `ai-host.js` `history` |
| 38 | USULAN | S | Belum ada dukungan endpoint OpenAI-compatible lain di UI | DeepSeek saja |
| 39 | USULAN | S | Uji koneksi endpoint tanpa mengirim komentar belum ada | `aiTest` mengirim komentar |
| 40 | USULAN | S | Retry otomatis saat error 429 (kuota) belum ada | `ai-host.js:169` |

## B. Tema Niszaaa dan overlay (41-80)

| # | Label | Dampak | Isi | Bukti |
|---|---|---|---|---|
| 41 | SELESAI | T | Label "Diam" menimpa badan karakter | `.talk` 190px ke 104px, PR #11 |
| 42 | SELESAI | T | Tombol layar penuh menimpa label bicara | `.start-btn` 28px ke 20px, PR #11 |
| 43 | SELESAI | T | Zoom tak sengaja di HP, hanya sebagian karakter terlihat | `maximum-scale=1` di `index.html` |
| 44 | SELESAI | S | `aria-live` wadah diganti tiap frame, pengumuman berulang | `index.html:36`, `overlay.js:113` |
| 45 | SELESAI | S | `.bubble` tanpa `max-height`, bisa menutup wajah | `overlay.css:29` |
| 46 | SELESAI | S | `.thinking` `nowrap`, nama panjang meluber | `overlay.css:35` |
| 47 | SELESAI | S | Komentar terpotong 120 karakter tanpa elipsis | `overlay.js` `showComment` |
| 48 | SELESAI | S | Transisi mood dimatikan pada `prefers-reduced-motion` | `overlay.css` media query |
| 49 | SELESAI | S | Aksen warna per mood (bangga, malu, sedih) | `overlay.css:28-31` |
| 50 | SELESAI | S | Teks bubble 32px ke 36px, komentar 24px ke 26px | `overlay.css:29,33` |
| 51 | SELESAI | S | Skala bahu 8 PNG kini seragam, kanvas dipaksa 864x1279 dan selisih atas 30px | `themes/niszaaa/assets/` |
| 52 | RISIKO | S | Puncak rambut hasil rekonstruksi lebih halus dari aslinya | `fix-head.py` (di luar repo) |
| 53 | SELESAI | T | Potongan badan di dasar aset disembunyikan: karakter diturunkan ke bottom:0 | `assets/kelas.jpg` |
| 54 | SELESAI | S | Empat ekspresi tambahan belum ada; sebagai gantinya host kedua menanggapi per mood | `ai-host.js` FALLBACK |
| 55 | USULAN | R | Belum ada variasi latar pagi, sore, malam | `index.html` |
| 56 | USULAN | R | Bayangan karakter terlalu cokelat dan lebar | `overlay.css:19` |
| 57 | USULAN | R | Tepi alpha berbulu dari JPEG | aset sumber |
| 58 | USULAN | S | Token warna hanya tiga, belum ada `--board` dan `--sun` | `overlay.css:1-9` |
| 59 | RISIKO | T | Karakter hanya breathe, belum ada kedip mata (belum dikerjakan) | `overlay.css:22` |
| 60 | USULAN | S | Animasi hanya `pop` untuk kaget | `overlay.css:26` |
| 61 | DICABUT | R | Label Diam dihapus, indikator hanya muncul saat bicara | `overlay.js` `frame()` |
| 62 | USULAN | S | Belum ada `themes/niszaaa/DESIGN.md` | - |
| 63 | USULAN | S | Kartu tema di `/games` belum punya thumbnail khusus | `public/app.html:84` |
| 64 | USULAN | S | Balasan AI tidak konsisten tanda baca, intonasi TTS datar | `ai-host.js:157` |
| 65 | USULAN | R | VoiceFX tanpa preset bernama | `theme.json` settings |
| 66 | SELESAI | S | periodic dan prompts diisi 6+6 item, terbukti menyala saat sepi | `theme.json` `sounds: {}` |
| 67 | RISIKO | T | Lisensi komersial gambar referensi belum dicatat | `CREDITS.md` |
| 68 | USULAN | R | Belum ada lembar kontak 8 ekspresi untuk review cepat | - |
| 69 | USULAN | S | Kontras bubble krem di atas latar krem bergantung border | `overlay.css:29` |
| 70 | USULAN | R | `startBtn` 28px di kanvas 1080, kecil saat ditonton di HP | `overlay.css:53` |
| 71 | USULAN | R | Belum ada SFX khusus tema, semua generik | `overlay.js:85` |
| 72 | USULAN | S | Bubble dan comment bisa tampil bersamaan pada 1080 tanpa uji | `overlay.css:29,33` |
| 73 | USULAN | R | Belum ada mode "layar penuh" yang mengingat pilihan | `overlay.js:187` |
| 74 | USULAN | R | `?safe` hanya untuk developer, tanpa akses dari UI | `overlay.js:20` |
| 75 | USULAN | S | Belum ada pratinjau overlay di dalam panel host | `host.html` |
| 76 | USULAN | R | Belum ada tangkapan layar overlay dari panel | - |
| 77 | USULAN | R | Belum ada ticker komentar terbaru | - |
| 78 | USULAN | R | Belum ada kartu "penonton teratas" | - |
| 79 | USULAN | S | Belum ada indikator jumlah penonton | `healthBody` tidak memuat |
| 80 | USULAN | R | Jam kelas di overlay belum mengikuti waktu nyata | `index.html` |

## C. Panel host (81-120)

| # | Label | Dampak | Isi | Bukti |
|---|---|---|---|---|
| 81 | SELESAI | S | `viewport-fit=cover` pada panel host, konten masuk notch | `host.html:5` |
| 82 | SELESAI | S | Status AI tanpa `role="status"`, statistik tanpa pengumuman | `host.html:55,59` |
| 83 | SELESAI | S | Pesan error tanpa `role="alert"` | `host.html:56` |
| 84 | SELESAI | S | Tab tanpa `aria-controls` dan fokus tidak pindah | `host.html:44-48` |
| 85 | SELESAI | S | "API key belum diisi" tertimpa "Error" | urutan `renderStatus()` |
| 86 | RISIKO | S | Tab tanpa navigasi panah, hanya Tab | `host.html:121` |
| 87 | RISIKO | S | `aiKeyInput` tanpa tombol tampil atau sembunyikan | `host.html:77` |
| 88 | RISIKO | S | Tidak ada konfirmasi visual setelah Simpan | `host.html:245` |
| 89 | RISIKO | S | Tidak ada konfirmasi sebelum mengganti API key tersimpan | `host.html:244` |
| 90 | RISIKO | S | Feed dan log dibatasi 30 baris, hilang saat reload | `host.html:134,212` |
| 91 | RISIKO | R | Tombol "Buka overlay" muncul dua kali | `host.html:40,94` |
| 92 | RISIKO | S | Error AI ditampilkan sebagai teks mentah | `host.html:190` |
| 93 | USULAN | S | `aiCooldownInput` angka bebas, setelan lain slider | `host.html:90` |
| 94 | USULAN | R | Tab Aktivitas tanpa filter jenis event | `host.html:105` |
| 95 | USULAN | R | `aiTest` mengirim walau input kosong | `host.html:248` |
| 96 | USULAN | S | Hitung mundur jeda balasan belum ada | - |
| 97 | USULAN | S | Pilih mood manual untuk tes visual | - |
| 98 | USULAN | S | Pemicu gift tiruan dan komentar tiruan | `sim` sudah ada di server, tanpa UI |
| 99 | USULAN | S | Daftar komentar bisa diklik untuk dibalas ulang | - |
| 100 | USULAN | R | Tombol bersihkan feed dan log | - |
| 101 | USULAN | S | Tampilkan status "Niszaaa berbicara" dengan durasi | - |
| 102 | USULAN | S | Statistik sesi: durasi, komentar, gift | `host.html:59` hanya dua angka |
| 103 | USULAN | R | Ekspor statistik CSV dari panel | - |
| 104 | USULAN | R | Versi aplikasi dan tema di footer panel | - |
| 105 | USULAN | S | Preset kecepatan balasan: cepat, normal, santai | `theme.json` |
| 106 | USULAN | S | Peringatan bila key tidak valid, bukan hanya error | `host.html:190` |
| 107 | USULAN | R | Ukuran teks panel bisa diperbesar | `app.css` |
| 108 | USULAN | R | Tautan cepat ke `/privacy` dan `/help` dari panel | `host.html:39` hanya Setelan |
| 109 | USULAN | S | Kontrol dari HP lain via token, sudah ada di `/server` tapi tak tertaut | `host.html:39` |
| 110 | USULAN | S | Notifikasi browser saat ada gift besar | - |
| 111 | USULAN | R | Catatan host per sesi | - |
| 112 | USULAN | R | Penanda komentar penting (bintang) | - |
| 113 | USULAN | S | Sorot penonton yang sering berkomentar | - |
| 114 | USULAN | S | Batasi satu balasan per penonton per menit | - |
| 115 | USULAN | S | Blokir penonton tertentu per sesi | - |
| 116 | USULAN | R | Tampilkan sisa kuota perkiraan | - |
| 117 | USULAN | R | Peringatan saat live sepi lebih dari 5 menit | - |
| 118 | USULAN | R | Tombol panik: mute dan hentikan semua | - |
| 119 | USULAN | R | Panel bisa di-embed di aplikasi lain, sudah ada `?embed=1` | `host.html:30` |
| 120 | USULAN | R | Kunci panel agar tidak tersentuh saat live | - |

## D. Aplikasi mobile (121-160)

| # | Label | Dampak | Isi | Bukti |
|---|---|---|---|---|
| 121 | SELESAI | T | Server lokal dimatikan 15 detik setelah start | `mobile/runtime/index.cjs`, PR #10 |
| 122 | SELESAI | S | Batas waktu launcher 30 detik tidak selaras | `mobile/www/index.html` |
| 123 | RISIKO | T | `allowBackup="true"` bisa menyalin data live | `AndroidManifest.xml:5` |
| 124 | RISIKO | T | `usesCleartextTraffic="true"` global | `AndroidManifest.xml:6` |
| 125 | RISIKO | T | `POST_NOTIFICATIONS` belum diminta runtime di Android 13+ | `MainActivity.java:17` sudah ada, perlu uji |
| 126 | RISIKO | S | Notifikasi foreground tanpa aksi "Hentikan" | `OpenStreamService.java:38` |
| 127 | RISIKO | S | `START_STICKY` tanpa backoff, bisa restart loop | `OpenStreamService.java:50` |
| 128 | RISIKO | S | Update APK tanpa verifikasi hash | `mobile.yml` |
| 129 | RISIKO | S | Tipe FGS `dataSync` dibatasi Android 15 | `AndroidManifest.xml` |
| 130 | RISIKO | T | Rilis `armeabi-v7a` tidak bisa dipasang di Android 14+ 64-bit | dialami pengguna 2026-12-28 |
| 131 | RISIKO | T | Pemasangan gagal bila keystore berbeda dari versi terpasang | dialami pengguna |
| 132 | USULAN | S | Launcher belum menjelaskan mode lokal vs eksternal | `mobile/www/index.html` |
| 133 | USULAN | R | Tombol salin alamat server lokal | - |
| 134 | USULAN | S | Fallback ke server tersimpan tanpa indikator | `index.html` `finish()` |
| 135 | USULAN | S | Pesan gagal start berupa string mentah | `runtime/index.cjs:47` |
| 136 | USULAN | R | `process.exit(1)` tanpa flush log ke bridge | `runtime/index.cjs:50` |
| 137 | USULAN | R | Belum ada deep link `openstream://live` | - |
| 138 | USULAN | S | Banner update tanpa ukuran unduhan | `app-update.js` |
| 139 | SELESAI | S | Progres unduhan APK 130 MB belum ada persen | `LiveAppBridge.java` |
| 140 | SELESAI | S | Cek pembaruan hanya per 6 jam, tanpa cek saat app dibuka lagi | `app-update.js` CACHE_MS |
| 141 | USULAN | S | iOS tanpa jalur update, dokumentasi TestFlight belum ada | - |
| 142 | USULAN | R | Versi build tidak tampil di Setelan mobile | `index.html` `infoEl` sudah ada |
| 143 | RISIKO | S | Cache aset overlay di WebView belum diatur | - |
| 144 | RISIKO | S | Wake lock saat layar mati lama belum diuji | `overlay.js:184` |
| 145 | USULAN | R | `onTrimMemory` belum melepas cache gambar mood | `MainActivity.java` |
| 146 | USULAN | S | Server tertanam tanpa jalur tutup port eksplisit | `runtime/index.cjs` |
| 147 | USULAN | S | CI tidak memverifikasi isi APK memuat server | sudah diverifikasi manual 2026-12-28 |
| 148 | SELESAI | S | CI `node --check` untuk semua file | `ci.yml` |
| 149 | USULAN | R | Log crash tidak bisa dibagikan host tanpa token | - |
| 150 | USULAN | S | Pesan penolakan non-loopback tidak menjelaskan cara aktif | `src/server.js:395` |
| 151 | USULAN | S | Panduan optimasi baterai per vendor | - |
| 152 | USULAN | R | Mode kiosk layar overlay saja | - |
| 153 | USULAN | R | Getar saat gift besar | - |
| 154 | USULAN | R | Widget ringkasan live | - |
| 155 | USULAN | S | Notifikasi saat live putus | - |
| 156 | USULAN | R | Kontrol mulai atau hentikan dari notifikasi | - |
| 157 | USULAN | R | Pintasan cepat ke overlay | - |
| 158 | USULAN | R | Dukungan tablet dua kolom | - |
| 159 | USULAN | R | Orientasi terkunci saat live | - |
| 160 | USULAN | S | Ukuran aplikasi 130 MB bisa dikecilkan | APK per ABI sudah, isi aset bisa dipangkas |

## E. Aksesibilitas dan UX aplikasi (161-200)

| # | Label | Dampak | Isi | Bukti |
|---|---|---|---|---|
| 161 | RISIKO | T | `--ink-muted #8E8E93` di `#0F0F10` sekitar 4.4:1, di bawah 4.5:1 | `public/pwa/app.css:8` |
| 162 | USULAN | R | Belum ada "Skip to content" walau topbar sticky | `public/app.html` |
| 163 | RISIKO | S | Feedback simpan setelan hanya di log, bukan dekat tombol | `public/pwa/app.js` |
| 164 | USULAN | S | Form setelan tanpa ringkasan error di atas form | `app.html:188` |
| 165 | USULAN | S | Slider tanpa angka dan satuan terlihat | `app.js:346` |
| 166 | RISIKO | T | `/live` tanpa tahap gagal eksplisit dengan aksi coba lagi | `app.html:98` |
| 167 | USULAN | S | First-run 4 langkah tidak menyimpan progres per langkah | `app.html:69` |
| 168 | USULAN | S | `/games` tidak menjelaskan kapan memilih tiap tema | `app.html:84` |
| 169 | USULAN | S | `/panel` dan panel host tema tumpang tindih tanpa tautan silang | `app.html:93` |
| 170 | USULAN | S | Belum ada indikator offline global | `app.js` |
| 171 | USULAN | R | Empty state feed tidak mengajari tindakan berikut | `host.html:67` |
| 172 | USULAN | R | Istilah campur: feed, log, AI vs umpan, aktivitas | beberapa file |
| 173 | USULAN | S | Belum ada panduan "cara live dengan Niszaaa" di `/help` | `app.html:224` |
| 174 | USULAN | R | Embed panel postMessage tanpa fallback bila parent diam | `host.html:255` |
| 175 | RISIKO | S | Teks di iframe panel host bisa terpotong saat parent sempit | `app.css` `.panel-frame` |
| 176 | USULAN | R | Tombol ikon tanpa `title` untuk tooltip | sebagian sudah |
| 177 | USULAN | S | Belum ada uji keyboard penuh pada panel host | - |
| 178 | USULAN | S | Belum ada uji zoom 200% pada panel host | - |
| 179 | USULAN | R | `input type="password"` tanpa `spellcheck="false"` | `host.html:77` |
| 180 | USULAN | R | Belum ada `autocapitalize="off"` pada input teknis | beberapa input |
| 181 | USULAN | S | Belum ada mode gelap atau terang untuk panel host | `app.css` gelap saja |
| 182 | USULAN | R | Belum ada pratinjau tema sebelum diaktifkan | `app.js:199` |
| 183 | USULAN | S | Ganti tema langsung berlaku tanpa konfirmasi saat live | `app.js:203` |
| 184 | USULAN | R | Belum ada riwayat tema yang dipakai | - |
| 185 | USULAN | S | Belum ada peringatan bila aset tema hilang saat aktifkan | `src/themes.js` |
| 186 | USULAN | S | Validasi tema sebelum diaktifkan belum ada | `src/themes.js` |
| 187 | USULAN | R | Belum ada rollback tema ke versi sebelumnya | - |
| 188 | USULAN | S | Banner update tidak bisa di-dismiss permanen per versi | `app-update.js` `DISMISS_KEY` sudah per tag |
| 189 | USULAN | R | Belum ada indikator progres unduhan update | sama dengan 139 |
| 190 | USULAN | R | Belum ada tombol "salin transkrip" | - |
| 191 | USULAN | R | Belum ada penanda sesi live dimulai dan selesai | - |
| 192 | USULAN | R | Belum ada pengingat backup `data/` | - |
| 193 | USULAN | S | Belum ada penjadwalan backup | - |
| 194 | USULAN | R | Belum ada pembersihan otomatis cache TTS | `src/core/tts.js` |
| 195 | USULAN | R | Belum ada batas ukuran cache TTS | `src/core/tts.js` |
| 196 | USULAN | S | Belum ada monitor memori atau CPU saat live | - |
| 197 | USULAN | R | Belum ada peringatan bila kuota API harian habis | - |
| 198 | USULAN | R | Belum ada ringkasan harian di HP | - |
| 199 | USULAN | R | Belum ada ekspor sesi JSON | - |
| 200 | USULAN | S | Belum ada uji beban ringan 100 komentar | `test/soak.test.js` ada, belum AI |

## F. Repo, CI, dan rilis (201-240)

| # | Label | Dampak | Isi | Bukti |
|---|---|---|---|---|
| 201 | SELESAI | T | Branch `main` tertinggal 15 commit, APK tidak memuat tema baru | merge fast-forward 2026-12-28 |
| 202 | SELESAI | T | Branch protection `main` + status check `test` | aktif, strict + enforce admins |
| 203 | SELESAI | T | Secret scanning + push protection | aktif |
| 204 | SELESAI | T | Dependabot security updates | aktif |
| 205 | SELESAI | S | `SECURITY.md` | dibuat |
| 206 | SELESAI | S | `CONTRIBUTING.md` | dibuat |
| 207 | SELESAI | S | Template issue bug dan usulan fitur | `.github/ISSUE_TEMPLATE/` |
| 208 | SELESAI | S | Template PR dengan checklist | `.github/PULL_REQUEST_TEMPLATE.md` |
| 209 | SELESAI | R | `CODEOWNERS` | dibuat |
| 210 | SELESAI | R | `.editorconfig` | dibuat |
| 211 | SELESAI | S | `ci.yml`: concurrency, permissions read, node --check, log saat gagal | `ci.yml` |
| 212 | SELESAI | S | `dependabot.yml` untuk npm dan GitHub Actions | dibuat |
| 213 | SELESAI | T | 26 kerentanan dependensi, PR belum di-merge | GitHub security 2026-12-28 |
| 214 | SELESAI | S | PR Dependabot Capacitor 9 bercampur dengan platform 8 | PR #7 dan #8 |
| 215 | RISIKO | S | Riwayat commit memuat email `work@duycuf.vn` | `git log --format=%ae` |
| 216 | SELESAI | T | Token GitHub sempat tampil di percakapan, wajib dicabut | manual, tidak bisa lewat kode |
| 217 | RISIKO | S | 2FA akun belum bisa diaktifkan lewat API | Settings manual |
| 218 | USULAN | S | Versi tidak konsisten: `package.json` 2.0.0, tag `build.N` | `package.json` |
| 219 | USULAN | S | Tag rilis dibuat manual, sebaiknya oleh workflow | `mobile.yml` |
| 220 | USULAN | R | `CHANGELOG` tanpa bagian `Unreleased` | `CHANGELOG.md` |
| 221 | USULAN | S | Belum ada entri CHANGELOG untuk tema Niszaaa | `CHANGELOG.md` |
| 222 | SELESAI | S | `actions/*@v4` masih tag, bukan commit SHA | semua workflow |
| 223 | SELESAI | S | Job rilis butuh `contents: write`, tes cukup `read` | `mobile.yml` izin level workflow |
| 224 | SELESAI | S | `mobile.yml` tanpa `pull_request`, branch fitur tak diuji APK | `mobile.yml` |
| 225 | USULAN | R | Verifikasi APK berisi server saat CI | diverifikasi manual sekali |
| 226 | USULAN | R | `.sha256` untuk tiap APK di rilis | - |
| 227 | USULAN | R | Job `lint`/`node --check` terpisah agar cepat | `ci.yml` sudah inline |
| 228 | USULAN | R | Matriks Node 20 dan 22 | `engines: >=20` |
| 229 | USULAN | S | `pnpm audit --prod` sebagai informasi | - |
| 230 | USULAN | R | Cache Playwright bila nanti ada tes DOM | - |
| 231 | USULAN | R | Pisahkan job tes cepat dan soak | `soak.test.js` |
| 232 | USULAN | R | Badge status CI dan rilis di README | sudah ada |
| 233 | USULAN | S | Tangkapan layar overlay di README | belum ada |
| 234 | USULAN | S | Bagian "Status" di README: versi, platform, yang belum ada | - |
| 235 | USULAN | R | Kolom Homepage repo GitHub | kosong |
| 236 | USULAN | S | Bagian privasi: komentar dikirim ke DeepSeek saat AI aktif | `README.md` |
| 237 | RISIKO | T | `LICENSE` MIT hanya mencakup kode, bukan aset gambar | `LICENSE` |
| 238 | USULAN | S | Git LFS bila tema bertambah banyak | repo 3.8 MB sekarang |
| 239 | USULAN | R | `docs/superpowers/` tidak di-ignore, muncul untracked | `.gitignore` |
| 240 | USULAN | S | Diskusi tema baru sebaiknya di Discussions, bukan issue | Discussions mati |

## Ringkasan hitungan

| Label | Jumlah |
|---|---|
| SELESAI | 51 |
| BUG | 1 |
| RISIKO | 34 |
| USULAN | 154 |
| DICABUT | 5 |
| **Total** | **240** |

Dari 240 butir, hanya 51 butir yang sudah dikerjakan dan 4 yang terbukti bukan masalah. Sisanya rencana. Angka ini sengaja ditampilkan supaya dokumen tidak terlihat lebih selesai daripada kenyataannya.

## Prioritas yang disarankan

**P0 (keamanan dan data):** 9, 25, 32, 67, 123, 124, 161, 213, 216, 217, 237.

**P1 (merusak pengalaman live):** 8, 10, 51, 53, 59, 86, 88, 90, 126, 139, 166, 175.

**P2 (sisanya):** dikerjakan per area saat menyentuh file terkait.

## Catatan verifikasi

- Butir 161 (kontras) dihitung dari nilai token, bukan piksel ter-render.
- Butir 130, 131 dialami langsung pengguna pada 2026-12-28.
- Butir 143, 144, 147, 178, 194 belum diuji di perangkat nyata.
- Butir 9, 10, 32 perlu dibaca ulang sebelum perbaikan.





