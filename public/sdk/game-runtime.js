// Shared overlay runtime for the three arena games: stage scaling with a capped DPR,
// ?safe zones, host bubbles and reactions, ranking list, comment filtering and particle effects.
(function () {
  const SAFE_ZONES = [
    [0, 0, 1080, 240, 'Nama channel \u00b7 penonton \u00b7 top gift'],
    [0, 240, 100, 1010, 'Terpotong'],
    [980, 240, 100, 1060, 'Terpotong'],
    [0, 1250, 720, 510, 'Kotak komentar'],
    [950, 1300, 130, 460, 'Hati melayang'],
    [0, 1760, 1080, 160, 'Kolom komentar \u00b7 tombol gift'],
  ];
  const HOST_MOVES = {
    wave: [{ transform: 'rotate(0)' }, { transform: 'rotate(-8deg) translateY(5px)' }, { transform: 'rotate(6deg) translateY(-2px)' }, { transform: 'rotate(0)' }],
    urgent: [{ transform: 'rotate(0)' }, { transform: 'translateX(-7px) rotate(-6deg)' }, { transform: 'translateX(7px) rotate(6deg)' }, { transform: 'rotate(0)' }],
    win: [{ transform: 'rotate(0)' }, { transform: 'translateY(-10px) rotate(-12deg) scale(1.06)' }, { transform: 'translateY(2px) rotate(8deg)' }, { transform: 'rotate(0)' }],
    sad: [{ transform: 'rotate(0)' }, { transform: 'translateY(8px) rotate(-8deg) scale(.97)' }],
    gift: [{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg) translateY(-6px)' }, { transform: 'rotate(12deg)' }, { transform: 'rotate(0)' }],
    idle: [{ transform: 'rotate(0)' }, { transform: 'translateY(-6px) rotate(9deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(0)' }],
    rest: [{ transform: 'rotate(0)' }, { transform: 'translateY(-6px) rotate(9deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(0)' }],
  };
  const COMMENT_MOVES = {
    talk: [{ transform: 'rotate(0)' }, { transform: 'rotate(-8deg) translateY(-5px)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(0)' }],
    gift: [{ transform: 'scale(1)' }, { transform: 'translateY(-14px) scale(1.08) rotate(-6deg)' }, { transform: 'translateY(-2px) rotate(5deg)' }, { transform: 'scale(1)' }],
  };

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  function easeOutCubic(k) { const t = clamp01(k); return 1 - (1 - t) * (1 - t) * (1 - t); }
  function approach(current, target, dt, rate) {
    return current + (target - current) * (1 - Math.exp(-Math.max(0, dt) * rate));
  }
  function lerpAngle(a, b, t) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * clamp01(t);
  }
  function followAngle(a, b, dt, rate) { return lerpAngle(a, b, 1 - Math.exp(-Math.max(0, dt) * rate)); }

  function createStage({ stage, canvas, ctx, onFit }) {
    let dpr = 1;
    function fit() {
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
      const w = canvas.offsetWidth, h = canvas.offsetHeight;
      if (!w || !h) return;
      dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2.6e6 / Math.max(1, w * h)));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      onFit?.(w, h, dpr);
    }
    // ?safe: mark the areas TikTok's LIVE UI covers, matching the shared SDK's measurements.
    function safeZones() {
      if (!new URLSearchParams(location.search).has('safe')) return;
      const layer = document.createElement('div');
      layer.className = 'safe-zones';
      layer.setAttribute('aria-hidden', 'true');
      for (const [x, y, w, h, label] of SAFE_ZONES) {
        const box = document.createElement('div');
        box.className = 'safe-zone';
        box.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
        box.textContent = label;
        layer.append(box);
      }
      stage.append(layer);
    }
    return { fit, safeZones, get dpr() { return dpr; } };
  }

  function createHosts({ stage, reduceMotion, idleComment, getGame, getPhase, randomizeBreath = false }) {
    let maleLife = null, femaleLife = null;
    let hostKey = '', commentKey = '';
    let hostPinnedUntil = 0, commentPinnedUntil = 0;
    let hostTimer = null, commentTimer = null;
    const $ = (id) => document.getElementById(id);

    function attach() {
      if (randomizeBreath) {
        for (const [sel, min, span] of [['.host-game .host-breathe', 3.1, 1.3], ['.host-comment .comment-breathe', 3.3, 1.3]]) {
          const el = document.querySelector(sel);
          if (!el || el.dataset.breath) continue;
          el.dataset.breath = '1';
          el.style.animationDuration = `${(min + Math.random() * span).toFixed(2)}s`;
          el.style.animationDelay = `${(-Math.random() * 2).toFixed(2)}s`;
        }
      }
      if (!window.HostLife?.attach) return;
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
      const frames = HOST_MOVES[state];
      if (!frames) return;
      $('hostHeadReact').animate(frames, { duration: state === 'sad' ? 620 : 900, easing: 'cubic-bezier(.2,.85,.25,1.1)', iterations: 1 });
      const bubble = $('hostGameBubble');
      if (bubble?.animate) bubble.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05) rotate(-1deg)' }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      const gesture = state === 'win' ? 'cheer' : state === 'urgent' ? 'warn' : state === 'gift' ? 'thanks' : state === 'wave' ? 'wave' : null;
      if (gesture) maleLife?.pulse(gesture);
    }
    function commentReact(state) {
      if (reduceMotion.matches || !$('hostCommentReact')?.animate) return;
      const frames = COMMENT_MOVES[state];
      if (!frames) return;
      $('hostCommentReact').animate(frames, { duration: 800, easing: 'cubic-bezier(.2,.85,.25,1.1)', iterations: 1 });
      const bubble = $('hostCommentBubble');
      if (bubble?.animate) bubble.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05) rotate(1deg)' }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      if (state === 'gift') femaleLife?.pulse('thanks');
    }
    function pinHost(ms = 3200) {
      hostPinnedUntil = Date.now() + ms;
      clearTimeout(hostTimer);
      hostTimer = setTimeout(() => { hostPinnedUntil = 0; if (getGame?.()) applyPhaseHost(); }, ms);
    }
    function pinComment(ms = 4200) {
      commentPinnedUntil = Date.now() + ms;
      clearTimeout(commentTimer);
      commentTimer = setTimeout(() => { commentPinnedUntil = 0; setCommentHost('idle', idleComment); }, ms);
    }
    function applyPhaseHost() {
      if (!getGame?.() || Date.now() < hostPinnedUntil) return;
      const h = getPhase();
      setHost(h.state, h.text);
    }
    return {
      attach, setHost, setCommentHost, pinHost, pinComment, applyPhaseHost,
      isHostPinned: () => Date.now() < hostPinnedUntil,
    };
  }

  function createRanking(ol, { getList, max = 4, playerName }) {
    let key = '';
    return function render() {
      const list = (getList?.() || []).slice(0, max);
      const next = list.map((p) => `${p.id}:${p.points}`).join('|');
      if (next === key) return;
      key = next;
      ol.replaceChildren();
      if (!list.length) {
        const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Belum ada poin'; ol.append(li);
        return;
      }
      for (const p of list) {
        const li = document.createElement('li');
        if (p.rank === 1) li.classList.add('top1');
        const r = document.createElement('span'); r.className = 'r'; r.textContent = String(p.rank);
        const n = document.createElement('span'); n.className = 'n'; n.textContent = playerName(p.name);
        const pts = document.createElement('span'); pts.className = 'p'; pts.textContent = `${p.points}`;
        li.append(r, n, pts);
        ol.append(li);
      }
    };
  }

  function createEffects({
    colors = [], maxSparks = 200, maxRings = 16, maxFloaters = 16,
    gravity = 420, vyBias = -40, sparkMs = 500, floatMs = 900, floatRise = 60,
  } = {}) {
    const sparks = [], rings = [], floaters = [];
    function burst(x, y, color, n = 10, power = 240, kind = 'spark') {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        sparks.push({
          x, y, vx: Math.cos(a) * power * (0.4 + Math.random()), vy: Math.sin(a) * power * (0.4 + Math.random()) + vyBias,
          life: sparkMs / 1000, max: sparkMs / 1000,
          color: kind === 'confetti' ? colors[i % colors.length] : color,
          size: 3 + Math.random() * 4, kind, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
        });
      }
      if (sparks.length > maxSparks) sparks.splice(0, sparks.length - maxSparks);
    }
    function shockRing(x, y, color, size = 80) {
      rings.push({ x, y, color, r: 8, max: size, life: 0.4, maxLife: 0.4 });
      if (rings.length > maxRings) rings.shift();
    }
    function floatText(x, y, text, color) {
      const life = floatMs / 1000;
      floaters.push({ x, y, text, color, life, max: life });
      if (floaters.length > maxFloaters) floaters.shift();
    }
    function drawRings(ctx, dt, ui) {
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life -= dt;
        if (r.life <= 0) { rings.splice(i, 1); continue; }
        const k = 1 - r.life / r.maxLife;
        r.r = r.max * (0.16 + 0.84 * easeOutCubic(k));
        ctx.globalAlpha = Math.pow(1 - k, 2.2) * 0.8;
        ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1, 4 * ui * (1 - k * 0.55));
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function drawSparks(ctx, dt) {
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life -= dt;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += gravity * dt;
        if (p.kind === 'confetti') { p.rot += p.vr * dt; p.vx *= Math.exp(-1.5 * dt); p.vy *= Math.exp(-0.4 * dt); }
        const life = clamp01(p.life / p.max);
        ctx.globalAlpha = Math.min(1, life * 1.5);
        ctx.fillStyle = p.color;
        if (p.kind === 'confetti') {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.scale(1, 0.72 + 0.28 * Math.abs(Math.cos(p.rot * 1.7)));
          ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
          ctx.restore();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.55 * (0.45 + 0.55 * life), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    function drawFloaters(ctx, dt, ui, display, outlinedText, ink) {
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.life -= dt;
        if (f.life <= 0) { floaters.splice(i, 1); continue; }
        const k = 1 - f.life / f.max;
        const e = easeOutCubic(k);
        const alpha = Math.min(1, f.life / f.max * 2.2) * Math.min(1, k * 10 + 0.4);
        const pop = 1 + 0.18 * (1 - Math.min(1, k * 6));
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = display(800, 26, ui);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.translate(f.x, f.y - e * floatRise * ui);
        ctx.scale(pop, pop);
        outlinedText(ctx, f.text, 0, 0, f.color, ink, 7);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    return { burst, shockRing, floatText, drawRings, drawSparks, drawFloaters };
  }

  // Viewer comments shown on the comment host, filtered like game 1.
  function commentText(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t.length < 2 || t.length > 70) return '';
    if (/^[1-9]$/.test(t) || /https?:|www\./i.test(t) || !/\p{L}{2,}/u.test(t)) return '';
    return t;
  }
  function playerName(name) { return String(name || 'Penonton').slice(0, 40); }
  function sfx(name, opts) { try { Kit.audio?.sfx(name, opts); } catch {} }

  window.GameRuntime = { createStage, createHosts, createRanking, createEffects, commentText, playerName, sfx, easeOutCubic, approach, lerpAngle, followAngle };
})();
