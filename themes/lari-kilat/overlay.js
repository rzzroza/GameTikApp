// Lari Kilat overlay: 3-lane endless runner state comes from the server; this file draws the sunset city,
// the track, obstacles, named coins and the runner, and runs the two hosts.
(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const canvas = $('arena');
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const GAME_LINES = {
    idle: 'Halo! Lari kilat siap, kejar semua koinnya!',
    run: 'Kejar koin dari komentar kalian! Perisai, magnet, dan turbo siap!',
    urgent: 'Lima detik lagi! Kumpulkan koin sebanyak mungkin!',
    win: 'Finis! Larinya cepat banget!',
    crash: 'Aduh, tabrakan! Nggak apa-apa, kita ulang lagi ya!',
    gift: 'Hadiah masuk! Larinya makin ngebut!',
  };
  const COMMENT_IDLE = 'Tulis komentar, nanti koinmu jatuh di jalur ya.';
  const INK = '#17131F', INK2 = '#2B2438', PAPER = '#F4E8D7', PAPER2 = '#FFF9EF', ACCENT = '#FF5B45', TEAL = '#2BB3A3', GOLD = '#FFD166';
  const SENDER_COLORS = ['#FF5B45', '#2BB3A3', '#FFD166', '#8B7CF6', '#F2866E', '#4ED6C4'];

  let game = null;
  let offset = 0;
  let stateAt = 0;
  let prevPhase = '';
  let prevRunNo = 0;
  let prevBiome = -1;
  let prevCoins = 0;
  let prevScore = 0;
  let prevShield = 0, prevMagnet = 0, prevTurbo = 0;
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
  let laneX = 0.5;
  let jumpT = 0, slideT = 0;
  let triggerJump = false, triggerSlide = false;
  let jumpFx = 0, slideFx = 0;
  let bgCanvas = null;
  let farLayer = null, nearLayer = null;
  let dpr = 1;
  let shakeUntil = 0;
  let flashUntil = 0;
  let flashColor = ACCENT;
  let lastFrame = 0;
  let slowUntil = 0;

  const sparks = [];
  const floaters = [];
  const rings = [];
  const trails = [];
  const triggered = new Set();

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

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas: c, c: x };
  }

  function buildBackground(w, h) {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = canvas.width; bgCanvas.height = canvas.height;
    const c = bgCanvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const horizon = h * 0.38;

    const sky = c.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#140E2E');
    sky.addColorStop(0.45, '#3C1F57');
    sky.addColorStop(0.78, '#B24666');
    sky.addColorStop(1, '#FF8A5B');
    c.fillStyle = sky; c.fillRect(0, 0, w, horizon + 2);

    const glow = c.createRadialGradient(w * 0.5, horizon * 0.95, 10, w * 0.5, horizon * 0.95, w * 0.62);
    glow.addColorStop(0, 'rgba(255, 209, 102, .55)');
    glow.addColorStop(0.5, 'rgba(255, 138, 91, .22)');
    glow.addColorStop(1, 'rgba(255, 138, 91, 0)');
    c.fillStyle = glow; c.fillRect(0, 0, w, horizon + 60);

    // Sun with retro bands.
    const sx = w * 0.5, sy = horizon - h * 0.1, sr = Math.min(w, h) * 0.125;
    const sun = c.createLinearGradient(0, sy - sr, 0, sy + sr);
    sun.addColorStop(0, '#FFE29A'); sun.addColorStop(0.55, '#FFB05C'); sun.addColorStop(1, '#FF6B6B');
    c.fillStyle = sun; c.strokeStyle = INK; c.lineWidth = 6;
    c.beginPath(); c.arc(sx, sy, sr, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = 'rgba(20, 14, 46, .55)';
    for (let i = 0; i < 5; i++) c.fillRect(sx - sr, sy + sr * 0.18 + i * sr * 0.18, sr * 2, sr * (0.04 + i * 0.018));

    // Stars in the upper dusk.
    for (let i = 0; i < 60; i++) {
      const x = ((i * 197 + 53) % 1000) / 1000 * w;
      const y = ((i * 353 + 97) % 1000) / 1000 * horizon * 0.62;
      c.globalAlpha = 0.25 + (i % 5) * 0.12;
      c.fillStyle = i % 6 === 0 ? GOLD : PAPER;
      c.beginPath(); c.arc(x, y, 1 + (i % 3) * 0.7, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;

    // Road surface.
    const road = c.createLinearGradient(0, horizon, 0, h);
    road.addColorStop(0, '#2A2140');
    road.addColorStop(0.45, '#1D1730');
    road.addColorStop(1, '#120E1F');
    c.fillStyle = road;
    c.beginPath();
    c.moveTo(w * 0.5 - w * 0.07, horizon);
    c.lineTo(w * 0.5 + w * 0.07, horizon);
    c.lineTo(w * 0.95, h);
    c.lineTo(w * 0.05, h);
    c.closePath(); c.fill();

    // Side ground.
    c.fillStyle = '#171129';
    c.beginPath(); c.moveTo(0, horizon); c.lineTo(w * 0.5 - w * 0.07, horizon); c.lineTo(w * 0.05, h); c.lineTo(0, h); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(w, horizon); c.lineTo(w * 0.5 + w * 0.07, horizon); c.lineTo(w * 0.95, h); c.lineTo(w, h); c.closePath(); c.fill();

    // Road edge lines.
    c.strokeStyle = GOLD; c.lineWidth = 4;
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(w * 0.5 + s * w * 0.07, horizon); c.lineTo(w * 0.5 + s * w * 0.45, h); c.stroke();
    }
    c.fillStyle = 'rgba(255, 209, 102, .22)';
    c.fillRect(0, horizon - 2, w, 5);

    // Far skyline layer (tiled).
    const far = makeCanvas(w, horizon);
    const fc = far.c;
    for (let x = -20, i = 0; x < w + 20; i++) {
      const bw = w * (0.045 + ((i * 37) % 5) * 0.012);
      const bh = horizon * (0.22 + ((i * 53) % 7) / 16);
      fc.fillStyle = '#2A1B4A';
      fc.fillRect(x, horizon - bh, bw + 1, bh);
      fc.fillStyle = 'rgba(255, 209, 102, .5)';
      for (let wy = horizon - bh + 10; wy < horizon - 8; wy += 16) {
        for (let wx = x + 6; wx < x + bw - 6; wx += 12) {
          if (((wx * 7 + wy * 3 + i * 11) | 0) % 5 === 0) fc.fillRect(wx, wy, 4, 6);
        }
      }
      x += bw + w * 0.008;
    }
    farLayer = far.canvas;

    // Near skyline with neon trims and antennas.
    const near = makeCanvas(w, horizon);
    const nc = near.c;
    for (let x = -10, i = 0; x < w + 20; i++) {
      const bw = w * (0.065 + ((i * 41) % 4) * 0.018);
      const bh = horizon * (0.12 + ((i * 29) % 6) / 18);
      nc.fillStyle = '#1B1233';
      nc.fillRect(x, horizon - bh, bw + 1, bh);
      const trim = [TEAL, ACCENT, GOLD][i % 3];
      nc.fillStyle = trim; nc.globalAlpha = 0.7;
      nc.fillRect(x + 4, horizon - bh + 5, bw - 7, 4);
      nc.globalAlpha = 1;
      nc.strokeStyle = '#1B1233'; nc.lineWidth = 4;
      nc.beginPath(); nc.moveTo(x + bw * 0.35, horizon - bh); nc.lineTo(x + bw * 0.35, horizon - bh - 16); nc.stroke();
      nc.fillStyle = ACCENT; nc.beginPath(); nc.arc(x + bw * 0.35, horizon - bh - 18, 4, 0, Math.PI * 2); nc.fill();
      nc.fillStyle = 'rgba(244, 232, 215, .55)';
      for (let wy = horizon - bh + 18; wy < horizon - 8; wy += 18) {
        for (let wx = x + 8; wx < x + bw - 8; wx += 14) {
          if (((wx * 5 + wy * 7 + i * 13) | 0) % 4 === 0) nc.fillRect(wx, wy, 5, 7);
        }
      }
      x += bw + w * 0.012;
    }
    nearLayer = near.canvas;
    // Far skyline decoration is baked into each layer once; scroll them in draw().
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
    if (game.phase === 'result') {
      if (r.reason === 'tabrak') return { state: 'sad', text: `${GAME_LINES.crash} Skor ${game.score}.` };
      return { state: 'win', text: `${GAME_LINES.win} Skor ${game.score}.` };
    }
    if (game.phase === 'run') {
      const left = Number(game.phaseEndsAt || 0) - (Date.now() + offset);
      if (left > 0 && left <= 5000) return { state: 'urgent', text: GAME_LINES.urgent };
      return { state: 'idle', text: GAME_LINES.run };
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
    setCommentHost('gift', `Terima kasih, ${name}! ${giftName} masuk lintasan.`);
    pinComment(4200);
    setHost('gift', GAME_LINES.gift);
    pinHost(3000);
    showBanner(`${name} kirim ${giftName}!`, ev.big ? 'bad' : 'good', 2400);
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
        life: 0.5, max: 0.5, color: kind === 'confetti' ? SENDER_COLORS[i % SENDER_COLORS.length] : color,
        size: 3 + Math.random() * 4, kind, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
      });
    }
    if (sparks.length > 180) sparks.splice(0, sparks.length - 180);
  }
  function shockRing(x, y, color, size = 80) {
    rings.push({ x, y, color, r: 8, max: size, life: 0.4, maxLife: 0.4 });
    if (rings.length > 14) rings.shift();
  }
  function floatText(x, y, text, color) {
    floaters.push({ x, y, text, color, life: 0.9, max: 0.9 });
    if (floaters.length > 14) floaters.shift();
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
    const horizon = H * 0.38;

    if (!old || old.phase !== 'run') {
      if (next.phase === 'run' && prevRunNo !== next.runNo) {
        prevCoins = 0; prevScore = 0; triggered.clear();
        if (prevRunNo) showBanner(`LARIAN ${next.runNo}`, 'good', 1500);
        else showBanner('LARI KILAT', 'good', 1700);
      }
    }
    prevRunNo = next.runNo;

    if (next.phase === 'run' && prevBiome !== (next.biomeIndex ?? 0)) {
      prevBiome = next.biomeIndex ?? 0;
      if (next.biome?.name && next.runNo > 1) showBanner(`${String(next.biome.name).toUpperCase()}!`, 'good', 1600);
    }
    if (old && old.phase === 'run' && next.phase === 'ranking') {
      const r = next.lastResult || {};
      if (r.reason === 'tabrak') {
        sfx('crash'); sfx('lose', { volume: 0.7 });
        shakeUntil = nowMs + (reduceMotion.matches ? 0 : 520);
        flashUntil = nowMs + 320; flashColor = ACCENT;
      } else {
        sfx('finish'); sfx('win', { volume: 0.75 });
      }
      showBanner(`MATCH ${next.matchNo} SELESAI!`, 'good', 2600);
      burst(W * 0.5, H * 0.5, GOLD, 40, 440, 'confetti');
    }
    if (old && old.phase === 'run' && next.phase === 'result') {
      const r = next.lastResult || {};
      if (r.reason === 'tabrak') {
        sfx('crash'); sfx('lose', { volume: 0.7 });
        shakeUntil = nowMs + (reduceMotion.matches ? 0 : 520);
        flashUntil = nowMs + 320; flashColor = ACCENT;
        burst(W * 0.5, H * 0.78, ACCENT, 26, 360);
        floatText(W * 0.5, H * 0.6, `TABRAKAN!`, ACCENT);
      } else {
        sfx('finish'); sfx('win', { volume: 0.65 });
        burst(W * 0.5, H * 0.5, GOLD, 34, 420, 'confetti');
      }
    }
    if (old && old.phase !== 'run' && next.phase === 'run') {
      sfx('wave');
    }
    if (next.phase === 'run') {
      if (next.coins > prevCoins) {
        const gain = Math.max(0, next.score - prevScore);
        sfx('coin', { rate: 0.95 + Math.random() * 0.15 });
        floatText(W * 0.5 + (Math.random() - 0.5) * W * 0.2, H * 0.6, `+${gain || next.score - prevScore}`, GOLD);
        shockRing(W * 0.5, H * 0.72, GOLD, 70);
      }
      if (next.shieldMs > prevShield + 500) { sfx('rose'); sfx('shield', { volume: 0.8 }); flashUntil = nowMs + 200; flashColor = TEAL; floatText(W * 0.5, H * 0.35, 'PERISAI AKTIF', TEAL); }
      if (next.magnetMs > prevMagnet + 500) { sfx('heart'); sfx('power', { volume: 0.8 }); floatText(W * 0.5, H * 0.35, 'MAGNET AKTIF', SENDER_COLORS[3]); }
      if (next.turboMs > prevTurbo + 500) { sfx('power'); flashUntil = nowMs + 220; flashColor = GOLD; floatText(W * 0.5, H * 0.35, 'TURBO AKTIF', GOLD); }
    }
    prevCoins = next.coins || 0;
    prevScore = next.score || 0;
    prevShield = next.shieldMs || 0;
    prevMagnet = next.magnetMs || 0;
    prevTurbo = next.turboMs || 0;
    void horizon;
    render();
  }

  function render() {
    if (!game) return;
    stage.dataset.phase = game.phase;
    $('score').textContent = String(game.score || 0);
    $('coins').textContent = String(game.coins || 0);
    renderRanking();
    const feed = (game.feed || [])[0]?.text || '';
    if (feed !== feedText) { feedText = feed; $('feedLine').textContent = feed; }
    if (game.phase === 'result' && game.lastResult) {
      const r = game.lastResult;
      const key = `${r.runNo}|${r.reason}|${r.score}`;
      if (key !== seenResultKey) {
        seenResultKey = key;
        showBanner(r.reason === 'tabrak' ? `TABRAKAN! Skor ${r.score}` : `FINIS! Bonus +${r.bonus || 0}`, r.reason === 'tabrak' ? 'bad' : 'good', 2400);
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
  function roadPoint(W, H, lanes, lane, y) {
    const horizon = H * 0.38;
    const p = Math.max(0, Math.min(1.1, Number(y) || 0));
    const screenY = horizon + (H * 0.9 - horizon) * Math.pow(Math.min(1, p), 1.55);
    const laneW = W * (0.065 + 0.235 * Math.pow(Math.min(1, p), 1.2));
    const x = W * 0.5 + (lane - (lanes - 1) / 2) * laneW;
    const scale = 0.18 + 0.82 * Math.pow(Math.min(1, p), 1.35);
    return { x, y: screenY, scale, laneW };
  }

  // ---------- Runner and track pieces ----------
  function drawRoadMotion(c, W, H, time, scroll, lanes, ui) {
    const horizon = H * 0.38;
    // Lane dividers as dashed strips scrolling toward the viewer.
    for (let l = 1; l < lanes; l++) {
      const lane = l - 0.5;
      for (let k = 0; k < 9; k++) {
        const p = ((k / 9) + (scroll % 1) / 9) % 1;
        const a = roadPoint(W, H, lanes, lane, p);
        const b = roadPoint(W, H, lanes, lane, Math.min(1, p + 0.035));
        if (b.y <= a.y) continue;
        c.strokeStyle = `rgba(244, 232, 215, ${0.25 + p * 0.55})`;
        c.lineWidth = Math.max(2, (1.5 + p * 5) * ui);
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
    }
    // Side barrier posts with neon bands, moving faster near the viewer.
    for (const side of [-1, 1]) {
      for (let k = 0; k < 7; k++) {
        const p = ((k / 7) + (scroll % 1) / 7) % 1;
        const lane = side < 0 ? -0.85 : lanes - 0.15;
        const pt = roadPoint(W, H, lanes, lane, p);
        const h = (14 + p * 70) * ui;
        c.fillStyle = '#0E0A1A'; c.strokeStyle = side < 0 ? TEAL : ACCENT; c.lineWidth = 3 * ui;
        roundRectPath(c, pt.x - 7 * pt.scale * ui, pt.y - h, 14 * pt.scale * ui, h, 4 * ui);
        c.fill(); c.stroke();
        c.fillStyle = side < 0 ? TEAL : ACCENT;
        c.globalAlpha = 0.75;
        c.fillRect(pt.x - 7 * pt.scale * ui, pt.y - h * 0.72, 14 * pt.scale * ui, 4 * pt.scale * ui);
        c.globalAlpha = 1;
      }
    }
    // Moving ground glow stripes near the horizon.
    if (!reduceMotion.matches) {
      c.globalAlpha = 0.2;
      c.strokeStyle = GOLD; c.lineWidth = 2 * ui;
      for (let k = 0; k < 5; k++) {
        const y = horizon + ((time / 12 + k * 210) % (H - horizon));
        c.beginPath(); c.moveTo(W * 0.5 - (y - horizon) * 0.62, y); c.lineTo(W * 0.5 + (y - horizon) * 0.62, y); c.stroke();
      }
      c.globalAlpha = 1;
    }
  }

  function drawObstacle(c, o, pt, ui, time) {
    const s = pt.scale * ui;
    if (o.kind === 'block') {
      const w = 96 * s, h = 82 * s;
      c.fillStyle = 'rgba(0, 0, 0, .45)';
      c.beginPath(); c.ellipse(pt.x, pt.y + 4 * s, w * 0.55, 10 * s, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = ACCENT; c.strokeStyle = INK; c.lineWidth = 5 * s;
      roundRectPath(c, pt.x - w / 2, pt.y - h, w, h, 12 * s); c.fill(); c.stroke();
      // Warning stripes.
      c.save();
      roundRectPath(c, pt.x - w / 2 + 6 * s, pt.y - h + 8 * s, w - 12 * s, 20 * s, 6 * s); c.clip();
      c.fillStyle = GOLD; c.fillRect(pt.x - w / 2, pt.y - h + 8 * s, w, 20 * s);
      c.fillStyle = INK;
      for (let x = -w; x < w; x += 26 * s) {
        c.beginPath(); c.moveTo(pt.x + x, pt.y - h + 8 * s); c.lineTo(pt.x + x + 12 * s, pt.y - h + 8 * s);
        c.lineTo(pt.x + x + 2 * s, pt.y - h + 28 * s); c.lineTo(pt.x + x - 10 * s, pt.y - h + 28 * s); c.closePath(); c.fill();
      }
      c.restore();
      c.fillStyle = PAPER2;
      c.font = display(800, 34, s); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('!', pt.x, pt.y - h * 0.3);
    } else if (o.kind === 'low') {
      const w = 106 * s, h = 46 * s;
      c.fillStyle = 'rgba(0, 0, 0, .4)';
      c.beginPath(); c.ellipse(pt.x, pt.y + 3 * s, w * 0.55, 8 * s, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = INK; c.lineWidth = 5 * s;
      for (const side of [-1, 1]) {
        c.fillStyle = PAPER;
        roundRectPath(c, pt.x + side * w * 0.4 - 6 * s, pt.y - h, 12 * s, h, 4 * s); c.fill(); c.stroke();
      }
      c.fillStyle = GOLD;
      roundRectPath(c, pt.x - w / 2, pt.y - h, w, 16 * s, 6 * s); c.fill(); c.stroke();
      c.fillStyle = INK;
      for (let k = -2; k <= 2; k++) c.fillRect(pt.x + k * 20 * s - 4 * s, pt.y - h + 2 * s, 8 * s, 12 * s);
      c.font = display(800, 22, s); c.textAlign = 'center'; c.textBaseline = 'bottom';
      outlinedText(c, 'LOMPAT', pt.x, pt.y - h - 8 * s, PAPER, INK, 5 * s);
    } else {
      const w = 116 * s, h = 40 * s;
      c.fillStyle = 'rgba(0, 0, 0, .35)';
      c.beginPath(); c.ellipse(pt.x, pt.y + 2 * s, w * 0.55, 7 * s, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = INK; c.lineWidth = 5 * s;
      for (const side of [-1, 1]) {
        c.fillStyle = PAPER;
        roundRectPath(c, pt.x + side * (w * 0.46) - 5 * s, pt.y - h * 2.3, 10 * s, h * 2.3, 4 * s); c.fill(); c.stroke();
      }
      c.fillStyle = TEAL;
      roundRectPath(c, pt.x - w / 2, pt.y - h * 2.3, w, 32 * s, 6 * s); c.fill(); c.stroke();
      c.fillStyle = INK;
      for (let k = -2; k <= 2; k++) c.fillRect(pt.x + k * 22 * s - 4 * s, pt.y - h * 2.3 + 10 * s, 8 * s, 12 * s);
      c.font = display(800, 22, s); c.textAlign = 'center'; c.textBaseline = 'bottom';
      outlinedText(c, 'GESER', pt.x, pt.y - h * 2.3 - 8 * s, PAPER, INK, 5 * s);
    }
    void time;
  }

  function drawCoin(c, coin, pt, ui, time) {
    const s = pt.scale * ui;
    const r = 26 * s;
    const spin = Math.abs(Math.cos(time / 220 + coin.y * 4 + coin.lane));
    c.save();
    c.translate(pt.x, pt.y - 20 * s);
    c.shadowColor = 'rgba(255, 209, 102, .85)'; c.shadowBlur = 18 * s;
    c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = 5 * s;
    c.beginPath(); c.ellipse(0, 0, Math.max(4 * s, r * (0.25 + 0.75 * spin)), r, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.shadowBlur = 0;
    c.fillStyle = '#FFE9A8';
    c.beginPath(); c.ellipse(-r * 0.12, -r * 0.18, Math.max(2 * s, r * 0.12 * spin), r * 0.32, -0.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = INK; c.font = display(800, 26, s); c.textAlign = 'center'; c.textBaseline = 'middle';
    if (spin > 0.35) c.fillText('C', 0, 1 * s);
    c.restore();

    // Named coin tag: the comment snippet and sender above the coin.
    const label = String(coin.label || '').slice(0, 16);
    const name = String(coin.user?.name || '').slice(0, 14);
    if (label && s > 0.45) {
      c.font = body(800, 20, s);
      const tw = Math.min(canvas.offsetWidth * 0.5, c.measureText(label).width);
      const bw = tw + 26 * s, bh = 34 * s;
      const by = pt.y - 20 * s - r - bh - 10 * s;
      c.fillStyle = PAPER2; c.strokeStyle = INK; c.lineWidth = 4 * s;
      roundRectPath(c, pt.x - bw / 2, by, bw, bh, 10 * s); c.fill(); c.stroke();
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(label, pt.x, by + bh / 2 + 1 * s, tw);
      if (name) {
        c.font = body(800, 20, s); c.textBaseline = 'bottom';
        outlinedText(c, name, pt.x, by - 4 * s, PAPER, INK, 5 * s);
      }
      // Short pointer down to the coin.
      c.fillStyle = PAPER2; c.strokeStyle = INK; c.lineWidth = 3 * s;
      c.beginPath(); c.moveTo(pt.x - 8 * s, by + bh); c.lineTo(pt.x, by + bh + 9 * s); c.lineTo(pt.x + 8 * s, by + bh); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = PAPER2; c.fillRect(pt.x - 7 * s, by + bh - 4 * s, 14 * s, 5 * s);
    }
  }

  function drawRunner(c, x, baseY, ui, time, gameNow, laneVel) {
    const scale = ui;
    const runBob = Math.sin(time / 95) * 3 * scale;
    const jump = jumpT > 0 ? Math.sin(Math.PI * (1 - jumpT / 0.5)) * 96 * scale : 0;
    const sliding = slideT > 0;
    const shield = game?.shieldMs > 0, magnet = game?.magnetMs > 0, turbo = game?.turboMs > 0;
    c.save();
    c.translate(x, baseY);
    // Shadow.
    c.fillStyle = 'rgba(0, 0, 0, .45)';
    c.beginPath(); c.ellipse(0, 4 * scale, 40 * scale - jump * 0.15, 11 * scale, 0, 0, Math.PI * 2); c.fill();

    if (shield) {
      const pulse = 1 + 0.04 * Math.sin(time / 160);
      c.save();
      c.strokeStyle = TEAL; c.lineWidth = 5 * scale;
      c.globalAlpha = 0.75;
      c.beginPath(); c.ellipse(0, -52 * scale - jump, 64 * scale * pulse, 76 * scale * pulse, 0, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 0.22; c.fillStyle = TEAL;
      c.beginPath(); c.ellipse(0, -52 * scale - jump, 64 * scale * pulse, 76 * scale * pulse, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    if (magnet) {
      c.save();
      c.translate(0, -52 * scale - jump);
      c.rotate(reduceMotion.matches ? 0 : time / 500);
      c.strokeStyle = GOLD; c.lineWidth = 4 * scale; c.setLineDash([12 * scale, 10 * scale]);
      c.beginPath(); c.ellipse(0, 0, 92 * scale, 58 * scale, 0, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      c.restore();
    }
    if (turbo && !reduceMotion.matches) {
      for (let k = 0; k < 5; k++) {
        const y = -30 * scale - k * 24 * scale - jump;
        c.strokeStyle = k % 2 ? GOLD : ACCENT; c.lineWidth = 4 * scale; c.globalAlpha = 0.5 - k * 0.07;
        c.beginPath(); c.moveTo(-18 * scale, y); c.lineTo(-16 * scale, y + 40 * scale); c.stroke();
        c.beginPath(); c.moveTo(18 * scale, y); c.lineTo(16 * scale, y + 40 * scale); c.stroke();
      }
      c.globalAlpha = 1;
    }

    c.translate(laneVel * 10 * scale, -jump + runBob);
    if (sliding) c.scale(1.08, 0.62);
    c.rotate(laneVel * 0.12);

    // Legs with running cycle.
    const swing = Math.sin(time / 80) * 16 * scale;
    c.strokeStyle = INK; c.lineCap = 'round';
    c.lineWidth = 12 * scale;
    c.beginPath(); c.moveTo(-10 * scale, -26 * scale); c.lineTo(-12 * scale + swing, 0); c.stroke();
    c.beginPath(); c.moveTo(10 * scale, -26 * scale); c.lineTo(12 * scale - swing, 0); c.stroke();
    c.fillStyle = PAPER2; c.strokeStyle = INK; c.lineWidth = 4 * scale;
    roundRectPath(c, -24 * scale + swing, -6 * scale, 24 * scale, 12 * scale, 5 * scale); c.fill(); c.stroke();
    roundRectPath(c, 0 * scale - swing, -6 * scale, 24 * scale, 12 * scale, 5 * scale); c.fill(); c.stroke();

    // Body jacket.
    c.fillStyle = ACCENT; c.strokeStyle = INK; c.lineWidth = 5 * scale;
    roundRectPath(c, -24 * scale, -80 * scale, 48 * scale, 58 * scale, 16 * scale); c.fill(); c.stroke();
    c.fillStyle = GOLD; c.fillRect(-6 * scale, -78 * scale, 12 * scale, 44 * scale);
    // Arms.
    c.strokeStyle = INK; c.lineWidth = 11 * scale;
    c.beginPath(); c.moveTo(-24 * scale, -66 * scale); c.lineTo(-38 * scale - swing * 0.7, -46 * scale); c.stroke();
    c.beginPath(); c.moveTo(24 * scale, -66 * scale); c.lineTo(38 * scale + swing * 0.7, -48 * scale); c.stroke();

    // Head with cap and headphones.
    c.fillStyle = PAPER2; c.strokeStyle = INK; c.lineWidth = 5 * scale;
    c.beginPath(); c.arc(0, -104 * scale, 25 * scale, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = TEAL;
    c.beginPath(); c.arc(0, -108 * scale, 26 * scale, Math.PI, Math.PI * 2); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = TEAL;
    roundRectPath(c, -36 * scale, -112 * scale, 12 * scale, 26 * scale, 6 * scale); c.fill(); c.stroke();
    roundRectPath(c, 24 * scale, -112 * scale, 12 * scale, 26 * scale, 6 * scale); c.fill(); c.stroke();
    c.fillStyle = INK;
    c.beginPath(); c.arc(-9 * scale, -100 * scale, 3.5 * scale, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(9 * scale, -100 * scale, 3.5 * scale, 0, Math.PI * 2); c.fill();
    c.strokeStyle = INK; c.lineWidth = 3.5 * scale;
    c.beginPath(); c.arc(0, -92 * scale, 8 * scale, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    // Scarf trailing behind.
    const flap = Math.sin(time / 70) * 6 * scale;
    c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = 4 * scale;
    c.beginPath();
    c.moveTo(-14 * scale, -76 * scale);
    c.lineTo(-62 * scale, -80 * scale + flap);
    c.lineTo(-56 * scale, -64 * scale + flap);
    c.lineTo(-14 * scale, -64 * scale);
    c.closePath(); c.fill(); c.stroke();
    c.restore();
    void gameNow;
  }

  // ---------- Main draw ----------
  function draw(time) {
    const W = canvas.offsetWidth, H = canvas.offsetHeight;
    if (!W || !H) return;
    const dt = dtOf(time);
    const nowMs = performance.now();
    ctx.clearRect(0, 0, W, H);
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, W, H);

    const playing = game?.phase === 'run';
    const dist = Number(game?.distance) || 0;
    const speed = Number(game?.speed) || 0.5;
    const scroll = reduceMotion.matches ? 0 : dist / 420;

    // Biome tint and weather drawn over the cached sunset background.
    const uiRaw = Math.max(0.95, Math.min(1.2, W / 600));
    const biomeId = game?.biome?.id || 'kota';
    if (biomeId === 'neon') {
      const neon = ctx.createLinearGradient(0, 0, 0, H);
      neon.addColorStop(0, 'rgba(76, 201, 240, .22)');
      neon.addColorStop(0.45, 'rgba(179, 136, 255, .16)');
      neon.addColorStop(1, 'rgba(23, 19, 31, .12)');
      ctx.fillStyle = neon; ctx.fillRect(0, 0, W, H);
    } else if (biomeId === 'hujan') {
      if (!reduceMotion.matches) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 209, 102, .55)'; ctx.lineWidth = 3 * uiRaw;
        for (let k = 0; k < 14; k++) {
          const sx = W * ((k * 197 + 31) % 1000) / 1000;
          const sy = ((time / 2.2 + k * 241) % (H + 220)) - 110;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 34 * uiRaw, sy + 90 * uiRaw); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Parallax skyline layers.
    const horizon = H * 0.38;
    if (farLayer) {
      const off = reduceMotion.matches ? 0 : (dist / 22) % W;
      ctx.drawImage(farLayer, -off, 0, W, horizon);
      ctx.drawImage(farLayer, W - off, 0, W, horizon);
    }
    if (nearLayer) {
      const off = reduceMotion.matches ? 0 : (dist / 12) % W;
      ctx.drawImage(nearLayer, -off, 0, W, horizon);
      ctx.drawImage(nearLayer, W - off, 0, W, horizon);
    }
    // Atmospheric haze above the horizon.
    const haze = ctx.createLinearGradient(0, horizon - H * 0.08, 0, horizon + H * 0.06);
    haze.addColorStop(0, 'rgba(255, 138, 91, 0)');
    haze.addColorStop(0.5, 'rgba(255, 138, 91, .22)');
    haze.addColorStop(1, 'rgba(255, 138, 91, 0)');
    ctx.fillStyle = haze; ctx.fillRect(0, horizon - H * 0.08, W, H * 0.14);

    const ui = Math.max(0.95, Math.min(1.2, W / 600));
    ctx.save();
    if (nowMs < shakeUntil && !reduceMotion.matches) {
      const k = (shakeUntil - nowMs) / 520;
      ctx.translate((Math.random() - 0.5) * 12 * k, (Math.random() - 0.5) * 10 * k);
    }

    const lanes = game?.lanes || 3;
    drawRoadMotion(ctx, W, H, time, scroll, lanes, ui);

    if (!game) {
      // Idle scene: runner stands on the middle lane.
      const pt = roadPoint(W, H, lanes, (lanes - 1) / 2, 0.92);
      drawRunner(ctx, pt.x, pt.y, Math.max(0.95, pt.scale * ui * 0.78), time, 0, 0);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = display(800, 36, ui);
      outlinedText(ctx, 'LARI KILAT', W / 2, H * 0.2, GOLD, INK, 8);
      ctx.font = body(800, 20, ui);
      outlinedText(ctx, 'Komentar jadi koin, hadiah jadi tenaga', W / 2, H * 0.2 + 44 * ui, PAPER, INK, 6);
      ctx.restore();
      return;
    }

    // Extrapolate the 10 Hz server positions to screen refresh rate.
    const extra = Math.min(0.35, (nowMs - stateAt) / 1000);
    const speedAt = speed * extra;

    // Coins.
    const coins = (game.coinsOnTrack || []).map((c) => ({ ...c, drawY: c.y + speedAt }));
    coins.sort((a, b) => a.drawY - b.drawY);
    for (const coin of coins) {
      if (coin.drawY > 1.05) continue;
      const pt = roadPoint(W, H, lanes, coin.lane, coin.drawY);
      drawCoin(ctx, coin, pt, ui, time);
    }

    // Obstacles, and autopilot jump/slide cues.
    const obstacles = (game.obstacles || []).map((o) => ({ ...o, drawY: o.y + speedAt }));
    obstacles.sort((a, b) => a.drawY - b.drawY);
    for (const o of obstacles) {
      if (o.drawY > 1.08) continue;
      const pt = roadPoint(W, H, lanes, o.lane, o.drawY);
      drawObstacle(ctx, o, pt, ui, time);
      if (o.lane === game.lane && !triggered.has(o.id)) {
        if (o.kind === 'low' && o.drawY > 0.5 && o.drawY < 0.72) { triggered.add(o.id); triggerJump = true; }
        if (o.kind === 'high' && o.drawY > 0.52 && o.drawY < 0.74) { triggered.add(o.id); triggerSlide = true; }
      }
    }
    if (playing) {
      if (triggerJump) { triggerJump = false; jumpT = 0.5; jumpFx = 1; sfx('jump', { volume: 0.7 }); }
      if (triggerSlide) { triggerSlide = false; slideT = 0.42; slideFx = 1; sfx('slide', { volume: 0.7 }); }
      if (jumpT > 0) jumpT = Math.max(0, jumpT - dt);
      if (slideT > 0) slideT = Math.max(0, slideT - dt);
    } else {
      jumpT = 0; slideT = 0;
    }

    // Runner.
    const targetLane = Number(game.lane ?? (lanes - 1) / 2);
    const targetX = (targetLane - (lanes - 1) / 2) / Math.max(1, lanes - 1);
    const prevLaneX = laneX;
    laneX += (targetX - laneX) * Math.min(1, dt * 12);
    const laneVel = (laneX - prevLaneX) / Math.max(0.001, dt);
    const runnerPt = roadPoint(W, H, lanes, (lanes - 1) / 2, 0.94);
    const runnerX = W * 0.5 + laneX * W * 0.55;
    drawRunner(ctx, runnerX, runnerPt.y, ui * 0.86, time, Date.now() + offset, laneVel * 3);

    // Speed lines during turbo or high speed.
    if (playing && !reduceMotion.matches && (game.turboMs > 0 || speed > 0.72)) {
      ctx.save();
      ctx.strokeStyle = game.turboMs > 0 ? GOLD : 'rgba(244, 232, 215, .5)';
      ctx.lineWidth = 3 * ui;
      for (let k = 0; k < 10; k++) {
        const sx = W * ((k * 173 + 41) % 1000) / 1000;
        const sy = ((time / (game.turboMs > 0 ? 5 : 11) + k * 190) % (H + 160)) - 80;
        ctx.globalAlpha = 0.2 + (k % 3) * 0.08;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + 70 * ui); ctx.stroke();
      }
      ctx.restore();
    }

    // Rings.
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      const k = 1 - r.life / r.maxLife;
      r.r = r.max * (0.2 + 0.8 * k);
      ctx.globalAlpha = (1 - k) * (1 - k) * 0.75;
      ctx.strokeStyle = r.color; ctx.lineWidth = 4 * ui;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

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

    // Buff pills above the runner during run.
    if (playing) {
      const buffs = [];
      if (game.shieldMs > 0) buffs.push({ label: `PERISAI ${Math.ceil(game.shieldMs / 1000)}`, color: TEAL });
      if (game.magnetMs > 0) buffs.push({ label: `MAGNET ${Math.ceil(game.magnetMs / 1000)}`, color: '#8B7CF6' });
      if (game.turboMs > 0) buffs.push({ label: `TURBO ${Math.ceil(game.turboMs / 1000)}`, color: GOLD });
      buffs.forEach((b, i) => {
        ctx.font = display(800, 20, ui);
        const tw = ctx.measureText(b.label).width + 26 * ui;
        const bx = W / 2 - (buffs.length * (tw + 10 * ui) - 10 * ui) / 2 + i * (tw + 10 * ui);
        const by = H * 0.3;
        ctx.fillStyle = INK; ctx.strokeStyle = b.color; ctx.lineWidth = 3.5 * ui;
        roundRectPath(ctx, bx, by, tw, 38 * ui, 10 * ui); ctx.fill(); ctx.stroke();
        ctx.fillStyle = b.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(b.label, bx + tw / 2, by + 20 * ui);
      });
    }

    // Ranking card between matches.
    if (game.phase === 'ranking' && game.lastResult) {
      const r = game.lastResult;
      const cardW = Math.min(W - 90 * ui, 500 * ui), cardH = 240 * ui;
      const ax = W / 2 - cardW / 2, ay = H * 0.34 - cardH / 2;
      ctx.fillStyle = 'rgba(23, 19, 31, .88)'; ctx.strokeStyle = r.reason === 'tabrak' ? ACCENT : GOLD; ctx.lineWidth = 6 * ui;
      roundRectPath(ctx, ax, ay, cardW, cardH, 24 * ui); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = display(800, 34, ui);
      outlinedText(ctx, `MATCH ${game.matchNo} SELESAI`, W / 2, ay + 56 * ui, r.reason === 'tabrak' ? ACCENT : GOLD, INK, 8);
      ctx.font = display(800, 28, ui); ctx.fillStyle = PAPER;
      ctx.fillText(`Skor ${r.score} · Koin ${r.coins}`, W / 2, ay + 112 * ui);
      ctx.font = body(800, 20, ui);
      ctx.fillText(`Jarak ${r.distance} m · Match baru sebentar lagi`, W / 2, ay + 158 * ui);
      ctx.fillText('Komentar jadi koin, hadiah jadi tenaga', W / 2, ay + 194 * ui);
    }

    // Result overlay: big score card drawn on canvas.
    if (game.phase === 'result' && game.lastResult) {
      const r = game.lastResult;
      const cardW = Math.min(W - 90 * ui, 470 * ui), cardH = 250 * ui;
      const cx = W / 2 - cardW / 2, cy = H * 0.36 - cardH / 2;
      ctx.fillStyle = 'rgba(23, 19, 31, .82)'; ctx.strokeStyle = r.reason === 'tabrak' ? ACCENT : GOLD; ctx.lineWidth = 6 * ui;
      roundRectPath(ctx, cx, cy, cardW, cardH, 24 * ui); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = display(800, 34, ui);
      outlinedText(ctx, r.reason === 'tabrak' ? 'TABRAKAN' : 'FINIS', W / 2, cy + 52 * ui, r.reason === 'tabrak' ? ACCENT : GOLD, INK, 8);
      ctx.font = display(800, 28, ui);
      ctx.fillStyle = PAPER; ctx.fillText(`Skor ${r.score}`, W / 2, cy + 108 * ui);
      ctx.font = body(800, 22, ui);
      ctx.fillStyle = PAPER; ctx.fillText(`Koin ${r.coins} · Jarak ${r.distance} m`, W / 2, cy + 152 * ui);
      ctx.fillStyle = r.reason === 'tabrak' ? ACCENT : TEAL;
      ctx.fillText(r.reason === 'tabrak' ? `Bonus 0 · Perisai menahan ${r.crash} tabrakan` : `Bonus +${r.bonus} poin`, W / 2, cy + 196 * ui);
    }

    // Low-time warning border during run.
    if (playing) {
      const left = Number(game.phaseEndsAt || 0) - (Date.now() + offset);
      if (left > 0 && left <= 5000) {
        const a = 0.12 + 0.08 * Math.sin(time / 170);
        ctx.strokeStyle = `rgba(255, 91, 69, ${a})`;
        ctx.lineWidth = 24 * ui;
        ctx.strokeRect(12 * ui, 12 * ui, W - 24 * ui, H - 24 * ui);
      }
    }
    if (nowMs < flashUntil) {
      const k = 1 - (flashUntil - nowMs) / 320;
      ctx.fillStyle = flashColor === TEAL ? `rgba(43, 179, 163, ${0.28 * k})` : flashColor === GOLD ? `rgba(255, 209, 102, ${0.26 * k})` : `rgba(255, 91, 69, ${0.3 * k})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
    void jumpFx; void slideFx; void slowUntil;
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
    const urgent = game.phase === 'run' && left <= 5000;
    $('timerChip').classList.toggle('urgent', urgent);
    if (urgent && secs !== lastTickSec) { lastTickSec = secs; sfx('tick'); }
    const total = game.phase === 'ranking' ? Number(game.timings?.rankingMs) || 10000 : game.phase === 'result' ? Number(game.timings?.resultMs) || 6000 : Number(game.timings?.runMs) || 45000;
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
