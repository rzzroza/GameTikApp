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
  let allyFlash = [0, 0, 0, 0];
  let nextAlly = 0;

  const bullets = [];
  const sparks = [];
  const floaters = [];
  let stars = null;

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
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.style.width = w + 'px';
    stars = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 197 + 53) % 1000) / 1000,
      y: ((i * 353 + 97) % 1000) / 1000,
      r: 1 + (i % 3) * 0.7,
      a: 0.25 + (i % 5) * 0.12,
    }));
  }
  applyStage();

  // ---------- Hosts ----------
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
  function burst(x, y, color, n = 12, power = 260) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      sparks.push({ x, y, vx: Math.cos(a) * power * (0.4 + Math.random()), vy: Math.sin(a) * power * (0.4 + Math.random()), life: 0.45, max: 0.45, color, size: 3 + Math.random() * 4 });
    }
    if (sparks.length > 180) sparks.splice(0, sparks.length - 180);
  }
  function floatText(x, y, text, color) {
    floaters.push({ x, y, text, color, life: 0.9, max: 0.9 });
    if (floaters.length > 16) floaters.shift();
  }

  // ---------- Game state ----------
  function ingestState(next) {
    if (!next) return;
    offset = Number(next.now || Date.now()) - Date.now();
    const old = game;
    const oldPhase = old?.phase;
    const oldWave = old?.wave;
    game = next;
    stateAt = performance.now();

    // Missing enemies became kills or leakers; compare shield/score with the previous snapshot.
    const nowIds = new Set((next.enemies || []).map((e) => e.id));
    const lost = [...prevEnemies.values()].filter((e) => !nowIds.has(e.id));
    if (old && lost.length) {
      const dmg = Math.max(0, Number(prevShield || 0) - Number(next.shield || 0));
      const leaked = dmg > 0 && next.phase === 'rest' && next.lastResult?.reason === 'jebol';
      const gain = Math.max(0, Number(next.score || 0) - Number(prevScore || 0));
      for (const e of lost) {
        const px = e.x * canvas.offsetWidth;
        const py = Math.min(0.92, e.y) * canvas.offsetHeight;
        if (leaked && e.big) {
          burst(px, py, '#FF5B45', 22, 340); floatText(px, py - 20, `-${e.damage} perisai`, '#FF5B45');
        } else if (leaked && lost.length === 1) {
          burst(px, py, '#FF5B45', 16, 300); floatText(px, py - 20, `-${e.damage} perisai`, '#FF5B45');
        } else {
          burst(px, py, e.color || '#F4E8D7', e.big ? 26 : 10, e.big ? 360 : 230);
          floatText(px, py - 20, `+${e.score || 10}`, '#FFD166');
        }
      }
      if (gain > 0 && !leaked) floatText(canvas.offsetWidth / 2, canvas.offsetHeight * 0.18, `+${gain}`, '#FFD166');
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

  // ---------- Drawing ----------
  function draw(time) {
    const W = canvas.offsetWidth, H = canvas.offsetHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);

    // Night sky dots + faint grid
    if (stars) {
      for (const s of stars) {
        ctx.globalAlpha = s.a * (0.7 + 0.3 * Math.sin(time / 900 + s.x * 20));
        ctx.fillStyle = '#F4E8D7';
        ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = 'rgba(244, 232, 215, .05)'; ctx.lineWidth = 1;
    for (let x = W / 6; x < W; x += W / 6) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }

    if (!game) return;
    const defenseY = Number(game.defenseY) || 0.8;
    const dy = defenseY * H;

    // Defense line and shield bar
    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = 'rgba(43, 179, 163, .55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, dy); ctx.lineTo(W, dy); ctx.stroke();
    ctx.restore();
    const shMax = Number(game.shieldMax) || 100;
    const shPct = Math.max(0, Math.min(1, Number(game.shield) / shMax));
    const bx = 22, by = dy + 12, bw = W - 44, bh = 14;
    ctx.fillStyle = 'rgba(244, 232, 215, .18)'; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 7); ctx.fill();
    ctx.fillStyle = shPct > 0.35 ? '#2BB3A3' : '#FF5B45'; ctx.beginPath(); ctx.roundRect(bx, by, Math.max(6, bw * shPct), bh, 7); ctx.fill();
    ctx.fillStyle = '#F4E8D7'; ctx.font = `800 16px 'Plus Jakarta Sans', system-ui`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(`PERISAI ${Math.round(Number(game.shield) || 0)}`, bx + 2, dy - 8);
    ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(244, 232, 215, .65)';
    ctx.fillText(game.phase === 'wave' ? 'TEMBAK OTOMATIS' : 'ISTIRAHAT', W - bx - 2, dy - 8);

    // Extrapolate server 10 Hz positions to screen refresh rate.
    const extra = Math.min(0.35, (performance.now() - stateAt) / 1000);
    const enemies = (game.enemies || []).map((e) => ({ ...e, drawY: e.y + e.speed * extra }));

    // Floating text
    for (const f of floaters) {
      ctx.globalAlpha = Math.max(0, f.life / f.max);
      ctx.fillStyle = f.color; ctx.font = `800 24px 'Bricolage Grotesque', system-ui`; ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y - (1 - f.life / f.max) * 46);
    }
    ctx.globalAlpha = 1;

    // Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.t += 0.0018 * (b.speed || 9);
      if (b.t >= 1) { bullets.splice(i, 1); continue; }
      const x = b.x + (b.tx - b.x) * b.t, y = b.y + (b.ty - b.y) * b.t;
      const px = b.x + (b.tx - b.x) * Math.max(0, b.t - 0.12), py = b.y + (b.ty - b.y) * Math.max(0, b.t - 0.12);
      ctx.strokeStyle = b.color; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = '#FFF9EF'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    }

    // Enemies: chat bubbles and gift bosses
    for (const e of enemies) {
      const ex = Math.max(46, Math.min(W - 46, e.x * W));
      const ey = Math.max(-40, e.drawY * H);
      ctx.save();
      ctx.translate(ex, ey);
      if (e.kind === 'gift') {
        const size = e.big ? 92 : 74;
        ctx.rotate(Math.sin(time / 520 + ex) * 0.06);
        ctx.fillStyle = e.color || '#FFD166'; ctx.strokeStyle = '#17131F'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.roundRect(-size / 2, -size / 2, size, size, 18); ctx.fill(); ctx.stroke();
        // Boss icon: rose swirl, heart, or gift box
        ctx.fillStyle = '#17131F';
        if (/rose|mawar/i.test(e.label)) {
          ctx.beginPath(); ctx.arc(0, 0, size * 0.2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(0, 0, size * 0.1, 0, Math.PI * 2); ctx.fill();
        } else if (/finger|hati/i.test(e.label)) {
          ctx.beginPath(); ctx.moveTo(0, size * 0.16); ctx.bezierCurveTo(-size * 0.34, -size * 0.1, -size * 0.16, -size * 0.3, 0, -size * 0.12); ctx.bezierCurveTo(size * 0.16, -size * 0.3, size * 0.34, -size * 0.1, 0, size * 0.16); ctx.fill();
        } else {
          ctx.fillRect(-size * 0.2, -size * 0.04, size * 0.4, size * 0.22);
          ctx.fillRect(-size * 0.24, -size * 0.16, size * 0.48, size * 0.13);
          ctx.fillRect(-size * 0.03, -size * 0.22, size * 0.06, size * 0.4);
        }
        ctx.rotate(-Math.sin(time / 520 + ex) * 0.06);
        // HP bar and label
        const hpW = size * 0.9;
        ctx.fillStyle = 'rgba(23, 19, 31, .8)'; ctx.fillRect(-hpW / 2, -size / 2 - 18, hpW, 9);
        ctx.fillStyle = '#FF5B45'; ctx.fillRect(-hpW / 2, -size / 2 - 18, hpW * Math.max(0, e.hp / e.maxHp), 9);
        ctx.fillStyle = '#F4E8D7'; ctx.font = `800 ${e.big ? 18 : 16}px 'Bricolage Grotesque', system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillText(e.label, 0, size / 2 + 8);
        if (e.user?.name) { ctx.fillStyle = 'rgba(244, 232, 215, .7)'; ctx.font = `700 14px 'Plus Jakarta Sans', system-ui`; ctx.fillText(e.user.name.slice(0, 16), 0, size / 2 + 30); }
      } else {
        const label = String(e.label || 'Komentar').slice(0, 20);
        ctx.font = `800 19px 'Plus Jakarta Sans', system-ui`;
        const tw = Math.min(W - 40, ctx.measureText(label).width + 30);
        const bh = 44;
        ctx.rotate(Math.sin(time / 700 + ex) * 0.035);
        ctx.fillStyle = '#F4E8D7'; ctx.strokeStyle = '#17131F'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.roundRect(-tw / 2, -bh / 2, tw, bh, 12); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-8, bh / 2 - 2); ctx.lineTo(0, bh / 2 + 12); ctx.lineTo(8, bh / 2 - 2); ctx.fill();
        ctx.fillStyle = '#17131F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, 1, tw - 16);
        if (e.user?.name) {
          ctx.fillStyle = 'rgba(244, 232, 215, .7)'; ctx.font = `700 13px 'Plus Jakarta Sans', system-ui`; ctx.textBaseline = 'bottom';
          ctx.fillText(e.user.name.slice(0, 16), 0, -bh / 2 - 6);
        }
      }
      ctx.restore();
    }

    // Allies at the bottom
    const allies = game.allies || [];
    const allyY = Math.min(H - 76, dy + 156);
    allies.forEach((a, i) => {
      if (i >= ALLY_X.length) return;
      const x = (ALLY_X[i] ?? 0.5) * W;
      const bob = Math.sin(time / 420 + i * 1.3) * 5;
      const flash = allyFlash[i] > 0 ? Math.max(0, allyFlash[i] / 120) : 0;
      const kick = allyFlash[i] > 0 ? (allyFlash[i] / 120) * 8 : 0;
      ctx.save();
      ctx.translate(x, allyY + bob + kick);
      // body
      ctx.fillStyle = a.color || TEAM_COLORS[i % 4]; ctx.strokeStyle = '#F4E8D7'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.roundRect(-32, -46, 64, 82, 20); ctx.fill(); ctx.stroke();
      // head
      ctx.fillStyle = '#FFF9EF'; ctx.beginPath(); ctx.arc(0, -54, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#17131F'; ctx.beginPath(); ctx.arc(-9, -56, 3.4, 0, Math.PI * 2); ctx.arc(9, -56, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -46, 7, 0.15 * Math.PI, 0.85 * Math.PI); ctx.lineWidth = 3; ctx.strokeStyle = '#17131F'; ctx.stroke();
      // gun barrel pointing up
      ctx.fillStyle = '#17131F'; ctx.fillRect(-7, -86, 14, 30);
      if (flash > 0) {
        ctx.globalAlpha = flash; ctx.fillStyle = '#FFD166';
        ctx.beginPath(); ctx.moveTo(0, -104); ctx.lineTo(-13, -82); ctx.lineTo(13, -82); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // name
      ctx.fillStyle = '#F4E8D7'; ctx.font = `800 15px 'Bricolage Grotesque', system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(a.name || 'Karakter', 0, 38);
      ctx.restore();
    });

    // Bullet tracers fire on the server cadence, purely as a visual.
    if (game.phase === 'wave' && enemies.length) {
      const nowMs = performance.now();
      const fireMs = Math.max(80, Number(game.timings?.fireMs) || 240);
      if (nowMs - lastFire >= fireMs) {
        lastFire = nowMs;
        const i = nextAlly++ % Math.min(4, Math.max(1, allies.length));
        const ax = (ALLY_X[i] ?? 0.5) * W, ay = allyY - 76;
        let best = null, bestD = Infinity;
        for (const e of enemies) {
          const ex = Math.max(46, Math.min(W - 46, e.x * W)), ey = e.drawY * H;
          const d = Math.abs(ex - ax) + Math.max(0, e.drawY - 0.05) * 40;
          if (d < bestD) { bestD = d; best = { x: ex, y: ey }; }
        }
        if (best) {
          bullets.push({ x: ax, y: ay, tx: best.x, ty: best.y, t: 0, speed: 9, color: allies[i]?.color || TEAM_COLORS[i % 4] });
          if (bullets.length > 24) bullets.shift();
          allyFlash[i] = 120;
        }
      }
    }
    for (let i = 0; i < allyFlash.length; i++) if (allyFlash[i] > 0) allyFlash[i] -= 16;

    // Sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= 0.016;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.x += p.vx * 0.016; p.y += p.vy * 0.016; p.vy += 240 * 0.016;
      ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Timer (per frame) ----------
  function updateTimer() {
    if (!game) return;
    const left = game.phaseEndsAt ? Math.max(0, game.phaseEndsAt - (Date.now() + offset)) : 0;
    const secs = Math.ceil(left / 1000);
    $('timer').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    $('timerChip').classList.toggle('urgent', game.phase === 'wave' && left <= 5000);
  }

  function loop(time) {
    draw(time);
    updateTimer();
    if (game && game.phase === 'wave' && Date.now() >= hostPinnedUntil) applyPhaseHost();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // ---------- Audio (single element, serialized queue like game 1) ----------
  const audio = new Audio();
  audio.preload = 'auto';
  let soundOn = false;
  function unlockSound() {
    if (Live.muted) return;
    try {
      audio.src = 'data:audio/wav;base64,UklGRhwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAAABmZmYAAAAA';
      audio.play().then(() => { soundOn = true; playNextTts(); }).catch(() => {});
    } catch {}
  }
  const ttsQueue = [];
  let ttsPlaying = false;
  function playNextTts() {
    if (ttsPlaying || !ttsQueue.length) return;
    ttsPlaying = true;
    audio.volume = Math.max(0, Math.min(1, Number(Live.settings?.voiceVolume ?? 90) / 100));
    try {
      audio.src = ttsQueue.shift();
      const p = audio.play();
      if (p?.catch) p.catch(() => { ttsPlaying = false; });
    } catch { ttsPlaying = false; }
  }
  audio.addEventListener('ended', () => { ttsPlaying = false; playNextTts(); });
  audio.addEventListener('error', () => { ttsPlaying = false; playNextTts(); });
  function playTts(url) {
    if (!url || Live.muted) return;
    if (ttsQueue.length >= 4) return;
    ttsQueue.push(url);
    playNextTts();
  }

  Live.on('ready', (msg) => {
    if (msg.game) ingestState(msg.game);
    if (Live.muted) $('startBtn').hidden = true;
  });
  Live.on('game', (next) => ingestState(next));
  Live.on('tts', (ev) => { if (ev?.url) playTts(ev.url); });
  Live.on('chat', (ev) => { if (Live.settings?.hostComment !== false) showComment(ev); });
  Live.on('gift', (ev) => { if (ev?.kind === 'gift') showGift(ev); });

  // ---------- Fullscreen + awake ----------
  const btn = $('startBtn');
  let wakeLock = null;
  async function keepAwake() { try { if ('wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch {} }
  btn.addEventListener('click', async () => {
    unlockSound();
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
    if (document.visibilityState === 'visible' && soundOn) { audio.play().catch(() => {}); keepAwake(); }
  });
  window.addEventListener('resize', applyStage);
  window.addEventListener('orientationchange', () => setTimeout(applyStage, 200));
})();
