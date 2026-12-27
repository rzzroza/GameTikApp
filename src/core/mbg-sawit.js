// MBG vs SAWIT: dua warung, komentar apa saja dapat makanan atau sawit. Tanpa ronde, tanpa pemenang.
// Aturan murni tanpa I/O; jam, file, dan acak disuntikkan dari luar.

import fs from 'node:fs';
import path from 'node:path';
import { plain } from './normalize.js';

export const GIFT_ACTIONS = ['portion', 'double', 'special', 'sabotage'];
export const DEFAULT_WEIGHTS = [1, 2, 3, 4, 5, 10];

const MAX_PLAYERS = 4000;
const MAX_RECENT = 12;
const MAX_FEED = 10;
const MAX_GIFTS = 20;

/** Rapikan daftar gift custom dari panel host: nama, ID, aksi, nilai. */
export function sanitizeGifts(list, fallback = []) {
  const src = Array.isArray(list) ? list : fallback;
  const out = [];
  for (const raw of src) {
    if (!raw || typeof raw !== 'object') continue;
    const name = String(raw.name || '').trim().slice(0, 60);
    if (!name) continue;
    const action = GIFT_ACTIONS.includes(raw.action) ? raw.action : 'portion';
    const amount = Math.min(100, Math.max(1, Math.floor(Number(raw.amount ?? raw.value) || 1)));
    const id = String(raw.id || '').trim().slice(0, 40);
    const label = String(raw.label || name).trim().slice(0, 60) || name;
    out.push({ id, name, action, amount, label });
    if (out.length >= MAX_GIFTS) break;
  }
  return out;
}

export function loadMbgSawitContent(themeDir) {
  const dir = path.join(themeDir, 'content');
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const menu = read('menu.json');
  if (!Array.isArray(menu) || !menu.length) throw new Error('MBG vs SAWIT: menu kosong');
  const raw = read('game.json');
  const weights = (Array.isArray(raw.weights) ? raw.weights : DEFAULT_WEIGHTS).map(Number).filter((n) => Number.isFinite(n) && n > 0);
  return {
    menu: menu.map((m) => String(m).trim()).filter(Boolean),
    config: {
      weights: weights.length ? weights : [...DEFAULT_WEIGHTS],
      gifts: sanitizeGifts(raw.gifts, []),
    },
  };
}

/** Kata kunci pemilih warung di dalam komentar. */
export function matchStall(text) {
  const t = ` ${plain(text || '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  const mbg = t.indexOf(' mbg ');
  const sawit = t.indexOf(' sawit ');
  if (mbg < 0 && sawit < 0) return '';
  if (mbg < 0) return 'sawit';
  if (sawit < 0) return 'mbg';
  return mbg <= sawit ? 'mbg' : 'sawit';
}
export const stallKeyword = (text) => Boolean(matchStall(text));

export function createMbgSawit({ menu, config, now = Date.now, rng = Math.random, onChange, onSpeak } = {}) {
  if (!Array.isArray(menu) || !menu.length) throw new Error('MBG vs SAWIT: menu kosong');
  const weightsInput = (Array.isArray(config?.weights) && config.weights.length ? config.weights : DEFAULT_WEIGHTS)
    .map(Number).filter((n) => Number.isFinite(n) && n > 0);
  const cfg = {
    weights: weightsInput.length ? weightsInput : [...DEFAULT_WEIGHTS],
    gifts: sanitizeGifts(config?.gifts, []),
  };

  let paused = false;
  let pausedAt = 0;
  let seq = 0;
  let lastPrune = 0;
  let stalls, players, recent, feed, assistant, sawitSeller, totalChats, totalGifts;
  let topsCache = null;
  resetData();

  const pick = (list) => list[Math.floor((typeof rng === 'function' ? rng() : 0) * list.length) % list.length];
  function notify() { try { onChange?.(state()); } catch (e) { console.error('[mbg-sawit] onChange', e); } }
  function speak(text) { try { onSpeak?.(text, { about: 'game' }); } catch {} }

  function blankStalls() {
    const sawitWeights = Object.fromEntries(cfg.weights.map((w) => [String(w), 0]));
    return {
      mbg: { label: 'MBG', items: 0, menus: {} },
      sawit: { label: 'SAWIT', items: 0, kg: 0, weights: sawitWeights },
    };
  }
  function resetData() {
    seq = 0;
    lastPrune = 0;
    stalls = blankStalls();
    players = new Map();
    recent = [];
    feed = [];
    assistant = null;
    sawitSeller = null;
    totalChats = 0;
    totalGifts = 0;
    topsCache = null;
  }
  // Top gifters and commenters in one pass, cached until players change: avoids sorting 4000 players on every event/state.
  function topLists() {
    if (topsCache) return topsCache;
    const gift = [], chat = [];
    const insert = (list, p, score, key) => {
      let i = 0;
      while (i < list.length && (list[i][key] > score || (list[i][key] === score && list[i].name.localeCompare(p.name) <= 0))) i++;
      if (i < 8) list.splice(i, 0, { id: p.id, name: p.name, coins: p.coins, gifts: p.gifts, chats: p.chats, side: p.side, [key]: score });
      if (list.length > 8) list.length = 8;
    };
    for (const p of players.values()) {
      if (p.coins > 0) insert(gift, p, p.coins, 'coins');
      if (p.chats > 0) insert(chat, p, p.chats, 'chats');
    }
    return (topsCache = { gift, chat });
  }
  function pushFeed(kind, text) {
    feed.unshift({ at: now(), kind, text: String(text || '').slice(0, 120) });
    if (feed.length > MAX_FEED) feed.length = MAX_FEED;
  }
  function pushRecent(entry) {
    recent.push({ seq: ++seq, at: now(), ...entry });
    if (recent.length > MAX_RECENT) recent.splice(0, recent.length - MAX_RECENT);
  }

  function prune() {
    const cutoff = now() - 2 * 3600_000;
    for (const [id, p] of players) if (p.lastAt < cutoff) players.delete(id);
    if (players.size <= MAX_PLAYERS) return;
    const keep = Math.floor(MAX_PLAYERS * 0.75);
    const list = [...players.values()].sort((a, b) => (b.chats + b.coins) - (a.chats + a.coins) || a.lastAt - b.lastAt);
    for (let i = keep; i < list.length; i++) players.delete(list[i].id);
  }
  function getPlayer(user) {
    const id = String(user?.id || '');
    if (!id) return null;
    let p = players.get(id);
    const t = now();
    if (!p) {
      p = { id, name: String(user.name || 'Penonton').slice(0, 60), side: '', chats: 0, coins: 0, gifts: 0, lastAt: t };
      players.set(id, p);
      if (players.size > MAX_PLAYERS) prune();
    } else {
      const name = String(user.name || '').trim();
      if (name) p.name = name.slice(0, 60);
    }
    p.lastAt = t;
    topsCache = null;
    if (t - lastPrune > 60_000) { lastPrune = t; prune(); }
    return p;
  }

  function addMbg(label) {
    const name = label || pick(menu);
    stalls.mbg.menus[name] = (stalls.mbg.menus[name] || 0) + 1;
    stalls.mbg.items++;
    return { side: 'mbg', label: name, kg: 0 };
  }
  function addSawit({ weight, label } = {}) {
    const w = weight && cfg.weights.includes(Number(weight)) ? Number(weight) : pick(cfg.weights);
    const name = label || pick(['Sawit', 'Minyak']);
    const key = String(w);
    stalls.sawit.weights[key] = (stalls.sawit.weights[key] || 0) + 1;
    stalls.sawit.items++;
    stalls.sawit.kg += w;
    return { side: 'sawit', label: `${name} ${w} kg`, kg: w };
  }
  function removeMbg(n) {
    let removed = 0;
    while (removed < n && stalls.mbg.items > 0) {
      const live = Object.keys(stalls.mbg.menus).filter((k) => stalls.mbg.menus[k] > 0);
      if (!live.length) break;
      const k = pick(live);
      stalls.mbg.menus[k]--;
      if (!stalls.mbg.menus[k]) delete stalls.mbg.menus[k];
      stalls.mbg.items--;
      removed++;
    }
    return removed;
  }
  function removeSawit(n) {
    let removed = 0;
    while (removed < n && stalls.sawit.items > 0) {
      const live = Object.keys(stalls.sawit.weights).filter((k) => stalls.sawit.weights[k] > 0);
      if (!live.length) break;
      const k = pick(live);
      const w = Number(k) || 0;
      stalls.sawit.weights[k]--;
      stalls.sawit.items--;
      stalls.sawit.kg = Math.max(0, stalls.sawit.kg - w);
      removed++;
    }
    return removed;
  }
  function grant(side, p, { count = 1, special = false, action = 'gift' } = {}) {
    const labels = [];
    const specialWeight = Math.max(...cfg.weights);
    for (let i = 0; i < count; i++) {
      const it = side === 'mbg'
        ? addMbg(special ? 'Paket Spesial' : undefined)
        : addSawit(special ? { weight: specialWeight, label: 'Minyak Spesial' } : undefined);
      pushRecent({ ...it, user: p.name, action });
      labels.push(it.label);
    }
    return labels;
  }

  function refreshRoles() {
    topsCache = null;
    const tops = topLists();
    const topGifter = tops.gift[0] || null;
    const nextAssistant = topGifter ? { id: topGifter.id, name: topGifter.name, coins: topGifter.coins } : null;
    if ((nextAssistant?.id || '') !== (assistant?.id || '')) {
      const had = assistant;
      assistant = nextAssistant;
      if (assistant) {
        pushFeed('role', `Asisten baru: ${assistant.name} (${assistant.coins} koin gift)`);
        speak(had ? `Asisten berganti, sekarang ${assistant.name}!` : `Asisten live kita, ${assistant.name}!`);
      }
    } else if (assistant && topGifter) {
      assistant.coins = topGifter.coins;
      assistant.name = topGifter.name;
    }

    const topSawit = tops.chat[0] || null;
    const nextSeller = topSawit ? { id: topSawit.id, name: topSawit.name, chats: topSawit.chats } : null;
    if ((nextSeller?.id || '') !== (sawitSeller?.id || '')) {
      const had = sawitSeller;
      sawitSeller = nextSeller;
      if (sawitSeller) {
        pushFeed('role', `Penjual SAWIT baru: ${sawitSeller.name} (${sawitSeller.chats} komentar)`);
        speak(had ? `Penjual SAWIT berganti, sekarang ${sawitSeller.name}!` : `Penjual SAWIT kita, ${sawitSeller.name}!`);
      }
    } else if (sawitSeller && topSawit) {
      sawitSeller.chats = topSawit.chats;
      sawitSeller.name = topSawit.name;
    }
  }

  function applyGift(p, g) {
    if (!p.side) {
      p.side = 'mbg';
      pushFeed('join', `${p.name} masuk Warung MBG`);
    }
    const sideLabel = p.side.toUpperCase();
    if (g.action === 'sabotage') {
      const opp = p.side === 'mbg' ? 'sawit' : 'mbg';
      const removed = opp === 'mbg' ? removeMbg(g.amount) : removeSawit(g.amount);
      pushFeed('sabotage', `${p.name} sabotase Warung ${opp.toUpperCase()}: kurang ${removed} item`);
      return `${p.name} kirim ${g.label || g.name}. Warung ${opp.toUpperCase()} kena sabotase, kurang ${removed} item!`;
    }
    const count = g.action === 'double' ? g.amount * 2 : g.amount;
    const special = g.action === 'special';
    grant(p.side, p, { count, special, action: 'gift' });
    pushFeed('gift', `${p.name} kirim ${g.label || g.name}: Warung ${sideLabel} dapat ${count} ${p.side === 'mbg' ? 'porsi' : 'item'}`);
    return `${p.name} kirim ${g.label || g.name}. Warung ${sideLabel} dapat ${count} ${p.side === 'mbg' ? 'porsi' : 'item'}!`;
  }

  function ingest(ev) {
    if (paused || !ev) return false;
    if (ev.kind === 'chat') {
      const p = getPlayer(ev.user);
      if (!p) return false;
      const side = matchStall(ev.text);
      if (side && p.side !== side) {
        const had = p.side;
        p.side = side;
        pushFeed('join', `${p.name} ${had ? 'pindah ke' : 'masuk'} Warung ${side.toUpperCase()}`);
      }
      if (!p.side) return false;
      p.chats++;
      totalChats++;
      topsCache = null;
      const it = p.side === 'mbg' ? addMbg() : addSawit();
      pushRecent({ ...it, user: p.name, action: 'chat' });
      refreshRoles();
      notify();
      return true;
    }
    if (ev.kind === 'gift') {
      const p = getPlayer(ev.user);
      if (!p) return false;
      const gift = ev.gift || {};
      const id = String(gift.id || '').trim();
      const name = plain(gift.name || '');
      const count = Math.max(1, Number(ev.count) || 1);
      const coins = Math.max(0, Number(ev.total) || (Number(gift.unitCoins ?? gift.coins) || 1) * count);
      p.coins += coins;
      p.gifts += count;
      totalGifts += count;
      topsCache = null;
      const found = cfg.gifts.find((g) => (id && g.id && String(g.id) === id) || (name && plain(g.name) === name));
      const line = found ? applyGift(p, found) : '';
      refreshRoles();
      if (line) speak(line);
      notify();
      return true;
    }
    return false;
  }

  function state() {
    const menus = {};
    for (const [k, v] of Object.entries(stalls.mbg.menus)) if (v > 0) menus[k] = v;
    const weights = {};
    for (const [k, v] of Object.entries(stalls.sawit.weights)) if (v > 0) weights[k] = v;
    const tops = topLists();
    const topGifters = tops.gift.map((p) => ({ id: p.id, name: p.name, coins: p.coins, gifts: p.gifts }));
    const topCommenters = tops.chat.map((p) => ({ id: p.id, name: p.name, chats: p.chats, side: p.side }));
    return {
      kind: 'mbg-sawit',
      paused,
      now: paused ? pausedAt : now(),
      seq,
      stalls: {
        mbg: { key: 'mbg', label: stalls.mbg.label, items: stalls.mbg.items, menus },
        sawit: { key: 'sawit', label: stalls.sawit.label, items: stalls.sawit.items, kg: stalls.sawit.kg, weights },
      },
      assistant: assistant ? { ...assistant } : null,
      sawitSeller: sawitSeller ? { ...sawitSeller } : null,
      gifts: cfg.gifts.map((g) => ({ ...g })),
      recent: recent.map((r) => ({ ...r })),
      feed: feed.map((f) => ({ ...f })),
      totals: {
        mbg: stalls.mbg.items,
        sawit: stalls.sawit.items,
        sawitKg: stalls.sawit.kg,
        chats: totalChats,
        comments: totalChats,
        gifts: totalGifts,
        players: players.size,
      },
      topGifters,
      topCommenters,
    };
  }

  function reset() {
    resetData();
    paused = false;
    notify();
    return true;
  }
  function setGifts(list) {
    cfg.gifts = sanitizeGifts(list, []);
    notify();
    return cfg.gifts.map((g) => ({ ...g }));
  }
  function pause() {
    if (paused) return false;
    paused = true;
    pausedAt = now();
    notify();
    return true;
  }
  function resume() {
    if (!paused) return false;
    paused = false;
    notify();
    return true;
  }

  return { state, ingest, start() {}, reset, setGifts, pause, resume, destroy() {}, config: cfg };
}
