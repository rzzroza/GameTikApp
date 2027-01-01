import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Aturan bahasa di CONTRIBUTING.md cuma jadi janji kalau tidak ada yang memeriksanya.
// Tes ini menjaga satu hal sempit: komentar kode yang dibaca manusia berbahasa Indonesia.
// Kode, string, dan nama properti boleh berbahasa Inggris; itu urusan lain.

const ROOT = path.resolve(import.meta.dirname, '..');
const DIRS = ['src', 'public/sdk', 'public/pwa', 'tools'];

// Kata yang hampir tidak mungkin muncul di komentar Indonesia. Kalau sebuah komentar
// memuat tiga di antaranya, komentar itu berbahasa Inggris.
const ENGLISH = /\b(the|and|are|with|from|this|that|when|which|will|can|has|all|of|to|in|or|as|at|it|its|their|they|per|each|every|only|without|before|after|into|over|such|was|were|been|does|do|use|used|uses|make|makes|need|needs|you|your|same|more|less|than|both|then|there|where|while|because|so|if|by|who|what|how|why|not|but|for|is)\b/gi;
// Kalimat yang menyebut API tetap sah walau banyak istilah Inggris, selama ada
// penanda Indonesia. Ini menyelamatkan contoh seperti "voice.delay menunda ucapan".
const INDONESIAN = /\b(yang|tidak|dengan|untuk|dari|dalam|bisa|sudah|karena|supaya|agar|kalau|saat|harus|hanya|juga|atau|ini|itu|dulu|jadi|masih|belum|perlu|cara|lebih|tanpa|punya|ambil|pakai|waktu|nama|nilai|dipakai|halaman|berkas|bila|jika|maka|oleh|akan|telah|sedang|setelah|sebelum|pada|kepada|adalah|bukan|tetap|sama|antara|seperti|memakai|menjadi|berarti|dibuang|diambil|ditaruh|ditulis|gagal|berhenti|berjalan|masuk|keluar|bawah|atas|kiri|kanan|awal|akhir|baru|lama|kecil|besar|cepat|lambat|penonton|suara|gambar|berkas|layar|tombol|pesan|warna|ukuran|bentuk|gerak|orang|tema|server)\b/gi;

function jsFiles(dir, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'vendor' || e.name.startsWith('.')) continue;
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) jsFiles(rel, out);
    else if (/\.(js|mjs)$/.test(e.name)) out.push(rel);
  }
  return out;
}

// Komentar yang memuat isi string JSON tidak dinilai: contoh konfigurasi memang berbahasa Inggris.
const body = (line) => {
  const m = line.match(/^\s*(?:\/\/|\*|\/\*)\s*(.+?)\s*$/);
  return m ? m[1].replace(/\*\/$/, '') : null;
};

test('komentar kode berbahasa Indonesia, bukan Inggris', () => {
  const offenders = [];
  for (const file of DIRS.flatMap((d) => jsFiles(d))) {
    const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n');
    for (const [i, line] of lines.entries()) {
      const text = body(line);
      if (!text || text.split(/\s+/).length < 4) continue;
      const prose = text.replace(/"[^"]*"/g, '').replace(/'[^']*'/g, '');
      if ((prose.match(ENGLISH) || []).length < 3) continue;
      if ((prose.match(INDONESIAN) || []).length > 0) continue;
      offenders.push(`${file}:${i + 1} ${text.slice(0, 70)}`);
    }
  }
  assert.deepEqual(offenders, [], 'komentar Inggris masih tersisa');
});

test('judul tes berbahasa Indonesia', () => {
  // Judul tes adalah kalimat yang dibaca saat tes gagal, jadi ikut aturan bahasa.
  const offenders = [];
  for (const file of fs.readdirSync(path.join(ROOT, 'test')).filter((f) => f.endsWith('.js'))) {
    const lines = fs.readFileSync(path.join(ROOT, 'test', file), 'utf8').split('\n');
    for (const [i, line] of lines.entries()) {
      const m = line.match(/(?:test|it|describe)\(\s*['"`](.+?)['"`]/);
      if (!m) continue;
      const prose = m[1].replace(/"[^"]*"/g, '').replace(/'[^']*'/g, '');
      if ((prose.match(ENGLISH) || []).length < 2) continue;
      if ((prose.match(INDONESIAN) || []).length > 0) continue;
      offenders.push(`${file}:${i + 1} ${m[1].slice(0, 70)}`);
    }
  }
  assert.deepEqual(offenders, [], 'judul tes Inggris masih tersisa');
});

test('dokumen yang dibaca manusia berbahasa Indonesia', () => {
  // AGENTS.md satu-satunya dokumen Inggris sampai commit ini; aturannya sekarang satu bahasa.
  const docs = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'DESIGN.md', 'SECURITY.md'];
  const offenders = [];
  for (const doc of docs) {
    if (!fs.existsSync(path.join(ROOT, doc))) continue;
    const text = fs.readFileSync(path.join(ROOT, doc), 'utf8');
    const id = (text.match(INDONESIAN) || []).length;
    const en = (text.match(ENGLISH) || []).length;
    if (en > id) offenders.push(`${doc} (id=${id} en=${en})`);
  }
  assert.deepEqual(offenders, [], 'ada dokumen yang masih berbahasa Inggris');
});

test('tidak ada emoji dan em dash di teks yang dilihat pengguna', () => {
  // Teks tema juga dilihat penonton, jadi aturannya berlaku di sana juga.
  const themes = fs.readdirSync(path.join(ROOT, 'themes'), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .flatMap((e) => ['theme.json', 'index.html', 'host.html', 'theme.js']
      .map((f) => path.posix.join('themes', e.name, f))
      .filter((f) => fs.existsSync(path.join(ROOT, f))));
  const files = ['public/app.html', ...DIRS.flatMap((d) => jsFiles(d)), ...themes];
  const offenders = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (/[\u2014\u2013]/.test(text)) offenders.push(`${file}: em dash`);
    if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text)) offenders.push(`${file}: emoji`);
  }
  assert.deepEqual(offenders, [], 'ada emoji atau em dash');
});
