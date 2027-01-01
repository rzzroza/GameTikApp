import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildNumberFromTag, pickApkAsset, checkUpdate, isAllowedApkUrl, formatBytes, progressLine } from '../public/pwa/app-update.js';

const ROOT = path.join(import.meta.dirname, '..');

const repo = 'rzzroza/OpenStream';
const asset = (name) => ({ name, browser_download_url: `https://github.com/${repo}/releases/download/v2.0.0-build.7/${name}` });

test('app-update: nomor build diambil dari tag rilis', () => {
  assert.equal(buildNumberFromTag('v2.0.0-build.12'), 12);
  assert.equal(buildNumberFromTag('2.0.0-build.3'), 3);
  assert.equal(buildNumberFromTag('v1.0.0'), null);
  assert.equal(buildNumberFromTag(''), null);
});

test('app-update: memilih APK yang cocok dengan ABI perangkat, fallback ke universal', () => {
  const release = {
    tag_name: 'v2.0.0-build.7',
    assets: [
      { name: 'notes.txt', browser_download_url: `https://github.com/${repo}/releases/download/v2.0.0-build.7/notes.txt` },
      asset('openstream-2.0.0-build.7-arm64-v8a.apk'),
      asset('openstream-2.0.0-build.7-armeabi-v7a.apk'),
    ],
  };
  assert.equal(pickApkAsset(release, 'arm64-v8a').name, 'openstream-2.0.0-build.7-arm64-v8a.apk');
  assert.equal(pickApkAsset(release, 'armeabi-v7a').name, 'openstream-2.0.0-build.7-armeabi-v7a.apk');
  assert.equal(pickApkAsset(release, 'x86_64'), null);
  const withUniversal = { assets: [...release.assets, asset('openstream-2.0.0-build.7.apk')] };
  assert.equal(pickApkAsset(withUniversal, 'x86_64').name, 'openstream-2.0.0-build.7.apk');
  assert.equal(pickApkAsset(withUniversal, 'arm64-v8a').name, 'openstream-2.0.0-build.7-arm64-v8a.apk');
  assert.equal(pickApkAsset({ assets: [{ name: 'x.apk', browser_download_url: 'http://evil.example/x.apk' }] }), null);
});

test('app-update: membandingkan build terbaru dengan build terpasang', () => {
  const release = {
    tag_name: 'v2.0.0-build.12',
    assets: [asset('openstream-2.0.0-build.12-arm64-v8a.apk')],
  };
  assert.equal(checkUpdate(11, release, 'arm64-v8a').available, true);
  assert.equal(checkUpdate(12, release, 'arm64-v8a').available, false);
  assert.equal(checkUpdate(13, release, 'arm64-v8a').available, false);
  assert.equal(checkUpdate(11, release, 'armeabi-v7a').available, false);
  assert.equal(checkUpdate(11, { tag_name: 'v2.0.0-build.12', assets: [] }).available, false);
});

test('app-update: URL pemasangan harus APK rilis dari repo yang dikonfigurasi', () => {
  const url = `https://github.com/${repo}/releases/download/v2.0.0-build.12/openstream-2.0.0-build.12-arm64-v8a.apk`;
  assert.equal(isAllowedApkUrl(url, repo), true);
  assert.equal(isAllowedApkUrl(url, 'someone/other'), false);
  assert.equal(isAllowedApkUrl(`https://github.com/${repo}/releases/download/v1/a.exe`, repo), false);
  assert.equal(isAllowedApkUrl(`https://evil.example/${repo}/releases/download/v1/a.apk`, repo), false);
});

test('app-update: versi terpasang lebih baru dari rilis terlihat tidak dilaporkan "terbaru"', () => {
  // Kasus nyata 2026-12-28: build.14 terpasang, build.14 masih draft,
  // sehingga /releases/latest mengembalikan build.8. Aplikasi harus menyadari
  // bahwa ia lebih baru, bukan mengklaim sudah terbaru.
  const draftBehind = { tag_name: 'v2.0.0-build.8', assets: [{ name: 'openstream-2.0.0-build.8-arm64-v8a.apk', browser_download_url: 'https://github.com/rzzroza/OpenStream/releases/download/v2.0.0-build.8/openstream-2.0.0-build.8-arm64-v8a.apk' }] };
  const c = checkUpdate(14, draftBehind, 'arm64-v8a');
  assert.equal(c.available, false);
  assert.equal(c.latestBuild, 8);
  assert.ok(14 > c.latestBuild, 'aplikasi harus mendeteksi dirinya lebih baru dari rilis yang terlihat');
});

test('app-update: rilis yang lebih baru tetap terdeteksi', () => {
  const newer = { tag_name: 'v2.0.0-build.16', assets: [{ name: 'openstream-2.0.0-build.16-arm64-v8a.apk', browser_download_url: 'https://github.com/rzzroza/OpenStream/releases/download/v2.0.0-build.16/openstream-2.0.0-build.16-arm64-v8a.apk' }] };
  const c = checkUpdate(14, newer, 'arm64-v8a');
  assert.equal(c.available, true);
  assert.equal(c.latestBuild, 16);
});

test('app-update: penanda "Nanti" dibersihkan saat rilis berubah, dan kode pembersihnya bisa jalan', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public/pwa/app-update.js'), 'utf8');

  // Bug: pembersih penanda "Nanti" diletakkan di init(), tempat `latest` masih null,
  // sehingga syaratnya tidak pernah benar dan kode itu tidak pernah jalan. Penanda
  // versi lama menumpuk di localStorage, dan rilis berikutnya bisa ikut tersembunyi.
  const initBadan = js.slice(js.indexOf('function init()'), js.indexOf('window.OpenStreamUpdate'));
  assert.doesNotMatch(initBadan, /latest\?\.tag\s*&&\s*readDismissed\(\)/, 'pembersih tidak bergantung pada latest yang masih null');

  // Pembersih harus berada setelah `latest` diisi, di dalam check().
  const posisiLatest = js.indexOf('latest = checkUpdate(');
  const posisiBersih = js.indexOf('localStorage.removeItem(DISMISS_KEY)');
  assert.ok(posisiLatest > 0 && posisiBersih > posisiLatest, 'pembersih jalan setelah latest terisi');

  // Dan syaratnya harus membandingkan dua tag, bukan hanya keberadaan.
  const syarat = js.slice(posisiLatest, posisiBersih);
  assert.match(syarat, /readDismissed\(\)\s*!==\s*latest\.tag/, 'hanya membersihkan kalau tag berbeda');
});

test('app-update: pembaruan dengan kunci tanda tangan berbeda dijelaskan, bukan gagal diam', () => {
  const java = fs.readFileSync(path.join(ROOT, 'mobile/android/app/src/main/java/com/rzzroza/openstream/LiveAppBridge.java'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'public/pwa/app-update.js'), 'utf8');

  // Android menolak APK dengan kunci berbeda, dan pesannya tidak menyebut sebabnya.
  // Tanpa pemeriksaan sendiri, pengguna hanya melihat "aplikasi tidak terpasang".
  assert.match(java, /signatureMatches\s*\(/, 'ada pemeriksaan kecocokan sertifikat');
  assert.match(java, /getPackageArchiveInfo/, 'sertifikat APK unduhan dibaca');
  assert.match(java, /GET_SIGNING_CERTIFICATES/, 'sertifikat aplikasi terpasang dibaca');
  assert.match(java, /signatureMismatch/, 'status khusus dikirim ke halaman');
  const urut = java.indexOf('looksLikeApk(tmp)') < java.indexOf('signatureMatches(tmp)');
  assert.ok(urut, 'pemeriksaan utuh ZIP sebelum pemeriksaan sertifikat');

  // Halaman harus menerjemahkan status itu menjadi kalimat yang bisa ditindaklanjuti.
  assert.match(js, /signatureMismatch/, 'halaman menangani status kunci berbeda');
  const cabang = js.slice(js.indexOf("state === 'signatureMismatch'"), js.indexOf("state === 'installFailed'"));
  assert.match(cabang, /hapus aplikasi|pasang ulang/i, 'pesannya menyebut langkah yang harus dilakukan');
  assert.match(cabang, /installBtn\.disabled = false/, 'tombol tidak tertinggal nonaktif');
});

test('app-update: tombol tidak tertinggal nonaktif setelah dialog pemasangan dibatalkan', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public/pwa/app-update.js'), 'utf8');

  // Android tidak melaporkan hasil dialog pemasangan. Kalau pengguna membatalkannya,
  // status 'ready' menonaktifkan tombol tanpa ada yang mengaktifkannya kembali.
  const cabang = js.slice(js.indexOf("state === 'ready'"), js.indexOf("state === 'downloadFailed'"));
  assert.match(cabang, /setTimeout/, 'ada batas waktu untuk mengaktifkan tombol kembali');
  assert.match(cabang, /installBtn\.disabled = false/, 'tombol bisa dicoba lagi');
  assert.match(js, /clearTimeout\(readyTimer\)/, 'timer lama dibersihkan agar tidak menimpa status baru');
});

// ---------- Kemajuan unduhan ----------
// Keluhan nyata: APK 133 MB diunduh tanpa satu pun angka. Tombol berubah jadi
// "Mengunduh…" lalu diam sampai 30 menit, dan tidak ada cara membedakan
// "masih jalan" dari "sudah mati". Ini yang harus dijawab.

test('app-update: ukuran berkas dibaca dalam satuan yang bisa dibaca manusia', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(999), '999 B');
  assert.equal(formatBytes(1024), '1,0 KB');
  assert.equal(formatBytes(133 * 1024 * 1024), '133,0 MB');
  assert.equal(formatBytes(null), '');
  assert.equal(formatBytes(-5), '');
  assert.equal(formatBytes(Number.NaN), '');
});

test('app-update: baris kemajuan menyebut jumlah terunduh, total, kecepatan, dan sisa waktu', () => {
  const done = 42 * 1024 * 1024;
  const total = 133 * 1024 * 1024;
  const line = progressLine({ done, total, startedAt: 0, now: 30_000 });

  assert.match(line, /42,0 MB/, 'jumlah yang sudah terunduh');
  assert.match(line, /133,0 MB/, 'total yang harus diunduh');
  assert.match(line, /31%/, 'persentase');
  assert.match(line, /MB\/s/, 'kecepatan');
  assert.match(line, /sisa/, 'perkiraan sisa waktu');
});

test('app-update: kemajuan tanpa total tetap berguna, tidak menampilkan NaN', () => {
  // Sebagian server tidak mengirim Content-Length. Persentase tidak mungkin,
  // tapi jumlah terunduh dan kecepatan tetap harus tampil.
  const line = progressLine({ done: 8 * 1024 * 1024, total: 0, startedAt: 0, now: 8000 });
  assert.doesNotMatch(line, /NaN|undefined|Infinity/);
  assert.match(line, /8,0 MB/);
  assert.match(line, /MB\/s/);
});

test('app-update: unduhan yang berhenti diam dikatakan berhenti, bukan dibiarkan menggantung', () => {
  // Tanpa ini, layar tetap menampilkan "Mengunduh…" selamanya walau koneksi mati.
  const js = fs.readFileSync(path.join(ROOT, 'public/pwa/app-update.js'), 'utf8');
  assert.match(js, /STALL_MS/, 'ada batas diam');
  assert.match(js, /onProgress/, 'halaman menerima kemajuan dari sisi Android');
  // Setiap kemajuan harus menunda peringatan diam, bukan membiarkan timer lama jalan.
  const cabang = js.slice(js.indexOf('onProgress('), js.indexOf('onNative('));
  assert.match(cabang, /armStall\(\)/, 'timer diam direset tiap kemajuan masuk');
  assert.match(js, /Unduhan berhenti|berhenti menerima data/i, 'ada kalimat yang menyatakan unduhan berhenti');
});

test('app-update: sisi Android melaporkan kemajuan, bukan hanya mulai dan selesai', () => {
  const java = fs.readFileSync(path.join(ROOT, 'mobile/android/app/src/main/java/com/rzzroza/openstream/LiveAppBridge.java'), 'utf8');
  assert.match(java, /onProgress/, 'mengirim kemajuan ke halaman');
  assert.match(java, /getContentLengthLong|getContentLength/, 'membaca total dari header');
  // Kemajuan tidak boleh dikirim tiap byte: itu membanjiri WebView.
  assert.match(java, /PROGRESS_STEP|progressStep|% 1024|1_000_000/, 'dibatasi agar tidak tiap byte');
});

test('app-update: halaman tahu unduhan masih berjalan setelah halaman dimuat ulang', () => {
  // Android bisa membuang WebView saat unduhan 133 MB berjalan. Tanpa ini,
  // halaman baru menampilkan tombol "Perbarui" seolah tidak terjadi apa-apa.
  const java = fs.readFileSync(path.join(ROOT, 'mobile/android/app/src/main/java/com/rzzroza/openstream/LiveAppBridge.java'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'public/pwa/app-update.js'), 'utf8');
  assert.match(java, /getUpdateState/, 'sisi Android menyimpan status unduhan');
  assert.match(js, /getUpdateState/, 'halaman menanyakannya saat mulai');
});

test('app-update: kegagalan unduhan dibedakan, tidak semua disebut "periksa koneksi"', () => {
  const java = fs.readFileSync(path.join(ROOT, 'mobile/android/app/src/main/java/com/rzzroza/openstream/LiveAppBridge.java'), 'utf8');
  // HTTP 404 dan ruang penyimpanan penuh bukan masalah koneksi. Menyuruh
  // pengguna "periksa koneksi" untuk keduanya membuat mereka mencoba selamanya.
  assert.match(java, /httpFailed|HTTP /, 'kegagalan HTTP dilaporkan terpisah');
  assert.match(java, /storageFailed|ruang|penyimpanan/i, 'kegagalan penyimpanan dilaporkan terpisah');
});

test('app-update: sisi Android lolos pemeriksaan tipe dasar yang tidak tertangkap tes teks', () => {
  // Dua kesalahan nyata di sesi ini, keduanya lolos dari tes teks dan hanya
  // tertangkap saat berkas ini benar-benar dikompilasi.
  const java = fs.readFileSync(path.join(ROOT, 'mobile/android/app/src/main/java/com/rzzroza/openstream/LiveAppBridge.java'), 'utf8');
  assert.doesNotMatch(java, /new byte\s*\(/, 'array Java memakai [], bukan ()');
  // Variabel yang diubah di dalam loop tidak boleh dipakai di lambda.
  const lambda = java.slice(java.indexOf('FileProvider.getUriForFile'), java.indexOf('private static long contentLength'));
  assert.doesNotMatch(lambda, /saveUpdateState\([^)]*\bdone\b/, 'variabel loop tidak dipakai di dalam lambda');
});

test('app-update: setiap status kegagalan dari Android punya kalimat sendiri di halaman', () => {
  const java = fs.readFileSync(path.join(ROOT, 'mobile/android/app/src/main/java/com/rzzroza/openstream/LiveAppBridge.java'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'public/pwa/app-update.js'), 'utf8');
  // Setiap status yang mungkin dikirim harus punya cabang di halaman, kalau tidak
  // tombol berhenti di "Mengunduh…" tanpa penjelasan apa pun.
  for (const state of ['downloadFailed', 'storageFailed', 'signatureMismatch', 'installFailed', 'ready']) {
    assert.match(js, new RegExp(`state === '${state}'`), `halaman menangani ${state}`);
  }
  assert.match(js, /httpFailed/, 'kegagalan HTTP punya cabang sendiri');
  // Status harus diteruskan apa adanya, bukan disamarkan jadi "gagal unduh".
  const fail = java.slice(java.indexOf('private void failDownload'), java.indexOf('private void downloadAndInstall'));
  assert.doesNotMatch(fail, /startsWith\("httpFailed"\)\s*\?/, 'status HTTP tidak dipetakan jadi downloadFailed');
});
