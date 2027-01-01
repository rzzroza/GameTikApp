// Sumber langsung lewat pustaka tiktok-live-connector (tidak resmi, ditandatangani melalui Euler Stream).
// Tidak ada yang perlu dipasang tambahan; cukup nama kanal yang sedang live.

import { normalize } from '../core/normalize.js';

// tiktok-live-connector butuh sekitar 10 detik untuk dimuat. Mengimpornya di tingkat modul menunda seluruh
// server, termasuk /api/health, bahkan saat tema memakai TikFinity atau demo dan tidak pernah menyentuh TikTok.
// Karena itu pustaka dimuat saat konektor pertama kali dijalankan.
let lib = null;
async function loadLib() {
  if (lib) return lib;
  const m = await import('tiktok-live-connector');
  // Fallback room-id / status live milik Euler kini menuntut paket Business berbayar (atau melempar galat
  // pada kunci gratis), jadi pakai pencarian room publik TikTok saja. WebSocket bertanda tangan yang gratis tetap jalan.
  m.RoomIdRouteConfig.skipFetchRoomIdFromEulerRoute = true;
  m.IsLiveRouteConfig.skipFetchRoomIdFromEulerRoute = true;
  lib = m;
  return lib;
}

const GIFT_NAMES = {
  5655: 'Rose',
  5487: 'Finger Heart',
  8913: 'Rosa',
  6064: 'GG',
  5585: 'Confetti',
  7934: 'Heart Me',
};
export const giftNameFor = (id) => GIFT_NAMES[String(id || '')] || '';

// Pencarian room-id publik TikTok (HTML + API Live) kena pembatasan laju saat koneksi putus dan percobaan ulang
// terlalu cepat, yang dulu membuat siaran mati selama beberapa menit. Ingat room terakhir dan sambung langsung ke sana.
const roomCache = new Map();
export const rememberRoom = (username, roomId) => { if (username && roomId) roomCache.set(username, { roomId: String(roomId), failedAt: 0 }); };
export const forgetRoom = (username) => roomCache.delete(username);
export const cachedRoom = (username) => roomCache.get(username)?.roomId || '';
// Percobaan gagal pertama menyimpan room di cache agar bisa dicoba ulang dengan cepat; kalau terus gagal melewati
// masa tenggang, siaran kemungkinan dimulai ulang dengan room id baru, jadi buang cache dan cari room baru.
export const roomFailed = (username, graceMs = 30000) => {
  const e = roomCache.get(username);
  if (!e) return true;
  if (!e.failedAt) { e.failedAt = Date.now(); return false; }
  return Date.now() - e.failedAt >= graceMs;
};
const isOffline = (err) => /offline|not live|isn't online|UserOffline/i.test(String(err?.message || err) + ' ' + (err?.name || ''));

export function createConnector({ username, signApiKey, onEvent, onStatus }) {
  let conn = null;
  let lastDataAt = 0;

  return {
    name: 'connector',
    // Waktu terakhir socket menerima apa pun: room live bisa sepi selama menit, jadi diam saja bukan berarti rusak.
    lastActivity: () => lastDataAt,
    async start() {
      if (!username) throw new Error('Belum mengisi nama akun TikTok');
      const { TikTokLiveConnection, WebcastEvent, ControlEvent } = await loadLib();
      const c = new TikTokLiveConnection(username, {
        // Mengambil katalog gift room memanggil rute daftar gift Euler yang berbayar; event gift mentah tetap membawa giftId/gift.
        enableExtendedGiftInfo: false,
        fetchRoomInfoOnConnect: true,
        processInitialData: false,
        ...(signApiKey ? { signApiKey } : {}),
      });
      conn = c;
      c.on(ControlEvent.WEBSOCKET_DATA, () => { if (conn === c) lastDataAt = Date.now(); });
      c.on(ControlEvent.WEBSOCKET_CONNECTED, () => { if (conn === c) lastDataAt = Date.now(); });
      const EVENTS = {
        member: WebcastEvent.MEMBER, chat: WebcastEvent.CHAT, like: WebcastEvent.LIKE, gift: WebcastEvent.GIFT,
        follow: WebcastEvent.FOLLOW, share: WebcastEvent.SHARE, roomUser: WebcastEvent.ROOM_USER, streamEnd: WebcastEvent.STREAM_END,
      };
      for (const [kind, name] of Object.entries(EVENTS)) {
        c.on(name, (data) => {
          if (conn !== c) return;
          if (kind === 'gift' && data && !data.gift && !data.giftDetails && !data.extendedGiftInfo) {
            const name = giftNameFor(data.giftId);
            if (name) data = { ...data, gift: { id: String(data.giftId), name } };
          }
          const ev = normalize(kind, data);
          if (ev) onEvent(ev);
        });
      }
      c.on(ControlEvent.ERROR, (e) => console.warn('[connector]', e?.info || e?.message || e));
      c.on(ControlEvent.DISCONNECTED, () => { if (conn === c) { conn = null; onStatus('lost', 'Koneksi TikTok terputus'); } });
      const cached = cachedRoom(username);
      try {
        // Room dari cache melewati pencarian yang kena pembatasan laju. Gangguan singkat menyimpannya untuk percobaan
        // berikutnya; hanya jawaban offline atau kegagalan berulang melewati masa tenggang yang membuangnya lalu mencari baru.
        if (cached) {
          try {
            const state = await c.connect(cached);
            lastDataAt = Date.now();
            return `room ${state.roomId || cached}`;
          } catch (err) {
            if (isOffline(err)) { forgetRoom(username); throw err; }
            if (!roomFailed(username)) throw new Error('Gagal menyambung ke TikTok, coba lagi sebentar');
            forgetRoom(username);
          }
        }
        const state = await c.connect();
        lastDataAt = Date.now();
        rememberRoom(username, state.roomId); // hanya di memori; server yang dimulai ulang saat live cukup mencari room sekali lagi
        return `room ${state.roomId}`;
      } catch (err) {
        conn = null;
        if (isOffline(err)) throw new Error(`@${username} belum live`);
        const msg = String(err?.message || err);
        throw new Error(/Room ID/i.test(msg) ? 'Room TikTok belum bisa ditemukan, coba lagi sebentar' : msg);
      }
    },
    async stop() { const c = conn; conn = null; try { await c?.disconnect(); } catch {} },
  };
}
