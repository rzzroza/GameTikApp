// Penonton palsu untuk menguji tema sebelum siaran (Test Lab). Melewati pipeline yang sama dengan live sungguhan.

const NAMES = ['Siti Rahma', 'Budi Santoso', 'Dewi Lestari', 'Rizky Pratama', 'Ayu Pertiwi', 'Fajar Nugroho', 'Putri Maharani', 'Andi Saputra', 'Nadia Salsabila', 'Dimas Prasetyo', 'Intan Permata', 'Bagus Firmansyah', 'Citra Kirana', 'Yoga Aditya', 'Tari Wulandari', 'Eko Prasetyo', 'Larasati', 'Wahyu Hidayat', 'Mega Puspita', 'Fikri Ramadhan'];
const CHATS = ['Halo semua', 'Seru banget', 'Ayo vote dong', 'Semangat terus', 'Kocak parah', 'Pilih nomor satu', 'Mantap jiwa', 'Pada ke mana nih'];
const GIFTS = [
  { id: '5655', name: 'Rose', unitCoins: 1 },
  { id: '5487', name: 'Finger Heart', unitCoins: 5 },
  { id: '8913', name: 'Rosa', unitCoins: 10 },
  { id: '6064', name: 'GG', unitCoins: 1 },
  { id: '5585', name: 'Confetti', unitCoins: 100 },
  { id: '7934', name: 'Heart Me', unitCoins: 1 },
];

const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function createDemo({ onEvent, extraChats = [] }) {
  let seq = 0;
  let timer = null;
  const known = [];

  const newUser = () => {
    const i = seq++;
    const u = { id: 'demo' + i, uniqueId: 'demo' + i, name: i < NAMES.length ? NAMES[i] : `${pick(NAMES)} ${i}`, avatar: '' };
    known.push(u);
    if (known.length > 400) known.shift();
    return u;
  };
  const someone = () => (known.length && Math.random() < 0.85 ? pick(known) : newUser());

  const make = {
    member: () => ({ kind: 'member', user: newUser() }),
    chat: (text) => ({ kind: 'chat', user: someone(), text: text || pick([...CHATS, ...extraChats]) }),
    like: (n) => ({ kind: 'like', user: someone(), likeCount: n || 1 + Math.floor(Math.random() * 15) }),
    follow: () => ({ kind: 'follow', user: someone() }),
    share: () => ({ kind: 'share', user: someone() }),
    // gift: gift tertentu (dari katalog gift yang pernah terlihat) untuk menguji aturan berdasarkan ID / nama
    gift: (coins, count = 1, gift) => {
      const g = gift?.id ? { id: String(gift.id), name: String(gift.name || 'Hadiah'), unitCoins: Number(gift.coins) || Number(coins) || 1, image: String(gift.image || '') }
        : GIFTS.find((x) => x.unitCoins === Number(coins)) || { id: 'demo-' + coins, name: `Hadiah ${coins} koin`, unitCoins: Number(coins) || 1 };
      return { kind: 'gift', user: someone(), gift: { image: '', ...g, streakable: false, repeatCount: Number(count) || 1, repeatEnd: true, groupId: '' } };
    },
  };

  function fire(kind, arg, arg2, arg3) {
    const ev = make[kind]?.(arg, arg2, arg3);
    if (ev) onEvent(ev);
  }

  // Jatuhkan n penonton (disebar merata, di bawah batas maxJoinsPerSecond engine supaya tidak ada yang dibuang) untuk menguji kerumunan
  function crowd(n, perSecond = 12) {
    const total = Math.max(1, Math.min(500, Math.round(Number(n) || 0)));
    const gap = Math.max(4000 / total, 1000 / Math.max(1, perSecond));
    for (let i = 0; i < total; i++) setTimeout(() => fire('member'), Math.round(i * gap));
  }

  // gifts: false saat benar-benar siaran: hanya join, chat, dan like untuk menghidupkan suasana, tanpa gift palsu di depan penonton
  function auto(rate = 1, { gifts = true } = {}) {
    stop();
    if (!rate) return;
    timer = setInterval(() => {
      const r = Math.random();
      if (r < 0.25) fire('member');
      else if (r < 0.5) fire('chat');
      else if (r < 0.8 || !gifts) fire('like');
      else if (r < 0.83) fire('follow');
      else fire('gift', pick([1, 1, 1, 1, 5, 5, 10, 100]));
    }, Math.max(80, 700 / rate));
  }

  function stop() { clearInterval(timer); timer = null; }

  return { fire, crowd, auto, stop, get running() { return Boolean(timer); }, gifts: GIFTS };
}
