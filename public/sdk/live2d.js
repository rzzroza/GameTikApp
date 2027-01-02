// Kit.live2d: dua host Live2D Cubism di satu kanvas 1080 x 1920, tanpa WebGL? Tidak, tetap
// pakai WebGL lewat Pixi, karena Cubism Core hanya menyiapkan geometri dan tekstur.
//
// Antarmuka sama dengan scene 2D/3D sejauh yang dipakai tema ini:
//   Kit.live2d.init({ canvas, theme, settings })   dipanggil kit.js
//   Kit.live2d.configure(settings)                 setelan dari panel
//   Kit.live2d.frame(t, dt)                        dipanggil tiap frame
//   Kit.live2d.talk(who, ms)                       gerakkan mulut host selama balasan
//   Kit.live2d.expression(who, mood)               ganti ekspresi
//
// Dua host: "arian" dan "lucian", masing-masing satu model3.json. Posisi diatur lewat
// theme.json bagian "hosts": [{ id, model, x, y, scale }]. x/y adalah rasio 0..1 pada frame.

(function () {
  const K = window.Kit;
  const W = () => K.W || 1080;
  const H = () => K.H || 1920;

  let app = null;
  let hosts = [];
  let settings = {};
  let ready = false;
  let stageEl = null;
  let fallbackEl = null;      // gambaran diam bila WebGL tidak bisa dipakai
  let glWatch = null;         // pemantau konteks WebGL hilang
  let contextLost = false;    // konteks mati: jangan menggambar lagi sampai halaman dimuat ulang
  let speakEndWatched = false; // pendengar speakEnd sudah terpasang

  // Parameter Live2D yang dipakai untuk hidup: kedip, mulut, kepala, badan
  const EYE = ['ParamEyeLOpen', 'ParamEyeROpen'];
  const MOUTH = 'ParamMouthOpenY';

  // mood -> nilai parameter ekspresi (0..1). Nama mengikuti cdi3 model BITES.
  const MOODS = {
    netral: { ParamMouthForm: 0.2, ParamBrowLY: 0, ParamBrowRY: 0, ParamEyeLSmile: 0, ParamEyeRSmile: 0 },
    senyum: { ParamMouthForm: 0.7, ParamBrowLY: 0.3, ParamBrowRY: 0.3, ParamEyeLSmile: 0.6, ParamEyeRSmile: 0.6 },
    kaget: { ParamMouthForm: -0.2, ParamBrowLY: 0.8, ParamBrowRY: 0.8, ParamEyeLSmile: 0, ParamEyeRSmile: 0 },
    sedih: { ParamMouthForm: -0.8, ParamBrowLY: -0.6, ParamBrowRY: -0.6, ParamEyeLSmile: 0, ParamEyeRSmile: 0 },
    mikir: { ParamMouthForm: -0.3, ParamBrowLY: -0.2, ParamBrowRY: 0.4, ParamEyeLSmile: 0, ParamEyeRSmile: 0 },
  };

  // Kepadatan piksel host: setelan `hostQuality` persen terhadap kanvas 1080 x 1920.
  // 100 = 1x, 112 = bawaan (seluruh anggaran aman 2,6 juta piksel, batas yang sama
  // dengan renderer lain), 200 = 4K. Di atas 112 sengaja dibiarkan: hanya operator
  // yang memintanya sendiri yang menanggung risiko GPU HP kelas menengah.
  function qualityResolution() {
    const pct = Number(settings.hostQuality);
    const pakai = Number.isFinite(pct) && pct > 0 ? pct / 100 : 1.12;
    return Math.max(1, +Math.min(2, pakai).toFixed(2));
  }

  async function init({ canvas, theme, settings: s } = {}) {
    settings = s || {};
    const cfg = (theme && theme.hosts) || [];
    if (!cfg.length) { console.warn('[Kit.live2d] theme.json tidak punya "hosts"'); return; }
    if (!window.PIXI || !window.PIXI.live2d) {
      console.error('[Kit.live2d] Pixi atau cubism4.min.js belum dimuat');
      fallback(cfg);
      return;
    }
    // Ukuran kanvas ditetapkan sebelum Pixi, supaya tidak jatuh ke 300x150 bawaan.
    canvas.width = W();
    canvas.height = H();
    // Kualitas gambar: `resolution` = kepadatan piksel render terhadap ukuran tampil.
    // Kanvas tetap 1080x1920 (bingkai aman TikTok); yang dinaikkan hanya ketajaman host.
    // Bawaan 1.5 (setara FHD saat overlay diskalakan), dan dibatasi anggaran piksel
    // 2,6 juta seperti aturan overlay lain: di atas itu GPU HP kelas menengah kehilangan
    // konteks WebGL. `antialias` tetap mati karena memakan memori paling besar.
    const resolution = qualityResolution();
    app = new window.PIXI.Application({
      view: canvas, width: W(), height: H(),
      backgroundAlpha: 0, antialias: false, resolution,
      // Render manual dari frame() yang sudah dibatasi kit.js. Tanpa ini Pixi memasang
      // ticker-nya sendiri di requestAnimationFrame dan menggambar 60x/detik, sehingga
      // "fps" di scene.json tidak berpengaruh apa pun.
      autoStart: false,
    });
    stageEl = canvas.parentElement;

    for (const host of cfg) {
      try {
        const model = await window.PIXI.live2d.Live2DModel.from(host.model, { autoInteract: false });
        app.stage.addChild(model);
        place(model, host);
        hosts.push({
          id: host.id,
          model,
          core: model.internalModel.coreModel,
          host,
          // Nilai asli dari theme.json, dipakai sebagai dasar pengali di panel.
          base: { height: host.height, x: host.x, y: host.y },
          blinkAt: performance.now() + Math.random() * 3000,
          talkUntil: 0,
          mood: 'netral',
          lookX: 0, lookY: 0,
        });
      } catch (err) {
        console.warn(`[Kit.live2d] gagal memuat ${host.model}`, err && err.message);
      }
    }
    // Samakan tinggi tampil: acuan = isi terkecil di antara semua host.
    for (const h of hosts) {
      const box = contentBox(h.model.internalModel?.coreModel);
      if (box && box.h > 0) fillRef = fillRef ? Math.min(fillRef, box.h) : box.h;
    }
    // Place ulang setelah acuan diketahui, supaya kedua host benar-benar seukuran.
    for (const h of hosts) place(h.model, h.host);
    ready = hosts.length > 0;
    applySettings();
    watchSpeakEnd();
    watchContext();
  }

  // WebGL bisa hilang di tengah live (GPU lemah, HP panas, driver software).
  // Saat itu kanvas jadi kosong tanpa penjelasan. Pantau dan tampilkan pengganti.
  function watchContext() {
    const gl = app && app.renderer && (app.renderer.gl || app.renderer.context?.gl);
    if (!gl) { fallbackFor(cfgFromHosts(), 'WebGL tidak tersedia'); return; }
    glWatch = setInterval(() => {
      if (!gl.isContextLost()) return;
      clearInterval(glWatch);
      glWatch = null;
      // Ticker dan renderer dihentikan: tanpa ini mereka tetap menggambar ke konteks mati
      // dan membakar CPU tanpa hasil. Pixi sendiri yang mencoba memulihkan konteks.
      contextLost = true;
      // Render dihentikan lewat penanda contextLost (frame() melewati renderer.render), tetapi
      // model tidak dibuang: destructor di sini menghapus host saat inisialisasi masih berjalan,
      // dan overlay yang konteksnya pulih tidak pernah tampil lagi.
      fallbackFor(cfgFromHosts(), 'konteks WebGL hilang');
    }, 1000);
  }

  function cfgFromHosts() { return hosts.map((h) => h.host); }

  // Bila WebGL tidak bisa dipakai, host tidak bisa digambar. Daripada menampilkan
  // gambar setengah jadi, tampilkan satu keterangan jelas supaya operator tahu
  // apa yang terjadi dan tidak mengira tema rusak.
  function fallbackFor(cfg, reason) {
    if (fallbackEl || !cfg.length) return;
    console.warn(`[Kit.live2d] ${reason}: host tidak bisa digambar`);
    // Kanvas yang kehilangan konteks menjadi putih dan menutupi latar tema.
    // Sembunyikan supaya latar dan keterangan terlihat.
    const cv = app?.view || document.getElementById('scene');
    if (cv) cv.style.visibility = 'hidden';
    fallbackEl = document.createElement('div');
    fallbackEl.className = 'live2d-fallback';
    fallbackEl.style.cssText = 'position:absolute;inset:0;z-index:2;pointer-events:none;display:flex;'
      + 'align-items:center;justify-content:center;padding:0 80px';
    const box = document.createElement('div');
    box.style.cssText = 'max-width:820px;padding:28px 32px;border-radius:22px;background:rgba(58,36,56,.94);'
      + 'border:5px solid #e05b8a;color:#fbeff4;font:700 30px/1.35 system-ui,sans-serif;text-align:center';
    box.textContent = 'Host tidak bisa digambar karena WebGL tidak tersedia di perangkat ini. '
      + 'Coba buka di Chrome, nyalakan akselerasi perangkat keras, atau pakai perangkat lain. '
      + 'Tema tetap berjalan: balasan AI, suara, dan komentar masih tampil.';
    fallbackEl.append(box);
    stageEl?.append(fallbackEl);
  }

  // Tempatkan model. `height` = tinggi tampil sebagai rasio tinggi kanvas.
  //
  // PENTING: pivot model Live2D ada di tengah kanvas modelnya, bukan di kaki.
  // `anchor` hanya memindahkan titik gambar, tidak mengubah arti x/y. Jadi x/y harus
  // dihitung dari kotak gambar sebenarnya (getBounds) supaya host berdiri tepat di kaki.
  // Kotak isi model: kanvas Live2D 2940x3000 sebagian besar kosong, karakter hanya
  // mengisi sekitar 80% tingginya di tengah. Tanpa ini, host tampak jauh lebih kecil
  // dari `height` yang diminta dan kakinya tidak jatuh di `y`.
  function contentBox(core) {
    if (!core || typeof core.getDrawableCount !== 'function') return null;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, n = 0;
    const count = core.getDrawableCount();
    for (let i = 0; i < count; i++) {
      if (!core.getDrawableDynamicFlagIsVisible(i)) continue;
      const vc = core.getDrawableVertexCount(i);
      if (!vc) continue;
      const vp = core.getDrawableVertices(i);
      if (!vp) continue;
      n++;
      for (let k = 0; k < vc * 2; k += 2) {
        const x = vp[k], y = vp[k + 1];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    return n ? { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY } : null;
  }

  // Tinggi isi tiap model berbeda (Arian 0.80, Lucian 0.88 dari kanvasnya), sehingga
  // dengan height yang sama Lucian tampil lebih besar. Acuan disamakan supaya kedua
  // host terlihat seukuran.
  let fillRef = 0;
  function place(model, host) {
    const im = model.internalModel;
    const nativeH = Math.max(1, im?.height || model.height || 1);
    const box = contentBox(model.internalModel?.coreModel);
    // Tinggi isi sebenarnya, dalam satuan yang sama dengan nativeH.
    // Pakai tinggi isi terkecil sebagai acuan bersama: host yang isinya lebih kecil
    // tidak dikecilkan lagi, host yang lebih besar ikut disamakan.
    const fillH = (fillRef || (box ? box.h : 1)) * nativeH;
    const targetH = (host.height ?? 0.62) * H();
    const scale = targetH / Math.max(1, fillH);
    model.scale.set(scale);
    model.anchor?.set?.(0.5, 1);

    // Pusat horizontal isi karakter (bukan pusat kanvas model).
    const midX = box ? (box.minX + box.maxX) / 2 : 0;
    model.x = (host.x ?? 0.5) * W() - midX * nativeH * scale;

    // Kaki: dasar isi karakter harus jatuh tepat di (host.y * H).
    // PIXI memakai sumbu Y ke bawah, sedangkan vertex Live2D Y ke atas:
    //   layarY(v) = model.y - (v + 0.5) * nativeH * scale
    // Maka untuk layarY(feetY) = wantFoot:
    //   model.y = wantFoot + (feetY + 0.5) * nativeH * scale
    // (tanda +, bukan -, karena kaki berada di BAWAH pusat model)
    const feetY = box ? box.minY : -0.5;
    model.y = (host.y ?? 0.94) * H() + (feetY + 0.5) * nativeH * scale;
  }

  // Ukuran dan posisi host bisa diubah dari panel Setelan tanpa mengedit theme.json.
  // Nilainya PENGALI terhadap nilai tema, jadi tetap masuk akal saat layar berputar:
  //   hostSize 100% = ukuran asli tema, 150% = 1,5x lebih besar
  //   hostX / hostY = geser dalam persen lebar / tinggi kanvas
  function multiplier(key, fallbackPct) {
    const v = Number(settings[key]);
    return Number.isFinite(v) && v > 0 ? v / 100 : fallbackPct / 100;
  }
  function shift(key) {
    const v = Number(settings[key]);
    return Number.isFinite(v) ? v / 100 : 0;
  }

  function applySettings() {
    const sizeMul = multiplier('hostSize', 100);
    const dx = shift('hostX');
    const dy = shift('hostY');
    for (const h of hosts) {
      h.model.visible = settings[`host${h.id[0].toUpperCase()}${h.id.slice(1)}Visible`] !== false;
      const base = h.base || { height: 0.62, x: 0.5, y: 0.94 };
      h.host = {
        ...h.host,
        height: (base.height ?? 0.62) * sizeMul,
        x: (base.x ?? 0.5) + dx,
        y: (base.y ?? 0.94) + dy,
      };
      place(h.model, h.host);
    }
  }

  function setParam(h, id, v) {
    try { h.core.setParameterValueById(id, v); } catch {}
  }

  // Mulut: host bicara selama ms. Dipakai dari event "host" di theme.js.
  // `who` menandai SIAPA yang sedang bicara, karena level audio hanya satu untuk
  // semua host. Tanpa who (atau nama tidak dikenal), semua host berhenti bicara.
  function talk(who, ms = 0) {
    const h = hosts.find((x) => x.id === who);
    for (const x of hosts) {
      x.speaking = x === h;
      x.talkUntil = x === h && ms ? performance.now() + Math.max(400, ms) : 0;
    }
    return Boolean(h);
  }

  // Suara selesai: berhenti menandai pembicara supaya mulut menutup.
  // Didaftarkan dari init(), bukan saat berkas dimuat: live2d.js dimuat SEBELUM kit.js,
  // jadi K.events belum ada kalau didaftarkan di sini.
  function watchSpeakEnd() {
    if (speakEndWatched || !K.on) return;
    speakEndWatched = true;
    K.on('speakEnd', () => { for (const h of hosts) { h.speaking = false; h.talkUntil = 0; } });
  }

  function expression(who, mood) {
    const h = hosts.find((x) => x.id === who) || hosts[0];
    if (!h) return false;
    h.mood = MOODS[mood] ? mood : 'netral';
    return true;
  }

  // Satu frame: kedip, mulut, napas, toleh pelan.
  function frame(t, dt) {
    if (!ready) return;
    const speakLevel = K.audio?.level ? K.audio.level() : 0;
    for (const h of hosts) {
      const time = t / 1000;
      // Mulut mengikuti amplitudo suara yang benar-benar terdengar, dan hanya host
      // yang ditandai sedang bicara yang membukanya. `talkUntil` menjaga mulut tetap
      // bergerak sebagai cadangan untuk TTS perangkat yang tidak lewat Kit.audio.
      const aktif = h.speaking || performance.now() < h.talkUntil;
      const fallbackTalk = aktif && !(speakLevel > 0.02);
      const ownLevel = aktif && speakLevel > 0.02 ? speakLevel : 0;
      const amplitude = ownLevel > 0.02 ? ownLevel : (fallbackTalk ? 0.35 + 0.25 * Math.sin(time * 9) : 0);
      const target = amplitude > 0.02 ? Math.min(1, 0.08 + amplitude * 0.92) : 0;
      // Didekati perlahan, bukan langsung dilompatkan: inilah yang menghilangkan gerak patah.
      h.mouthOpen = h.mouthOpen == null ? 0 : h.mouthOpen;
      h.mouthOpen += (target - h.mouthOpen) * (target > h.mouthOpen ? 0.55 : 0.3);
      if (h.mouthOpen < 0.01) h.mouthOpen = 0;
      setParam(h, MOUTH, h.mouthOpen);

      // kedip: sekali tiap 3-6 detik
      if (t > h.blinkAt) {
        h.blinkStart = t;
        h.blinkAt = t + 3000 + Math.random() * 3000;
      }
      const blinkK = h.blinkStart ? Math.min(1, (t - h.blinkStart) / 130) : 0;
      const eyeOpen = h.blinkStart && blinkK < 1 ? 1 - Math.sin(blinkK * Math.PI) : 1;
      if (blinkK >= 1) h.blinkStart = 0;
      for (const id of EYE) setParam(h, id, eyeOpen);

      // kepala: toleh pelan, lebih hidup saat bicara
      const amp = amplitude > 0.02 ? 4 : 2.2;
      setParam(h, 'ParamAngleX', Math.sin(time * 0.55) * amp);
      setParam(h, 'ParamAngleY', Math.sin(time * 0.42 + 1) * amp * 0.7);
      setParam(h, 'ParamBodyAngleZ', Math.sin(time * 0.5) * 2.2);
      setParam(h, 'ParamBreath', 0.5 + 0.5 * Math.sin(time * 1.6));

      // ekspresi dari mood terakhir
      const m = MOODS[h.mood] || MOODS.netral;
      for (const [id, v] of Object.entries(m)) setParam(h, id, v);

      // wings (kalau model punya) bergerak halus
      setParam(h, 'BatWingIdle', 0.5 + 0.5 * Math.sin(time * 1.2));
    }
    // Digambar di sini, bukan oleh ticker Pixi: dengan begitu batas fps dari kit.js berlaku.
    // Saat konteks WebGL hilang, parameter tetap diperbarui tetapi render dilewati supaya tidak
    // menggambar ke konteks mati. Mulut dan ekspresi tetap konsisten begitu konteks pulih.
    if (!contextLost) {
      try { app.renderer.render(app.stage); } catch (err) { console.warn('[Kit.live2d] gagal menggambar', err && err.message); }
    }
  }

  function reset() {
    for (const h of hosts) { h.mood = 'netral'; h.talkUntil = 0; }
  }

  function destroy() {
    clearInterval(glWatch);
    glWatch = null;
    for (const h of hosts) { try { h.model.destroy(); } catch {} }
    hosts = [];
    try { app?.destroy?.(false); } catch {}
    app = null;
    fallbackEl?.remove();
    fallbackEl = null;
    ready = false;
  }

  // kit.js memanggil beberapa metode scene yang tidak berlaku untuk dua host tetap.
  // Versi kosong di bawah menjaga alur bersama tetap jalan tanpa cabang khusus.
  const noop = () => {};
  const noPeople = () => [];

  K.live2d = {
    init,
    configure: (s) => {
      settings = s || {};
      applySettings();
      // Kualitas host bisa diubah dari panel tanpa memuat ulang overlay.
      // Kanvas logis tetap W x H; hanya kepadatan pikselnya yang berubah.
      const want = qualityResolution();
      if (app && Math.abs((app.renderer?.resolution || 1) - want) > 0.01) {
        try {
          // PIXI v7: `resolution` hanya menyimpan angka; ukuran kanvas baru berubah
          // lewat resize(), dan resize() memakai resolution yang baru diset.
          app.renderer.resolution = want;
          app.renderer.resize(W(), H());
          for (const h of hosts) place(h.model, h.host);
        } catch (err) { console.warn('[Kit.live2d] gagal mengubah kualitas gambar', err && err.message); }
      }
    },
    frame, talk, expression, reset, destroy,
    // penonton tidak digambar di tema ini: dua host tetap saja
    ensure: noop, leave: noop, seatTop: noop, person: () => null,
    people: noPeople, extras: noPeople, npc: (id) => hosts.find((h) => h.id === id) || null,
    P: { head: () => ({ x: 0, y: 0, h: 0 }) },
    point: () => null,
    get ready() { return ready; },
    get hosts() { const o = {}; for (const h of hosts) o[h.id] = h; return o; },
    /** Kepadatan piksel yang sedang dipakai; dibaca panel untuk menampilkan kualitas host. */
    get resolution() { return app?.renderer?.resolution || 1; },
  };
})();
