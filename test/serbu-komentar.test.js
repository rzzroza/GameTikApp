import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSerbuKomentar, loadSerbuKomentarContent } from '../src/core/serbu-komentar.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  const game = createSerbuKomentar({
    config: opts.config, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    rng: opts.rng || (() => 0.5), onSpeak: (text, meta) => spoken.push({ text, meta }), onChange: opts.onChange,
  });
  return { game, clock, spoken };
}
const chat = (g, id, text) => g.ingest({ kind: 'chat', user: { id, name: `Nama ${id}` }, text });
const gift = (g, id, name, giftId = '', total = 1, count = 1) => g.ingest({ kind: 'gift', user: { id, name: `Nama ${id}` }, gift: { id: giftId, name, unitCoins: total }, total, count });

test('serbu: wave starts and content config loads', () => {
  const content = loadSerbuKomentarContent(path.join(ROOT, 'themes/serbu-komentar'));
  assert.ok(content.config.waveMs >= 10000);
  assert.ok(content.config.allies.length === 4);
  const h = harness(); const g = h.game;
  assert.equal(g.state().kind, 'serbu');
  assert.equal(g.state().phase, 'idle');
  g.start();
  const s = g.state();
  assert.equal(s.phase, 'wave');
  assert.equal(s.wave, 1);
  assert.equal(s.shield, 100);
  assert.ok(s.phaseEndsAt > s.now);
});

test('serbu: comments and gifts become enemies, kills give points to their sender', () => {
  const h = harness(); const g = h.game;
  g.start();
  assert.equal(chat(g, 'u1', 'Halo semua'), true);
  assert.equal(chat(g, 'u1', '1'), false, 'a vote digit is not an enemy');
  assert.equal(chat(g, 'u1', 'https://contoh.com'), false);
  assert.equal(g.state().enemies.length, 1);
  assert.equal(gift(g, 'u2', 'Rose', '5655'), true);
  const st = g.state();
  assert.ok(st.enemies.some((e) => e.kind === 'gift' && e.big === false));
  // Let the autopilot shoot the chat bubble down.
  h.clock.advance(6000);
  const after = g.state();
  assert.ok(after.score >= 10);
  assert.ok(after.totals.kills >= 1);
  assert.ok(after.ranking.some((p) => p.id === 'u1' && p.points >= 16));
});

test('serbu: big gift becomes a double boss, wave end gives bonus and rest moves to next wave', () => {
  const h = harness(); const g = h.game;
  g.start();
  gift(g, 'big', 'Confetti', '5585', 100, 1);
  const boss = g.state().enemies.find((e) => e.kind === 'gift');
  assert.equal(boss.big, true);
  assert.ok(boss.maxHp >= 18);
  assert.equal(boss.label, 'Bos Hadiah');
  h.clock.advance(45000 - 500);
  let s = g.state();
  assert.equal(s.phase, 'rest');
  assert.equal(s.lastResult.reason, 'selesai');
  assert.ok(s.lastResult.bonus >= 60);
  h.clock.advance(6000);
  s = g.state();
  assert.equal(s.phase, 'wave');
  assert.equal(s.wave, 2);
});

test('serbu: a breach ends the wave and a new wave starts after rest', () => {
  // One enemy per tick, slow enough to be shot before it reaches the defence line; the comment flood below overwhelms the autopilot.
  const h = harness({ config: { spawnMs: 200, autoComments: ['Halo semua'], baseSpeed: 2, maxSpeed: 2 } }); const g = h.game;
  g.start();
  for (let i = 0; i < 40; i++) chat(g, 'u1', 'Seru banget');
  h.clock.advance(1200);
  const s = g.state();
  assert.equal(s.phase, 'rest');
  assert.equal(s.lastResult.reason, 'jebol');
  assert.equal(s.lastResult.bonus, 0);
  h.clock.advance(6000);
  assert.equal(g.state().wave, 2);
});

test('serbu: new match resets points, totals, and wave', () => {
  const h = harness(); const g = h.game;
  g.start();
  chat(g, 'u1', 'Seru banget');
  h.clock.advance(6000);
  assert.ok(g.state().score > 0);
  g.newMatch();
  const s = g.state();
  assert.equal(s.score, 0);
  assert.equal(s.wave, 1);
  assert.equal(s.totals.kills, 0);
  assert.deepEqual(s.ranking, []);
});

test('serbu: skipPhase moves wave to rest and rest to next wave', () => {
  const h = harness(); const g = h.game;
  g.start();
  g.skipPhase();
  assert.equal(g.state().phase, 'rest');
  g.skipPhase();
  assert.equal(g.state().phase, 'wave');
  assert.equal(g.state().wave, 2);
  g.destroy();
});

test('serbu: gifts during rest and idle are queued and arrive in the next wave', () => {
  const h = harness(); const g = h.game;
  gift(g, 'idle', 'Rose', '5655');
  assert.equal(g.state().phase, 'idle');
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

test('serbu: busy chat cuts automatic comments and viewer comments are worth more', () => {
  const h = harness({ config: { spawnMs: 500 } }); const g = h.game;
  g.start();
  // Viewer comment has more HP and score than an automatic one.
  chat(g, 'u1', 'Seru banget');
  const viewer = g.state().enemies.find((e) => e.user.id === 'u1');
  assert.ok(viewer.auto === false);
  assert.ok(viewer.maxHp > 2);
  assert.ok(viewer.score > 6);
  g.skipPhase();
  h.clock.advance(6000);
  g.test('comments');
  for (let i = 0; i < 24; i++) chat(g, `c${i % 4}`, `komentar ramai ${i}`);
  // Advance through a whole wave while chat stays busy; auto comments must not flood the arena.
  const autos = new Set();
  for (let step = 0; step < 30; step++) {
    h.clock.advance(500);
    for (let i = 0; i < 4; i++) chat(g, `c${i}`, `ramai ${step} ${i}`);
    for (const e of g.state().enemies) if (e.auto) autos.add(e.id);
  }
  assert.ok(autos.size < 6, `auto comments should be reduced during busy chat, got ${autos.size}`);
  g.destroy();
});

test('serbu: pause freezes the clock and input until resume', () => {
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
