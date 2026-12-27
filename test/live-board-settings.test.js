import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTheme, settingValues } from '../src/themes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IDS = [
  'liveBoardEnabled', 'liveBoardLike', 'liveBoardGift', 'liveBoardComment', 'liveBoardFollow', 'liveBoardShare',
  'liveBoardActive', 'liveBoardTotals', 'liveBoardRecent', 'liveBoardGoal', 'liveBoardMode', 'liveBoardRows',
  'liveBoardInterval', 'liveBoardPosition', 'liveBoardTheme', 'liveBoardSize', 'liveBoardOpacity',
];

for (const id of ['meme-battle']) {
  test(`tempel live settings exist with valid defaults in ${id}`, () => {
    const theme = loadTheme(path.join(ROOT, 'themes'), id);
    const byId = new Map(theme.settings.map((s) => [s.id, s]));
    for (const key of IDS) assert.ok(byId.has(key), `${id} is missing ${key}`);
    const v = settingValues(theme, {});
    assert.equal(v.liveBoardEnabled, true);
    assert.equal(v.liveBoardMode, 'rotate');
    assert.equal(v.liveBoardRows, '5');
    assert.equal(v.liveBoardInterval, 8);
    assert.equal(v.liveBoardPosition, 'bottom-right');
    assert.equal(v.liveBoardTheme, 'light');
    assert.equal(v.liveBoardSize, 'medium');
    assert.equal(v.liveBoardOpacity, 100);
    assert.equal(byId.get('liveBoardInterval').unit, ' detik');
    assert.equal(byId.get('liveBoardOpacity').unit, '%');
    assert.equal(byId.get('hostCommentEvery').unit, ' detik');
    assert.deepEqual(settingValues(theme, { liveBoardMode: 'nope', liveBoardRows: 99, liveBoardInterval: 500, liveBoardOpacity: -10 }), {
      ...v, liveBoardMode: 'rotate', liveBoardRows: '5', liveBoardInterval: 30, liveBoardOpacity: 20,
    });
  });
}


for (const id of ['meme-battle', 'mbg-sawit']) {
  test(`voice effect settings exist with valid defaults in ${id}`, () => {
    const theme = loadTheme(path.join(ROOT, 'themes'), id);
    const byId = new Map(theme.settings.map((s) => [s.id, s]));
    assert.ok(byId.has('voiceFx'), `${id} is missing voiceFx`);
    assert.ok(byId.has('voiceSoftness'), `${id} is missing voiceSoftness`);
    assert.equal(byId.get('voiceSoftness').unit, '%');
    const v = settingValues(theme, {});
    assert.equal(v.voiceFx, true);
    assert.equal(v.voiceSoftness, 70);
    assert.equal(settingValues(theme, { voiceSoftness: 500 }).voiceSoftness, 100);
    assert.equal(settingValues(theme, { voiceSoftness: -5 }).voiceSoftness, 0);
  });
}

test('template themes are hidden from the public list', async () => {
  const { listThemes } = await import('../src/themes.js');
  for (const t of listThemes(path.join(ROOT, 'themes'))) {
    if (t.id.startsWith('template')) assert.equal(t.template, true, `${t.id} must be marked template`);
  }
  for (const id of ['meme-battle', 'mbg-sawit']) assert.ok(listThemes(path.join(ROOT, 'themes')).some((t) => t.id === id && !t.template));
});
