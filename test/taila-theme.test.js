import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { loadTheme, listThemes, settingValues, redactSettings } from '../src/themes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'themes', 'taila');
const W = 1080;
const H = 1920;

/** Proyeksikan titik dunia ke pixel kanvas memakai kamera tema yang sebenarnya. */
function projector(scene) {
  const cam = new THREE.PerspectiveCamera(scene.camera.fov, W / H, 0.1, 200);
  cam.position.fromArray(scene.camera.position);
  cam.lookAt(new THREE.Vector3().fromArray(scene.camera.target));
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return (p) => {
    const v = new THREE.Vector3(...p).project(cam);
    return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
  };
}

test('taila: theme loads as a 3D scene with the host AI enabled', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  assert.equal(theme.id, 'taila');
  assert.equal(theme.width, W);
  assert.equal(theme.height, H);
  assert.equal(theme.scene.renderer, '3d');
  assert.equal(theme.scene.world, 'assets/3d/classroom.glb');
  assert.equal(theme.ai.enabled, true);
  assert.equal(theme.ai.baseUrl, 'https://api.deepseek.com');
  assert.match(theme.ai.persona, /Lucille/);
});

test('taila: host is a fixed 3D npc using the Lucille character', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const host = theme.npcs.find((n) => n.id === 'host');
  assert.ok(host, 'host npc must exist');
  assert.equal(host.character, 'host');
  assert.equal(host.at, 'stage');
  const ch = theme.characters.find((c) => c.id === 'host');
  assert.ok(ch);
  assert.equal(ch.model, 'assets/3d/lucille.glb');
  assert.equal(ch.height, 1.65);
  // Nama klip diambil dari GLB asli, bukan tebakan.
  assert.equal(ch.clips.idle, 'Idle_g');
  assert.equal(ch.clips.walk, 'Walk_g');
});

test('taila: the camera frames the whole host inside the safe area', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const project = projector(theme.scene);
  const [sx, sz] = theme.scene.points.stage;
  const foot = project([sx, 0, sz]);
  const head = project([sx, 1.62, sz]);

  assert.ok(head.y > 0 && foot.y < H, 'head and feet must be on screen');
  assert.ok(Math.abs(head.x - W / 2) < W * 0.35, 'host must stay inside the frame');
  const share = (foot.y - head.y) / H;
  assert.ok(share > 0.3 && share < 0.55, `host fills ${(share * 100).toFixed(0)}% of the frame`);
  assert.ok(head.y > 240, `head at y=${Math.round(head.y)} must clear the 240 px top safe zone`);
});

test('taila: the whole host body sits outside the TikTok comment box', () => {
  // Kotak komentar TikTok menutupi x 0..720, y 1250..1760 (lihat Kit.safe di public/sdk/kit.js).
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const project = projector(theme.scene);
  const [sx, sz] = theme.scene.points.stage;
  const foot = project([sx, 0, sz]);
  const head = project([sx, 1.62, sz]);
  const halfBody = 76; // setengah lebar bahu pada skala ini
  const left = (head.x + foot.x) / 2 - halfBody;
  const right = (head.x + foot.x) / 2 + halfBody;

  const overlapsCommentBox = (x0, x1) => x1 > 0 && x0 < 720;
  assert.ok(!(overlapsCommentBox(left, right) && foot.y > 1250 && head.y < 1760),
    `host body (x ${Math.round(left)}..${Math.round(right)}, y ${Math.round(head.y)}..${Math.round(foot.y)}) must not sit in the comment box`);
  assert.ok(right < 980, `host right edge ${Math.round(right)} must clear the 100 px side margin`);
});

test('taila: the reply bubble stays inside the left/right safe area', () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const left = Number(html.match(/\.host-bubble\s*\{[^}]*left:\s*(\d+)px/)[1]);
  const width = Number(html.match(/\.host-bubble\s*\{[^}]*width:\s*(\d+)px/)[1]);
  assert.ok(left >= 100, `bubble left ${left} must leave the 100 px safe margin`);
  assert.ok(left + width <= W - 100, `bubble right ${left + width} must leave the 100 px safe margin`);
  assert.match(html, /box-sizing:\s*border-box/, 'padding and border must not widen the bubble');
});

test('taila: the comment bubble and the host do not overlap', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const project = projector(theme.scene);
  const [sx, sz] = theme.scene.points.stage;
  const foot = project([sx, 0, sz]);
  const head = project([sx, 1.62, sz]);
  const hostLeft = (head.x + foot.x) / 2 - 76;

  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const block = html.match(/\.comment\s*\{[^}]*\}/)[0];
  const num = (k) => Number((block.match(new RegExp(`${k}:\\s*(-?\\d+)px`)) || [])[1]);
  const commentLeft = num('left');
  const commentMax = num('max-width');
  assert.ok(commentLeft + commentMax < hostLeft,
    `comment (x ${commentLeft}..${commentLeft + commentMax}) must end before the host (x ${Math.round(hostLeft)})`);

  // Kotak komentar TikTok: x 0..720, y 1250..1760. Gelembung harus di ATASNYA, bukan menimpanya.
  const bottom = num('bottom');
  const bubbleBottomY = H - bottom;
  assert.ok(bubbleBottomY < 1250,
    `comment bottom ${bubbleBottomY} must sit above the TikTok comment box that starts at y 1250`);
});

test('taila: the API key is secret and never leaves the server', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const key = theme.settings.find((s) => s.id === 'aiApiKey');
  assert.equal(key.secret, true);
  const values = settingValues(theme, { aiApiKey: 'sk-rahasia' });
  assert.equal(values.aiApiKey, 'sk-rahasia');
  assert.equal(redactSettings(theme, values).aiApiKey, '********');
  assert.equal(settingValues(theme, {}).aiCooldownMs, 3000);
});

test('taila: no em dash, no emoji, no Vietnamese in the theme text', () => {
  for (const f of ['theme.json', 'scene.json', 'CREDITS.md', 'theme.js', 'index.html']) {
    const raw = fs.readFileSync(path.join(DIR, f), 'utf8');
    assert.ok(!/\u2014/.test(raw), `${f} has an em dash`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(raw), `${f} has an emoji`);
    assert.ok(!/vi-VN/.test(raw), `${f} has Vietnamese text`);
  }
});

test('taila: user text never reaches innerHTML', () => {
  const js = fs.readFileSync(path.join(DIR, 'theme.js'), 'utf8');
  // Buang komentar lebih dulu: menyebut innerHTML di komentar itu aman.
  const code = js.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/innerHTML/.test(code), 'theme.js must not assign innerHTML');
  assert.match(code, /textContent/, 'theme.js must render text with textContent');
});

test('taila: the AI reply handlers use the live socket, not Kit.on', () => {
  // kit.js only forwards a fixed list of events to Kit.on; "host" and "hostThink" are not in it.
  const kit = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'kit.js'), 'utf8');
  const forwarded = kit.match(/for \(const k of \[([^\]]+)\]\) Live\.on/)[1];
  assert.ok(!forwarded.includes("'host'"), 'if kit.js starts forwarding host events, update this test');
  const js = fs.readFileSync(path.join(DIR, 'theme.js'), 'utf8');
  assert.match(js, /Live\.on\('host'/);
  assert.match(js, /Live\.on\('hostThink'/);
});

test('taila: the overlay loads the 3D engine in the documented order', () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const order = ['/sdk/live-sdk.js', '/sdk/scene.js', '/sdk/scene3d.js', '/sdk/hud.js', '/sdk/kit.js', 'theme.js'];
  let at = -1;
  for (const f of order) {
    const next = html.indexOf(f);
    assert.ok(next > at, `${f} must load after the previous engine file`);
    at = next;
  }
  assert.match(html, /"three":\s*"\/vendor\/three\/three\.module\.js"/);
});

test('taila: appears on the game page as a ready (non-template) theme', () => {
  const all = listThemes(path.join(ROOT, 'themes'));
  const t = all.find((x) => x.id === 'taila');
  assert.ok(t, 'taila must be listed');
  assert.equal(t.template, false);
});
