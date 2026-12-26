// Lari Kilat: pure 3-lane endless-runner rules + autopilot state machine (no I/O; clock, timers and random injected).
// Viewers' comments drop named coins on the track; gifts give a shield, a coin magnet or turbo. State lives on the server.

import fs from 'node:fs';
import path from 'node:path';
import { readableChat } from './voice.js';

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const DEFAULT_CONFIG = {
  runMs: 45000,
  resultMs: 6000,
  runsPerMatch: 3,
  rankingMs: 10000,
  biomes: [
    { id: 'kota', name: 'Kota Senja' },
    { id: 'neon', name: 'Jembatan Neon' },
    { id: 'hujan', name: 'Hujan Meteor' },
  ],
  lanes: 3,
  tickMs: 100,
  spawnMs: 1600,
  obstacleChance: 0.55,
  baseSpeed: 0.5,
  maxSpeed: 0.95,
  baseCoin: 10,
  shieldMs: 14000,
  magnetMs: 14000,
  turboMs: 12000,
  turboMult: 2,
  bigGiftCoins: 100,
  maxEntities: 30,
  gifts: {
    rose: { ids: ['5655'], names: ['rose', 'mawar'], label: 'Perisai Rose' },
    heart: { ids: ['5487'], names: ['finger heart', 'fingerheart', 'jari hati'], label: 'Magnet Finger Heart' },
    other: { label: 'Turbo Hadiah' },
  },
};

const RUN_START = [
  (n) => `Larian ${n} dimulai! Ayo lari, kejar koinnya!`,
  (n) => `Lari kilat larian ${n}! Komentar kalian jadi koin, semangat!`,
];
const RUN_DONE = [
  (n, score) => `Larian ${n} selesai! Skor ${score}, keren banget!`,
  (n, score) => `Finis! Larian ${n} dapat skor ${score}. Siap lari lagi?`,
];
const RUN_CRASH = [
  (n) => `Aduh, tabrakan di larian ${n}! Nggak apa-apa, kita ulang lagi ya!`,
  (n) => `Wah, nabrak di larian ${n}. Ayo bangkit dan lari lagi!`,
];
const URGENT = 'Lima detik lagi, koin masih banyak di depan!';
const MATCH_WIN = [
  (n, score) => `Match ${n} lari kilat selesai! Skor akhir ${score}, keren banget!`,
  (n, score) => `Yeay, match ${n} tamat! Total skor ${score}. Siap lari lagi?`,
];
const MATCH_LOSE = [
  (n, score) => `Match ${n} selesai dengan skor ${score}. Ayo ulang dan pecahkan rekor!`,
];

function normalizeConfig(base, override = {}) {
  const out = { ...base, ...override };
  for (const k of ['runMs', 'resultMs', 'runsPerMatch', 'rankingMs', 'tickMs', 'spawnMs', 'baseSpeed', 'maxSpeed', 'baseCoin', 'shieldMs', 'magnetMs', 'turboMs', 'turboMult', 'bigGiftCoins', 'maxEntities']) {
    out[k] = Math.max(1, Number(override[k] ?? base[k]) || base[k]);
  }
  out.biomes = Array.isArray(override.biomes) && override.biomes.length ? override.biomes : base.biomes;
  out.lanes = Math.max(2, Math.min(5, Math.round(Number(override.lanes ?? base.lanes) || 3)));
  out.obstacleChance = Math.max(0, Math.min(1, Number(override.obstacleChance ?? base.obstacleChance)));
  for (const k of ['baseSpeed', 'maxSpeed']) out[k] = Math.max(0.005, Number(override[k] ?? base[k]) || base[k]);
  out.gifts = { ...base.gifts, ...(override.gifts || {}) };
  return out;
}

export function loadLariKilatContent(themeDir) {
  const file = path.join(themeDir, 'content', 'lari.json');
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  return { config: normalizeConfig(DEFAULT_CONFIG, raw) };
}

export function createLariKilat({ config, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, rng = Math.random, onChange, onSpeak } = {}) {
  const cfg = normalizeConfig(DEFAULT_CONFIG, config || {});
  const pick = (list) => list[Math.floor(rng() * list.length) % list.length];

  let timer = null;
  let seq = 0;
  let pausedLeft = 0;
  let pausedAt = 0;
  const players = new Map(); // userId -> { id, name, points, coins, comments, gifts }
  let st = fresh();

  function fresh() {
    return {
      phase: 'idle', paused: false, matchNo: 1, runNo: 0, biome: 0, lane: Math.floor(cfg.lanes / 2), score: 0, coins: 0, distance: 0,
      obstacles: [], coinsOnTrack: [], feed: [], pendingGifts: [], phaseEndsAt: null, lastResult: null,
      shieldMs: 0, magnetMs: 0, turboMs: 0, jumpMs: 0, slideMs: 0, runStartedAt: 0, spawnAcc: 0, warned: false,
      totals: { comments: 0, gifts: 0, crash: 0, jumps: 0, slides: 0 },
    };
  }

  function arm(ms, fn) {
    if (timer != null) clearTimer(timer);
    timer = setTimer(() => { timer = null; fn(); }, ms);
  }
  function disarm() { if (timer != null) { clearTimer(timer); timer = null; } }
  function speak(text, meta = {}) { try { onSpeak?.(text, meta); } catch {} }
  function notify() { try { onChange?.(state()); } catch (e) { console.error('[lari-kilat] onChange', e); } }

  function feed(text, kind = 'info') {
    st.feed.unshift({ text: String(text || '').slice(0, 80), kind, at: now() });
    if (st.feed.length > 8) st.feed.length = 8;
  }

  function ranking() {
    const list = [...players.values()].filter((p) => p.points > 0).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    let prev = null, prevRank = 0;
    return list.slice(0, 8).map((p, i) => {
      const rank = p.points === prev ? prevRank : i + 1;
      prev = p.points; prevRank = rank;
      return { ...p, rank };
    });
  }
  // Every scorer, sent only during ranking so progression tracks viewers outside the top 8 without bloating live updates.
  function allScores() {
    return Object.fromEntries([...players.values()].filter((p) => p.points > 0).map((p) => [p.id, { id: p.id, name: p.name, points: p.points }]));
  }

  function speedAt(ms) {
    const frac = Math.max(0, Math.min(1, ms / cfg.runMs));
    return Math.min(cfg.maxSpeed, cfg.baseSpeed + (cfg.maxSpeed - cfg.baseSpeed) * 0.6 * frac);
  }

  function state() {
    return {
      kind: 'lari', phase: st.phase, paused: st.paused, matchNo: st.matchNo, runNo: st.runNo, finalRun: cfg.runsPerMatch,
      biome: cfg.biomes[st.biome % cfg.biomes.length] || cfg.biomes[0], biomeIndex: st.biome,
      lane: st.lane, lanes: cfg.lanes,
      score: st.score, coins: st.coins, distance: Math.round(st.distance),
      speed: speedAt(Math.max(0, now() - st.runStartedAt)),
      shieldMs: Math.max(0, st.shieldMs), magnetMs: Math.max(0, st.magnetMs), turboMs: Math.max(0, st.turboMs),
      jumpMs: Math.max(0, st.jumpMs), slideMs: Math.max(0, st.slideMs),
      phaseEndsAt: st.phaseEndsAt, now: st.paused ? pausedAt : now(),
      obstacles: st.obstacles.map((o) => ({ ...o })),
      coinsOnTrack: st.coinsOnTrack.map((c) => ({ ...c, user: { ...c.user } })),
      ranking: ranking(),
      ...(st.phase === 'ranking' ? { scores: allScores() } : {}),
      feed: st.feed.map((f) => ({ ...f })),
      totals: { ...st.totals },
      lastResult: st.lastResult ? { ...st.lastResult } : null,
      timings: { runMs: cfg.runMs, resultMs: cfg.resultMs, rankingMs: cfg.rankingMs, tickMs: cfg.tickMs },
      maxEntities: cfg.maxEntities,
    };
  }

  function addPlayer(user, points, field) {
    if (!user?.id) return;
    const rec = players.get(user.id) || { id: user.id, name: user.name || 'Penonton', points: 0, coins: 0, comments: 0, gifts: 0 };
    rec.name = user.name || rec.name;
    rec.points += points;
    if (field) rec[field] = (rec[field] || 0) + 1;
    players.set(user.id, rec);
  }

  function freeLane(from) {
    if (st.shieldMs > 0) return from;
    const blocked = (l) => st.obstacles.some((o) => o.lane === l && o.kind === 'block' && o.y > 0.45);
    if (!blocked(from)) return from;
    const order = [...Array(cfg.lanes).keys()].sort((a, b) => Math.abs(a - from) - Math.abs(b - from) || a - b);
    for (const l of order) if (!blocked(l)) return l;
    // Every lane has a block: steer to the one furthest from crossing the runner's line.
    return order.sort((a, b) => {
      const yOf = (l) => Math.max(0, ...st.obstacles.filter((o) => o.lane === l && o.kind === 'block').map((o) => o.y));
      return yOf(a) - yOf(b);
    })[0];
  }

  function tick() {
    if (st.phase !== 'run' || st.paused) return;
    const elapsed = now() - st.runStartedAt;
    const dt = cfg.tickMs / 1000;
    const speed = speedAt(elapsed);
    st.distance += speed * dt * 100;

    st.shieldMs = Math.max(0, st.shieldMs - cfg.tickMs);
    st.magnetMs = Math.max(0, st.magnetMs - cfg.tickMs);
    st.turboMs = Math.max(0, st.turboMs - cfg.tickMs);
    st.jumpMs = Math.max(0, st.jumpMs - cfg.tickMs);
    st.slideMs = Math.max(0, st.slideMs - cfg.tickMs);

    st.spawnAcc += cfg.tickMs;
    if (st.spawnAcc >= cfg.spawnMs) {
      st.spawnAcc = 0;
      const chance = cfg.obstacleChance * 0.6;
      const safe = Math.min(cfg.lanes - 1, Math.floor(rng() * cfg.lanes));
      // Count every in-flight block, including ones spawned in this tick, so no lane is ever walled off.
      const blocked = new Set(st.obstacles.filter((o) => o.kind === 'block').map((o) => o.lane));
      for (let l = 0; l < cfg.lanes; l++) {
        if (l === safe) continue;
        if (rng() >= chance) continue;
        const roll = rng();
        const kind = roll < 0.4 ? 'block' : roll < 0.7 ? 'low' : 'high';
        if (kind === 'block') {
          if (blocked.has(l) || blocked.size >= cfg.lanes - 1) continue;
          blocked.add(l);
        }
        st.obstacles.push({ id: `ob${++seq}`, lane: l, kind, y: 0 });
      }
    }

    st.lane = freeLane(st.lane);

    for (const c of [...st.coinsOnTrack]) c.y += speed * dt;
    for (const o of [...st.obstacles]) o.y += speed * dt;

    // Approaching low/high obstacles trigger a jump/slide just before contact.
    // Include obstacles that cross y = 1 during this move; otherwise they skip the trigger and become an unfair crash.
    for (const o of st.obstacles) {
      if (o.lane !== st.lane || o.seen || o.y < 0.8) continue;
      if (o.kind === 'low') { o.seen = true; st.jumpMs = 600; st.totals.jumps += 1; }
      else if (o.kind === 'high') { o.seen = true; st.slideMs = 600; st.totals.slides += 1; }
    }

    for (const c of [...st.coinsOnTrack]) {
      const pulled = st.magnetMs > 0 && c.y > 0.55;
      if (c.y < 1 && !pulled) continue;
      st.coinsOnTrack.splice(st.coinsOnTrack.indexOf(c), 1);
      const value = Math.round(c.value * (st.turboMs > 0 ? cfg.turboMult : 1));
      st.coins += 1;
      st.score += value;
      addPlayer(c.user, value, 'coins');
      feed(`${c.user.name || 'Penonton'}: koin diambil, ${value} poin!`, 'coin');
    }

    for (const o of [...st.obstacles]) {
      if (o.y < 1) continue;
      st.obstacles.splice(st.obstacles.indexOf(o), 1);
      if (o.lane !== st.lane) continue;
      if ((o.kind === 'low' && st.jumpMs > 0) || (o.kind === 'high' && st.slideMs > 0)) continue;
      if (st.shieldMs > 0) {
        st.totals.crash += 1;
        feed(`Perisai Rose menahan rintangan! Sisa ${Math.ceil(st.shieldMs / 1000)} detik.`, 'shield');
        continue;
      }
      finishRun('tabrak');
      return;
    }

    const left = st.phaseEndsAt - now();
    if (!st.warned && left <= 5000 && left > 0) {
      st.warned = true;
      speak(URGENT, { about: 'game' });
    }
    if (left <= 0) { finishRun('selesai'); return; }
    notify();
    arm(cfg.tickMs, tick);
  }

  function startRun(n) {
    disarm();
    st.paused = false;
    pausedLeft = 0;
    st.phase = 'run';
    st.runNo = n;
    st.biome = (n - 1) % cfg.biomes.length;
    st.lane = Math.floor(cfg.lanes / 2);
    st.obstacles = [];
    st.coinsOnTrack = [];
    st.feed = [];
    st.lastResult = null;
    st.phaseEndsAt = now() + cfg.runMs;
    st.runStartedAt = now();
    st.spawnAcc = 0;
    st.warned = false;
    st.shieldMs = 0; st.magnetMs = 0; st.turboMs = 0;
    st.jumpMs = 0; st.slideMs = 0;
    const queued = st.pendingGifts.splice(0);
    speak(pick(RUN_START)(n), { about: 'game' });
    for (const ev of queued) applyGift(ev);
    notify();
    arm(cfg.tickMs, tick);
  }

  function finishRun(reason) {
    disarm();
    const final = st.runNo >= cfg.runsPerMatch;
    const bonus = reason === 'selesai' ? 50 + st.runNo * 10 + (final ? 150 : 0) : 0;
    st.score += bonus;
    st.obstacles = [];
    st.coinsOnTrack = [];
    st.lastResult = {
      matchNo: st.matchNo, runNo: st.runNo, reason, bonus, score: st.score, coins: st.coins, final,
      distance: Math.round(st.distance), crash: st.totals.crash,
    };
    if (final) {
      st.phase = 'ranking';
      st.phaseEndsAt = now() + cfg.rankingMs;
      const win = reason === 'selesai';
      speak(win ? pick(MATCH_WIN)(st.matchNo, st.score) : pick(MATCH_LOSE)(st.matchNo, st.score), { about: 'ranking' });
      feed(win ? `Match ${st.matchNo} selesai! Skor akhir ${st.score}.` : `Match ${st.matchNo} selesai dengan tabrakan terakhir. Skor ${st.score}.`, win ? 'info' : 'crash');
      notify();
      arm(cfg.rankingMs, () => startMatch(st.matchNo + 1));
      return;
    }
    st.phase = 'result';
    st.phaseEndsAt = now() + cfg.resultMs;
    if (reason === 'tabrak') speak(pick(RUN_CRASH)(st.runNo), { about: 'game' });
    else speak(pick(RUN_DONE)(st.runNo, st.score), { about: 'game' });
    feed(reason === 'tabrak' ? `Tabrakan di larian ${st.runNo}` : `Larian ${st.runNo} selesai, bonus ${bonus} poin`, reason === 'tabrak' ? 'crash' : 'info');
    notify();
    arm(cfg.resultMs, () => startRun(st.runNo + 1));
  }

  function matchGift(gift) {
    const id = String(gift.id || '').trim();
    const name = plain(gift.name);
    for (const [key, g] of Object.entries(cfg.gifts)) {
      if (key === 'other') continue;
      if (id && (g.ids || []).map(String).includes(id)) return { key, ...g };
      if (name && (g.names || []).map(plain).includes(name)) return { key, ...g };
    }
    return { key: 'other', ...cfg.gifts.other };
  }

  function ingest(ev) {
    if (st.paused) return false;
    if (!ev || (ev.kind !== 'chat' && ev.kind !== 'gift')) return false;
    const user = { id: String(ev.user?.id || ''), name: String(ev.user?.name || 'Penonton').slice(0, 60) };
    if (!user.id) return false;

    if (ev.kind === 'chat') {
      if (st.phase !== 'run') return false;
      const text = readableChat(ev.text);
      if (!text) return false;
      if (st.coinsOnTrack.length >= cfg.maxEntities) return false;
      const lane = (st.lane + 1 + Math.floor(rng() * (cfg.lanes - 1))) % cfg.lanes;
      st.coinsOnTrack.push({ id: `c${++seq}`, lane, y: 0, value: cfg.baseCoin, label: text.slice(0, 18), user });
      st.totals.comments += 1;
      addPlayer(user, 0, 'comments');
      feed(`${user.name}: koin "${text.slice(0, 18)}" jatuh di jalur ${lane + 1}`, 'comment');
      notify();
      return true;
    }

    const gift = ev.gift || {};
    if (st.phase !== 'run') {
      st.pendingGifts.push({ user, gift, total: ev.total, count: ev.count });
      feed(`${user.name} kirim ${gift.name || 'hadiah'}: masuk antrean larian berikutnya!`, 'power');
      notify();
      return true;
    }
    return applyGift({ user, gift, total: ev.total, count: ev.count });
  }

  function applyGift({ user, gift = {}, total: rawTotal, count: rawCount }) {
    const g = matchGift(gift);
    const total = Math.max(1, Number(rawTotal) || Number(gift.unitCoins) || 1);
    const big = total >= cfg.bigGiftCoins || (Number(rawCount) || 0) >= 5;
    if (g.key === 'rose') {
      st.shieldMs = Math.max(st.shieldMs, cfg.shieldMs);
      feed(`${user.name} kirim ${gift.name || 'Rose'}: perisai aktif!`, 'shield');
      speak('Perisai Rose aktif! Tabrak rintangannya!', { about: 'game' });
    } else if (g.key === 'heart') {
      st.magnetMs = Math.max(st.magnetMs, cfg.magnetMs);
      feed(`${user.name} kirim ${gift.name || 'Finger Heart'}: magnet koin aktif!`, 'power');
      speak('Magnet Finger Heart aktif! Semua koin tertarik!', { about: 'game' });
    } else {
      st.turboMs = Math.max(st.turboMs, cfg.turboMs * (big ? 1.5 : 1));
      feed(`${user.name} kirim ${gift.name || 'hadiah'}: turbo ${big ? 'besar ' : ''}aktif!`, 'power');
      speak(big ? 'Turbo besar aktif! Skor berlipat ganda!' : 'Turbo aktif! Skor berlipat ganda!', { about: 'game' });
    }
    st.totals.gifts += 1;
    addPlayer(user, 0, 'gifts');
    notify();
    return true;
  }

  function start() { if (st.phase === 'idle') startRun(1); }

  function startMatch(n) {
    disarm();
    players.clear();
    st = fresh();
    st.matchNo = n;
    pausedLeft = 0;
    startRun(1);
  }

  function newMatch() { startMatch(st.matchNo + 1); }

  function pause() {
    if (st.paused || st.phase === 'idle') return false;
    disarm();
    pausedLeft = st.phaseEndsAt ? Math.max(0, st.phaseEndsAt - now()) : 0;
    pausedAt = now();
    st.paused = true;
    notify();
    return true;
  }

  function resume() {
    if (!st.paused) return false;
    const shift = now() - pausedAt;
    st.paused = false;
    st.runStartedAt += shift;
    st.phaseEndsAt = (st.phaseEndsAt || now()) + shift;
    if (st.phase === 'run') arm(cfg.tickMs, tick);
    else if (st.phase === 'result') arm(pausedLeft, () => startRun(st.runNo + 1));
    else if (st.phase === 'ranking') arm(pausedLeft, () => startMatch(st.matchNo + 1));
    notify();
    return true;
  }

  function skipPhase() {
    if (st.paused) return;
    if (st.phase === 'idle') return start();
    if (st.phase === 'run') return finishRun('selesai');
    if (st.phase === 'result') { disarm(); return startRun(st.runNo + 1); }
    if (st.phase === 'ranking') { disarm(); return startMatch(st.matchNo + 1); }
  }

  function test(kind) {
    if (kind === 'comments') {
      const sample = ['Seru banget', 'Halo semua', 'Mantap jiwa', 'Kocak parah', 'Ayo semangat'];
      let ok = false;
      sample.forEach((text, i) => { ok = ingest({ kind: 'chat', user: { id: `tes-lari-${i}`, name: `Penonton Tes ${i + 1}` }, text }) || ok; });
      return ok;
    }
    if (kind === 'rose') return ingest({ kind: 'gift', user: { id: 'tes-rose', name: 'Pengirim Rose' }, gift: { id: '5655', name: 'Rose', unitCoins: 1 }, total: 1, count: 1 });
    if (kind === 'heart') return ingest({ kind: 'gift', user: { id: 'tes-heart', name: 'Pengirim Finger Heart' }, gift: { id: '5487', name: 'Finger Heart', unitCoins: 5 }, total: 5, count: 1 });
    if (kind === 'big') return ingest({ kind: 'gift', user: { id: 'tes-big', name: 'Pengirim Besar' }, gift: { id: '5585', name: 'Confetti', unitCoins: 100 }, total: 100, count: 1 });
  }

  function destroy() { disarm(); }

  return { state, ingest, start, newMatch, skipPhase, pause, resume, test, destroy, config: cfg };
}
