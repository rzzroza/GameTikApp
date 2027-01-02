// Streak gift (combo): TikTok mengirim ulang gift yang sama beberapa kali dengan repeatCount yang naik
// (1, 2, 3...) lalu diakhiri repeatEnd. Yang dihitung hanya TAMBAHANNYA supaya koin tidak terhitung dua kali,
// tetapi tiap ketukan combo tetap ditanggapi langsung tanpa menunggu akhir streak.

export function createStreaks({ ttlMs = 60000 } = {}) {
  const last = new Map(); // key -> { count, at }

  function take(user, gift, now = Date.now()) {
    if (!gift.streakable) return gift.repeatCount;
    const key = `${user.id}:${gift.id}:${gift.groupId}`;
    const prev = last.get(key)?.count || 0;
    // Combo baru tanpa repeatEnd dari combo sebelumnya (event terakhir hilang di jaringan) terlihat
    // sebagai hitungan yang turun. Tanpa ini, delta negatif dan seluruh combo baru dihitung nol koin.
    const restarted = gift.repeatCount < prev;
    const delta = Math.max(0, gift.repeatCount - (restarted ? 0 : prev));
    if (gift.repeatEnd) last.delete(key);
    else last.set(key, { count: Math.max(restarted ? 0 : prev, gift.repeatCount), at: now });
    if (last.size > 500) for (const [k, v] of last) if (now - v.at > ttlMs) last.delete(k);
    return delta;
  }

  return { take, clear: () => last.clear() };
}
