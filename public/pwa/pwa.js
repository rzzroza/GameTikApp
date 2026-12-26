// Daftarkan service worker dan tawarkan tombol "Pasang aplikasi" bila browser mendukung.
// Halaman overlay (punya #stage) tidak menampilkan tombol agar tidak ikut terekam live.
(function () {
  const isOverlay = Boolean(document.getElementById('stage'));
  let deferred = null;

  function mountButton() {
    if (isOverlay || document.getElementById('pwaInstall')) return;
    const btn = document.createElement('button');
    btn.id = 'pwaInstall';
    btn.type = 'button';
    btn.textContent = 'Pasang aplikasi';
    btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9999;min-height:46px;padding:10px 16px;border:2px solid #17131F;border-radius:8px;background:#FF5B45;color:#17131F;font:800 15px system-ui,sans-serif;box-shadow:4px 4px 0 #17131F;cursor:pointer';
    btn.addEventListener('click', async () => {
      if (!deferred) return;
      const prompt = deferred;
      deferred = null;
      btn.remove();
      prompt.prompt();
      try { await prompt.userChoice; } catch { /* pengguna menutup dialog */ }
    });
    document.body.append(btn);
  }

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (document.body) mountButton();
    else addEventListener('DOMContentLoaded', mountButton, { once: true });
  });
  addEventListener('appinstalled', () => { deferred = null; document.getElementById('pwaInstall')?.remove(); });

  // iOS Safari belum punya beforeinstallprompt: beri petunjuk singkat di halaman dashboard.
  if (location.pathname === '/games' || location.pathname === '/games/') {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (ios && !standalone) {
      addEventListener('DOMContentLoaded', () => {
        const note = document.createElement('p');
        note.textContent = 'Pasang ke layar utama: tekan Bagikan lalu Tambah ke Layar Utama.';
        note.style.cssText = 'margin:18px 0 0;padding:12px 14px;border:2px solid #17131F;border-radius:10px;background:#FFF9EF;font:700 15px system-ui,sans-serif;color:#17131F';
        const anchor = document.querySelector('.note');
        if (anchor) anchor.before(note); else document.body.append(note);
      }, { once: true });
    }
  }

  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(location.protocol)) return;
  addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
})();
