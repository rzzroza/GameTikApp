// Meme Battle: pure game rules + autopilot state machine (no I/O; clock, timers and random injected).

import fs from 'node:fs';
import path from 'node:path';

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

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

  let timer = null;
  let st = fresh();
  const points = new Map(); // userId -> { id, name, points }
  const currentVotes = new Map(); // userId -> { cardId, user }
  let cardBag = [];

  function fresh() {
    return {
      phase: 'idle', matchNo: 1, round: 1, roundNo: 0, situation: null, cards: [], counts: [],
      usedGifts: Object.fromEntries(usedKeys.map((k) => [k, false])), phaseEndsAt: null, lastResult: null,
    };
  }

  function pickSituation() {
    const pool = situations.filter((s) => s.id !== st.situation?.id);
    return { ...(rng ? pool[Math.floor(rng() * pool.length) % pool.length] : pool[0]) || situations[0] };
  }

  function dealCards(n, exclude = []) {
    const out = [];
    const used = new Set(exclude);
    while (out.length < n) {
      cardBag = cardBag.filter((c) => !used.has(c.id));
      if (!cardBag.length) {
        const pool = cards.filter((c) => !used.has(c.id)).map((c) => ({ ...c }));
        for (let j = pool.length - 1; j > 0; j--) {
          const k = Math.floor((rng ? rng() : 0.5) * (j + 1));
          [pool[j], pool[k]] = [pool[k], pool[j]];
        }
        cardBag = pool;
      }
      const card = cardBag.shift();
      used.add(card.id);
      out.push({ ...card });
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
    return {
      phase: st.phase, matchNo: st.matchNo, match: st.matchNo, round: st.round, rounds: cfg.rounds,
      situation: st.situation ? { ...st.situation } : null,
      cards: st.cards.map((c, i) => ({ ...c, votes: st.counts[i] || 0 })),
      counts: [...st.counts],
      totalVotes: st.counts.reduce((a, b) => a + b, 0),
      voterCount: currentVotes.size,
      voters: [...currentVotes.values()].map((v) => ({ ...v.user })),
      usedGifts: { ...st.usedGifts },
      gifts: Object.fromEntries(Object.entries(cfg.gifts).map(([k, g]) => [k, { label: g.label || k, names: g.names || [], ids: g.ids || [], used: Boolean(st.usedGifts[k]) }])),
      needCards, maxCards, phaseEndsAt: st.phaseEndsAt, now: now(),
      timings: { prepMs: cfg.prepMs, voteMs: cfg.voteMs, resultMs: cfg.resultMs, rankingMs: cfg.rankingMs },
      lastResult: st.lastResult && { ...st.lastResult },
      lastRanking: ranking(),
      scores: scores(),
      totalPoints: [...points.values()].reduce((a, p) => a + p.points, 0),
    };
  }

  function startPrep(round) {
    st.phase = 'prep';
    st.round = round;
    st.roundNo++;
    st.situation = pickSituation();
    cardBag = [];
    st.cards = dealCards(needCards);
    st.counts = st.cards.map(() => 0);
    st.usedGifts = Object.fromEntries(usedKeys.map((k) => [k, false]));
    currentVotes.clear();
    st.lastResult = null;
    st.phaseEndsAt = null;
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
      round: st.round, counts: [...st.counts],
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
    if (r.noVotes) return `Ronde ${r.round} selesai. Tidak ada yang vote, tidak ada poin.`;
    const names = r.cards.filter((c) => c.winner).map((c) => c.text).join(' dan ');
    return r.tied ? `Seri! ${names} menang.` : `Kartu nomor ${r.counts.indexOf(Math.max(...r.counts)) + 1} menang! ${names}.`;
  }

  function afterResult() {
    disarm();
    if (st.round < cfg.rounds) {
      startPrep(st.round + 1);
      speak(`Ronde ${st.round + 1} dimulai!`, { about: 'round' });
      return;
    }
    st.phase = 'ranking';
    st.phaseEndsAt = now() + cfg.rankingMs;
    const top = ranking();
    arm(cfg.rankingMs, () => newMatch(true));
    speak(top.length ? `Peringkat selesai. Juara: ${top[0].name}, ${top[0].points} poin.` : 'Peringkat selesai. Belum ada poin.', { about: 'ranking' });
    notify();
  }

  function newMatch(auto = false) {
    disarm();
    points.clear();
    currentVotes.clear();
    cardBag = [];
    const prevMatch = st.matchNo;
    st = fresh();
    st.matchNo = auto ? prevMatch + 1 : prevMatch;
    startPrep(1);
    speak('Ronde 1 dimulai!', { about: 'round' });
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
    if (!ev || (ev.kind !== 'chat' && ev.kind !== 'gift')) return false;
    const user = { id: String(ev.user?.id || ''), name: String(ev.user?.name || 'Penonton').slice(0, 60) };
    if (!user.id) return false;

    if (ev.kind === 'chat') {
      if (st.phase !== 'vote') return false;
      const m = /^([1-9])$/.exec(String(ev.text || '').trim());
      if (!m) return false;
      const idx = Number(m[1]) - 1;
      if (idx >= st.cards.length || currentVotes.has(user.id)) return false;
      currentVotes.set(user.id, { cardId: st.cards[idx].id, user });
      st.counts[idx]++;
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
      speak(`${cfg.gifts.shuffle.label || 'Rose'} dari ${user.name}. Semua kartu diganti, vote diulang!`, { about: 'gift' });
      return true;
    }
    if (effect === 'extraCard') {
      if (st.cards.length >= maxCards) return false;
      const extra = dealCards(1, st.cards.map((c) => c.id))[0];
      st.cards.push(extra);
      st.counts.push(0);
      st.usedGifts.extraCard = true;
      speak(`${cfg.gifts.extraCard.label || 'Finger Heart'} dari ${user.name}. Kartu kelima masuk!`, { about: 'gift' });
      notify();
      return true;
    }
    return false;
  }

  function start() {
    if (st.phase !== 'idle') return;
    disarm();
    startPrep(1);
    speak('Ronde 1 dimulai!', { about: 'round' });
  }

  function skipPhase() {
    if (st.phase === 'idle') return start();
    disarm();
    if (st.phase === 'prep') return startVote();
    if (st.phase === 'vote') return finishVote();
    if (st.phase === 'result') return afterResult();
    if (st.phase === 'ranking') return newMatch(false);
  }

  function destroy() { disarm(); }

  return { state, ingest, start, newMatch: () => newMatch(false), skipPhase, destroy, config: cfg };
}
