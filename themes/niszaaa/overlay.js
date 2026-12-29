// Niszaaa: host anime 2D ruang kelas dengan otak AI. Overlay menerima event host/hostThink/tts dari server.
(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const MOODS = ['netral', 'senyum', 'malu', 'kaget', 'cemberut', 'sedih', 'bangga', 'mikir'];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let mood = 'netral';
  let front = 'A';
  let busy = false;
  let thinkingTimer = null;
  let bubbleTimer = null;
  let commentTimer = null;
  let secondTimer = null;
  let hostLife = null;
  let idleGestureTimer = null;
  let raf = 0;
  let soundOn = false;
  let wakeLock = null;

  Live.stage(stage, 1080, 1920);

  // ?safe: areas covered by TikTok LIVE UI (same measurements as meme-battle).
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

  // Keeps canvas/label scaling inside the 2.6 megapixel budget.
  function dprCap() {
    const w = stage.clientWidth || 1080, h = stage.clientHeight || 1920;
    return Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2.6e6 / Math.max(1, w * h)));
  }
  stage.style.setProperty('--dpr-cap', String(dprCap()));

  const images = {};
  for (const m of MOODS) {
    const im = new Image();
    im.src = `assets/niszaaa-${m}.webp`;
    images[m] = im;
  }

  function setMood(next) {
    const m = MOODS.includes(next) ? next : 'netral';
    stage.dataset.mood = m;
    if (m === mood) return;
    mood = m;
    const showEl = $(front === 'A' ? 'charB' : 'charA');
    const hideEl = $(front === 'A' ? 'charA' : 'charB');
    showEl.src = `assets/niszaaa-${m}.webp`;
    showEl.classList.add('on');
    hideEl.classList.remove('on');
    front = front === 'A' ? 'B' : 'A';
    reactTo(m);
  }

  // Gerak singkat yang menyertai pergantian mood, supaya tidak terlihat seperti gambar diam.
  function reactTo(m) {
    const life = hostLife;
    if (!life) return;
    const g = { kaget: 'warn', bangga: 'cheer', senyum: 'thanks', malu: 'ask', mikir: 'ask', cemberut: 'warn' }[m];
    if (g) life.gesture(g);
  }

  function showComment(text) {
    const el = $('commentBubble');
    const full = String(text || '').trim();
    el.textContent = full.length > 120 ? `${full.slice(0, 119)}…` : full;
    el.hidden = !el.textContent;
    clearTimeout(commentTimer);
    if (!el.hidden) commentTimer = setTimeout(() => { el.hidden = true; }, 8000);
  }

  function showThinking(name) {
    const el = $('thinking');
    el.textContent = name ? `Niszaaa sedang berpikir untuk ${name}...` : 'Niszaaa sedang berpikir...';
    el.hidden = false;
    clearTimeout(thinkingTimer);
    thinkingTimer = setTimeout(() => { el.hidden = true; }, 10000);
  }

  function sfx(name, opts) { try { Kit.audio?.sfx(name, opts); } catch {} }

  function applyAudio(values = Live.settings || {}) {
    try {
      VoiceFX.setSettings({
        voiceFx: values.voiceFx !== false,
        voiceSoftness: Number(values.voiceSoftness ?? 80),
        voiceVolume: Number(values.voiceVolume ?? 90),
      });
    } catch {}
    try { Kit.audio?.configure(values, Live.theme?.sounds || {}); } catch {}
  }

  function unlockSound() {
    if (Live.muted) return;
    soundOn = true;
    try { Kit.audio?.init(); Kit.audio?.music(true); } catch {}
    try { VoiceFX.unlock(); } catch {}
  }

  // Waveform loop from VoiceFX loudness; pauses when the tab is hidden.
  const bars = [...document.querySelectorAll('.bars .bar')];
  let talkShown = false;
  function frame() {
    raf = 0;
    if (document.hidden) return;
    const level = Number(VoiceFX.level('female')) || 0;
    const speaking = Boolean(VoiceFX.speaking('female'));
    stage.dataset.speaking = String(speaking);
    // Indikator hanya tampil saat benar-benar ada suara, supaya tidak menempel di badan karakter.
    const show = speaking || level > 0.03;
    if (show !== talkShown) {
      talkShown = show;
      $('talk').hidden = !show;
    }
    bars.forEach((bar, i) => {
      const wobble = reduceMotion.matches ? 0 : Math.abs(Math.sin(performance.now() / (180 + i * 40) + i)) * 0.35;
      const h = 10 + Math.min(1, level * 1.8 + (speaking ? wobble : 0)) * 34;
      bar.style.height = `${h.toFixed(1)}px`;
    });
    raf = requestAnimationFrame(frame);
  }
  function startLoop() {
    if (raf || document.hidden) return;
    raf = requestAnimationFrame(frame);
  }

  function attachLife() {
    if (hostLife || !window.HostLife?.attach) return;
    hostLife = window.HostLife.attach(document.querySelector('.character'), {
      kind: 'female',
      gestureEl: document.querySelector('.character'),
      getVoiceProfile: () => 'female',
    });
    // Sesekali bergerak saat tidak ada percakapan, supaya tidak terlihat seperti foto.
    const jadwal = () => {
      idleGestureTimer = setTimeout(() => {
        if (!document.hidden && stage.dataset.speaking !== 'true') {
          hostLife?.gesture(['ask', 'thanks', 'wave'][Math.floor(Math.random() * 3)]);
        }
        jadwal();
      }, 9000 + Math.random() * 9000);
    };
    jadwal();
  }

  function onReady() {
    applyAudio();
    attachLife();
    try { Kit.audio?.init(); } catch {}
    if (Live.muted) $('startBtn').hidden = true;
    startLoop();
  }
  Live.on('ready', onReady);
  if (Live.connected) onReady();
  Live.on('settings', (values) => applyAudio(values));

  Live.on('hostThink', (ev) => {
    setMood('mikir');
    showThinking(ev?.name || '');
  });

  Live.on('hostSecond', (ev) => {
    if (!ev || !ev.text) return;
    // Host kedua memakai bubble kecil di sisi lain agar jelas bukan Niszaaa yang bicara.
    const el = $('secondBubble');
    if (!el) return;
    el.textContent = ev.text;
    el.hidden = false;
    clearTimeout(secondTimer);
    secondTimer = setTimeout(() => { el.hidden = true; }, 9000);
  });

  Live.on('host', (ev) => {
    if (!ev || !ev.text) return;
    clearTimeout(thinkingTimer);
    $('thinking').hidden = true;
    setMood(ev.mood);
    const bubble = $('hostBubble');
    bubble.textContent = ev.text;
    bubble.hidden = false;
    if (ev.name || ev.userText || ev.gift) {
      const who = ev.name ? `${ev.name}: ` : '';
      const what = ev.userText || (ev.gift ? `kirim ${ev.gift}` : '');
      showComment(`${who}${what}`);
    }
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, 14000);
    sfx(ev.gift ? 'gift' : 'ding');
    busy = true;
    setTimeout(() => { busy = false; }, 1200);
  });

  Live.on('chat', (ev) => {
    if (Live.settings?.hostComment === false) return;
    showComment(`${ev?.user?.name || 'Penonton'}: ${ev?.text || ''}`);
  });
  Live.on('gift', (ev) => {
    if (Live.settings?.hostComment === false) return;
    const gift = ev?.gift?.name || ev?.label || 'hadiah';
    showComment(`${ev?.user?.name || 'Penonton'} kirim ${gift}`);
  });

  Live.on('tts', (ev) => {
    if (!ev?.url || Live.muted) return;
    if (ev.about === 'chat' || ev.about === 'gift') {
      try { VoiceFX.enqueue(ev.url, { profile: 'female' }); } catch {}
    }
  });

  // Start button: unlock audio + fullscreen + keep screen awake.
  const btn = $('startBtn');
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
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else { startLoop(); if (soundOn) { try { Kit.audio?.music(true); } catch {} try { VoiceFX.unlock(); } catch {} keepAwake(); } }
  });
  window.addEventListener('resize', () => stage.style.setProperty('--dpr-cap', String(dprCap())));
})();
