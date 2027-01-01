// Pembantu kontrol jarak jauh: token kontrol persisten, alamat LAN, dan siklus hidup localtunnel.
// Tunnel menunjuk ke proxy lokal kecil supaya setiap permintaan lewat tunnel sampai ke server utama
// dengan TUNNEL_HOST dan diperlakukan sebagai jarak jauh walaupun localtunnel menyambung dari 127.0.0.1.

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export const TUNNEL_HOST = 'tunnel.openstream.local';
const TOKEN_FILE = 'remote-token';

export function loadRemoteToken(dataDir, explicit = '') {
  if (explicit) return String(explicit);
  const file = path.join(dataDir, TOKEN_FILE);
  try {
    const saved = fs.readFileSync(file, 'utf8').trim();
    if (saved) return saved;
  } catch {}
  return regenerateRemoteToken(dataDir);
}

export function regenerateRemoteToken(dataDir) {
  const token = crypto.randomBytes(18).toString('base64url');
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, TOKEN_FILE);
  fs.writeFileSync(file, token + '\n', { mode: 0o600 });
  try { fs.chmodSync(file, 0o600); } catch {}
  return token;
}

export function lanAddresses() {
  const out = new Set();
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) out.add(a.address);
    }
  }
  return [...out];
}

export function readCookie(header, name) {
  const raw = String(header || '');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return part.slice(i + 1).trim(); }
    }
  }
  return '';
}

/** Proxy tunnel lokal + klien localtunnel, dengan status start/stop/snapshot yang eksplisit. */
// localtunnel butuh sekitar 3,5 detik untuk dimuat. Server membuat hub ini saat mulai walau
// tunnel tidak pernah dinyalakan, jadi modul di-require saat start pertama, bukan saat impor.
export function createTunnelHub({ appPort, localtunnel } = {}) {
  let proxy = null;
  let client = null;
  let running = false;
  let starting = false;
  let url = '';
  let error = '';

  const snapshot = () => ({ running, starting, url, error });

  function closeProxy() {
    if (!proxy) return;
    try { proxy.close(); } catch {}
    try { proxy.closeAllConnections?.(); } catch {}
    proxy = null;
  }

  function createProxy() {
    const server = http.createServer((req, res) => {
      const headers = { ...req.headers, host: TUNNEL_HOST };
      const up = http.request({ host: '127.0.0.1', port: appPort, method: req.method, path: req.url, headers }, (r) => {
        res.writeHead(r.statusCode || 502, r.headers);
        r.pipe(res);
      });
      up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
      req.pipe(up);
    });
    server.on('upgrade', (req, socket, head) => {
      const up = net.connect(appPort, '127.0.0.1', () => {
        let raw = `${req.method} ${req.url} HTTP/1.1\r\n`;
        for (const [k, v] of Object.entries(req.headers)) {
          const name = k.toLowerCase() === 'host' ? 'Host' : k;
          const val = k.toLowerCase() === 'host' ? TUNNEL_HOST : v;
          if (Array.isArray(val)) for (const x of val) raw += `${name}: ${x}\r\n`;
          else raw += `${name}: ${val}\r\n`;
        }
        raw += '\r\n';
        up.write(raw);
        if (head?.length) up.write(head);
        socket.pipe(up).pipe(socket);
      });
      up.on('error', () => socket.destroy());
      socket.on('error', () => up.destroy());
    });
    server.on('error', (err) => { error = String(err?.message || err); });
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
    });
  }

  function tunnelFactory() {
    if (localtunnel) return localtunnel;
    try { localtunnel = require('localtunnel'); } catch { localtunnel = null; }
    return localtunnel;
  }

  async function start({ timeoutMs = 20000 } = {}) {
    if (running || starting) return snapshot();
    if (!tunnelFactory()) throw new Error('Modul localtunnel tidak tersedia');
    starting = true;
    error = '';
    let timeout = null;
    try {
      const p = await createProxy();
      proxy = p.server;
      const opened = await new Promise((resolve, reject) => {
        let settled = false;
        const done = (err, tunnel) => {
          if (settled) return;
          settled = true;
          if (timeout) clearTimeout(timeout);
          if (err) reject(err); else resolve(tunnel);
        };
        const c = tunnelFactory()({ port: p.port, local_host: '127.0.0.1' }, done);
        client = c;
        timeout = setTimeout(() => {
          try { c?.close?.(); } catch {}
          done(new Error('Tunnel tidak merespons'));
        }, timeoutMs);
        c?.on?.('error', (err) => { if (!running) done(err); else error = String(err?.message || err); });
        c?.on?.('close', () => { if (running) { running = false; url = ''; closeProxy(); } });
      });
      client = opened;
      url = String(opened?.url || '');
      if (!url) throw new Error('URL tunnel kosong');
      running = true;
      return snapshot();
    } catch (err) {
      error = String(err?.message || err);
      try { client?.close?.(); } catch {}
      client = null;
      closeProxy();
      throw err;
    } finally {
      if (timeout) clearTimeout(timeout);
      starting = false;
    }
  }

  function stop() {
    try { client?.close?.(); } catch {}
    client = null;
    closeProxy();
    running = false;
    url = '';
    starting = false;
    return snapshot();
  }

  return { start, stop, snapshot };
}
