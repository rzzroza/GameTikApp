// Tes regresi untuk perbaikan di sisi overlay (klien), memakai sumber berkas karena
// perilakunya hanya berjalan di browser tanpa bundler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baca = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const fx = baca('public/sdk/fx.js');
const kit = baca('public/sdk/kit.js');
const live2d = baca('public/sdk/live2d.js');
const audio = baca('public/sdk/audio.js');
const hud = baca('public/sdk/hud.js');
const sw = baca('public/pwa/sw.js');
const scene3d = baca('public/sdk/scene3d.js');

test('fx: ada plafon total partikel, bukan hanya per panggilan', () => {
  assert.match(fx, /const CAP = \d+/, 'tidak ada plafon total');
  assert.match(fx, /items\.length >= CAP/, 'emit tidak memeriksa plafon');
  assert.match(fx, /items\.length < CAP; i\+\+/, 'loop emit tidak berhenti di plafon');
  assert.match(fx, /Math\.min\(CAP, o\.count/, 'rain tidak dibatasi plafon');
});

test('fx: glow tidak memakai shadowBlur dan memakai sprite yang di-cache', () => {
  assert.ok(!/ctx\.shadowBlur = sz \* 3/.test(fx), 'shadowBlur per partikel masih dipakai');
  assert.match(fx, /glowSprite\(/, 'tidak ada sprite glow');
  assert.match(fx, /glowCache/, 'sprite glow tidak di-cache');
  // Cache penuh harus membuang satu entri, bukan mengosongkan semuanya.
  assert.match(fx, /glowCache\.delete\(glowCache\.keys\(\)\.next\(\)\.value\)/, 'cache dikosongkan saat penuh');
  assert.ok(!/glowCache\.clear\(\)/.test(fx), 'glowCache.clear() membuang seluruh sprite');
  // Gradien memakai warna asli dan bucket dijepit: rgba(256,256,256) menggeser glow terang,
  // dan warna hex yang dikuantisasi bukan "r,g,b" sah sehingga addColorStop melempar.
  // Penjepitan diperiksa khusus pada baris glowKey: pola tanpa jangkar juga cocok dengan
  // baris `sah` di glowSprite, sehingga membalik penjepitan glowKey saja tetap lolos tes.
  assert.match(fx, /glowKey = \(c\) =>[^\n]*Math\.min\(255, Math\.max\(0/, 'bucket warna glowKey tidak dijepit di 0..255');
  assert.match(fx, /rgba\(\$\{sah\},1\)/, 'gradien tidak memakai warna yang sudah divalidasi');
});

test('fx: draw memakai kelompok per layer, bukan memindai seluruh daftar', () => {
  assert.match(fx, /const layers = \{/, 'tidak ada kelompok layer');
  assert.match(fx, /function group\(\)/, 'tidak ada pengelompokan');
  assert.match(fx, /for \(const it of layers\[layer\]/, 'draw masih memindai seluruh items');
});

test('kit: frame dijeda saat tab tersembunyi', () => {
  assert.match(kit, /document\.hidden/, 'tab tersembunyi tidak dijeda');
});

test('live2d: Pixi tidak memasang ticker sendiri sehingga fps scene.json berlaku', () => {
  assert.match(live2d, /autoStart: false/, 'ticker Pixi masih otomatis');
  assert.match(live2d, /app\.renderer\.render\(app\.stage\)/, 'tidak ada render manual dari frame()');
});

test('live2d: konteks WebGL hilang menghentikan render tanpa membuang model', () => {
  assert.match(live2d, /contextLost = true/, 'tidak ada penanda konteks hilang');
  assert.match(live2d, /if \(!contextLost\) \{/, 'renderer tetap menggambar ke konteks mati');
  // Penjangkaran diperiksa dulu: kalau penandanya hilang, slice(-1, ...) menghasilkan string
  // kosong dan tes akan lolos justru ketika kode yang dijaganya sudah tidak ada.
  const a = live2d.indexOf('glWatch = setInterval');
  const b = live2d.indexOf('function cfgFromHosts');
  assert.ok(a > 0 && b > a, 'penanda watchContext tidak ditemukan');
  assert.ok(!/destroy\(\)/.test(live2d.slice(a, b)), 'watchContext membuang model saat konteks hilang');
});

test('audio: node audio dilepas setelah selesai', () => {
  assert.match(audio, /src\.onended = \(\) =>/, 'GainNode/BufferSource tidak dilepas');
  assert.match(audio, /el\.src = ''; el\.load\(\)/, 'sumber media tidak dilepas');
});

test('hud: lastWords dibatasi dan dibersihkan saat reset', () => {
  assert.match(hud, /lastWords\.size > \d+/, 'lastWords tidak dibatasi');
  assert.match(hud, /lastWords\.clear\(\)/, 'reset tidak membersihkan lastWords');
});

test('sw: kegagalan satu berkas tidak membatalkan seluruh install', () => {
  assert.ok(!/c\.addAll\(SHELL\)/.test(sw), 'addAll masih dipakai (semua-atau-tidak-sama-sekali)');
  assert.match(sw, /SHELL\.map\(\(u\) => c\.add\(u\)\.catch/, 'permintaan shell tidak per-URL');
});

test('scene3d: frustum culling hanya dimatikan untuk mesh ber-skeleton', () => {
  const awal = scene3d.indexOf('if (o.isSkinnedMesh) o.frustumCulled = false');
  assert.ok(awal > 0, 'pengecualian mesh ber-skeleton hilang');
  // Seluruh blok traverse: tidak boleh ada penetapan frustumCulled tanpa syarat isSkinnedMesh.
  const blok = scene3d.slice(Math.max(0, scene3d.lastIndexOf('m.traverse((o) => {', awal)), scene3d.indexOf('for (const mat of', awal));
  const kode = blok.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  const tanpaSyarat = kode.split('\n').filter((l) => /^\s*[a-z.]*\.?frustumCulled\s*=\s*false/.test(l));
  assert.equal(tanpaSyarat.length, 0, `masih ada frustumCulled tanpa syarat: ${tanpaSyarat.join(' | ')}`);
  assert.match(kode, /if \(o\.isSkinnedMesh\) o\.frustumCulled = false/, 'mesh ber-skeleton kehilangan pengecualiannya');
});

test('scene3d: placeholder melepas geometri dan materialnya saat pemain keluar', () => {
  assert.match(scene3d, /g\.userData\.owned = true/, 'placeholder tidak ditandai milik sendiri');
  assert.match(scene3d, /o\.geometry\?\.dispose\(\)/, 'geometri tidak di-dispose');
  assert.match(scene3d, /\.forEach\(\(m\) => m\?\.dispose\(\)\)/, 'material tidak di-dispose');
});
