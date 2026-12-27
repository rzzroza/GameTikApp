# Aplikasi mobile dan rapikan repo

## Tujuan

Membuat game LIVE yang sekarang berbasis web bisa dipasang sebagai aplikasi Android dan iOS, dibangun otomatis di GitHub Actions, dan pembaruan aplikasi ikut terbawa saat source di GitHub berubah. Sekaligus membersihkan sisa game lama, file mati, dan dokumen usang supaya repo terlihat rapi dan profesional.

## Yang dipahami dari permintaan

- Pengguna memakai HP Android dan terminalnya sering crash, jadi build tidak boleh bergantung pada HP pengguna. Semua build APK dan IPA dilakukan di GitHub Actions.
- Aplikasi tetap membutuhkan server Node yang menjalankan game, koneksi TikTok LIVE, TTS, dan WebSocket. Server tidak dipindahkan ke dalam WebView karena `tiktok-live-connector` dan TTS berjalan di Node; iPhone juga tidak mengizinkan Node di dalam aplikasi biasa.
- Pembaruan aplikasi Android harus terasa otomatis: saat source berubah dan workflow selesai, aplikasi mendeteksi rilis baru, mengunduh APK, lalu membuka pemasang Android.
- iOS tidak mengizinkan aplikasi memasang pembaruan sendiri. Jalur iOS: PWA yang selalu terbaru dari server, ditambah IPA unsigned dari GitHub Actions untuk dipasang lewat AltStore atau Sideloadly.
- Repo saat ini penuh perubahan belum di-commit dari pembersihan game lama, file sisa game yang sudah dihapus masih banyak, ada panel legacy `public/control`, SFX tidak terpakai, dokumen proses lama yang menyebut game yang sudah tidak ada, dan metadata package masih memakai nama `meme-battle`.

## Pendekatan yang dipilih

### 1. Capacitor shell + server tetap di luar

Pilih **Capacitor 7** (7.6.x, masih mendukung Node 20/22) untuk membungkus aplikasi. Alasan:

- Halaman game, panel host, overlay, dan PWA yang sudah ada langsung dipakai tanpa menulis ulang tampilan.
- Satu proyek `mobile/` menghasilkan Android dan iOS.
- Tidak perlu menambah library game; Capacitor hanya alat pembungkus dan build.

Alternatif yang tidak dipilih:

- **Full native rewrite**: mahal, harus menulis ulang 3D, WebSocket, audio, dan panel host di Kotlin/Swift. Tidak sepadan.
- **PWA saja**: Android memang bisa dipasang, tetapi tidak bisa membuka pemasang APK atau memperbarui shell aplikasi sendiri, dan pengguna meminta aplikasi Android/iOS yang dibangun GitHub.

Server tetap menjadi sumber halaman web. Jadi perubahan UI, aturan game, atau suara yang sudah ada di server langsung terlihat di aplikasi selama server diperbarui/restart. Perubahan source server tidak otomatis di-deploy ke VPS tanpa target deploy; itu tetap langkah manual atau pekerjaan terpisah bila nanti ada akses server. Perubahan source aplikasi (shell dan updater) otomatis dibangun dan dirilis oleh GitHub Actions.

### 2. Isi aplikasi

- Proyek Capacitor ada di `mobile/`, dengan `appId` `com.duycuf.livegame`, nama tampilan `GameTikApp`, ikon dari `public/pwa/icons/`.
- `mobile/www/index.html` adalah layar pembuka lokal berbahasa Indonesia. Pada pemakaian pertama pengguna mengisi alamat server, misalnya `https://game.contoh.id` atau IP LAN `http://192.168.1.10:3939`. Alamat dan token host opsional disimpan di `SharedPreferences` aplikasi, lalu aplikasi membuka `<server>/games?token=...`.
- `mobile/www/config.js` di-commit dengan nilai kosong. Bila variabel repo `APP_SERVER_URL` diisi, workflow menulis nilai itu ke `config.js` sebelum build; layar pembuka memakai alamat itu sebagai isian awal dan tetap bisa diganti pengguna.
- Navigasi ke server pengguna diizinkan di WebView (`allowNavigation: ["*"]`), `usesCleartextTraffic` aktif, dan `allowMixedContent` aktif, karena server lokal pengguna bisa belum HTTPS. Ini hanya untuk server yang dimasukkan pengguna sendiri.
- Karena alamat server diisi pengguna dan origin-nya tidak diketahui saat build, halaman dari server tidak bisa mengandalkan injeksi plugin Capacitor (Capacitor hanya menyuntik bridge ke origin lokal). MainActivity memasang jembatan JavaScript native kecil `LiveApp` lewat `addJavascriptInterface` yang tersedia di semua halaman WebView. Metodenya dibatasi: `getInfo()` (JSON berisi versionCode, versionName, repo dari BuildConfig), `getServerUrl()`, `saveServer(url, token)`, `openServerSetup()`, dan `installUpdate(url, namaFile)`. `installUpdate` hanya menerima URL aset rilis GitHub repo ini (pola `https://github.com/<owner>/<repo>/releases/download/...` dengan repo dari `getInfo()`) dan nama file `.apk` yang dibersihkan; tidak ada akses file bebas. Halaman lokal juga bisa dipakai tanpa LiveApp untuk pratinjau di browser.
- Di halaman `/games` dan panel host ada tombol **Ganti server** saat dibuka di dalam aplikasi. Tombol memanggil `LiveApp.openServerSetup()` untuk membuka ulang layar pembuka lokal dengan isian alamat tersimpan.
- Token host: halaman `/games` membaca `token` dari URL dan menyimpannya untuk sesi, tautan ke `/panel` mempertahankan token; panel host membaca token dari URL atau `localStorage`. Overlay tidak menampilkan tombol pembaruan atau tombol ganti server.
- Server lokal perlu diatur agar bisa dijangkau HP lain: `host` ke alamat LAN atau `0.0.0.0`/`::` dan `allowLan: true` (atau env `KIT_ALLOW_LAN=1`). Bila server dan aplikasi di HP yang sama lewat Termux, `http://127.0.0.1:3939` cukup dengan bawaan. `docs/MOBILE-APP.md` menjelaskan keduanya. Bawaan repo tetap menutup LAN (`127.0.0.1`, `allowLan: false`).

### 3. Pembaruan otomatis Android

- Workflow build Android menaikkan `versionCode` dari nomor run GitHub (`GITHUB_RUN_NUMBER`) dan menulis `versionName` seperti `2.0.0-build.12`. Tag rilis: `v2.0.0-build.12`. Asset APK: `gametikapp-2.0.0-build.12.apk`.
- APK harus ditandatangani dengan kunci yang sama di setiap build agar bisa memperbarui instalasi lama. Workflow selalu memakai satu keystore self-signed yang di-commit khusus untuk sideload (`mobile/android/keystore/sideload.keystore`, kata sandi terdokumentasi di `docs/MOBILE-APP.md`). Tidak ada secrets signing yang perlu diatur pengguna dan tidak ada risiko ganti kunci yang memaksa uninstal. Keystore ini bukan rahasia dan bukan untuk Play Store atau distribusi resmi; bila nanti pindah ke Play Store, buat kunci baru dan terima satu kali uninstal.
- Workflow membuat GitHub Release terbaru saat push ke `main` atau `workflow_dispatch`, mengunggah APK ke release, dan menyimpan artifact workflow.
- Di aplikasi Android, `installUpdate(url, namaFile)` di `LiveApp` mengunduh APK ke cache aplikasi di thread latar, lalu membuka pemasang Android lewat FileProvider. Manifest meminta izin `REQUEST_INSTALL_PACKAGES`; bila belum diizinkan, aplikasi membuka layar pengaturan izin pemasangan dan menampilkan pesan untuk menekan tombol lagi setelah diizinkan.
- `public/pwa/app-update.js` (ES module kecil, fungsi murninya diuji di `node --test`) berjalan di `/games` dan panel host, tidak pernah di overlay. Saat dibuka di aplikasi Android, ia memanggil `LiveApp.getInfo()` dan memeriksa rilis terbaru GitHub repo ini, membandingkan nomor build tag rilis dengan `versionCode` aplikasi, lalu menampilkan pemberitahuan berbahasa Indonesia dan tombol **Perbarui aplikasi** yang memanggil `LiveApp.installUpdate(...)`. Pengecekan otomatis dibatasi cache beberapa jam agar tidak kena rate limit GitHub API; tombol periksa manual tetap tersedia.
- Saat di aplikasi tanpa `LiveApp` (iOS atau browser biasa), skrip tidak menampilkan apa pun.

### 4. iOS

- **PWA** tetap jalur utama iOS: pengguna membuka server di Safari lalu Bagikan > Tambah ke Layar Utama. Pembaruan web mengikuti server.
- **IPA unsigned** dibangun di workflow macOS pada GitHub Actions dari proyek `mobile/ios`, diunggah sebagai artifact workflow (dan opsional ke release). Pengguna memasang lewat AltStore/Sideloadly yang menandatangani ulang dengan Apple ID pengguna; dengan Apple ID gratis masa berlakunya sekitar 7 hari dan harus dipasang ulang. Tidak ada auto-update di iOS karena batasan Apple; memperbarui IPA berarti mengunduh ulang dan memasang ulang.
- TestFlight/App Store tidak diotomatiskan karena butuh akun Apple Developer berbayar dan secrets Apple; bisa ditambah nanti.

### 5. Alur GitHub Actions

- `.github/workflows/ci.yml`: semua push dan pull request, pasang Node 22 dan pnpm, jalankan `pnpm install --frozen-lockfile` lalu `pnpm test`.
- `.github/workflows/mobile.yml`: push ke `main` (path terkait mobile, public, themes, src, package, docs aplikasi) dan `workflow_dispatch`.
  - Job `test` menjalankan tes.
  - Job `android` butuh `test`: build APK, buat GitHub Release, unggah APK. Butuh izin `contents: write`. Memakai Java 21, Android SDK, dan Gradle wrapper di proyek.
  - Job `ios` berjalan di macOS: sync Capacitor, build unsigned IPA tanpa signing, unggah artifact. Kegagalan iOS tidak menggagalkan rilis Android.
- Versi Capacitor dipatok di devDependencies (`@capacitor/cli`, `@capacitor/core`, `@capacitor/android`, `@capacitor/ios` 7.6.11); lockfile pnpm diperbarui. Tidak ada dependency baru untuk runtime game.
- README mendapat badge CI dan rilis terbaru. Panduan lengkap aplikasi ada di `docs/MOBILE-APP.md` (bahasa Indonesia): mengatur server (termasuk LAN), mengunduh APK dari Release, memasang dan memperbarui, PWA iOS, IPA unsigned, serta kunci sideload Android.

### 6. Pembersihan dan kerapian repo

- Hapus `public/control/` (tiga file panel legacy). Rute `/control` dan `/control/` diarahkan ke `/panel`; `/panel` tanpa `host.html` diarahkan ke `/games`, sehingga template tidak lagi butuh panel legacy. Tes dan dokumen yang menyebutnya diperbarui.
- Hapus SFX yang tidak pernah dipanggil di `themes/meme-battle` dan `themes/mbg-sawit`, beserta entri `sounds` yang tidak dipakai di `theme.json`. Musik latar tetap. Panggilan SFX yang ada tidak berubah.
- Hapus rencana/spek lama di `docs/superpowers/` yang membahas game yang sudah dihapus atau fitur yang sudah selesai (serbu-komentar, arena-neon, lari-kilat, upgrade semua game, tempel-live, ide game baru). Simpan spesifikasi dan rencana pekerjaan ini.
- Tambahkan `.superpowers/` ke `.gitignore` (catatan lokal agen).
- Bersihkan file `data/` lokal untuk game yang sudah dihapus (`arena-neon`, `lari-kilat`, `serbu-komentar`); `data/` tetap tidak di-commit. Data `mbg-sawit`, `meme-battle`, dan `settings.json` tidak disentuh.
- Rapikan `package.json`: nama package yang mewakili proyek (bukan `meme-battle`), versi dinaikkan, deskripsi, repository/homepage/bugs, keywords, dan script mobile. Perbarui lockfile.
- Rapikan `config.json` bawaan repo: theme default `mbg-sawit`, username TikTok pribadi dikosongkan; runtime pengguna di `data/settings.json` tetap menang.
- Perbarui `README.md` menjadi halaman depan yang rapi: ringkasan dua game, badge, daftar isi yang jelas, cara menjalankan, bagian aplikasi Android/iOS, dan tautan dokumen. Perbarui `AGENTS.md`, `DESIGN.md`, `CHANGELOG.md` agar sesuai struktur baru. Jangan menambah dokumen yang tidak dipakai.
- Branch kerja saat ini `meme-battle-foundation` berisi perubahan besar yang belum di-commit. Implementasi dilakukan di working tree ini; commit dan push ke `main` tetap langkah pengguna karena tidak ada kredensial push yang terverifikasi di lingkungan ini. Workflow baru berjalan setelah perubahan ada di GitHub.

## Batasan yang tidak boleh dilanggar

- UI, suara, game, dan dokumen pengguna berbahasa Indonesia; tanpa emoji, tanpa em dash, tanpa teks Vietnam di game.
- Teks kanvas overlay minimal 20px, safe zone `Kit.safe`, `?safe`, pause tab tersembunyi, batas DPR `2.6e6`, data penonton lewat `textContent` atau escaping.
- Tidak menambah dependency runtime game. `pnpm test` harus tetap lulus.
- `data/`, kunci, token (`signApiKey`, `controlToken`, `KIT_CONTROL_TOKEN`), dan aset `assets/raw/` tidak pernah di-commit.
- Aplikasi tidak memuat server Node di dalamnya dan tidak menghapus overlay/PWA yang sudah bekerja.
- Tombol pembaruan dan pembuka server tidak boleh muncul di overlay sehingga tidak terekam live.

## Non-goal

- Deploy otomatis server ke VPS, Cloudflare, atau Termux.
- Menjalankan Node/TikTok connector di dalam aplikasi iOS/Android.
- Auto-update native iOS, publish ke Play Store/App Store, atau TestFlight otomatis.
- Menulis ulang game menjadi native Kotlin/Swift.

## Keputusan yang diambil dan batasnya

- **Kunci tanda tangan Android**: satu keystore sideload yang di-commit, dipakai di semua build. Tidak perlu secrets; satu kali uninstal hanya bila nanti ganti ke kunci Play Store.
- **Alamat server**: tidak di-hardcode; pengguna mengisi alamat server di layar pembuka aplikasi. `APP_SERVER_URL` tetap tersedia sebagai isian awal opsional lewat variabel repo.
- **Server LAN**: kode server tidak diubah; dokumentasi menjelaskan `host`/`allowLan`/`KIT_ALLOW_LAN`. Bawaan repo tetap aman untuk localhost.
- **Pembersihan file**: `public/control/`, SFX tidak terpakai, rencana lama `docs/superpowers/`, dan file `data/` sisa game yang sudah dihapus akan dihapus. Bila ada yang ingin disimpan, sebutkan sebelum implementasi.
- **Push ke GitHub**: perubahan di-commit dan siap di-push dari working tree ini; push ke `main` dan menjalankan workflow di GitHub tetap dilakukan pengguna karena tidak ada kredensial push yang terverifikasi di lingkungan ini. Workflow baru berjalan setelah perubahan ada di GitHub.
