import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCrowdMeter, CROWD_DEFAULTS } from '../src/core/crowd.js';

test('crowd: laju naik saat komentar masuk dan turun setelah jendela lewat', () => {
  let t = 1000000;
  const m = createCrowdMeter({ now: () => t, windowMs: 60000 });
  for (let i = 0; i < 5; i++) { m.hit(); t += 1000; }
  assert.equal(m.rate(), 5);
  t += 61000; // lewat jendela
  assert.equal(m.rate(), 0, 'laju harus turun sendiri saat chat berhenti');
});

test('crowd: ambang ramai dihormati', () => {
  let t = 1000000;
  const m = createCrowdMeter({ now: () => t });
  for (let i = 0; i < 25; i++) { m.hit(); t += 100; }
  assert.equal(m.busy(20), true);
  assert.equal(m.busy(30), false, '25 komentar belum ramai kalau ambang 30');
});

test('crowd: host kedua hanya diam saat chat ramai', () => {
  let t = 1000000;
  const m = createCrowdMeter({ now: () => t });
  for (let i = 0; i < 40; i++) { m.hit(); t += 100; }
  assert.equal(m.busy(), true, 'ramai: host kedua diam');
  const sepi = createCrowdMeter({ now: () => t });
  sepi.hit();
  assert.equal(sepi.busy(), false, 'satu komentar baru masuk bukan alasan untuk diam');
});

test('crowd: default masuk akal', () => {
  assert.ok(CROWD_DEFAULTS.busyThreshold > 0);
});
