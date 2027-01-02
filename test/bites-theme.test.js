import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTheme, listThemes, settingValues, redactSettings } from '../src/themes.js';
import { naturalProsody, voiceFor } from '../src/core/voice.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'themes', 'bites');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

test('bites: tema dimuat sebagai Live2D dengan dua host', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  assert.equal(theme.id, 'bites');
  assert.equal(theme.width, 1080);
  assert.equal(theme.height, 1920);
  assert.equal(theme.scene.renderer, 'live2d');
  assert.equal(theme.hosts.length, 2, 'harus ada dua host');
  const ids = theme.hosts.map((h) => h.id);
  assert.deepEqual(ids, ['arian', 'lucian']);
  for (const h of theme.hosts) {
    assert.match(h.model, /\.model3\.json$/, `${h.id} harus menunjuk model3.json`);
    assert.ok(h.x > 0 && h.x < 1, `${h.id} x berupa rasio`);
    assert.ok(h.y > 0 && h.y <= 1, `${h.id} y berupa rasio`);
  }
});

test('bites: setiap berkas model Live2D dan teksturnya ada', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  for (const h of theme.hosts) {
    const modelPath = path.join(DIR, h.model);
    assert.ok(fs.existsSync(modelPath), `${h.model} ada`);
    const model = JSON.parse(fs.readFileSync(modelPath, 'utf8'));
    const moc = path.join(path.dirname(modelPath), model.FileReferences.Moc);
    assert.ok(fs.existsSync(moc), `moc untuk ${h.id} ada`);
    assert.ok(fs.statSync(moc).size > 100_000, `moc ${h.id} tidak kosong`);
    for (const tex of model.FileReferences.Textures) {
      const p = path.join(path.dirname(modelPath), tex);
      assert.ok(fs.existsSync(p), `tekstur ${h.id} ada`);
      const png = fs.readFileSync(p);
      assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG', `tekstur ${h.id} PNG valid`);
    }
  }
});

test('bites: kedua host tidak saling menimpa di bingkai', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  const [a, b] = theme.hosts;
  assert.ok(Math.abs(a.x - b.x) > 0.2, 'posisi x kedua host berjauhan');
});

test('bites: kunci AI bersifat rahasia dan tidak pernah dikirim ke overlay', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  const key = theme.settings.find((s) => s.id === 'aiApiKey');
  assert.equal(key.secret, true);
  const values = settingValues(theme, { aiApiKey: 'sk-rahasia' });
  assert.equal(values.aiApiKey, 'sk-rahasia');
  assert.equal(redactSettings(theme, values).aiApiKey, '********');
  assert.equal(settingValues(theme, {}).aiCooldownMs, 3000);
});

test('bites: overlay memuat mesin Live2D sebelum kit.js', () => {
  const html = read('index.html');
  const core = html.indexOf('/vendor/live2d/live2dcubismcore.min.js');
  const pixi = html.indexOf('/vendor/live2d/pixi.min.js');
  const cubism = html.indexOf('/vendor/live2d/cubism4.min.js');
  const bridge = html.indexOf('/sdk/live2d.js');
  const kit = html.indexOf('/sdk/kit.js');
  const themeJs = html.indexOf('theme.js');
  for (const [name, at] of [['core', core], ['pixi', pixi], ['cubism4', cubism], ['bridge', bridge], ['kit', kit], ['theme', themeJs]]) {
    assert.ok(at > 0, `${name} dimuat`);
  }
  assert.ok(core < pixi && pixi < cubism, 'core lalu pixi lalu cubism4');
  assert.ok(cubism < bridge && bridge < kit, 'jembatan Live2D harus sebelum kit.js');
  assert.ok(kit < themeJs, 'kit.js sebelum theme.js');
  assert.match(html, /id="scene"/, 'kanvas Live2D disediakan index.html');
});

test('bites: dua gelembung balasan, satu untuk tiap host', () => {
  const html = read('index.html');
  assert.match(html, /id="bubbleA"/);
  assert.match(html, /id="bubbleB"/);
  const js = read('theme.js');
  assert.match(js, /slotForAbout/, 'gelembung dipilih dari pembicara, bukan giliran');
  assert.match(js, /Kit\.live2d\?\.talk/, 'mulut host digerakkan saat balasan');
});

test('bites: teks pengguna tidak pernah masuk ke innerHTML', () => {
  const code = read('theme.js').replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/innerHTML/.test(code), 'theme.js tidak memakai innerHTML');
  assert.match(code, /textContent/);
});

test('bites: tidak ada em dash, emoji, atau teks Vietnam di berkas tema', () => {
  for (const f of ['theme.json', 'scene.json', 'index.html', 'theme.js', 'overlay.css', 'CREDITS.md']) {
    const raw = read(f);
    assert.ok(!/\u2014/.test(raw), `${f} ada em dash`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(raw), `${f} ada emoji`);
    assert.ok(!/vi-VN/.test(raw), `${f} ada teks Vietnam`);
  }
});

test('bites: terdaftar sebagai tema siap pakai, bukan template', () => {
  const t = listThemes(path.join(ROOT, 'themes')).find((x) => x.id === 'bites');
  assert.ok(t, 'bites terdaftar');
  assert.equal(t.template, false);
});

test('bites: pendengar yang terlambat tetap menerima ready dan state setelah menyambung', () => {
  // Kit dimuat SETELAH pustaka Live2D. Tanpa replay, "ready" sudah lewat dan overlay
  // tidak pernah dibangun: stage 0x0, kanvas 300x150, tidak ada host.
  const sdk = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'live-sdk.js'), 'utf8');
  assert.match(sdk, /Live\.init = msg/, 'payload init disimpan');
  assert.match(sdk, /if \(Live\.init\)/, 'listener baru memutar ulang keadaan awal');
  assert.match(sdk, /kind === 'ready'[\s\S]{0,200}fn\(\{ theme: m\.theme/, 'ready diputar ulang');
  assert.match(sdk, /kind === 'state'[\s\S]{0,120}fn\(Live\.state\)/, 'state diputar ulang');
});

test('bites: panggung overlay punya ukuran nyata dan latar yang terlihat', () => {
  const css = read('overlay.css');
  const stage = css.slice(css.indexOf('#stage {'), css.indexOf('}', css.indexOf('#stage {')));
  assert.match(stage, /position:\s*absolute/, '#stage tidak boleh mengandalkan alur dokumen');
  assert.match(css, /#scene \{[^}]*height:\s*100%/, 'kanvas mengisi panggung');
  const btn = css.slice(css.indexOf('.start-btn {'), css.indexOf('}', css.indexOf('.start-btn {')));
  const size = Number((btn.match(/font:\s*800 (\d+)px/) || [])[1]);
  assert.ok(size >= 40, `teks tombol ${size}px terlalu kecil untuk disentuh`);
  const h = Number((btn.match(/min-height:\s*(\d+)px/) || [])[1]);
  assert.ok(h >= 88, `tombol ${h}px terlalu pendek`);
});

test('bites: skala resolusi host bisa diatur, dan bawaan tetap di anggaran aman GPU lemah', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'live2d.js'), 'utf8');
  // Kepadatan piksel kini dari setelan `hostQuality` (100 = 1x, 112 = bawaan aman,
  // 200 = 4K), bukan angka mati 1. Batas aman 2,6 juta piksel dan antialias mati
  // tetap dipertahankan: itulah yang mencegah konteks WebGL hilang di GPU lemah.
  assert.match(js, /function qualityResolution/, 'kepadatan piksel dihitung dari setelan');
  assert.match(js, /pct \/ 100 : 1\.12/, 'bawaan 112% = seluruh anggaran aman 2,6 juta piksel');
  assert.match(js, /Math\.min\(2, pakai\)/, 'batas atas 2x supaya setelan tidak liar');
  assert.match(js, /antialias:\s*false/, 'antialias mematikan konteks pada renderer software');
});

test('bites: resolusi 4K hanya dipakai kalau operator memintanya sendiri', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'live2d.js'), 'utf8');
  const tema = JSON.parse(fs.readFileSync(path.join(ROOT, 'themes', 'bites', 'theme.json'), 'utf8'));
  const q = tema.settings.find((s) => s.id === 'hostQuality');
  assert.ok(q, 'setelan ketajaman host ada di theme.json');
  assert.equal(q.default, 112, 'bawaan 112%: seluruh anggaran aman, bukan 4K');
  assert.equal(q.max, 200, 'batas atas setelan 200% = 4K');
});

test('bites: konteks WebGL yang hilang menampilkan penjelasan jelas, bukan layar kosong', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'live2d.js'), 'utf8');
  assert.match(js, /function watchContext/, 'konteks dipantau');
  assert.match(js, /isContextLost\(\)/, 'kehilangan konteks terdeteksi');
  assert.match(js, /function fallbackFor/, 'ada jalur cadangan');
  assert.match(js, /WebGL tidak tersedia di perangkat ini/, 'keterangan menyebut WebGL');
  assert.match(js, /balasan AI, suara, dan komentar masih tampil/, 'keterangan menjelaskan bagian yang tetap jalan');
});

test('bites: latar aula ada dan kedua host berdiri di luar kotak komentar', () => {
  const css = read('overlay.css');
  assert.match(css, /assets\/bg\/hall\.jpg/, 'latar aula dipakai');
  const bg = path.join(DIR, 'assets', 'bg', 'hall.jpg');
  assert.ok(fs.existsSync(bg), 'berkas latar ada');
  const jpg = fs.readFileSync(bg);
  assert.equal(jpg.subarray(0, 2).toString('hex'), 'ffd8', 'latar JPEG valid');

  // Lantai aula mulai di y~1290 (lantai marmer lebar); bawah frame 1920.
  // Kaki host harus di lantai itu, bukan di tangga atau di luar frame.
  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  for (const h of theme.hosts) {
    const cx = h.x * 1080;
    const foot = h.y * 1920;
    assert.ok(foot > 1290 && foot < 1820,
      `${h.id}: kaki di ${Math.round(foot)} harus di lantai aula (1290..1820)`);
    // Host harus berada di dalam frame, bukan keluar tepi.
    assert.ok(cx > 100 && cx < 980, `${h.id}: pusat x ${Math.round(cx)} masuk frame`);
  }
  // Kedua host tidak bertumpuk: lebar isi terukur ~465 px pada height 0.38.
  const [a, b] = theme.hosts;
  const wa = 465 * (a.height / 0.38), wb = 465 * (b.height / 0.38);
  assert.ok((a.x * 1080 + wa / 2) < (b.x * 1080 - wb / 2), 'host tidak saling menimpa');
});

test('bites: ada tata letak miring dengan ukuran, host, dan latar sendiri', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  assert.ok(theme.sceneLandscape, 'scene-landscape.json ada');
  assert.equal(theme.sceneLandscape.orientation, 'landscape');
  assert.equal(theme.sceneLandscape.width, 1920);
  assert.equal(theme.sceneLandscape.height, 1080);

  const land = fs.readFileSync(path.join(DIR, 'scene-landscape.json'), 'utf8');
  assert.match(land, /"renderer": "live2d"/);

  // Latar khusus miring, supaya tidak ada pita hitam di kiri-kanan.
  const css = read('overlay.css');
  assert.match(css, /data-orient="landscape"/, 'CSS membedakan orientasi');
  assert.match(css, /hall-wide\.jpg/, 'latar miring punya berkas sendiri');
  const wide = path.join(DIR, 'assets', 'bg', 'hall-wide.jpg');
  assert.ok(fs.existsSync(wide), 'latar miring ada');
  assert.equal(fs.readFileSync(wide).subarray(0, 2).toString('hex'), 'ffd8');
});

test('bites: host juga berdiri di luar kotak komentar pada tata letak miring', () => {
  const raw = JSON.parse(read('theme.json'));
  const hosts = raw['hosts-landscape'];
  assert.ok(Array.isArray(hosts) && hosts.length === 2, 'dua host untuk miring');
  const W = 1920, H = 1080;
  const ASPECT = 978 / 998;
  for (const h of hosts) {
    const hPx = h.height * H;
    const wPx = hPx * ASPECT;
    const cx = h.x * W;
    const foot = h.y * H;
    // Kotak komentar TikTok miring: perkiraan konservatif y 780..1000
    assert.ok(foot > 1000 || foot < 780, `${h.id}: kaki di ${Math.round(foot)} tidak di dalam kotak komentar`);
    assert.ok(cx - wPx / 2 > 20 && cx + wPx / 2 < W - 20, `${h.id}: badan masuk frame miring`);
  }
});

test('bites: ukuran dan posisi host bisa diubah dari panel setelan', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'live2d.js'), 'utf8');
  // Nilai panel adalah PENGALI, bukan piksel, supaya tetap masuk akal saat layar berputar.
  assert.match(js, /function multiplier\(key/, 'ada pengali ukuran');
  assert.match(js, /function shift\(key/, 'ada geser posisi');
  assert.match(js, /base: \{ height: host\.height, x: host\.x, y: host\.y \}/, 'nilai asli tema disimpan sebagai dasar');
  assert.match(js, /sizeMul/, 'ukuran memakai pengali');
  // place() harus memakai ukuran internal model, bukan getBounds yang bisa 0.
  assert.match(js, /im\?\.height \|\| model\.height/, 'ukuran asli dari internalModel');
  assert.doesNotMatch(js, /const b = model\.getBounds\(\);[\s\S]{0,80}targetH/, 'tidak memakai getBounds untuk skala');

  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  const byId = new Map(theme.settings.map((s) => [s.id, s]));
  for (const id of ['hostSize', 'hostX', 'hostY']) {
    assert.ok(byId.has(id), `setelan ${id} ada`);
    assert.equal(byId.get(id).type, 'range');
  }
  assert.equal(settingValues(theme, {}).hostSize, 100, 'bawaan 100 persen');
});

test('bites: host ditempatkan dari kotak isi nyata, bukan kanvas model', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'live2d.js'), 'utf8');
  // Kanvas Live2D 2940x3000 sebagian besar kosong; tanpa contentBox host tampak
  // lebih kecil dari height yang diminta dan kakinya tidak jatuh di y.
  assert.match(js, /function contentBox\(core\)/, 'contentBox ada');
  assert.match(js, /getDrawableVertexCount/, 'kotak isi dari drawable');
  assert.match(js, /const fillH = \(fillRef \|\|/, 'acuan tinggi isi bersama');
  assert.match(js, /feetY/, 'kaki dihitung dari dasar isi');
  assert.match(js, /midX/, 'pusat horizontal dari isi, bukan kanvas');
});

test('bites: kedua host memakai satu acuan tinggi tampil', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'live2d.js'), 'utf8');
  // Tinggi isi model berbeda (Arian 0.80, Lucian 0.88): tanpa acuan bersama,
  // tinggi tampil ikut berbeda walau height sama.
  assert.match(js, /fillRef = fillRef \? Math\.min\(fillRef, box\.h\) : box\.h/,
    'acuan = isi terkecil');
  assert.match(js, /for \(const h of hosts\) place\(h\.model, h\.host\)/,
    'place ulang setelah acuan diketahui');
});

test('bites: kaki mendarat tepat di host.y, dengan memperhitungkan sumbu Y PIXI yang ke bawah', () => {
  // Bug nyata: rumus lama mengurangi arah yang salah, kaki jatuh 75 px di atas target
  // sehingga host tampak mengambang di udara.
  // PIXI: layarY(v) = model.y - (v + 0.5) * nativeH * scale
  // Maka model.y = wantFoot + (feetY + 0.5) * nativeH * scale
  const js = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'live2d.js'), 'utf8');
  assert.match(js, /model\.y = \(host\.y \?\? 0\.94\) \* H\(\) \+ \(feetY \+ 0\.5\) \* nativeH \* scale/,
    'rumus Y memakai tanda + untuk kaki di bawah pusat');
  assert.doesNotMatch(js, /\* H\(\) - \(half \+ feetY/, 'rumus lama yang mengambang tidak boleh kembali');

  // Buktikan dengan angka: kaki harus jatuh tepat di target.
  const nativeH = 3000, scale = 0.329, feetY = -0.462, wantFoot = 1037;
  const modelY = wantFoot + (feetY + 0.5) * nativeH * scale;
  const screenY = (v) => modelY - (v + 0.5) * nativeH * scale;
  assert.ok(Math.abs(screenY(feetY) - wantFoot) < 0.5, `kaki di ${screenY(feetY)}, harusnya ${wantFoot}`);
});

test('bites: kaki berdiri di garis lantai yang diukur dari latar', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  for (const h of theme.hosts) {
    const foot = h.y * 1920;
    assert.ok(foot > 1290 && foot < 1820,
      `${h.id}: kaki di ${Math.round(foot)} harus di lantai aula (1290..1820)`);
  }
  const raw = JSON.parse(read('theme.json'));
  for (const h of raw['hosts-landscape']) {
    const foot = h.y * 1080;
    // Lantai aula miring: marmer depan mulai ~700 dari analisis kecerahan.
    assert.ok(foot > 700 && foot <= 1080, `${h.id}: kaki miring di ${Math.round(foot)} harus di lantai depan (700..1080)`);
  }
});

test('bites: latar potret digeser supaya lantai depan bisa dicapai', () => {
  // Latar digeser ke atas (crop 1080x1770+0+150) supaya lantai marmer depan
  // masuk frame pada y~1290 dan kaki host bisa menapak di sana.
  const bg = path.join(DIR, 'assets', 'bg', 'hall.jpg');
  assert.ok(fs.existsSync(bg));
  const stat = fs.statSync(bg);
  assert.ok(stat.size > 50_000 && stat.size < 500_000, `latar ${Math.round(stat.size / 1024)} KB wajar`);
});

test('bites: kedua host berdiri di lantai aula dan tidak pernah bertumpuk', () => {
  // Latar aula singgasana (bg-341): lantai marmer selebar penuh mulai y~1290.
  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  for (const h of theme.hosts) {
    const foot = h.y * 1920;
    assert.ok(foot > 1290 && foot < 1820, `${h.id}: kaki di ${Math.round(foot)} harus di lantai aula 1290..1820`);
    assert.ok(h.x * 1080 > 60 && h.x * 1080 < 1020, `${h.id}: pusat x masuk frame`);
  }
  const [a, b] = theme.hosts;
  assert.ok(a.x < b.x, 'urutan kiri-ke-kanan');
  const lebar = 478; // lebar isi pada height 0.39
  assert.ok((a.x * 1080 + lebar / 2) < (b.x * 1080 - lebar / 2), 'host tidak bertumpuk');
});

test('bites: host kedua benar-benar bisa bicara', () => {
  // Bug nyata: gerbang server memeriksa themeSettings.secondHost, pengaturan milik tema
  // niszaaa yang sudah dihapus. Di bites kuncinya tidak ada, nilainya undefined,
  // dan host kedua tidak pernah bicara sama sekali.
  const theme = loadTheme(path.join(ROOT, 'themes'), 'bites');
  const s = settingValues(theme, {});
  assert.equal(s.secondHost, true, 'sakelar host kedua harus ada dan menyala secara bawaan');

  // Suara Lucian harus beda dari Arian, kalau tidak terdengar seperti satu orang.
  // Timbrenya sengaja sama (id-ID, cewek) supaya tidak ada kalimat yang pindah suara;
  // pembedanya nada dan tempo.
  const v = JSON.parse(read('theme.json')).voice;
  assert.ok(v.voices.second, 'voices.second harus ada');
  assert.match(v.voices.second.voice, /^id-ID-/, 'suara host kedua tetap bahasa Indonesia');
  for (const key of ['female', 'male', 'second']) {
    assert.equal(v.voices[key].voice, v.voice, `voices.${key} memakai timbre host utama`);
  }
  // Server memilih host utama lewat voiceFor lalu naturalProsody, host kedua lewat
  // prosodi mentah voices.second. Bandingkan pitch/rate efektif itu, bukan objek mentah:
  // kunci sisa seperti `style` membuat notDeepEqual lulus padahal suaranya sama.
  const sample = 'Halo semuanya teman teman';
  const efektif = (p) => {
    const n = naturalProsody(p, sample);
    return { pitch: parseInt(n.pitch, 10), rate: Number(n.rate) };
  };
  const arian = efektif(voiceFor(v, 'female', 'chat').prosody);
  const lucian = efektif(v.voices.second.prosody);
  assert.notDeepEqual(lucian, arian, 'nada dan tempo host kedua beda dari host utama');
  assert.ok(Math.abs(lucian.pitch - arian.pitch) >= 4, `selisih pitch minimal 4 persen, dapat ${arian.pitch} vs ${lucian.pitch}`);
});

test('bites: overlay menampilkan ucapan host kedua', () => {
  // Server menyiarkan event hostSecond, tapi theme.js tidak punya pendengarnya:
  // suara terdengar tanpa teks di layar.
  const js = read('theme.js');
  assert.match(js, /Live\.on\('hostSecond'/, 'theme.js harus mendengarkan hostSecond');
  assert.match(js, /showBubble\('b', ev\.text\)/, 'kalimat host kedua tampil di gelembung Lucian');
});

test('bites: pembicara ditentukan dari about, bukan urutan antrean', () => {
  const src = read('theme.js');
  assert.match(src, /function hostForAbout\(about\)/, 'harus ada pemetaan about ke host');
  assert.match(src, /secondHost'\s*\)?\s*\?/, 'about secondHost berarti Lucian');
  assert.ok(!/speakQueue/.test(src), 'antrean geser pembicara harus hilang');
  assert.ok(!/antreBicara/.test(src), 'antreBicara harus hilang');
});

test('bites: gelembung memakai host yang sama dengan mulut', () => {
  // Suara balasan AI selalu about chat/gift (Arian), jadi gelembung pun harus Arian.
  // Giliran nextHost membuat teks Lucian sementara mulut Arian yang bergerak.
  const src = read('theme.js');
  assert.ok(!/nextHost/.test(src), 'gelembung tidak lagi dipilih dari giliran');
  assert.match(src, /function slotForAbout\(about\)\s*\{[^}]*hostForAbout/, 'slot gelembung diturunkan dari hostForAbout');
  assert.match(src, /const slot = slotForAbout\(/, 'slot gelembung diturunkan dari hostForAbout');
  assert.match(src, /showBubble\(slot, ev\.text\)/, 'gelembung balasan AI memakai slot pembicara');
  assert.match(src, /showBubble\('b', ev\.text\)/, 'hostSecond tetap di gelembung Lucian');
});

test('bites: balasan kedua tidak langsung mengganti teks slot yang sama', () => {
  // Semua balasan AI kini ke slot a, jadi gift besar beruntun bisa menimpa teks
  // pertama dalam hitungan detik. Pembaca harus diberi waktu baca minimum.
  const src = read('theme.js');
  assert.match(src, /function bacaMinimum\(/, 'waktu baca dihitung dari panjang teks');
  assert.match(src, /Math\.min\(6000[\s\S]{0,40}Math\.max\(2500/, 'dijepit 2500..6000 ms');
  const body = src.slice(src.indexOf('function showBubble'), src.indexOf('function showComment'));
  assert.match(body, /shown\[slot\]\.at/, 'umur teks yang sedang tampil diperiksa');
  assert.match(body, /pending\[slot\]/, 'teks baru ditahan saat teks lama belum cukup lama');
  assert.doesNotMatch(body, /textContent/, 'showBubble tidak langsung menulis teks');
});

test('bites: teks tertunda dibatasi satu per slot, bukan antrean', () => {
  const src = read('theme.js');
  const body = src.slice(src.indexOf('function showBubble'), src.indexOf('function showComment'));
  assert.match(body, /pending\[slot\] = full/, 'teks baru menggantikan yang tertunda');
  assert.doesNotMatch(body, /\.push\(/, 'tidak ada antrean yang tumbuh');
});

test('bites: overlay meminta layar penuh dan halaman aplikasi mengembalikannya', () => {
  const overlay = read('theme.js');
  assert.match(overlay, /document\.body\.classList\.add\('os-fullscreen'\)/, 'kelas layar penuh dipasang');
  assert.match(overlay, /window\.LiveApp\?\.setImmersive\?\.\(true\)/, 'status bar Android disembunyikan');
  assert.match(overlay, /try \{ window\.LiveApp\?\.setImmersive\?\.\(true\); \} catch \{\}/,
    'jembatan yang tidak ada tidak boleh menggagalkan overlay');

  // Halaman aplikasi memakai jembatan yang sama untuk mode normal.
  const app = fs.readFileSync(path.join(ROOT, 'public', 'pwa', 'app.js'), 'utf8');
  const init = app.slice(app.indexOf('function init()'), app.indexOf("if (document.readyState"));
  assert.match(init, /classList\.remove\('os-fullscreen'\)/, 'kelas layar penuh dilepas');
  assert.match(init, /window\.LiveApp\?\.setImmersive\?\.\(false\)/, 'status bar Android dikembalikan');
});

test('bites: tema menyediakan kalimat fallback sendiri dengan nama host yang benar', () => {
  // Nama host milik tema. Kalau core yang menyediakan, penonton mendengar nama
  // karakter dari tema lain.
  const raw = JSON.parse(read('theme.json'));
  const fb = raw.ai.fallback;
  assert.ok(fb && typeof fb === 'object', 'ai.fallback harus ada');
  for (const mood of ['netral', 'senyum', 'gift', 'bigGift']) {
    assert.ok(Array.isArray(fb[mood]) && fb[mood].length >= 1, `${mood} perlu kalimat`);
    for (const line of fb[mood]) {
      assert.doesNotMatch(line, /Niszaaa/i, 'nama host lama tidak boleh muncul');
      assert.doesNotMatch(line, /[—–]/, 'tidak pakai em dash');
    }
  }
});
