// Kode khusus tema BITES: dua host Live2D, balasan AI tampil di gelembung masing-masing,
// dan mulut host bergerak selama balasan itu dibacakan.
//
// Memakai Live.on, bukan Kit.on: kit.js hanya meneruskan sebagian event ke Kit.on,
// sedangkan "host" dan "hostThink" tidak ada di daftar itu.

(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  let bubbleTimer = { a: null, b: null };
  let thinkTimer = null;
  let commentTimer = null;

  // Host bergiliran: balasan pertama Arian, berikutnya Lucian, lalu ulang.
  // Dengan begitu keduanya ikut bicara tanpa saling menimpa.
  let turn = 0;
  const HOSTS = ['a', 'b'];
  const WHO = { a: 'arian', b: 'lucian' };

  function nextHost() {
    const id = HOSTS[turn % HOSTS.length];
    turn++;
    return id;
  }

  // Teks penonton dan AI tidak pernah masuk innerHTML.
  function showBubble(slot, text) {
    const el = $(slot === 'a' ? 'bubbleA' : 'bubbleB');
    const full = String(text || '').trim();
    if (!full) return;
    el.textContent = full.length > 200 ? `${full.slice(0, 197).trimEnd()}...` : full;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth; // mulai ulang animasi masuk
    el.style.animation = '';
    clearTimeout(bubbleTimer[slot]);
    bubbleTimer[slot] = setTimeout(() => { el.hidden = true; }, 16000);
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

  // Urutan host yang menunggu giliran bicara. Teks tiba lebih dulu, audio menyusul
  // beberapa detik kemudian; mulut harus mengikuti AUDIO, jadi penanda pembicara
  // dipasang saat suara benar-benar mulai berbunyi, bukan saat teks muncul.
  const speakQueue = [];
  function antreBicara(who) { speakQueue.push(who); if (speakQueue.length > 6) speakQueue.shift(); }
  // Suara mulai berbunyi: ambil host yang menunggu paling lama, dan hanya dia yang
  // membuka mulut. Suara selesai: semua mulut menutup.
  // Kit.on adalah bus yang sama dengan Kit.events, tempat audio.js mengumumkan
  // kapan suara benar-benar diputar (Live.on hanya meneruskan sebagian event).
  Kit.on('speak', () => {
    const who = speakQueue.shift();
    if (who) { try { Kit.live2d?.talk(who); } catch {} }
  });
  Kit.on('speakEnd', () => {
    speakQueue.length = 0;
    try { Kit.live2d?.talk(''); } catch {}
  });

  Live.on('host', (ev) => {
    if (!ev || !ev.text) return;
    reattach();
    $('thinking').hidden = true;
    clearTimeout(thinkTimer);

    const slot = nextHost();
    showBubble(slot, ev.text);

    const who = ev.name ? `${ev.name}: ` : '';
    const what = ev.userText || (ev.gift ? `kirim ${ev.gift}` : '');
    if (what) showComment(`${who}${what}`);

    antreBicara(WHO[slot]);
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
    antreBicara(WHO.b);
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
