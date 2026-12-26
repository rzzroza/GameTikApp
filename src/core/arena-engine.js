// Shared wave-arena engine for Serbu Komentar and Arena Neon: timers, enemies, shooting, queues, pause and scores.
// Game-specific geometry, wording and configuration come from the spec passed by each game.

import { readableChat } from './voice.js';

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function createArenaEngine(spec, { config, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, rng = Math.random, onChange, onSpeak } = {}) {
  const cfg = spec.normalizeConfig(spec.defaultConfig, config || {});
  cfg.finalWave = Math.max(1, Math.round(Number(cfg.finalWave) || 5));
  cfg.rankingMs = Math.max(1000, Number(cfg.rankingMs) || 10000);
  const pick = (list) => list[Math.floor(rng() * list.length) % list.length];
  const matchWin = spec.matchWin || [(no, score) => `Match ${no} selesai! Juara dengan skor ${score}. Siap match baru?`];
  const matchLose = spec.matchLose || [(no) => `Match ${no} gagal di gelombang final. Ayo coba lagi!`];

  let timer = null;
  let seq = 0;
  let pausedLeft = 0;
  let pausedAt = 0;
  const players = new Map(); // userId -> { id, name, points, kills, comments, gifts }
  let st = fresh();

  function fresh() {
    return {
      phase: 'idle', paused: false, matchNo: 1, wave: 1, score: 0, [spec.resourceKey]: cfg[spec.resourceMaxKey], waveStartScore: 0,
      finalBossId: null,
      enemies: [], feed: [], pendingGifts: [], recentChats: [], phaseEndsAt: null, lastResult: null,
      fireAcc: 0, autoAcc: 0, warned: false, ...(spec.initialState?.(cfg) || {}),
      totals: { kills: 0, [spec.escapedTotalsKey]: 0, comments: 0, gifts: 0 },
    };
  }

  function arm(ms, fn) {
    if (timer != null) clearTimer(timer);
    timer = setTimer(() => { timer = null; fn(); }, ms);
  }
  function disarm() { if (timer != null) { clearTimer(timer); timer = null; } }
  function speak(text, meta = {}) { try { onSpeak?.(text, meta); } catch {} }
  function notify() { try { onChange?.(state()); } catch (e) { console.error(`[${spec.kind}] onChange`, e); } }

  function feed(text, kind = 'info') {
    st.feed.unshift({ text: String(text || '').slice(0, 80), kind, at: now() });
    if (st.feed.length > 8) st.feed.length = 8;
  }

  function ranking() {
    const list = [...players.values()].filter((p) => p.points > 0).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    let prev = null, prevRank = 0;
    return list.slice(0, 8).map((p, i) => {
      const rank = p.points === prev ? prevRank : i + 1;
      prev = p.points; prevRank = rank;
      return { ...p, rank };
    });
  }
  // Every scorer, sent only during ranking so progression tracks viewers outside the top 8 without bloating live updates.
  function allScores() {
    return Object.fromEntries([...players.values()].filter((p) => p.points > 0).map((p) => [p.id, { id: p.id, name: p.name, points: p.points }]));
  }

  function state() {
    st._now = st.paused ? pausedAt : now();
    return {
      kind: spec.kind, phase: st.phase, paused: st.paused, matchNo: st.matchNo, wave: st.wave, finalWave: cfg.finalWave, score: st.score,
      [spec.resourceKey]: st[spec.resourceKey],
      ...spec.stateExtra(st, cfg, pausedAt, now),
      phaseEndsAt: st.phaseEndsAt, now: st.paused ? pausedAt : now(),
      enemies: st.enemies.map((e) => ({ ...e, user: { ...e.user } })),
      ...spec.units(st, cfg),
      ranking: ranking(),
      ...(st.phase === 'ranking' ? { scores: allScores() } : {}),
      feed: st.feed.map((f) => ({ ...f })),
      totals: { ...st.totals },
      lastResult: st.lastResult ? { ...st.lastResult } : null,
      timings: { waveMs: cfg.waveMs, restMs: cfg.restMs, fireMs: fireEvery(), tickMs: cfg.tickMs, rankingMs: cfg.rankingMs },
      maxEnemies: cfg.maxEnemies,
    };
  }

  function enemyHp() { return cfg.baseEnemyHp + Math.floor((st.wave - 1) / 2); }
  function fireEvery() { return Math.max(40, spec.fireInterval ? spec.fireInterval(st, cfg, now) : cfg.fireMs); }
  function enemySpeed() { return spec.enemySpeed(cfg, st.wave); }
  function recentChatCount() {
    const cut = now() - 10000;
    st.recentChats = st.recentChats.filter((t) => t >= cut);
    return st.recentChats.length;
  }
  function autoEvery() {
    const busy = recentChatCount();
    return Math.max(spec.autoFloor, Math.round((cfg.spawnMs - (st.wave - 1) * spec.autoStep) * (1 + busy * 0.6)));
  }

  function spawn(fields) {
    if (st.phase !== 'wave' || st.enemies.length >= cfg.maxEnemies) return null;
    const e = {
      id: `e${++seq}`, kind: 'chat', label: '', user: { id: '', name: '' }, big: false, auto: false,
      ...spec.spawnDefaults(cfg, rng, st.wave), hp: enemyHp(), maxHp: enemyHp(), color: '#F4E8D7', score: 10, ...fields,
    };
    st.enemies.push(e);
    return e;
  }

  function addPlayer(user, points, field) {
    if (!user?.id) return;
    const rec = players.get(user.id) || { id: user.id, name: user.name || 'Penonton', points: 0, kills: 0, comments: 0, gifts: 0 };
    rec.name = user.name || rec.name;
    rec.points += points;
    if (field) rec[field] = (rec[field] || 0) + 1;
    if (points > 0) rec.kills += 1;
    players.set(user.id, rec);
  }

  function kill(target) {
    st.enemies.splice(st.enemies.indexOf(target), 1);
    st.score += target.score;
    st.totals.kills += 1;
    addPlayer(target.user, target.score);
    feed(spec.killFeed(target), 'kill');
    spec.onKill?.(st, target, cfg, spawn);
  }

  function leak(target) {
    st.enemies.splice(st.enemies.indexOf(target), 1);
    st[spec.resourceKey] = Math.max(0, st[spec.resourceKey] - target.damage);
    st.totals[spec.escapedTotalsKey] += 1;
    feed(spec.leakFeed(target), 'leak');
    if (st[spec.resourceKey] <= 0) return true;
    if (!st.warned && st[spec.resourceKey] <= spec.warnAt) {
      st.warned = true;
      speak(pick(spec.lowLines)(st[spec.resourceKey]), { about: 'game' });
    }
    return false;
  }

  function tick() {
    if (st.phase !== 'wave' || st.paused) return;
    st._now = now();
    const dt = cfg.tickMs / 1000;

    spec.onTick?.(st, dt, cfg, now);
    st.autoAcc += cfg.tickMs;
    if (st.autoAcc >= autoEvery()) {
      st.autoAcc = 0;
      if (recentChatCount() < 6) spawn({ label: pick(cfg.autoComments), color: '#F4E8D7', auto: true });
    }

    for (const e of [...st.enemies]) {
      if (spec.advance(e, dt, cfg) && leak(e)) {
        finishWave('jebol');
        return;
      }
    }

    st.fireAcc += cfg.tickMs;
    const every = fireEvery();
    while (st.fireAcc >= every) {
      st.fireAcc -= every;
      const targets = st.enemies.filter((e) => spec.inRange(e, cfg) && (!spec.canHit || spec.canHit(e, st, cfg))).sort(spec.targetSort);
      if (!targets.length) break;
      const target = targets[0];
      target.hp -= 1;
      if (target.hp <= 0) {
        const wasBoss = target.id === st.finalBossId;
        kill(target);
        if (wasBoss) { st.finalBossId = null; finishWave('selesai'); return; }
      }
    }

    if (now() >= st.phaseEndsAt) { finishWave('selesai'); return; }
    notify();
    arm(cfg.tickMs, tick);
  }

  function startWave(n) {
    disarm();
    st.paused = false;
    pausedLeft = 0;
    st.phase = 'wave';
    st.wave = n;
    st[spec.resourceKey] = cfg[spec.resourceMaxKey];
    st.waveStartScore = st.score;
    st.enemies = [];
    st.feed = [];
    st.lastResult = null;
    st.finalBossId = null;
    st.fireAcc = 0;
    st.autoAcc = 0;
    st.warned = false;
    st.phaseEndsAt = now() + cfg.waveMs;
    speak(pick(spec.waveStart)(n), { about: 'game' });
    if (n >= cfg.finalWave && spec.finalBoss) {
      const boss = spawn(spec.finalBoss(cfg, st));
      if (boss) {
        st.finalBossId = boss.id;
        feed(`${boss.label} masuk! Habisi dia untuk menang match ${st.matchNo}!`, 'gift');
        if (spec.finalLines) speak(pick(spec.finalLines)(st.matchNo), { about: 'game' });
      }
    }
    notify();
    arm(cfg.tickMs, tick);
    flushPendingGifts();
  }

  function flushPendingGifts() {
    if (!st.pendingGifts.length) return;
    const queued = st.pendingGifts.splice(0);
    for (const ev of queued) spawnGift(ev);
    notify();
  }

  function finishWave(reason) {
    disarm();
    const final = st.wave >= cfg.finalWave;
    const win = reason === 'selesai';
    const bonus = win ? 50 + st.wave * 10 + (final ? 200 : 0) : 0;
    st.score += bonus;
    st.enemies = [];
    st.finalBossId = null;
    st.lastResult = {
      wave: st.wave, reason, bonus, score: st.score, matchNo: st.matchNo, final,
      waveScore: st.score - st.waveStartScore, ...spec.resultExtra(st, cfg),
    };
    if (final) {
      st.phase = 'ranking';
      st.phaseEndsAt = now() + cfg.rankingMs;
      speak(win ? pick(matchWin)(st.matchNo, st.score) : pick(matchLose)(st.matchNo), { about: 'ranking' });
      feed(win ? `Match ${st.matchNo} selesai! Skor akhir ${st.score}.` : `Match ${st.matchNo} gagal di gelombang final.`, win ? 'info' : 'leak');
      notify();
      arm(cfg.rankingMs, () => startMatch(st.matchNo + 1));
      return;
    }
    st.phase = 'rest';
    st.phaseEndsAt = now() + cfg.restMs;
    if (reason === 'jebol') speak(pick(spec.waveBreach)(st.wave), { about: 'game' });
    else speak(pick(spec.waveDone)(st.wave, st.score), { about: 'game' });
    feed(spec.finishFeed(reason, st.wave, bonus), reason === 'jebol' ? 'leak' : 'info');
    notify();
    arm(cfg.restMs, () => startWave(final ? st.wave : st.wave + 1));
  }

  function matchBoss(gift) {
    const id = String(gift.id || '').trim();
    const name = plain(gift.name);
    for (const [key, b] of Object.entries(cfg.boss)) {
      if (key === 'other') continue;
      if (id && (b.ids || []).map(String).includes(id)) return { key, ...b };
      if (name && (b.names || []).map(plain).includes(name)) return { key, ...b };
    }
    return { key: 'other', ...cfg.boss.other };
  }

  function ingest(ev) {
    if (st.paused) return false;
    if (!ev || (ev.kind !== 'chat' && ev.kind !== 'gift')) return false;
    const user = { id: String(ev.user?.id || ''), name: String(ev.user?.name || 'Penonton').slice(0, 60) };
    if (!user.id) return false;

    if (ev.kind === 'chat') {
      if (st.phase !== 'wave') return false;
      const text = readableChat(ev.text);
      if (!text) return false;
      const label = text.slice(0, 18);
      const hp = enemyHp() * spec.chat.hpMult;
      const e = spawn({
        kind: 'chat', label, user, color: '#FFD166', damage: spec.chat.damage, score: spec.chat.score,
        hp, maxHp: hp, speed: enemySpeed() * spec.chat.speedMult, auto: false,
        ...(spec.chatFields?.(cfg, rng, st.wave) || {}),
      });
      if (!e) return false;
      st.recentChats.push(now());
      st.totals.comments += 1;
      addPlayer(user, 0, 'comments');
      feed(`${user.name}: ${label}`, 'comment');
      notify();
      return true;
    }

    if (st.phase !== 'wave') {
      st.pendingGifts.push({ user, gift: ev.gift || {}, total: ev.total, count: ev.count });
      feed(`${user.name} kirim ${ev.gift?.name || 'hadiah'}: masuk antrean gelombang berikutnya!`, 'gift');
      notify();
      return true;
    }
    return spawnGift({ user, gift: ev.gift || {}, total: ev.total, count: ev.count });
  }

  function spawnGift({ user, gift = {}, total: rawTotal, count: rawCount }) {
    if (st.phase !== 'wave') {
      st.pendingGifts.push({ user, gift, total: rawTotal, count: rawCount });
      return false;
    }
    const boss = matchBoss(gift);
    const total = Math.max(1, Number(rawTotal) || Number(gift.unitCoins) || 1);
    const big = total >= cfg.bigGiftCoins || (Number(rawCount) || 0) >= 5;
    const hp = Math.round(Math.max(1, Number(boss.hp) || 10) * (big ? 2.2 : 1));
    const e = spawn({
      kind: 'gift', label: boss.label, user, big, color: boss.color || '#FFD166',
      hp, maxHp: hp, ...spec.giftFields(cfg, big, rng),
      damage: Math.round((Number(boss.leak) || 16) + (big ? 10 : 0)),
      score: Math.round((Number(boss.score) || 45) * (big ? 2 : 1)),
    });
    if (!e) {
      // Arena is at maxEnemies: keep the donor's gift for the next wave instead of dropping it.
      st.pendingGifts.push({ user, gift, total: rawTotal, count: rawCount });
      feed(`${user.name} kirim ${gift.name || 'hadiah'}: arena penuh, masuk antrean gelombang berikutnya!`, 'gift');
      return false;
    }
    st.totals.gifts += 1;
    addPlayer(user, 0, 'gifts');
    feed(`${user.name} kirim ${gift.name || 'hadiah'}: ${big ? 'bos besar' : 'bos'} masuk!`, 'gift');
    spec.onGift?.(st, e, cfg, { big, boss }, now);
    notify();
    return true;
  }

  function start() { if (st.phase === 'idle') startWave(1); }

  function startMatch(n) {
    disarm();
    players.clear();
    st = fresh();
    st.matchNo = n;
    pausedLeft = 0;
    startWave(1);
  }

  function newMatch() { startMatch(st.matchNo + 1); }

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
    if (st.phase === 'wave') arm(cfg.tickMs, tick);
    else if (st.phase === 'rest') arm(pausedLeft, () => startWave(st.wave >= cfg.finalWave ? st.wave : st.wave + 1));
    else if (st.phase === 'ranking') arm(pausedLeft, () => startMatch(st.matchNo + 1));
    notify();
    return true;
  }

  function skipPhase() {
    if (st.paused) return;
    if (st.phase === 'idle') return start();
    if (st.phase === 'wave') return finishWave('selesai');
    if (st.phase === 'rest') { disarm(); return startWave(st.wave >= cfg.finalWave ? st.wave : st.wave + 1); }
    if (st.phase === 'ranking') { disarm(); return startMatch(st.matchNo + 1); }
  }

  function test(kind) {
    if (kind === 'comments') {
      const sample = ['Seru banget', 'Halo semua', 'Mantap jiwa', 'Kocak parah', 'Ayo semangat'];
      let ok = false;
      sample.forEach((text, i) => {
        ok = ingest({ kind: 'chat', user: { id: `${spec.testPrefix}-${i}`, name: `Penonton Tes ${i + 1}` }, text }) || ok;
      });
      return ok;
    }
    if (kind === 'rose') return ingest({ kind: 'gift', user: { id: 'tes-rose', name: 'Pengirim Rose' }, gift: { id: '5655', name: 'Rose', unitCoins: 1 }, total: 1, count: 1 });
    if (kind === 'heart') return ingest({ kind: 'gift', user: { id: 'tes-heart', name: 'Pengirim Finger Heart' }, gift: { id: '5487', name: 'Finger Heart', unitCoins: 5 }, total: 5, count: 1 });
    if (spec.bigTestKinds.includes(kind)) return ingest({ kind: 'gift', user: { id: 'tes-big', name: 'Pengirim Besar' }, gift: { id: '5585', name: 'Confetti', unitCoins: 100 }, total: 100, count: 1 });
  }

  function destroy() { disarm(); }

  return { state, ingest, start, newMatch, skipPhase, pause, resume, test, destroy, config: cfg };
}
