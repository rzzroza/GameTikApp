// Sumber TikFinity Desktop: TikFinity masuk ke akun TikTok pemilik kanal dan mengirim event lewat WebSocket lokal.
// Event datang dari live mana pun yang sedang disambung TikFinity; nama kanal di panel kontrol hanya untuk tampilan.

import WebSocket from 'ws';
import { normalizeTikFinity } from '../core/normalize.js';

export function createTikFinity({ url, onEvent, onStatus }) {
  let ws = null;

  return {
    name: 'tikfinity',
    start() {
      return new Promise((resolve, reject) => {
        const sock = new WebSocket(url, { handshakeTimeout: 3000 });
        ws = sock;
        let opened = false;
        sock.on('open', () => { opened = true; resolve(); });
        sock.on('message', (raw) => { if (ws === sock) for (const ev of normalizeTikFinity(raw)) onEvent(ev); });
        sock.on('error', (err) => { if (!opened) reject(new Error(`TikFinity tidak ditemukan di ${url} (${err.code || err.message})`)); });
        sock.on('close', () => { if (ws === sock && opened) { ws = null; onStatus('lost', 'Koneksi TikFinity terputus'); } });
      });
    },
    async stop() { const s = ws; ws = null; try { s?.terminate(); } catch {} },
  };
}
