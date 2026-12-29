// Open Stream: shared core. Live source -> pipeline -> WebSocket -> theme (overlay) + app pages.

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
import { createDraws } from './core/draws.js';
import { createProgression } from './core/progression.js';
import { createTelemetry } from './core/telemetry.js';
import { createSecondHost } from './core/second-host.js';
import { createCrowdMeter, secondHostAllowed } from './core/crowd.js';
import { createMemeBattle, loadMemeBattleContent, parseVote } from './core/meme-battle.js';
import { createMbgSawit, loadMbgSawitContent } from './core/mbg-sawit.js';
import { createAiHost } from './core/ai-host.js';
import {
  TUNNEL_HOST, loadRemoteToken, regenerateRemoteToken, lanAddresses, readCookie, createTunnelHub,
} from './remote.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// A project repo (e.g. one live channel) can use this kit while keeping its themes + data elsewhere:
//   KIT_THEMES_DIR  the project's theme folder (takes priority over the kit's themes/)
//   KIT_DATA_DIR    data folder (edited rules, live session, voice...)
//   KIT_CONFIG      the project's config file (overrides the kit's config.json)
const DATA = path.resolve(process.env.KIT_DATA_DIR || path.join(ROOT, 'data'));
const THEME_DIRS = [process.env.KIT_THEMES_DIR, path.join(ROOT, 'themes')].filter(Boolean).map((d) => path.resolve(d));
// config.json holds the defaults (in git); choices changed at runtime (channel, source, theme) are saved separately in data/settings.json
const SETTINGS_FILE = path.join(DATA, 'settings.json');
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const settings = readJson(SETTINGS_FILE);
const config = { ...readJson(path.join(ROOT, 'config.json')), ...(process.env.KIT_CONFIG ? readJson(path.resolve(process.env.KIT_CONFIG)) : {}), ...settings };
if (process.env.KIT_CONTROL_TOKEN) config.controlToken = process.env.KIT_CONTROL_TOKEN;
const PACKAGE = readJson(path.join(ROOT, 'package.json'));
const APP_VERSION = PACKAGE.version || '0.0.0';
const EXPLICIT_CONTROL_TOKEN = Boolean(process.env.KIT_CONTROL_TOKEN || config.controlToken);
if (process.env.KIT_ALLOW_LAN) config.allowLan = process.env.KIT_ALLOW_LAN === '1' || process.env.KIT_ALLOW_LAN === 'true';
if (process.env.KIT_PREVIEW) config.autoConnect = false; // `pnpm preview`: local demo without connecting to a TikTok room
export const PORT = Number(process.env.PORT || config.port || 3939);
// host: one address or a list ("127.0.0.1,192.168.78.191" / ["127.0.0.1", "..."]).
const configuredHost = process.env.HOST || config.host || '127.0.0.1';
const loopback = ['127.0.0.1', 'localhost'].includes(String(configuredHost));
// Bind every interface so LAN control can be turned on from /server without restarting; requests from
// non-local hosts still require allowLan plus the control token (see hostOk/tokenAccepted).
const HOSTS = [].concat(loopback && !process.env.KIT_LOOPBACK_ONLY ? '0.0.0.0' : configuredHost).flatMap((h) => String(h).split(',')).map((h) => h.trim()).filter(Boolean);
const LAN_CAPABLE = HOSTS.some((h) => h === '0.0.0.0' || h === '::');
const require = createRequire(import.meta.url);

// ---------- Theme, rules, session ----------
let theme, rules, session, engine, themeSettings, progression;
let game = null, gameTimer = null, gameKind = '';
let aiHost = null;
const publicSettings = () => redactSettings(theme, themeSettings);
let liveConnected = false;
let warmup = true; // game voice stays quiet on an empty room until a live/demo event or host command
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
});

/** Speak a line in the theme's voice (if enabled). */
// Draw readings, gifts, titles and goals jump the queue; greetings for joiners and chat read-outs play only when idle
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
  const go = () => tts.say(spoken, { voice: picked.voice, prosody, meta, fallback: v.fallback, priority: PRIORITY.has(about) || Boolean(meta.priority), low, cache: CACHED.has(about) });
  // voice.delay: { "draw": 2300 } waits to sync with the visuals (the fortune card opens after the fortune-stick cup is shaken)
  const wait = Number(v.delay?.[about]) || 0;
  if (wait) setTimeout(go, wait); else go();
}

/** Theme voice config with the host panel's comment settings applied. */
function voiceCfg() {
  const v = theme.voice || {};
  const every = Math.max(5, Number(themeSettings.hostCommentEvery) || 15);
  return { ...v, cooldown: { ...(v.cooldown || {}), chat: every * 1000 } };
}

/** Pre-synthesize fixed lines: readings for every draw item (templates without a viewer name), periodic chants, interaction prompts. */
function warmDraws() {
  const v = theme.voice || {};
  if (!v.enabled) return;
  const text = (x) => (typeof x === 'string' ? x : x?.speak === false ? '' : x?.say || x?.text || '');
  const texts = [...(theme.periodic?.items || []), ...(theme.prompts?.items || [])].map(text).filter(Boolean);
  const personal = ['ten', 'loi', 'chat', 'xu', 'lan', 'qua', 'danh_hieu'];
  for (const t of v.draw || []) {
    const used = [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    for (const d of Object.values(theme.draws || {})) for (const [i, it] of (d.items || []).entries()) {
      // lines that still need a per-viewer name / message (which the draw item doesn't provide) can't be pre-synthesized
      if (used.some((k) => personal.includes(k) && !(k in it))) continue;
      texts.push(fill(t, { n: i + 1, ...Object.fromEntries(Object.entries(it).map(([k, x]) => [k, Array.isArray(x) ? x.join(', ') : x])) }));
    }
  }
  const n = tts.warm(texts, v.voice, v.prosody);
  if (n) console.log(`[suara] ${n} kalimat tetap disiapkan di latar belakang`);
}

/** Every event bound for the overlay passes through here: remember what viewers said, speak lines from the theme's templates. */
function emitEvent(ev) {
  warmup = false;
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
  // chat commands with a draw: the server draws so the overlay and the voice share one result
  if (ev.kind === 'command' && typeof ev.draw === 'string') { const d = draws.pick(theme.draws, ev.draw, ev.user?.id || ''); if (d) ev.draw = d; else delete ev.draw; }
  broadcast({ type: 'event', ev });
  game?.ingest(ev);
  // chat votes ("1", "pilih 2", ...) belong to the game; the host does not read them aloud
  const voteOnly = gameKind === 'vote' && ev.kind === 'chat' && parseVote(ev.text) > 0;
  if (!ev.test && !voteOnly) speak(voice.line(voiceCfg(), ev), { for: ev.user?.id || '', about: ev.draw ? 'draw' : ev.kind });
  if (aiHost && themeSettings.hostComment !== false && !ev.test && (ev.kind === 'chat' || ev.kind === 'gift')) aiHost.push(ev);
}
const rulesFile = (id) => path.join(DATA, `rules-${id}.json`);
const settingsFile = (id) => path.join(DATA, `theme-settings-${id}.json`);
const giftsFile = (id) => path.join(DATA, `game-gifts-${id}.json`);

function activate(themeId) {
  theme = loadTheme(THEME_DIRS, themeId);
  const actionIds = theme.actions.map((a) => a.id);
  let saved = null;
  try { saved = JSON.parse(fs.readFileSync(rulesFile(theme.id), 'utf8')); } catch {}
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
        warmup = false;
        speak(r.text, { for: '', about: r.gift ? 'gift' : 'chat', priority: r.big || r.test });
        // Host kedua menanggapi sesudah Niszaaa, dengan jeda agar suara tidak bertumpuk.
        if (r.test || !themeSettings.secondHost) return;
        const keputusan = secondHostAllowed({ rate: crowd.rate(), lastChatAt });
        if (!keputusan.allow) return;
        const line = secondHost.should(r.mood, { gift: Boolean(r.gift) });
        if (!line) return;
        const jeda = Math.min(12000, 2500 + String(r.text || '').length * 85);
        const t = setTimeout(() => {
          broadcast({ type: 'event', ev: { kind: 'hostSecond', at: Date.now(), text: line, mood: r.mood } });
          speak(line, { about: 'secondHost', voice: theme.voice?.voices?.second, low: false });
        }, jeda);
        t.unref?.();
      },
      onThinking: (t) => broadcast({ type: 'event', ev: { kind: 'hostThink', ...t } }),
      onStatus: (status) => broadcast({ type: 'aiStatus', status: { ...status, crowd: { rate: crowd.rate(), busy: crowd.busy() } } }, 'control'),
    });
  }
  session?.flush();
  progression?.save();
  progression?.flush();
  progression = createProgression({ file: path.join(DATA, `progression-${theme.id}.json`) });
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
  game?.destroy();
  game = null;
  gameKind = '';
  warmup = !liveConnected;
  try {
    const hasMeme = fs.existsSync(path.join(theme.dir, 'content', 'game.json'));
    const hasMbg = fs.existsSync(path.join(theme.dir, 'content', 'menu.json'));
    const common = {
      rng: Math.random,
      onChange: () => pushGame(),
      onSpeak: (text, meta) => { if (!meta?.silent && !warmup) speak(text, { about: meta?.about || 'game' }); },
    };
    if (hasMbg) {
      const content = loadMbgSawitContent(theme.dir);
      const savedGifts = readJson(giftsFile(theme.id)).gifts;
      if (Array.isArray(savedGifts)) content.config.gifts = savedGifts;
      game = createMbgSawit({ ...content, ...common });
      gameKind = 'mbg';
    } else if (hasMeme) { game = createMemeBattle({ ...loadMemeBattleContent(theme.dir), ...common }); gameKind = 'vote'; }
    if (game) game.start(); // autopilot: runs without a host
  } catch (err) { console.warn(`[${theme.id}] gagal memuat game:`, err.message); game = null; }
  console.log(`[theme] ${theme.name} (${theme.id})`);
  schedulePeriodic();
  schedulePrompts();
  setTimeout(warmDraws, 3000);
}
activate(process.env.THEME || config.theme || 'starter');

// ---------- Periodic content (chants, prompts, questions...) when chat is quiet ----------
function schedulePeriodic() {
  clearInterval(periodicTimer);
  const p = theme.periodic || {};
  const items = Array.isArray(p.items) ? p.items : [];
  if (!items.length) return;
  const every = Math.max(0.5, Number(p.everyMinutes) || 3) * 60000;
  periodicTimer = setInterval(() => {
    if (!themeSettings.periodicEnabled) return;
    // only runs once the room has been quiet for a while (default: 20 seconds without events)
    const quiet = (Number(p.quietSeconds ?? 20) || 0) * 1000;
    if (engine.lastEventAt && Date.now() - engine.lastEventAt < quiet) return;
    firePeriodic(items[periodicIdx++ % items.length]);
  }, every);
  periodicTimer.unref?.();
}
// ---------- Interaction prompts when chat is quiet ----------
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
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream', '.ktx2': 'image/ktx2', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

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
const hostOk = (h) => {
  const name = hostName(h);
  if (name === TUNNEL_HOST || localHostNames.has(name)) return true;
  return Boolean(config.allowLan) && (lanAddresses().map((a) => a.toLowerCase()).includes(name) || name.endsWith('.local'));
};
const isRemoteHost = (h) => {
  const name = hostName(h);
  return name === TUNNEL_HOST || (!localHostNames.has(name) && Boolean(config.allowLan));
};
// Local means a loopback socket AND a local Host header: a LAN client spoofing Host: localhost is still remote.
const isLocalReq = (req) => isLocalSocket(req.socket?.remoteAddress) && !isRemoteHost(req.headers.host);
const isRemoteReq = (req) => !isLocalReq(req);
const remoteLoginPage = () => `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0F0F10"><title>Masuk kontrol jarak jauh · Open Stream</title><link rel="stylesheet" href="/pwa/app.css"></head><body><div class="wrap"><header class="topbar"><a class="avatar-btn" href="/" aria-label="Open Stream">OS</a><h1>Kontrol jarak jauh</h1><div class="topbar-actions"></div></header><main class="page-stack"><section class="span-2" style="grid-column:1/-1"><h2>Token kontrol diperlukan</h2><p class="note" style="margin-top:0">Masukkan token kontrol dari halaman Server di perangkat yang menjalankan live.</p><form id="remoteLogin" style="display:grid;gap:14px;margin-top:14px"><div class="field"><label for="remoteTokenInput">Token kontrol</label><input id="remoteTokenInput" type="password" autocomplete="off" required></div><p class="note" id="remoteErr" role="alert"></p><div class="row"><button class="btn primary" type="submit">Masuk</button></div></form></section></main></div><script>document.getElementById('remoteLogin').addEventListener('submit',(e)=>{e.preventDefault();const t=document.getElementById('remoteTokenInput').value.trim();if(!t){document.getElementById('remoteErr').textContent='Isi token terlebih dahulu.';return;}const u=new URL(location.href);u.searchParams.set('token',t);location.href=u.pathname+u.search;});</script></body></html>`;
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
// Resolves the parsed JSON body, null for invalid JSON, or false when the body exceeds limit.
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
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; media-src 'self' blob: data:; connect-src 'self' ws: wss: blob: data: https://api.github.com; worker-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'";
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
  const url = new URL(req.url, 'http://x');
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return res.writeHead(400).end('Permintaan tidak valid'); }
  const hasHost = () => fs.existsSync(path.join(theme.dir, 'host.html'));
  const tokenInfo = requestToken(req, url);
  if (tokenInfo.source === 'query' && tokenInfo.token && isRemoteReq(req)) {
    // Keep the token in an HttpOnly cookie and remove it from the address bar.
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
    return apiJson(res, 200, { status: h.status, app: h.app, name: h.name, version: h.version, theme: h.theme, live: h.live });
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
    // list files in themes/<theme>/assets/<dir> (music, images) so the theme can load whatever the user drops in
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
  // Three.js untuk theme 3D (scene.json "renderer": "3d"): /vendor/three/three.module.js, /vendor/three/addons/... (examples/jsm)
  if (p.startsWith('/vendor/three/addons/')) return serveFile(res, path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm'), p.slice(21));
  if (p.startsWith('/vendor/three/')) return serveFile(res, path.join(ROOT, 'node_modules', 'three', 'build'), p.slice(14));
  if (p === '/control' || p === '/control/' || p.startsWith('/control/')) return res.writeHead(302, { Location: '/panel' }).end();
  if (p.startsWith('/sdk/')) return serveFile(res, path.join(ROOT, 'public', 'sdk'), p.slice(5));
  if (p.startsWith('/themes/')) {
    const [id, ...rest] = p.slice(8).split('/');
    const t = listThemes(THEME_DIRS).find((x) => x.id === id);
    if (!t) return res.writeHead(404).end('Not found');
    const rel = rest.join('/');
    // Only the active theme has matching game state; stale links go to the active overlay.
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
    const tunnel = hostName(req.headers.host) === TUNNEL_HOST;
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

const send = (ws, msg) => { if (ws.readyState === 1) ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); };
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
    progression: progression.summary(),
    telemetry: telemetry.snapshot(),
  };
}
function pushGame() {
  const gs = game?.state() || null;
  progression.observe(gs);
  telemetry.observeGame(gs);
  if (gameTimer) return;
  gameTimer = setTimeout(() => { gameTimer = null; broadcast({ type: 'game', state: game?.state() || null }); }, 80);
}
function pushState() {
  if (stateTimer) return;
  stateTimer = setTimeout(() => { stateTimer = null; broadcast(stateMsg()); }, 250);
}

const publicTheme = () => ({
  id: theme.id, name: theme.name, width: theme.width, height: theme.height, actions: theme.actions, titles: theme.titles,
  text: theme.text || {}, settings: theme.settings, characters: theme.characters, animations: theme.animations, npcs: theme.npcs,
  hud: theme.hud, colors: theme.colors, sounds: theme.sounds, bigGift: theme.bigGift, reactions: theme.reactions, scene: theme.scene, goals: theme.goals,
});
// The overlay needs the rules to build its "what each gift does" table; includes names and images of gifts seen so far
const guideData = () => ({ rules, gifts: catalog.list().map((g) => ({ id: g.id, name: g.name, coins: g.coins, image: g.image })) });

function init(ws) {
  const base = { type: 'init', theme: publicTheme(), state: stateMsg(), settings: publicSettings(), game: game?.state() || null };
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
    // Fire a theme action directly to preview the effect, without adding points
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
  reset() { session.reset(); engine.reset(); telemetry.reset(); game?.reset?.(); broadcast({ type: 'reset' }); pushState(); pushGame(); },
  gameControl(m) {
    if (!game) return;
    warmup = false;
    if (m.action === 'newMatch') game.newMatch?.();
    else if (m.action === 'skip') game.skipPhase?.();
    else if (m.action === 'pause') game.pause?.();
    else if (m.action === 'resume') game.resume?.();
    else if (m.action === 'start') game.start?.();
    pushGame();
  },
  saveGameGifts(m) {
    if (gameKind !== 'mbg' || !game?.setGifts) return;
    const gifts = game.setGifts(m.gifts);
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(giftsFile(theme.id), JSON.stringify({ gifts }, null, 2));
  },
  gameTest(m) {
    if (!game) return;
    warmup = false;
    if (gameKind === 'mbg') {
      const user = { id: `tes-${m.kind || 'chat'}-${Date.now()}`, uniqueId: 'tes', name: m.name || 'Penonton Tes', avatar: '' };
      if (m.kind === 'gift') {
        engine.ingest({ kind: 'gift', user, gift: { id: String(m.giftId || '5655'), name: m.giftName || 'Rose', unitCoins: Math.max(1, Number(m.coins) || 1), streakable: false, repeatCount: 1, repeatEnd: true, groupId: '', image: '' }, total: Math.max(1, Number(m.coins) || 1), count: 1 }, { simulated: true });
      } else {
        engine.ingest({ kind: 'chat', user, text: m.kind === 'sawit' ? 'sawit' : 'mbg' }, { simulated: true });
      }
      return;
    }
    const cards = game.state().cards;
    if (m.kind === 'votes') {
      const n = Math.max(1, Math.min(30, Number(m.n) || 5));
      for (let i = 0; i < n; i++) {
        const user = { id: `tes-${i}`, uniqueId: `tes-${i}`, name: `Penonton Tes ${i + 1}`, avatar: '' };
        engine.ingest({ kind: 'chat', user, text: String((i % Math.max(1, cards.length)) + 1) }, { simulated: true });
      }
      return;
    }
    if (m.kind === 'rose' || m.kind === 'fingerHeart') {
      const isRose = m.kind === 'rose';
      const gift = isRose
        ? { id: '5655', name: 'Rose', unitCoins: 1, streakable: false, repeatCount: 1, repeatEnd: true, groupId: '', image: '' }
        : { id: '5487', name: 'Finger Heart', unitCoins: 5, streakable: false, repeatCount: 1, repeatEnd: true, groupId: '', image: '' };
      const user = { id: `tes-gift-${isRose ? 'rose' : 'heart'}`, uniqueId: `tes-gift-${isRose ? 'rose' : 'heart'}`, name: `Pengirim ${isRose ? 'Rose' : 'Finger Heart'}`, avatar: '' };
      engine.ingest({ kind: 'gift', user, gift }, { simulated: true });
    }
  },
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
    // short: one test per 5s per server, so a stuck client cannot burn the API quota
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
  ws.remote = isRemoteReq(req);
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
    try { await fn(m); } catch (err) { console.error('[control]', m.type, err); send(ws, { type: 'error', message: String(err.message || err) }); }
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
    // once a real live is connected, turn off the simulator: only real viewers from here on
    liveConnected = st?.state === 'connected';
    if (liveConnected) warmup = false;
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
  progression.flush();
  await manager.stop();
  process.exit(code);
}
process.on('SIGINT', () => shutdown());
process.on('SIGTERM', () => shutdown());
process.on('uncaughtException', (err) => console.error('[error tidak tertangani]', err));
process.on('unhandledRejection', (err) => console.error('[promise gagal]', err));
