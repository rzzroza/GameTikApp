// Shared host-panel statistics block: renders telemetry + all-time progression sent in the server state.
(function () {
  const set = (el, text) => { if (el) el.textContent = text; };

  function render(root, state) {
    if (!root) return;
    const tel = state?.telemetry || {};
    const prog = state?.progression || {};
    const cells = root.querySelectorAll('[data-stat]');
    const values = {
      rate: String(tel.interactionsPerMin ?? 0),
      viewers: String(tel.activeViewers ?? 0),
      finishes: String(tel.game?.finishes ?? 0),
      maxWave: String(tel.game?.maxWave ?? 0),
      points: String(prog.totals?.points ?? 0),
      matches: String(prog.matches ?? 0),
    };
    for (const c of cells) set(c.querySelector('b'), values[c.dataset.stat] ?? '-');

    const list = document.getElementById('allTimeTop');
    if (!list) return;
    const top = Array.isArray(prog.top) ? prog.top : [];
    const key = top.map((p) => `${p.id}:${p.points}`).join('|');
    if (key === render._key) return;
    render._key = key;
    list.replaceChildren();
    if (!top.length) {
      const d = document.createElement('div'); d.className = 'empty'; d.textContent = 'Belum ada poin lintas match';
      list.append(d);
      return;
    }
    for (const p of top) {
      const row = document.createElement('div');
      row.className = 'score-row' + (p.rank === 1 ? ' top1' : '');
      const r = document.createElement('span'); r.className = 'r'; r.textContent = String(p.rank);
      const n = document.createElement('span'); n.className = 'name'; n.textContent = p.name;
      const v = document.createElement('span'); v.className = 'pts'; v.textContent = `${p.points} poin`;
      row.append(r, n, v);
      list.append(row);
    }
  }

  window.HostStats = { render };
})();
