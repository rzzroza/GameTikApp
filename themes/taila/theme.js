// Kode khusus tema Taila. Mesin 3D sudah menangani karakter, gift, dan efek;
// file ini hanya menambah yang belum ada di theme.json + scene.json.
//   Kit.scene3d.npc('host')  host tetap, bukan penonton
//   Kit.scene3d.people()     penonton yang sedang di panggung

Kit.on('gift', (ev) => {
  if (!ev?.big) return;
  const host = Kit.scene3d?.npc?.('host');
  if (!host) return;
  const h = Kit.scene3d.P.head(host);
  Kit.fx.emit('star', { x: h.x, y: h.y, count: 18, spread: 46 });
});
