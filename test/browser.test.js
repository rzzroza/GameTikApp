// Uji browser sungguhan: buka setiap halaman aplikasi di Chromium, ukur apa yang tidak
// bisa dilihat dari membaca kode. Regresi seperti "grup setelan menutup sendiri" atau
// "slider 28px" lolos semua tes statis, dan hanya tertangkap di sini.
//
// Chromium diunduh lewat `pnpm exec playwright install chromium` (dilakukan CI).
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
const PAGES = ['home', 'games', 'live', 'server', 'settings', 'help', 'privacy'];

let server;
let browser;
let port;
let dataDir;

/** Buka satu halaman dengan token, tunggu sampai WebSocket selesai mengisi DOM. */
async function open(page, slug) {
  await page.goto(`http://127.0.0.1:${port}/${slug}?token=ua`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
}

before(async () => {
  port = await freePort();
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-data-'));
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
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (r.ok) break;
    } catch {}
    if (i === 199) throw new Error(`server tidak start:\n${out}`);
  }
  browser = await chromium.launch({ args: ['--no-sandbox'] });
});

after(async () => {
  await browser?.close();
  server?.kill('SIGKILL');
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('browser: tidak ada scroll horizontal di 390px dan 320px', async () => {
  const page = await browser.newPage();
  const gagal = [];
  for (const slug of PAGES) {
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await open(page, slug);
      const scrollX = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      if (scrollX) gagal.push(`${slug}@${width}`);
    }
  }
  await page.close();
  assert.deepEqual(gagal, [], `scroll horizontal di: ${gagal.join(', ')}`);
});

test('browser: setiap target sentuh minimal 44px, dan tidak tertutup nav', async () => {
  const page = await browser.newPage();
  const gagal = [];
  for (const slug of PAGES) {
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await open(page, slug);
      // Kondisi terburuk: semua lipatan terbuka, lalu digulir ke bawah.
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(300);
      const hasil = await page.evaluate(() => {
        const nav = document.querySelector('.app-nav');
        const semua = [...document.querySelectorAll('a,button,summary,input,select')]
          .filter((e) => e.offsetParent !== null && !nav?.contains(e))
          // Input di dalam label: label pembungkusnya yang jadi sasaran sentuh.
          .filter((e) => !(e.closest('label')?.getBoundingClientRect().height >= 44));
        const kecil = semua
          .filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && (q.height < 44 || q.width < 44); })
          .map((e) => `${e.tagName}#${e.id || ''} ${Math.round(e.getBoundingClientRect().height)}px`);
        const tertutup = nav ? semua
          .filter((e) => {
            const q = e.getBoundingClientRect();
            if (q.bottom <= nav.getBoundingClientRect().top + 1 || q.top >= nav.getBoundingClientRect().bottom) return false;
            const el = document.elementFromPoint(q.left + q.width / 2, Math.min(q.top + q.height / 2, nav.getBoundingClientRect().bottom - 1));
            return el && nav.contains(el);
          })
          .map((e) => e.id || (e.textContent || '').trim().slice(0, 18)) : [];
        return { kecil: [...new Set(kecil)], tertutup: [...new Set(tertutup)] };
      });
      if (hasil.kecil.length) gagal.push(`${slug}@${width}: ${hasil.kecil.join(', ')}`);
      if (hasil.tertutup.length) gagal.push(`${slug}@${width} tertutup nav: ${hasil.tertutup.join(', ')}`);
    }
  }
  await page.close();
  assert.deepEqual(gagal, [], gagal.join(' | '));
});

test('browser: kontras semua teks nyata lolos AA', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const gagal = [];
  for (const slug of PAGES) {
    await open(page, slug);
    const buruk = await page.evaluate(() => {
      const lum = (rgb) => {
        const m = rgb.match(/[\d.]+/g);
        if (!m) return null;
        const [r, g, b] = m.slice(0, 3).map(Number).map((v) => v / 255)
          .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const latar = (el) => {
        let e = el;
        while (e) {
          const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g);
          if (m && (m.length === 3 || Number(m[3]) > 0.5)) return getComputedStyle(e).backgroundColor;
          e = e.parentElement;
        }
        return 'rgb(15,15,16)';
      };
      const keluar = [];
      for (const el of document.querySelectorAll('*')) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
        if (el.offsetParent === null) continue;
        const cs = getComputedStyle(el);
        const ukuran = parseFloat(cs.fontSize);
        const besar = ukuran >= 24 || (ukuran >= 18.66 && Number(cs.fontWeight) >= 700);
        const l1 = lum(cs.color), l2 = lum(latar(el));
        if (l1 === null || l2 === null) continue;
        const [x, y] = [l1, l2].sort((a, b) => b - a);
        if ((x + 0.05) / (y + 0.05) < (besar ? 3 : 4.5)) keluar.push(`${el.tagName} "${el.textContent.trim().slice(0, 18)}"`);
      }
      return [...new Set(keluar)].slice(0, 4);
    });
    if (buruk.length) gagal.push(`${slug}: ${buruk.join(', ')}`);
  }
  await page.close();
  assert.deepEqual(gagal, [], gagal.join(' | '));
});

test('browser: teks 200% tidak menimbulkan scroll horizontal', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const gagal = [];
  for (const slug of PAGES) {
    await open(page, slug);
    const lebar = await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
      return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    });
    if (lebar) gagal.push(slug);
  }
  await page.close();
  assert.deepEqual(gagal, [], `scroll saat teks 200%: ${gagal.join(', ')}`);
});

test('browser: reduced-motion mematikan gerak', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await open(page, 'settings');
  const gerak = await page.evaluate(() => {
    const el = document.querySelector('.setting-group');
    const cs = getComputedStyle(el);
    return { transisi: cs.transitionDuration, animasi: cs.animationName, durasiAnimasi: cs.animationDuration };
  });
  await page.close();
  const transisiMati = /^0s?($|,)/.test(gerak.transisi);
  const animasiMati = gerak.animasi === 'none' || /^0s?$/.test(gerak.durasiAnimasi);
  assert.ok(transisiMati, `transisi masih jalan: ${gerak.transisi}`);
  assert.ok(animasiMati, `animasi masih jalan: ${gerak.animasi} ${gerak.durasiAnimasi}`);
});

test('browser: mengubah setelan tidak menutup grup atau mengganti slider di tengah seret', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await open(page, 'settings');
  await page.evaluate(() => { document.querySelectorAll('.setting-group')[1].open = true; });
  await page.waitForTimeout(250);

  // Server mengirim `settings` setiap nilai berubah. Sebelum diperbaiki, itu membangun
  // ulang seluruh daftar: grup yang baru dibuka menutup sendiri.
  const sama = await page.evaluate(() => { window.__slider = document.getElementById('set_hostSize'); return true; });
  await page.evaluate(() => {
    const cb = document.getElementById('set_hostComment');
    if (cb) { cb.checked = !cb.checked; cb.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await page.waitForTimeout(900);
  const hasil = await page.evaluate(async () => {
    const grup = [...document.querySelectorAll('.setting-group')].filter((g) => g.open).map((g) => g.querySelector('summary span').textContent);
    const el = document.getElementById('set_hostSize');
    return { grup, elemenSama: window.__slider === el };
  });
  assert.ok(sama);
  assert.ok(hasil.grup.includes('Suara host'), `grup menutup sendiri, terbuka: ${JSON.stringify(hasil.grup)}`);
  assert.ok(hasil.elemenSama, 'slider diganti elemennya saat nilai berubah');
  await page.close();
});

test('browser: panel host tema template ter-render tanpa error', async () => {
  // Tema aktif di produksi tidak punya host.html, jadi server terpisah dijalankan
  // dengan THEME=template. Inilah satu-satunya cara membuktikan gaya panel host.
  const tPort = await freePort();
  const tDir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-host-'));
  const hostServer = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(tPort), KIT_DATA_DIR: tDir, KIT_CONTROL_TOKEN: 'ua', KIT_PREVIEW: '1', THEME: 'template' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  hostServer.stdout.on('data', (d) => { out += d; });
  hostServer.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 200; i++) {
    await wait(100);
    try { if ((await fetch(`http://127.0.0.1:${tPort}/api/health`)).ok) break; } catch {}
    if (i === 199) throw new Error(`server tema template tidak start:\n${out}`);
  }

  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  await page.goto(`http://127.0.0.1:${tPort}/panel?embed=1&token=ua`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => ({
    kartu: document.querySelectorAll('.host-card').length,
    status: document.getElementById('hostLive')?.textContent,
    scrollX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  }));
  await page.close();
  hostServer.kill('SIGKILL');
  fs.rmSync(tDir, { recursive: true, force: true });
  assert.equal(info.kartu, 3, 'panel host punya tiga kartu');
  assert.ok(info.status && info.status !== '-', 'status live terisi dari server');
  assert.equal(info.scrollX, false, 'panel host tidak melebar');
  assert.deepEqual(errs, [], `error di panel host: ${errs.join(', ')}`);
});

// Skala kanvas layar penuh. Overlay BITES butuh WebGL dan konteks yang ditutup tidak
// selalu dilepas, jadi tiap tes memakai Chromium baru seperti test/live2d-browser.test.js.
test('browser: kanvas layar penuh mengisi layar tanpa memotong area aman', async () => {
  // theme.js BITES memasang `os-fullscreen` tanpa syarat, jadi keadaan dasar diukur dengan
  // melepas kelas itu dulu. `pasang: false` berhenti setelah pengukuran dasar.
  const ukuran = [
    { width: 540, height: 960, pasang: true }, // 9:16, rasio kanvas portrait, tidak boleh terpotong
    { width: 430, height: 932, pasang: true }, // sekitar 9:20, pita harus tinggal tipis
    { width: 1280, height: 800, pasang: true }, // desktop melebar: harus sama dengan Math.min
    { width: 1280, height: 800, pasang: false },
    { width: 540, height: 960, pasang: false },
  ];
  for (const { width, height, pasang } of ukuran) {
    const own = await chromium.launch({
      args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
      const page = await own.newPage({ viewport: { width, height } });
      await page.goto(`http://127.0.0.1:${port}/overlay?token=ua&quiet`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.getElementById('stage')?.style.transform, null, { timeout: 15000 });

      const cari = () => page.evaluate(() => {
        const el = document.getElementById('stage');
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
        return { skala: m.a, kiri: parseFloat(el.style.left), atas: parseFloat(el.style.top), W: Live.theme.width, H: Live.theme.height };
      });

      // theme.js sudah memasang kelasnya; lepas dulu supaya keadaan dasar terukur.
      await page.evaluate(() => document.body.classList.remove('os-fullscreen'));
      await page.waitForTimeout(200);
      const biasa = await cari();
      const dasar = Math.min(width / biasa.W, height / biasa.H);
      assert.ok(Math.abs(biasa.skala - dasar) < 1e-3, `tanpa layar penuh skala harus ${dasar}, dapat ${biasa.skala}`);
      if (!pasang) continue;

      // Kelas dipasang 500 ms setelah halaman selesai dimuat, tanpa kejadian resize:
      // itu urutan yang dipakai theme.js di HP.
      const harap = Math.max(dasar, Math.min(height / biasa.H, width / (biasa.W - 180)));
      await page.waitForTimeout(500);
      await page.evaluate(() => document.body.classList.add('os-fullscreen'));
      if (harap > dasar + 1e-3) {
        let berubah = true;
        await page.waitForFunction((d) => {
          const m = new DOMMatrixReadOnly(getComputedStyle(document.getElementById('stage')).transform);
          return Math.abs(m.a - d) > 1e-3;
        }, dasar, { timeout: 4000 }).catch(() => { berubah = false; });
        assert.ok(berubah, `kelas os-fullscreen tanpa resize harus mengubah skala dari ${dasar} (${width}x${height})`);
      } else {
        await wait(200); // beri observer kesempatan; skala memang tidak boleh berubah
      }

      const penuh = await cari();
      assert.ok(Math.abs(penuh.skala - harap) < 1e-3, `skala layar penuh harus ${harap}, dapat ${penuh.skala}`);
      assert.ok(Math.abs(penuh.kiri - (width - penuh.W * penuh.skala) / 2) < 1, 'kanvas tidak di tengah horizontal');
      assert.ok(Math.abs(penuh.atas - (height - penuh.H * penuh.skala) / 2) < 1, 'kanvas tidak di tengah vertikal');

      // Potongan diukur dalam piksel kanvas, bukan piksel layar.
      const potongX = Math.max(0, (penuh.W * penuh.skala - width) / 2) / penuh.skala;
      const potongY = Math.max(0, (penuh.H * penuh.skala - height) / 2) / penuh.skala;
      const pita = Math.max(0, (height - penuh.H * penuh.skala) / 2);
      assert.ok(potongX <= 90.5, `tepi kiri/kanan terpotong ${potongX}px kanvas, batas 90px`);
      assert.ok(potongY <= 90.5, `tepi atas/bawah terpotong ${potongY}px kanvas, batas 90px`);
      if (Math.abs(width / height - penuh.W / penuh.H) < 1e-3) {
        assert.ok(potongX < 1 && potongY < 1, 'rasio sama dengan kanvas, tidak boleh ada potongan');
        assert.ok(Math.abs(penuh.skala - dasar) < 1e-3, 'rasio sama, skala tidak berubah');
        assert.ok(pita < 1, `rasio sama, pita harus nol, dapat ${pita}px`);
      } else {
        assert.ok(pita <= 20, `pita atas per sisi ${pita}px melebihi 20px`);
        // Bukti kanvas benar-benar mengisi layar, bukan sekadar pas di dalamnya.
        assert.ok(penuh.skala > dasar + 1e-4, `layar penuh harus memperbesar, skala ${penuh.skala} vs dasar ${dasar}`);
      }
    } finally {
      await own.close();
    }
  }
});

// Penanda layar penuh tidak boleh terbawa ke halaman aplikasi saat pengguna pindah
// dari overlay ke Setelan.
test('browser: halaman aplikasi tidak mewarisi kelas os-fullscreen', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await open(page, 'settings');
  const kelas = await page.evaluate(() => [...document.body.classList]);
  await page.close();
  assert.ok(!kelas.includes('os-fullscreen'), `body halaman Setelan memakai kelas ${kelas.join(' ')}`);
});

// Alur pembaruan aplikasi. Dilaporkan pengguna: tombol berubah jadi "Mengunduh…" lalu
// diam tanpa satu pun angka, dan tidak ada cara membedakan "masih jalan" dari "sudah mati".
// APK rilis 133 MB, jadi diam itu berlangsung menit, bukan detik.
test('browser: unduhan pembaruan menampilkan kemajuan, bukan kata "Mengunduh" saja', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(() => {
    const size = 133 * 1024 * 1024;
    window.LiveApp = {
      getInfo: () => JSON.stringify({ versionCode: 58, versionName: '0.8.4-build.58', repo: 'rzzroza/OpenStream', abi: 'arm64-v8a' }),
      installUpdate: () => 'mulai',
      getUpdateState: () => '{}',
      getServerUrl: () => '', getServerToken: () => '',
      saveServer: () => true, clearServer: () => true,
      bindBack: () => {}, startServerService: () => {}, stopServerService: () => {},
      isBatteryOptimized: () => false, openBatterySettings: () => {}, openServerSetup: () => {},
    };
    window.fetch = async () => ({
      ok: true,
      json: async () => ({
        tag_name: 'v0.8.4-build.66',
        assets: [{ name: 'openstream-0.8.4-build.66-arm64-v8a.apk', size, browser_download_url: 'https://github.com/rzzroza/OpenStream/releases/download/v0.8.4-build.66/openstream-0.8.4-build.66-arm64-v8a.apk' }],
      }),
    });
  });
  await page.goto(`http://127.0.0.1:${port}/settings?token=ua`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);

  const versi = await page.locator('#updateText').innerText();
  assert.match(versi, /133,0 MB/, 'ukuran unduhan terlihat sebelum menekan Perbarui');

  await page.locator('#updateInstall').click();
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    window.OpenStreamUpdate.onProgress({ done: 42 * 1024 * 1024, total: 133 * 1024 * 1024, startedAt: Date.now() - 30000 });
  });
  await page.waitForTimeout(150);
  const baris = await page.locator('#updateStatus').innerText();
  assert.match(baris, /42,0 MB dari 133,0 MB/, 'jumlah terunduh dan total');
  assert.match(baris, /\d+%/, 'persentase');
  assert.match(baris, /MB\/s/, 'kecepatan');
  assert.match(baris, /sisa/, 'perkiraan sisa waktu');

  await page.close();
  assert.deepEqual(errs, [], `error di halaman Setelan: ${errs.join(', ')}`);
});

test('browser: unduhan yang berhenti diam diumumkan dan tombol aktif lagi', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(() => {
    window.LiveApp = {
      getInfo: () => JSON.stringify({ versionCode: 58, repo: 'rzzroza/OpenStream', abi: 'arm64-v8a' }),
      installUpdate: () => 'mulai',
      getUpdateState: () => '{}',
      getServerUrl: () => '', getServerToken: () => '',
      saveServer: () => true, clearServer: () => true,
      bindBack: () => {}, startServerService: () => {}, stopServerService: () => {},
      isBatteryOptimized: () => false, openBatterySettings: () => {}, openServerSetup: () => {},
    };
    window.fetch = async () => ({
      ok: true,
      json: async () => ({
        tag_name: 'v0.8.4-build.66',
        assets: [{ name: 'openstream-0.8.4-build.66-arm64-v8a.apk', size: 133 * 1024 * 1024, browser_download_url: 'https://github.com/rzzroza/OpenStream/releases/download/v0.8.4-build.66/openstream-0.8.4-build.66-arm64-v8a.apk' }],
      }),
    });
  });
  await page.goto(`http://127.0.0.1:${port}/settings?token=ua`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await page.locator('#updateInstall').click();
  await page.evaluate(() => {
    window.OpenStreamUpdate.onProgress({ done: 10 * 1024 * 1024, total: 133 * 1024 * 1024, startedAt: Date.now() - 5000 });
  });

  // STALL_MS 45 detik; beri ruang supaya timer benar-benar berbunyi.
  await page.waitForTimeout(47000);
  const pesan = await page.locator('#updateStatus').innerText();
  assert.match(pesan, /berhenti menerima data/i, 'keadaan diam diumumkan, bukan menggantung');
  assert.equal(await page.locator('#updateInstall').isEnabled(), true, 'tombol bisa dicoba lagi');
  await page.close();
});

test('browser: unduhan tetap terlihat berjalan setelah halaman dimuat ulang', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(() => {
    window.LiveApp = {
      getInfo: () => JSON.stringify({ versionCode: 58, repo: 'rzzroza/OpenStream', abi: 'arm64-v8a' }),
      installUpdate: () => 'mulai',
      // Android menyimpan status; WebView bisa dibuang saat unduhan 133 MB berjalan.
      getUpdateState: () => JSON.stringify({ state: 'downloading', done: 60 * 1024 * 1024, total: 133 * 1024 * 1024, startedAt: Date.now() - 60000 }),
      getServerUrl: () => '', getServerToken: () => '',
      saveServer: () => true, clearServer: () => true,
      bindBack: () => {}, startServerService: () => {}, stopServerService: () => {},
      isBatteryOptimized: () => false, openBatterySettings: () => {}, openServerSetup: () => {},
    };
    window.fetch = async () => ({
      ok: true,
      json: async () => ({
        tag_name: 'v0.8.4-build.66',
        assets: [{ name: 'openstream-0.8.4-build.66-arm64-v8a.apk', size: 133 * 1024 * 1024, browser_download_url: 'https://github.com/rzzroza/OpenStream/releases/download/v0.8.4-build.66/openstream-0.8.4-build.66-arm64-v8a.apk' }],
      }),
    });
  });
  await page.goto(`http://127.0.0.1:${port}/settings?token=ua`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const pesan = await page.locator('#updateStatus').innerText();
  assert.match(pesan, /Mengunduh/, 'halaman tahu unduhan masih berjalan');
  assert.match(pesan, /60,0 MB/, 'kemajuan terakhir ikut dipulihkan');
  const label = await page.locator('#updateInstall').innerText();
  assert.match(label, /Mengunduh/, 'tombol tidak menawarkan unduhan kedua');
  await page.close();
});
