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

test('arena: split enemies break into two minis when shot down', () => {
  const seq = [0.1, 0.5];
  let i = 0;
  const rng = () => (i++ === 0 ? 0 : seq[(i - 2) % seq.length]);
  const h = harness({ rng, config: { spawnMs: 99999, autoComments: ['Halo semua'] } }); const g = h.game;
  g.start();
  chat(g, 'u1', 'Seru banget');
  const s0 = g.state();
  assert.equal(s0.enemies[0].variant, 'split');
  h.clock.advance(400);
  const s = g.state();
  assert.ok(s.enemies.some((e) => e.variant === 'mini'), 'split enemy leaves mini enemies behind');
  assert.ok(s.totals.kills >= 1);
  g.destroy();
});

test('arena: armored enemies only take damage when a guard is aimed at them', () => {
  const seq = [0.2, 0.75];
  let i = 0;
  const rng = () => (i++ === 0 ? 0 : seq[(i - 2) % seq.length]);
  const h = harness({ rng, config: { spawnMs: 99999, autoComments: ['Halo semua'] } }); const g = h.game;
  g.start();
  chat(g, 'u1', 'Seru banget');
  const target = g.state().enemies[0];
  assert.equal(target.variant, 'armor');
  const hp = target.hp;
  h.clock.advance(200);
  assert.equal(g.state().enemies.find((e) => e.id === target.id)?.hp, hp, 'no shot lands from the wrong angle');
  g.destroy();
});

test('arena: final wave boss ends the match into ranking and starts the next match', () => {
  const h = harness({ config: { finalWave: 2, rankingMs: 1000, waveMs: 40000 } }); const g = h.game;
  g.start();
  g.skipPhase(); // wave 1 done -> rest
  g.skipPhase(); // wave 2 (final) starts with the boss
  const s = g.state();
  const boss = s.enemies.find((e) => e.label === 'Bos Inti Neon');
  assert.ok(boss && boss.big, 'final boss is spawned');
  h.clock.advance(8100);
  const after = g.state();
  assert.equal(after.phase, 'ranking', 'killing the final boss finishes the match');
  assert.equal(after.lastResult.final, true);
  assert.equal(after.lastResult.reason, 'selesai');
  assert.ok(after.lastResult.bonus >= 200);
  h.clock.advance(1100);
  const next = g.state();
  assert.equal(next.phase, 'wave');
  assert.equal(next.wave, 1);
  assert.equal(next.matchNo, 2);
  assert.equal(next.ranking.length, 0);
  g.destroy();
});

test('arena: gifts boost guard fire and orbit and expose guardBoostMs', () => {
  const h = harness(); const g = h.game;
  g.start();
  gift(g, 'u1', 'Rose', '5655');
  assert.ok(g.state().guardBoostMs > 0);
  g.destroy();
});

test('arena: a gift sent while the arena is full is queued, not dropped', () => {
  const h = harness({ config: { maxEnemies: 1, waveMs: 30000, restMs: 1000 } }); const g = h.game;
  g.start();
  assert.equal(chat(g, 'u1', 'Halo semua'), true);
  assert.equal(chat(g, 'u2', 'Seru banget'), false, 'arena full');
  assert.equal(gift(g, 'u3', 'Rose', '5655'), false, 'gift queued while full');
  assert.ok(g.state().feed.some((f) => f.text.includes('antrean gelombang berikutnya')));
  h.clock.advance(30500); // wave ends at 30s, rest until 31s
  assert.equal(g.state().phase, 'rest');
  h.clock.advance(700); // next wave starts at 31s and flushes queued gifts
  const s = g.state();
  assert.equal(s.phase, 'wave');
  assert.ok(s.enemies.some((e) => e.kind === 'gift' && e.label === 'Bos Rose'), 'queued gift arrives next wave');
});
