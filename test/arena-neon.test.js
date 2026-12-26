import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArenaNeon, loadArenaNeonContent } from '../src/core/arena-neon.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function harness(opts = {}) {
  let t = 1_000_000;
  let timers = [];
  let seq = 0;
  const clock = {
    now: () => t,
    setTimer: (fn, ms) => { const id = ++seq; timers.push({ id, at: t + ms, fn }); return id; },
    clearTimer: (id) => { timers = timers.filter((x) => x.id !== id); },
    advance: (ms) => {
      const target = t + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const n = timers[0];
        if (!n || n.at > target) break;
        timers.shift(); t = n.at; n.fn();
      }
      t = target;
    },
  };
  const spoken = [];
  const game = createArenaNeon({
    config: opts.config, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    rng: opts.rng || (() => 0.5), onSpeak: (text, meta) => spoken.push({ text, meta }), onChange: opts.onChange,
  });
  return { game, clock, spoken };
}
const chat = (g, id, text) => g.ingest({ kind: 'chat', user: { id, name: `Nama ${id}` }, text });
const gift = (g, id, name, giftId = '', total = 1, count = 1) => g.ingest({ kind: 'gift', user: { id, name: `Nama ${id}` }, gift: { id: giftId, name, unitCoins: total }, total, count });

test('arena: content loads, a wave starts with four guards and a full core', () => {
  const content = loadArenaNeonContent(path.join(ROOT, 'themes/arena-neon'));
  assert.ok(content.config.waveMs >= 10000);
  assert.equal(content.config.guards.length, 4);
  const h = harness(); const g = h.game;
  assert.equal(g.state().kind, 'arena');
  assert.equal(g.state().phase, 'idle');
  g.start();
  const s = g.state();
  assert.equal(s.phase, 'wave');
  assert.equal(s.wave, 1);
  assert.equal(s.core, 100);
  assert.equal(s.guards.length, 4);
  assert.ok(s.phaseEndsAt > s.now);
});

test('arena: comments become neon enemies, guards shoot them down and credit their sender', () => {
  const h = harness(); const g = h.game;
  g.start();
  assert.equal(chat(g, 'u1', 'Halo semua'), true);
  assert.equal(chat(g, 'u1', '1'), false);
  const s0 = g.state();
  assert.equal(s0.enemies.length, 1);
  assert.equal(s0.enemies[0].kind, 'chat');
  assert.ok(s0.enemies[0].radius > 0.5, 'starts at the arena edge');
  h.clock.advance(8000);
  const s = g.state();
  assert.ok(s.score >= 10);
  assert.ok(s.ranking.some((p) => p.id === 'u1' && p.points >= 10));
});

test('arena: gifts become bosses, a big gift is a double boss, wave end gives bonus then rests', () => {
  const h = harness(); const g = h.game;
  g.start();
  gift(g, 'u2', 'Rose', '5655');
  const rose = g.state().enemies.find((e) => e.kind === 'gift');
  assert.ok(rose);
  assert.match(rose.label, /Rose/i);
  gift(g, 'u3', 'Confetti', '5585', 100, 1);
  const big = g.state().enemies.filter((e) => e.kind === 'gift').find((e) => e.big);
  assert.ok(big && big.maxHp >= 18);
  h.clock.advance(40000);
  let s = g.state();
  assert.equal(s.phase, 'rest');
  assert.equal(s.lastResult.reason, 'selesai');
  assert.ok(s.lastResult.bonus >= 60);
  h.clock.advance(5500);
  s = g.state();
  assert.equal(s.phase, 'wave');
  assert.equal(s.wave, 2);
  assert.equal(s.core, 100);
});

test('arena: enemies reaching the core drain it and a breach ends the wave', () => {
  const h = harness({ config: { spawnMs: 200, autoComments: ['Halo semua'], baseSpeed: 2, maxSpeed: 2 } }); const g = h.game;
  g.start();
  for (let i = 0; i < 45; i++) chat(g, 'u1', 'Seru banget');
  h.clock.advance(1200);
  const s = g.state();
  assert.equal(s.phase, 'rest');
  assert.equal(s.lastResult.reason, 'jebol');
  assert.equal(s.lastResult.bonus, 0);
  h.clock.advance(5500);
  assert.equal(g.state().wave, 2);
  assert.equal(g.state().core, 100);
});

test('arena: newMatch resets, skipPhase steps through waves, test helpers work', () => {
  const h = harness(); const g = h.game;
  g.start();
  chat(g, 'u1', 'Seru banget');
  h.clock.advance(5000);
  assert.ok(g.state().score > 0);
  g.skipPhase();
  assert.equal(g.state().phase, 'rest');
  g.skipPhase();
  assert.equal(g.state().phase, 'wave');
  assert.equal(g.state().wave, 2);
  g.newMatch();
  const s = g.state();
  assert.equal(s.wave, 1);
  assert.equal(s.score, 0);
  assert.deepEqual(s.ranking, []);
  for (const k of ['comments', 'rose', 'heart', 'big']) assert.ok(g.test(k), `test ${k}`);
  g.destroy();
});

test('arena: gifts during rest and idle are queued and arrive in the next wave', () => {
  const h = harness(); const g = h.game;
  gift(g, 'idle', 'Rose', '5655');
  g.start();
  assert.ok(g.state().enemies.some((e) => e.kind === 'gift'), 'idle gift arrives when the wave starts');

  g.skipPhase();
  assert.equal(g.state().phase, 'rest');
  assert.equal(gift(g, 'rest', 'Rose', '5655'), true, 'gift during rest is accepted');
  assert.equal(g.state().enemies.length, 0);
  assert.ok(g.state().feed.some((f) => f.kind === 'gift'));
  g.skipPhase();
  assert.equal(g.state().phase, 'wave');
  assert.ok(g.state().enemies.some((e) => e.kind === 'gift' && e.user.id === 'rest'));
  g.destroy();
});

test('arena: busy chat cuts automatic comments and viewer comments are worth more', () => {
  const h = harness({ config: { spawnMs: 500 } }); const g = h.game;
  g.start();
  chat(g, 'u1', 'Seru banget');
  const viewer = g.state().enemies.find((e) => e.user.id === 'u1');
  assert.ok(viewer.auto === false);
  assert.ok(viewer.maxHp >= 2);
  assert.ok(viewer.score > 6);
  g.skipPhase();
  h.clock.advance(5500);
  g.test('comments');
  for (let i = 0; i < 24; i++) chat(g, `c${i % 4}`, `komentar ramai ${i}`);
  const autos = new Set();
  for (let step = 0; step < 30; step++) {
    h.clock.advance(500);
    for (let i = 0; i < 4; i++) chat(g, `c${i}`, `ramai ${step} ${i}`);
    for (const e of g.state().enemies) if (e.auto) autos.add(e.id);
  }
  assert.ok(autos.size < 6, `auto comments should be reduced during busy chat, got ${autos.size}`);
  g.destroy();
});

test('arena: pause freezes the clock and input until resume', () => {
  const h = harness(); const g = h.game;
  g.start();
  assert.equal(g.pause(), true);
  const before = g.state();
  h.clock.advance(20000);
  const frozen = g.state();
  assert.equal(frozen.paused, true);
  assert.equal(frozen.phase, before.phase);
  assert.equal(frozen.now, before.now);
  assert.equal(chat(g, 'u1', 'Halo semua'), false);
  assert.equal(g.resume(), true);
  const resumed = g.state();
  assert.equal(resumed.paused, false);
  assert.equal(resumed.phase, before.phase);
  assert.equal(resumed.phaseEndsAt - resumed.now, before.phaseEndsAt - before.now);
});
