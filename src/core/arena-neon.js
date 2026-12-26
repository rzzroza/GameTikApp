// Arena Neon: pure circular-arena rules + autopilot state machine (no I/O; clock, timers and random injected).
// Viewers' comments become neon enemies at the arena edge, gifts become bosses; four orbiting guards shoot them
// automatically and enemies that reach the glowing core drain its 100 power. State lives on the server.

import fs from 'node:fs';
import path from 'node:path';
import { createArenaEngine } from './arena-engine.js';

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
  initialState: () => ({ orbit: 0 }),
  onTick: (st, dt) => { st.orbit += dt * 0.5; },
  stateExtra: (st, cfg) => ({ coreMax: cfg.coreMax, coreRadius: cfg.coreRadius, edgeRadius: cfg.edgeRadius, orbit: st.orbit }),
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
