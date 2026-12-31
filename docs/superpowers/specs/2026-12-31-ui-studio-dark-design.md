# Desain: UI/UX Aplikasi Open Stream ("Studio Dark")

Tanggal: 31 Desember 2026

## Kenapa

Pengguna membuka aplikasi ini **tepat sebelum siaran**: cek server hidup, pilih game, tekan Sambung, buka overlay. Itu empat menit paling menegangkan. UI sekarang tidak membantu di momen itu.

Bukti dari tangkapan layar `/home` 390x844:

1. **Blok terbesar di Beranda adalah "Pemeriksaan perangkat"** — enam baris diagnostik (Server, Data, Token, Jaringan, Kontrol luar, Versi). Ini info darurat, bukan info utama.
2. **Tidak ada hierarki.** Semua kartu memakai `--surface` #1C1C1E yang sama, jadi mata tidak tahu harus mulai dari mana.
3. **Tombol pecah.** "Buka halaman Live" putih selebar kartu, lalu "Pilih game" jadi pil setengah lebar menggantung di kiri — terbaca sebagai elemen salah tempat.
4. **Halaman Game** punya ruang kosong raksasa dan kartu tema berupa dinding teks tanpa pratinjau.
5. **Navigasi** labelnya 11px dan pil aktif berupa gumpalan abu-abu yang menutupi ikon.

## Tujuan

- Beranda menjawab satu pertanyaan dalam satu pandang: *"Apa yang perlu aku lakukan sekarang untuk mulai siaran?"*
- Tiga permukaan punya bahasa visual yang sama: halaman aplikasi, layar pembuka APK, dan nanti panel host.
- Terasa seperti alat siaran profesional, bukan halaman pengaturan.
- Gerak halus dan tidak mengganggu; tetap tenang saat live berjalan.

## Bukan tujuan

- **Overlay tidak disentuh.** Itu yang ditonton penonton dan sudah dikalibrasi ke safe zone TikTok.
- Tidak menambah fitur baru. Tidak ada halaman baru, tidak ada data baru.
- Tidak mengganti isi teks kecuali yang salah tempat.

## Anti-tujuan

- Gagal kalau terasa seperti template: gradien ungu, glow berlebihan, label kapital ber-tracking lebar, emoji.
- Gagal kalau animasi mengganggu saat live ramai.
- Gagal kalau kontras teks turun di bawah AA demi "estetika".

## Batasan

- 390x844 adalah ukuran acuan; harus aman sampai 320px.
- Target sentuh minimal 44x44px.
- `prefers-reduced-motion` wajib dihormati.
- Font sistem saja (`-apple-system`, `Segoe UI`, `Roboto`) — tanpa unduhan font, karena APK sudah 133 MB.
- Teks Indonesia, tanpa emoji, tanpa em dash.
- `public/pwa/app.css` dipakai bersama oleh halaman aplikasi dan layar masuk jarak jauh, jadi perubahan token menyentuh keduanya.

## Pendekatan yang dipertimbangkan

**A. Reskin saja.** Tulis ulang `app.css`, jangan sentuh HTML. Risiko paling kecil, tapi hierarki Beranda tetap salah. Ditolak.

**B. Susun ulang Beranda + Game.** `app.css` + `app.html` + sedikit `app.js`. Memperbaiki yang paling terasa. Diterima sebagai inti.

**C. Sistem desain penuh.** Token + komponen + spek gerak untuk aplikasi, layar pembuka APK, dan panel host. Ditolak untuk sekarang: panel host belum ada (tidak ada `host.html` di satu pun tema), jadi menulis gayanya berarti menulis untuk sesuatu yang tidak ada.

**Keputusan: B sebagai pekerjaan, C sebagai hasil.** Satu pass mengerjakan Beranda dan Game, dan mengeluarkan token ke berkas sendiri sehingga layar pembuka APK bisa memakainya tanpa menulis ulang gaya.

## Arah visual

**"Studio Dark"** — meja kontrol siaran. Referensi yang aku temukan mengarah ke dark glassmorphism dengan navigasi berbasis kedalaman, tapi versi yang jujur: bukan kaca buram di mana-mana, melainkan **permukaan bertingkat dengan satu aksen hangat**.

Kenapa cocok: aplikasi ini dipakai di ruangan gelap sambil merekam, sering dibuka sekilas di tengah live. Kontras tinggi dan permukaan yang jelas lebih berguna daripada efek.

### Token

> Status: **terpasang**. Nilai di bawah adalah yang benar-benar ada di `public/pwa/app.css` sekarang, bukan usulan awal. Permukaan lama dipertahankan karena layar masuk jarak jauh dan panel host memakainya bersama; menurunkan latar ke `#08080A` akan membuat kartu `#1C1C1E` melompat terlalu jauh dan kontras garis hilang. Yang diubah hanya `--ink-muted`, karena nilai lamanya gagal AA.

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `--bg` | `#0F0F10` | latar paling belakang |
| `--surface` | `#1C1C1E` | kartu |
| `--surface-2` | `#242426` | kontrol, tombol sekunder, baris daftar |
| `--surface-3` | `#2F2F32` | hover, track switch |
| `--line` / `--line-strong` | `rgba(255,255,255,.08)` / `.16` | pemisah |

Aksen:

| Token | Nilai | Catatan |
|---|---|---|
| `--accent` | `#FF6B5A` | coral, dipertahankan dari merek sekarang |
| `--accent-ink` | `#161616` | teks di atas aksen, 6.47:1 |
| `--ok` | `#32D74B` | |
| `--warn` | `#FFD60A` | |
| `--danger` | `#FF453A` | |

Tipografi (memakai ukuran yang sudah ada, `tabular-nums` untuk semua angka):

| Nama | Ukuran / bobot | Dipakai untuk |
|---|---|---|
| hero | 22px / 600, tracking -.02em | judul status Beranda |
| judul kartu | 17px / 600 | `h2` |
| isi | 16px / 400 | teks utama |
| label | 14px / 500-600 | label baris, tombol |
| meta | 13px / 400 | keterangan, `--ink-muted` |
| nav | 12px / 500 | label navigasi (naik dari 11px) |

Bobot hanya 400/500/600. Bobot antara (550, 620, 650) tidak dipakai karena font sistem membulatkannya dan hasilnya tidak bisa diprediksi.

Radius: tombol **12px** (bukan pil, supaya tinggi 44px terbaca sebagai kontrol), kartu `--radius: 22px`, kontrol dan baris 10-18px, nav 24px.

Gerak:

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `--m-micro` | 120ms | hover, tekan |
| `--m-fast` | 160ms | ganti teks status |
| `--m-std` | 220ms | buka/tutup, garis nav |
| `--m-enter` | 320ms | kartu masuk saat halaman dimuat |
| `--ease` | `cubic-bezier(.23, 1, .32, 1)` | semua |

Kurva akhirnya `.23, 1, .32, 1` (ease-out kuat), bukan `.2,.8,.2,1`. UI yang memakai ease-in terasa lambat tepat di momen yang paling ditunggu.

## Beranda: susunan baru

> Status: **terpasang**. Satu koreksi dari rencana awal: "Pilih game" tetap tombol, bukan tautan teks. Alasannya, ia aksi yang sering dipakai saat ganti game di tengah live, dan sebagai tautan 14px ia jatuh di bawah target sentuh yang nyaman. Bedanya dengan dulu: kedua tombol sekarang sama tinggi (44px), berdampingan, dan tidak ada yang selebar kartu. Tombol utama tetap putih (`--ink`), bukan koral, supaya coral tetap jadi penanda status, bukan hiasan.

Dari atas ke bawah:

1. **Kartu status (satu-satunya blok besar).** Nama tema, keadaan siaran dengan titik berdenyut hanya saat tersambung, dan dua aksi: "Buka halaman Live" (utama) dan "Pilih game" (sekunder). Tidak ada yang melebar penuh.
2. **Langkah berikutnya.** Kalau belum pernah siaran, daftar 4 langkah tetap ada, dipadatkan jadi baris bernomor dengan angka koral.
3. **Status sistem, terlipat.** Seluruh "Pemeriksaan perangkat" masuk `<details>` tertutup dengan ringkasan satu baris: "Status sistem — Semua normal" (hijau) atau "Perlu diperiksa" (kuning). Enam baris diagnostik dan JSON hanya terlihat kalau dibuka.

Alasannya: urutan itu mengikuti urutan keputusan pengguna. Diagnostik tetap satu ketukan jauh, tidak hilang.

## Halaman Game: susunan baru

> Status: **terpasang**. Rencana awal menyebut pita pratinjau 96px dengan gradien tema. Hasil ukurnya salah: pita 96px jadi blok pink besar yang mengalahkan nama game dalam hierarki, dan kotak miring di dalamnya terbaca seperti bug. Yang dipasang: **garis aksen 4px** di tepi atas kartu. Warna yang sama juga mengendalikan garis tepi kartu aktif, karena pita pink dengan garis tepi coral berarti dua identitas warna dalam satu kartu.

- Tiap kartu tema punya pita aksen tipis. Warnanya dari `colors.accent` tema lewat `/api/themes` (`accent`, hanya hex yang diterima; nilai lain jadi `null` dan pitanya memakai `--line-strong`).
- Kartu aktif dapat garis tepi berwarna tema, latar `rgba(255,107,90,.07)`, dan chip "Sedang dipakai"; kartu lain hanya tombol **Pakai untuk live**.
- Tombol mati "Sudah aktif" tidak dirender; badge sudah mengatakan hal yang sama.

## Halaman Setelan

> Status: **terpasang**. Rencana awal tidak menyebut Setelan, hanya menyarankannya sebagai pekerjaan hati-hati. Yang dipasang: tiap grup jadi `<details>` terlipat.

- Tiga grup (Otak AI, Suara host, Tampilan dan overlay) dengan ringkasan: nama, jumlah setelan, chevron. 17 setelan terbuka sekaligus berarti 2311px gulir tanpa jalan pintas.
- Grup pertama terbuka otomatis; kalau semuanya tertutup halaman terlihat kosong.
- `<details>` asli, bukan div yang dibuat bisa diklik: keyboard dan pembaca layar bekerja tanpa JavaScript tambahan.

## Halaman Server

> Status: **terpasang**.

- **Port server** jadi lipatan tersendiri dengan ringkasan `port 3939`. Port hampir tidak pernah diubah dan menggantinya memutus koneksi, jadi ia tidak perlu memakan 298px di atas lipatan.
- Status kontrol jaringan dan tunnel memakai penanda titik: isi = aktif, cincin = nonaktif, cincin kuning = menyambung. Selalu disertai teks, jadi warna bukan satu-satunya pembawa informasi.

## Navigasi

> Status: **terpasang**. Dua koreksi dari rencana awal: garis penanda 14px (bukan 16px) supaya seimbang dengan label, dan nav memakai `grid-auto-flow: column` karena jumlah butirnya 5 atau 6 tergantung tema punya `host.html` atau tidak. Dengan `repeat(6)` tetap, tema tanpa panel menyisakan satu kolom kosong dan label jadi tidak seimbang.

- Label 12px, ikon 21px, target sentuh 50px.
- Item aktif: ikon beraksen + label `--ink` + **garis pendek 14px di bawah label**, bukan blok abu-abu.
- Latar nav memakai `rgba(28,28,30,.94)` dengan blur dan garis tipis.

## Layar pembuka APK

> Status: **terpasang**. Token dan kurva gerak disalin dari `public/pwa/app.css` (berkas ini berdiri sendiri, tidak bisa mengimpor CSS aplikasi). Struktur layar tidak berubah.

Tanda merek masuk lebih dulu (520ms, `scale .86 → 1`), lalu judul, keterangan, panel status, dan catatan kaki menyusul bertahap 90/150/200/260ms. Titik status berdenyut hanya saat kelasnya `busy`, yaitu ketika server memang sedang disiapkan — penanda kerja, bukan hiasan.

## Gerak

> Status: **terpasang**. Pola denyut diubah dari `scale` ke `box-shadow` menyebar: `scale` pada titik kecil membuatnya tampak bergetar, sedangkan cincin yang menyebar terbaca sebagai "masih hidup" dan tidak menggeser apa pun.

- Kartu masuk: `opacity 0→1`, `translateY 8px→0`, `--m-enter`, bertahap 40ms, maksimal 4 kartu.
- Titik status: cincin `box-shadow` 0→6px memudar, 1800ms, hanya saat `connected` atau `busy`.
- Garis nav: lebar 0→14px dari tengah, `--m-std`.
- Tombol: `scale .97` saat ditekan, `--m-micro`.
- Semua dimatikan di `prefers-reduced-motion: reduce`, termasuk `transform` saat ditekan.

## Aksesibilitas

- Kontras teks minimal 4.5:1 terhadap permukaannya; `--ink-muted` diuji khusus karena paling berisiko.
- `:focus-visible` 2px aksen dengan offset 2px, tidak dihapus di mana pun.
- Status tidak boleh disampaikan lewat warna saja: titik siaran selalu punya teks di sebelahnya.
- `<details>` memakai ringkasan asli, bukan div yang dibuat bisa diklik, supaya pembaca layar dan keyboard bekerja tanpa JavaScript.

## Bukti yang harus lulus

> Status: **diukur, bukan diklaim.** Angka di bawah adalah hasil pengukuran terakhir di 390x844 dan 320x568.

1. Tidak ada scroll horizontal di 7 halaman pada 390px dan 320px; nol elemen melewati lebar layar. **Lulus.**
2. Aksi utama terlihat tanpa menggulir di 320x568. **Lulus** — kartu status memuat kedua tombol di atas lipatan.
3. Kontras: 14 pasangan teks/latar dihitung, semuanya lolos AA. `--ink-muted` naik dari `#8E8E93` (4.09:1 di `--surface-3`, gagal) ke `#9A9AA0` (4.77:1). **Lulus.**
4. `prefers-reduced-motion`: `animationName` kartu dan garis nav menjadi `none`; denyut dan `transform` tekan berhenti. **Lulus.**
5. Keyboard: 13 kontrol dijangkau Tab, semuanya punya outline terlihat; `<details>` terbuka dengan Enter. **Lulus.**
6. Target sentuh: nol elemen di bawah 44px di ketujuh halaman. **Lulus.**
7. Nav dengan 6 butir di 320px: tidak meluber, tiap butir 49px, label tidak terpotong. **Lulus.**
8. Overlay tidak berubah: `git diff --name-only` tidak menyentuh `themes/`. **Lulus.**
9. Halaman Game, Setelan, Server: nol scroll horizontal, nol target di bawah 44px di 390 dan 320px. **Lulus** (diukur ulang setelah pita, grup terlipat, dan lipatan port).
10. Grup setelan dan lipatan port terbuka dengan Enter; isinya bisa dijangkau Tab. **Lulus.**
11. `prefers-reduced-motion` juga mematikan transisi chevron, bukan hanya animasinya. **Lulus.**

## Yang diserahkan ke pelaksana

- Nilai tepat tiap token di atas boleh disetel sedikit kalau kontras gagal, tapi arah dan namanya tetap.
- Cara menghasilkan gradien pratinjau dari `colors` tema. **Hasil: gradien dibuang, dipakai garis aksen 4px**; alasan ada di bagian Halaman Game.
- Berapa banyak kartu yang dianimasikan.
- Apakah `app.js` perlu diubah untuk `<details>` (idealnya tidak, karena HTML asli). **Hasil: tidak perlu.** Hanya ringkasan warna yang diisi `app.js`.

## Risiko

- `app.css` dipakai bersama halaman aplikasi dan layar masuk jarak jauh; token yang berubah bisa menggeser layar masuk. **Sudah diperiksa**: layar masuk memakai `.topbar` yang sama. Topbar aplikasi tidak lagi memuat logo (judul halaman menjadi penandanya), sedangkan layar masuk tetap memakai tanda merek 44x44 koral karena di sana tidak ada navigasi. Tombol "Masuk" 44px, nol target di bawah 44px.
- Menambah tinggi kartu Game bisa mendorong catatan kaki di luar layar pendek. Diuji di 320x568 saat pita pratinjau dikerjakan nanti.
- Mockup di `docs/mockup/` memakai nilai token usulan awal (`#08080A`), bukan nilai terpasang. Itu dokumen sejarah, bukan acuan; acuannya `DESIGN.md` dan `public/pwa/app.css`.
