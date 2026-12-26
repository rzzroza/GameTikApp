// Makes the small procedural SFX and music loops for the four games (own work, no samples, no licenses).
// Usage: node tools/make-audio.mjs            -> themes/*/assets/{sfx,music}/*.mp3
// Needs ffmpeg on PATH (only when generating; the generated files are committed).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SR = 44100;

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const TAU = Math.PI * 2;
const env = (t, a, d, hold = 0) => (t < a ? t / a : t < a + hold ? 1 : Math.max(0, 1 - (t - a - hold) / Math.max(1e-6, d)));
const clamp = (v) => Math.max(-1, Math.min(1, v));

function buffer(seconds) { return new Float32Array(Math.ceil(SR * seconds)); }
function mixTo(buf, fn) {
  for (let i = 0; i < buf.length; i++) buf[i] = clamp(buf[i] + fn(i / SR));
}

// A single short SFX: fn(t) returns the raw sample. Normalised to -1 dBFS peak with a short fade at the end.
function sfx(name, seconds, fn) {
  const buf = buffer(seconds);
  mixTo(buf, fn);
  const tail = Math.min(buf.length, Math.floor(SR * 0.012));
  for (let i = 0; i < tail; i++) buf[buf.length - 1 - i] *= i / tail;
  return { name, buf };
}

function tone(f, t, wave = 'sine') {
  const p = TAU * f * t;
  if (wave === 'square') return Math.sign(Math.sin(p)) * 0.6;
  if (wave === 'saw') return ((p / TAU) % 1) * 2 - 1;
  if (wave === 'tri') return (Math.abs(((p / TAU) % 1) * 2 - 1)) * 2 - 1;
  return Math.sin(p);
}
const sweep = (f0, f1, seconds, t, wave = 'sine') => tone(f0 * Math.pow(f1 / f0, Math.min(1, t / seconds)), t, wave);

function noise(seed) {
  const r = rng(seed);
  return () => r() * 2 - 1;
}

// ---------------- SFX library ----------------
const SFX = [
  sfx('click', 0.05, (t) => tone(1200, t) * env(t, 0.002, 0.04) * 0.4),
  sfx('deal', 0.22, (t) => (sweep(300, 900, 0.16, t) * 0.4 + noise(3)(t) * 0.12 * (1 - t / 0.22)) * env(t, 0.01, 0.16)),
  sfx('tick', 0.07, (t) => tone(880, t, 'tri') * env(t, 0.002, 0.05) * 0.35),
  sfx('vote', 0.14, (t) => (sweep(520, 880, 0.05, t, 'tri') + 0.3 * tone(1320, t)) * env(t, 0.004, 0.1)),
  sfx('combo', 0.16, (t) => tone(990 + 220 * Math.sin(t * 40), t, 'tri') * env(t, 0.004, 0.12) * 0.6),
  sfx('win', 0.75, (t) => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    let s = 0;
    notes.forEach((f, i) => { const st = i * 0.09; if (t >= st) s += (tone(f, t - st, 'tri') + 0.35 * tone(f * 2, t - st)) * env(t - st, 0.008, 0.28) * 0.35; });
    return s;
  }),
  sfx('tie', 0.42, (t) => (t < 0.16 ? tone(660, t, 'tri') : tone(660, t - 0.18, 'tri')) * env(t < 0.16 ? t : t - 0.18, 0.006, 0.1) * 0.55),
  sfx('lose', 0.5, (t) => (sweep(440, 220, 0.45, t, 'saw') + 0.2 * sweep(220, 110, 0.45, t)) * env(t, 0.01, 0.4) * 0.35),
  sfx('rose', 0.6, (t) => {
    let s = 0;
    [1318.5, 1760, 2093, 2637].forEach((f, i) => { const st = i * 0.06; if (t >= st) s += tone(f, t - st) * env(t - st, 0.003, 0.16) * 0.22; });
    return s;
  }),
  sfx('heart', 0.45, (t) => {
    const st = t < 0.14 ? 0 : t < 0.32 ? 0.16 : -1;
    if (st < 0) return 0;
    const f = st === 0 ? 880 : 1174.7;
    return tone(f, t - st, 'sine') * env(t - st, 0.006, 0.14) * 0.5;
  }),
  sfx('rank', 0.85, (t) => {
    let s = 0;
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { const st = i * 0.085; if (t >= st) s += (tone(f, t - st, 'tri') + 0.2 * tone(f * 1.5, t - st)) * env(t - st, 0.008, 0.35) * 0.3; });
    return s;
  }),
  sfx('shot', 0.09, (t) => (sweep(1400, 380, 0.07, t, 'square') * 0.6 + noise(11)(t) * 0.2) * (1 - t / 0.09)),
  sfx('hit', 0.1, (t) => (sweep(220, 70, 0.08, t) + noise(13)(t) * 0.35) * env(t, 0.002, 0.08) * 0.6),
  sfx('boom', 0.5, (t) => {
    const n = noise(17)(t), low = sweep(120, 38, 0.4, t);
    return (low * 0.75 + n * 0.35 * (1 - t / 0.5)) * env(t, 0.004, 0.42);
  }),
  sfx('shield', 0.45, (t) => (tone(520 + 60 * Math.sin(t * 60), t, 'square') * 0.4 + tone(780, t, 'sine') * 0.2) * env(t, 0.01, 0.38) * 0.5),
  sfx('wave', 0.75, (t) => {
    const n = noise(23)(t) * env(t, 0.25, 0.4) * 0.22;
    const chord = [261.6, 329.6, 392].reduce((a, f) => a + tone(f, t, 'tri') * 0.16, 0);
    return n + chord * env(t, 0.05, 0.6);
  }),
  sfx('boss', 0.8, (t) => ([110, 138.6, 164.8].reduce((a, f) => a + tone(f, t, 'saw') * 0.22, 0) + tone(55, t, 'square') * 0.18) * env(t, 0.04, 0.6)),
  sfx('jump', 0.2, (t) => sweep(330, 880, 0.16, t, 'tri') * env(t, 0.004, 0.15) * 0.55),
  sfx('slide', 0.24, (t) => (noise(29)(t) * 0.3 + sweep(600, 180, 0.2, t) * 0.2) * env(t, 0.02, 0.18)),
  sfx('coin', 0.2, (t) => {
    if (t < 0.07) return tone(1318.5, t, 'tri') * env(t, 0.003, 0.08) * 0.5;
    return tone(1760, t - 0.07, 'tri') * env(t - 0.07, 0.003, 0.12) * 0.5;
  }),
  sfx('power', 0.5, (t) => sweep(440, 1320, 0.35, t, 'tri') * env(t, 0.01, 0.38) * 0.45),
  sfx('crash', 0.45, (t) => (noise(31)(t) * 0.5 + sweep(180, 50, 0.3, t) * 0.4) * env(t, 0.003, 0.38)),
  sfx('finish', 1.0, (t) => {
    let s = 0;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { const st = i * 0.1; if (t >= st) s += (tone(f, t - st, 'square') * 0.18 + tone(f, t - st, 'tri') * 0.28) * env(t - st, 0.006, 0.45); });
    return s;
  }),
];

// ---------------- Music loops ----------------
// Each loop is written as a grid of notes; the last bar ends with a small lift so the loop point is less abrupt.
function bar(buf, start, dur, fn) {
  const i0 = Math.floor(start * SR), i1 = Math.min(buf.length, Math.floor((start + dur) * SR));
  for (let i = i0; i < i1; i++) buf[i] += fn((i - i0) / SR, i1 - i0 - (i - i0) ? ((i - i0) / (i1 - i0)) : 0);
}

function music({ bpm, seconds, key, prog, arp, bass, hat, lead, padVol = 0.1 }) {
  const buf = buffer(seconds);
  const beat = 60 / bpm, barLen = beat * 4;
  const bars = Math.round(seconds / barLen);
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const r = rng(bpm * 7 + key.length);
  const scale = key;
  for (let b = 0; b < bars; b++) {
    const root = prog[b % prog.length];
    const t0 = b * barLen;
    // Pad chord (slow attack, gentle level).
    [0, 4, 7].forEach((iv, k) => {
      const f = midi(root + iv);
      bar(buf, t0, barLen, (t, p) => (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t)) * Math.sin(Math.PI * Math.min(1, p)) * padVol * (k === 1 ? 0.8 : 1));
    });
    // Bass: pulse on 8ths.
    if (bass) for (let s = 0; s < 8; s++) {
      const f = midi(root - 12 + (bass[s % bass.length] || 0));
      bar(buf, t0 + s * beat / 2, beat / 2, (t) => (tone(f, t, 'tri') + 0.25 * tone(f, t, 'saw')) * env(t, 0.004, beat / 2 * 0.8) * 0.24);
    }
    // Arp: 16ths through the scale.
    if (arp) for (let s = 0; s < 16; s++) {
      const note = root + 12 + scale[(s + b * 2) % scale.length] + (s % 8 === 7 ? 12 : 0);
      const f = midi(note);
      const pan = s % 2 ? 0.16 : -0.16;
      bar(buf, t0 + s * beat / 4, beat / 4, (t) => tone(f, t, 'tri') * env(t, 0.003, beat / 4 * 0.9) * 0.13 * (1 + pan));
    }
    // Lead melody every other bar.
    if (lead) {
      const mel = lead[(b % 2) % lead.length];
      mel.forEach(([step, deg, len]) => {
        const f = midi(root + 12 + deg);
        bar(buf, t0 + step * beat / 4, len * beat / 4, (t) => (tone(f, t, 'square') * 0.5 + tone(f, t, 'sine') * 0.5) * env(t, 0.01, len * beat / 4 * 0.9) * 0.15);
      });
    }
    // Hats / clap: noise bursts.
    if (hat) for (let s = 0; s < 8; s++) {
      const hit = s === 2 || s === 6 ? 0.20 : 0.09;
      const len = s === 2 || s === 6 ? 0.09 : 0.035;
      bar(buf, t0 + s * beat / 2, len, () => (r() * 2 - 1) * env(0, 0.001, 1) * hit);
    }
  }
  return buf;
}

const MAJOR = [0, 2, 4, 7, 9];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

const MUSIC = {
  'meme-battle': music({
    bpm: 112, seconds: 17.14, key: MAJOR, prog: [48, 53, 55, 50], padVol: 0.09,
    bass: [0, 0, 7, 0, 4, 0, 7, 5], hat: true,
    arp: true,
    lead: [[[0, 4, 2], [2, 7, 2], [4, 9, 4]], [[0, 7, 2], [2, 4, 2], [4, 2, 4]]],
  }),
  'serbu-komentar': music({
    bpm: 120, seconds: 16, key: MINOR, prog: [45, 41, 43, 38], padVol: 0.11,
    bass: [0, 0, 0, 0, 0, 0, 7, 0], hat: true,
    arp: true,
    lead: [[[0, 7, 2], [2, 10, 2], [4, 12, 4]], [[0, 12, 2], [2, 10, 2], [4, 7, 4]]],
  }),
  'lari-kilat': music({
    bpm: 132, seconds: 14.55, key: MAJOR, prog: [50, 55, 57, 52], padVol: 0.07,
    bass: [0, 7, 0, 7, 0, 7, 4, 7], hat: true,
    arp: true,
    lead: [[[0, 4, 2], [2, 7, 2], [4, 9, 2], [6, 7, 2]], [[0, 9, 2], [2, 7, 2], [4, 4, 4]]],
  }),
  'arena-neon': music({
    bpm: 108, seconds: 17.78, key: MINOR, prog: [40, 36, 38, 43], padVol: 0.13,
    bass: [0, 0, 7, 0, 0, 5, 7, 0], hat: true,
    arp: true,
    lead: [[[0, 7, 4], [4, 12, 4]], [[0, 10, 2], [2, 7, 2], [4, 5, 4]]],
  }),
};

// ---------------- Write + encode ----------------
function wav(buf) {
  const data = Buffer.alloc(buf.length * 2);
  for (let i = 0; i < buf.length; i++) {
    const s = Math.max(-1, Math.min(1, buf[i]));
    data.writeInt16LE(Math.round(s * 32767), i * 2);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

function peak(buf) {
  let p = 0;
  for (const v of buf) if (Math.abs(v) > p) p = Math.abs(v);
  return p || 1;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-audio-'));
const encode = (name, buf, out) => {
  const src = path.join(tmp, name + '.wav');
  fs.writeFileSync(src, wav(buf));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-codec:a', 'libmp3lame', '-q:a', '5', out], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg gagal untuk ${out}: ${r.stderr}`);
};

for (const id of ['meme-battle', 'serbu-komentar', 'lari-kilat', 'arena-neon']) {
  const dir = path.join(ROOT, 'themes', id, 'assets');
  for (const s of SFX) {
    const p = peak(s.buf);
    const norm = s.buf.map((v) => (v / p) * 0.85);
    encode(s.name, norm, path.join(dir, 'sfx', s.name + '.mp3'));
  }
  const m = MUSIC[id];
  const mp = peak(m);
  const norm = m.map((v) => (v / mp) * 0.6);
  encode('music-' + id, norm, path.join(dir, 'music', 'lagu-' + id + '.mp3'));
  console.log(`${id}: ${SFX.length} sfx + 1 musik`);
}
fs.rmSync(tmp, { recursive: true, force: true });
