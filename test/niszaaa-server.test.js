import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort } from './helpers.js';
import WebSocket from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect(port, role) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const msgs = [];
  const waiters = [];
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(String(m.data));
    msgs.push(msg);
    for (const w of [...waiters]) if (w.test(msg)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(msg); }
  });
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  ws.send(JSON.stringify({ type: 'hello', role }));
  const next = (testFn, ms = 15000) => new Promise((resolve, reject) => {
    const found = msgs.find(testFn);
    if (found) return resolve(found);
    const w = { test: testFn, resolve };
    waiters.push(w);
    setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) waiters.splice(i, 1); reject(new Error('timeout waiting for ws message')); }, ms);
  });
  return { ws, msgs, next, send: (m) => ws.send(JSON.stringify(m)) };
}

test('server: Niszaaa AI host settings are redacted and replies flow to the overlay', async () => {
  const calls = [];
  const mock = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      calls.push({ url: req.url, auth: req.headers.authorization, body });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ teks: 'Halo Rina, ayo belajar bareng!', mood: 'senyum' }) } }] }));
    });
  });
  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const mockUrl = `http://127.0.0.1:${mock.address().port}/v1`;

  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'niszaaa-data-'));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir, THEME: 'niszaaa' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  try {
    let health = null;
    for (let i = 0; i < 150 && !health; i++) {
      await wait(100);
      try { health = await fetch(`http://127.0.0.1:${port}/api/health`).then((r) => r.json()); } catch {}
    }
    assert.ok(health, `server did not start:\n${out}`);
    assert.equal(health.theme, 'niszaaa');

    const overlay = await connect(port, 'overlay');
    const init = await overlay.next((m) => m.type === 'init');
    assert.equal(init.settings.aiApiKey, '');
    assert.equal(init.theme.settings.find((s) => s.id === 'aiApiKey')?.secret, true);

    const control = await connect(port, 'control');
    await control.next((m) => m.type === 'init');

    const settingsFile = path.join(dataDir, 'theme-settings-niszaaa.json');
    control.send({ type: 'saveSettings', values: { aiApiKey: 'sk-tes-rahasia', aiBaseUrl: mockUrl, aiModel: 'mock-model', aiCooldownMs: 100 } });
    const saved = await overlay.next((m) => m.type === 'settings' && m.values.aiModel === 'mock-model');
    assert.equal(saved.values.aiApiKey, '********');
    assert.ok(!overlay.msgs.some((m) => JSON.stringify(m).includes('sk-tes-rahasia')), 'API key must never be broadcast');
    assert.equal(JSON.parse(fs.readFileSync(settingsFile, 'utf8')).aiApiKey, 'sk-tes-rahasia');

    control.send({ type: 'saveSettings', values: { aiApiKey: '' } });
    await wait(100);
    assert.equal(JSON.parse(fs.readFileSync(settingsFile, 'utf8')).aiApiKey, 'sk-tes-rahasia');
    const afterEmpty = overlay.msgs.filter((m) => m.type === 'settings').at(-1);
    assert.equal(afterEmpty.values.aiApiKey, '********');

    control.send({ type: 'aiTest', name: 'Rina', text: 'halo niszaaa' });
    const host = await overlay.next((m) => m.type === 'event' && m.ev.kind === 'host' && m.ev.text === 'Halo Rina, ayo belajar bareng!');
    assert.equal(host.ev.mood, 'senyum');
    assert.equal(host.ev.source, 'ai');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, '/v1/chat/completions');
    assert.equal(calls[0].auth, 'Bearer sk-tes-rahasia');
    await control.next((m) => m.type === 'aiStatus');

    overlay.msgs.length = 0;
    control.send({ type: 'sim', kind: 'chat', arg: 'apa kabar niszaaa' });
    const fromChat = await overlay.next((m) => m.type === 'event' && m.ev.kind === 'host' && m.ev.userText === 'apa kabar niszaaa', 5000);
    assert.ok(fromChat.ev.name.length > 0);
    assert.equal(calls.length, 2);

    overlay.ws.close(); control.ws.close();
  } finally {
    child.kill('SIGTERM');
    await wait(200);
    try { child.kill('SIGKILL'); } catch {}
    mock.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
