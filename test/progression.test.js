import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createProgression } from '../src/core/progression.js';
import { createTelemetry } from '../src/core/telemetry.js';

test('progression: points accumulate across matches and survive a restart', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prog-'));
  const file = path.join(dir, 'progression.json');
  let t = 1000;
  const p1 = createProgression({ file, now: () => t });
  p1.observe({ kind: 'arena', phase: 'wave', ranking: [{ id: 'a', name: 'Ani', points: 20 }, { id: 'b', name: 'Budi', points: 10 }] });
  p1.observe({ kind: 'arena', phase: 'wave', ranking: [{ id: 'a', name: 'Ani', points: 35 }, { id: 'b', name: 'Budi', points: 10 }] });
  // Sender dropped off the top-8 list for one update and came back: no double count.
  p1.observe({ kind: 'arena', phase: 'wave', ranking: [{ id: 'c', name: 'Citra', points: 5 }] });
  p1.observe({ kind: 'arena', phase: 'wave', ranking: [{ id: 'a', name: 'Ani', points: 35 }, { id: 'c', name: 'Citra', points: 5 }] });
  // New match: board resets and points start from zero again.
  p1.observe({ kind: 'arena', phase: 'wave', ranking: [] });
  p1.observe({ kind: 'arena', phase: 'wave', ranking: [{ id: 'a', name: 'Ani', points: 12 }] });
  p1.flush();

  const p2 = createProgression({ file, now: () => t });
  const s = p2.summary();
  assert.deepEqual(s.top.map((x) => [x.id, x.points]), [['a', 47], ['b', 10], ['c', 5]]);
  assert.equal(s.totals.points, 62);
  p2.reset();
  p2.flush();
  assert.equal(createProgression({ file }).summary().totals.points, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('progression: deferred save writes the file after the debounce', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prog-'));
  const file = path.join(dir, 'progression.json');
  const p = createProgression({ file, saveMs: 20 });
  p.observe({ kind: 'lari', phase: 'run', ranking: [{ id: 'u', name: 'U', points: 30 }] });
  assert.equal(fs.existsSync(file), false);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).players.u.points, 30);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('telemetry: counts interaction rate, active viewers and game milestones', () => {
  let t = 100_000;
  const tel = createTelemetry({ now: () => t, windowMs: 60_000 });
  tel.record({ kind: 'chat', user: { id: 'a' } });
  tel.record({ kind: 'chat', user: { id: 'b' } });
  tel.record({ kind: 'gift', user: { id: 'a' } });
  tel.record({ kind: 'viewers', viewers: 500 });
  tel.record({ kind: 'follow', user: { id: 'c' } });
  let s = tel.snapshot();
  assert.equal(s.events.chat, 2);
  assert.equal(s.events.gift, 1);
  assert.equal(s.interactionsPerMin, 4);
  assert.equal(s.activeViewers, 3);

  tel.observeGame({ kind: 'serbu', phase: 'rest', wave: 3, lastResult: { wave: 3, reason: 'selesai', score: 400 }, totals: { kills: 40, gifts: 2, comments: 9 } });
  tel.observeGame({ kind: 'serbu', phase: 'rest', wave: 3, lastResult: { wave: 3, reason: 'selesai', score: 400 }, totals: { kills: 40, gifts: 2, comments: 9 } });
  s = tel.snapshot();
  assert.equal(s.game.finishes, 1, 'same result is only counted once');
  assert.equal(s.game.maxWave, 3);
  assert.equal(s.game.gifts, 2);

  t += 61_000;
  s = tel.snapshot();
  assert.equal(s.interactionsPerMin, 0, 'old interactions leave the rolling minute');
  assert.equal(s.activeViewers, 0);
  tel.reset();
  assert.equal(tel.snapshot().events.chat, 0);
});

test('progression: arena ranking scores track viewers outside the top 8', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prog-'));
  const file = path.join(dir, 'progression.json');
  const p = createProgression({ file });
  const scores = { a: { id: 'a', name: 'Ani', points: 50 }, z: { id: 'z', name: 'Zaki', points: 3 } };
  p.observe({ kind: 'arena', phase: 'ranking', ranking: [{ id: 'a', name: 'Ani', points: 50, rank: 1 }], scores });
  p.observe({ kind: 'arena', phase: 'wave', ranking: [] });
  p.flush();
  const s = createProgression({ file }).summary();
  assert.deepEqual(s.top.map((x) => [x.id, x.points]), [['a', 50], ['z', 3]]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('progression: vote game uses lastRanking across rounds and carries over a new match', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prog-'));
  const file = path.join(dir, 'progression.json');
  const p = createProgression({ file });
  p.observe({ phase: 'result', matchNo: 1, lastRanking: [{ id: 'v', name: 'Vina', points: 2, rank: 1 }] });
  p.observe({ phase: 'result', matchNo: 1, lastRanking: [{ id: 'v', name: 'Vina', points: 5, rank: 1 }] });
  p.observe({ phase: 'ranking', matchNo: 1, lastRanking: [{ id: 'v', name: 'Vina', points: 5, rank: 1 }] });
  p.observe({ phase: 'prep', matchNo: 2, lastRanking: [] });
  p.observe({ phase: 'result', matchNo: 2, lastRanking: [{ id: 'v', name: 'Vina', points: 3, rank: 1 }] });
  p.flush();
  const s = createProgression({ file }).summary();
  assert.deepEqual(s.top.map((x) => [x.id, x.points]), [['v', 8]]);
  assert.equal(s.matches, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

