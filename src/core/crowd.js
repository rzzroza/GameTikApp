// Kepadatan chat menentukan perilaku host.
//
// Ramai: host kedua diam supaya tidak berisik, dan Niszaaa hanya membalas yang penting.
// Sepi: host kedua aktif mengisi kekosongan.
//
// Laju dihitung dari jendela waktu, bukan penghitung yang hanya bertambah, agar
// angka turun sendiri ketika chat berhenti.

const JENDELA_MS = 60000;

export function createCrowdMeter({ now = () => Date.now(), windowMs = JENDELA_MS } = {}) {
  let cap = [];

  function prune(t) {
    const batas = t - windowMs;
    while (cap.length && cap[0] < batas) cap.shift();
  }

  return {
    /** Catat satu komentar masuk. */
    hit() {
      const t = now();
      cap.push(t);
      prune(t);
    },
    /** Komentar per menit saat ini. */
    rate() {
      const t = now();
      prune(t);
      return cap.length;
    },
    /** true bila chat dianggap ramai. */
    busy(threshold = 20) {
      return this.rate() >= threshold;
    },
    reset() { cap = []; },
    get size() { return cap.length; },
  };
}

// Ambang bawaan. 20 komentar per menit berarti kira-kira satu komentar tiap 3 detik,
// sudah cukup cepat sehingga dua host berbicara bersamaan terasa berisik.
export const CROWD_DEFAULTS = {
  busyThreshold: 20,   // komentar per menit
  quietSeconds: 45,    // tanpa komentar selama ini berarti sepi
};

/**
 * Keputusan tunggal yang dipakai server: bolehkah host kedua bicara sekarang?
 * Ramai berarti tidak, sepi berarti ya.
 */
export function secondHostAllowed({ rate, lastChatAt, now = Date.now(), threshold = CROWD_DEFAULTS.busyThreshold, quietMs = CROWD_DEFAULTS.quietSeconds * 1000 } = {}) {
  if (rate >= threshold) return { allow: false, reason: 'ramai' };
  const diam = lastChatAt ? now - lastChatAt : Infinity;
  if (diam >= quietMs) return { allow: true, reason: 'sepi' };
  return { allow: false, reason: 'menunggu' };
}
