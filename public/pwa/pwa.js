// Daftarkan service worker dan tawarkan tombol "Pasang aplikasi" bila browser mendukung.
// Halaman overlay (punya #stage) tidak menampilkan tombol agar tidak ikut terekam live.
(function () {
  const isOverlay = Boolean(document.getElementById('stage'));
  let deferred = null;

  function mountButton() {
    if (isOverlay || window.self !== window.top || document.getElementById('pwaInstall')) return;
    const slot = document.getElementById('pwaInstallSlot');
    if (!slot) return;
    const btn = document.createElement('button');
    btn.id = 'pwaInstall';
    btn.type = 'button';
    btn.textContent = 'Pasang aplikasi';
    btn.className = 'btn';
    btn.addEventListener('click', async () => {
      if (!deferred) return;
      const prompt = deferred;
      deferred = null;
      btn.remove();
      slot.hidden = true;
      prompt.prompt();
      try { await prompt.userChoice; } catch { /* pengguna menutup dialog */ }
    });
    slot.hidden = false;
    slot.append(btn);
  }

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (document.body) mountButton();
    else addEventListener('DOMContentLoaded', mountButton, { once: true });
  });
  addEventListener('appinstalled', () => {
    deferred = null;
    document.getElementById('pwaInstall')?.remove();
    const slot = document.getElementById('pwaInstallSlot');
    if (slot) slot.hidden = true;
  });

  // iOS Safari belum punya beforeinstallprompt: beri petunjuk singkat di Beranda.
  if (location.pathname === '/home' || location.pathname === '/home/' || location.pathname === '/') {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (ios && !standalone) {
      addEventListener('DOMContentLoaded', () => {
        const note = document.createElement('p');
        note.textContent = 'Pasang ke layar utama: tekan Bagikan lalu Tambah ke Layar Utama.';
        note.className = 'pwa-note';
        note.style.margin = '0';
        const slot = document.getElementById('pwaInstallSlot');
        if (slot) { slot.hidden = false; slot.append(note); }
        else document.body.append(note);
      }, { once: true });
    }
  }

  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(location.protocol)) return;
  if (location.hostname === '127.0.0.1') {
    // server lokal aplikasi di WebView tidak perlu service worker
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
    return;
  }
  addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
})();
