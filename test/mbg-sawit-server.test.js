import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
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

test('server: mbg-sawit state, custom gifts persistence, pause/reset and overlay routes', async () => {
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mbg-data-'));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir, THEME: 'mbg-sawit' },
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
    assert.equal(health.theme, 'mbg-sawit');

    const overlay = await connect(port, 'overlay');
    const init = await overlay.next((m) => m.type === 'init');
    assert.equal(init.game.kind, 'mbg-sawit');
    assert.equal(init.game.stalls.mbg.items, 0);
    assert.deepEqual(init.game.gifts.map((g) => g.id), ['5655', '5487']);

    const control = await connect(port, 'control');
    await control.next((m) => m.type === 'init');

    control.send({ type: 'gameTest', kind: 'mbg', name: 'Siti' });
    const mbg = await overlay.next((m) => m.type === 'game' && m.state.stalls.mbg.items === 1);
    assert.equal(mbg.state.sawitSeller?.name, 'Siti');
    // the live event pipeline also announces the comment as a chat read-out
    await overlay.next((m) => m.type === 'event' && m.ev.kind === 'chat' && m.ev.user?.name === 'Siti');

    control.send({ type: 'gameTest', kind: 'sawit', name: 'Budi' });
    const sawit = await overlay.next((m) => m.type === 'game' && m.state.stalls.sawit.items === 1);
    assert.ok(sawit.state.stalls.sawit.kg >= 1 && sawit.state.stalls.sawit.kg <= 10);

    control.send({ type: 'saveGameGifts', gifts: [{ id: '123', name: 'Gift Uji', action: 'double', amount: 5 }] });
    const savedState = await overlay.next((m) => m.type === 'game' && m.state.gifts?.[0]?.id === '123');
    assert.equal(savedState.state.gifts[0].action, 'double');
    const savedFile = path.join(dataDir, 'game-gifts-mbg-sawit.json');
    assert.ok(fs.existsSync(savedFile));
    assert.equal(JSON.parse(fs.readFileSync(savedFile, 'utf8')).gifts[0].name, 'Gift Uji');

    control.send({ type: 'gameTest', kind: 'gift', name: 'Dewi', giftId: '123', giftName: 'Gift Uji', coins: 20 });
    const gifted = await overlay.next((m) => m.type === 'game' && m.state.assistant?.name === 'Dewi');
    assert.equal(gifted.state.stalls.mbg.items, 1 + 10, 'double multiplies amount by two');
    assert.equal(gifted.state.assistant.coins, 20);

    control.send({ type: 'gameControl', action: 'pause' });
    const paused = await overlay.next((m) => m.type === 'game' && m.state.paused === true);
    control.send({ type: 'gameTest', kind: 'mbg', name: 'Saat Jeda' });
    await wait(300);
    assert.ok(!overlay.msgs.some((m) => m.type === 'game' && m.state?.sawitSeller?.name === 'Saat Jeda'), 'ingest ignored while paused');
    control.send({ type: 'gameControl', action: 'resume' });
    await overlay.next((m) => m.type === 'game' && m.state.paused === false);

    control.send({ type: 'reset' });
    const reset = await overlay.next((m) => m.type === 'game' && m.state?.stalls?.mbg?.items === 0 && m.state?.stalls?.sawit?.items === 0 && m.state.seq === 0);
    assert.equal(reset.state.assistant, null);
    assert.equal(reset.state.sawitSeller, null);

    const host = await fetch(`http://127.0.0.1:${port}/panel?embed=1`);
    assert.equal(host.status, 200);
    const html = await host.text();
    assert.match(html, /MBG/);
    assert.match(html, /lang="id"/);
    const ov = await fetch(`http://127.0.0.1:${port}/overlay`, { redirect: 'manual' });
    assert.equal(ov.status, 302);
    assert.match(ov.headers.get('location'), /^\/themes\/mbg-sawit\//);
    const page = await fetch(`http://127.0.0.1:${port}/themes/mbg-sawit/index.html`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /scene3d/);
    const three = await fetch(`http://127.0.0.1:${port}/vendor/three/three.module.js`);
    assert.equal(three.status, 200);
    const files = await (await fetch(`http://127.0.0.1:${port}/api/theme-files?dir=music&theme=mbg-sawit`)).json();
    assert.ok(files.files.includes('lagu-mbg-sawit.mp3'));
    const themes = await (await fetch(`http://127.0.0.1:${port}/api/themes`)).json();
    assert.ok(themes.themes.some((t) => t.id === 'mbg-sawit' && t.active && t.hasOverlay));

    overlay.ws.close(); control.ws.close();
  } finally {
    child.kill('SIGTERM');
    await wait(200);
    try { child.kill('SIGKILL'); } catch {}
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
