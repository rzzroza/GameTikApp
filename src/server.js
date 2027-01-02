// Open Stream: inti bersama. Sumber live -> pipeline -> WebSocket -> tema (overlay) + halaman aplikasi.

import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { WebSocketServer } from 'ws';
import { createEngine } from './core/engine.js';
import { createSession } from './core/session.js';
import { createGiftCatalog } from './core/gift-catalog.js';
import { sanitizeRules } from './core/rules.js';
import { createManager } from './providers/manager.js';
import { createDemo } from './providers/demo.js';
import { listThemes, loadTheme, settingValues, redactSettings } from './themes.js';
import { createVoice, fill, voiceFor, naturalProsody, speakNumbers } from './core/voice.js';
import { createTTS } from './core/tts.js';
import { createGeminiTTS } from './core/gemini-tts.js';
import { createDraws } from './core/draws.js';
import { createTelemetry } from './core/telemetry.js';
import { createSecondHost } from './core/second-host.js';
import { createCrowdMeter } from './core/crowd.js';
import { createAiHost } from './core/ai-host.js';
import {
  TUNNEL_HOST, loadRemoteToken, regenerateRemoteToken, lanAddresses, readCookie, createTunnelHub,
} from './remote.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Repo proyek (misalnya satu kanal live) bisa memakai kit ini sambil menyimpan tema dan datanya di tempat lain:
//   KIT_THEMES_DIR  folder tema proyek (didahulukan atas themes/ milik kit)
//   KIT_DATA_DIR    folder data (aturan hasil sunting, sesi live, suara...)
//   KIT_CONFIG      berkas config proyek (menimpa config.json milik kit)
const DATA = path.resolve(process.env.KIT_DATA_DIR || path.join(ROOT, 'data'));
const THEME_DIRS = [process.env.KIT_THEMES_DIR, path.join(ROOT, 'themes')].filter(Boolean).map((d) => path.resolve(d));
// config.json menyimpan nilai bawaan (masuk git); pilihan yang diubah saat berjalan (kanal, sumber, tema) disimpan terpisah di data/settings.json
const SETTINGS_FILE = path.join(DATA, 'settings.json');
// Berkas yang ada tapi tidak bisa dibaca adalah kerusakan, bukan "belum ada".
// Sebelumnya keduanya sama-sama menghasilkan {}, jadi setelan pengguna kembali ke
// default tanpa satu pun pesan, dan tidak ada cara tahu kenapa.
const BROKEN_FILES = [];
const readJson = (f) => {
  let raw;
  try { raw = fs.readFileSync(f, 'utf8'); } catch { return {}; }
  try { return JSON.parse(raw); } catch {
    BROKEN_FILES.push(path.basename(f));
    return {};
  }
};
const settings = readJson(SETTINGS_FILE);
const config = { ...readJson(path.join(ROOT, 'config.json')), ...(process.env.KIT_CONFIG ? readJson(path.resolve(process.env.KIT_CONFIG)) : {}), ...settings };
if (process.env.KIT_CONTROL_TOKEN) config.controlToken = process.env.KIT_CONTROL_TOKEN;
const PACKAGE = readJson(path.join(ROOT, 'package.json'));
const APP_VERSION = PACKAGE.version || '0.0.0';
const EXPLICIT_CONTROL_TOKEN = Boolean(process.env.KIT_CONTROL_TOKEN || config.controlToken);
if (process.env.KIT_ALLOW_LAN) config.allowLan = process.env.KIT_ALLOW_LAN === '1' || process.env.KIT_ALLOW_LAN === 'true';
if (process.env.KIT_PREVIEW) config.autoConnect = false; // `pnpm preview`: local demo without connecting to a TikTok room
export const PORT = Number(process.env.PORT || config.port || 3939);
// host: satu alamat atau daftar ("127.0.0.1,192.168.78.191" / ["127.0.0.1", "..."]).
const configuredHost = process.env.HOST || config.host || '127.0.0.1';
const loopback = ['127.0.0.1', 'localhost'].includes(String(configuredHost));
// Bind semua antarmuka supaya kontrol LAN bisa dinyalakan dari /server tanpa restart; permintaan dari
// host non-lokal tetap wajib allowLan plus token kontrol (lihat hostOk/tokenAccepted).
const HOSTS = [].concat(loopback && !process.env.KIT_LOOPBACK_ONLY ? '0.0.0.0' : configuredHost).flatMap((h) => String(h).split(',')).map((h) => h.trim()).filter(Boolean);
const LAN_CAPABLE = HOSTS.some((h) => h === '0.0.0.0' || h === '::');
const require = createRequire(import.meta.url);

// ---------- Theme, rules, session ----------
let theme, rules, session, engine, themeSettings;
let aiHost = null;
const publicSettings = () => redactSettings(theme, themeSettings);
let periodicTimer = null;
let lastAiTestAt = 0;
let periodicIdx = 0;
let promptTimer = null; let promptIdx = 0; let lastPromptAt = 0; let lastChatAt = 0;
const catalog = createGiftCatalog(path.join(DATA, 'gifts.json'));
const voice = createVoice();
const draws = createDraws();
const telemetry = createTelemetry();
const secondHost = createSecondHost({ minGapMs: 20000, chance: 0.6 });
const crowd = createCrowdMeter();
const tts = createTTS({
  dir: path.join(DATA, 'tts'),
  cacheDir: path.join(DATA, 'tts-cache'),
  onReady: (r) => broadcast({ type: 'event', ev: { kind: 'tts', at: Date.now(), url: `/tts/${r.file}`, text: r.text, for: r.for || '', about: r.about || '' } }),
  onError: (msg) => { console.warn('[suara]', msg); broadcast({ type: 'error', message: msg }, 'control'); },
  // Layanan TTS tidak resmi dan bisa mati (pernah terjadi Desember 2025). Daripada live
  // jadi sunyi, overlay diminta bersuara dengan TTS bawaan perangkat. Tanpa akun,
  // tanpa unduhan model, dan jalan di Android.
  onFallback: (r) => broadcast({ type: 'event', ev: { kind: 'speak', at: Date.now(), text: r.text, about: r.meta?.about || '', for: r.meta?.for || '' } }),
});

/** Mesin suara AI, dibuat ulang hanya saat kunci atau modelnya berubah. */
let aiVoiceCache = { key: '', model: '', fn: null };
function voiceAi() {
  const key = String(themeSettings?.aiVoiceKey || '').trim();
  if (!key) return null;
  const model = String(themeSettings?.aiVoiceModel || '').trim() || 'gemini-3.8-flash-tts';
  if (aiVoiceCache.key === key && aiVoiceCache.model === model) return aiVoiceCache.fn;
  const fn = createGeminiTTS({ apiKey: key, model });
  aiVoiceCache = { key, model, fn };
  return fn;
}

// Gaya bicara per mood, dibaca gaya suara AI. Ditulis dalam bahasa Inggris karena
// begitulah cara Gemini TTS membaca `speech_metadata.style` paling tepat.
const AI_STYLE = {
  netral: 'warm and casual, anime girl streaming, cheerful',
  senyum: 'bright and giggly, smiling through the words, anime girl',
  malu: 'shy and flustered, soft, hesitating slightly, anime girl',
  kaget: 'surprised and excited, quick intake of breath, anime girl',
  cemberut: 'pouting, playful sulk, slightly annoyed but cute, anime girl',
  sedih: 'gentle and comforting, soft sad tone, anime girl',
  bangga: 'proud and upbeat, energetic, anime girl',
  mikir: 'thoughtful, speaking slowly while thinking, anime girl',
};

/** Ucapkan satu kalimat dengan voice tema (bila diaktifkan). */
// Ucapan undian, gift, gelar dan target menyalip antrean; sapaan pendatang dan komentar yang dibacakan hanya diputar saat antrean lengang
const PRIORITY = new Set(['draw', 'gift', 'giftEffect', 'title', 'goal', 'game', 'round', 'result', 'ranking']);
const LOW = new Set(['join', 'like', 'member']);
const CACHED = new Set(['draw', 'prompt', 'periodic']); // fixed lines: pre-synthesized, played instantly next time
const GAME_ABOUT = new Set(['game', 'round', 'result', 'ranking', 'giftEffect']);
function speak(text, meta = {}) {
  if (!text || !themeSettings?.voiceEnabled) return;
  const v = theme.voice || {};
  const about = meta.about || '';
  if (about === 'chat' && !themeSettings.hostComment) return;
  if (GAME_ABOUT.has(about) && !themeSettings.gameVoice) return;
  const commentSide = about === 'chat' || about === 'gift';
  const profile = themeSettings.gameHostVoice || themeSettings.commentHostVoice
    ? (commentSide ? themeSettings.commentHostVoice : themeSettings.gameHostVoice)
    : themeSettings.hostVoice;
  // meta.voice memaksa profil tertentu (dipakai host kedua agar suaranya berbeda).
  const picked = meta.voice || voiceFor(v, profile, about);
  const low = LOW.has(about) || (about === 'chat' && themeSettings.hostAntiCollision);
  const spoken = speakNumbers(text);
  const prosody = CACHED.has(about) ? picked.prosody : naturalProsody(picked.prosody, spoken);
  // Suara AI aktif hanya kalau kuncinya diisi. Tanpa kunci, `run` kosong dan tts.js
  // memakai mesin bawaan (Edge TTS) seperti sebelumnya: tidak ada jalur yang rusak.
  const aiVoice = voiceAi();
  const gaya = meta.mood && AI_STYLE[meta.mood] ? AI_STYLE[meta.mood] : '';
  const run = aiVoice ? (t, _voice, ms, pr) => aiVoice(t, picked.aiVoice || picked.voice, ms, { ...pr, style: gaya || pr?.style }) : undefined;
  const go = () => tts.say(spoken, { voice: picked.voice, prosody, meta, fallback: v.fallback, repeatOnFail: v.repeatOnFail === true, priority: PRIORITY.has(about) || Boolean(meta.priority), low, cache: CACHED.has(about), run });
  // voice.delay: { "draw": 2300 } menunda ucapan agar sinkron dengan visualnya (kartu ramalan terbuka setelah cangkir batang ramalan dikocok)
  const wait = Number(v.delay?.[about]) || 0;
  if (wait) setTimeout(go, wait); else go();
}

/** Theme voice config with the host panel's comment settings applied. */
function voiceCfg() {
  const v = theme.voice || {};
  const every = Math.max(5, Number(themeSettings.hostCommentEvery) || 15);
  return { ...v, cooldown: { ...(v.cooldown || {}), chat: every * 1000 } };
}

/** Siapkan kalimat tetap lebih dulu: bacaan untuk tiap item undian (template tanpa nama penonton), seruan berkala, prompt interaksi. */
function warmDraws() {
  const v = theme.voice || {};
  if (!v.enabled) return;
  const text = (x) => (typeof x === 'string' ? x : x?.speak === false ? '' : x?.say || x?.text || '');
  const texts = [...(theme.periodic?.items || []), ...(theme.prompts?.items || [])].map(text).filter(Boolean);
  const personal = ['ten', 'loi', 'chat', 'xu', 'lan', 'qua', 'danh_hieu'];
  for (const t of v.draw || []) {
    const used = [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    for (const d of Object.values(theme.draws || {})) for (const [i, it] of (d.items || []).entries()) {
      // kalimat yang masih butuh nama atau pesan penonton (yang tidak disediakan item undian) tidak bisa disiapkan lebih dulu
      if (used.some((k) => personal.includes(k) && !(k in it))) continue;
      texts.push(fill(t, { n: i + 1, ...Object.fromEntries(Object.entries(it).map(([k, x]) => [k, Array.isArray(x) ? x.join(', ') : x])) }));
    }
  }
  const n = tts.warm(texts, v.voice, v.prosody, v.repeatOnFail === true);
  if (n) console.log(`[suara] ${n} kalimat tetap disiapkan di latar belakang`);
}

/** Semua event untuk overlay lewat sini: ingat apa yang penonton katakan, ucapkan kalimat dari template tema. */
function emitEvent(ev) {
  telemetry.record(ev);
  if (ev.kind === 'chat') { voice.remember(ev.user?.id, ev.text, voiceCfg().blockWords); lastChatAt = Date.now(); crowd.hit(); }
  if (['chat', 'gift', 'follow', 'share'].includes(ev.kind)) {
    session.pushRecent({
      kind: ev.kind, at: ev.at || Date.now(),
      user: ev.user ? { id: ev.user.id, name: ev.user.name } : null,
      ...(ev.kind === 'chat' ? { text: String(ev.text || '').slice(0, 120) } : {}),
      ...(ev.kind === 'gift' ? { label: ev.label || ev.gift?.name || 'Hadiah', coins: ev.total || 0, count: ev.count || 1 } : {}),
    });
  }
  // perintah chat dengan undian: server yang mengundi supaya overlay dan suara memakai hasil yang sama
  if (ev.kind === 'command' && typeof ev.draw === 'string') { const d = draws.pick(theme.draws, ev.draw, ev.user?.id || ''); if (d) ev.draw = d; else delete ev.draw; }
  broadcast({ type: 'event', ev });
  if (!ev.test) speak(voice.line(voiceCfg(), ev), { for: ev.user?.id || '', about: ev.draw ? 'draw' : ev.kind });
  if (aiHost && themeSettings.hostComment !== false && !ev.test && (ev.kind === 'chat' || ev.kind === 'gift')) aiHost.push(ev);
}
const rulesFile = (id) => path.join(DATA, `rules-${id}.json`);
const settingsFile = (id) => path.join(DATA, `theme-settings-${id}.json`);

function activate(themeId) {
  theme = loadTheme(THEME_DIRS, themeId);
  const actionIds = theme.actions.map((a) => a.id);
  const saved = readJson(rulesFile(theme.id)) || null;
  rules = sanitizeRules(saved || theme.rules, actionIds);
  themeSettings = settingValues(theme, readJson(settingsFile(theme.id)));
  aiHost?.clear?.();
  aiHost = null;
  secondHost.reset();
  crowd.reset();
  if (theme.ai?.enabled) {
    aiHost = createAiHost({
      config: theme.ai,
      getSettings: () => themeSettings,
      onReply: (r) => {
        broadcast({ type: 'event', ev: { kind: 'host', ...r } });
        speak(r.text, { for: '', about: r.gift ? 'gift' : 'chat', mood: r.mood, priority: r.big || r.test });
        // Host kedua menanggapi sesudah Arian, dengan jeda agar suara tidak bertumpuk.
        // Syaratnya hanya "jangan saat chat ramai": balasan AI tiba beberapa detik
        // setelah komentar masuk, jadi syarat "harus sepi 45 detik" tidak pernah terpenuhi.
        if (r.test || themeSettings.secondHost === false) return;
        if (crowd.busy()) return;
        const line = secondHost.should(r.mood, { gift: Boolean(r.gift) });
        if (!line) return;
        const jeda = Math.min(12000, 2500 + String(r.text || '').length * 85);
        const t = setTimeout(() => {
          broadcast({ type: 'event', ev: { kind: 'hostSecond', at: Date.now(), text: line, mood: r.mood } });
          speak(line, { about: 'secondHost', voice: theme.voice?.voices?.second, mood: r.mood, low: false });
        }, jeda);
        t.unref?.();
      },
      onThinking: (t) => broadcast({ type: 'event', ev: { kind: 'hostThink', ...t } }),
      onStatus: (status) => broadcast({ type: 'aiStatus', status: { ...status, crowd: { rate: crowd.rate(), busy: crowd.busy() } } }, 'control'),
    });
  }
  session?.flush();
  session = createSession({
    file: path.join(DATA, `session-${theme.id}.json`),
    titles: theme.titles || [],
    goals: theme.goals || [],
    playerTtlMs: (config.playerTtlMinutes || 20) * 60000,
  });
  engine = createEngine({
    getRules: () => rules,
    session,
    catalog,
    emit: (ev) => { if (ev.internal) { broadcast({ type: 'gifts', gifts: catalog.list() }, 'control'); return; } emitEvent(ev); },
    onChange: () => pushState(),
    maxJoinsPerSecond: config.maxJoinsPerSecond || 15,
  });
  console.log(`[theme] ${theme.name} (${theme.id})`);
  schedulePeriodic();
  schedulePrompts();
  setTimeout(warmDraws, 3000);
}
activate(process.env.THEME || config.theme || 'starter');

// ---------- Konten berkala (seruan, prompt, pertanyaan...) saat chat lengang ----------
function schedulePeriodic() {
  clearInterval(periodicTimer);
  const p = theme.periodic || {};
  const items = Array.isArray(p.items) ? p.items : [];
  if (!items.length) return;
  const every = Math.max(0.5, Number(p.everyMinutes) || 3) * 60000;
  periodicTimer = setInterval(() => {
    if (!themeSettings.periodicEnabled) return;
    // hanya jalan setelah ruangan lengang beberapa saat (bawaan: 20 detik tanpa event)
    const quiet = (Number(p.quietSeconds ?? 20) || 0) * 1000;
    if (engine.lastEventAt && Date.now() - engine.lastEventAt < quiet) return;
    firePeriodic(items[periodicIdx++ % items.length]);
  }, every);
  periodicTimer.unref?.();
}
// ---------- Prompt interaksi saat chat lengang ----------
// theme.json "prompts": { "everySeconds": 90, "quietSeconds": 25, "items": ["Ketik halo untuk menyapa...", { "text": "...", "say": "..." }] }
function schedulePrompts() {
  clearInterval(promptTimer);
  const p = theme.prompts || {};
  const items = Array.isArray(p.items) ? p.items : [];
  if (!items.length) return;
  const every = Math.max(20, Number(p.everySeconds) || 90) * 1000;
  const quiet = (Number(p.quietSeconds ?? 25) || 0) * 1000;
  lastPromptAt = Date.now();
  promptTimer = setInterval(() => {
    if (!themeSettings.periodicEnabled || Date.now() - lastPromptAt < every) return;
    if (lastChatAt && Date.now() - lastChatAt < quiet) return;
    lastPromptAt = Date.now();
    const raw = items[promptIdx++ % items.length];
    const it = typeof raw === 'string' ? { text: raw } : raw || {};
    broadcast({ type: 'event', ev: { kind: 'prompt', at: Date.now(), text: it.text || '' } });
    if (it.speak !== false) speak(it.say || it.text, { about: 'prompt' });
  }, 5000);
  promptTimer.unref?.();
}

function firePeriodic(item) {
  const it = typeof item === 'string' ? { text: item } : item || {};
  broadcast({ type: 'event', ev: { kind: 'periodic', at: Date.now(), text: it.text || '', title: it.title || theme.periodic?.title || '', action: it.action || '' } });
  if (it.speak !== false) speak(it.say || it.text, { about: 'periodic' });
}

function saveConfig(patch) {
  Object.assign(config, patch);
  Object.assign(settings, patch);
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.moc3': 'application/octet-stream', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream', '.ktx2': 'image/ktx2', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

function serveFile(res, base, rel) {
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base + path.sep) && file !== base) return res.writeHead(403).end();
  fs.stat(file, (err, st) => {
    if (err) return res.writeHead(404).end('Not found');
    const target = st.isDirectory() ? path.join(file, 'index.html') : file;
    fs.readFile(target, (e, buf) => {
      if (e) return res.writeHead(404).end('Not found');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(buf);
    });
  });
}

const hostName = (h) => String(h || '').replace(/:\d+$/, '').toLowerCase();
let CONTROL_TOKEN = loadRemoteToken(DATA, EXPLICIT_CONTROL_TOKEN ? config.controlToken : '');
const remoteToken = () => (EXPLICIT_CONTROL_TOKEN && config.controlToken) || CONTROL_TOKEN;
const localHostNames = new Set(['localhost', '127.0.0.1', '[::1]', '::1', ...HOSTS.filter((h) => h !== '0.0.0.0' && h !== '::')].map((h) => String(h).toLowerCase()));
const isLocalSocket = (addr) => {
  const a = String(addr || '').replace(/^::ffff:/, '');
  return a === '127.0.0.1' || a === '::1' || a === 'localhost';
};
// Domain tunnel dari penyedia luar (cloudflared quick tunnel, ngrok) diteruskan apa adanya
// oleh penyedianya, jadi harus didaftarkan lewat KIT_TUNNEL_HOSTS, dipisah koma.
const EXTRA_TUNNEL_HOSTS = new Set(
  String(process.env.KIT_TUNNEL_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean),
);
const hostOk = (h) => {
  const name = hostName(h);
  if (name === TUNNEL_HOST || localHostNames.has(name)) return true;
  if (EXTRA_TUNNEL_HOSTS.has(name)) return true;
  return Boolean(config.allowLan) && (lanAddresses().map((a) => a.toLowerCase()).includes(name) || name.endsWith('.local'));
};
const isRemoteHost = (h) => {
  const name = hostName(h);
  if (EXTRA_TUNNEL_HOSTS.has(name)) return true; // tunnel luar selalu dianggap remote: wajib token
  return name === TUNNEL_HOST || (!localHostNames.has(name) && Boolean(config.allowLan));
};
// Lokal berarti socket loopback DAN header Host lokal: klien LAN yang memalsukan Host: localhost tetap dihitung jarak jauh.
const isLocalReq = (req) => isLocalSocket(req.socket?.remoteAddress) && !isRemoteHost(req.headers.host);
const isRemoteReq = (req) => !isLocalReq(req);
const remoteLoginPage = () => `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0F0F10"><title>Masuk kontrol jarak jauh · Open Stream</title><link rel="stylesheet" href="/pwa/app.css"></head><body><div class="wrap"><header class="topbar"><a class="brandmark" href="/" aria-label="Open Stream"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M9.5 2h5A4.5 4.5 0 0 1 19 6.5v11a4.5 4.5 0 0 1-4.5 4.5h-5A4.5 4.5 0 0 1 5 17.5v-11A4.5 4.5 0 0 1 9.5 2Zm1 7.1v5.8l4.6-2.9-4.6-2.9Z"/></svg></a><h1>Kontrol jarak jauh</h1><div class="topbar-actions"></div></header><main class="page-stack"><section class="span-2" style="grid-column:1/-1"><h2>Token kontrol diperlukan</h2><p class="note" style="margin-top:0">Masukkan token kontrol dari halaman Server di perangkat yang menjalankan live.</p><form id="remoteLogin" style="display:grid;gap:14px;margin-top:14px"><div class="field"><label for="remoteTokenInput">Token kontrol</label><input id="remoteTokenInput" type="password" autocomplete="off" required></div><p class="note" id="remoteErr" role="alert"></p><div class="row"><button class="btn primary" type="submit">Masuk</button></div></form></section></main></div><script>document.getElementById('remoteLogin').addEventListener('submit',(e)=>{e.preventDefault();const t=document.getElementById('remoteTokenInput').value.trim();if(!t){document.getElementById('remoteErr').textContent='Isi token terlebih dahulu.';return;}const u=new URL(location.href);u.searchParams.set('token',t);location.href=u.pathname+u.search;});</script></body></html>`;
const sameOrigin = (origin, host) => {
  if (!origin) return false;
  try { return new URL(origin).host.toLowerCase() === String(host || '').toLowerCase(); } catch { return false; }
};
const tokenEquals = (token) => {
  const expected = String(remoteToken() || '');
  const found = String(token || '');
  if (!expected || !found) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(found);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const requestToken = (req, url) => {
  const fromQuery = url.searchParams.get('token') || '';
  if (fromQuery) return { token: fromQuery, source: 'query' };
  const fromHeader = req.headers['x-control-token'] || '';
  if (fromHeader) return { token: String(fromHeader), source: 'header' };
  const fromCookie = readCookie(req.headers.cookie, 'os_token');
  if (fromCookie) return { token: fromCookie, source: 'cookie' };
  return { token: '', source: '' };
};
const tokenAccepted = (req, url) => {
  if (isLocalReq(req)) return true; // local server: existing tests and desktop setup
  const found = requestToken(req, url);
  return tokenEquals(found.token);
};
const appPages = {
  '/home': ['home', 'Beranda'], '/games': ['games', 'Game'],
  '/live': ['live', 'Live'], '/settings': ['settings', 'Setelan'], '/server': ['server', 'Server'],
  '/help': ['help', 'Bantuan'], '/privacy': ['privacy', 'Privasi'],
};
const tunnelHub = createTunnelHub({ appPort: PORT });
const remoteInfo = () => {
  const lan = config.allowLan && LAN_CAPABLE
    ? { enabled: true, urls: lanAddresses().map((ip) => `http://${ip}:${PORT}/`) }
    : { enabled: false, urls: [] };
  return { lan, tunnel: tunnelHub.snapshot(), token: remoteToken() };
};
const remoteInfoFor = (req) => {
  const info = remoteInfo();
  if (isRemoteReq(req)) delete info.token;
  return info;
};
const healthBody = () => ({
  status: 'ok', app: 'openstream', name: 'Open Stream', version: APP_VERSION,
  theme: theme.id, live: manager.status.state,
  lan: Boolean(config.allowLan && LAN_CAPABLE), tunnel: tunnelHub.snapshot().running,
  features: { home: true, games: true, panel: Boolean(fs.existsSync(path.join(theme.dir, 'host.html'))), live: true, settings: true, server: true, help: true, privacy: true },
  uptimeSec: Math.round(process.uptime()),
});

function apiJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
// Mengembalikan body JSON yang sudah diparse, null bila JSON tidak sah, atau false bila body melewati batas.
function readBody(req, limit = 8192) {
  return new Promise((resolve) => {
    let body = '', size = 0, done = false;
    const finish = (value) => { if (done) return; done = true; resolve(value); };
    req.on('data', (c) => {
      if (done) return;
      size += c.length;
      if (size > limit) { finish(false); req.resume(); return; }
      body += c;
    });
    req.on('end', () => { if (done) return; try { finish(JSON.parse(body || '{}')); } catch { finish(null); } });
    req.on('error', () => finish(null));
    req.on('aborted', () => finish(null));
  });
}
// worker-src/connect-src mengizinkan blob: karena GLTFLoader membuat Web Worker dari blob
// untuk mendekode tekstur (model Sketchfab 10+ tekstur memakai jalur ini). Tanpa ini
// teksturnya gagal dimuat dan model tampil polos tanpa tekstur.
// Live2D lewat Pixi memakai new Function() untuk kompilasi shader-nya, jadi 'unsafe-eval'
// wajib ada di script-src. Tanpa itu Pixi berhenti dengan "Current environment does not
// allow unsafe-eval" dan model tidak pernah tampil.
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; media-src 'self' blob: data:; connect-src 'self' ws: wss: blob: data: https://api.github.com; worker-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'";
const csrfOk = (req) => {
  const origin = req.headers.origin;
  if (origin && !sameOrigin(origin, req.headers.host)) return false;
  const ct = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  return ct === 'application/json';
};

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  if (!hostOk(req.headers.host)) return res.writeHead(403).end('Forbidden host');
  if (!config.allowLan && !isLocalSocket(req.socket.remoteAddress)) return res.writeHead(403).end('Kontrol jaringan sedang nonaktif');
  // `new URL` juga melempar pada request-target cacat (misalnya "http://["), dan karena handler
  // ini async, lemparan di sini membuat permintaan menggantung. Keduanya ditangani di satu blok.
  let url, p;
  try { url = new URL(req.url, 'http://x'); p = decodeURIComponent(url.pathname); }
  catch { return res.writeHead(400).end('Permintaan tidak valid'); }
  // Byte NUL lolos decodeURIComponent dan membuat fs.stat/readFile melempar sinkron di handler async.
  // Handler async tidak bisa melempar ke res, jadi permintaan menggantung dan socket ditahan penyerang.
  if (p.includes('\0')) return res.writeHead(400).end('Permintaan tidak valid');

  const hasHost = () => fs.existsSync(path.join(theme.dir, 'host.html'));
  const tokenInfo = requestToken(req, url);
  if (tokenInfo.source === 'query' && tokenInfo.token && isRemoteReq(req)) {
    // Token disimpan di cookie HttpOnly dan dibersihkan dari address bar.
    const clean = new URL(url.pathname, 'http://x');
    for (const [k, v] of url.searchParams) if (k !== 'token') clean.searchParams.set(k, v);
    res.writeHead(302, {
      Location: clean.pathname + clean.search,
      'Set-Cookie': `os_token=${encodeURIComponent(tokenInfo.token)}; Path=/; HttpOnly; SameSite=Lax`,
    });
    return res.end();
  }
  if (p.startsWith('/api/') && !tokenAccepted(req, url)) {
    return apiJson(res, 401, { error: 'Token kontrol salah atau belum diisi' });
  }
  if (p.startsWith('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !csrfOk(req)) {
    return apiJson(res, 403, { error: 'Permintaan lintas situs ditolak' });
  }
  if (p === '/' || p === '/index.html') return res.writeHead(302, { Location: '/home' + url.search }).end();
  if (p === '/overlay' || p === '/overlay/') return res.writeHead(302, { Location: `/themes/${theme.id}/${url.search}` }).end();
  if (p === '/panel' || p === '/panel/') {
    if (!tokenAccepted(req, url)) return res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' }).end(remoteLoginPage());
    if (url.searchParams.has('embed')) return hasHost() ? serveFile(res, theme.dir, 'host.html') : res.writeHead(302, { Location: `/games${url.search}` }).end();
    return serveFile(res, path.join(ROOT, 'public'), 'app.html');
  }
  if (Object.hasOwn(appPages, p)) {
    if (!tokenAccepted(req, url)) return res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' }).end(remoteLoginPage());
    return serveFile(res, path.join(ROOT, 'public'), 'app.html');
  }
  if (p === '/manifest.webmanifest') {
    res.setHeader('Content-Type', MIME['.webmanifest']); res.setHeader('Cache-Control', 'no-cache');
    return fs.readFile(path.join(ROOT, 'public', 'pwa', 'manifest.webmanifest'), (e, buf) => { if (e) return res.writeHead(404).end(); res.end(buf); });
  }
  if (p === '/sw.js') {
    res.setHeader('Content-Type', MIME['.js']); res.setHeader('Cache-Control', 'no-cache'); res.setHeader('Service-Worker-Allowed', '/');
    return fs.readFile(path.join(ROOT, 'public', 'pwa', 'sw.js'), (e, buf) => { if (e) return res.writeHead(404).end(); res.end(buf); });
  }
  if (p.startsWith('/pwa/')) return serveFile(res, path.join(ROOT, 'public'), p.slice(1));
  if (p === '/api/themes') return json(res, { active: theme.id, themes: listThemes(THEME_DIRS).filter((t) => !t.template).map(({ dir, ...t }) => ({ ...t, active: t.id === theme.id, hasOverlay: fs.existsSync(path.join(dir, 'index.html')) })) });
  if (p === '/api/theme' && req.method === 'POST') {
    const remote = isRemoteReq(req);
    const explicit = Boolean(EXPLICIT_CONTROL_TOKEN && config.controlToken);
    const accepted = remote ? tokenAccepted(req, url) : (!explicit || tokenEquals(requestToken(req, url).token));
    if ((remote || explicit) && !accepted) return apiJson(res, 401, { error: 'Token host salah' });
    const body = await readBody(req, 4096);
    if (body === false) return apiJson(res, 413, { error: 'Permintaan terlalu besar' });
    if (!body) return res.writeHead(400).end('Permintaan tidak valid');
    const id = body.id;
    if (!listThemes(THEME_DIRS).some((t) => t.id === id && !t.template)) return res.writeHead(404).end('Tema tidak ada');
    CONTROL.setTheme({ id });
    return json(res, { ok: true, active: id });
  }
  if (p === '/api/health') {
    const h = healthBody();
    // features dipakai shell aplikasi untuk menyembunyikan tab yang tidak ada di tema aktif.
    return apiJson(res, 200, { status: h.status, app: h.app, name: h.name, version: h.version, theme: h.theme, live: h.live, features: h.features });
  }
  if (p === '/api/diagnostics') {
    let writable = false;
    try { fs.mkdirSync(DATA, { recursive: true }); fs.accessSync(DATA, fs.constants.W_OK); writable = true; } catch {}
    const ttsCache = path.join(DATA, 'tts-cache');
    let cacheFiles = 0;
    try { cacheFiles = fs.readdirSync(ttsCache).length; } catch {}
    return apiJson(res, 200, {
      ...healthBody(),
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
      dataWritable: writable,
      ttsCacheFiles: cacheFiles,
      ttsReady: Boolean(tts),
      themeCount: listThemes(THEME_DIRS).filter((t) => !t.template).length,
      controlTokenSet: Boolean(remoteToken()),
      onboardingDone: Boolean(config.onboardingDone),
      demo: demo.running,
      manager: manager.status,
      warnings: [
        ...(writable ? [] : ['Folder data tidak dapat ditulis']),
        ...(theme ? [] : ['Theme belum dimuat']),
        // Berkas rusak berarti setelan atau aturan kembali ke default tanpa disadari.
        ...(BROKEN_FILES.length
          ? [`Berkas data rusak dan diabaikan, isinya kembali ke default: ${BROKEN_FILES.join(', ')}. Hapus berkasnya untuk membuang peringatan ini.`]
          : []),
      ],
    });
  }
  if (p === '/api/remote') {
    return apiJson(res, 200, {
      ...remoteInfoFor(req),
      remote: isRemoteReq(req),
      tokenLocked: Boolean(EXPLICIT_CONTROL_TOKEN && config.controlToken),
      port: PORT,
      lanSupported: LAN_CAPABLE,
    });
  }
  if (p === '/api/onboarding' && req.method === 'POST') {
    if (isRemoteReq(req)) return apiJson(res, 403, { error: 'Pengaturan server hanya dapat diubah dari perangkat utama' });
    saveConfig({ onboardingDone: true });
    return apiJson(res, 200, { ok: true });
  }
  const remoteOnly = () => isRemoteReq(req);
  if (p === '/api/remote/token' && req.method === 'POST') {
    if (remoteOnly()) return apiJson(res, 403, { error: 'Pengaturan server hanya dapat diubah dari perangkat utama' });
    if (EXPLICIT_CONTROL_TOKEN && config.controlToken) return apiJson(res, 409, { error: 'Token ditetapkan lewat konfigurasi server' });
    CONTROL_TOKEN = regenerateRemoteToken(DATA);
    return apiJson(res, 200, remoteInfoFor(req));
  }
  if (p === '/api/remote/lan' && req.method === 'POST') {
    if (remoteOnly()) return apiJson(res, 403, { error: 'Pengaturan server hanya dapat diubah dari perangkat utama' });
    const body = await readBody(req);
    if (body === false) return apiJson(res, 413, { error: 'Permintaan terlalu besar' });
    saveConfig({ allowLan: Boolean(body?.enabled) });
    return apiJson(res, 200, { ...remoteInfoFor(req), lanSupported: LAN_CAPABLE });
  }
  if (p === '/api/remote/tunnel' && req.method === 'POST') {
    if (remoteOnly()) return apiJson(res, 403, { error: 'Pengaturan server hanya dapat diubah dari perangkat utama' });
    const body = await readBody(req);
    if (body === false) return apiJson(res, 413, { error: 'Permintaan terlalu besar' });
    try {
      if (body?.action === 'stop') tunnelHub.stop();
      else if (body?.action === 'start') await tunnelHub.start();
      else return apiJson(res, 400, { error: 'Aksi tunnel tidak dikenal' });
      return apiJson(res, 200, remoteInfoFor(req));
    } catch (err) {
      return apiJson(res, 502, { error: String(err?.message || err), ...remoteInfoFor(req) });
    }
  }
  if (p === '/api/server/port' && req.method === 'POST') {
    if (remoteOnly()) return apiJson(res, 403, { error: 'Pengaturan server hanya dapat diubah dari perangkat utama' });
    const body = await readBody(req);
    if (body === false) return apiJson(res, 413, { error: 'Permintaan terlalu besar' });
    const next = Number(body?.port);
    if (!Number.isInteger(next) || next < 1024 || next > 65535) return apiJson(res, 400, { error: 'Port harus 1024 sampai 65535' });
    saveConfig({ port: next });
    return apiJson(res, 200, { ok: true, port: next, restart: next !== PORT });
  }
  if (p === '/api/export.csv') {
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="top-${theme.id}-${new Date().toISOString().slice(0, 10)}.csv"` });
    return res.end(session.csv());
  }
  if (p === '/api/theme-files') {
    // daftar berkas di themes/<theme>/assets/<dir> (musik, gambar) supaya tema bisa memuat apa pun yang pengguna taruh di sana
    const dir = String(url.searchParams.get('dir') || '').replace(/[^a-z0-9_-]/gi, '');
    const asked = String(url.searchParams.get('theme') || '');
    const dirFor = (asked && listThemes(THEME_DIRS).find((t) => t.id === asked)?.dir) || theme.dir;
    let files = [];
    try { files = fs.readdirSync(path.join(dirFor, 'assets', dir)).filter((f) => /\.(mp3|ogg|wav|m4a|png|jpe?g|webp|gif|mp4|webm|json)$/i.test(f)).sort(); } catch {}
    return json(res, { files });
  }
  if (p.startsWith('/sdk/') || p.startsWith('/themes/') || p.startsWith('/vendor/') || p.startsWith('/tts/')) {
    if (isRemoteReq(req) && !tokenAccepted(req, url)) return res.writeHead(401).end('Token kontrol diperlukan');
  }
  if (p.startsWith('/tts/')) return serveFile(res, path.join(DATA, 'tts'), p.slice(5));
  if (p === '/vendor/lottie.min.js') return serveFile(res, path.join(ROOT, 'node_modules', 'lottie-web', 'build', 'player'), 'lottie.min.js');
  // Three.js untuk tema 3D (scene.json "renderer": "3d"): /vendor/three/three.module.js, /vendor/three/addons/... (contoh dari jsm)
  if (p.startsWith('/vendor/three/addons/')) return serveFile(res, path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm'), p.slice(21));
  if (p.startsWith('/vendor/three/')) return serveFile(res, path.join(ROOT, 'node_modules', 'three', 'build'), p.slice(14));
  // Live2D Cubism: inti model + renderer Pixi. File milik Live2D Inc. dan PixiJS, disajikan apa adanya.
  if (p.startsWith('/vendor/live2d/')) return serveFile(res, path.join(ROOT, 'public', 'vendor', 'live2d'), p.slice(14));
  if (p === '/control' || p === '/control/' || p.startsWith('/control/')) return res.writeHead(302, { Location: '/panel' }).end();
  if (p.startsWith('/sdk/')) return serveFile(res, path.join(ROOT, 'public', 'sdk'), p.slice(5));
  if (p.startsWith('/themes/')) {
    const [id, ...rest] = p.slice(8).split('/');
    const t = listThemes(THEME_DIRS).find((x) => x.id === id);
    if (!t) return res.writeHead(404).end('Not found');
    const rel = rest.join('/');
    // Hanya tema aktif yang punya status game yang cocok; tautan usang diarahkan ke overlay aktif.
    if (t.id !== theme.id && (rel === '' || rel === 'index.html')) return res.writeHead(302, { Location: `/overlay${url.search}` }).end();
    return serveFile(res, t.dir, rel || 'index.html');
  }
  res.writeHead(404).end('Not found');
});
const json = (res, obj) => res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(obj));

// ---------- WebSocket ----------
const wss = new WebSocketServer({
  server, path: '/ws', maxPayload: 256 * 1024,
  verifyClient: ({ origin, req }) => {
    if (!hostOk(req.headers.host)) return false;
    if (!config.allowLan && !isLocalSocket(req.socket.remoteAddress)) return false;
    // Tunnel (bawaan maupun pihak ketiga seperti Cloudflared) boleh tanpa Origin:
    // browser tetap mengirimnya, tapi proxy tunnel kadang menghapusnya.
    const name = hostName(req.headers.host);
    const tunnel = name === TUNNEL_HOST || EXTRA_TUNNEL_HOSTS.has(name);
    const local = isLocalReq(req);
    if (!tunnel) {
      if (!origin) { if (!local) return false; } // native/local clients may omit Origin; remote must send a matching one
      else if (!sameOrigin(origin, req.headers.host)) return false;
    }
    if (local) return true;
    const url = new URL(req.url, 'http://x');
    return tokenAccepted(req, url);
  },
});
// WebSocketServer ikut memancarkan error server HTTP; tanpa listener ini error listen melempar uncaught sebelum handler server berjalan.
wss.on('error', () => {});

const send = (ws, msg) => {
  if (ws.readyState !== 1) return;
  // Klien yang berhenti membaca (OBS tersendat, HP layarnya mati) membuat buffer socket tumbuh
  // tanpa batas. Daripada menumpuk memori, klien yang tertinggal diputus dan menyambung ulang.
  if (ws.bufferedAmount > 4 * 1024 * 1024) { try { ws.terminate(); } catch {} return; }
  ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
};

function broadcast(msg, role) {
  const data = JSON.stringify(msg);
  for (const c of wss.clients) if (c.role && (!role || c.role === role)) send(c, data);
}

let stateTimer = null;
function stateMsg() {
  return {
    type: 'state',
    viewers: session.data.viewers,
    totals: session.data.totals,
    top: session.top(16),
    boards: {
      like: session.topBy('like', 8),
      gift: session.topBy('gift', 8),
      comment: session.topBy('comment', 8),
      follow: session.topBy('follow', 8),
      share: session.topBy('share', 8),
      active: session.topBy('active', 8),
    },
    recent: session.recent,
    goals: session.goalsView(),
    live: manager.status,
    demo: demo.running,
    lastEventAgo: engine.lastEventAt ? Date.now() - engine.lastEventAt : null,
    telemetry: telemetry.snapshot(),
  };
}
function pushState() {
  if (stateTimer) return;
  stateTimer = setTimeout(() => { stateTimer = null; broadcast(stateMsg()); }, 250);
}

// Tata letak per orientasi. Overlay mengirim ?orient=landscape saat layarnya melebar;
// server memakai scene-landscape.json bila tema menyediakannya. Tanpa itu, portrait.
function themeForOrientation(orient) {
  const land = orient === 'landscape' && theme.sceneLandscape;
  if (!land) return { scene: theme.scene, width: theme.width, height: theme.height, hosts: theme.hosts || [] };
  return {
    scene: { ...theme.scene, ...land },
    width: Number(land.width) || theme.height,
    height: Number(land.height) || theme.width,
    hosts: land.hosts || theme['hosts-landscape'] || theme.hosts || [],
  };
}
const publicTheme = (orient) => {
  const v = themeForOrientation(orient);
  return {
    id: theme.id, name: theme.name, width: v.width, height: v.height, actions: theme.actions, titles: theme.titles,
    text: theme.text || {}, settings: theme.settings, characters: theme.characters, animations: theme.animations, npcs: theme.npcs,
    hud: theme.hud, colors: theme.colors, sounds: theme.sounds, bigGift: theme.bigGift, reactions: theme.reactions,
    scene: v.scene, goals: theme.goals, hosts: v.hosts,
  };
};
// Overlay butuh aturan untuk menyusun tabel "hadiah ini memicu apa"; termasuk nama dan gambar gift yang sudah pernah masuk
const guideData = () => ({ rules, gifts: catalog.list().map((g) => ({ id: g.id, name: g.name, coins: g.coins, image: g.image })) });

function init(ws) {
  const base = { type: 'init', theme: publicTheme(ws.orient), state: stateMsg(), settings: publicSettings(), };
  if (ws.role === 'control') send(ws, { ...base, ai: aiHost?.status() || null, rules, gifts: catalog.list(), presetGifts: demo.gifts.map((g) => ({ id: g.id, name: g.name, coins: g.unitCoins, image: '' })), themes: listThemes(THEME_DIRS).filter((t) => !t.template).map(({ dir, ...t }) => t), config: { provider: config.provider || 'auto', tiktokUsername: config.tiktokUsername || '', tikfinityUrl: config.tikfinityUrl } });
  else send(ws, { ...base, players: session.active(config.snapshotPlayers || 300), guide: guideData() });
}

const demo = createDemo({ onEvent: (ev) => engine.ingest(ev, { simulated: true }) });

const CONTROL = {
  async connect(m) {
    demo.stop();
    saveConfig({ tiktokUsername: String(m.username || '').replace(/^@/, '').trim(), provider: ['auto', 'tikfinity', 'connector'].includes(m.provider) ? m.provider : 'auto' });
    manager.connect(config.tiktokUsername, config.provider);
  },
  async disconnect() { await manager.stop(); },
  sim(m) { demo.fire(m.kind, m.arg, m.arg2, m.gift); },
  crowd(m) { demo.crowd(m.n, (config.maxJoinsPerSecond || 15) * 0.8); },
  demo(m) { demo.auto(Number(m.rate) || 0, { gifts: manager.status.state === 'idle' }); pushState(); }, // connected to a real live: the simulator creates no gifts
  test(m) {
    // Picu aksi tema langsung untuk pratinjau efeknya, tanpa menambah poin
    const a = theme.actions.find((x) => x.id === m.action);
    if (!a) return;
    const p = session.active(1)[0] || { id: 'test', name: 'Penguji', avatar: '', coins: 0, title: '', rank: 0 };
    const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : '');
    const coins = Math.max(1, Math.min(1e6, Number(m.coins) || (m.big ? 100 : 1)));
    const gift = { id: '', name: text(m.giftName, 60) || 'Uji', image: /^https:\/\//.test(m.giftImage || '') ? text(m.giftImage, 500) : '', coins };
    const ev = { kind: 'gift', at: Date.now(), user: { ...p, isPlayer: true }, gift, count: 1, total: coins, action: a.id, label: text(m.label, 60) || a.label, big: Boolean(m.big), test: true };
    broadcast({ type: 'event', ev });
    speak(voice.line(voiceCfg(), { ...ev, test: false }), { for: p.id });
  },
  reset() { session.reset(); engine.reset(); telemetry.reset(); broadcast({ type: 'reset' }); pushState(); },
  saveRules(m) {
    rules = sanitizeRules(m.rules, theme.actions.map((a) => a.id));
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(rulesFile(theme.id), JSON.stringify(rules, null, 2));
    broadcast({ type: 'rules', rules }, 'control');
    broadcast({ type: 'guide', ...guideData() }, 'overlay');
  },
  saveSettings(m) {
    const patch = { ...(m.values || {}) };
    for (const f of theme.settings) if (f.secret && (patch[f.id] === '' || patch[f.id] === '********')) delete patch[f.id];
    themeSettings = settingValues(theme, { ...themeSettings, ...patch });
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(settingsFile(theme.id), JSON.stringify(themeSettings, null, 2));
    broadcast({ type: 'settings', values: publicSettings() });
    if (aiHost) broadcast({ type: 'aiStatus', status: aiHost.status() }, 'control');
  },
  async aiTest(m) {
    if (!aiHost) return;
    // shortcut: satu tes per 5 detik per server, supaya klien yang macet tidak menghabiskan kuota API
    const now = Date.now();
    if (now - lastAiTestAt < 5000) return;
    lastAiTestAt = now;
    await aiHost.test({ name: m.name, text: String(m.text || '').slice(0, 200) });
    broadcast({ type: 'aiStatus', status: aiHost.status() }, 'control');
  },
  testVoice(m) {
    const was = { ...themeSettings };
    themeSettings.voiceEnabled = true;
    if (['female', 'male', 'duo'].includes(m.hostVoice)) themeSettings.hostVoice = m.hostVoice;
    if (['female', 'male'].includes(m.gameHostVoice)) themeSettings.gameHostVoice = m.gameHostVoice;
    if (['female', 'male'].includes(m.commentHostVoice)) themeSettings.commentHostVoice = m.commentHostVoice;
    themeSettings.gameVoice = true;
    if (m.about === 'chat' || m.about === 'gift') { themeSettings.hostComment = true; themeSettings.hostAntiCollision = false; }
    speak(String(m.text || 'Halo semuanya, ini tes suara host game').slice(0, 200), { about: m.about === 'chat' || m.about === 'gift' ? m.about : 'game' });
    Object.assign(themeSettings, was);
  },
  periodicNow() { const items = theme.periodic?.items || []; if (items.length) firePeriodic(items[periodicIdx++ % items.length]); },
  resetRules() { try { fs.unlinkSync(rulesFile(theme.id)); } catch {} rules = sanitizeRules(theme.rules, theme.actions.map((a) => a.id)); broadcast({ type: 'rules', rules }, 'control'); },
  setTheme(m) {
    if (!listThemes(THEME_DIRS).some((t) => t.id === m.id && !t.template)) return;
    saveConfig({ theme: m.id });
    activate(m.id);
    broadcast({ type: 'reload' }, 'overlay');
    for (const c of wss.clients) if (c.role === 'control') init(c);
  },
};

wss.on('connection', (ws, req) => {
  ws.role = null;
  ws.alive = true;
  // Satu klien yang mengirim frame cacat memancarkan 'error' per socket. Tanpa listener ini,
  // galatnya naik ke uncaughtException dan mematikan seluruh siaran.
  ws.on('error', () => {});
  ws.remote = isRemoteReq(req);
  // ?orient=landscape dipakai overlay di layar melebar
  try { ws.orient = new URL(req?.url || '/', 'http://x').searchParams.get('orient') || ''; } catch { ws.orient = ''; }
  ws.tokenOk = tokenAccepted(req, new URL(req?.url || '/', 'http://x'));
  ws.budget = { at: Date.now(), n: 0 };
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', async (raw, isBinary) => {
    if (isBinary) return ws.close(1003, 'text only');
    const now = Date.now();
    if (now - ws.budget.at > 5000) ws.budget = { at: now, n: 0 };
    if (++ws.budget.n > 120) return ws.close(1008, 'rate limit');
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.type !== 'string') return;
    if (m.type === 'hello') {
      if (!['control', 'overlay'].includes(m.role)) return send(ws, { type: 'error', message: 'peran tidak valid' });
      if (m.role === 'control') {
        const needsToken = ws.remote || (EXPLICIT_CONTROL_TOKEN && Boolean(config.controlToken));
        const ok = tokenEquals(m.token) || (ws.remote && ws.tokenOk);
        if (needsToken && !ok) { send(ws, { type: 'error', message: 'Token host salah atau belum diisi' }); return ws.close(1008, 'control token'); }
      }
      ws.role = m.role;
      return init(ws);
    }
    if (m.type === 'ping') return send(ws, { type: 'pong', t: m.t });
    if (ws.role !== 'control') return send(ws, { type: 'error', message: 'Perintah hanya untuk panel host' });
    const fn = CONTROL[m.type];
    if (!fn) return;
    // Detail galat (path berkas, nama folder data) tetap di log server, tidak dikirim ke klien.
    try { await fn(m); } catch (err) { console.error('[control]', m.type, err); send(ws, { type: 'error', message: 'Perintah gagal dijalankan di server' }); }

  });
});

const heartbeat = setInterval(() => {
  for (const c of wss.clients) { if (!c.alive) { c.terminate(); continue; } c.alive = false; c.ping(); }
  if (manager.status.state === 'connected') pushState(); // refresh "time since last event"
  // Laju chat berubah sendiri walau tidak ada aktivitas, jadi panel perlu angka terkini.
  // Dikirim walau aiHost null: deteksi keramaian tetap berjalan tanpa API key.
  const crowdNow = { rate: crowd.rate(), busy: crowd.busy() };
  broadcast({ type: 'aiStatus', status: { ...(aiHost ? aiHost.status() : { enabled: false }), crowd: crowdNow } }, 'control');
}, 15000);

// ---------- Live connection ----------
const manager = createManager({
  config,
  onEvent: (ev) => engine.ingest(ev),
  onStatus: (st) => {
    // setelah live sungguhan tersambung, simulator dimatikan: mulai sekarang hanya penonton nyata
    if (st?.state === 'connected' && demo.running) { demo.stop(); console.log('[live] tersambung, simulasi dimatikan'); }
    pushState();
  },
  lastEventAt: () => engine.lastEventAt,
});

for (const h of HOSTS.slice(1)) { // extra addresses: same handler, same WebSocket
  const extra = http.createServer(server.listeners('request')[0]);
  extra.on('upgrade', (req, socket, head) => server.emit('upgrade', req, socket, head));
  extra.on('error', (e) => console.warn(`[jaringan] tidak bisa mendengarkan ${h}:${PORT} (${e.code || e.message})`));
  extra.listen(PORT, h, () => console.log(`  - Juga tersedia di http://${h}:${PORT}/overlay`));
}

let settleReady;
// Dipakai server tertanam (mobile/runtime) untuk menunggu port benar-benar siap.
export const ready = new Promise((resolve) => { settleReady = resolve; });
server.once('listening', () => settleReady(true));
server.on('error', (e) => {
  console.error(`[jaringan] server tidak bisa berjalan di ${HOSTS[0]}:${PORT} (${e.code || e.message})`);
  settleReady(false);
  // biarkan server tertanam mengirim pesan gagal sebelum proses ditutup
  setImmediate(() => shutdown(1));
});
server.listen(PORT, HOSTS[0], () => {
  console.log(`\n  Open Stream · theme: ${theme.name}`);
  console.log(`  - Beranda: http://localhost:${PORT}/home`);
  console.log(`  - Panel: http://localhost:${PORT}/panel`);
  console.log(`  - Overlay (layar game, ${theme.width}x${theme.height}): http://localhost:${PORT}/overlay\n`);
  if (config.autoConnect && (config.tiktokUsername || config.provider === 'tikfinity')) manager.connect(config.tiktokUsername, config.provider);
  else if (config.autoConnect) console.log('  - Live TikTok: isi username di halaman Live untuk mulai menerima komentar & gift.');
});

async function shutdown(code = 0) {
  clearInterval(heartbeat);
  aiHost?.clear?.();
  clearInterval(periodicTimer);
  tunnelHub.stop();
  demo.stop();
  session.flush();
  await manager.stop();
  process.exit(code);
}
process.on('SIGINT', () => shutdown());
process.on('SIGTERM', () => shutdown());
process.on('uncaughtException', (err) => {
  console.error('[error tidak tertangani]', err);
  // Setelah exception, session, engine, atau antrean TTS bisa tertinggal setengah jadi. Overlay
  // lalu jalan dengan data tidak konsisten dan tidak ada yang tahu. Simpan dulu, lalu berhenti
  // supaya proses yang bersih (atau pengguna) yang memulai ulang, bukan kelanjutan yang rusak.
  try { session.flush(); } catch { /* sudah tidak bisa diselamatkan */ }
  process.exit(1);
});
process.on('unhandledRejection', (err) => console.error('[promise gagal]', err));
