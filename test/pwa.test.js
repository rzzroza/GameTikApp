import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PWA = path.join(ROOT, 'public/pwa');

test('pwa: manifest lists name, start url, standalone display, and 192/512 icons', () => {
  const m = JSON.parse(fs.readFileSync(path.join(PWA, 'manifest.webmanifest'), 'utf8'));
  assert.ok(m.name);
  assert.equal(m.start_url, '/games');
  assert.equal(m.display, 'standalone');
  assert.equal(m.lang, 'id');
  const sizes = m.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  assert.ok(m.icons.some((i) => String(i.purpose || '').includes('maskable')));
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(ROOT, 'public', i.src.replace(/^\//, ''))), `${i.src} missing`);
});

test('pwa: icons are real PNG files with the declared dimensions', () => {
  for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]]) {
    const b = fs.readFileSync(path.join(PWA, 'icons', name));
    assert.equal(b.subarray(1, 4).toString(), 'PNG');
    assert.equal(b.readUInt32BE(16), size);
    assert.equal(b.readUInt32BE(20), size);
  }
});

test('pwa: service worker caches only static shell and skips live routes', () => {
  const sw = fs.readFileSync(path.join(PWA, 'sw.js'), 'utf8');
  assert.match(sw, /\/games/);
  assert.match(sw, /\/pwa\//);
  for (const skip of ['/api/', '/ws', '/tts/', '/overlay', '/themes/']) assert.ok(sw.includes(skip), `sw must skip ${skip}`);
  assert.match(sw, /method !== 'GET'|method === 'GET'/);
});

test('pwa: install button appears when the browser allows it and stays off the overlay', () => {
  const js = fs.readFileSync(path.join(PWA, 'pwa.js'), 'utf8');
  assert.match(js, /beforeinstallprompt/);
  assert.match(js, /Pasang aplikasi/);
  assert.match(js, /isOverlay/);
});

test('pwa: pages declare manifest, theme color, and register the service worker', () => {
  for (const f of ['public/games.html', 'themes/meme-battle/host.html', 'themes/serbu-komentar/host.html', 'themes/lari-kilat/host.html', 'themes/arena-neon/host.html']) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/, f);
    assert.match(html, /name="theme-color"/, f);
  }
  for (const f of ['themes/meme-battle/index.html', 'themes/serbu-komentar/index.html', 'themes/lari-kilat/index.html', 'themes/arena-neon/index.html']) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/, f);
    assert.match(html, /src="\/pwa\/pwa\.js"/, f);
  }
});
