// Kode khusus tema Lucille. Mesin 3D menangani karakter, gift, dan efek.
// File ini menambah tiga hal yang tidak disediakan mesin:
//   1. balasan AI (event "host") tampil sebagai gelembung teks 2D di atas scene 3D
//   2. status berpikir (event "hostThink") dan komentar yang dibalas
//   3. efek bintang saat gift besar mendarat di host
//
// Memakai Live.on, bukan Kit.on: kit.js hanya meneruskan sebagian event ke Kit.on
// (daftar di kit.js onEvent), sedangkan "host" dan "hostThink" tidak ada di daftar itu.

(function () {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  let bubbleTimer = null;
  let thinkTimer = null;
  let commentTimer = null;

  // Teks dari penonton dan dari AI tidak pernah masuk innerHTML.
  function showBubble(text) {
    const el = $('hostBubble');
    const full = String(text || '').trim();
    if (!full) return;
    el.textContent = full.length > 200 ? `${full.slice(0, 197).trimEnd()}...` : full;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth; // mulai ulang animasi masuk
    el.style.animation = '';
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { el.hidden = true; }, 16000);
  }

  function showComment(text) {
    const el = $('commentBubble');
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
    el.textContent = who ? `Lucille sedang berpikir untuk ${who}...` : 'Lucille sedang berpikir...';
    el.hidden = false;
    clearTimeout(thinkTimer);
    thinkTimer = setTimeout(() => { el.hidden = true; }, 12000);
  }

  // Gelembung harus tetap di atas kanvas 3D yang dibuat kit.js saat start.
  function reattach() {
    for (const id of ['hostBubble', 'commentBubble', 'thinking']) {
      const el = $(id);
      if (el && el.parentElement !== stage) stage.append(el);
    }
  }

  Live.on('ready', reattach);
  Live.on('reload', reattach);

  Live.on('hostThink', (ev) => { reattach(); showThinking(ev?.name); });

  Live.on('host', (ev) => {
    if (!ev || !ev.text) return;
    reattach();
    $('thinking').hidden = true;
    clearTimeout(thinkTimer);
    showBubble(ev.text);
    const who = ev.name ? `${ev.name}: ` : '';
    const what = ev.userText || (ev.gift ? `kirim ${ev.gift}` : '');
    if (what) showComment(`${who}${what}`);

    // Model GLB tidak punya ekspresi wajah, jadi gift besar dibalas gerak kecil
    // dan kilau di atas kepala.
    const host = Kit.scene3d?.npc?.('host');
    if (host && ev.big) {
      Kit.scene3d.P.boost(host, 1.06, 1200);
      const h = Kit.scene3d.P.head(host);
      Kit.fx.emit('star', { x: h.x, y: h.y, count: 16, spread: 44 });
    }
    // Kalau model host punya klip "Talk", gerakkan mulutnya selama balasan tampil.
    // Perkiraan durasi: ~85 ms per karakter, dibatasi 1,2 - 6 detik.
    if (host) {
      const ms = Math.max(1200, Math.min(6000, String(ev.text).length * 85));
      Kit.scene3d.P.talk(host, ms);
    }
  });

  // Komentar dan gift yang masuk tampil sebentar di sisi kanan,
  // sama seperti tema Niszaaa, supaya penonton melihat apa yang dibalas.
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
})();
