import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect(port, role) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const msgs = [];
  const waiters = [];
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    msgs.push(msg);
    for (const w of [...waiters]) if (w.test(msg)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(msg); }
  });
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  ws.send(JSON.stringify({ type: 'hello', role }));
  const next = (testFn, ms = 4000) => new Promise((resolve, reject) => {
    const found = msgs.find(testFn);
    if (found) return resolve(found);
    const w = { test: testFn, resolve };
    waiters.push(w);
    setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) waiters.splice(i, 1); reject(new Error('timeout waiting for ws message')); }, ms);
  });
  return { ws, msgs, next, send: (m) => ws.send(JSON.stringify(m)) };
}

test('server: autopilot meme-battle via WebSocket, host panel at /, overlay state on reload', async () => {
  const port = 4000 + Math.floor(Math.random() * 2000);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mb-data-'));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'pipe'],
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
    assert.equal(health.theme, 'meme-battle');

    const overlay = await connect(port, 'overlay');
    const init = await overlay.next((m) => m.type === 'init');
    assert.ok(init.game, 'init includes game state');
    assert.equal(init.game.cards.length, 4);
    assert.equal(init.game.rounds, 3);
    assert.ok(['prep', 'vote', 'result'].includes(init.game.phase));

    // A foreign Origin is refused on the WebSocket handshake.
    const foreign = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { Origin: 'https://evil.example' } });
    const refused = await new Promise((resolve) => {
      foreign.addEventListener('open', () => resolve(false));
      foreign.addEventListener('error', () => resolve(true));
    });
    assert.equal(refused, true, 'cross-origin WebSocket is refused');
    foreign.close();

    const control = await connect(port, 'control');
    await control.next((m) => m.type === 'init');
    control.send({ type: 'gameControl', action: 'newMatch' });
    const prep = await overlay.next((m) => m.type === 'game' && m.state.phase === 'prep' && m.state.round === 1);
    assert.equal(prep.state.cards.length, 4);
    control.send({ type: 'gameControl', action: 'skip' });
    const vote = await overlay.next((m) => m.type === 'game' && m.state.phase === 'vote');
    assert.ok(vote.state.phaseEndsAt > vote.state.now);

    control.send({ type: 'gameTest', kind: 'votes', n: 3 });
    const voted = await overlay.next((m) => m.type === 'game' && m.state.totalVotes === 3);
    assert.equal(voted.state.voterCount, 3);

    control.send({ type: 'gameTest', kind: 'fingerHeart' });
    const five = await overlay.next((m) => m.type === 'game' && m.state.cards.length === 5);
    assert.equal(five.state.totalVotes, 3, 'finger heart keeps votes');

    control.send({ type: 'gameTest', kind: 'rose' });
    const reset = await overlay.next((m) => m.type === 'game' && m.state.usedGifts.shuffle === true);
    assert.equal(reset.state.cards.length, 4);
    assert.equal(reset.state.totalVotes, 0);

    // a freshly loaded overlay rebuilds the same state from the server
    const overlay2 = await connect(port, 'overlay');
    const init2 = await overlay2.next((m) => m.type === 'init');
    assert.equal(init2.game.phase, 'vote');
    assert.equal(init2.game.usedGifts.shuffle, true);
    assert.equal(init2.game.cards.length, 4);

    const root = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual' });
    assert.equal(root.status, 302);
    assert.equal(root.headers.get('location'), '/games');
    const games = await fetch(`http://127.0.0.1:${port}/games`);
    assert.equal(games.status, 200);
    assert.match(await games.text(), /PILIH/);
    const ownFiles = await (await fetch(`http://127.0.0.1:${port}/api/theme-files?dir=music&theme=lari-kilat`)).json();
    assert.ok(ownFiles.files.includes('lagu-lari-kilat.mp3'), 'theme-files lists the requested theme assets');
    const activeFiles = await (await fetch(`http://127.0.0.1:${port}/api/theme-files?dir=music`)).json();
    assert.ok(activeFiles.files.includes('lagu-meme-battle.mp3'));
    const themes = await (await fetch(`http://127.0.0.1:${port}/api/themes`)).json();
    assert.ok(themes.themes.some((t) => t.id === 'meme-battle' && t.active));
    assert.ok(themes.themes.some((t) => t.id === 'serbu-komentar' && !t.active));
    const host = await fetch(`http://127.0.0.1:${port}/panel`);
    assert.equal(host.status, 200);
    const html = await host.text();
    assert.match(html, /Vote Kebiasaan/i);
    assert.match(html, /lang="id"/);
    const ctrl = await fetch(`http://127.0.0.1:${port}/control/`, { redirect: 'manual' });
    assert.ok([301, 302, 303, 307, 308].includes(ctrl.status));
    assert.equal(ctrl.headers.get('location'), '/panel');
    const ov = await fetch(`http://127.0.0.1:${port}/overlay`, { redirect: 'manual' });
    assert.equal(ov.status, 302);
    assert.match(ov.headers.get('location'), /^\/themes\/meme-battle\//);

    // switching the live game through the dashboard endpoint and back
    const pick = await fetch(`http://127.0.0.1:${port}/api/theme`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'serbu-komentar' }) });
    assert.equal(pick.status, 200);
    const ovNew = await fetch(`http://127.0.0.1:${port}/overlay`, { redirect: 'manual' });
    assert.match(ovNew.headers.get('location'), /^\/themes\/serbu-komentar\//);
    // game 2 over the same WebSocket: its own arena state, panel host, and test route
    const arena = await connect(port, 'overlay');
    const aInit = await arena.next((m) => m.type === 'init');
    assert.equal(aInit.game.kind, 'serbu');
    assert.ok(['wave', 'rest'].includes(aInit.game.phase));
    const aHost = await fetch(`http://127.0.0.1:${port}/panel`);
    assert.match(await aHost.text(), /Serbu Komentar/i);
    control.send({ type: 'gameControl', action: 'newMatch' });
    await arena.next((m) => m.type === 'game' && m.state.kind === 'serbu' && m.state.wave === 1);
    control.send({ type: 'gameTest', kind: 'comments' });
    const aChat = await arena.next((m) => m.type === 'game' && m.state.kind === 'serbu' && m.state.enemies.length > 0);
    assert.ok(aChat.state.enemies.every((e) => e.kind === 'chat'));
    control.send({ type: 'gameTest', kind: 'rose' });
    const aGift = await arena.next((m) => m.type === 'game' && m.state.kind === 'serbu' && m.state.enemies.some((e) => e.kind === 'gift'));
    assert.ok(aGift.state.enemies.some((e) => e.label === 'Bos Rose'));
    arena.ws.close();

    const back = await fetch(`http://127.0.0.1:${port}/api/theme`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'meme-battle' }) });
    assert.equal(back.status, 200);

    overlay.ws.close(); overlay2.ws.close(); control.ws.close();
  } finally {
    child.kill('SIGTERM');
    await wait(200);
    try { child.kill('SIGKILL'); } catch {}
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('server: controlToken protects host WebSocket and theme switch', async () => {
  const port = 4000 + Math.floor(Math.random() * 2000);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mb-token-'));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir, KIT_CONTROL_TOKEN: 'rahasia-host' }, stdio: ['ignore', 'pipe', 'pipe'],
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

    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const msgs = [];
    ws.addEventListener('message', (m) => msgs.push(JSON.parse(m.data)));
    await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
    ws.send(JSON.stringify({ type: 'hello', role: 'control', token: 'salah' }));
    for (let i = 0; i < 40 && !msgs.length; i++) await wait(50);
    assert.equal(msgs[0]?.type, 'error');
    ws.close();

    const denied = await fetch(`http://127.0.0.1:${port}/api/theme`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'serbu-komentar' }) });
    assert.equal(denied.status, 401);
    const allowed = await fetch(`http://127.0.0.1:${port}/api/theme`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-control-token': 'rahasia-host' }, body: JSON.stringify({ id: 'serbu-komentar' }) });
    assert.equal(allowed.status, 200);

    const ok = await connect(port, 'overlay');
    await ok.next((m) => m.type === 'init');
    ok.ws.close();
  } finally {
    child.kill('SIGTERM');
    await wait(200);
    try { child.kill('SIGKILL'); } catch {}
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
