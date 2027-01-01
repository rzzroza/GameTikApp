import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/core/session.js';

test('session: topBy memeringkat pemain per kategori dan mengisi field yang kosong dengan nol', () => {
  const s = createSession({});
  const a = s.touch({ id: 'a', name: 'Ani' }).player;
  const b = s.touch({ id: 'b', name: 'Budi' }).player;
  const c = s.touch({ id: 'c', name: 'Citra' }).player;
  a.likes = 40; b.likes = 90; c.likes = 10;
  a.chats = 3; b.chats = 1; c.chats = 8;
  a.coins = 5; b.coins = 20; c.coins = 12; c.gifts = 2;
  a.follows = 1; c.follows = 2;
  a.shares = 4; b.shares = 1;
  // A player loaded from an old session file has no follows/shares fields.
  a.follows = undefined; a.shares = undefined;

  assert.deepEqual(s.topBy('like', 2).map((p) => p.id), ['b', 'a']);
  assert.deepEqual(s.topBy('comment', 2).map((p) => p.id), ['c', 'a']);
  assert.deepEqual(s.topBy('gift', 2).map((p) => p.id), ['b', 'c']);
  assert.deepEqual(s.topBy('follow', 1).map((p) => p.id), ['c']);
  assert.deepEqual(s.topBy('share', 1).map((p) => p.id), ['b']);
  assert.deepEqual(s.topBy('active', 2).map((p) => p.id).sort(), ['a', 'b']);
  assert.equal(s.topBy('unknown').length, 0);
});

test('session: recent menyimpan 12 entri terbaru', () => {
  const s = createSession({});
  for (let i = 0; i < 15; i++) s.pushRecent({ kind: 'chat', user: { id: `u${i}`, name: `Nama ${i}` }, text: `Halo ${i}`, at: i });
  const r = s.recent;
  assert.equal(r.length, 12);
  assert.equal(r[0].text, 'Halo 14');
  assert.equal(r[11].text, 'Halo 3');
});

test('session: csv tetap jalan untuk pemain lama tanpa field baru', () => {
  const s = createSession({});
  const p = s.touch({ id: 'a', name: 'Ani' }).player;
  p.coins = 10;
  const csv = s.csv();
  assert.match(csv, /Ani/);
});
