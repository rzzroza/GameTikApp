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

/**
 * Ukuran berkas dalam satuan yang bisa dibaca. APK rilis 133 MB, jadi angka
 * mentah dalam byte tidak berarti apa-apa bagi pembaca.
 */
export function formatBytes(n) {
  // Number(null) dan Number('') sama-sama 0, jadi nilai kosong harus disaring lebih dulu.
  if (n === null || n === undefined || n === '') return '';
  const bytes = Number(n);
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  // Satu desimal untuk KB ke atas, byte tanpa desimal.
  return `${i === 0 ? Math.round(v) : v.toFixed(1).replace('.', ',')} ${units[i]}`;
}

/**
 * Satu baris kemajuan unduhan. Unduhan 133 MB butuh menit, jadi "Mengunduh…"
 * tanpa angka tidak bisa dibedakan dari proses yang sudah mati.
 * Tanpa total (server tanpa Content-Length) persentase dan sisa waktu dilewati,
 * bukan ditampilkan sebagai NaN.
 */
export function progressLine({ done, total, startedAt, now }) {
  const bytes = Number(done) || 0;
  const size = Number(total) || 0;
  const elapsed = Math.max(0, (Number(now) - Number(startedAt)) / 1000);
  const parts = [size > 0 ? `${formatBytes(bytes)} dari ${formatBytes(size)}` : formatBytes(bytes)];
  if (size > 0) parts.push(`${Math.min(100, Math.floor((bytes / size) * 100))}%`);
  // Kecepatan baru bermakna setelah beberapa detik; sebelumnya hanya derau.
  if (elapsed >= 2 && bytes > 0) {
    const perSecond = bytes / elapsed;
    parts.push(`${formatBytes(perSecond)}/s`);
    if (size > bytes) {
      const left = Math.round((size - bytes) / perSecond);
      parts.push(`sisa ${left < 60 ? `${left} detik` : `${Math.ceil(left / 60)} menit`}`);
    }
  }
  return parts.filter(Boolean).join(' · ');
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
  const shape = (asset) => ({ name: asset.name, url: asset.browser_download_url, size: Number(asset.size) || 0 });
  if (ABIS.includes(wanted)) {
    const specific = assets.find((asset) => abiOf(asset.name) === wanted);
    if (specific) return shape(specific);
  }
  const universal = assets.find((asset) => !abiOf(asset.name));
  return universal ? shape(universal) : null;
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
    apkSize: apk?.size || 0,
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
  let stallTimer = null;
  let downloading = false;

  // Unduhan 133 MB bisa jalan lebih lama dari umur halaman. Tanpa batas diam,
  // layar tetap menampilkan "Mengunduh…" walau koneksi sudah mati.
  const STALL_MS = 45000;

  function setStatus(message) {
    if (status) status.textContent = message || '';
  }

  function setInstallLabel(text) {
    if (!installBtn) return;
    installBtn.textContent = text;
    if (text && text.startsWith('Mengunduh')) installBtn.disabled = true;
  }

  function stopDownload() {
    downloading = false;
    clearTimeout(stallTimer);
    stallTimer = null;
  }

  function startDownload() {
    downloading = true;
    armStall();
  }

  // Setiap kemajuan menunda peringatan diam; yang benar-benar diam baru diputus.
  function armStall() {
    clearTimeout(stallTimer);
    if (!downloading) return;
    stallTimer = setTimeout(() => {
      if (!downloading) return;
      setStatus('Unduhan berhenti menerima data. Periksa koneksi lalu tekan Perbarui aplikasi lagi.');
      stopDownload();
      setInstallLabel('Perbarui aplikasi');
      if (installBtn) installBtn.disabled = false;
    }, STALL_MS);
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
    // Saat unduhan berjalan, baris kemajuan tidak boleh ditimpa pesan pemeriksaan.
    if (!downloading) setStatus('Memeriksa pembaruan…');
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
      // Unduhan yang masih berjalan lebih penting daripada hasil pemeriksaan:
      // jangan hapus baris kemajuannya.
      if (!downloading) setStatus('');
      if (text) {
        const size = abiOf(latest.apk.name) || 'universal';
        const weight = latest.apkSize ? `, ${formatBytes(latest.apkSize)}` : '';
        text.textContent = `Versi baru tersedia: ${latest.tag} (build ${latest.latestBuild}, terpasang ${currentBuild}, ${size}${weight}).`;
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
        const size = latest.apkSize ? ` (${formatBytes(latest.apkSize)})` : '';
        setStatus(`Mengunduh pembaruan${size}… tunggu sampai dialog pemasangan muncul.`);
        setInstallLabel('Mengunduh…');
        startDownload();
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

  // Android bisa membuang WebView saat unduhan 133 MB berjalan. Halaman baru harus
  // tahu unduhan masih jalan, bukan menampilkan tombol seolah tidak terjadi apa-apa.
  try {
    if (typeof bridge.getUpdateState === 'function') {
      const saved = JSON.parse(bridge.getUpdateState() || '{}');
      if (saved?.state === 'downloading') {
        startDownload();
        setInstallLabel('Mengunduh…');
        const done = Number(saved.done) || 0;
        const total = Number(saved.total) || 0;
        setStatus(`Mengunduh pembaruan… ${progressLine({ done, total, startedAt: Number(saved.startedAt) || Date.now(), now: Date.now() })}`);
      }
    }
  } catch {}

  window.OpenStreamUpdate = {
    check,
    install,
    // Dipanggil dari sisi Android berkala selama unduhan berjalan. Tanpa angka ini,
    // satu-satunya tanda hidup hanyalah kata "Mengunduh" yang tidak pernah berubah.
    onProgress(info) {
      const done = Number(info?.done) || 0;
      const total = Number(info?.total) || 0;
      const startedAt = Number(info?.startedAt) || Date.now();
      downloading = true;
      armStall();
      setStatus(`Mengunduh pembaruan… ${progressLine({ done, total, startedAt, now: Date.now() })}`);
    },
    // Dipanggil dari sisi Android setelah unduhan selesai atau gagal.
    onNative(state) {
      stopDownload();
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
      } else if (state === 'storageFailed') {
        // Ruang penyimpanan penuh bukan masalah koneksi: menyuruh "periksa koneksi"
        // membuat pengguna mencoba berulang tanpa pernah berhasil.
        setStatus('Penyimpanan perangkat penuh, jadi pembaruan tidak bisa disimpan. Kosongkan ruang lalu coba lagi.');
        if (installBtn) { installBtn.disabled = false; installBtn.textContent = 'Perbarui aplikasi'; }
      } else if (typeof state === 'string' && state.startsWith('httpFailed')) {
        const code = state.split(':')[1] || '';
        setStatus(`Rilis pembaruan tidak bisa diunduh${code ? ` (HTTP ${code})` : ''}. Coba lagi nanti atau unduh APK dari halaman rilis.`);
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
