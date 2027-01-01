// Telemetri ringan di memori: laju interaksi, penonton aktif, dan tonggak game untuk panel host.
// Tidak ada data pribadi yang keluar dari server selain daftar teratas teragregasi yang sudah tampil di overlay.

export function createTelemetry({ now = Date.now, windowMs = 60000 } = {}) {
  const startedAt = now();
  const events = { chat: 0, gift: 0, follow: 0, share: 0, join: 0 };
  const users = new Map(); // userId -> waktu event terakhir
  const marks = []; // stempel waktu event interaksi di dalam jendela bergulir
  let game = { kind: '', finishes: 0, gifts: 0, comments: 0, maxWave: 0, lastReason: '', lastAt: 0 };

  function prune() {
    const cut = now() - windowMs;
    while (marks.length && marks[0] < cut) marks.shift();
    for (const [id, at] of users) if (at < cut) users.delete(id);
  }

  function record(ev) {
    if (!ev || ev.kind === 'viewers' || ev.kind === 'streamEnd') return;
    const kind = ev.kind;
    if (!(kind in events)) return;
    const t = now();
    events[kind] += 1;
    if (ev.user?.id) users.set(String(ev.user.id), t);
    if (kind === 'chat' || kind === 'gift' || kind === 'follow' || kind === 'share') marks.push(t);
  }

  function observeGame(state) {
    if (!state) return;
    game.kind = state.kind || game.kind;
    const r = state.lastResult;
    const waveNo = r ? Number(r.wave ?? r.round ?? r.runNo) || 0 : 0;
    const runNo = state.matchNo ?? state.runNo ?? r?.runNo ?? '';
    const key = r ? `${state.kind}:${runNo}:${waveNo}:${r.reason || ''}:${r.score ?? ''}` : '';
    if (r && key !== game.lastKey) {
      game.lastKey = key;
      game.finishes += 1;
      game.lastReason = r.reason || '';
      game.lastAt = now();
      game.maxWave = Math.max(game.maxWave, waveNo);
    }
    if (state.totals) {
      game.gifts = Math.max(game.gifts, Number(state.totals.gifts) || 0);
      game.comments = Math.max(game.comments, Number(state.totals.comments) || 0);
    }
    const currentWave = Number(state.wave ?? state.round) || 0;
    if (currentWave > game.maxWave) game.maxWave = currentWave;
  }

  function snapshot() {
    prune();
    return {
      startedAt,
      uptimeSec: Math.round((now() - startedAt) / 1000),
      events: { ...events },
      interactionsPerMin: marks.length,
      activeViewers: users.size,
      game: { kind: game.kind, finishes: game.finishes, gifts: game.gifts, comments: game.comments, maxWave: game.maxWave, lastReason: game.lastReason },
    };
  }

  function reset() {
    for (const k of Object.keys(events)) events[k] = 0;
    users.clear(); marks.length = 0;
    game = { kind: game.kind, finishes: 0, gifts: 0, comments: 0, maxWave: 0, lastReason: '', lastAt: 0 };
    game.lastKey = '';
  }

  return { record, observeGame, snapshot, reset };
}
