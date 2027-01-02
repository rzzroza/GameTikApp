// Teks ke suara bahasa Indonesia (bahasa tema: hanya id-ID) lewat layanan baca-keras Microsoft Edge (msedge-tts, gratis, butuh internet).
// Layanan ini tidak resmi dan sering bermasalah: coba beberapa kali; kalau tema menyetel voice.fallback = "local", kegagalan total
// jatuh ke suara bahasa Indonesia bawaan Windows (terdengar robot, tapi tetap jalan tanpa internet).
// Antrean dibatasi; baris penting (priority) melompat ke depan, baris kecil (low) dibuang saat antrean menumpuk.
// Baris berulang (bacaan undian...) di-cache di cacheDir: putaran berikutnya langsung diputar tanpa menunggu layanan. warm() menyintesis lebih awal di latar belakang.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const VOICES = ['id-ID-GadisNeural', 'id-ID-ArdiNeural'];
// MP3 senyap 0,22 detik (24 kHz mono) yang dipakai sebagai jeda alami antar frasa TTS.
// Dibuat sekali dengan ffmpeg; disimpan inline supaya pemutaran tidak butuh berkas atau dependensi tambahan.
const SILENCE = Buffer.from([
  '//OEwAAAAAAAAAAAAEluZm8AAAAPAAAADAAAB4AALCwsLCwsLCxAQEBAQEBAQFNTU1NTU1NTZmZmZmZmZmZmeXl5eXl5eXmMjIyMjIyMjKCgoKCgoKCgoLOzs7Ozs7OzxsbGxsbGxsbZ2dnZ2dnZ2dns7Ozs7Ozs7P//////////AAAAAExhdmM2Mi4xMQAAAAAAAAAAAAAAACQEIAAAAAAAAAeAvSIDBwAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAA//NkxAAAAANIAAAAAExBTUVVVVVMQU1FMy4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1F',
  'My4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1FMy4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
  'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1FMy4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
  'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1FMy4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
  'VVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1FMy4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1F',
  'My4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1FMy4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
  'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1FMy4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
  'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1FMy4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
  'VVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVMQU1FMy4xMDEgKGJldGEgMylVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NkxHwAAANIAAAAAFVVVVVVVVVVVVVV',
  'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
].join(''), 'base64');

const escXml = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const psQuote = (s) => `'${String(s).replace(/'/g, "''")}'`;
const PWSH = process.env.KIT_PWSH || 'pwsh';

/** Pecah satu baris menjadi frasa pendek yang diucapkan (maksimal 3) di batas kalimat dan klausa supaya TTS bernapas secara alami. */
export function splitPhrases(text, max = 3) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  let parts = clean.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
  if (parts.length <= 1 && clean.length > 46) {
    const clauses = clean.split(/(?<=[,;:])\s+/).map((x) => x.trim()).filter(Boolean);
    if (clauses.length > 1) parts = clauses;
  }
  if (parts.length <= 1) return [clean];
  while (parts.length > max) {
    let best = 0, bestLen = Infinity;
    for (let i = 0; i < parts.length - 1; i++) {
      const len = parts[i].length + parts[i + 1].length;
      if (len < bestLen) { bestLen = len; best = i; }
    }
    parts.splice(best, 2, `${parts[best]} ${parts[best + 1]}`);
  }
  return parts;
}

/** Kontur kecil per frasa: frasa pertama sedikit diangkat, frasa terakhir lebih lembut dan sedikit lebih lambat. */
export function phraseProsody(prosody = {}, i = 0, n = 1) {
  if (n <= 1) return prosody;
  const out = { ...prosody };
  const last = i === n - 1;
  if (/^[+-]?\d+%$/.test(String(prosody.pitch || ''))) {
    const p = parseInt(prosody.pitch, 10) + (last ? -2 : i === 0 ? 1 : 0);
    out.pitch = `${p >= 0 ? '+' : ''}${p}%`;
  }
  if (prosody.rate != null) out.rate = Number((Number(prosody.rate) + (last ? -0.03 : 0.01)).toFixed(3));
  return out;
}

export function createTTS({ dir, cacheDir, onReady, onError, onFallback, maxQueue = 12, keepFiles = 40, synthesize }) {
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) { try { fs.unlinkSync(path.join(dir, f)); } catch {} }
  if (cacheDir) {
    fs.mkdirSync(cacheDir, { recursive: true });
    // Folder cache tidak pernah dipangkas: tema dengan undian menulis kunci baru untuk setiap
    // nama penonton, sehingga ribuan berkas mp3 kecil menumpuk dan menghabiskan penyimpanan.
    try {
      const lama = fs.readdirSync(cacheDir).sort();
      for (const f of lama.slice(0, Math.max(0, lama.length - 2000))) fs.unlinkSync(path.join(cacheDir, f));
    } catch { /* pemangkasan gagal bukan alasan menolak suara */ }
  }

  const queue = [];
  const warmQ = []; // baris yang disintesis lebih awal, hanya diproses saat antrean kosong
  let busy = false;
  let speaking = false; // sedang mengerjakan baris sungguhan (sintesis awal di latar belakang tidak dihitung)
  let seq = 0;
  const cacheFile = (text, voice, prosody) => cacheDir && path.join(cacheDir, crypto.createHash('sha1').update(`${voice}|${text}${prosody?.pitch ? '|' + prosody.pitch : ''}${prosody?.rate != null ? '|' + prosody.rate : ''}${prosody?.style ? '|' + prosody.style : ''}`).digest('hex').slice(0, 20) + '.mp3');
  const pickVoice = (v) => (VOICES.includes(v) ? v : VOICES[0]);
  function publish(audio, ext, text, meta) {
    const file = `tts-${Date.now()}-${++seq}.${ext}`;
    // Tulis dan siarkan dipisah: kegagalan menulis (disk penuh, folder read-only) atau kegagalan
    // siaran tidak boleh membuat `busy` tertinggal true dan membekukan seluruh antrean suara.
    try {
      fs.writeFileSync(path.join(dir, file), audio);
      onReady?.({ file, text, ...meta });
    } catch (err) {
      onError?.(`Suara gagal diputar: ${err?.message || err}`);
      return;
    }
    try {
      const old = fs.readdirSync(dir).sort();
      while (old.length > keepFiles) { try { fs.unlinkSync(path.join(dir, old.shift())); } catch {} }
    } catch { /* pemangkasan berkas lama bukan alasan menghentikan suara */ }
  }

  function say(text, opts = {}) {
    const t = String(text || '').trim().slice(0, 400);
    if (!t) return false;
    const cf = opts.cache && cacheFile(t, pickVoice(opts.voice), opts.prosody);
    if (cf && fs.existsSync(cf)) { publish(fs.readFileSync(cf), 'mp3', t, opts.meta); return true; } // sudah disintesis lebih awal: putar sekarang
    if (opts.low && (speaking || queue.length)) return false; // baris kecil (sapaan, bacaan komentar) tidak memotong saat ada baris menunggu; sintesis awal di latar belakang tidak dihitung
    if (queue.length >= maxQueue) {
      // Baris prioritas (gift, hasil ronde) tetap harus lolos saat live ramai: buang baris kecil terbaru saja.
      const minor = opts.priority ? queue.map((q, i) => (q.opts.priority ? -1 : i)).filter((i) => i >= 0).pop() : -1;
      if (minor < 0) { onError?.('Antrean suara penuh, satu baris dilewati'); return false; }
      queue.splice(minor, 1);
    }
    if (opts.priority) { const i = queue.findIndex((q) => !q.opts.priority); queue.splice(i < 0 ? queue.length : i, 0, { text: t, opts }); }
    else queue.push({ text: t, opts });
    pump();
    return true;
  }

  async function synth(text, voice, timeoutMs, prosody = {}) {
    // msedge-tts butuh sekitar 4 detik untuk dimuat. Memuatnya di level modul menunda seluruh server,
    // termasuk /api/health, bahkan saat suara dimatikan dan tidak ada baris yang pernah diucapkan.
    const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const options = {};
      if (prosody.pitch) options.pitch = String(prosody.pitch);
      if (prosody.rate != null) options.rate = prosody.rate;
      const { audioStream } = tts.toStream(escXml(text), options);
      const chunks = [];
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('waktu habis')), timeoutMs);
        audioStream.on('data', (c) => chunks.push(c));
        audioStream.on('end', () => { clearTimeout(timer); resolve(); });
        audioStream.on('error', (e) => { clearTimeout(timer); reject(e); });
      });
      if (!chunks.length) throw new Error('tidak ada audio yang diterima');
      return Buffer.concat(chunks);
    } finally { try { tts.close(); } catch {} }
  }

  // Suara bahasa Indonesia bawaan Windows (System.Speech), hasilnya ditulis ke berkas WAV
  async function localSynth(text) {
    const { execFile } = await import('node:child_process');
    return new Promise((resolve, reject) => {
      const base = path.join(os.tmpdir(), `kit-tts-${process.pid}-${++seq}`);
      fs.writeFileSync(`${base}.txt`, text, 'utf8');
      const ps = [
        'Add-Type -AssemblyName System.Speech',
        '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
        "$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq 'id-ID' } | Select-Object -First 1",
        'if (-not $v) { exit 3 }',
        '$s.SelectVoice($v.VoiceInfo.Name)',
        '$s.Rate = -1',
        `$s.SetOutputToWaveFile(${psQuote(`${base}.wav`)})`,
        `$s.Speak([IO.File]::ReadAllText(${psQuote(`${base}.txt`)}, [Text.Encoding]::UTF8))`,
        '$s.Dispose()',
      ].join('; ');
      // PowerShell 7 (pwsh) juga melihat suara OneCore seperti Microsoft An; Windows PowerShell 5 hanya melihat suara SAPI lama
      execFile(PWSH, ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 20000, windowsHide: true }, (err) => {
        try { fs.unlinkSync(`${base}.txt`); } catch {}
        if (err) return reject(err.code === 3 ? new Error('perangkat tidak memiliki suara bahasa Indonesia') : err);
        try { const buf = fs.readFileSync(`${base}.wav`); fs.unlinkSync(`${base}.wav`); resolve(buf); } catch (e) { reject(e); }
      });
    });
  }

  // Layanan ini sesekali memblokir permintaan beruntun: sampai 3 percobaan dengan jeda yang makin panjang
  async function pump() {
    if (busy || (!queue.length && !warmQ.length)) return;
    busy = true;
    const { text, opts } = queue.length ? queue.shift() : warmQ.shift();
    speaking = !opts.warm;
    let warmJeda = false;
    try {
      warmJeda = await synthLine(text, opts);
    } finally {
      // Apa pun yang terjadi di atas (galat tak terduga, atau kode yang melempar sebelum
      // jadwal berikutnya dipasang), antrean tetap hidup.
      busy = false;
      speaking = false;
      setTimeout(pump, warmJeda ? 1200 : 300);
    }
  }

  /** Menyintesis satu baris dan menyiarkannya. Mengembalikan true bila pemanggil harus beri jeda panjang. */
  async function synthLine(text, opts) {
    const voice = pickVoice(opts.voice);
    const prosody = opts.prosody || {};
    let audio = null, ext = 'mp3', lastErr = null;

    // Mesin suara: baris boleh menunjuk mesinnya sendiri (suara AI), lalu jatuh ke
    // mesin bawaan (Edge TTS) kalau kuncinya salah, kuota habis, atau jaringan putus.
    const bawaan = synthesize || synth;
    const runners = [];
    if (typeof opts.run === 'function') runners.push(opts.run);
    if (!runners.includes(bawaan)) runners.push(bawaan);
    // Satu baris mendapat anggaran 20 detik bersama untuk semua frasa dan percobaan ulang, supaya layanan yang bermasalah tidak menahan suara sampai berjam-jam.
    const deadline = Date.now() + 20000;
    // repeatOnFail: satu mesin suara saja. Mengulang sekali lebih baik daripada berganti
    // timbre di tengah live, dan baris yang tetap gagal dilewati tanpa memakai suara perangkat.
    const percobaan = opts.repeatOnFail ? 2 : 1;
    const tries = opts.repeatOnFail ? 1 : 3;
    const once = async (t, pr) => {
      let err = null;
      for (const run of runners) {
        for (let tryNo = 0; tryNo < tries; tryNo++) {
          const left = deadline - Date.now();
          if (left <= 0) { lastErr = new Error('waktu habis'); return null; }
          if (tryNo) { await new Promise((r) => setTimeout(r, Math.min(800 * tryNo, Math.max(0, deadline - Date.now())))); if (Date.now() >= deadline) { lastErr = new Error('waktu habis'); return null; } }
          try { return await run(t, voice, Math.min(12000, Math.max(1, deadline - Date.now())), pr); } catch (e) { err = e; }
        }
        // Mesin pertama gagal tiga kali: coba mesin berikutnya dengan sisa waktunya.
        // Ini yang membuat live tidak sunyi saat kuota suara AI habis.
        lastErr = err;
      }
      return null;
    };
    const sekali = async (t, pr) => {
      for (let i = 0; i < percobaan; i++) { const hasil = await once(t, pr); if (hasil) return hasil; }
      return null;
    };
    const phrases = splitPhrases(text);
    if (phrases.length > 1) {
      const chunks = [];
      let ok = true;
      for (let i = 0; i < phrases.length && ok; i++) {
        const b = await sekali(phrases[i], phraseProsody(prosody, i, phrases.length));
        if (!b) { ok = false; break; }
        if (i) chunks.push(SILENCE);
        chunks.push(b);
      }
      if (ok) audio = Buffer.concat(chunks);
    } else audio = await sekali(text, prosody);
    // repeatOnFail berarti satu timbre saja: suara perangkat Windows tidak boleh menggantikannya.
    if (!audio && !opts.repeatOnFail && opts.fallback === 'local' && process.platform === 'win32') {
      try { audio = await localSynth(text); ext = 'wav'; } catch (err) { lastErr = err; }
    }
    if (audio && opts.cache && ext === 'mp3') { try { fs.writeFileSync(cacheFile(text, voice, prosody), audio); } catch {} }
    if (audio && !opts.warm) publish(audio, ext, text, opts.meta);
    else if (!audio && !opts.warm) {
      // Layanan TTS bisa mati sewaktu-waktu (edge-tts memakai layanan tidak resmi).
      // Kalau tema mengizinkan cadangan, minta overlay bersuara dengan TTS perangkat:
      // tanpa akun, tanpa unduhan, dan tetap terdengar walau internet bermasalah.
      const siapCadangan = !opts.repeatOnFail && Boolean(opts.fallback) && Boolean(onFallback);
      onError?.(siapCadangan
        ? `Suara utama gagal (${lastErr?.message || lastErr}), memakai suara bawaan perangkat`
        : `Suara gagal: ${lastErr?.message || lastErr}`);
      if (siapCadangan) onFallback({ text, voice, prosody, meta: opts.meta });
    }
    return Boolean(opts.warm && !queue.length);
  }

  /** Sintesis baris lebih awal (yang belum di-cache) di latar belakang supaya saat dibutuhkan langsung diputar. */
  function warm(texts, voice, prosody, repeatOnFail = false) {
    if (!cacheDir) return 0;
    const v = pickVoice(voice);
    let n = 0;
    for (const raw of texts) {
      const t = String(raw || '').trim().slice(0, 400);
      if (!t || fs.existsSync(cacheFile(t, v, prosody)) || warmQ.some((w) => w.text === t)) continue;
      warmQ.push({ text: t, opts: { voice: v, cache: true, warm: true, prosody, repeatOnFail } });
      n++;
    }
    pump();
    return n;
  }

  return { say, warm, get pending() { return queue.length; } };
}
