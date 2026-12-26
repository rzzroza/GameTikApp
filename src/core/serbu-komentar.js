// Serbu Komentar: pure arena rules + autopilot state machine (no I/O; clock, timers and random injected).
// Viewers' comments and gifts become enemies; four autopilot allies shoot them down. State lives on the server.

import fs from 'node:fs';
import path from 'node:path';
import { readableChat } from './voice.js';

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const DEFAULT_CONFIG = {
  waveMs: 40000,
  restMs: 5000,
  fireMs: 260,
  spawnMs: 1800,
  tickMs: 100,
  maxEnemies: 26,
  shieldMax: 100,
  defenseY: 0.82,
  baseEnemyHp: 2,
  baseSpeed: 0.085,
  maxSpeed: 0.16,
  bigGiftCoins: 100,
  allies: [
    { id: 'kapten', name: 'Kapten', color: '#FF5B45' },
    { id: 'penembak', name: 'Penembak', color: '#2BB3A3' },
    { id: 'perisai', name: 'Perisai', color: '#FFD166' },
    { id: 'dokter', name: 'Dokter', color: '#F4E8D7' },
  ],
  autoComments: ['Halo semua', 'Seru banget', 'Mantap jiwa', 'Kocak parah', 'Ayo semangat', 'Pilih satu', 'GG banget', 'Lanjut terus'],
  boss: {
    rose: { ids: ['5655'], names: ['rose', 'mawar'], label: 'Bos Rose', hp: 12, leak: 20, score: 60, color: '#FF5B45' },
    heart: { ids: ['5487'], names: ['finger heart', 'fingerheart', 'jari hati'], label: 'Bos Finger Heart', hp: 16, leak: 22, score: 80, color: '#2BB3A3' },
    other: { label: 'Bos Hadiah', hp: 10, leak: 16, score: 45, color: '#FFD166' },
  },
};

const WAVE_START = [
  (n) => `Gelombang ${n} dimulai! Komentar dan hadiah bakal turun, tembak semuanya!`,
  (n) => `Ayo gelombang ${n}! Karakter kita sudah siap, ramaiin komentarnya!`,
];
const WAVE_DONE = [
  (n, score) => `Gelombang ${n} selesai! Skor kita ${score}. Siap lanjut?`,
  (n, score) => `Aman! Gelombang ${n} lewat, total skor ${score}.`,
];
const WAVE_BREACH = [
  (n) => `Perisai jebol di gelombang ${n}! Nggak apa-apa, kita bangkit lagi ya!`,
  (n) => `Wah, perisai pecah di gelombang ${n}. Ayo lebih ramai lagi komentarnya!`,
];
const SHIELD_LOW = [
  (left) => `Perisai tinggal ${left}! Cepat tembak komentarnya!`,
  (left) => `Awas, perisai sisa ${left}. Karakter butuh bantuan kalian!`,
];

function normalizeConfig(base, override = {}) {
  const out = { ...base, ...override };
  for (const k of ['waveMs', 'restMs', 'fireMs', 'spawnMs', 'tickMs', 'maxEnemies', 'shieldMax', 'baseEnemyHp', 'baseSpeed', 'maxSpeed', 'bigGiftCoins']) {
    out[k] = Math.max(1, Number(override[k] ?? base[k]) || base[k]);
  }
  out.defenseY = Math.max(0.4, Math.min(0.96, Number(override.defenseY ?? base.defenseY) || base.defenseY));
  for (const k of ['baseSpeed', 'maxSpeed']) out[k] = Math.max(0.005, Number(override[k] ?? base[k]) || base[k]);
  out.allies = Array.isArray(override.allies) && override.allies.length ? override.allies : base.allies;
  out.autoComments = Array.isArray(override.autoComments) && override.autoComments.length ? override.autoComments : base.autoComments;
  out.boss = { ...base.boss, ...(override.boss || {}) };
  return out;
}

export function loadSerbuKomentarContent(themeDir) {
  const file = path.join(themeDir, 'content', 'arena.json');
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  return { config: normalizeConfig(DEFAULT_CONFIG, raw) };
}

export function createSerbuKomentar({ config, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, rng = Math.random, onChange, onSpeak } = {}) {
  const cfg = normalizeConfig(DEFAULT_CONFIG, config || {});
  const pick = (list) => list[Math.floor(rng() * list.length) % list.length];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let timer = null;
  let seq = 0;
  let pausedLeft = 0;
  let pausedAt = 0;
  const players = new Map(); // userId -> { id, name, points, kills, comments, gifts }
  let st = fresh();

  function fresh() {
    return {
      phase: 'idle', paused: false, wave: 1, score: 0, shield: cfg.shieldMax, waveStartScore: 0,
      enemies: [], feed: [], pendingGifts: [], recentChats: [], phaseEndsAt: null, lastResult: null,
      fireAcc: 0, autoAcc: 0, warned: false,
      totals: { kills: 0, escaped: 0, comments: 0, gifts: 0 },
    };
  }

  function arm(ms, fn) {
    if (timer != null) clearTimer(timer);
    timer = setTimer(() => { timer = null; fn(); }, ms);
  }
  function disarm() { if (timer != null) { clearTimer(timer); timer = null; } }
  function speak(text, meta = {}) { try { onSpeak?.(text, meta); } catch {} }
  function notify() { try { onChange?.(state()); } catch (e) { console.error('[serbu-komentar] onChange', e); } }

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

  function state() {
    return {
      kind: 'serbu', phase: st.phase, paused: st.paused, wave: st.wave, score: st.score, shield: st.shield, shieldMax: cfg.shieldMax,
      phaseEndsAt: st.phaseEndsAt, now: st.paused ? pausedAt : now(),
      enemies: st.enemies.map((e) => ({ ...e, user: { ...e.user } })),
      allies: cfg.allies.map((a) => ({ ...a })),
      ranking: ranking(),
      feed: st.feed.map((f) => ({ ...f })),
      totals: { ...st.totals },
      lastResult: st.lastResult ? { ...st.lastResult } : null,
      timings: { waveMs: cfg.waveMs, restMs: cfg.restMs, fireMs: cfg.fireMs, tickMs: cfg.tickMs },
      defenseY: cfg.defenseY,
      maxEnemies: cfg.maxEnemies,
    };
  }

  function enemyHp() { return cfg.baseEnemyHp + Math.floor((st.wave - 1) / 2); }
  function enemySpeed() { return Math.min(cfg.maxSpeed, cfg.baseSpeed + (st.wave - 1) * 0.006); }
  function recentChatCount() {
    const cut = now() - 10000;
    st.recentChats = st.recentChats.filter((t) => t >= cut);
    return st.recentChats.length;
  }
  function autoEvery() {
    const busy = recentChatCount();
    return Math.max(600, Math.round((cfg.spawnMs - (st.wave - 1) * 90) * (1 + busy * 0.6)));
  }

  function spawn(fields) {
    if (st.phase !== 'wave' || st.enemies.length >= cfg.maxEnemies) return null;
    const e = {
      id: `e${++seq}`, kind: 'chat', label: '', user: { id: '', name: '' }, big: false, auto: false,
      x: clamp(0.1 + rng() * 0.8, 0.08, 0.92), y: 0, speed: enemySpeed(), hp: enemyHp(), maxHp: enemyHp(),
      color: '#F4E8D7', damage: 8, score: 10, ...fields,
    };
    st.enemies.push(e);
    return e;
  }

  function addPoints(user, points) {
    if (!user?.id) return;
    const rec = players.get(user.id) || { id: user.id, name: user.name || 'Penonton', points: 0, kills: 0, comments: 0, gifts: 0 };
    rec.name = user.name || rec.name;
    rec.points += points;
    rec.kills += 1;
    players.set(user.id, rec);
  }

  function kill(target) {
    st.enemies.splice(st.enemies.indexOf(target), 1);
    st.score += target.score;
    st.totals.kills += 1;
    addPoints(target.user, target.score);
    feed(target.kind === 'gift'
      ? `${target.user.name || 'Penonton'}: ${target.label} tumbang, ${target.score} poin!`
      : `Komentar ${target.label} kena tembak, ${target.score} poin!`, 'kill');
  }

  function leak(target) {
    st.enemies.splice(st.enemies.indexOf(target), 1);
    st.shield = Math.max(0, st.shield - target.damage);
    st.totals.escaped += 1;
    feed(target.big ? `${target.label} lolos! Perisai turun ${target.damage}.` : `Komentar ${target.label} lolos! Perisai turun ${target.damage}.`, 'leak');
    if (st.shield <= 0) return true;
    if (!st.warned && st.shield <= 30) {
      st.warned = true;
      speak(pick(SHIELD_LOW)(st.shield), { about: 'game' });
    }
    return false;
  }

  function tick() {
    if (st.phase !== 'wave' || st.paused) return;
    const dt = cfg.tickMs / 1000;

    st.autoAcc += cfg.tickMs;
    if (st.autoAcc >= autoEvery()) {
      st.autoAcc = 0;
      if (recentChatCount() < 6) spawn({ label: pick(cfg.autoComments), color: '#F4E8D7', auto: true });
    }

    for (const e of [...st.enemies]) {
      e.y += e.speed * dt;
      if (e.y >= cfg.defenseY && leak(e)) {
        finishWave('jebol');
        return;
      }
    }

    st.fireAcc += cfg.tickMs;
    while (st.fireAcc >= cfg.fireMs) {
      st.fireAcc -= cfg.fireMs;
      const targets = st.enemies.filter((e) => e.y < cfg.defenseY).sort((a, b) => b.y - a.y);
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
    st.shield = cfg.shieldMax;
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
      waveScore: st.score - st.waveStartScore, shield: st.shield, escaped: st.totals.escaped,
    };
    if (reason === 'jebol') speak(pick(WAVE_BREACH)(st.wave), { about: 'game' });
    else speak(pick(WAVE_DONE)(st.wave, st.score), { about: 'game' });
    feed(reason === 'jebol' ? `Perisai jebol di gelombang ${st.wave}` : `Gelombang ${st.wave} selesai, bonus ${bonus} poin`, reason === 'jebol' ? 'leak' : 'info');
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
      const hp = enemyHp() * 2;
      const e = spawn({ kind: 'chat', label, user, color: '#FFD166', damage: 8, score: 16, hp, maxHp: hp, speed: enemySpeed() * 0.6, auto: false });
      if (!e) return false;
      st.recentChats.push(now());
      st.totals.comments += 1;
      const rec = players.get(user.id) || { id: user.id, name: user.name, points: 0, kills: 0, comments: 0, gifts: 0 };
      rec.comments += 1; players.set(user.id, rec);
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
      hp, maxHp: hp, speed: big ? cfg.baseSpeed * 0.55 : cfg.baseSpeed * 0.75,
      damage: Math.round((Number(boss.leak) || 16) + (big ? 10 : 0)),
      score: Math.round((Number(boss.score) || 45) * (big ? 2 : 1)),
      x: 0.5,
    });
    if (!e) return false;
    st.totals.gifts += 1;
    const rec = players.get(user.id) || { id: user.id, name: user.name, points: 0, kills: 0, comments: 0, gifts: 0 };
    rec.gifts += 1; players.set(user.id, rec);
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
    const sample = kind === 'comments'
      ? ['Seru banget', 'Halo semua', 'Mantap jiwa', 'Kocak parah', 'Ayo semangat']
      : [];
    if (kind === 'comments') {
      sample.forEach((text, i) => ingest({ kind: 'chat', user: { id: `tes-serbu-${i}`, name: `Penonton Tes ${i + 1}` }, text }));
      return;
    }
    if (kind === 'rose') return ingest({ kind: 'gift', user: { id: 'tes-rose', name: 'Pengirim Rose' }, gift: { id: '5655', name: 'Rose', unitCoins: 1 }, total: 1, count: 1 });
    if (kind === 'heart') return ingest({ kind: 'gift', user: { id: 'tes-heart', name: 'Pengirim Finger Heart' }, gift: { id: '5487', name: 'Finger Heart', unitCoins: 5 }, total: 5, count: 1 });
    if (kind === 'boss') return ingest({ kind: 'gift', user: { id: 'tes-boss', name: 'Pengirim Besar' }, gift: { id: '5585', name: 'Confetti', unitCoins: 100 }, total: 100, count: 1 });
  }

  function destroy() { disarm(); }

  return { state, ingest, start, newMatch, skipPhase, pause, resume, test, destroy, config: cfg };
}
