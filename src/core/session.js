// Status satu sesi live: pemain, papan peringkat, gelar, target, statistik.
// Disimpan ke berkas supaya server yang dimulai ulang (atau listrik padam) di tengah live tidak kehilangan papan peringkat.

import fs from 'node:fs';
import path from 'node:path';

const MAX_PLAYERS = 4000;

export function createSession({ file, titles = [], goals = [], playerTtlMs = 20 * 60000 } = {}) {
  const sortedTitles = [...titles].sort((a, b) => a.minCoins - b.minCoins);
  let s = blank();
  load();

  function blank() {
    return {
      startedAt: Date.now(),
      players: {}, // id -> { id, name, avatar, coins, likes, gifts, chats, follows, shares, title, joinedAt, lastActive }
      totals: { coins: 0, likes: 0, gifts: 0, chats: 0, joins: 0, follows: 0, shares: 0 },
      recent: [],
      viewers: 0,
      goals: goals.map((g) => ({ id: g.id, metric: g.metric, label: g.label || g.metric, every: Math.max(1, g.every || 1000), reached: 0 })),
    };
  }

  function load() {
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      s = { ...blank(), ...saved, goals: blank().goals.map((g) => ({ ...g, reached: saved.goals?.find((x) => x.id === g.id)?.reached || 0 })) };
    } catch { /* belum ada sesi sebelumnya */ }
  }

  let saveTimer = null;
  function writeNow() {
    if (!file) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(s));
      fs.renameSync(file + '.tmp', file);
    } catch { /* penyimpanan berikutnya akan mencoba lagi */ }
  }
  function save() {
    if (!file || saveTimer) return;
    saveTimer = setTimeout(() => { saveTimer = null; writeNow(); }, 1500);
  }
  function flush() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    writeNow();
  }
  function cancelSave() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; } }

  let rev = 0, cacheRev = -1, lastPrune = 0;
  // Jumlah pemain disimpan, bukan dihitung ulang. Object.keys() di setiap event membuat
  // larik ribuan elemen hanya untuk dibuang; di siaran ramai itu sampah yang terus bertambah.
  let count = Object.keys(s.players).length;
  const cache = new Map();
  function touchRev() { rev++; }
  function cached(key, build) {
    if (cacheRev !== rev) { cache.clear(); cacheRev = rev; }
    if (!cache.has(key)) cache.set(key, build());
    return cache.get(key);
  }
  function prune(now) {
    for (const [id, p] of Object.entries(s.players)) if (now - p.lastActive > playerTtlMs) delete s.players[id];
    count = Object.keys(s.players).length;
    if (count <= MAX_PLAYERS) return;
    const keep = Math.floor(MAX_PLAYERS * 0.75);
    const list = Object.values(s.players).sort((a, b) => (b.coins + b.chats + b.likes) - (a.coins + a.chats + a.likes) || b.lastActive - a.lastActive);
    for (let i = keep; i < list.length; i++) delete s.players[list[i].id];
    count = Object.keys(s.players).length;
  }

  const titleFor = (coins) => [...sortedTitles].reverse().find((t) => coins >= t.minCoins)?.label || '';

  function touch(user) {
    const now = Date.now();
    let p = s.players[user.id];
    const isNew = !p || now - p.lastActive > playerTtlMs;
    if (!p) {
      p = s.players[user.id] = { id: user.id, name: user.name, avatar: user.avatar, coins: 0, likes: 0, gifts: 0, chats: 0, follows: 0, shares: 0, title: titleFor(0), joinedAt: now, lastActive: now };
      count++;
      if (count > MAX_PLAYERS || now - lastPrune > 60000) { lastPrune = now; prune(now); }
    }
    p.name = user.name || p.name;
    if (user.avatar) p.avatar = user.avatar;
    p.lastActive = now;
    touchRev();
    save();
    return { player: p, isNew };
  }

  /** Tambah satu metrik; mengembalikan target yang baru tercapai. */
  function bump(metric, n) {
    s.totals[metric] = (s.totals[metric] || 0) + n;
    touchRev();
    const hits = [];
    for (const g of s.goals) {
      if (g.metric !== metric) continue;
      const step = Math.floor(s.totals[metric] / g.every);
      if (step > g.reached) { g.reached = step; hits.push({ goal: g.id, label: g.label, value: step * g.every }); }
    }
    save();
    return hits;
  }

  /** Tambahkan koin ke pengirim gift; mengembalikan gelar baru kalau dia baru naik peringkat. */
  function addCoins(p, coins) {
    p.coins += coins;
    p.gifts += 1;
    touchRev();
    const t = titleFor(p.coins);
    const up = t && t !== p.title ? t : null;
    p.title = t;
    return up;
  }

  const view = (p, rank) => ({ id: p.id, name: p.name, avatar: p.avatar, coins: p.coins, title: p.title, rank });

  function top(n = 10) {
    return cached(`top:${n}`, () => Object.values(s.players).filter((p) => p.coins > 0).sort((a, b) => b.coins - a.coins).slice(0, n).map((p, i) => view(p, i + 1)));
  }

  const BOARD_METRIC = {
    like: (p) => Number(p.likes) || 0,
    comment: (p) => Number(p.chats) || 0,
    gift: (p) => Number(p.coins) || 0,
    follow: (p) => Number(p.follows) || 0,
    share: (p) => Number(p.shares) || 0,
    active: (p) => (Number(p.likes) || 0) + (Number(p.chats) || 0) + (Number(p.gifts) || 0),
  };
  /** Papan peringkat untuk satu kategori statistik live, nilai tertinggi lebih dulu. */
  function topBy(metric, n = 5) {
    const valueOf = BOARD_METRIC[metric];
    if (!valueOf) return [];
    return cached(`by:${metric}:${n}`, () => Object.values(s.players).map((p) => ({ p, value: valueOf(p) })).filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value).slice(0, n)
      .map(({ p, value }, i) => ({ id: p.id, name: p.name, value, rank: i + 1 })));
  }

  function pushRecent(item) {
    if (!item) return;
    s.recent = [item, ...(s.recent || [])].slice(0, 12);
    touchRev();
    save();
  }

  function active(max = 300) {
    const cutoff = Date.now() - playerTtlMs;
    const ranks = new Map(top(3).map((p) => [p.id, p.rank]));
    return cached(`active:${max}`, () => Object.values(s.players).filter((p) => p.lastActive >= cutoff)
      .sort((a, b) => b.lastActive - a.lastActive).slice(0, max).map((p) => view(p, ranks.get(p.id) || 0)));
  }

  function goalsView() {
    return s.goals.map((g) => {
      const value = s.totals[g.metric] || 0;
      return { id: g.id, label: g.label, value, target: (g.reached + 1) * g.every, progress: (value % g.every) / g.every };
    });
  }

  function reset() { s = blank(); count = 0; touchRev(); save(); }

  function csv() {
    const rows = Object.values(s.players).filter((p) => p.coins > 0 || p.chats > 0).sort((a, b) => b.coins - a.coins);
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    return '﻿Peringkat,ID,Nama,Koin,Gift,Suka,Komentar,Gelar\n' +
      rows.map((p, i) => [i + 1, p.id, p.name, p.coins, p.gifts, p.likes, p.chats, p.title].map(q).join(',')).join('\n');
  }

  return {
    get data() { return s; },
    get recent() { return s.recent || []; },
    touch, bump, addCoins, top, topBy, pushRecent, active, goalsView, reset, csv, save, flush, cancelSave,
    setViewers(n) { s.viewers = n; },
    rankOf(id) { return top(3).find((p) => p.id === id)?.rank || 0; },
  };
}
