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
import { createMemeBattle } from '../src/core/meme-battle.js';
import { createMbgSawit, loadMbgSawitContent } from '../src/core/mbg-sawit.js';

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
    cwd: ROOT, env: { ...process.env, PORT: String(port), KIT_DATA_DIR: dataDir, THEME: 'meme-battle', KIT_PREVIEW: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'],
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

test('server: remote auth rejects spoofed Host, handles bad URLs/size/CSRF, sets CSP and guards asset routes', async () => {
  await withServer({ KIT_CONTROL_TOKEN: 'rahasia-host', KIT_ALLOW_LAN: '1' }, async (port) => {
    const remote = { localAddress: '127.0.0.2' };

    // Spoofing Host: 127.0.0.1 from a non-loopback socket must still require the token.
    const themed = await request(port, {
      ...remote, method: 'POST', path: '/api/theme',
      headers: { Host: '127.0.0.1', 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'meme-battle' }),
    });
    assert.equal(themed.status, 401);
    const remoteInfo = await request(port, { ...remote, path: '/api/remote', headers: { Host: '127.0.0.1' } });
    assert.equal(remoteInfo.status, 401);
    const remoteAuthed = await request(port, { ...remote, path: '/api/remote', headers: { Host: '127.0.0.1', 'x-control-token': 'rahasia-host' } });
    assert.equal(remoteAuthed.status, 200);
    assert.equal('token' in JSON.parse(remoteAuthed.body), false, 'remote /api/remote never leaks the token');

    // Asset routes are guarded before serving.
    for (const p of ['/tts/x.mp3', '/vendor/three/three.module.js', '/sdk/kit.js', '/themes/meme-battle/index.html']) {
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

test('session: flush writes pending state immediately and players are capped', () => {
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

test('voice: remember ignores blocked words supplied by the theme', () => {
  const v = createVoice();
  const cfg = { enabled: true, gift: ['{ten}: {loi}'], fallbackWords: ['Cadangan'] };
  v.remember('u1', 'kata rahasia sekali', ['rahasia']);
  let line = v.line(cfg, { kind: 'gift', user: { id: 'u1', name: 'Ani' }, total: 1 });
  assert.equal(line, 'Ani: Cadangan');
  v.remember('u1', 'semoga sehat selalu');
  line = v.line(cfg, { kind: 'gift', user: { id: 'u1', name: 'Ani' }, total: 1 });
  assert.equal(line, 'Ani: semoga sehat selalu');
});

test('telemetry: meme-battle waves count per match and maxWave follows the round', () => {
  const tel = createTelemetry();
  tel.observeGame({ kind: 'vote', matchNo: 1, round: 1, lastResult: { wave: 1, round: 1, reason: 'hasil', score: 3 } });
  tel.observeGame({ kind: 'vote', matchNo: 2, round: 1, lastResult: { wave: 1, round: 1, reason: 'hasil', score: 4 } });
  tel.observeGame({ kind: 'vote', matchNo: 2, round: 3, lastResult: { wave: 3, round: 3, reason: 'hasil' } });
  const s = tel.snapshot();
  assert.equal(s.game.finishes, 3, 'same wave in a new match is a new finish');
  assert.equal(s.game.maxWave, 3);
  tel.observeGame({ kind: 'vote', round: 4 });
  assert.equal(tel.snapshot().game.maxWave, 4);
});

test('tts: one line shares a 20s budget across retries and fails fast once spent', async () => {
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

test('meme-battle: state drops voter list but keeps scores and ranking copies', () => {
  const situations = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, text: `Situasi ${i}` }));
  const cards = Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, text: `Kartu ${i}` }));
  const g = createMemeBattle({ situations, cards, config: { roundsPerMatch: 3 }, now: () => 0, setTimer: () => 1, clearTimer: () => {} });
  g.start();
  const s = g.state();
  assert.equal('voters' in s, false);
  assert.deepEqual(s.scores, {});
  assert.ok(Array.isArray(s.lastRanking));
});

test('mbg-sawit: cached top lists stay sorted and refresh after new activity', () => {
  const content = loadMbgSawitContent(path.join(ROOT, 'themes/mbg-sawit'));
  const g = createMbgSawit({ menu: content.menu, config: content.config, now: () => 1000, rng: () => 0.1 });
  g.ingest({ kind: 'chat', user: { id: 'c', name: 'Citra' }, text: 'mbg' });
  g.ingest({ kind: 'chat', user: { id: 'a', name: 'Ani' }, text: 'mbg' });
  g.ingest({ kind: 'chat', user: { id: 'b', name: 'Budi' }, text: 'sawit' });
  let s = g.state();
  assert.deepEqual(s.topCommenters.map((p) => p.id), ['a', 'b', 'c'], 'ties sort by name');
  assert.deepEqual(g.state().topCommenters, s.topCommenters);
  g.ingest({ kind: 'chat', user: { id: 'b', name: 'Budi' }, text: 'sawit' });
  s = g.state();
  assert.deepEqual(s.topCommenters.map((p) => p.id), ['b', 'a', 'c'], 'cache invalidates on chat');
  g.ingest({ kind: 'gift', user: { id: 'd', name: 'Dewi' }, gift: { id: '999', name: 'Lion' }, total: 50 });
  s = g.state();
  assert.equal(s.topGifters[0].id, 'd');
});

test('overlay: inactive theme links redirect to the active overlay and mismatched game state is ignored', async () => {
  await withServer({ THEME: 'mbg-sawit' }, async (port) => {
    for (const [p, want] of [
      ['/themes/meme-battle/index.html', '/overlay'],
      ['/themes/meme-battle/', '/overlay'],
      ['/themes/meme-battle/index.html?safe=1', '/overlay?safe=1'],
    ]) {
      const res = await request(port, { path: p });
      assert.equal(res.status, 302, `${p} redirects`);
      assert.equal(res.headers.location, want, `${p} location`);
    }
    const active = await request(port, { path: '/themes/mbg-sawit/index.html' });
    assert.equal(active.status, 200, 'active overlay is served');
    const asset = await request(port, { path: '/themes/meme-battle/overlay.js' });
    assert.equal(asset.status, 200, 'inactive theme assets still load');
    const overlay = await request(port, { path: '/overlay' });
    assert.equal(overlay.status, 302);
    assert.match(overlay.headers.location, /^\/themes\/mbg-sawit\//);
  });

  const app = fs.readFileSync(path.join(ROOT, 'public/pwa/app.js'), 'utf8');
  assert.doesNotMatch(app, /\/themes\/\$\{encodeURIComponent\(theme\.id\)\}\/index\.html/);
  assert.match(app, /if \(theme\.active\) \{[\s\S]{0,220}open\.href = '\/overlay'/);
  const dark = fs.readFileSync(path.join(ROOT, 'themes/meme-battle/overlay.js'), 'utf8');
  assert.match(dark, /function setGame\(next\) \{\s*if \(!next \|\| !Number\.isFinite\(next\.rounds\) \|\| typeof next\.phase !== 'string'\) return;/);
  const mbg = fs.readFileSync(path.join(ROOT, 'themes/mbg-sawit/overlay.js'), 'utf8');
  assert.match(mbg, /function setGame\(next\) \{\s*if \(!next \|\| !next\.stalls\) return;/);
});

test('front-end: redirects, backoff, shell-only SW fallback, touch targets, labels and docs', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'public/pwa/sw.js'), 'utf8');
  assert.match(sw, /shellNav/);
  assert.match(sw, /shellNav \? fetch\(req\)\.catch\(\(\) => caches\.match\('\/home'\)\) : fetch\(req\)/);

  for (const f of ['public/pwa/app.js', 'themes/meme-battle/host.html', 'themes/mbg-sawit/host.html']) {
    const js = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.match(js, /retryMs/, `${f} has retry backoff`);
    assert.match(js, /Math\.min\(15000/, `${f} caps retry delay`);
    assert.doesNotMatch(js, /setTimeout\(connect, 1500\)/, `${f} no fixed reconnect`);
  }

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

  const host = fs.readFileSync(path.join(ROOT, 'themes/meme-battle/host.html'), 'utf8');
  assert.match(host, /Ronde terjauh/);
  assert.doesNotMatch(host, /Gelombang terjauh/);

  const overlay = fs.readFileSync(path.join(ROOT, 'themes/mbg-sawit/overlay.js'), 'utf8');
  const overlayCss = fs.readFileSync(path.join(ROOT, 'themes/mbg-sawit/overlay.css'), 'utf8');
  const index = fs.readFileSync(path.join(ROOT, 'themes/mbg-sawit/index.html'), 'utf8');
  assert.match(overlay, /innerWidth > innerHeight/);
  assert.match(overlay, /landscape \? 1920 : 1080/);
  assert.match(overlay, /camera\.aspect = W \/ H/);
  assert.match(overlay, /renderer\.setSize\(W, H, false\)/);
  assert.match(overlay, /setPileMore/);
  assert.match(index, /id="mbgMore"/);
  assert.match(index, /id="sawitMore"/);
  assert.match(overlayCss, /#stage\[data-layout="landscape"\]/);

  const design = fs.readFileSync(path.join(ROOT, 'DESIGN.md'), 'utf8');
  for (const token of ['#0F0F10', '#FF6B5A', '--radius: 22px', 'SF Pro', '1920x1080']) assert.ok(design.includes(token), `DESIGN.md mentions ${token}`);
  assert.ok(!design.includes('#141312'));
});
