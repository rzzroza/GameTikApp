// MBG vs SAWIT: dua warung 3D (Three.js) untuk TikTok LIVE. Tanpa ronde, tanpa pemenang.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let W = 1080, H = 1920;
let renderer = null, camera = null;
let game = null;
let prevSeq = 0;
let lastFeedKey = '';
let primed = false;
let hostPinnedUntil = 0;
let hostTimer = null;
let hostKey = '';
let commentTimer = null;
let commentKey = '';
let maleLife = null, femaleLife = null;
let soundOn = false;
let wakeLock = null;

// ---------- Stage scale + safe zones ----------
function dprFor() {
  return Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2.6e6 / Math.max(1, W * H)));
}
function applyStage() {
  const landscape = innerWidth > innerHeight;
  W = landscape ? 1920 : 1080;
  H = landscape ? 1080 : 1920;
  stage.dataset.layout = landscape ? 'landscape' : 'portrait';
  stage.style.width = W + 'px';
  stage.style.height = H + 'px';
  stage.style.transformOrigin = '0 0';
  const s = Math.min(innerWidth / W, innerHeight / H);
  stage.style.left = (innerWidth - W * s) / 2 + 'px';
  stage.style.top = (innerHeight - H * s) / 2 + 'px';
  stage.style.transform = `scale(${s})`;
  if (renderer) {
    renderer.setPixelRatio(dprFor());
    renderer.setSize(W, H, false);
  }
  if (camera) {
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }
}
applyStage();

if (new URLSearchParams(location.search).has('safe')) {
  const zones = [
    [0, 0, 1080, 240, 'Nama channel · penonton · top gift'],
    [0, 240, 100, 1010, 'Terpotong'],
    [980, 240, 100, 1060, 'Terpotong'],
    [0, 1250, 720, 510, 'Kotak komentar'],
    [950, 1300, 130, 460, 'Hati melayang'],
    [0, 1760, 1080, 160, 'Kolom komentar · tombol gift'],
  ];
  const layer = document.createElement('div');
  layer.className = 'safe-zones';
  layer.setAttribute('aria-hidden', 'true');
  for (const [x, y, w, h, label] of zones) {
    const box = document.createElement('div');
    box.className = 'safe-zone';
    box.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    box.textContent = label;
    layer.append(box);
  }
  stage.append(layer);
}

function playerName(name) { return String(name || 'Penonton').slice(0, 40); }

// ---------- Three.js scene ----------
const canvas = $('scene3d');
renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(dprFor());
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#13101d');
scene.fog = new THREE.Fog('#1a142b', 22, 56);

const CAM = { x: 0, y: 4.6, z: 17.5, lookX: 0, lookY: 3.0, lookZ: -1.4 };
camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 160);
camera.position.set(CAM.x, CAM.y, CAM.z);
camera.lookAt(CAM.lookX, CAM.lookY, CAM.lookZ);

function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

scene.add(new THREE.HemisphereLight(0xffe9cf, 0x231b36, 1.2));
const moonLight = new THREE.DirectionalLight(0xbcd0ff, 0.9);
moonLight.position.set(-6, 13, 4); scene.add(moonLight);
const sun = new THREE.DirectionalLight(0xffd2a0, 1.25);
sun.position.set(5, 11, 9); scene.add(sun);
const warmLight = new THREE.PointLight(0xffb35c, 46, 17, 1.8);
warmLight.position.set(-1.55, 4.1, -0.2); scene.add(warmLight);
const greenLight = new THREE.PointLight(0x9dffb2, 36, 16, 1.8);
greenLight.position.set(1.55, 4.0, -0.2); scene.add(greenLight);
const laneLight = new THREE.PointLight(0xffc06b, 20, 12, 1.8);
laneLight.position.set(0, 3.0, 2.4); scene.add(laneLight);

const matCache = new Map();
function std(color, opts = {}) {
  const key = `${color}|${opts.rough ?? .84}|${opts.metal ?? 0}|${opts.emissive ?? ''}|${opts.ei ?? 0}|${opts.opacity ?? 1}|${opts.side ?? ''}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: opts.rough ?? .84, metalness: opts.metal ?? 0,
      emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 0,
      transparent: (opts.opacity ?? 1) < 1, opacity: opts.opacity ?? 1,
      side: opts.side === 'double' ? THREE.DoubleSide : THREE.FrontSide,
    });
    matCache.set(key, m);
  }
  return m;
}
function basicMat(color, opts = {}) {
  const key = `b|${color}|${opts.fog === false ? 0 : 1}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, fog: opts.fog !== false });
    matCache.set(key, m);
  }
  return m;
}
function texMat(map, opts = {}) {
  return new THREE.MeshStandardMaterial({
    map, roughness: opts.rough ?? .86, metalness: 0,
    transparent: !!opts.transparent, alphaTest: opts.alphaTest ?? 0,
    side: opts.side === 'double' ? THREE.DoubleSide : THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 0,
  });
}
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const sphereGeo = new THREE.SphereGeometry(1, 18, 12);
const planeGeo = new THREE.PlaneGeometry(1, 1);
const cylGeo = new Map();
const capGeo = new Map();
function matOf(color, opts) { return typeof color === 'string' ? std(color, opts) : color; }
function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(boxGeo, matOf(color, opts));
  m.scale.set(w, h, d); m.position.set(x, y, z); return m;
}
function sph(r, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(sphereGeo, matOf(color, opts));
  m.scale.setScalar(r); m.position.set(x, y, z); return m;
}
function cyl(rTop, rBot, h, color, x = 0, y = 0, z = 0, seg = 16, opts) {
  const key = `${rTop}|${rBot}|${seg}`;
  let g = cylGeo.get(key);
  if (!g) { g = new THREE.CylinderGeometry(rTop, rBot, 1, seg); cylGeo.set(key, g); }
  const m = new THREE.Mesh(g, matOf(color, opts));
  m.scale.y = h; m.position.set(x, y, z); return m;
}
function cap(r, len, color, x = 0, y = 0, z = 0, opts) {
  const key = `${r}|${len}`;
  let g = capGeo.get(key);
  if (!g) { g = new THREE.CapsuleGeometry(r, len, 5, 12); capGeo.set(key, g); }
  const m = new THREE.Mesh(g, matOf(color, opts));
  m.position.set(x, y, z); return m;
}
function torus(r, tube, color, opts, arc = Math.PI * 2) {
  return new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 24, arc), matOf(color, opts));
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ---------- Environment: night sky, kampung houses, palms, ground, lanterns ----------
const skyTex = canvasTex(1024, 640, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b0918'); sky.addColorStop(0.45, '#221636');
  sky.addColorStop(0.72, '#5c2f4a'); sky.addColorStop(0.88, '#b65c3f'); sky.addColorStop(1, '#e58b4c');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const rnd = seeded(77);
  for (let i = 0; i < 150; i++) {
    const x = rnd() * w, y = rnd() * h * 0.62, r = 0.6 + rnd() * 1.6;
    g.globalAlpha = 0.35 + rnd() * 0.6; g.fillStyle = i % 4 ? '#fff4dc' : '#ffd9a0';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // moon glow + disc
  const mx = w * 0.7, my = h * 0.24;
  const glow = g.createRadialGradient(mx, my, 6, mx, my, 130);
  glow.addColorStop(0, 'rgba(255,236,190,0.5)'); glow.addColorStop(0.35, 'rgba(255,214,150,0.18)'); glow.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = glow; g.fillRect(mx - 140, my - 140, 280, 280);
  g.fillStyle = '#fff2c8'; g.beginPath(); g.arc(mx, my, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(214,170,110,0.35)';
  for (const [dx, dy, r] of [[-9, -6, 6], [8, 4, 8], [-2, 12, 4], [12, -11, 4]]) { g.beginPath(); g.arc(mx + dx, my + dy, r, 0, Math.PI * 2); g.fill(); }
  // soft clouds
  for (let i = 0; i < 10; i++) {
    const cx = rnd() * w, cy = h * (0.18 + rnd() * 0.32), rw = 60 + rnd() * 130;
    g.fillStyle = `rgba(${90 + rnd() * 50},${50 + rnd() * 30},${90 + rnd() * 40},0.1)`; g.beginPath(); g.ellipse(cx, cy, rw, 12 + rnd() * 12, 0, 0, Math.PI * 2); g.fill();
  }
});
const sky = new THREE.Mesh(new THREE.PlaneGeometry(64, 38), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
sky.position.set(0, 6.5, -28); scene.add(sky);

// --- Ground: warm stone paving with brick pattern + lane edge ---
const groundTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#3a3145'; g.fillRect(0, 0, w, h);
  const rnd = seeded(9);
  const rows = 8, cols = 4, bh = h / rows, bw = w / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh;
      const t = rnd();
      g.fillStyle = t < 0.33 ? '#463a55' : t < 0.66 ? '#51415c' : '#5a4a63';
      rr(g, x + 4, y + 4, bw - 8, bh - 8, 12); g.fill();
      g.fillStyle = 'rgba(255,220,180,0.05)'; rr(g, x + 7, y + 6, bw - 14, bh * 0.3, 8); g.fill();
    }
  }
  g.fillStyle = 'rgba(20,14,28,0.35)';
  for (let i = 0; i < 2200; i++) g.fillRect(rnd() * w, rnd() * h, 2, 2);
});
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(7, 7);
const LAYOUT = {
  mbgX: -1.55, sawitX: 1.55, stallZ: -2.6,
  pileZ: -0.2, pileRowGap: 0.86, pileColGap: 0.72,
  pileLeftX: -1.55 - 0.86, pileRightX: 1.55 + 0.86,
  crowdZ: 7.55,
};
const floor = new THREE.Mesh(new THREE.PlaneGeometry(48, 44), texMat(groundTex, { rough: .92 }));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 2); scene.add(floor);

// lane strip (warm sand) leading from crowd to the stalls
const laneTex = canvasTex(256, 512, (g, w, h) => {
  const lg = g.createLinearGradient(0, 0, 0, h);
  lg.addColorStop(0, '#6a5038'); lg.addColorStop(0.35, '#584431'); lg.addColorStop(1, '#3f3342');
  g.fillStyle = lg; g.fillRect(0, 0, w, h);
  const rnd = seeded(31);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${180 + rnd() * 50},${140 + rnd() * 40},${90 + rnd() * 40},${0.08 + rnd() * 0.14})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 3, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = 'rgba(24,18,30,0.32)'; g.fillRect(0, 0, 14, h); g.fillRect(w - 14, 0, 14, h);
});
const lane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 15), texMat(laneTex, { rough: .9 }));
lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.012, 3.2); scene.add(lane);

// low stone curb along both sides of lane
for (const x of [-2.42, 2.42]) {
  for (let i = 0; i < 6; i++) {
    const z = -3.4 + i * 2.1;
    const curb = box(0.24, 0.2, 1.9, i % 2 ? '#6b6076' : '#5d5369', x, 0.09, z, { rough: .95 });
    scene.add(curb);
  }
}

// --- Kampung houses in the back ---
function makeHouse({ x, z, w = 2.2, h = 2.1, d = 1.6, wall = '#4a3550', roof = '#6e3448', lit = true, rot = 0 }) {
  const g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = rot;
  g.add(box(w, h, d, wall, 0, h / 2, 0, { rough: .95 }));
  g.add(box(w + 0.08, 0.34, d + 0.08, '#3a2a40', 0, 0.17, 0));
  // pyramid tile roof
  const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.82, h * 0.72, 4), std(roof, { rough: .9 }));
  roofMesh.rotation.y = Math.PI / 4; roofMesh.position.y = h + h * 0.3; roofMesh.scale.z = d / w;
  g.add(roofMesh);
  g.add(box(w + 0.3, 0.14, 0.2, '#2e2236', 0, h + 0.05, d / 2 + 0.08));
  // warm windows + wooden door
  const winMat = basicMat(lit ? '#ffcf7a' : '#2a2233', { fog: false });
  for (const wx of [-w * 0.27, w * 0.27]) {
    const win = new THREE.Mesh(planeGeo, winMat);
    win.scale.set(w * 0.24, h * 0.32, 1); win.position.set(wx, h * 0.58, d / 2 + 0.011); g.add(win);
    const frame = box(w * 0.28, h * 0.036, 0.05, '#3a2a35', wx, h * 0.58, d / 2 + 0.03); g.add(frame);
    const bar = box(w * 0.036, h * 0.32, 0.05, '#3a2a35', wx, h * 0.58, d / 2 + 0.03); g.add(bar);
  }
  const door = box(w * 0.22, h * 0.48, 0.07, '#2c2033', 0, h * 0.24, d / 2 + 0.02); g.add(door);
  if (lit) {
    const porch = sph(0.08, '#ffe2a8', 0, h * 0.74, d / 2 + 0.24, { emissive: '#ffc06b', ei: 2.2 });
    g.add(porch);
  }
  // roof ridge ornament + chimney
  g.add(box(0.16, 0.5, 0.16, '#573040', w * 0.34, h + h * 0.3, -d * 0.18));
  return g;
}
scene.add(
  makeHouse({ x: -4.4, z: -12, w: 2.4, h: 2.3, d: 1.7, wall: '#4f3552', roof: '#7a3648' }),
  makeHouse({ x: 4.3, z: -12.4, w: 2.3, h: 2.0, d: 1.7, wall: '#43324d', roof: '#5d3950' }),
  makeHouse({ x: -1.35, z: -13.2, w: 1.9, h: 1.7, d: 1.4, wall: '#3d2e49', roof: '#5b3247', lit: false }),
  makeHouse({ x: 1.15, z: -13.4, w: 1.8, h: 1.5, d: 1.4, wall: '#3a3147', roof: '#4f3346', lit: false }),
);

// warung warung mini storefront silhouette in the alley gap with string lights
const alleyGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.9), basicMat('#ffbe6e', { fog: false }));
alleyGlow.position.set(0, 1.05, -13.35); scene.add(alleyGlow);
for (let i = 0; i < 5; i++) {
  const bulb = sph(0.07, '#fff0c2', -0.55 + i * 0.275, 1.85 + Math.sin(i) * 0.08, -13.2, { emissive: '#ffd68c', ei: 2.4 });
  scene.add(bulb);
}

// --- Palm trees ---
function makePalm({ x, z, h = 7.4, lean = 0.5, seed = 3, scale = 1 }) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const rnd = seeded(seed);
  const segs = 7;
  const trunkMat = '#6b4a3a';
  for (let i = 0; i < segs; i++) {
    const t = i / (segs - 1);
    const r = 0.2 - t * 0.07;
    const seg = cyl(r * 0.86, r, h / segs, i % 2 ? '#6b4a3a' : '#5c3f33', lean * t * t, (i + 0.5) * (h / segs), 0, 8, { rough: .95 });
    g.add(seg);
  }
  const crown = new THREE.Group();
  crown.position.set(lean, h + 0.1, 0);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.3;
    const droop = 0.38 + rnd() * 0.25;
    const frond = new THREE.Group();
    frond.rotation.y = a;
    const leafMat = i % 2 ? '#2c6b4a' : '#245c40';
    for (let j = 0; j < 3; j++) {
      const len = 1.35 - j * 0.18;
      const blade = sph(1, leafMat, 0, 0, 0, { rough: .82 });
      blade.scale.set(0.19 - j * 0.02, 0.045, len);
      blade.position.set(0, -droop * (j + 1) * 0.55 - 0.06, 0.62 + j * 0.62);
      blade.rotation.x = -0.35 - j * 0.34;
      frond.add(blade);
    }
    frond.add(cyl(0.035, 0.025, 2.1, '#3d5a3a', 0, -droop * 0.9, 1.0, 6).rotateX(Math.PI / 2 - 0.35));
    crown.add(frond);
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    g.add(sph(0.17, '#4a3d2c', 0, 0, 0).translateX(lean + Math.cos(a) * 0.22).translateY(h - 0.12).translateZ(Math.sin(a) * 0.22));
  }
  g.add(crown);
  g.scale.setScalar(scale);
  return g;
}
scene.add(
  makePalm({ x: -4.6, z: -7.8, h: 7.7, lean: 0.7, seed: 3, scale: 1 }),
  makePalm({ x: 4.6, z: -8.2, h: 7.4, lean: -0.7, seed: 8, scale: 1 }),
  makePalm({ x: -6.4, z: -10.5, h: 6.3, lean: 0.5, seed: 12, scale: 0.92 }),
  makePalm({ x: 6.6, z: -10.8, h: 6.1, lean: -0.5, seed: 15, scale: 0.9 }),
);

// ---------- Warung (stall) construction ----------
const FONT_DISPLAY = 'Bricolage Grotesque, Arial, sans-serif';

function awningTexture(main, stripe, accent) {
  const t = canvasTex(512, 256, (g, w, h) => {
    const n = 8, sw = w / n;
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? stripe : main; g.fillRect(i * sw, 0, sw, h); }
    // canvas weave + subtle shading for depth
    const shade = g.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(255,255,255,0.16)'); shade.addColorStop(0.55, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = shade; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2;
    for (let x = 0; x <= w; x += sw) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = accent; g.fillRect(0, h - 18, w, 10);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 8, w, 8);
  });
  return t;
}
function valanceTexture(main, stripe, accent) {
  return canvasTex(512, 96, (g, w, h) => {
    const n = 8, sw = w / n;
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? stripe : main;
      g.fillRect(i * sw, 0, sw, 46);
      g.beginPath(); g.arc(i * sw + sw / 2, 46, sw / 2 - 2, 0, Math.PI); g.fill();
    }
    g.fillStyle = accent; g.fillRect(0, 0, w, 8);
  });
}
function plankTexture(base, dark, light) {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rnd = seeded(base.length * 37 + 11);
    const planks = 4, pw = w / planks;
    for (let i = 0; i < planks; i++) {
      g.fillStyle = i % 2 ? dark : base; g.fillRect(i * pw, 0, pw, h);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(i * pw, 0, 2, h);
      g.fillStyle = light;
      for (let k = 0; k < 14; k++) g.fillRect(i * pw + 4 + rnd() * (pw - 10), rnd() * h, 1.5, 12 + rnd() * 30);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function signTexture(text, sub, bg, fg, border) {
  return canvasTex(640, 280, (g, w, h) => {
    g.fillStyle = border; g.fillRect(0, 0, w, h);
    g.fillStyle = bg; rr(g, 14, 14, w - 28, h - 28, 26); g.fill();
    g.strokeStyle = 'rgba(23,19,31,0.22)'; g.lineWidth = 5; rr(g, 28, 28, w - 56, h - 56, 18); g.stroke();
    // rays / dots accent
    g.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(56 + i * 66, 36, 7, 0, Math.PI * 2); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = fg; g.font = `800 92px ${FONT_DISPLAY}`;
    g.fillText(text, w / 2, h / 2 - 14);
    g.font = `700 34px ${FONT_DISPLAY}`; g.fillStyle = 'rgba(23,19,31,0.72)';
    g.fillStyle = fg; g.globalAlpha = 0.8;
    g.fillText(sub, w / 2, h / 2 + 66);
    g.globalAlpha = 1;
  });
}
function noteTexture(lines, bg, fg, title = '') {
  return canvasTex(384, 512, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(23,19,31,0.85)'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg; g.textAlign = 'center';
    if (title) {
      g.font = `800 46px ${FONT_DISPLAY}`; g.fillText(title, w / 2, 70);
      g.fillStyle = 'rgba(23,19,31,0.25)'; g.fillRect(40, 94, w - 80, 5);
    }
    g.fillStyle = fg;
    const startY = title ? 140 : 84;
    const step = Math.min(42, (h - startY - 24) / Math.max(1, lines.length));
    g.font = `700 32px ${FONT_DISPLAY}`;
    lines.forEach((line, i) => {
      g.fillText(line, w / 2, startY + i * step);
    });
  });
}

const MBG_MENU = ['Nasi putih', 'Ayam goreng', 'Telur balado', 'Tempe orek', 'Sayur asem', 'Sambal terasi', 'Ikan kembung', 'Tahu bacem'];
const SAWIT_ITEMS = ['Tandan segar', 'Minyak 1 L', 'Minyak 2 L', 'Minyak 5 L', 'Minyak 10 kg', 'Cangkul', 'Pisau dodos', 'Pupuk'];

function makeBambooPole(h) {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    g.add(cyl(0.062, 0.07, h / 5, i % 2 ? '#8a6b3f' : '#7a5c36', 0, (i + 0.5) * h / 5, 0, 10));
    g.add(cyl(0.082, 0.082, 0.04, '#6a4f2c', 0, i * h / 5 + 0.03, 0, 10));
  }
  return g;
}

function makeStall(side) {
  const isMbg = side === 'mbg';
  const g = new THREE.Group();
  const main = isMbg ? '#f0a23c' : '#2e9e5b';
  const dark = isMbg ? '#b96b25' : '#1f6d3e';
  const stripe = isMbg ? '#fff3dc' : '#e7f6df';
  const accent = isMbg ? '#ff5b45' : '#f2c14e';
  const woodTex = plankTexture(dark, main, 'rgba(255,255,255,0.12)');
  const wallTex = plankTexture(isMbg ? '#c98a48' : '#4a8a62', isMbg ? '#b57435' : '#3d7552', 'rgba(255,240,210,0.14)');

  // plinth
  g.add(box(3.3, 0.16, 2.3, '#4c4258', 0, 0.08, -0.05, { rough: .95 }));
  g.add(box(3.34, 0.06, 2.34, '#6a5f78', 0, 0.19, -0.05));

  // counter body with plank texture front and sides
  const counterFront = box(2.86, 1.0, 1.32, texMat(woodTex, { rough: .88 }), 0, 0.72, 0);
  g.add(counterFront);
  g.add(box(2.96, 0.12, 1.46, '#f4e8d7', 0, 1.25, 0, { rough: .72 }));
  g.add(box(2.96, 0.05, 1.5, '#d9c3a4', 0, 1.18, 0));
  // front checkered trim
  g.add(box(2.7, 0.1, 0.04, accent, 0, 1.06, 0.67));
  g.add(box(2.88, 0.1, 0.04, '#3a2d33', 0, 0.24, 0.68));
  // decorative carved panel lines
  for (let i = -3; i <= 3; i++) g.add(box(0.035, 0.78, 0.03, '#3a2d33', i * 0.4, 0.68, 0.675));

  // back wall
  const backWall = box(2.86, 2.35, 0.1, texMat(wallTex, { rough: .9 }), 0, 2.62, -0.9);
  g.add(backWall);
  g.add(box(3.0, 0.12, 0.16, '#5a3f2a', 0, 3.82, -0.9));
  g.add(box(3.0, 0.1, 0.14, '#5a3f2a', 0, 1.34, -0.9));

  // side walls (half-height) with window slats
  for (const sx of [-1.47, 1.47]) {
    g.add(box(0.1, 2.1, 1.5, texMat(wallTex, { rough: .9 }), sx, 2.42, -0.15));
    g.add(box(0.16, 0.12, 1.66, '#5a3f2a', sx, 3.5, -0.15));
  }

  // bamboo poles
  for (const [px, pz] of [[-1.42, 0.86], [1.42, 0.86], [-1.42, -0.92], [1.42, -0.92]]) {
    const pole = makeBambooPole(pz > 0 ? 3.72 : 4.05);
    pole.position.set(px, 0.18, pz); g.add(pole);
  }
  // roof beams
  g.add(box(3.05, 0.12, 0.14, '#6a4a2c', 0, 3.7, 0.86));
  g.add(box(2.95, 0.1, 0.1, '#6a4a2c', 0, 4.08, -0.92));
  for (const s of [-1, 1]) {
    const rafter = box(0.1, 0.12, 2.16, '#6a4a2c', s * 1.4, 3.96, 0.08);
    rafter.rotation.x = 0.25; g.add(rafter);
  }

  // awning (striped canvas) sloped toward the viewer
  const awn = box(3.32, 0.06, 2.14, texMat(awningTexture(main, stripe, accent), { rough: .95 }), 0, 3.86, -0.02);
  awn.rotation.x = 0.27; g.add(awn);
  // awning valance scalloped front
  const valGeo = new THREE.PlaneGeometry(3.34, 0.34);
  const valance = new THREE.Mesh(valGeo, texMat(valanceTexture(main, stripe, accent), { rough: .9, transparent: true, alphaTest: 0.35, side: 'double' }));
  valance.position.set(0, 3.5, 1.1); g.add(valance);

  // sign board on roof with wooden frame and rope lights
  const signGroup = new THREE.Group();
  signGroup.position.set(0, 4.62, 0.66);
  const signTex = signTexture(isMbg ? 'WARUNG MBG' : 'WARUNG SAWIT', isMbg ? 'GRATIS · ENAK · BERGIZI' : 'SAWIT & MINYAK · TIMBANG', main, isMbg ? '#17131f' : '#ffffff', '#17131f');
  const signBoard = box(2.64, 1.08, 0.12, '#3a2a22', 0, 0, -0.03);
  signGroup.add(signBoard);
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(2.52, 1.04), texMat(signTex, { rough: .75, emissive: 0x3a2a12, ei: 0.35 }));
  signFace.position.z = 0.045; signGroup.add(signFace);
  // bulbs around sign
  const bulbColors = isMbg ? ['#ffd166', '#ff7a59'] : ['#ffe08a', '#8cf0a6'];
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const bx = -1.34 + t * 2.68, by = 0.6 + Math.sin(t * Math.PI) * 0.12;
    signGroup.add(sph(0.055, bulbColors[i % 2], bx, by, 0.08, { emissive: bulbColors[i % 2], ei: 2.4 }));
  }
  for (const sx of [-1.38, 1.38]) {
    signGroup.add(box(0.08, 1.9, 0.08, '#6a4a2c', sx * 0.66, -0.92, -0.06));
  }
  g.add(signGroup);

  // hanging lanterns at awning corners
  for (const [lx, col] of [[-1.34, isMbg ? '#ffb347' : '#f6e27a'], [1.34, isMbg ? '#ffd166' : '#9cf0b0']]) {
    const cord = cyl(0.012, 0.012, 0.34, '#2b2233', lx, 3.34, 1.0, 6); g.add(cord);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.7, roughness: .6 }));
    lantern.scale.set(1, 1.25, 1); lantern.position.set(lx, 3.1, 1.0); g.add(lantern);
    g.add(cyl(0.09, 0.11, 0.06, '#2b2233', lx, 3.29, 1.0, 8));
    g.add(cyl(0.07, 0.05, 0.06, '#2b2233', lx, 2.9, 1.0, 8));
    const tassel = cyl(0.02, 0.03, 0.18, accent, lx, 2.81, 1.0, 6); g.add(tassel);
  }

  // string lights under awning front edge
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const bx = -1.45 + t * 2.9;
    const by = 3.44 - Math.sin(t * Math.PI) * 0.16;
    const col = i % 2 ? '#ffe9a8' : (isMbg ? '#ffb26b' : '#9ff0b4');
    g.add(sph(0.062, col, bx, by, 1.06, { emissive: col, ei: 2 }));
  }

  // picture menu / price board hung on back wall, split left/right of centre
  const boardTex = isMbg
    ? noteTexture(MBG_MENU, '#fff7e8', '#3a2a20', 'MENU HARI INI')
    : noteTexture(SAWIT_ITEMS, '#f2fbf1', '#1f4d2e', 'HARGA SAWIT');
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.72), texMat(boardTex, { rough: .85 }));
  board.position.set(0, 2.72, -0.82); g.add(board);
  g.add(box(1.62, 1.84, 0.05, '#6a4a2c', 0, 2.72, -0.85));

  // little standing A-board in front of the stall corner
  const aFrame = new THREE.Group();
  const aTex = isMbg
    ? noteTexture(['Porsi gratis', 'untuk semua', 'yang komentar', 'MBG!'], '#f0a23c', '#17131f', 'MBG')
    : noteTexture(['1 - 10 kg', 'sawit / minyak', 'Komentar', 'SAWIT!'], '#2e9e5b', '#ffffff', 'SAWIT');
  const aBoard = box(0.62, 0.86, 0.05, '#5a3f2a', 0, 0.52, 0);
  aBoard.rotation.x = -0.16; aFrame.add(aBoard);
  const aFace = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.78), texMat(aTex, { rough: .85 }));
  aFace.position.set(0, 0.53, 0.04); aFace.rotation.x = -0.16; aFrame.add(aFace);
  const aLeg = box(0.56, 0.82, 0.04, '#4a3323', 0, 0.48, -0.2);
  aLeg.rotation.x = 0.32; aFrame.add(aLeg);
  aFrame.position.set(isMbg ? -1.9 : 1.9, 0, 1.18);
  aFrame.rotation.y = isMbg ? 0.38 : -0.38;
  g.add(aFrame);

  // crates and firewood at the outer side
  const sideSign = isMbg ? -1 : 1;
  const crate = new THREE.Group();
  crate.position.set(sideSign * 1.98, 0, -0.25); crate.rotation.y = sideSign * 0.12;
  crate.add(box(0.62, 0.52, 0.62, '#8a6238', 0, 0.26, 0, { rough: .92 }));
  crate.add(box(0.68, 0.07, 0.68, '#6f4d2b', 0, 0.56, 0));
  for (const y of [0.16, 0.38]) crate.add(box(0.64, 0.04, 0.64, '#5d4126', 0, y, 0));
  if (isMbg) {
    // basket of vegetables on crate
    crate.add(cyl(0.24, 0.18, 0.2, '#c9a06a', 0, 0.7, 0, 12));
    for (let i = 0; i < 5; i++) crate.add(sph(0.1, ['#4f9a44', '#e4582f', '#f2c14e', '#7a9e3a', '#4f9a44'][i], Math.cos(i * 1.3) * 0.1, 0.84, Math.sin(i * 1.3) * 0.1));
  } else {
    // jerrycans of cooking oil
    for (let i = 0; i < 3; i++) {
      const jc = new THREE.Group();
      jc.add(box(0.2, 0.42, 0.16, '#e8b62c', 0, 0.21, 0));
      jc.add(box(0.22, 0.05, 0.18, '#c9921c', 0, 0.44, 0));
      jc.add(cyl(0.04, 0.04, 0.1, '#b58015', 0.06, 0.49, 0, 8));
      jc.position.set(-0.16 + i * 0.16, 0.6, (i % 2) * 0.16 - 0.08);
      crate.add(jc);
    }
  }
  g.add(crate);
  // gas cylinder beside counter inner side
  const gas = new THREE.Group();
  gas.position.set(-sideSign * 1.68, 0, 0.55);
  gas.add(cyl(0.2, 0.2, 0.62, '#d94f3c', 0, 0.5, 0, 14, { metal: .2, rough: .5 }));
  gas.add(cyl(0.12, 0.16, 0.16, '#a63b2e', 0, 0.87, 0, 12));
  const ring = torus(0.12, 0.025, '#3a2d33', {}); ring.position.y = 0.98; gas.add(ring);
  g.add(gas);

  // ---- counter goods ----
  const goods = new THREE.Group();
  if (isMbg) {
    // glass display case with trays of lauk
    goods.add(box(1.75, 0.04, 0.72, '#bfe0e8', 0, 1.34, 0.2, { rough: .25, metal: .1, opacity: .38 }));
    goods.add(box(1.8, 0.34, 0.06, '#bfe0e8', 0, 1.5, 0.54, { rough: .2, opacity: .35 }));
    for (const sx of [-0.87, 0.87]) goods.add(box(0.05, 0.42, 0.72, '#c9a25a', sx, 1.56, 0.2));
    goods.add(box(1.82, 0.05, 0.76, '#c9a25a', 0, 1.78, 0.2));
    const lauk = ['#a6442a', '#4f9a44', '#e0b03a', '#c06a32', '#8a4a2e', '#d9a13c'];
    for (let i = 0; i < 5; i++) {
      const tx = -0.68 + i * 0.34;
      goods.add(box(0.3, 0.05, 0.44, '#e8e2d4', tx, 1.4, 0.2, { rough: .5 }));
      for (let k = 0; k < 3; k++) goods.add(sph(0.075, lauk[(i + k) % lauk.length], tx + (k - 1) * 0.07, 1.46, 0.14 + (k % 2) * 0.1));
    }
    // big rice pot (dandang) with steam puffs
    const pot = new THREE.Group(); pot.position.set(1.08, 1.32, 0.06);
    pot.add(cyl(0.3, 0.26, 0.34, '#9aa3ad', 0, 0.17, 0, 16, { metal: .65, rough: .35 }));
    pot.add(cyl(0.32, 0.32, 0.06, '#c7ced6', 0, 0.36, 0, 16, { metal: .65, rough: .3 }));
    pot.add(sph(0.11, '#6f7780', 0, 0.42, 0, { metal: .6, rough: .35 }));
    for (const sx of [-0.34, 0.34]) pot.add(box(0.1, 0.05, 0.2, '#6f7780', sx, 0.28, 0, { metal: .5 }));
    goods.add(pot);
    // stacked plates + banana leaf + bowls + bottles of water
    for (let i = 0; i < 5; i++) {
      const plate = cyl(0.17 - i * 0.004, 0.14, 0.025, '#fff8ec', -1.18, 1.33 + i * 0.028, 0.36, 14, { rough: .5 });
      goods.add(plate);
    }
    for (let i = 0; i < 3; i++) goods.add(box(0.3, 0.03, 0.22, '#4f8a3a', -0.95 + i * 0.04, 1.34 + i * 0.035, 0.42, { rough: .8 }));
    for (let i = 0; i < 3; i++) goods.add(box(0.24, 0.34, 0.24, '#dff1f5', -1.24 + i * 0.27, 1.52, -0.36, { rough: .3, opacity: .55 }));
    for (let i = 0; i < 4; i++) goods.add(cyl(0.055, 0.07, 0.26, '#dff1f5', 0.82 + i * 0.0, 1.42, 0.52 - i * 0.14, 10, { opacity: .55, rough: .2 }));
    // hanging chicken/utensils on back wall
    goods.add(box(1.0, 0.04, 0.04, '#4a3323', -0.2, 3.42, -0.78));
    for (let i = 0; i < 4; i++) goods.add(cyl(0.02, 0.02, 0.34, '#4a3323', -0.5 + i * 0.22, 3.24, -0.78, 6));
  } else {
    // weighing scale (timbangan) on the counter
    const scale = new THREE.Group(); scale.position.set(-0.95, 1.31, 0.28);
    scale.add(box(0.5, 0.08, 0.42, '#3a2d33', 0, 0.04, 0));
    scale.add(cyl(0.04, 0.04, 0.62, '#6a6f78', 0, 0.36, 0, 8, { metal: .5 }));
    scale.add(box(0.46, 0.05, 0.06, '#6a6f78', 0, 0.66, 0, { metal: .5 }));
    for (const sx of [-0.2, 0.2]) {
      scale.add(cyl(0.015, 0.015, 0.28, '#c9ced6', sx, 0.52, 0, 6));
      const pan = cyl(0.15, 0.13, 0.04, '#b9c0c8', sx, 0.38, 0, 14, { metal: .6, rough: .4 });
      scale.add(pan);
    }
    scale.add(sph(0.08, '#f2c14e', 0, 0.7, 0.04, { metal: .3 }));
    goods.add(scale);
    // fresh fruit bunches (tandan sawit): clusters of orange/red spheres
    for (let b = 0; b < 3; b++) {
      const bunch = new THREE.Group();
      const bx = -0.35 + b * 0.52, bz = 0.16 - (b % 2) * 0.28;
      bunch.add(cyl(0.26, 0.2, 0.12, '#6d4a2c', bx, 1.35, bz, 14));
      const rnd = seeded(40 + b);
      for (let i = 0; i < 16; i++) {
        const a = rnd() * Math.PI * 2, rad = 0.08 + rnd() * 0.2;
        const col = ['#e0612a', '#c73d2c', '#f08a2b', '#a33a2a'][i % 4];
        bunch.add(sph(0.085 + rnd() * 0.02, col, bx + Math.cos(a) * rad, 1.44 + Math.sin(a * 2) * 0.05 + (0.24 - rad) * 0.3, bz + Math.sin(a) * rad));
      }
      bunch.add(sph(0.09, '#4f8a3a', bx, 1.64, bz));
      goods.add(bunch);
    }
    // cooking oil bottles and jerrycans
    for (let i = 0; i < 3; i++) {
      const jc = new THREE.Group(); jc.position.set(0.78 + i * 0.24, 1.31, 0.26 + (i % 2) * 0.12);
      jc.add(box(0.17, 0.38, 0.14, '#e8b62c', 0, 0.19, 0));
      jc.add(box(0.1, 0.1, 0.03, '#fff4c7', 0, 0.2, 0.08));
      jc.add(cyl(0.035, 0.035, 0.09, '#b58015', 0.05, 0.42, 0, 8));
      goods.add(jc);
    }
    for (let i = 0; i < 4; i++) goods.add(cyl(0.055, 0.07, 0.3, '#f6d33f', -0.3 - i * 0.0, 1.48, 0.48 - i * 0.11, 10, { opacity: .72, rough: .2 }));
    // hanging dodos knife + rope coil
    goods.add(box(0.9, 0.04, 0.04, '#4a3323', 0.25, 3.42, -0.78));
    const blade = box(0.1, 0.5, 0.03, '#c9ced6', 0.0, 3.15, -0.77, { metal: .6, rough: .35 }); blade.rotation.z = 0.2; goods.add(blade);
    goods.add(torus(0.1, 0.03, '#c9a25a', { rough: .9 }).translateZ(-0.75).translateY(3.2));
  }
  g.add(goods);

  // stored sacks under counter / beside stall
  for (let i = 0; i < 2; i++) {
    const sack = new THREE.Group();
    sack.position.set((isMbg ? 1 : -1) * 1.08 + i * 0.46, 0, 1.02);
    sack.add(box(0.44, 0.4, 0.36, isMbg ? '#e9d8b8' : '#efe3c2', 0, 0.22, 0, { rough: .95 }));
    sack.add(sph(0.16, isMbg ? '#d9c49c' : '#decfa8', 0, 0.42, 0));
    sack.rotation.y = i * 0.3 - 0.1;
    g.add(sack);
  }

  return g;
}
const mbgStall = makeStall('mbg');
mbgStall.position.set(LAYOUT.mbgX, 0, LAYOUT.stallZ);
const sawitStall = makeStall('sawit');
sawitStall.position.set(LAYOUT.sawitX, 0, LAYOUT.stallZ);
scene.add(mbgStall, sawitStall);

// ---------- Characters, shadows, name tags ----------
const shadowTex = canvasTex(128, 128, (g, w, h) => {
  const grad = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
  grad.addColorStop(0, 'rgba(8,5,16,0.62)'); grad.addColorStop(0.65, 'rgba(8,5,16,0.3)'); grad.addColorStop(1, 'rgba(8,5,16,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, fog: false });
function blobShadow(w, d, x, z, y = 0.025) {
  const m = new THREE.Mesh(planeGeo, shadowMat);
  m.rotation.x = -Math.PI / 2; m.scale.set(w, d, 1); m.position.set(x, y, z);
  return m;
}
scene.add(blobShadow(5.0, 3.6, LAYOUT.mbgX, LAYOUT.stallZ + 0.1), blobShadow(5.0, 3.6, LAYOUT.sawitX, LAYOUT.stallZ + 0.1));

function makePerson({ shirt, apron, hat = 'none', skin = '#efc39d', pants = '#2b2438', hair = '#2a1f24', accent = '#ffd166' }) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  // legs and sandals
  for (const sx of [-0.18, 0.18]) {
    body.add(cap(0.13, 0.55, pants, sx, 0.62, 0));
    body.add(box(0.26, 0.12, 0.42, '#26202f', sx, 0.08, 0.06));
    body.add(box(0.24, 0.04, 0.3, '#c9a25a', sx, 0.14, 0.1));
  }
  // torso, shoulders, collar
  body.add(cap(0.36, 0.56, shirt, 0, 1.56, 0));
  body.add(box(0.86, 0.18, 0.5, shirt, 0, 1.92, 0));
  body.add(cyl(0.2, 0.24, 0.14, shirt, 0, 2.06, 0, 14));
  const neck = cyl(0.12, 0.14, 0.16, skin, 0, 2.16, 0, 12); body.add(neck);
  // apron with pocket and straps
  if (apron) {
    body.add(box(0.62, 0.86, 0.06, apron, 0, 1.44, 0.345));
    body.add(box(0.4, 0.22, 0.03, apron, 0, 1.28, 0.385));
    body.add(box(0.42, 0.08, 0.03, '#d8c9b2', 0, 1.28, 0.4));
    for (const sx of [-0.22, 0.22]) body.add(box(0.07, 0.5, 0.04, apron, sx, 1.85, 0.34));
    body.add(box(0.12, 0.12, 0.03, accent, 0.16, 1.68, 0.385));
  } else {
    body.add(box(0.1, 0.7, 0.03, '#2a2238', 0, 1.6, 0.355));
    for (let i = 0; i < 3; i++) body.add(sph(0.035, accent, 0, 1.38 + i * 0.24, 0.365));
  }
  // head with hair, ears, face
  const head = new THREE.Group(); head.position.set(0, 2.52, 0); body.add(head);
  const skull = sph(0.34, skin, 0, 0, 0); skull.scale.set(1, 1.04, 0.95); head.add(skull);
  head.add(sph(0.07, skin, -0.33, -0.02, 0)); head.add(sph(0.07, skin, 0.33, -0.02, 0));
  if (hat !== 'chef') {
    const hairBack = sph(0.345, hair, 0, 0.06, -0.09); hairBack.scale.set(1.02, 0.95, 0.95); head.add(hairBack);
    head.add(box(0.52, 0.14, 0.34, hair, 0, 0.27, 0.12));
  } else {
    const fringe = sph(0.33, hair, 0, 0.16, -0.04); fringe.scale.set(1, 0.55, 0.9); head.add(fringe);
  }
  for (const sx of [-0.12, 0.12]) {
    head.add(sph(0.045, '#1c1522', sx, 0.03, 0.31));
    head.add(sph(0.022, '#ffffff', sx + 0.014, 0.048, 0.342));
    head.add(box(0.11, 0.025, 0.03, hair, sx, 0.12, 0.32));
    head.add(sph(0.06, '#f09a8e', sx * 1.9, -0.1, 0.27, { opacity: .45 }));
  }
  head.add(sph(0.05, skin, 0, -0.06, 0.35));
  const mouth = torus(0.09, 0.018, '#8c3b3b', {}, Math.PI);
  mouth.rotation.z = Math.PI; mouth.position.set(0, -0.17, 0.33); head.add(mouth);
  // hat / cap / headband
  if (hat === 'chef') {
    head.add(cyl(0.3, 0.33, 0.26, '#fffdf6', 0, 0.42, 0, 18, { rough: .8 }));
    head.add(box(0.06, 0.24, 0.04, '#e7dcc8', 0, 0.42, 0.32));
    for (const [dx, dy, r] of [[-0.2, 0.58, 0.17], [0, 0.64, 0.2], [0.2, 0.58, 0.17]]) head.add(sph(r, '#fffdf6', dx, dy, 0));
  } else if (hat === 'cap') {
    const dome = sph(0.35, shirt, 0, 0.21, 0); dome.scale.set(1, 0.62, 1); head.add(dome);
    head.add(cyl(0.23, 0.3, 0.05, shirt, 0, 0.16, 0, 16));
    const brim = box(0.5, 0.045, 0.3, shirt, 0, 0.11, 0.34); brim.rotation.x = 0.1; head.add(brim);
    head.add(sph(0.04, accent, 0, 0.42, 0));
  }
  // arms with shoulder pivots for waving / serving
  const arms = {};
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.48, 1.9, 0); body.add(shoulder);
    const upper = cap(0.125, 0.46, shirt, 0, -0.32, 0);
    const forearm = cap(0.105, 0.4, skin, 0, -0.78, 0.08);
    const hand = sph(0.125, skin, 0, -1.02, 0.12);
    shoulder.add(upper, forearm, hand);
    shoulder.rotation.z = side * 0.14;
    arms[side < 0 ? 'left' : 'right'] = shoulder;
  }
  g.userData = { body, head, arms };
  return g;
}

function tagTexture(text, bg, fg = '#ffffff') {
  return canvasTex(512, 192, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#17131f'; rr(g, 8, 22, w - 16, h - 58, 44); g.fill();
    g.fillStyle = bg; rr(g, 15, 30, w - 30, h - 76, 36); g.fill();
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 74; g.font = `800 ${size}px ${FONT_DISPLAY}`;
    while (g.measureText(text).width > w - 70 && size > 28) { size -= 4; g.font = `800 ${size}px ${FONT_DISPLAY}`; }
    g.fillText(text, w / 2, (h - 30) / 2 + 2);
    g.beginPath(); g.moveTo(w / 2 - 26, h - 40); g.lineTo(w / 2 + 26, h - 40); g.lineTo(w / 2, h - 6); g.closePath();
    g.fillStyle = '#17131f'; g.fill();
  });
}
function makeTag(text, bg, fg = '#ffffff') {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture(text, bg, fg), transparent: true, depthWrite: false }));
  sprite.scale.set(1.14, 0.4275, 1);
  sprite.userData.key = `${text}|${bg}|${fg}`;
  return sprite;
}
function setTagText(sprite, text, bg, fg = '#ffffff') {
  const key = `${text}|${bg}|${fg}`;
  if (sprite.userData.key === key) return;
  sprite.userData.key = key;
  if (sprite.material.map) sprite.material.map.dispose();
  sprite.material.map = tagTexture(text, bg, fg); sprite.material.needsUpdate = true;
}

const userX = LAYOUT.mbgX - 0.5;
const assistantX = LAYOUT.mbgX + 0.64;
const sellerX = LAYOUT.sawitX;
const FIG_Z = LAYOUT.stallZ - 0.48;

const user = makePerson({ shirt: '#d94f2b', apron: '#fff3dc', hat: 'chef', accent: '#f0a23c' });
user.position.set(userX, 0, FIG_Z);
user.rotation.y = 0.06;
scene.add(user);
const userTag = makeTag('KAMU', '#f0a23c', '#17131f');
userTag.position.set(userX, 3.58, FIG_Z + 0.1); scene.add(userTag);
scene.add(blobShadow(1.5, 1.2, userX, FIG_Z + 0.1));

const assistant = makePerson({ shirt: '#5b6ee1', apron: '#f4e8d7', hat: 'cap', accent: '#ffd166' });
assistant.position.set(assistantX, 0, FIG_Z);
assistant.rotation.y = -0.05;
assistant.visible = false;
scene.add(assistant);
const assistantTag = makeTag('ASISTEN BELUM ADA', '#5b6ee1');
assistantTag.position.set(assistantX, 3.58, FIG_Z + 0.1); scene.add(assistantTag);
const assistantShadow = blobShadow(1.2, 1.0, assistantX, FIG_Z + 0.1); assistantShadow.visible = false; scene.add(assistantShadow);
// empty-seat glow ring for the assistant slot
const assistantRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 32), new THREE.MeshBasicMaterial({ color: '#7f8df0', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
assistantRing.rotation.x = -Math.PI / 2; assistantRing.position.set(assistantX, 0.04, FIG_Z + 0.1); scene.add(assistantRing);

const seller = makePerson({ shirt: '#2e9e5b', apron: '#e7f6df', hat: 'cap', accent: '#f2c14e', skin: '#d9a67e', hair: '#22181c' });
seller.position.set(sellerX, 0, FIG_Z);
seller.rotation.y = -0.05;
seller.visible = false;
scene.add(seller);
const sellerTag = makeTag('PENJUAL SAWIT BELUM ADA', '#2e9e5b');
sellerTag.position.set(sellerX, 3.58, FIG_Z + 0.1); scene.add(sellerTag);
const sellerShadow = blobShadow(1.2, 1.0, sellerX, FIG_Z + 0.1); sellerShadow.visible = false; scene.add(sellerShadow);
const sellerRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 32), new THREE.MeshBasicMaterial({ color: '#7fe09d', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
sellerRing.rotation.x = -Math.PI / 2; sellerRing.position.set(sellerX, 0.04, FIG_Z + 0.1); scene.add(sellerRing);

// ---------- Piles: plated meals (MBG) and oil / fruit sacks (SAWIT) ----------
const PILE_COLS = 6, PILE_ROWS = 2, PILE_MAX = PILE_COLS * PILE_ROWS;
const PILE_Z = [-0.15, -0.78], PILE_DX = 0.5;
function pilePos(i) {
  const col = i % PILE_COLS, row = Math.floor(i / PILE_COLS);
  return { x: (col - (PILE_COLS - 1) / 2) * PILE_DX, z: PILE_Z[row], rot: ((i * 37) % 10 - 5) * 0.09 };
}
const mbgPile = new THREE.Group(); mbgPile.position.set(LAYOUT.mbgX, 0, 0); scene.add(mbgPile);
const sawitPile = new THREE.Group(); sawitPile.position.set(LAYOUT.sawitX, 0, 0); scene.add(sawitPile);
const mbgItems = [], sawitItems = [];
for (let i = 0; i < PILE_MAX; i++) {
  const p = new THREE.Group();
  const platter = cyl(0.24, 0.19, 0.035, '#fff6e8', 0, 0.03, 0, 18, { rough: .55 });
  const leaf = box(0.3, 0.02, 0.32, '#4f8a3a', 0, 0.055, 0, { rough: .8 });
  const rice = sph(0.13, '#fffdf4', 0, 0.11, 0); rice.scale.set(1.1, 0.75, 1.1);
  const lauk = sph(0.085, ['#b5522b', '#d89a2b', '#6a9a3a', '#a33d2a'][i % 4], 0.05, 0.17, 0.04);
  const garnish = sph(0.04, '#4f9a44', -0.1, 0.1, 0.08);
  p.add(platter, leaf, rice, lauk, garnish);
  const pos = pilePos(i);
  p.position.set(pos.x, 0, pos.z); p.rotation.y = pos.rot;
  p.visible = false; p.scale.setScalar(0.001);
  mbgPile.add(p);
  mbgItems.push({ g: p, target: 0.001, bounce: 0, base: p.position.y });
}
for (let i = 0; i < PILE_MAX; i++) {
  const p = new THREE.Group();
  if (i % 3 === 0) {
    // fresh fruit bunch (tandan sawit)
    p.add(cyl(0.22, 0.17, 0.12, '#6d4a2c', 0, 0.06, 0, 14));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + i;
      p.add(sph(0.075, ['#e0612a', '#c73d2c', '#f08a2b'][(k + i) % 3], Math.cos(a) * 0.12, 0.16 + (k % 3) * 0.05, Math.sin(a) * 0.12));
    }
    p.add(sph(0.06, '#4f8a3a', 0, 0.28, 0));
  } else if (i % 3 === 1) {
    // cooking-oil jerrycan
    p.add(box(0.3, 0.5, 0.24, '#e8b62c', 0, 0.25, 0, { rough: .55 }));
    p.add(box(0.16, 0.16, 0.02, '#fff4c7', 0, 0.26, 0.125));
    p.add(box(0.32, 0.07, 0.26, '#c9921c', 0, 0.5, 0));
    p.add(cyl(0.06, 0.06, 0.1, '#b58015', 0.08, 0.56, 0, 10));
    p.add(cyl(0.04, 0.04, 0.04, '#a06d10', -0.08, 0.55, 0, 8));
  } else {
    // burlap sack of sawit with green leaf tie
    p.add(cyl(0.2, 0.25, 0.46, '#d9c08c', 0, 0.23, 0, 14, { rough: .96 }));
    p.add(cyl(0.15, 0.2, 0.14, '#c9ae78', 0, 0.5, 0, 14));
    const tie = torus(0.155, 0.025, '#7a5c36', {}); tie.rotation.x = Math.PI / 2; tie.position.y = 0.45; p.add(tie);
    p.add(sph(0.09, '#4f8a3a', 0, 0.6, 0));
    for (let k = 0; k < 3; k++) p.add(sph(0.06, k % 2 ? '#e0612a' : '#c73d2c', (k - 1) * 0.1, 0.58, 0.1));
  }
  const pos = pilePos(i);
  p.position.set(pos.x, 0, pos.z); p.rotation.y = pos.rot;
  p.visible = false; p.scale.setScalar(0.001);
  sawitPile.add(p);
  sawitItems.push({ g: p, target: 0.001, bounce: 0, base: p.position.y });
}

// ---------- Crowd silhouettes at the bottom ----------
const crowd = new THREE.Group();
const crowdPeople = [];
{
  const rnd = seeded(202);
  const rows = [
    { z: 7.45, y: 0, cols: 11, spread: 7.4, scale: 0.98 },
    { z: 8.35, y: 0, cols: 9, spread: 6.4, scale: 1.18 },
  ];
  const darkShirts = ['#332b49', '#3b3152', '#2e2742', '#443657', '#37304a'];
  for (const row of rows) {
    for (let i = 0; i < row.cols; i++) {
      const t = row.cols > 1 ? i / (row.cols - 1) : 0.5;
      const x = (t - 0.5) * row.spread + (rnd() - 0.5) * 0.32;
      const g = new THREE.Group();
      const s = row.scale * (0.9 + rnd() * 0.2);
      g.position.set(x, row.y, row.z + (rnd() - 0.5) * 0.25);
      g.rotation.y = (0.5 - t) * 0.7; // face inward toward the stage
      const shirt = darkShirts[i % darkShirts.length];
      g.add(cap(0.24 * s, 0.42 * s, shirt, 0, 0.7 * s, 0));
      g.add(box(0.72 * s, 0.16 * s, 0.34 * s, shirt, 0, 1.16 * s, 0));
      g.add(cyl(0.13 * s, 0.14 * s, 0.2 * s, '#2a2238', 0, 1.2 * s, 0, 8));
      const hd = sph(0.24 * s, '#3d3352', 0, 1.46 * s, 0); hd.scale.set(1, 1.05, 0.95); g.add(hd);
      g.add(sph(0.25 * s, '#251e34', 0, 1.52 * s, -0.03));
      // raised phone / glow stick for some
      if (i % 3 !== 0) {
        const side = i % 2 ? 1 : -1;
        const arm = new THREE.Group(); arm.position.set(side * 0.32 * s, 1.1 * s, 0.05); arm.rotation.z = -side * 0.5; arm.rotation.x = -0.35;
        arm.add(cap(0.07 * s, 0.42 * s, shirt, 0, 0.26 * s, 0));
        const phone = box(0.13 * s, 0.22 * s, 0.02 * s, '#dff6ff', side * 0.34 * s, 0.62 * s, 0.16 * s, { emissive: '#bde9ff', ei: 1.5 });
        arm.add(phone);
        if (i % 5 === 0) arm.add(sph(0.055 * s, '#dff8ff', 0, 0.62 * s, 0.26 * s, { emissive: '#bfe8ff', ei: 2 }));
        g.add(arm);
      }
      g.userData.phase = rnd() * Math.PI * 2; g.userData.baseY = row.y; g.userData.amp = 0.05 + rnd() * 0.06;
      crowd.add(g); crowdPeople.push(g);
    }
  }
}
scene.add(crowd);

// ---------- Bunting flags across the kampung lane ----------
function buntingStrip(width, colorSets, seed) {
  const tex = canvasTex(1024, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#d9c3a4'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, 16); g.quadraticCurveTo(w / 2, 34, w, 16); g.stroke();
    const rnd = seeded(seed);
    const n = colorSets.length;
    const fw = w / (n * 1.04);
    for (let i = 0; i < n; i++) {
      const x = i * (w / n) + 6, top = 16 - Math.sin((i / n) * Math.PI) * -14;
      const col = colorSets[i % colorSets.length];
      g.fillStyle = col;
      g.beginPath(); g.moveTo(x, top); g.lineTo(x + fw, top); g.lineTo(x + fw / 2, top + 88 + rnd() * 16); g.closePath(); g.fill();
      g.fillStyle = 'rgba(23,19,31,0.2)';
      g.beginPath(); g.moveTo(x + fw * 0.62, top); g.lineTo(x + fw, top); g.lineTo(x + fw / 2, top + 88 + rnd() * 16); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x + 5, top + 4, fw - 10, 8);
    }
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.135), texMat(tex, { rough: .9, transparent: true, alphaTest: 0.35, side: 'double' }));
  return mesh;
}
const flagColors = ['#f0a23c', '#fff3dc', '#2e9e5b', '#ff5b45', '#f2c14e', '#e7f6df'];
const buntingA = buntingStrip(11.2, flagColors, 5); buntingA.position.set(0, 6.35, -5.6); scene.add(buntingA);
const buntingB = buntingStrip(12.6, flagColors, 11); buntingB.position.set(0, 6.95, -8.8); scene.add(buntingB);
// flag poles holding the buntings
for (const [px, pz, ph] of [[-5.6, -5.6, 6.9], [5.6, -5.6, 6.9], [-6.3, -8.8, 7.5], [6.3, -8.8, 7.5]]) {
  const pole = makeBambooPole(ph); pole.position.set(px, 0, pz); pole.scale.setScalar(0.78); scene.add(pole);
}

// ---------- Light particles, steam, and event pops ----------
const pops = [];
const popGeo = new THREE.SphereGeometry(1, 10, 8);
function spawnPop(x, z, color, count = 10) {
  if (reduceMotion.matches) return;
  for (let i = 0; i < count && pops.length < 64; i++) {
    const m = new THREE.Mesh(popGeo, basicMat(color, { fog: false }));
    m.position.set(x + (Math.random() - .5) * 1.1, 1.7 + Math.random() * 1.4, z + (Math.random() - .5) * 0.8);
    const s = 0.055 + Math.random() * 0.06;
    m.scale.setScalar(s);
    m.userData = { vy: 1.9 + Math.random() * 1.6, vx: (Math.random() - .5) * 0.6, vz: (Math.random() - .5) * 0.4, life: 1.1 + Math.random() * .5, max: 1.3, base: s };
    scene.add(m);
    pops.push(m);
  }
}
function spawnBurst(x, z, colors, count = 22) {
  if (reduceMotion.matches) return;
  for (let i = 0; i < count && pops.length < 64; i++) {
    const color = colors[i % colors.length];
    const m = new THREE.Mesh(popGeo, basicMat(color, { fog: false }));
    const a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * 0.5;
    m.position.set(x + Math.cos(a) * r, 1.8 + Math.random() * 1.2, z + Math.sin(a) * r);
    const s = 0.06 + Math.random() * 0.07;
    m.scale.setScalar(s);
    m.userData = { vy: 2.2 + Math.random() * 2.0, vx: Math.cos(a) * 1.2, vz: Math.sin(a) * 0.9, life: 1.25 + Math.random() * .5, max: 1.5, base: s };
    scene.add(m);
    pops.push(m);
  }
}
// steam puffs above MBG rice pot
const steam = [];
{
  const steamMat = new THREE.MeshBasicMaterial({ color: '#fff8e8', transparent: true, opacity: 0.35, depthWrite: false, fog: false });
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(sphereGeo, steamMat.clone());
    m.position.set(LAYOUT.mbgX + 1.08 + (i - 2) * 0.1, 3.55 + i * 0.16, LAYOUT.stallZ - 0.58);
    m.scale.setScalar(0.11 + i * 0.03);
    m.userData = { phase: i / 5, x: LAYOUT.mbgX + 1.08 };
    scene.add(m); steam.push(m);
  }
}
// floating dust / fireflies in the night air (bounded)
const fireflies = [];
{
  const rnd = seeded(404);
  const fm = new THREE.MeshBasicMaterial({ color: '#ffd784', transparent: true, opacity: 0.75, fog: false });
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(popGeo, fm);
    const s = 0.025 + rnd() * 0.03;
    m.scale.setScalar(s);
    m.position.set((rnd() - 0.5) * 8.5, 0.8 + rnd() * 4.2, -4.5 + rnd() * 5.5);
    m.userData = { phase: rnd() * Math.PI * 2, baseX: m.position.x, baseY: m.position.y, baseZ: m.position.z, s };
    scene.add(m); fireflies.push(m);
  }
}


// ---------- Hosts, sound, TTS ----------
function setHost(state, text) {
  const key = `${state}|${text}`;
  if (key === hostKey) return;
  hostKey = key;
  stage.dataset.host = state;
  $('hostGameBubble').textContent = text;
}
function pinHost(state, text, ms = 2600) {
  setHost(state, text);
  hostPinnedUntil = Date.now() + ms;
  clearTimeout(hostTimer);
  hostTimer = setTimeout(() => { hostPinnedUntil = 0; hostKey = ''; updateHost(); }, ms);
}
function updateHost() {
  if (Date.now() < hostPinnedUntil) return;
  if (!game) { setHost('idle', 'Halo! Komentar apa saja dapat jatah gratis.'); return; }
  if (game.paused) { setHost('idle', 'Game sedang dijeda.'); return; }
  const a = game.assistant?.name;
  const s = game.sawitSeller?.name;
  const line = a || s
    ? `Asisten: ${a || 'belum ada'} · Penjual SAWIT: ${s || 'belum ada'}`
    : 'Ketik mbg atau sawit di komentar untuk ikut warung!';
  setHost('idle', line);
}
function setCommentHost(state, text, ms = 3200) {
  const key = `${state}|${text}`;
  if (key === commentKey) return;
  clearTimeout(commentTimer);
  commentKey = key;
  stage.dataset.comment = state;
  $('hostCommentBubble').textContent = text;
  if (ms) commentTimer = setTimeout(() => { if (commentKey === key) { commentKey = ''; stage.dataset.comment = 'idle'; $('hostCommentBubble').textContent = 'Tulis komentar, nanti kubacakan ya.'; } }, ms);
}

function attachHostLife() {
  if (!window.HostLife?.attach) return;
  for (const [sel, min, span] of [['.host-game .host-breathe', 3.1, 1.3], ['.host-comment .comment-breathe', 3.3, 1.3]]) {
    const el = document.querySelector(sel);
    if (!el || el.dataset.breath) continue;
    el.dataset.breath = '1';
    el.style.animationDuration = `${(min + Math.random() * span).toFixed(2)}s`;
    el.style.animationDelay = `${(-Math.random() * 2).toFixed(2)}s`;
  }
  if (!maleLife) {
    maleLife = HostLife.attach(document.querySelector('.host-game .host-breathe'), {
      kind: 'male', gestureEl: $('hostMotion'),
      getVoiceProfile: () => (Live.settings?.gameHostVoice === 'female' ? 'female' : 'male'),
    });
  }
  if (!femaleLife) {
    femaleLife = HostLife.attach(document.querySelector('.host-comment .comment-breathe'), {
      kind: 'female', gestureEl: $('hostCommentMotion'),
      getVoiceProfile: () => (Live.settings?.commentHostVoice === 'male' ? 'male' : 'female'),
    });
  }
}
function sfx(name, opts) { try { Kit.audio?.sfx(name, opts); } catch {} }
let targetFps = 60;
function applyFps(values = Live.settings || {}) {
  const n = Number(values.fpsTarget);
  targetFps = [30, 60, 90, 120].includes(n) ? n : 60;
}
function applyAudioSettings(values = Live.settings || {}) {
  applyFps(values);
  try {
    VoiceFX.setSettings({
      voiceFx: values.voiceFx !== false,
      voiceSoftness: Number(values.voiceSoftness ?? 70),
      voiceVolume: Number(values.voiceVolume ?? 90),
    });
  } catch {}
  try { Kit.audio?.configure(values, Live.theme?.sounds || {}); } catch {}
}
function playTts(ev) {
  if (!ev?.url || Live.muted) return;
  const commentSide = ev.about === 'chat' || ev.about === 'gift';
  const profile = commentSide
    ? (Live.settings?.commentHostVoice === 'male' ? 'male' : 'female')
    : (Live.settings?.gameHostVoice === 'female' ? 'female' : 'male');
  try { VoiceFX.enqueue(ev.url, { profile }); } catch {}
}

// ---------- Render game state ----------
function setTicker(text, bump = false) {
  const el = $('ticker');
  if (!el) return;
  if (el.textContent !== text) el.textContent = text;
  if (bump && !reduceMotion.matches) {
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }
}

function setPileMore(el, extra) {
  if (!el) return;
  el.hidden = extra <= 0;
  if (extra > 0) el.textContent = `+${extra} lagi`;
}

function render() {
  if (!game) return;
  const mbg = game.stalls?.mbg || { items: 0, menus: {} };
  const sawit = game.stalls?.sawit || { items: 0, kg: 0, weights: {} };
  $('mbgCount').textContent = String(mbg.items || 0);
  $('sawitCount').textContent = String(sawit.items || 0);
  $('sawitKg').textContent = `${sawit.kg || 0} kg`;

  const mbgEntries = Object.entries(mbg.menus || {});
  $('mbgLast').textContent = mbgEntries.length
    ? mbgEntries.sort((a, b) => b[1] - a[1])[0][0]
    : 'Belum ada menu';
  const sawitEntries = Object.entries(sawit.weights || {});
  $('sawitLast').textContent = sawitEntries.length
    ? sawitEntries.sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} x ${k} kg`)[0]
    : 'Belum ada sawit';

  $('assistantName').textContent = game.assistant ? playerName(game.assistant.name) : 'Belum ada';
  $('sellerName').textContent = game.sawitSeller ? playerName(game.sawitSeller.name) : 'Belum ada';
  $('pausedBadge').hidden = !game.paused;
  stage.dataset.paused = game.paused ? 'yes' : 'no';

  const hasAssistant = Boolean(game.assistant);
  const hasSeller = Boolean(game.sawitSeller);
  assistant.visible = hasAssistant;
  assistantShadow.visible = hasAssistant;
  assistantRing.visible = !hasAssistant;
  seller.visible = hasSeller;
  sellerShadow.visible = hasSeller;
  sellerRing.visible = !hasSeller;
  setTagText(assistantTag, hasAssistant ? playerName(game.assistant.name).toUpperCase().slice(0, 14) : 'ASISTEN BELUM ADA', '#5b6ee1');
  setTagText(sellerTag, hasSeller ? playerName(game.sawitSeller.name).toUpperCase().slice(0, 14) : 'PENJUAL SAWIT BELUM ADA', '#2e9e5b');

  // Piles reflect current count, capped for performance
  const totalMenu = Object.values(mbg.menus || {}).reduce((a, b) => a + b, 0);
  const nMenu = Math.min(PILE_MAX, totalMenu);
  mbgItems.forEach((it, i) => {
    const on = i < nMenu;
    if (on && it.target < 0.5) it.bounce = 1;
    it.target = on ? 1 : 0.001;
  });
  const totalSawit = sawit.items || 0;
  const nSawit = Math.min(PILE_MAX, totalSawit);
  sawitItems.forEach((it, i) => {
    const on = i < nSawit;
    if (on && it.target < 0.5) it.bounce = 1;
    it.target = on ? 1 : 0.001;
  });
  setPileMore($('mbgMore'), totalMenu - PILE_MAX);
  setPileMore($('sawitMore'), totalSawit - PILE_MAX);

  // New recent entries drive ticker, SFX, pops
  const recent = game.recent || [];
  const newest = recent[recent.length - 1];
  if (newest && newest.seq !== prevSeq) {
    const fresh = recent.filter((r) => r.seq > prevSeq);
    prevSeq = newest.seq;
    const last = fresh[fresh.length - 1];
    if (last) {
      const side = last.side === 'mbg' ? 'MBG' : 'SAWIT';
      setTicker(`${playerName(last.user)} dapat ${last.label} untuk Warung ${side}`, true);
      if (last.side === 'mbg') {
        spawnBurst(LAYOUT.mbgX, LAYOUT.stallZ + 2.1, ['#f0a23c', '#fff3dc', '#ff5b45', '#f2c14e']);
        userBounce = 1; userWave = 1;
        pinHost(last.action === 'gift' ? 'gift' : 'mbg', `${playerName(last.user)} kirim ${last.label}! Warung MBG dapat porsi!`);
        sfx(last.action === 'gift' ? 'rose' : 'vote', { volume: 0.6 });
        maleLife?.pulse(last.action === 'gift' ? 'thanks' : 'wave');
      } else {
        spawnBurst(LAYOUT.sawitX, LAYOUT.stallZ + 2.1, ['#2e9e5b', '#f2c14e', '#e7f6df', '#ff5b45']);
        if (hasSeller) { sellerBounce = 1; sellerWave = 1; }
        pinHost(last.action === 'gift' ? 'gift' : 'sawit', `${playerName(last.user)} kirim ${last.label}! Warung SAWIT dapat sawit!`);
        sfx(last.action === 'gift' ? 'heart' : 'click', { volume: 0.6 });
        maleLife?.pulse(last.action === 'gift' ? 'thanks' : 'wave');
      }
    }
  } else if (newest) {
    prevSeq = newest.seq;
  }
  const feedTop = game.feed?.[0];
  const feedKey = feedTop ? `${feedTop.at}|${feedTop.kind}|${feedTop.text}` : '';
  if (feedTop && (feedTop.kind === 'role' || feedTop.kind === 'sabotage') && feedKey !== lastFeedKey) {
    lastFeedKey = feedKey;
    setTicker(feedTop.text, true);
    if (feedTop.kind === 'sabotage') {
      sfx('hit'); pinHost('gift', feedTop.text);
      spawnBurst(LAYOUT.mbgX, LAYOUT.stallZ + 2.1, ['#ff5b45', '#f2c14e'], 14);
      userBounce = 1;
    }
    if (feedTop.kind === 'role') { assistantWave = 1; sellerWave = 1; }
  } else if (!feedTop) lastFeedKey = '';
  updateHost();
}

function setGame(next) {
  if (!next || !next.stalls) return;
  game = next;
  if (!primed) {
    primed = true;
    prevSeq = game.seq || 0;
    const f = game.feed?.[0];
    if (f && (f.kind === 'role' || f.kind === 'sabotage')) lastFeedKey = `${f.at}|${f.kind}|${f.text}`;
  }
  render();
}

// ---------- Animation loop (pauses in hidden tab) ----------
let raf = 0;
let lastT = 0;
let lastRender = 0;
let clockT = 0;
let userBounce = 0, assistantBounce = 0, sellerBounce = 0;
let userWave = 0, assistantWave = 0, sellerWave = 0;

function animatePerson(g, bounce, wave, phase) {
  if (!g.visible) return;
  const st = g.userData;
  const still = reduceMotion.matches;
  const bounceLift = still ? 0 : Math.abs(Math.sin(clockT * 8 + phase)) * bounce * 0.16;
  const bob = still ? 0 : Math.sin(clockT * 1.8 + phase) * 0.045;
  st.body.position.y = bob + bounceLift;
  st.head.rotation.y = still ? 0 : Math.sin(clockT * 0.85 + phase) * 0.2;
  st.head.rotation.z = still ? 0 : Math.sin(clockT * 1.3 + phase * 2) * 0.04 - wave * 0.08;
  const idle = still ? 0 : Math.sin(clockT * 1.6 + phase) * 0.045;
  st.arms.left.rotation.z = -0.14 - idle;
  st.arms.right.rotation.z = 0.14 + idle + (still ? 0 : wave * (0.95 + Math.sin(clockT * 9) * 0.32));
  st.arms.right.rotation.x = still ? 0 : -wave * 0.22;
}
function animatePiles(items, dt) {
  for (const it of items) {
    const g = it.g;
    const cur = g.scale.x;
    const speed = reduceMotion.matches ? 1 : Math.min(1, dt * 12);
    let next = cur + (it.target - cur) * speed;
    let lift = 0;
    if (it.bounce > 0) {
      it.bounce = Math.max(0, it.bounce - dt * 2.4);
      const p = Math.sin(it.bounce * Math.PI);
      next *= 1 + p * 0.28;
      lift = p * 0.26;
    }
    g.scale.setScalar(Math.max(0.001, next));
    g.position.y = lift;
    g.visible = next > 0.02;
  }
}
function frame(t) {
  raf = 0;
  if (document.hidden) return;
  const minGap = 1000 / targetFps;
  if (lastRender && t - lastRender < minGap - 0.5) { raf = requestAnimationFrame(frame); return; }
  const dt = lastRender ? Math.min(0.1, (t - lastRender) / 1000) : 0.016;
  lastRender = t;
  lastT = t;
  clockT += dt;
  const still = reduceMotion.matches;

  const decay = dt * 2.2;
  userBounce = Math.max(0, userBounce - decay);
  assistantBounce = Math.max(0, assistantBounce - decay);
  sellerBounce = Math.max(0, sellerBounce - decay);
  userWave = Math.max(0, userWave - dt * 1.15);
  assistantWave = Math.max(0, assistantWave - dt * 1.15);
  sellerWave = Math.max(0, sellerWave - dt * 1.15);
  animatePerson(user, userBounce, userWave, 0);
  animatePerson(assistant, assistantBounce, assistantWave, 1.7);
  animatePerson(seller, sellerBounce, sellerWave, 3.1);

  // gentle stall + bunting sway
  mbgStall.rotation.z = still ? 0 : Math.sin(clockT * 0.8) * 0.003;
  sawitStall.rotation.z = still ? 0 : -Math.sin(clockT * 0.8) * 0.003;
  buntingA.rotation.z = still ? 0 : Math.sin(clockT * 0.9) * 0.012;
  buntingB.rotation.z = still ? 0 : Math.sin(clockT * 0.7 + 1) * 0.014;
  warmLight.intensity = 46 + (still ? 0 : Math.sin(clockT * 2.1) * 5);
  greenLight.intensity = 36 + (still ? 0 : Math.sin(clockT * 1.7 + 1.2) * 4);

  // unused role slots pulse softly
  const ringPulse = still ? 0.5 : 0.42 + Math.sin(clockT * 2.4) * 0.2;
  assistantRing.material.opacity = ringPulse;
  sellerRing.material.opacity = ringPulse;
  assistantRing.scale.setScalar(still ? 1 : 1 + Math.sin(clockT * 2.4) * 0.08);
  sellerRing.scale.setScalar(still ? 1 : 1 + Math.sin(clockT * 2.4 + 1) * 0.08);

  animatePiles(mbgItems, dt);
  animatePiles(sawitItems, dt);

  // steam above the rice pot
  for (const m of steam) {
    if (still) { m.position.y = 3.55; m.material.opacity = 0.2; m.scale.setScalar(0.16); continue; }
    const u = m.userData;
    u.phase = (u.phase + dt * 0.22) % 1;
    m.position.y = 3.45 + u.phase * 1.15;
    m.position.x = u.x + Math.sin(u.phase * 5 + m.id) * 0.09;
    m.scale.setScalar(0.1 + u.phase * 0.24);
    m.material.opacity = Math.sin(u.phase * Math.PI) * 0.34;
  }
  // fireflies drift
  for (const m of fireflies) {
    if (still) continue;
    const u = m.userData;
    m.position.x = u.baseX + Math.sin(clockT * 0.5 + u.phase) * 0.55;
    m.position.y = u.baseY + Math.sin(clockT * 0.9 + u.phase * 1.7) * 0.4;
    m.position.z = u.baseZ + Math.cos(clockT * 0.4 + u.phase) * 0.35;
    m.scale.setScalar(u.s * (0.7 + Math.sin(clockT * 2.6 + u.phase) * 0.35));
  }
  // crowd sway
  if (!still) {
    for (const p of crowdPeople) {
      const u = p.userData;
      p.position.y = u.baseY + Math.abs(Math.sin(clockT * 1.5 + u.phase)) * u.amp;
      p.rotation.z = Math.sin(clockT * 1.1 + u.phase) * 0.035;
    }
  }

  // particle pops
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i];
    p.userData.life -= dt;
    if (p.userData.life <= 0) { scene.remove(p); pops.splice(i, 1); continue; }
    p.position.x += p.userData.vx * dt;
    p.position.z += p.userData.vz * dt;
    p.position.y += p.userData.vy * dt;
    p.userData.vy -= 2.6 * dt;
    p.scale.setScalar(Math.max(0.01, p.userData.base * Math.sin(Math.min(1, p.userData.life / p.userData.max) * Math.PI)));
  }

  // camera breathe
  if (still) {
    camera.position.set(CAM.x, CAM.y, CAM.z);
    camera.lookAt(CAM.lookX, CAM.lookY, CAM.lookZ);
  } else {
    camera.position.x = CAM.x + Math.sin(clockT * 0.22) * 0.2;
    camera.position.y = CAM.y + Math.sin(clockT * 0.36) * 0.07;
    camera.lookAt(CAM.lookX + camera.position.x * 0.3, CAM.lookY, CAM.lookZ);
  }
  renderer.render(scene, camera);
  raf = requestAnimationFrame(frame);
}
function startLoop() {
  if (raf || document.hidden) return;
  lastT = 0;
  lastRender = 0;
  raf = requestAnimationFrame(frame);
}
function stopLoop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

// ---------- Live wiring ----------
function onReady(msg) {
  if (msg?.game) setGame(msg.game);
  else if (Live.game) setGame(Live.game);
  applyAudioSettings();
  attachHostLife();
  try { Kit.audio?.init(); } catch {}
  if (Live.muted) $('startBtn').hidden = true;
  startLoop();
}
Live.on('ready', onReady);
if (Live.connected) onReady({ game: Live.game });
Live.on('settings', (values) => applyAudioSettings(values));
Live.on('game', (next) => setGame(next));
Live.on('tts', (ev) => { if (ev?.url) playTts(ev); });

Live.on('chat', (ev) => {
  if (Live.settings?.hostComment !== false) {
    const name = playerName(ev.user?.name);
    const text = String(ev.text || '').slice(0, 70);
    if (text) setCommentHost('talk', `${name}: ${text}`);
    femaleLife?.pulse('ask');
  }
});
Live.on('gift', (ev) => {
  if (ev?.kind !== 'gift') return;
  const name = playerName(ev.user?.name);
  const gift = ev.gift?.name || ev.label || 'hadiah';
  setCommentHost('gift', `${name} kirim ${gift}! Terima kasih.`, 3600);
  femaleLife?.pulse('thanks');
  sfx('coin', { volume: 0.5 });
});
Live.on('reset', () => { prevSeq = 0; lastFeedKey = ''; });

// ---------- Start button ----------
const btn = $('startBtn');
function unlockSound() {
  if (Live.muted) return;
  soundOn = true;
  try { Kit.audio?.init(); Kit.audio?.music(true); } catch {}
  try { VoiceFX.unlock(); } catch {}
}
async function goFullscreen() {
  if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {}
}
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch {}
}
btn.addEventListener('click', async () => {
  unlockSound();
  await goFullscreen();
  await keepAwake();
  btn.textContent = 'Layar penuh dan suara aktif';
  btn.classList.add('gone');
});
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) { btn.classList.add('gone'); return; }
  btn.classList.remove('gone');
  btn.textContent = soundOn ? 'Layar penuh lagi' : 'Layar penuh + suara';
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopLoop(); }
  else {
    startLoop();
    if (soundOn) {
      try { Kit.audio?.music(true); } catch {}
      try { VoiceFX.unlock(); } catch {}
      keepAwake();
    }
  }
});
window.addEventListener('resize', applyStage);
window.addEventListener('orientationchange', () => setTimeout(applyStage, 200));
startLoop();
