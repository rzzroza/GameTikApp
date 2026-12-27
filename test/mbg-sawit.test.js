import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GIFT_ACTIONS, DEFAULT_WEIGHTS, sanitizeGifts, loadMbgSawitContent, matchStall, createMbgSawit,
} from '../src/core/mbg-sawit.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THEME = path.join(ROOT, 'themes/mbg-sawit');

function rngFrom(seed = 1) {
  let s = seed;
  return () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
}
function harness(opts = {}) {
  const content = loadMbgSawitContent(THEME);
  let t = 1_000_000;
  const spoken = [];
  const game = createMbgSawit({
    menu: opts.menu || content.menu,
    config: opts.config || content.config,
    now: () => t,
    rng: opts.rng || rngFrom(7),
    onChange: opts.onChange,
    onSpeak: (text, meta) => spoken.push({ text, meta }),
  });
  return { game, spoken, advance: (ms) => { t += ms; }, now: () => t };
}
const chat = (g, id, text, name = `Nama ${id}`) => g.ingest({ kind: 'chat', user: { id, name }, text });
const sendGift = (g, id, gift, total = 1, count = 1, name = `Nama ${id}`) =>
  g.ingest({ kind: 'gift', user: { id, name }, gift, total, count });

test('content: 24 Indonesian menus and weights 1,2,3,4,5,10 are loaded', () => {
  const c = loadMbgSawitContent(THEME);
  assert.equal(c.menu.length, 24);
  assert.equal(new Set(c.menu).size, 24);
  assert.ok(c.menu.every((m) => typeof m === 'string' && m.length >= 4 && !/[^\p{L}\p{N}\s-]/u.test(m)));
  assert.deepEqual(c.config.weights, DEFAULT_WEIGHTS);
  assert.deepEqual(c.config.gifts.map((g) => g.id), ['5655', '5487']);
  for (const g of c.config.gifts) assert.ok(GIFT_ACTIONS.includes(g.action));
  assert.throws(() => loadMbgSawitContent(path.join(ROOT, 'themes/template')), /menu kosong|ENOENT/);
});

test('matchStall: keyword words only, case and punctuation tolerant, first keyword wins', () => {
  assert.equal(matchStall('mbg'), 'mbg');
  assert.equal(matchStall('Ayo SAWIT dong!'), 'sawit');
  assert.equal(matchStall('mbg-sawit'), 'mbg');
  assert.equal(matchStall('sawit, mbg'), 'sawit');
  assert.equal(matchStall('mbg2'), '');
  assert.equal(matchStall('tidak ada'), '');
  assert.equal(matchStall(''), '');
  assert.equal(matchStall('  Mbg  '), 'mbg');
});

test('chat: comment without a stall is ignored; mbg/sawit joins and can switch any time', () => {
  const h = harness();
  const g = h.game;
  assert.equal(chat(g, 'a', 'Halo semua'), false);
  assert.equal(g.state().stalls.mbg.items, 0);
  assert.equal(chat(g, 'a', 'mbg'), true);
  let s = g.state();
  assert.equal(s.stalls.mbg.items, 1);
  assert.equal(s.stalls.sawit.items, 0);
  assert.equal(s.totals.chats, 1);
  assert.equal(chat(g, 'a', 'makan mbg lagi'), true);
  assert.equal(chat(g, 'a', 'pindah ke SAWIT'), true);
  s = g.state();
  assert.equal(s.stalls.mbg.items, 2);
  assert.equal(s.stalls.sawit.items, 1);
  assert.ok(s.totals.sawitKg >= 1 && s.totals.sawitKg <= 10);
  assert.equal(chat(g, 'a', 'balik mbg'), true);
  s = g.state();
  assert.equal(s.stalls.mbg.items, 3);
  assert.equal(s.stalls.sawit.items, 1);
  assert.ok(s.feed.some((f) => f.kind === 'join' && f.text.includes('masuk Warung MBG')));
  assert.ok(s.feed.some((f) => f.kind === 'join' && f.text.includes('pindah ke Warung SAWIT')));
  assert.ok(s.recent.length >= 4);
  assert.ok(s.recent.every((r) => r.side === 'mbg' || r.side === 'sawit'));
});

test('chat: MBG always picks one of the 24 menus; SAWIT weight is always in the configured list', () => {
  const h = harness({ rng: rngFrom(11) });
  const g = h.game;
  const c = loadMbgSawitContent(THEME);
  for (let i = 0; i < 120; i++) chat(g, `m${i % 9}`, i % 2 ? 'mbg' : 'sawit');
  const s = g.state();
  const menus = Object.keys(s.stalls.mbg.menus);
  assert.ok(menus.length > 1);
  for (const m of menus) assert.ok(c.menu.includes(m), `unknown menu ${m}`);
  assert.equal(Object.values(s.stalls.mbg.menus).reduce((a, b) => a + b, 0), s.stalls.mbg.items);
  const weights = Object.keys(s.stalls.sawit.weights).map(Number);
  assert.ok(weights.length > 0);
  for (const w of weights) assert.ok(DEFAULT_WEIGHTS.includes(w), `bad weight ${w}`);
  const kg = Object.entries(s.stalls.sawit.weights).reduce((a, [w, n]) => a + Number(w) * n, 0);
  assert.equal(s.stalls.sawit.kg, kg);
  assert.equal(s.stalls.sawit.items, Object.values(s.stalls.sawit.weights).reduce((a, b) => a + b, 0));
});

test('custom weights from config are respected', () => {
  const h = harness({ config: { weights: [7], gifts: [] }, rng: () => 0 });
  const g = h.game;
  chat(g, 'a', 'sawit');
  const s = g.state();
  assert.deepEqual(s.stalls.sawit.weights, { 7: 1 });
  assert.equal(s.stalls.sawit.kg, 7);
});

test('roles: assistant is top gift coins, SAWIT seller is top commenter on either side, both swap live', () => {
  const h = harness();
  const g = h.game;
  chat(g, 'a', 'mbg');
  chat(g, 'a', 'mbg');
  chat(g, 'b', 'sawit');
  let s = g.state();
  assert.equal(s.sawitSeller.id, 'a', 'top commenter becomes SAWIT seller even on MBG side');
  assert.equal(s.assistant, null);

  sendGift(g, 'c', { id: '999', name: 'Lion', unitCoins: 50 }, 50);
  s = g.state();
  assert.equal(s.assistant.id, 'c');
  assert.equal(s.topGifters[0].id, 'c');

  sendGift(g, 'd', { id: '998', name: 'Galaxy', unitCoins: 200 }, 200);
  s = g.state();
  assert.equal(s.assistant.id, 'd', 'assistant swaps to the bigger gifter');

  for (let i = 0; i < 4; i++) chat(g, 'b', 'sawit');
  s = g.state();
  assert.equal(s.sawitSeller.id, 'b', 'SAWIT seller swaps to the new top commenter');
  assert.ok(s.feed.some((f) => f.kind === 'role' && f.text.includes('Asisten baru')));
  assert.ok(s.feed.some((f) => f.kind === 'role' && f.text.includes('Penjual SAWIT baru')));
  assert.ok(h.spoken.some((l) => /Asisten/.test(l.text) && l.meta.about === 'game'));
  assert.ok(h.spoken.some((l) => /Penjual SAWIT/.test(l.text) && l.meta.about === 'game'));
  assert.equal(s.topCommenters[0].id, 'b');
  assert.equal(s.topCommenters[0].chats, 5);
});

test('gifts: custom gifts add/double/special/sabotage and unknown gifts still count for assistant role', () => {
  const h = harness({ config: { weights: DEFAULT_WEIGHTS, gifts: [
    { id: '1', name: 'Porsi', action: 'portion', amount: 3 },
    { id: '2', name: 'Dobel', action: 'double', amount: 2 },
    { id: '3', name: 'Spesial', action: 'special', amount: 2 },
    { id: '4', name: 'Sabotase', action: 'sabotage', amount: 2 },
  ] }, rng: rngFrom(5) });
  const g = h.game;
  sendGift(g, 'a', { id: '1', name: 'Porsi', unitCoins: 1 }, 1);
  let s = g.state();
  assert.equal(s.stalls.mbg.items, 3, 'gift before joining defaults to MBG and adds 3 portions');
  sendGift(g, 'a', { id: '2', name: 'Dobel', unitCoins: 1 }, 1);
  s = g.state();
  assert.equal(s.stalls.mbg.items, 7, 'double adds amount*2');
  sendGift(g, 'a', { id: '3', name: 'Spesial', unitCoins: 1 }, 1);
  s = g.state();
  assert.equal(s.stalls.mbg.items, 9, 'special adds amount');
  assert.equal(s.stalls.mbg.menus['Paket Spesial'], 2);
  assert.ok(s.recent.some((r) => r.label === 'Paket Spesial'));

  chat(g, 'b', 'sawit');
  chat(g, 'b', 'sawit');
  const beforeKg = g.state().stalls.sawit.kg;
  assert.equal(beforeKg > 0, true);
  chat(g, 'c', 'mbg');
  sendGift(g, 'c', { id: '4', name: 'Sabotase', unitCoins: 1 }, 1);
  s = g.state();
  assert.equal(s.stalls.sawit.items, 0, 'sabotage removes up to amount items from the opposite stall');
  assert.equal(s.stalls.sawit.kg, 0);
  assert.ok(s.feed.some((f) => f.kind === 'sabotage'));

  sendGift(g, 'z', { id: '777', name: 'Lion', unitCoins: 100 }, 100, 1);
  s = g.state();
  assert.equal(s.assistant.id, 'z');
  assert.equal(s.totals.gifts, 5);
  assert.equal(s.gifts.length, 4);
});

test('gifts match by plain name too and ignore unmatched gifts for stall counts', () => {
  const h = harness();
  const g = h.game;
  sendGift(g, 'a', { id: '', name: '  rose ', unitCoins: 1 }, 1);
  let s = g.state();
  assert.equal(s.stalls.mbg.items, 3);
  sendGift(g, 'b', { id: '', name: 'fringe heart', unitCoins: 5 }, 5);
  s = g.state();
  assert.equal(s.stalls.mbg.items, 3);
  assert.equal(s.assistant.id, 'b');
  assert.equal(s.totals.gifts, 2);
});

test('pause stops ingest, resume continues, reset clears stalls and roles', () => {
  const h = harness();
  const g = h.game;
  chat(g, 'a', 'mbg');
  sendGift(g, 'b', { id: '5655', name: 'Rose', unitCoins: 1 }, 1);
  assert.equal(g.pause(), true);
  assert.equal(g.pause(), false);
  assert.equal(chat(g, 'a', 'mbg'), false);
  assert.equal(g.state().paused, true);
  assert.equal(g.resume(), true);
  assert.equal(g.resume(), false);
  assert.equal(chat(g, 'a', 'mbg'), true);
  const day = g.state();
  assert.equal(day.stalls.mbg.items, 5);
  g.reset();
  const s = g.state();
  assert.equal(s.stalls.mbg.items, 0);
  assert.equal(s.stalls.sawit.items, 0);
  assert.equal(s.assistant, null);
  assert.equal(s.sawitSeller, null);
  assert.equal(s.totals.chats, 0);
  assert.equal(s.seq, 0);
  assert.equal(g.state().paused, false);
});

test('sanitizeGifts and setGifts clamp, drop empty names, cap list, and fallback', () => {
  const list = sanitizeGifts([
    null, {}, { name: '  ', action: 'portion' },
    { name: ' A ', id: ' 123 ', action: 'double', amount: 999 },
    { name: 'B', action: 'nope', value: 0 },
    { name: 'C', action: 'special', value: 4, label: 'C spesial' },
  ], []);
  assert.equal(list.length, 3);
  assert.deepEqual(list[0], { id: '123', name: 'A', action: 'double', amount: 100, label: 'A' });
  assert.deepEqual(list[1], { id: '', name: 'B', action: 'portion', amount: 1, label: 'B' });
  assert.equal(list[2].label, 'C spesial');
  assert.equal(list[2].amount, 4);
  const fallback = [{ name: 'F', action: 'portion', amount: 2 }];
  assert.equal(sanitizeGifts(null, fallback).length, 1);
  assert.equal(sanitizeGifts([], fallback).length, 0, 'an explicit empty list clears gifts');
  assert.equal(sanitizeGifts(Array.from({ length: 50 }, (_, i) => ({ name: `G${i}` }))).length, 20);

  const h = harness();
  h.game.setGifts([{ id: '55', name: 'Baru', action: 'portion', amount: 2 }]);
  const s = h.game.state();
  assert.equal(s.gifts.length, 1);
  assert.equal(s.gifts[0].name, 'Baru');
  sendGift(h.game, 'a', { id: '5655', name: 'Rose', unitCoins: 1 }, 1);
  assert.equal(h.game.state().stalls.mbg.items, 0, 'removed default gift no longer adds items');
});

test('state stays bounded under heavy traffic and old players are pruned', () => {
  const h = harness();
  const g = h.game;
  for (let i = 0; i < 300; i++) chat(g, `u${i}`, i % 2 ? 'mbg' : 'sawit');
  for (let i = 0; i < 40; i++) sendGift(g, `g${i}`, { id: '5655', name: 'Rose', unitCoins: 1 }, 1);
  let s = g.state();
  assert.ok(s.recent.length <= 12);
  assert.ok(s.feed.length <= 10);
  assert.ok(s.topGifters.length <= 8);
  assert.ok(s.topCommenters.length <= 8);
  assert.ok(s.totals.players <= 340);
  h.advance(3 * 3600_000);
  chat(g, 'baru', 'mbg');
  s = g.state();
  assert.equal(s.totals.players, 1, 'players idle for over 2 hours are dropped on prune');
});

test('theme UI is Indonesian, emoji-free, uses local Three.js and keeps overlay text >= 20px', () => {
  const files = ['index.html', 'host.html', 'overlay.js', 'overlay.css', 'theme.json', 'content/menu.json', 'content/game.json'];
  const bad = /[\u1EA0-\u1EFF\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01A0\u01A1\u01AF\u01B0\u00C0-\u00C3\u00C8-\u00CA\u00CC-\u00CD\u00D2-\u00D5\u00D9-\u00DA\u00DD\u00E0-\u00E3\u00E8-\u00EA\u00EC-\u00ED\u00F2-\u00F5\u00F9-\u00FA\u00FD\u2600-\u27BF\uFE0F\u2300-\u23FF\u2B00-\u2BFF]|[\u{1F000}-\u{1FAFF}]/u;
  for (const f of files) {
    const text = fs.readFileSync(path.join(THEME, f), 'utf8');
    assert.ok(!bad.test(text), `${f} contains emoji or Vietnamese-specific text`);
    assert.ok(!text.includes('\u2014'), `${f} contains an em dash`);
  }
  const html = fs.readFileSync(path.join(THEME, 'index.html'), 'utf8');
  assert.match(html, /importmap/);
  assert.match(html, /"three":\s*"\/vendor\/three\/three\.module\.js"/);
  assert.match(html, /assets\/host\.png/);
  assert.match(html, /assets\/host-comment\.png/);
  assert.ok(fs.statSync(path.join(THEME, 'assets/host.png')).size > 10000);
  assert.ok(fs.statSync(path.join(THEME, 'assets/host-comment.png')).size > 10000);
  const css = fs.readFileSync(path.join(THEME, 'overlay.css'), 'utf8');
  for (const m of css.matchAll(/font-size:\s*(\d+)px/g)) assert.ok(Number(m[1]) >= 20, `overlay font-size ${m[1]}px is below 20px`);
  const theme = JSON.parse(fs.readFileSync(path.join(THEME, 'theme.json'), 'utf8'));
  assert.equal(theme.width, 1080);
  assert.equal(theme.height, 1920);
  assert.equal(theme.voice.voices.female.voice, 'id-ID-GadisNeural');
  assert.equal(theme.voice.voices.male.voice, 'id-ID-ArdiNeural');
  assert.ok(!/vi-VN/.test(JSON.stringify(theme)));
  assert.ok(theme.settings.some((s) => s.id === 'voiceFx'));
  assert.ok(theme.settings.some((s) => s.id === 'voiceSoftness'));
  const fps = theme.settings.find((s) => s.id === 'fpsTarget');
  assert.ok(fps && fps.type === 'select');
  for (const v of ['30', '90', '120']) assert.ok(fps.options.some((o) => o.value === v), `fps option ${v} missing`);
  const host = fs.readFileSync(path.join(THEME, 'host.html'), 'utf8');
  assert.match(host, /href="\/settings"/);
  assert.ok(!/data-live-set=/.test(host), 'host panel no longer duplicates shared live settings');
  const overlay = fs.readFileSync(path.join(THEME, 'overlay.js'), 'utf8');
  assert.match(overlay, /values\.fpsTarget/);
  assert.match(overlay, /1000 \/ targetFps/);
  assert.ok(fs.existsSync(path.join(THEME, 'CREDITS.md')));
});
