import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeServerUrl, serverTarget, embeddedGamesUrl } from '../mobile/www/url.js';

test('mobile: layar setup hanya menerima server http dan https', () => {
  assert.equal(normalizeServerUrl('192.168.1.10:3939/'), 'http://192.168.1.10:3939');
  assert.equal(normalizeServerUrl('https://game.contoh.id/path/?x=1#y'), 'https://game.contoh.id/path');
  assert.equal(normalizeServerUrl(''), '');
  assert.equal(normalizeServerUrl('ftp://game.contoh.id'), null);
  assert.equal(normalizeServerUrl('https://user:pass@game.contoh.id'), null);
  assert.equal(normalizeServerUrl('not a url'), null);
});

test('mobile: target server membuka Beranda dengan token opsional', () => {
  assert.equal(serverTarget('http://192.168.1.10:3939', ''), 'http://192.168.1.10:3939/home');
  assert.equal(serverTarget('https://game.contoh.id', 'a b'), 'https://game.contoh.id/home?token=a%20b');
});

test('mobile: server tertanam membuka halaman Beranda lokal', () => {
  assert.equal(embeddedGamesUrl(), 'http://127.0.0.1:3939/home');
  assert.equal(embeddedGamesUrl('http://127.0.0.1:4000/'), 'http://127.0.0.1:4000/home');
});
