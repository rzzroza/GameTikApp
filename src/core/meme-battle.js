// Meme Battle: pure game rules + autopilot state machine (no I/O; clock, timers and random injected).

import fs from 'node:fs';
import path from 'node:path';

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function parseVote(text) {
  const t = String(text || '').trim();
  const m = /^(?:(?:pilih|nomor|no\.?)\s*)?#?\s*([1-9])(?:\s*[.!])?(?:\s+(?:ya|yah|dong|deh|kak|min))?$/i.exec(t);
  return m ? Number(m[1]) : 0;
}

export const DEFAULT_CONFIG = {
  prepMs: 3000,
  voteMs: 20000,
  resultMs: 5000,
  rankingMs: 12000,
  rounds: 3,
  cardsPerRound: 4,
  extraCards: 1,
  gifts: {
    shuffle: { ids: ['5655'], names: ['rose', 'mawar'], label: 'Rose' },
    extraCard: { ids: ['5487'], names: ['finger heart', 'fingerheart', 'jari hati'], label: 'Finger Heart' },
  },
};

const ROUND_LINES = [
  (n) => `Ronde ${n} dimulai! Siapkan pilihan paling lucumu ya!`,
  (n) => `Ayo masuk ronde ${n}! Baca situasinya baik-baik, lalu pilih kartu favoritmu!`,
  (n) => `Ronde ${n}, mulai! Jangan bingung, pilih yang paling bikin ketawa aja!`,
];
const NEXT_ROUND_LINES = [
  (n) => `Ronde ${n} dimulai! Masih semangat kan? Ayo vote lagi!`,
  (n) => `Naik ke ronde ${n}! Situasinya makin seru, jangan sampai kelewatan!`,
];
const NEW_MATCH_LINES = [
  () => 'Match baru dimulai! Ronde satu, ayo tunjukkan pilihan paling kocak!',
  () => 'Match seru berikutnya dimulai! Ronde satu, siap-siap vote ya!',
];
const RANK_LINES = [
  (name, pts) => `Peringkat match sudah keluar! Juara pertama ${name} dengan ${pts} poin. Selamat ya!`,
  (name, pts) => `Match selesai! Juara kita ${name}, kumpulin ${pts} poin. Keren banget!`,
];

function normalizeConfig(base, override = {}) {
  const out = { ...base, ...override };
  out.rounds = Math.max(1, Number(override.rounds ?? override.roundsPerMatch ?? base.rounds) || 3);
  out.roundsPerMatch = out.rounds;
  out.cardsPerRound = Math.max(2, Number(override.cardsPerRound) || 4);
  out.extraCards = Math.max(0, Number(override.extraCards ?? base.extraCards ?? 1));
  out.gifts = { ...base.gifts, ...(override.gifts || {}) };
  return out;
}

export function loadMemeBattleContent(themeDir) {
  const dir = path.join(themeDir, 'content');
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  return { situations: read('situations.json'), cards: read('cards.json'), config: normalizeConfig(DEFAULT_CONFIG, read('game.json')) };
}

export function createMemeBattle({ situations, cards, config, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, rng = null, onChange, onSpeak } = {}) {
  if (!Array.isArray(situations) || !situations.length) throw new Error('Meme Battle: situations kosong');
  if (!Array.isArray(cards) || !cards.length) throw new Error('Meme Battle: cards kosong');
  const cfg = normalizeConfig(DEFAULT_CONFIG, config || {});
  const needCards = cfg.cardsPerRound;
  const maxCards = needCards + cfg.extraCards;
  const usedKeys = Object.keys(cfg.gifts);
  const levels = [...new Set(situations.map((s) => s.level).filter((x) => Number.isFinite(x)))].sort((a, b) => a - b);

  let timer = null;
  let pausedLeft = 0;
  let pausedAt = 0;
  let st = fresh();
  const points = new Map(); // userId -> { id, name, points }
  const currentVotes = new Map(); // userId -> { cardId, user }
  let cardBag = [];
  const situationBags = new Map(); // level key -> remaining situations
  let lastSituationId = null;
  let usedOptionIds = new Set();

  const pick = (list) => list[typeof rng === 'function' ? Math.floor(rng() * list.length) % list.length : 0];
  function shuffle(list) {
    const out = [...list];
    if (typeof rng === 'function') for (let j = out.length - 1; j > 0; j--) { const k = Math.floor(rng() * (j + 1)); [out[j], out[k]] = [out[k], out[j]]; }
    return out;
  }

  function fresh() {
    return {
      phase: 'idle', paused: false, matchNo: 1, round: 1, roundNo: 0, situation: null, cards: [], counts: [],
      usedGifts: Object.fromEntries(usedKeys.map((k) => [k, false])), phaseEndsAt: null, lastResult: null,
      feed: [],
    };
  }

  function feedback(kind, text) {
    st.feed.unshift({ text: String(text || '').slice(0, 80), kind, at: now() });
    if (st.feed.length > 8) st.feed.length = 8;
  }

  function pickSituation() {
    const level = levels.length ? levels[(st.round - 1) % levels.length] : null;
    const key = String(level ?? 'all');
    const matches = situations.filter((s) => level == null || s.level === level);
    const usable = matches.filter((s) => !Array.isArray(s.options) || s.options.length >= needCards);
    const pool = usable.length ? usable : (matches.length ? matches : situations);
    let bag = situationBags.get(key);
    if (!bag || !bag.length) {
      bag = shuffle(pool);
      if (bag.length > 1 && bag[0].id === lastSituationId) [bag[0], bag[1]] = [bag[1], bag[0]];
      situationBags.set(key, bag);
    }
    const chosen = bag.shift();
    lastSituationId = chosen.id;
    return { ...chosen };
  }

  function dealGeneric(n, exclude = []) {
    const out = [];
    const used = new Set(exclude);
    while (out.length < n) {
      cardBag = cardBag.filter((c) => !used.has(c.id));
      if (!cardBag.length) cardBag = shuffle(cards.filter((c) => !used.has(c.id)).map((c) => ({ ...c })));
      const card = cardBag.shift();
      if (!card) break;
      used.add(card.id);
      out.push({ ...card });
    }
    return out;
  }

  function dealCards(n, exclude = []) {
    const options = Array.isArray(st.situation?.options) && st.situation.options.length >= needCards ? st.situation.options : null;
    if (!options) return dealGeneric(n, exclude);
    const blocked = new Set([...exclude, ...usedOptionIds]);
    const out = [];
    const pool = shuffle(options.filter((o) => !blocked.has(o.id)).map((o) => ({ ...o })));
    while (out.length < n && pool.length) {
      const card = pool.shift();
      usedOptionIds.add(card.id);
      out.push({ id: card.id, text: card.text });
    }
    if (out.length < n) {
      // Custom content with too few options falls back to the generic card pool rather than duplicating a card.
      const ids = new Set([...exclude, ...out.map((c) => c.id)]);
      out.push(...dealGeneric(n - out.length, [...ids]));
    }
    return out;
  }

  function arm(ms, fn) {
    if (timer != null) clearTimer(timer);
    timer = setTimer(() => { timer = null; fn(); }, ms);
  }
  function disarm() { if (timer != null) { clearTimer(timer); timer = null; } }
  function speak(text, meta = {}) { try { onSpeak?.(text, meta); } catch {} }
  function notify() { try { onChange?.(state()); } catch (e) { console.error('[meme-battle] onChange', e); } }

  function ranking() {
    const list = [...points.values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    let prev = null, prevRank = 0;
    return list.map((p, i) => { const rank = p.points === prev ? prevRank : i + 1; prev = p.points; prevRank = rank; return { id: p.id, name: p.name, points: p.points, rank }; });
  }
  function scores() { return Object.fromEntries([...points.values()].map((p) => [p.id, { ...p }])); }

  function state() {
    const rank = ranking();
    const scoreMap = Object.fromEntries([...points.values()].map((p) => [p.id, { ...p }]));
    return {
      phase: st.phase, paused: st.paused, matchNo: st.matchNo, match: st.matchNo, round: st.round, rounds: cfg.rounds,
      situation: st.situation ? { id: st.situation.id, text: st.situation.text, level: st.situation.level } : null,
      cards: st.cards.map((c, i) => ({ ...c, votes: st.counts[i] || 0 })),
      counts: [...st.counts],
      totalVotes: st.counts.reduce((a, b) => a + b, 0),
      voterCount: currentVotes.size,
      usedGifts: { ...st.usedGifts },
      gifts: Object.fromEntries(Object.entries(cfg.gifts).map(([k, g]) => [k, { label: g.label || k, names: g.names || [], ids: g.ids || [], used: Boolean(st.usedGifts[k]) }])),
      needCards, maxCards, phaseEndsAt: st.phaseEndsAt, now: st.paused ? pausedAt : now(),
      timings: { prepMs: cfg.prepMs, voteMs: cfg.voteMs, resultMs: cfg.resultMs, rankingMs: cfg.rankingMs },
      lastResult: st.lastResult && { ...st.lastResult },
      feed: st.feed.map((f) => ({ ...f })),
      lastRanking: rank,
      scores: scoreMap,
      totalPoints: [...points.values()].reduce((a, p) => a + p.points, 0),
    };
  }

  function startPrep(round) {
    st.phase = 'prep';
    st.round = round;
    st.roundNo++;
    st.situation = pickSituation();
    cardBag = [];
    usedOptionIds = new Set();
    st.cards = dealCards(needCards);
    st.counts = st.cards.map(() => 0);
    st.usedGifts = Object.fromEntries(usedKeys.map((k) => [k, false]));
    st.feed = [];
    currentVotes.clear();
    st.lastResult = null;
    st.phaseEndsAt = now() + cfg.prepMs;
    arm(cfg.prepMs, startVote);
    notify();
  }

  function startVote(ms = cfg.voteMs) {
    st.phase = 'vote';
    st.phaseEndsAt = now() + ms;
    arm(ms, finishVote);
    notify();
  }

  function finishVote() {
    disarm();
    const max = Math.max(0, ...st.counts);
    const winnerIds = max > 0 ? st.cards.filter((_, i) => st.counts[i] === max).map((c) => c.id) : [];
    const winners = new Set(winnerIds);
    const awarded = [];
    for (const [uid, v] of currentVotes) {
      if (!winners.has(v.cardId)) continue;
      const rec = points.get(uid) || { id: uid, name: v.user.name, points: 0 };
      rec.points += 1;
      rec.name = v.user.name;
      points.set(uid, rec);
      awarded.push(uid);
    }
    currentVotes.clear();
    const r = {
      wave: st.round, round: st.round, counts: [...st.counts],
      cards: st.cards.map((c, i) => ({ ...c, votes: st.counts[i] || 0, winner: winnerIds.includes(c.id) })),
      winnerIds, tied: winnerIds.length > 1, noVotes: max === 0, awarded,
    };
    st.lastResult = r;
    st.phase = 'result';
    st.phaseEndsAt = now() + cfg.resultMs;
    arm(cfg.resultMs, afterResult);
    speak(resultLine(r), { about: 'result' });
    notify();
  }

  function resultLine(r) {
    if (r.noVotes) return pick([
      `Ronde ${r.round} selesai. Belum ada yang vote, nggak apa-apa, kita ramaiin lagi ya!`,
      `Ronde ${r.round} selesai tanpa suara. Tenang, ronde berikutnya pasti lebih seru!`,
    ]);
    const winners = r.cards.map((c, i) => ({ ...c, no: i + 1 })).filter((c) => c.winner);
    if (r.tied) {
      const names = winners.map((c) => `nomor ${c.no}, ${c.text}`).join('; dan ');
      return pick([`Seri! Kartu ${names} sama-sama menang. Semua yang vote dapat satu poin!`, `Wah seri! Kartu ${names} sama kuat. Pemilihnya dapat satu poin semua!`]);
    }
    const w = winners[0];
    return pick([
      `Kartu nomor ${w.no} menang! ${w.text}. Selamat buat yang vote benar, dapat satu poin!`,
      `Yeay, kartu nomor ${w.no} juara! ${w.text}. Yang milih ini dapat satu poin!`,
    ]);
  }

  function afterResult() {
    disarm();
    if (st.round < cfg.rounds) {
      const next = st.round + 1;
      startPrep(next);
      speak(pick(NEXT_ROUND_LINES)(next), { about: 'round' });
      return;
    }
    st.phase = 'ranking';
    st.phaseEndsAt = now() + cfg.rankingMs;
    const top = ranking();
    arm(cfg.rankingMs, () => newMatch(true));
    speak(top.length ? pick(RANK_LINES)(top[0].name, top[0].points) : 'Peringkat selesai! Belum ada poin di match ini, ayo coba lagi ya!', { about: 'ranking' });
    notify();
  }

  function newMatch(auto = false) {
    disarm();
    pausedLeft = 0;
    points.clear();
    currentVotes.clear();
    cardBag = [];
    usedOptionIds = new Set();
    const prevMatch = st.matchNo;
    st = fresh();
    st.matchNo = auto ? prevMatch + 1 : prevMatch;
    startPrep(1);
    speak(pick(NEW_MATCH_LINES)(), { about: 'round' });
  }

  function giftEffect(gift) {
    const id = String(gift.id || '').trim();
    const name = plain(gift.name);
    for (const [effect, g] of Object.entries(cfg.gifts)) {
      if (id && (g.ids || []).map(String).includes(id)) return effect;
      if (name && (g.names || []).map(plain).includes(name)) return effect;
    }
    return null;
  }

  function ingest(ev) {
    if (st.paused) return false;
    if (!ev || (ev.kind !== 'chat' && ev.kind !== 'gift')) return false;
    const user = { id: String(ev.user?.id || ''), name: String(ev.user?.name || 'Penonton').slice(0, 60) };
    if (!user.id) return false;

    if (ev.kind === 'chat') {
      if (st.phase !== 'vote') return false;
      const m = parseVote(ev.text);
      if (!m) return false;
      const idx = m - 1;
      if (idx >= st.cards.length) {
        feedback('invalid', `${user.name}: kartu ${m} tidak ada di ronde ini`);
        notify();
        return false;
      }
      if (currentVotes.has(user.id)) {
        feedback('duplicate', `${user.name}: sudah vote, pilihmu tercatat di kartu ${st.cards.findIndex((c) => c.id === currentVotes.get(user.id).cardId) + 1}`);
        notify();
        return false;
      }
      currentVotes.set(user.id, { cardId: st.cards[idx].id, user });
      st.counts[idx]++;
      feedback('vote', `${user.name} memilih kartu ${m}`);
      notify();
      return true;
    }

    if (st.phase !== 'vote') return false;
    const effect = giftEffect(ev.gift || {});
    if (!effect || !(effect in cfg.gifts) || st.usedGifts[effect]) return false;
    if (effect === 'shuffle') {
      st.cards = dealCards(needCards, st.cards.map((c) => c.id));
      st.counts = st.cards.map(() => 0);
      currentVotes.clear();
      st.usedGifts.shuffle = true;
      startVote();
      speak(pick([
        `${cfg.gifts.shuffle.label || 'Rose'} dari ${user.name}. Semua kartu diganti dan vote diulang. Ayo pilih lagi ya!`,
        `Wah, ${cfg.gifts.shuffle.label || 'Rose'} dari ${user.name}! Kartu baru sudah datang, vote mulai dari awal lagi!`,
      ]), { about: 'giftEffect' });
      return true;
    }
    if (effect === 'extraCard') {
      if (st.cards.length >= maxCards) return false;
      const extra = dealCards(1, st.cards.map((c) => c.id))[0];
      st.cards.push(extra);
      st.counts.push(0);
      st.usedGifts.extraCard = true;
      speak(pick([
        `${cfg.gifts.extraCard.label || 'Finger Heart'} dari ${user.name}. Kartu kelima masuk! Vote tetap lanjut ya!`,
        `Makasih ${user.name}! ${cfg.gifts.extraCard.label || 'Finger Heart'} membuka kartu kelima. Jangan lupa pilih nomor lima!`,
      ]), { about: 'giftEffect' });
      notify();
      return true;
    }
    return false;
  }

  function start() {
    if (st.phase !== 'idle') return;
    disarm();
    startPrep(1);
    speak(pick(ROUND_LINES)(1), { about: 'round' });
  }

  function pause() {
    if (st.paused || st.phase === 'idle') return false;
    disarm();
    pausedLeft = st.phaseEndsAt ? Math.max(0, st.phaseEndsAt - now()) : 0;
    pausedAt = now();
    st.paused = true;
    notify();
    return true;
  }

  function resume() {
    if (!st.paused) return false;
    const shift = now() - pausedAt;
    st.paused = false;
    st.phaseEndsAt = (st.phaseEndsAt || now()) + shift;
    if (st.phase === 'prep') arm(pausedLeft, startVote);
    else if (st.phase === 'vote') arm(pausedLeft, finishVote);
    else if (st.phase === 'result') arm(pausedLeft, afterResult);
    else if (st.phase === 'ranking') arm(pausedLeft, () => newMatch(true));
    notify();
    return true;
  }

  function skipPhase() {
    if (st.paused) return;
    if (st.phase === 'idle') return start();
    disarm();
    if (st.phase === 'prep') return startVote();
    if (st.phase === 'vote') return finishVote();
    if (st.phase === 'result') return afterResult();
    if (st.phase === 'ranking') return newMatch(false);
  }

  function destroy() { disarm(); }

  return { state, ingest, start, newMatch: () => newMatch(false), skipPhase, pause, resume, destroy, config: cfg };
}
