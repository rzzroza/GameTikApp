import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listThemes } from '../src/themes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('template themes are hidden from the public list', () => {
  for (const t of listThemes(path.join(ROOT, 'themes'))) {
    if (t.id.startsWith('template')) assert.equal(t.template, true, `${t.id} must be marked template`);
  }
});
