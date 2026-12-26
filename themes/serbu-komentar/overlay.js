// Serbu Komentar overlay: arena state comes from the server; this file only draws it and runs the two hosts.
(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const canvas = $('arena');
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const GAME_LINES = {
    idle: 'Halo! Karakter kita siap, tembak semua komentarnya!',
    wave: 'Tembak semua komentar dan bos hadiah!',
    urgent: 'Lima detik lagi! Habisi sisa musuhnya!',
    rest: 'Gelombang selesai, karakter kita aman! Siap lanjut?',
    sad: 'Perisai jebol! Nggak apa-apa, kita bangkit lagi ya!',
    gift: 'Bos hadiah masuk! Tembak bareng-bareng!',
  };
  const COMMENT_IDLE = 'Tulis komentar, nanti kubacakan ya.';
  const ALLY_X = [0.16, 0.39, 0.61, 0.84];
  const TEAM_COLORS = ['#FF5B45', '#2BB3A3', '#FFD166', '#F4E8D7'];
  const INK = '#17131F', INK2 = '#2B2438', PAPER = '#F4E8D7', PAPER2 = '#FFF9EF', ACCENT = '#FF5B45', TEAL = '#2BB3A3', GOLD = '#FFD166';
  const SENDER_COLORS = ['#FF5B45', '#2BB3A3', '#FFD166', '#8B7CF6', '#F2866E', '#4ED6C4'];
  const ROLES = ['kapten', 'penembak', 'perisai', 'dokter'];

  let game = null;
  let offset = 0; // serverNow - Date.now()
  let stateAt = 0; // performance.now() when the last state arrived
  let prevEnemies = new Map();
  let prevShield = null;
  let prevScore = null;
  let seenWave = null;
  let bannerTimer = null;
  let hostPinnedUntil = 0;
  let hostTimer = null;
  let hostKey = '';
  let commentPinnedUntil = 0;
  let commentTimer = null;
  let commentKey = '';
  let rankingKey = '';
  let feedText = '';
  let seenResultKey = '';
  let lastFire = 0;
  let nextAlly = 0;
  let bgCanvas = null;
  let dpr = 1;
  let shakeUntil = 0;
  let breachAt = -9999;
  let flashUntil = 0, flashColor = ACCENT;
  let slowUntil = 0;
  let combo = 0, comboUntil = 0, maxCombo = 0;
  let maleLife = null, femaleLife = null;

  const allyFlash = [0, 0, 0, 0];
  const bullets = [];
  const sparks = [];
  const floaters = [];
  const rings = [];
  const hitAt = new Map();

  // ---------- Stage scaling: 1080x1920 portrait, 1920x1080 desktop / phone landscape ----------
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
    canvas.style.width = w + 'px';
    buildBackground(w, h);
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

  // Static backdrop is drawn once per resize, then pasted each frame.
  function buildBackground(w, h) {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
    const c = bgCanvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    const horizon = h * 0.54;
    const sky = c.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#100C18');
    sky.addColorStop(0.55, INK);
    sky.addColorStop(1, '#2B2140');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, horizon + 2);

    // Soft neon haze behind the skyline.
    const glowA = c.createRadialGradient(w * 0.2, horizon * 0.5, 10, w * 0.2, horizon * 0.5, w * 0.55);
    glowA.addColorStop(0, 'rgba(43, 179, 163, .22)');
    glowA.addColorStop(1, 'rgba(43, 179, 163, 0)');
    c.fillStyle = glowA; c.fillRect(0, 0, w, horizon);
    const glowB = c.createRadialGradient(w * 0.86, horizon * 0.7, 10, w * 0.86, horizon * 0.7, w * 0.5);
    glowB.addColorStop(0, 'rgba(255, 91, 69, .20)');
    glowB.addColorStop(1, 'rgba(255, 91, 69, 0)');
    c.fillStyle = glowB; c.fillRect(0, 0, w, horizon);

    // Stars.
    for (let i = 0; i < 70; i++) {
      const sx = ((i * 197 + 53) % 1000) / 1000 * w;
      const sy = ((i * 353 + 97) % 1000) / 1000 * horizon * 0.86;
      const r = 1 + (i % 3) * 0.7;
      c.globalAlpha = 0.25 + (i % 5) * 0.12;
      c.fillStyle = i % 7 === 0 ? GOLD : PAPER;
      c.beginPath(); c.arc(sx, sy, r, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;

    // Moon.
    const mx = w * 0.79, my = horizon * 0.28, mr = Math.min(w, h) * 0.085;
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 6;
    c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = 'rgba(23, 19, 31, .14)';
    c.beginPath(); c.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.22, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(mx + mr * 0.28, my + mr * 0.24, mr * 0.28, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(mx + mr * 0.1, my - mr * 0.42, mr * 0.14, 0, Math.PI * 2); c.fill();

    // Distant skyline layer.
    const backH = horizon * 0.34;
    c.fillStyle = '#1B1530';
    for (let x = -10, i = 0; x < w + 20; i++) {
      const bw = w * (0.055 + ((i * 37) % 5) * 0.012);
      const bh = backH * (0.45 + ((i * 53) % 7) / 12);
      c.fillRect(x, horizon - bh, bw + 1, bh);
      c.fillStyle = 'rgba(255, 209, 102, .35)';
      for (let wy = horizon - bh + 12; wy < horizon - 12; wy += 18) {
        for (let wx = x + 8; wx < x + bw - 8; wx += 14) {
          if (((wx * 7 + wy * 3 + i * 11) | 0) % 5 === 0) c.fillRect(wx, wy, 5, 7);
        }
      }
      c.fillStyle = '#1B1530';
      x += bw + w * 0.008;
    }

    // Front skyline with neon trims and antennas.
    const frontH = horizon * 0.2;
    for (let x = -6, i = 0; x < w + 20; i++) {
      const bw = w * (0.07 + ((i * 41) % 4) * 0.018);
      const bh = frontH * (0.38 + ((i * 29) % 6) / 14);
      c.fillStyle = '#120E1D';
      c.fillRect(x, horizon - bh, bw + 1, bh);
      const trim = [TEAL, ACCENT, GOLD][i % 3];
      c.fillStyle = trim; c.globalAlpha = 0.65;
      c.fillRect(x + 4, horizon - bh + 6, bw - 7, 4);
      c.globalAlpha = 1;
      // antennas / water towers
      c.strokeStyle = '#120E1D'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(x + bw * 0.3, horizon - bh); c.lineTo(x + bw * 0.3, horizon - bh - 18); c.stroke();
      c.fillStyle = ACCENT; c.beginPath(); c.arc(x + bw * 0.3, horizon - bh - 20, 4, 0, Math.PI * 2); c.fill();
      // windows
      c.fillStyle = 'rgba(244, 232, 215, .5)';
      for (let wy = horizon - bh + 20; wy < horizon - 12; wy += 20) {
        for (let wx = x + 9; wx < x + bw - 10; wx += 16) {
          if (((wx * 5 + wy * 7 + i * 13) | 0) % 4 === 0) {
            c.fillStyle = (wx + wy) % 3 === 0 ? GOLD : PAPER;
            c.globalAlpha = 0.5;
            c.fillRect(wx, wy, 6, 8);
            c.globalAlpha = 1;
          }
        }
      }
      x += bw + w * 0.012;
    }

    // Horizon strip glow.
    c.fillStyle = 'rgba(43, 179, 163, .30)';
    c.fillRect(0, horizon - 2, w, 5);

    // Ground plane with perspective grid converging above the horizon.
    const ground = c.createLinearGradient(0, horizon, 0, h);
    ground.addColorStop(0, '#241B36');
    ground.addColorStop(0.55, '#1A1428');
    ground.addColorStop(1, '#120E1C');
    c.fillStyle = ground;
    c.fillRect(0, horizon, w, h - horizon);
    const vx = w * 0.5, vy = horizon - h * 0.3;
    c.strokeStyle = 'rgba(43, 179, 163, .22)';
    c.lineWidth = 2;
    for (let i = -9; i <= 9; i++) {
      const bx = w * 0.5 + i * w * 0.11;
      const t = horizon === vy ? 0 : (horizon - vy) / (h - vy);
      const sx = vx + (bx - vx) * t;
      c.beginPath(); c.moveTo(sx, horizon); c.lineTo(bx, h); c.stroke();
    }
    let ly = horizon + 18;
    let step = 14;
    while (ly < h) {
      c.strokeStyle = `rgba(43, 179, 163, ${0.10 + 0.10 * ((ly - horizon) / (h - horizon))})`;
      c.beginPath(); c.moveTo(0, ly); c.lineTo(w, ly); c.stroke();
      ly += step;
      step *= 1.28;
    }

    // Subtle arena side rails.
    c.fillStyle = 'rgba(23, 19, 31, .55)';
    c.fillRect(0, horizon, 18, h - horizon);
    c.fillRect(w - 18, horizon, 18, h - horizon);
    c.fillStyle = 'rgba(255, 209, 102, .35)';
    for (let y = horizon + 60; y < h; y += 140) {
      c.fillRect(6, y, 6, 18);
      c.fillRect(w - 12, y, 6, 18);
    }
  }

  // ---------- Hosts ----------
  function attachHostLife() {
    if (!window.HostLife?.attach) return;
    for (const [sel, min, span] of [['.host-game .host-breathe', 3.1, 1.3], ['.host-comment .comment-breathe', 3.3, 1.3]]) {
      const el = document.querySelector(sel);
      if (!el || el.dataset.breath) continue;
      el.dataset.breath = '1';
      el.style.animationDuration = `${(min + Math.random() * span).toFixed(2)}s`;
      el.style.animationDelay = `${(-Math.random() * 2).toFixed(2)}s`;
    }
    if (!maleLife) maleLife = HostLife.attach(document.querySelector('.host-game .host-breathe'), {
      kind: 'male', gestureEl: $('hostMotion'),
      getVoiceProfile: () => Live.settings?.gameHostVoice === 'female' ? 'female' : 'male',
    });
    if (!femaleLife) femaleLife = HostLife.attach(document.querySelector('.host-comment .comment-breathe'), {
      kind: 'female', gestureEl: $('hostCommentReact'),
      getVoiceProfile: () => Live.settings?.commentHostVoice === 'male' ? 'male' : 'female',
    });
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
      rest: [{ transform: 'rotate(0)' }, { transform: 'translateY(-6px) rotate(9deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(0)' }],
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
    if (game.phase === 'rest') return r.reason === 'jebol' ? { state: 'sad', text: GAME_LINES.sad } : { state: 'win', text: `${GAME_LINES.rest} Skor ${game.score}.` };
    if (game.phase === 'wave') {
      const left = Number(game.phaseEndsAt || 0) - (Date.now() + offset);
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

  // Viewer comments go to the comment host, filtered like the game 1 host.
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
    showBanner(`${name} kirim ${giftName}!`, ev.big ? 'bad' : 'good', 2400);
    sfx('boss', { rate: ev.big ? 0.9 : 1.08, volume: 0.7 });
    if (ev.big) shakeUntil = performance.now() + (reduceMotion.matches ? 0 : 300);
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

  // ---------- Spark, floater, bullet helpers ----------
  function burst(x, y, color, n = 12, power = 260, kind = 'spark') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      sparks.push({
        x, y,
        vx: Math.cos(a) * power * (0.4 + Math.random()),
        vy: Math.sin(a) * power * (0.4 + Math.random()),
        life: 0.5, max: 0.5,
        color: kind === 'confetti' ? SENDER_COLORS[i % SENDER_COLORS.length] : color,
        size: 3 + Math.random() * 4, kind,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
      });
    }
    if (sparks.length > 200) sparks.splice(0, sparks.length - 200);
  }
  function shockRing(x, y, color, size = 90) {
    rings.push({ x, y, color, r: 8, max: size, life: 0.4, maxLife: 0.4 });
    if (rings.length > 16) rings.shift();
  }
  function floatText(x, y, text, color) {
    floaters.push({ x, y, text, color, life: 0.95, max: 0.95 });
    if (floaters.length > 16) floaters.shift();
  }

  // ---------- Game state ----------
  function ingestState(next) {
    if (!next) return;
    offset = Number(next.now || Date.now()) - Date.now();
    const old = game;
    game = next;
    stateAt = performance.now();
    const nowMs = performance.now();
    const W = canvas.offsetWidth || 1, H = canvas.offsetHeight || 1;
    const prevById = new Map((old?.enemies || []).map((e) => [e.id, e]));
    const nowIds = new Set((next.enemies || []).map((e) => e.id));

    // Hit flash for enemies that survived a hit.
    for (const e of next.enemies || []) {
      const before = prevById.get(e.id);
      if (before && Number(e.hp) < Number(before.hp)) {
        hitAt.set(e.id, nowMs);
        if (e.kind === 'gift') floatText(Math.max(50, Math.min(W - 50, e.x * W)), Math.max(80, e.y * H) - 40, `-${Math.max(1, before.hp - e.hp)}`, ACCENT);
      }
    }
    for (const id of [...hitAt.keys()]) if (nowMs - hitAt.get(id) > 420) hitAt.delete(id);
    const dKills = old ? Math.max(0, (Number(next.totals?.kills) || 0) - (Number(old.totals?.kills) || 0)) : 0;
    if (dKills > 0) {
      if (nowMs < comboUntil) combo += dKills; else combo = dKills;
      comboUntil = nowMs + 2400;
      maxCombo = Math.max(maxCombo, combo);
      sfx('hit', { rate: Math.min(1.6, 0.9 + combo * 0.05), volume: 0.7 });
      if (combo >= 3) {
        sfx('combo', { rate: Math.min(1.5, 0.9 + combo * 0.04), volume: 0.75 });
        floatText(W / 2 + (Math.random() - 0.5) * W * 0.25, H * 0.3, `COMBO x${combo}`, GOLD);
      }
    }
    if (old && next.phase === 'wave' && old.phase !== 'wave') sfx('wave');
    if (old && next.phase === 'rest' && old.phase === 'wave') {
      if (next.lastResult?.reason === 'jebol') sfx('lose');
      else { sfx('win'); sfx('finish', { volume: 0.6 }); combo = 0; }
      flashUntil = nowMs + 300; flashColor = next.lastResult?.reason === 'jebol' ? ACCENT : GOLD;
    }

    if (old?.phase === 'wave' && next.phase === 'rest' && next.lastResult?.reason === 'jebol') {
      breachAt = nowMs;
      shakeUntil = nowMs + (reduceMotion.matches ? 0 : 460);
      shockRing(W / 2, (Number(next.defenseY) || 0.8) * H, ACCENT, Math.min(W, H) * 0.6);
    }

    const lost = [...prevEnemies.values()].filter((e) => !nowIds.has(e.id));
    if (old && lost.length) {
      const dmg = Math.max(0, Number(prevShield || 0) - Number(next.shield || 0));
      const leaked = dmg > 0 && next.phase === 'rest' && next.lastResult?.reason === 'jebol';
      const gain = Math.max(0, Number(next.score || 0) - Number(prevScore || 0));
      for (const e of lost) {
        const px = Math.max(46, Math.min(W - 46, e.x * W));
        const py = Math.max(60, Math.min(0.92, e.y) * H);
        if (leaked && (e.big || lost.length === 1)) {
          burst(px, py, ACCENT, 26, 380); floatText(px, py - 24, `-${e.damage} perisai`, ACCENT);
          sfx('boom', { rate: 0.75, volume: 0.85 });
        } else if (!leaked) {
          burst(px, py, e.color || PAPER, e.big ? 36 : 11, e.big ? 420 : 240, e.big ? 'confetti' : 'spark');
          shockRing(px, py, e.color || PAPER, e.big ? 190 : 90);
          if (e.big) {
            sfx('boom', { volume: 0.9 });
            sfx('boss', { volume: 0.8 });
            shakeUntil = nowMs + (reduceMotion.matches ? 0 : 480);
            slowUntil = nowMs + 650;
            flashUntil = nowMs + 260; flashColor = GOLD;
            floatText(px, py - 52, 'BOS TUMBANG!', GOLD);
          } else {
            sfx('hit', { rate: 0.95 + Math.random() * 0.2, volume: 0.45 });
          }
          floatText(px, py - 26, `+${e.score || 10}`, GOLD);
        }
      }
      if (gain > 0 && !leaked) floatText(W / 2, H * 0.16, `+${gain}`, GOLD);
    }
    if (old && next.phase === 'wave' && Number(next.shield) < Number(prevShield || 0) && next.lastResult?.reason !== 'jebol') {
      sfx('shield', { rate: 0.8, volume: 0.6 });
      combo = 0;
    }
    prevEnemies = new Map((next.enemies || []).map((e) => [e.id, { ...e }]));
    prevShield = next.shield;
    prevScore = next.score;
    render();
  }

  function render() {
    if (!game) return;
    stage.dataset.phase = game.phase;
    $('score').textContent = String(game.score || 0);
    $('wave').textContent = String(game.wave || 1);
    renderRanking();
    const feed = (game.feed || [])[0]?.text || '';
    if (feed !== feedText) { feedText = feed; $('feedLine').textContent = feed; }
    if (seenWave !== game.wave) {
      const first = seenWave == null;
      seenWave = game.wave;
      if (!first && game.phase === 'wave') showBanner(`GELOMBANG ${game.wave}`, 'good', 1600);
      else if (game.phase === 'wave') showBanner(`GELOMBANG ${game.wave}`, 'good', 1600);
    }
    if (game.phase === 'rest' && game.lastResult) {
      const r = game.lastResult;
      const rk = `${r.wave}|${r.reason}|${r.score}`;
      if (rk !== seenResultKey) {
        seenResultKey = rk;
        showBanner(r.reason === 'jebol' ? 'PERISAI JEBOL!' : `GELOMBANG SELESAI +${r.bonus || 0}`, r.reason === 'jebol' ? 'bad' : 'good', 2400);
      }
    }
    applyPhaseHost();
  }

  // ---------- Drawing helpers ----------
  let lastFrame = 0;
  function dtOf(time) {
    const dt = lastFrame ? Math.max(0.008, Math.min(0.034, (time - lastFrame) / 1000)) : 0.016;
    lastFrame = time;
    return dt;
  }
  function hashColor(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return SENDER_COLORS[Math.abs(h) % SENDER_COLORS.length];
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

  // ---------- Arena pieces ----------
  function drawWall(c, W, dy, pct, time, nowMs, ui, phase) {
    const h = 46 * ui;
    const top = dy - h / 2;
    const breach = nowMs - breachAt < 750 ? 1 - (nowMs - breachAt) / 750 : 0;
    const jitter = breach && !reduceMotion.matches ? (Math.random() - 0.5) * 7 * breach : 0;

    // Side pillars.
    for (const px of [3, W - 15]) {
      c.fillStyle = INK; c.strokeStyle = PAPER; c.lineWidth = 3;
      roundRectPath(c, px, top - 10 * ui, 12, h + 20 * ui, 4); c.fill(); c.stroke();
      c.fillStyle = pct > 0 ? TEAL : ACCENT;
      c.fillRect(px + 3, top + 2, 6, h - 4);
    }

    const margin = 20 * ui;
    const gap = 7 * ui;
    const n = Math.max(4, Math.round((W - margin * 2) / (68 * ui)));
    const pw = (W - margin * 2 - gap * (n - 1)) / n;

    for (let i = 0; i < n; i++) {
      const px = margin + i * (pw + gap) + jitter;
      const lit = pct > 0.01 && (i + 0.5) / n <= pct + 0.1;
      const alpha = pct > 0.01 ? (lit ? 0.42 + 0.1 * Math.sin(time / 300 + i * 0.9) : 0.1) : 0.05;
      if (lit) {
        c.shadowColor = 'rgba(43, 179, 163, .65)';
        c.shadowBlur = 18 * ui;
      }
      c.fillStyle = breach > 0
        ? `rgba(255, 91, 69, ${0.28 + 0.4 * breach})`
        : `rgba(43, 179, 163, ${alpha})`;
      c.strokeStyle = breach > 0 ? ACCENT : (lit ? TEAL : 'rgba(43, 179, 163, .35)');
      c.lineWidth = 3;
      roundRectPath(c, px, top, pw, h, 6); c.fill(); c.stroke();
      c.shadowBlur = 0;
      // Cell lines inside each energy panel.
      c.strokeStyle = 'rgba(255, 249, 239, .18)'; c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(px + pw * 0.33, top + 4); c.lineTo(px + pw * 0.33, top + h - 4);
      c.moveTo(px + pw * 0.66, top + 4); c.lineTo(px + pw * 0.66, top + h - 4);
      c.stroke();
    }

    // Top rail with a sweeping pulse.
    c.strokeStyle = 'rgba(244, 232, 215, .55)';
    c.lineWidth = 4 * ui;
    c.setLineDash([18 * ui, 10 * ui]);
    c.lineDashOffset = reduceMotion.matches ? 0 : -(time / 30) % 28;
    c.beginPath(); c.moveTo(14 * ui, top - 5 * ui); c.lineTo(W - 14 * ui, top - 5 * ui); c.stroke();
    c.setLineDash([]);

    // Cracks grow as the shield drops; a breach adds fresh bright cracks.
    const crackCount = Math.min(9, Math.floor((1 - pct) * 7) + (breach > 0 ? 2 : 0));
    c.strokeStyle = breach > 0 ? PAPER : 'rgba(23, 19, 31, .75)';
    c.lineWidth = 3;
    for (let k = 0; k < crackCount; k++) {
      const cx = W * (0.12 + ((k * 137 + 53) % 760) / 1000);
      const dir = k % 2 ? 1 : -1;
      c.beginPath();
      c.moveTo(cx, top + 2);
      c.lineTo(cx + dir * 9 * ui, top + h * 0.4);
      c.lineTo(cx - dir * 5 * ui, top + h * 0.7);
      c.lineTo(cx + dir * 11 * ui, top + h - 2);
      c.stroke();
    }

    // Shield bar under the wall.
    const barY = top + h + 9 * ui;
    const barH = 14 * ui;
    c.fillStyle = 'rgba(244, 232, 215, .16)';
    roundRectPath(c, margin, barY, W - margin * 2, barH, barH / 2); c.fill();
    c.strokeStyle = 'rgba(244, 232, 215, .5)'; c.lineWidth = 2;
    roundRectPath(c, margin, barY, W - margin * 2, barH, barH / 2); c.stroke();
    const fillW = Math.max(barH, (W - margin * 2) * pct);
    c.fillStyle = pct > 0.35 ? TEAL : ACCENT;
    roundRectPath(c, margin, barY, fillW, barH, barH / 2); c.fill();
    // Segment marks.
    c.fillStyle = 'rgba(23, 19, 31, .45)';
    for (let s = 1; s < 10; s++) c.fillRect(margin + (W - margin * 2) * s / 10 - 1, barY + 1, 2, barH - 2);

    // Labels above the wall.
    const ly = top - 16 * ui;
    c.textBaseline = 'bottom';
    c.textAlign = 'left';
    c.font = display(800, 20, ui);
    outlinedText(c, `PERISAI ${Math.round(pct * (game?.shieldMax || 100))}`, margin, ly, pct <= 0.35 ? ACCENT : PAPER, INK, 6);
    c.textAlign = 'right';
    c.fillStyle = phase === 'wave' ? TEAL : GOLD;
    outlinedText(c, phase === 'wave' ? 'TEMBAK OTOMATIS' : 'ISTIRAHAT', W - margin, ly, phase === 'wave' ? TEAL : GOLD, INK, 6);

  }

  function drawAlly(c, a, i, x, base, aim, ui, time, flash) {
    const color = a.color || TEAM_COLORS[i % 4];
    const role = ROLES[i % 4];
    const bob = Math.sin(time / 430 + i * 1.3) * 2.5 * ui;
    const kick = flash > 0 ? (flash / 130) * 7 * ui : 0;
    const faceDir = Math.cos(aim) >= 0 ? 1 : -1;

    c.save();
    c.translate(x, base);
    // Ground shadow.
    c.fillStyle = 'rgba(0, 0, 0, .42)';
    c.beginPath(); c.ellipse(0, 2 * ui, 34 * ui, 9 * ui, 0, 0, Math.PI * 2); c.fill();
    c.translate(0, bob);

    const ink = INK, lw = 4 * ui;
    // Boots and legs.
    c.fillStyle = INK; c.strokeStyle = INK; c.lineWidth = lw;
    roundRectPath(c, -17 * ui, -18 * ui, 14 * ui, 18 * ui, 4 * ui); c.fill();
    roundRectPath(c, 3 * ui, -18 * ui, 14 * ui, 18 * ui, 4 * ui); c.fill();
    c.fillStyle = PAPER;
    roundRectPath(c, -18 * ui, -8 * ui, 16 * ui, 8 * ui, 3 * ui); c.fill(); c.stroke();
    roundRectPath(c, 2 * ui, -8 * ui, 16 * ui, 8 * ui, 3 * ui); c.fill(); c.stroke();

    // Back items per role.
    if (role === 'perisai') {
      c.save(); c.translate(-25 * ui, -48 * ui); c.rotate(-0.22);
      c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = lw;
      roundRectPath(c, -12 * ui, -24 * ui, 24 * ui, 48 * ui, 8 * ui); c.fill(); c.stroke();
      c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 5 * ui, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    if (role === 'dokter') {
      c.fillStyle = TEAL; c.strokeStyle = INK; c.lineWidth = lw;
      roundRectPath(c, 16 * ui, -44 * ui, 20 * ui, 26 * ui, 6 * ui); c.fill(); c.stroke();
      c.fillStyle = PAPER;
      c.fillRect(24 * ui, -38 * ui, 4 * ui, 14 * ui);
      c.fillRect(19 * ui, -33 * ui, 14 * ui, 4 * ui);
    }

    // Torso.
    c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = lw;
    roundRectPath(c, -23 * ui, -58 * ui, 46 * ui, 42 * ui, 13 * ui); c.fill(); c.stroke();
    // Chest details.
    if (role === 'kapten') {
      c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = 2.5 * ui;
      c.beginPath();
      for (let k = 0; k < 5; k++) {
        const ang = -Math.PI / 2 + k * Math.PI * 2 / 5;
        const ang2 = ang + Math.PI / 5;
        c.lineTo(0 + Math.cos(ang) * 9 * ui, -39 * ui + Math.sin(ang) * 9 * ui);
        c.lineTo(0 + Math.cos(ang2) * 4 * ui, -39 * ui + Math.sin(ang2) * 4 * ui);
      }
      c.closePath(); c.fill(); c.stroke();
    } else if (role === 'penembak') {
      c.fillStyle = INK;
      for (let k = 0; k < 4; k++) c.fillRect((-17 + k * 9) * ui, -29 * ui, 6 * ui, 10 * ui);
      c.fillStyle = GOLD;
      for (let k = 0; k < 4; k++) c.fillRect((-16 + k * 9) * ui, -28 * ui, 3 * ui, 4 * ui);
    } else if (role === 'perisai') {
      c.fillStyle = 'rgba(255, 249, 239, .35)';
      roundRectPath(c, -16 * ui, -53 * ui, 32 * ui, 12 * ui, 5 * ui); c.fill();
      c.strokeStyle = INK; c.lineWidth = 2.5 * ui;
      c.beginPath(); c.moveTo(0, -51 * ui); c.lineTo(0, -24 * ui); c.stroke();
    } else {
      c.fillStyle = PAPER;
      c.fillRect(-4 * ui, -54 * ui, 8 * ui, 30 * ui);
      c.fillStyle = TEAL;
      c.beginPath(); c.arc(0, -38 * ui, 8 * ui, 0, Math.PI * 2); c.fill();
      c.strokeStyle = INK; c.lineWidth = 2.5 * ui;
      c.beginPath(); c.moveTo(0, -45 * ui); c.lineTo(0, -31 * ui); c.moveTo(-7 * ui, -38 * ui); c.lineTo(7 * ui, -38 * ui); c.stroke();
    }
    // Belt.
    c.fillStyle = INK;
    c.fillRect(-22 * ui, -22 * ui, 44 * ui, 6 * ui);
    c.fillStyle = GOLD;
    c.fillRect(-6 * ui, -23 * ui, 12 * ui, 8 * ui);

    // Head / helmet.
    c.fillStyle = PAPER2; c.strokeStyle = INK; c.lineWidth = lw;
    c.beginPath(); c.arc(0, -73 * ui, 19 * ui, 0, Math.PI * 2); c.fill(); c.stroke();
    if (role === 'kapten') {
      c.save(); c.translate(-4 * ui, -89 * ui); c.rotate(-0.2);
      c.fillStyle = ACCENT; c.strokeStyle = INK; c.lineWidth = lw;
      roundRectPath(c, -20 * ui, -7 * ui, 40 * ui, 13 * ui, 6 * ui); c.fill(); c.stroke();
      c.fillStyle = GOLD; c.beginPath(); c.arc(6 * ui, -8 * ui, 4 * ui, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (role === 'penembak') {
      c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = lw;
      c.beginPath(); c.arc(0, -82 * ui, 18 * ui, Math.PI, Math.PI * 2); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = GOLD; c.fillRect(-3 * ui, -101 * ui, 6 * ui, 10 * ui);
    } else if (role === 'perisai') {
      c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = lw;
      c.beginPath(); c.moveTo(-14 * ui, -88 * ui); c.lineTo(0, -100 * ui); c.lineTo(14 * ui, -88 * ui); c.closePath(); c.fill(); c.stroke();
    } else {
      c.fillStyle = TEAL; c.strokeStyle = INK; c.lineWidth = lw;
      roundRectPath(c, -15 * ui, -93 * ui, 30 * ui, 14 * ui, 5 * ui); c.fill(); c.stroke();
      c.fillStyle = PAPER;
      c.fillRect(-2.5 * ui, -91 * ui, 5 * ui, 10 * ui);
      c.fillRect(-5 * ui, -88 * ui, 10 * ui, 4 * ui);
    }
    // Visor band and glowing eyes.
    c.fillStyle = INK;
    roundRectPath(c, -14 * ui, -80 * ui, 28 * ui, 12 * ui, 5 * ui); c.fill();
    c.fillStyle = color === PAPER ? ACCENT : color;
    const eyeShift = faceDir * 3 * ui;
    roundRectPath(c, -9 * ui + eyeShift, -77 * ui, 7 * ui, 5 * ui, 2 * ui); c.fill();
    roundRectPath(c, 2 * ui + eyeShift, -77 * ui, 7 * ui, 5 * ui, 2 * ui); c.fill();

    // Weapon aimed at the nearest enemy.
    const pivotX = 14 * ui * faceDir, pivotY = -46 * ui;
    const length = role === 'penembak' ? 52 * ui : role === 'dokter' ? 32 * ui : 38 * ui;
    c.save();
    c.translate(pivotX - Math.cos(aim) * kick, pivotY - Math.sin(aim) * kick);
    c.rotate(aim + Math.PI / 2);
    c.fillStyle = INK; c.strokeStyle = INK; c.lineWidth = 3 * ui;
    if (role === 'penembak') {
      roundRectPath(c, -5 * ui, -length, 10 * ui, length - 8 * ui, 3 * ui); c.fill();
      c.fillStyle = PAPER; c.fillRect(-2 * ui, -length + 4 * ui, 4 * ui, length - 18 * ui);
      c.fillStyle = GOLD; c.fillRect(-8 * ui, -length + 20 * ui, 16 * ui, 5 * ui);
    } else if (role === 'perisai') {
      roundRectPath(c, -7 * ui, -length, 14 * ui, length - 6 * ui, 4 * ui); c.fill();
      c.fillStyle = GOLD; c.fillRect(-9 * ui, -length + 2 * ui, 18 * ui, 7 * ui);
    } else {
      roundRectPath(c, -5 * ui, -length, 10 * ui, length - 8 * ui, 3 * ui); c.fill();
      c.fillStyle = role === 'dokter' ? TEAL : GOLD;
      c.fillRect(-4 * ui, -length + 3 * ui, 8 * ui, 5 * ui);
    }
    // Arm holding the weapon.
    c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = 3 * ui;
    roundRectPath(c, -6 * ui, -10 * ui, 12 * ui, 16 * ui, 5 * ui); c.fill(); c.stroke();
    // Muzzle flash.
    if (flash > 0) {
      const f = Math.min(1, flash / 70);
      c.globalAlpha = f;
      c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = 2.5 * ui;
      c.beginPath();
      for (let k = 0; k < 8; k++) {
        const ang = k * Math.PI / 4;
        const rr = (k % 2 ? 6 : 15) * ui;
        c.lineTo(Math.cos(ang) * rr * 0.75, -length - 2 * ui + Math.sin(ang) * rr);
      }
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = PAPER2;
      c.beginPath(); c.arc(0, -length - 2 * ui, 5 * ui, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    }
    c.restore();

    // Name tag at the feet.
    c.font = display(800, 20, ui);
    c.textAlign = 'center'; c.textBaseline = 'top';
    outlinedText(c, a.name || 'Karakter', 0, 12 * ui, PAPER, INK, 6);
    c.restore();
  }

  function drawChatEnemy(c, e, ex, ey, ui, time, hit) {
    const label = String(e.label || 'Komentar').slice(0, 20);
    const name = String(e.user?.name || '').slice(0, 16);
    c.font = body(800, 21, ui);
    const tw = Math.min(canvas.offsetWidth - 150 * ui, c.measureText(label).width);
    const avatarR = 16 * ui;
    const pad = 12 * ui;
    const bw = pad * 2 + avatarR * 2 + 8 * ui + tw;
    const bh = 52 * ui;
    const sx = Math.sin(time / 720 + ex * 0.02) * 0.04;
    c.save();
    c.translate(ex, ey);
    c.rotate(sx);
    if (hit) { const s = 1 + hit * 0.12; c.scale(s, s); }

    // Offset shadow.
    c.fillStyle = 'rgba(0, 0, 0, .48)';
    roundRectPath(c, -bw / 2 + 5 * ui, -bh / 2 + 6 * ui, bw, bh, 16 * ui); c.fill();
    // Tail.
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 4 * ui; c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-11 * ui, bh / 2 - 3 * ui); c.lineTo(0, bh / 2 + 14 * ui); c.lineTo(11 * ui, bh / 2 - 3 * ui);
    c.closePath(); c.fill(); c.stroke();
    // Bubble body.
    c.fillStyle = hit ? PAPER2 : PAPER;
    c.strokeStyle = INK; c.lineWidth = 4 * ui;
    roundRectPath(c, -bw / 2, -bh / 2, bw, bh, 16 * ui); c.fill(); c.stroke();
    // Cover the tail seam.
    c.fillStyle = hit ? PAPER2 : PAPER;
    c.fillRect(-9 * ui, bh / 2 - 6 * ui, 18 * ui, 6 * ui);

    // Sender avatar.
    const ax = -bw / 2 + pad + avatarR;
    c.fillStyle = hashColor((e.user?.id || '') + name); c.strokeStyle = INK; c.lineWidth = 3 * ui;
    c.beginPath(); c.arc(ax, 0, avatarR, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = INK; c.font = display(800, 21, ui); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText((name || 'P').trim().charAt(0).toUpperCase(), ax, 1 * ui);

    // Comment text.
    c.fillStyle = INK; c.font = body(800, 21, ui); c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(label, ax + avatarR + 8 * ui, 1 * ui, tw);

    // Sender name above the bubble.
    if (name) {
      c.font = body(800, 20, ui); c.textAlign = 'center'; c.textBaseline = 'bottom';
      outlinedText(c, name, 0, -bh / 2 - 7 * ui, PAPER, INK, 6);
    }
    // Small HP pip when damaged.
    if (Number(e.maxHp) > 1 && Number(e.hp) < Number(e.maxHp)) {
      const w = bw * 0.5;
      c.fillStyle = INK; roundRectPath(c, -w / 2 - 2, -bh / 2 + 2, w + 4, 8 * ui, 3); c.fill();
      c.fillStyle = ACCENT; roundRectPath(c, -w / 2, -bh / 2 + 4, w * Math.max(0, e.hp / e.maxHp), 4 * ui, 2); c.fill();
    }
    if (hit) {
      c.globalAlpha = hit * 0.55;
      c.fillStyle = PAPER2;
      roundRectPath(c, -bw / 2, -bh / 2, bw, bh, 16 * ui); c.fill();
      c.globalAlpha = 1;
    }
    c.restore();
  }

  function drawCrown(c, y, w, ui) {
    c.save();
    c.translate(0, y);
    c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = 5 * ui; c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-w * 0.5, 0);
    c.lineTo(-w * 0.58, -w * 0.42);
    c.lineTo(-w * 0.22, -w * 0.2);
    c.lineTo(0, -w * 0.56);
    c.lineTo(w * 0.22, -w * 0.2);
    c.lineTo(w * 0.58, -w * 0.42);
    c.lineTo(w * 0.5, 0);
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = ACCENT; c.strokeStyle = INK; c.lineWidth = 3 * ui;
    c.beginPath(); c.arc(0, -w * 0.1, w * 0.13, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = TEAL;
    c.beginPath(); c.arc(-w * 0.32, -w * 0.12, w * 0.08, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(w * 0.32, -w * 0.12, w * 0.08, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function drawAngryEyes(c, x, y, gap, size, ui, glow = PAPER) {
    c.fillStyle = INK;
    for (const s of [-1, 1]) {
      c.beginPath(); c.ellipse(x + s * gap, y, size, size * 1.15, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = glow;
      c.beginPath(); c.arc(x + s * gap + size * 0.25, y - size * 0.3, size * 0.32, 0, Math.PI * 2); c.fill();
      c.fillStyle = INK;
    }
    c.strokeStyle = INK; c.lineWidth = 4.5 * ui; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - gap - size, y - size * 1.7); c.lineTo(x - gap + size * 0.6, y - size * 0.9); c.stroke();
    c.beginPath(); c.moveTo(x + gap + size, y - size * 1.7); c.lineTo(x + gap - size * 0.6, y - size * 0.9); c.stroke();
  }

  function drawBoss(c, e, ex, ey, ui, time, hit) {
    const r = (e.big ? 58 : 43) * ui;
    const color = e.color || GOLD;
    const isRose = /rose|mawar/i.test(e.label);
    const isHeart = /finger|hati/i.test(e.label);
    const float = Math.sin(time / 520 + ex * 0.01) * 5 * ui;
    const pulse = isHeart ? 1 + 0.045 * Math.sin(time / 170) : 1;
    c.save();
    c.translate(ex, ey + float);
    if (hit) { const s = 1 + hit * 0.12; c.scale(s, s); }

    // Aura and orbit ring.
    const aura = c.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.1);
    aura.addColorStop(0, color + '88');
    aura.addColorStop(1, color + '00');
    c.fillStyle = aura;
    c.beginPath(); c.arc(0, 0, r * 2.1, 0, Math.PI * 2); c.fill();
    c.save();
    c.rotate(time / (reduceMotion.matches ? 99999 : 1600));
    c.strokeStyle = color; c.lineWidth = 4 * ui;
    c.setLineDash([12 * ui, 14 * ui]);
    c.beginPath(); c.arc(0, 0, r * 1.5, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    c.restore();

    c.scale(pulse, pulse);
    c.lineJoin = 'round';

    if (isRose) {
      // Leaves.
      for (const s of [-1, 1]) {
        c.save(); c.translate(s * r * 0.62, r * 0.72); c.rotate(s * 0.55);
        c.fillStyle = TEAL; c.strokeStyle = INK; c.lineWidth = 5 * ui;
        c.beginPath(); c.ellipse(0, 0, r * 0.62, r * 0.26, 0, 0, Math.PI * 2); c.fill(); c.stroke();
        c.strokeStyle = 'rgba(23, 19, 31, .5)'; c.lineWidth = 2.5 * ui;
        c.beginPath(); c.moveTo(-r * 0.45, 0); c.lineTo(r * 0.45, 0); c.stroke();
        c.restore();
      }
      // Outer petals.
      c.strokeStyle = INK; c.lineWidth = 5 * ui;
      for (let k = 0; k < 6; k++) {
        c.save(); c.rotate(k * Math.PI / 3 + 0.2);
        c.fillStyle = ACCENT;
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(r * 0.35, -r * 0.7, r * 0.98, -r * 0.52, r * 0.96, 0);
        c.bezierCurveTo(r * 0.98, r * 0.52, r * 0.35, r * 0.7, 0, 0);
        c.fill(); c.stroke();
        c.restore();
      }
      // Middle petals.
      for (let k = 0; k < 5; k++) {
        c.save(); c.rotate(k * Math.PI * 2 / 5 + 0.55);
        c.fillStyle = '#FF7C65';
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(r * 0.25, -r * 0.46, r * 0.66, -r * 0.34, r * 0.64, 0);
        c.bezierCurveTo(r * 0.66, r * 0.34, r * 0.25, r * 0.46, 0, 0);
        c.fill(); c.stroke();
        c.restore();
      }
      // Spiral heart of the rose.
      c.fillStyle = GOLD; c.beginPath(); c.arc(0, 0, r * 0.36, 0, Math.PI * 2); c.fill(); c.stroke();
      c.strokeStyle = INK; c.lineWidth = 3.5 * ui;
      c.beginPath();
      for (let a = 0; a < Math.PI * 3; a += 0.2) {
        const rr = r * 0.06 + a * r * 0.035;
        const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
        if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
      drawAngryEyes(c, 0, -r * 0.06, r * 0.22, r * 0.14, ui, PAPER);
      // Scowl.
      c.strokeStyle = INK; c.lineWidth = 4 * ui; c.lineCap = 'round';
      c.beginPath(); c.arc(0, r * 0.24, r * 0.18, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
      drawCrown(c, -r * 0.92, r * 0.9, ui);
    } else if (isHeart) {
      // Flapping wings.
      const flap = reduceMotion.matches ? 0 : Math.sin(time / 240) * 0.22;
      for (const s of [-1, 1]) {
        c.save(); c.translate(s * r * 0.85, -r * 0.1); c.rotate(s * (-0.25 + flap));
        c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 5 * ui;
        for (let k = 0; k < 3; k++) {
          c.beginPath();
          c.ellipse(s * r * 0.42, k * r * 0.24 - r * 0.12, r * 0.5, r * 0.16, s * 0.25 + k * 0.15, 0, Math.PI * 2);
          c.fill(); c.stroke();
        }
        c.restore();
      }
      // Heart body.
      c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = 6 * ui;
      c.beginPath();
      c.moveTo(0, r * 0.94);
      c.bezierCurveTo(-r * 1.32, r * 0.2, -r * 0.98, -r * 0.86, 0, -r * 0.32);
      c.bezierCurveTo(r * 0.98, -r * 0.86, r * 1.32, r * 0.2, 0, r * 0.94);
      c.closePath(); c.fill(); c.stroke();
      // Highlight.
      c.fillStyle = 'rgba(255, 249, 239, .45)';
      c.beginPath(); c.ellipse(-r * 0.48, -r * 0.28, r * 0.2, r * 0.32, -0.5, 0, Math.PI * 2); c.fill();
      drawAngryEyes(c, 0, -r * 0.08, r * 0.27, r * 0.14, ui, PAPER);
      c.strokeStyle = INK; c.lineWidth = 4 * ui; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-r * 0.18, r * 0.34); c.lineTo(0, r * 0.26); c.lineTo(r * 0.18, r * 0.34); c.stroke();
      // Sparkles.
      for (let k = 0; k < 3; k++) {
        const a = time / 700 + k * 2.1;
        const sx = Math.cos(a) * r * 1.35, sy = Math.sin(a) * r * 1.05 - r * 0.2;
        c.fillStyle = k === 1 ? GOLD : PAPER;
        c.save(); c.translate(sx, sy); c.rotate(a);
        c.beginPath();
        c.moveTo(0, -r * 0.15); c.lineTo(r * 0.05, -r * 0.05); c.lineTo(r * 0.15, 0); c.lineTo(r * 0.05, r * 0.05);
        c.lineTo(0, r * 0.15); c.lineTo(-r * 0.05, r * 0.05); c.lineTo(-r * 0.15, 0); c.lineTo(-r * 0.05, -r * 0.05);
        c.closePath(); c.fill();
        c.restore();
      }
      drawCrown(c, -r * 0.86, r * 0.84, ui);
    } else {
      // Gift chest boss.
      c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = 6 * ui;
      // Lid.
      roundRectPath(c, -r * 0.86, -r * 0.72, r * 1.72, r * 0.62, r * 0.18); c.fill(); c.stroke();
      // Box.
      roundRectPath(c, -r * 0.78, -r * 0.06, r * 1.56, r * 0.88, r * 0.12); c.fill(); c.stroke();
      // Ribbon.
      c.fillStyle = ACCENT;
      c.fillRect(-r * 0.14, -r * 0.72, r * 0.28, r * 1.54);
      c.fillRect(-r * 0.86, -r * 0.34, r * 1.72, r * 0.18);
      c.strokeStyle = INK; c.lineWidth = 3.5 * ui;
      c.strokeRect(-r * 0.14, -r * 0.72, r * 0.28, r * 1.54);
      c.strokeRect(-r * 0.86, -r * 0.34, r * 1.72, r * 0.18);
      // Corner brackets.
      c.fillStyle = PAPER;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const bx = sx > 0 ? r * 0.78 - r * 0.2 : -r * 0.78;
        const by = sy > 0 ? r * 0.82 - r * 0.2 : -r * 0.72;
        roundRectPath(c, bx, by, r * 0.2, r * 0.2, r * 0.05); c.fill(); c.stroke();
      }
      // Bow.
      c.fillStyle = ACCENT; c.strokeStyle = INK; c.lineWidth = 4.5 * ui;
      for (const s of [-1, 1]) {
        c.beginPath(); c.ellipse(s * r * 0.32, -r * 0.84, r * 0.3, r * 0.19, s * -0.35, 0, Math.PI * 2); c.fill(); c.stroke();
      }
      c.fillStyle = GOLD; c.beginPath(); c.arc(0, -r * 0.82, r * 0.14, 0, Math.PI * 2); c.fill(); c.stroke();
      // Lock plate.
      c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 4 * ui;
      roundRectPath(c, -r * 0.2, r * 0.02, r * 0.4, r * 0.32, r * 0.08); c.fill(); c.stroke();
      c.fillStyle = INK; c.beginPath(); c.arc(0, r * 0.16, r * 0.07, 0, Math.PI * 2); c.fill();
      c.fillRect(-r * 0.03, r * 0.16, r * 0.06, r * 0.1);
      // Angry eyes on the lid.
      drawAngryEyes(c, 0, -r * 0.48, r * 0.3, r * 0.13, ui, PAPER);
      drawCrown(c, -r * 1.04, r * 0.7, ui);
    }

    // Hit flash overlay.
    if (hit) {
      c.globalAlpha = hit * 0.5;
      c.fillStyle = PAPER2;
      c.beginPath(); c.arc(0, 0, r * 1.15, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    }
    c.restore();

    // HP bar above the boss.
    const flash = hit > 0.35;
    const bw = (e.big ? 196 : 156) * ui;
    const bh = 16 * ui;
    const hy = ey + float - r * 2.02 - 12 * ui;
    const hx = ex - bw / 2;
    c.fillStyle = INK; c.strokeStyle = PAPER; c.lineWidth = 3.5 * ui;
    roundRectPath(c, hx - 4 * ui, hy - 4 * ui, bw + 8 * ui, bh + 8 * ui, 9 * ui); c.fill(); c.stroke();
    const pct = Math.max(0, Math.min(1, Number(e.hp) / Math.max(1, Number(e.maxHp))));
    c.fillStyle = flash ? PAPER2 : color;
    roundRectPath(c, hx, hy, Math.max(bh, bw * pct), bh, 6 * ui); c.fill();
    c.fillStyle = 'rgba(255, 249, 239, .35)';
    roundRectPath(c, hx + 3 * ui, hy + 3 * ui, Math.max(0, bw * pct - 6 * ui), 4 * ui, 2 * ui); c.fill();

    // Boss name plate.
    c.font = display(800, 20, ui);
    const nameText = String(e.label || 'Bos').slice(0, 18);
    const nw = c.measureText(nameText).width + 22 * ui;
    const ny = ey + float + r * (isHeart ? 1.12 : 1.02) + 12 * ui;
    c.fillStyle = INK; c.strokeStyle = color; c.lineWidth = 3.5 * ui;
    roundRectPath(c, ex - nw / 2, ny, nw, 32 * ui, 9 * ui); c.fill(); c.stroke();
    c.fillStyle = PAPER; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(nameText, ex, ny + 17 * ui);
    if (e.user?.name) {
      c.font = body(800, 20, ui); c.textBaseline = 'top';
      outlinedText(c, String(e.user.name).slice(0, 16), ex, ny + 38 * ui, PAPER, INK, 6);
    }
  }


  // Keep falling enemies above the shield wall and below the HUD so labels stay readable.
  function clampEy(e, dy, H, ui, top) {
    const ceiling = e.kind === 'gift' ? dy - (e.big ? 200 : 172) * ui : dy - 96 * ui;
    return Math.max(top * ui, Math.min(ceiling, Math.max(top * ui, e.drawY * H)));
  }
  // ---------- Main draw ----------
  function draw(time) {
    const W = canvas.offsetWidth, H = canvas.offsetHeight;
    if (!W || !H) return;
    const nowMs = performance.now();
    const slow = nowMs < slowUntil && !reduceMotion.matches;
    const dt = dtOf(time) * (slow ? 0.35 : 1);
    ctx.clearRect(0, 0, W, H);
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, W, H);

    const phase = game?.phase || 'idle';
    const defenseY = Number(game?.defenseY) || 0.8;
    const dy = defenseY * H;
    const ui = Math.max(0.95, Math.min(1.18, W / 600));
    const shMax = Number(game?.shieldMax) || 100;
    const shPct = Math.max(0, Math.min(1, Number(game?.shield ?? shMax) / shMax));
    const low = phase === 'wave' && shPct <= 0.3;

    ctx.save();
    if (nowMs < shakeUntil && !reduceMotion.matches) {
      const k = (shakeUntil - nowMs) / 460;
      ctx.translate((Math.random() - 0.5) * 10 * k, (Math.random() - 0.5) * 8 * k);
    }

    // Ambient speed streaks during the wave.
    if (phase === 'wave' && !reduceMotion.matches) {
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = TEAL; ctx.lineWidth = 2 * ui;
      for (let k = 0; k < 6; k++) {
        const sx = W * ((k * 173 + 41) % 1000) / 1000;
        const sy = ((time / 9 + k * 190) % (H + 120)) - 60;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 14 * ui, sy + 46 * ui); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    if (!game) {
      // Idle arena: wall and allies stand ready before the host starts.
      drawWall(ctx, W, dy, 1, time, nowMs, ui, 'idle');
      const groundBottom = H - 64 * ui;
      const allyBase = Math.max(dy + 74 * ui, groundBottom - 48 * ui);
      const allies = [{ name: 'Kapten', color: ACCENT }, { name: 'Penembak', color: TEAL }, { name: 'Perisai', color: GOLD }, { name: 'Dokter', color: PAPER }];
      allies.forEach((a, i) => drawAlly(ctx, a, i, ALLY_X[i] * W, allyBase, -Math.PI / 2 + Math.sin(time / 800 + i) * 0.08, ui, time, 0));
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = display(800, 36, ui);
      outlinedText(ctx, 'SERBU KOMENTAR', W / 2, H * 0.22, GOLD, INK, 8);
      ctx.font = body(800, 20, ui);
      outlinedText(ctx, 'Komunitas siap menembak komentar dan hadiah', W / 2, H * 0.22 + 44 * ui, PAPER, INK, 6);
      ctx.restore();
      return;
    }

    drawWall(ctx, W, dy, shPct, time, nowMs, ui, phase);

    // Extrapolate the 10 Hz server positions to screen refresh rate.
    const extra = Math.min(0.35, (nowMs - stateAt) / 1000);
    const enemies = (game.enemies || []).map((e) => ({ ...e, drawY: e.y + e.speed * extra }));
    enemies.sort((a, b) => a.drawY - b.drawY);

    // Enemy hit flash baseline.
    for (const e of enemies) {
      const at = hitAt.get(e.id);
      e._hit = at && nowMs - at < 220 ? 1 - (nowMs - at) / 220 : 0;
    }

    // Rings behind enemies.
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

    // Enemies.
    const hitZones = [];
    for (const e of enemies) {
      const ex = Math.max(56 * ui, Math.min(W - 56 * ui, e.x * W));
      const ey = clampEy(e, dy, H, ui, 46);
      hitZones.push({ ex, ey });
      if (e.kind === 'gift') drawBoss(ctx, e, ex, ey, ui, time, e._hit);
      else drawChatEnemy(ctx, e, ex, ey, ui, time, e._hit);
    }

    // Allies and aiming.
    const allies = game.allies?.length ? game.allies : [];
    const groundBottom = H - 64 * ui;
    const allyBase = Math.max(dy + 74 * ui, groundBottom - 48 * ui);
    const aimAngles = [];
    for (let i = 0; i < Math.min(4, allies.length); i++) {
      const ax = ALLY_X[i] * W;
      const mx = ax + 14 * ui, my = allyBase - 46 * ui;
      let best = null, bestD = Infinity;
      for (const e of enemies) {
        const ex = Math.max(56 * ui, Math.min(W - 56 * ui, e.x * W));
        const ey = clampEy(e, dy, H, ui, 60);
        const d = Math.abs(ex - mx) + Math.max(0, ey - my) * 0.35;
        if (d < bestD) { bestD = d; best = { x: ex, y: ey }; }
      }
      let aim = -Math.PI / 2 + Math.sin(time / 900 + i * 1.7) * 0.07;
      if (best && phase === 'wave') aim = Math.atan2(best.y - my, best.x - mx);
      aimAngles.push(aim);
    }

    // Firing cadence visual.
    if (phase === 'wave' && enemies.length && allies.length) {
      const fireMs = Math.max(80, Number(game.timings?.fireMs) || 240);
      if (nowMs - lastFire >= fireMs) {
        lastFire = nowMs;
        const i = nextAlly++ % Math.min(4, allies.length);
        const ax = ALLY_X[i] * W;
        const mx = ax + 14 * ui, my = allyBase - 46 * ui;
        const aim = aimAngles[i] ?? -Math.PI / 2;
        let best = null, bestD = Infinity;
        for (const e of enemies) {
          const ex = Math.max(56 * ui, Math.min(W - 56 * ui, e.x * W));
          const ey = clampEy(e, dy, H, ui, 60);
          const d = Math.abs(ex - mx) + Math.abs(ey - my);
          if (d < bestD) { bestD = d; best = { x: ex, y: ey }; }
        }
        if (best) {
          sfx('shot', { rate: 0.92 + Math.random() * 0.2, volume: 0.45 });
          const role = ROLES[i % 4];
          const tip = (role === 'penembak' ? 52 : role === 'dokter' ? 32 : 38) * ui;
          const bx = mx + Math.cos(aim) * tip, by = my + Math.sin(aim) * tip;
          bullets.push({ x: bx, y: by, tx: best.x, ty: best.y, t: 0, speed: 9, color: allies[i]?.color || TEAM_COLORS[i % 4] });
          if (bullets.length > 28) bullets.shift();
          allyFlash[i] = 130;
        }
      }
    }

    // Allies (drawn before tracers so shots leave from the muzzle).
    for (let i = 0; i < Math.min(4, allies.length); i++) {
      const x = ALLY_X[i] * W;
      drawAlly(ctx, allies[i], i, x, allyBase, aimAngles[i] ?? -Math.PI / 2, ui, time, allyFlash[i]);
    }
    for (let i = 0; i < allyFlash.length; i++) if (allyFlash[i] > 0) allyFlash[i] = Math.max(0, allyFlash[i] - dt * 130);

    // Bullet tracers.
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.t += dt * (b.speed || 9) * 0.28;
      if (b.t >= 1) {
        burst(b.tx, b.ty, b.color, 4, 130);
        bullets.splice(i, 1);
        continue;
      }
      const x = b.x + (b.tx - b.x) * b.t, y = b.y + (b.ty - b.y) * b.t;
      const back = Math.max(0, b.t - 0.14);
      const px = b.x + (b.tx - b.x) * back, py = b.y + (b.ty - b.y) * back;
      ctx.strokeStyle = b.color; ctx.lineCap = 'round';
      ctx.globalAlpha = 0.28; ctx.lineWidth = 12 * ui;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
      ctx.globalAlpha = 0.95; ctx.lineWidth = 5 * ui;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = PAPER2;
      ctx.beginPath(); ctx.arc(x, y, 5.5 * ui, 0, Math.PI * 2); ctx.fill();
    }

    // Sparks and confetti.
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt;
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

    // Floating score and damage texts.
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt;
      if (f.life <= 0) { floaters.splice(i, 1); continue; }
      const k = 1 - f.life / f.max;
      ctx.globalAlpha = Math.min(1, f.life / f.max * 1.6);
      ctx.font = display(800, 26, ui);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      outlinedText(ctx, f.text, f.x, f.y - k * 52 * ui, f.color, INK, 7);
    }
    ctx.globalAlpha = 1;

    // Combo counter (kill streak).
    if (combo >= 2 && nowMs < comboUntil) {
      const left = (comboUntil - nowMs) / 2400;
      ctx.globalAlpha = Math.min(1, left * 2);
      ctx.font = display(800, 34, ui);
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      outlinedText(ctx, `COMBO x${combo}`, 24 * ui, 24 * ui, GOLD, INK, 7 * ui);
      ctx.globalAlpha = 1;
    }
    // Hit-stop zoom lines during boss takedown slow motion.
    if (slow) {
      const k = (slowUntil - nowMs) / 650;
      ctx.globalAlpha = 0.22 * k;
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3 * ui;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + time * 0.001;
        const r0 = Math.min(W, H) * (0.48 + (i % 3) * 0.03);
        const r1 = r0 + Math.min(W, H) * 0.14 * (1 - k * 0.4);
        ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0);
        ctx.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // Impact flash.
    if (nowMs < flashUntil) {
      const k = 1 - (nowMs - flashUntil) / 300;
      ctx.fillStyle = flashColor === GOLD ? `rgba(255, 209, 102, ${0.24 * k})` : `rgba(255, 91, 69, ${0.24 * k})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Low-shield warning vignette.
    if (low) {
      const a = 0.14 + 0.08 * Math.sin(time / 170);
      ctx.strokeStyle = `rgba(255, 91, 69, ${a})`;
      ctx.lineWidth = 24 * ui;
      ctx.strokeRect(12 * ui, 12 * ui, W - 24 * ui, H - 24 * ui);
    }
    // Fresh breach flash.
    if (nowMs - breachAt < 600) {
      const k = 1 - (nowMs - breachAt) / 600;
      ctx.fillStyle = `rgba(255, 91, 69, ${0.28 * k})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  // ---------- Timer (per frame) ----------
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
    $('timerChip').classList.toggle('urgent', game.phase === 'wave' && left <= 5000);
    const total = game.phase === 'rest' ? Number(game.timings?.restMs) || 6000 : Number(game.timings?.waveMs) || 45000;
    const pct = total > 0 ? Math.max(0, Math.min(100, (left / total) * 100)) : 0;
    const bar = $('waveBarFill');
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.classList.toggle('urgent', game.phase === 'wave' && left <= 5000);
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

  // ---------- Audio: VoiceFX for TTS + Kit.audio for SFX and music ----------
  function sfx(name, opts) { try { Kit.audio?.sfx(name, opts); } catch {} }
  function applySettings(values = Live.settings || {}) {
    try {
      VoiceFX.setSettings({
        voiceFx: values.voiceFx !== false,
        voiceSoftness: Number(values.voiceSoftness ?? 70),
        voiceVolume: Number(values.voiceVolume ?? 90),
      });
    } catch {}
    try { Kit.audio?.configure(values, Live.theme?.sounds || {}); } catch {}
  }
  function startAudio() {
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
    if (msg.game) ingestState(msg.game);
    applySettings();
    attachHostLife();
    try { Kit.audio?.init(); } catch {}
    if (Live.muted) $('startBtn').hidden = true;
  });
  Live.on('settings', (v) => applySettings(v));
  Live.on('game', (next) => ingestState(next));
  Live.on('tts', (ev) => { if (ev?.url) playTts(ev); });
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
    if (document.visibilityState === 'visible' && soundOn) {
      try { Kit.audio?.music(true); } catch {}
      try { VoiceFX.unlock(); } catch {}
      keepAwake();
    }
  });
  window.addEventListener('resize', applyStage);
  window.addEventListener('orientationchange', () => setTimeout(applyStage, 200));
})();
