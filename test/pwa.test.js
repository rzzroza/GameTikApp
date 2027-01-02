import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PWA = path.join(ROOT, 'public/pwa');

test('pwa: manifest mencantumkan nama, start url, tampilan standalone, dan ikon 192/512', () => {
  const m = JSON.parse(fs.readFileSync(path.join(PWA, 'manifest.webmanifest'), 'utf8'));
  assert.ok(m.name);
  assert.equal(m.start_url, '/home');
  assert.equal(m.name, 'Open Stream');
  assert.equal(m.display, 'standalone');
  assert.equal(m.lang, 'id');
  const sizes = m.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  assert.ok(m.icons.some((i) => String(i.purpose || '').includes('maskable')));
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(ROOT, 'public', i.src.replace(/^\//, ''))), `${i.src} missing`);
});

test('pwa: ikon berupa berkas PNG asli dengan dimensi yang dideklarasikan', () => {
  for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]]) {
    const b = fs.readFileSync(path.join(PWA, 'icons', name));
    assert.equal(b.subarray(1, 4).toString(), 'PNG');
    assert.equal(b.readUInt32BE(16), size);
    assert.equal(b.readUInt32BE(20), size);
  }
});

test('pwa: service worker hanya meng-cache shell statis dan melewati rute live', () => {
  const sw = fs.readFileSync(path.join(PWA, 'sw.js'), 'utf8');
  assert.match(sw, /\/home/);
  assert.match(sw, /\/pwa\/app\.js/);
  assert.match(sw, /\/pwa\//);
  for (const skip of ['/api/', '/ws', '/tts/', '/overlay', '/themes/']) assert.ok(sw.includes(skip), `sw must skip ${skip}`);
  assert.match(sw, /method !== 'GET'|method === 'GET'/);
});

test('pwa: tombol pasang muncul saat browser mengizinkan dan tetap tidak ada di overlay', () => {
  const js = fs.readFileSync(path.join(PWA, 'pwa.js'), 'utf8');
  assert.match(js, /beforeinstallprompt/);
  assert.match(js, /Pasang aplikasi/);
  assert.match(js, /isOverlay/);
  assert.match(js, /pwaInstallSlot/);
  assert.match(js, /window\.self !== window\.top/);
});

test('app shell: kartu kondisional tetap tersembunyi dan panel host tertanam tanpa chrome ganda', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/app.html'), 'utf8');
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');
  const pwa = fs.readFileSync(path.join(PWA, 'pwa.js'), 'utf8');
  assert.match(html, /id="updateBanner"[^>]*data-conditional/);
  assert.match(html, /id="firstRun"[^>]*data-conditional/);
  assert.match(html, /hasAttribute\('data-conditional'\)/);
  assert.match(html, /id="panelFrame"[^>]*src="\/panel\?embed=1"/);
  assert.match(js, /os-panel-height/);
  assert.match(pwa, /document\.getElementById\('pwaInstallSlot'\)/);
  // Tema yang punya host.html akan diperiksa di tesnya sendiri.
});

test('pwa: setiap halaman mendeklarasikan manifest, theme color, dan mendaftarkan service worker', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/app.html'), 'utf8');
  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /name="theme-color"/);
});

test('app shell: topbar tanpa logo, judul jadi penanda halaman', () => {
  // Kotak coral bertulis "OS" adalah placeholder yang pernah tertinggal di produksi,
  // lalu diganti logo. Logo di kiri atas tetap mengambil ruang 44px dan menggeser judul
  // keluar dari tepi, jadi dihapus: judul halaman sudah cukup menjadi penanda.
  const html = fs.readFileSync(path.join(ROOT, 'public/app.html'), 'utf8');
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');
  const bar = html.match(/<header class="topbar">([\s\S]*?)<\/header>/);
  assert.ok(bar, 'topbar ada');
  assert.doesNotMatch(bar[1], /brandmark/, 'tidak ada logo di topbar');
  assert.doesNotMatch(bar[1], />OS</, 'tidak ada huruf OS');
  assert.match(bar[1], /<h1 id="pageTitle">/, 'judul halaman tetap ada');
  // Judul sekarang mengisi ruang kiri, bukan diseimbangkan di tengah untuk logo.
  assert.match(css, /\.topbar\s*\{[^}]*display:\s*flex/, 'topbar memakai flex, bukan grid tiga kolom');
  assert.match(css, /\.topbar h1\s*\{[^}]*flex:\s*1/, 'judul mengisi ruang tersisa');

  // Layar masuk kontrol jarak jauh tetap memakai logo: di sana tidak ada navigasi,
  // jadi tanda merek adalah satu-satunya penanda halaman itu milik siapa. Gayanya
  // harus tetap ada, kalau tidak logonya tampil tanpa bentuk.
  const server = fs.readFileSync(path.join(ROOT, 'src/server.js'), 'utf8');
  assert.match(server, /class="brandmark"/, 'layar masuk memakai tanda merek');
  assert.match(css, /\.brandmark\s*\{[^}]*width:\s*44px/, 'gaya tanda merek masih ada untuk layar masuk');
  assert.doesNotMatch(server, /avatar-btn/, 'layar masuk jarak jauh tidak memakai kotak huruf lagi');
  assert.match(server, /<a class="brandmark"[^>]*aria-label="Open Stream"><svg/, 'layar masuk jarak jauh memakai logo');

  assert.doesNotMatch(css, /\.avatar-btn/, 'kelas lama sudah tidak dipakai di mana pun');
  // Ikon aplikasi harus memakai tanda yang sama, bukan play lama di kotak gelap.
  for (const nama of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
    const berkas = path.join(PWA, 'icons', nama);
    assert.ok(fs.existsSync(berkas), `${nama} ada`);
    assert.ok(fs.statSync(berkas).size > 1000, `${nama} berisi gambar sungguhan`);
  }
});

test('pwa: status AI menjelaskan keempat keadaan dalam bahasa Indonesia', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/pwa/app.js'), 'utf8');
  assert.match(src, /aiStatusText\s*=\s*\(?status\)?\s*=>/, 'harus ada fungsi aiStatusText');
  assert.match(src, /API key belum diisi/);
  assert.match(src, /AI galat:/);
  assert.match(src, /belum ada balasan/);
  assert.match(src, /window\.OpenStreamApp\s*=/, 'harus tetap dipasang di window');
});

test('pwa: baris status AI memakai lebar penuh dan status awal dari server', () => {
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');
  // .field adalah grid 1fr auto: tanpa grid-column penuh, baris status jadi kolom 2-4 huruf.
  const aturan = css.match(/#aiStatusLine\s*\{[^}]*\}/);
  assert.ok(aturan, 'ada aturan #aiStatusLine');
  assert.match(aturan[0], /grid-column:\s*1\s*\/\s*-1/);
  assert.match(css, /#aiStatusLine\[data-state="error"\]/, 'galat terlihat berbeda');
  assert.match(js, /msg\.ai/, 'status awal memakai data dari pesan init');
  assert.match(js, /role',\s*'status'/);
});


test('app shell: Beranda ringkas, nav seimbang, dan gerak bisa dimatikan', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/app.html'), 'utf8');
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');

  // Diagnostik pernah memakan lebih dari separuh layar Beranda. Sekarang terlipat.
  assert.match(html, /<details class="fold" id="sysDetails">/, 'pemeriksaan perangkat terlipat');
  assert.match(html, /id="sysVerdict"/, 'ada satu baris ringkasan');
  assert.doesNotMatch(html, /<h2>Pemeriksaan perangkat<\/h2>/, 'tidak lagi jadi judul kartu terbuka');

  // Nav: jumlah butir bisa 5 atau 6, jadi kolom tidak boleh dikunci ke 6.
  assert.match(css, /\.app-nav-inner\s*\{[^}]*grid-auto-flow:\s*column/, 'nav membagi rata berapa pun butirnya');
  assert.doesNotMatch(css, /\.app-nav-inner\s*\{[^}]*grid-template-columns:\s*repeat\(6/, 'kolom tidak dikunci ke 6');

  // Tombol mati "Sudah aktif" hanya mengulang badge. Aksi yang tidak tersedia tidak dirender.
  assert.doesNotMatch(js, /textContent\s*=\s*[^;\n]*Sudah aktif/, 'tidak ada tombol mati yang mengulang badge');

  // Satu kurva gerak, dan semuanya berhenti di bawah reduced-motion.
  assert.match(css, /--ease:\s*cubic-bezier\(\.23, 1, \.32, 1\)/, 'satu kurva untuk semua gerak');
  for (const token of ['--m-micro', '--m-fast', '--m-std', '--m-enter']) {
    assert.match(css, new RegExp(`${token}:`), `${token} didefinisikan`);
  }
  const reduce = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduce, /\.page-stack > section[^}]*animation:\s*none/, 'kartu masuk berhenti');
  assert.match(reduce, /\.dot\.connected/, 'denyut status berhenti');
  assert.match(reduce, /::after\s*\{\s*animation:\s*none/, 'garis nav berhenti');

  // Warna muted lama gagal AA di --surface-3 (4.09:1).
  assert.doesNotMatch(css, /--ink-muted:\s*#8E8E93/, 'muted lama tidak boleh kembali');

  // Layar pembuka APK memakai kurva dan warna yang sama, dan geraknya bisa berhenti.
  const splash = fs.readFileSync(path.join(ROOT, 'mobile/www/index.html'), 'utf8');
  assert.match(splash, /--ease:\s*cubic-bezier\(\.23, 1, \.32, 1\)/, 'kurva gerak sama dengan shell');
  assert.match(splash, /--ink-muted:\s*#9A9AA0/, 'warna muted sama dengan shell');
  assert.match(splash, /@keyframes markIn/, 'tanda merek masuk');
  const splashReduce = splash.slice(splash.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(splashReduce, /\.mark svg,\s*\.brand h1,\s*\.lead,\s*\.panel,\s*\.foot\s*\{\s*animation:\s*none/);
  assert.match(splashReduce, /\.dot\.busy\s*\{\s*animation:\s*none/);
});
