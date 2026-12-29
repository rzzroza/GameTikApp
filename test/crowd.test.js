import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCrowdMeter, secondHostAllowed, CROWD_DEFAULTS } from '../src/core/crowd.js';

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

test('crowd: host kedua diam saat ramai', () => {
  const now = 1000000;
  const r = secondHostAllowed({ rate: 40, lastChatAt: now - 1000, now });
  assert.equal(r.allow, false);
  assert.equal(r.reason, 'ramai');
});

test('crowd: host kedua bicara saat sepi lama', () => {
  const now = 1000000;
  const r = secondHostAllowed({ rate: 2, lastChatAt: now - 60000, now });
  assert.equal(r.allow, true);
  assert.equal(r.reason, 'sepi');
});

test('crowd: belum sepi belum ramai berarti menunggu', () => {
  const now = 1000000;
  const r = secondHostAllowed({ rate: 5, lastChatAt: now - 5000, now });
  assert.equal(r.allow, false);
  assert.equal(r.reason, 'menunggu');
});

test('crowd: default masuk akal', () => {
  assert.ok(CROWD_DEFAULTS.busyThreshold > 0);
  assert.ok(CROWD_DEFAULTS.quietSeconds > 0);
});
