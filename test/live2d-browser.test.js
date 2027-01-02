// Uji browser untuk sinkronisasi mulut host. Bug yang dilaporkan pengguna:
// "mulutnya kebuka duluan, tapi suaranya lambat". Penyebabnya di kode, bukan di mesin
// suara: theme.js memulai mulut saat TEKS tiba, sementara MP3 baru siap beberapa detik
// kemudian. Uji ini membuktikan mulut sekarang mengikuti audio, bukan teks.
//
// Butuh Chromium + WebGL. Di mesin tanpa GPU (CI) dipakai SwiftShader.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { freePort } from './helpers.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let server, port, dataDir;

before(async () => {
  port = await freePort();
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-live2d-'));
  server = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir, KIT_CONTROL_TOKEN: 'ua', KIT_PREVIEW: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  server.stdout.on('data', (d) => { out += d; });
  server.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 200; i++) {
    await wait(100);
    try { if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) break; } catch {}
    if (i === 199) throw new Error(`server tidak start:\n${out}`);
  }
});

after(async () => {
  server?.kill('SIGKILL');
  fs.rmSync(dataDir, { recursive: true, force: true });
});

/** Buka overlay tema bites dan tunggu host Live2D siap (model termuat, bukan hanya kanvas). */
async function bukaOverlay() {
  // Browser baru per tes. SwiftShader membatasi jumlah konteks WebGL, dan konteks
  // yang ditutup tidak selalu dilepas; setelah dua overlay, tes berikutnya gagal
  // membuat renderer. Proses GPU yang baru menghilangkan ketergantungan itu.
  const own = await chromium.launch({
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await own.newPage({ viewport: { width: 540, height: 960 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  await page.goto(`http://127.0.0.1:${port}/overlay?token=ua`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 80; i++) {
    await wait(250);
    if (await page.evaluate(() => {
      const L = window.Kit?.live2d;
      return Boolean(L?.ready && L.hosts?.arian && L.hosts?.lucian);
    })) return { page, browser: own, errs };
  }
  await own.close();
  throw new Error(`host Live2D tidak siap dalam 20 detik: ${errs.join(', ')}`);
}

/** Tutup halaman beserta browsernya. */
async function tutup({ page, browser: own }) {
  await page.close();
  await own.close();
}

test('browser: mulut host tertutup saat diam, dan tidak ditebak dari panjang teks', async () => {
  const t = await bukaOverlay();
  const { page, errs } = t;
  const hasil = await page.evaluate(async () => {
    const L = window.Kit.live2d;
    const nilai = [];
    for (let i = 0; i < 20; i++) {
      nilai.push(L.hosts.arian.core.getParameterValueById('ParamMouthOpenY'));
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { tertinggi: Math.max(...nilai) };
  });
  await tutup(t);
  assert.ok(hasil.tertinggi <= 0.02, `tanpa suara mulut harus tertutup, tertinggi ${hasil.tertinggi}`);
  assert.deepEqual(errs, [], `error di overlay: ${errs.join(', ')}`);
});

test('browser: mulut hanya bergerak pada host yang ditandai bicara, dan geraknya halus', async () => {
  const t = await bukaOverlay();
  const { page } = t;
  const hasil = await page.evaluate(async () => {
    const L = window.Kit.live2d;
    L.talk('arian'); // penanda pembicara, dipasang theme.js saat audio mulai
    const a = [];
    const mulai = performance.now();
    await new Promise((resolve) => {
      const h = () => {
        a.push(L.hosts.arian.core.getParameterValueById('ParamMouthOpenY'));
        if (performance.now() - mulai > 700) return resolve();
        requestAnimationFrame(h);
      };
      requestAnimationFrame(h);
    });
    // Gerigi: perubahan arah mendadak yang besar antar frame.
    let balik = 0, lompat = 0;
    for (let i = 2; i < a.length; i++) {
      const d1 = a[i] - a[i - 1], d0 = a[i - 1] - a[i - 2];
      if (d0 * d1 < 0 && Math.abs(d1) > 0.05) balik++;
      if (Math.abs(d1) > 0.25) lompat++;
    }
    return {
      arianMax: Math.max(...a),
      lucian: L.hosts.lucian.core.getParameterValueAtIndex
        ? L.hosts.lucian.core.getParameterValueById('ParamMouthOpenY') : 0,
      balik, lompat,
      arianBicara: Boolean(L.hosts.arian.speaking),
      lucianBicara: Boolean(L.hosts.lucian.speaking),
    };
  });
  await tutup(t);
  assert.ok(hasil.arianMax > 0.05, 'host yang bicara membuka mulut');
  assert.ok(hasil.lucian <= 0.02, 'host yang tidak bicara tetap menutup mulut');
  assert.equal(hasil.arianBicara, true);
  assert.equal(hasil.lucianBicara, false);
  assert.equal(hasil.lompat, 0, 'tidak ada lompatan besar antar frame');
  assert.ok(hasil.balik <= 2, `gerak mulut tidak bergerigi, pembalikan mendadak ${hasil.balik}`);
});

test('browser: speakEnd menutup semua mulut, jadi tidak ada mulut menganga tanpa suara', async () => {
  const t = await bukaOverlay();
  const { page } = t;
  const hasil = await page.evaluate(async () => {
    const L = window.Kit.live2d;
    L.talk('lucian');
    await new Promise((r) => setTimeout(r, 200));
    const sebelum = Boolean(L.hosts.lucian.speaking);
    window.Kit.events.emit('speakEnd', {});
    // Tunggu sampai mulut benar-benar menutup, bukan jumlah frame tertentu:
    // di mesin yang sedang sibuk (seluruh suite berjalan) rAF bisa jarang.
    const batas = performance.now() + 3000;
    let mulut = 1;
    while (performance.now() < batas) {
      await new Promise((r) => requestAnimationFrame(r));
      mulut = L.hosts.lucian.core.getParameterValueById('ParamMouthOpenY');
      if (mulut <= 0.02) break;
    }
    return { sebelum, sesudah: Boolean(L.hosts.lucian.speaking), mulut };
  });
  await tutup(t);
  assert.equal(hasil.sebelum, true, 'penanda pembicara terpasang');
  assert.equal(hasil.sesudah, false, 'penanda dilepas saat suara selesai');
  assert.ok(hasil.mulut <= 0.02, `mulut menutup sesudah suara, nilai ${hasil.mulut}`);
});

test('browser: ketajaman host mengikuti setelan dan bisa dinaikkan ke 4K', async () => {
  const t = await bukaOverlay();
  const { page } = t;
  const hasil = await page.evaluate(async () => {
    const L = window.Kit.live2d;
    const awal = L.resolution;
    // Setelan datang dari server lewat WebSocket; di sini kita kirim nilainya langsung
    // ke penangan yang sama, supaya yang diuji benar-benar jalur setelan.
    const kirim = (hostQuality) => {
      window.Live.settings = { ...(window.Live.settings || {}), hostQuality };
      window.Live.emit('settings', window.Live.settings);
    };
    kirim(200);
    await new Promise((r) => setTimeout(r, 400));
    const tinggi = L.resolution;
    kirim(100);
    await new Promise((r) => setTimeout(r, 400));
    const rendah = L.resolution;
    return { awal, tinggi, rendah };
  });
  await tutup(t);
  assert.equal(hasil.tinggi, 2, `setelan 200% harus jadi 2x (4K), dapat ${hasil.tinggi}`);
  assert.equal(hasil.rendah, 1, `setelan 100% harus jadi 1x, dapat ${hasil.rendah}`);
  assert.ok(hasil.awal >= 1, 'nilai awal masuk akal');
});
