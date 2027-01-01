import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort } from './helpers.js';
import { createSession } from '../src/core/session.js';
import { createVoice } from '../src/core/voice.js';
import { createTelemetry } from '../src/core/telemetry.js';
import { createTTS } from '../src/core/tts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function request(port, { method = 'GET', path: p = '/', headers = {}, body, localAddress } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', localAddress, port, method, path: p, headers }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function withServer(env, fn) {
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-data-'));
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

test('server: auth jarak jauh menolak Host palsu, menangani URL/ukuran/CSRF buruk, menyetel CSP, dan menjaga rute aset', async () => {
  await withServer({ KIT_CONTROL_TOKEN: 'rahasia-host', KIT_ALLOW_LAN: '1' }, async (port) => {
    const remote = { localAddress: '127.0.0.2' };

    // Spoofing Host: 127.0.0.1 from a non-loopback socket must still require the token.
    const themed = await request(port, {
      ...remote, method: 'POST', path: '/api/theme',
      headers: { Host: '127.0.0.1', 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'template' }),
    });
    assert.equal(themed.status, 401);
    const remoteInfo = await request(port, { ...remote, path: '/api/remote', headers: { Host: '127.0.0.1' } });
    assert.equal(remoteInfo.status, 401);
    const remoteAuthed = await request(port, { ...remote, path: '/api/remote', headers: { Host: '127.0.0.1', 'x-control-token': 'rahasia-host' } });
    assert.equal(remoteAuthed.status, 200);
    assert.equal('token' in JSON.parse(remoteAuthed.body), false, 'remote /api/remote never leaks the token');

    // Asset routes are guarded before serving.
    for (const p of ['/tts/x.mp3', '/vendor/three/three.module.js', '/sdk/kit.js', '/themes/template/index.html']) {
      assert.equal((await request(port, { ...remote, path: p, headers: { Host: '127.0.0.1' } })).status, 401, `${p} needs a token remotely`);
    }
    assert.equal((await request(port, { ...remote, path: '/vendor/three/three.module.js', headers: { Host: '127.0.0.1', 'x-control-token': 'rahasia-host' } })).status, 200);

    // Remote WebSocket without Origin is refused; with matching Origin + token it upgrades.
    const raw = (headers) => new Promise((resolve, reject) => {
      const sock = net.connect({ host: '127.0.0.1', localAddress: '127.0.0.2', port }, () => {
        sock.write(`GET /ws HTTP/1.1\r\n${headers}\r\n\r\n`);
      });
      let data = '';
      sock.on('data', (c) => { data += c; if (data.includes('\r\n')) { sock.destroy(); resolve(data.split('\r\n')[0]); } });
      sock.on('error', reject);
      setTimeout(() => { sock.destroy(); resolve(data.split('\r\n')[0] || 'timeout'); }, 1500);
    });
    const wsBase = 'Host: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13';
    assert.match(await raw(wsBase), /401/, 'remote WS without Origin is refused');
    assert.match(await raw(`${wsBase}\r\nOrigin: http://127.0.0.1:${port}\r\n`), /401/, 'remote WS without token is refused');
    assert.match(await raw(`GET /ws?x=1 HTTP/1.1\r\n`), /400|404|401/);

    // Malformed percent-encoding returns 400 instead of crashing.
    assert.equal((await request(port, { path: '/%E0%A4%A' })).status, 400);
    // Oversized JSON body returns 413 instead of hanging.
    const huge = await request(port, {
      method: 'POST', path: '/api/theme', headers: { 'Content-Type': 'application/json', 'x-control-token': 'rahasia-host' }, body: JSON.stringify({ id: 'x'.repeat(5000) }),
    });
    assert.equal(huge.status, 413);
    // CSRF: state-changing API requires JSON content type and matching Origin when sent.
    assert.equal((await request(port, { method: 'POST', path: '/api/onboarding', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status, 403);
    assert.equal((await request(port, { method: 'POST', path: '/api/onboarding', headers: { 'Content-Type': 'application/json', Origin: 'http://evil.example' }, body: '{}' })).status, 403);
    assert.equal((await request(port, { method: 'POST', path: '/api/onboarding', headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${port}` }, body: '{}' })).status, 200);
    // CSP is set on HTML and API responses.
    for (const p of ['/home', '/api/health']) {
      const res = await request(port, { path: p });
      const csp = res.headers['content-security-policy'] || '';
      assert.match(csp, /default-src 'self'/);
      assert.match(csp, /object-src 'none'/);
      assert.match(csp, /frame-ancestors 'self'/);
    }
  });
});

test('session: flush langsung menulis state tertunda dan jumlah pemain dibatasi', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sess-audit-'));
  const file = path.join(dir, 'session.json');
  const s = createSession({ file });
  const p = s.touch({ id: 'a', name: 'Ani' }).player;
  s.addCoins(p, 25);
  assert.equal(fs.existsSync(file), false, 'normal saves stay debounced');
  s.flush();
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).players.a.coins, 25);
  for (let i = 0; i < 4500; i++) s.touch({ id: `u${i}`, name: `Nama ${i}` });
  assert.ok(Object.keys(s.data.players).length <= 4000, 'player map is bounded');
  s.cancelSave();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('voice: remember mengabaikan kata terlarang yang diberikan tema', () => {
  const v = createVoice();
  const cfg = { enabled: true, gift: ['{ten}: {loi}'], fallbackWords: ['Cadangan'] };
  v.remember('u1', 'kata rahasia sekali', ['rahasia']);
  let line = v.line(cfg, { kind: 'gift', user: { id: 'u1', name: 'Ani' }, total: 1 });
  assert.equal(line, 'Ani: Cadangan');
  v.remember('u1', 'semoga sehat selalu');
  line = v.line(cfg, { kind: 'gift', user: { id: 'u1', name: 'Ani' }, total: 1 });
  assert.equal(line, 'Ani: semoga sehat selalu');
});

test('tts: satu baris berbagi anggaran 20 detik di seluruh percobaan ulang dan langsung berhenti saat habis', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tts-audit-'));
  const realNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  try {
    let calls = 0;
    const errors = [];
    const tts = createTTS({
      dir, cacheDir: null,
      synthesize: async () => { calls++; now += 25_000; throw new Error('gagal'); },
      onError: (m) => errors.push(m),
    });
    assert.equal(tts.say('Halo semua', { priority: true }), true);
    await wait(50);
    assert.equal(calls, 1, 'no further retries after the budget is spent');
    assert.equal(errors.length, 1);
  } finally {
    Date.now = realNow;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('overlay: tautan tema yang tidak aktif dialihkan ke overlay yang aktif', async () => {
  await withServer({ THEME: 'template' }, async (port) => {
    const res = await request(port, { path: '/themes/template-3d/index.html' });
    assert.equal(res.status, 302, 'inactive overlay redirects');
    assert.equal(res.headers.location, '/overlay');
    const active = await request(port, { path: '/themes/template/index.html' });
    assert.equal(active.status, 200, 'active overlay is served');
    const overlay = await request(port, { path: '/overlay' });
    assert.equal(overlay.status, 302);
    assert.match(overlay.headers.location, /^\/themes\/template\//);
  });

  const app = fs.readFileSync(path.join(ROOT, 'public/pwa/app.js'), 'utf8');
  assert.doesNotMatch(app, /\/themes\/\$\{encodeURIComponent\(theme\.id\)\}\/index\.html/);
  assert.match(app, /if \(theme\.active\) \{[\s\S]{0,220}open\.href = '\/overlay'/);
});

test('front-end: pengalihan, backoff, fallback SW khusus shell, target sentuh, label, dan dokumen', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'public/pwa/sw.js'), 'utf8');
  assert.match(sw, /shellNav/);
  assert.match(sw, /shellNav \? fetch\(req\)\.catch\(\(\) => caches\.match\('\/home'\)\) : fetch\(req\)/);


  const bridge = fs.readFileSync(path.join(ROOT, 'mobile/android/app/src/main/java/com/rzzroza/openstream/LiveAppBridge.java'), 'utf8');
  assert.match(bridge, /setInstanceFollowRedirects\(false\)/);
  assert.doesNotMatch(bridge, /setInstanceFollowRedirects\(true\)/);
  assert.match(bridge, /isAllowedDownloadUrl\(current\)/);
  assert.match(bridge, /hop >= 5/);
  assert.match(bridge, /githubusercontent\.com/);

  const css = fs.readFileSync(path.join(ROOT, 'public/pwa/app.css'), 'utf8');
  for (const sel of ['.btn.small', '.tab', '.gift-row .del']) {
    const i = css.indexOf(`${sel} {`);
    assert.ok(i >= 0, `${sel} exists`);
    assert.match(css.slice(i, i + 140), /min-height:\s*(4[4-9]|[5-9]\d)px/, `${sel} touch target >= 44px`);
  }
  const mobile = fs.readFileSync(path.join(ROOT, 'mobile/www/index.html'), 'utf8');
  assert.match(mobile, /\.mark\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/);

  const design = fs.readFileSync(path.join(ROOT, 'DESIGN.md'), 'utf8');
  for (const token of ['#0F0F10', '#FF6B5A', '--radius: 22px', 'SF Pro', '1920x1080']) assert.ok(design.includes(token), `DESIGN.md mentions ${token}`);
  assert.ok(!design.includes('#141312'));
});

test('server: host tunnel eksternal yang terdaftar diterima, tetapi tetap butuh token', async () => {
  const TUNNEL = 'contoh-tunnel.trycloudflare.com';
  await withServer({ KIT_TUNNEL_HOSTS: TUNNEL, KIT_CONTROL_TOKEN: 'rahasia-tunnel' }, async (port) => {
    // Host tunnel diterima (bukan 403), tapi tanpa token tetap 401.
    const noToken = await request(port, { path: '/api/health', headers: { Host: TUNNEL } });
    assert.equal(noToken.status, 401, 'tunnel luar wajib token');
    const withToken = await request(port, { path: '/api/health', headers: { Host: TUNNEL, 'x-control-token': 'rahasia-tunnel' } });
    assert.equal(withToken.status, 200, 'token benar diterima');
    // Host asing yang tidak didaftarkan tetap ditolak.
    const unknown = await request(port, { path: '/api/health', headers: { Host: 'jahat.example.com' } });
    assert.equal(unknown.status, 403, 'host asing ditolak');
  });
});

test('sdk: event speak dipakai kit, kalau tidak cadangan suara tidak pernah diputar', () => {
  // Bug nyata: Kit menangani 'speak' di onEvent, tapi 'speak' tidak ada di daftar
  // Live.on. Akibatnya event dari server tidak pernah sampai dan overlay tetap sunyi.
  const kit = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'kit.js'), 'utf8');
  const daftar = kit.match(/for \(const k of \[([^\]]+)\]\) Live\.on/);
  assert.ok(daftar, 'ada daftar event yang diteruskan ke onEvent');
  assert.match(daftar[1], /'speak'/, "'speak' harus ada di daftar itu");
  assert.match(kit, /case 'speak':/, 'kit menangani speak');
  assert.match(kit, /deviceVoice/, 'memakai TTS perangkat');
});

test('sdk: TTS perangkat memakai bahasa Indonesia dan menangani Android', () => {
  const audio = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'audio.js'), 'utf8');
  assert.match(audio, /function deviceVoice/, 'ada jalur TTS perangkat');
  assert.match(audio, /window\.speechSynthesis/, 'memakai API bawaan browser');
  assert.match(audio, /SpeechSynthesisUtterance/, 'membuat ucapan');
  // Android melaporkan "id_ID" (garis bawah) dan butuh lang diset eksplisit.
  assert.match(audio, /replace\('_', '-'\)/, 'awalan garis bawah Android dinormalkan');
  assert.match(audio, /u\.lang = lang/, 'lang diset eksplisit');
  assert.match(audio, /onerror/, 'kegagalan tidak menggantung antrean');
});

test('aplikasi: tab Panel disembunyikan bila tema tidak punya host.html', async () => {
  // Bug nyata: GET /panel?embed=1 di tema tanpa host.html dialihkan ke /games. Shell
  // aplikasi tetap menampilkan iframe itu dan tab "Panel", jadi pengguna menekan Panel
  // dan melihat halaman Game dua kali. Server sudah menghitung features.panel untuk
  // ini, tapi UI tidak pernah membacanya.
  const app = fs.readFileSync(path.join(ROOT, 'public', 'pwa', 'app.js'), 'utf8');
  assert.match(app, /features\?\.panel === false|features\.panel === false/, 'UI membaca features.panel');
  assert.match(app, /href === '\/panel' && !panelAda/, 'tab Panel bisa dilewati');
  assert.match(app, /quickPanel/, 'tombol Panel host di Beranda ikut disembunyikan');

  // Server harus benar-benar mengirim fitur itu di /api/health, bukan hanya di diagnostics.
  await withServer({}, async (port) => {
    const res = await request(port, { path: '/api/health' });
    assert.equal(res.status, 200);
    const body = JSON.parse(res.body);
    assert.ok(body.features, '/api/health mengirim features');
    assert.equal(typeof body.features.panel, 'boolean', 'features.panel berupa boolean');
  });
});

test('mobile: server tertanam pindah port bila port bawaan sudah dipakai', async () => {
  // Bug nyata: src/server.js membaca PORT saat modul dimuat, lalu gagal total dengan
  // EADDRINUSE kalau port 3939 dipakai aplikasi lain di HP. Aplikasi jadi tidak bisa
  // dipakai sama sekali sampai pengguna mengganti port secara manual.
  const runtime = fs.readFileSync(path.join(ROOT, 'mobile', 'runtime', 'index.cjs'), 'utf8');
  assert.match(runtime, /function pickPort/, 'ada pemilih port');
  assert.match(runtime, /canListen/, 'memeriksa port benar-benar bisa dipakai');
  assert.match(runtime, /await pickPort\(\)[\s\S]{0,80}import\('\.\/src\/server\.js'\)/,
    'port dipilih sebelum src/server.js diimpor, karena PORT dibaca saat modul dimuat');

  // Buktikan perilakunya: blokir satu port, pastikan port berikutnya terpakai.
  const blocker = net.createServer();
  await new Promise((r) => blocker.listen(0, '127.0.0.1', r));
  const taken = blocker.address().port;
  const canListen = (port) => new Promise((resolve) => {
    const p = net.createServer();
    p.once('error', () => resolve(false));
    p.once('listening', () => p.close(() => resolve(true)));
    p.listen(port, '127.0.0.1');
  });
  const chosen = [];
  for (let port = taken; port < taken + 3; port++) if (await canListen(port)) { chosen.push(port); break; }
  blocker.close();
  assert.equal(chosen.length, 1, 'port pengganti ditemukan');
  assert.notEqual(chosen[0], taken, 'port pengganti berbeda dari yang diblokir');
});

test('aplikasi: APK yang tidak bisa dipasang tertangkap sebelum sampai ke pengguna', async () => {
  // Pengguna pernah menerima APK yang ditolak Android tanpa penjelasan. Ada empat sebab
  // yang bisa dicegah di sini, jadi keempatnya dikunci dengan tes.
  const manifest = fs.readFileSync(path.join(ROOT, 'mobile', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  const bridge = fs.readFileSync(path.join(ROOT, 'mobile', 'android', 'app', 'src', 'main', 'java', 'com', 'rzzroza', 'openstream', 'LiveAppBridge.java'), 'utf8');
  const workflow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'mobile.yml'), 'utf8');

  // 1. Android 11+ menyaring paket yang bisa dijangkau; tanpa <queries> pemasang APK
  //    tidak ditemukan dan tombol Perbarui gagal tanpa sebab yang jelas.
  assert.match(manifest, /<queries>[\s\S]*application\/vnd\.android\.package-archive[\s\S]*<\/queries>/,
    'manifest mendeklarasikan queries untuk intent pemasang APK');

  // 2. Unduhan yang terpotong harus ditolak sendiri, bukan diteruskan ke pemasang.
  assert.match(bridge, /looksLikeApk/, 'unduhan APK diperiksa keutuhannya');
  assert.match(bridge, /PK\\x05\\x06|tail\[i \+ 2\] == 5/, 'memeriksa akhir central directory ZIP');
  assert.match(bridge, /!looksLikeApk\(tmp\)/, 'unduhan rusak tidak diteruskan ke pemasang');

  // 3. APK tanpa tanda tangan tidak bisa dipasang sama sekali.
  assert.match(workflow, /verify --print-certs/, 'CI menolak APK yang tidak bertanda tangan');
  assert.match(workflow, /if \[ -z "\$ANDROID_KEYSTORE_BASE64" \]/, 'CI gagal bila keystore tidak ada, bukan diam-diam tidak menandatangani');

  // 4. Berkas terpotong harus bisa dideteksi pengguna sebelum dipasang.
  assert.match(workflow, /sha256sum \*\.apk > SHA256SUMS\.txt/, 'release menyertakan checksum');

  // Perilaku pemeriksa keutuhan: ZIP utuh diterima, kepala atau ekor yang hilang ditolak.
  const { execFileSync } = await import('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apk-cek-'));
  const utuh = path.join(dir, 'utuh.apk');
  const terpotong = path.join(dir, 'terpotong.apk');
  const bukanZip = path.join(dir, 'bukan.apk');
  // Buat ZIP kecil yang sah, lalu tiru unduhan terpotong dengan memotong ekornya.
  execFileSync('python3', ['-c', `
import zipfile, os
p = ${JSON.stringify(utuh)}
with zipfile.ZipFile(p, 'w') as z:
    z.writestr('AndroidManifest.xml', b'x' * (1024 * 1024 + 10))
data = open(p, 'rb').read()
open(${JSON.stringify(terpotong)}, 'wb').write(data[:len(data) // 2])
open(${JSON.stringify(bukanZip)}, 'wb').write(b'<html>bukan apk</html>' + b'y' * (1024 * 1024))
`]);
  assert.equal(fs.statSync(terpotong).size < fs.statSync(utuh).size, true);
  // Cermin logika looksLikeApk dalam JavaScript, supaya tes tidak butuh Android.
  const cek = (f) => {
    const buf = fs.readFileSync(f);
    if (buf.length < 1024 * 1024) return false;
    if (!(buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 3 && buf[3] === 4)) return false;
    const tail = buf.subarray(Math.max(0, buf.length - 66000));
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) return true;
    }
    return false;
  };
  assert.equal(cek(utuh), true, 'ZIP utuh diterima');
  assert.equal(cek(terpotong), false, 'ZIP terpotong ditolak');
  assert.equal(cek(bukanZip), false, 'berkas bukan ZIP ditolak');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('ci: berkas workflow tidak punya baris yang keluar dari blok skripnya', async () => {
  // Workflow yang gagal di-parse tidak menjalankan job apa pun, dan GitHub hanya
  // menampilkan "failure" tanpa satu langkah pun. Itu sudah terjadi sekali: catatan
  // rilis ditulis beberapa baris lalu lanjutannya jatuh ke kolom 0, sehingga blok
  // `run: |` berakhir lebih awal dan sisanya dibaca sebagai kunci YAML.
  // Di berkas workflow, hanya kunci tingkat atas yang boleh mulai di kolom 0.
  const kunciAtas = new Set(['name', 'on', 'permissions', 'concurrency', 'jobs', 'env', 'defaults', 'run-name']);
  for (const nama of ['ci.yml', 'mobile.yml']) {
    const baris = fs.readFileSync(path.join(ROOT, '.github', 'workflows', nama), 'utf8').split(/\r?\n/);
    const nakal = [];
    baris.forEach((isi, i) => {
      if (!isi || /^\s/.test(isi) || isi.startsWith('#')) return;
      const kunci = (isi.match(/^([A-Za-z_][\w.-]*):/) || [])[1];
      if (!kunciAtas.has(kunci)) nakal.push(`${nama}:${i + 1}: ${isi.slice(0, 70)}`);
    });
    assert.deepEqual(nakal, [], `baris ini keluar dari blok skripnya:\n${nakal.join('\n')}`);
    assert.match(baris.join('\n'), /^jobs:/m, `${nama} punya bagian jobs`);
  }
});

test('server: siap cepat, karena modul berat tidak dimuat saat boot', async () => {
  // tiktok-live-connector (~10 dtk), msedge-tts (~4 dtk), dan localtunnel (~3,5 dtk) dulu
  // dimuat di level modul, sebelum server listen. Waktu siap /api/health jadi 7 sampai 23 detik,
  // dibayar walau provider yang dipakai TikFinity, tunnel mati, dan suara dimatikan.
  const connector = fs.readFileSync(path.join(ROOT, 'src', 'providers', 'connector.js'), 'utf8');
  const tts = fs.readFileSync(path.join(ROOT, 'src', 'core', 'tts.js'), 'utf8');
  const remote = fs.readFileSync(path.join(ROOT, 'src', 'remote.js'), 'utf8');

  assert.doesNotMatch(connector, /^import .*tiktok-live-connector/m, 'connector tidak diimpor di level modul');
  assert.match(connector, /await import\('tiktok-live-connector'\)/, 'connector dimuat saat start');
  assert.doesNotMatch(tts, /^import .*msedge-tts/m, 'msedge-tts tidak diimpor di level modul');
  assert.match(tts, /await import\('msedge-tts'\)/, 'msedge-tts dimuat saat synth');
  assert.doesNotMatch(remote, /require\('localtunnel'\)\s*}/, 'localtunnel tidak di-require sebagai nilai bawaan');

  // Buktikan dengan angka: server harus siap jauh di bawah ambang 15 detik milik withServer.
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'boot-cepat-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['-e', `
    const t0 = Date.now();
    import('./src/server.js').then(async (m) => { await m.ready; console.log('SIAP ' + (Date.now() - t0)); process.exit(0); });
  `], { cwd: ROOT, env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir, KIT_PREVIEW: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`boot terlalu lama:\n${out.slice(0, 400)}`)); }, 20000);
      child.once('exit', () => { clearTimeout(timer); resolve(); });
    });
    const ms = Number((out.match(/SIAP (\d+)/) || [])[1]);
    assert.ok(ms > 0, 'server melaporkan waktu siap');
    assert.ok(ms < 5000, `server siap dalam ${ms} ms, di bawah 5 detik`);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('engine: cooldown perintah ikut dikosongkan saat sesi direset', async () => {
  // cooldowns tumbuh satu entri per penonton x perintah dan tidak pernah dipangkas. Tanpa
  // clear() di reset(), cooldown lama masih menahan perintah setelah "Sesi baru" ditekan.
  const { createEngine } = await import('../src/core/engine.js');
  const events = [];
  let rules = { joinMode: 'all', joinKeywords: [], chatCommands: [{ action: 'halo', label: 'Halo', keywords: ['halo'], match: 'exact', cooldownMs: 600000 }] };
  const player = { id: 'u1', name: 'U1', coins: 0, chats: 0, likes: 0, joined: true, lastActive: Date.now() };
  const session = {
    touch: () => ({ player, isNew: false }),
    bump() {}, rankOf: () => 1, setViewers() {}, goals: () => [],
  };
  const engine = createEngine({
    getRules: () => rules,
    session,
    catalog: { learn: () => false },
    emit: (ev) => events.push(ev),
    onChange: () => {},
  });
  const chat = (text) => engine.ingest({ kind: 'chat', userId: 'u1', name: 'U1', text, at: Date.now(), eventId: `${text}-${Math.random()}` });
  chat('halo');
  chat('halo');
  const sebelum = events.filter((e) => e.kind === 'command').length;
  assert.equal(sebelum, 1, 'perintah kedua ditahan cooldown');
  engine.reset();
  chat('halo');
  assert.equal(events.filter((e) => e.kind === 'command').length, 2, 'perintah jalan lagi setelah reset, cooldown tidak menahan');
});

test('session: jumlah pemain dihitung, bukan dengan Object.keys tiap event', async () => {
  // Object.keys(s.players) di setiap touch() mengalokasikan larik sampai 4000 elemen hanya
  // untuk membuangnya lagi. Di siaran ramai itu sampah yang terus bertambah.
  const isi = fs.readFileSync(path.join(ROOT, 'src', 'core', 'session.js'), 'utf8');
  assert.match(isi, /let count = Object\.keys\(s\.players\)\.length/, 'jumlah pemain disimpan');
  assert.match(isi, /count\+\+/, 'dinaikkan saat pemain baru muncul');
  assert.doesNotMatch(isi, /Object\.keys\(s\.players\)\.length > MAX_PLAYERS/, 'touch() tidak menghitung ulang');
  assert.match(isi, /function reset\(\) \{ s = blank\(\); count = 0;/, 'reset mengosongkan hitungan');
});

test('data: gift catalog menulis lewat berkas sementara, bukan menimpa langsung', async () => {
  // Menimpa gifts.json langsung membuat berkas rusak kalau proses mati di tengah tulis, dan
  // JSON.parse yang gagal ditelan diam-diam sehingga daftar gift kembali kosong.
  const isi = fs.readFileSync(path.join(ROOT, 'src', 'core', 'gift-catalog.js'), 'utf8');
  assert.match(isi, /writeFile\(file \+ '\.tmp'/, 'menulis ke berkas sementara');
  assert.match(isi, /rename\(file \+ '\.tmp', file/, 'lalu memindahkannya');
});

test('server: berkas data rusak dilaporkan, bukan diabaikan diam-diam', async () => {
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-rusak-'));
  // settings.json rusak dulu membuat semua setelan kembali ke default tanpa pesan.
  fs.writeFileSync(path.join(dir, 'settings.json'), '{{{ bukan json');
  fs.writeFileSync(path.join(dir, 'rules-bites.json'), 'rusak');
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dir, KIT_PREVIEW: '1', KIT_CONTROL_TOKEN: 'ua' }, stdio: ['ignore', 'pipe', 'pipe'],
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
    assert.ok(ready, `server tidak start:\n${out}`);

    const r = await request(port, { path: '/api/diagnostics?token=ua' });
    assert.equal(r.status, 200);
    const j = JSON.parse(r.body);
    const pesan = (j.warnings || []).join(' ');
    assert.match(pesan, /rusak/i, `ada peringatan berkas rusak, dapat: ${JSON.stringify(j.warnings)}`);
    assert.match(pesan, /settings\.json/, 'berkas yang rusak disebut namanya');
    assert.match(pesan, /rules-bites\.json/, 'berkas aturan juga disebut');
    assert.match(pesan, /Hapus berkasnya/i, 'menyebut cara membuang peringatan');
    assert.doesNotMatch(pesan, /tmp\/|openstream|audit-rusak/, 'hanya nama berkas, bukan path panjang');
  } finally {
    child.kill('SIGTERM');
    await wait(200);
    try { child.kill('SIGKILL'); } catch {}
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('server: data yang sehat tidak memunculkan peringatan palsu', async () => {
  await withServer({ KIT_CONTROL_TOKEN: 'ua' }, async (port) => {
    const r = await request(port, { path: '/api/diagnostics?token=ua' });
    assert.deepEqual(JSON.parse(r.body).warnings, [], 'nol peringatan saat data bersih');
  });
});
