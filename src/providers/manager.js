// Manajer koneksi live: memilih sumber, mencoba ulang otomatis (backoff 2s → 30s), berganti sumber dalam mode "auto",
// dan mengawasi "diam tidak normal" (tersambung tapi tidak ada event lama sekali → reconnect).

import { createTikFinity } from './tikfinity.js';
import { createConnector } from './connector.js';

export function createManager({ config, onEvent, onStatus, lastEventAt }) {
  let active = null;
  let wanted = null; // { username, provider }
  let failures = 0;
  let retryTimer = null;
  let attempt = 0;
  let connectedAt = 0;
  const status = { state: 'idle', provider: null, username: '', message: '' };

  const set = (state, message = '', provider = status.provider) => {
    Object.assign(status, { state, message, provider, username: wanted?.username || '' });
    console.log(`[live] ${state}${provider ? ' (' + provider + ')' : ''}${message ? ': ' + message : ''}`);
    onStatus({ ...status });
  };

  const order = (p) => (p === 'tikfinity' ? ['tikfinity'] : p === 'connector' ? ['connector'] : ['tikfinity', 'connector']);

  function build(name, my) {
    const common = {
      onEvent: (ev) => { if (my === attempt) onEvent(ev); },
      onStatus: (state, msg) => { if (my === attempt && state === 'lost') { active = null; retry(msg); } },
    };
    return name === 'tikfinity'
      ? createTikFinity({ url: config.tikfinityUrl, ...common })
      : createConnector({ username: wanted.username, signApiKey: config.signApiKey || process.env.EULER_API_KEY, ...common });
  }

  async function connect(username, provider = config.provider || 'auto') {
    await stop(true);
    wanted = { username: String(username || '').replace(/^@/, '').trim(), provider };
    failures = 0;
    return tryConnect();
  }

  async function tryConnect() {
    clearTimeout(retryTimer);
    const my = ++attempt;
    const errors = [];
    for (const name of order(wanted.provider)) {
      if (name === 'connector' && !wanted.username) { errors.push('konektor: nama akun TikTok belum diisi'); continue; }
      set(failures ? 'reconnecting' : 'connecting', '', name);
      const p = build(name, my);
      // Connector bisa menggantung pada pencarian HTTP yang macet; anggap gagal supaya loop percobaan ulang tetap jalan.
      const limit = Number(config.connectTimeoutSeconds) || 45;
      let timer;
      try {
        const info = await Promise.race([
          p.start(),
          new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('waktu habis menyambung')), limit * 1000); }),
        ]);
        clearTimeout(timer);
        if (my !== attempt) { await p.stop(); return; }
        active = p;
        failures = 0;
        connectedAt = Date.now();
        set('connected', [wanted.username && '@' + wanted.username, info].filter(Boolean).join(' · '), name);
        return;
      } catch (err) {
        clearTimeout(timer);
        await p.stop();
        if (my !== attempt) return;
        errors.push(`${name}: ${err.message}`);
      }
    }
    retry(errors.join(' | '));
  }

  function retry(reason) {
    if (!wanted) return;
    const delay = Math.min(30000, 2000 * 2 ** Math.min(failures, 4));
    failures += 1;
    set('reconnecting', `${reason} · mencoba lagi dalam ${Math.round(delay / 1000)} detik`);
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { if (wanted) tryConnect(); }, delay);
  }

  async function stop(keep = false) {
    clearTimeout(retryTimer);
    attempt++;
    const p = active;
    active = null;
    if (!keep) wanted = null;
    await p?.stop();
    if (!keep) set('idle', '', null);
  }

  // Pengawas diam: sumber langsung kadang "menggantung" tanpa melaporkan koneksi terputus.
  // Untuk connector pakai lalu lintas socket sebenarnya bila tersedia, karena room yang sepi bukan room yang mati.
  const watchdog = setInterval(() => {
    if (!active || status.state !== 'connected' || active.name !== 'connector') return;
    const seenAt = Math.max(active.lastActivity?.() || 0, lastEventAt(), connectedAt);
    if (Date.now() - seenAt > (config.watchdogSeconds || 180) * 1000) {
      console.warn('[live] terlalu lama tanpa aktivitas, menyambung ulang');
      const old = active;
      active = null;
      old.stop();
      retry('Tidak menerima data dari TikTok');
    }
  }, 15000);
  watchdog.unref();

  return { connect, stop, get status() { return { ...status }; } };
}
