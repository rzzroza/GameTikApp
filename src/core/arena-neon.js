// Arena Neon: pure circular-arena rules + autopilot state machine (no I/O; clock, timers and random injected).
// Viewers' comments become neon enemies at the arena edge, gifts become bosses; four orbiting guards shoot them
// automatically and enemies that reach the glowing core drain its 100 power. State lives on the server.

import fs from 'node:fs';
import path from 'node:path';
import { readableChat } from './voice.js';

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const DEFAULT_CONFIG = {
  waveMs: 40000,
  restMs: 5000,
  fireMs: 180,
  spawnMs: 1300,
  tickMs: 100,
  maxEnemies: 34,
  coreMax: 100,
  coreRadius: 0.14,
  edgeRadius: 1,
  baseEnemyHp: 2,
  baseSpeed: 0.8,
  giftSpeed: 0.07,
  bigGiftCoins: 100,
  autoComments: ['Halo semua', 'Seru banget', 'Mantap jiwa', 'Kocak parah', 'Ayo semangat', 'Tembak bosnya', 'GG banget', 'Lanjut terus'],
  guards: [
    { id: 'merah', name: 'Penjaga Merah', color: '#FF4D6D' },
    { id: 'biru', name: 'Penjaga Biru', color: '#4CC9F0' },
    { id: 'kuning', name: 'Penjaga Kuning', color: '#FFD166' },
    { id: 'ungu', name: 'Penjaga Ungu', color: '#B388FF' },
  ],
  boss: {
    rose: { ids: ['5655'], names: ['rose', 'mawar'], label: 'Bos Rose', hp: 12, leak: 20, score: 60, color: '#FF4D6D' },
    heart: { ids: ['5487'], names: ['finger heart', 'fingerheart', 'jari hati'], label: 'Bos Finger Heart', hp: 16, leak: 22, score: 80, color: '#4CC9F0' },
    other: { label: 'Bos Hadiah', hp: 10, leak: 16, score: 45, color: '#FFD166' },
  },
};

const WAVE_START = [
  (n) => `Gelombang ${n} dimulai! Musuh neon masuk dari tepi arena, tembak semuanya!`,
  (n) => `Ayo gelombang ${n}! Inti harus tetap aman, ramaiin komentarnya!`,
];
const WAVE_DONE = [
  (n, score) => `Gelombang ${n} aman! Skor kita ${score}. Siap lanjut?`,
  (n, score) => `Inti selamat! Gelombang ${n} selesai, total skor ${score}.`,
];
const WAVE_BREACH = [
  (n) => `Inti jebol di gelombang ${n}! Nggak apa-apa, kita bangkit lagi ya!`,
  (n) => `Wah, inti padam di gelombang ${n}. Ayo lebih ramai komentarnya!`,
];
const CORE_LOW = [
  (left) => `Tenaga inti tinggal ${left}! Cepat tembak musuhnya!`,
  (left) => `Awas, inti sisa ${left}. Penjaga butuh bantuan kalian!`,
];

function normalizeConfig(base, override = {}) {
  const out = { ...base, ...override };
  for (const k of ['waveMs', 'restMs', 'fireMs', 'spawnMs', 'tickMs', 'maxEnemies', 'coreMax', 'baseEnemyHp', 'baseSpeed', 'giftSpeed', 'bigGiftCoins']) {
    out[k] = Math.max(1, Number(override[k] ?? base[k]) || base[k]);
  }
  out.coreRadius = Math.max(0.05, Math.min(0.4, Number(override.coreRadius ?? base.coreRadius) || base.coreRadius));
  for (const k of ['baseSpeed', 'giftSpeed']) out[k] = Math.max(0.005, Number(override[k] ?? base[k]) || base[k]);
  out.edgeRadius = Math.max(0.6, Number(override.edgeRadius ?? base.edgeRadius) || base.edgeRadius);
  out.guards = Array.isArray(override.guards) && override.guards.length ? override.guards : base.guards;
  out.autoComments = Array.isArray(override.autoComments) && override.autoComments.length ? override.autoComments : base.autoComments;
  out.boss = { ...base.boss, ...(override.boss || {}) };
  return out;
}

export function loadArenaNeonContent(themeDir) {
  const file = path.join(themeDir, 'content', 'neon.json');
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  return { config: normalizeConfig(DEFAULT_CONFIG, raw) };
}

export function createArenaNeon({ config, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, rng = Math.random, onChange, onSpeak } = {}) {
  const cfg = normalizeConfig(DEFAULT_CONFIG, config || {});
  const pick = (list) => list[Math.floor(rng() * list.length) % list.length];

  let timer = null;
  let seq = 0;
  let pausedLeft = 0;
  let pausedAt = 0;
  const players = new Map(); // userId -> { id, name, points, kills, comments, gifts }
  let st = fresh();

  function fresh() {
    return {
      phase: 'idle', paused: false, wave: 1, score: 0, core: cfg.coreMax, waveStartScore: 0,
      enemies: [], feed: [], pendingGifts: [], recentChats: [], phaseEndsAt: null, lastResult: null,
      fireAcc: 0, autoAcc: 0, warned: false, orbit: 0,
      totals: { kills: 0, leaks: 0, comments: 0, gifts: 0 },
    };
  }

  function arm(ms, fn) {
    if (timer != null) clearTimer(timer);
    timer = setTimer(() => { timer = null; fn(); }, ms);
  }
  function disarm() { if (timer != null) { clearTimer(timer); timer = null; } }
  function speak(text, meta = {}) { try { onSpeak?.(text, meta); } catch {} }
  function notify() { try { onChange?.(state()); } catch (e) { console.error('[arena-neon] onChange', e); } }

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

  function guardAngles() {
    const n = cfg.guards.length;
    const base = st.orbit + Math.PI / 4;
    return cfg.guards.map((g, i) => ({ ...g, angle: base + (i / n) * Math.PI * 2 }));
  }

  function state() {
    return {
      kind: 'arena', phase: st.phase, paused: st.paused, wave: st.wave, score: st.score, core: st.core, coreMax: cfg.coreMax,
      coreRadius: cfg.coreRadius, edgeRadius: cfg.edgeRadius,
      phaseEndsAt: st.phaseEndsAt, now: st.paused ? pausedAt : now(), orbit: st.orbit,
      enemies: st.enemies.map((e) => ({ ...e, user: { ...e.user } })),
      guards: guardAngles(),
      ranking: ranking(),
      feed: st.feed.map((f) => ({ ...f })),
      totals: { ...st.totals },
      lastResult: st.lastResult ? { ...st.lastResult } : null,
      timings: { waveMs: cfg.waveMs, restMs: cfg.restMs, fireMs: cfg.fireMs, tickMs: cfg.tickMs },
      maxEnemies: cfg.maxEnemies,
    };
  }

  function enemyHp() { return cfg.baseEnemyHp + Math.floor((st.wave - 1) / 2); }
  function enemySpeed() { return Math.min(1.4, cfg.baseSpeed * (1 + (st.wave - 1) * 0.03)); }
  function recentChatCount() {
    const cut = now() - 10000;
    st.recentChats = st.recentChats.filter((t) => t >= cut);
    return st.recentChats.length;
  }
  function autoEvery() {
    const busy = recentChatCount();
    return Math.max(400, Math.round((cfg.spawnMs - (st.wave - 1) * 80) * (1 + busy * 0.6)));
  }

  function spawn(fields) {
    if (st.phase !== 'wave' || st.enemies.length >= cfg.maxEnemies) return null;
    const e = {
      id: `e${++seq}`, kind: 'chat', label: '', user: { id: '', name: '' }, big: false, auto: false,
      angle: rng() * Math.PI * 2, radius: cfg.edgeRadius, speed: enemySpeed(),
      hp: enemyHp(), maxHp: enemyHp(), color: '#F4E8D7', damage: 4, score: 10, ...fields,
    };
    st.enemies.push(e);
    return e;
  }

  function addPlayer(user, points, field) {
    if (!user?.id) return;
    const rec = players.get(user.id) || { id: user.id, name: user.name || 'Penonton', points: 0, kills: 0, comments: 0, gifts: 0 };
    rec.name = user.name || rec.name;
    rec.points += points;
    if (field) rec[field] = (rec[field] || 0) + 1;
    if (points > 0) rec.kills += 1;
    players.set(user.id, rec);
  }

  function kill(target) {
    st.enemies.splice(st.enemies.indexOf(target), 1);
    st.score += target.score;
    st.totals.kills += 1;
    addPlayer(target.user, target.score);
    feed(target.kind === 'gift'
      ? `${target.user.name || 'Penonton'}: ${target.label} tumbang, ${target.score} poin!`
      : `Komentar ${target.label} hancur, ${target.score} poin!`, 'kill');
  }

  function leak(target) {
    st.enemies.splice(st.enemies.indexOf(target), 1);
    st.core = Math.max(0, st.core - target.damage);
    st.totals.leaks += 1;
    feed(target.big ? `${target.label} menembus inti! Tenaga turun ${target.damage}.` : `Komentar ${target.label} menembus inti! Tenaga turun ${target.damage}.`, 'leak');
    if (st.core <= 0) return true;
    if (!st.warned && st.core <= 30) {
      st.warned = true;
      speak(pick(CORE_LOW)(st.core), { about: 'game' });
    }
    return false;
  }

  function tick() {
    if (st.phase !== 'wave' || st.paused) return;
    const dt = cfg.tickMs / 1000;

    st.orbit += dt * 0.5;
    st.autoAcc += cfg.tickMs;
    if (st.autoAcc >= autoEvery()) {
      st.autoAcc = 0;
      if (recentChatCount() < 6) spawn({ label: pick(cfg.autoComments), color: '#F4E8D7', auto: true });
    }

    for (const e of [...st.enemies]) {
      e.radius -= e.speed * dt;
      if (e.radius <= cfg.coreRadius && leak(e)) {
        finishWave('jebol');
        return;
      }
    }

    st.fireAcc += cfg.tickMs;
    while (st.fireAcc >= cfg.fireMs) {
      st.fireAcc -= cfg.fireMs;
      const targets = st.enemies.filter((e) => e.radius > cfg.coreRadius).sort((a, b) => a.radius - b.radius);
      if (!targets.length) break;
      const target = targets[0];
      target.hp -= 1;
      if (target.hp <= 0) kill(target);
    }

    if (now() >= st.phaseEndsAt) { finishWave('selesai'); return; }
    notify();
    arm(cfg.tickMs, tick);
  }

  function startWave(n) {
    disarm();
    st.paused = false;
    pausedLeft = 0;
    st.phase = 'wave';
    st.wave = n;
    st.core = cfg.coreMax;
    st.waveStartScore = st.score;
    st.enemies = [];
    st.feed = [];
    st.lastResult = null;
    st.fireAcc = 0;
    st.autoAcc = 0;
    st.warned = false;
    st.phaseEndsAt = now() + cfg.waveMs;
    speak(pick(WAVE_START)(n), { about: 'game' });
    notify();
    arm(cfg.tickMs, tick);
    flushPendingGifts();
  }

  function flushPendingGifts() {
    if (!st.pendingGifts.length) return;
    const queued = st.pendingGifts.splice(0);
    for (const ev of queued) spawnGift(ev);
    notify();
  }

  function finishWave(reason) {
    disarm();
    const bonus = reason === 'selesai' ? 50 + st.wave * 10 : 0;
    st.score += bonus;
    st.phase = 'rest';
    st.phaseEndsAt = now() + cfg.restMs;
    st.enemies = [];
    st.lastResult = {
      wave: st.wave, reason, bonus, score: st.score,
      waveScore: st.score - st.waveStartScore, core: st.core, leaks: st.totals.leaks,
    };
    if (reason === 'jebol') speak(pick(WAVE_BREACH)(st.wave), { about: 'game' });
    else speak(pick(WAVE_DONE)(st.wave, st.score), { about: 'game' });
    feed(reason === 'jebol' ? `Inti jebol di gelombang ${st.wave}` : `Gelombang ${st.wave} selesai, bonus ${bonus} poin`, reason === 'jebol' ? 'leak' : 'info');
    notify();
    arm(cfg.restMs, () => startWave(st.wave + 1));
  }

  function matchBoss(gift) {
    const id = String(gift.id || '').trim();
    const name = plain(gift.name);
    for (const [key, b] of Object.entries(cfg.boss)) {
      if (key === 'other') continue;
      if (id && (b.ids || []).map(String).includes(id)) return { key, ...b };
      if (name && (b.names || []).map(plain).includes(name)) return { key, ...b };
    }
    return { key: 'other', ...cfg.boss.other };
  }

  function ingest(ev) {
    if (st.paused) return false;
    if (!ev || (ev.kind !== 'chat' && ev.kind !== 'gift')) return false;
    const user = { id: String(ev.user?.id || ''), name: String(ev.user?.name || 'Penonton').slice(0, 60) };
    if (!user.id) return false;

    if (ev.kind === 'chat') {
      if (st.phase !== 'wave') return false;
      const text = readableChat(ev.text);
      if (!text) return false;
      const label = text.slice(0, 18);
      const hp = enemyHp();
      const e = spawn({ kind: 'chat', label, user, color: '#FFD166', damage: 4, score: 16, hp, maxHp: hp, auto: false });
      if (!e) return false;
      st.recentChats.push(now());
      st.totals.comments += 1;
      addPlayer(user, 0, 'comments');
      feed(`${user.name}: ${label}`, 'comment');
      notify();
      return true;
    }

    if (st.phase !== 'wave') {
      st.pendingGifts.push({ user, gift: ev.gift || {}, total: ev.total, count: ev.count });
      feed(`${user.name} kirim ${ev.gift?.name || 'hadiah'}: masuk antrean gelombang berikutnya!`, 'gift');
      notify();
      return true;
    }
    return spawnGift({ user, gift: ev.gift || {}, total: ev.total, count: ev.count });
  }

  function spawnGift({ user, gift = {}, total: rawTotal, count: rawCount }) {
    if (st.phase !== 'wave') return false;
    const boss = matchBoss(gift);
    const total = Math.max(1, Number(rawTotal) || Number(gift.unitCoins) || 1);
    const big = total >= cfg.bigGiftCoins || (Number(rawCount) || 0) >= 5;
    const hp = Math.round(Math.max(1, Number(boss.hp) || 10) * (big ? 2.2 : 1));
    const e = spawn({
      kind: 'gift', label: boss.label, user, big, color: boss.color || '#FFD166',
      hp, maxHp: hp, speed: cfg.giftSpeed * (big ? 0.8 : 1),
      damage: Math.round((Number(boss.leak) || 16) + (big ? 10 : 0)),
      score: Math.round((Number(boss.score) || 45) * (big ? 2 : 1)),
      angle: -Math.PI / 2 + (rng() - 0.5) * 1.1,
    });
    if (!e) return false;
    st.totals.gifts += 1;
    addPlayer(user, 0, 'gifts');
    feed(`${user.name} kirim ${gift.name || 'hadiah'}: ${big ? 'bos besar' : 'bos'} masuk!`, 'gift');
    notify();
    return true;
  }

  function start() { if (st.phase === 'idle') startWave(1); }

  function newMatch() {
    disarm();
    players.clear();
    st = fresh();
    pausedLeft = 0;
    startWave(1);
  }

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
    st.phaseEndsAt = (st.phaseEndsAt || now()) + shift;
    if (st.phase === 'wave') arm(cfg.tickMs, tick);
    else if (st.phase === 'rest') arm(pausedLeft, () => startWave(st.wave + 1));
    notify();
    return true;
  }

  function skipPhase() {
    if (st.paused) return;
    if (st.phase === 'idle') return start();
    if (st.phase === 'wave') return finishWave('selesai');
    if (st.phase === 'rest') { disarm(); return startWave(st.wave + 1); }
  }

  function test(kind) {
    if (kind === 'comments') {
      const sample = ['Seru banget', 'Halo semua', 'Mantap jiwa', 'Kocak parah', 'Ayo semangat'];
      let ok = false;
      sample.forEach((text, i) => { ok = ingest({ kind: 'chat', user: { id: `tes-arena-${i}`, name: `Penonton Tes ${i + 1}` }, text }) || ok; });
      return ok;
    }
    if (kind === 'rose') return ingest({ kind: 'gift', user: { id: 'tes-rose', name: 'Pengirim Rose' }, gift: { id: '5655', name: 'Rose', unitCoins: 1 }, total: 1, count: 1 });
    if (kind === 'heart') return ingest({ kind: 'gift', user: { id: 'tes-heart', name: 'Pengirim Finger Heart' }, gift: { id: '5487', name: 'Finger Heart', unitCoins: 5 }, total: 5, count: 1 });
    if (kind === 'big') return ingest({ kind: 'gift', user: { id: 'tes-big', name: 'Pengirim Besar' }, gift: { id: '5585', name: 'Confetti', unitCoins: 100 }, total: 100, count: 1 });
  }

  function destroy() { disarm(); }

  return { state, ingest, start, newMatch, skipPhase, pause, resume, test, destroy, config: cfg };
}
