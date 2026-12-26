import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IDS = ['meme-battle', 'serbu-komentar', 'lari-kilat', 'arena-neon'];

for (const id of IDS) {
  test(`${id}: overlay wires VoiceFX, HostLife, Kit.audio and live settings`, () => {
    const js = fs.readFileSync(path.join(ROOT, 'themes', id, 'overlay.js'), 'utf8');
    const html = fs.readFileSync(path.join(ROOT, 'themes', id, 'index.html'), 'utf8');
    for (const sdk of ['live-sdk.js', 'audio.js', 'voice-fx.js', 'host-life.js']) assert.ok(html.includes(`/sdk/${sdk}`), `${id} missing ${sdk}`);
    for (const hook of ['VoiceFX.setSettings', 'VoiceFX.enqueue', 'HostLife.attach', 'Kit.audio', "Live.on('settings'"]) {
      assert.ok(js.includes(hook), `${id} overlay missing ${hook}`);
    }
  });
  test(`${id}: host panel exposes voice effect settings`, () => {
    const html = fs.readFileSync(path.join(ROOT, 'themes', id, 'host.html'), 'utf8');
    assert.match(html, /id="voiceFx"/);
    assert.match(html, /id="voiceSoftness"/);
  });
}
