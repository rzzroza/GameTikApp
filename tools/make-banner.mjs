// Banner Open Stream untuk README dan pratinjau tautan (og:image).
//
//   node tools/make-banner.mjs
//
// Ini gambar merek, bukan tangkapan layar overlay: mesin tanpa GPU tidak bisa
// merender dua model Live2D, dan gambar karangan yang menyamar sebagai tangkapan
// layar akan menipu orang yang membuka repo. Isinya bentuk yang sama dengan ikon.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Disimpan di public/ supaya ikut disajikan server dan bisa dipakai og:image.
const OUT = path.join(ROOT, 'public/pwa/banner.png');
const W = 1280;
const H = 640;

// Dua host di dalam kanvas 9:16, geometri yang sama dengan ikon (ruang 512).
function panggung({ bingkai, kepala, badan }) {
  const { x, y, w, h, r, tebal } = bingkai;
  return `<defs><clipPath id="dalam"><rect x="${x + tebal / 2}" y="${y + tebal / 2}"
      width="${w - tebal}" height="${h - tebal}" rx="${r - tebal / 2}"/></clipPath></defs>
    <g clip-path="url(#dalam)">${badan(214, 120)}${badan(298, 120)}
      ${kepala(214, 300, 42)}${kepala(298, 300, 42)}</g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="none"
      stroke="url(#bingkai)" stroke-width="${tebal}"/>`;
}

const gambarHost = (cx, cy, rad) => `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="#fbeff4"/>
  <circle cx="${cx - rad / 4.7}" cy="${cy + rad / 7}" r="${rad / 3}" fill="#3a2438"/>
  <circle cx="${cx + rad / 3.8}" cy="${cy + rad / 7}" r="${rad / 3}" fill="#3a2438"/>`;
const gambarBadan = (cx, w) => `<path d="M${cx - w / 2} 470v-58a${w / 2} ${w / 2} 0 0 1 ${w} 0v58z" fill="url(#badan)"/>`;

const html = `<!doctype html><meta charset="utf-8"><style>
  html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
  body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#141312}
  .wrap{position:relative;width:${W}px;height:${H}px;display:flex;align-items:center;
    padding:0 84px;box-sizing:border-box;gap:56px}
  .glow{position:absolute;width:900px;height:900px;right:-260px;top:-330px;border-radius:50%;
    background:radial-gradient(circle,rgba(224,91,138,.22),rgba(224,91,138,0) 62%)}
  .glow2{position:absolute;width:700px;height:700px;left:-240px;bottom:-380px;border-radius:50%;
    background:radial-gradient(circle,rgba(107,192,232,.16),rgba(107,192,232,0) 62%)}
  .teks{position:relative;flex:1}
  h1{margin:0;font-size:82px;line-height:1.02;letter-spacing:-2.5px;color:#fbeff4;font-weight:800}
  h1 span{display:block;font-size:38px;letter-spacing:0;font-weight:600;color:#e7a9bf;margin-top:18px}
  p{margin:24px 0 0;font-size:24px;line-height:1.45;color:#b9aebb;max-width:580px}
  .pil{position:relative;margin-top:32px;display:flex;gap:9px;flex-wrap:wrap;max-width:640px}
  .pil b{font-size:17px;font-weight:600;color:#f4dbe5;background:rgba(224,91,138,.14);
    border:1.5px solid rgba(224,91,138,.42);border-radius:999px;padding:7px 13px;white-space:nowrap}
  .seni{position:relative;flex-shrink:0;display:flex;align-items:center;justify-content:center}
  .seni::after{content:"";position:absolute;width:420px;height:420px;border-radius:50%;
    background:radial-gradient(circle,rgba(224,91,138,.28),rgba(224,91,138,0) 66%);z-index:-1}
</style>
<svg width="0" height="0" style="position:absolute"><defs>
  <linearGradient id="bingkai" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ff8a5c"/><stop offset="1" stop-color="#e05b8a"/></linearGradient>
  <linearGradient id="badan" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#e8785c"/><stop offset="1" stop-color="#d94f86"/></linearGradient>
</defs></svg>
<div class="wrap">
  <div class="glow"></div><div class="glow2"></div>
  <div class="teks">
    <h1>Open Stream<span>Autopilot live TikTok</span></h1>
    <p>Komentar, like, dan gift dibalas seketika oleh dua host Live2D bersuara Indonesia. Overlay 1080 x 1920, satu perintah untuk mulai.</p>
    <div class="pil"><b>Dua host Live2D</b><b>Suara id-ID</b><b>AI opsional</b><b>APK Android</b></div>
  </div>
  <div class="seni">
    <svg width="380" height="380" viewBox="60 44 392 420">${panggung({
      bingkai: { x: 142, y: 64, w: 228, h: 384, r: 104, tebal: 34 },
      kepala: gambarHost, badan: gambarBadan,
    })}</svg>
  </div>
</div>`;

const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: OUT });
  console.log(`${path.relative(ROOT, OUT)} ${W}x${H}`);
} finally {
  await browser.close();
}
