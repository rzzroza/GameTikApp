import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNumberFromTag, pickApkAsset, checkUpdate, isAllowedApkUrl } from '../public/pwa/app-update.js';

test('app-update: build number comes from release tags', () => {
  assert.equal(buildNumberFromTag('v2.0.0-build.12'), 12);
  assert.equal(buildNumberFromTag('2.0.0-build.3'), 3);
  assert.equal(buildNumberFromTag('v1.0.0'), null);
  assert.equal(buildNumberFromTag(''), null);
});

test('app-update: picks only GitHub APK release assets', () => {
  const release = {
    tag_name: 'v2.0.0-build.7',
    assets: [
      { name: 'notes.txt', browser_download_url: 'https://github.com/duycuf/tiktok-live-kit/releases/download/v2.0.0-build.7/notes.txt' },
      { name: 'live-game-2.0.0-build.7.apk', browser_download_url: 'https://github.com/duycuf/tiktok-live-kit/releases/download/v2.0.0-build.7/live-game-2.0.0-build.7.apk' },
    ],
  };
  const apk = pickApkAsset(release);
  assert.equal(apk.name, 'live-game-2.0.0-build.7.apk');
  assert.equal(pickApkAsset({ assets: [{ name: 'x.apk', browser_download_url: 'http://evil.example/x.apk' }] }), null);
});

test('app-update: compares latest build with installed build', () => {
  const release = {
    tag_name: 'v2.0.0-build.12',
    assets: [{ name: 'live-game-2.0.0-build.12.apk', browser_download_url: 'https://github.com/duycuf/tiktok-live-kit/releases/download/v2.0.0-build.12/live-game-2.0.0-build.12.apk' }],
  };
  assert.equal(checkUpdate(11, release).available, true);
  assert.equal(checkUpdate(12, release).available, false);
  assert.equal(checkUpdate(13, release).available, false);
  assert.equal(checkUpdate(11, { tag_name: 'v2.0.0-build.12', assets: [] }).available, false);
});

test('app-update: install URL must be a release APK of the configured repo', () => {
  const url = 'https://github.com/duycuf/tiktok-live-kit/releases/download/v2.0.0-build.12/live-game-2.0.0-build.12.apk';
  assert.equal(isAllowedApkUrl(url, 'duycuf/tiktok-live-kit'), true);
  assert.equal(isAllowedApkUrl(url, 'someone/other'), false);
  assert.equal(isAllowedApkUrl('https://github.com/duycuf/tiktok-live-kit/releases/download/v1/a.exe', 'duycuf/tiktok-live-kit'), false);
  assert.equal(isAllowedApkUrl('https://evil.example/duycuf/tiktok-live-kit/releases/download/v1/a.apk', 'duycuf/tiktok-live-kit'), false);
});
