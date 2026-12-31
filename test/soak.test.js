// Long virtual soak for the host AI: seeded traffic, a virtual clock, bounded queue and no leaked state.
// Replaces the old vote-game soak; the game engines are gone, the host queue is what runs a live now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAiHost } from '../src/core/ai-host.js';

const MINUTES = Number(process.env.SOAK_MINUTES) || 20;

const okJson = (text) => ({
  ok: true,
  json: async () => ({ choices: [{ message: { content: JSON.stringify({ teks: text, mood: 'senyum' }) } }] }),
});

/** Jam semu: setTimeout ditangkap ke antrean, dimajukan manual. */
function virtualClock(start = 1_000_000) {
  let now = start;
  let seq = 0;
  let timers = [];
  return {
    now: () => now,
    setTimeout: (fn, ms = 0) => { const id = ++seq; timers.push({ id, at: now + Math.max(0, ms), fn }); return id; },
    clearTimeout: (id) => { timers = timers.filter((t) => t.id !== id); },
    /** Jalankan semua timer yang jatuh sebelum `until`, sambil memajukan jam. */
    async advance(until) {
      for (let guard = 0; guard < 100000; guard++) {
        timers.sort((a, b) => a.at - b.at);
        const due = timers[0];
        if (!due || due.at > until) break;
        timers.shift();
        now = Math.max(now, due.at);
        due.fn();
        await Promise.resolve();
        await Promise.resolve();
      }
      now = Math.max(now, until);
    },
    pendingTimers: () => timers.length,
  };
}

async function soak({ minutes, seed, chatEveryMs, giftEveryMs }) {
  const clock = virtualClock();
  let s = seed;
  const rng = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };

  const realSetTimeout = globalThis.setTimeout;
  const realClearTimeout = globalThis.clearTimeout;
  globalThis.setTimeout = clock.setTimeout;
  globalThis.clearTimeout = clock.clearTimeout;

  const replies = [];
  let calls = 0;
  const host = createAiHost({
    config: { enabled: true, context: 4, bigGiftCoins: 100, baseSpeechMs: 1, msPerChar: 0, timeoutMs: 50 },
    getSettings: () => ({ aiApiKey: 'k', aiCooldownMs: 0 }),
    now: clock.now,
    fetchImpl: async () => { calls++; return okJson('Halo, semangat ya!'); },
    onReply: (r) => replies.push(r),
  });

  try {
    const end = clock.now() + minutes * 60 * 1000;
    let nextChat = clock.now();
    let nextGift = clock.now();
    let events = 0;
    while (clock.now() < end) {
      const t = clock.now();
      if (t >= nextChat) {
        host.push({ kind: 'chat', user: { id: `u${Math.floor(rng() * 200)}`, name: `Penonton ${Math.floor(rng() * 200)}` }, text: 'halo kak', at: t });
        events++;
        nextChat = t + chatEveryMs;
      }
      if (t >= nextGift) {
        host.push({ kind: 'gift', user: { id: 'g1', name: 'Pengirim' }, gift: { name: 'Rose' }, total: Math.floor(rng() * 300), count: 1, at: t });
        events++;
        nextGift = t + giftEveryMs;
      }
      // majukan 100 ms; timer yang jatuh dijalankan di dalam advance
      await clock.advance(t + 100);
    }
    host.clear();
    return { events, calls, replies: replies.length, status: host.status(), timers: clock.pendingTimers() };
  } finally {
    globalThis.setTimeout = realSetTimeout;
    globalThis.clearTimeout = realClearTimeout;
  }
}

test(`ai-host: ${MINUTES} minutes of seeded traffic stays bounded`, async () => {
  for (const seed of [3, 17]) {
    const r = await soak({ minutes: MINUTES, seed, chatEveryMs: 3000, giftEveryMs: 45000 });
    assert.ok(r.events > 50, `seed ${seed}: too few events (${r.events})`);
    assert.ok(r.replies > 0, `seed ${seed}: host never replied`);
    assert.ok(r.replies <= r.events, `seed ${seed}: more replies than events`);
    assert.equal(r.status.pending, false, `seed ${seed}: pending must be empty after clear()`);
    assert.equal(r.status.busy, false, `seed ${seed}: busy must be false after clear()`);
  }
});
