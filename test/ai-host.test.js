import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAiHost, MOODS, FALLBACK, safeBaseUrl } from '../src/core/ai-host.js';
import { readableChat } from '../src/core/voice.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const okJson = (content) => ({ ok: true, json: async () => ({ choices: [{ message: { content } }] }) });

function makeHost(opts = {}) {
  const replies = [];
  const thinks = [];
  const requests = [];
  const settings = {
    aiBaseUrl: 'https://api.deepseek.com',
    aiApiKey: 'sk-tes',
    aiModel: 'deepseek-chat',
    aiCooldownMs: 1,
    ...(opts.settings || {}),
  };
  let n = 0;
  const fetchImpl = opts.fetchImpl || (async (url, init) => {
    requests.push({ url, init, body: JSON.parse(init.body) });
    n++;
    return okJson(JSON.stringify({ teks: `Halo Rina nomor ${n}, semangat ya!`, mood: 'senyum' }));
  });
  const host = createAiHost({
    config: {
      enabled: true,
      timeoutMs: 200,
      baseSpeechMs: 1,
      msPerChar: 0,
      bigGiftCoins: 100,
      context: 4,
      persona: 'Kamu Niszaaa, host anime yang lembut.',
      ...(opts.config || {}),
    },
    getSettings: () => settings,
    fetchImpl,
    onReply: (r) => replies.push(r),
    onThinking: (t) => thinks.push(t),
    onStatus: () => {},
  });
  return { host, replies, thinks, requests, settings };
}

const chat = (name, text, at = Date.now()) => ({ kind: 'chat', user: { name }, text, at });
const gift = (name, opts = {}) => ({ kind: 'gift', user: { name }, gift: { name: opts.gift || 'Rose' }, count: opts.count || 1, total: opts.total || 1, big: Boolean(opts.big), at: Date.now() });

test('ai-host: balasan OpenAI-compatible yang sah dipakai dan permintaan membawa auth serta persona', async () => {
  const { host, requests, replies } = makeHost({
    fetchImpl: async (url, init) => {
      requests.push({ url, init, body: JSON.parse(init.body) });
      return okJson(JSON.stringify({ teks: 'Halo Rina, senang kamu datang!', mood: 'senyum' }));
    },
  });
  assert.equal(host.push(chat('Rina', 'halo kak')), true);
  await wait(5);
  assert.equal(replies.length, 1);
  assert.equal(replies[0].text, 'Halo Rina, senang kamu datang!');
  assert.equal(replies[0].mood, 'senyum');
  assert.equal(replies[0].source, 'ai');
  assert.equal(requests[0].url, 'https://api.deepseek.com/chat/completions');
  assert.equal(requests[0].init.headers.Authorization, 'Bearer sk-tes');
  assert.match(requests[0].body.messages[0].content, /Niszaaa/);
  assert.equal(requests[0].body.model, 'deepseek-chat');
  assert.deepEqual(requests[0].body.response_format, { type: 'json_object' });
});

test('ai-host: kata terlarang, tautan, atau teks kosong jatuh ke balasan lokal', async () => {
  for (const bad of ['Halo Rina, dasar anjing!', 'Lihat http://contoh.com ya', '   ']) {
    const { host, replies } = makeHost({
      fetchImpl: async () => okJson(JSON.stringify({ teks: bad, mood: 'senyum' })),
    });
    host.push(chat('Rina', 'halo'));
    await wait(5);
    assert.equal(replies[0].source, 'local', `should fallback for ${JSON.stringify(bad)}`);
    assert.ok(MOODS.includes(replies[0].mood));
    assert.ok(replies[0].text.includes('Rina'));
  }
});

test('ai-host: error fetch dan JSON rusak jatuh ke fallback tanpa melempar', async () => {
  const failing = makeHost({ fetchImpl: async () => { throw new Error('jaringan mati'); } });
  failing.host.push(chat('Budi', 'halo'));
  await wait(5);
  assert.equal(failing.replies[0].source, 'local');
  assert.match(failing.host.status().lastError, /jaringan mati/);

  const broken = makeHost({ fetchImpl: async () => okJson('bukan json') });
  broken.host.push(chat('Siti', 'halo'));
  await wait(5);
  assert.equal(broken.replies[0].source, 'local');
  assert.ok(broken.replies[0].text.includes('Siti'));
});

test('ai-host: API key yang hilang memakai fallback tanpa memanggil fetch dan melaporkan belum siap', async () => {
  let called = 0;
  const { host, replies } = makeHost({
    settings: { aiApiKey: '' },
    fetchImpl: async () => { called++; return okJson('{}'); },
  });
  assert.equal(host.status().ready, false);
  host.push(chat('Dewi', 'apa kabar'));
  await wait(5);
  assert.equal(called, 0);
  assert.equal(replies[0].source, 'local');
  assert.ok(replies[0].text.includes('Dewi'));
});

test('ai-host: komentar terbaru menang selama cooldown 3 detik', async () => {
  const { host, replies } = makeHost({
    fetchImpl: async (url, init) => {
      const body = JSON.parse(init.body);
      const prompt = body.messages[body.messages.length - 1].content;
      const name = (prompt.match(/Penonton (\S+)/) || [])[1] || '?';
      return okJson(JSON.stringify({ teks: `Halo ${name}, siap!`, mood: 'senyum' }));
    },
    config: { baseSpeechMs: 10, msPerChar: 1 },
  });
  const settings = host; // keep reference
  host.push(chat('A', 'komentar A'));
  await wait(5);
  assert.equal(replies.length, 1);
  host.push(chat('B', 'komentar B'));
  host.push(chat('C', 'komentar C'));
  await wait(60);
  assert.equal(replies.length, 2);
  assert.equal(replies[1].userText, 'komentar C');
  assert.ok(replies[1].text.includes('C'));
});

test('ai-host: gift besar mendahului cooldown dan meminta mood bangga atau kaget', async () => {
  const requests = [];
  const { host, replies } = makeHost({
    config: { baseSpeechMs: 1, msPerChar: 0, bigGiftCoins: 100 },
    settings: { aiCooldownMs: 5000 },
    fetchImpl: async (url, init) => {
      const body = JSON.parse(init.body);
      requests.push(body);
      return okJson(JSON.stringify({ teks: 'Wah Rina, makasih banyak!', mood: 'kaget' }));
    },
  });
  host.push(chat('A', 'halo'));
  await wait(5);
  assert.equal(replies.length, 1);
  // now in a 5 second cooldown; a big gift must not wait
  host.push(gift('Rina', { gift: 'Rocket', big: true, total: 500 }));
  await wait(20);
  assert.equal(replies.length, 2);
  assert.equal(replies[1].mood, 'kaget');
  const prompt = requests[requests.length - 1].messages.at(-1).content;
  assert.match(prompt, /bangga/);
  assert.match(prompt, /kaget/);
});

test('ai-host: riwayat dari balasan sebelumnya dikirim sebagai konteks', async () => {
  const { host, requests } = makeHost();
  host.push(chat('Rina', 'suka pelajaran apa'));
  await wait(5);
  host.push(chat('Budi', 'halo juga'));
  await wait(20);
  host.push(chat('Siti', 'lanjut dong'));
  await wait(20);
  assert.ok(requests.length >= 3);
  const last = requests[requests.length - 1].body.messages;
  const joined = last.map((m) => m.content).join('\n');
  assert.match(joined, /suka pelajaran apa/);
  assert.match(joined, /Budi/);
});

test('ai-host: fallback inti bersifat netral dan tidak pernah menyebut nama host', () => {
  // Nama host milik tema (ai.fallback). Core hanya jaring terakhir, jadi tidak boleh
  // menyebut nama siapa pun: dulu semua kalimatnya menyebut "Niszaaa" dari tema yang sudah dihapus.
  for (const mood of Object.keys(FALLBACK)) {
    assert.ok(Array.isArray(FALLBACK[mood]) && FALLBACK[mood].length >= 1, `${mood} needs fallback lines`);
    for (const line of FALLBACK[mood]) assert.doesNotMatch(line, /Niszaaa/i, `${mood}: nama host tema lain bocor`);
  }
  // Setiap jenis event butuh kalimat, kalau tidak pick(undefined) mematikan server.
  for (const key of ['netral', 'gift', 'bigGift']) assert.ok(FALLBACK[key]?.length, `${key} wajib ada`);
});

test('ai-host: fallback tema dipakai sebelum fallback inti', async () => {
  const out = [];
  const host = createAiHost({
    // mood komentar dipilih acak, jadi semua kandidat harus punya kalimat tema
    config: { enabled: true, fallback: { netral: ['Khas tema {ten}'], senyum: ['Khas tema {ten}'], malu: ['Khas tema {ten}'], cemberut: ['Khas tema {ten}'] }, timeoutMs: 200, context: 0, baseSpeechMs: 1, msPerChar: 0 },
    getSettings: () => ({ aiApiKey: '' }),
    onReply: (r) => out.push(r),
  });
  host.push(chat('Rina', 'halo'));
  await wait(20);
  assert.equal(out[0].text, 'Khas tema Rina');
});

test('ai-host: komentar kecil tidak pernah menimpa gift besar yang menunggu', async () => {
  const calls = [];
  const host = createAiHost({
    config: { enabled: true, timeoutMs: 5000, context: 0 },
    getSettings: () => ({ aiApiKey: 'k', aiCooldownMs: 0 }),
    fetchImpl: async (url, opts) => {
      calls.push(JSON.parse(opts.body).messages.at(-1).content);
      await wait(40);
      return okJson(JSON.stringify({ teks: 'ok', mood: 'senyum' }));
    },
  });
  host.push({ kind: 'chat', user: { name: 'X' }, text: 'pertama' });
  await wait(5);
  host.push({ kind: 'gift', user: { name: 'BIG' }, gift: { name: 'Galaxy' }, total: 999 });
  await wait(5);
  host.push({ kind: 'chat', user: { name: 'kecil' }, text: 'halo' });
  await wait(250);
  assert.ok(calls.some((c) => c.includes('Galaxy')), 'big gift must still be answered');
});

test('ai-host: gift besar dijawab sebelum komentar biasa yang menunggu', async () => {
  const calls = [];
  const host = createAiHost({
    // durasi bicara dipersingkat: tes ini soal urutan, bukan soal waktu
    config: { enabled: true, timeoutMs: 5000, context: 0, baseSpeechMs: 1, msPerChar: 0 },
    getSettings: () => ({ aiApiKey: 'k', aiCooldownMs: 0 }),
    fetchImpl: async (url, opts) => {
      calls.push(JSON.parse(opts.body).messages.at(-1).content);
      await wait(40);
      return okJson(JSON.stringify({ teks: 'ok', mood: 'senyum' }));
    },
  });
  host.push({ kind: 'gift', user: { name: 'A' }, gift: { name: 'Rose' }, total: 500 });
  await wait(10);
  host.push({ kind: 'chat', user: { name: 'B' }, text: 'biasa' });
  await wait(220);
  assert.ok(calls[0].includes('gift'), 'big gift must be first');
  assert.ok(calls.length >= 2, 'the waiting comment must still be answered');
});

test('ai-host: base URL tidak boleh menjangkau internet lewat http polos atau alamat metadata', () => {
  assert.equal(safeBaseUrl('https://api.deepseek.com'), 'https://api.deepseek.com');
  assert.equal(safeBaseUrl('https://api.deepseek.com/v1'), 'https://api.deepseek.com/v1');
  assert.equal(safeBaseUrl('https://api.deepseek.com/v1/'), 'https://api.deepseek.com/v1');
  assert.equal(safeBaseUrl('http://127.0.0.1:11434/v1'), 'http://127.0.0.1:11434/v1', 'self-hosted model stays allowed');
  assert.equal(safeBaseUrl('http://192.168.1.9:1234/v1'), 'http://192.168.1.9:1234/v1');
  for (const bad of [
    'http://api.deepseek.com',
    'https://169.254.169.254',
    'http://169.254.169.254/latest/meta-data',
    // bentuk IPv6-mapped: URL menormalkannya jadi [::ffff:a9fe:a9fe], jadi pemeriksaan
    // IPv4 biasa tidak kena. Ini alamat metadata cloud lewat pintu lain.
    'https://[::ffff:169.254.169.254]/latest/meta-data',
    'http://[::ffff:169.254.169.254]',
    'ftp://api.deepseek.com',
    'not a url',
    '',
  ]) assert.equal(safeBaseUrl(bad), '', `${bad} must be rejected`);
});

test('ai-host: gateway loopback dan LAN siap tanpa API key, alamat publik tetap butuh key', async () => {
  const { isLocalUrl } = await import('../src/core/ai-host.js');
  assert.equal(isLocalUrl('http://127.0.0.1:11434/v1'), true);
  assert.equal(isLocalUrl('http://192.168.1.10:1234/v1'), true);
  assert.equal(isLocalUrl('http://localhost:8080/v1'), true);
  assert.equal(isLocalUrl('https://api.deepseek.com'), false);
  // Jalur tanpa key tidak boleh membuka lubang ke alamat metadata cloud.
  assert.equal(isLocalUrl('http://169.254.169.254'), false);
  assert.equal(isLocalUrl('http://[::ffff:169.254.169.254]'), false);
  assert.equal(isLocalUrl('http://[::1]:11434/v1'), true);

  let called = 0;
  const local = makeHost({
    settings: { aiApiKey: '', aiBaseUrl: 'http://127.0.0.1:11434/v1', aiModel: 'llama3' },
    fetchImpl: async (url, init) => {
      called++;
      local.requests.push({ url, init, body: JSON.parse(init.body) });
      return okJson(JSON.stringify({ teks: 'Halo', mood: 'senyum' }));
    },
  });
  assert.equal(local.host.status().ready, true);
  local.host.push(chat('Siti', 'halo'));
  await wait(5);
  assert.equal(called, 1);
  assert.equal(local.replies[0].source, 'ai');
  assert.equal(local.requests[0].init.headers.Authorization, undefined, 'tanpa key tidak boleh mengirim header kosong');

  const publik = makeHost({ settings: { aiApiKey: '', aiBaseUrl: 'https://api.deepseek.com' }, fetchImpl: async () => { called++; return okJson('{}'); } });
  assert.equal(publik.host.status().ready, false);
});

test('ai-host: base URL berbahaya jatuh ke balasan lokal, bukan dipanggil', async () => {
  let called = '';
  const replies = [];
  const host = createAiHost({
    config: { enabled: true, timeoutMs: 2000, context: 0 },
    getSettings: () => ({ aiApiKey: 'k', aiBaseUrl: 'https://169.254.169.254' }),
    fetchImpl: async (url) => { called = String(url); return okJson('{}'); },
    onReply: (r) => replies.push(r),
  });
  host.push({ kind: 'chat', user: { name: 'Rina' }, text: 'halo' });
  await wait(50);
  assert.equal(called, '', 'must not fetch a private address');
  assert.equal(replies[0]?.source, 'local');
});

test('ai-host: balasan yang mengikuti persona 25 kata dipakai, bukan dibuang', async () => {
  // Bug nyata: batas 90 karakter milik komentar dipakai untuk balasan AI, sedangkan
  // persona meminta maksimal 25 kata. 25 kata bahasa Indonesia lewat 100 karakter,
  // jadi SEMUA balasan wajar dibuang dan diganti kalimat cadangan.
  const patuh = [
    'Halo Rina, terima kasih sudah mampir ke live kami malam ini, semoga harimu menyenangkan dan rezekimu lancar selalu ya!',
    'Wah Budi, pertanyaanmu bagus sekali! Belajar itu menyenangkan kalau dilakukan sambil bermain, jangan menyerah ya.',
  ];
  for (const teks of patuh) {
    assert.ok(teks.length > 90, 'sampel harus lebih panjang dari batas komentar');
    const { host, replies } = makeHost({ fetchImpl: async () => okJson(JSON.stringify({ teks, mood: 'senyum' })) });
    host.push(chat('Rina', 'halo kak'));
    await wait(5);
    assert.equal(replies[0].source, 'ai', `balasan ${teks.length} karakter harus dipakai`);
    assert.equal(replies[0].text, teks);
  }
});

test('ai-host: komentar panjang yang wajar tetap sampai ke model', async () => {
  // Komentar TikTok boleh 150 karakter. Batas 90 membuangnya diam-diam sebelum AI melihat.
  const panjang = 'Kak, aku mau cerita dong, hari ini aku baru pertama kali nonton live kamu dan ternyata seru banget, aku sampai lupa waktu!';
  assert.ok(panjang.length > 90 && panjang.length <= 150, 'komentar wajar, masih di bawah batas TikTok');
  let dipanggil = 0;
  const out = [];
  const host = createAiHost({
    config: { enabled: true, timeoutMs: 200, context: 0, baseSpeechMs: 1, msPerChar: 0 },
    getSettings: () => ({ aiApiKey: 'k', aiCooldownMs: 0 }),
    fetchImpl: async () => { dipanggil++; return okJson(JSON.stringify({ teks: 'Seru ya, makasih ceritanya!', mood: 'senyum' })); },
    onReply: (r) => out.push(r),
  });
  assert.equal(host.push({ kind: 'chat', user: { name: 'Rina' }, text: panjang }), true);
  await wait(30);
  assert.equal(dipanggil, 1, 'komentar panjang tetap harus dibalas');
  assert.equal(out[0].source, 'ai');
});

test('ai-host: setiap jenis event punya fallback inti, bahkan tanpa fallback tema', async () => {
  // Kalau core hanya punya "netral", gift di tema tanpa ai.fallback memanggil pick(undefined)
  // dan server mati. Setiap jenis event harus punya kalimat.
  for (const ev of [
    { kind: 'chat', user: { name: 'Rina' }, text: 'halo' },
    { kind: 'gift', user: { name: 'Rina' }, gift: { name: 'Rose' }, total: 5 },
    { kind: 'gift', user: { name: 'Rina' }, gift: { name: 'Galaxy' }, total: 999, big: true },
  ]) {
    const out = [];
    const host = createAiHost({
      config: { enabled: true, timeoutMs: 200, context: 0, baseSpeechMs: 1, msPerChar: 0 },
      getSettings: () => ({ aiApiKey: '' }),
      onReply: (r) => out.push(r),
    });
    host.push(ev);
    await wait(20);
    assert.ok(out[0], `${ev.kind} harus tetap dibalas`);
    assert.ok(out[0].text.includes('Rina'), `${ev.kind}: nama penonton disebut`);
    assert.ok(MOODS.includes(out[0].mood), `${ev.kind}: mood valid`);
  }
});

test('ai-host: balasan yang terlalu panjang dipotong di akhir kalimat, bukan dibuang', async () => {
  // Model kadang mengabaikan "maksimal 25 kata". Dulu balasan seperti itu dibuang
  // seluruhnya dan diganti kalimat cadangan. Sekarang dipotong di batas kalimat.
  const panjang = 'Halo Rina, terima kasih banyak sudah mampir ke live kami malam ini. Semoga harimu menyenangkan dan rezekimu lancar selalu ya. Jangan lupa istirahat yang cukup dan sampai jumpa besok malam di live lagi!';
  assert.ok(panjang.length > 180, 'sampel harus melewati batas');
  const { host, replies } = makeHost({ fetchImpl: async () => okJson(JSON.stringify({ teks: panjang, mood: 'senyum' })) });
  host.push(chat('Rina', 'halo kak'));
  await wait(5);
  assert.equal(replies[0].source, 'ai', 'balasan tetap dipakai, bukan dibuang');
  assert.ok(replies[0].text.length <= 180, 'hasil akhir tidak melewati batas');
  assert.ok(replies[0].text.endsWith('ya.'), 'dipotong di akhir kalimat, bukan di tengah kata');
  assert.ok(!replies[0].text.includes('Jangan lupa istirahat'), 'kalimat yang tidak muat dibuang');
});

test('ai-host: komentar biasa tetap dibuang saat terlalu panjang, bukan dipotong', () => {
  // Untuk komentar, memotong berbahaya: artinya berubah. Komentar kepanjangan dibuang.
  const panjang = 'kata '.repeat(40);
  assert.equal(readableChat(panjang, [], 150), '', 'komentar lebih dari 150 karakter dibuang utuh');
});

test('ai-host: fetch yang tidak pernah selesai tidak bisa membekukan host', async () => {
  // Bug nyata: abort hanya berhasil kalau fetch menghormati signal. Kalau koneksi
  // menggantung diam-diam, busy tidak pernah dilepas dan host berhenti membalas selamanya.
  const out = [];
  let calls = 0;
  const host = createAiHost({
    config: { enabled: true, timeoutMs: 120, context: 0, baseSpeechMs: 1, msPerChar: 0 },
    getSettings: () => ({ aiApiKey: 'k', aiCooldownMs: 0 }),
    fetchImpl: () => { calls++; return new Promise(() => {}); }, // tidak pernah selesai
    onReply: (r) => out.push(r),
  });
  host.push(chat('A', 'satu'));
  await wait(400);
  assert.equal(host.status().busy, false, 'busy harus dilepas walau fetch menggantung');
  assert.equal(out[0].source, 'local', 'jatuh ke kalimat cadangan');
  host.push(chat('B', 'dua'));
  await wait(250);
  assert.equal(calls, 2, 'chat berikutnya tetap dilayani');
  assert.equal(out.length, 2);
});

test('ai-host: cooldown tetap berlaku walau belum ada yang antre', async () => {
  // Bug nyata: jeda hanya hidup selama timer menunggu antrean. Begitu timer habis
  // tanpa antrean, komentar berikutnya dibalas seketika dan aiCooldownMs tidak
  // berefek sama sekali. Sekarang jeda dihitung dari waktu balasan terakhir.
  const times = [];
  const host = createAiHost({
    config: { enabled: true, timeoutMs: 300, context: 0, baseSpeechMs: 1, msPerChar: 0 },
    getSettings: () => ({ aiApiKey: 'k', aiCooldownMs: 500 }),
    fetchImpl: async () => { times.push(Date.now()); return okJson(JSON.stringify({ teks: 'ok', mood: 'senyum' })); },
  });
  host.push(chat('A', 'satu'));
  await wait(120);
  const sebelum = times.length;
  host.push(chat('B', 'dua'));
  await wait(200);
  assert.equal(times.length, sebelum, 'komentar kedua harus menunggu jeda, bukan dibalas langsung');
  await wait(600);
  assert.equal(times.length, sebelum + 1, 'antrean tetap jalan setelah jeda lewat');
});

test('ai-host: gift besar tetap mendahului cooldown', async () => {
  // Gift besar tidak boleh menunggu: itu yang membuat penonton merasa dihargai.
  const times = [];
  const isi = [];
  const host = createAiHost({
    config: { enabled: true, timeoutMs: 300, context: 0, baseSpeechMs: 1, msPerChar: 0 },
    getSettings: () => ({ aiApiKey: 'k', aiCooldownMs: 5000 }),
    fetchImpl: async (u, o) => { times.push(Date.now()); isi.push(JSON.parse(o.body).messages.at(-1).content); return okJson(JSON.stringify({ teks: 'ok', mood: 'kaget' })); },
  });
  host.push(chat('A', 'satu'));
  await wait(120);
  host.push({ kind: 'gift', user: { name: 'B' }, gift: { name: 'Galaxy' }, total: 999 });
  await wait(200);
  assert.equal(times.length, 2, 'gift besar menyalip jeda 5 detik');
  assert.match(isi[1], /Galaxy/);
});
