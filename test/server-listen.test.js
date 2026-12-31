import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('server: port yang terpakai gagal cepat dengan kode keluar bukan nol', async () => {
  // Server bind ke 0.0.0.0 (semua antarmuka), jadi memblokir 127.0.0.1 saja tidak
  // selalu memicu EADDRINUSE; di sebagian sistem dua bind itu tidak bertabrakan.
  // Kunci port di semua antarmuka supaya tabrakannya pasti.
  const blocker = http.createServer((req, res) => res.end('ok'));
  await new Promise((resolve, reject) => {
    blocker.once('error', reject);
    blocker.listen(0, resolve);
  });
  const port = blocker.address().port;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'listen-fail-'));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir, KIT_PREVIEW: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  try {
    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`server menggantung:\n${out}`)); }, 15000);
      child.once('exit', (c) => { clearTimeout(timer); resolve(c); });
    });
    assert.notEqual(code, 0);
    assert.match(out, /tidak bisa berjalan/);
  } finally {
    blocker.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
