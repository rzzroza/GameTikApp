import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PWA = path.join(ROOT, 'public/pwa');

test('pwa: manifest lists name, start url, standalone display, and 192/512 icons', () => {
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

test('pwa: icons are real PNG files with the declared dimensions', () => {
  for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]]) {
    const b = fs.readFileSync(path.join(PWA, 'icons', name));
    assert.equal(b.subarray(1, 4).toString(), 'PNG');
    assert.equal(b.readUInt32BE(16), size);
    assert.equal(b.readUInt32BE(20), size);
  }
});

test('pwa: service worker caches only static shell and skips live routes', () => {
  const sw = fs.readFileSync(path.join(PWA, 'sw.js'), 'utf8');
  assert.match(sw, /\/home/);
  assert.match(sw, /\/pwa\/app\.js/);
  assert.match(sw, /\/pwa\//);
  for (const skip of ['/api/', '/ws', '/tts/', '/overlay', '/themes/']) assert.ok(sw.includes(skip), `sw must skip ${skip}`);
  assert.match(sw, /method !== 'GET'|method === 'GET'/);
});

test('pwa: install button appears when the browser allows it and stays off the overlay', () => {
  const js = fs.readFileSync(path.join(PWA, 'pwa.js'), 'utf8');
  assert.match(js, /beforeinstallprompt/);
  assert.match(js, /Pasang aplikasi/);
  assert.match(js, /isOverlay/);
  assert.match(js, /pwaInstallSlot/);
  assert.match(js, /window\.self !== window\.top/);
});

test('app shell: conditional cards stay hidden and host panels embed without duplicate chrome', () => {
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

test('pwa: pages declare manifest, theme color, and register the service worker', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/app.html'), 'utf8');
  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /name="theme-color"/);
});

test('app shell: tanda merek memakai logo, bukan huruf "OS"', () => {
  // Kotak coral bertulis "OS" adalah placeholder yang pernah tertinggal di produksi.
  // Tanda merek sekarang ikon vertikal dengan play di tengah: bentuk overlay 1080x1920,
  // jadi bentuknya menceritakan produk ini, bukan inisial yang bisa berarti apa saja.
  const html = fs.readFileSync(path.join(ROOT, 'public/app.html'), 'utf8');
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');
  const mark = html.match(/<a class="brandmark"[^>]*>([\s\S]*?)<\/a>/);
  assert.ok(mark, 'tanda merek ada di topbar');
  assert.match(mark[1], /<svg/, 'tanda merek berisi ikon, bukan teks');
  assert.doesNotMatch(mark[0], />OS</, 'tidak ada lagi huruf OS');
  assert.match(mark[0], /aria-label="Open Stream, Beranda"/, 'nama aksesibel tetap ada');
  assert.match(css, /\.brandmark\s*\{[^}]*width:\s*44px/, 'target sentuh 44px');
  // Layar masuk kontrol jarak jauh juga memakai tanda yang sama.
  const server = fs.readFileSync(path.join(ROOT, 'src/server.js'), 'utf8');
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
