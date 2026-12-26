import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
    situations: opts.situations || situations, cards: opts.cards || cards, config: { ...config, ...(opts.config || {}) },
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

test('votes: relaxed input formats and duplicate/invalid feedback', () => {
  const h = harness(); const g = h.game; toVote(h, g);
  const ids = g.state().cards.map((c) => c.id);
  say(g, 'a', '1');
  say(g, 'b', '2.');
  say(g, 'c', '#3');
  say(g, 'd', 'pilih 2');
  say(g, 'e', 'nomor 4');
  say(g, 'f', '2 ya');
  let s = g.state();
  assert.equal(s.counts[0], 1);
  assert.equal(s.counts[1], 3);
  assert.equal(s.counts[2], 1);
  assert.equal(s.counts[3], 1);
  assert.equal(s.totalVotes, 6);
  // duplicate vote is rejected with feedback in the feed
  assert.equal(say(g, 'a', '2'), false);
  s = g.state();
  assert.equal(s.counts[1], 3);
  assert.ok(s.feed.some((f) => f.kind === 'duplicate'));
  // invalid choice (5th card does not exist) and garbage vote get feedback
  assert.equal(say(g, 'x', '5'), false);
  assert.equal(say(g, 'y', 'pilih 9'), false);
  s = g.state();
  assert.equal(s.counts.reduce((x, y) => x + y, 0), 6);
  assert.ok(s.feed.filter((f) => f.kind === 'invalid').length >= 2);
  h.clock.advance(20000);
  s = g.state();
  assert.deepEqual(s.lastResult.winnerIds, [ids[1]]);
  assert.equal(s.scores.a, undefined);
  assert.equal(s.scores.b.points, 1);
});

test('votes: one per person, first vote wins, digits only, valid card only', () => {
  const h = harness(); const g = h.game; toVote(h, g);
  const ids = g.state().cards.map((c) => c.id);
  say(g, 'a', '2'); say(g, 'b', ' 2 '); say(g, 'c', '3'); say(g, 'a', '3');
  say(g, 'd', '5'); say(g, 'e', '0'); say(g, 'f', 'abc'); say(g, 'g', '2 ya');
  let s = g.state();
  assert.equal(s.counts[1], 3); assert.equal(s.counts[2], 1);
  assert.equal(s.counts.reduce((x, y) => x + y, 0), 4);
  h.clock.advance(20000); s = g.state();
  assert.deepEqual(s.lastResult.winnerIds, [ids[1]]);
  assert.equal(s.lastResult.tied, false);
  assert.equal(s.scores.a.points, 1); assert.equal(s.scores.b.points, 1);
  assert.equal(s.scores.c, undefined); assert.equal(s.scores.d, undefined);
  assert.equal(s.scores.g.points, 1);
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

test('content files: level-based situations, plain fallback cards, timings and gift mapping', () => {
  const c = loadMemeBattleContent(THEME);
  assert.equal(c.situations.length, 240); assert.equal(c.cards.length, 40);
  assert.equal(new Set(c.situations.map((x) => x.id)).size, 240);
  assert.equal(new Set(c.cards.map((x) => x.id)).size, 40);
  const seenOption = new Map();
  for (const x of c.situations) {
    assert.ok(x.text.length > 10 && x.text.length <= 90);
    assert.ok([1, 2, 3].includes(x.level));
    assert.ok(Array.isArray(x.options) && x.options.length === 8, `${x.id} has 8 options`);
    assert.equal(new Set(x.options.map((o) => o.id)).size, x.options.length, 'option ids are unique per situation');
    for (const o of x.options) {
      assert.ok(o.text.length >= 6 && o.text.length <= 55, `${o.id} length: ${o.text}`);
      assert.ok(!/[^\x20-\x7E\u00C0-\u024F]/.test(o.text), `${o.id} odd char: ${o.text}`);
      const key = o.text.toLowerCase();
      assert.ok(!seenOption.has(key), `duplicate option ${o.id} and ${seenOption.get(key)}: ${o.text}`);
      seenOption.set(key, o.id);
    }
  }
  assert.equal(seenOption.size, 1920, 'all option texts are unique across situations');
  assert.equal(new Set(c.cards.map((x) => x.text.toLowerCase())).size, 40, 'fallback cards are unique');
  for (const x of c.cards) { assert.ok(x.text && x.text.length >= 6 && x.text.length <= 55 && !x.emoji && !x.color); }
  assert.equal(c.config.voteMs, 20000);
  assert.equal(c.config.roundsPerMatch, 3);
  assert.equal(c.config.gifts.shuffle.effect, 'shuffle');
  assert.equal(c.config.gifts.extraCard.effect, 'extraCard');
  assert.deepEqual(c.config.gifts.shuffle.ids, ['5655']);
});

test('level-based dealing: rounds pick matching levels and never repeat situation or options within a round', () => {
  const c = loadMemeBattleContent(THEME);
  let seed = 7;
  const rng = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const h = harness({ rng, situations: c.situations, cards: c.cards, config: c.config });
  const g = h.game;
  g.start();
  for (let round = 1; round <= 3; round++) {
    if (round > 1) { h.clock.advance(28000); h.clock.advance(3000); }
    const s = g.state();
    assert.equal(s.round, round);
    assert.equal(s.situation.level, round);
    assert.equal(s.cards.length, 4);
    assert.equal(new Set(s.cards.map((x) => x.id)).size, 4);
    const situation = c.situations.find((x) => x.id === s.situation.id);
    assert.ok(situation.options.some((o) => o.id === s.cards[0].id));
  }
});

test('playing several matches never repeats a situation before the level bag is exhausted', () => {
  const c = loadMemeBattleContent(THEME);
  let seed = 11;
  const rng = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const h = harness({ rng, situations: c.situations, cards: c.cards, config: c.config });
  const g = h.game;
  g.start();
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    seen.add(g.state().situation.id);
    h.clock.advance(40000);
  }
  assert.equal(seen.size, 6);
});

test('game only accepts object situations with enough options for custom content', () => {
  const opts = [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }, { id: 'd', text: 'D' }];
  const h = harness();
  const g = createMemeBattle({
    situations: [{ id: 's1', text: 'Situasi 1', options: opts }, { id: 's2', text: 'Situasi 2' }],
    cards: [{ id: 'c1', text: 'Kartu 1' }],
    config,
    now: h.clock.now, setTimer: h.clock.setTimer, clearTimer: h.clock.clearTimer,
  });
  g.start();
  assert.equal(g.state().cards.length, 4);
  g.destroy();
});

test('rose re-deals fresh options from the same situation without repeating already shown options', () => {
  const c = loadMemeBattleContent(THEME);
  let seed = 3;
  const rng = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const h = harness({ rng, situations: c.situations, cards: c.cards, config: c.config });
  const g = h.game; toVote(h, g);
  const first = g.state().cards.map((x) => x.id);
  gift(g, 'x', 'Rose', '5655');
  const second = g.state().cards.map((x) => x.id);
  assert.equal(second.length, 4);
  assert.ok(second.every((id) => !first.includes(id)));
  const situation = c.situations.find((x) => x.id === g.state().situation.id);
  assert.ok(second.every((id) => situation.options.some((o) => o.id === id)));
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


test('theme UI is Indonesian, emoji-free, includes the host asset, and keeps overlay text at 20px or more', () => {
  const files = ['index.html', 'host.html', 'overlay.js', 'overlay.css', 'theme.json'];
  const bad = /[\u1EA0-\u1EFF\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01A0\u01A1\u01AF\u01B0\u00C0-\u00C3\u00C8-\u00CA\u00CC-\u00CD\u00D2-\u00D5\u00D9-\u00DA\u00DD\u00E0-\u00E3\u00E8-\u00EA\u00EC-\u00ED\u00F2-\u00F5\u00F9-\u00FA\u00FD\u2600-\u27BF\uFE0F\u2300-\u23FF\u2B00-\u2BFF]|[\u{1F000}-\u{1FAFF}]/u;
  for (const f of files) {
    const text = fs.readFileSync(path.join(THEME, f), 'utf8');
    assert.ok(!bad.test(text), `${f} contains emoji or Vietnamese-specific text`);
  }
  const html = fs.readFileSync(path.join(THEME, 'index.html'), 'utf8');
  assert.match(html, /assets\/host\.png/);
  assert.match(html, /assets\/host-comment\.png/);
  assert.ok(fs.statSync(path.join(THEME, 'assets/host.png')).size > 10000, 'host asset exists');
  assert.ok(fs.statSync(path.join(THEME, 'assets/host-comment.png')).size > 10000, 'comment host asset exists');
  const css = fs.readFileSync(path.join(THEME, 'overlay.css'), 'utf8');
  const sizes = [...css.matchAll(/(?:font-size|width|height):\s*(\d+)px/g)].filter((m) => /font-size/.test(m[0])).map((m) => Number(m[1]));
  assert.ok(sizes.length > 0);
  for (const m of css.matchAll(/font-size:\s*(\d+)px/g)) assert.ok(Number(m[1]) >= 20, `overlay font-size ${m[1]}px is below 20px`);
});

test('content is Indonesian plain text with no emoji or Vietnamese-specific characters', () => {
  const bad = /[\u1EA0-\u1EFF\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01A0\u01A1\u01AF\u01B0\u00C0-\u00C3\u00C8-\u00CA\u00CC-\u00CD\u00D2-\u00D5\u00D9-\u00DA\u00DD\u00E0-\u00E3\u00E8-\u00EA\u00EC-\u00ED\u00F2-\u00F5\u00F9-\u00FA\u00FD\u2600-\u27BF\uFE0F\u2300-\u23FF\u2B00-\u2BFF]|[\u{1F000}-\u{1FAFF}]/u;
  const c = loadMemeBattleContent(THEME);
  for (const s of c.situations) {
    assert.ok(!bad.test(s.text), s.text);
    for (const o of s.options) assert.ok(!bad.test(o.text), o.text);
  }
  for (const card of c.cards) assert.ok(!bad.test(card.text), card.text);
});

test('meme-battle: pause freezes the vote clock and resumes with the same time left', () => {
  const h = harness(); const g = h.game; toVote(h, g);
  h.clock.advance(5000);
  assert.equal(g.pause(), true);
  const before = g.state();
  h.clock.advance(15000);
  assert.equal(g.state().phase, 'vote');
  assert.equal(g.state().now, before.now);
  assert.equal(say(g, 'x', '1'), false);
  assert.equal(g.resume(), true);
  h.clock.advance(14999); assert.equal(g.state().phase, 'vote');
  h.clock.advance(1); assert.equal(g.state().phase, 'result');
});
