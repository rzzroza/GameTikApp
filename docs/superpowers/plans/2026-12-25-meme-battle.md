# Meme Battle Foundation Implementation Plan

> For agentic workers: execute task by task with TDD where behavior exists.

**Goal:** Pondasi theme `meme-battle` autopilot, satu bahasa Indonesia, teruji, dengan README Indonesia.
**Architecture:** State machine game murni di `src/core/meme-battle.js`; server menyuntik event TikTok, timer, broadcast; overlay dan panel host berupa file statis theme.
**Tech Stack:** Node 20+, `node:test`, `ws`, `tiktok-live-connector`, `msedge-tts` (semua bawaan kit).
**Spec:** `docs/superpowers/specs/2026-12-25-meme-battle-design.md`

## Global Constraints
- Semua teks host/overlay/README Indonesia; TTS hanya `id-ID-*`.
- Kanvas 1080×1920 aman di safe zone; data penonton lewat `textContent`/escape.
- Gift maks 1× per jenis per ronde, hanya saat vote, tanpa judi.
- Durasi default: persiapan 3000 ms, vote 20000 ms, hasil 5000 ms, ranking 12000 ms, 3 ronde/match.

## Review Focus
- Suara kedua dari orang sama, nomor di luar jangkauan, dan vote di luar fase vote diabaikan.
- Rose di detik terakhir membatalkan timer lama dan memberi 20 dtk penuh; Rose lalu Finger Heart tetap 5 kartu; Finger Heart lalu Rose kembali 4 kartu.
- Dua gift Rose berturut-turut hanya berlaku sekali; gift saat hasil diabaikan.
- Overlay yang reload di tengah fase kembali ke state server; nama penonton berisi HTML tampil sebagai teks.
- Server dengan username kosong tetap menjalankan autopilot.

## Tasks

### Task 1: Konten & theme shell
- Create `themes/meme-battle/content/situations.json` (20 situasi orisinal), `cards.json` (20 kartu placeholder orisinal: id, emoji, text, color), `game.json` (durasi + gift).
- Create `themes/meme-battle/theme.json` minimal untuk kit (nama, ukuran, voice Indonesia, rules kosong aman).
- Test: `node --test test/meme-battle.test.js` memuat konten, memastikan 20 item unik dan field wajib.

### Task 2: Core game (`src/core/meme-battle.js`)
- TDD `test/meme-battle.test.js`: start → prep → vote → hasil → ranking → match baru; vote valid/duplikat/nomor salah/fase salah; pemenang tunggal/seri/tanpa suara & poin; ranking tie; Rose reset kartu+vote+timer, sekali per ronde, ganti semua kartu; Finger Heart tambah kartu ke-5, sekali, timer tidak reset; urutan Rose/Finger; gift matching by id/nama; gift di fase non-vote diabaikan; pengirim gift tidak dapat poin; 3 ronde reset match; kustomisasi gift dari config; `loadMemeBattleContent(dir)`.
- API: `createMemeBattle({situations, cards, config, now, setTimer, clearTimer, rng, onChange, onSpeak})`; `{state, start, ingest, newMatch, destroy}`. `state()` mengembalikan salinan aman.
- Implementasi sampai semua tes lulus.

### Task 3: Suara Indonesia
- Tulis tes gagal: `VOICES` semua `id-ID-`; lalu ubah `src/core/tts.js` (`VOICES`, fallback lokal culture `id-ID`). Jalankan `node --test test/tts.test.js`.

### Task 4: Integrasi server
- `src/server.js`: muat game di `activate`, destroy saat ganti theme; `emitEvent` meneruskan `chat`/`gift` ke game; `init` sertakan `game`; broadcast event `{kind:'game', state}`; kontrol `gameControl` (`newMatch`) dan `gameTest` (`votes`, `rose`, `fingerHeart`) lewat `engine.ingest`; `/` → `host.html` theme bila ada; `/control/` → `/` untuk theme ber-host; `speak` prioritas `game`; config default theme `meme-battle`, provider `connector`, autoConnect true, allowLan true.
- Verifikasi: `node --test` semua lulus; spawn server dan WS client cek init, simulasi vote/Rose/Finger Heart lewat pipeline, endpoint `/` dan `/overlay`.

### Task 5: Panel host (`themes/meme-battle/host.html`)
- Satu file HTML responsif Indonesia: status koneksi TikTok + input username + tombol sambung, status ronde/fase/timer, skor, tombol Match baru, tes 5 vote / Rose / Finger Heart (nonaktif di luar fase vote), link `/overlay`.

### Task 6: Overlay (`themes/meme-battle/index.html`, `overlay.css`, `overlay.js`)
- Pakai `/sdk/live-sdk.js` (`Live.stage`, `Live.on('game'|'tts'|'ready'|'settings')`), render fase prep/vote/result/ranking, 4–5 kartu, timer dari `phaseEndsAt` dengan offset jam server, hasil & pemenang, ranking, chip gift. Aman `textContent`. Tombol "Layar penuh · suara" (requestFullscreen, unlock audio, wake lock).

### Task 7: README + verifikasi akhir
- Tulis `README.md` Indonesia lengkap; simulasi server + tes; cek `git status`; laporkan apa yang belum diuji di perangkat asli.
