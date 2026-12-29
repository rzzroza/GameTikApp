import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTheme, listThemes, settingValues, redactSettings } from '../src/themes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'themes', 'taila');

test('taila: theme loads as a 3D scene with the host AI enabled', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  assert.equal(theme.id, 'taila');
  assert.equal(theme.width, 1080);
  assert.equal(theme.height, 1920);
  assert.equal(theme.scene.renderer, '3d');
  assert.equal(theme.scene.world, 'assets/3d/classroom.glb');
  assert.equal(theme.scene.characters, undefined);
  assert.equal(theme.ai.enabled, true);
  assert.equal(theme.ai.baseUrl, 'https://api.deepseek.com');
  assert.match(theme.ai.persona, /Taila/);
});

test('taila: host is a fixed 3D npc using the taila character', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const host = theme.npcs.find((n) => n.id === 'host');
  assert.ok(host, 'host npc must exist');
  assert.equal(host.character, 'taila');
  assert.equal(host.at, 'stage');
  const ch = theme.characters.find((c) => c.id === 'taila');
  assert.ok(ch, 'taila character must exist');
  assert.equal(ch.model, 'assets/3d/taila.glb');
  assert.equal(ch.height, 1.62);
  assert.equal(ch.clips.idle, 'Idle');
});

test('taila: the API key is secret and never leaves the server', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const key = theme.settings.find((s) => s.id === 'aiApiKey');
  assert.equal(key.secret, true);
  const values = settingValues(theme, { aiApiKey: 'sk-rahasia' });
  assert.equal(values.aiApiKey, 'sk-rahasia');
  assert.equal(redactSettings(theme, values).aiApiKey, '********');
  assert.equal(settingValues(theme, {}).aiCooldownMs, 3000);
});

test('taila: no em dash, no emoji, no Vietnamese in the theme text', () => {
  for (const f of ['theme.json', 'scene.json', 'CREDITS.md', 'theme.js']) {
    const raw = fs.readFileSync(path.join(DIR, f), 'utf8');
    assert.ok(!/\u2014/.test(raw), `${f} has an em dash`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(raw), `${f} has an emoji`);
    assert.ok(!/vi-VN|\{loi\}|\{qua\}/.test(raw.replace(/CREDITS\.md/, '')), `${f} has Vietnamese text`);
  }
});

test('taila: the overlay loads the 3D engine in the documented order', () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const order = ['/sdk/live-sdk.js', '/sdk/scene.js', '/sdk/scene3d.js', '/sdk/hud.js', '/sdk/kit.js', 'theme.js'];
  let at = -1;
  for (const f of order) {
    const next = html.indexOf(f);
    assert.ok(next > at, `${f} must load after the previous engine file`);
    at = next;
  }
  assert.match(html, /"three":\s*"\/vendor\/three\/three\.module\.js"/);
});

test('taila: appears on the game page as a ready (non-template) theme', () => {
  const all = listThemes(path.join(ROOT, 'themes'));
  const t = all.find((x) => x.id === 'taila');
  assert.ok(t, 'taila must be listed');
  assert.equal(t.template, false);
});
