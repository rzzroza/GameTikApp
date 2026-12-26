// Vote Kebiasaan sehari-hari overlay: renders game state pushed by the server (autopilot).
// Portrait phones use a 1080x1920 stage; desktop and landscape phones use 1920x1080.
(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const PHASE_LABEL = { idle: 'Menunggu', prep: 'Persiapan', vote: 'Vote dibuka!', result: 'Hasil ronde', ranking: 'Peringkat match' };
  const HINT = {
    prep: 'Bersiap, kartu dan situasi muncul sebentar lagi.',
    resultNext: 'Ronde berikutnya sebentar lagi.',
    resultRanking: 'Peringkat match sebentar lagi.',
    ranking: 'Match baru dimulai otomatis.',
    idle: 'Game autopilot berjalan sendiri.'
  };
  const GAME_LINES = {
    idle: 'Halo! Baca situasinya lalu ketik nomor favoritmu.',
    prep: 'Siap-siap, baca situasinya baik-baik ya!',
    vote: 'Ketik nomor pilihanmu di komentar!',
    urgent: 'Lima detik lagi, cepat pilih nomormu!',
    win: 'Wah, kartu pemenang sudah keluar!',
    tie: 'Seri! Semua pemilih kartu teratas dapat poin.',
    sad: 'Belum ada yang vote ronde ini.',
    ranking: 'Peringkat match sudah keluar!',
    rose: 'Kartu baru datang, vote diulang ya!',
    heart: 'Kartu kelima muncul, pilih nomor lima ya!'
  };
  const COMMENT_IDLE = 'Tulis komentar, nanti kubacakan ya.';

  let game = null;
  let offset = 0; // serverNow - Date.now()
  let cardsKey = '';
  let rankingKey = '';
  let prevVotes = {};
  let prevGifts = null;
  let prevPhase = '';
  let hintTimer = null;
  let hostTimer = null;
  let commentTimer = null;
  let hostKey = '';
  let hostPhaseKey = '';
  let hostPhase = { state: 'idle', text: GAME_LINES.idle };
  let urgentKey = '';
  let urgentText = '';
  let voteEndsKey = null;
  let hostPinnedUntil = 0;
  let urgentShown = false;
  let lastComment = '';
  let commentUntil = 0;
  let commentKey = '';
  let commentPinned = false;
  let lastTickSec = -1;
  let fxCanvas = null, fxCtx = null, fxDpr = 1, fxLast = 0, fxHot = 0, fxAccum = 0;
  let maleLife = null, femaleLife = null;
  const fxSparks = [];

  // Fit the stage to the screen and switch between portrait (1080x1920) and landscape (1920x1080).
  function applyStage() {
    const landscape = innerWidth > innerHeight;
    const W = landscape ? 1920 : 1080;
    const H = landscape ? 1080 : 1920;
    stage.dataset.layout = landscape ? 'landscape' : 'portrait';
    const s = Math.min(innerWidth / W, innerHeight / H);
    Object.assign(stage.style, {
      width: W + 'px', height: H + 'px', transformOrigin: '0 0',
      left: (innerWidth - W * s) / 2 + 'px', top: (innerHeight - H * s) / 2 + 'px',
      transform: `scale(${s})`,
    });
    fitFx();
  }
  applyStage();

  // ?safe: mark the areas TikTok's LIVE UI covers, matching the shared SDK's measurements.
  if (new URLSearchParams(location.search).has('safe')) {
    const zones = [
      [0, 0, 1080, 240, 'Nama channel · penonton · top gift'],
      [0, 240, 100, 1010, 'Terpotong'],
      [980, 240, 100, 1060, 'Terpotong'],
      [0, 1250, 720, 510, 'Kotak komentar'],
      [950, 1300, 130, 460, 'Hati melayang'],
      [0, 1760, 1080, 160, 'Kolom komentar · tombol gift'],
    ];
    const layer = document.createElement('div');
    layer.className = 'safe-zones';
    layer.setAttribute('aria-hidden', 'true');
    for (const [x, y, w, h, label] of zones) {
      const box = document.createElement('div');
      box.className = 'safe-zone';
      box.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
      box.textContent = label;
      layer.append(box);
    }
    stage.append(layer);
  }

  function playerName(name) { return String(name || 'Penonton').slice(0, 40); }

  function setHost(state, text) {
    const key = `${state}|${text}`;
    if (key === hostKey) return;
    const prev = hostKey;
    hostKey = key;
    stage.dataset.host = state;
    $('hostGameBubble').textContent = text;
    if (prev) hostReact(state);
  }

  function setCommentHost(state, text) {
    const key = `${state}|${text}`;
    if (key === commentKey) return;
    const prev = commentKey;
    commentKey = key;
    stage.dataset.comment = state;
    $('hostCommentBubble').textContent = text;
    if (prev) commentReact(state);
  }

  // Short anime-style reaction layered on the CSS loop: quick lean back, nod, or head tilt per game moment.
  function hostReact(state) {
    if (reduceMotion.matches) return;
    const head = $('hostHeadReact');
    const bubble = $('hostGameBubble');
    if (!head?.animate) return;
    const moves = {
      prep: [{ transform: 'rotate(0)' }, { transform: 'rotate(-9deg) translateY(-4px)' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(0)' }],
      vote: [{ transform: 'rotate(0)' }, { transform: 'rotate(-7deg) translateY(6px)' }, { transform: 'rotate(6deg) translateY(-2px)' }, { transform: 'rotate(0)' }],
      urgent: [{ transform: 'rotate(0)' }, { transform: 'translateX(-7px) rotate(-6deg)' }, { transform: 'translateX(7px) rotate(6deg)' }, { transform: 'rotate(0)' }],
      win: [{ transform: 'rotate(0)' }, { transform: 'translateY(-10px) rotate(-12deg) scale(1.06)' }, { transform: 'translateY(2px) rotate(8deg)' }, { transform: 'rotate(0)' }],
      tie: [{ transform: 'rotate(0)' }, { transform: 'rotate(-14deg)' }, { transform: 'rotate(14deg)' }, { transform: 'rotate(0)' }],
      sad: [{ transform: 'rotate(0)' }, { transform: 'translateY(8px) rotate(-8deg) scale(.97)' }],
      ranking: [{ transform: 'rotate(0)' }, { transform: 'translateY(-8px) rotate(9deg)' }, { transform: 'translateY(-4px) rotate(-6deg)' }, { transform: 'rotate(0)' }],
      rose: [{ transform: 'rotate(0)' }, { transform: 'rotate(-18deg) translateY(-6px)' }, { transform: 'rotate(12deg)' }, { transform: 'rotate(0)' }],
      heart: [{ transform: 'rotate(0)' }, { transform: 'translateY(-12px) rotate(10deg) scale(1.05)' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(0)' }],
    };
    const frames = moves[state];
    if (!frames) return;
    const duration = state === 'sad' ? 620 : 900;
    head.animate(frames, { duration, easing: 'cubic-bezier(.2,.85,.25,1.1)', iterations: 1 });
    if (bubble?.animate) {
      bubble.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05) rotate(-1deg)' }, { transform: 'rotate(1deg)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
    }
    const gesture = state === 'win' || state === 'ranking' ? 'cheer' : state === 'urgent' ? 'warn' : state === 'rose' || state === 'heart' ? 'thanks' : state === 'prep' || state === 'vote' ? 'ask' : null;
    if (gesture) maleLife?.pulse(gesture);
  }

  function commentReact(state) {
    if (reduceMotion.matches) return;
    const fig = $('hostCommentReact');
    const bubble = $('hostCommentBubble');
    if (!fig?.animate) return;
    const moves = {
      talk: [{ transform: 'rotate(0)' }, { transform: 'rotate(-8deg) translateY(-5px)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(0)' }],
      gift: [{ transform: 'scale(1)' }, { transform: 'translateY(-14px) scale(1.08) rotate(-6deg)' }, { transform: 'translateY(-2px) rotate(5deg)' }, { transform: 'scale(1)' }],
      rose: [{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg) translateY(-8px) scale(1.05)' }, { transform: 'rotate(10deg)' }, { transform: 'rotate(0)' }],
      heart: [{ transform: 'scale(1)' }, { transform: 'translateY(-14px) scale(1.1)' }, { transform: 'rotate(-4deg)' }, { transform: 'scale(1)' }],
    };
    const frames = moves[state];
    if (!frames) return;
    fig.animate(frames, { duration: 800, easing: 'cubic-bezier(.2,.85,.25,1.1)', iterations: 1 });
    if (bubble?.animate) {
      bubble.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05) rotate(1deg)' }, { transform: 'rotate(-1deg)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
    }
    if (state === 'gift' || state === 'rose' || state === 'heart') femaleLife?.pulse('thanks');
    else if (state === 'talk') femaleLife?.pulse('wave');
  }

  // ---------- Stage effects: light sweep, time ring, confetti (2D canvas, no new library) ----------
  function fitFx() {
    if (!fxCanvas) return;
    const w = stage.clientWidth || 1080, h = stage.clientHeight || 1920;
    fxDpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2.6e6 / Math.max(1, w * h)));
    fxCanvas.width = Math.round(w * fxDpr); fxCanvas.height = Math.round(h * fxDpr);
    fxCanvas.style.width = w + 'px'; fxCanvas.style.height = h + 'px';
    fxCtx = fxCanvas.getContext('2d');
    fxCtx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
  }
  function initFx() {
    if (fxCanvas) return;
    fxCanvas = document.createElement('canvas');
    fxCanvas.className = 'fx-layer';
    fxCanvas.setAttribute('aria-hidden', 'true');
    stage.insertBefore(fxCanvas, stage.firstChild);
    fitFx();
    if (!fxRaf && !document.hidden) fxRaf = requestAnimationFrame(fxLoop);
  }
  function confetti(n = 34, cx = 0.5, cy = 0.42) {
    if (reduceMotion.matches) return;
    const W = stage.clientWidth || 1080, H = stage.clientHeight || 1920;
    const colors = ['#FF5B45', '#2BB3A3', '#FFD166', '#F4E8D7', '#17131F', '#8B7CF6'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      fxSparks.push({
        x: W * cx, y: H * cy,
        vx: Math.cos(a) * (120 + Math.random() * 320), vy: Math.sin(a) * (120 + Math.random() * 280) - 160,
        life: 1.1 + Math.random() * 0.7, max: 1.8, size: 4 + Math.random() * 6,
        color: colors[i % colors.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
      });
    }
    if (fxSparks.length > 140) fxSparks.splice(0, fxSparks.length - 140);
  }
  let fxRaf = 0;
  function fxLoop(time) {
    fxRaf = 0;
    if (!fxCtx || document.hidden) return;
    const W = stage.clientWidth || 1080, H = stage.clientHeight || 1920;
    const dt = fxLast ? Math.min(0.05, (time - fxLast) / 1000) : 0.016;
    fxLast = time;
    const c = fxCtx;
    c.clearRect(0, 0, W, H);
    if (!reduceMotion.matches) {
      // Two slow stage spotlights behind the board, easing between phase moods.
      const phase = game?.phase || 'idle';
      const speed = phase === 'vote' ? 0.00042 : 0.00024;
      const hotTarget = phase === 'result' || phase === 'vote' ? 1 : 0;
      fxHot += (hotTarget - fxHot) * Math.min(1, dt * 3.2);
      fxAccum += dt;
      for (const dir of [1, -1]) {
        const x = W * (0.5 + dir * 0.34 * Math.sin(time * speed + (dir > 0 ? 0 : 1.7)));
        const g = c.createRadialGradient(x, -H * 0.05, 10, x, -H * 0.05, H * 0.78);
        g.addColorStop(0, `rgba(255, 209, 102, ${(0.16 * fxHot + 0.10 * (1 - fxHot)).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 209, 102, 0)');
        c.fillStyle = g;
        c.beginPath(); c.moveTo(x - W * 0.1, 0); c.lineTo(x + W * 0.1, 0); c.lineTo(x + W * 0.3, H * 0.72); c.lineTo(x - W * 0.3, H * 0.72); c.closePath(); c.fill();
      }
      if (phase === 'vote' && fxAccum > 0.12) {
        fxAccum = 0;
        fxSparks.push({ x: Math.random() * W, y: H * 0.84, vx: (Math.random() - 0.5) * 30, vy: -90 - Math.random() * 70, life: 2.2, max: 2.2, size: 2 + Math.random() * 3, color: ['#FF5B45', '#2BB3A3', '#FFD166'][Math.floor(Math.random() * 3)], rot: 0, vr: 0, ember: true });
        if (fxSparks.length > 140) fxSparks.splice(0, fxSparks.length - 140);
      }
    }
    for (let i = fxSparks.length - 1; i >= 0; i--) {
      const p = fxSparks[i];
      p.life -= dt;
      if (p.life <= 0) { fxSparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.ember) { p.vy -= 24 * dt; p.vx *= 0.985; }
      else { p.vy += 680 * dt; p.vx *= 0.99; }
      p.rot += p.vr * dt;
      const life = Math.max(0, p.life / p.max);
      c.save();
      if (p.ember) {
        c.globalAlpha = Math.min(1, life * 1.3) * (0.55 + 0.45 * Math.sin(time / 300 + p.x * 0.05));
        c.fillStyle = p.color;
        c.beginPath(); c.arc(p.x, p.y, p.size * (0.6 + 0.4 * life), 0, Math.PI * 2); c.fill();
      } else {
        c.globalAlpha = Math.min(1, life * 1.6);
        c.translate(p.x, p.y); c.rotate(p.rot);
        c.scale(1, 0.7 + 0.3 * Math.abs(Math.cos(p.rot * 1.6)));
        c.fillStyle = p.color;
        c.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
      }
      c.restore();
    }
    fxRaf = requestAnimationFrame(fxLoop);
  }

  // ---------- Host life + sound helpers ----------
  function attachHostLife() {
    if (!window.HostLife?.attach) return;
    for (const [sel, min, span] of [['.host-game .host-breathe', 3.1, 1.3], ['.host-comment .comment-breathe', 3.3, 1.3]]) {
      const el = document.querySelector(sel);
      if (!el || el.dataset.breath) continue;
      el.dataset.breath = '1';
      el.style.animationDuration = `${(min + Math.random() * span).toFixed(2)}s`;
      el.style.animationDelay = `${(-Math.random() * 2).toFixed(2)}s`;
    }
    if (!maleLife) {
      maleLife = HostLife.attach(document.querySelector('.host-game .host-breathe'), {
        kind: 'male', gestureEl: $('hostMotion'),
        getVoiceProfile: () => (Live.settings?.gameHostVoice === 'female' ? 'female' : 'male'),
      });
    }
    if (!femaleLife) {
      femaleLife = HostLife.attach(document.querySelector('.host-comment .comment-breathe'), {
        kind: 'female', gestureEl: $('hostCommentMotion'),
        getVoiceProfile: () => (Live.settings?.commentHostVoice === 'male' ? 'male' : 'female'),
      });
    }
  }
  function sfx(name, opts) { try { Kit.audio?.sfx(name, opts); } catch {} }
  function applyAudioSettings(values = Live.settings || {}) {
    try {
      VoiceFX.setSettings({
        voiceFx: values.voiceFx !== false,
        voiceSoftness: Number(values.voiceSoftness ?? 70),
        voiceVolume: Number(values.voiceVolume ?? 90),
      });
    } catch {}
    try { Kit.audio?.configure(values, Live.theme?.sounds || {}); } catch {}
  }

  function hostForPhase(phase) {
    if (phase === 'ranking') return { state: 'ranking', text: GAME_LINES.ranking };
    if (phase === 'result') {
      const r = game.lastResult || {};
      if (r.noVotes) return { state: 'sad', text: GAME_LINES.sad };
      if (r.tied) return { state: 'tie', text: GAME_LINES.tie };
      return { state: 'win', text: GAME_LINES.win };
    }
    if (phase === 'prep') return { state: 'prep', text: GAME_LINES.prep };
    if (phase === 'vote') return { state: 'vote', text: GAME_LINES.vote };
    return { state: 'idle', text: GAME_LINES.idle };
  }

  function phaseHost() {
    const result = game.lastResult || {};
    const key = `${game.matchNo}|${game.round}|${game.phase}|${game.phase === 'vote' ? game.phaseEndsAt : ''}|${game.phase === 'result' ? `${result.noVotes ? 'n' : ''}${result.tied ? 't' : 'w'}` : ''}`;
    if (key !== hostPhaseKey) {
      hostPhaseKey = key;
      hostPhase = hostForPhase(game.phase);
    }
    return hostPhase;
  }

  function urgentTextFor() {
    const key = `${game.matchNo}|${game.round}|${game.phaseEndsAt}`;
    if (key !== urgentKey) {
      urgentKey = key;
      urgentText = GAME_LINES.urgent;
    }
    return urgentText;
  }

  function pinHost(duration = 3200) {
    hostPinnedUntil = Date.now() + duration;
    clearTimeout(hostTimer);
    hostTimer = setTimeout(() => { hostPinnedUntil = 0; if (game) render(); }, duration);
  }

  function pinComment(duration = 4200) {
    commentPinned = true;
    clearTimeout(commentTimer);
    commentTimer = setTimeout(() => {
      commentPinned = false;
      if (game) setCommentHost('idle', COMMENT_IDLE);
    }, duration);
  }

  // Viewer comments the host can show: skip votes, links, numbers only, and overly long lines.
  function commentText(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t.length < 2 || t.length > 70) return '';
    if (/^[1-9]$/.test(t) || /https?:|www\./i.test(t) || !/\p{L}{2,}/u.test(t)) return '';
    return t;
  }
  function showComment(ev) {
    const text = commentText(ev?.text);
    if (!text) return;
    const name = playerName(ev?.user?.name);
    lastComment = `${name}: ${text}`;
    commentUntil = Date.now() + 4500;
    setCommentHost('talk', lastComment);
    pinComment(4600);
  }

  function showGiftReaction(ev) {
    const name = playerName(ev?.user?.name);
    const giftName = String(ev?.gift?.name || ev?.label || 'hadiah');
    const id = String(ev?.gift?.id || '');
    const lower = giftName.toLowerCase();
    const kind = id === '5655' || /rose|mawar/.test(lower) ? 'rose'
      : id === '5487' || /finger|jari hati/.test(lower) ? 'heart' : 'gift';
    setCommentHost(kind, `Terima kasih, ${name}! ${giftName} sudah masuk.`);
    pinComment(4200);
    setHost(kind, kind === 'rose' ? GAME_LINES.rose : kind === 'heart' ? GAME_LINES.heart : 'Makasih sudah kirim hadiah!');
    pinHost(3200);
    sfx(kind === 'rose' ? 'rose' : 'heart');
    confetti(kind === 'rose' ? 26 : 18, 0.5, 0.48);
  }

  function showGiftNote(text) {
    const note = $('giftBanner');
    const hint = $('hint');
    note.textContent = text;
    note.classList.add('show');
    hint.classList.add('hidden');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hint.classList.remove('hidden'); note.classList.remove('show'); }, 3200);
  }

  function bump(el) {
    if (reduceMotion.matches || !el.animate) return;
    el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
  }

  function renderCards() {
    const wrap = $('cards');
    const cards = game.cards || [];
    const key = `${game.matchNo}|${game.round}|${cards.map((c) => c.id).join(',')}`;
    if (key !== cardsKey) {
      const animate = Boolean(cardsKey);
      cardsKey = key;
      prevVotes = {};
      wrap.replaceChildren();
      wrap.classList.toggle('five', cards.length > 4);
      if (animate) sfx('deal', { rate: 0.96 + Math.random() * 0.08 });
      cards.forEach((c, i) => {
        const el = document.createElement('div');
        el.className = 'card' + (animate ? ' pop' : '');
        el.style.setProperty('--d', `${i * 0.07}s`);
        const num = document.createElement('div'); num.className = 'num'; num.textContent = String(i + 1);
        const text = document.createElement('div'); text.className = 'text' + ((c.text || '').length > 34 ? ' long' : ''); text.textContent = c.text || '';
        const votes = document.createElement('div'); votes.className = 'votes';
        el.append(num, text, votes);
        wrap.append(el);
      });
    }
    // update votes / winner styling in place
    const resultCards = new Map((game.lastResult?.cards || []).map((c) => [c.id, c]));
    [...wrap.children].forEach((el, i) => {
      const c = cards[i];
      if (!c) return;
      const count = Number(c.votes) || 0;
      const isResult = game.phase === 'result';
      const win = isResult && Boolean(resultCards.get(c.id)?.winner);
      const v = el.querySelector('.votes');
      const label = game.phase === 'prep' ? 'siap di-vote' : win ? `${count} suara · MENANG` : `${count} suara`;
      if (v && v.textContent !== label) v.textContent = label;
      if (game.phase === 'vote' && count > (prevVotes[c.id] ?? count)) bump(v);
      prevVotes[c.id] = count;
      el.classList.toggle('winner', win);
      el.classList.toggle('dim', isResult && !win && !game.lastResult?.noVotes);
    });
  }

  function renderRanking() {
    const list = game.lastRanking || [];
    const key = list.slice(0, 8).map((p) => `${p.id}:${p.rank}:${p.points}`).join('|') + `|${list.length}`;
    if (key === rankingKey) return;
    rankingKey = key;
    const ol = $('rankingList');
    ol.replaceChildren();
    list.slice(0, 8).forEach((p, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--i', String(i));
      if (p.rank === 1) li.classList.add('top1');
      const r = document.createElement('span'); r.className = 'r'; r.textContent = String(p.rank);
      const n = document.createElement('span'); n.className = 'n'; n.textContent = playerName(p.name);
      const pts = document.createElement('span'); pts.className = 'p'; pts.textContent = `${p.points} poin`;
      li.append(r, n, pts);
      ol.append(li);
    });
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
    const nowMs = Date.now() + offset;

    stage.dataset.phase = phase;
    $('roundTag').textContent = `Ronde ${Math.min(game.round, game.rounds)} dari ${game.rounds} · Match ${game.matchNo}`;
    $('scorePill').textContent = `${game.totalPoints || 0} poin`;
    $('situation').textContent = game.situation?.text || (phase === 'idle' ? 'Game akan segera mulai.' : 'Menyiapkan situasi…');
    $('phase').textContent = PHASE_LABEL[phase] || phase;

    // Layout toggles: voting cards show during prep/vote/result; ranking replaces the board after round 3.
    const showCards = !isRanking && phase !== 'idle';
    $('cards').hidden = !showCards;
    $('resultPanel').hidden = !isResult;
    $('rankingPanel').hidden = !isRanking;
    $('situation').closest('.situation').hidden = !showCards;
    $('timer').classList.toggle('hidden', !isVote);
    $('cards').classList.toggle('empty', !showCards);

    renderCards();

    if (isResult) {
      const r = game.lastResult || {};
      const wins = (r.cards || []).filter((c) => c.winner);
      $('resultTitle').textContent = r.noVotes ? 'Tidak ada yang vote' : r.tied ? `Seri! ${wins.length} kartu dapat suara terbanyak` : `Menang: ${wins[0]?.text || ''}`;
      $('resultTitle').classList.toggle('long', !r.noVotes && !r.tied && (wins[0]?.text || '').length > 28);
      $('resultSub').textContent = r.noVotes ? 'Ronde lanjut tanpa poin.' : `${r.tied ? 'Semua pemilih kartu seri' : 'Pemilih kartu pemenang'} dapat +1 poin${r.awarded?.length ? `, ${r.awarded.length} orang` : ''}.`;
    }
    if (isRanking) renderRanking();

    if (isVote) {
      const n = game.cards?.length || 4;
      $('hint').textContent = `Ketik ${n > 4 ? '1-' + n : '1-4'} di komentar untuk vote · ${game.totalVotes || 0} suara dari ${game.voterCount || 0} penonton`;
    } else if (isResult) {
      $('hint').textContent = game.round < game.rounds ? HINT.resultNext : HINT.resultRanking;
    } else {
      $('hint').textContent = HINT[phase] || HINT.idle;
    }

    if (isResult && phase !== prevPhase) {
      const panel = $('resultPanel');
      panel.classList.remove('enter');
      if (!reduceMotion.matches) { void panel.offsetWidth; panel.classList.add('enter'); }
      const r = game.lastResult || {};
      if (r.noVotes) sfx('lose', { volume: 0.6 });
      else if (r.tied) { sfx('tie'); confetti(18); }
      else { sfx('win'); confetti(40); }
    }
    if (isRanking && phase !== prevPhase) { sfx('rank'); sfx('finish', { volume: 0.6 }); confetti(46, 0.5, 0.3); }
    if (isVote && phase !== prevPhase) sfx('vote');

    if (isVote) {
      const ends = Number(game.phaseEndsAt || 0);
      if (ends !== voteEndsKey) {
        voteEndsKey = ends;
        urgentShown = false;
        lastTickSec = -1;
      }
      if (ends && ends - nowMs <= 5000) urgentShown = true;
    } else {
      voteEndsKey = null;
      urgentShown = false;
    }

    // Gift announcements from usedGifts transitions, then the phase/urgent host line.
    const used = game.usedGifts || {};
    if (!prevGifts) prevGifts = { ...used };
    let giftShown = false;
    for (const [k, g] of Object.entries(game.gifts || {})) {
      if (used[k] && !prevGifts[k]) {
        showGiftNote(k === 'shuffle' ? `${g.label}: semua kartu diganti, vote diulang dari ${Math.round((game.timings?.voteMs || 20000) / 1000)} detik` : `${g.label}: kartu ke-5 masuk`);
        setHost(k === 'shuffle' ? 'rose' : 'heart', k === 'shuffle' ? GAME_LINES.rose : GAME_LINES.heart);
        pinHost();
        sfx(k === 'shuffle' ? 'rose' : 'heart');
        confetti(24, 0.5, 0.5);
        giftShown = true;
      }
    }
    prevGifts = { ...used };
    if (!giftShown && Date.now() >= hostPinnedUntil) {
      const host = phaseHost();
      if (isVote && urgentShown) setHost('urgent', urgentTextFor());
      else setHost(host.state, host.text || GAME_LINES.idle);
    }
    prevPhase = phase;
  }

  function tick() {
    if (!game || document.hidden) return;
    const nowMs = game.paused ? Number(game.now) : Date.now() + offset;
    if (game.phase === 'vote' && game.phaseEndsAt) {
      const msLeft = Math.max(0, game.phaseEndsAt - nowMs);
      const secs = Math.ceil(msLeft / 1000);
      const t = $('timer');
      t.textContent = String(secs);
      const urgent = msLeft <= 5000;
      t.classList.toggle('urgent', urgent);
      if (urgent && secs !== lastTickSec) {
        lastTickSec = secs;
        if (secs > 0 && secs <= 5) sfx('tick', { rate: 0.95 + (5 - secs) * 0.02 });
      }
      if (urgent && !urgentShown) {
        urgentShown = true;
        if (Date.now() >= hostPinnedUntil) {
          clearTimeout(hostTimer);
          hostPinnedUntil = 0;
          setHost('urgent', urgentTextFor());
        }
      }
      const total = Math.max(1, Number(game.timings?.voteMs) || 20000);
      const pct = Math.min(100, (msLeft / total) * 100);
      $('progressFill').style.width = `${pct}%`;
      t.style.setProperty('--p', pct.toFixed(1));
    } else if (game.phase === 'prep' || game.phase === 'result' || game.phase === 'ranking') {
      const msLeft = game.phaseEndsAt ? Math.max(0, game.phaseEndsAt - nowMs) : 0;
      const t = game.timings || {};
      const dur = { prep: t.prepMs || 3000, result: t.resultMs || 5000, ranking: t.rankingMs || 12000 }[game.phase] || 1;
      $('progressFill').style.width = `${Math.max(0, Math.min(100, (msLeft / dur) * 100))}%`;
      $('timer').style.setProperty('--p', '100');
    } else {
      $('progressFill').style.width = '0%';
      $('timer').style.setProperty('--p', '100');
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

  // ---------- Audio: VoiceFX for TTS + Kit.audio for SFX and music ----------
  let soundOn = false;

  function unlockSound() {
    if (Live.muted) return;
    soundOn = true;
    try { Kit.audio?.init(); Kit.audio?.music(true); } catch {}
    try { VoiceFX.unlock(); } catch {}
  }
  function playTts(ev) {
    if (!ev?.url || Live.muted) return;
    const commentSide = ev.about === 'chat' || ev.about === 'gift';
    const profile = commentSide
      ? (Live.settings?.commentHostVoice === 'male' ? 'male' : 'female')
      : (Live.settings?.gameHostVoice === 'female' ? 'female' : 'male');
    try { VoiceFX.enqueue(ev.url, { profile }); } catch {}
  }

  Live.on('ready', (msg) => {
    initFx();
    if (msg.game) setGame(msg.game);
    applyAudioSettings();
    attachHostLife();
    try { Kit.audio?.init(); } catch {}
    if (Live.muted) $('startBtn').hidden = true;
  });
  Live.on('settings', (values) => applyAudioSettings(values));
  Live.on('game', (next) => setGame(next));

  // TTS from the server goes through VoiceFX; comments and gifts show on the comment host.
  Live.on('tts', (ev) => { if (ev?.url) playTts(ev); });
  Live.on('chat', (ev) => { if (Live.settings?.hostComment !== false) showComment(ev); });
  Live.on('gift', (ev) => { if (ev?.kind === 'gift') showGiftReaction(ev); });

  // ---------- Start button: fullscreen + unlock audio + keep screen awake ----------
  const btn = $('startBtn');
  let wakeLock = null;
  async function goFullscreen() {
    if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {}
  }
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch {}
  }
  btn.addEventListener('click', async () => {
    unlockSound();
    await goFullscreen();
    await keepAwake();
    btn.textContent = 'Layar penuh dan suara aktif';
    btn.classList.add('gone');
  });
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) { btn.classList.add('gone'); return; }
    btn.classList.remove('gone');
    btn.textContent = soundOn ? 'Layar penuh lagi' : 'Layar penuh + suara';
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(fxRaf); fxRaf = 0; }
    else if (fxCtx && !fxRaf) { fxLast = 0; fxRaf = requestAnimationFrame(fxLoop); }
    if (document.visibilityState === 'visible') { tick(); }
    if (document.visibilityState === 'visible' && soundOn) {
      try { Kit.audio?.music(true); } catch {}
      try { VoiceFX.unlock(); } catch {}
      keepAwake();
    }
  });

  // Re-fit and refresh when the tab/phone rotates or resizes
  window.addEventListener('resize', applyStage);
  window.addEventListener('orientationchange', () => setTimeout(applyStage, 200));
})();
