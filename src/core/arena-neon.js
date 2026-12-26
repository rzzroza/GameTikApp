// Arena Neon: pure circular-arena rules + autopilot state machine (no I/O; clock, timers and random injected).
// Viewers' comments become neon enemies at the arena edge, gifts become bosses; four orbiting guards shoot them
// automatically and enemies that reach the glowing core drain its 100 power. State lives on the server.

import fs from 'node:fs';
import path from 'node:path';
import { createArenaEngine } from './arena-engine.js';

export const DEFAULT_CONFIG = {
  waveMs: 40000,
  restMs: 5000,
  finalWave: 5,
  rankingMs: 10000,
  guardBoostMs: 12000,
  armorRadius: 0.62,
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
const FINAL_LINES = [
  (n) => `Bos inti neon masuk! Habisi dia untuk memenangkan match ${n}!`,
  (n) => `Gelombang final match ${n}! Bos inti neon menyerbu, tembak bersama!`,
];
const MATCH_WIN = [
  (n, score) => `Match ${n} dimenangkan! Bos inti neon tumbang, skor akhir ${score}.`,
  (n, score) => `Yeay, match ${n} selesai! Skor kita ${score}. Siap match baru?`,
];
const MATCH_LOSE = [
  (n) => `Match ${n} gagal di gelombang final. Inti padam, ayo coba lagi!`,
  (n) => `Bos inti neon lolos di match ${n}. Bangkit lagi, kita ulang!`,
];

function normalizeConfig(base, override = {}) {
  const out = { ...base, ...override };
  for (const k of ['waveMs', 'restMs', 'finalWave', 'rankingMs', 'guardBoostMs', 'fireMs', 'spawnMs', 'tickMs', 'maxEnemies', 'coreMax', 'baseEnemyHp', 'baseSpeed', 'giftSpeed', 'bigGiftCoins']) {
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

const enemySpeed = (cfg, wave) => Math.min(1.4, cfg.baseSpeed * (1 + (wave - 1) * 0.03));

const SPEC = {
  kind: 'arena',
  defaultConfig: DEFAULT_CONFIG,
  normalizeConfig,
  resourceKey: 'core',
  resourceMaxKey: 'coreMax',
  escapedTotalsKey: 'leaks',
  warnAt: 30,
  autoFloor: 400,
  autoStep: 80,
  bigTestKinds: ['big'],
  testPrefix: 'tes-arena',
  waveStart: WAVE_START,
  waveDone: WAVE_DONE,
  waveBreach: WAVE_BREACH,
  lowLines: CORE_LOW,
  chat: { hpMult: 1, damage: 4, score: 16, speedMult: 1 },
  initialState: () => ({ orbit: 0, boostUntil: 0 }),
  onTick: (st, dt, cfg, nowFn) => {
    const boosted = st.boostUntil > nowFn();
    st.orbit += dt * 0.5 * (boosted ? 2.4 : 1);
  },
  fireInterval: (st, cfg) => (st.boostUntil > st._now ? cfg.fireMs * 0.75 : cfg.fireMs),
  stateExtra: (st, cfg, pausedAt, nowFn) => ({
    coreMax: cfg.coreMax, coreRadius: cfg.coreRadius, edgeRadius: cfg.edgeRadius, orbit: st.orbit,
    guardBoostMs: Math.max(0, (st.boostUntil || 0) - st._now),
  }),
  onGift: (st, e, cfg, meta, nowFn) => {
    st.boostUntil = Math.max(st.boostUntil || 0, nowFn() + cfg.guardBoostMs);
  },
  finalBoss: (cfg, st) => ({
    kind: 'gift', big: true, label: 'Bos Inti Neon', hp: 30 + st.matchNo * 4, maxHp: 30 + st.matchNo * 4,
    speed: cfg.giftSpeed * 0.9, angle: -Math.PI / 2, color: '#FF4D6D', damage: 30, score: 220,
    user: { id: '', name: '' },
  }),
  finalLines: FINAL_LINES,
  matchWin: MATCH_WIN,
  matchLose: MATCH_LOSE,
  chatFields: (cfg, rng) => {
    const roll = rng();
    if (roll < 0.16) return { variant: 'split' };
    if (roll < 0.34) return { variant: 'armor' };
    return { variant: 'normal' };
  },
  canHit: (target, st, cfg) => {
    if (target.variant !== 'armor') return true;
    const n = cfg.guards.length;
    const base = st.orbit + Math.PI / 4;
    for (let i = 0; i < n; i++) {
      const a = base + (i / n) * Math.PI * 2;
      const d = Math.abs(Math.atan2(Math.sin(a - target.angle), Math.cos(a - target.angle)));
      if (d <= cfg.armorRadius) return true;
    }
    return false;
  },
  onKill: (st, target, cfg, spawn) => {
    if (target.variant !== 'split') return;
    for (const side of [-0.22, 0.22]) {
      if (st.enemies.length >= cfg.maxEnemies) break;
      spawn({
        kind: 'chat', label: '', user: { ...target.user }, auto: target.auto, color: '#FFD166', variant: 'mini',
        angle: target.angle + side, radius: Math.min(1, target.radius + 0.05), speed: target.speed * 1.25,
        hp: 1, maxHp: 1, damage: Math.max(2, Math.round(target.damage / 2)), score: 8,
      });
    }
  },
  units: (st, cfg) => {
    const n = cfg.guards.length;
    const base = st.orbit + Math.PI / 4;
    return { guards: cfg.guards.map((g, i) => ({ ...g, angle: base + (i / n) * Math.PI * 2 })) };
  },
  enemySpeed,
  spawnDefaults: (cfg, rng, wave) => ({ angle: rng() * Math.PI * 2, radius: cfg.edgeRadius, speed: enemySpeed(cfg, wave), damage: 4 }),
  advance: (e, dt, cfg) => { e.radius -= e.speed * dt; return e.radius <= cfg.coreRadius; },
  inRange: (e, cfg) => e.radius > cfg.coreRadius,
  targetSort: (a, b) => a.radius - b.radius,
  giftFields: (cfg, big, rng) => ({ speed: cfg.giftSpeed * (big ? 0.8 : 1), angle: -Math.PI / 2 + (rng() - 0.5) * 1.1 }),
  killFeed: (target) => target.kind === 'gift'
    ? `${target.user.name || 'Penonton'}: ${target.label} tumbang, ${target.score} poin!`
    : `Komentar ${target.label} hancur, ${target.score} poin!`,
  leakFeed: (target) => target.big
    ? `${target.label} menembus inti! Tenaga turun ${target.damage}.`
    : `Komentar ${target.label} menembus inti! Tenaga turun ${target.damage}.`,
  resultExtra: (st) => ({ core: st.core, leaks: st.totals.leaks }),
  finishFeed: (reason, wave, bonus) => reason === 'jebol' ? `Inti jebol di gelombang ${wave}` : `Gelombang ${wave} selesai, bonus ${bonus} poin`,
};

export function createArenaNeon(opts = {}) {
  return createArenaEngine(SPEC, opts);
}
