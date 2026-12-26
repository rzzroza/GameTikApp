// Kode khusus tema. Sebagian besar tema tidak perlu mengubah file ini: semuanya diatur di theme.json + scene.json.
// Pakai file ini untuk aksi atau efek yang belum disediakan mesin.
//
//   Kit.action('namaAksi', (person, ev, ctx) => { ... })   dipanggil dari theme.json: { "js": "namaAksi" }
//   Kit.on('frame', (t, dt) => { ... })                    berjalan tiap frame
//   Kit.on('gift', (ev) => { ... })                        mendengarkan event: join chat like gift command follow share title goal periodic speak seated
//
// Alat bawaan: Kit.scene (orang, titik, kamera), Kit.fx (efek), Kit.audio (suara), Kit.hud (antarmuka), Kit.assets (gambar, gif, video)

// Contoh: taburkan bintang tambahan di kepala pengirim gift besar
// Kit.action('tabur-bintang', (person) => {
//   const h = Kit.scene.P.head(person);
//   Kit.fx.emit('star', { x: h.x, y: h.y, count: 20, spread: 40 });
// });
