import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createTTS } from '../src/core/tts.js';

const tmpDir = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `tlk-tts-${name}-`));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Fake speech service: waits until released, to hold a line "in progress"
function fakeSynth() {
  const pending = [];
  const synthesize = (text) => new Promise((resolve) => pending.push(() => resolve(Buffer.from(text))));
  return { synthesize, release: () => pending.shift()?.(), get waiting() { return pending.length; } };
}

test('tts: minor lines still play when only background pre-synthesis is running', async () => {
  const fake = fakeSynth();
  const ready = [];
  const tts = createTTS({ dir: tmpDir('out'), cacheDir: tmpDir('cache'), synthesize: fake.synthesize, onReady: (r) => ready.push(r.text) });
  tts.warm(['câu đọc sẵn 1', 'câu đọc sẵn 2']);
  assert.equal(fake.waiting, 1); // pre-synthesizing line 1
  assert.equal(tts.say('Chào An!', { low: true }), true);
  fake.release(); // pre-synthesized line done: the main queue is processed before the warm-up queue
  await wait(400);
  fake.release();
  await wait(50);
  assert.deepEqual(ready, ['Chào An!']);
});

test('tts: a priority line evicts a queued minor line when the queue is full', async () => {
  const fake = fakeSynth();
  const ready = [];
  const tts = createTTS({ dir: tmpDir('out'), cacheDir: tmpDir('cache'), synthesize: fake.synthesize, maxQueue: 2, onReady: (r) => ready.push(r.text) });
  assert.equal(tts.say('Baris satu sedang diproses', { priority: true }), true);
  assert.equal(tts.say('Komentar A', { low: false }), true);
  assert.equal(tts.say('Komentar B', { low: false }), true);
  assert.equal(tts.say('Hadiah masuk!', { priority: true }), true, 'priority line still accepted when full');
  // release the in-progress line, the dropped queue still holds two lines
  fake.release();
  await wait(400);
  fake.release();
  await wait(400);
  fake.release();
  await wait(50);
  assert.deepEqual(ready, ['Baris satu sedang diproses', 'Hadiah masuk!', 'Komentar A']);
});

test('tts: minor lines are dropped while a real line is playing', async () => {
  const fake = fakeSynth();
  const tts = createTTS({ dir: tmpDir('out'), synthesize: fake.synthesize });
  assert.equal(tts.say('Cảm ơn An đã tặng hoa hồng', { priority: true }), true);
  assert.equal(tts.say('Chào Bình!', { low: true }), false);
  fake.release();
});

test('tts: only Indonesian voices are allowed', async () => {
  const { VOICES } = await import('../src/core/tts.js');
  assert.ok(VOICES.length >= 1);
  assert.ok(VOICES.every((v) => v.startsWith('id-ID-')), `voices: ${VOICES.join(', ')}`);
  assert.ok(VOICES.includes('id-ID-GadisNeural'));
  assert.ok(VOICES.includes('id-ID-ArdiNeural'));
});

test('tts: prosody is forwarded to synthesis and part of the cache key', async () => {
  const calls = [];
  const synthesize = async (text, voice, ms, prosody) => { calls.push({ text, voice, prosody }); return Buffer.from('mp3'); };
  const tts = createTTS({ dir: tmpDir('prosody-out'), cacheDir: tmpDir('prosody-cache'), synthesize });
  const p1 = { pitch: '+18%', rate: 0.96 };
  assert.equal(tts.say('Halo semua', { priority: true, cache: true, prosody: p1 }), true);
  await wait(400);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].prosody, p1);
  assert.equal(tts.say('Halo semua', { priority: true, cache: true, prosody: p1 }), true); // cached: no new synthesis
  await wait(400);
  assert.equal(calls.length, 1);
  assert.equal(tts.say('Halo semua', { priority: true, cache: true, prosody: { pitch: '+8%', rate: 1 } }), true);
  await wait(400);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].prosody, { pitch: '+8%', rate: 1 });
});

test('tts: long sentences split into at most 3 phrases with a short natural pause and last-phrase contour', async () => {
  const { splitPhrases } = await import('../src/core/tts.js');
  assert.deepEqual(splitPhrases('Halo semua'), ['Halo semua']);
  const parts = splitPhrases('Ronde satu dimulai! Baca situasinya baik-baik. Lalu ketik nomor favoritmu. Ayo semangat!');
  assert.ok(parts.length >= 2 && parts.length <= 3, `parts: ${parts.length}`);
  assert.ok(parts.join(' ').includes('nomor favoritmu'));
  const calls = [];
  const synthesize = async (text, voice, ms, prosody) => { calls.push({ text, prosody }); return Buffer.from(text); };
  const tts = createTTS({ dir: tmpDir('phrase-out'), cacheDir: tmpDir('phrase-cache'), synthesize });
  tts.say('Ronde satu dimulai! Baca situasinya baik-baik. Lalu ketik nomor favoritmu. Ayo semangat!', { priority: true, prosody: { pitch: '+3%', rate: 0.98 } });
  await wait(600);
  assert.ok(calls.length >= 2 && calls.length <= 3);
  assert.ok(calls[calls.length - 1].prosody.pitch !== calls[0].prosody.pitch || calls[calls.length - 1].prosody.rate < calls[0].prosody.rate, 'last phrase has a different contour');
});

test('tts: saat layanan mati, teks dikirim ke TTS perangkat sebagai cadangan', async () => {
  // edge-tts memakai layanan tidak resmi yang pernah mati total (Desember 2025).
  // Dulu di Android/Linux/Mac hasilnya sunyi total: fallback "local" hanya untuk Windows.
  // Sekarang tema yang mengizinkan cadangan tetap bersuara lewat TTS bawaan perangkat.
  const dir = path.join(os.tmpdir(), `kit-tts-cadangan-${process.pid}-${Date.now()}`);
  const log = [];
  const tts = createTTS({
    dir,
    cacheDir: null,
    onReady: (r) => log.push(['audio', r.text]),
    onError: (m) => log.push(['error', m]),
    onFallback: (r) => log.push(['cadangan', r.text, r.meta?.about || '']),
    synthesize: async () => { throw new Error('NoAudioReceived'); },
  });
  tts.say('Halo semuanya', { fallback: 'local', meta: { about: 'chat' } });
  await new Promise((r) => setTimeout(r, 6000));
  fs.rmSync(dir, { recursive: true, force: true });
  const cadangan = log.filter((l) => l[0] === 'cadangan');
  assert.equal(cadangan.length, 1, 'cadangan harus dikirim sekali');
  assert.equal(cadangan[0][1], 'Halo semuanya', 'teksnya ikut');
  assert.equal(cadangan[0][2], 'chat', 'konteksnya ikut supaya overlay tahu jenis suaranya');
});

test('tts: tanpa izin cadangan, layanan mati tidak mengirim apa pun', async () => {
  const dir = path.join(os.tmpdir(), `kit-tts-tanpa-${process.pid}-${Date.now()}`);
  const log = [];
  const tts = createTTS({
    dir,
    cacheDir: null,
    onReady: (r) => log.push(['audio', r.text]),
    onFallback: (r) => log.push(['cadangan', r.text]),
    synthesize: async () => { throw new Error('NoAudioReceived'); },
  });
  tts.say('Halo semuanya', { meta: { about: 'chat' } });
  await new Promise((r) => setTimeout(r, 6000));
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(log.filter((l) => l[0] === 'cadangan').length, 0, 'tema tanpa fallback tetap sunyi, tidak dipaksa');
});
