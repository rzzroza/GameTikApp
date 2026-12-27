# Aplikasi mobile Live Game

Panduan ini menjelaskan server game, aplikasi Android, PWA iOS, IPA unsigned, dan kunci sideload Android. Aplikasi mobile adalah jendela WebView yang terhubung ke server Node. Server tetap menjalankan game, koneksi TikTok LIVE, WebSocket, TTS, dan penyimpanan data. Server bisa berjalan di VPS, komputer, laptop, atau HP Android lewat Termux.

## Arsitektur singkat

```text
TikTok LIVE -> server Node (VPS / PC / Termux)
                    |
                    | HTTP + WebSocket
                    v
        Aplikasi Android (APK) / PWA iOS / browser
```

Aplikasi tidak membawa server Node dan tidak menyimpan aturan game di dalam APK. Perubahan tema, aturan game, suara, atau tampilan di server langsung terlihat di aplikasi begitu halaman dimuat ulang. Pembaruan aplikasi hanya diperlukan bila shell aplikasi atau pemeriksa pembaruan berubah.

## Menyiapkan server

Server membutuhkan Node.js 20 atau lebih baru.

```bash
pnpm install
pnpm start
```

Bawaan repo:

- `host`: `127.0.0.1`
- `port`: `3939`
- `allowLan`: `false`
- `theme`: `mbg-sawit`
- `tiktokUsername`: kosong

Isi username TikTok dan pengaturan lain lewat panel host, atau langsung di `data/settings.json` saat server berhenti. `data/settings.json` menimpa nilai bawaan `config.json` dan tidak di-commit.

### Server di VPS dengan HTTPS

Gunakan domain dan reverse proxy seperti Caddy agar browser dan PWA bisa memakai HTTPS:

```text
game.contoh.id {
    reverse_proxy 127.0.0.1:3939
}
```

Biarkan server mendengar di `127.0.0.1:3939` di belakang proxy. Di aplikasi Android, isi alamat server dengan `https://game.contoh.id`.

### Server di jaringan lokal (LAN)

HP dan komputer harus berada di jaringan Wi-Fi yang sama. Ubah pengaturan server agar bisa dijangkau perangkat lain:

- `host` diisi `0.0.0.0` (atau `::`), lalu `allowLan` diisi `true`, atau
- jalankan server dengan env `KIT_ALLOW_LAN=1`, atau
- isi `host` dengan alamat LAN komputer, misalnya `192.168.1.10`. Alamat ini otomatis diizinkan.

Contoh alamat di aplikasi Android:

```text
http://192.168.1.10:3939
```

Catatan keamanan: `allowLan` membuka server untuk perangkat di jaringan yang sama. Pakai hanya di jaringan lokal tepercaya. Bila perlu, isi `controlToken` di `config.json` atau env `KIT_CONTROL_TOKEN` agar panel host meminta token. Masukkan token yang sama di layar pembuka aplikasi atau di tautan `/games?token=...`.

### Server di HP Android lewat Termux

Jika server dan aplikasi berada di HP yang sama:

```bash
pkg install nodejs
pnpm install
pnpm start
```

Lalu isi alamat server `http://127.0.0.1:3939` di aplikasi. Bawaan `127.0.0.1` dan `allowLan: false` sudah cukup. Termux lebih rapuh untuk live panjang dan tidak tersedia di iPhone.

## Aplikasi Android

### Mengunduh dan memasang APK

1. Buka halaman rilis GitHub repo ini: `https://github.com/duycuf/tiktok-live-kit/releases`.
2. Pada rilis terbaru, unduh aset `live-game-2.0.0-build.N.apk`.
3. Buka berkas APK di HP. Bila diminta, izinkan pemasangan dari browser atau pengelola berkas.
4. Buka aplikasi **Live Game**, isi alamat server, lalu tekan **Buka game**.

Bawaan APK:

- Nama aplikasi: Live Game
- Package: `com.duycuf.livegame`
- Izin: INTERNET dan REQUEST_INSTALL_PACKAGES
- Alamat server: diisi pengguna, disimpan di SharedPreferences aplikasi
- Aplikasi membuka `<server>/games` dan menyimpan token host opsional untuk sesi berikutnya

### Isian alamat awal lewat GitHub Actions

Variabel repo `APP_SERVER_URL` (Settings > Secrets and variables > Actions > Variables) boleh diisi alamat server agar layar pembuka langsung menampilkan alamat tersebut sebagai isian awal. Nilai ini hanya bawaan, pengguna tetap bisa menggantinya di layar pembuka.

### Pembaruan dari dalam aplikasi

Setiap push ke `main` yang menyentuh berkas mobile, web, tema, server, atau workflow akan menjalankan workflow **Mobile app**:

1. Menjalankan tes.
2. Membangun APK release baru dengan `versionCode` dari nomor run GitHub dan `versionName` seperti `2.0.0-build.12`.
3. Menerbitkan GitHub Release bertag `v2.0.0-build.12` dengan aset APK `live-game-2.0.0-build.12.apk`.
4. Membangun IPA unsigned di job macOS sebagai artifact workflow.

Di halaman `/games` dan panel host (`/panel`), aplikasi Android memeriksa rilis terbaru secara otomatis (hasil disimpan 6 jam) dan menampilkan tombol **Perbarui aplikasi** bila ada build lebih baru. Tombol itu mengunduh APK dari GitHub, membuka pemasang Android, lalu versi baru terpasang di atas versi lama tanpa menghapus alamat server.

Bila Android meminta izin pemasangan, buka pengaturan izin aplikasi, aktifkan **Izinkan dari sumber ini**, lalu kembali dan tekan **Perbarui aplikasi** lagi. Tombol **Ganti server** membuka layar pembuka lokal tanpa menghapus pengaturan game di server. Tombol pembaruan dan ganti server tidak pernah tampil di overlay agar tidak terekam saat live.

Di browser biasa, PWA, dan iOS, pemeriksa pembaruan diam total.

## iOS

### PWA (jalur utama)

1. Buka alamat server di Safari.
2. Tekan tombol **Bagikan**.
3. Pilih **Tambah ke Layar Utama**.
4. Jalankan dari ikon di layar utama. Tampilan berjalan layar penuh tanpa bilah alamat.

PWA membutuhkan HTTPS atau `localhost`. Pembaruan halaman mengikuti server.

### IPA unsigned (AltStore / Sideloadly)

Jika ingin aplikasi native di iOS, unduh artifact `ios-ipa-build-N` dari tab Actions workflow **Mobile app** atau terbaru di halaman workflow:

`https://github.com/duycuf/tiktok-live-kit/actions/workflows/mobile.yml`

Pasang IPA unsigned lewat AltStore atau Sideloadly. Keduanya menandatangani ulang IPA dengan Apple ID pengguna. Dengan Apple ID gratis, aplikasi biasanya berlaku sekitar 7 hari dan perlu dipasang ulang. Tidak ada pembaruan otomatis di iOS; untuk memperbarui IPA, unduh artifact baru dan pasang ulang.

IPA unsigned tidak bisa dipasang langsung tanpa alat penandatanganan karena tidak ada tanda tangan Apple.

## Kunci sideload Android

Semua APK release ditandatangani dengan satu keystore self-signed yang di-commit di repo:

- Berkas: `mobile/android/keystore/sideload.keystore`
- Alias: `sideload`
- Store password dan key password: `livegame-sideload`
- Lokasi di Gradle: `mobile/android/app/build.gradle`

Kunci ini khusus untuk sideload dan pembaruan antar-build repo ini, bukan untuk Google Play Store. Jangan pakai kunci ini untuk aplikasi lain. Bila nanti pindah ke Play Store, buat kunci baru dan terima satu kali uninstal pada pengguna lama.

## Build dan pengujian lokal

Build APK dan IPA dijalankan otomatis di GitHub Actions. Hindari build APK di HP Android yang tidak stabil. Di komputer pengembang, sinkronisasi proyek native bisa dijalankan dengan:

```bash
pnpm mobile:config
pnpm mobile:sync
```

`mobile:sync` menjalankan `tools/write-app-config.mjs` lalu `npx cap sync`. Proyek native Android ada di `mobile/android`, iOS di `mobile/ios` dengan Swift Package Manager.

Untuk menjalankan seluruh tes:

```bash
pnpm test
```

## Troubleshooting

| Masalah | Periksa |
|---|---|
| Aplikasi tidak bisa membuka server | Pastikan server berjalan, HP dan komputer satu jaringan, `host`/`allowLan` sudah benar, dan alamat memakai `http://` atau `https://` yang tepat. |
| `403 Forbidden host` | `allowLan` belum aktif atau `host` belum diisi alamat yang dipakai HP. Lihat bagian LAN. |
| `Token host salah atau belum diisi` | Isi `controlToken` di layar pembuka aplikasi atau tautan `/games?token=...`, sama dengan `controlToken`/`KIT_CONTROL_TOKEN` di server. |
| Tombol Perbarui aplikasi tidak muncul | Pastikan aplikasi dibuka dari APK Android, bukan browser. Tekan **Periksa pembaruan**. Pastikan sudah ada rilis `v2.0.0-build.N` dengan aset APK. |
| Pemasangan pembaruan ditolak | Izinkan instalasi dari Live Game, lalu coba lagi. Pastikan APK berasal dari rilis repo ini. |
| IPA iOS tidak bisa dipasang | IPA unsigned harus ditandatangani ulang lewat AltStore atau Sideloadly. |
| Workflow mobile gagal di iOS | Cek log job `ios`. Kegagalan iOS tidak menggagalkan rilis APK Android. |
| Layar aplikasi putih | Periksa log server dan pastikan alamat server masih hidup. Tekan **Ganti server** untuk memilih alamat lain. |
