// Tempel Live untuk game ini: papan peringkat, total, kejadian terbaru, dan target.
// Semua pengaturan dibaca dari Live.settings (theme.json); data dari Live state.
(function () {
  const el = document.getElementById('liveBoard');
  const body = document.getElementById('liveBoardBody');
  const dots = document.getElementById('liveBoardDots');
  const stage = document.getElementById('stage');
  if (!el || !body) return;

  const CATS = [
    { key: 'liveBoardGift', kind: 'board', metric: 'gift', label: 'Top Gift', unit: 'koin' },
    { key: 'liveBoardLike', kind: 'board', metric: 'like', label: 'Top Like', unit: 'suka' },
    { key: 'liveBoardComment', kind: 'board', metric: 'comment', label: 'Top Komentar', unit: 'komentar' },
    { key: 'liveBoardFollow', kind: 'board', metric: 'follow', label: 'Top Follow', unit: 'follow' },
    { key: 'liveBoardShare', kind: 'board', metric: 'share', label: 'Top Share', unit: 'bagikan' },
    { key: 'liveBoardActive', kind: 'board', metric: 'active', label: 'Top Paling Aktif', unit: 'poin' },
    { key: 'liveBoardTotals', kind: 'totals', label: 'Total Live' },
    { key: 'liveBoardRecent', kind: 'recent', label: 'Baru Saja' },
    { key: 'liveBoardGoal', kind: 'goal', label: 'Target Live' },
  ];
  const fmt = (n) => Number(n || 0).toLocaleString('id-ID');
  const nameOf = (s) => String(s || 'Penonton').slice(0, 24);

  let state = null;
  let page = 0;
  let timer = null;
  let timerKey = '';

  function settings() {
    const s = (window.Live && Live.settings) || {};
    return {
      enabled: s.liveBoardEnabled !== false,
      mode: ['rotate', 'duo', 'stack'].includes(s.liveBoardMode) ? s.liveBoardMode : 'rotate',
      rows: String(s.liveBoardRows) === '3' ? 3 : 5,
      interval: Math.max(5, Math.min(30, Number(s.liveBoardInterval) || 8)),
      position: ['bottom-right', 'bottom-left', 'top-right', 'top-left'].includes(s.liveBoardPosition) ? s.liveBoardPosition : 'bottom-right',
      theme: s.liveBoardTheme === 'dark' ? 'dark' : 'light',
      size: ['small', 'medium', 'large'].includes(s.liveBoardSize) ? s.liveBoardSize : 'medium',
      opacity: Math.max(20, Math.min(100, Number(s.liveBoardOpacity) || 100)),
      cats: CATS.filter((c) => s[c.key] !== false),
    };
  }

  function boardSlide(cat, rows) {
    const list = ((state && state.boards && state.boards[cat.metric]) || []).slice(0, rows);
    const wrap = document.createElement('div');
    wrap.className = 'lb-slide';
    const h = document.createElement('div');
    h.className = 'lb-slide-title';
    h.textContent = cat.label;
    wrap.append(h);
    if (!list.length) {
      const p = document.createElement('div');
      p.className = 'lb-empty';
      p.textContent = 'Belum ada data';
      wrap.append(p);
      return wrap;
    }
    const ol = document.createElement('ol');
    ol.className = 'lb-list';
    list.forEach((p) => {
      const li = document.createElement('li');
      if (p.rank === 1) li.className = 'top1';
      const r = document.createElement('span'); r.className = 'lb-r'; r.textContent = String(p.rank);
      const n = document.createElement('span'); n.className = 'lb-n'; n.textContent = nameOf(p.name);
      const v = document.createElement('span'); v.className = 'lb-v'; v.textContent = `${fmt(p.value)} ${cat.unit}`;
      li.append(r, n, v);
      ol.append(li);
    });
    wrap.append(ol);
    return wrap;
  }

  function totalsSlide() {
    const t = (state && state.totals) || {};
    const wrap = document.createElement('div');
    wrap.className = 'lb-slide';
    const h = document.createElement('div');
    h.className = 'lb-slide-title'; h.textContent = 'Total Live';
    wrap.append(h);
    const grid = document.createElement('div');
    grid.className = 'lb-totals';
    const items = [
      ['Suka', fmt(t.likes)],
      ['Gift', fmt(t.coins)],
      ['Komentar', fmt(t.chats)],
      ['Penonton', fmt(state && state.viewers)],
    ];
    items.forEach(([k, v]) => {
      const d = document.createElement('div'); d.className = 'lb-total';
      const b = document.createElement('b'); b.textContent = v;
      const sp = document.createElement('span'); sp.textContent = k;
      d.append(b, sp); grid.append(d);
    });
    wrap.append(grid);
    return wrap;
  }

  function recentSlide(rows) {
    const wrap = document.createElement('div');
    wrap.className = 'lb-slide';
    const h = document.createElement('div');
    h.className = 'lb-slide-title'; h.textContent = 'Baru Saja';
    wrap.append(h);
    const list = ((state && state.recent) || []).slice(0, rows);
    if (!list.length) {
      const p = document.createElement('div'); p.className = 'lb-empty'; p.textContent = 'Belum ada kejadian';
      wrap.append(p);
      return wrap;
    }
    const ul = document.createElement('ul');
    ul.className = 'lb-recent';
    list.forEach((it) => {
      const li = document.createElement('li');
      const who = document.createElement('span'); who.className = 'lb-n'; who.textContent = nameOf(it.user && it.user.name);
      const what = document.createElement('span'); what.className = 'lb-rs';
      if (it.kind === 'gift') what.textContent = `kirim ${String(it.label || 'hadiah').slice(0, 28)}${it.count > 1 ? ` x${it.count}` : ''}`;
      else if (it.kind === 'chat') what.textContent = String(it.text || '').slice(0, 48);
      else if (it.kind === 'follow') what.textContent = 'ikut';
      else if (it.kind === 'share') what.textContent = 'bagikan';
      else what.textContent = String(it.kind || '');
      li.append(who, what);
      ul.append(li);
    });
    wrap.append(ul);
    return wrap;
  }

  function goalSlide() {
    const g = (state && state.goals || [])[0];
    if (!g) return null;
    const wrap = document.createElement('div');
    wrap.className = 'lb-slide';
    const h = document.createElement('div');
    h.className = 'lb-slide-title'; h.textContent = 'Target Live';
    wrap.append(h);
    const lab = document.createElement('div'); lab.className = 'lb-goal-label';
    lab.textContent = String(g.label || 'Target');
    const val = document.createElement('div'); val.className = 'lb-goal-value';
    val.textContent = `${fmt(g.value)} / ${fmt(g.target)}`;
    const bar = document.createElement('div'); bar.className = 'lb-goal-bar';
    const fill = document.createElement('i'); fill.style.width = `${Math.max(0, Math.min(100, Math.round((Number(g.progress) || 0) * 100)))}%`;
    bar.append(fill);
    wrap.append(lab, val, bar);
    return wrap;
  }

  function buildSlide(cat, rows) {
    if (cat.kind === 'board') return boardSlide(cat, rows);
    if (cat.kind === 'totals') return totalsSlide();
    if (cat.kind === 'recent') return recentSlide(rows);
    if (cat.kind === 'goal') return goalSlide();
    return null;
  }

  function pagesFor(cats, mode) {
    if (mode === 'duo') {
      const pages = [];
      for (let i = 0; i < cats.length; i += 2) pages.push(cats.slice(i, i + 2));
      return pages;
    }
    return cats.map((c) => [c]);
  }

  function render() {
    const s = settings();
    stage.dataset.liveBoard = s.enabled ? 'on' : 'off';
    stage.dataset.livePosition = s.position;
    el.hidden = !s.enabled;
    if (!s.enabled) {
      if (timer) clearInterval(timer);
      timer = null; timerKey = '';
      return;
    }
    el.dataset.position = s.position;
    el.dataset.theme = s.theme;
    el.dataset.size = s.size;
    el.dataset.mode = s.mode;
    el.style.opacity = String(s.opacity / 100);

    const cats = s.cats.filter((c) => c.kind !== 'goal' || (state && state.goals && state.goals.length));
    body.replaceChildren();
    if (!cats.length) {
      const p = document.createElement('div'); p.className = 'lb-empty'; p.textContent = 'Pilih kategori di panel host.';
      body.append(p);
      dots.replaceChildren();
      return;
    }
    const rows = s.mode === 'stack' ? Math.min(s.rows, 3) : s.rows;
    if (s.mode === 'stack') {
      body.classList.add('lb-grid');
      cats.forEach((c) => {
        const slide = buildSlide(c, rows);
        if (slide) body.append(slide);
      });
      dots.replaceChildren();
      if (timer) clearInterval(timer);
      timer = null; timerKey = '';
      return;
    }
    body.classList.remove('lb-grid');
    const pages = pagesFor(cats, s.mode);
    if (page >= pages.length) page = 0;
    const current = pages[page] || [];
    current.forEach((c) => {
      const slide = buildSlide(c, rows);
      if (slide) body.append(slide);
    });
    if (pages.length > 1) {
      dots.replaceChildren();
      pages.forEach((_, i) => {
        const d = document.createElement('i');
        if (i === page) d.className = 'on';
        dots.append(d);
      });
      const key = `${s.mode}|${s.interval}|${cats.map((c) => c.metric || c.kind).join(',')}`;
      if (key !== timerKey) {
        timerKey = key;
        if (timer) clearInterval(timer);
        timer = setInterval(() => { page = (page + 1) % pages.length; render(); }, s.interval * 1000);
      }
    } else {
      dots.replaceChildren();
      if (timer) clearInterval(timer);
      timer = null; timerKey = '';
    }
  }

  if (window.Live) {
    Live.on('ready', (msg) => { state = msg.state || Live.state || state; render(); });
    Live.on('state', (s) => { state = s; render(); });
    Live.on('settings', () => { render(); });
  }
  render();
})();
