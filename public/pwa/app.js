// Aplikasi Open Stream: satu skrip untuk Beranda, Game, Live, Server, Setelan, Bantuan, dan Privasi.
// Panel (/panel) adalah halaman theme sendiri. Back Android kembali ke halaman sebelumnya atau Beranda.
(function () {
  const $ = (id) => document.getElementById(id);
  const TOKEN_KEY = 'os_control_token';
  const FIRST_RUN_KEY = 'os_first_run_done';
  const page = (location.pathname.replace(/\/+$/, '') || '/home').slice(1) || 'home';

  const readToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
  const writeToken = (t) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch {} };
  const qs = new URLSearchParams(location.search);
  if (qs.get('token')) {
    writeToken(qs.get('token'));
    qs.delete('token');
    history.replaceState(null, '', location.pathname + (qs.toString() ? `?${qs}` : ''));
  }
  const token = () => readToken();
  const setText = (id, text) => { const el = $(id); if (el) el.textContent = text; };
  const setHref = (id, href) => { const el = $(id); if (el) el.href = href; };

  async function api(path, opts = {}) {
    const headers = {
      Accept: 'application/json',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token() ? { 'x-control-token': token() } : {}),
      ...(opts.headers || {}),
    };
    const res = await fetch(path, { credentials: 'same-origin', ...opts, headers });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) throw new Error((data && data.error) || text || `HTTP ${res.status}`);
    return data;
  }
  const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) });

  const ROUTES = [
    ['/home', 'Beranda', '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>'],
    ['/games', 'Game', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9v6M4 12h6M15 11h2M18 11h.01M15 14h.01M18 14h.01"/>'],
    ['/panel', 'Panel', '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M8 13h4M8 16h6"/>'],
    ['/live', 'Live', '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="M15 10l6-3v10l-6-3z"/>'],
    ['/server', 'Server', '<rect x="4" y="4" width="16" height="6" rx="1"/><rect x="4" y="14" width="16" height="6" rx="1"/><path d="M7 7h.01M7 17h.01"/>'],
    ['/settings', 'Setelan', '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'],
  ];

  function mountNav(panelAda = true) {
    if (document.getElementById('appNav')) return;
    const nav = document.createElement('nav');
    nav.id = 'appNav';
    nav.className = 'app-nav';
    nav.setAttribute('aria-label', 'Navigasi utama');
    const inner = document.createElement('div');
    inner.className = 'app-nav-inner';
    for (const [href, label, path] of ROUTES) {
      // Tema tanpa host.html tidak punya panel sendiri: server mengalihkan /panel ke /games,
      // jadi tab Panel hanya menampilkan halaman Game dua kali.
      if (href === '/panel' && !panelAda) continue;
      const a = document.createElement('a');
      a.href = href;
      if (href === `/${page}`) a.setAttribute('aria-current', 'page');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.7');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = path;
      const span = document.createElement('span');
      span.textContent = label;
      a.append(svg, span);
      inner.append(a);
    }
    nav.append(inner);
    document.body.append(nav);
  }

  function mountFirstRun(serverDone = false) {
    if (page !== 'home') return;
    let done = Boolean(serverDone);
    try { done = done || localStorage.getItem(FIRST_RUN_KEY) === '1'; } catch {}
    const card = $('firstRun');
    if (!card) return;
    card.hidden = done;
    if (done) return;
    const dismiss = $('firstRunDone');
    if (dismiss) dismiss.addEventListener('click', async () => {
      try { localStorage.setItem(FIRST_RUN_KEY, '1'); } catch {}
      card.hidden = true;
      try { await post('/api/onboarding', { done: true }); } catch {}
    });
  }

  function mountBackHandling() {
    const cap = window.Capacitor;
    let native = false;
    try { native = Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()); } catch {}
    const isHome = () => (location.pathname.replace(/\/+$/, '') || '/home') === '/home';
    const back = () => {
      if (isHome()) return false;
      let sameOriginRef = false;
      try { sameOriginRef = Boolean(document.referrer) && new URL(document.referrer).origin === location.origin; } catch {}
      if (history.length > 1 && sameOriginRef) history.back();
      else location.replace('/home');
      return true;
    };
    window.openStreamBack = back;
    window.addEventListener('os-back', (e) => { if (back()) e.preventDefault?.(); });
    if (!native) return;
    if (cap && typeof cap.addListener === 'function') {
      try { cap.addListener('App', 'backButton', () => { back(); }); } catch {}
    }
    try {
      // Jembatan native menangkap tombol back perangkat lalu bertanya ke halaman apakah sudah ditangani.
      if (window.LiveApp && typeof window.LiveApp.bindBack === 'function') window.LiveApp.bindBack();
    } catch {}
  }

  // ---------- Halaman ----------
  async function initHome() {
    const quick = $('quickActions');
    if (quick && !quick.childElementCount) {
      const a = document.createElement('a'); a.className = 'btn primary'; a.href = '/live'; a.textContent = 'Buka halaman Live';
      const b = document.createElement('a'); b.className = 'btn'; b.href = '/games'; b.textContent = 'Pilih game';
      const c = document.createElement('a'); c.className = 'btn'; c.href = '/panel'; c.textContent = 'Panel host';
      c.id = 'quickPanel';
      quick.append(a, b, c);
    }
    try {
      const [health, diag, themes] = await Promise.all([
        api('/api/health'),
        api('/api/diagnostics').catch(() => null),
        api('/api/themes').catch(() => null),
      ]);
      const active = (themes?.themes || []).find((t) => t.active);
      const labels = { idle: 'Belum tersambung ke live', connecting: 'Menyambung ke live', reconnecting: 'Menyambung ulang', connected: 'Tersambung ke live', error: 'Koneksi live bermasalah' };
      // Teks status berganti dengan memudar, bukan melompat.
      const hero = $('homeStatus');
      if (hero && hero.textContent !== (labels[health.live] || health.live || 'Belum tersambung ke live')) {
        hero.classList.remove('flip');
        void hero.offsetWidth;
        hero.classList.add('flip');
      }
      setText('homeStatus', labels[health.live] || health.live || 'Belum tersambung ke live');
      setText('homeTheme', active ? active.name : health.theme);
      setText('homeVersion', `Open Stream ${health.version}`);
      setText('homeUptime', diag ? formatDuration(diag.uptimeSec || 0) : '-');
      if (health.features && health.features.panel === false) $('quickPanel')?.remove();
      const dot = $('homeDot');
      if (dot) dot.className = 'dot ' + (health.live || 'idle');
      mountFirstRun(Boolean(diag?.onboardingDone));
      if (diag) {
        const list = $('homeChecks');
        if (list) {
          list.replaceChildren();
          const rows = [
            ['Server', 'Berjalan', 'badge-ok'],
            ['Data di perangkat', diag.dataWritable ? 'Tersimpan' : 'Tidak bisa ditulis', diag.dataWritable ? 'badge-ok' : 'badge-err'],
            ['Token kontrol', diag.controlTokenSet ? 'Aktif' : 'Belum ada', diag.controlTokenSet ? 'badge-ok' : 'badge-warn'],
            ['Jaringan', diag.lan ? 'Kontrol satu jaringan aktif' : 'Hanya perangkat ini', 'muted'],
            ['Kontrol luar', diag.tunnel ? 'Tunnel aktif' : 'Nonaktif', 'muted'],
            ['Versi', `v${diag.version} · Node ${diag.node}`, 'muted'],
          ];
          for (const [k, v, cls] of rows) {
            const row = document.createElement('div'); row.className = 'list-item';
            const a = document.createElement('span'); a.textContent = k;
            const b = document.createElement('span'); b.textContent = v; b.className = cls;
            row.append(a, b); list.append(row);
          }
        }
        const details = $('diagDetails');
        const verdict = $('sysVerdict');
        // Ringkasan terlipat: hijau kalau semua baris baik, kuning kalau ada yang perlu diperiksa.
        // `warnings` dari server sebelumnya tidak dibaca sama sekali, jadi Beranda bisa
        // menulis "Semua normal" padahal data rusak atau folder tidak bisa ditulis.
        const bermasalah = !diag.dataWritable || !diag.controlTokenSet || (diag.warnings || []).length > 0;
        if (verdict) {
          verdict.textContent = bermasalah ? 'Perlu diperiksa' : 'Semua normal';
          verdict.dataset.tone = bermasalah ? 'warn' : 'ok';
        }
        if (details) {
          details.hidden = false;
          details.querySelector('pre').textContent = JSON.stringify(diag, null, 2);
        }
      }
    } catch (err) {
      setText('homeStatus', `Server belum siap: ${err.message || err}`);
    }
  }

  function formatDuration(sec) {
    if (sec < 60) return `${sec} detik`;
    const m = Math.floor(sec / 60), s = sec % 60;
    if (m < 60) return `${m} menit ${s} detik`;
    return `${Math.floor(m / 60)} jam ${m % 60} menit`;
  }

  async function initGames() {
    const grid = $('grid');
    if (!grid) return;
    const say = (t) => setText('status', t);
    const card = (theme) => {
      const el = document.createElement('article');
      el.className = 'game-card' + (theme.active ? ' active' : '');
      // Pita pratinjau: memberi tiap game wajahnya sendiri tanpa memuat gambar.
      // Warnanya datang dari theme.json lewat /api/themes, bukan karangan klien.
      const skin = document.createElement('div');
      skin.className = 'game-skin';
      if (theme.accent) {
        // Hanya hex yang diterima server, tapi tetap diuji lagi di sini: nilai ini
        // masuk ke style, dan satu salah tulis berarti teks sembarang jadi CSS.
        if (/^#[0-9a-fA-F]{3,8}$/.test(theme.accent)) {
          skin.style.setProperty('--skin', theme.accent);
          // Satu warna tema mengendalikan pita dan garis tepi kartu. Memakai coral
          // untuk garis tepi sementara pitanya pink berarti dua identitas berbeda
          // dalam satu kartu.
          el.style.setProperty('--skin', theme.accent);
        } else skin.classList.add('fallback');
      } else {
        skin.classList.add('fallback');
      }
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = theme.active ? 'Sedang dipakai' : 'Siap dipakai';
      const h = document.createElement('h2');
      h.textContent = theme.name || theme.id;
      const desc = document.createElement('p');
      desc.textContent = theme.description || 'Game TikTok LIVE tanpa deskripsi.';
      const actions = document.createElement('div');
      actions.className = 'actions';
      // Game yang sudah dipakai tidak butuh tombol "Sudah aktif": badge di atas sudah bilang.
      // Tombol mati hanya menambah satu kontrol yang tidak bisa ditekan.
      if (!theme.active) {
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'btn primary';
        pick.textContent = 'Pakai untuk live';
        pick.addEventListener('click', async () => {
          pick.disabled = true;
          say(`Mengaktifkan ${theme.name}…`);
          try {
            await post('/api/theme', { id: theme.id });
            say(`${theme.name} sekarang dipakai untuk live.`);
            await load();
          } catch (err) {
            say(`Gagal mengganti game: ${err.message || err}`);
            pick.disabled = false;
          }
        });
        actions.append(pick);
      }
      if (theme.active) {
        const open = document.createElement('a');
        open.className = 'btn';
        open.href = '/overlay';
        open.target = '_blank';
        open.rel = 'noopener';
        open.textContent = 'Lihat overlay';
        actions.append(open);
      }
      el.append(skin, badge, h, desc, actions);
      return el;
    };
    async function load() {
      try {
        const data = await api('/api/themes');
        grid.replaceChildren(...(data.themes || []).map(card));
        if (!data.themes?.length) {
          const p = document.createElement('p'); p.className = 'loading'; p.textContent = 'Belum ada game aktif.'; grid.append(p);
        }
      } catch (err) { say(`Gagal memuat daftar game: ${err.message || err}`); }
    }
    load();
  }

  function openControlWs(onMessage) {
    let ws, retryMs = 1000;
    const connect = () => {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      ws.onopen = () => { retryMs = 1000; ws.send(JSON.stringify({ type: 'hello', role: 'control', token: token() })); };
      ws.onmessage = (m) => { let msg; try { msg = JSON.parse(m.data); } catch { return; } onMessage(msg, send); };
      ws.onclose = () => { setTimeout(connect, retryMs); retryMs = Math.min(15000, retryMs * 2); };
    };
    const send = (msg) => { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); };
    connect();
    return send;
  }

  function initLive() {
    const form = $('liveForm');
    if (!form) return;
    const labels = { idle: 'Belum tersambung', connecting: 'Menyambung…', reconnecting: 'Menyambung ulang…', connected: 'Tersambung' };
    const renderStatus = (live) => {
      let text = labels[live?.state] || live?.state || 'Belum tersambung';
      if (live?.message) text += ` · ${live.message}`;
      setText('liveStatus', text);
      const dot = $('liveDot');
      if (dot) dot.className = 'dot ' + (live?.state || 'idle');
    };
    let send = null;
    send = openControlWs((msg, s) => {
      send = s;
      if (msg.type === 'init') {
        if (msg.config?.tiktokUsername) $('liveUsername').value = msg.config.tiktokUsername;
        renderStatus(msg.state?.live);
      } else if (msg.type === 'state') renderStatus(msg.live);
      else if (msg.type === 'error') setText('liveMessage', msg.message);
    });
    api('/api/health').then((h) => renderStatus({ state: h.live })).catch(() => {});
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const username = $('liveUsername').value.trim().replace(/^@/, '');
      if (!username) { $('liveUsername').focus(); setText('liveMessage', 'Isi username TikTok terlebih dahulu.'); return; }
      send({ type: 'connect', username, provider: 'connector' });
      setText('liveMessage', `Menyambung ke @${username}…`);
    });
    const disconnect = $('liveDisconnect');
    if (disconnect) disconnect.addEventListener('click', () => {
      send({ type: 'disconnect' });
      setText('liveMessage', 'Koneksi TikTok diputus.');
    });
  }

  // API key kosong adalah keadaan konfigurasi, bukan galat koneksi.
  const AI_NO_KEY = 'API key belum diisi';
  const aiStatusText = (status) => {
    if (!status) return 'Status AI belum diketahui';
    if (!status.enabled) return 'AI mati untuk game ini';
    if (!status.ready || status.lastError === AI_NO_KEY) return `AI aktif, ${AI_NO_KEY}`;
    if (status.lastError) return `AI galat: ${status.lastError}`;
    return status.lastSource === 'ai' ? 'AI terhubung dan menjawab' : 'AI siap, belum ada balasan';
  };
  const aiStatusState = (status) => {
    if (!status) return 'idle';
    if (status.lastError && status.lastError !== AI_NO_KEY) return 'error';
    return status.ready ? 'ok' : 'idle';
  };

  function initSettings() {
    const bridge = window.LiveApp;
    if (bridge && typeof bridge.getInfo === 'function') {
      try {
        const info = JSON.parse(bridge.getInfo());
        setText('appVersionInfo', `Open Stream ${info.versionName || '-'} · build ${info.versionCode ?? '-'} · ${info.abi || 'universal'}`);
        const batt = $('batteryBtn');
        if (batt) {
          batt.hidden = false;
          let optimized = false;
          try { if (typeof bridge.isBatteryOptimized === 'function') optimized = Boolean(bridge.isBatteryOptimized()); } catch {}
          const status = $('batteryStatus');
          if (status) {
            status.hidden = false;
            status.textContent = optimized
              ? 'Izin baterai belum aktif. Pengaturan baterai Android dapat menghentikan server saat layar mati. Tekan Izin baterai lalu pilih Tidak dibatasi.'
              : 'Izin baterai sudah aktif. Server tetap berjalan saat layar mati.';
          }
          if (optimized) batt.classList.add('primary');
          batt.addEventListener('click', () => { try { bridge.openBatterySettings(); } catch {} });
        }
      } catch {}
    } else {
      setText('appVersionInfo', 'Dibuka di browser. Aplikasi Android tersedia dari halaman rilis GitHub.');
    }
    const form = $('settingsForm');
    const fields = $('settingsFields');
    if (!form || !fields) return;
    let send = null;
    let definitions = [];
    let values = {};
    // Status terakhir disimpan supaya baris status tidak kosong lagi setelah render() membangun ulang DOM.
    let aiStatus = null;
    let aiTestTimer = null;
    const paintAiStatus = () => {
      const line = document.getElementById('aiStatusLine');
      if (!line) return;
      line.textContent = aiStatusText(aiStatus);
      line.dataset.state = aiStatusState(aiStatus);
      clearTimeout(aiTestTimer);
      const test = line.previousElementSibling;
      if (test) test.disabled = false;
    };
    const rangeUnit = (def) => def.unit || (['voiceVolume', 'musicVolume', 'sfxVolume'].includes(def.id) ? '%' : ['hostCommentEvery'].includes(def.id) ? ' detik' : '');
    const renderOutputs = () => {
      for (const def of definitions) {
        if (def.type !== 'range') continue;
        const out = document.querySelector(`output[data-out="${def.id}"]`);
        if (out) out.textContent = `${values[def.id] ?? def.default}${rangeUnit(def)}`;
      }
    };
    const groupOf = (def) => {
      const id = def.id;
      if (id.startsWith('ai')) return 'Otak AI';
      if (/^(voice|gameHostVoice|commentHostVoice|hostComment|hostAntiCollision|gameVoice)/.test(id)) return 'Suara host';
      // Dua setelan volume ini bukan tentang host, tapi tetap soal suara. Sebelumnya
      // keduanya masuk "Tampilan dan overlay", yang membuat nama grupnya menyesatkan.
      if (/Volume$/.test(id)) return 'Suara game';
      return 'Tampilan dan overlay';
    };
    let savedTimer = null;
    const saySaved = () => {
      setText('settingsMessage', 'Tersimpan.');
      clearTimeout(savedTimer);
      savedTimer = setTimeout(() => setText('settingsMessage', ''), 1800);
    };
    const control = (def) => {
      const id = `set_${def.id}`;
      if (def.type === 'toggle') {
        const label = document.createElement('label'); label.className = 'check';
        const input = document.createElement('input'); input.type = 'checkbox'; input.id = id; input.checked = Boolean(values[def.id]);
        input.addEventListener('change', () => { values[def.id] = input.checked; send({ type: 'saveSettings', values: { [def.id]: input.checked } }); saySaved(); });
        const span = document.createElement('span'); span.textContent = def.label || def.id;
        label.append(input, span);
        return label;
      }
      const wrap = document.createElement('div'); wrap.className = 'field';
      const label = document.createElement('label'); label.htmlFor = id; label.textContent = def.label || def.id;
      if (def.type === 'select') {
        const select = document.createElement('select'); select.id = id;
        for (const opt of def.options || []) {
          const o = document.createElement('option'); o.value = opt.value; o.textContent = opt.label || opt.value; select.append(o);
        }
        select.value = values[def.id] ?? def.default;
        select.addEventListener('change', () => { values[def.id] = select.value; send({ type: 'saveSettings', values: { [def.id]: select.value } }); saySaved(); });
        wrap.append(label, select);
        return wrap;
      }
      if (def.type === 'range') {
        const input = document.createElement('input'); input.type = 'range'; input.id = id; input.min = String(def.min ?? 0); input.max = String(def.max ?? 100); input.step = String(def.step || 5);
        input.value = String(values[def.id] ?? def.default);
        const out = document.createElement('output'); out.dataset.out = def.id; out.htmlFor = id;
        let timer;
        input.addEventListener('input', () => {
          values[def.id] = Number(input.value); renderOutputs();
          clearTimeout(timer); timer = setTimeout(() => { send({ type: 'saveSettings', values: { [def.id]: Number(input.value) } }); saySaved(); }, 150);
        });
        wrap.append(label, input, out);
        return wrap;
      }
      if (def.type === 'text') {
        const input = document.createElement('input');
        input.id = id;
        input.type = def.secret ? 'password' : 'text';
        input.autocomplete = def.secret ? 'new-password' : 'off';
        if (def.secret) {
          const set = values[def.id] === '********';
          input.value = '';
          input.placeholder = set ? 'Sudah tersimpan (isi jika ingin mengganti)' : 'Belum diisi';
          input.addEventListener('change', () => {
            const next = input.value.trim();
            if (!next) return;
            values[def.id] = '********';
            input.value = '';
            input.placeholder = 'Sudah tersimpan (isi jika ingin mengganti)';
            send({ type: 'saveSettings', values: { [def.id]: next } });
            saySaved();
          });
        } else {
          input.value = String(values[def.id] ?? def.default ?? '');
          input.addEventListener('change', () => {
            values[def.id] = input.value.trim();
            send({ type: 'saveSettings', values: { [def.id]: values[def.id] } });
            saySaved();
          });
        }
        wrap.append(label, input);
        if (def.id === 'aiBaseUrl') {
          const test = document.createElement('button');
          test.type = 'button'; test.className = 'btn'; test.textContent = 'Tes AI';
          const line = document.createElement('p'); line.id = 'aiStatusLine'; line.className = 'note'; line.setAttribute('role', 'status');
          line.textContent = 'Status AI belum diketahui';
          test.addEventListener('click', () => {
            test.disabled = true;
            send({ type: 'aiTest' });
            // Aktif lagi begitu balasan status pertama datang; timer ini hanya jaring terakhir.
            clearTimeout(aiTestTimer);
            aiTestTimer = setTimeout(() => { test.disabled = false; }, 6000);
          });
          wrap.append(test, line);
        }
        return wrap;
      }
      return null;
    };
    // Menyalin nilai terbaru ke kontrol yang sudah terpasang, tanpa membangun ulang DOM.
    // Dipakai saat server mengirim nilai baru: pengguna bisa sedang menyeret slider,
    // dan mengganti elemennya di tengah seret membuat seretan terputus.
    const syncValues = () => {
      for (const def of definitions) {
        const el = document.getElementById(`set_${def.id}`);
        if (!el) continue;
        if (def.type === 'toggle') {
          el.checked = Boolean(values[def.id]);
        } else if (def.type === 'range') {
          // Jangan sentuh elemen yang sedang diseret: nilainya sedang dipegang pengguna.
          if (el.matches(':active')) continue;
          el.value = String(values[def.id] ?? def.default);
        } else if (def.type === 'select') {
          el.value = values[def.id] ?? def.default;
        } else if (!def.secret) {
          if (el === document.activeElement) continue;
          el.value = String(values[def.id] ?? def.default ?? '');
        }
        // Field rahasia sengaja dilewati: server hanya mengirim '********',
        // dan menimpanya akan menghapus ketikan yang belum disimpan.
      }
      renderOutputs();
    };
    const render = (paksa) => {
      // Bangun ulang hanya saat definisi berubah (pertama kali, atau ada setelan baru).
      // Sebelumnya setiap pesan `settings` membangun ulang seluruh daftar: grup yang
      // baru dibuka menutup sendiri dan slider diganti di tengah seret.
      if (!paksa && fields.childElementCount) { syncValues(); return; }
      fields.replaceChildren();
      const groups = new Map();
      for (const def of definitions) {
        const name = groupOf(def);
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(def);
      }
      // Urutan baku: dua grup suara berdampingan, bukan terpisah oleh tampilan.
      const urutan = ['Otak AI', 'Suara host', 'Suara game', 'Tampilan dan overlay'];
      const tersusun = [...groups].sort((a, b) => {
        const ia = urutan.indexOf(a[0]);
        const ib = urutan.indexOf(b[0]);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      for (const [name, defs] of tersusun) {
        // Grup dilipat: 17 setelan terbuka sekaligus jadi beberapa layar gulir dan
        // tidak ada cara cepat menemukan satu kontrol. Ringkasannya menyebut isinya.
        const fold = document.createElement('details');
        fold.className = 'setting-group';
        const summary = document.createElement('summary');
        const title = document.createElement('span');
        title.textContent = name;
        const count = document.createElement('span');
        count.className = 'count';
        count.textContent = `${defs.length} setelan`;
        const chev = document.createElement('span');
        chev.className = 'chev';
        chev.setAttribute('aria-hidden', 'true');
        chev.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
        summary.append(title, count, chev);

        const grid = document.createElement('div'); grid.className = 'setting-grid';
        for (const def of defs) {
          const el = control(def);
          if (el) grid.append(el);
        }
        if (!grid.childElementCount) continue;
        // Grup pertama terbuka: kalau semuanya tertutup, halaman terlihat kosong
        // dan orang harus menebak mana yang harus dibuka dulu.
        if (!fields.childElementCount) fold.open = true;
        fold.append(summary, grid);
        fields.append(fold);
      }
      renderOutputs();
    };
    send = openControlWs((msg, s) => {
      send = s;
      if (msg.type === 'init') {
        // Tema bisa berganti di tengah sesi lewat halaman Game, jadi `init` selalu
        // membangun ulang. Pesan `settings` cukup menyalin nilai ke kontrol yang ada.
        const baru = JSON.stringify(msg.theme?.settings || []);
        const berubah = baru !== JSON.stringify(definitions);
        definitions = msg.theme?.settings || [];
        values = msg.settings || {};
        aiStatus = msg.ai || aiStatus;
        render(berubah || !fields.childElementCount);
        paintAiStatus();
      } else if (msg.type === 'settings') {
        values = msg.values || values;
        render();
      } else if (msg.type === 'aiStatus') {
        aiStatus = msg.status;
        paintAiStatus();
      }
    });
    const clear = $('clearLocal');
    if (clear) clear.addEventListener('click', () => {
      if (!window.confirm('Hapus data lokal di perangkat ini? Data game di server tidak ikut terhapus.')) return;
      try { localStorage.removeItem(FIRST_RUN_KEY); localStorage.removeItem(TOKEN_KEY); localStorage.removeItem('liveHostToken'); } catch {}
      setText('settingsMessage', 'Data lokal perangkat dibersihkan.');
    });
  }

  function initServer() {
    const status = (text) => setText('remoteError', text || '');
    async function refresh() {
      try { render(await api('/api/remote')); } catch (err) { status(err.message || String(err)); }
    }
    // Kalau clipboard ditolak (butuh HTTPS atau izin), prompt adalah jalur cadangan.
    // Tombol tetap menyebut "Salin" tanpa penjelasan, jadi pengguna tidak tahu apa
    // yang terjadi sesudahnya. Beri tahu, dan kembalikan label setelah beberapa detik.
    const copyText = async (text, btn) => {
      const label = btn.textContent;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = 'Tersalin';
      } catch {
        btn.textContent = 'Salin manual';
        window.prompt('Salin alamat berikut:', text);
      }
      setTimeout(() => { btn.textContent = label; }, 1800);
    };
    function render(info) {
      const lanStateEl = $('lanState');
      if (lanStateEl) {
        const on = Boolean(info.lan?.enabled);
        lanStateEl.querySelector('.state-dot').dataset.state = on ? 'on' : 'off';
        lanStateEl.querySelector('.state-text').textContent = on ? 'Aktif' : 'Nonaktif';
      }
      const lanList = $('lanUrls');
      if (lanList) {
        lanList.replaceChildren();
        if (!info.lan?.enabled) {
          const p = document.createElement('p'); p.className = 'note'; p.textContent = 'Aktifkan kontrol satu jaringan untuk membuka Open Stream dari HP atau laptop lain di Wi-Fi yang sama.'; lanList.append(p);
        } else if (!info.lan?.urls?.length) {
          const p = document.createElement('p'); p.className = 'note'; p.textContent = 'Alamat jaringan tidak ditemukan. Periksa koneksi Wi-Fi.'; lanList.append(p);
        } else {
          for (const u of info.lan.urls) {
            const url = `${u}?token=${encodeURIComponent(info.token || '')}`;
            const row = document.createElement('div'); row.className = 'list-item';
            const a = document.createElement('span'); a.textContent = url; a.style.overflowWrap = 'anywhere';
            const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'btn small'; copy.textContent = 'Salin';
            copy.addEventListener('click', () => copyText(url, copy));
            row.append(a, copy); lanList.append(row);
          }
        }
      }
      const t = info.tunnel || {};
      const tunnelStateEl = $('tunnelState');
      if (tunnelStateEl) {
        const state = t.running ? 'on' : t.starting ? 'wait' : 'off';
        tunnelStateEl.querySelector('.state-dot').dataset.state = state;
        tunnelStateEl.querySelector('.state-text').textContent = t.running ? 'Aktif' : t.starting ? 'Menyambung…' : 'Nonaktif';
      }
      const out = $('tunnelUrl');
      const tunnelLink = t.running && t.url ? `${t.url}/?token=${encodeURIComponent(info.token || '')}` : '';
      if (out) {
        out.hidden = !t.running;
        if (tunnelLink) out.value = tunnelLink;
      }
      const tunnelCopy = $('tunnelCopy');
      if (tunnelCopy) {
        tunnelCopy.hidden = !tunnelLink;
        tunnelCopy.onclick = tunnelLink ? () => copyText(tunnelLink, tunnelCopy) : null;
      }
      setText('tunnelError', t.error ? `Tunnel: ${t.error}` : '');
      const tunnelBtn = $('tunnelToggle');
      if (tunnelBtn) { tunnelBtn.textContent = t.running ? 'Hentikan tunnel' : 'Mulai tunnel'; tunnelBtn.disabled = Boolean(t.starting); }
      const tokenBox = $('tokenBox');
      if (tokenBox) tokenBox.value = info.token || '';
      const lock = $('tokenLock');
      if (lock) lock.hidden = !info.tokenLocked;
      const lanBtn = $('lanToggle');
      if (lanBtn) lanBtn.textContent = info.lan?.enabled ? 'Matikan kontrol jaringan' : 'Aktifkan kontrol jaringan';
      const portInfo = $('serverPortInfo');
      const portVerdict = $('portVerdict');
      if (portVerdict) portVerdict.textContent = `port ${info.port}`;
      if (portInfo) portInfo.textContent = info.remote
        ? `Terhubung dari perangkat lain ke server port ${info.port}. Pengaturan jaringan, tunnel, token, dan port hanya dapat diubah dari perangkat utama.`
        : `Server berjalan di port ${info.port}. Ubah port hanya bila bentrok, karena menggantinya memutus koneksi sampai server dibuka ulang.`;
      for (const id of ['lanToggle', 'tunnelToggle', 'tokenRegen', 'portForm']) {
        const el = $(id);
        if (el) el.hidden = Boolean(info.remote);
      }
      // Token dari konfigurasi server tidak bisa diganti: API menolaknya dengan 409.
      // Tombol yang tetap tampil menjanjikan aksi yang pasti gagal, dan bertentangan
      // dengan teks tepat di bawahnya yang menyebut token tidak dapat diubah di sini.
      if (info.tokenLocked) {
        const regen = $('tokenRegen');
        if (regen) regen.hidden = true;
      }
      const portInput = $('portInput');
      if (portInput && document.activeElement !== portInput) portInput.value = String(info.port || '');
    }
    refresh();
    const portForm = $('portForm');
    if (portForm) portForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const port = Number($('portInput')?.value);
      if (!Number.isInteger(port) || port < 1024 || port > 65535) {
        setText('portMessage', 'Port harus 1024 sampai 65535.');
        return;
      }
      try {
        const res = await post('/api/server/port', { port });
        setText('portMessage', res.restart
          ? `Port disimpan (${res.port}). Tutup lalu buka ulang aplikasi atau server agar port baru dipakai.`
          : `Port ${res.port} sudah dipakai server ini.`);
      } catch (err) { setText('portMessage', err.message || String(err)); }
    });
    const lanBtn = $('lanToggle');
    if (lanBtn) lanBtn.addEventListener('click', async () => {
      status('');
      try {
        const info = await api('/api/remote');
        const next = await post('/api/remote/lan', { enabled: !info.lan?.enabled });
        if (next.lan?.enabled && !next.lanSupported) status('Server perlu dijalankan ulang dengan host 0.0.0.0 agar jaringan bisa terhubung.');
        render(next);
      } catch (err) { status(err.message || String(err)); }
    });
    const tunnelBtn = $('tunnelToggle');
    if (tunnelBtn) tunnelBtn.addEventListener('click', async () => {
      status('');
      try {
        const info = await api('/api/remote');
        const action = info.tunnel?.running ? 'stop' : 'start';
        tunnelBtn.disabled = true;
        tunnelBtn.textContent = action === 'start' ? 'Menyambung…' : 'Menghentikan…';
        render(await post('/api/remote/tunnel', { action }));
      } catch (err) {
        status(err.message || String(err));
        tunnelBtn.disabled = false;
        refresh();
      }
    });
    const regen = $('tokenRegen');
    if (regen) regen.addEventListener('click', async () => {
      if (!window.confirm('Buat token baru? Perangkat lain harus memakai token baru.')) return;
      try { render(await post('/api/remote/token')); } catch (err) { status(err.message || String(err)); }
    });
    const copyToken = $('tokenCopy');
    if (copyToken) copyToken.addEventListener('click', () => copyText($('tokenBox')?.value || '', copyToken));
    const diagBtn = $('diagLoad');
    if (diagBtn) diagBtn.addEventListener('click', async () => {
      try {
        const d = await api('/api/diagnostics');
        const pre = $('diagOut');
        if (pre) { pre.hidden = false; pre.textContent = JSON.stringify(d, null, 2); }
      } catch (err) { status(err.message || String(err)); }
    });
  }

  function startNativeServer() {
    const bridge = window.LiveApp;
    if (!bridge) return;
    const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    try {
      if (local && typeof bridge.startServerService === 'function') bridge.startServerService();
      if (!local && typeof bridge.stopServerService === 'function') bridge.stopServerService();
    } catch {}
  }

  function initPanelFrame() {
    const frame = $('panelFrame');
    if (!frame) return;
    frame.addEventListener('load', () => {
      try { frame.contentWindow.postMessage({ type: 'os-panel-request-height' }, location.origin); } catch {}
    });
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'os-panel-height') return;
      const h = Number(e.data.height);
      if (Number.isFinite(h) && h > 240) frame.style.height = `${Math.ceil(h)}px`;
    });
  }

  function init() {
    document.body.classList.add('app');
    // Halaman aplikasi butuh status bar dan navigasi kembali; overlay yang menyembunyikannya.
    document.body.classList.remove('os-fullscreen');
    try { window.LiveApp?.setImmersive?.(false); } catch {}
    initPanelFrame();
    // Navigasi butuh tahu apakah tema aktif punya panel host sendiri. Health murah dan
    // sudah dipanggil halaman lain, jadi tab Panel disembunyikan setelah jawabannya datang.
    mountNav();
    api('/api/health')
      .then((h) => {
        if (h?.features?.panel === false) {
          document.querySelector('nav a[href="/panel"]')?.remove();
          const panelSection = document.querySelector('section[data-view="panel"]');
          if (panelSection && page === 'panel') location.replace('/games');
        }
      })
      .catch(() => {});
    mountBackHandling();
    startNativeServer();
    if (page === 'home') initHome();
    else if (page === 'games') initGames();
    else if (page === 'live') initLive();
    else if (page === 'server') initServer();
    else if (page === 'settings') initSettings();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.OpenStreamApp = { api, post, token, writeToken, aiStatusText };
})();
