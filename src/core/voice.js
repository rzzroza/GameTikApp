// Baris suara tema: pilih satu templat per event lalu isi {ten}, {qua}, {lan}, {xu}, {loi}...
// {loi} = komentar terakhir orang itu sendiri (doa, harapan); kalau tidak ada, pakai frasa cadangan.

const lowerFirst = (s) => (s ? s[0].toLocaleLowerCase('id') + s.slice(1) : s);
const pick = (list) => (Array.isArray(list) && list.length ? list[Math.floor(Math.random() * list.length)] : '');

/** Nama yang mudah dibaca keras: buang karakter aneh, garis bawah, titik, @. */
export const spokenName = (s) => String(s || '').replace(/[_@.]+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'teman';

// Komentar yang dibacakan saat live: lewati link, kata kotor, dan pesan yang isinya hanya emoji / angka
const BLOCK = ['anjing', 'anjir', 'bangsat', 'bajingan', 'kampret', 'keparat', 'kontol', 'memek', 'ngentot', 'entot', 'jembut', 'peler', 'titit', 'puki', 'goblok', 'tolol', 'bego', 'idiot', 'fuck', 'shit', 'bitch', 'asshole'];
const plainWords = (s) => ` ${String(s).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
export const containsBlocked = (text, extraBlock = []) => {
  const w = plainWords(text);
  return [...BLOCK, ...extraBlock].some((b) => w.includes(` ${String(b).toLowerCase()} `));
};
export function readableChat(text, extraBlock = [], maxLen = 90, { truncate = false } = {}) {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  // Komentar lebih panjang dibuang utuh (bukan dipotong: artinya bisa berubah).
  // Balasan AI sebaliknya dipotong di batas kalimat, supaya satu kalimat kepanjangan
  // tidak membuang seluruh balasan.
  if (truncate && t.length > maxLen) t = cutAtSentence(t, maxLen);
  if (t.length < 2 || t.length > maxLen) return '';
  if (/https?:|www\.|\.(com|vn|net|me)\b|@\w/i.test(t)) return '';
  if (!/\p{L}{2,}/u.test(t)) return '';
  const w = plainWords(t);
  if ([...BLOCK, ...extraBlock].some((b) => w.includes(` ${String(b).toLowerCase()} `))) return '';
  return t.replace(/[^\p{L}\p{N}\s.,!?'"-]/gu, '').trim();
}

/** Potong di akhir kalimat terakhir yang masih muat; kalau tidak ada, potong di spasi terakhir. */
function cutAtSentence(text, maxLen) {
  const head = text.slice(0, maxLen + 1);
  const end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
  if (end > 20) return head.slice(0, end + 1).trim();
  const space = head.lastIndexOf(' ');
  return (space > 20 ? head.slice(0, space) : text.slice(0, maxLen)).trim();
}

const ANGKA = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
function numberWordsId(n) {
  if (n < 12) return ANGKA[n];
  if (n < 20) return `${ANGKA[n - 10]} belas`;
  if (n < 100) { const t = Math.floor(n / 10), s = n % 10; return `${ANGKA[t]} puluh${s ? ` ${ANGKA[s]}` : ''}`; }
  if (n < 200) return `seratus${n % 100 ? ` ${numberWordsId(n % 100)}` : ''}`;
  if (n < 1000) { const r = Math.floor(n / 100), s = n % 100; return `${ANGKA[r]} ratus${s ? ` ${numberWordsId(s)}` : ''}`; }
  if (n < 2000) return `seribu${n % 1000 ? ` ${numberWordsId(n % 1000)}` : ''}`;
  if (n < 1000000) { const rb = Math.floor(n / 1000), s = n % 1000; return `${numberWordsId(rb)} ribu${s ? ` ${numberWordsId(s)}` : ''}`; }
  return String(n);
}
/** Ucapkan angka sebagai kata bahasa Indonesia (Ronde 2 -> Ronde dua, 20 detik -> dua puluh detik). */
export const speakNumbers = (text) => String(text || '').replace(/(\d{1,3}(?:[.,]\d{3})+)|(\d+)/g, (m, grouped) => {
  if (grouped) return m; // pemisah ribuan dibiarkan seperti aslinya
  const n = Number(m);
  return Number.isSafeInteger(n) && n < 1000000 ? numberWordsId(n) : m;
});

/** Variasi pitch/rate kecil dan deterministik per baris supaya frasa berulang tidak terdengar robot; teks yang sama menjaga cache key tetap stabil. */
export function naturalProsody(prosody = {}, text = '') {
  if (!prosody || (!prosody.pitch && prosody.rate == null)) return prosody;
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  const delta = (h % 5) - 2;
  const out = { ...prosody };
  if (/^[+-]?\d+%$/.test(String(prosody.pitch || ''))) {
    const p = parseInt(prosody.pitch, 10) + delta;
    out.pitch = `${p >= 0 ? '+' : ''}${p}%`;
  }
  if (prosody.rate != null) out.rate = Number((Number(prosody.rate) + delta * 0.008).toFixed(2));
  return out;
}

/** Pilih profil voice TTS untuk satu baris. Dipertahankan untuk tema yang memakai saklar tunggal "duo". */
export function voiceFor(voiceCfg = {}, profile = 'female', about = '') {
  const key = profile === 'duo' ? (about === 'chat' ? 'female' : 'male') : profile;
  const p = voiceCfg.voices?.[key] || {};
  // `aiVoice` = nama suara Gemini TTS (Kore, Puck, ...). `voice` tetap nama Edge TTS,
  // supaya kedua mesin bisa dipakai bergantian tanpa saling merusak setelan tema.
  return { voice: p.voice || voiceCfg.voice, aiVoice: p.aiVoice || voiceCfg.aiVoice || '', prosody: p.prosody || voiceCfg.prosody || {} };
}

export function createVoice() {
  const lastWords = new Map(); // id -> { text, at }
  const lastAt = new Map(); // jenis baris -> waktu terakhir diucapkan (diberi jarak per voice.cooldown)

  function remember(userId, text, extraBlock = []) {
    const t = readableChat(text, extraBlock);
    if (t.length >= 6) lastWords.set(userId, { text: t.slice(0, 120), at: Date.now() });
    if (lastWords.size > 2000) lastWords.delete(lastWords.keys().next().value);
  }

  /** Baris untuk satu event, atau '' kalau tema tidak punya templat untuk event itu. */
  function line(voiceCfg = {}, ev) {
    if (!voiceCfg.enabled) return '';
    const kind = ev.kind === 'gift' ? (ev.big && voiceCfg.bigGift?.length ? 'bigGift' : 'gift')
      : ev.kind === 'command' && ev.draw ? (ev.draw.again && voiceCfg.drawAgain?.length ? 'drawAgain' : 'draw')
      : ev.kind === 'command' && voiceCfg[`command:${ev.action}`] ? `command:${ev.action}` // satu baris khusus per perintah chat
      : ev.kind;
    if (kind === 'gift' && (ev.total || 0) < (voiceCfg.giftMinCoins ?? 1)) return '';
    let chat = '';
    if (kind === 'chat') {
      if (ev.command) return ''; // perintah game: diucapkan lewat baris khusus perintah itu sendiri
      chat = readableChat(ev.text, voiceCfg.blockWords);
      if (!chat) return '';
    }
    const cd = voiceCfg.cooldown?.[kind];
    if (cd && Date.now() - (lastAt.get(kind) || 0) < cd) return '';
    const template = pick(voiceCfg[kind]);
    if (!template) return '';
    if (cd) lastAt.set(kind, Date.now());
    const u = ev.user || {};
    const said = lastWords.get(u.id);
    const loi = said && Date.now() - said.at < 120000 ? said.text : pick(voiceCfg.fallbackWords);
    return fill(template, {
      ten: spokenName(u.name),
      qua: ev.gift?.name || ev.label || 'hadiah',
      lan: ev.count > 1 ? `, ${ev.count} kali` : '',
      xu: ev.total ?? '',
      hanh_dong: lowerFirst(ev.label || ''),
      danh_hieu: ev.title || u.title || '',
      muc_tieu: ev.label || '',
      gia_tri: ev.value ?? '',
      loi,
      chat,
      // undian: setiap field item undian menjadi variabel ({so}, {loai}, {tho}...), larik digabung dengan koma
      ...Object.fromEntries(Object.entries(ev.draw || {}).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : v])),
    });
  }

  return { remember, line };
}

/** Isi {key}; kunci yang tidak ada menjadi kosong. Rapikan tanda baca sisa setelah pengisian. */
export function fill(template, vars) {
  return String(template)
    .replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '').toString())
    .replace(/\s+([.,!?])/g, '$1')
    .replace(/([.,!?]){2,}/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
