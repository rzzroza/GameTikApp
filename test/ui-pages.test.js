// Tes untuk halaman Game, Setelan, dan Server setelah perbaikan UI Studio Dark.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { freePort } from './helpers.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PWA = path.join(ROOT, 'public/pwa');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function request(port, { method = 'GET', path: p = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data, text: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function withServer(env, fn) {
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-pages-'));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir, KIT_PREVIEW: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  try {
    let ready = false;
    for (let i = 0; i < 150 && !ready; i++) {
      await wait(100);
      try { ready = (await request(port, { path: '/api/health' })).status === 200; } catch {}
    }
    assert.ok(ready, `server did not start:\n${out}`);
    await fn(port);
  } finally {
    child.kill('SIGTERM');
    await wait(200);
    try { child.kill('SIGKILL'); } catch {}
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

test('api/themes: accent bukan hex sah diabaikan, tidak diteruskan mentah', async () => {
  // Tema pihak ketiga bisa menulis nama warna, gradien, atau nilai rusak di colors.accent.
  // Nilai itu dipakai sebagai CSS custom property; meneruskannya mentah berarti
  // menyuntikkan teks sembarang ke dalam style halaman.
  const Theme = await import('../src/themes.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-theme-'));
  try {
    const make = (id, colors) => {
      fs.mkdirSync(path.join(dir, id), { recursive: true });
      fs.writeFileSync(path.join(dir, id, 'theme.json'), JSON.stringify({ name: id, colors }));
    };
    make('hex-enam', { accent: '#e05b8a' });
    make('hex-tiga', { accent: '#abc' });
    make('gradien', { accent: 'linear-gradient(90deg,red,blue)' });
    make('nama-warna', { accent: 'rebeccapurple' });
    make('bukan-string', { accent: 42 });
    make('tanpa-colors', undefined);

    const list = Theme.listThemes(dir).filter((t) => !t.template);
    const byId = Object.fromEntries(list.map((t) => [t.id, t.accent]));
    assert.equal(byId['hex-enam'], '#e05b8a');
    assert.equal(byId['hex-tiga'], '#abc');
    assert.equal(byId.gradien, null, 'gradien ditolak');
    assert.equal(byId['nama-warna'], null, 'nama warna ditolak');
    assert.equal(byId['bukan-string'], null, 'angka ditolak');
    assert.equal(byId['tanpa-colors'], null, 'tema tanpa colors tetap sah');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('api/themes: warna aksen tema ikut dikirim, tanpa membawa seluruh colors', async () => {
  // Kartu Game butuh satu warna untuk pita pratinjau. Mengirim seluruh `colors`
  // berarti membocorkan detail overlay (panel, glow) yang tidak dipakai halaman app.
  await withServer({}, async (port) => {
    const res = await request(port, { path: '/api/themes' });
    assert.equal(res.status, 200);
    const body = JSON.parse(res.text);
    assert.ok(Array.isArray(body.themes) && body.themes.length > 0, 'ada tema');
    for (const t of body.themes) {
      assert.ok('accent' in t, `${t.id} membawa accent`);
      if (t.accent !== null) assert.match(t.accent, /^#[0-9a-fA-F]{3,8}$/, `${t.id} accent berupa warna hex`);
      assert.ok(!('colors' in t), `${t.id} tidak membawa seluruh colors`);
      assert.ok(!('dir' in t), `${t.id} tidak membocorkan path folder`);
    }
    // Tema BITES punya accent #e05b8a di theme.json; harus sampai ke HTTP.
    const bites = body.themes.find((t) => t.id === 'bites');
    assert.equal(bites.accent.toLowerCase(), '#e05b8a');
  });
});

test('halaman Game: pita pratinjau memakai warna tema, bukan gradien karangan', () => {
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');

  // Pita pratinjau memberi "wajah" tiap game tanpa memuat gambar (APK sudah 133 MB).
  assert.match(js, /skin|ribbon|preview/i, 'kartu punya pita pratinjau');
  // Warnanya dari respons server, bukan konstanta di klien.
  assert.match(js, /theme\.accent|t\.accent/, 'warna diambil dari accent tema');

  // Label kapital ber-tracking lebar adalah salah satu tanda template. Dilarang.
  const upperTracked = /text-transform:\s*uppercase[^}]*letter-spacing|letter-spacing:\s*\.0\d*em[^}]*text-transform:\s*uppercase/;
  assert.doesNotMatch(css, upperTracked, 'tidak ada label kapital ber-tracking');

  // Pita pratinjau harus tetap memakai warna teks yang lolos kontras di atasnya:
  // judul kartu ada di permukaan kartu, bukan di dalam pita.
  assert.match(css, /\.game-card\s*\{[^}]*overflow:\s*hidden/, 'pita mengikuti sudut kartu');
  // Pita harus tipis: blok warna besar mengalahkan nama game dalam hierarki.
  const skin = css.match(/\.game-skin\s*\{([^}]*)\}/);
  assert.ok(skin, 'aturan .game-skin ada');
  const tinggi = Number((skin[1].match(/height:\s*(\d+)px/) || [])[1]);
  assert.ok(tinggi > 0 && tinggi <= 8, `pita setinggi ${tinggi}px, harus tipis (<= 8px)`);
});

test('halaman Setelan: grup terlipat, satu grup terbuka, dan bisa dibuka dengan keyboard', () => {
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');

  // 17 setelan terbuka sekaligus = beberapa layar gulir tanpa jalan pintas.
  assert.match(js, /document\.createElement\('details'\)/, 'grup setelan berupa <details> asli');
  // Harus SETIDAKNYA satu grup terbuka saat pertama dilihat. Kalau semuanya tertutup,
  // halaman terlihat kosong dan orang harus menebak mana yang dibuka dulu.
  // Diuji dari perilaku, bukan dari teks: cabang yang tidak pernah jalan tetap lolos
  // kalau yang diperiksa hanya regex "fold.open = true".
  const jumlahGrup = (js.match(/groups\.set\(name, \[\]\)/g) || []).length;
  assert.equal(jumlahGrup, 1, 'grup dikumpulkan sekali');
  const syarat = js.match(/if\s*\(([^)]*)\)\s*fold\.open\s*=\s*true/);
  assert.ok(syarat, 'ada syarat yang membuka grup');
  // Syaratnya harus bergantung pada isi: "belum ada grup tergambar".
  assert.match(syarat[1], /childElementCount|!fields\./, `grup pertama dibuka, syarat: ${syarat[1]}`);
  assert.match(js, /setting-group/, 'kelas grup dipertahankan');

  // Server mengirim pesan `settings` setiap kali ada nilai berubah, dan itu memanggil
  // render(). Sebelum diperbaiki, setiap perubahan membangun ulang seluruh daftar:
  // grup yang baru dibuka menutup sendiri, dan slider diganti di tengah seret.
  assert.match(js, /const render = \(paksa\)/, 'render menerima penanda paksa');
  const awalRender = js.indexOf('const render = (paksa)');
  const badan = js.slice(awalRender, js.indexOf('renderOutputs();', awalRender));
  // Cabang cepat harus keluar sebelum replaceChildren(); boleh berupa blok atau satu baris.
  assert.match(badan, /if\s*\(!paksa[\s\S]{0,80}return/, 'render biasa tidak membangun ulang DOM');
  assert.ok(badan.indexOf('replaceChildren') > badan.search(/if\s*\(!paksa/), 'replaceChildren terjadi setelah cabang cepat');
  assert.match(js, /syncValues/, 'nilai baru disalin ke kontrol yang sudah ada');  // <details> asli berarti keyboard dan pembaca layar bekerja tanpa JavaScript tambahan.
  assert.doesNotMatch(js, /addEventListener\('click'[\s\S]{0,80}setting-group/, 'tidak ada klik buatan untuk membuka grup');

  assert.match(css, /\.setting-group > summary\s*\{[^}]*min-height:\s*54px/, 'ringkasan grup jadi target sentuh');
  assert.match(css, /\.setting-group\[open\] > summary \.chev svg\s*\{[^}]*rotate\(180deg\)/, 'chevron berputar saat terbuka');
  const reduce = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduce, /\.setting-group > \.setting-grid\s*\{\s*animation:\s*none/, 'isi grup berhenti di reduced-motion');
});

test('halaman Server: port yang jarang diubah terlipat, status jaringan punya penanda', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/app.html'), 'utf8');
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');

  // Port hampir tidak pernah diubah dan mengganti port memutus koneksi.
  // Sebelumnya kartu port memakan 298px di atas lipatan.
  const portCard = html.match(/<details[^>]*id="portFold"[\s\S]*?<\/details>/);
  assert.ok(portCard, 'kartu port terlipat');
  assert.match(portCard[0], /id="portInput"/, 'input port tetap ada');
  assert.match(portCard[0], /Simpan port/, 'tombol simpan tetap ada');
  assert.match(portCard[0], /<summary/, 'punya ringkasan');

  // Status jaringan: penanda bentuk + teks, bukan warna saja.
  // Buta warna tidak boleh kehilangan informasi ini.
  assert.match(js, /lanState[\s\S]{0,400}(classList|dataset)/, 'status LAN diberi penanda');
  assert.match(css, /\.state-dot/, 'ada penanda titik status');
  for (const jenis of ['on', 'off']) {
    assert.match(css, new RegExp(`\\.state-dot\\[data-state="${jenis}"\\]`), `penanda ${jenis} bergaya`);
  }
});

test('halaman aplikasi: grup setelan tidak melebar di desktop', () => {
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');

  // Grid 2 kolom desktop: satu grup lipatan 820px membuat baris melebar tanpa guna
  // dan mendorong kartu lain ke bawah.
  const desktop = css.slice(css.indexOf('@media (min-width: 900px)'));
  assert.match(desktop, /#settingsFields\s*\{[^}]*grid-template-columns:\s*1fr 1fr/, 'grup setelan tersusun 2 kolom di desktop');
  assert.match(desktop, /section:has\(\.setting-group\)\s*\{[^}]*grid-column:\s*1 \/ -1/, 'kartu setelan memakai lebar penuh');
});

test('Beranda: ringkasan Detail diagnostik memenuhi target sentuh 44px', () => {
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');
  // Ringkasan ini tidak memakai kelas .fold, jadi tidak mewarisi tinggi 54px.
  // Sebelum diperbaiki tingginya 24px: terlalu kecil untuk disentuh dengan jempol.
  assert.match(css, /#diagDetails\s*>\s*summary\s*\{[^}]*min-height:\s*44px/, 'ringkasan diagnostik 44px');
  const aturan = css.match(/#diagDetails\s*>\s*summary\s*\{([^}]*)\}/)[1];
  assert.match(aturan, /display:\s*flex/, 'isi ringkasan ikut terpusat di kotak 44px');
});

test('halaman aplikasi: slider setelan memenuhi target sentuh 44px', () => {
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');
  // Slider tidak punya label pembungkus yang bisa diklik, jadi kotaknya sendiri
  // harus cukup tinggi. Sebelumnya 28px: sulit digeser dengan jempol.
  assert.match(css, /\.field input\[type="range"\]\s*\{[^}]*min-height:\s*44px/, 'slider 44px');
});

test('halaman Setelan: grup suara berdampingan, dan tidak ada setelan yang hilang', () => {
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');

  // Dua setelan volume bukan tentang host, tapi tetap soal suara. Sebelumnya keduanya
  // masuk "Tampilan dan overlay", sehingga nama grupnya menyesatkan.
  assert.match(js, /if \(\/\^\(voice\|[^)]*\)\/\.test\(id\)\) return 'Suara host'/, 'grup suara host tetap ada');
  assert.match(js, /\/Volume\$\/\.test\(id\)\) return 'Suara game'/, 'volume masuk grup suara, bukan tampilan');

  // Urutan baku menaruh dua grup suara berdampingan.
  const urutan = js.match(/const urutan = \[([^\]]+)\]/);
  assert.ok(urutan, 'ada urutan grup baku');
  const daftar = [...urutan[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(daftar, ['Otak AI', 'Suara host', 'Suara game', 'Tampilan dan overlay']);
  const iHost = daftar.indexOf('Suara host');
  const iGame = daftar.indexOf('Suara game');
  assert.equal(iGame - iHost, 1, 'dua grup suara bersebelahan');
});

test('halaman Server: tombol Buat token baru disembunyikan saat token dikunci konfigurasi', () => {
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');

  // API menolak /api/remote/token dengan 409 saat token berasal dari konfigurasi.
  // Tombol yang tetap tampil menjanjikan aksi yang pasti gagal, dan bertentangan
  // dengan teks tepat di bawahnya yang menyebut token tidak dapat diubah di sini.
  const badan = js.slice(js.indexOf('function initServer()'), js.indexOf('const copyText'));
  assert.doesNotMatch(badan, /tokenRegen/, 'tidak menyentuh tokenRegen sebelum state segar');

  const blok = js.slice(js.indexOf("for (const id of ['lanToggle'"), js.indexOf('const portInput'));
  assert.match(blok, /info\.tokenLocked/, 'memeriksa status kunci token');
  assert.match(blok, /regen\.hidden = true/, 'tombol disembunyikan saat terkunci');
  // Harus setelah loop, karena loop mengatur ulang hidden untuk mode remote.
  assert.ok(blok.indexOf('tokenLocked') > blok.indexOf('Boolean(info.remote)'), 'diputuskan setelah mode remote');
});

test('halaman aplikasi: salin yang gagal memberi tahu pengguna, bukan diam', () => {
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');
  const fn = js.slice(js.indexOf('const copyText'), js.indexOf('function render(info)'));
  // Jalur cadangan prompt sudah ada, tapi label tombol tidak berubah: pengguna
  // tidak tahu apakah teksnya tersalin atau harus menyalin sendiri.
  assert.match(fn, /catch/, 'ada jalur cadangan saat clipboard ditolak');
  assert.match(fn, /Salin manual/, 'label menyebut bahwa salin otomatis gagal');
  assert.match(fn, /setTimeout/, 'label kembali seperti semula');
});

test('gaya: nilai warna turunan memakai token, bukan ditulis ulang', () => {
  const css = fs.readFileSync(path.join(PWA, 'app.css'), 'utf8');
  const i = css.indexOf('}', css.indexOf(':root')) + 1;
  const badan = css.slice(i);

  // Sebelumnya #FF6B61, #FF9A8A, #FF7E6E, dan rgba(--accent) ditulis ulang di
  // 15 tempat, jadi mengubah token tidak mengubah tombol danger, tag, dan cincin.
  for (const [pola, token] of [
    [/#FF6B61/i, '--danger-soft'],
    [/#FF9A8A/i, '--accent-soft'],
    [/#FF7E6E/i, '--accent-hover'],
    [/rgba\(255, 107, 90, \.5\)/i, '--accent-a50'],
    [/rgba\(50, 215, 75, \.5\)/i, '--ok-a50'],
    [/rgba\(255, 69, 58, \.12\)/i, '--danger-bg'],
  ]) {
    assert.doesNotMatch(badan, pola, `warna mentah ${pola} masih ditulis langsung`);
    assert.match(css, new RegExp(`${token}:`), `token ${token} didefinisikan`);
    assert.match(badan, new RegExp(`var\\(${token}\\)`), `token ${token} dipakai`);
  }

  // Token mati tidak boleh ditinggal.
  for (const m of css.matchAll(/^\s+(--[a-z0-9-]+):/gm)) {
    const nama = m[1];
    if (['--bg', '--surface', '--surface-2', '--surface-3', '--ink', '--ink-soft', '--ink-muted',
         '--accent', '--accent-ink', '--ok', '--warn', '--danger', '--line', '--line-strong',
         '--control', '--radius', '--font', '--m-micro', '--m-fast', '--m-std', '--m-enter', '--ease'].includes(nama)) continue;
    assert.ok(badan.includes(`var(${nama})`) || css.includes(`var(${nama})`), `token ${nama} tidak terpakai`);
  }
});

test('Beranda: peringatan server membuat status "Perlu diperiksa", bukan "Semua normal"', () => {
  const js = fs.readFileSync(path.join(PWA, 'app.js'), 'utf8');

  // Server mengirim `warnings` di /api/diagnostics, tapi Beranda hanya memeriksa
  // dataWritable dan controlTokenSet. Data rusak atau folder tak bisa ditulis
  // dilaporkan "Semua normal", persis kebalikan dari yang sebenarnya.
  const blok = js.slice(js.indexOf('const bermasalah'), js.indexOf("verdict.textContent"));
  assert.match(blok, /diag\.warnings/, 'peringatan server ikut dihitung');
  assert.match(blok, /length\s*>\s*0/, 'peringatan yang tidak kosong dianggap masalah');
});
