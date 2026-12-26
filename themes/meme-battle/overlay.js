// Meme Battle overlay: renders game state pushed by the server (autopilot) on a 1080x1920 stage.
(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const PHASE_LABEL = { idle: 'Menunggu…', prep: 'Persiapan', vote: 'Vote dibuka!', result: 'Hasil ronde', ranking: 'Peringkat match' };
  let game = null;
  let offset = 0; // serverNow - Date.now()
  let cardsKey = '';
  let prevGifts = {};
  let bannerTimer = null;
  let prevPhase = '';

  // Fit the 1080x1920 stage into any screen (mobile portrait fills it; desktop letterboxes 9:16 in the middle).
  Live.stage(stage, 1080, 1920);

  function playerName(name) { return String(name || 'Penonton').slice(0, 40); }

  function showBanner(text) {
    const el = $('giftBanner');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.remove('show'), 3600);
  }

  function renderCards() {
    const wrap = $('cards');
    const cards = game.cards || [];
    const key = `${game.matchNo}|${game.round}|${cards.map((c) => c.id).join(',')}`;
    if (key !== cardsKey) {
      const animate = Boolean(cardsKey);
      cardsKey = key;
      wrap.replaceChildren();
      wrap.classList.toggle('five', cards.length > 4);
      cards.forEach((c, i) => {
        const el = document.createElement('div');
        el.className = 'card' + (animate ? ' pop' : '');
        el.style.setProperty('--c', c.color || '#4b3b91');
        el.style.setProperty('--d', `${i * 0.07}s`);
        const num = document.createElement('div'); num.className = 'num'; num.textContent = String(i + 1);
        const emoji = document.createElement('div'); emoji.className = 'emoji'; emoji.textContent = c.emoji || '🃏';
        const text = document.createElement('div'); text.className = 'text'; text.textContent = c.text || '';
        const votes = document.createElement('div'); votes.className = 'votes';
        el.append(num, emoji, text, votes);
        wrap.append(el);
      });
    }
    // update votes / winner styling in place
    [...wrap.children].forEach((el, i) => {
      const c = cards[i];
      if (!c) return;
      const v = el.querySelector('.votes');
      if (v) v.textContent = game.phase === 'prep' ? 'siap di-vote' : `${Number(c.votes) || 0} suara`;
      const isResult = game.phase === 'result';
      const win = isResult && c.winner;
      el.classList.toggle('winner', Boolean(win));
      el.classList.toggle('dim', isResult && !win && !game.lastResult?.noVotes);
    });
  }

  function renderRanking() {
    const list = game.lastRanking || [];
    const ol = $('rankingList');
    ol.replaceChildren();
    for (const p of list.slice(0, 8)) {
      const li = document.createElement('li');
      if (p.rank === 1) li.classList.add('top1');
      const r = document.createElement('span'); r.className = 'r'; r.textContent = String(p.rank);
      const n = document.createElement('span'); n.className = 'n'; n.textContent = playerName(p.name);
      const pts = document.createElement('span'); pts.className = 'p'; pts.textContent = `${p.points} poin`;
      li.append(r, n, pts);
      ol.append(li);
    }
    if (!list.length) {
      const li = document.createElement('li');
      li.textContent = 'Belum ada poin di match ini';
      ol.append(li);
    }
    if (list.length > 8) {
      const li = document.createElement('li');
      li.className = 'more';
      li.textContent = `+${list.length - 8} penonton lain di peringkat bawah`;
      ol.append(li);
    }
  }

  function render() {
    if (!game) return;
    const phase = game.phase;
    const isVote = phase === 'vote';
    const isResult = phase === 'result';
    const isRanking = phase === 'ranking';

    $('roundTag').textContent = `Ronde ${Math.min(game.round, game.rounds)} dari ${game.rounds} · Match ${game.matchNo}`;
    $('scorePill').textContent = `${game.totalPoints || 0} poin pemain`;
    $('situation').textContent = game.situation?.text || (phase === 'idle' ? 'Game akan segera mulai…' : 'Menyiapkan situasi…');
    $('phase').textContent = PHASE_LABEL[phase] || phase;
    $('phase').classList.toggle('vote', isVote);

    // Layout toggles: voting cards show during prep/vote/result; ranking replaces the board after round 3.
    $('cards').hidden = isRanking || phase === 'idle';
    $('resultPanel').hidden = !isResult;
    $('rankingPanel').hidden = !isRanking;
    $('situation').closest('.situation').hidden = isRanking || phase === 'idle';
    $('timer').classList.toggle('hidden', phase !== 'vote');

    renderCards();

    if (isResult) {
      const r = game.lastResult || {};
      const wins = (r.cards || []).filter((c) => c.winner);
      $('resultTitle').textContent = r.noVotes ? 'Tidak ada yang vote 😅' : r.tied ? `Seri! ${wins.length} kartu dapat suara terbanyak` : `Menang: ${wins[0]?.text || ''}`;
      $('resultSub').textContent = r.noVotes ? 'Ronde lanjut tanpa poin.' : `${r.tied ? 'Semua pemilih kartu seri' : 'Pemilih kartu pemenang'} dapat +1 poin${r.awarded?.length ? ` · ${r.awarded.length} orang` : ''}.`;
    }
    if (isRanking) renderRanking();

    if (phase === 'vote') {
      const n = game.cards?.length || 4;
      $('hint').textContent = `Ketik ${n > 4 ? '1–' + n : '1–4'} di komentar untuk vote! · ${game.totalVotes || 0} suara dari ${game.voterCount || 0} penonton`;
    } else if (phase === 'prep') {
      $('hint').textContent = 'Bersiap… kartu dan situasi muncul sebentar lagi.';
    } else if (isResult) {
      $('hint').textContent = game.round < game.rounds ? 'Ronde berikutnya sebentar lagi…' : 'Peringkat match sebentar lagi…';
    } else if (isRanking) {
      $('hint').textContent = 'Match baru dimulai otomatis.';
    } else {
      $('hint').textContent = 'Game autopilot berjalan sendiri.';
    }

    // Gift announcements from usedGifts transitions
    const used = game.usedGifts || {};
    for (const [k, g] of Object.entries(game.gifts || {})) {
      if (used[k] && !prevGifts[k]) {
        showBanner(k === 'shuffle' ? `🌹 ${g.label}! Semua kartu diganti, vote diulang!` : `🫰 ${g.label}! Kartu ke-5 masuk!`);
      }
    }
    prevGifts = { ...used };

    if (phase !== prevPhase) {
      prevPhase = phase;
    }
  }

  function tick() {
    if (!game) return;
    if (game.phase === 'vote' && game.phaseEndsAt) {
      const msLeft = Math.max(0, game.phaseEndsAt - (Date.now() + offset));
      const secs = Math.ceil(msLeft / 1000);
      const t = $('timer');
      t.textContent = String(secs);
      t.classList.toggle('urgent', msLeft <= 5000);
      const total = Math.max(1, Number(game.timings?.voteMs) || 20000);
      $('progressFill').style.width = `${Math.min(100, (msLeft / total) * 100)}%`;
    } else if (game.phase === 'prep' || game.phase === 'result' || game.phase === 'ranking') {
      const msLeft = game.phaseEndsAt ? Math.max(0, game.phaseEndsAt - (Date.now() + offset)) : 0;
      const t = game.timings || {};
      const dur = { prep: t.prepMs || 3000, result: t.resultMs || 5000, ranking: t.rankingMs || 12000 }[game.phase] || 1;
      $('progressFill').style.width = `${Math.max(0, Math.min(100, (msLeft / dur) * 100))}%`;
    } else {
      $('progressFill').style.width = '0%';
    }
  }
  setInterval(tick, 120);

  function setGame(next) {
    if (!next) return;
    offset = Number(next.now || Date.now()) - Date.now();
    game = next;
    render();
    tick();
  }

  // ---------- Audio (one reusable element: more reliable for mobile autoplay rules) ----------
  const audio = new Audio();
  audio.preload = 'auto';
  let soundOn = false;
  const pendingTts = [];

  function unlockSound() {
    if (Live.muted) return;
    try {
      audio.src = 'data:audio/wav;base64,UklGRhwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAAABmZmYAAAAA';
      audio.play().then(() => { soundOn = true; while (pendingTts.length) playTts(pendingTts.shift()); }).catch(() => {});
    } catch {}
  }
  function playTts(url) {
    if (!url || Live.muted) return;
    const vol = Math.max(0, Math.min(1, Number(Live.settings?.voiceVolume ?? 90) / 100));
    try {
      audio.volume = vol;
      audio.src = url;
      const p = audio.play();
      if (p?.catch) p.catch(() => { if (pendingTts.length < 3) pendingTts.push(url); });
    } catch {}
  }

  Live.on('ready', (msg) => {
    if (msg.game) setGame(msg.game);
    if (Live.muted) $('startBtn').hidden = true;
  });
  Live.on('game', (next) => setGame(next));

  // Server TTS events play through the unlocked audio element above.
  Live.on('tts', (ev) => { if (ev?.url) playTts(ev.url); });

  // ---------- Start button: fullscreen + unlock audio + keep screen awake ----------
  const btn = $('startBtn');
  let wakeLock = null;
  async function goFullscreen() {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch {}
  }
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch {}
  }
  btn.addEventListener('click', async () => {
    unlockSound();
    await goFullscreen();
    await keepAwake();
    btn.textContent = '🔊 Layar penuh & suara aktif';
    btn.classList.add('done');
    setTimeout(() => { btn.style.opacity = '0.35'; }, 4000);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && soundOn) { audio.play().catch(() => {}); keepAwake(); }
  });

  // Re-fit and refresh when the tab/phone rotates or resizes
  window.addEventListener('resize', () => Live.stage(stage, 1080, 1920));
  window.addEventListener('orientationchange', () => setTimeout(() => Live.stage(stage, 1080, 1920), 200));
})();
