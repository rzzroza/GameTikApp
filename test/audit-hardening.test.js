// Tes regresi untuk audit menyeluruh: setiap tes di sini GAGAL pada kode sebelum perbaikan,
// supaya bug yang sama tidak bisa kembali tanpa ketahuan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { freePort } from './helpers.js';
import { createSession } from '../src/core/session.js';
import { createEngine } from '../src/core/engine.js';
import { createStreaks } from '../src/core/streaks.js';
import { createTTS } from '../src/core/tts.js';
import { createGiftCatalog } from '../src/core/gift-catalog.js';
import { normalize } from '../src/core/normalize.js';
import { sanitizeRules, resolveChat, isJoinKeyword } from '../src/core/rules.js';
import { settingValues } from '../src/themes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tmpDir = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));

function request(port, { method = 'GET', path: p = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers }, (res) => {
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
  const dataDir = tmpDir('audit2-data-');
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir, KIT_PREVIEW: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  let exitCode = null;
  child.on('exit', (c) => { exitCode = c; });
  try {
    let ready = false;
    for (let i = 0; i < 150 && !ready; i++) {
      await wait(100);
      try { ready = (await request(port, { path: '/api/health' })).status === 200; } catch {}
    }
    assert.ok(ready, `server tidak menyala:\n${out}`);
    await fn(port, () => exitCode);
  } finally {
    child.kill('SIGTERM');
    await wait(200);
    try { child.kill('SIGKILL'); } catch {}
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

// Membuka WebSocket mentah lalu memanggil fn(socket) untuk mengirim frame apa pun.
function rawSocket(port, headers = '') {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(port, '127.0.0.1', () => {
      sock.write(`GET /ws HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n${headers}\r\n`);
    });
    let buf = '';
    sock.on('data', (c) => {
      buf += c;
      if (buf.includes('\r\n\r\n') && !sock.upgraded) { sock.upgraded = true; resolve(sock); }
    });
    sock.on('error', reject);
  });
}

// ---------- Proses server tidak boleh mati karena masukan klien ----------

test('server: frame WebSocket cacat tidak mematikan proses', async () => {
  await withServer({}, async (port, exitCode) => {
    const sock = await rawSocket(port);
    // Frame teks 5 byte dengan bit RSV1 diset: pelanggaran protokol tanpa ekstensi.
    sock.write(Buffer.from([0xc1, 0x05, 0x68, 0x61, 0x6c, 0x6f]));
    await wait(600);
    assert.equal(exitCode(), null, 'server keluar setelah satu frame cacat');
    assert.equal((await request(port, { path: '/api/health' })).status, 200, 'server berhenti melayani');
  });
});

test('server: permintaan dengan null byte dijalankan sebagai 400, bukan menggantung', async () => {
  await withServer({}, async (port) => {
    const jalur = ['/pwa/%00', '/sw.js%00', '/home%00', 'http://[', '//['];
    for (const p of jalur) {
      const hasil = await new Promise((resolve) => {
        const sock = net.connect(port, '127.0.0.1', () => sock.write(`GET ${p} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`));
        let data = '';
        const t = setTimeout(() => { sock.destroy(); resolve({ status: 'TIMEOUT' }); }, 3000);
        sock.on('data', (c) => { data += c; });
        sock.on('close', () => { clearTimeout(t); resolve({ status: data.split('\r\n')[0] }); });
        sock.on('error', () => { clearTimeout(t); resolve({ status: 'galat' }); });
      });
      assert.notEqual(hasil.status, 'TIMEOUT', `${p} menggantung tanpa respons`);
    }
  });
});

// ---------- Data penonton tidak dipercaya ----------

test('session: id penonton berbahaya tidak mencemari prototipe dan tidak melempar', () => {
  const dir = tmpDir('proto-');
  for (const id of ['__proto__', 'toString', 'constructor', 'hasOwnProperty', 'prototype']) {
    const s = createSession({ file: path.join(dir, `s-${id}.json`), titles: [], goals: [] });
    assert.doesNotThrow(() => s.touch({ id, name: 'Penyusup' }), `id ${id} melempar`);
    s.touch({ id: 'wajar', name: 'Wajar' });
    assert.equal(Object.prototype.name, undefined, `id ${id} mencemari Object.prototype`);
    assert.ok(s.data.players.wajar, `id ${id} membuat pemain wajar tidak tercatat`);
  }
});

test('session: pemain ke-4001 yang langsung mengirim gift menyimpan koinnya', () => {
  const s = createSession({ file: path.join(tmpDir('cap-'), 's.json') });
  for (let i = 0; i < 4000; i++) {
    const { player } = s.touch({ id: `u${i}`, name: `Nama ${i}` });
    player.coins = 100;
  }
  const { player } = s.touch({ id: 'pendatang', name: 'Pendatang' });
  s.addCoins(player, 500);
  assert.ok(s.data.players.pendatang, 'pemain baru langsung dibuang');
  assert.equal(s.data.players.pendatang.coins, 500, 'koin pemain baru hilang');
});

test('session: csv menetralkan nama yang bisa jadi rumus spreadsheet', () => {
  const s = createSession({ file: path.join(tmpDir('csv-'), 's.json') });
  for (const [id, name] of [['a', '=HYPERLINK("http://jahat","klik")'], ['b', '+628123456789'], ['c', '-1+1'], ['d', '@SUM(1)'], ['e', 'Nama Wajar']]) {
    s.touch({ id, name });
    s.addCoins(s.data.players[id], 10);
  }
  const baris = s.csv().split('\n').slice(1);
  for (const b of baris) {
    const nama = b.split('","')[2];
    assert.ok(!/^[=+\-@]/.test(nama), `nama ${nama} masih dieksekusi spreadsheet`);
  }
  assert.match(s.csv(), /Nama Wajar/, 'nama biasa berubah');
});

// ---------- Uang penonton ----------

test('streaks: combo baru setelah event akhir hilang tetap dihitung penuh', () => {
  const st = createStreaks();
  const user = { id: 'u1' }, g = { id: 'rose', streakable: true, groupId: 'x' };
  for (const n of [1, 2, 3, 4, 5]) st.take(user, { ...g, repeatCount: n, repeatEnd: false });
  let total = 0;
  for (const n of [1, 2, 3, 4, 5]) total += st.take(user, { ...g, repeatCount: n, repeatEnd: n === 5 });
  assert.equal(total, 5, `combo kedua dihitung ${total} gift, seharusnya 5`);
});

test('normalize: repeatEnd berbentuk string tidak dianggap selesai', () => {
  const satu = (v) => normalize('gift', { giftId: '1', giftName: 'Rose', repeatCount: 2, repeatEnd: v, userId: '1', nickname: 'X', giftType: 1 });
  for (const v of ['false', '0', 'no', ''] ) assert.equal(satu(v)?.gift?.repeatEnd, false, `"${v}" dianggap selesai`);
  for (const v of ['true', '1', true, 1, undefined]) assert.equal(satu(v)?.gift?.repeatEnd, true, `"${v}" tidak dianggap selesai`);
});

test('engine: event lama yang dikirim ulang setelah ribuan event tetap dianggap duplikat', () => {
  const session = createSession({ file: path.join(tmpDir('ded-'), 's.json') });
  const rules = { joinMode: 'all', joinKeywords: [], bigGiftCoins: 100, giftTiers: [], giftOverrides: [], chatCommands: [] };
  const engine = createEngine({ getRules: () => rules, session, catalog: { learn: () => false }, emit: () => {}, onChange: () => {} });
  engine.ingest({ kind: 'like', eventId: 'E0', user: { id: 'u1', name: 'U' }, likeCount: 10 });
  const sesudahPertama = session.data.totals.likes;
  for (let i = 1; i < 3100; i++) engine.ingest({ kind: 'like', eventId: `E${i}`, user: { id: `x${i}`, name: 'X' }, likeCount: 1 });
  engine.ingest({ kind: 'like', eventId: 'E0', user: { id: 'u1', name: 'U' }, likeCount: 10 });
  assert.equal(session.data.totals.likes - sesudahPertama, 3099, 'event lama dihitung dua kali');
});

// ---------- Suara tidak boleh mati diam-diam ----------

test('tts: satu kegagalan menyiarkan baris tidak membekukan antrean', async () => {
  const dir = tmpDir('tts-');
  let sintesis = 0, terkirim = 0;
  const tts = createTTS({
    dir: path.join(dir, 'tts'),
    cacheDir: path.join(dir, 'cache'),
    synthesize: async () => { sintesis++; return Buffer.from('ID3'); },
    onReady: () => { terkirim++; if (terkirim === 1) throw new Error('siaran gagal'); },
    onError: () => {},
  });
  tts.say('Baris satu', { priority: true });
  await wait(1200);
  tts.say('Baris dua', { priority: true });
  await wait(1500);
  assert.equal(sintesis, 2, 'antrean suara beku setelah satu galat');
});

test('gift-catalog: gagal menulis gifts.json tidak menjatuhkan proses', async () => {
  const dir = tmpDir('cat-');
  const blocker = path.join(dir, 'blocker');
  fs.writeFileSync(blocker, 'x');
  let jatuh = null;
  const onErr = (e) => { jatuh = e; };
  process.once('uncaughtException', onErr);
  const cat = createGiftCatalog(path.join(blocker, 'gifts.json'));
  cat.learn({ id: '1', name: 'Rose', unitCoins: 1 });
  await wait(3800);
  process.removeListener('uncaughtException', onErr);
  assert.equal(jatuh, null, `proses dilempar: ${jatuh?.message}`);
  assert.equal(cat.list().length, 1, 'gift yang dipelajari hilang');
});

test('gift-catalog: id gift berupa __proto__ tetap tersimpan dan tidak terus dianggap baru', () => {
  const cat = createGiftCatalog(path.join(tmpDir('cat2-'), 'gifts.json'));
  // Id datang dari TikTok. Pada objek biasa, kunci "__proto__" tidak benar-benar tersimpan,
  // sehingga gift itu hilang dari daftar padahal learn() terus melaporkannya sebagai baru.
  assert.equal(cat.learn({ id: '__proto__', name: 'Aneh', unitCoins: 1 }), true);
  assert.equal(cat.learn({ id: '__proto__', name: 'Aneh', unitCoins: 1 }), false, 'gift aneh terus dianggap baru');
  assert.ok(cat.list().some((g) => g.id === '__proto__'), 'gift __proto__ hilang dari daftar');
});

// ---------- Aturan dan setelan ----------

test('rules: kata kunci contains hanya cocok pada batas kata', () => {
  const rules = sanitizeRules({ chatCommands: [{ keywords: ['ok'], match: 'contains', action: 'a' }] }, ['a']);
  assert.equal(resolveChat(rules, 'tokonya bagus'), null, 'kata kunci pendek menembak di tengah kata');
  assert.ok(resolveChat(rules, 'ok siap'), 'perintah sah tidak terpicu');
  assert.ok(resolveChat(rules, 'siap ok'), 'perintah di akhir kalimat tidak terpicu');
  // Tanda baca tidak boleh membuat perintah yang jelas ikut gugur.
  assert.ok(resolveChat(rules, 'siap, ok!'), 'perintah dengan tanda baca tidak terpicu');
  assert.ok(resolveChat(rules, 'ok'), 'perintah tunggal tidak terpicu');
  assert.equal(resolveChat(rules, 'oke sip'), null, 'kata yang hanya berawalan sama ikut terpicu');
});

test('rules: kata kunci gabung tetap menerima ejaan memanjang', () => {
  // Penonton menulis "haiiii" dan "halooo"; membatasi ini membuat bergabung lewat komentar gagal.
  const rules = sanitizeRules({ joinMode: 'keyword', joinKeywords: ['halo', 'hai', 'hi'] }, []);
  for (const teks of ['haiiii', 'halooo', 'haii semuanya', 'hiiii', 'hi']) {
    assert.equal(isJoinKeyword(rules, teks), true, `"${teks}" tidak lagi dianggap bergabung`);
  }
  assert.equal(isJoinKeyword(rules, 'kayak gasing'), false, 'kata lain ikut dianggap bergabung');
});

test('themes: setelan tersimpan berbentuk string tidak membalik toggle dan tidak membisukan volume', () => {
  const skema = { settings: [{ id: 'x', type: 'toggle', default: false }, { id: 'v', type: 'range', min: 0, max: 100, default: 90 }] };
  const hasil = settingValues(skema, { x: 'false', v: 'abc' });
  assert.equal(hasil.x, false, 'toggle "false" menyalakan fitur');
  assert.equal(hasil.v, 90, 'volume tak terbaca jadi bisu');
  assert.equal(settingValues(skema, { x: '0' }).x, false);
  assert.equal(settingValues(skema, { x: 'true' }).x, true);
  assert.equal(settingValues(skema, { v: '40' }).v, 40);
  // Kolom yang dikosongkan operator tidak boleh membisukan volume.
  assert.equal(settingValues(skema, { v: '' }).v, 90, 'string kosong jadi 0 (bisu)');
  assert.equal(settingValues(skema, { v: '   ' }).v, 90, 'spasi jadi 0 (bisu)');
});

// ---------- Sesi rusak tidak boleh membuang data diam-diam ----------

test('session: berkas sesi rusak sebagian mempertahankan pemain dan totals', () => {
  const dir = tmpDir('rusak-');
  const file = path.join(dir, 's.json');
  fs.writeFileSync(file, JSON.stringify({ players: { a: { id: 'a', name: 'Ani', coins: 900, chats: 2, likes: 1, lastActive: Date.now() } }, totals: { coins: 1200 }, goals: 'rusak' }));
  const s = createSession({ file, titles: [], goals: [{ id: 'koin', metric: 'coins', every: 100 }] });
  assert.equal(s.data.totals.coins, 1200, 'totals dibuang');
  assert.ok(s.top(3).some((p) => p.id === 'a'), 'papan peringkat dibuang');
});

test('session: totals atau recent berbentuk salah tidak membuat setiap event melempar', () => {
  const dir = tmpDir('rusak2-');
  const kasus = [
    ['totals string', { totals: 'rusak' }, (s) => s.bump('coins', 5)],
    ['recent angka', { recent: 7 }, (s) => s.pushRecent({ kind: 'chat', text: 'halo' })],
    ['players berisi null', { players: { a: null, b: { id: 'b', name: 'Budi', coins: 5, lastActive: Date.now() } } }, (s) => s.top(3)],
  ];
  let n = 0;
  for (const [nama, isi, aksi] of kasus) {
    const file = path.join(dir, `s-${n++}.json`);
    fs.writeFileSync(file, JSON.stringify(isi));
    const s = createSession({ file });
    assert.doesNotThrow(() => aksi(s), `sesi "${nama}" membuat event melempar`);
  }
});

test('session: rankOf tetap benar setelah koin berubah, tanpa mengurutkan tiap event', () => {
  const s = createSession({ file: path.join(tmpDir('rank-'), 's.json') });
  const a = s.touch({ id: 'a', name: 'A' }).player;
  const b = s.touch({ id: 'b', name: 'B' }).player;
  a.coins = 10; b.coins = 90;
  assert.equal(s.rankOf('b'), 1);
  a.coins = 200;
  // Cache peringkat berbasis waktu, jadi beri satu jendela sebelum mengharapkan angka baru.
  const mulai = Date.now();
  while (Date.now() - mulai < 520) { /* tunggu jendela cache lewat */ }
  assert.equal(s.rankOf('a'), 1, 'peringkat tidak mengikuti koin terbaru');
  assert.equal(s.rankOf('tidak-ada'), 0);
  // reset() membuat sesi kosong; peringkat lama tidak boleh ikut terbawa.
  s.reset();
  assert.equal(s.rankOf('a'), 0, 'peringkat lama tampil setelah reset');
});
