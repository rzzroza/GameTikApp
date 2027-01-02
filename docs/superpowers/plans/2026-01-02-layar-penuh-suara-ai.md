# Layar Penuh, Suara Konsisten, dan Status AI: Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Overlay BITES tampil layar penuh, suara host selalu bersuara cewek yang sama, mulut hanya bergerak pada host yang suaranya berbunyi, dan halaman Setelan menunjukkan status koneksi AI sekaligus bisa menguji gateway lokal.

**Architecture:** Enam perubahan kecil yang masing-masing independen dan punya tesnya sendiri. Tiga menyentuh tampilan (Android shell, CSS tema, hook skala bersama), dua menyentuh jalur suara (`src/core/tts.js` lewat saklar tema, `themes/bites/theme.js`), dan dua menyentuh AI (`src/core/ai-host.js`, `public/pwa/app.js`). Setiap tugas meninggalkan program dalam keadaan jalan.

**Tech Stack:** Node ESM, `node:test`, Android Java (Capacitor BridgeActivity), CSS, WebSocket kontrol yang sudah ada.

**Spec:** `docs/superpowers/specs/2026-01-02-layar-penuh-suara-ai-design.md`

## Global Constraints

- Semua teks yang dibaca manusia berbahasa Indonesia; tanpa emoji, tanpa em dash, tanpa teks Vietnam.
- Voice `id-ID` saja.
- Nama variabel dan berkas berbahasa Inggris.
- Data penonton tidak dipercaya: tidak ada `innerHTML` untuk teks dari server; gunakan `textContent`.
- Teks kanvas minimal 20 px; jangan menutupi subjek utama latar.
- Jalankan `pnpm test` sebelum commit terakhir; seluruh suite harus hijau.
- Jangan commit `data/`, `assets/raw/`, token, `mobile/www/nodejs`.
- Tema lain tidak boleh berubah perilaku kecuali hook skala `Live.stage` yang dipakai bersama, dan itu hanya aktif saat ada penanda layar penuh.

## Review Focus

- Internet modem putus saat Edge TTS sedang dipakai: pengguna mengharapkan host tetap bicara dengan timbre yang sama, bukan berganti suara atau diam tanpa penjelasan.
- Gateway lokal di HP dengan alamat `127.0.0.1` tapi tidak ada yang mendengarkan: pengguna mengharapkan status AI menyebut galat koneksi, bukan "terhubung".
- Layar HP sangat panjang (21:9) atau sangat lebar (tablet): pengguna mengharapkan tidak ada pita hitam besar dan tidak ada teks yang terpotong.
- Overlay dibuka di browser desktop, bukan aplikasi Android: pengguna mengharapkan tidak ada perubahan apa pun pada skala kanvas.
- Mulut host saat dua balasan datang berdekatan: pengguna mengharapkan hanya satu mulut bergerak, sesuai suara yang terdengar.

---

### Task 1: Status AI dan tombol Tes AI di halaman Setelan

**Files:**
- Modify: `public/pwa/app.js` (fungsi `initSettings`, sekitar baris 325-540)
- Test: `test/pwa.test.js`

**Interfaces:**
- Consumes: pesan WebSocket `{ type: 'aiStatus', status: { enabled, ready, busy, lastError, lastReplyAt, lastSource } }` yang sudah dikirim `src/server.js`; perintah `{ type: 'aiTest', name, text }` yang sudah ditangani `src/server.js:766`.
- Produces: `window.OpenStreamApp.aiStatusText(status) -> string`. Berkas ini adalah skrip klasik yang dibungkus IIFE dan sudah memasang `window.OpenStreamApp`, jadi tidak boleh ditambah `export` (itu akan merusak halaman).

- [ ] **Step 1: Tulis tes yang gagal**

Tambahkan di `test/pwa.test.js`. Fungsi diuji sebagai teks sumber, bukan diimpor, karena `public/pwa/app.js` bukan modul:

```js
test('pwa: status AI menjelaskan keempat keadaan dalam bahasa Indonesia', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/pwa/app.js'), 'utf8');
  assert.match(src, /aiStatusText\s*=\s*\(?status\)?\s*=>/, 'harus ada fungsi aiStatusText');
  assert.match(src, /API key belum diisi/);
  assert.match(src, /AI galat:/);
  assert.match(src, /belum ada balasan/);
  assert.match(src, /window\.OpenStreamApp\s*=/, 'harus tetap dipasang di window');
});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `node --test --test-concurrency=1 test/pwa.test.js`
Expected: FAIL, pola `aiStatusText` tidak ditemukan.

- [ ] **Step 3: Tulis `aiStatusText` dan sambungkan ke grup Otak AI**

Di `public/pwa/app.js`, di dalam IIFE (sebelum `function initSettings()`), tambahkan:

```js
const aiStatusText = (status) => {
  if (!status) return 'Status AI belum diketahui';
  if (!status.enabled) return 'AI mati untuk game ini';
  if (!status.ready) return 'AI aktif, API key belum diisi';
  if (status.lastError) return `AI galat: ${status.lastError}`;
  return status.lastSource === 'ai' ? 'AI terhubung dan menjawab' : 'AI siap, belum ada balasan';
};
```

Lalu di baris terakhir berkas, tambahkan ke objek yang sudah ada:

```js
window.OpenStreamApp = { api, post, token, writeToken, aiStatusText };
```

Di dalam `initSettings`, pada penanganan pesan `send = openControlWs(...)`, tambahkan cabang:

```js
} else if (msg.type === 'aiStatus') {
  const line = document.getElementById('aiStatusLine');
  if (line) { line.textContent = aiStatusText(msg.status); line.dataset.state = msg.status?.lastError ? 'error' : msg.status?.ready ? 'ok' : 'idle'; }
}
```

Di `control(def)` untuk `def.type === 'text'` dan `def.id === 'aiBaseUrl'`, setelah `wrap.append(label, input)` tambahkan tombol tes satu kali saja:

```js
if (def.id === 'aiBaseUrl') {
  const test = document.createElement('button');
  test.type = 'button'; test.className = 'btn'; test.textContent = 'Tes AI';
  const line = document.createElement('p'); line.id = 'aiStatusLine'; line.className = 'note';
  line.textContent = 'Status AI belum diketahui';
  test.addEventListener('click', () => { test.disabled = true; send({ type: 'aiTest' }); setTimeout(() => { test.disabled = false; }, 6000); });
  wrap.append(test, line);
}
```

- [ ] **Step 4: Jalankan tes, pastikan lulus**

Run: `node --test --test-concurrency=1 test/pwa.test.js`
Expected: PASS semua.

- [ ] **Step 5: Commit**

```bash
git add public/pwa/app.js test/pwa.test.js
git commit -m "feat: halaman Setelan menampilkan status AI dan tombol tes"
```

---

### Task 2: Gateway lokal tanpa API key

**Files:**
- Modify: `src/core/ai-host.js` (fungsi `ready`, dan `safeBaseUrl` tetap)
- Modify: `themes/bites/theme.json` (label `aiBaseUrl`, `aiApiKey`)
- Test: `test/ai-host.test.js`

**Interfaces:**
- Consumes: `safeBaseUrl(raw) -> string` yang sudah ada dan mengembalikan `''` untuk alamat publik dengan protokol http.
- Produces: `isLocalUrl(url) -> boolean` sebagai ekspor baru dari `src/core/ai-host.js`; `ready()` yang hanya mewajibkan kunci untuk alamat publik.

- [ ] **Step 1: Tulis tes yang gagal**

Tambahkan di `test/ai-host.test.js`:

```js
test('ai-host: gateway loopback dan LAN siap tanpa API key, alamat publik tetap butuh key', async () => {
  const { isLocalUrl } = await import('../src/core/ai-host.js');
  assert.equal(isLocalUrl('http://127.0.0.1:11434/v1'), true);
  assert.equal(isLocalUrl('http://192.168.1.10:1234/v1'), true);
  assert.equal(isLocalUrl('http://localhost:8080/v1'), true);
  assert.equal(isLocalUrl('https://api.deepseek.com'), false);

  let called = 0;
  const local = makeHost({
    settings: { aiApiKey: '', aiBaseUrl: 'http://127.0.0.1:11434/v1', aiModel: 'llama3' },
    fetchImpl: async () => { called++; return okJson(JSON.stringify({ teks: 'Halo', mood: 'senyum' })); },
  });
  assert.equal(local.host.status().ready, true);
  local.host.push(chat('Siti', 'halo'));
  await wait(5);
  assert.equal(called, 1);
  assert.equal(local.replies[0].source, 'ai');

  const publik = makeHost({ settings: { aiApiKey: '', aiBaseUrl: 'https://api.deepseek.com' }, fetchImpl: async () => { called++; return okJson('{}'); } });
  assert.equal(publik.host.status().ready, false);
});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `node --test --test-concurrency=1 test/ai-host.test.js`
Expected: FAIL, `isLocalUrl is not a function`.

- [ ] **Step 3: Implementasikan `isLocalUrl` dan ubah `ready()`**

Di `src/core/ai-host.js`, setelah `safeBaseUrl`:

```js
/** Alamat yang tidak butuh API key: loopback dan LAN privat. Alamat publik selalu butuh key. */
export function isLocalUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { return false; }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.localhost') || host === '::1' || /^127\./.test(host) || host === '0.0.0.0') return true;
  return /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host.endsWith('.local') || /^f[cd]/.test(host);
}
```

Ganti `ready` yang lama dengan:

```js
const baseUrlNow = () => safeBaseUrl(settings().aiBaseUrl || config.baseUrl || 'https://api.deepseek.com');
const ready = () => {
  if (!config.enabled) return false;
  if (String(settings().aiApiKey || '').trim()) return true;
  return isLocalUrl(baseUrlNow());
};
```

Di `askAi`, header Authorization hanya dikirim bila kuncinya ada:

```js
const headers = { 'Content-Type': 'application/json' };
if (key) headers.Authorization = `Bearer ${key}`;
```

Ganti pesan galat `'alamat API harus https dan bukan alamat lokal'` menjadi `'alamat API tidak valid: wajib https, atau http hanya untuk loopback dan LAN'`.

- [ ] **Step 4: Perbarui label tema**

Di `themes/bites/theme.json`, ubah dua setelan:

```json
{ "id": "aiApiKey", "label": "API key AI (kosongkan untuk gateway lokal)", "type": "text", "secret": true, "default": "" },
{ "id": "aiBaseUrl", "label": "Alamat API OpenAI-compatible (mis. http://192.168.1.10:11434/v1 untuk Ollama, http://127.0.0.1:1234/v1 untuk LM Studio di HP)", "type": "text", "default": "https://api.deepseek.com" }
```

- [ ] **Step 5: Jalankan tes, pastikan lulus**

Run: `node --test --test-concurrency=1 test/ai-host.test.js test/ai-host-settings.test.js`
Expected: PASS, termasuk tes lama "API key yang hilang memakai fallback" karena alamat bawaannya publik.

- [ ] **Step 6: Commit**

```bash
git add src/core/ai-host.js themes/bites/theme.json test/ai-host.test.js
git commit -m "feat: gateway AI lokal bisa dipakai tanpa API key"
```

---

### Task 3: Suara host selalu cewek yang sama

**Files:**
- Modify: `src/server.js` (pembuatan `tts`, sekitar baris 80-96)
- Modify: `src/core/tts.js` (`say`, jalur cadangan)
- Modify: `themes/bites/theme.json` (`voice.voices`)
- Test: `test/tts.test.js`

**Interfaces:**
- Consumes: `opts.fallback` dan `opts.run` yang sudah ada di `tts.say`.
- Produces: opsi baru `opts.repeatOnFail` (boolean) pada `tts.say`; bila `true`, baris yang gagal diulang satu kali lewat mesin utama dan TIDAK dikirim ke `onFallback`.

- [ ] **Step 1: Tulis tes yang gagal**

Tambahkan di `test/tts.test.js`. Berkas itu memakai `synthesize` palsu berbentuk `(text) => Promise<Buffer>`, jadi pakai bentuk yang sama:

```js
test('tts: repeatOnFail mengulang sekali lalu tidak memakai suara perangkat', async () => {
  let attempts = 0;
  const fallback = [];
  const errors = [];
  const tts = createTTS({
    dir: tmpDir('rf-out'),
    synthesize: async () => { attempts++; throw new Error('jaringan mati'); },
    onFallback: (r) => fallback.push(r),
    onError: (m) => errors.push(m),
  });
  tts.say('halo semuanya', { voice: 'id-ID-GadisNeural', fallback: 'local', repeatOnFail: true });
  await wait(600);
  assert.equal(attempts, 2, 'harus dicoba dua kali');
  assert.equal(fallback.length, 0, 'repeatOnFail tidak boleh memakai TTS perangkat');
  assert.ok(errors.length >= 1, 'sebab kegagalan tetap dilaporkan ke panel');
});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `node --test --test-concurrency=1 test/tts.test.js`
Expected: FAIL, `attempts` bernilai 1 dan `fallback` terisi.

- [ ] **Step 3: Implementasikan `repeatOnFail`**

Di `src/core/tts.js`, di dalam fungsi pemroses antrean, `once` adalah fungsi sintesis satu frasa dan `synth` adalah pembungkus ber-timeout. Bungkus pemanggilan `once`/`synth` dengan percobaan berulang, dan lewati cadangan perangkat:

```js
// repeatOnFail: satu mesin suara saja. Mengulang sekali lebih baik daripada berganti
// timbre di tengah live, dan baris yang tetap gagal dilewati tanpa memakai suara perangkat.
const percobaan = opts.repeatOnFail ? 2 : 1;
const sekali = async (teks, pr) => {
  for (let i = 0; i < percobaan; i++) {
    const hasil = await once(teks, pr);
    if (hasil) return hasil;
  }
  return null;
};
```

Ganti `const b = await once(phrases[i], phraseProsody(...))` menjadi `const b = await sekali(phrases[i], phraseProsody(...))`, dan `else audio = await once(text, prosody)` menjadi `else audio = await sekali(text, prosody)`.

Pada blok kegagalan, ubah syarat cadangan:

```js
const siapCadangan = !opts.repeatOnFail && Boolean(opts.fallback) && Boolean(onFallback);
```

Pesan `onError` tetap dikirim pada kedua jalur supaya panel menampilkan sebabnya.

- [ ] **Step 4: Teruskan saklar dari server dan setel suara tema**

Di `src/server.js`, pada `tts.say` di dalam `speak()`:

```js
const go = () => tts.say(spoken, { voice: picked.voice, prosody, meta, fallback: v.fallback, repeatOnFail: v.repeatOnFail !== false, priority: PRIORITY.has(about) || Boolean(meta.priority), low, cache: CACHED.has(about), run });
```

Di `themes/bites/theme.json`, `voice`:

```json
"repeatOnFail": true,
"voices": {
  "female": { "voice": "id-ID-GadisNeural", "aiVoice": "Leda", "prosody": { "pitch": "+18%", "rate": 0.96 } },
  "male": { "voice": "id-ID-GadisNeural", "aiVoice": "Puck", "prosody": { "pitch": "+8%", "rate": 0.97 } },
  "second": { "voice": "id-ID-GadisNeural", "aiVoice": "Fenrir", "prosody": { "pitch": "-4%", "rate": 0.98 } }
}
```

- [ ] **Step 5: Jalankan tes, pastikan lulus**

Run: `node --test --test-concurrency=1 test/tts.test.js test/bites-theme.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/core/tts.js src/server.js themes/bites/theme.json test/tts.test.js
git commit -m "fix: host BITES selalu bersuara cewek yang sama tanpa berganti mesin"
```

---

### Task 4: Mulut host mengikuti suara yang benar

**Files:**
- Modify: `themes/bites/theme.js` (hapus `speakQueue`, petakan dari `about`)
- Test: `test/bites-theme.test.js`

**Interfaces:**
- Consumes: event `Kit.on('speak', ev)` dengan `ev.about` bernilai `'secondHost'` untuk Lucian dan selain itu Arian; `Kit.live2d.talk(id)` yang sudah ada.
- Produces: `hostForAbout(about) -> 'arian' | 'lucian'` di dalam `themes/bites/theme.js`. Berkas ini skrip klasik di dalam IIFE, jadi tidak boleh ditambah `export`; fungsi diuji lewat tes browser.

- [ ] **Step 1: Tulis tes yang gagal**

Tambahkan di `test/bites-theme.test.js`:

```js
test('bites: pembicara ditentukan dari about, bukan urutan antrean', () => {
  const src = read('theme.js');
  assert.match(src, /function hostForAbout\(about\)/, 'harus ada pemetaan about ke host');
  assert.match(src, /secondHost'\s*\)?\s*\?/ , 'about secondHost berarti Lucian');
  assert.ok(!/speakQueue/.test(src), 'antrean geser pembicara harus hilang');
  assert.ok(!/antreBicara/.test(src), 'antreBicara harus hilang');
});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `node --test --test-concurrency=1 test/bites-theme.test.js`
Expected: FAIL, pola `hostForAbout` tidak ditemukan.

- [ ] **Step 3: Ganti antrean dengan pemetaan langsung**

Di `themes/bites/theme.js`, hapus `speakQueue`, `antreBicara`, dan pemanggilan `antreBicara(...)` di handler `host`, `hostSecond`, dan `Live.on('host')`. Tambah:

```js
// Pembicara dibaca dari `about` yang menempel di event suara, bukan dari urutan antrean.
// Antrean bergeser setiap kali server membuang baris (jeda, prioritas rendah), sehingga
// host yang membuka mulut bisa bukan yang sedang bersuara.
function hostForAbout(about) { return String(about || '') === 'secondHost' ? 'lucian' : 'arian'; }

Kit.on('speak', (ev) => {
  try { Kit.live2d?.talk(hostForAbout(ev?.about)); } catch {}
});
Kit.on('speakEnd', () => {
  try { Kit.live2d?.talk(''); } catch {}
});
```

Pemanggilan `Kit.live2d?.expression(WHO[slot], ev.mood)` tetap memakai `WHO` karena itu soal ekspresi wajah, bukan suara. Jangan hapus `WHO`.

- [ ] **Step 4: Jalankan tes, pastikan lulus**

Run: `node --test --test-concurrency=1 test/bites-theme.test.js test/live2d-browser.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add themes/bites/theme.js test/bites-theme.test.js
git commit -m "fix: hanya host yang bersuara yang membuka mulut"
```

---

### Task 5: Kanvas mengisi layar tanpa pita hitam

**Files:**
- Modify: `public/sdk/live-sdk.js` (`Live.stage`, sekitar baris 140-151)
- Modify: `themes/bites/overlay.css` (latar `body`)
- Test: `test/browser.test.js`

**Interfaces:**
- Consumes: `document.body.classList.contains('os-fullscreen')` sebagai penanda mode layar penuh.
- Produces: `Live.stage(el, w, h)` yang memakai `Math.min` seperti sekarang, tetapi bila `os-fullscreen` aktif memakai `Math.max` dibatasi 1.08.

- [ ] **Step 1: Tulis tes yang gagal**

Di `test/browser.test.js`, tambahkan kasus yang membuka overlay dengan `class="os-fullscreen"` pada body dan memeriksa skala:

```js
const scale = await page.evaluate(() => {
  const el = document.getElementById('stage');
  const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
  return m.a;
});
assert.ok(scale > Math.min(innerWidth / 1080, innerHeight / 1920), 'layar penuh harus memperbesar kanvas');
assert.ok(scale <= Math.min(innerWidth / 1080, innerHeight / 1920) * 1.08 + 0.02, 'pembesaran dibatasi 8 persen');
```

Gunakan pola peluncuran Chromium yang sudah ada di berkas itu.

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `node --test --test-concurrency=1 test/browser.test.js`
Expected: FAIL, skala sama dengan `Math.min`.

- [ ] **Step 3: Implementasikan skala layar penuh**

Di `public/sdk/live-sdk.js`:

```js
const fit = () => {
  const base = Math.min(innerWidth / W, innerHeight / H);
  const full = document.body.classList.contains('os-fullscreen');
  const s = full ? Math.min(base * 1.08, Math.max(innerWidth / W, innerHeight / H)) : base;
  el.style.left = (innerWidth - W * s) / 2 + 'px';
  el.style.top = (innerHeight - H * s) / 2 + 'px';
  el.style.transform = `scale(${s})`;
};
```

Batas 1.08 berarti potongan tepi maksimal 8 persen, sesuai spec.

Di `themes/bites/overlay.css`, ubah latar `html, body` menjadi `#0d0910` supaya sisa ruang senada dengan latar kastel.

- [ ] **Step 4: Jalankan tes, pastikan lulus**

Run: `node --test --test-concurrency=1 test/browser.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add public/sdk/live-sdk.js themes/bites/overlay.css test/browser.test.js
git commit -m "feat: kanvas overlay mengisi layar penuh tanpa pita hitam"
```

---

### Task 6: Status bar dan navigasi Android disembunyikan di overlay

**Files:**
- Modify: `mobile/android/app/src/main/java/com/rzzroza/openstream/MainActivity.java`
- Modify: `public/pwa/app.js` (`init`, tambahkan penanda `os-fullscreen` untuk halaman overlay)
- Modify: `themes/bites/theme.js` (beri tahu native saat overlay aktif)

**Interfaces:**
- Consumes: `window.LiveApp` sebagai jembatan JavaScript ke Android (`LiveAppBridge`).
- Produces: metode native `setImmersive(boolean)` pada `LiveAppBridge`, dipanggil dari JavaScript.

- [ ] **Step 1: Tambah metode native**

Di `LiveAppBridge.java`, tambah:

```java
@JavascriptInterface
public void setImmersive(final boolean on) {
    final Activity act = getActivity();
    act.runOnUiThread(() -> {
        Window w = act.getWindow();
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
        if (on) {
            c.hide(WindowInsetsCompat.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        } else {
            c.show(WindowInsetsCompat.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_DEFAULT);
        }
    });
}
```

Tambahkan impor `android.view.Window`, `androidx.core.view.WindowCompat`, `androidx.core.view.WindowInsetsCompat`, `androidx.core.view.WindowInsetsControllerCompat`. Bila `getActivity()` tidak ada di kelas itu, pakai `this.getBridge().getActivity()` sesuai pola kelas tersebut.

- [ ] **Step 2: Panggil dari overlay**

Di `themes/bites/theme.js`, di awal IIFE (setelah `const stage = $('stage');`):

```js
// Layar penuh: sembunyikan status bar dan navigasi Android, dan tandai body supaya
// Live.stage memakai skala yang mengisi layar.
document.body.classList.add('os-fullscreen');
try { window.LiveApp?.setImmersive?.(true); } catch {}
```

Di `public/pwa/app.js` `init()`, pada baris pertama setelah `document.body.classList.add('app');`, pastikan halaman aplikasi mengembalikan mode normal:

```js
document.body.classList.remove('os-fullscreen');
try { window.LiveApp?.setImmersive?.(false); } catch {}
```

- [ ] **Step 3: Pastikan build Android masih lolos kompilasi**

Run: `cd mobile/android && ./gradlew :app:compileDebugJavaWithJavac --offline -q`
Expected: BUILD SUCCESSFUL. Bila gradle tidak tersedia offline di mesin ini, catat bahwa verifikasi dilakukan di GitHub Actions dan jangan mengklaim lolos.

- [ ] **Step 4: Commit**

```bash
git add mobile/android/app/src/main/java/com/rzzroza/openstream/LiveAppBridge.java themes/bites/theme.js public/pwa/app.js
git commit -m "feat: overlay membuka layar penuh penuh tanpa status bar Android"
```

---

### Task 7: Verifikasi menyeluruh dan pembaruan dokumentasi

**Files:**
- Modify: `AGENTS.md` (satu paragraf tentang mode layar penuh dan saklar `repeatOnFail`)

- [ ] **Step 1: Jalankan seluruh suite**

Run: `node --test --test-concurrency=1`
Expected: seluruh tes lulus, tidak ada yang gagal.

- [ ] **Step 2: Tambah catatan aturan**

Di `AGENTS.md`, pada bagian Aturan, tambahkan satu poin: overlay di aplikasi Android memanggil `LiveApp.setImmersive(true)` saat dimuat dan `false` di halaman aplikasi, dan tema bisa memakai `voice.repeatOnFail` supaya satu baris tidak berganti mesin suara.

- [ ] **Step 3: Commit**

```bash
git add AGENTS.md
git commit -m "docs: catat mode layar penuh dan repeatOnFail di aturan"
```
