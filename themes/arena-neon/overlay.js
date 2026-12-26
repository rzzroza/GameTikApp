// Arena Neon overlay: circular arena state comes from the server; this file draws the neon core,
// orbiting guards, incomers and bosses, and runs the two hosts.
(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const canvas = $('arena');
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const GAME_LINES = {
    idle: 'Halo! Penjaga neon siap menjaga inti!',
    wave: 'Tembak semua musuh neon, jangan sampai inti jebol!',
    urgent: 'Lima detik lagi! Habiskan musuh sebelum gelombang selesai!',
    rest: 'Gelombang aman! Istirahat sebentar, siap-siap lanjut!',
    win: 'Gelombang aman! Inti tetap menyala!',
    breach: 'Aduh, inti jebol! Nggak apa-apa, kita bangkit lagi ya!',
    gift: 'Bos masuk! Fokus tembak bareng-bareng!',
  };
  const COMMENT_IDLE = 'Tulis komentar, nanti jadi musuh neon di arena.';
  const INK = '#17131F', INK2 = '#2B2438', PAPER = '#F4E8D7', PAPER2 = '#FFF9EF', ACCENT = '#FF5B45', TEAL = '#2BB3A3', GOLD = '#FFD166';
  const SENDER_COLORS = ['#FF4D6D', '#4CC9F0', '#FFD166', '#B388FF', '#F2866E', '#4ED6C4'];

  let game = null;
  let offset = 0;
  let stateAt = 0;
  let prevPhase = '';
  let prevWave = 0;
  let prevScore = 0;
  let prevCore = 100;
  let seenResultKey = '';
  let bannerTimer = null;
  let hostPinnedUntil = 0;
  let hostTimer = null;
  let hostKey = '';
  let commentPinnedUntil = 0;
  let commentTimer = null;
  let commentKey = '';
  let rankingKey = '';
  let feedText = '';
  let lastTickSec = -1;
  let bgCanvas = null;
  let dpr = 1;
  let shakeUntil = 0;
  let flashUntil = 0;
  let flashColor = ACCENT;
  let slowUntil = 0;
  let combo = 0, comboUntil = 0, maxCombo = 0;
  let lastFrame = 0;
  const prevEnemies = new Map();
  const shots = [];
  const sparks = [];
  const floaters = [];
  const rings = [];
  let seq = 0;

  // ---------- Stage scaling ----------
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
    fitCanvas();
  }
  function fitCanvas() {
    const w = canvas.offsetWidth, h = canvas.offsetHeight;
    if (!w || !h) return;
    dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2.6e6 / Math.max(1, w * h)));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildBackground(w, h);
  }

  function buildBackground(w, h) {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = canvas.width; bgCanvas.height = canvas.height;
    const c = bgCanvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#0C0916'; c.fillRect(0, 0, w, h);

    // Grid floor glow.
    const cx = w / 2, cy = h / 2;
    const glow = c.createRadialGradient(cx, cy, 20, cx, cy, Math.max(w, h) * 0.62);
    glow.addColorStop(0, 'rgba(76, 201, 240, .22)');
    glow.addColorStop(0.45, 'rgba(179, 136, 255, .12)');
    glow.addColorStop(1, 'rgba(12, 9, 22, 0)');
    c.fillStyle = glow; c.fillRect(0, 0, w, h);

    // Perspective grid lines.
    const horizon = h * 0.5;
    c.strokeStyle = 'rgba(76, 201, 240, .10)'; c.lineWidth = 2;
    for (let i = -8; i <= 8; i++) {
      c.beginPath(); c.moveTo(cx + i * w * 0.03, horizon); c.lineTo(cx + i * w * 0.32, h); c.stroke();
    }
    for (let i = 1; i <= 12; i++) {
      const y = horizon + Math.pow(i / 12, 2.1) * (h - horizon) * 0.6;
      c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
    }
    // Distant city silhouettes.
    c.fillStyle = 'rgba(23, 19, 31, .9)';
    for (let x = -10, i = 0; x < w + 20; i++) {
      const bw = w * (0.04 + ((i * 37) % 5) * 0.012);
      const bh = horizon * (0.1 + ((i * 53) % 7) / 22);
      c.fillRect(x, horizon - bh, bw + 1, bh);
      c.fillStyle = [TEAL, ACCENT, GOLD][i % 3]; c.globalAlpha = 0.35;
      c.fillRect(x + 4, horizon - bh + 4, bw - 8, 3);
      c.globalAlpha = 1; c.fillStyle = 'rgba(23, 19, 31, .9)';
      x += bw + 4;
    }
    c.fillStyle = 'rgba(76, 201, 240, .16)';
    c.fillRect(0, horizon - 2, w, 4);
  }
  applyStage();

  // ?safe: mark the areas TikTok's LIVE UI covers, matching the shared SDK's measurements.
  if (new URLSearchParams(location.search).has('safe')) {
    const zones = [
      [0, 0, 1080, 240, 'Nama channel \u00b7 penonton \u00b7 top gift'],
      [0, 240, 100, 1010, 'Terpotong'],
      [980, 240, 100, 1060, 'Terpotong'],
      [0, 1250, 720, 510, 'Kotak komentar'],
      [950, 1300, 130, 460, 'Hati melayang'],
      [0, 1760, 1080, 160, 'Kolom komentar \u00b7 tombol gift'],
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

  // ---------- Hosts ----------
  let maleLife = null, femaleLife = null;
  function attachHostLife() {
    if (window.HostLife?.attach) {
      if (!maleLife) maleLife = HostLife.attach(document.querySelector('.host-game .host-breathe'), {
        kind: 'male', gestureEl: $('hostMotion'),
        getVoiceProfile: () => Live.settings?.gameHostVoice === 'female' ? 'female' : 'male',
      });
      if (!femaleLife) femaleLife = HostLife.attach(document.querySelector('.host-comment .comment-breathe'), {
        kind: 'female', gestureEl: $('hostCommentReact'),
        getVoiceProfile: () => Live.settings?.commentHostVoice === 'male' ? 'male' : 'female',
      });
    }
  }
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
  function hostReact(state) {
    if (reduceMotion.matches || !$('hostHeadReact')?.animate) return;
    const moves = {
      wave: [{ transform: 'rotate(0)' }, { transform: 'rotate(-8deg) translateY(5px)' }, { transform: 'rotate(6deg) translateY(-2px)' }, { transform: 'rotate(0)' }],
      urgent: [{ transform: 'rotate(0)' }, { transform: 'translateX(-7px) rotate(-6deg)' }, { transform: 'translateX(7px) rotate(6deg)' }, { transform: 'rotate(0)' }],
      win: [{ transform: 'rotate(0)' }, { transform: 'translateY(-10px) rotate(-12deg) scale(1.06)' }, { transform: 'translateY(2px) rotate(8deg)' }, { transform: 'rotate(0)' }],
      sad: [{ transform: 'rotate(0)' }, { transform: 'translateY(8px) rotate(-8deg) scale(.97)' }],
      gift: [{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg) translateY(-6px)' }, { transform: 'rotate(12deg)' }, { transform: 'rotate(0)' }],
      idle: [{ transform: 'rotate(0)' }, { transform: 'translateY(-6px) rotate(9deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(0)' }],
    };
    const frames = moves[state];
    if (!frames) return;
    $('hostHeadReact').animate(frames, { duration: state === 'sad' ? 620 : 900, easing: 'cubic-bezier(.2,.85,.25,1.1)', iterations: 1 });
    const bubble = $('hostGameBubble');
    if (bubble?.animate) bubble.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05) rotate(-1deg)' }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
    const gesture = state === 'win' ? 'cheer' : state === 'urgent' ? 'warn' : state === 'gift' ? 'thanks' : state === 'wave' ? 'wave' : null;
    if (gesture) maleLife?.pulse(gesture);
  }
  function commentReact(state) {
    if (reduceMotion.matches || !$('hostCommentReact')?.animate) return;
    const moves = {
      talk: [{ transform: 'rotate(0)' }, { transform: 'rotate(-8deg) translateY(-5px)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(0)' }],
      gift: [{ transform: 'scale(1)' }, { transform: 'translateY(-14px) scale(1.08) rotate(-6deg)' }, { transform: 'translateY(-2px) rotate(5deg)' }, { transform: 'scale(1)' }],
    };
    const frames = moves[state];
    if (!frames) return;
    $('hostCommentReact').animate(frames, { duration: 800, easing: 'cubic-bezier(.2,.85,.25,1.1)', iterations: 1 });
    const bubble = $('hostCommentBubble');
    if (bubble?.animate) bubble.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05) rotate(1deg)' }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
    if (state === 'gift') femaleLife?.pulse('thanks');
  }
  function pinHost(ms = 3200) {
    hostPinnedUntil = Date.now() + ms;
    clearTimeout(hostTimer);
    hostTimer = setTimeout(() => { hostPinnedUntil = 0; if (game) applyPhaseHost(); }, ms);
  }
  function pinComment(ms = 4200) {
    commentPinnedUntil = Date.now() + ms;
    clearTimeout(commentTimer);
    commentTimer = setTimeout(() => { commentPinnedUntil = 0; setCommentHost('idle', COMMENT_IDLE); }, ms);
  }
  function phaseHost() {
    if (!game) return { state: 'idle', text: GAME_LINES.idle };
    const r = game.lastResult || {};
    if (game.phase === 'rest') {
      if (r.reason === 'jebol') return { state: 'sad', text: `${GAME_LINES.breach} Skor ${game.score}.` };
      return { state: 'win', text: `${GAME_LINES.win} Skor ${game.score}.` };
    }
    if (game.phase === 'wave') {
      const left = Number(game.phaseEndsAt || 0) - (Date.now() + offset);
      if (game.core <= 30) return { state: 'urgent', text: `Inti tinggal ${game.core}! Tembak musuhnya!` };
      if (left > 0 && left <= 5000) return { state: 'urgent', text: GAME_LINES.urgent };
      return { state: 'wave', text: GAME_LINES.wave };
    }
    return { state: 'idle', text: GAME_LINES.idle };
  }
  function applyPhaseHost() {
    if (!game || Date.now() < hostPinnedUntil) return;
    const h = phaseHost();
    setHost(h.state, h.text);
  }

  function commentText(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t.length < 2 || t.length > 70) return '';
    if (/^[1-9]$/.test(t) || /https?:|www\./i.test(t) || !/\p{L}{2,}/u.test(t)) return '';
    return t;
  }
  function playerName(name) { return String(name || 'Penonton').slice(0, 40); }
  function showComment(ev) {
    const text = commentText(ev?.text);
    if (!text) return;
    setCommentHost('talk', `${playerName(ev?.user?.name)}: ${text}`);
    pinComment(4600);
  }
  function showGift(ev) {
    const name = playerName(ev?.user?.name);
    const giftName = String(ev?.gift?.name || ev?.label || 'hadiah');
    setCommentHost('gift', `Terima kasih, ${name}! ${giftName} masuk arena.`);
    pinComment(4200);
    setHost('gift', GAME_LINES.gift);
    pinHost(3000);
    const big = (Number(ev?.total) || 0) >= 100 || (Number(ev?.count) || 0) >= 5;
    showBanner(`${name} kirim ${giftName}!`, big ? 'bad' : 'good', 2400);
    burst(canvas.offsetWidth / 2, canvas.offsetHeight * 0.14, big ? ACCENT : GOLD, big ? 30 : 14, big ? 380 : 260, big ? 'confetti' : 'spark');
  }

  // ---------- Banner, feed, ranking ----------
  function showBanner(text, tone = '', ms = 1800) {
    const el = $('waveBanner');
    el.textContent = text;
    el.className = 'wave-banner show' + (tone ? ' ' + tone : '');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { el.className = 'wave-banner' + (tone ? ' ' + tone : ''); }, ms);
  }
  function renderRanking() {
    const list = (game?.ranking || []).slice(0, 4);
    const key = list.map((p) => `${p.id}:${p.points}`).join('|');
    if (key === rankingKey) return;
    rankingKey = key;
    const ol = $('rankingList');
    ol.replaceChildren();
    if (!list.length) {
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Belum ada poin'; ol.append(li);
      return;
    }
    list.forEach((p) => {
      const li = document.createElement('li');
      if (p.rank === 1) li.classList.add('top1');
      const r = document.createElement('span'); r.className = 'r'; r.textContent = String(p.rank);
      const n = document.createElement('span'); n.className = 'n'; n.textContent = playerName(p.name);
      const pts = document.createElement('span'); pts.className = 'p'; pts.textContent = `${p.points}`;
      li.append(r, n, pts);
      ol.append(li);
    });
  }

  // ---------- Effects ----------
  function burst(x, y, color, n = 10, power = 240, kind = 'spark') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      sparks.push({
        x, y, vx: Math.cos(a) * power * (0.4 + Math.random()), vy: Math.sin(a) * power * (0.4 + Math.random()) - 40,
        life: 0.55, max: 0.55, color: kind === 'confetti' ? SENDER_COLORS[i % SENDER_COLORS.length] : color,
        size: 3 + Math.random() * 4, kind, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
      });
    }
    if (sparks.length > 220) sparks.splice(0, sparks.length - 220);
  }
  function shockRing(x, y, color, size = 80) {
    rings.push({ x, y, color, r: 8, max: size, life: 0.4, maxLife: 0.4 });
    if (rings.length > 16) rings.shift();
  }
  function floatText(x, y, text, color) {
    floaters.push({ x, y, text, color, life: 0.9, max: 0.9 });
    if (floaters.length > 16) floaters.shift();
  }
  function sfx(name, opts) { try { Kit.audio?.sfx(name, opts); } catch {} }

  // ---------- Game state ----------
  function ingestState(next) {
    if (!next) return;
    offset = Number(next.now || Date.now()) - Date.now();
    const old = game;
    game = next;
    stateAt = performance.now();
    const nowMs = performance.now();
    const W = canvas.offsetWidth || 1, H = canvas.offsetHeight || 1;
    const cx = W / 2, cy = H / 2;

    if (!old || old.phase !== next.phase) {
      if (next.phase === 'wave' && old && old.phase === 'rest') {
        prevScore = next.score;
        prevEnemies.clear();
        showBanner(`GELOMBANG ${next.wave}`, 'good', 1600);
        sfx('wave');
      } else if (next.phase === 'wave' && !old) {
        prevScore = next.score;
        showBanner('ARENA NEON', 'good', 1700);
      } else if (next.phase === 'ranking' && old && old.phase === 'wave') {
        const r = next.lastResult || {};
        prevScore = next.score;
        showBanner(r.reason === 'jebol' ? 'MATCH GAGAL!' : `MATCH ${next.matchNo} MENANG!`, r.reason === 'jebol' ? 'bad' : 'good', 2600);
        sfx(r.reason === 'jebol' ? 'lose' : 'win', { volume: 0.8 });
        burst(W / 2, H * 0.42, r.reason === 'jebol' ? ACCENT : GOLD, 40, 440, r.reason === 'jebol' ? 'spark' : 'confetti');
        shakeUntil = nowMs + (reduceMotion.matches || r.reason !== 'jebol' ? 0 : 520);
      }
    }
    if (old && next.wave > old.wave) prevEnemies.clear();

    // Kills and leaks come from the server totals; the previous enemy list only tells us if a boss left.
    const seen = new Map();
    for (const e of next.enemies || []) seen.set(e.id, e);
    const dKills = old ? Math.max(0, (next.totals?.kills || 0) - (old.totals?.kills || 0)) : 0;
    const dLeaks = old ? Math.max(0, (next.totals?.leaks || 0) - (old.totals?.leaks || 0)) : 0;
    let bossKill = false, leakedBoss = false;
    if (old && (dKills || dLeaks)) {
      for (const [id, prev] of prevEnemies) {
        if (!prev.big || seen.has(id)) continue;
        if (dLeaks > 0 && next.core < prevCore) leakedBoss = true;
        else if (dKills > 0) bossKill = true;
      }
    }
    prevEnemies.clear();
    for (const [id, e] of seen) prevEnemies.set(id, e);

    if (dKills > 0) {
      if (nowMs < comboUntil) combo += dKills; else combo = dKills;
      comboUntil = nowMs + 2600;
      maxCombo = Math.max(maxCombo, combo);
      const pitch = Math.min(1.6, 0.9 + combo * 0.05);
      sfx('shot', { rate: 0.9 + Math.random() * 0.25, volume: 0.55 });
      sfx('hit', { rate: pitch, volume: 0.7 });
      if (combo >= 3) {
        sfx('combo', { rate: Math.min(1.5, 0.9 + combo * 0.04), volume: 0.75 });
        floatText(cx + (Math.random() - 0.5) * W * 0.3, cy - H * 0.16, `COMBO x${combo}`, GOLD);
      }
      shockRing(cx, cy, TEAL, 90 + Math.min(60, combo * 6));
      burst(cx + (Math.random() - 0.5) * W * 0.4, cy + (Math.random() - 0.5) * H * 0.3, TEAL, 8, 200);
      if (bossKill) {
        sfx('boom', { volume: 0.9 });
        sfx('boss', { volume: 0.8 });
        shakeUntil = nowMs + (reduceMotion.matches ? 0 : 480);
        slowUntil = nowMs + 650;
        flashUntil = nowMs + 260; flashColor = GOLD;
        burst(cx, cy, GOLD, 40, 460, 'confetti');
        floatText(cx, cy - H * 0.22, 'BOS TUMBANG!', GOLD);
      }
    }
    if (dLeaks > 0) {
      sfx('hit', { rate: 0.75, volume: 0.6 });
      combo = 0;
      flashUntil = nowMs + 240; flashColor = ACCENT;
      floatText(cx, cy - H * 0.14, 'INTI TERKENA!', ACCENT);
      burst(cx, cy, ACCENT, 14, 280);
      if (leakedBoss) sfx('boom', { rate: 0.7, volume: 0.85 });
    }

    if (old && old.phase === 'wave' && next.phase === 'rest') {
      const r = next.lastResult || {};
      if (r.reason === 'jebol') {
        sfx('boom', { volume: 0.85 }); sfx('lose', { volume: 0.75 });
        shakeUntil = nowMs + (reduceMotion.matches ? 0 : 560);
        flashUntil = nowMs + 340; flashColor = ACCENT;
        burst(cx, cy, ACCENT, 34, 420);
      } else {
        sfx('win', { volume: 0.7 }); sfx('finish', { volume: 0.6 });
        burst(cx, cy, GOLD, 36, 440, 'confetti');
      }
    }

    prevScore = next.score || 0;
    prevCore = next.core || 0;
    prevPhase = next.phase;
    prevWave = next.wave || 0;
    void horizonOf(H);
    render();
  }
  function horizonOf(H) { return H * 0.5; }

  function render() {
    if (!game) return;
    stage.dataset.phase = game.phase;
    $('score').textContent = String(game.score || 0);
    $('wave').textContent = String(game.wave || 1);
    $('core').textContent = String(Math.max(0, Math.round(game.core ?? 0)));
    renderRanking();
    const feed = (game.feed || [])[0]?.text || '';
    if (feed !== feedText) { feedText = feed; $('feedLine').textContent = feed; }
    if ((game.phase === 'rest' || game.phase === 'ranking') && game.lastResult) {
      const r = game.lastResult;
      const key = `${r.wave}|${r.reason}|${r.score}|${game.phase}`;
      if (key !== seenResultKey) {
        seenResultKey = key;
        showBanner(r.reason === 'jebol' ? `INTI JEBOL! Skor ${r.score}` : `GELOMBANG ${r.wave} AMAN! Bonus +${r.bonus || 0}`, r.reason === 'jebol' ? 'bad' : 'good', 2400);
      }
    }
    applyPhaseHost();
  }

  // ---------- Drawing helpers ----------
  function dtOf(time) {
    const dt = lastFrame ? Math.max(0.008, Math.min(0.034, (time - lastFrame) / 1000)) : 0.016;
    lastFrame = time;
    return dt;
  }
  function display(weight, size, ui) { return `${weight} ${Math.round(size * ui)}px 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif`; }
  function body(weight, size, ui) { return `${weight} ${Math.round(size * ui)}px 'Plus Jakarta Sans', system-ui, sans-serif`; }
  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  }
  function outlinedText(c, text, x, y, fill, stroke = INK, lw = 5) {
    c.lineJoin = 'round';
    c.lineWidth = lw;
    c.strokeStyle = stroke;
    c.strokeText(text, x, y);
    c.fillStyle = fill;
    c.fillText(text, x, y);
  }

  function arenaGeom(W, H) {
    const cx = W / 2, cy = H / 2 + H * 0.015;
    const edge = Math.min(W * 0.43, H * 0.43);
    const core = edge * (Number(game?.coreRadius) || 0.14);
    return { cx, cy, edge, core };
  }

  function drawArenaFloor(c, W, H, time, ui) {
    const { cx, cy, edge, core } = arenaGeom(W, H);
    // Outer boundary ring.
    c.save();
    c.strokeStyle = 'rgba(76, 201, 240, .45)'; c.lineWidth = 5 * ui;
    c.setLineDash([18 * ui, 14 * ui]);
    c.lineDashOffset = reduceMotion.matches ? 0 : -time / 40;
    c.beginPath(); c.arc(cx, cy, edge, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    c.strokeStyle = 'rgba(179, 136, 255, .16)'; c.lineWidth = 2 * ui;
    for (const k of [0.82, 0.64, 0.46]) {
      c.beginPath(); c.arc(cx, cy, edge * k, 0, Math.PI * 2); c.stroke();
    }
    // Spokes.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      c.beginPath(); c.moveTo(cx + Math.cos(a) * edge * 0.25, cy + Math.sin(a) * edge * 0.25);
      c.lineTo(cx + Math.cos(a) * edge, cy + Math.sin(a) * edge); c.stroke();
    }
    void core;
    c.restore();
  }

  function drawCore(c, cx, cy, core, ui, time, gameNow) {
    const max = Math.max(1, Number(game?.coreMax) || 100);
    const ratio = Math.max(0, Math.min(1, (game?.core ?? max) / max));
    const pulse = reduceMotion.matches ? 1 : 1 + 0.05 * Math.sin(time / 180) + (ratio < 0.3 ? 0.05 * Math.sin(time / 70) : 0);
    const r = core * pulse;
    c.save();
    const glow = c.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.9);
    const col = ratio < 0.3 ? ACCENT : ratio < 0.6 ? GOLD : TEAL;
    glow.addColorStop(0, ratio < 0.3 ? 'rgba(255, 91, 69, .55)' : ratio < 0.6 ? 'rgba(255, 209, 102, .5)' : 'rgba(43, 179, 163, .5)');
    glow.addColorStop(0.55, 'rgba(76, 201, 240, .14)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = glow;
    c.beginPath(); c.arc(cx, cy, r * 1.9, 0, Math.PI * 2); c.fill();

    c.fillStyle = INK; c.strokeStyle = col; c.lineWidth = 6 * ui;
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill(); c.stroke();
    // Energy fill rising with core power.
    c.save();
    c.beginPath(); c.arc(cx, cy, r * 0.86, 0, Math.PI * 2); c.clip();
    const fillH = r * 1.7 * ratio;
    const fill = c.createLinearGradient(0, cy + r - fillH, 0, cy + r);
    fill.addColorStop(0, ratio < 0.3 ? 'rgba(255, 91, 69, .85)' : ratio < 0.6 ? 'rgba(255, 209, 102, .85)' : 'rgba(43, 179, 163, .85)');
    fill.addColorStop(1, 'rgba(76, 201, 240, .35)');
    c.fillStyle = fill;
    const wob = reduceMotion.matches ? 0 : Math.sin(time / 220) * 3 * ui;
    c.fillRect(cx - r, cy + r - fillH + wob, r * 2, fillH + 6 * ui);
    c.restore();

    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = display(800, 30, ui);
    outlinedText(c, String(Math.max(0, Math.round(game?.core ?? max))), cx, cy - 2 * ui, PAPER, INK, 6 * ui);
    c.font = body(800, 20, ui);
    c.fillStyle = PAPER; c.globalAlpha = 0.8;
    c.fillText('INTI', cx, cy + r * 0.42);
    c.restore();
    void gameNow;
  }

  function drawGuard(c, g, cx, cy, orbitR, ui, time) {
    const x = cx + Math.cos(g.angle) * orbitR;
    const y = cy + Math.sin(g.angle) * orbitR;
    const s = ui;
    c.save();
    c.translate(x, y);
    c.rotate(g.angle + Math.PI / 2);
    // Thruster flame opposite the aim.
    if (!reduceMotion.matches) {
      const f = 12 * s + Math.sin(time / 50 + g.angle * 5) * 5 * s;
      c.fillStyle = GOLD; c.globalAlpha = 0.8;
      c.beginPath(); c.moveTo(-7 * s, 14 * s); c.lineTo(0, (14 + f) * s); c.lineTo(7 * s, 14 * s); c.closePath(); c.fill();
      c.globalAlpha = 1;
    }
    // Body.
    c.fillStyle = g.color; c.strokeStyle = INK; c.lineWidth = 4 * s;
    c.beginPath();
    c.moveTo(0, -22 * s); c.lineTo(17 * s, 6 * s); c.lineTo(8 * s, 18 * s); c.lineTo(-8 * s, 18 * s); c.lineTo(-17 * s, 6 * s);
    c.closePath(); c.fill(); c.stroke();
    // Cannon.
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 3 * s;
    roundRectPath(c, -4 * s, -34 * s, 8 * s, 18 * s, 3 * s); c.fill(); c.stroke();
    // Visor.
    c.fillStyle = INK;
    roundRectPath(c, -9 * s, -8 * s, 18 * s, 7 * s, 3 * s); c.fill();
    c.fillStyle = PAPER2;
    c.beginPath(); c.arc(-5 * s, -4.5 * s, 1.8 * s, 0, Math.PI * 2); c.arc(5 * s, -4.5 * s, 1.8 * s, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function drawEnemy(c, e, cx, cy, edge, core, ui, time) {
    if (e.radius > 1.08) return;
    const r = Math.max(core, e.radius * edge);
    const x = cx + Math.cos(e.angle) * r;
    const y = cy + Math.sin(e.angle) * r;
    const s = ui * (e.big ? 1.5 : 1) * (0.62 + 0.38 * (1 - Math.max(0, Math.min(1, e.radius))));
    const col = e.color || PAPER;
    c.save();
    c.translate(x, y);
    // Glow.
    c.shadowColor = col; c.shadowBlur = (e.big ? 26 : 14) * s;
    c.fillStyle = e.kind === 'gift' ? col : INK2;
    c.strokeStyle = e.kind === 'gift' ? INK : col;
    c.lineWidth = (e.big ? 5 : 3.5) * s;
    if (e.big) {
      // Boss: hexagon with crown spikes.
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + time / 1200;
        const px = Math.cos(a) * 26 * s, py = Math.sin(a) * 26 * s;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath(); c.fill(); c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = INK;
      c.beginPath(); c.arc(-8 * s, -4 * s, 3.4 * s, 0, Math.PI * 2); c.arc(8 * s, -4 * s, 3.4 * s, 0, Math.PI * 2); c.fill();
      c.strokeStyle = INK; c.lineWidth = 3 * s;
      c.beginPath(); c.arc(0, 4 * s, 8 * s, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    } else if (e.variant === 'armor') {
      // Armored enemy: extra ring that only guards aimed at it can break through.
      roundRectPath(c, -17 * s, -13 * s, 34 * s, 26 * s, 8 * s); c.fill(); c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = col;
      c.beginPath(); c.moveTo(-5 * s, 12 * s); c.lineTo(0, 21 * s); c.lineTo(6 * s, 12 * s); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = '#4CC9F0'; c.lineWidth = 5 * s;
      c.beginPath(); c.arc(0, -2 * s, 25 * s, 0, Math.PI * 2); c.stroke();
      c.fillStyle = INK;
      c.beginPath(); c.arc(-6 * s, -6 * s, 2.6 * s, 0, Math.PI * 2); c.arc(6 * s, -6 * s, 2.6 * s, 0, Math.PI * 2); c.fill();
    } else if (e.variant === 'split') {
      // Splitter: double outline, breaks into two small enemies when killed.
      roundRectPath(c, -17 * s, -13 * s, 34 * s, 26 * s, 8 * s); c.fill(); c.stroke();
      c.shadowBlur = 0;
      c.strokeStyle = '#FFD166'; c.lineWidth = 3 * s;
      roundRectPath(c, -10 * s, -7 * s, 20 * s, 14 * s, 5 * s); c.stroke();
      c.fillStyle = INK;
      c.beginPath(); c.arc(-6 * s, -2 * s, 2.6 * s, 0, Math.PI * 2); c.arc(6 * s, -2 * s, 2.6 * s, 0, Math.PI * 2); c.fill();
    } else if (e.variant === 'mini') {
      roundRectPath(c, -11 * s, -9 * s, 22 * s, 18 * s, 6 * s); c.fill(); c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = INK;
      c.beginPath(); c.arc(-4 * s, -1 * s, 2 * s, 0, Math.PI * 2); c.arc(4 * s, -1 * s, 2 * s, 0, Math.PI * 2); c.fill();
    } else {
      // Chat bubble enemy with two eyes.
      roundRectPath(c, -17 * s, -13 * s, 34 * s, 26 * s, 8 * s); c.fill(); c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = col;
      c.beginPath(); c.moveTo(-5 * s, 12 * s); c.lineTo(0, 21 * s); c.lineTo(6 * s, 12 * s); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = INK;
      c.beginPath(); c.arc(-6 * s, -2 * s, 2.6 * s, 0, Math.PI * 2); c.arc(6 * s, -2 * s, 2.6 * s, 0, Math.PI * 2); c.fill();
    }
    c.restore();

    // HP bar for bosses and hurt enemies.
    if (e.maxHp > 1 && e.hp < e.maxHp) {
      const bw = (e.big ? 60 : 38) * ui, bh = 7 * ui;
      const by = y - (e.big ? 40 : 26) * ui;
      c.fillStyle = INK; c.strokeStyle = PAPER; c.lineWidth = 2 * ui;
      roundRectPath(c, x - bw / 2, by, bw, bh, 4 * ui); c.fill(); c.stroke();
      c.fillStyle = col;
      roundRectPath(c, x - bw / 2 + 2 * ui, by + 2 * ui, Math.max(0, (bw - 4 * ui) * (e.hp / e.maxHp)), bh - 4 * ui, 3 * ui); c.fill();
    }

    // Label for bosses, or comment text when large enough.
    if (e.big) {
      c.font = display(800, 20, ui); c.textAlign = 'center'; c.textBaseline = 'bottom';
      outlinedText(c, String(e.label || 'BOS').toUpperCase(), x, y - 48 * ui, col, INK, 5 * ui);
      if (e.user?.name) {
        c.font = body(800, 20, ui);
        outlinedText(c, playerName(e.user.name), x, y - 68 * ui, PAPER, INK, 4 * ui);
      }
    } else if (e.label && s > 0.62) {
      const label = String(e.label).slice(0, 14);
      c.font = body(800, 20, ui);
      const tw = Math.min(canvas.offsetWidth * 0.32, c.measureText(label).width);
      const bw = tw + 16 * ui, bh = 24 * ui;
      const by = y - 30 * s - bh;
      c.fillStyle = PAPER2; c.strokeStyle = INK; c.lineWidth = 3 * ui;
      roundRectPath(c, x - bw / 2, by, bw, bh, 8 * ui); c.fill(); c.stroke();
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(label, x, by + bh / 2 + 1 * ui, tw);
    }
    void core;
  }

  // ---------- Main draw ----------
  function draw(time) {
    const W = canvas.offsetWidth, H = canvas.offsetHeight;
    if (!W || !H) return;
    const dt = dtOf(time);
    const nowMs = performance.now();
    const slow = nowMs < slowUntil && !reduceMotion.matches;
    ctx.clearRect(0, 0, W, H);
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, W, H);

    const ui = Math.max(0.95, Math.min(1.2, W / 600));
    ctx.save();
    if (nowMs < shakeUntil && !reduceMotion.matches) {
      const k = (shakeUntil - nowMs) / 560;
      ctx.translate((Math.random() - 0.5) * 14 * k, (Math.random() - 0.5) * 12 * k);
    }

    if (!game) {
      const { cx, cy, edge, core } = arenaGeom(W, H);
      drawArenaFloor(ctx, W, H, time, ui);
      drawCore(ctx, cx, cy, core, ui, time, 0);
      [0, 1, 2, 3].forEach((i) => drawGuard(ctx, { angle: time / 1600 + i * Math.PI / 2, color: SENDER_COLORS[i] }, cx, cy, edge * 0.52, ui, time));
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = display(800, 36, ui);
      outlinedText(ctx, 'ARENA NEON', W / 2, H * 0.13, GOLD, INK, 8);
      ctx.font = body(800, 20, ui);
      outlinedText(ctx, 'Komentar jadi musuh, hadiah jadi bos', W / 2, H * 0.13 + 44 * ui, PAPER, INK, 6);
      ctx.restore();
      return;
    }

    const geom = arenaGeom(W, H);
    const { cx, cy, edge } = geom;
    // Core radius follows the live state.
    const core = edge * (Number(game.coreRadius) || 0.14);
    const extraRad = Math.min(0.14, (nowMs - stateAt) / 1000) * 0.8;

    drawArenaFloor(ctx, W, H, time, ui);

    // Compute guard aim: nearest enemy in front.
    const enemies = (game.enemies || []).map((e) => ({ ...e, radius: Math.max(geom.core / edge, e.radius - extraRad) }));
    for (const e of enemies) drawEnemy(ctx, e, cx, cy, edge, core, ui, time);

    // Guards orbit and occasionally fire a visible tracer at the closest enemy.
    const guards = game.guards || [];
    const orbitR = edge * 0.52;
    const boosted = Number(game.guardBoostMs) > 0;
    if (boosted) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 209, 102, .55)'; ctx.lineWidth = 4 * ui;
      ctx.setLineDash([12 * ui, 10 * ui]); ctx.lineDashOffset = reduceMotion.matches ? 0 : -time / 25;
      ctx.beginPath(); ctx.arc(cx, cy, orbitR, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    guards.forEach((g, i) => {
      drawGuard(ctx, g, cx, cy, orbitR, ui, time);
      if (game.phase !== 'wave' || reduceMotion.matches) return;
      const target = enemies.slice().sort((a, b) => a.radius - b.radius)[0];
      if (!target) return;
      const gx = cx + Math.cos(g.angle) * orbitR, gy = cy + Math.sin(g.angle) * orbitR;
      const tx = cx + Math.cos(target.angle) * target.radius * edge;
      const ty = cy + Math.sin(target.angle) * target.radius * edge;
      const period = Math.max(0.12, (Number(game.timings?.fireMs) || 180) / 1000 * guards.length);
      if (((time / 1000 + i * 0.07) % period) < 0.05 && shots.length < 24) {
        shots.push({ x1: gx, y1: gy, x2: tx, y2: ty, color: g.color || GOLD, life: 0.14, max: 0.14 });
      }
    });

    // Tracers.
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.life -= dt;
      if (s.life <= 0) { shots.splice(i, 1); continue; }
      ctx.globalAlpha = s.life / s.max;
      ctx.strokeStyle = s.color; ctx.lineWidth = 4 * ui; ctx.lineCap = 'round';
      ctx.shadowColor = s.color; ctx.shadowBlur = 12 * ui;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;

    // Core.
    drawCore(ctx, cx, cy, core, ui, time, Date.now() + offset);

    // Combo indicator.
    if (combo >= 2 && nowMs < comboUntil) {
      const left = (comboUntil - nowMs) / 2600;
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.font = display(800, 30, ui);
      outlinedText(ctx, `COMBO x${combo}`, 24 * ui, 24 * ui, GOLD, INK, 7 * ui);
      ctx.fillStyle = INK; ctx.fillRect(24 * ui, 62 * ui, 150 * ui, 8 * ui);
      ctx.fillStyle = GOLD; ctx.fillRect(24 * ui, 62 * ui, 150 * ui * Math.max(0, left), 8 * ui);
      ctx.restore();
    }

    // Rings.
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      const k = 1 - r.life / r.maxLife;
      r.r = r.max * (0.2 + 0.8 * k);
      ctx.globalAlpha = (1 - k) * (1 - k) * 0.7;
      ctx.strokeStyle = r.color; ctx.lineWidth = 4 * ui;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Sparks and confetti.
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 380 * dt;
      if (p.kind === 'confetti') { p.rot += p.vr * dt; p.vx *= 0.985; }
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.kind === 'confetti') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Floating texts.
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt;
      if (f.life <= 0) { floaters.splice(i, 1); continue; }
      const k = 1 - f.life / f.max;
      ctx.globalAlpha = Math.min(1, f.life / f.max * 1.6);
      ctx.font = display(800, 26, ui);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      outlinedText(ctx, f.text, f.x, f.y - k * 60 * ui, f.color, INK, 7);
    }
    ctx.globalAlpha = 1;

    // Ranking card between matches.
    if (game.phase === 'ranking' && game.lastResult) {
      const r = game.lastResult;
      const cardW = Math.min(W - 90 * ui, 500 * ui), cardH = 240 * ui;
      const ax = W / 2 - cardW / 2, ay = H * 0.32 - cardH / 2;
      ctx.fillStyle = 'rgba(23, 19, 31, .88)'; ctx.strokeStyle = r.reason === 'jebol' ? ACCENT : GOLD; ctx.lineWidth = 6 * ui;
      roundRectPath(ctx, ax, ay, cardW, cardH, 24 * ui); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = display(800, 34, ui);
      outlinedText(ctx, r.reason === 'jebol' ? 'MATCH GAGAL' : 'MATCH MENANG', W / 2, ay + 52 * ui, r.reason === 'jebol' ? ACCENT : GOLD, INK, 8);
      ctx.font = display(800, 28, ui); ctx.fillStyle = PAPER;
      ctx.fillText(`Skor akhir ${r.score}`, W / 2, ay + 108 * ui);
      ctx.font = body(800, 20, ui);
      ctx.fillText(`Match ${game.matchNo} selesai, match baru sebentar lagi`, W / 2, ay + 152 * ui);
      ctx.fillText('Komentar jadi musuh, hadiah jadi bos', W / 2, ay + 188 * ui);
    }

    // Rest countdown card.
    if (game.phase === 'rest' && game.lastResult) {
      const r = game.lastResult;
      const cardW = Math.min(W - 90 * ui, 480 * ui), cardH = 200 * ui;
      const ax = W / 2 - cardW / 2, ay = H * 0.3 - cardH / 2;
      ctx.fillStyle = 'rgba(23, 19, 31, .84)'; ctx.strokeStyle = r.reason === 'jebol' ? ACCENT : GOLD; ctx.lineWidth = 6 * ui;
      roundRectPath(ctx, ax, ay, cardW, cardH, 24 * ui); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = display(800, 32, ui);
      outlinedText(ctx, r.reason === 'jebol' ? 'INTI JEBOL' : `GELOMBANG ${r.wave} AMAN`, W / 2, ay + 52 * ui, r.reason === 'jebol' ? ACCENT : GOLD, INK, 8);
      ctx.font = display(800, 26, ui); ctx.fillStyle = PAPER;
      ctx.fillText(`Skor ${r.score}`, W / 2, ay + 104 * ui);
      ctx.font = body(800, 20, ui);
      ctx.fillText(`Bonus +${r.bonus || 0} · Inti ${r.core}/100 · Bocor ${r.leaks}`, W / 2, ay + 146 * ui);
    }

    // Slow motion tint on boss kill.
    if (slow) {
      const k = (slowUntil - nowMs) / 650;
      ctx.fillStyle = `rgba(255, 209, 102, ${0.10 * k})`;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(255, 209, 102, ${0.4 * k})`; ctx.lineWidth = 16 * ui;
      ctx.strokeRect(8 * ui, 8 * ui, W - 16 * ui, H - 16 * ui);
    }
    // Low-time warning border during a wave.
    if (game.phase === 'wave') {
      const left = Number(game.phaseEndsAt || 0) - (Date.now() + offset);
      if (left > 0 && left <= 5000) {
        const a = 0.12 + 0.08 * Math.sin(time / 170);
        ctx.strokeStyle = `rgba(255, 91, 69, ${a})`;
        ctx.lineWidth = 24 * ui;
        ctx.strokeRect(12 * ui, 12 * ui, W - 24 * ui, H - 24 * ui);
      }
    }
    if (nowMs < flashUntil) {
      const k = 1 - (flashUntil - nowMs) / 340;
      ctx.fillStyle = flashColor === GOLD ? `rgba(255, 209, 102, ${0.24 * k})` : flashColor === TEAL ? `rgba(43, 179, 163, ${0.26 * k})` : `rgba(255, 91, 69, ${0.28 * k})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
    void maxCombo;
  }

  // ---------- Timer ----------
  function updateTimer() {
    if (!game) {
      $('timer').textContent = '0:00';
      const bar = $('waveBarFill');
      if (bar) { bar.style.width = '0%'; bar.classList.remove('urgent'); }
      return;
    }
    const nowMs = game.paused ? Number(game.now) : Date.now() + offset;
    const left = game.phaseEndsAt ? Math.max(0, game.phaseEndsAt - nowMs) : 0;
    const secs = Math.ceil(left / 1000);
    $('timer').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    const urgent = game.phase === 'wave' && (left <= 5000 || game.core <= 30);
    $('timerChip').classList.toggle('urgent', urgent);
    if (urgent && secs !== lastTickSec && game.phase === 'wave' && left <= 5000) { lastTickSec = secs; sfx('tick'); }
    const total = game.phase === 'ranking' ? Number(game.timings?.rankingMs) || 10000 : game.phase === 'rest' ? Number(game.timings?.restMs) || 5000 : Number(game.timings?.waveMs) || 40000;
    const pct = total > 0 ? Math.max(0, Math.min(100, (left / total) * 100)) : 0;
    const bar = $('waveBarFill');
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.classList.toggle('urgent', urgent);
    }
  }

  let loopRaf = 0;
  function loop(time) {
    loopRaf = 0;
    if (document.hidden) return;
    draw(time);
    updateTimer();
    if (game && (game.phase === 'wave' || game.phase === 'run') && Date.now() >= hostPinnedUntil && !game.paused) applyPhaseHost();
    loopRaf = requestAnimationFrame(loop);
  }
  function startLoop() { if (!loopRaf && !document.hidden) loopRaf = requestAnimationFrame(loop); }
  startLoop();

  // ---------- Audio ----------
  function applySettings(values = Live.settings || {}) {
    try {
      VoiceFX.setSettings({
        voiceFx: values.voiceFx !== false,
        voiceSoftness: Number(values.voiceSoftness ?? 70),
        voiceVolume: Number(values.voiceVolume ?? 90),
      });
    } catch {}
    try { Kit.audio.configure(values, Live.theme?.sounds || {}); } catch {}
  }
  function startAudio() {
    try {
      Kit.audio.init();
      Kit.audio.music(true);
    } catch {}
    try { VoiceFX.unlock(); } catch {}
  }

  Live.on('ready', (msg) => {
    if (msg.game) ingestState(msg.game);
    applySettings();
    attachHostLife();
    try { Kit.audio.init(); } catch {}
    if (Live.muted) $('startBtn').hidden = true;
  });
  Live.on('settings', (v) => applySettings(v));
  Live.on('game', (next) => ingestState(next));
  Live.on('tts', (ev) => {
    if (!ev?.url) return;
    const commentSide = ev.about === 'chat' || ev.about === 'gift';
    const profile = commentSide
      ? (Live.settings?.commentHostVoice === 'male' ? 'male' : 'female')
      : (Live.settings?.gameHostVoice === 'female' ? 'female' : 'male');
    try { VoiceFX.enqueue(ev.url, { profile }); } catch {}
  });
  Live.on('chat', (ev) => { if (Live.settings?.hostComment !== false) showComment(ev); });
  Live.on('gift', (ev) => { if (ev?.kind === 'gift') showGift(ev); });

  // ---------- Fullscreen + awake ----------
  const btn = $('startBtn');
  let soundOn = false;
  let wakeLock = null;
  async function keepAwake() { try { if ('wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch {} }
  btn.addEventListener('click', async () => {
    soundOn = true;
    startAudio();
    try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {}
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
    if (document.hidden) { cancelAnimationFrame(loopRaf); loopRaf = 0; }
    else { lastFrame = 0; startLoop(); }
    if (document.visibilityState === 'visible') lastFrame = 0;
    if (document.visibilityState === 'visible' && soundOn) { try { Kit.audio.music(true); } catch {} try { VoiceFX.unlock(); } catch {} keepAwake(); }
  });
  window.addEventListener('resize', applyStage);
  window.addEventListener('orientationchange', () => setTimeout(applyStage, 200));
})();
