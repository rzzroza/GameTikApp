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
  assert.match(theme.ai.persona, /Taila/);
});

test('taila: host is a fixed 3D npc using the taila character', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const host = theme.npcs.find((n) => n.id === 'host');
  assert.ok(host, 'host npc must exist');
  assert.equal(host.character, 'taila');
  assert.equal(host.at, 'stage');
  const ch = theme.characters.find((c) => c.id === 'taila');
  assert.ok(ch);
  assert.equal(ch.model, 'assets/3d/taila.glb');
  assert.equal(ch.height, 1.62);
  assert.equal(ch.clips.idle, 'Idle');
});

test('taila: the camera frames the whole host inside the safe area', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const project = projector(theme.scene);
  const [sx, sz] = theme.scene.points.stage;
  const foot = project([sx, 0, sz]);
  const head = project([sx, 1.62, sz]);

  // Badan penuh masuk frame.
  assert.ok(head.y > 0 && foot.y < H, 'head and feet must be on screen');
  // Fokus kamera di dada host, bukan di kaki atau kepala.
  const focus = project([sx, 1.2, sz]);
  assert.ok(Math.abs(focus.x - W / 2) < W * 0.15, 'host must be near the horizontal centre');
  // Host mengisi 30-55 persen tinggi frame: cukup besar, tanpa memenuhi layar.
  const share = (foot.y - head.y) / H;
  assert.ok(share > 0.3 && share < 0.55, `host fills ${(share * 100).toFixed(0)}% of the frame`);
  // Kepala host di bawah zona aman atas (240 px) supaya tidak tertutup UI TikTok.
  assert.ok(head.y > 240, `head at y=${Math.round(head.y)} must clear the 240 px top safe zone`);
});

test('taila: the reply bubble stays inside the left/right safe area', () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const left = Number(html.match(/\.host-bubble\s*\{[^}]*left:\s*(\d+)px/)[1]);
  const width = Number(html.match(/\.host-bubble\s*\{[^}]*width:\s*(\d+)px/)[1]);
  assert.ok(left >= 100, `bubble left ${left} must leave the 100 px safe margin`);
  assert.ok(left + width <= W - 100, `bubble right ${left + width} must leave the 100 px safe margin`);
  assert.match(html, /box-sizing:\s*border-box/, 'padding and border must not widen the bubble');
});

test('taila: the reply bubble and the thinking pill never sit at the same spot as the host face', () => {
  const theme = loadTheme(path.join(ROOT, 'themes'), 'taila');
  const project = projector(theme.scene);
  const [sx, sz] = theme.scene.points.stage;
  const face = project([sx, 1.45, sz]);

  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const css = (sel) => {
    const block = html.match(new RegExp(`\\${sel}\\s*\\{[^}]*\\}`))[0];
    const num = (k) => Number((block.match(new RegExp(`${k}:\\s*(-?\\d+)px`)) || [])[1]);
    return { top: num('top'), bottom: num('bottom'), left: num('left'), width: num('width') };
  };
  const bubble = css('.host-bubble');
  // Gelembung berada di atas kepala (kepala ada di sekitar y 757), jadi bagian bawahnya
  // harus tetap di atas wajah.
  assert.ok(bubble.top + 200 < face.y, 'reply bubble must end above the host face');

  const comment = css('.comment');
  const commentTop = H - comment.bottom - 200;
  assert.ok(commentTop > face.y || comment.top === undefined, 'comment sits below the host face');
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
