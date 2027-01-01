// Pemeriksa pembaruan aplikasi Android. Hanya aktif di dalam aplikasi (jembatan LiveApp),
// diam total di browser biasa dan iOS. Halaman overlay tidak pernah memuat skrip ini.
const CACHE_MS = 6 * 60 * 60 * 1000;
const CACHE_KEY = 'osAppUpdate';
const DISMISS_KEY = 'osUpdateDismissed';
const ABIS = ['arm64-v8a', 'armeabi-v7a'];

/** Nomor build dari tag rilis seperti v2.0.0-build.12. */
export function buildNumberFromTag(tag) {
  const m = /^v?\d+\.\d+\.\d+-build\.(\d+)$/.exec(String(tag || '').trim());
  return m ? Number(m[1]) : null;
}

function isReleaseApk(asset) {
  const name = String(asset?.name || '');
  const url = String(asset?.browser_download_url || '');
  return /\.apk$/i.test(name) && /^https:\/\/github\.com\//i.test(url);
}

function abiOf(name) {
  const lower = String(name || '').toLowerCase();
  return ABIS.find((abi) => lower.endsWith(`-${abi}.apk`)) || '';
}

/** URL aset APK dari rilis ini yang sesuai ABI perangkat, dengan fallback APK universal. */
export function pickApkAsset(release, abi = '') {
  const assets = Array.isArray(release?.assets) ? release.assets.filter(isReleaseApk) : [];
  const wanted = String(abi || '').toLowerCase();
  if (ABIS.includes(wanted)) {
    const specific = assets.find((asset) => abiOf(asset.name) === wanted);
    if (specific) return { name: specific.name, url: specific.browser_download_url };
  }
  const universal = assets.find((asset) => !abiOf(asset.name));
  return universal ? { name: universal.name, url: universal.browser_download_url } : null;
}

/** Bandingkan build aplikasi dengan rilis terbaru. */
export function checkUpdate(currentBuild, release, abi = '') {
  const latestBuild = buildNumberFromTag(release?.tag_name);
  const apk = pickApkAsset(release, abi);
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

const readDismissed = () => { try { return localStorage.getItem(DISMISS_KEY) || ''; } catch { return ''; } };
const writeDismissed = (tag) => { try { localStorage.setItem(DISMISS_KEY, tag); } catch {} };

function init() {
  const bridge = window.LiveApp;
  if (!bridge || typeof bridge.getInfo !== 'function') return;
  let info;
  try { info = JSON.parse(bridge.getInfo()); } catch { return; }
  const repo = String(info?.repo || '');
  const currentBuild = Number(info?.versionCode);
  const abi = String(info?.abi || '');
  if (!repo || !Number.isFinite(currentBuild)) return;

  const $ = (id) => document.getElementById(id);
  const checkBtn = $('updateCheck');
  const status = $('updateStatus');
  const box = $('updateBox');
  const text = $('updateText');
  const installBtn = $('updateInstall');
  const banner = $('updateBanner');
  const bannerText = $('updateBannerText');
  const bannerInstall = $('updateBannerInstall');
  const bannerDismiss = $('updateBannerDismiss');

  let latest = null;
  let checked = false;
  let readyTimer = null;

  function setStatus(message) {
    if (status) status.textContent = message || '';
  }

  function showAvailable(available) {
    if (box) box.hidden = !available;
    if (!banner) return;
    const dismissed = readDismissed() === latest?.tag;
    banner.hidden = !available || dismissed;
    if (available && bannerText) {
      bannerText.textContent = `Build ${latest.latestBuild} tersedia (terpasang ${currentBuild}). Pasang dari halaman Setelan atau langsung di sini.`;
    }
  }

  async function check(force) {
    if (checkBtn) checkBtn.disabled = true;
    setStatus('Memeriksa pembaruan…');
    try {
      const cached = readCache(repo);
      let release;
      if (!force && cached && Date.now() - cached.at < CACHE_MS) release = cached.release;
      else {
        release = await fetchLatestRelease(repo);
        writeCache(repo, release);
      }
      latest = checkUpdate(currentBuild, release, abi);
      checked = true;
      // Keputusan "Nanti" hanya berlaku untuk rilis yang ditolak saat itu. Setelah build di
      // perangkat naik, penanda lama tidak relevan dan dibiarkan menumpuk di localStorage.
      if (readDismissed() && latest.tag && readDismissed() !== latest.tag) {
        try { localStorage.removeItem(DISMISS_KEY); } catch {}
      }
      // Rilis draf dilewati oleh /releases/latest, jadi currentBuild bisa lebih baru dari
      // tag yang dilaporkan. Jangan pernah menyatakan "sudah terbaru" saat aplikasi lebih maju dari yang terlihat.
      const aheadOfReported = latest.latestBuild != null && currentBuild > latest.latestBuild;
      if (!latest.available) {
        showAvailable(false);
        setStatus(force
          ? aheadOfReported
            ? `Versi terpasang (build ${currentBuild}) lebih baru dari rilis yang terlihat (build ${latest.latestBuild}).`
            : latest.latestBuild != null
              ? `Aplikasi sudah terbaru (build ${currentBuild}).`
              : 'Belum ada rilis aplikasi yang bisa dipasang.'
          : '');
        return;
      }
      setStatus('');
      if (text) {
        const size = abiOf(latest.apk.name) || 'universal';
        text.textContent = `Versi baru tersedia: ${latest.tag} (build ${latest.latestBuild}, terpasang ${currentBuild}, ${size}).`;
      }
      showAvailable(true);
    } catch {
      if (!checked && box) box.hidden = true;
      setStatus(force ? 'Gagal memeriksa pembaruan. Coba lagi nanti.' : '');
    } finally {
      if (checkBtn) checkBtn.disabled = false;
    }
  }

  function install() {
    if (!latest?.apk || !isAllowedApkUrl(latest.apk.url, repo)) {
      setStatus('Aset APK rilis tidak valid.');
      return;
    }
    try {
      const result = String(bridge.installUpdate(latest.apk.url, latest.apk.name) || '');
      if (result === 'mulai') {
        setStatus('Mengunduh pembaruan… tunggu sampai dialog pemasangan muncul.');
        if (installBtn) { installBtn.disabled = true; installBtn.textContent = 'Mengunduh…'; }
      } else {
        setStatus(result === 'izin'
          ? 'Izinkan pemasangan dari Open Stream di pengaturan, lalu tekan Perbarui aplikasi lagi.'
          : result === 'invalid'
            ? 'Alamat pembaruan tidak valid.'
            : 'Gagal membuka pembaruan. Coba lagi.');
      }
    } catch {
      setStatus('Gagal membuka pembaruan. Coba lagi.');
    }
  }

  if (checkBtn) checkBtn.addEventListener('click', () => check(true));
  if (installBtn) installBtn.addEventListener('click', install);
  if (bannerInstall) bannerInstall.addEventListener('click', install);
  if (bannerDismiss) bannerDismiss.addEventListener('click', () => {
    if (latest?.tag) writeDismissed(latest.tag);
    if (banner) banner.hidden = true;
  });
  const serverSwitch = $('serverSwitch');
  if (serverSwitch) {
    serverSwitch.hidden = false;
    serverSwitch.addEventListener('click', () => {
      try { bridge.openServerSetup(); } catch {}
    });
  }

  window.OpenStreamUpdate = {
    check,
    install,
    // Dipanggil dari sisi Android setelah unduhan selesai atau gagal.
    onNative(state) {
      if (state === 'ready') {
        setStatus('Pembaruan sudah diunduh. Selesaikan pemasangan di dialog yang muncul.');
        if (installBtn) { installBtn.disabled = true; installBtn.textContent = 'Siap dipasang'; }
        // Dialog pemasangan bisa dibatalkan, dan Android tidak memberi tahu hasilnya.
        // Tanpa ini tombol tetap nonaktif sampai halaman dimuat ulang.
        clearTimeout(readyTimer);
        readyTimer = setTimeout(() => {
          if (!installBtn || !installBtn.disabled) return;
          installBtn.disabled = false;
          installBtn.textContent = 'Perbarui aplikasi';
        }, 60000);
      } else if (state === 'downloadFailed') {
        setStatus('Unduhan gagal. Periksa koneksi lalu coba lagi.');
        if (installBtn) { installBtn.disabled = false; installBtn.textContent = 'Perbarui aplikasi'; }
      } else if (state === 'signatureMismatch') {
        setStatus('Pembaruan ditandatangani kunci berbeda, jadi Android menolak memasangnya di atas aplikasi ini. Unduh APK dari halaman rilis, hapus aplikasi, lalu pasang ulang.');
        if (installBtn) { installBtn.disabled = false; installBtn.textContent = 'Perbarui aplikasi'; }
      } else if (state === 'installFailed') {
        setStatus('Pemasang aplikasi tidak terbuka. Coba lagi atau pasang manual dari unduhan.');
        if (installBtn) { installBtn.disabled = false; installBtn.textContent = 'Perbarui aplikasi'; }
      }
    },
    get latest() { return latest; },
  };
  check(false);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
}
