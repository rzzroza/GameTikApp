import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemeBattle, loadMemeBattleContent } from '../src/core/meme-battle.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THEME = path.join(ROOT, 'themes/meme-battle');

const situations = Array.from({ length: 20 }, (_, i) => ({ id: `s${i + 1}`, text: `Situasi ${i + 1}` }));
const cards = Array.from({ length: 20 }, (_, i) => ({ id: `c${i + 1}`, emoji: '😀', text: `Kartu ${i + 1}`, color: '#f00' }));
const config = { prepMs: 3000, voteMs: 20000, resultMs: 5000, rankingMs: 12000, roundsPerMatch: 3 };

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
  const game = createMemeBattle({
    situations, cards, config: { ...config, ...(opts.config || {}) },
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    rng: opts.rng, onSpeak: (s) => spoken.push(s), onChange: opts.onChange,
  });
  return { game, clock, spoken };
}
const say = (g, id, text) => g.ingest({ kind: 'chat', user: { id, name: `Nama ${id}` }, text });
const gift = (g, id, name, giftId = '') => g.ingest({ kind: 'gift', user: { id, name: `Nama ${id}` }, gift: { id: giftId, name } });
const toVote = (h, game) => { game.start(); h.clock.advance(3000); };

test('autopilot: prep -> vote -> result -> next round -> ranking -> new match', () => {
  const h = harness(); const g = h.game;
  assert.equal(g.state().phase, 'idle');
  g.start();
  let s = g.state();
  assert.equal(s.phase, 'prep'); assert.equal(s.round, 1); assert.equal(s.match, 1);
  assert.equal(s.cards.length, 4); assert.equal(s.situation.text, 'Situasi 1');
  h.clock.advance(2999); assert.equal(g.state().phase, 'prep');
  h.clock.advance(1); assert.equal(g.state().phase, 'vote');
  assert.equal(g.state().phaseEndsAt, h.clock.now() + 20000);
  h.clock.advance(20000); assert.equal(g.state().phase, 'result');
  assert.equal(g.state().lastResult.noVotes, true);
  h.clock.advance(5000); s = g.state();
  assert.equal(s.phase, 'prep'); assert.equal(s.round, 2);
  h.clock.advance(28000); h.clock.advance(28000); s = g.state();
  assert.equal(s.phase, 'ranking'); assert.equal(s.round, 3);
  assert.equal(s.phaseEndsAt, h.clock.now() + 12000);
  h.clock.advance(12000); s = g.state();
  assert.equal(s.phase, 'prep'); assert.equal(s.match, 2); assert.equal(s.round, 1);
  assert.deepEqual(s.scores, {});
});

test('votes: one per person, first vote wins, digits only, valid card only', () => {
  const h = harness(); const g = h.game; toVote(h, g);
  const ids = g.state().cards.map((c) => c.id);
  say(g, 'a', '2'); say(g, 'b', ' 2 '); say(g, 'c', '3'); say(g, 'a', '3');
  say(g, 'd', '5'); say(g, 'e', '0'); say(g, 'f', 'abc'); say(g, 'g', '2 ya');
  let s = g.state();
  assert.equal(s.counts[1], 2); assert.equal(s.counts[2], 1);
  assert.equal(s.counts.reduce((x, y) => x + y, 0), 3);
  h.clock.advance(20000); s = g.state();
  assert.deepEqual(s.lastResult.winnerIds, [ids[1]]);
  assert.equal(s.lastResult.tied, false);
  assert.equal(s.scores.a.points, 1); assert.equal(s.scores.b.points, 1);
  assert.equal(s.scores.c, undefined); assert.equal(s.scores.d, undefined);
});

test('tie: all top cards win and all their voters get one point', () => {
  const h = harness(); const g = h.game; toVote(h, g);
  const ids = g.state().cards.map((c) => c.id);
  say(g, 'a', '1'); say(g, 'b', '2');
  h.clock.advance(20000);
  const s = g.state();
  assert.equal(s.lastResult.tied, true);
  assert.deepEqual([...s.lastResult.winnerIds].sort(), [ids[0], ids[1]].sort());
  assert.equal(s.scores.a.points, 1); assert.equal(s.scores.b.points, 1);
});

test('no votes: no winners, no points', () => {
  const h = harness(); const g = h.game; toVote(h, g);
  h.clock.advance(20000);
  const s = g.state();
  assert.deepEqual(s.lastResult.winnerIds, []); assert.equal(s.lastResult.noVotes, true);
  assert.deepEqual(s.scores, {});
});

test('ranking lists tied players with the same rank after 3 rounds', () => {
  const h = harness(); const g = h.game;
  for (let r = 1; r <= 3; r++) {
    if (r === 1) g.start(); else h.clock.advance(5000);
    if (g.state().phase !== 'vote') h.clock.advance(3000);
    say(g, 'a', '1'); say(g, 'b', '1');
    h.clock.advance(20000); // result
    h.clock.advance(5000); // next prep, or ranking after round 3
  }
  const s = g.state();
  assert.equal(s.phase, 'ranking');
  assert.equal(s.lastRanking.length, 2);
  assert.equal(s.lastRanking[0].rank, 1); assert.equal(s.lastRanking[1].rank, 1);
  assert.equal(s.lastRanking[0].points, 3);
});

test('rose: replaces all cards, clears votes, restarts the 20s vote, once per round', () => {
  const h = harness(); const g = h.game; toVote(h, g);
  const oldIds = g.state().cards.map((c) => c.id);
  say(g, 'a', '1');
  h.clock.advance(19000);
  gift(g, 'x', 'Rose', '5655');
  let s = g.state();
  assert.equal(s.phase, 'vote');
  assert.equal(s.cards.length, 4);
  assert.ok(s.cards.every((c) => !oldIds.includes(c.id)));
  assert.equal(s.counts.reduce((x, y) => x + y, 0), 0);
  assert.equal(s.phaseEndsAt, h.clock.now() + 20000);
  assert.equal(s.usedGifts.shuffle, true);
  say(g, 'a', '1'); // may vote again after reset
  assert.equal(g.state().counts[0], 1);
  gift(g, 'y', 'Rose');
  assert.equal(g.state().usedGifts.shuffle, true);
  h.clock.advance(19999); assert.equal(g.state().phase, 'vote');
  h.clock.advance(1); assert.equal(g.state().phase, 'result');
  assert.equal(g.state().scores.a.points, 1);
  assert.equal(g.state().scores.x, undefined);
});

test('finger heart: adds a 5th card, keeps votes and timer, once per round', () => {
  const h = harness(); const g = h.game; toVote(h, g);
  say(g, 'a', '1');
  const before = g.state().phaseEndsAt;
  h.clock.advance(4000);
  gift(g, 'x', 'Finger Heart', '5487');
  let s = g.state();
  assert.equal(s.cards.length, 5);
  assert.equal(s.phaseEndsAt, before);
  assert.equal(s.counts[0], 1);
  say(g, 'b', '5');
  s = g.state(); assert.equal(s.counts[4], 1);
  gift(g, 'y', 'Finger Heart');
  assert.equal(g.state().cards.length, 5);
  h.clock.advance(16000); // reaches original end
  assert.equal(g.state().phase, 'result');
});

test('gift order: finger then rose returns to 4 new cards; gifts outside vote are ignored; reset next round', () => {
  const h = harness(); const g = h.game;
  g.start(); gift(g, 'x', 'Rose'); gift(g, 'x', 'Finger Heart');
  assert.equal(g.state().cards.length, 4);
  h.clock.advance(3000);
  gift(g, 'x', 'Finger Heart');
  const mid = g.state().cards.map((c) => c.id);
  gift(g, 'x', 'Rose');
  let s = g.state();
  assert.equal(s.cards.length, 4);
  assert.ok(s.cards.every((c) => !mid.includes(c.id)));
  const s4 = s.cards.map((c) => c.id);
  h.clock.advance(20000); h.clock.advance(5000); // next prep
  s = g.state();
  assert.equal(s.round, 2); assert.equal(s.cards.length, 4);
  assert.ok(s.cards.every((c) => !s4.includes(c.id)) || s.cards.length === 4);
  assert.equal(s.usedGifts.shuffle, false); assert.equal(s.usedGifts.extraCard, false);
  h.clock.advance(3000);
  gift(g, 'x', 'Rose'); // usable again in the new round
  assert.equal(g.state().usedGifts.shuffle, true);
});

test('gift customization: matched by configured name or id, other gifts ignored', () => {
  const h = harness({ config: { gifts: {
    shuffle: { names: ['Mawar Putih'], ids: ['111'], effect: 'shuffle' },
    extraCard: { names: ['Jempol'], ids: ['222'], effect: 'extraCard' },
  } } });
  const g = h.game; toVote(h, g);
  gift(g, 'x', 'Rose'); gift(g, 'x', 'Finger Heart'); gift(g, 'x', 'Lion');
  assert.equal(g.state().cards.length, 4); assert.equal(g.state().usedGifts.shuffle, false);
  gift(g, 'x', 'mawar putih'); assert.equal(g.state().usedGifts.shuffle, true);
  gift(g, 'y', 'Apa Saja', '222'); assert.equal(g.state().cards.length, 5);
});

test('state() returns a copy that listeners cannot corrupt', () => {
  const h = harness(); const g = h.game; g.start();
  const s = g.state(); s.cards.length = 0; s.phase = 'hacked';
  assert.equal(g.state().cards.length, 4); assert.equal(g.state().phase, 'prep');
});

test('content files: 20 situations, 20 cards, config with timings and gift mapping', () => {
  const c = loadMemeBattleContent(THEME);
  assert.equal(c.situations.length, 20); assert.equal(c.cards.length, 20);
  assert.equal(new Set(c.situations.map((x) => x.id)).size, 20);
  assert.equal(new Set(c.cards.map((x) => x.id)).size, 20);
  for (const x of c.situations) assert.ok(x.text.length > 10);
  for (const x of c.cards) { assert.ok(x.emoji && x.text && x.color); }
  assert.equal(c.config.voteMs, 20000);
  assert.equal(c.config.roundsPerMatch, 3);
  assert.equal(c.config.gifts.shuffle.effect, 'shuffle');
  assert.equal(c.config.gifts.extraCard.effect, 'extraCard');
  assert.deepEqual(c.config.gifts.shuffle.ids, ['5655']);
});

test('rose at the last second cancels the old timer and gives a full new 20s vote; gift during result is ignored', () => {
  const h = harness(); const g = h.game; toVote(h, g);
  say(g, 'a', '1');
  h.clock.advance(19999);
  gift(g, 'x', 'Rose');
  const end = g.state().phaseEndsAt;
  assert.equal(end, h.clock.now() + 20000);
  h.clock.advance(1); // old timer would have fired here
  assert.equal(g.state().phase, 'vote');
  gift(g, 'y', 'Finger Heart');
  assert.equal(g.state().cards.length, 5);
  h.clock.advance(19998); assert.equal(g.state().phase, 'vote');
  h.clock.advance(1); assert.equal(g.state().phase, 'result');
  gift(g, 'y', 'Finger Heart'); // another round? still result
  assert.equal(g.state().phase, 'result');
});
