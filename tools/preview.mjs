// Local preview server: same kit, but never connects to a TikTok room and stores data in a temp folder.
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const child = spawn(process.execPath, ['src/server.js'], {
  cwd: ROOT,
  stdio: 'inherit',
  env: {
    ...process.env,
    KIT_PREVIEW: '1',
    KIT_DATA_DIR: process.env.KIT_DATA_DIR || path.join(os.tmpdir(), 'tiktok-live-kit-preview'),
  },
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', (code) => process.exit(code ?? 0));
