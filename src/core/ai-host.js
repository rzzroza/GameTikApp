// AI host: turns viewer chat and gifts into short Indonesian replies from an OpenAI-compatible
// endpoint (DeepSeek by default), with one line at a time, a cooldown after each reply, and a
// local fallback so the live never goes silent when the API key is missing or the request fails.

import { spokenName, fill, readableChat, containsBlocked } from './voice.js';

export const MOODS = ['netral', 'senyum', 'malu', 'kaget', 'cemberut', 'sedih', 'bangga', 'mikir'];

export const FALLBACK = {
  netral: [
    'Halo {ten}, makasih sudah mampir ke kelas Niszaaa!',
    '{ten}, ada cerita seru apa hari ini?',
    'Niszaaa dengerin kok, {ten}. Ayo ngobrol bareng!',
  ],
  senyum: [
    'Wah, {ten} bilang {chat}. Niszaaa senang banget dengarnya!',
    'Hihi, {ten} lucu deh. Makasih ya sudah komentar!',
    '{ten}, komentarmu bikin suasana kelas jadi hangat!',
  ],
  malu: [
    'Eh, {ten} jangan menggoda Niszaaa terus dong, malu ah.',
    'Hihihi, {ten} ini bikin Niszaaa deg-degan saja.',
  ],
  kaget: [
    'Eh, serius {ten}? Niszaaa sampai kaget dengar itu!',
    'Wah, {ten} tiba-tiba bilang begitu, Niszaaa kaget!',
  ],
  cemberut: [
    'Hmph, {ten} itu ya, Niszaaa sedikit cemberut sekarang.',
    '{ten}, jangan jail ah, Niszaaa lagi mode jutek nih.',
  ],
  sedih: [
    'Aduh, {ten} sedih ya? Niszaaa temani deh, semangat ya.',
    'Niszaaa ikut sedih dengar cerita {ten}, peluk jauh ya.',
  ],
  bangga: [
    'Niszaaa bangga banget sama {ten}! Keren terus ya.',
    'Wih, {ten} hebat! Niszaaa ikut bangga deh.',
  ],
  mikir: [
    'Hmm, Niszaaa mikir dulu ya soal {ten} bilang {chat}.',
    'Sebentar, {ten}, Niszaaa coba pikirkan sebentar.',
  ],
  gift: [
    'Makasih banyak {ten} untuk {chat}-nya, Niszaaa senang sekali!',
    'Wah, {ten} kirim {chat}! Terima kasih ya, manis banget.',
  ],
  bigGift: [
    'Luar biasa, {ten} kirim {chat} banyak banget! Niszaaa sampai kaget, makasih ya!',
    'Wih, {ten} baik banget, {chat}-nya besar! Niszaaa bangga dan senang sekali!',
  ],
};

const pick = (list, rng = Math.random) => list[Math.floor(rng() * list.length) % list.length];

// Endpoint from theme settings is user input. Rules: no plain http to the public internet (silent
// downgrade), and never the cloud metadata address. Loopback and private LAN stay allowed so a
// self-hosted OpenAI-compatible server (Ollama, LM Studio) keeps working.
export function safeBaseUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return '';
  const isLoopback = host === 'localhost' || host.endsWith('.localhost') || host === '::1' || /^127\./.test(host) || host === '0.0.0.0';
  const isPrivate = /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    || host.endsWith('.local') || /^f[cd]/.test(host) || /^fe80/.test(host);
  if (/^169\.254\./.test(host)) return ''; // link-local: cloud metadata lives here
  if (u.protocol === 'http:' && !isLoopback && !isPrivate) return '';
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
  const ready = () => Boolean(config.enabled) && Boolean(String(settings().aiApiKey || '').trim());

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

  function localReply(ev, moodHint) {
    const isGift = ev.kind === 'gift';
    let mood;
    let templates;
    if (isGift) {
      templates = ev.big ? FALLBACK.bigGift : FALLBACK.gift;
      mood = ev.big ? (moodHint === 'bangga' ? 'bangga' : 'kaget') : (moodHint && MOODS.includes(moodHint) && moodHint !== 'mikir' ? moodHint : 'senyum');
    } else {
      const m = moodHint && MOODS.includes(moodHint) && moodHint !== 'mikir' ? moodHint : pick(['netral', 'senyum', 'malu', 'cemberut']);
      mood = m;
      templates = FALLBACK[m] || FALLBACK.netral;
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
    const persona = config.persona || 'Kamu Niszaaa, host live anime 2D yang lembut dan ramah.';
    return `${persona} Balas dalam bahasa Indonesia, maksimal 25 kata, sebut nama penonton, tanpa emoji, tanpa link, tanpa kata kasar. Balas ketat JSON {"teks":"...","mood":"..."} dengan mood salah satu dari ${MOODS.filter((m) => m !== 'mikir').join(', ')}.`;
  }

  async function askAi(ev) {
    const s = settings();
    const baseUrl = safeBaseUrl(s.aiBaseUrl || config.baseUrl || 'https://api.deepseek.com');
    if (!baseUrl) throw new Error('alamat API harus https dan bukan alamat lokal');
    const model = String(s.aiModel || config.model || 'deepseek-chat').replace(/[^A-Za-z0-9._:\/-]/g, '').slice(0, 80) || 'deepseek-chat';
    const key = String(s.aiApiKey || '').trim();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Number(config.timeoutMs) || 8000);
    try {
      const messages = [
        { role: 'system', content: systemPrompt() },
        ...history,
        { role: 'user', content: promptFor(ev) },
      ];
      const res = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, temperature: 0.8, max_tokens: 120, response_format: { type: 'json_object' }, messages }),
        signal: controller.signal,
      });
      if (res && res.ok === false) throw new Error(`HTTP ${res.status || 'gagal'}`);
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      const parsed = parseContent(content);
      if (!parsed) throw new Error('balasan AI bukan JSON');
      const rawText = String(parsed.teks ?? '').trim();
      const clean = readableChat(rawText, config.blockWords);
      if (!clean || clean.length > 180 || containsBlocked(rawText, config.blockWords)) throw new Error('balasan AI kosong atau tidak pantas');
      const mood = MOODS.includes(parsed.mood) && parsed.mood !== 'mikir' ? parsed.mood : 'netral';
      return { text: clean, mood, source: 'ai' };
    } finally {
      clearTimeout(timeout);
    }
  }

  async function makeReply(ev) {
    let moodHint = null;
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
    const local = localReply(ev, moodHint);
    if (ev.kind === 'gift') local.mood = ev.big ? (local.mood === 'bangga' ? 'bangga' : 'kaget') : local.mood;
    return local;
  }

  function remember(ev, reply) {
    if (maxContext <= 0) return;
    history.push({ role: 'user', content: promptFor(ev) });
    history.push({ role: 'assistant', content: JSON.stringify({ teks: reply.text, mood: reply.mood }) });
    while (history.length > maxContext * 2) history.splice(0, 2);
  }

  function waitFor(ev, text) {
    if (ev.big) return 0;
    const speechMs = Math.min(12000, baseSpeechMs + String(text || '').length * msPerChar);
    const cooldown = Math.max(0, Number(settings().aiCooldownMs ?? cooldownDefault) || 0);
    return speechMs + cooldown;
  }

  async function run(ev) {
    const gen = generation;
    busy = true;
    pending = pending || null;
    notify();
    try { onThinking?.({ at: now(), name: ev.name }); } catch {}
    let reply;
    try {
      reply = await makeReply(ev);
    } catch (err) {
      lastError = String(err?.message || err);
      reply = localReply(ev, null);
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
    const waitMs = waitFor(ev, reply.text);
    if ((pending && urgent) || waitMs <= 0) {
      if (pending) {
        const next = pending;
        pending = null;
        urgent = false;
        clearTimeout(timer);
        timer = null;
        notify();
        run(next);
        return;
      }
      timer = null;
      notify();
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (!pending) { notify(); return; }
      const next = pending;
      pending = null;
      urgent = false;
      notify();
      run(next);
    }, waitMs);
    timer.unref?.();
    notify();
  }

  function normalize(ev) {
    if (!ev || !config.enabled) return null;
    if (ev.kind === 'chat') {
      const text = readableChat(ev.text, config.blockWords);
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
    if (busy || timer) {
      // Urutan prioritas: gift besar > gift kecil > komentar.
      // Komentar tidak boleh menimpa gift apa pun yang sedang menunggu.
      const rank = (x) => (x ? (x.kind === 'gift' ? (x.big ? 3 : 2) : 1) : 0);
      const nowRank = rank(item);
      const pendRank = rank(pending);
      if (nowRank > pendRank || nowRank === pendRank) pending = item;
      else if (!pending) pending = item;
      if (item.big) {
        urgent = true;
        clearTimeout(timer);
        timer = null;
        if (!busy) {
          const next = pending; pending = null; urgent = false;
          run(next);
        }
      }
      notify();
      return true;
    }
    run(item);
    return true;
  }

  async function test({ name, text } = {}) {
    const clean = readableChat(String(text || ''), config.blockWords) || String(text || '').slice(0, 90).trim() || 'halo Niszaaa';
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
