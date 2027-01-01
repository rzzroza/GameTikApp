import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redactSettings, settingValues } from '../src/themes.js';

test('redactSettings menyembunyikan nilai rahasia, tetapi melaporkan apakah nilainya terisi', () => {
  const theme = {
    settings: [
      { id: 'aiApiKey', type: 'text', secret: true, default: '' },
      { id: 'aiModel', type: 'text', default: 'deepseek-chat' },
    ],
  };
  const values = settingValues(theme, { aiApiKey: 'sk-rahasia', aiModel: 'deepseek-chat' });
  assert.equal(values.aiApiKey, 'sk-rahasia');
  assert.deepEqual(redactSettings(theme, values), { aiApiKey: '********', aiModel: 'deepseek-chat' });
  assert.deepEqual(redactSettings(theme, { ...values, aiApiKey: '' }), { aiApiKey: '', aiModel: 'deepseek-chat' });
});
