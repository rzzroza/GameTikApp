// Ikon aplikasi Open Stream. Satu sumber SVG, dirender ke PNG oleh tools/make-icons.mjs.
//
//   node tools/make-icons.mjs
//
// Gambarnya sengaja bukan tombol play: isi aplikasi adalah dua host di dalam kanvas
// 9:16, dan ikon yang sama dengan aplikasi lain tidak memberi tahu apa pun. Bentuknya
// dibuat gemuk dan sedikit supaya tetap terbaca pada 48px (mipmap-mdpi, favicon).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/pwa/icons');
const ANDROID = path.join(ROOT, 'mobile/android/app/src/main/res');
const DENSITIES = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

const LATAR = '#141312';

// Geometri: bingkai 9:16 (kanvas overlay) dengan dua host berdiri di dalamnya.
const BINGKAI = { x: 142, y: 64, w: 228, h: 384, r: 104, tebal: 34 };

function isi() {
  const { x, y, w, h, r, tebal } = BINGKAI;
  const kepala = (cx) => `<circle cx="${cx}" cy="300" r="42" fill="#fbeff4"/>
      <circle cx="${cx - 9}" cy="306" r="14" fill="#3a2438"/>
      <circle cx="${cx + 11}" cy="306" r="14" fill="#3a2438"/>`;
  const badan = (cx) => `<path d="M${cx - 60} 470v-58a60 60 0 0 1 120 0v58z" fill="url(#badan)"/>`;
  return `<clipPath id="dalam"><rect x="${x + tebal / 2}" y="${y + tebal / 2}" width="${w - tebal}"
      height="${h - tebal}" rx="${r - tebal / 2}"/></clipPath>
    <g clip-path="url(#dalam)">${badan(214)}${badan(298)}${kepala(214)}${kepala(298)}</g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="none"
      stroke="url(#bingkai)" stroke-width="${tebal}"/>`;
}

const defs = `<defs>
    <linearGradient id="bingkai" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff8a5c"/><stop offset="1" stop-color="#e05b8a"/>
    </linearGradient>
    <linearGradient id="badan" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e8785c"/><stop offset="1" stop-color="#d94f86"/>
    </linearGradient>
  </defs>`;

// Latar: `kotak` (sudut membulat, untuk ikon biasa), `penuh` (sampai tepi, untuk
// ikon maskable dan round yang dipotong peluncur), atau `kosong` (transparan).
function svg({ latar = 'kotak', skala = 1, isiOverride } = {}) {
  const kotak = { kotak: `<rect width="512" height="512" rx="112" fill="${LATAR}"/>`,
    penuh: `<rect width="512" height="512" fill="${LATAR}"/>`,
    kosong: '' }[latar];
  const gambar = isiOverride ?? isi();
  const dalam = skala === 1
    ? gambar
    : `<g transform="translate(256 256) scale(${skala}) translate(-256 -256)">${gambar}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}${kotak}${dalam}</svg>`;
}

// Lapisan depan adaptive icon: Android hanya menjamin 66% tengah terlihat, jadi
// gambar dikecilkan ke tengah dan latarnya dibiarkan transparan (warna dari XML).
const depan = svg({ latar: 'kosong', skala: 0.85 });

const BERKAS = [
  [path.join(OUT, 'icon-192.png'), 192, svg()],
  [path.join(OUT, 'icon-512.png'), 512, svg()],
  [path.join(OUT, 'icon-maskable-512.png'), 512, svg({ latar: 'penuh' })],
];
for (const [densitas, px] of Object.entries(DENSITIES)) {
  const dir = path.join(ANDROID, `mipmap-${densitas}`);
  BERKAS.push([path.join(dir, 'ic_launcher.png'), px, svg()]);
  // Round dan adaptive icon digambar penuh sampai tepi: peluncur yang memotongnya
  // sesuai bentuk, bukan gambar itu sendiri. Foreground adaptive icon sudah
  // membawa latar penuh, jadi latar XML cukup dialihkan ke gelap yang sama.
  BERKAS.push([path.join(dir, 'ic_launcher_round.png'), px, svg({ latar: 'penuh' })]);
  BERKAS.push([path.join(dir, 'ic_launcher_foreground.png'), px, depan]);
}

const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const [berkas, px, markup] of BERKAS) {
    // Ukuran datang dari viewport, bukan atribut width/height, supaya 48px tidak terpotong.
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{width:100%;height:100%;display:block}</style>${markup}`,
      { waitUntil: 'load' },
    );
    await page.screenshot({ path: berkas, omitBackground: true });
    console.log(`${path.relative(ROOT, berkas)} ${px}x${px}`);
  }
} finally {
  await browser.close();
}
