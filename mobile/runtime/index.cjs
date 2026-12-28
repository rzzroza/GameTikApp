// Titik masuk server game yang tertanam di aplikasi Android dan iOS.
// Runtime Node dari @capawesome/capacitor-nodejs menjalankan file ini dari folder public/nodejs.
const path = require('node:path');

let bridge = null;
try {
  bridge = require('bridge');
} catch (err) {
  if (err?.code !== 'MODULE_NOT_FOUND') console.error('[bridge]', err);
}

const appData = bridge?.app?.datadir?.();
if (appData) process.env.KIT_DATA_DIR = process.env.KIT_DATA_DIR || path.join(appData, 'data');

if (bridge?.app?.on) bridge.app.on('pause', (lock) => lock?.release?.());

let baseUrl = '';
let serverPort = Number(process.env.PORT || 3939);
let serverReady = false;
let lastError = '';

function post(event, payload) {
  try {
    bridge?.channel?.post(event, payload);
  } catch (err) {
    console.error('[bridge]', err);
  }
}

bridge?.channel?.on?.('ping', () => {
  if (serverReady) post('server-ready', { url: baseUrl, port: serverPort });
  else if (lastError) post('server-error', { message: lastError });
});

async function boot() {
  try {
    const mod = await import('./src/server.js');
    if (mod.PORT) serverPort = Number(mod.PORT);
    baseUrl = `http://127.0.0.1:${serverPort}`;
    // HP lambat butuh waktu lebih dari 15 detik untuk memuat server + aset tema.
    // Jangan bunuh proses saat batas habis; tetap tunggu, launcher punya batasnya sendiri.
    const ok = await Promise.race([
      mod.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 45000)),
    ]);
    if (ok === false) throw new Error(`Server lokal tidak dapat berjalan di port ${serverPort}`);
  } catch (err) {
    lastError = String(err?.message || err);
    console.error('[server]', err);
    post('server-error', { message: lastError });
    // runtime Node tetap hidup oleh timer internal; tutup paksa setelah pesan gagal terkirim
    process.exit(1);
  }
  serverReady = true;
  lastError = '';
  post('server-ready', { url: baseUrl, port: serverPort });
}

boot();
