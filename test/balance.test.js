import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSerbuKomentar, loadSerbuKomentarContent } from '../src/core/serbu-komentar.js';
import { createArenaNeon, loadArenaNeonContent } from '../src/core/arena-neon.js';
import { createLariKilat, loadLariKilatContent } from '../src/core/lari-kilat.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function simulate(factory, config, { secs = 180, chatEveryMs = 0, users = 3, seed = 7 } = {}) {
  let t = 0;
  let timers = [];
  let seq = 0;
  let s = seed;
  const rng = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const g = factory({
    config,
    rng,
    now: () => t,
    setTimer: (fn, ms) => { const id = ++seq; timers.push({ id, at: t + ms, fn }); return id; },
    clearTimer: (id) => { timers = timers.filter((x) => x.id !== id); },
  });
  g.start();
  let nextChat = 500;
  let prevPhase = '';
  let wins = 0;
  let losses = 0;
  for (let step = 0; step < secs * 10; step++) {
    const target = t + 100;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const n = timers[0];
      if (!n || n.at > target) break;
      timers.shift(); t = n.at; n.fn();
    }
    t = target;
    if (chatEveryMs > 0 && t >= nextChat) {
      nextChat = t + chatEveryMs;
      for (let i = 0; i < users; i++) g.ingest({ kind: 'chat', user: { id: `u${i}`, name: `U${i}` }, text: `Seru banget ${t}` });
    }
    const st = g.state();
    if (st.phase === 'rest' && prevPhase === 'wave') {
      if (st.lastResult?.reason === 'selesai') wins += 1; else losses += 1;
    }
    prevPhase = st.phase;
  }
  const end = g.state();
  g.destroy();
  return { wins, losses, rate: wins / Math.max(1, wins + losses), kills: end.totals.kills, score: end.score };
}

const ARENAS = [
  ['serbu', createSerbuKomentar, loadSerbuKomentarContent(path.join(ROOT, 'themes/serbu-komentar')).config],
  ['arena', createArenaNeon, loadArenaNeonContent(path.join(ROOT, 'themes/arena-neon')).config],
];

for (const [name, factory, config] of ARENAS) {
  test(`${name}: balance holds across idle, normal and busy chat`, () => {
    const idle = simulate(factory, config, { secs: 180, chatEveryMs: 0 });
    const normal = simulate(factory, config, { secs: 180, chatEveryMs: 5000 });
    const busy = simulate(factory, config, { secs: 180, chatEveryMs: 1500 });
    assert.ok(idle.wins >= 2 && idle.rate >= 0.8, `${name} idle win rate ${idle.rate}`);
    assert.ok(normal.wins >= 1 && normal.rate >= 0.6, `${name} normal win rate ${normal.rate}`);
    assert.ok(busy.rate < normal.rate, `${name} busy chat must be harder (${busy.rate} vs ${normal.rate})`);
    assert.ok(normal.score >= 300, `${name} normal score ${normal.score}`);
  });
}

test('lari: an idle run finishes without crashing and collects coins', () => {
  const config = loadLariKilatContent(path.join(ROOT, 'themes/lari-kilat')).config;
  let t = 0;
  let timers = [];
  let seq = 0;
  let s = 7;
  const rng = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const g = createLariKilat({
    config, rng,
    now: () => t,
    setTimer: (fn, ms) => { const id = ++seq; timers.push({ id, at: t + ms, fn }); return id; },
    clearTimer: (id) => { timers = timers.filter((x) => x.id !== id); },
  });
  g.start();
  let nextChat = 500;
  let finished = 0;
  let crashed = 0;
  let prev = 'run';
  for (let step = 0; step < 600; step++) {
    const target = t + 100;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const n = timers[0];
      if (!n || n.at > target) break;
      timers.shift(); t = n.at; n.fn();
    }
    t = target;
    if (t >= nextChat) {
      nextChat = t + 3000;
      g.ingest({ kind: 'chat', user: { id: 'u1', name: 'U1' }, text: `Koin ${t}` });
    }
    const st = g.state();
    if (st.phase === 'result' && prev === 'run') {
      if (st.lastResult?.reason === 'selesai') finished += 1; else crashed += 1;
    }
    prev = st.phase;
  }
  assert.ok(finished >= 1, 'at least one full run finishes');
  assert.equal(crashed, 0, 'autopilot always has a safe lane');
  assert.ok(g.state().score > 0);
  g.destroy();
});
