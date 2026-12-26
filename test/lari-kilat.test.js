import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLariKilat, loadLariKilatContent } from '../src/core/lari-kilat.js';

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
  const game = createLariKilat({
    config: opts.config, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    rng: opts.rng || (() => 0.5), onSpeak: (text, meta) => spoken.push({ text, meta }), onChange: opts.onChange,
  });
  return { game, clock, spoken };
}
const chat = (g, id, text) => g.ingest({ kind: 'chat', user: { id, name: `Nama ${id}` }, text });
const gift = (g, id, name, giftId = '', total = 1, count = 1) => g.ingest({ kind: 'gift', user: { id, name: `Nama ${id}` }, gift: { id: giftId, name, unitCoins: total }, total, count });

test('lari: content loads and a run starts with three lanes', () => {
  const content = loadLariKilatContent(path.join(ROOT, 'themes/lari-kilat'));
  assert.ok(content.config.runMs >= 10000);
  assert.equal(content.config.lanes, 3);
  const h = harness(); const g = h.game;
  assert.equal(g.state().kind, 'lari');
  assert.equal(g.state().phase, 'idle');
  g.start();
  const s = g.state();
  assert.equal(s.phase, 'run');
  assert.equal(s.lanes, 3);
  assert.equal(s.lane, 1);
  assert.equal(s.coins, 0);
  assert.ok(s.phaseEndsAt > s.now);
});

test('lari: a comment drops a named coin the runner collects for points', () => {
  const h = harness(); const g = h.game;
  g.start();
  assert.equal(chat(g, 'u1', 'Halo semua'), true);
  assert.equal(chat(g, 'u1', '1'), false);
  assert.equal(chat(g, 'u1', 'https://contoh.com'), false);
  const s0 = g.state();
  assert.equal(s0.coinsOnTrack.length, 1);
  assert.equal(s0.coinsOnTrack[0].user.name, 'Nama u1');
  h.clock.advance(2500);
  const s = g.state();
  assert.ok(s.score >= 10, `score ${s.score}`);
  assert.ok(s.coins >= 1);
  assert.ok(s.ranking.some((p) => p.id === 'u1' && p.points >= 10));
});

test('lari: Rose shields, Finger Heart magnetises coins, a big gift starts turbo', () => {
  const h = harness(); const g = h.game;
  g.start();
  assert.equal(gift(g, 'u2', 'Rose', '5655'), true);
  assert.ok(g.state().shieldMs > 0);
  assert.equal(gift(g, 'u3', 'Finger Heart', '5487'), true);
  assert.ok(g.state().magnetMs > 0);
  assert.equal(gift(g, 'u4', 'Confetti', '5585', 100, 1), true);
  assert.ok(g.state().turboMs > 0);
  chat(g, 'u5', 'Seru banget');
  chat(g, 'u6', 'Mantap jiwa');
  const scoreBefore = g.state().score;
  h.clock.advance(2500);
  const s = g.state();
  assert.ok(s.score > scoreBefore + 20, `turbo multiplies points: ${scoreBefore} -> ${s.score}`);
});

test('lari: obstacles are dodged when a lane is free and spawns always leave a safe lane', () => {
  const h = harness({ rng: () => 0.4, config: { spawnMs: 900, obstacleChance: 1 } }); const g = h.game;
  g.start();
  for (let i = 0; i < 12; i++) chat(g, `u${i}`, 'Halo semua');
  h.clock.advance(3000);
  const s = g.state();
  assert.equal(s.phase, 'run', 'a safe lane always exists, so the runner does not crash');
  h.clock.advance(45000);
  const done = g.state();
  assert.equal(done.phase, 'result');
  assert.equal(done.lastResult.reason, 'selesai');
  h.clock.advance(6500);
  const next = g.state();
  assert.equal(next.phase, 'run');
  assert.equal(next.runNo, 2);
});

test('lari: dense obstacle traffic never traps the runner (no unfair crash) across seeds and spawn rates', () => {
  for (const seed of [1, 2, 7, 21]) {
    for (const spawnMs of [500, 900]) {
      let t = 0, timers = [], seq = 0, s = seed;
      const rng = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
      const g = createLariKilat({
        config: { spawnMs, obstacleChance: 1 }, rng, now: () => t,
        setTimer: (fn, ms) => { const id = ++seq; timers.push({ id, at: t + ms, fn }); return id; },
        clearTimer: (id) => { timers = timers.filter((x) => x.id !== id); },
      });
      g.start();
      let crashes = 0, prev = 'run';
      for (let n = 0; n < 12000; n++) {
        const target = t + 100;
        for (;;) {
          timers.sort((a, b) => a.at - b.at);
          const x = timers[0];
          if (!x || x.at > target) break;
          timers.shift(); t = x.at; x.fn();
        }
        t = target;
        const st = g.state();
        if (st.phase === 'result' && prev === 'run' && st.lastResult?.reason === 'tabrak') crashes += 1;
        prev = st.phase;
      }
      assert.equal(crashes, 0, `seed ${seed} spawnMs ${spawnMs} had ${crashes} unfair crashes`);
      g.destroy();
    }
  }
});

test('lari: a shield lets the runner smash a block without ending the run', () => {
  // Spawn: safe lane 0, lane 1 rolls a block, lane 2 misses. The shielded runner stays in lane 1 and smashes it.
  const seq = [0.1, 0.1, 0.2, 0.9];
  let i = 0;
  const rng = () => (i++ === 0 ? 0.5 : seq[(i - 2) % seq.length]);
  const h = harness({ rng, config: { spawnMs: 900, obstacleChance: 1 } }); const g = h.game;
  g.start();
  gift(g, 'u2', 'Rose', '5655');
  for (let n = 0; n < 12; n++) chat(g, `u${n}`, 'Halo semua');
  h.clock.advance(3000);
  const s = g.state();
  assert.equal(s.phase, 'run');
  assert.ok(s.totals.crash >= 1);
});

test('lari: low obstacles trigger a jump and high obstacles trigger a slide', () => {
  // Spawn rng sequence: safe lane 0, lane 1 rolls a low obstacle, lane 2 misses.
  const lowSeq = [0.1, 0.1, 0.55, 0.9];
  let li = 0;
  const lowRng = () => (li++ === 0 ? 0.5 : lowSeq[(li - 2) % lowSeq.length]); // first call picks the spoken line
  const h = harness({ rng: lowRng, config: { spawnMs: 900, obstacleChance: 1 } });
  const g = h.game;
  g.start();
  let sawJump = false;
  for (let step = 0; step < 400; step++) {
    h.clock.advance(100);
    if (g.state().jumpMs > 0) sawJump = true;
    if (g.state().phase !== 'run') break;
  }
  assert.equal(sawJump, true, 'runner jumps over a low obstacle');
  assert.ok(g.state().totals.jumps >= 1);
  g.destroy();

  // Spawn: safe lane 0, lane 1 rolls a high obstacle, lane 2 misses.
  const highSeq = [0.1, 0.1, 0.9, 0.9];
  let hi = 0;
  const highRng = () => (hi++ === 0 ? 0.5 : highSeq[(hi - 2) % highSeq.length]);
  const h2 = harness({ rng: highRng, config: { spawnMs: 900, obstacleChance: 1 } });
  const g2 = h2.game;
  g2.start();
  let sawSlide = false;
  for (let step = 0; step < 400; step++) {
    h2.clock.advance(100);
    if (g2.state().slideMs > 0) sawSlide = true;
    if (g2.state().phase !== 'run') break;
  }
  assert.equal(sawSlide, true, 'runner slides under a high obstacle');
  assert.ok(g2.state().totals.slides >= 1);
  g2.destroy();
});

test('lari: gifts during idle and result are queued and applied on the next run', () => {
  const h = harness(); const g = h.game;
  assert.equal(gift(g, 'idle', 'Rose', '5655'), true);
  g.start();
  assert.ok(g.state().shieldMs > 0, 'idle gift becomes active on the first run');
  g.skipPhase();
  assert.equal(g.state().phase, 'result');
  assert.equal(gift(g, 'res', 'Finger Heart', '5487'), true);
  assert.ok(g.state().feed.some((f) => f.kind === 'power' || f.kind === 'info'));
  h.clock.advance(6000);
  assert.equal(g.state().phase, 'run');
  assert.ok(g.state().magnetMs > 0, 'result gift becomes active on the next run');
  g.destroy();
});

test('lari: run finishes on time with a bonus, then a new run starts; skipPhase and newMatch work', () => {
  const h = harness(); const g = h.game;
  g.start();
  chat(g, 'u1', 'Seru banget');
  h.clock.advance(2500);
  h.clock.advance(45000);
  let s = g.state();
  assert.equal(s.phase, 'result');
  assert.equal(s.lastResult.reason, 'selesai');
  assert.ok(s.lastResult.bonus >= 50);
  h.clock.advance(6000);
  s = g.state();
  assert.equal(s.phase, 'run');
  assert.equal(s.runNo, 2);
  g.skipPhase();
  assert.equal(g.state().phase, 'result');
  g.skipPhase();
  assert.equal(g.state().phase, 'run');
  g.newMatch();
  s = g.state();
  assert.equal(s.runNo, 1);
  assert.equal(s.score, 0);
  assert.deepEqual(s.ranking, []);
  for (const k of ['comments', 'rose', 'heart', 'big']) assert.ok(g.test(k), `test ${k}`);
  g.destroy();
});

test('lari: pause freezes the clock and input until resume', () => {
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

test('lari: a match is three runs across biomes then a ranking and a fresh match', () => {
  const h = harness(); const g = h.game;
  g.start();
  assert.equal(g.state().matchNo, 1);
  assert.equal(g.state().finalRun, 3);
  assert.equal(g.state().biome.id, 'kota');
  g.skipPhase(); // run 1 ends -> result
  h.clock.advance(6500);
  assert.equal(g.state().biome.id, 'neon');
  g.skipPhase();
  h.clock.advance(6500);
  assert.equal(g.state().biome.id, 'hujan');
  g.skipPhase();
  const ranked = g.state();
  assert.equal(ranked.phase, 'ranking');
  assert.equal(ranked.lastResult.final, true);
  assert.ok(ranked.lastResult.bonus >= 150);
  h.clock.advance(11000);
  const next = g.state();
  assert.equal(next.phase, 'run');
  assert.equal(next.runNo, 1);
  assert.equal(next.matchNo, 2);
  assert.equal(next.biome.id, 'kota');
  g.destroy();
});
