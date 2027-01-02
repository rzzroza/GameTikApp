// Kit.audio: musik latar, efek suara, suara. Hanya memakai berkas milik tema:
//   assets/music/*.mp3    diputar berulang sebagai playlist
//   assets/sfx/<name>.mp3 Kit.audio.sfx('<name>'), tiap nama punya cooldown supaya live yang ramai tidak terlalu bising
//   voice                 server mengirim URL; klip diputar bergiliran, musik mengecil selama suara berbunyi
// Konfigurasi cooldown per nama di theme.json: "sounds": { "chuong": { "cooldown": 3000, "volume": 0.8 } }

(function () {
  let ctx = null, master, musicBus, sfxBus, voiceBus, duck;
  // Analyser menempel di bus suara, bukan di elemen audio, supaya level yang dibaca
  // benar-benar yang sedang didengar. Dipakai live2d.js untuk menggerakkan mulut.
  let analyser = null, levelBuf = null, levelSmooth = 0;
  const buffers = new Map();   // nama -> AudioBuffer
  const lastAt = new Map();
  let recent = [];
  let sfxList = [];
  const vol = { music: 0.3, sfx: 0.6, voice: 0.9 };
  let soundsCfg = {};

  let loadingSfx = false, musicStarting = false;
  function init() {
    if (ctx) return ctx;
    ctx = Live.audio();
    if (!ctx) return null;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.4;
    comp.connect(ctx.destination);
    master = ctx.createGain(); master.connect(comp);
    duck = ctx.createGain(); duck.connect(master);
    musicBus = ctx.createGain(); musicBus.connect(duck);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    voiceBus = ctx.createGain(); voiceBus.connect(master);
    // Analyser 512 sample cukup untuk membaca amplitudo bicara; ukuran ini murah.
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    levelBuf = new Float32Array(analyser.fftSize);
    voiceBus.connect(analyser);
    apply();
    if (!sfxList.length && !buffers.size && !loadingSfx) loadSfx();
    if (!musicEl && !playlist.length && !musicStarting) startMusic();
    return ctx;
  }

  function apply() {
    if (!ctx) return;
    musicBus.gain.setTargetAtTime(vol.music, ctx.currentTime, 0.4);
    sfxBus.gain.setTargetAtTime(vol.sfx, ctx.currentTime, 0.1);
    voiceBus.gain.setTargetAtTime(vol.voice * 1.3, ctx.currentTime, 0.1);
  }

  function duckMusic(level, seconds) {
    if (!ctx) return;
    const t = ctx.currentTime;
    duck.gain.cancelScheduledValues(t);
    duck.gain.setTargetAtTime(level, t, 0.15);
    if (seconds) duck.gain.setTargetAtTime(1, t + seconds, 1);
  }

  /**
   * Keras suara host saat ini, 0..1, dari amplitudo audio yang sedang diputar.
   * Inilah sumber gerak mulut: mulut mengikuti suara, bukan menebak dari panjang teks.
   * Dilembutkan supaya tidak bergetar satu frame ke frame lain.
   */
  function level() {
    if (!analyser || !speaking) { levelSmooth *= 0.6; return levelSmooth < 0.01 ? 0 : levelSmooth; }
    analyser.getFloatTimeDomainData(levelBuf);
    let peak = 0;
    for (let i = 0; i < levelBuf.length; i++) {
      const v = levelBuf[i] < 0 ? -levelBuf[i] : levelBuf[i];
      if (v > peak) peak = v;
    }
    // Akar kuadrat menaikkan bagian pelan (desis konsonan) supaya mulut tidak cuma
    // terbuka pada vokal keras, lalu dilembutkan ke arah nilai baru.
    const target = Math.min(1, Math.sqrt(peak) * 1.35);
    levelSmooth += (target - levelSmooth) * (target > levelSmooth ? 0.6 : 0.35);
    return levelSmooth;
  }

  // Overlay yang dibuka langsung di /themes/<id>/ harus memakai asetnya sendiri, bukan aset tema yang sedang aktif.
  const themeId = (location.pathname.match(/^\/themes\/([^/]+)\//) || [])[1] || '';
  const listDir = async (dir) => { try { return (await (await fetch(`/api/theme-files?dir=${dir}${themeId ? `&theme=${encodeURIComponent(themeId)}` : ''}`)).json()).files || []; } catch { return []; } };

  async function loadSfx() {
    loadingSfx = true;
    try {
      sfxList = (await listDir('sfx')).filter((f) => /\.(mp3|ogg|wav|m4a)$/i.test(f));
      for (const f of sfxList) {
        try { buffers.set(f.replace(/\.[^.]+$/, '').toLowerCase(), await ctx.decodeAudioData(await (await fetch('assets/sfx/' + encodeURIComponent(f))).arrayBuffer())); }
        catch (e) { console.warn('[Kit.audio] gagal membaca', f, e); }
      }
    } finally { loadingSfx = false; }
  }

  /** Putar efek suara berdasarkan nama berkas (tanpa ekstensi). Diam saja kalau berkasnya tidak ada. */
  function sfx(name, o = {}) {
    if (!name || !init()) return false;
    const key = String(name).toLowerCase();
    const buf = buffers.get(key);
    if (!buf) return false;
    const cfg = soundsCfg[key] || {};
    const now = performance.now();
    const cooldown = o.cooldown ?? cfg.cooldown ?? 400;
    if (now - (lastAt.get(key) || -1e9) < cooldown) return false;
    recent = recent.filter((t) => now - t < 1500);
    if (recent.length >= (cfg.priority ? 6 : 4)) return false; // buang sebagian saat terlalu banyak suara bertumpuk
    lastAt.set(key, now); recent.push(now);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf;
    const rate = (o.rate ?? 1) * (cfg.vary ? 1 + (Math.random() - 0.5) * cfg.vary : 1);
    src.playbackRate.value = rate;
    const peak = (o.volume ?? 1) * (cfg.volume ?? 1);
    const startAt = ctx.currentTime + 0.002;
    if (o.fade) {
      g.gain.setValueAtTime(0.0001, startAt);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), startAt + Math.min(0.2, o.fade));
    } else g.gain.value = peak;
    src.connect(g); g.connect(sfxBus);
    // Node audio yang tetap terhubung tidak dikoleksi browser sampai AudioContext ditutup,
    // jadi sekitar 9600 GainNode per jam menumpuk kalau tidak dilepas saat selesai.
    src.onended = () => { try { src.disconnect(); g.disconnect(); } catch {} };
    src.start(startAt);
    if (cfg.duck) duckMusic(cfg.duck, Math.min(6, buf.duration));
    return true;
  }
  /** Hentikan lalu mulai ulang playlist latar (dipakai saat berganti trek atau mute). */
  function music(on = true) {
    if (!ctx) return;
    if (on) { if (musicEl) musicEl.play().catch(() => {}); }
    else if (musicEl) musicEl.pause();
  }

  // ---------- Musik latar ----------
  let musicEl = null, musicSource = null, playlist = [], idx = 0;
  async function startMusic() {
    if (musicEl) return;
    musicStarting = true;
    try {
      playlist = (await listDir('music')).filter((f) => /\.(mp3|ogg|wav|m4a)$/i.test(f));
      if (!playlist.length || !ctx) return;
      const el = new Audio();
      el.onended = () => { idx = (idx + 1) % playlist.length; playTrack(); };
      musicSource = ctx.createMediaElementSource(el);
      musicSource.connect(musicBus);
      musicEl = el;
      playTrack();
    } finally { musicStarting = false; }
  }
  function playTrack() { musicEl.src = 'assets/music/' + encodeURIComponent(playlist[idx]); musicEl.play().catch(() => {}); }

  // ---------- Suara ----------
  const voiceQ = [];
  let speaking = false;
  function voice(url, onStart, onEnd) {
    if (!init()) return;
    if (voiceQ.length > 10) voiceQ.shift()?.onEnd?.();
    voiceQ.push({ url, onStart, onEnd });
    nextVoice();
  }
  function nextVoice() {
    if (speaking || !voiceQ.length) return;
    speaking = true;
    const { url, onStart, onEnd } = voiceQ.shift();
    const el = new Audio(url);
    el.crossOrigin = 'anonymous';
    const source = ctx.createMediaElementSource(el);
    source.connect(voiceBus);
    el.onplay = () => { duckMusic(0.25); onStart?.(); };
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      try { source.disconnect(); } catch {}
      el.onended = el.onerror = el.onplay = null;
      // Sumber media juga harus dilepas: elemen Audio yang masih memegang src menahan buffer
      // dan jalur MediaElementAudioSourceNode, sekitar 360 per jam pada TTS host.

      try { el.pause(); el.src = ''; el.load(); } catch {}
      duckMusic(1); speaking = false; onEnd?.(); setTimeout(nextVoice, 300);
    };
    el.onended = el.onerror = finish;
    el.play().catch(finish);
  }

  // ---------- Suara cadangan: TTS bawaan perangkat ----------
  // Dipakai saat server tidak bisa membuat audio (layanan TTS mati). Tidak butuh akun,
  // tidak butuh unduhan model, dan tetap bersuara walau internet sedang bermasalah.
  // Suaranya lebih datar daripada Gadis/Ardi, tapi jauh lebih baik daripada diam.
  function deviceVoice(text, { lang = 'id-ID', rate = 0.97, pitch = 1.06, onStart, onEnd } = {}) {
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance !== 'function') return false;
    const u = new SpeechSynthesisUtterance(String(text || '').slice(0, 400));
    // Android memakai awalan garis bawah (id_ID) dan butuh lang diset eksplisit.
    const voices = synth.getVoices().filter((v) => String(v.lang || '').replace('_', '-').toLowerCase().startsWith('id'));
    if (voices[0]) u.voice = voices[0];
    u.lang = lang;
    u.rate = rate;
    u.pitch = pitch;
    // Antrean TTS perangkat tidak punya volume sendiri: atur lewat jalur audio kita kalau ada.
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    u.onstart = () => { duckMusic(0.25); onStart?.(); };
    u.onend = () => { duckMusic(1); onEnd?.(); };
    u.onerror = () => { duckMusic(1); onEnd?.(); };
    synth.speak(u);
    return true;
  }

  /** Apakah perangkat punya suara Indonesia sama sekali? Dipakai panel untuk memberi tahu. */
  function deviceVoiceReady() {
    if (!window.speechSynthesis) return false;
    return window.speechSynthesis.getVoices().some((v) => String(v.lang || '').replace('_', '-').toLowerCase().startsWith('id'));
  }

  function configure(settings = {}, sounds = {}) {
    vol.music = (settings.musicVolume ?? 30) / 100;
    vol.sfx = (settings.sfxVolume ?? 60) / 100;
    vol.voice = (settings.voiceVolume ?? 90) / 100;
    soundsCfg = Object.fromEntries(Object.entries(sounds || {}).map(([k, v]) => [k.toLowerCase(), v]));
    if (ctx) apply();
  }

  window.Kit = window.Kit || {};
  window.Kit.audio = { init, sfx, music, voice, deviceVoice, deviceVoiceReady, level, configure, duckMusic, has: (n) => buffers.has(String(n).toLowerCase()), get list() { return sfxList; } };
})();
