import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reactionFor, createSecondHost } from '../src/core/second-host.js';

const always = () => 0.5;

test('second-host: setiap mood punya reaksi, unknown mood diam', () => {
  for (const mood of ['netral', 'senyum', 'malu', 'kaget', 'cemberut', 'sedih', 'bangga']) {
    const line = reactionFor(mood, { rng: always });
    assert.ok(line.length > 0, `${mood} harus punya reaksi`);
    assert.ok(line.length < 80, `${mood} harus pendek`);
  }
  assert.equal(reactionFor('mood-yang-tidak-ada', { rng: always }), '');
});

test('second-host: gift punya reaksi sendiri', () => {
  const g = reactionFor('netral', { gift: true, rng: always });
  assert.ok(g.length > 0);
});

test('second-host: jeda minimum dihormati', () => {
  let t = 1000000;
  const h = createSecondHost({ minGapMs: 20000, chance: 1, now: () => t, rng: always });
  assert.ok(h.should('senyum'), 'boleh bicara pertama kali');
  t += 5000;
  assert.equal(h.should('senyum'), false, 'belum boleh setelah 5 detik');
  t += 20000;
  assert.ok(h.should('senyum'), 'boleh setelah lewat jeda');
});

test('second-host: peluang dipakai, gift selalu boleh', () => {
  let t = 1000000;
  const jarang = createSecondHost({ minGapMs: 0, chance: 0, now: () => t, rng: () => 0.99 });
  assert.equal(jarang.should('netral'), false, 'peluang 0 berarti diam');
  const gift = createSecondHost({ minGapMs: 0, chance: 0, now: () => t, rng: () => 0.99 });
  const line = gift.should('netral', { gift: true });
  assert.ok(line, 'gift harus tetap dapat reaksi walau peluang 0');
});

test('second-host: reset mengizinkan bicara lagi', () => {
  let t = 1000000;
  const h = createSecondHost({ minGapMs: 60000, chance: 1, now: () => t, rng: always });
  assert.ok(h.should('netral'));
  assert.equal(h.should('netral'), false);
  h.reset();
  assert.ok(h.should('netral'), 'setelah reset boleh lagi');
});
