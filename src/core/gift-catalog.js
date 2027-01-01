// Ingat gift yang benar-benar terlihat saat live (ID, nama, harga, gambar) supaya panel kontrol bisa memberi tiap gift aksinya sendiri.

import fs from 'node:fs';
import path from 'node:path';

export function createGiftCatalog(file) {
  let gifts = {};
  try { gifts = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* belum ada */ }
  let timer = null;

  function learn(gift) {
    if (!gift.id) return false;
    const prev = gifts[gift.id];
    const next = { id: gift.id, name: gift.name, coins: gift.unitCoins, image: gift.image || prev?.image || '', seen: (prev?.seen || 0) + 1, lastSeen: Date.now() };
    gifts[gift.id] = next;
    if (!timer) timer = setTimeout(() => {
      timer = null;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      // Tulis lalu rename, sama seperti session.js. Menimpa langsung membuat gifts.json rusak
      // kalau proses mati di tengah tulis, dan readJson di atas menelan errornya jadi daftar kosong.
      const data = JSON.stringify(gifts, null, 2);
      fs.writeFile(file + '.tmp', data, (err) => {
        if (err) return;
        fs.rename(file + '.tmp', file, () => {});
      });
    }, 3000);
    return !prev;
  }

  return { learn, list: () => Object.values(gifts).sort((a, b) => a.coins - b.coins || a.name.localeCompare(b.name)) };
}
