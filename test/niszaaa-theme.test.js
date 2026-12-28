import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTheme, settingValues } from '../src/themes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'themes', 'niszaaa');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const MOODS = ['netral', 'senyum', 'malu', 'kaget', 'cemberut', 'sedih', 'bangga', 'mikir'];

test('niszaaa: theme config, AI defaults, voice and settings', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'niszaaa');
  assert.equal(theme.id, 'niszaaa');
  assert.equal(theme.width, 1080);
  assert.equal(theme.height, 1920);
  assert.equal(theme.ai.enabled, true);
  assert.equal(theme.ai.baseUrl, 'https://api.deepseek.com');
  assert.equal(theme.ai.model, 'deepseek-chat');
  assert.equal(theme.voice.voice, 'id-ID-GadisNeural');
  assert.equal(theme.voice.prosody.pitch, '+25%');
  assert.equal(theme.voice.voices.female.voice, 'id-ID-GadisNeural');
  const key = theme.settings.find((s) => s.id === 'aiApiKey');
  assert.equal(key.secret, true);
  assert.equal(key.type, 'text');
  const v = settingValues(theme, {});
  assert.equal(v.aiCooldownMs, 3000);
  assert.equal(v.hostComment, true);
  assert.ok(theme.settings.some((s) => s.id === 'voiceFx'));
  assert.ok(theme.settings.some((s) => s.id === 'voiceSoftness'));
  const raw = read('theme.json');
  assert.ok(!/vi-VN/.test(raw));
  assert.ok(!/\u2014/.test(raw), 'no em dash');
});

test('niszaaa: character expressions and classroom background exist', () => {
  const jpg = fs.readFileSync(path.join(DIR, 'assets', 'kelas.jpg'));
  assert.ok(jpg.length > 10000, 'background too small');
  assert.equal(jpg.subarray(0, 2).toString('hex'), 'ffd8');
  for (const mood of MOODS) {
    const p = path.join(DIR, 'assets', `niszaaa-${mood}.webp`);
    const webp = fs.readFileSync(p);
    assert.ok(webp.length > 10000, `${mood} webp too small`);
    assert.equal(webp.subarray(0, 4).toString(), 'RIFF', `${mood} must be a WebP (RIFF)`);
    assert.equal(webp.subarray(8, 12).toString(), 'WEBP', `${mood} must be a WebP`);
  }
});

test('niszaaa: overlay wires SDK, mood images, safe zone and soft voice', () => {
  const html = read('index.html');
  const js = read('overlay.js');
  const css = read('overlay.css');
  for (const sdk of ['/sdk/live-sdk.js', '/sdk/audio.js', '/sdk/voice-fx.js']) assert.ok(html.includes(sdk), `missing ${sdk}`);
  assert.match(html, /\/pwa\/pwa\.js/);
  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /overlay\.css/);
  assert.match(html, /overlay\.js/);
  assert.ok(js.includes("has('safe')"));
  assert.ok(js.includes('document.hidden') && js.includes('cancelAnimationFrame'));
  assert.ok(js.includes('2.6e6'));
  for (const hook of ['VoiceFX.enqueue', 'VoiceFX.level', 'VoiceFX.setSettings', 'Kit.audio', "Live.on('settings'", "Live.on('host'", "Live.on('hostThink'", "Live.on('tts'"]) {
    assert.ok(js.includes(hook), `overlay missing ${hook}`);
  }
  for (const mood of MOODS) assert.ok(js.includes(mood), `overlay missing mood ${mood}`);
  assert.ok(!/\.innerHTML\s*=/.test(js), 'overlay must not use innerHTML');
  assert.match(css, /\.safe-zone\b/);
  for (const m of css.matchAll(/font-size:\s*(\d+)px/g)) assert.ok(Number(m[1]) >= 20, `font-size ${m[1]}px below 20px`);
});

test('niszaaa: host panel has AI status, password key field and test button', () => {
  const html = read('host.html');
  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /href="\/settings"/);
  assert.match(html, /role="group"/);
  assert.doesNotMatch(html, /role="tab"/);
  assert.match(html, /body\.embed/);
  assert.match(html, /os-panel-height/);
  assert.match(html, /type="password"/);
  assert.match(html, /id="aiTest"/);
  assert.match(html, /id="aiStatus"/);
  assert.match(html, /id="feed"/);
});
