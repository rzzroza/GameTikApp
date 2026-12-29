// Host kedua: reaktor, bukan AI kedua.
//
// Niszaaa (AI) bicara lebih dulu. Setelah itu host kedua menanggapi singkat dengan
// kalimat siap pakai dari theme.json, bukan panggilan AI baru. Hasilnya terasa seperti
// dua orang mengobrol, biaya AI tetap satu panggilan, dan tidak ada dua suara bertumpuk.

const REACTIONS = {
  senyum: [
    'Iiih, Niszaaa senyum terus dari tadi.',
    'Nah gitu dong, jangan tegang.',
    'Ketawanya ketularan sampai sini.',
  ],
  malu: [
    'Mukanya merah tuh, lihat.',
    'Jangan digoda terus, nanti ngambek.',
    'Aku diamkan ah, dia malu.',
  ],
  kaget: [
    'Eh, beneran? Aku juga kaget.',
    'Niszaaa sampai loncat tuh.',
    'Wah, gede banget reaksinya.',
  ],
  cemberut: [
    'Sudah, sudah, jangan berantem.',
    'Niszaaa lagi jutek, hati-hati.',
    'Aku netral ya, jangan bawa-bawa aku.',
  ],
  sedih: [
    'Yuk semangat, masih ada aku di sini.',
    'Jangan sedih, nanti ikut sedih.',
    'Aku temenin ya, pelan-pelan saja.',
  ],
  bangga: [
    'Wih, sombongnya keluar.',
    'Iya iya, kamu paling hebat.',
    'Aku ikut bangga deh.',
  ],
  netral: [
    'Iya, aku dengerin.',
    'Lanjut, aku masih di sini.',
    'Betul kata Niszaaa.',
  ],
};

const GIFT_REACTIONS = [
  'Wih, ada yang baik hati nih.',
  'Makasih ya, aku ikut senang.',
  'Niszaaa sampai bingung mau bilang apa.',
];

const pick = (list, rng) => list[Math.floor((rng || Math.random)() * list.length) % list.length];

/**
 * Tentukan kalimat reaksi untuk mood terakhir Niszaaa.
 * Mengembalikan string kosong bila tidak ada yang cocok, supaya pemanggil bisa diam.
 */
export function reactionFor(mood, { gift = false, rng } = {}) {
  if (gift) return pick(GIFT_REACTIONS, rng);
  const list = REACTIONS[mood];
  return list ? pick(list, rng) : '';
}

/**
 * Jaga agar host kedua tidak menanggapi setiap balasan. Balasan terlalu sering
 * membuat percakapan terasa dipaksakan, jadi ada jeda minimum dan peluang.
 */
export function createSecondHost({ minGapMs = 20000, chance = 0.6, now = () => Date.now(), rng } = {}) {
  let lastAt = 0;
  return {
    /** true bila host kedua boleh bicara sekarang. */
    should(mood, opts = {}) {
      const t = now();
      if (t - lastAt < minGapMs) return false;
      if (!opts.gift && (rng || Math.random)() > chance) return false;
      const line = reactionFor(mood, { gift: Boolean(opts.gift), rng });
      if (!line) return false;
      lastAt = t;
      return line;
    },
    reset() { lastAt = 0; },
    get lastAt() { return lastAt; },
  };
}
