// Suara AI (Gemini TTS) dan cadangannya. Yang diuji perilakunya, bukan bentuk permintaannya:
// mesin AI dipakai kalau kunci ada, kunci salah atau kuota habis berujung ke mesin bawaan,
// dan gaya mood sampai ke mesin AI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGeminiTTS, splitStyle } from '../src/core/gemini-tts.js';
import { createTTS } from '../src/core/tts.js';

const tmpDir = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `ai-tts-${name}-`));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Audio WAV kecil yang sah, dibungkus base64 seperti jawaban Gemini.
const AUDIO = Buffer.from('RIFF....WAVEfmt data');

function fakeGemini(status = 200, { body } = {}) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body), headers: opts.headers });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body || { candidates: [{ content: { parts: [{ inlineData: { data: AUDIO.toString('base64') } }] } }] },
      text: async () => 'kuota habis',
    };
  };
  return { fetchImpl, calls };
}

test('suara AI: tanpa API key mesin tidak dibuat, jadi tema tetap memakai Edge TTS', () => {
  assert.equal(createGeminiTTS({ apiKey: '' }), null);
  assert.equal(createGeminiTTS({}), null);
  assert.equal(createGeminiTTS({ apiKey: '   ' }), null, 'spasi saja dianggap kosong');
});

test('suara AI: markah gaya dipisah dari teks, dan tidak ikut dibacakan', () => {
  assert.deepEqual(splitStyle('[gaya: ceria] Halo semua'), { text: 'Halo semua', style: 'ceria' });
  assert.deepEqual(splitStyle('Halo semua'), { text: 'Halo semua', style: '' });
  assert.deepEqual(splitStyle('[GAYA:  pelan ]  Hai'), { text: 'Hai', style: 'pelan' });
});

test('suara AI: permintaan memakai kunci di header, bukan di URL, dan gaya mood ikut', async () => {
  const { fetchImpl, calls } = fakeGemini();
  const synth = createGeminiTTS({ apiKey: 'rahasia-123', fetchImpl });
  const audio = await synth('Halo semua', 'Leda', 5000, { style: 'bright and giggly' });
  assert.ok(Buffer.isBuffer(audio) && audio.length > 0, 'audio dikembalikan');
  assert.equal(calls.length, 1);
  // Kunci tidak boleh muncul di URL: URL masuk log server dan riwayat proxy.
  assert.doesNotMatch(calls[0].url, /rahasia-123/);
  assert.equal(calls[0].headers['x-goog-api-key'], 'rahasia-123');
  const part = calls[0].body.contents[0].parts[0];
  assert.equal(part.text, 'Halo semua', 'teks dibacakan apa adanya');
  assert.equal(part.speech_metadata.style, 'bright and giggly', 'gaya mood sampai ke mesin');
  assert.deepEqual(calls[0].body.generationConfig.speechConfig.voiceConfig, { voice: 'Leda' });
});

test('suara AI: mood tidak menimpa markah gaya yang ditulis di teks', async () => {
  const { fetchImpl, calls } = fakeGemini();
  const synth = createGeminiTTS({ apiKey: 'k', fetchImpl });
  await synth('[gaya: sangat pelan] Halo', 'Kore', 5000, { style: 'ceria' });
  assert.equal(calls[0].body.contents[0].parts[0].speech_metadata.style, 'sangat pelan');
});

test('suara AI: kuota habis dan kunci ditolak memberi pesan berbeda', async () => {
  const habis = createGeminiTTS({ apiKey: 'k', fetchImpl: fakeGemini(429).fetchImpl });
  await assert.rejects(() => habis('Halo', 'Kore', 5000), /kuota suara AI habis/);
  const ditolak = createGeminiTTS({ apiKey: 'k', fetchImpl: fakeGemini(403).fetchImpl });
  await assert.rejects(() => ditolak('Halo', 'Kore', 5000), /kunci suara AI ditolak/);
});

test('suara AI: jawaban tanpa audio dianggap gagal, bukan audio kosong yang diputar', async () => {
  const kosong = fakeGemini(200, { body: { candidates: [{ content: { parts: [] } }] } });
  const synth = createGeminiTTS({ apiKey: 'k', fetchImpl: kosong.fetchImpl });
  await assert.rejects(() => synth('Halo', 'Kore', 5000), /tidak mengirim audio/);
});

test('suara AI: saat mesin AI gagal, baris yang sama tetap diucapkan mesin bawaan', async () => {
  const dir = tmpDir('cadangan');
  const urutan = [];
  const tts = createTTS({
    dir,
    cacheDir: null,
    onReady: (r) => urutan.push(['audio', r.text]),
    synthesize: async () => { urutan.push(['edge']); return Buffer.from('mp3'); },
  });
  const aiGagal = async () => { urutan.push(['ai']); throw new Error('kuota suara AI habis'); };
  tts.say('Halo semua', { run: aiGagal });
  // Mesin AI dicoba tiga kali, lalu mesin bawaan. Total tiga percobaan per mesin.
  await wait(3000);
  fs.rmSync(dir, { recursive: true, force: true });
  const ai = urutan.filter((u) => u[0] === 'ai').length;
  const edge = urutan.filter((u) => u[0] === 'edge').length;
  assert.equal(ai, 3, 'mesin AI dicoba ulang tiga kali sebelum menyerah');
  assert.equal(edge, 1, 'mesin bawaan menggantikan, jadi live tidak sunyi');
  assert.deepEqual(urutan.filter((u) => u[0] === 'audio').map((u) => u[1]), ['Halo semua'], 'baris diucapkan sekali');
});

test('suara AI: kalau mesin AI berhasil, mesin bawaan tidak dipanggil sama sekali', async () => {
  const dir = tmpDir('utama');
  let edge = 0;
  const tts = createTTS({
    dir,
    cacheDir: null,
    synthesize: async () => { edge++; return Buffer.from('mp3'); },
  });
  let ai = 0;
  tts.say('Halo semua', { run: async () => { ai++; return Buffer.from('wav'); } });
  await wait(800);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(ai, 1);
  assert.equal(edge, 0, 'mesin bawaan tidak boleh dipanggil saat suara AI berhasil');
});
