// Kepadatan chat menentukan perilaku host.
//
// Ramai: host kedua diam supaya tidak berisik, host utama hanya membalas yang penting.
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
    busy(threshold = CROWD_DEFAULTS.busyThreshold) {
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
};
