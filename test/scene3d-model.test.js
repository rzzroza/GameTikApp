import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'scene3d.js'), 'utf8');

// scene3d.js berjalan di browser (IIFE, butuh window/THREE), jadi perilakunya diuji
// lewat sumbernya: cukup untuk mengunci bug yang pernah merusak model dari Sketchfab.

test('scene3d: a model that is a whole scene keeps only the character parts', () => {
  assert.match(SRC, /function pickCharacterParts/, 'pickCharacterParts must exist');
  assert.match(SRC, /const minH = whole\.y \* 0\.5/, 'height filter must keep tall parts only');
  assert.match(SRC, /skinned\.some\(\(x\) => !keep\.includes\(x\.o\)\)\) return null/, 'never split a skinned character');
  assert.match(SRC, /if \(keep\.length === boxes\.length\) return null/, 'no-op when there is nothing to remove');
  assert.match(SRC, /ch\.parts = parts/, 'the kept parts must be stored on the character');
});

test('scene3d: parts are removed by name, never by position', () => {
  const block = SRC.slice(SRC.indexOf('if (c.parts) {'), SRC.indexOf('m.scale.setScalar(c.unit)'));
  assert.match(block, /const keepNames = new Set\(c\.parts\.map\(\(o\) => o\.name\)\)/);
  assert.match(block, /!keepNames\.has\(o\.name\)/);
  assert.match(block, /o\.parent\?\.remove\(o\)/, 'removal must be null-safe');
});

test('scene3d: the built model is dropped so its feet sit on the floor', () => {
  assert.match(SRC, /ch\.footY = box\.min\.y/, 'the native foot height must be recorded');
  assert.match(SRC, /m\.position\.y = -\(c\.footY \?\? 0\) \* c\.unit/, 'the model must be offset by its foot height');
});

test('scene3d: a model whose idle clip has another name still moves', () => {
  assert.match(SRC, /function idleFallback/, 'idleFallback must exist');
  assert.match(SRC, /if \(!clip && name === 'idle'\) clip = idleFallback\(p\.char\)/,
    'a missing idle clip must fall back to the first clip in the model');
});

test('scene3d: the character box ignores meshes whose bind pose is far from the body', () => {
  assert.match(SRC, /function characterBox/, 'characterBox must exist');
  // Acuan = kotak terbesar (badan), bukan median tinggi: pada model nyata mesh kecil
  // justru mayoritas sehingga median salah.
  assert.match(SRC, /const core = boxes\.reduce\(\(a, b\) => \(volume\(b\) > volume\(a\) \? b : a\)\)/,
    'the body box must be chosen by volume');
  assert.match(SRC, /const keep = boxes\.filter\(\(b\) => b\.max\.y >= lo && b\.min\.y <= hi\)/,
    'only boxes overlapping the body vertically are kept');
  assert.match(SRC, /const box = characterBox\(g\.scene\)/, 'the loader must use characterBox');
});

test('scene3d: textures load through a blob worker, so the CSP must allow blob:', () => {
  const server = fs.readFileSync(path.join(ROOT, 'src', 'server.js'), 'utf8');
  const csp = server.match(/const CSP = "([^"]+)"/)[1];
  assert.match(csp, /worker-src 'self' blob:/, 'worker-src must allow blob: for GLTFLoader decoders');
  assert.match(csp, /connect-src [^;]*blob:/, 'connect-src must allow blob: for the worker fetch');
});

test('scene3d: face meshes are forced opaque so transparent quads cannot wash out the face', () => {
  assert.match(SRC, /if \(\/eye\|eyelash\|face\|skin\|head\/i\.test\(o\.name\)\)/,
    'face-like meshes must be detected by name');
  assert.match(SRC, /mat\.transparent = false;[\s\S]{0,80}mat\.depthWrite = true;/,
    'face materials must be opaque and write depth');
});

test('scene3d: ?clips reports the animation names so theme.json can be filled in', () => {
  assert.match(SRC, /function reportClips/, 'reportClips must exist');
  assert.match(SRC, /new URLSearchParams\(location\.search\)\.has\('clips'\)/, 'enabled with ?clips');
  assert.match(SRC, /c\.gltf\?\.animations \|\| \[\]\)\.map\(\(a\) => a\.name\)/, 'it must print the real clip names');
  assert.match(SRC, /textContent = `Animasi di model/, 'the list is rendered as text, not HTML');
});
