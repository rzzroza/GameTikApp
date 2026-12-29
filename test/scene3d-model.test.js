import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'public', 'sdk', 'scene3d.js'), 'utf8');

// scene3d.js berjalan di browser (IIFE, butuh window/THREE), jadi perilakunya diuji
// lewat sumbernya: itu cukup untuk mengunci dua bug yang pernah merusak model adegan penuh.

test('scene3d: a model that is a whole scene keeps only the character parts', () => {
  assert.match(SRC, /function pickCharacterParts/, 'pickCharacterParts must exist');
  // Lantai dan panggung kecil dibuang, bagian setinggi karakter dipertahankan.
  assert.match(SRC, /const minH = whole\.y \* 0\.5/, 'height filter must keep tall parts only');
  assert.match(SRC, /skinned\.some\(\(x\) => !keep\.includes\(x\.o\)\)\) return null/, 'never split a skinned character');
  assert.match(SRC, /if \(keep\.length === boxes\.length\) return null/, 'no-op when there is nothing to remove');
  assert.match(SRC, /ch\.parts = parts/, 'the kept parts must be stored on the character');
});

test('scene3d: the built model is dropped so its feet sit on the floor', () => {
  assert.match(SRC, /ch\.footY = box\.min\.y/, 'the native foot height must be recorded');
  assert.match(SRC, /m\.position\.y = -\(c\.footY \?\? 0\) \* c\.unit/, 'the model must be offset by its foot height');
});

test('scene3d: parts are removed by name, and a nameless mesh is never removed by accident', () => {
  const block = SRC.slice(SRC.indexOf('if (c.parts) {'), SRC.indexOf('m.scale.setScalar(c.unit)'));
  assert.match(block, /const keepNames = new Set\(c\.parts\.map\(\(o\) => o\.name\)\)/);
  assert.match(block, /!keepNames\.has\(o\.name\)/, 'only meshes outside the kept names are removed');
  assert.match(block, /o\.parent\?\.remove\(o\)/, 'removal must be null-safe');
});
