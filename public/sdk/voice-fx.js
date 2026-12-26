// Voice effects: a warm, soft filter chain in front of the TTS clips, with separate presets for the male
// and female hosts. Shares the Live AudioContext so music ducks while the host talks. When Web Audio is
// unavailable it falls back to a plain Audio element. Also reports the current loudness (0..1) for lip sync.

(function () {
  const state = { fx: true, softness: 0.7, profile: 'female', volume: 0.9 };
  let ctx = null, chain = null, levelAnalyser = null, levelData = null;
  let active = null;
  let plain = null, plainBusy = false;
  let activeProfile = 'female';
  const q = [];
  let busy = false;

  function params() {
    // female: brighter and airy but soft at the top; male: rounder and warmer with a low-shelf lift.
    const male = state.profile === 'male', soft = state.softness;
    return male
      ? { hp: 70, lp: 7200 - soft * 2400, low: 3 + soft * 3, mid: -1.5, air: 1.5, comp: 0.45, wet: 0.08 }
      : { hp: 120, lp: 9400 - soft * 2800, low: 0.5, mid: -1, air: 2 + soft * 2, comp: 0.4, wet: 0.1 };
  }

  function build(context) {
    ctx = context;
    const comp = ctx.createDynamicsCompressor();
    const shaper = ctx.createWaveShaper();
    const input = ctx.createGain();
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.Q.value = 0.7;
    const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 220;
    const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1400; mid.Q.value = 0.8;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6;
    const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 3600;

    // Short stereo echo for a small room, kept subtle.
    const delayL = ctx.createDelay(0.35); delayL.delayTime.value = 0.031;
    const delayR = ctx.createDelay(0.35); delayR.delayTime.value = 0.047;
    const fbL = ctx.createGain(); fbL.gain.value = 0.24;
    const fbR = ctx.createGain(); fbR.gain.value = 0.24;
    const wet = ctx.createGain();
    const dry = ctx.createGain(); dry.gain.value = 1;
    const out = ctx.createGain();

    input.connect(hp); hp.connect(low); low.connect(mid); mid.connect(lp); lp.connect(air); air.connect(shaper); shaper.connect(comp);
    comp.connect(dry); dry.connect(out);
    comp.connect(delayL); delayL.connect(fbL); fbL.connect(delayR); delayR.connect(fbR); fbR.connect(delayL);
    delayL.connect(wet); delayR.connect(wet); wet.connect(out);
    out.connect(ctx.destination);

    levelAnalyser = ctx.createAnalyser();
    levelAnalyser.fftSize = 512; levelAnalyser.smoothingTimeConstant = 0.6;
    levelData = new Float32Array(levelAnalyser.fftSize);
    out.connect(levelAnalyser);

    chain = { ctx, input, hp, low, mid, lp, air, wet, shaper, comp, out };
    applyFx();
    return chain;
  }

  function ensure() {
    const context = window.Live?.audio?.();
    if (!context) return null;
    return chain && chain.ctx === context ? chain : build(context);
  }

  function applyFx() {
    if (!ctx || !chain) return;
    const p = params(), t = ctx.currentTime;
    const on = state.fx;
    chain.input.gain.setTargetAtTime(state.volume * 1.35, t, 0.05);
    chain.hp.frequency.setTargetAtTime(on ? p.hp : 20, t, 0.08);
    chain.low.gain.setTargetAtTime(on ? p.low : 0, t, 0.08);
    chain.mid.gain.setTargetAtTime(on ? p.mid : 0, t, 0.08);
    chain.lp.frequency.setTargetAtTime(on ? p.lp : 18000, t, 0.08);
    chain.air.gain.setTargetAtTime(on ? p.air : 0, t, 0.08);
    chain.wet.gain.setTargetAtTime(on ? p.wet : 0, t, 0.05);
    chain.comp.threshold.setTargetAtTime(on ? -20 : 0, t, 0.05);
    chain.comp.ratio.setTargetAtTime(on ? 2.6 : 1, t, 0.05);
    // WaveShaperNode copies the array on assignment: fill first, assign last, or the node keeps an all-zero curve and silences every line.
    const curve = new Float32Array(1025);
    const drive = on ? 1.6 : 0.0001;
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    chain.shaper.curve = curve;
  }

  function setSettings(s = {}) {
    let changed = false;
    if ('voiceFx' in s) { state.fx = Boolean(s.voiceFx); changed = true; }
    if ('voiceSoftness' in s) { state.softness = Math.max(0, Math.min(100, Number(s.voiceSoftness) || 0)) / 100; changed = true; }
    if ('voiceVolume' in s) { state.volume = Math.max(0, Math.min(1, (Number(s.voiceVolume) || 0) / 100)); changed = true; }
    if ('voiceProfile' in s) { state.profile = s.voiceProfile === 'male' ? 'male' : 'female'; changed = true; }
    if (changed && chain) applyFx();
  }

  function done() {
    busy = false;
    try { window.Kit?.audio?.duckMusic?.(1); } catch {}
    next();
  }

  function startPlain(url) {
    if (!plain) plain = new Audio();
    plainBusy = true;
    const finish = () => {
      if (!plainBusy) return;
      plainBusy = false;
      done();
    };
    plain.onended = finish; plain.onerror = finish;
    plain.volume = state.volume;
    plain.src = url;
    plain.play().catch(finish);
  }

  function start(url) {
    const chainNow = ensure();
    if (!chainNow) { startPlain(url); return; }
    applyFx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const el = new Audio(url);
    el.crossOrigin = 'anonymous';
    let finished = false;
    const finish = () => {
      if (finished) return; finished = true;
      try { active?.src.disconnect(); } catch {}
      active = null;
      try { window.Kit?.audio?.duckMusic?.(1); } catch {}
      setTimeout(() => { try { el.src = ''; } catch {} }, 200);
      busy = false;
      next();
    };
    try {
      const src = ctx.createMediaElementSource(el);
      src.connect(chainNow.input);
      active = { el, src };
    } catch {
      startPlain(url);
      return;
    }
    el.onended = el.onerror = finish;
    try { window.Kit?.audio?.duckMusic?.(0.3); } catch {}
    el.play().catch(finish);
  }

  function next() {
    if (busy || !q.length) return;
    busy = true;
    const item = q.shift();
    if (item.profile) state.profile = item.profile === 'male' ? 'male' : 'female';
    activeProfile = state.profile;
    if (chain) applyFx();
    start(item.url);
  }

  /** Queue one TTS url; lines play one at a time so they never talk over each other. */
  function enqueue(url, opts = {}) {
    if (!url || window.Live?.muted) return false;
    if (q.length >= 6) return false; // busy live: drop extra lines rather than pile up
    q.push({ url, profile: opts.profile });
    next();
    return true;
  }

  /** Current voice loudness 0..1; 0 when nothing plays or without Web Audio. Pass a profile to ignore another host's line. */
  function level(profile) {
    if (profile && activeProfile !== profile) return 0;
    if (!levelAnalyser || !levelData || !active) return 0;
    levelAnalyser.getFloatTimeDomainData(levelData);
    let sum = 0;
    for (let i = 0; i < levelData.length; i++) sum += levelData[i] * levelData[i];
    return Math.min(1, Math.sqrt(sum / levelData.length) * 3.2);
  }
  function speaking(profile) {
    if (profile && activeProfile !== profile) return false;
    return Boolean(active || plainBusy) || busy;
  }
  function unlock() {
    const c = ensure();
    if (c?.ctx?.state === 'suspended') c.ctx.resume().catch(() => {});
    try { window.Live?.audio?.()?.resume?.(); } catch {}
  }

  window.VoiceFX = { setSettings, speak: enqueue, enqueue, level, speaking, unlock, activeProfile: () => activeProfile, get state() { return { ...state }; } };
})();
