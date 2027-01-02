// AI host: mengubah komentar dan gift penonton menjadi balasan pendek berbahasa Indonesia dari endpoint
// yang kompatibel OpenAI (bawaannya DeepSeek), satu baris sekali jalan, jeda setelah tiap balasan, dan
// cadangan lokal supaya live tidak pernah sunyi saat API key belum diisi atau permintaan gagal.

import { spokenName, fill, readableChat, containsBlocked } from './voice.js';

export const MOODS = ['netral', 'senyum', 'malu', 'kaget', 'cemberut', 'sedih', 'bangga', 'mikir'];

// Jaring terakhir saat tema tidak menyediakan ai.fallback sendiri. Netral saja:
// nama host milik tema, jadi core tidak boleh menyebut nama siapa pun.
export const FALLBACK = {
  netral: [
    'Halo {ten}, makasih sudah mampir!',
    '{ten}, ada cerita seru apa hari ini?',
    'Aku dengerin kok, {ten}. Ayo ngobrol bareng!',
  ],
  senyum: ['Hihi, {ten} lucu deh. Makasih ya sudah komentar!'],
  malu: ['Eh, {ten} jangan menggoda terus dong, malu ah.'],
  kaget: ['Eh, serius {ten}? Aku sampai kaget dengar itu!'],
  cemberut: ['Hmph, {ten} itu ya, aku sedikit cemberut sekarang.'],
  sedih: ['Aduh, {ten} sedih ya? Aku temani deh, semangat ya.'],
  bangga: ['Aku bangga banget sama {ten}! Keren terus ya.'],
  gift: ['Makasih banyak {ten} untuk {chat}-nya!', 'Wah, {ten} kirim {chat}! Terima kasih ya.'],
  bigGift: ['Luar biasa, {ten} kirim {chat} banyak banget! Makasih ya!'],
};

const pick = (list, rng = Math.random) => list[Math.floor(rng() * list.length) % list.length];

// Endpoint dari setelan tema adalah masukan pengguna. Aturannya: tanpa http polos ke internet publik (turun
// diam-diam), dan tidak pernah ke alamat metadata cloud. Loopback dan LAN privat tetap diizinkan supaya
// server kompatibel OpenAI yang di-hosting sendiri (Ollama, LM Studio) tetap jalan.
function isPrivateHost(host) {
  if (host === 'localhost' || host.endsWith('.localhost') || host === '::1' || /^127\./.test(host) || host === '0.0.0.0') return true;
  // IPv6 ULA/link-local selalu memuat titik dua; tanpa syarat itu "fc2.com" ikut dianggap privat.
  if (host.includes(':') && /^(f[cd]|fe80)/.test(host)) return true;
  return /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host.endsWith('.local');
}

// Alamat yang boleh dipakai tanpa API key. Memakai pemeriksaan yang sama dengan safeBaseUrl supaya
// jalur tanpa key tidak bisa membuka alamat yang justru ditolak untuk key.
export function isLocalUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { return false; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (/^169\.254\./.test(host) || /^::ffff:/i.test(host)) return false;
  return isPrivateHost(host);
}

export function safeBaseUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return '';
  if (/^169\.254\./.test(host)) return ''; // link-local: alamat metadata cloud ada di sini
  // URL menormalkan [::ffff:169.254.169.254] jadi [::ffff:a9fe:a9fe], jadi pemeriksaan
  // IPv4 di atas tidak kena. Tidak ada alasan sah memakai bentuk IPv6-mapped di sini.
  if (/^::ffff:/i.test(host)) return '';
  if (u.protocol === 'http:' && !isPrivateHost(host)) return '';
  return (u.origin + u.pathname).replace(/\/+$/, '');
}

function parseContent(content) {
  const raw = String(content ?? '').trim();
  if (!raw) return null;
  const candidates = [raw];
  const m = raw.match(/\{[\s\S]*\}/);
  if (m && m[0] !== raw) candidates.push(m[0]);
  for (const c of candidates) {
    try {
      const obj = JSON.parse(c);
      if (obj && typeof obj === 'object') return obj;
    } catch {}
  }
  return null;
}

export function createAiHost({ config = {}, getSettings = () => ({}), fetchImpl = globalThis.fetch, now = () => Date.now(), onReply, onThinking, onStatus } = {}) {
  const cooldownDefault = 3000;
  const baseSpeechMs = config.baseSpeechMs ?? 1200;
  const msPerChar = config.msPerChar ?? 85;
  const maxContext = Math.max(0, Number(config.context ?? 4));
  let busy = false;
  let pending = null;
  let urgent = false;
  let timer = null;
  let lastError = null;
  let lastReplyAt = 0;
  let lastSource = '';
  let history = [];
  let generation = 0;

  const settings = () => getSettings() || {};
  const baseUrlNow = () => safeBaseUrl(settings().aiBaseUrl || config.baseUrl || 'https://api.deepseek.com');
  const ready = () => {
    if (!config.enabled) return false;
    if (String(settings().aiApiKey || '').trim()) return true;
    return isLocalUrl(baseUrlNow());
  };

  function baseStatus() {
    return {
      enabled: Boolean(config.enabled),
      ready: ready(),
      speaking: Boolean(timer) || busy,
      busy,
      pending: Boolean(pending),
      lastError,
      lastReplyAt,
      lastSource,
    };
  }
  const notify = () => { try { onStatus?.(baseStatus()); } catch {} };

  // Kalimat cadangan milik tema (ai.fallback) didahulukan supaya nama host sesuai persona;
  // FALLBACK di core hanya jaring terakhir.
  function localReply(ev) {
    const isGift = ev.kind === 'gift';
    const custom = config.fallback && typeof config.fallback === 'object' ? config.fallback : {};
    let mood;
    let templates;
    if (isGift) {
      const key = ev.big ? 'bigGift' : 'gift';
      templates = custom[key]?.length ? custom[key] : FALLBACK[key];
      mood = ev.big ? 'kaget' : 'senyum';
    } else {
      mood = pick(['netral', 'senyum', 'malu', 'cemberut']);
      templates = custom[mood]?.length ? custom[mood] : FALLBACK.netral;
    }
    const text = fill(pick(templates), { ten: ev.name, chat: ev.text || ev.gift || 'itu' });
    return { text, mood, source: 'local' };
  }

  function promptFor(ev) {
    if (ev.kind === 'gift') {
      const count = ev.count > 1 ? ` sebanyak ${ev.count}` : '';
      return `Penonton ${ev.name} mengirim gift ${ev.gift || 'hadiah'}${count}. Balas dengan ucapan terima kasih yang hangat dan sebut namanya.` + (ev.big ? ' Gift ini besar, gunakan mood bangga atau kaget.' : '');
    }
    return `Penonton ${ev.name} berkomentar: "${ev.text}". Balas komentar ini dengan singkat, sebut namanya.` + (ev.big ? ' Gift ini besar, gunakan mood bangga atau kaget.' : '');
  }

  function systemPrompt() {
    const persona = config.persona || 'Kamu host live yang lembut dan ramah.';
    return `${persona} Balas dalam bahasa Indonesia, maksimal 25 kata, sebut nama penonton, tanpa emoji, tanpa link, tanpa kata kasar. Balas ketat JSON {"teks":"...","mood":"..."} dengan mood salah satu dari ${MOODS.filter((m) => m !== 'mikir').join(', ')}.`;
  }

  async function askAi(ev) {
    const s = settings();
    const baseUrl = baseUrlNow();
    if (!baseUrl) throw new Error('alamat API tidak valid: wajib https, atau http hanya untuk loopback dan LAN');
    const model = String(s.aiModel || config.model || 'deepseek-chat').replace(/[^A-Za-z0-9._:\/-]/g, '').slice(0, 80) || 'deepseek-chat';
    const key = String(s.aiApiKey || '').trim();
    const controller = new AbortController();
    const ms = Number(config.timeoutMs) || 8000;
    // Abort saja tidak cukup: kalau koneksi menggantung tanpa menghormati signal,
    // busy tidak pernah dilepas dan host berhenti membalas selamanya. Jadi ada
    // batas waktu di sisi kita juga, apa pun yang dilakukan fetch.
    let watchdog;
    const deadline = new Promise((_, reject) => {
      watchdog = setTimeout(() => { controller.abort(); reject(new Error('waktu habis')); }, ms);
    });
    try {
      const messages = [
        { role: 'system', content: systemPrompt() },
        ...history,
        { role: 'user', content: promptFor(ev) },
      ];
      const res = await Promise.race([fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
        body: JSON.stringify({ model, temperature: 0.8, max_tokens: 120, response_format: { type: 'json_object' }, messages }),
        signal: controller.signal,
      }), deadline]);
      if (res && res.ok === false) throw new Error(`HTTP ${res.status || 'gagal'}`);
      const data = await Promise.race([res.json(), deadline]);
      const content = data?.choices?.[0]?.message?.content;
      const parsed = parseContent(content);
      if (!parsed) throw new Error('balasan AI bukan JSON');
      const rawText = String(parsed.teks ?? '').trim();
      // Batas 180, bukan 90 milik komentar: persona meminta 25 kata, dan 25 kata
      // bahasa Indonesia sudah lewat 100 karakter. Model yang mengabaikan batas kata
      // dipotong di batas kalimat, bukan dibuang seluruhnya.
      const clean = readableChat(rawText, config.blockWords, 180, { truncate: true });
      if (!clean || containsBlocked(rawText, config.blockWords)) throw new Error('balasan AI kosong atau tidak pantas');
      const mood = MOODS.includes(parsed.mood) && parsed.mood !== 'mikir' ? parsed.mood : 'netral';
      return { text: clean, mood, source: 'ai' };
    } finally {
      clearTimeout(watchdog);
    }
  }

  async function makeReply(ev) {
    if (ready()) {
      try {
        const reply = await askAi(ev);
        lastError = null;
        return reply;
      } catch (err) {
        lastError = String(err?.message || err);
      }
    } else if (config.enabled) {
      lastError = 'API key belum diisi';
    }
    return localReply(ev);
  }

  function remember(ev, reply) {
    if (maxContext <= 0) return;
    history.push({ role: 'user', content: promptFor(ev) });
    history.push({ role: 'assistant', content: JSON.stringify({ teks: reply.text, mood: reply.mood }) });
    while (history.length > maxContext * 2) history.splice(0, 2);
  }

  // Berapa lama sejak balasan terakhir sebelum host boleh bicara lagi.
  // Dihitung dari waktu balasan terakhir, jadi jeda tetap berlaku walau tidak ada
  // yang menunggu saat timer habis.
  let spokenUntil = 0;
  function noteSpoken(text, big) {
    const speechMs = Math.min(12000, baseSpeechMs + String(text || '').length * msPerChar);
    const cooldown = big ? 0 : Math.max(0, Number(settings().aiCooldownMs ?? cooldownDefault) || 0);
    spokenUntil = now() + speechMs + cooldown;
  }
  function waitFor() {
    return Math.max(0, spokenUntil - now());
  }

  async function run(ev) {
    const gen = generation;
    busy = true;
    notify();
    try { onThinking?.({ at: now(), name: ev.name }); } catch {}
    let reply;
    try {
      reply = await makeReply(ev);
    } catch (err) {
      lastError = String(err?.message || err);
      reply = localReply(ev);
    }
    if (gen !== generation) return;
    if (!ev.test) {
      remember(ev, reply);
      lastReplyAt = now();
      lastSource = reply.source;
    }
    busy = false;
    try {
      onReply?.({
        at: now(), name: ev.name, userText: ev.text || '', text: reply.text, mood: reply.mood,
        gift: ev.gift || '', big: Boolean(ev.big), source: reply.source, test: Boolean(ev.test),
      });
    } catch {}
    if (ev.test) { notify(); return; }
    // Jeda dihitung sejak balasan terakhir, bukan sejak menitnya timer berbunyi:
    // dulu kalau tidak ada yang menunggu saat timer habis, jedanya hilang dan
    // komentar berikutnya dibalas tanpa jeda sama sekali.
    noteSpoken(reply.text, ev.big);
    schedule(
      () => (pending?.big && urgent ? 0 : waitFor()),
      urgent && Boolean(pending),
    );
  }

  /** Timer tunggal untuk antrean. `decide` mengembalikan sisa tunggu dalam ms. */
  function schedule(decide, skip) {
    clearTimeout(timer);
    timer = null;
    notify();
    if (skip) {
      const next = pending;
      if (next) {
        pending = null;
        urgent = false;
        run(next);
        return;
      }
    }
    const pump = () => {
      timer = null;
      if (!pending) { notify(); return; }
      const left = decide();
      if (left > 0) {
        timer = setTimeout(pump, left);
        timer.unref?.();
        notify();
        return;
      }
      const next = pending;
      pending = null;
      urgent = false;
      notify();
      run(next);
    };
    const left = decide();
    if (left > 0) timer = setTimeout(pump, left);
    else return pump();
    timer.unref?.();
    notify();
  }

  function normalize(ev) {
    if (!ev || !config.enabled) return null;
    if (ev.kind === 'chat') {
      // 150 = batas komentar TikTok. Batas 90 milik baris suara terlalu pendek:
      // komentar wajar (122 karakter) dibuang sebelum AI sempat melihatnya.
      const text = readableChat(ev.text, config.blockWords, 150);
      if (!text) return null;
      return { kind: 'chat', name: spokenName(ev.user?.name), text, gift: '', count: 1, big: false, at: ev.at || now() };
    }
    if (ev.kind === 'gift') {
      const count = Math.max(1, Number(ev.count) || 1);
      return {
        kind: 'gift', name: spokenName(ev.user?.name), text: '', gift: String(ev.gift?.name || ev.label || 'hadiah').slice(0, 60),
        count, big: Boolean(ev.big || (Number(ev.total) || 0) >= Number(config.bigGiftCoins ?? 100)), at: ev.at || now(),
      };
    }
    return null;
  }

  function push(ev) {
    const item = normalize(ev);
    if (!item) return false;
    // Jeda juga menahan event baru walau tidak ada yang sedang menunggu: dulu cek ini
    // hanya (busy || timer), jadi begitu timer habis tanpa antrean, komentar berikutnya
    // dibalas seketika dan aiCooldownMs tidak berefek sama sekali.
    if (!busy && !timer && waitFor() <= 0) {
      run(item);
      return true;
    }
    // Urutan prioritas: gift besar > gift kecil > komentar.
    // Komentar tidak boleh menimpa gift apa pun yang sedang menunggu.
    const rank = (x) => (x ? (x.kind === 'gift' ? (x.big ? 3 : 2) : 1) : 0);
    if (rank(item) >= rank(pending)) pending = item;
    if (item.big) urgent = true;
    if (busy) { notify(); return true; }
    // Tidak sedang sibuk: hanya menunggu sisa jeda. Pasang timer supaya antrean tetap jalan.
    schedule(() => (pending?.big && urgent ? 0 : waitFor()), Boolean(pending?.big && urgent));
    return true;
  }

  async function test({ name, text } = {}) {
    const clean = readableChat(String(text || ''), config.blockWords) || String(text || '').slice(0, 90).trim() || 'halo';
    const ev = { kind: 'chat', name: spokenName(name || 'Penguji'), text: clean, gift: '', count: 1, big: false, at: now(), test: true };
    try { onThinking?.({ at: now(), name: ev.name }); } catch {}
    const reply = await makeReply(ev);
    try {
      onReply?.({
        at: now(), name: ev.name, userText: ev.text, text: reply.text, mood: reply.mood,
        gift: '', big: false, source: reply.source, test: true,
      });
    } catch {}
    notify();
    return reply;
  }

  function clear() {
    generation++;
    if (timer) clearTimeout(timer);
    timer = null;
    pending = null;
    urgent = false;
    busy = false;
    history = [];
    lastError = null;
    lastSource = '';
    notify();
  }

  return { push, test, status: baseStatus, clear };
}
