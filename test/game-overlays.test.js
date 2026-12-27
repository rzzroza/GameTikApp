import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IDS = ['meme-battle', 'mbg-sawit'];

for (const id of IDS) {
  test(`${id}: overlay wires VoiceFX, HostLife, Kit.audio and live settings`, () => {
    const js = fs.readFileSync(path.join(ROOT, 'themes', id, 'overlay.js'), 'utf8');
    const html = fs.readFileSync(path.join(ROOT, 'themes', id, 'index.html'), 'utf8');
    for (const sdk of ['live-sdk.js', 'audio.js', 'voice-fx.js', 'host-life.js']) assert.ok(html.includes(`/sdk/${sdk}`), `${id} missing ${sdk}`);
    for (const hook of ['VoiceFX.setSettings', 'VoiceFX.enqueue', 'HostLife.attach', 'Kit.audio', "Live.on('settings'"]) {
      assert.ok(js.includes(hook), `${id} overlay missing ${hook}`);
    }
  });
  test(`${id}: host panel links to shared voice and display settings`, () => {
    const html = fs.readFileSync(path.join(ROOT, 'themes', id, 'host.html'), 'utf8');
    const theme = JSON.parse(fs.readFileSync(path.join(ROOT, 'themes', id, 'theme.json'), 'utf8'));
    assert.ok(theme.settings.some((s) => s.id === 'voiceFx'));
    assert.ok(theme.settings.some((s) => s.id === 'voiceSoftness'));
    assert.match(html, /href="\/settings"/);
  });
  test(`${id}: overlay has ?safe zones, canvas label, hidden-tab pause and capped DPR`, () => {
    const js = fs.readFileSync(path.join(ROOT, 'themes', id, 'overlay.js'), 'utf8');
    const html = fs.readFileSync(path.join(ROOT, 'themes', id, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'themes', id, 'overlay.css'), 'utf8');
    assert.ok(js.includes("has('safe')"), `${id} missing ?safe`);
    assert.match(css, /\.safe-zone\b/);
    assert.ok(js.includes('document.hidden') && js.includes('cancelAnimationFrame'), `${id} loop pauses when hidden`);
    assert.ok(js.includes('2.6e6'), `${id} DPR is capped by pixel budget`);
    assert.match(js, /Math\.min\(2, window\.devicePixelRatio/);
    for (const m of css.matchAll(/font-size:\s*(\d+)px/g)) assert.ok(Number(m[1]) >= 20, `${id} overlay.css font-size ${m[1]}px below 20px`);
  });
  test(`${id}: host panel has pause control and feed/statistics`, () => {
    const html = fs.readFileSync(path.join(ROOT, 'themes', id, 'host.html'), 'utf8');
    assert.match(html, /id="pause"/);
    assert.match(html, /id="feed"/);
  });
}

test('voice-fx: the waveshaper curve is filled before assignment (assigning then mutating silences every line)', () => {
  const sdk = fs.readFileSync(path.join(ROOT, 'public/sdk/voice-fx.js'), 'utf8');
  const fill = sdk.indexOf('for (let i = 0; i < curve.length; i++)');
  const assign = sdk.indexOf('chain.shaper.curve = curve');
  assert.ok(fill > 0 && assign > fill, 'curve must be filled before chain.shaper.curve is assigned');
  assert.ok(!/let curve = chain\.shaper\.curve/.test(sdk), 'must not reuse the node copy and mutate it afterwards');
});

test('host-life: pauses when hidden, caps DPR and skips the face patch on a mismatched host image', () => {
  const sdk = fs.readFileSync(path.join(ROOT, 'public/sdk/host-life.js'), 'utf8');
  assert.ok(sdk.includes('document.hidden') && sdk.includes('cancelAnimationFrame'));
  assert.ok(sdk.includes('9e5'));
  assert.ok(sdk.includes('aspect') && sdk.includes('naturalWidth') && sdk.includes('MutationObserver'));
});
