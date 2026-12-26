// Serbu Komentar: pure arena rules + autopilot state machine (no I/O; clock, timers and random injected).
// Viewers' comments and gifts become enemies; four autopilot allies shoot them down. State lives on the server.

import fs from 'node:fs';
import path from 'node:path';
import { createArenaEngine } from './arena-engine.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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

const enemySpeed = (cfg, wave) => Math.min(cfg.maxSpeed, cfg.baseSpeed + (wave - 1) * 0.006);

const SPEC = {
  kind: 'serbu',
  defaultConfig: DEFAULT_CONFIG,
  normalizeConfig,
  resourceKey: 'shield',
  resourceMaxKey: 'shieldMax',
  escapedTotalsKey: 'escaped',
  warnAt: 30,
  autoFloor: 600,
  autoStep: 90,
  bigTestKinds: ['boss'],
  testPrefix: 'tes-serbu',
  waveStart: WAVE_START,
  waveDone: WAVE_DONE,
  waveBreach: WAVE_BREACH,
  lowLines: SHIELD_LOW,
  chat: { hpMult: 2, damage: 8, score: 16, speedMult: 0.6 },
  stateExtra: (st, cfg) => ({ shieldMax: cfg.shieldMax, defenseY: cfg.defenseY }),
  units: (st, cfg) => ({ allies: cfg.allies.map((a) => ({ ...a })) }),
  enemySpeed,
  spawnDefaults: (cfg, rng, wave) => ({ x: clamp(0.1 + rng() * 0.8, 0.08, 0.92), y: 0, speed: enemySpeed(cfg, wave), damage: 8 }),
  advance: (e, dt, cfg) => { e.y += e.speed * dt; return e.y >= cfg.defenseY; },
  inRange: (e, cfg) => e.y < cfg.defenseY,
  targetSort: (a, b) => b.y - a.y,
  giftFields: (cfg, big) => ({ speed: big ? cfg.baseSpeed * 0.55 : cfg.baseSpeed * 0.75, x: 0.5 }),
  killFeed: (target) => target.kind === 'gift'
    ? `${target.user.name || 'Penonton'}: ${target.label} tumbang, ${target.score} poin!`
    : `Komentar ${target.label} kena tembak, ${target.score} poin!`,
  leakFeed: (target) => target.big
    ? `${target.label} lolos! Perisai turun ${target.damage}.`
    : `Komentar ${target.label} lolos! Perisai turun ${target.damage}.`,
  resultExtra: (st) => ({ shield: st.shield, escaped: st.totals.escaped }),
  finishFeed: (reason, wave, bonus) => reason === 'jebol' ? `Perisai jebol di gelombang ${wave}` : `Gelombang ${wave} selesai, bonus ${bonus} poin`,
};

export function createSerbuKomentar(opts = {}) {
  return createArenaEngine(SPEC, opts);
}
