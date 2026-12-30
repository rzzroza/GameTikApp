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

test('template themes are hidden from the public list', async () => {
  const { listThemes } = await import('../src/themes.js');
  for (const t of listThemes(path.join(ROOT, 'themes'))) {
    if (t.id.startsWith('template')) assert.equal(t.template, true, `${t.id} must be marked template`);
  }
});
