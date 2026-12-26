// Long virtual soak across all four games: seeded RNG, varied chat/gift traffic, growth bounds and phase cycling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemeBattle, loadMemeBattleContent } from '../src/core/meme-battle.js';
import { createSerbuKomentar, loadSerbuKomentarContent } from '../src/core/serbu-komentar.js';
import { createLariKilat, loadLariKilatContent } from '../src/core/lari-kilat.js';
import { createArenaNeon, loadArenaNeonContent } from '../src/core/arena-neon.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOURS = Number(process.env.SOAK_HOURS) || 2;

function soak(factory, content, { secs, seed, chatEveryMs, giftEveryMs }) {
  let t = 1_000_000;
  let timers = [];
  let seq = 0;
  let s = seed;
  const rng = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const game = factory({
    ...content, rng, now: () => t,
    setTimer: (fn, ms) => { const id = ++seq; timers.push({ id, at: t + ms, fn }); return id; },
    clearTimer: (id) => { timers = timers.filter((x) => x.id !== id); },
  });
  game.start();
  const phases = new Set();
  const max = { feed: 0, ranking: 0, enemies: 0, cards: 0, obstacles: 0, coins: 0 };
  let maxMatch = 1;
  let nextChat = 500, nextGift = 2500;
  for (let step = 0; step < secs * 10; step++) {
    const target = t + 100;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const n = timers[0];
      if (!n || n.at > target) break;
      timers.shift(); t = n.at; n.fn();
    }
    t = target;
    if (t >= nextChat) {
      nextChat = t + chatEveryMs;
      game.ingest({ kind: 'chat', user: { id: `u${step % 6}`, name: `U${step % 6}` }, text: `Seru banget ${step}` });
    }
    if (t >= nextGift) {
      nextGift = t + giftEveryMs;
      const gifts = [['Rose', '5655', 1], ['Finger Heart', '5487', 5], ['Confetti', '5585', 100]];
      const [name, id, total] = gifts[step % gifts.length];
      game.ingest({ kind: 'gift', user: { id: `g${step % 4}`, name: `G${step % 4}` }, gift: { id, name, unitCoins: total }, total, count: 1 });
    }
    const st = game.state();
    phases.add(st.phase);
    for (const k of Object.keys(max)) max[k] = Math.max(max[k], st[k]?.length || 0);
    if (st.matchNo) maxMatch = Math.max(maxMatch, st.matchNo);
  }
  game.destroy();
  return { phases, max, maxMatch, end: game.state() };
}

const GAMES = [
  ['vote', createMemeBattle, loadMemeBattleContent(path.join(ROOT, 'themes/meme-battle'))],
  ['serbu', createSerbuKomentar, loadSerbuKomentarContent(path.join(ROOT, 'themes/serbu-komentar'))],
  ['lari', createLariKilat, loadLariKilatContent(path.join(ROOT, 'themes/lari-kilat'))],
  ['arena', createArenaNeon, loadArenaNeonContent(path.join(ROOT, 'themes/arena-neon'))],
];

for (const [name, factory, content] of GAMES) {
  test(`${name}: ${HOURS}h virtual soak stays bounded and keeps cycling matches`, () => {
    const secs = HOURS * 3600;
    for (const seed of [3, 17]) {
      const r = soak(factory, content, { secs, seed, chatEveryMs: 3000 + seed * 100, giftEveryMs: 40000 });
      assert.ok(r.maxMatch >= 5, `${name} seed ${seed}: only reached match ${r.maxMatch}`);
      assert.ok(r.phases.has('ranking'), `${name} seed ${seed}: never reached ranking (${[...r.phases]})`);
      assert.ok(r.max.feed <= 8, `${name} feed grew to ${r.max.feed}`);
      assert.ok(r.max.ranking <= 8, `${name} ranking grew to ${r.max.ranking}`);
      if (name === 'vote') assert.ok(r.max.cards <= r.end.maxCards, `cards grew past ${r.end.maxCards}: ${r.max.cards}`);
      else {
        assert.ok(r.max.enemies <= (r.end.maxEnemies ?? r.end.maxEntities), `${name} enemies ${r.max.enemies} above cap`);
        assert.ok(r.max.obstacles <= 30 && r.max.coins <= 30, `${name} entities grew: ${r.max.obstacles}/${r.max.coins}`);
      }
      assert.ok(r.end.timings && Object.values(r.end.timings).every((ms) => ms > 0), `${name} invalid timings`);
    }
  });
}
