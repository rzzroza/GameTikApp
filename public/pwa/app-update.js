// Pemeriksa pembaruan aplikasi Android. Hanya aktif di dalam aplikasi (jembatan LiveApp),
// diam total di browser biasa dan iOS. Halaman overlay tidak pernah memuat skrip ini.
const CACHE_MS = 6 * 60 * 60 * 1000;
const CACHE_KEY = 'liveAppUpdate';

/** Nomor build dari tag rilis seperti v2.0.0-build.12. */
export function buildNumberFromTag(tag) {
  const m = /^v?\d+\.\d+\.\d+-build\.(\d+)$/.exec(String(tag || '').trim());
  return m ? Number(m[1]) : null;
}

/** URL aset APK dari rilis ini yang boleh dipasang. */
export function pickApkAsset(release) {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  for (const asset of assets) {
    const name = String(asset?.name || '');
    const url = String(asset?.browser_download_url || '');
    if (/\.apk$/i.test(name) && /^https:\/\/github\.com\//i.test(url)) return { name, url };
  }
  return null;
}

/** Bandingkan build aplikasi dengan rilis terbaru. */
export function checkUpdate(currentBuild, release) {
  const latestBuild = buildNumberFromTag(release?.tag_name);
  const apk = pickApkAsset(release);
  const build = Number(currentBuild);
  return {
    available: Boolean(apk) && Number.isFinite(build) && latestBuild != null && latestBuild > build,
    latestBuild,
    tag: String(release?.tag_name || ''),
    apk,
  };
}

/** Hanya izinkan unduhan APK rilis dari repo aplikasi ini. */
export function isAllowedApkUrl(url, repo) {
  try {
    const u = new URL(String(url || ''));
    const r = String(repo || '').replace(/^\/+|\/+$/g, '');
    return u.protocol === 'https:' && u.hostname === 'github.com'
      && Boolean(r) && u.pathname.startsWith(`/${r}/releases/download/`)
      && /\.apk$/i.test(u.pathname);
  } catch { return false; }
}

async function fetchLatestRelease(repo) {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  return res.json();
}

function readCache(repo) {
  try {
    const c = JSON.parse(localStorage.getItem(`${CACHE_KEY}:${repo}`) || 'null');
    if (c && typeof c.at === 'number' && c.release) return c;
  } catch {}
  return null;
}

function writeCache(repo, release) {
  try { localStorage.setItem(`${CACHE_KEY}:${repo}`, JSON.stringify({ at: Date.now(), release })); } catch {}
}

function mountUi() {
  const tools = document.querySelector('[data-app-tools]');
  if (!tools) return null;
  const make = (text, cls = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.className = `btn ${cls}`.trim();
    b.style.minHeight = '38px';
    b.style.padding = '6px 10px';
    b.style.fontSize = '14px';
    return b;
  };
  const serverBtn = make('Ganti server');
  const checkBtn = make('Periksa pembaruan');
  tools.append(serverBtn, checkBtn);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.style.cssText = 'flex-basis:100%;margin:4px 0 0;font-size:14px;font-weight:700;color:#4C4357';
  tools.append(status);
  const box = document.createElement('div');
  box.hidden = true;
  box.style.cssText = 'flex-basis:100%;margin-top:4px;padding:10px 12px;border:2px solid #17131F;border-radius:8px;background:#FFF9EF;font-size:14px;font-weight:700';
  const text = document.createElement('span');
  const updateBtn = make('Perbarui aplikasi', 'primary');
  updateBtn.style.marginLeft = '8px';
  box.append(text, updateBtn);
  tools.append(box);
  return { serverBtn, checkBtn, status, box, text, updateBtn };
}

function init() {
  const bridge = window.LiveApp;
  if (!bridge || typeof bridge.getInfo !== 'function') return;
  let info;
  try { info = JSON.parse(bridge.getInfo()); } catch { return; }
  const repo = String(info?.repo || '');
  const currentBuild = Number(info?.versionCode);
  if (!repo || !Number.isFinite(currentBuild)) return;
  const ui = mountUi();
  if (!ui) return;

  let latest = null;
  ui.serverBtn.addEventListener('click', () => {
    try { bridge.openServerSetup(); } catch {}
  });

  async function check(force) {
    ui.checkBtn.disabled = true;
    ui.status.textContent = 'Memeriksa pembaruan…';
    try {
      const cached = readCache(repo);
      let release;
      if (!force && cached && Date.now() - cached.at < CACHE_MS) release = cached.release;
      else {
        release = await fetchLatestRelease(repo);
        writeCache(repo, release);
      }
      latest = checkUpdate(currentBuild, release);
      if (!latest.available) {
        ui.box.hidden = true;
        ui.status.textContent = force
          ? latest.latestBuild != null
            ? `Aplikasi sudah terbaru (build ${currentBuild}).`
            : 'Belum ada rilis aplikasi yang bisa dipasang.'
          : '';
        return;
      }
      ui.status.textContent = '';
      ui.text.textContent = `Versi baru tersedia: ${latest.tag} (build ${latest.latestBuild}, terpasang ${currentBuild}).`;
      ui.box.hidden = false;
    } catch {
      ui.box.hidden = true;
      ui.status.textContent = force ? 'Gagal memeriksa pembaruan. Coba lagi nanti.' : '';
    } finally {
      ui.checkBtn.disabled = false;
    }
  }

  ui.updateBtn.addEventListener('click', () => {
    if (!latest?.apk || !isAllowedApkUrl(latest.apk.url, repo)) return;
    try {
      const result = String(bridge.installUpdate(latest.apk.url, latest.apk.name) || '');
      ui.status.textContent = result === 'izin'
        ? 'Izinkan pemasangan dari GameTikApp di pengaturan, lalu tekan Perbarui aplikasi lagi.'
        : result === 'invalid'
          ? 'Alamat pembaruan tidak valid.'
          : 'Mengunduh pembaruan…';
    } catch {
      ui.status.textContent = 'Gagal membuka pembaruan. Coba lagi.';
    }
  });
  ui.checkBtn.addEventListener('click', () => check(true));
  check(false);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') init();
