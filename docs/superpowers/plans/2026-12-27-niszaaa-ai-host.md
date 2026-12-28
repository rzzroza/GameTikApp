# Tema Niszaaa AI Host Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tema 2D `themes/niszaaa` dengan host anime Niszaaa yang membalas komentar/gift memakai AI DeepSeek, 8 ekspresi, suara lembut, fallback lokal, dan panel host.

**Architecture:** Modul inti baru `src/core/ai-host.js` mengelola antrean balasan (1 komentar, jeda 3 detik setelah balasan + estimasi durasi suara), panggilan DeepSeek OpenAI-compatible, validasi output, dan fallback lokal. `src/server.js` menghubungkan event chat/gift ke modul itu, menyembunyikan setting rahasia dari overlay, dan menambah perintah `aiTest`. Tema `themes/niszaaa` merender latar kelas 2D, karakter berganti ekspresi sesuai `mood`, gelembung balasan, indikator bicara, dan panel host.

**Tech Stack:** Node ESM, `fetch` bawaan, WebSocket yang sudah ada, HTML/CSS/JS overlay tanpa library baru, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-27-niszaaa-ai-host-design.md`

## Global Constraints

- Bahasa Indonesia saja untuk suara dan UI; tanpa emoji dan tanpa em dash di teks game/tema.
- Data penonton dan balasan AI masuk DOM lewat `textContent`.
- Overlay 1080 x 1920; teks minimal 20px; `?safe`; loop berhenti saat `document.hidden`; tidak ada kanvas teks di bawah 20px.
- API key tidak pernah dikirim ke overlay; panel hanya menerima nilai tersamar `********`.
- Tanpa dependency baru. Jangan commit `data/`, token, atau kunci asli.
- Tes dijalankan dengan `node --test`.

## Review Focus

- Komentar datang saat AI masih menjawab: yang diproses setelah jeda harus komentar terbaru, bukan antrean lama.
- API key disimpan lalu halaman di-reload: key lama tidak tertimpa string kosong dan tidak bocor di pesan WebSocket overlay.
- AI mengembalikan kata kasar, link, emoji, atau JSON rusak: live memakai fallback lokal yang tetap menyebut nama penonton.
- Gift besar datang saat jeda bicara: langsung dibalas dengan mood `bangga` atau `kaget` tanpa menunggu 3 detik.
- Aset ekspresi hilang/gagal dimuat: overlay tetap menampilkan karakter netral dan tidak error.

---

### Task 1: Setting rahasia dan input teks/password di Setelan

**Files:**
- Modify: `src/themes.js`
- Modify: `public/pwa/app.js`
- Modify: `public/pwa/app.css`
- Test: `test/ai-host-settings.test.js`

**Interfaces:**
- Consumes: `settingValues(theme, saved)` yang sudah ada.
- Produces: `redactSettings(theme, values)` mengembalikan salinan nilai dengan setting `secret: true` berisi `'********'` bila terisi, `''` bila kosong.

- [ ] **Step 1: Write failing test**

`test/ai-host-settings.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redactSettings, settingValues } from '../src/themes.js';

test('redactSettings hides secret values but reports whether they are set', () => {
  const theme = {
    settings: [
      { id: 'aiApiKey', type: 'text', secret: true, default: '' },
      { id: 'aiModel', type: 'text', default: 'deepseek-chat' },
    ],
  };
  const values = settingValues(theme, { aiApiKey: 'sk-rahasia', aiModel: 'deepseek-chat' });
  assert.equal(values.aiApiKey, 'sk-rahasia');
  assert.deepEqual(redactSettings(theme, values), { aiApiKey: '********', aiModel: 'deepseek-chat' });
  assert.deepEqual(redactSettings(theme, { ...values, aiApiKey: '' }), { aiApiKey: '', aiModel: 'deepseek-chat' });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/ai-host-settings.test.js`
Expected: FAIL karena `redactSettings` belum diekspor.

- [ ] **Step 3: Implement**

Di `src/themes.js` tambahkan:
```js
export function redactSettings(theme, values = {}) {
  const out = { ...values };
  for (const f of theme.settings) if (f.secret) out[f.id] = values[f.id] ? '********' : '';
  return out;
}
```
Di `public/pwa/app.js` `initSettings()`:
- `groupOf`: tambah `if (id.startsWith('ai')) return 'Otak AI';` sebelum fallback.
- `control(def)`: sebelum `return null`, tangani `def.type === 'text'`:
  - input `type = def.secret ? 'password' : 'text'`, `autocomplete = def.secret ? 'new-password' : 'off'`.
  - untuk `def.secret`: `input.value = ''`; placeholder `'Sudah tersimpan (isi jika ingin mengganti)'` bila `values[id] === '********'`, selain itu `'Belum diisi'`; event `change` hanya mengirim bila `input.value.trim()` tidak kosong, lalu kosongkan input.
  - untuk non-secret: `input.value = values[id] ?? def.default ?? ''`; event `change` mengirim `input.value.trim()`.
  - `wrap.append(label, input)`.
- `public/pwa/app.css`: `.setting-group .field input[type="text"], .setting-group .field input[type="password"] { grid-column: 1 / -1; }` (ikut aturan input global).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/ai-host-settings.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/themes.js public/pwa/app.js public/pwa/app.css test/ai-host-settings.test.js
git commit -m "feat: setting rahasia dan input teks di setelan"
```

---

### Task 2: Modul AI host dengan antrean, jeda, fallback, dan filter

**Files:**
- Create: `src/core/ai-host.js`
- Modify: `src/core/voice.js` (ekspor `containsBlocked`)
- Test: `test/ai-host.test.js`

**Interfaces:**
- Consumes: `spokenName`, `fill` dari `src/core/voice.js`.
- Produces:
  - `MOODS = ['netral','senyum','malu','kaget','cemberut','sedih','bangga','mikir']`
  - `FALLBACK` objek `mood -> array template` dengan `{ten}` dan `{chat}`; `FALLBACK.gift` dan `FALLBACK.bigGift`.
  - `createAiHost({ config, getSettings, fetchImpl, now, onReply, onThinking, onStatus })` mengembalikan `{ push(ev), test({ name, text }), status(), clear() }`.
  - `config` memakai `baseSpeechMs ?? 1200` dan `msPerChar ?? 85` untuk estimasi durasi baca (tes memakai angka kecil).
  - `push(ev)` menerima event chat/gift; mengembalikan `true` bila event diterima.
  - `onReply({ at, name, userText, text, mood, gift, big, source, test })`; `source` = `'ai'` atau `'local'`.
  - `onThinking({ at, name })` dipanggil saat panggilan AI dimulai.
  - `onStatus(status)` dipanggil saat status berubah; `status()` = `{ enabled, ready, speaking, busy, pending, lastError, lastReplyAt, lastSource }`.

- [ ] **Step 1: Write failing test**

`test/ai-host.test.js` harus mencakup:
1. Respons OpenAI valid `{"teks":"Halo Rina, senang kamu datang!","mood":"senyum"}` → `onReply` menerima teks dan mood itu, `source: 'ai'`, request dikirim ke `${baseUrl}/chat/completions` dengan header `Authorization: Bearer kunci` dan body memuat persona.
2. `teks` mengandung `anjing` atau link `http://` atau kosong → memakai `FALLBACK`, `source: 'local'`, mood valid.
3. `fetchImpl` melempar error → fallback, `status().lastError` terisi, tidak melempar.
4. JSON rusak `"bukan json"` → fallback.
5. Tanpa API key → fallback tanpa memanggil fetch, `status().ready === false`.
6. Jeda: `cooldownMs: 15`, `baseSpeechMs: 10`, `msPerChar: 1`, kirim chat A, tunggu `onReply`, segera kirim chat B dan C → B dibuang, C diproses setelah jeda; `onReply` kedua `userText` = teks C.
7. Gift besar (`kind: 'gift', big: true`) saat masih jeda → langsung diproses dan prompt meminta mood `bangga`/`kaget`.
8. Histori: setelah dua balasan, panggilan ketiga mengirim `messages` berisi konteks komentar sebelumnya.

Gunakan helper `wait` dan `fetchImpl` tiruan. Jangan pakai jeda > 100ms di tes.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/ai-host.test.js`
Expected: FAIL `Cannot find module '../src/core/ai-host.js'`.

- [ ] **Step 3: Implement**

Di `src/core/voice.js` tambahkan ekspor:
```js
export const containsBlocked = (text, extraBlock = []) => {
  const w = plainWords(text);
  return [...BLOCK, ...extraBlock].some((b) => w.includes(` ${String(b).toLowerCase()} `));
};
```
Di `src/core/ai-host.js`:
- `createAiHost` menyimpan state `busy`, `pending` (satu event terbaru), `urgent`, `timer`, `lastError`, `lastReplyAt`, `history` maksimal `config.context ?? 4`, `generation` nomor untuk membatalkan hasil lama saat `clear()`.
- `enabled = Boolean(config?.enabled)`. `getSettings()` menyediakan `aiBaseUrl`, `aiApiKey`, `aiModel`, `aiCooldownMs`.
- `ready()` = enabled && apiKey non-kosong.
- `push(ev)`:
  - hanya `chat` (pakai `readableChat(ev.text, config.blockWords)`; buang yang kosong) dan `gift`.
  - bentuk event internal `{ kind, name: spokenName(ev.user?.name), text, gift: ev.gift?.name || ev.label, count, big: Boolean(ev.big || (ev.total || 0) >= (config.bigGiftCoins ?? 100)), at }`.
  - bila `busy` atau ada timer jeda: simpan ke `pending` (timpa yang lama); bila `big`, set `urgent = true` dan batalkan timer jeda agar diproses segera setelah panggilan berjalan selesai.
  - bila idle dan tidak ada timer: `run(ev)`.
- `run(ev)` async:
  - set `busy = true`, `onThinking?.({ at: now(), name })`, `onStatus`.
  - prompt user: untuk chat `Penonton ${name} berkomentar: "${text}". Balas ...`; untuk gift `Penonton ${name} mengirim gift ${gift}${count>1?` sebanyak ${count}`:''}. ...`; bila `big` tambah `Gift ini besar, gunakan mood bangga atau kaget.`
  - panggil AI bila `ready()`, dengan `AbortController` timeout `config.timeoutMs ?? 8000`; body `{ model, temperature: 0.8, max_tokens: 120, response_format: { type: 'json_object' }, messages: [system persona, ...history, user prompt] }`; system prompt berisi daftar `MOODS`, bahasa Indonesia, maksimal 25 kata, sebut nama penonton, tanpa emoji/link/kata kasar, balas ketat JSON `{"teks":"...","mood":"..."}`.
  - parsing: ambil `choices[0].message.content`, `JSON.parse`; bila gagal coba ambil objek JSON pertama dengan regex `/\{[\s\S]*\}/`; bila tetap gagal fallback.
  - validasi: `teks` di `readableChat(raw, config.blockWords)`, panjang <= 180; `mood` harus ada di `MOODS` (selain `'mikir'`)否則 `'netral'`. Bila teks kosong atau `containsBlocked(teks, config.blockWords)` → fallback.
  - fallback: pilih acak dari `FALLBACK[mood]` (gift kecil/besar punya mood `bangga`/`kaget` default), isi `{ten}` dan `{chat}`; untuk gift pakai template khusus `FALLBACK.gift`/`FALLBACK.bigGift` bila ada.
  - simpan ke `history` (user + asisten), panggil `onReply({ at: now(), name, userText: ev.text, text, mood, gift: ev.gift, big: ev.big, source, test: Boolean(ev.test) })`; set `lastError` null/err; `busy=false`; compute `speechMs = Math.min(12000, baseSpeechMs + text.length * msPerChar)`; total wait = `ev.big ? 0 : speechMs + (Number(getSettings().aiCooldownMs) || 3000)`; bila `pending && urgent` atau total wait 0 jalankan segera; selain itu `timer = setTimeout(flush, total)`; `onStatus`.
- `flush()` ambil `pending`, reset, `run`; bila tidak ada pending set idle.
- `test({ name, text })` menjalankan `run` dengan `test: true` tanpa mengubah antrean/jeda (simpan state sebelumnya dan kembalikan); dipakai tombol Tes AI.
- `clear()` membatalkan timer, `generation++`, reset `busy/pending/history/lastError`.
- Status `speaking` = `Boolean(timer)` atau `busy`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/ai-host.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/ai-host.js src/core/voice.js test/ai-host.test.js
git commit -m "feat: modul AI host DeepSeek dengan antrean dan fallback"
```

---

### Task 3: Integrasi server (event chat/gift, redaksi key, aiTest, aiStatus)

**Files:**
- Modify: `src/server.js`
- Modify: `src/themes.js` (loadTheme meneruskan `ai: t.ai || {}`)
- Test: `test/niszaaa-server.test.js`

**Interfaces:**
- Consumes: `createAiHost`, `MOODS` dari Task 2; `redactSettings` dari Task 1.
- Produces perintah kontrol `{ type: 'aiTest', text?, name? }`, pesan server `{ type: 'aiStatus', status }` ke control, dan event overlay `{ kind: 'hostThink', at, name }` serta `{ kind: 'host', at, name, userText, text, mood, gift, big, source, test }`.

- [ ] **Step 1: Write failing test**

`test/niszaaa-server.test.js`: spawn `src/server.js` dengan `THEME=niszaaa`, `KIT_DATA_DIR` sementara, dan server mock HTTP lokal yang menjawab `POST /chat/completions` dengan JSON OpenAI `{"teks":"Halo Rina, ayo belajar bareng!","mood":"senyum"}`. Lalu:
1. `/api/health` theme `niszaaa`.
2. Overlay connect `init`: `init.settings.aiApiKey` kosong; `init.theme.settings` mendefinisikan `aiApiKey` dengan `secret: true`.
3. Control kirim `saveSettings` `{ values: { aiApiKey: 'sk-tes-rahasia', aiBaseUrl: mockUrl, aiModel: 'mock-model', aiCooldownMs: 1000 } }`; tunggu overlay `settings`; pastikan `settings.aiApiKey === '********'`, tidak ada pesan WebSocket overlay yang memuat `sk-tes-rahasia`; file `data/theme-settings-niszaaa.json` memuat key asli.
4. Control kirim `saveSettings` `{ values: { aiApiKey: '' } }`; file tetap memuat key asli; overlay tetap `'********'`.
5. Control kirim `aiTest` `{ name: 'Rina', text: 'halo niszaaa' }`; overlay menerima event `host` dengan `text` sesuai mock dan `mood: 'senyum'`; sebagai balasan, control menerima `aiStatus`/event; mock menerima header `Authorization: Bearer sk-tes-rahasia` dan path `/chat/completions`.
6. Control kirim `sim` chat (`{ type: 'sim', kind: 'chat', arg: 'apa kabar' }`) atau `gameTest`? `sim` memakai demo; pastikan overlay menerima `host` untuk balasan komentar (tunggu sampai 4 detik).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/niszaaa-server.test.js`
Expected: FAIL karena tema `niszaaa` belum ada / perintah belum ada.

- [ ] **Step 3: Implement di `src/server.js`**

- Impor `createAiHost` dan `redactSettings`.
- Variabel `let aiHost = null;` dan helper `publicSettings = () => redactSettings(theme, themeSettings)`.
- Di `activate(themeId)`: `aiHost?.clear?.(); aiHost = null;` lalu setelah `themeSettings = ...` buat:
```js
if (theme.ai?.enabled) aiHost = createAiHost({
  config: theme.ai,
  getSettings: () => themeSettings,
  onReply: (r) => {
    broadcast({ type: 'event', ev: { kind: 'host', ...r } });
    warmup = false;
    speak(r.text, { for: '', about: r.kind === 'gift' || r.gift ? 'gift' : 'chat', priority: r.big || r.test });
  },
  onThinking: (t) => broadcast({ type: 'event', ev: { kind: 'hostThink', ...t } }),
  onStatus: (status) => broadcast({ type: 'aiStatus', status }, 'control'),
});
```
Catatan `speak` saat `about === 'chat'` mensyaratkan `themeSettings.hostComment`; theme mendeklarasikan `hostComment: true` sebagai default. Jeda antrean sudah diatur aiHost; `onReply` meneruskan `kind` event asal hanya untuk pemilihan `about` bila perlu (`r.gift ? 'gift' : 'chat'`).
- `emitEvent(ev)`: setelah `broadcast({type:'event', ev})` dan `game?.ingest(ev)`, bila `aiHost && themeSettings.hostComment !== false && (ev.kind === 'chat' || ev.kind === 'gift') && !ev.test` panggil `aiHost.push(ev)`; tetap jalankan `speak(voice.line(...))` karena theme mengosongkan template chat/gift. Bila event `command`/draw tetap seperti biasa.
- `speak(text, meta)`: `priority: PRIORITY.has(about) || Boolean(meta.priority)`.
- `publicTheme` tidak berubah untuk `settings` definisi (tidak ada nilai).
- `init(ws)`: `const settings = publicSettings();` base memakai `settings`; untuk control tambahkan `ai: aiHost?.status() || null`. Jangan kirim `themeSettings` asli.
- `saveSettings(m)`: ambil `patch = { ...(m.values || {}) }`; untuk setiap def `secret: true`, bila `patch[id] === '' || patch[id] === '********'` hapus dari patch. Lalu `themeSettings = settingValues(theme, { ...themeSettings, ...patch })`; simpan file; `broadcast({ type: 'settings', values: publicSettings() }); if (aiHost) broadcast({ type: 'aiStatus', status: aiHost.status() }, 'control');`.
- `CONTROL.aiTest`: `if (!aiHost) return; await aiHost.test({ name: m.name, text: m.text });` setelah selesai kirim `aiStatus` terbaru ke control.
- `publicTheme`/`init` semua nilai settings lewat `publicSettings()`.
- Di `shutdown`: `aiHost?.clear?.()`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/niszaaa-server.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server.js test/niszaaa-server.test.js
git commit -m "feat: integrasi AI host di server dan redaksi API key"
```

---

### Task 4: Tema niszaaa (theme.json, aset, overlay, host panel)

**Files:**
- Create: `themes/niszaaa/theme.json`
- Create: `themes/niszaaa/index.html`
- Create: `themes/niszaaa/overlay.css`
- Create: `themes/niszaaa/overlay.js`
- Create: `themes/niszaaa/host.html`
- Create: `themes/niszaaa/CREDITS.md`
- Create assets: `themes/niszaaa/assets/kelas.jpg`, `themes/niszaaa/assets/niszaaa-{netral,senyum,malu,kaget,cemberut,sedih,bangga,mikir}.png`
- Test: `test/niszaaa-theme.test.js`

**Interfaces:**
- Consumes: event overlay `hostThink`, `host`, `tts`, `settings`, `ready`, `chat`, `gift`; `VoiceFX.setSettings/enqueue/level/speaking/unlock`; `Kit.audio`; `Live.stage`.
- Produces: overlay dan panel host untuk tema `niszaaa`.

- [ ] **Step 1: Write failing test**

`test/niszaaa-theme.test.js`:
- `loadTheme` `niszaaa`: name, 1080x1920, `ai.enabled`, `ai.baseUrl` `https://api.deepseek.com`, `ai.model` `deepseek-chat`, `voice.voice` `id-ID-GadisNeural`, prosody pitch `+25%`, `voice.voices.female.voice` `id-ID-GadisNeural`, settings `aiApiKey` `secret: true`, `aiCooldownMs` default 3000, `hostComment` default true, `voiceFx`/`voiceSoftness` ada.
- Semua 8 file PNG ekspresi dan `kelas.jpg` ada dan berukuran > 10 KB; PNG punya signature PNG.
- `index.html` memuat `/sdk/live-sdk.js`, `/sdk/audio.js`, `/sdk/voice-fx.js`, `/pwa/pwa.js`, manifest, `overlay.css`, `overlay.js`.
- `overlay.js`: ada `has('safe')`, `document.hidden`, `cancelAnimationFrame`, `2.6e6`, `VoiceFX.enqueue`, `VoiceFX.level`, `VoiceFX.setSettings`, `Kit.audio`, `Live.on('settings')`, `Live.on('host')`, `Live.on('hostThink')`, `Live.on('tts')`; daftar 8 mood; memakai `textContent`; tidak ada `innerHTML` dengan data event.
- `overlay.css`: semua `font-size: Npx` >= 20; ada `.safe-zone`.
- `host.html`: manifest, `href="/settings"`, `role="group"` (tanpa `role="tab"`), `body.embed`, `os-panel-height`, input password untuk API key, tombol `aiTest`, `id="aiStatus"`, `id="feed"`.
- `theme.json` tidak memuat `/vi-VN/` dan tidak ada emoji/em dash di teks judul.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/niszaaa-theme.test.js`
Expected: FAIL karena file tema belum ada.

- [ ] **Step 3: Buat aset**

Gunakan generator gambar yang tersedia untuk membuat:
1. `kelas.jpg`: ruang kelas anime sore, jendela besar cahaya keemasan, meja kayu dan papan tulis, tanpa karakter, tanpa neon, tanpa teks, 1080x1920.
2. `niszaaa-netral.png`: karakter anime perempuan separuh badan (potong pinggang) menghadap depan, seragam sailor navy-putih dengan pita biru, rambut panjang gelap, latar transparan/putih polos siap dihapus latar, ekspresi netral lembut.
3. Edit gambar netral untuk 7 ekspresi: `senyum`, `malu` (blush), `kaget` (mata lebar), `cemberut` (tsundere), `sedih`, `bangga`, `mikir`; jaga wajah, pakaian, pencahayaan konsisten.
Hapus latar putih menjadi transparan untuk PNG (gunakan `tools/black-to-alpha.py` tidak cocok untuk latar putih; pakai Python PIL/rembg? tanpa dependency baru: gunakan `uv run --no-project --with pillow --with numpy` dengan skrip singkat flood-fill sudut putih menjadi alpha). Bila alat gambar tidak tersedia, jangan mengaku membuat aset: buat file PNG polos sementara berukuran benar agar tes jalan dan tulis catatan bahwa aset perlu diganti.

- [ ] **Step 4: Buat `theme.json`**

Struktur minimal mengikuti `themes/meme-battle/theme.json` dengan perbedaan:
```json
{
  "name": "Niszaaa · Host AI",
  "description": "Host anime 2D ruang kelas dengan otak AI DeepSeek: membalas komentar dan gift dengan suara lembut dan 8 ekspresi.",
  "width": 1080,
  "height": 1920,
  "ai": {
    "enabled": true,
    "baseUrl": "https://api.deepseek.com",
    "model": "deepseek-chat",
    "timeoutMs": 8000,
    "context": 4,
    "bigGiftCoins": 100,
    "persona": "Kamu Niszaaa, host live anime 2D yang lembut, ramah, sedikit tsundere, dan suka menyemangati penonton. Balas dalam bahasa Indonesia, maksimal 25 kata, sebut nama penonton, jangan pernah menulis link, emoji, atau kata kasar. balas ketat JSON {\"teks\":\"...\",\"mood\":\"...\"} dengan mood salah satu dari netral, senyum, malu, kaget, cemberut, sedih, bangga, mikir."
  },
  "voice": {
    "enabled": true,
    "voice": "id-ID-GadisNeural",
    "prosody": { "pitch": "+25%", "rate": 0.92 },
    "fallback": "local",
    "giftMinCoins": 1,
    "chat": [],
    "gift": [],
    "bigGift": [],
    "join": [],
    "follow": [],
    "title": [],
    "goal": [],
    "draw": [],
    "fallbackWords": [],
    "voices": {
      "female": { "voice": "id-ID-GadisNeural", "prosody": { "pitch": "+25%", "rate": 0.92 } },
      "male": { "voice": "id-ID-ArdiNeural", "prosody": { "pitch": "-4%", "rate": 0.96 } }
    }
  },
  "settings": [
    { "id": "aiApiKey", "label": "API key DeepSeek", "type": "text", "secret": true, "default": "" },
    { "id": "aiBaseUrl", "label": "Alamat API (OpenAI-compatible)", "type": "text", "default": "https://api.deepseek.com" },
    { "id": "aiModel", "label": "Model AI", "type": "text", "default": "deepseek-chat" },
    { "id": "aiCooldownMs", "label": "Jeda setelah balasan", "type": "range", "min": 1000, "max": 10000, "step": 500, "default": 3000, "unit": " ms" },
    { "id": "voiceEnabled", "label": "Suara Niszaaa aktif", "type": "toggle", "default": true },
    { "id": "hostComment", "label": "Niszaaa membalas komentar dan gift", "type": "toggle", "default": true },
    { "id": "voiceVolume", "label": "Volume suara Niszaaa", "type": "range", "min": 0, "max": 100, "step": 5, "default": 90, "unit": "%" },
    { "id": "voiceFx", "label": "Efek suara lembut", "type": "toggle", "default": true },
    { "id": "voiceSoftness", "label": "Tingkat kelembutan suara", "type": "range", "min": 0, "max": 100, "step": 5, "default": 80, "unit": "%" }
  ],
  "periodic": { "everyMinutes": 4, "quietSeconds": 20, "title": "INFO", "items": [] },
  "prompts": { "everySeconds": 90, "quietSeconds": 25, "items": [] },
  "hud": { "title": false, "counters": false, "giftCard": false, "tiers": false, "board": false, "ticker": false, "goal": false, "guide": false },
  "colors": {}, "sounds": {}, "rules": { "joinMode": "all", "joinKeywords": ["halo","hai"], "bigGiftCoins": 100, "giftTiers": [{ "minCoins": 1, "action": "default", "label": "Gift" }], "giftOverrides": [], "chatCommands": [] },
  "actions": [{ "id": "default", "label": "Default", "steps": [] }],
  "titles": [], "goals": [], "characters": [], "animations": {}, "npcs": [], "text": {}
}
```

- [ ] **Step 5: Buat overlay**

`index.html`: struktur `#stage` dengan:
- `section.scene`: `img.bg` `assets/kelas.jpg`; `div.character` berisi dua `img.char-layer` (id `charA`, `charB`) `src="assets/niszaaa-netral.png"`; `div.thinking` teks "Niszaaa sedang berpikir..." (hidden default); `div.talk` indikator "Berbicara" + 5 batang waveform; `aside.bubble` id `hostBubble` (balasan) dan `aside.comment` id `commentBubble` (komentar terakhir); `button#startBtn`.
- Skrip: `/sdk/live-sdk.js`, `/sdk/audio.js`, `/sdk/voice-fx.js`, `/pwa/pwa.js`, `overlay.js`.

`overlay.js`:
- `Live.stage($('stage'), 1080, 1920)`; `?safe` menggambar 5 zona sama dengan meme-battle.
- Preload 8 gambar ekspresi. `setMood(mood)`: validasi mood; ganti lapisan dengan crossfade (opacity 0.25s) memakai `textContent`/`src`, atur `data-mood`.
- `Live.on('hostThink')`: `setMood('mikir')`, tampilkan `thinking`, sembunyikan setelah 10 detik.
- `Live.on('host', ev)`: `setMood(ev.mood)`, isi `hostBubble.textContent = ev.text`, tampilkan gelembung; `commentBubble` berisi `${ev.name}: ${ev.userText || ev.gift || ''}` bila ada; sembunyikan `thinking`; `Kit.audio.sfx('ding')` bila ada.
- `Live.on('chat')`: tampilkan komentar terakhir di `commentBubble`.
- `Live.on('gift')`: tampilkan `${name} kirim ${gift}` di `commentBubble`.
- `Live.on('tts')`: `VoiceFX.enqueue(ev.url, { profile: 'female' })`.
- `Live.on('settings')`: `applyAudio(values)` yang memanggil `VoiceFX.setSettings({ voiceFx: values.voiceFx !== false, voiceSoftness: Number(values.voiceSoftness ?? 80), voiceVolume: Number(values.voiceVolume ?? 90) })`; `Kit.audio?.configure(values, Live.theme?.sounds || {})`.
- `Live.on('ready')`: mulai `Kit.audio.init()`, `applyAudio`, pasang loop `rAF` waveform: baca `VoiceFX.level('female')`, skala tinggi 5 batang `.bar`, set `data-speaking` pada stage dari `VoiceFX.speaking('female')`; loop dibatalkan saat `document.hidden` (`cancelAnimationFrame`), DPR tidak relevan karena DOM; tetap sertakan `Math.min(2, window.devicePixelRatio, Math.sqrt(2.6e6 / Math.max(1, innerWidth * innerHeight)))` hanya jika memakai kanvas — bila tanpa kanvas, tetapkan fungsi `dprCap` yang menghitung `Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2.6e6 / Math.max(1, (stage.clientWidth || 1080) * (stage.clientHeight || 1920))))` untuk label/ukuran, agar budget piksel tetap dihormati.
- Start button: unlock `Kit.audio.init()/music(true)` dan `VoiceFX.unlock()`, fullscreen, wake lock bila ada; sembunyikan saat fullscreen atau `Live.muted`.
- `visibilitychange`: pause/resume loop.
- Data penonton selalu lewat `textContent`.

`overlay.css`:
- Tanpa `font-size` di bawah 20px. Latar `#f3e4cf`, panel krem, aksen biru navy `#27356b` dan merah muda lembut `#e88aa0`.
- `.bg` object-fit cover; `.character` di tengah bawah (sekitar `top: 340px`, tinggi `1040px`), `.char-layer` absolute, transisi opacity .3s, animasi napas kecil 4s.
- `.talk` bawah karakter (di dalam safe zone); `.bars .bar` 5 batang dengan animasi saat `[data-speaking="true"]`; gunakan tinggi dari variable `--lvl`.
- `.bubble` balasan di atas karakter (aman dari safe zone kiri/kanan, lebar 820px, kiri 130px, top 270px), font 30px. `.comment` kecil di atas karakter/kanan, font 24px.
- `.thinking` font 26px.
- `.safe-zone` dan `.start-btn` mengikuti gaya yang ada.
- Semua animasi berhenti saat `prefers-reduced-motion: reduce`.

- [ ] **Step 6: Buat panel host `host.html`**

Struktur mengikuti `themes/mbg-sawit/host.html`:
- Tabs: `ringkasan`, `kontrol`, `aktivitas` (tombol `.tab` dengan `aria-pressed`, bukan `role="tab"`).
- Ringkasan: status AI `id="aiStatus"` (teks "AI siap" / "API key belum diisi" / "Error: ..."), `id="lastReply"` balasan terakhir, kartu jumlah komentar/balasan.
- Kontrol: isian API key (`type="password"`, id `aiKeyInput`, placeholder "Sudah tersimpan" bila `aiApiKey === '********'`), base URL (`aiBaseUrlInput`), model (`aiModelInput`), jeda range (`aiCooldownInput` 1000-10000 step 500), tombol `Simpan` (`saveAi` mengirim `saveSettings`), tombol `Tes AI` (`aiTest` mengirim `{ type:'aiTest', name:'Penguji', text: aiTestText.value }`), tombol `Jeda`? Tema tidak punya game; cukup tombol link overlay.
- Aktivitas: `id="feed"` daftar komentar dan balasan dari event `chat`, `gift`, `host`.
- Skrip: token sama seperti host lain (`os_control_token`/`liveHostToken`), connect `hello role control`, `init` simpan `msg.ai` dan `msg.settings`; `aiStatus` update; `settings` update; `event` tambah feed; `error` log.
- Footer `notifyHeight`/`os-panel-height`, `/pwa/pwa.js`.

- [ ] **Step 7: CREDITS.md**

Catat aset karakter/latar dibuat dengan generator gambar proyek (bukan salinan gambar referensi ber-watermark), suara memakai TTS Edge yang sudah ada.

- [ ] **Step 8: Run test**

Run: `node --test test/niszaaa-theme.test.js`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add themes/niszaaa test/niszaaa-theme.test.js
git commit -m "feat: tema Niszaaa host AI 2D dengan 8 ekspresi"
```

---

### Task 5: Verifikasi penuh, cek visual, dan dokumentasi

**Files:**
- Modify: `docs/superpowers/specs/2026-12-27-niszaaa-ai-host-design.md` (catat saran yang disetujui)
- Modify: `README.md` bila daftar tema disebut (cek dulu)
- Test: seluruh `test/`

- [ ] **Step 1: Update spec**

Tambahkan ringkasan saran yang disetujui: jeda 3 detik setelah balasan dengan estimasi durasi suara, prompt maksimal 25 kata + sebut nama, transisi ekspresi + mood mikir saat menunggu, tombol Tes AI, variasi fallback lokal, gift besar prioritas, filter kata kasar output AI, aset 6-8 ekspresi bila hasil edit tidak konsisten.

- [ ] **Step 2: Run all tests**

Run: `node --test`
Expected: semua lulus.

- [ ] **Step 3: Visual check with local server**

Run server sementara (`KIT_PREVIEW=1 THEME=niszaaa KIT_DATA_DIR=/tmp/opencode/niszaaa-data PORT=3997 node src/server.js`) lalu buka dengan `agent-browser`:
- `/themes/niszaaa/index.html?safe&mute` → screenshot, pastikan karakter, latar, zona aman, tidak ada error konsol.
- `/panel?embed=1` → screenshot, isian API key bertipe password, tombol Tes AI ada.
- Kirim `saveSettings` key palsu lewat WS/console? Minimal cek UI; cek tidak ada `sk-` di HTML.
Matikan server setelah selesai.

- [ ] **Step 4: Commit**

```bash
git add docs README.md
git commit -m "docs: rencana dan catatan tema Niszaaa"
```
