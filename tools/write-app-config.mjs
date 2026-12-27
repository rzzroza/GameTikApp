// Tulis mobile/www/config.js dari env APP_SERVER_URL (opsional, untuk isian awal di aplikasi).
// Usage: node tools/write-app-config.mjs [url]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeServerUrl } from '../mobile/www/url.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raw = String(process.env.APP_SERVER_URL || process.argv[2] || '').trim();
const url = normalizeServerUrl(raw);
if (url === null) {
  console.error('APP_SERVER_URL tidak valid: harus http:// atau https:// tanpa nama pengguna.');
  process.exit(1);
}
const file = path.join(ROOT, 'mobile', 'www', 'config.js');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, `// Diisi otomatis oleh tools/write-app-config.mjs saat build.\nwindow.APP_SERVER_URL = ${JSON.stringify(url)};\n`);
console.log(url ? `APP_SERVER_URL diisi awal: ${url}` : 'APP_SERVER_URL kosong.');
