// Lari Kilat overlay: 3-lane endless runner state comes from the server; this file draws the sunset city,
// the track, obstacles, named coins and the runner, and runs the two hosts.
(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const canvas = $('arena');
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const { approach, easeOutCubic } = GameRuntime;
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
  let feedText = '';
  let lastTickSec = -1;
  let laneX = null;
  let laneVel = 0;
  let jumpT = 0, slideT = 0;
  let triggerJump = false, triggerSlide = false;
  let jumpFx = 0, slideFx = 0;
  let slidePose = 0, landFx = 0;
  let animClock = 0;
  let dustAcc = 0;
  let displayDist = null;
  let bgCanvas = null;
  let farLayer = null, nearLayer = null;
  let dpr = 1;
  let shakeUntil = 0;
  let flashUntil = 0, flashMs = 320;
  let flashColor = ACCENT;
  let lastFrame = 0;
  let slowUntil = 0;
  const JUMP_DUR = 0.56;

  const trails = [];
  const triggered = new Set();
  const tracked = new Map();
  function setFlash(color, ms, now = performance.now()) { flashColor = color; flashMs = ms; flashUntil = now + ms; }

  // ---------- Stage scaling ----------
  const stageFlow = GameRuntime.createStage({ stage, canvas, ctx, onFit: (w, h, ratio) => { dpr = ratio; buildBackground(w, h); } });
  const applyStage = stageFlow.fit;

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
  stageFlow.safeZones();

  // ---------- Hosts ----------
  const hosts = GameRuntime.createHosts({ stage, reduceMotion, idleComment: COMMENT_IDLE, getGame: () => game, getPhase: () => phaseHost() });
  const { attach: attachHostLife, setHost, setCommentHost, pinHost, pinComment, applyPhaseHost } = hosts;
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

  const commentText = GameRuntime.commentText;
  const playerName = GameRuntime.playerName;
  const sfx = GameRuntime.sfx;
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
  const renderRanking = GameRuntime.createRanking($('rankingList'), { getList: () => game?.ranking, max: 4, playerName });

  // ---------- Effects ----------
  const effects = GameRuntime.createEffects({
    colors: SENDER_COLORS, maxSparks: 180, maxRings: 14, maxFloaters: 14,
    gravity: 420, vyBias: -40, sparkMs: 500, floatMs: 900, floatRise: 60,
  });
  const { burst, shockRing, floatText } = effects;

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
        prevCoins = 0; prevScore = 0; triggered.clear(); tracked.clear();
        if (prevRunNo) showBanner(`LARIAN ${next.runNo}`, 'good', 1500);
        else showBanner('LARI KILAT', 'good', 1700);
      }
    }
    if (!old || old.runNo !== next.runNo) { tracked.clear(); displayDist = Number(next.distance) || 0; laneX = null; laneVel = 0; }
    if (next.phase !== 'run') tracked.clear();
    const serverDist = Number(next.distance) || 0;
    if (displayDist == null || Math.abs(serverDist - displayDist) > 80) displayDist = serverDist;
    else displayDist += (serverDist - displayDist) * 0.25;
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
        setFlash(ACCENT, 320, nowMs);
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
        setFlash(ACCENT, 320, nowMs);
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
      if (next.shieldMs > prevShield + 500) { sfx('rose'); sfx('shield', { volume: 0.8 }); setFlash(TEAL, 200, nowMs); floatText(W * 0.5, H * 0.35, 'PERISAI AKTIF', TEAL); }
      if (next.magnetMs > prevMagnet + 500) { sfx('heart'); sfx('power', { volume: 0.8 }); floatText(W * 0.5, H * 0.35, 'MAGNET AKTIF', SENDER_COLORS[3]); }
      if (next.turboMs > prevTurbo + 500) { sfx('power'); setFlash(GOLD, 220, nowMs); floatText(W * 0.5, H * 0.35, 'TURBO AKTIF', GOLD); }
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
    const spin = 0.25 + 0.75 * Math.abs(Math.cos(time / 220 + coin.y * 4 + coin.lane));
    const lift = Math.sin(time / 300 + coin.y * 7 + coin.lane) * 3 * s;
    c.save();
    c.translate(pt.x, pt.y - 20 * s + lift);
    c.shadowColor = 'rgba(255, 209, 102, .85)'; c.shadowBlur = 18 * s;
    c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = 5 * s;
    c.beginPath(); c.ellipse(0, 0, Math.max(4 * s, r * spin), r, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.shadowBlur = 0;
    c.fillStyle = '#FFE9A8';
    c.beginPath(); c.ellipse(-r * 0.12, -r * 0.18, Math.max(2 * s, r * 0.12 * spin), r * 0.32, -0.4, 0, Math.PI * 2); c.fill();
    const face = Math.min(1, Math.max(0, (spin - 0.3) / 0.25));
    if (face > 0.02) {
      c.globalAlpha = face;
      c.fillStyle = INK; c.font = display(800, 26, s); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('C', 0, 1 * s);
      c.globalAlpha = 1;
    }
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

  // x, baseY are already projected to the runner's actual lane; the runner only leans and squashes here.
  function drawRunner(c, x, baseY, ui, time, gameNow, lean, phase) {
    const scale = ui;
    const moving = phase === 'run', paused = phase === 'paused';
    const slide = slidePose;
    const jt = jumpT > 0 ? jumpT / JUMP_DUR : 0; // 1 at takeoff, 0 at landing
    const inAir = jumpT > 0;
    const jump = inAir ? Math.sin(Math.PI * jt) * 112 * scale : 0;
    const airVel = inAir ? Math.cos(Math.PI * jt) : 0;
    const land = landFx;
    const runBob = moving && !paused ? -Math.abs(Math.sin(animClock * 10)) * 6 * scale : 0;
    const breathe = Math.sin(time / 620) * 1.6 * scale;
    const shield = game?.shieldMs > 0, magnet = game?.magnetMs > 0, turbo = game?.turboMs > 0;
    const stretchX = 1 + (inAir ? -0.06 * airVel : 0) + land * 0.14 + lean * 0.12 * Math.abs(lean);
    const stretchY = 1 + (inAir ? 0.09 * airVel : 0) - land * 0.16 - lean * 0.12 * Math.abs(lean);

    c.save();
    c.translate(x, baseY);
    // Shadow shrinks and fades as the runner rises.
    const shadowK = 1 - Math.min(0.62, jump / (170 * scale));
    c.fillStyle = `rgba(0, 0, 0, ${0.45 * shadowK})`;
    c.beginPath(); c.ellipse(0, 4 * scale, 40 * scale * shadowK, 11 * scale * shadowK, 0, 0, Math.PI * 2); c.fill();
    // Landing dust puffs.
    if (landFx > 0 && !reduceMotion.matches) {
      c.fillStyle = `rgba(244, 232, 215, ${0.5 * landFx})`;
      for (const s of [-1, 1]) {
        const d = (1 - landFx) * 34 * scale;
        c.beginPath(); c.ellipse(s * (22 * scale + d), 2 * scale, 12 * scale * landFx + 4 * scale, 5 * scale * landFx + 2 * scale, 0, 0, Math.PI * 2); c.fill();
      }
    }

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

    c.translate(0, -jump + runBob);
    if (slide > 0.01) {
      // Drop and lean into the slide instead of snapping the whole body.
      c.translate(0, 14 * scale * slide);
      c.rotate(0.42 * slide);
      c.scale(1 + 0.06 * slide, 1 - 0.34 * slide);
    }
    c.rotate(-0.3 * lean);
    c.scale(stretchX, stretchY);
    if (inAir) c.rotate(0.1 * airVel);

    // Legs with a stride cycle that freezes into a tucked jump pose.
    const stride = moving && !paused ? Math.sin(animClock * 12) : 0;
    const swing = stride * 17 * scale;
    const tuck = inAir ? -10 * scale : 0;
    const legScale = 1 - slide * 0.5;
    c.strokeStyle = INK; c.lineCap = 'round';
    c.lineWidth = 12 * scale;
    c.beginPath(); c.moveTo(-10 * scale, -26 * scale); c.lineTo((-12 * scale + swing) * 1 - tuck * 0.4, (0 + tuck) * legScale); c.stroke();
    c.beginPath(); c.moveTo(10 * scale, -26 * scale); c.lineTo((12 * scale - swing) + tuck * 0.4, (0 - tuck * 0.5) * legScale); c.stroke();
    c.fillStyle = PAPER2; c.strokeStyle = INK; c.lineWidth = 4 * scale;
    roundRectPath(c, -24 * scale + swing, -6 * scale + tuck * legScale, 24 * scale, 12 * scale, 5 * scale); c.fill(); c.stroke();
    roundRectPath(c, 0 * scale - swing, -6 * scale - tuck * 0.5 * legScale, 24 * scale, 12 * scale, 5 * scale); c.fill(); c.stroke();

    // Body jacket, breathing slightly when idle.
    c.fillStyle = ACCENT; c.strokeStyle = INK; c.lineWidth = 5 * scale;
    roundRectPath(c, -24 * scale, -80 * scale + breathe * 0.4, 48 * scale, 58 * scale, 16 * scale); c.fill(); c.stroke();
    c.fillStyle = GOLD; c.fillRect(-6 * scale, -78 * scale + breathe * 0.4, 12 * scale, 44 * scale);
    // Arms swing with the stride and lift on the jump.
    const armSwing = stride * 12 * scale;
    const armLift = inAir ? -12 * scale : 0;
    c.strokeStyle = INK; c.lineWidth = 11 * scale;
    c.beginPath(); c.moveTo(-24 * scale, -66 * scale); c.lineTo(-38 * scale - armSwing, -46 * scale + armLift); c.stroke();
    c.beginPath(); c.moveTo(24 * scale, -66 * scale); c.lineTo(38 * scale + armSwing, -48 * scale + armLift); c.stroke();

    // Head with cap and headphones, tilting with the lean.
    c.save();
    c.translate(0, -80 * scale);
    c.rotate(lean * 0.18 + (moving ? Math.sin(animClock * 10) * 0.02 : 0));
    c.translate(0, 80 * scale);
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
    c.restore();

    // Scarf trailing behind, moving faster with speed and the jump.
    const flap = Math.sin(animClock * 14 + (inAir ? 1 : 0)) * (moving && !paused ? 8 : 3) * scale - (inAir ? airVel * 10 * scale : 0);
    c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = 4 * scale;
    c.beginPath();
    c.moveTo(-14 * scale, -76 * scale);
    c.lineTo(-64 * scale - (moving ? Math.abs(flap) * 0.5 : 0), -80 * scale + flap);
    c.lineTo(-56 * scale, -64 * scale + flap * 0.6);
    c.lineTo(-14 * scale, -64 * scale);
    c.closePath(); c.fill(); c.stroke();
    c.restore();
    void gameNow;
  }

  // Smoothly glides a track entity from its last screen position toward the server-projected one.
  function smoothTrack(list, dt, keyOf, targetOf) {
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const id = keyOf(item);
      seen.add(id);
      let t = tracked.get(id);
      if (!t) { t = { y: targetOf(item) }; tracked.set(id, t); }
      const target = targetOf(item);
      t.y = approach(t.y, target, dt, 22);
      out.push({ item, y: t.y });
    }
    for (const id of tracked.keys()) if (!seen.has(id)) tracked.delete(id);
    return out;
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
    const paused = Boolean(game?.paused);
    const speed = Number(game?.speed) || 0.5;
    const dist = displayDist ?? (Number(game?.distance) || 0);
    const scroll = reduceMotion.matches ? 0 : dist / 420;
    if (playing && !paused) animClock += dt;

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
      drawRunner(ctx, pt.x, pt.y, Math.max(0.95, pt.scale * ui * 0.78), time, 0, 0, 'idle');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = display(800, 36, ui);
      outlinedText(ctx, 'LARI KILAT', W / 2, H * 0.2, GOLD, INK, 8);
      ctx.font = body(800, 20, ui);
      outlinedText(ctx, 'Komentar jadi koin, hadiah jadi tenaga', W / 2, H * 0.2 + 44 * ui, PAPER, INK, 6);
      ctx.restore();
      return;
    }

    // Extrapolate the 10 Hz server positions, then smooth the display toward them.
    const extra = Math.min(0.35, (nowMs - stateAt) / 1000);
    const speedAt = speed * extra;

    // Coins.
    const coinRows = smoothTrack(game.coinsOnTrack || [], dt, (c) => c.id, (c) => c.y + speedAt);
    coinRows.sort((a, b) => a.y - b.y);
    for (const { item: coin, y: drawY } of coinRows) {
      if (drawY > 1.05) continue;
      const pt = roadPoint(W, H, lanes, coin.lane, drawY);
      drawCoin(ctx, coin, pt, ui, time);
    }

    // Obstacles, and autopilot jump/slide cues.
    const obstacleRows = smoothTrack(game.obstacles || [], dt, (o) => o.id, (o) => o.y + speedAt);
    obstacleRows.sort((a, b) => a.y - b.y);
    for (const { item: o, y: drawY } of obstacleRows) {
      if (drawY > 1.08) continue;
      const pt = roadPoint(W, H, lanes, o.lane, drawY);
      drawObstacle(ctx, o, pt, ui, time);
      if (o.lane === game.lane && !triggered.has(o.id)) {
        if (o.kind === 'low' && drawY > 0.5 && drawY < 0.72) { triggered.add(o.id); triggerJump = true; }
        if (o.kind === 'high' && drawY > 0.52 && drawY < 0.74) { triggered.add(o.id); triggerSlide = true; }
      }
    }

    // Runner lane: critically damped spring, so it accelerates, leans and settles with no overshoot.
    const targetLane = Number(game.lane ?? (lanes - 1) / 2);
    if (laneX == null || Math.abs(targetLane - laneX) > 2.5) { laneX = targetLane; laneVel = 0; }
    if (playing) {
      laneVel += ((targetLane - laneX) * 140 - laneVel * 23.6) * dt;
      laneX += laneVel * dt;
    } else {
      laneVel = 0;
    }
    const lean = Math.max(-1, Math.min(1, laneVel * 0.2));
    const runnerPt = roadPoint(W, H, lanes, laneX, 0.94);
    if (playing && !paused && !reduceMotion.matches) {
      // Speed dust kicked up behind the feet, denser during turbo.
      const turbo = Number(game.turboMs) > 0;
      dustAcc += dt * (turbo ? 34 : speed > 0.72 ? 18 : 9);
      while (dustAcc >= 1) {
        dustAcc -= 1;
        trails.push({ x: runnerPt.x + (Math.random() - 0.5) * 30 * ui, y: runnerPt.y + (Math.random() - 0.5) * 6 * ui, life: 1, max: 1, vx: (Math.random() - 0.5) * 34, vy: 30 - Math.random() * 40, size: (2.5 + Math.random() * 3.5) * ui, color: turbo ? GOLD : PAPER });
      }
      if (trails.length > 70) trails.splice(0, trails.length - 70);
    }

    if (playing) {
      if (triggerJump) {
        triggerJump = false;
        if (jumpT <= 0) { jumpT = JUMP_DUR; jumpFx = 1; sfx('jump', { volume: 0.7 }); }
      }
      if (triggerSlide) {
        triggerSlide = false;
        if (slideT <= 0) { slideT = 0.46; slideFx = 1; sfx('slide', { volume: 0.7 }); }
      }
      if (jumpT > 0) {
        const was = jumpT;
        jumpT = Math.max(0, jumpT - dt);
        if (was > 0 && jumpT === 0) {
          landFx = 1;
          if (!reduceMotion.matches) burst(runnerPt.x, runnerPt.y + 4, PAPER, 6, 150);
        }
      }
      if (slideT > 0) slideT = Math.max(0, slideT - dt);
    } else {
      jumpT = 0; slideT = 0;
    }
    slidePose = approach(slidePose, slideT > 0 ? 1 : 0, dt, 22);
    landFx = Math.max(0, landFx - dt * 3.4);

    // Speed dust trails (drawn under the runner).
    for (let i = trails.length - 1; i >= 0; i--) {
      const p = trails[i];
      p.life -= dt * 2.2;
      if (p.life <= 0) { trails.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = p.life * 0.4;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * p.life), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Runner.
    const runnerUi = ui * 0.86 * (0.18 + 0.82 * Math.pow(0.94, 1.35));
    drawRunner(ctx, runnerPt.x, runnerPt.y, runnerUi, time, Date.now() + offset, lean, playing ? (paused ? 'paused' : 'run') : game.phase);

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

    effects.drawRings(ctx, dt, ui);
    effects.drawSparks(ctx, dt);
    effects.drawFloaters(ctx, dt, ui, display, outlinedText, INK);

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
      const k = easeOutCubic((flashUntil - nowMs) / flashMs);
      ctx.fillStyle = flashColor === TEAL ? `rgba(43, 179, 163, ${0.26 * k})` : flashColor === GOLD ? `rgba(255, 209, 102, ${0.24 * k})` : `rgba(255, 91, 69, ${0.28 * k})`;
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
    if (game && (game.phase === 'wave' || game.phase === 'run') && !hosts.isHostPinned() && !game.paused) applyPhaseHost();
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
