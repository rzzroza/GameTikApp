// Menyiapkan server Node tertanam ke mobile/www/nodejs sebelum cap copy/sync.
// Isi folder ini dihasilkan saat build dan tidak di-commit.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STAGE = path.join(ROOT, 'mobile', 'www', 'nodejs');

// Hanya file Three.js dan Lottie yang dipakai overlay yang perlu ikut ke perangkat.
export const THREE_FILES = [
  'package.json',
  'LICENSE',
  'build/three.module.js',
  'build/three.core.js',
  'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/postprocessing/EffectComposer.js',
  'examples/jsm/postprocessing/MaskPass.js',
  'examples/jsm/postprocessing/OutputPass.js',
  'examples/jsm/postprocessing/Pass.js',
  'examples/jsm/postprocessing/RenderPass.js',
  'examples/jsm/postprocessing/ShaderPass.js',
  'examples/jsm/postprocessing/UnrealBloomPass.js',
  'examples/jsm/shaders/CopyShader.js',
  'examples/jsm/shaders/LuminosityHighPassShader.js',
  'examples/jsm/shaders/OutputShader.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
  'examples/jsm/utils/SkeletonUtils.js',
];

export const LOTTIE_FILES = [
  'package.json',
  'LICENSE.md',
  'build/player/lottie.min.js',
];

function keepOnly(root, pkg, files) {
  const dir = path.join(root, pkg);
  if (!fs.existsSync(dir)) return;
  const tmp = `${dir}.keep`;
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const rel of files) {
    const src = path.join(dir, rel);
    if (!fs.existsSync(src)) continue;
    const dst = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.cpSync(src, dst);
  }
  fs.rmSync(dir, { recursive: true, force: true });
  fs.renameSync(tmp, dir);
}

/** Pangkas paket berat dan sisa metadata pnpm dari node_modules hasil install hoisted. */
export function trimNodeModules(nodeModules) {
  keepOnly(nodeModules, 'three', THREE_FILES);
  keepOnly(nodeModules, 'lottie-web', LOTTIE_FILES);
  // localtunnel hanya jalan di Node, bukan di WebView; buang paket khusus CLI yang menarik pohon dependensi besar.
  for (const pkg of ['yargs', 'openurl', 'yargs-parser', 'cliui', 'escalade', 'get-caller-file', 'require-directory', 'string-width', 'strip-ansi', 'wrap-ansi', 'ansi-regex', 'ansi-styles', 'color-convert', 'color-name', 'is-fullwidth-code-point', 'emoji-regex']) {
    fs.rmSync(path.join(nodeModules, pkg), { recursive: true, force: true });
  }
  for (const item of ['.pnpm', '.bin', '.modules.yaml', '.pnpm-workspace-state-v1.json']) {
    fs.rmSync(path.join(nodeModules, item), { recursive: true, force: true });
  }
}

function runPnpmInstall() {
  const pnpm = process.env.PNPM || (process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm');
  const result = spawnSync(
    pnpm,
    ['install', '--prod', '--frozen-lockfile', '--ignore-scripts', '--node-linker=hoisted'],
    { cwd: STAGE, stdio: 'inherit', shell: process.platform === 'win32' },
  );
  if (result.error) {
    console.error(`Gagal menjalankan pnpm (${process.env.PNPM || 'pnpm'}): ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status || 1);
}

function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  fs.rmSync(STAGE, { recursive: true, force: true });
  fs.mkdirSync(STAGE, { recursive: true });
  fs.writeFileSync(path.join(STAGE, 'package.json'), JSON.stringify({ ...pkg, main: 'index.cjs' }, null, 2) + '\n');
  fs.copyFileSync(path.join(ROOT, 'pnpm-lock.yaml'), path.join(STAGE, 'pnpm-lock.yaml'));

  runPnpmInstall();

  trimNodeModules(path.join(STAGE, 'node_modules'));
  fs.rmSync(path.join(STAGE, 'pnpm-lock.yaml'), { force: true });
  fs.writeFileSync(path.join(STAGE, 'package.json'), JSON.stringify({
    name: pkg.name,
    version: pkg.version,
    private: true,
    type: 'module',
    main: 'index.cjs',
  }, null, 2) + '\n');

  for (const dir of ['src', 'public', 'themes']) {
    fs.cpSync(path.join(ROOT, dir), path.join(STAGE, dir), { recursive: true });
  }
  fs.copyFileSync(path.join(ROOT, 'config.json'), path.join(STAGE, 'config.json'));
  fs.copyFileSync(path.join(ROOT, 'mobile', 'runtime', 'index.cjs'), path.join(STAGE, 'index.cjs'));
  console.log(`Server Node tertanam siap di ${path.relative(ROOT, STAGE)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
