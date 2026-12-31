// Direct source via the tiktok-live-connector library (unofficial, signed through Euler Stream).
// Nothing extra to install; only needs the name of a channel that is live.

import { normalize } from '../core/normalize.js';

// tiktok-live-connector takes ~10 seconds to load. Importing it here at module level delays the whole
// server, including /api/health, even when the theme uses TikFinity or demo and never touches TikTok.
// It is loaded on the first connector start instead.
let lib = null;
async function loadLib() {
  if (lib) return lib;
  const m = await import('tiktok-live-connector');
  // The Euler room-id / live-status fallbacks now require a paid Business plan (or throw on free keys),
  // so rely on TikTok's public room lookup instead. The free signed WebSocket still works.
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

// TikTok's public room-id lookup (HTML + API Live) rate-limits when a connection drops and retries too fast,
// which used to leave the stream down for minutes. Remember the last room and reconnect straight to it.
const roomCache = new Map();
export const rememberRoom = (username, roomId) => { if (username && roomId) roomCache.set(username, { roomId: String(roomId), failedAt: 0 }); };
export const forgetRoom = (username) => roomCache.delete(username);
export const cachedRoom = (username) => roomCache.get(username)?.roomId || '';
// First failed attempt keeps the cached room for a fast retry; if it keeps failing past the grace window,
// the stream probably restarted with a new room id, so drop the cache and look up fresh.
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
    // Last time the socket received anything: a live room can stay quiet for minutes, so silence alone is not a fault.
    lastActivity: () => lastDataAt,
    async start() {
      if (!username) throw new Error('Belum mengisi nama akun TikTok');
      const { TikTokLiveConnection, WebcastEvent, ControlEvent } = await loadLib();
      const c = new TikTokLiveConnection(username, {
        // Fetching the room gift catalog calls the paid Euler gift-list route; raw gift events still carry giftId/gift.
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
        // A cached room skips the rate-limited lookup. A short blip keeps it for the next retry;
        // only an offline answer or repeated failures past the grace window drop it and look up fresh.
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
        rememberRoom(username, state.roomId); // in memory only; a server restart during a live simply looks up the room once more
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
