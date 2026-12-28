import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNumberFromTag, pickApkAsset, checkUpdate, isAllowedApkUrl } from '../public/pwa/app-update.js';

const repo = 'rzzroza/OpenStream';
const asset = (name) => ({ name, browser_download_url: `https://github.com/${repo}/releases/download/v2.0.0-build.7/${name}` });

test('app-update: build number comes from release tags', () => {
  assert.equal(buildNumberFromTag('v2.0.0-build.12'), 12);
  assert.equal(buildNumberFromTag('2.0.0-build.3'), 3);
  assert.equal(buildNumberFromTag('v1.0.0'), null);
  assert.equal(buildNumberFromTag(''), null);
});

test('app-update: picks the APK matching the device ABI, falls back to universal', () => {
  const release = {
    tag_name: 'v2.0.0-build.7',
    assets: [
      { name: 'notes.txt', browser_download_url: `https://github.com/${repo}/releases/download/v2.0.0-build.7/notes.txt` },
      asset('openstream-2.0.0-build.7-arm64-v8a.apk'),
      asset('openstream-2.0.0-build.7-armeabi-v7a.apk'),
    ],
  };
  assert.equal(pickApkAsset(release, 'arm64-v8a').name, 'openstream-2.0.0-build.7-arm64-v8a.apk');
  assert.equal(pickApkAsset(release, 'armeabi-v7a').name, 'openstream-2.0.0-build.7-armeabi-v7a.apk');
  assert.equal(pickApkAsset(release, 'x86_64'), null);
  const withUniversal = { assets: [...release.assets, asset('openstream-2.0.0-build.7.apk')] };
  assert.equal(pickApkAsset(withUniversal, 'x86_64').name, 'openstream-2.0.0-build.7.apk');
  assert.equal(pickApkAsset(withUniversal, 'arm64-v8a').name, 'openstream-2.0.0-build.7-arm64-v8a.apk');
  assert.equal(pickApkAsset({ assets: [{ name: 'x.apk', browser_download_url: 'http://evil.example/x.apk' }] }), null);
});

test('app-update: compares latest build with installed build', () => {
  const release = {
    tag_name: 'v2.0.0-build.12',
    assets: [asset('openstream-2.0.0-build.12-arm64-v8a.apk')],
  };
  assert.equal(checkUpdate(11, release, 'arm64-v8a').available, true);
  assert.equal(checkUpdate(12, release, 'arm64-v8a').available, false);
  assert.equal(checkUpdate(13, release, 'arm64-v8a').available, false);
  assert.equal(checkUpdate(11, release, 'armeabi-v7a').available, false);
  assert.equal(checkUpdate(11, { tag_name: 'v2.0.0-build.12', assets: [] }).available, false);
});

test('app-update: install URL must be a release APK of the configured repo', () => {
  const url = `https://github.com/${repo}/releases/download/v2.0.0-build.12/openstream-2.0.0-build.12-arm64-v8a.apk`;
  assert.equal(isAllowedApkUrl(url, repo), true);
  assert.equal(isAllowedApkUrl(url, 'someone/other'), false);
  assert.equal(isAllowedApkUrl(`https://github.com/${repo}/releases/download/v1/a.exe`, repo), false);
  assert.equal(isAllowedApkUrl(`https://evil.example/${repo}/releases/download/v1/a.apk`, repo), false);
});

test('app-update: versi terpasang lebih baru dari rilis terlihat tidak dilaporkan "terbaru"', () => {
  // Kasus nyata 2026-12-28: build.14 terpasang, build.14 masih draft,
  // sehingga /releases/latest mengembalikan build.8. Aplikasi harus menyadari
  // bahwa ia lebih baru, bukan mengklaim sudah terbaru.
  const draftBehind = { tag_name: 'v2.0.0-build.8', assets: [{ name: 'openstream-2.0.0-build.8-arm64-v8a.apk', browser_download_url: 'https://github.com/rzzroza/OpenStream/releases/download/v2.0.0-build.8/openstream-2.0.0-build.8-arm64-v8a.apk' }] };
  const c = checkUpdate(14, draftBehind, 'arm64-v8a');
  assert.equal(c.available, false);
  assert.equal(c.latestBuild, 8);
  assert.ok(14 > c.latestBuild, 'aplikasi harus mendeteksi dirinya lebih baru dari rilis yang terlihat');
});

test('app-update: rilis yang lebih baru tetap terdeteksi', () => {
  const newer = { tag_name: 'v2.0.0-build.16', assets: [{ name: 'openstream-2.0.0-build.16-arm64-v8a.apk', browser_download_url: 'https://github.com/rzzroza/OpenStream/releases/download/v2.0.0-build.16/openstream-2.0.0-build.16-arm64-v8a.apk' }] };
  const c = checkUpdate(14, newer, 'arm64-v8a');
  assert.equal(c.available, true);
  assert.equal(c.latestBuild, 16);
});
