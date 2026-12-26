// Cross-match progression stored per theme: all-time leaderboard, matches and totals survive restarts.
// Points are observed from each game state's ranking; a negative step means the game reset its match board.

import fs from 'node:fs';
import path from 'node:path';

export function createProgression({ file, now = Date.now, saveMs = 800 } = {}) {
  let data = blank();
  let seen = new Map(); // userId -> points seen in the running match
  let saveTimer = null;
  load();

  function blank() {
    return { startedAt: now(), updatedAt: now(), matches: 0, totals: { points: 0, votes: 0, runs: 0, waves: 0 }, players: {} };
  }

  function load() {
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!saved || typeof saved !== 'object') return;
      data = { ...blank(), ...saved, totals: { ...blank().totals, ...(saved.totals || {}) }, players: saved.players && typeof saved.players === 'object' ? saved.players : {} };
    } catch { /* first run */ }
  }

  function save() {
    if (!file || saveTimer) return;
    saveTimer = setTimeout(() => { saveTimer = null; flush(); }, saveMs);
  }
  function flush() {
    if (!file) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(data));
      fs.renameSync(file + '.tmp', file);
    } catch { /* next save retries */ }
  }

  function award(user, points) {
    if (!user?.id || !(points > 0)) return;
    const p = data.players[user.id] || { id: user.id, name: user.name || 'Penonton', points: 0, matches: 0 };
    p.name = user.name || p.name;
    p.points += points;
    data.totals.points += points;
    data.players[user.id] = p;
    data.updatedAt = now();
  }

  /** Read the live game state; adds only point increases to the all-time totals. */
  function observe(state) {
    if (!state) return;
    const full = state.scores && typeof state.scores === 'object' ? Object.values(state.scores).filter((p) => p?.id) : [];
    const raw = full.length ? full : state.ranking || state.lastRanking || [];
    const ranking = Array.isArray(raw) ? raw.filter((p) => p?.id) : [];
    if (!ranking.length) {
      if (seen.size) seen.clear();
      if (state.phase === 'ranking') data.matches = Math.max(data.matches, Number(state.matchNo) || 1);
      save();
      return;
    }
    // A reset board every score is lower than what we saw: a new match started.
    if (seen.size && ranking.every((p) => (Number(p.points) || 0) < (seen.get(p.id) || 0))) seen.clear();
    for (const p of ranking) {
      const prev = seen.get(p.id) || 0;
      const cur = Number(p.points) || 0;
      if (cur > prev) award(p, cur - prev);
      seen.set(p.id, Math.max(prev, cur));
    }
    if (state.phase === 'ranking') data.matches = Math.max(data.matches, Number(state.matchNo) || 1);
    save();
  }

  function summary(n = 8) {
    const top = Object.values(data.players).filter((p) => p.points > 0)
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)).slice(0, n)
      .map((p, i) => ({ id: p.id, name: p.name, points: p.points, rank: i + 1 }));
    return { matches: data.matches, totals: { ...data.totals }, top };
  }

  function reset() { data = blank(); seen = new Map(); save(); }

  return {
    get data() { return data; },
    observe, award, summary, reset, save, flush,
  };
}
