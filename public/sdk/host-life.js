// Host life: blink, mouth on voice loudness, small gaze shifts and hand gestures layered over the existing
// host images. The face is a tiny transparent canvas that paints a skin-matched eyelid/lip patch over the
// eyes and mouth; gestures use the Web Animations API so they never replace the CSS mood loop.
(function () {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let seq = 0;

  // Coordinates are 0..1 on the full image box, measured on host.png (440x740) and host-comment.png (440x468).
  // When a theme swaps the host image for one with a different aspect ratio or size, the face patch is skipped
  // and only gestures, breathing and blink fallback stay active so the overlay never paints a face on the wrong spot.
  const FACES = {
    male: {
      aspect: 440 / 740,
      eyePts: [[0.419, 0.072], [0.477, 0.081]], eyeRx: 0.022, eyeRy: 0.011, eyeTilt: 0.12,
      mouth: [0.421, 0.112], mouthRx: 0.022, mouthRy: 0.011, skin: '#FCEDE0', lip: '#B58A85',
    },
    female: {
      aspect: 440 / 468,
      eyePts: [[0.389, 0.226], [0.530, 0.214]], eyeRx: 0.041, eyeRy: 0.037, eyeTilt: 0,
      mouth: [0.465, 0.302], mouthRx: 0.018, mouthRy: 0.007, skin: '#F8DACF', lip: '#9A7373',
    },
  };

  function faceLayer(box, kind, voiceProfile) {
    const cfg = FACES[kind] || FACES.male;
    const canvas = document.createElement('canvas');
    canvas.className = 'face-life';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '3' });
    box.append(canvas);
    const st = {
      kind, cfg, canvas, ctx: null, w: 0, h: 0, dpr: 1,
      blink: 0, nextBlink: 1.5 + Math.random() * 3, double: false,
      mouthOpen: 0, talkUntil: 0, gaze: 0, nextGaze: 2, profile: voiceProfile,
      enabled: true,
    };
    function syncImage() {
      const img = box.querySelector('img');
      if (!img) { st.enabled = true; return; }
      const check = () => {
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        st.enabled = !(iw > 0 && ih > 0) || Math.abs((iw / ih) / cfg.aspect - 1) <= 0.12;
        if (!st.enabled && st.ctx) st.ctx.clearRect(0, 0, st.w, st.h);
      };
      check();
      img.addEventListener('load', check);
      img.addEventListener('error', check);
      const mo = typeof MutationObserver === 'function' ? new MutationObserver(check) : null;
      mo?.observe(img, { attributes: true, attributeFilter: ['src', 'srcset'] });
      return () => { img.removeEventListener('load', check); img.removeEventListener('error', check); mo?.disconnect(); };
    }
    const stopImageWatch = syncImage();

    function resize() {
      const r = box.getBoundingClientRect();
      const w = Math.round(r.width || 210), h = Math.round(r.height || (kind === 'male' ? 353 : 223));
      const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(9e5 / Math.max(1, w * h)));
      if (w === st.w && h === st.h && dpr === st.dpr) return;
      st.w = w; st.h = h; st.dpr = dpr;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      st.ctx = canvas.getContext('2d');
      st.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    ro?.observe(box);

    function draw(level, speaking, now) {
      if (!st.ctx) return;
      const c = st.ctx, w = st.w, h = st.h;
      c.clearRect(0, 0, w, h);
      if (reduceMotion.matches || !st.enabled) return;

      if (now >= st.nextBlink) {
        st.blink = 1;
        if (!st.double && Math.random() < 0.22) { st.double = true; st.nextBlink = now + 0.22; }
        else { st.double = false; st.nextBlink = now + 2 + Math.random() * 4; }
      }
      if (st.blink > 0) st.blink = Math.max(0, st.blink - 0.16);

      if (speaking || level > 0.02) st.talkUntil = now + 0.35;
      const active = now < st.talkUntil ? level : 0;
      const target = active > 0.04 ? Math.min(1, 0.25 + active * 1.1 + Math.sin(now * 21) * 0.12) : 0;
      st.mouthOpen += (target - st.mouthOpen) * 0.35;
      if (now >= st.nextGaze) { st.gaze = (Math.random() - 0.5) * 1.4; st.nextGaze = now + 1.8 + Math.random() * 2.6; }

      const cfg = st.cfg;
      if (st.blink > 0) {
        c.fillStyle = cfg.skin;
        c.globalAlpha = 0.97;
        for (const pt of cfg.eyePts) {
          const ex = (pt[0] + st.gaze * 0.003) * w, ey = pt[1] * h;
          const ry = Math.max(1.4, cfg.eyeRy * h * 1.5 * st.blink);
          c.beginPath(); c.ellipse(ex, ey, cfg.eyeRx * w, ry, 0, 0, Math.PI * 2); c.fill();
        }
        c.strokeStyle = cfg.lip; c.lineWidth = Math.max(1.3, h * 0.006); c.lineCap = 'round';
        for (const pt of cfg.eyePts) {
          const ex = (pt[0] + st.gaze * 0.003) * w, ey = pt[1] * h + cfg.eyeRy * h * 0.35;
          const rx = cfg.eyeRx * w * 0.85;
          c.beginPath(); c.moveTo(ex - rx, ey + rx * 0.22); c.lineTo(ex + rx, ey - rx * 0.22); c.stroke();
        }
        c.globalAlpha = 1;
      }
      if (st.mouthOpen > 0.03) {
        const mx = cfg.mouth[0] * w, my = cfg.mouth[1] * h;
        const rx = cfg.mouthRx * w * (0.85 + st.mouthOpen * 0.25);
        const ry = Math.max(1.3, cfg.mouthRy * h * st.mouthOpen * 1.15);
        c.fillStyle = cfg.lip;
        c.globalAlpha = 0.78;
        c.beginPath(); c.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255, 255, 255, .45)';
        c.globalAlpha = 0.28 + st.mouthOpen * 0.25;
        c.beginPath(); c.ellipse(mx, my - ry * 0.25, rx * 0.55, Math.max(0.7, ry * 0.3), 0, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
      }
    }
    return { st, draw, resize, destroy() { ro?.disconnect(); stopImageWatch?.(); canvas.remove(); } };
  }

  /**
   * Attach living details to one host figure.
   * @param {HTMLElement} faceBox element that wraps the full host image (position relative)
   * @param {{kind?: 'male'|'female', gestureEl?: HTMLElement, voiceProfile?: 'male'|'female', getVoiceProfile?: () => string}} opts
   */
  function attach(faceBox, opts = {}) {
    if (!faceBox) return null;
    const kind = opts.kind || 'male';
    const face = faceLayer(faceBox, kind, opts.voiceProfile || (kind === 'male' ? 'male' : 'female'));
    const gestureEl = opts.gestureEl || faceBox;
    const timers = [];
    function profile() { return opts.getVoiceProfile?.() || opts.voiceProfile || null; }
    function level() { try { return window.VoiceFX?.level?.(profile()) || 0; } catch { return 0; } }
    function talking() { try { return Boolean(window.VoiceFX?.speaking?.(profile())); } catch { return false; } }
    let raf = 0;
    function frame(nowMs) {
      raf = 0;
      if (document.hidden) return;
      face.st.profile = opts.getVoiceProfile?.() || face.st.profile;
      face.draw(level(), talking(), nowMs / 1000);
      raf = requestAnimationFrame(frame);
    }
    function startFrame() { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }
    function onVisibility() {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else { face.resize(); startFrame(); }
    }
    document.addEventListener('visibilitychange', onVisibility);
    startFrame();

    /** Short gesture overlay (wave, cheer, warn, thanks, ask) layered above the CSS mood loop. */
    function gesture(name) {
      if (!gestureEl?.animate || reduceMotion.matches) return;
      const frames = {
        wave: [{ transform: 'rotate(0)' }, { transform: 'rotate(-10deg) translateY(-6px)' }, { transform: 'rotate(8deg) translateY(-2px)' }, { transform: 'rotate(0)' }],
        cheer: [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-18px) scale(1.06)' }, { transform: 'translateY(-6px) scale(1.02)' }, { transform: 'translateY(0) scale(1)' }],
        warn: [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px) rotate(-3deg)' }, { transform: 'translateX(7px) rotate(3deg)' }, { transform: 'translateX(0)' }],
        thanks: [{ transform: 'rotate(0)' }, { transform: 'rotate(-8deg) translateY(-10px)' }, { transform: 'rotate(6deg) translateY(-4px)' }, { transform: 'rotate(0)' }],
        ask: [{ transform: 'rotate(0)' }, { transform: 'rotate(4deg) translateY(-4px)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(0)' }],
      };
      const f = frames[name];
      if (!f) return;
      gestureEl.animate(f, { duration: name === 'warn' ? 520 : 820, easing: 'cubic-bezier(.2,.85,.25,1.1)', iterations: 1 });
    }
    function pulse(name, ms = 900) {
      gesture(name);
      const t = setTimeout(() => {}, ms);
      timers.push(t);
      if (timers.length > 8) timers.shift();
    }
    return { id: ++seq, pulse, gesture, face: face.st, destroy() { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVisibility); timers.forEach(clearTimeout); face.destroy(); } };
  }

  window.HostLife = { attach, FACES };
})();
