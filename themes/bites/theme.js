// Kode khusus tema BITES: dua host Live2D, balasan AI tampil di gelembung masing-masing,
// dan mulut host bergerak selama balasan itu dibacakan.
//
// Memakai Live.on, bukan Kit.on: kit.js hanya meneruskan sebagian event ke Kit.on,
// sedangkan "host" dan "hostThink" tidak ada di daftar itu.

(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');

  // Layar penuh: sembunyikan status bar dan navigasi Android, dan tandai body supaya
  // Live.stage memakai skala yang mengisi layar. Di browser biasa LiveApp tidak ada.
  document.body.classList.add('os-fullscreen');
  try { window.LiveApp?.setImmersive?.(true); } catch {}

  let bubbleTimer = { a: null, b: null };
  let thinkTimer = null;
  let commentTimer = null;

  const WHO = { a: 'arian', b: 'lucian' };

  // Teks yang sedang tampil per slot dan kapan mulai tampil.
  const shown = { a: { text: '', at: 0 }, b: { text: '', at: 0 } };
  // Paling banyak satu teks tertunda per slot; teks yang lebih baru menggantikannya.
  const pending = { a: null, b: null };
  const pendingTimer = { a: null, b: null };

  // Waktu baca minimum dihitung dari panjang teks, dijepit 2500..6000 ms.
  function bacaMinimum(text) { return Math.min(6000, Math.max(2500, String(text || '').length * 70)); }

  // Teks penonton dan AI tidak pernah masuk innerHTML.
  function paint(slot, full) {
    const el = $(slot === 'a' ? 'bubbleA' : 'bubbleB');
    el.textContent = full.length > 200 ? `${full.slice(0, 197).trimEnd()}...` : full;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth; // mulai ulang animasi masuk
    el.style.animation = '';
    shown[slot].text = full;
    shown[slot].at = Date.now();
    clearTimeout(bubbleTimer[slot]);
    bubbleTimer[slot] = setTimeout(() => { el.hidden = true; }, 16000);
  }

  function showBubble(slot, text) {
    const full = String(text || '').trim();
    if (!full) return;
    const sisa = bacaMinimum(shown[slot].text) - (Date.now() - shown[slot].at);
    if (sisa <= 0) {
      clearTimeout(pendingTimer[slot]);
      pendingTimer[slot] = null;
      pending[slot] = null;
      paint(slot, full);
      return;
    }
    // Teks lama belum cukup lama dibaca: tahan yang baru, jangan timpa.
    pending[slot] = full;
    if (pendingTimer[slot]) return;
    pendingTimer[slot] = setTimeout(() => {
      pendingTimer[slot] = null;
      const next = pending[slot];
      pending[slot] = null;
      if (next) paint(slot, next);
    }, sisa);
  }

  function showComment(text) {
    const el = $('comment');
    const full = String(text || '').trim();
    if (!full) return;
    el.textContent = full.length > 120 ? `${full.slice(0, 117).trimEnd()}...` : full;
    el.hidden = false;
    clearTimeout(commentTimer);
    commentTimer = setTimeout(() => { el.hidden = true; }, 9000);
  }

  function showThinking(name) {
    const el = $('thinking');
    const who = String(name || '').slice(0, 24);
    el.textContent = who ? `Arian dan Lucian berpikir untuk ${who}...` : 'Arian dan Lucian sedang berpikir...';
    el.hidden = false;
    clearTimeout(thinkTimer);
    thinkTimer = setTimeout(() => { el.hidden = true; }, 12000);
  }

  // Kalau kit membuat kanvas sendiri, gelembung harus tetap di atasnya.
  function reattach() {
    for (const id of ['bubbleA', 'bubbleB', 'comment', 'thinking', 'startBtn']) {
      const el = $(id);
      if (el && el.parentElement !== stage) stage.append(el);
    }
  }

  Live.on('ready', reattach);
  Live.on('reload', reattach);

  Live.on('hostThink', (ev) => { reattach(); showThinking(ev?.name); });

  // Pembicara dibaca dari `about` yang menempel di event suara, bukan dari urutan antrean.
  // Antrean bergeser setiap kali server membuang baris (jeda, prioritas rendah), sehingga
  // host yang membuka mulut bisa bukan yang sedang bersuara.
  function hostForAbout(about) { return String(about || '') === 'secondHost' ? 'lucian' : 'arian'; }

  // Gelembung memakai host yang sama dengan mulut, supaya teks dan suara tidak tertukar.
  function slotForAbout(about) { return hostForAbout(about) === 'lucian' ? 'b' : 'a'; }

  // Mulut mengikuti AUDIO, bukan teks: penanda pembicara dipasang saat suara benar-benar
  // mulai berbunyi. Kit.on adalah bus yang sama dengan Kit.events, tempat audio.js
  // mengumumkan kapan suara diputar (Live.on hanya meneruskan sebagian event).
  Kit.on('speak', (ev) => {
    try { Kit.live2d?.talk(hostForAbout(ev?.about)); } catch {}
  });
  Kit.on('speakEnd', () => {
    try { Kit.live2d?.talk(''); } catch {}
  });

  Live.on('host', (ev) => {
    if (!ev || !ev.text) return;
    reattach();
    $('thinking').hidden = true;
    clearTimeout(thinkTimer);

    const slot = slotForAbout(ev.gift ? 'gift' : 'chat');
    showBubble(slot, ev.text);

    const who = ev.name ? `${ev.name}: ` : '';
    const what = ev.userText || (ev.gift ? `kirim ${ev.gift}` : '');
    if (what) showComment(`${who}${what}`);

    try { Kit.live2d?.expression(WHO[slot], ev.mood); } catch {}

    if (ev.big) {
      try { Kit.fx.emit('star', { x: Kit.W / 2, y: 520, count: 20, spread: 60 }); } catch {}
    }
  });

  // Lucian menanggapi kalimat Arian barusan. Tanpa ini suaranya terdengar
  // tapi tidak ada teks di layar.
  Live.on('hostSecond', (ev) => {
    if (!ev || !ev.text) return;
    reattach();
    showBubble('b', ev.text);
    try { Kit.live2d?.expression(WHO.b, ev.mood); } catch {}
  });

  // Komentar dan gift yang masuk tampil sebentar di sisi kiri.
  Live.on('chat', (ev) => {
    if (Live.settings?.hostComment === false) return;
    reattach();
    showComment(`${ev?.user?.name || 'Penonton'}: ${ev?.text || ''}`);
  });
  Live.on('gift', (ev) => {
    if (Live.settings?.hostComment === false) return;
    reattach();
    showComment(`${ev?.user?.name || 'Penonton'} kirim ${ev?.gift?.name || ev?.label || 'hadiah'}`);
  });

  // Tombol suara: Live2D butuh gesture pengguna untuk audio, sama seperti tema lain.
  const btn = $('startBtn');
  if (btn) {
    btn.addEventListener('click', async () => {
      try { Kit.audio?.init(); Kit.audio?.music(true); } catch {}
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        }
      } catch {}
      btn.classList.add('gone');
      btn.textContent = 'Layar penuh dan suara aktif';
    });
    if (Live.muted) btn.hidden = true;
  }
})();
