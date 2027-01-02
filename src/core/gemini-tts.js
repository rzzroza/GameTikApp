// Suara AI untuk host live: Gemini TTS (gemini-3.8-flash-tts), bahasa Indonesia.
//
// Kenapa berkas terpisah: tts.js mengurus antrean, cache, dan waktu tunggu, dan tidak
// perlu tahu mesin suara mana yang dipakai. Di sini hanya satu tugas: teks -> audio.
//
// Kenapa Gemini: ini satu-satunya mesin yang memberi kendali gaya lewat `speech_metadata.style`
// (misalnya "cheerful anime girl, bright and lively") dan mendukung bahasa Indonesia.
// `voices` di theme.json memilih nama suara bawaan; gaya per mood datang dari `aiStyles`.

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
// Nama suara bawaan Gemini. Kalau tema memakai nama lain, yang tidak dikenal diganti ini.
const FALLBACK_VOICE = 'Kore';

/** Pisahkan markah gaya dari teks: "[gaya: ceria]" -> { text, style }. */
export function splitStyle(text) {
  const m = String(text || '').match(/^\s*\[gaya:\s*([^\]]+)\]\s*/i);
  if (!m) return { text: String(text || ''), style: '' };
  return { text: String(text).slice(m[0].length), style: m[1].trim().slice(0, 200) };
}

/**
 * Buat fungsi sintesis Gemini. Mengembalikan null kalau kunci tidak ada,
 * sehingga pemanggil bisa jatuh ke mesin lain tanpa menangani galat.
 *
 * fetchImpl bisa diganti saat uji supaya tidak menyentuh jaringan.
 */
export function createGeminiTTS({ apiKey, model = 'gemini-3.8-flash-tts', fetchImpl } = {}) {
  const key = String(apiKey || '').trim();
  if (!key) return null;
  const doFetch = fetchImpl || fetch;

  return async function geminiSynthesize(text, voice, timeoutMs, prosody = {}) {
    const { text: bersih, style: gayaDariTeks } = splitStyle(text);
    const bersih2 = String(bersih).trim();
    if (!bersih2) throw new Error('teks kosong');
    const pilihan = String(voice || '').trim() || FALLBACK_VOICE;
    // Gaya mood dari tema menang; rata-rata kecepatan bicara tetap dihormati.
    const style = [gayaDariTeks || prosody?.style || '', prosody?.rate && Number(prosody.rate) < 0.95 ? 'speaking a little slower' : '']
      .filter(Boolean).join(', ').slice(0, 240);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(1000, Number(timeoutMs) || 12000));
    try {
      const res = await doFetch(`${ENDPOINT}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [{ text: bersih2, ...(style ? { speech_metadata: { style } } : {}) }],
          }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            // MP3 supaya bisa langsung diputar overlay seperti berkas Edge TTS.
            responseFormat: { audio: { mimeType: 'AUDIO_MP3' } },
            speechConfig: { voiceConfig: { voice: pilihan } },
          },
        }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        // Kunci salah dan kuota habis harus bisa dibedakan di panel: keduanya
        // diperlakukan sama oleh pengguna (ganti cadangan), tapi pesannya berbeda.
        if (res.status === 429) throw new Error('kuota suara AI habis');
        if (res.status === 400 || res.status === 401 || res.status === 403) throw new Error(`kunci suara AI ditolak (HTTP ${res.status})`);
        throw new Error(`suara AI gagal (HTTP ${res.status})${detail ? `: ${detail.slice(0, 120)}` : ''}`);
      }
      const data = await res.json();
      const b64 = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!b64) throw new Error('suara AI tidak mengirim audio');
      const audio = Buffer.from(b64, 'base64');
      if (!audio.length) throw new Error('suara AI mengirim audio kosong');
      return audio;
    } finally { clearTimeout(timer); }
  };
}
